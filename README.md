# Fastest Log Secret Redactor

[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/marwankickup/log-secret-redactor/rank.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/marwankickup/log-secret-redactor/reward.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![competition](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

Entry for the make.fun bounty [Fastest Log Secret Redactor](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f): mask API keys, email addresses and 16-digit card numbers in a log, in that order, leaving every other byte untouched. Lowest CPU time wins.

## How it works

`main.ts` (Node.js 22, standard library only) reads the single `.in` file from the input directory and writes the sanitized log to the matching `.out` file.

- The log is handled as a latin1 string (one char per byte). The three patterns name only ASCII characters, so match positions are byte offsets and writing back as latin1 reproduces every untouched byte exactly, including multi-byte UTF-8 sequences.
- API keys and cards keep the brief's regexes: both run in native code from the first character, which beats hand-written scans in a fresh process, where JavaScript loops still pay interpreter and JIT warm-up costs.
- Emails are the exception. The full email regex tries a local-part run at nearly every position and dominates the running time on real logs, so only its domain part runs as a regex, anchored on `@`: native search jumps straight to each `@` and matches the domain there, and the local part is then the maximal local-char run ending at that `@`, walked back over a lookup table and bounded by where the previous match ended. An `@` with no local run before it is skipped, exactly as the full regex skips it, so the result is byte-identical to the brief's three `replace` calls. The scan runs on the text with keys already replaced, so `[KEY]` cuts local and domain runs at its brackets just as it does for the regex, and cards run last on the rebuilt text, so a card glued to an email's last letter or a key's first letter still gets its word boundary from the replacement's bracket.
- The key pass is guarded by `indexOf` prefix checks that stop at the first hit: nearly free when keys exist, and the regex scan is skipped entirely on logs with no key prefix.

Measured in fresh single-CPU processes on the kit's practice log, this entry uses about 3× less CPU beyond interpreter start-up than the plain three-regex program, and less than the previous version's hand-written email scan, which paid a full byte-array copy of the log before scanning.

## Run

```sh
node main.ts
```

Reads `/input/<id>.in` and writes `/output/<id>.out` (or the directories named by `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` when set).
