import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('Bootstrap _ring_to_screen uses explicit float temporaries for Godot parser stability', async () => {
  const source = await readFile(new URL('../src/Presentation/Bootstrap.gd', import.meta.url), 'utf8');
  const functionBody = source.match(/func _ring_to_screen[\s\S]*?\n\nfunc /)?.[0] ?? '';

  assert.match(functionBody, /var x: float =/);
  assert.match(functionBody, /var y: float =/);
  assert.doesNotMatch(functionBody, /var x :=/);
  assert.doesNotMatch(functionBody, /var y :=/);
});
