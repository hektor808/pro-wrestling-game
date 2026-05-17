import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { loadBaseContent } from './content_validator.mjs';
import { createDefaultWrestlerDraft, exportDraftJson, validateWrestlerDraft } from './creator_workflow.mjs';

const args = parseArgs(process.argv.slice(2));
const content = await loadBaseContent(new URL('../../', import.meta.url));
const draft = createDefaultWrestlerDraft(content, { displayName: args.name ?? 'Cinder Atlas' });
const report = validateWrestlerDraft(content, draft);
if (!report.valid) {
  console.error('Sample custom wrestler failed validation.');
  for (const error of report.errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  const output = args.output ?? join(process.cwd(), 'reports', 'sample_custom_wrestler.json');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${exportDraftJson(draft)}\n`, 'utf8');
  console.log(JSON.stringify({ output, wrestlerId: draft.wrestler.id, warnings: report.warnings }, null, 2));
}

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
