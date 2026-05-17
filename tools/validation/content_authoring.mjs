import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAT_FIELDS, validateContent } from './content_validator.mjs';

const REQUIRED_MANIFEST_FIELDS = [
  'id',
  'displayName',
  'version',
  'schemaVersion',
  'author',
  'description',
  'contentType',
  'dependencies',
  'loadOrder',
  'files'
];

const REQUIRED_WRESTLER_FIELDS = [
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

export async function loadAuthoringContent(projectRootUrlOrPath) {
  const projectRoot = normalizeRoot(projectRootUrlOrPath);
  const manifestFile = JSON.parse(await readFile(join(projectRoot, 'data', 'base_manifest.json'), 'utf8'));
  const [bindings, poses, cues] = await Promise.all([
    readPresentationFile(projectRoot, 'move_presentation_bindings.json', 'movePresentationBindings'),
    readPresentationFile(projectRoot, 'pose_presets.json', 'posePresets'),
    readPresentationFile(projectRoot, 'impact_cues.json', 'impactCues')
  ]);
  const contentPacks = manifestFile.contentPacks ?? [];
  return {
    schemaVersion: manifestFile.schemaVersion,
    manifests: contentPacks,
    manifest: contentPacks[0] ?? null,
    presentation: {
      schemaVersion: 1,
      movePresentationBindings: bindings,
      posePresets: poses,
      impactCues: cues
    }
  };
}

export function validateContentManifests(manifests = [], { projectRoot = null } = {}) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  for (const manifest of manifests) {
    for (const field of REQUIRED_MANIFEST_FIELDS) {
      if (manifest?.[field] === undefined || manifest?.[field] === null) {
        errors.push(`Content manifest ${manifest?.id ?? '<missing id>'} is missing required field: ${field}`);
      }
    }
    if (manifest?.schemaVersion !== 1) errors.push(`Content manifest ${manifest?.id ?? '<missing id>'} uses unsupported schemaVersion: ${manifest?.schemaVersion}`);
    if (seen.has(manifest?.id)) errors.push(`Duplicate content pack id: ${manifest.id}`);
    if (manifest?.id) seen.add(manifest.id);
    for (const dependency of manifest?.dependencies ?? []) {
      if (!seen.has(dependency) && dependency !== manifest.id) warnings.push(`Content manifest ${manifest.id} depends on ${dependency}; load order must provide it.`);
    }
    if (projectRoot) {
      for (const fileList of Object.values(manifest?.files ?? {})) {
        for (const relativePath of fileList ?? []) {
          if (typeof relativePath !== 'string' || relativePath.length === 0) errors.push(`Content manifest ${manifest.id} has an invalid file path.`);
        }
      }
    }
  }
  return { valid: errors.length === 0, errors, warnings };
}

export function validatePresentationData(presentation, moves = []) {
  const errors = [];
  const warnings = [];
  const moveIds = new Set(moves.map((move) => move.id));
  const poseIds = new Set((presentation.posePresets ?? []).map((pose) => pose.id));
  const cueIds = new Set((presentation.impactCues ?? []).map((cue) => cue.id));
  const bindingIds = new Set((presentation.movePresentationBindings ?? []).map((binding) => binding.id).filter(Boolean));
  const specificBindings = new Set();

  for (const binding of presentation.movePresentationBindings ?? []) {
    const moveId = binding.moveId;
    if (moveId !== '*' && !moveIds.has(moveId)) errors.push(`Presentation binding references unknown move id: ${moveId}`);
    if (moveId !== '*') specificBindings.add(moveId);
    for (const key of ['startupPose', 'executionPose', 'impactPose', 'recoveryPose', 'defenderSellPose']) {
      if (!poseIds.has(binding[key])) errors.push(`Presentation binding ${moveId} references unknown pose preset id: ${binding[key]}`);
    }
    if (!cueIds.has(binding.impactCueId)) errors.push(`Presentation binding ${moveId} references unknown impact cue id: ${binding.impactCueId}`);
    if (binding.fallbackBindingId && !bindingIds.has(binding.fallbackBindingId)) errors.push(`Presentation binding ${moveId} references unknown fallback binding id: ${binding.fallbackBindingId}`);
  }

  for (const move of moves) {
    if (!specificBindings.has(move.id) && !bindingIds.has('fallback_grapple')) warnings.push(`Move ${move.id} uses fallback presentation binding.`);
  }

  for (const pose of presentation.posePresets ?? []) {
    if (pose.fallbackPoseId && !poseIds.has(pose.fallbackPoseId)) errors.push(`Pose preset ${pose.id} references unknown fallback pose id: ${pose.fallbackPoseId}`);
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function buildRosterRepository(wrestlers = []) {
  return makeRepository(wrestlers, 'wrestler', (item) => item.name ?? item.id);
}

export function buildMoveRepository(moves = []) {
  return {
    ...makeRepository(moves, 'move', (item) => item.displayName ?? item.id),
    getFallback() {
      return moves.find((move) => move.id === 'jab_feint_palm') ?? moves[0] ?? {};
    },
    has(id) {
      return moves.some((move) => move.id === id);
    }
  };
}

export function buildRulesRepository(rules = []) {
  return makeRepository(rules, 'ruleset', (item) => item.displayName ?? item.id, 'standard_singles');
}

export function buildArenaRepository(arenas = []) {
  return makeRepository(arenas, 'arena', (item) => item.displayName ?? item.id, 'foundry_hall');
}

export function buildPresentationBindingRepository(presentation) {
  const bindings = presentation.movePresentationBindings ?? [];
  const fallback = bindings.find((binding) => binding.id === 'fallback_grapple') ?? bindings.find((binding) => binding.moveId === '*') ?? {};
  return {
    list() {
      return bindings.filter((binding) => binding.moveId !== '*').toSorted((a, b) => a.moveId.localeCompare(b.moveId));
    },
    get(moveId) {
      return bindings.find((binding) => binding.moveId === moveId) ?? fallback;
    },
    getFallback() {
      return fallback;
    }
  };
}

export function resolvePosePreset(presentation, poseId) {
  const poses = presentation.posePresets ?? [];
  return poses.find((pose) => pose.id === poseId) ?? poses.find((pose) => pose.id === 'idle') ?? {};
}

export function resolveImpactCue(presentation, cueId) {
  const cues = presentation.impactCues ?? [];
  return cues.find((cue) => cue.id === cueId) ?? cues.find((cue) => cue.id === 'light_hit') ?? {};
}

export function buildExhibitionSetup(content, options = {}) {
  return {
    screen: 'exhibition_setup',
    mode: options.mode ?? 'player_vs_cpu',
    playerId: options.playerId ?? content.wrestlers[0]?.id ?? '',
    opponentId: options.opponentId ?? content.wrestlers[1]?.id ?? content.wrestlers[0]?.id ?? '',
    arenaId: options.arenaId ?? content.arenas[0]?.id ?? '',
    rulesetId: options.rulesetId ?? content.rules[0]?.id ?? '',
    seed: options.seed ?? 12345,
    rosterIds: content.wrestlers.map((wrestler) => wrestler.id),
    arenaIds: content.arenas.map((arena) => arena.id),
    rulesetIds: content.rules.map((ruleset) => ruleset.id)
  };
}

export function cycleExhibitionSelection(setup, field, direction) {
  const delta = direction >= 0 ? 1 : -1;
  if (field === 'mode') {
    setup.mode = setup.mode === 'player_vs_cpu' ? 'cpu_vs_cpu_debug' : 'player_vs_cpu';
    return setup;
  }
  if (field === 'player') {
    setup.playerId = cycleId(setup.rosterIds, setup.playerId, delta, setup.opponentId);
    return setup;
  }
  if (field === 'opponent') {
    setup.opponentId = cycleId(setup.rosterIds, setup.opponentId, delta, setup.playerId);
    return setup;
  }
  if (field === 'arena') {
    setup.arenaId = cycleId(setup.arenaIds, setup.arenaId, delta);
    return setup;
  }
  if (field === 'rules') {
    setup.rulesetId = cycleId(setup.rulesetIds, setup.rulesetId, delta);
    return setup;
  }
  if (field === 'seed') {
    setup.seed = Math.max(1, Number(setup.seed) + delta);
  }
  return setup;
}

export function buildWrestlerDetail(content, wrestlerId) {
  const wrestler = content.wrestlers.find((item) => item.id === wrestlerId) ?? content.wrestlers[0] ?? {};
  const moveById = new Map(content.moves.map((move) => [move.id, move]));
  return {
    id: wrestler.id,
    name: wrestler.name,
    nickname: wrestler.nickname,
    style: wrestler.style,
    alignment: wrestler.alignment,
    bio: wrestler.bio,
    keyStats: {
      strength: wrestler.stats?.strength,
      endurance: wrestler.stats?.endurance,
      grapplePower: wrestler.stats?.grapplePower,
      strikingPower: wrestler.stats?.strikingPower,
      submissions: wrestler.stats?.submissions
    },
    signatureId: wrestler.signature,
    signatureName: moveById.get(wrestler.signature)?.displayName ?? wrestler.signature,
    finisherId: wrestler.finisher,
    finisherName: moveById.get(wrestler.finisher)?.displayName ?? wrestler.finisher
  };
}

export function buildRulesSummary(content, rulesetId) {
  const ruleset = content.rules.find((item) => item.id === rulesetId) ?? content.rules[0] ?? {};
  return {
    id: ruleset.id,
    displayName: ruleset.displayName ?? ruleset.id,
    winByPinfall: Boolean(ruleset.winByPinfall),
    winBySubmission: Boolean(ruleset.winBySubmission),
    ropeBreaks: Boolean(ruleset.ropeBreaks),
    timeLimitSeconds: Number(ruleset.timeLimitSeconds ?? 0),
    countOutEnabled: Boolean(ruleset.winByCountOut),
    ringOutCount: Number(ruleset.ringOutCount ?? 0),
    allowDirtyTactics: Boolean(ruleset.allowDirtyTactics)
  };
}

export function exportWrestlerJson(content, wrestlerId) {
  const wrestler = content.wrestlers.find((item) => item.id === wrestlerId);
  if (!wrestler) throw new Error(`Unknown wrestler id: ${wrestlerId}`);
  return JSON.stringify({ schemaVersion: 1, ...wrestler }, null, 2);
}

export function importWrestlerJson(content, jsonText, { allowDuplicate = false } = {}) {
  let wrestler;
  try {
    wrestler = JSON.parse(jsonText);
  } catch (error) {
    return { valid: false, errors: [`Invalid wrestler JSON: ${error.message}`], warnings: [] };
  }
  const errors = [];
  const warnings = [];
  const moveIds = new Set(content.moves.map((move) => move.id));

  for (const field of REQUIRED_WRESTLER_FIELDS) {
    if (wrestler[field] === undefined || wrestler[field] === null) errors.push(`Imported wrestler ${wrestler.id ?? '<missing id>'} is missing required field: ${field}`);
  }
  if (!allowDuplicate && content.wrestlers.some((item) => item.id === wrestler.id)) errors.push(`Imported wrestler id already exists: ${wrestler.id}`);
  for (const stat of STAT_FIELDS) {
    const value = wrestler.stats?.[stat];
    if (typeof value !== 'number' || value < 0 || value > 100) errors.push(`Imported wrestler ${wrestler.id ?? '<missing id>'} stats.${stat} must be between 0 and 100`);
  }
  for (const moveId of [...Object.values(wrestler.moveset ?? {}).flat(), wrestler.signature, wrestler.finisher].filter(Boolean)) {
    if (!moveIds.has(moveId)) errors.push(`Imported wrestler ${wrestler.id ?? '<missing id>'} references unknown move id: ${moveId}`);
  }

  return { valid: errors.length === 0, errors, warnings, wrestler: errors.length === 0 ? wrestler : null };
}

export function buildContentToolsSummary(content, authoring) {
  const presentationResult = validatePresentationData(authoring.presentation, content.moves);
  const manifestResult = validateContentManifests(authoring.manifests);
  return {
    contentPacks: authoring.manifests.map((manifest) => ({ id: manifest.id, displayName: manifest.displayName, version: manifest.version, contentType: manifest.contentType })),
    counts: {
      wrestlers: content.wrestlers.length,
      moves: content.moves.length,
      arenas: content.arenas.length,
      rulesets: content.rules.length,
      presentationBindings: authoring.presentation.movePresentationBindings.filter((binding) => binding.moveId !== '*').length,
      posePresets: authoring.presentation.posePresets.length,
      impactCues: authoring.presentation.impactCues.length
    },
    validation: {
      valid: presentationResult.valid && manifestResult.valid && validateContent(content).valid,
      errors: [...presentationResult.errors, ...manifestResult.errors, ...validateContent(content).errors],
      warnings: [...presentationResult.warnings, ...manifestResult.warnings]
    },
    actions: [
      { id: 'export_wrestler', label: 'Export Wrestler', enabled: false, note: 'Future creator UI' },
      { id: 'import_wrestler', label: 'Validate Import', enabled: false, note: 'Future creator UI' }
    ]
  };
}

export function buildBalanceReport(rows, thresholds = {}) {
  const total = rows.length;
  const durations = rows.map((row) => Number(row.durationSeconds ?? 0)).sort((a, b) => a - b);
  const finishDistribution = {};
  const winCounts = {};
  const styleOutcomes = {};
  const moveCounts = new Map();
  const warnings = [];

  for (const row of rows) {
    finishDistribution[row.finishType ?? 'unknown'] = (finishDistribution[row.finishType ?? 'unknown'] ?? 0) + 1;
    if (row.winner) winCounts[row.winner] = (winCounts[row.winner] ?? 0) + 1;
    const styleKey = `${row.wrestlerA ?? row.wrestler_a ?? 'a'}_vs_${row.wrestlerB ?? row.wrestler_b ?? 'b'}`;
    styleOutcomes[styleKey] = (styleOutcomes[styleKey] ?? 0) + 1;
    for (const move of row.topMoves ?? []) moveCounts.set(move.moveId, (moveCounts.get(move.moveId) ?? 0) + Number(move.count ?? 0));
  }

  const drawRate = total === 0 ? 0 : rows.filter((row) => row.isDraw).length / total;
  const excessiveDrawThreshold = Number(thresholds.drawRateWarning ?? 0.65);
  if (drawRate > excessiveDrawThreshold) warnings.push(`Draw rate ${(drawRate * 100).toFixed(1)}% exceeds threshold ${(excessiveDrawThreshold * 100).toFixed(1)}%.`);

  const excessiveReversalThreshold = Number(thresholds.excessiveReversals ?? 75);
  for (const row of rows) {
    if (Number(row.reversals ?? 0) > excessiveReversalThreshold) warnings.push(`Match seed ${row.seed ?? 'unknown'} has excessive reversals: ${row.reversals}.`);
  }

  const moveFrequency = [...moveCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([moveId, count]) => ({ moveId, count }));

  return {
    generatedAt: 'deterministic',
    config: {
      seed: thresholds.seed ?? null,
      matches: total,
      drawRateWarning: excessiveDrawThreshold,
      excessiveReversals: excessiveReversalThreshold
    },
    totalMatches: total,
    finishDistribution,
    winRateByWrestler: Object.fromEntries(Object.entries(winCounts).map(([id, wins]) => [id, round3(wins / Math.max(1, total))])),
    averageDurationSeconds: round3(avg(durations)),
    medianDurationSeconds: round3(median(durations)),
    nearFallsPerMatch: round3(avg(rows.map((row) => row.nearFalls ?? 0))),
    ropeBreaksPerMatch: round3(avg(rows.map((row) => row.ropeBreaks ?? 0))),
    submissionsPerMatch: round3(avg(rows.map((row) => row.submissions ?? 0))),
    pinAttemptsPerMatch: round3(avg(rows.map((row) => row.pinAttempts ?? 0))),
    reversalFrequency: round3(avg(rows.map((row) => row.reversals ?? 0))),
    drawRate: round3(drawRate),
    styleVsStyleOutcomes: styleOutcomes,
    ratingProxyAverage: round3(avg(rows.map((row) => row.matchRatingProxy ?? 0))),
    moveFrequency,
    outliers: {
      tooShort: rows.filter((row) => Number(row.durationSeconds ?? 0) < Number(thresholds.tooShortSeconds ?? 90)).map(outlierDigest),
      tooLong: rows.filter((row) => row.isDraw || Number(row.durationSeconds ?? 0) > Number(thresholds.tooLongSeconds ?? 720)).map(outlierDigest),
      excessiveReversals: rows.filter((row) => Number(row.reversals ?? 0) > excessiveReversalThreshold).map(outlierDigest),
      lowActionRate: rows.filter((row) => Number(row.totalEvents ?? 0) / Math.max(1, Number(row.durationSeconds ?? 1)) < Number(thresholds.lowActionRate ?? 2)).map(outlierDigest),
      repeatedMoveUse: moveFrequency.filter((move) => move.count > Number(thresholds.moveSpamThreshold ?? 8))
    },
    warnings
  };
}

export async function writeBalanceReport(report, outputJsonPath, outputCsvPath) {
  await mkdir(dirname(outputJsonPath), { recursive: true });
  await writeFile(outputJsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  if (outputCsvPath) {
    await writeFile(outputCsvPath, balanceReportCsv(report), 'utf8');
  }
}

export function balanceReportCsv(report) {
  const lines = ['metric,value'];
  lines.push(`totalMatches,${report.totalMatches}`);
  lines.push(`averageDurationSeconds,${report.averageDurationSeconds}`);
  lines.push(`medianDurationSeconds,${report.medianDurationSeconds}`);
  lines.push(`drawRate,${report.drawRate}`);
  lines.push(`ratingProxyAverage,${report.ratingProxyAverage}`);
  for (const [finishType, count] of Object.entries(report.finishDistribution)) lines.push(`finish:${finishType},${count}`);
  return `${lines.join('\n')}\n`;
}

function makeRepository(items, kind, sortLabel, fallbackId = '') {
  const byId = new Map(items.map((item) => [item.id, item]));
  const fallback = (fallbackId ? byId.get(fallbackId) : null) ?? items[0] ?? {};
  return {
    kind,
    get(id) {
      return byId.get(id) ?? fallback;
    },
    list() {
      return [...items].sort((a, b) => String(sortLabel(a)).localeCompare(String(sortLabel(b))));
    },
    has(id) {
      return byId.has(id);
    },
    getFallback() {
      return fallback;
    },
    warnings: []
  };
}

async function readPresentationFile(projectRoot, fileName, key) {
  const parsed = JSON.parse(await readFile(join(projectRoot, 'data', 'presentation', fileName), 'utf8'));
  if (parsed.schemaVersion !== 1) throw new Error(`${fileName} uses unsupported schemaVersion ${parsed.schemaVersion}`);
  if (!Array.isArray(parsed[key])) throw new Error(`${fileName} must contain ${key}`);
  return parsed[key];
}

function normalizeRoot(value) {
  return value instanceof URL ? fileURLToPath(value) : value;
}

function cycleId(ids, currentId, delta, blockedId = '') {
  if (!ids.length) return currentId;
  let index = Math.max(0, ids.indexOf(currentId));
  for (let attempts = 0; attempts < ids.length; attempts += 1) {
    index = (index + delta + ids.length) % ids.length;
    if (ids[index] !== blockedId || ids.length <= 1) return ids[index];
  }
  return currentId;
}

function outlierDigest(row) {
  return {
    seed: row.seed,
    wrestlerA: row.wrestlerA ?? row.wrestler_a,
    wrestlerB: row.wrestlerB ?? row.wrestler_b,
    finishType: row.finishType,
    durationSeconds: row.durationSeconds,
    reversals: row.reversals,
    totalEvents: row.totalEvents
  };
}

function avg(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + Number(value ?? 0), 0) / values.length;
}

function median(values) {
  if (!values.length) return 0;
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 0 ? (values[middle - 1] + values[middle]) / 2 : values[middle];
}

function round3(value) {
  return Number(Number(value ?? 0).toFixed(3));
}
