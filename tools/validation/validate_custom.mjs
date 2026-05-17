import { loadBaseContent } from './content_validator.mjs';
import { validateLocalCustomPack } from './creator_workflow.mjs';

const args = parseArgs(process.argv.slice(2));
const projectRoot = new URL('../../', import.meta.url);
const content = await loadBaseContent(projectRoot);
const root = args.root ?? process.cwd();
const result = await validateLocalCustomPack(content, root);

if (!result.baseValid) {
  console.error('Base content validation failed; custom validation cannot proceed safely.');
  for (const error of result.base.errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else if (!result.custom.valid) {
  console.error('Local custom content validation failed.');
  for (const error of result.custom.errors) console.error(`- ${error}`);
  for (const warning of result.custom.warnings) console.error(`warning: ${warning}`);
  process.exitCode = 1;
} else {
  console.log('Local custom content validation passed.');
  console.log(JSON.stringify({
    contentPack: result.custom.manifest.id,
    wrestlers: result.custom.wrestlers.length,
    warnings: result.custom.warnings
  }, null, 2));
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
