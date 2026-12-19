// Log Secret Redactor: mask API keys, emails and card numbers, in that order.
// Works on the input as a latin1 string (one char per byte): every pattern
// names only ASCII characters, so byte-for-byte output is preserved for any
// UTF-8 input, and V8's one-byte string paths stay fast.
// Keys and cards use native regex replace; emails use an '@'-anchored scan
// (the email regex backtracks heavily on log text) that reproduces the
// regex's leftmost, greedy semantics exactly. The scan finds '@' and '.'
// positions with the string's native indexOf/lastIndexOf and walks the
// short local/domain runs over a byte array (typed-array loads are cheaper
// than charCodeAt calls before the JIT warms up).
const fs = process.getBuiltinModule('node:fs');
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = fs.readdirSync(inDir)[0];
let s = fs.readFileSync(inDir + '/' + name, 'latin1');

s = s.replace(/(?:sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');

const LOCAL = new Uint8Array(256), DOM = new Uint8Array(256), LET = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const d = c >= 48 && c <= 57, up = c >= 65 && c <= 90, lo = c >= 97 && c <= 122;
  LOCAL[c] = (d || up || lo || c === 46 || c === 95 || c === 37 || c === 43 || c === 45) ? 1 : 0;
  DOM[c] = (d || up || lo || c === 46 || c === 45) ? 1 : 0;
  LET[c] = (up || lo) ? 1 : 0;
}

// Equivalent to s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]').
// For each '@', the local part is the maximal run of local characters ending
// just before it (bounded by where the previous match ended); the domain is
// the maximal run of domain characters after it, and the match ends after
// the letter run following the rightmost dot that has at least two letters
// after it (the regex's greedy domain gives back characters to that dot).
function emails(s) {
  const buf = Buffer.from(s, 'latin1');
  const u8 = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
  const n = buf.length;
  let out = null, last = 0, resume = 0;
  let a = s.indexOf('@');
  while (a !== -1) {
    if (a > resume && a + 1 < n && DOM[u8[a + 1]]) {
      let start = a - 1;
      while (start >= resume && LOCAL[u8[start]]) start--;
      start++;
      if (start < a) {
        let d = a + 1;
        while (d < n && DOM[u8[d]]) d++;
        let end = -1;
        let p = s.lastIndexOf('.', d - 1);
        while (p >= a + 2) {
          if (p + 2 < d && LET[u8[p + 1]] && LET[u8[p + 2]]) {
            let q = p + 3;
            while (q < d && LET[u8[q]]) q++;
            end = q; break;
          }
          p = s.lastIndexOf('.', p - 1);
        }
        if (end !== -1) {
          if (!out) out = [];
          out.push(s.slice(last, start), '[EMAIL]');
          last = end; resume = end;
          a = s.indexOf('@', end);
          continue;
        }
      }
    }
    a = s.indexOf('@', a + 1);
  }
  if (!out) return s;
  out.push(s.slice(last));
  return out.join('');
}
s = emails(s);

s = s.replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

fs.writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', s, 'latin1');
process.exit(0);
