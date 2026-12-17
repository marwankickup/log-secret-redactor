# Fastest Log Secret Redactor

[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/marwankickup/log-secret-redactor/rank.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/marwankickup/log-secret-redactor/reward.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![competition](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

Entry for the make.fun bounty [Fastest Log Secret Redactor](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f): mask API keys, email addresses and 16-digit card numbers in a log, in that order, leaving every other byte untouched. Lowest CPU time wins.

## How it works

`main.ts` (Node.js 22, standard library only) reads the single `.in` file from the input directory and writes the sanitized log to the matching `.out` file.

- The log is handled as a latin1 string (one char per byte). The three patterns name only ASCII characters, so match positions are byte offsets and writing back as latin1 reproduces every untouched byte exactly, including multi-byte UTF-8 sequences.
- API keys and cards keep the brief's regexes: both run in native code from the first character, which beats hand-written scans in a fresh process, where JavaScript loops still pay interpreter and JIT warm-up costs.
- Emails are the exception. The email regex tries a local-part run at nearly every position and dominates the running time on real logs, so emails are found by searching for `@` instead: the local part is the maximal local-char run ending at the `@`, and the domain ends at the rightmost dot with at least two letters after it — exactly where the regex's greedy domain part backtracks to. The scan runs on the text with keys already replaced, so `[KEY]` cuts local and domain runs at its brackets just as it does for the regex, and cards run last on the rebuilt text, so a card glued to an email's last letter or a key's first letter still gets its word boundary from the replacement's bracket.

Measured against the plain three-regex program in fresh single-CPU processes, this entry uses about 2.4× less CPU beyond interpreter start-up on the kit's practice log.

## Run

```sh
node main.ts
```

Reads `/input/<id>.in` and writes `/output/<id>.out` (or the directories named by `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` when set).
