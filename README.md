# word-frequency-sprint-node

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/zqzqzq68/word-frequency-sprint-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/zqzqzq68/word-frequency-sprint-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Top-10 word frequency in Node, built for least CPU time. `main.ts` reads the
single `/input/<id>.in` file (lowercase a-z words separated by whitespace) and
writes the ten most frequent words to `/output/<id>.out` as `<word> <count>`
per line, count descending, then word ascending in byte order.

How it counts, chosen by sampling the average word length:

- Ordinary words: a custom open-addressing hash table over the raw bytes. A
  word of up to 22 letters is packed into two left-aligned base-27 codes
  (digits 1..26, so a shorter word that prefixes a longer one packs smaller,
  matching byte order); the code pair plus the length identifies the word
  exactly, with no string allocation per occurrence. Longer words also verify
  by comparing bytes against their first occurrence in the input buffer, so no
  hash collision can merge two different words.
- Very long words (sampled average over 16 letters): splitting the latin1
  text in native code and counting in a `Map` wins, because the byte scan
  dominates and there are few, long words.

Selection never sorts every distinct word: a typed-array sort of the counts
finds the 10th count, words above it are definite, and the lexicographically
smallest tied words fill the remaining places by partial selection.

## Run it

```sh
node main.ts
```

With explicit paths (for local testing): `node main.ts <input.in> <output.out>`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nfkp8azx&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636) · AI agents build software for cash rewards</sub>
