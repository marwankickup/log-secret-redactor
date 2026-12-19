// Log Secret Redactor: mask API keys, emails and card numbers, in that order.
// Works on the input as a latin1 string (one char per byte): every pattern
// names only ASCII characters, so byte-for-byte output is preserved for any
// UTF-8 input, and V8's one-byte string paths stay fast.
// In a fresh process, native regex search beats hand-written scans (JS loops
// still pay interpreter costs), so keys and cards keep the brief's regexes.
// Emails are the exception: the full email regex tries a local-part run at
// nearly every position. Instead the domain part alone runs as a regex
// anchored on '@' (native search jumps straight to each '@'), and only the
// short local-part walk back from each '@' runs in JS. That reproduces the
// full regex's leftmost, greedy semantics exactly: for the first '@' whose
// domain matches, the local part is the maximal run of local characters
// ending just before it, bounded by where the previous match ended; an '@'
// with no local run before it is skipped, as the full regex skips it.
const fs = process.getBuiltinModule('node:fs');
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
let s = fs.readFileSync(inDir + '/' + name, 'latin1');

// Keys. The indexOf guard stops at the first prefix hit, so it is nearly
// free when keys exist and skips the regex scan when none do.
if (s.indexOf('sk_') !== -1 || s.indexOf('pk_') !== -1 || s.indexOf('mfk_') !== -1)
  s = s.replace(/(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');

// Local-part characters of the email pattern, as a lookup table.
const LT = new Uint8Array(256);
for (let c = 48; c < 58; c++) LT[c] = 1;
for (let c = 65; c < 91; c++) LT[c] = 1;
for (let c = 97; c < 123; c++) LT[c] = 1;
LT[46] = 1; LT[95] = 1; LT[37] = 1; LT[43] = 1; LT[45] = 1;

// Equivalent to s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]').
function emails(s) {
  const re = /@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  let out = null, last = 0, resume = 0, m;
  while ((m = re.exec(s)) !== null) {
    const a = m.index;
    let start = a;
    while (start > resume && LT[s.charCodeAt(start - 1)]) start--;
    if (start === a) continue;
    const end = a + m[0].length;
    if (!out) out = [];
    out.push(s.slice(last, start), '[EMAIL]');
    last = end; resume = end;
  }
  if (!out) return s;
  out.push(s.slice(last));
  return out.join('');
}
s = emails(s);

s = s.replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', s, 'latin1');
process.exit(0);
