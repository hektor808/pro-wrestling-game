import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';
import { runBatchRows } from '../tools/validation/ai_harness.mjs';
import {
  assignMoveToDraft,
  buildCreatorPreview,
  buildExhibitionRoster,
  buildStatBudget,
  buildValidationPanel,
  cloneWrestlerToDraft,
  createDefaultWrestlerDraft,
  createLocalCustomPack,
  ensureAppearanceDefaults,
  exportDraftJson,
  importDraftJson,
  loadLocalCustomPack,
  mergeCustomWrestlers,
  normalizeDraftId,
  saveWrestlerToLocalPack,
  setDraftIdentity,
  setDraftStat,
  clampAiPersonality,
  validateLocalCustomPack,
  validateWrestlerDraft
} from '../tools/validation/creator_workflow.mjs';

test('wrestler draft factory creates valid default draft', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Ironvale Rook' });
  const report = validateWrestlerDraft(content, draft);

  assert.equal(draft.source, 'new_custom');
  assert.equal(draft.wrestler.id, 'custom_ironvale_rook');
  assert.equal(report.valid, true);
});

test('draft ID normalization works', () => {
  assert.equal(normalizeDraftId('Ironvale Rook!'), 'custom_ironvale_rook');
  assert.equal(normalizeDraftId('custom_slate_line'), 'custom_slate_line');
  assert.equal(normalizeDraftId('  42 Main Event  '), 'custom_main_event');
});

test('draft validation rejects missing display name', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  setDraftIdentity(draft, { name: '' });
  const report = validateWrestlerDraft(content, draft);

  assert.equal(report.valid, false);
  assert.match(report.errors.join('\n'), /name is required/);
});

test('draft validation rejects invalid stat range', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  setDraftStat(draft, 'strength', 140);
  const report = validateWrestlerDraft(content, draft);

  assert.equal(report.valid, false);
  assert.match(report.errors.join('\n'), /stats.strength must be between 0 and 100/);
});

test('draft validation warns on excessive stat budget', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  for (const stat of Object.keys(draft.wrestler.stats)) setDraftStat(draft, stat, 95);
  const budget = buildStatBudget(draft);
  const report = validateWrestlerDraft(content, draft);

  assert.equal(budget.overBudget, true);
  assert.equal(report.valid, true);
  assert.match(report.warnings.join('\n'), /stat budget/i);
});

test('moveset assignment rejects unknown move ID', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  const result = assignMoveToDraft(content, draft, 'weak', 'missing_move');

  assert.equal(result.ok, false);
  assert.match(result.reason, /unknown move/i);
});

test('moveset assignment requires minimum move categories', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  draft.wrestler.moveset.strikes = [];
  draft.wrestler.moveset.weak = [];
  draft.wrestler.moveset.medium = [];
  const report = validateWrestlerDraft(content, draft);

  assert.equal(report.valid, false);
  assert.match(report.errors.join('\n'), /at least one strike/);
  assert.match(report.errors.join('\n'), /at least one weak or medium grapple/);
});

test('signature and finisher references validate and can be auto-added', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  draft.wrestler.signature = 'missing_move';
  let report = validateWrestlerDraft(content, draft);
  assert.equal(report.valid, false);
  assert.match(report.errors.join('\n'), /signature references unknown move/);

  draft.wrestler.signature = 'atlas_drop';
  draft.wrestler.moveset.medium = [];
  report = validateWrestlerDraft(content, draft, { autoAddSignatureFinisher: true });
  assert.equal(report.valid, true);
  assert.equal(draft.wrestler.moveset.medium.includes('atlas_drop') || draft.wrestler.moveset.strong.includes('atlas_drop'), true);
  assert.match(report.warnings.join('\n'), /auto-added signature/);
});

test('AI personality fields clamp correctly', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  draft.wrestler.stats.aggression = 150;
  draft.wrestler.stats.patience = -20;
  draft.wrestler.aiPersonality.riskTolerance = 180;
  clampAiPersonality(draft);

  assert.equal(draft.wrestler.stats.aggression, 100);
  assert.equal(draft.wrestler.stats.patience, 0);
  assert.equal(draft.wrestler.aiPersonality.riskTolerance, 100);
});

test('appearance placeholder fields default safely', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  delete draft.wrestler.appearance;
  ensureAppearanceDefaults(draft);

  assert.equal(Boolean(draft.wrestler.appearance.primaryColor), true);
  assert.equal(Boolean(draft.wrestler.appearance.initials), true);
});

test('export draft JSON contains schemaVersion and no runtime fields', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  const parsed = JSON.parse(exportDraftJson(draft));

  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.id, draft.wrestler.id);
  assert.equal(parsed.event_log, undefined);
  assert.equal(parsed.runtime, undefined);
});

test('import invalid JSON returns readable error', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const result = importDraftJson(content, '{bad json');

  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /Invalid JSON/);
});

test('import missing required fields returns validation errors', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const result = importDraftJson(content, JSON.stringify({ id: 'custom_empty' }));

  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /name is required/);
});

test('import valid wrestler creates draft but does not save automatically', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Cinder Atlas' });
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const result = importDraftJson(content, exportDraftJson(draft));
  const loaded = await loadLocalCustomPack(content, root);

  assert.equal(result.ok, true);
  assert.equal(result.draft.source, 'imported_json');
  assert.equal(loaded.wrestlers.length, 0);
});

test('local custom pack manifest can be created', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const pack = await createLocalCustomPack(root);
  const manifest = JSON.parse(await readFile(pack.manifestPath, 'utf8'));

  assert.equal(manifest.id, 'local_custom');
  assert.equal(manifest.contentType, 'local_custom');
});

test('local custom pack saves valid wrestler', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Cinder Atlas' });
  const save = await saveWrestlerToLocalPack(content, root, draft);
  const loaded = await loadLocalCustomPack(content, root);

  assert.equal(save.ok, true);
  assert.equal(loaded.wrestlers.some((wrestler) => wrestler.id === draft.wrestler.id), true);
});

test('local custom pack rejects duplicate base ID', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const draft = cloneWrestlerToDraft(content, 'mara_vale', { keepId: true });
  const save = await saveWrestlerToLocalPack(content, root, draft);

  assert.equal(save.ok, false);
  assert.match(save.errors.join('\n'), /collides with base roster id/);
});

test('local custom pack rejects duplicate custom ID unless editing same custom wrestler', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Slate Lumen' });
  const duplicate = createDefaultWrestlerDraft(content, { displayName: 'Slate Lumen' });

  assert.equal((await saveWrestlerToLocalPack(content, root, draft)).ok, true);
  assert.equal((await saveWrestlerToLocalPack(content, root, duplicate)).ok, false);
  assert.equal((await saveWrestlerToLocalPack(content, root, duplicate, { editingId: draft.wrestler.id })).ok, true);
});

test('local custom pack skips invalid custom wrestler on load', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Valid Loom' });
  await saveWrestlerToLocalPack(content, root, draft);
  const pack = await createLocalCustomPack(root);
  const file = JSON.parse(await readFile(pack.wrestlersPath, 'utf8'));
  file.wrestlers.push({ id: 'custom_invalid', name: '' });
  await import('node:fs/promises').then(({ writeFile }) => writeFile(pack.wrestlersPath, JSON.stringify(file, null, 2), 'utf8'));

  const loaded = await loadLocalCustomPack(content, root);

  assert.equal(loaded.wrestlers.length, 1);
  assert.equal(loaded.warnings.some((warning) => warning.includes('custom_invalid')), true);
});

test('repository merge includes valid custom wrestler', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Harbor Flint' });
  await saveWrestlerToLocalPack(content, root, draft);
  const loaded = await loadLocalCustomPack(content, root);
  const merged = mergeCustomWrestlers(content, loaded);

  assert.equal(merged.wrestlers.length, content.wrestlers.length + 1);
  assert.equal(merged.wrestlers.find((wrestler) => wrestler.id === draft.wrestler.id).contentSource, 'local_custom');
});

test('exhibition roster list includes custom wrestler after load', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Harbor Flint' });
  await saveWrestlerToLocalPack(content, root, draft);
  const roster = buildExhibitionRoster(mergeCustomWrestlers(content, await loadLocalCustomPack(content, root)));

  assert.equal(roster.some((entry) => entry.id === draft.wrestler.id && entry.sourceLabel === 'Local Custom'), true);
});

test('exhibition roster list excludes invalid custom wrestler', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const pack = await createLocalCustomPack(root);
  await import('node:fs/promises').then(({ writeFile }) => writeFile(pack.wrestlersPath, JSON.stringify({ schemaVersion: 1, wrestlers: [{ id: 'custom_invalid', name: '' }] }, null, 2), 'utf8'));
  const roster = buildExhibitionRoster(mergeCustomWrestlers(content, await loadLocalCustomPack(content, root)));

  assert.equal(roster.some((entry) => entry.id === 'custom_invalid'), false);
});

test('creator validation panel separates errors and warnings', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  setDraftIdentity(draft, { name: '' });
  for (const stat of Object.keys(draft.wrestler.stats)) setDraftStat(draft, stat, 95);
  const panel = buildValidationPanel(validateWrestlerDraft(content, draft));

  assert.equal(panel.errors.length > 0, true);
  assert.equal(panel.warnings.length > 0, true);
  assert.equal(panel.canSave, false);
});

test('clone base wrestler creates custom draft without mutating base ID', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const before = content.wrestlers.find((wrestler) => wrestler.id === 'mara_vale').id;
  const draft = cloneWrestlerToDraft(content, 'mara_vale');

  assert.equal(before, 'mara_vale');
  assert.notEqual(draft.wrestler.id, 'mara_vale');
  assert.equal(draft.source, 'cloned_base');
});

test('save valid custom wrestler does not modify base roster JSON', async () => {
  const projectRoot = new URL('../', import.meta.url);
  const before = await readFile(new URL('../data/wrestlers/base_roster.json', import.meta.url), 'utf8');
  const content = await loadBaseContent(projectRoot);
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const draft = createDefaultWrestlerDraft(content, { displayName: 'Glass Harbor' });
  await saveWrestlerToLocalPack(content, root, draft);
  const after = await readFile(new URL('../data/wrestlers/base_roster.json', import.meta.url), 'utf8');

  assert.equal(after, before);
});

test('creator preview exposes stats moves style validation and pose data', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const draft = createDefaultWrestlerDraft(content);
  const preview = buildCreatorPreview(content, draft);

  assert.equal(preview.name, draft.wrestler.name);
  assert.equal(preview.moves.length >= 4, true);
  assert.equal(preview.validation.valid, true);
  assert.equal(preview.poses.includes('idle'), true);
});

test('custom validation reports local manifest and content state separately', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const root = await mkdtemp(join(tmpdir(), 'ringcraft-creator-'));
  const result = await validateLocalCustomPack(content, root);

  assert.equal(result.baseValid, true);
  assert.equal(result.custom.valid, true);
  assert.equal(result.custom.manifest.id, 'local_custom');
});

test('existing playable startup remains valid', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const merged = mergeCustomWrestlers(content, { wrestlers: [], warnings: [], errors: [] });

  assert.equal(merged.wrestlers.length, 8);
  assert.equal(merged.moves.length, 24);
});

test('CPU-vs-CPU batch still produces deterministic rows', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const first = runBatchRows(content, { matches: 2, seed: 777, frames: 1200 });
  const second = runBatchRows(content, { matches: 2, seed: 777, frames: 1200 });

  assert.deepEqual(first, second);
});
