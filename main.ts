// Log Secret Redactor: mask API keys, emails and card numbers in a log,
// in the brief's order, leaving every other byte untouched.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const name = readdirSync(inputDir).find((n) => n.endsWith('.in'));
const text = readFileSync(inputDir + '/' + name, 'utf8');

const out = text
  .replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]')
  .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]')
  .replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

writeFileSync(outputDir + '/' + name.slice(0, -3) + '.out', out, 'utf8');
