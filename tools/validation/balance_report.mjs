import { join } from 'node:path';
import { loadBaseContent } from './content_validator.mjs';
import { runBatchRows } from './ai_harness.mjs';
import { buildBalanceReport, writeBalanceReport } from './content_authoring.mjs';

const args = parseArgs(process.argv.slice(2));
const content = await loadBaseContent(new URL('../../', import.meta.url));
const matches = Number(args.matches ?? 16);
const seed = Number(args.seed ?? 12345);
const frames = Number(args.frames ?? 3600);
const rows = runBatchRows(content, { matches, seed, frames });
const report = buildBalanceReport(rows, {
  seed,
  drawRateWarning: Number(args.drawRateWarning ?? 0.65),
  excessiveReversals: Number(args.excessiveReversals ?? 75),
  tooShortSeconds: Number(args.tooShortSeconds ?? 90),
  tooLongSeconds: Number(args.tooLongSeconds ?? 720),
  lowActionRate: Number(args.lowActionRate ?? 2),
  moveSpamThreshold: Number(args.moveSpamThreshold ?? 8)
});
const outputDir = join(process.cwd(), 'reports');
const jsonPath = join(outputDir, `balance_report_seed_${seed}_matches_${matches}.json`);
const csvPath = join(outputDir, `balance_report_seed_${seed}_matches_${matches}.csv`);

await writeBalanceReport(report, jsonPath, csvPath);
console.log(JSON.stringify({
  report: jsonPath,
  csv: csvPath,
  totalMatches: report.totalMatches,
  finishDistribution: report.finishDistribution,
  averageDurationSeconds: report.averageDurationSeconds,
  drawRate: report.drawRate,
  warnings: report.warnings
}, null, 2));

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
