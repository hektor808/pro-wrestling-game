import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBaseContent, validateContent } from '../tools/validation/content_validator.mjs';

test('base content validates and includes the vertical-slice roster and move counts', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const result = validateContent(content);

  assert.deepEqual(result.errors, []);
  assert.equal(content.wrestlers.length, 8);
  assert.equal(content.moves.length, 24);
  assert.equal(content.rules.length >= 1, true);
  assert.equal(content.arenas.length >= 1, true);

  const categoryCounts = content.moves.reduce((counts, move) => {
    counts[move.category] = (counts[move.category] ?? 0) + 1;
    return counts;
  }, {});
  assert.equal(categoryCounts.grapple_weak_front, 6);
  assert.equal(categoryCounts.grapple_medium_front, 6);
  assert.equal(categoryCounts.grapple_strong_front, 4);
  assert.equal((categoryCounts.strike_light ?? 0) + (categoryCounts.strike_heavy ?? 0), 4);
  assert.equal(categoryCounts.submission, 2);
  assert.equal(categoryCounts.finisher, 2);
});

test('validator reports duplicate ids and missing move references', () => {
  const result = validateContent({
    schemaVersion: 1,
    wrestlers: [
      {
        id: 'dupe',
        name: 'Test One',
        stats: { strength: 50 },
        moveset: { weak: ['missing_move'], medium: [], strong: [], strikes: [], submissions: [] },
        signature: 'missing_signature',
        finisher: 'missing_finisher'
      },
      {
        id: 'dupe',
        name: 'Test Two',
        stats: { strength: 50 },
        moveset: { weak: [], medium: [], strong: [], strikes: [], submissions: [] },
        signature: 'missing_signature',
        finisher: 'missing_finisher'
      }
    ],
    moves: [{ id: 'known_move', displayName: 'Known Move', category: 'strike_light' }],
    rules: [],
    arenas: []
  });

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /Duplicate wrestler id: dupe/);
  assert.match(result.errors.join('\n'), /references unknown move id: missing_move/);
  assert.match(result.errors.join('\n'), /references unknown signature move id: missing_signature/);
  assert.match(result.errors.join('\n'), /references unknown finisher move id: missing_finisher/);
});

test('validator blocks protected or non-original default names', () => {
  const result = validateContent({
    schemaVersion: 1,
    wrestlers: [
      {
        id: 'unsafe',
        name: 'Hulk Hogan',
        nickname: 'Unsafe Sample',
        stats: { strength: 50 },
        moveset: { weak: [], medium: [], strong: [], strikes: [], submissions: [] },
        signature: 'known_move',
        finisher: 'known_move'
      }
    ],
    moves: [{ id: 'known_move', displayName: 'Known Move', category: 'strike_light' }],
    rules: [],
    arenas: []
  });

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /protected name pattern/i);
});
