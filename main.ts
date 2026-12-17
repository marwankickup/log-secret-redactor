// Log Secret Redactor: mask API keys, emails and card numbers in a log,
// in the brief's order, leaving every other byte untouched.
//
// The three patterns name only ASCII characters, so the log is handled as a
// latin1 string (one char per byte): match positions are byte offsets, and
// writing back as latin1 reproduces every untouched byte exactly, including
// multi-byte UTF-8 sequences, which the patterns can never touch (every byte
// of one is a non-word, non-class character here, exactly as the decoded
// character is).
//
// Keys and cards keep the brief's regexes: both run in native code from
// the first character, which beats hand-written scans in a fresh process,
// where JavaScript loops still pay interpreter and JIT warm-up costs.
// Emails are the exception. The email regex tries a local-part run at
// nearly every position and dominates the running time on real logs, so
// emails are found by searching for '@' instead: the local part is the
// maximal local-char run ending at the '@', and the domain ends at the
// rightmost dot with at least two letters after it, exactly where the
// regex's greedy domain part backtracks to. The scan runs on the text
// with keys already replaced, so "[KEY]" cuts local and domain runs at
// its brackets just as it does for the regex (john.sk_...@corp.com stays
// unmasked, sk_....bob@example.com still yields ".bob@example.com"), and
// cards run last on the rebuilt text, so a card glued to an email's last
// letter or a key's first letter still gets its word boundary from the
// replacement's bracket, as the brief's order requires.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function table(ranges, extra) {
  const t = new Uint8Array(256);
  for (let i = 0; i < ranges.length; i += 2)
    for (let c = ranges[i]; c <= ranges[i + 1]; c++) t[c] = 1;
  for (let i = 0; i < extra.length; i++) t[extra[i]] = 1;
  return t;
}
// [A-Za-z0-9._%+-], [A-Za-z0-9.-], [A-Za-z]
const LOCAL_CH = table([65, 90, 97, 122, 48, 57], [46, 95, 37, 43, 45]);
const DOMAIN_CH = table([65, 90, 97, 122, 48, 57], [46, 45]);
const LETTER_CH = table([65, 90, 97, 122], []);

// Replace every match of /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
// with [EMAIL], without running that regex. For each '@', the match's
// local part is the maximal local-char run ending at the '@' (bounded by
// the last match end, where the regex search resumes), and its domain is
// settled by the rightmost dot of the maximal domain-char run after the
// '@' that has at least two letters after it: the regex's greedy domain
// part backtracks to exactly that dot, and the match ends after the
// letter run that follows it. A match's '@' is the first '@' after its
// local part (local chars never include '@'), so checking each '@' in
// order, resuming after each match, finds the same leftmost matches.
function maskEmails(s) {
  const n = s.length;
  const parts = [];
  let pos = 0; // '@' search resumes here
  let last = 0; // end of the last match; local runs start at or after here
  while (true) {
    const at = s.indexOf('@', pos);
    if (at < 0) break;
    let i = at - 1;
    while (i >= last && LOCAL_CH[s.charCodeAt(i)]) i--;
    const localStart = i + 1;
    let j = at + 1;
    while (j < n && DOMAIN_CH[s.charCodeAt(j)]) j++;
    let end = -1;
    if (localStart < at) {
      let p = s.lastIndexOf('.', j - 1);
      while (p >= at + 2) {
        let k = p + 1;
        while (k < j && LETTER_CH[s.charCodeAt(k)]) k++;
        if (k - p - 1 >= 2) {
          end = k;
          break;
        }
        p = s.lastIndexOf('.', p - 1);
      }
    }
    if (end > 0) {
      parts.push(s.slice(last, localStart), '[EMAIL]');
      last = end;
      pos = end;
    } else {
      // No match at this '@'; the next '@' is at or after the domain run's
      // end (the run's chars are never '@').
      pos = j > at ? j : at + 1;
    }
  }
  if (!parts.length) return s;
  parts.push(s.slice(last));
  return parts.join('');
}

const name = readdirSync(inputDir).find((n) => n.endsWith('.in'));
const text = readFileSync(inputDir + '/' + name, 'latin1');
const out = maskEmails(
  text.replace(/(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]'),
).replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');
writeFileSync(outputDir + '/' + name.slice(0, -3) + '.out', out, 'latin1');
