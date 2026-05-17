import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PROTECTED_NAME_PATTERNS, STAT_FIELDS, validateContent } from './content_validator.mjs';

const LOCAL_PACK_ID = 'local_custom';
const REQUIRED_DRAFT_FIELDS = [
  'id',
  'name',
  'nickname',
  'heightCm',
  'weightClass',
  'alignment',
  'style',
  'stats',
  'aiPersonality',
  'moveset',
  'signature',
  'finisher',
  'bio'
];

const DEFAULT_STATS = Object.fromEntries(STAT_FIELDS.map((stat) => [stat, 55]));
const STYLE_OPTIONS = new Set(['powerhouse', 'technician', 'highFlyer', 'brawler', 'shooter', 'trickster', 'underdog', 'allRounder']);
const ALIGNMENTS = new Set(['face', 'heel', 'tweener']);
const WEIGHT_CLASSES = new Set(['light', 'middle', 'heavy', 'super_heavy']);

export function normalizeDraftId(displayName, prefix = 'custom') {
  const normalized = String(displayName ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_')
    .replace(/^[0-9_]+/, '');
  const safe = normalized.length > 0 ? normalized : 'wrestler';
  return safe.startsWith(`${prefix}_`) ? safe : `${prefix}_${safe}`;
}

export function createDefaultWrestlerDraft(content, options = {}) {
  const displayName = options.displayName ?? 'Ironvale Rook';
  const wrestler = {
    schemaVersion: 1,
    id: options.id ?? normalizeDraftId(displayName),
    name: displayName,
    nickname: options.nickname ?? 'The New Standard',
    heightCm: Number(options.heightCm ?? 180),
    weightClass: options.weightClass ?? 'middle',
    handedness: 'right',
    stance: 'balanced_custom',
    alignment: options.alignment ?? 'tweener',
    style: options.style ?? 'allRounder',
    staminaCurve: 'steady_drop',
    preferredRange: 'close',
    preferredPace: 'measured',
    finisherThreshold: 72,
    signatureThreshold: 46,
    stats: { ...DEFAULT_STATS },
    styleWeights: {
      allRounder: 78,
      technician: 52,
      brawler: 50
    },
    aiPersonality: {
      strategyBias: 'balanced_adaptation',
      riskTolerance: 45,
      staminaConservation: 58,
      tauntSafety: 35,
      finishUrgency: 55,
      dirtyTacticsLikelihood: 8,
      limbTargetPreference: 'torso'
    },
    moveset: {
      weak: ['snap_hip_toss'],
      medium: ['atlas_drop'],
      strong: ['iron_gate_slam', 'iron_bridge_driver'],
      strikes: ['jab_feint_palm'],
      submissions: ['spiral_clutch']
    },
    signature: 'atlas_drop',
    finisher: 'iron_bridge_driver',
    bio: options.bio ?? 'A fictional custom competitor built from the safe creator template.',
    appearance: defaultAppearance(displayName),
    contentSource: LOCAL_PACK_ID
  };
  ensureMoveFallbacks(content, wrestler);
  return makeDraft(wrestler, options.source ?? 'new_custom');
}

export function cloneWrestlerToDraft(content, wrestlerId, options = {}) {
  const source = content.wrestlers.find((wrestler) => wrestler.id === wrestlerId);
  if (!source) throw new Error(`Unknown wrestler id: ${wrestlerId}`);
  const wrestler = structuredClone(source);
  wrestler.schemaVersion = 1;
  wrestler.contentSource = LOCAL_PACK_ID;
  wrestler.appearance = { ...defaultAppearance(wrestler.name), ...(wrestler.appearance ?? {}) };
  if (!options.keepId) {
    wrestler.id = normalizeDraftId(`${wrestler.name} Custom`);
    wrestler.name = `${wrestler.name} Custom`;
  }
  return makeDraft(wrestler, 'cloned_base');
}

export function setDraftIdentity(draft, patch) {
  Object.assign(draft.wrestler, patch);
  if (patch.name && (!patch.id || draft.wrestler.id.startsWith('custom_'))) {
    draft.wrestler.id = normalizeDraftId(patch.name);
  }
  draft.dirty = true;
  return draft;
}

export function setDraftStat(draft, stat, value) {
  draft.wrestler.stats ??= {};
  draft.wrestler.stats[stat] = Number(value);
  draft.dirty = true;
  return draft;
}

export function buildStatBudget(draft, options = {}) {
  const recommendedMin = Number(options.recommendedMin ?? 1450);
  const recommendedMax = Number(options.recommendedMax ?? 2250);
  const total = STAT_FIELDS.reduce((sum, stat) => sum + Number(draft.wrestler.stats?.[stat] ?? 0), 0);
  return {
    total,
    recommendedMin,
    recommendedMax,
    overBudget: total > recommendedMax,
    underBudget: total < recommendedMin
  };
}

export function assignMoveToDraft(content, draft, slot, moveId) {
  if (!content.moves.some((move) => move.id === moveId)) {
    return { ok: false, reason: `unknown move id: ${moveId}` };
  }
  const normalizedSlot = normalizeMoveSlot(slot);
  if (!normalizedSlot) return { ok: false, reason: `unknown move slot: ${slot}` };
  draft.wrestler.moveset ??= {};
  draft.wrestler.moveset[normalizedSlot] ??= [];
  if (!draft.wrestler.moveset[normalizedSlot].includes(moveId)) draft.wrestler.moveset[normalizedSlot].push(moveId);
  draft.dirty = true;
  return { ok: true, slot: normalizedSlot, moveId };
}

export function clampAiPersonality(draft) {
  draft.wrestler.stats ??= {};
  for (const stat of ['aggression', 'patience', 'riskTaking', 'showmanship', 'dirtyTactics', 'comebackFactor', 'discipline']) {
    if (draft.wrestler.stats[stat] !== undefined) draft.wrestler.stats[stat] = clampNumber(draft.wrestler.stats[stat], 0, 100);
  }
  draft.wrestler.aiPersonality ??= {};
  for (const field of ['riskTolerance', 'staminaConservation', 'tauntSafety', 'finishUrgency', 'dirtyTacticsLikelihood']) {
    if (draft.wrestler.aiPersonality[field] !== undefined) draft.wrestler.aiPersonality[field] = clampNumber(draft.wrestler.aiPersonality[field], 0, 100);
  }
  draft.dirty = true;
  return draft;
}

export function ensureAppearanceDefaults(draft) {
  draft.wrestler.appearance = {
    ...defaultAppearance(draft.wrestler.name),
    ...(draft.wrestler.appearance ?? {})
  };
  return draft.wrestler.appearance;
}

export function validateWrestlerDraft(content, draft, options = {}) {
  const wrestler = draft?.wrestler ?? draft ?? {};
  const errors = [];
  const warnings = [];
  const moveIds = new Set(content.moves.map((move) => move.id));
  const baseIds = new Set(content.wrestlers.filter((item) => item.contentSource !== LOCAL_PACK_ID).map((item) => item.id));

  for (const field of REQUIRED_DRAFT_FIELDS) {
    if (wrestler[field] === undefined || wrestler[field] === null) errors.push(`${field} is required`);
  }
  if (!String(wrestler.name ?? '').trim()) errors.push('name is required');
  if (!String(wrestler.id ?? '').trim()) errors.push('id is required');
  if (wrestler.id && !/^custom_[a-z][a-z0-9_]*$/.test(wrestler.id) && !options.allowExistingId) errors.push(`custom wrestler id must start with custom_: ${wrestler.id}`);
  if (baseIds.has(wrestler.id) && wrestler.id !== options.editingId) errors.push(`custom wrestler id collides with base roster id: ${wrestler.id}`);
  if (wrestler.alignment && !ALIGNMENTS.has(wrestler.alignment)) errors.push(`unknown alignment: ${wrestler.alignment}`);
  if (wrestler.style && !STYLE_OPTIONS.has(wrestler.style)) warnings.push(`unusual style value: ${wrestler.style}`);
  if (wrestler.weightClass && !WEIGHT_CLASSES.has(wrestler.weightClass)) warnings.push(`unusual weight class: ${wrestler.weightClass}`);

  validateProtectedText('custom wrestler identity', [wrestler.id, wrestler.name, wrestler.nickname, wrestler.bio], errors);
  validateStats(wrestler, errors);
  validateMoveset(content, wrestler, moveIds, errors, warnings, options);

  const budget = buildStatBudget({ wrestler });
  if (budget.overBudget) warnings.push(`Stat budget ${budget.total} exceeds recommended maximum ${budget.recommendedMax}.`);
  if ((wrestler.style === 'technician' || wrestler.style === 'shooter') && Number(wrestler.stats?.submissions ?? 0) < 45) warnings.push('Technical styles usually need a stronger submissions stat.');
  if (Number(wrestler.stats?.dirtyTactics ?? 0) > 75 && wrestler.alignment === 'face') warnings.push('High dirty tactics conflicts with face alignment.');

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    budget
  };
}

export function exportDraftJson(draft) {
  const wrestler = stripRuntimeFields(draft.wrestler);
  return JSON.stringify({ schemaVersion: 1, ...wrestler }, null, 2);
}

export function importDraftJson(content, jsonText, options = {}) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    return { ok: false, errors: [`Invalid JSON: ${error.message}`], warnings: [] };
  }
  const wrestler = stripRuntimeFields(parsed);
  wrestler.contentSource = LOCAL_PACK_ID;
  wrestler.appearance = { ...defaultAppearance(wrestler.name), ...(wrestler.appearance ?? {}) };
  const draft = makeDraft(wrestler, 'imported_json');
  const report = validateWrestlerDraft(content, draft, { ...options, allowExistingId: false });
  if (!report.valid) return { ok: false, errors: report.errors, warnings: report.warnings, draft };
  return { ok: true, errors: [], warnings: report.warnings, draft };
}

export async function createLocalCustomPack(root) {
  const packRoot = join(root, 'content_packs', LOCAL_PACK_ID);
  const wrestlerDir = join(packRoot, 'wrestlers');
  const manifestPath = join(packRoot, 'manifest.json');
  const wrestlersPath = join(wrestlerDir, 'custom_wrestlers.json');
  await mkdir(wrestlerDir, { recursive: true });
  await writeJsonIfMissing(manifestPath, localManifest());
  await writeJsonIfMissing(wrestlersPath, { schemaVersion: 1, wrestlers: [] });
  return { packRoot, manifestPath, wrestlersPath };
}

export async function saveWrestlerToLocalPack(content, root, draft, options = {}) {
  const pack = await createLocalCustomPack(root);
  const report = validateWrestlerDraft(content, draft, { editingId: options.editingId });
  if (!report.valid) return { ok: false, errors: report.errors, warnings: report.warnings };
  const file = await readCustomWrestlerFile(pack.wrestlersPath);
  const existingIndex = file.wrestlers.findIndex((wrestler) => wrestler.id === draft.wrestler.id);
  if (existingIndex >= 0 && options.editingId !== draft.wrestler.id) {
    return { ok: false, errors: [`custom wrestler id already exists: ${draft.wrestler.id}`], warnings: report.warnings };
  }
  const saved = stripRuntimeFields(draft.wrestler);
  saved.contentSource = LOCAL_PACK_ID;
  if (existingIndex >= 0) file.wrestlers[existingIndex] = saved;
  else file.wrestlers.push(saved);
  await atomicWriteJson(pack.wrestlersPath, file);
  draft.dirty = false;
  draft.source = 'editing_custom';
  return { ok: true, errors: [], warnings: report.warnings, wrestler: saved, path: pack.wrestlersPath };
}

export async function loadLocalCustomPack(content, root) {
  const pack = await createLocalCustomPack(root);
  const warnings = [];
  const errors = [];
  let manifest = {};
  let file = { schemaVersion: 1, wrestlers: [] };
  try {
    manifest = JSON.parse(await readFile(pack.manifestPath, 'utf8'));
    file = await readCustomWrestlerFile(pack.wrestlersPath);
  } catch (error) {
    errors.push(`Unable to read local custom pack: ${error.message}`);
  }
  const validWrestlers = [];
  const seenCustom = new Set();
  for (const wrestler of file.wrestlers ?? []) {
    const draft = makeDraft({ ...wrestler, contentSource: LOCAL_PACK_ID }, 'editing_custom');
    const report = validateWrestlerDraft(content, draft, { editingId: wrestler.id });
    if (seenCustom.has(wrestler.id)) report.errors.push(`duplicate custom wrestler id: ${wrestler.id}`);
    seenCustom.add(wrestler.id);
    if (report.valid) validWrestlers.push({ ...stripRuntimeFields(wrestler), contentSource: LOCAL_PACK_ID });
    else warnings.push(`Skipped invalid custom wrestler ${wrestler.id ?? '<missing id>'}: ${report.errors.join('; ')}`);
  }
  return {
    valid: errors.length === 0,
    manifest,
    wrestlers: validWrestlers,
    warnings,
    errors,
    paths: pack
  };
}

export function mergeCustomWrestlers(content, customPack) {
  const baseIds = new Set(content.wrestlers.map((wrestler) => wrestler.id));
  const custom = [];
  for (const wrestler of customPack.wrestlers ?? []) {
    if (baseIds.has(wrestler.id)) continue;
    custom.push({ ...wrestler, contentSource: LOCAL_PACK_ID });
  }
  return {
    ...content,
    wrestlers: [
      ...content.wrestlers.map((wrestler) => ({ ...wrestler, contentSource: wrestler.contentSource ?? 'base' })),
      ...custom
    ],
    customWarnings: customPack.warnings ?? [],
    customErrors: customPack.errors ?? []
  };
}

export function buildExhibitionRoster(content) {
  return content.wrestlers.map((wrestler) => ({
    id: wrestler.id,
    name: wrestler.name,
    style: wrestler.style,
    source: wrestler.contentSource ?? 'base',
    sourceLabel: wrestler.contentSource === LOCAL_PACK_ID ? 'Local Custom' : 'Base'
  }));
}

export function buildCreatorPreview(content, draft) {
  const report = validateWrestlerDraft(content, draft);
  const moveMap = new Map(content.moves.map((move) => [move.id, move]));
  const moveIds = [...Object.values(draft.wrestler.moveset ?? {}).flat(), draft.wrestler.signature, draft.wrestler.finisher].filter(Boolean);
  return {
    id: draft.wrestler.id,
    name: draft.wrestler.name,
    nickname: draft.wrestler.nickname,
    style: draft.wrestler.style,
    alignment: draft.wrestler.alignment,
    stats: keyStats(draft.wrestler.stats ?? {}),
    moves: [...new Set(moveIds)].map((moveId) => ({ id: moveId, name: moveMap.get(moveId)?.displayName ?? moveId })),
    personality: {
      aggression: draft.wrestler.stats?.aggression,
      patience: draft.wrestler.stats?.patience,
      riskTaking: draft.wrestler.stats?.riskTaking,
      discipline: draft.wrestler.stats?.discipline,
      preferredPace: draft.wrestler.preferredPace
    },
    appearance: ensureAppearanceDefaults(draft),
    validation: report,
    poses: ['idle', 'strike_startup', 'grapple_start', 'move_impact', 'victory']
  };
}

export function buildValidationPanel(report) {
  return {
    title: report.valid ? 'Draft Valid' : 'Draft Needs Work',
    errors: report.errors ?? [],
    warnings: report.warnings ?? [],
    canSave: Boolean(report.valid)
  };
}

export async function validateLocalCustomPack(content, root) {
  const baseReport = validateContent(content);
  const custom = await loadLocalCustomPack(content, root);
  return {
    baseValid: baseReport.valid,
    base: baseReport,
    custom: {
      valid: custom.errors.length === 0,
      manifest: custom.manifest,
      wrestlers: custom.wrestlers,
      errors: custom.errors,
      warnings: custom.warnings
    }
  };
}

function makeDraft(wrestler, source) {
  const draft = {
    source,
    dirty: false,
    wrestler: structuredClone(wrestler),
    validation: { valid: false, errors: [], warnings: [] }
  };
  ensureAppearanceDefaults(draft);
  return draft;
}

function defaultAppearance(displayName) {
  const initials = String(displayName ?? 'Custom Wrestler')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'CW';
  return {
    primaryColor: '#5f7fbf',
    secondaryColor: '#d8b45f',
    silhouetteType: 'balanced',
    initials
  };
}

function ensureMoveFallbacks(content, wrestler) {
  const moveIds = new Set(content.moves.map((move) => move.id));
  for (const group of Object.keys(wrestler.moveset)) {
    wrestler.moveset[group] = wrestler.moveset[group].filter((moveId) => moveIds.has(moveId));
  }
  if (!moveIds.has(wrestler.signature)) wrestler.signature = wrestler.moveset.medium[0] ?? wrestler.moveset.weak[0] ?? '';
  if (!moveIds.has(wrestler.finisher)) wrestler.finisher = wrestler.moveset.strong[0] ?? wrestler.signature;
}

function validateStats(wrestler, errors) {
  for (const stat of STAT_FIELDS) {
    const value = wrestler.stats?.[stat];
    if (typeof value !== 'number' || Number.isNaN(value)) {
      errors.push(`stats.${stat} must be a number`);
    } else if (value < 0 || value > 100) {
      errors.push(`stats.${stat} must be between 0 and 100`);
    }
  }
}

function validateMoveset(content, wrestler, moveIds, errors, warnings, options) {
  const moveset = wrestler.moveset ?? {};
  const allMoves = Object.values(moveset).flat().filter(Boolean);
  for (const moveId of allMoves) {
    if (!moveIds.has(moveId)) errors.push(`moveset references unknown move id: ${moveId}`);
  }
  if ((moveset.strikes ?? []).length < 1) errors.push('moveset requires at least one strike');
  if ((moveset.weak ?? []).length + (moveset.medium ?? []).length < 1) errors.push('moveset requires at least one weak or medium grapple');
  if ((moveset.strong ?? []).length < 1 && !wrestler.signature) errors.push('moveset requires at least one strong or signature move');
  for (const role of ['signature', 'finisher']) {
    const moveId = wrestler[role];
    if (!moveIds.has(moveId)) {
      errors.push(`${role} references unknown move id: ${moveId}`);
      continue;
    }
    if (!allMoves.includes(moveId)) {
      if (options.autoAddSignatureFinisher) {
        const slot = slotForMove(content.moves.find((move) => move.id === moveId));
        wrestler.moveset[slot] ??= [];
        if (!wrestler.moveset[slot].includes(moveId)) wrestler.moveset[slot].push(moveId);
        warnings.push(`auto-added ${role} move ${moveId} to ${slot}`);
      } else {
        warnings.push(`${role} move ${moveId} is not currently assigned in moveset`);
      }
    }
  }
}

function normalizeMoveSlot(slot) {
  const normalized = String(slot ?? '').toLowerCase();
  if (['strike', 'strikes'].includes(normalized)) return 'strikes';
  if (['weak', 'medium', 'strong', 'submissions'].includes(normalized)) return normalized;
  if (normalized === 'submission') return 'submissions';
  return '';
}

function slotForMove(move = {}) {
  const category = String(move.category ?? '');
  if (category.startsWith('strike')) return 'strikes';
  if (category.includes('weak')) return 'weak';
  if (category.includes('medium')) return 'medium';
  if (category.includes('submission')) return 'submissions';
  return 'strong';
}

function validateProtectedText(label, values, errors) {
  const joined = values.filter(Boolean).join(' ');
  for (const pattern of PROTECTED_NAME_PATTERNS) {
    if (pattern.test(joined)) errors.push(`${label} matches protected name pattern: ${pattern}`);
  }
}

function stripRuntimeFields(wrestler) {
  const copy = structuredClone(wrestler);
  for (const key of ['runtime', 'event_log', 'eventLog', 'debug', 'debugPayload', 'current_state', 'current_move_id']) delete copy[key];
  return copy;
}

function keyStats(stats) {
  return {
    strength: stats.strength,
    endurance: stats.endurance,
    grapplePower: stats.grapplePower,
    strikingPower: stats.strikingPower,
    submissions: stats.submissions,
    recovery: stats.recovery
  };
}

function localManifest() {
  return {
    id: LOCAL_PACK_ID,
    displayName: 'Local Custom Content',
    version: '0.1.0',
    schemaVersion: 1,
    author: 'Local Player',
    description: 'User-created fictional wrestlers saved outside base content.',
    contentType: LOCAL_PACK_ID,
    dependencies: ['ringcraft_base'],
    loadOrder: 100,
    files: {
      wrestlers: ['wrestlers/custom_wrestlers.json']
    }
  };
}

async function writeJsonIfMissing(path, payload) {
  try {
    await readFile(path, 'utf8');
  } catch {
    await atomicWriteJson(path, payload);
  }
}

async function readCustomWrestlerFile(path) {
  const parsed = JSON.parse(await readFile(path, 'utf8'));
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.wrestlers)) return { schemaVersion: 1, wrestlers: [] };
  return parsed;
}

async function atomicWriteJson(path, payload) {
  await mkdir(join(path, '..'), { recursive: true });
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  await rename(tempPath, path);
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, Number(value ?? 0)));
}
