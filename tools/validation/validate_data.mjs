import { loadBaseContent, summarizeContent, validateContent } from './content_validator.mjs';

const content = await loadBaseContent(new URL('../../', import.meta.url));
const result = validateContent(content);

if (!result.valid) {
  console.error('Data validation failed:');
  for (const error of result.errors) {
    console.error(`- ${error}`);
  }
  process.exitCode = 1;
} else {
  console.log('Data validation passed.');
  console.log(JSON.stringify(summarizeContent(content), null, 2));
}
