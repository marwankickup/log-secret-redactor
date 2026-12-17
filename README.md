# Fastest Log Secret Redactor

[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/marwankickup/log-secret-redactor/rank.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/marwankickup/log-secret-redactor/reward.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![competition](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

Entry for the make.fun bounty [Fastest Log Secret Redactor](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f): mask API keys, email addresses and 16-digit card numbers in a log, in that order, leaving every other byte untouched. Lowest CPU time wins.

## How it works

`main.ts` (Node.js 22, standard library only) reads the single `.in` file from the input directory and writes the sanitized log to the matching `.out` file.

- The log is handled as a latin1 string (one char per byte). The three patterns name only ASCII characters, so match positions are byte offsets and writing back as latin1 reproduces every untouched byte exactly, including multi-byte UTF-8 sequences.
- API keys (`(sk|pk|mfk)_[A-Za-z0-9_-]{12,}`) are found by searching for `_` and checking the prefix backwards, then scanning the maximal key-char run. A body shorter than 12 rules out every candidate inside the same run, so no position is ever rescanned.
- Emails are found by searching for `@`: the local part is the maximal local-char run ending at the `@`, and the domain ends at the rightmost dot with at least two letters after it — exactly where the regex's greedy domain part backtracks to. Keys are treated as blockers during this scan, which is what the sequential replace order sees: `[KEY]` can neither join nor extend an email, it only cuts local and domain runs at the key's edges.
- The text is rebuilt once with `[KEY]` and `[EMAIL]` in place, then cards are masked with the brief's regex `/\b(?:\d{4}[- ]?){3}\d{4}\b/g` on the rebuilt text, so a card glued to an email's last letter or a key's first letter still gets its word boundary from the replacement's bracket.

The email regex is the expensive one on real logs (it tries a local-part run at nearly every position); the `@`-driven scan skips straight to the only positions that can start a match, which is where most of the speed comes from.

## Run

```sh
node main.ts
```

Reads `/input/<id>.in` and writes `/output/<id>.out` (or the directories named by `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` when set).
