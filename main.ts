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
// Keys and emails are found with indexOf-driven scans instead of their
// regexes: the email regex tries a local-part run at nearly every position
// and dominates the running time on real logs, while '@' and '_' searches
// skip straight to the only positions that can start a match. Cards keep
// the brief's regex, which beats a hand-written digit scan.
//
// Emails are scanned on the original text with key matches as blockers.
// That is exactly what the sequential replace order sees: "[KEY]" contains
// no '@' and its brackets are in neither the local nor the domain class, so
// it can neither join nor extend an email; it only cuts the local and
// domain runs at the key's edges (john.sk_...@corp.com stays unmasked,
// sk_....bob@example.com still yields the email ".bob@example.com").
// Cards then run on the rebuilt text, so a card glued to an email's last
// letter or to a key's first letter still gets its word boundary from the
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
// [A-Za-z0-9_-], [A-Za-z0-9._%+-], [A-Za-z0-9.-], [A-Za-z]
const KEY_CH = table([65, 90, 97, 122, 48, 57], [95, 45]);
const LOCAL_CH = table([65, 90, 97, 122, 48, 57], [46, 95, 37, 43, 45]);
const DOMAIN_CH = table([65, 90, 97, 122, 48, 57], [46, 45]);
const LETTER_CH = table([65, 90, 97, 122], []);

// Every match of /(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, as flat [start, end, ...].
// A match can only start two or three chars before a '_', so search for '_'
// and check the prefix backwards. The body is the maximal run of key chars
// after the '_'; if it is shorter than 12, no candidate inside that run can
// reach 12 either (its body would be shorter still), so resuming the '_'
// search just past this '_' is safe.
function findKeys(s) {
  const n = s.length;
  const spans = [];
  let pos = 0;
  let floor = 0; // matches must start at or after here (end of last match)
  while (true) {
    const u = s.indexOf('_', pos);
    if (u < 0) break;
    let start = -1;
    if (u >= 2) {
      const c1 = s.charCodeAt(u - 2);
      const c2 = s.charCodeAt(u - 1);
      if ((c1 === 115 || c1 === 112) && c2 === 107) start = u - 2; // sk_ pk_
      else if (c1 === 102 && c2 === 107 && u >= 3 && s.charCodeAt(u - 3) === 109)
        start = u - 3; // mfk_
    }
    if (start < 0 || start < floor) {
      pos = u + 1;
      continue;
    }
    let j = u + 1;
    while (j < n && KEY_CH[s.charCodeAt(j)]) j++;
    if (j - u - 1 >= 12) {
      spans.push(start, j);
      floor = j;
      pos = j;
    } else {
      pos = u + 1;
    }
  }
  return spans;
}

// Every match of /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g on the
// text with keys already replaced, found on the original text with the key
// spans as blockers (see header). For each '@', the match's local part is
// the maximal local-char run ending at the '@' (bounded by the last match
// end and by any key span), and its domain is settled by the rightmost dot
// of the maximal domain-char run after the '@' that has at least two
// letters after it: the regex's greedy domain part backtracks to exactly
// that dot, and the match ends after the letter run that follows it.
function findEmails(s, keys) {
  const n = s.length;
  const spans = [];
  let pos = 0;
  let floor = 0;
  let ki = 0; // first key span not yet known to end at or before the '@'
  while (true) {
    const at = s.indexOf('@', pos);
    if (at < 0) break;
    while (ki < keys.length && keys[ki + 1] <= at) ki += 2;
    const keyBound = ki > 0 ? keys[ki - 1] : 0;
    const prevBound = floor > keyBound ? floor : keyBound;
    const nextStart = ki < keys.length ? keys[ki] : n;
    let i = at - 1;
    while (i >= prevBound && LOCAL_CH[s.charCodeAt(i)]) i--;
    const localStart = i + 1;
    let j = at + 1;
    while (j < nextStart && DOMAIN_CH[s.charCodeAt(j)]) j++;
    let end = -1;
    if (localStart < at) {
      for (let p = j - 1; p >= at + 2; p--) {
        if (s.charCodeAt(p) === 46) {
          let k = p + 1;
          while (k < j && LETTER_CH[s.charCodeAt(k)]) k++;
          if (k - p - 1 >= 2) {
            end = k;
            break;
          }
        }
      }
    }
    if (end > 0) {
      spans.push(localStart, end);
      floor = end;
      pos = end;
    } else {
      // No match at this '@'; the next '@' is at or after the domain run's
      // end (the run's chars are never '@').
      pos = j > at ? j : at + 1;
    }
  }
  return spans;
}

// The text with key spans replaced by [KEY] and email spans by [EMAIL].
// The two span lists are sorted and disjoint (emails never overlap keys).
function buildTwo(s, keys, emails) {
  if (!keys.length && !emails.length) return s;
  let out = '';
  let last = 0;
  let a = 0;
  let b = 0;
  while (a < keys.length || b < emails.length) {
    if (b >= emails.length || (a < keys.length && keys[a] < emails[b])) {
      out += s.slice(last, keys[a]);
      out += '[KEY]';
      last = keys[a + 1];
      a += 2;
    } else {
      out += s.slice(last, emails[b]);
      out += '[EMAIL]';
      last = emails[b + 1];
      b += 2;
    }
  }
  out += s.slice(last);
  return out;
}

const name = readdirSync(inputDir).find((n) => n.endsWith('.in'));
const text = readFileSync(inputDir + '/' + name, 'latin1');
const keys = findKeys(text);
const out = buildTwo(text, keys, findEmails(text, keys)).replace(
  /\b(?:\d{4}[- ]?){3}\d{4}\b/g,
  '[CARD]',
);
writeFileSync(outputDir + '/' + name.slice(0, -3) + '.out', out, 'latin1');
