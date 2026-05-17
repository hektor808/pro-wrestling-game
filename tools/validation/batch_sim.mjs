import { loadBaseContent } from './content_validator.mjs';
import { runBatchRows } from './ai_harness.mjs';

const args = parseArgs(process.argv.slice(2));
const content = await loadBaseContent(new URL('../../', import.meta.url));
const matches = Number(args.matches ?? 8);
const seed = Number(args.seed ?? 12345);
const frames = Number(args.frames ?? 3600);
const rows = runBatchRows(content, { matches, seed, frames });

console.log(JSON.stringify(rows, null, 2));

function parseArgs(values) {
  const parsed = {};
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value.startsWith('--')) {
      parsed[value.slice(2)] = values[index + 1];
      index += 1;
    }
  }
  return parsed;
}
