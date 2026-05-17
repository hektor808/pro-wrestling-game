import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAuthoringContent, validateContentManifests, validatePresentationData } from './content_authoring.mjs';

export const STAT_FIELDS = [
  'strength',
  'agility',
  'endurance',
  'toughness',
  'recovery',
  'strikingPower',
  'grapplePower',
  'throwPower',
  'speed',
  'balance',
  'flexibility',
  'chainWrestling',
  'submissions',
  'reversals',
  'pinning',
  'ropeAwareness',
  'ringAwareness',
  'counterTiming',
  'limbTargeting',
  'matWrestling',
  'aerialSkill',
  'aggression',
  'patience',
  'showmanship',
  'resilience',
  'riskTaking',
  'dirtyTactics',
  'crowdPlay',
  'comebackFactor',
  'focus',
  'discipline'
];

export const PROTECTED_NAME_PATTERNS = [
  /\bhulk\s+hogan\b/i,
  /\bjohn\s+cena\b/i,
  /\broman\s+reigns\b/i,
  /\bundertaker\b/i,
  /\bkenny\s+omega\b/i,
  /\bfire\s*pro\b/i,
  /\bwwe\b/i,
  /\baew\b/i,
  /\bwrestlemania\b/i,
  /\bsmackdown\b/i,
  /\braw\s+is\s+war\b/i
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

const REQUIRED_MOVE_FIELDS = [
  'id',
  'displayName',
  'category',
  'tags',
  'requiredPosition',
  'targetPosition',
  'attackerStartState',
  'defenderStartState',
  'weightClassCompatibility',
  'styleAffinity',
  'combat',
  'timing',
  'animation',
  'requirements',
  'ai'
];

export async function loadBaseContent(projectRootUrlOrPath) {
  const projectRoot = normalizeRoot(projectRootUrlOrPath);
  const [wrestlers, moves, rules, arenas, authoring] = await Promise.all([
    loadCollection(join(projectRoot, 'data', 'wrestlers'), 'wrestlers'),
    loadCollection(join(projectRoot, 'data', 'moves'), 'moves'),
    loadCollection(join(projectRoot, 'data', 'rules'), 'rules'),
    loadCollection(join(projectRoot, 'data', 'arenas'), 'arenas'),
    loadAuthoringContent(projectRoot)
  ]);

  return {
    schemaVersion: 1,
    wrestlers,
    moves,
    rules,
    arenas,
    manifest: authoring.manifest,
    manifests: authoring.manifests,
    presentation: authoring.presentation
  };
}

export function validateContent(content) {
  const errors = [];
  const warnings = [];
  const normalized = {
    schemaVersion: content?.schemaVersion ?? 0,
    wrestlers: Array.isArray(content?.wrestlers) ? content.wrestlers : [],
    moves: Array.isArray(content?.moves) ? content.moves : [],
    rules: Array.isArray(content?.rules) ? content.rules : [],
    arenas: Array.isArray(content?.arenas) ? content.arenas : [],
    manifests: Array.isArray(content?.manifests) ? content.manifests : [],
    presentation: content?.presentation ?? null
  };

  if (normalized.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion: ${normalized.schemaVersion}`);
  }

  validateIds('wrestler', normalized.wrestlers, errors);
  validateIds('move', normalized.moves, errors);
  validateIds('rules', normalized.rules, errors);
  validateIds('arena', normalized.arenas, errors);
  validateMoves(normalized.moves, errors);
  validateWrestlers(normalized.wrestlers, new Set(normalized.moves.map((move) => move.id)), errors);
  validateRules(normalized.rules, errors);
  validateArenas(normalized.arenas, errors);
  if (normalized.manifests.length > 0) {
    const manifestResult = validateContentManifests(normalized.manifests);
    errors.push(...manifestResult.errors);
    warnings.push(...manifestResult.warnings);
  }
  if (normalized.presentation != null) {
    const presentationResult = validatePresentationData(normalized.presentation, normalized.moves);
    errors.push(...presentationResult.errors);
    warnings.push(...presentationResult.warnings);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

export function summarizeContent(content) {
  return {
    wrestlers: content.wrestlers.length,
    moves: content.moves.length,
    rules: content.rules.length,
    arenas: content.arenas.length,
    contentPacks: content.manifests?.length ?? 0,
    presentationBindings: content.presentation?.movePresentationBindings?.filter((binding) => binding.moveId !== '*').length ?? 0,
    posePresets: content.presentation?.posePresets?.length ?? 0,
    impactCues: content.presentation?.impactCues?.length ?? 0
  };
}

function normalizeRoot(value) {
  if (value instanceof URL) {
    return fileURLToPath(value);
  }

  return value;
}

async function loadCollection(directory, key) {
  const entries = await readdir(directory, { withFileTypes: true });
  const jsonFiles = entries
    .filter((entry) => entry.isFile() && extname(entry.name) === '.json')
    .map((entry) => entry.name)
    .sort();
  const collection = [];

  for (const fileName of jsonFiles) {
    const filePath = join(directory, fileName);
    const parsed = JSON.parse(await readFile(filePath, 'utf8'));
    if (parsed.schemaVersion !== 1) {
      throw new Error(`${filePath} uses unsupported schemaVersion ${parsed.schemaVersion}`);
    }
    if (!Array.isArray(parsed[key])) {
      throw new Error(`${filePath} must contain an array named ${key}`);
    }
    collection.push(...parsed[key]);
  }

  return collection;
}

function validateIds(kind, items, errors) {
  const seen = new Set();

  for (const item of items) {
    if (!item?.id || typeof item.id !== 'string') {
      errors.push(`${kind} entry is missing string id`);
      continue;
    }
    if (!/^[a-z][a-z0-9_]*(:[a-z][a-z0-9_]*)?$/.test(item.id)) {
      errors.push(`${kind} id is not lower_snake_case or namespaced lower_snake_case: ${item.id}`);
    }
    if (seen.has(item.id)) {
      errors.push(`Duplicate ${kind} id: ${item.id}`);
    }
    seen.add(item.id);
  }
}

function validateMoves(moves, errors) {
  for (const move of moves) {
    for (const field of REQUIRED_MOVE_FIELDS) {
      if (move[field] === undefined || move[field] === null) {
        errors.push(`Move ${move.id ?? '<missing id>'} is missing required field: ${field}`);
      }
    }

    validateProtectedText(`move ${move.id}`, [move.displayName, move.id], errors);
    validateNumberRange(`move ${move.id} combat.baseDamage`, move.combat?.baseDamage, 0, 100, errors);
    validateNumberRange(`move ${move.id} combat.staminaCost`, move.combat?.staminaCost, 0, 100, errors);
    validateNumberRange(`move ${move.id} combat.momentumGain`, move.combat?.momentumGain, -50, 100, errors);
    validateNumberRange(`move ${move.id} timing.impactFrame`, move.timing?.impactFrame, 0, 600, errors);

    if (!move.animation?.fallbackAnimation) {
      errors.push(`Move ${move.id} is missing animation.fallbackAnimation`);
    }
    if (!Array.isArray(move.requirements?.allowedRingZones) || move.requirements.allowedRingZones.length === 0) {
      errors.push(`Move ${move.id} must list requirements.allowedRingZones`);
    }
  }
}

function validateWrestlers(wrestlers, moveIds, errors) {
  for (const wrestler of wrestlers) {
    for (const field of REQUIRED_WRESTLER_FIELDS) {
      if (wrestler[field] === undefined || wrestler[field] === null) {
        errors.push(`Wrestler ${wrestler.id ?? '<missing id>'} is missing required field: ${field}`);
      }
    }

    validateProtectedText(`wrestler ${wrestler.id}`, [wrestler.name, wrestler.nickname, wrestler.bio], errors);
    for (const stat of STAT_FIELDS) {
      validateNumberRange(`wrestler ${wrestler.id} stats.${stat}`, wrestler.stats?.[stat], 0, 100, errors);
    }

    const moveReferences = [
      ...Object.values(wrestler.moveset ?? {}).flat(),
      wrestler.signature,
      wrestler.finisher
    ].filter(Boolean);

    for (const moveId of moveReferences) {
      if (!moveIds.has(moveId)) {
        const role = moveId === wrestler.signature ? 'signature move id' : moveId === wrestler.finisher ? 'finisher move id' : 'move id';
        errors.push(`Wrestler ${wrestler.id} references unknown ${role}: ${moveId}`);
      }
    }
  }
}

function validateRules(rules, errors) {
  if (!rules.some((ruleset) => ruleset.id === 'standard_singles')) {
    errors.push('Missing default rules id: standard_singles');
  }

  for (const ruleset of rules) {
    validateNumberRange(`rules ${ruleset.id} timeLimitSeconds`, ruleset.timeLimitSeconds, 0, 7200, errors);
    validateNumberRange(`rules ${ruleset.id} ringOutCount`, ruleset.ringOutCount, 0, 100, errors);
    validateNumberRange(`rules ${ruleset.id} refereeStrictness`, ruleset.refereeStrictness, 0, 100, errors);
  }
}

function validateArenas(arenas, errors) {
  for (const arena of arenas) {
    validateProtectedText(`arena ${arena.id}`, [arena.displayName, arena.locationFiction], errors);
    validateNumberRange(`arena ${arena.id} ring.width`, arena.ring?.width, 40, 200, errors);
    validateNumberRange(`arena ${arena.id} ring.depth`, arena.ring?.depth, 40, 200, errors);
    validateNumberRange(`arena ${arena.id} ring.ropeBreakMargin`, arena.ring?.ropeBreakMargin, 1, 30, errors);
    validateNumberRange(`arena ${arena.id} ring.cornerMargin`, arena.ring?.cornerMargin, 1, 30, errors);
  }
}

function validateProtectedText(label, values, errors) {
  const joined = values.filter(Boolean).join(' ');
  for (const pattern of PROTECTED_NAME_PATTERNS) {
    if (pattern.test(joined)) {
      errors.push(`${label} matches protected name pattern: ${pattern}`);
    }
  }
}

function validateNumberRange(label, value, min, max, errors) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    errors.push(`${label} must be a number`);
    return;
  }
  if (value < min || value > max) {
    errors.push(`${label} must be between ${min} and ${max}; received ${value}`);
  }
}
