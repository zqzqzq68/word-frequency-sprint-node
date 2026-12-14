// Fastest Top-10 Word Frequency Sprint in Node.
//
// Reads the single /input/<id>.in file (lowercase a-z words separated by
// whitespace) and writes the ten most frequent words to /output/<id>.out,
// one per line as "<word> <count>", count descending, then word ascending
// in byte order. Fewer than ten distinct words: all of them.
//
// Counting strategy, chosen by sampling the average word length:
//  - Ordinary words: a custom open-addressing hash table over the raw
//    bytes. A word of up to 22 letters is packed into two left-aligned
//    base-27 codes (digits 1..26, so a shorter word that prefixes a
//    longer one packs smaller, matching byte order); the pair plus the
//    length identifies the word exactly, with no string allocation per
//    occurrence. Longer words also verify by comparing bytes against the
//    first occurrence kept in the input buffer, so no hash collision can
//    merge two different words.
//  - Very long words (sampled average over 16 letters): splitting the
//    latin1 text in native code and counting in a Map wins, because the
//    byte scan dominates and there are few, long words.
//
// Selection never sorts every distinct word: a typed-array sort of the
// counts finds the 10th count, words above it are definite, and the
// lexicographically smallest of the tied words fill the remaining places
// by partial selection.

// require, not import: with no package.json beside main.ts, an import
// line makes Node reparse the file as an ES module on every run.
const { readFileSync, writeFileSync, readdirSync } = require('node:fs');

const POW27 = [];
for (let i = 0; i <= 11; i++) POW27.push(27 ** i);

// CLASS[byte] = letter value 1..26 for a-z, else 0.
const CLASS = new Uint8Array(256);
for (let c = 97; c <= 122; c++) CLASS[c] = c - 96;

function decodeCode(code, out) {
  for (let i = 10; i >= 0; i--) {
    const d = Math.floor(code / POW27[i]) % 27;
    if (d === 0) break;
    out += String.fromCharCode(96 + d);
  }
  return out;
}

function solveTable(buf) {
  const n = buf.length;
  let cap = 1 << 14;
  while (cap * 16 < n) cap <<= 1;
  let k1 = new Float64Array(cap); // first <=11 letters, left-aligned base-27; 0 = empty slot
  let k2 = new Float64Array(cap); // next <=11 letters, same packing
  let cnt = new Uint32Array(cap);
  let wlen = new Int32Array(cap);
  let wstart = new Int32Array(cap); // first occurrence offset (byte check for >22 letters)
  let hpre = new Int32Array(cap); // rolling hash of first <=22 letters, kept for rehashing
  let mask = cap - 1;
  let used = 0;
  const slots = []; // occupied slot indices, for selection without scanning the table

  function grow() {
    const ok1 = k1, ok2 = k2, oc = cnt, ol = wlen, os = wstart, oh = hpre;
    cap <<= 1;
    mask = cap - 1;
    k1 = new Float64Array(cap);
    k2 = new Float64Array(cap);
    cnt = new Uint32Array(cap);
    wlen = new Int32Array(cap);
    wstart = new Int32Array(cap);
    hpre = new Int32Array(cap);
    slots.length = 0;
    for (let j = 0; j < ok1.length; j++) {
      const a = ok1[j];
      if (a !== 0) {
        let h = Math.imul(oh[j] ^ Math.imul(ol[j], 40503), 2246822519);
        h = ((h ^ (h >>> 13)) >>> 0) & mask;
        while (k1[h] !== 0) h = (h + 1) & mask;
        k1[h] = a;
        k2[h] = ok2[j];
        cnt[h] = oc[j];
        wlen[h] = ol[j];
        wstart[h] = os[j];
        hpre[h] = oh[j];
        slots.push(h);
      }
    }
  }

  function bytesEqual(s1, s2, len) {
    for (let j = 0; j < len; j++) {
      if (buf[s1 + j] !== buf[s2 + j]) return false;
    }
    return true;
  }

  let start = -1;
  for (let i = 0; i <= n; i++) {
    const d = i < n ? CLASS[buf[i]] : 0;
    if (d !== 0) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      const len = i - start;
      let a = 0, b = 0, hp = 0;
      const m1 = len < 11 ? len : 11;
      for (let j = 0; j < m1; j++) {
        const dd = buf[start + j] - 96;
        a = a * 27 + dd;
        hp = Math.imul(hp, 31) + dd;
      }
      a *= POW27[11 - m1];
      if (len > 11) {
        const m2 = len < 22 ? len - 11 : 11;
        for (let j = 0; j < m2; j++) {
          const dd = buf[start + 11 + j] - 96;
          b = b * 27 + dd;
          hp = Math.imul(hp, 31) + dd;
        }
        b *= POW27[11 - m2];
      }
      let h = Math.imul(hp ^ Math.imul(len, 40503), 2246822519);
      h = ((h ^ (h >>> 13)) >>> 0) & mask;
      while (true) {
        const ka = k1[h];
        if (ka === 0) {
          k1[h] = a;
          k2[h] = b;
          cnt[h] = 1;
          wlen[h] = len;
          wstart[h] = start;
          hpre[h] = hp;
          slots.push(h);
          used++;
          if (used * 10 > cap * 7) grow();
          break;
        }
        if (ka === a && wlen[h] === len &&
            (len <= 11 || (k2[h] === b && (len <= 22 || bytesEqual(wstart[h], start, len))))) {
          cnt[h]++;
          break;
        }
        h = (h + 1) & mask;
      }
      start = -1;
    }
  }

  function wordOf(slot) {
    if (wlen[slot] > 22) {
      return buf.toString('latin1', wstart[slot], wstart[slot] + wlen[slot]);
    }
    return decodeCode(k2[slot], decodeCode(k1[slot], ''));
  }

  // Byte-order compare of two distinct words via their packed codes;
  // equal codes mean the first 22 letters match, so compare the rest.
  function cmpSlot(x, y) {
    if (k1[x] !== k1[y]) return k1[x] < k1[y] ? -1 : 1;
    if (k2[x] !== k2[y]) return k2[x] < k2[y] ? -1 : 1;
    const lx = wlen[x], ly = wlen[y];
    const m = lx < ly ? lx : ly;
    const sx = wstart[x], sy = wstart[y];
    for (let j = 22; j < m; j++) {
      const d = buf[sx + j] - buf[sy + j];
      if (d !== 0) return d < 0 ? -1 : 1;
    }
    return lx === ly ? 0 : (lx < ly ? -1 : 1);
  }

  let chosen;
  if (used <= 10) {
    chosen = slots.slice();
  } else {
    const counts = new Uint32Array(used);
    for (let i = 0; i < used; i++) counts[i] = cnt[slots[i]];
    counts.sort();
    const thresh = counts[used - 10];
    const definite = [];
    const tied = [];
    for (let i = 0; i < used; i++) {
      const s = slots[i];
      if (cnt[s] > thresh) definite.push(s);
      else if (cnt[s] === thresh) tied.push(s);
    }
    const need = 10 - definite.length;
    const best = []; // `need` lexicographically smallest tied slots, ascending
    for (let i = 0; i < tied.length; i++) {
      const s = tied[i];
      if (best.length === need && cmpSlot(s, best[need - 1]) >= 0) continue;
      let pos = best.length;
      while (pos > 0 && cmpSlot(s, best[pos - 1]) < 0) pos--;
      best.splice(pos, 0, s);
      if (best.length > need) best.length = need;
    }
    chosen = definite.concat(best);
  }
  chosen.sort((x, y) => cnt[y] - cnt[x] || cmpSlot(x, y));
  return chosen.map((s) => wordOf(s) + ' ' + cnt[s]).join('\n');
}

function solveSplit(buf) {
  const parts = buf.toString('latin1').split(/[^a-z]+/);
  const m = new Map();
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];
    if (w) m.set(w, (m.get(w) | 0) + 1);
  }
  const total = m.size;
  if (total <= 10) {
    return [...m]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([w, c]) => w + ' ' + c)
      .join('\n');
  }
  const counts = new Uint32Array(total);
  let i = 0;
  m.forEach((c) => { counts[i++] = c; });
  counts.sort();
  const thresh = counts[total - 10];
  const definite = [];
  const tied = [];
  m.forEach((c, w) => {
    if (c > thresh) definite.push([w, c]);
    else if (c === thresh) tied.push(w);
  });
  tied.sort();
  const need = 10 - definite.length;
  const fill = tied.slice(0, need).map((w) => [w, thresh]);
  return definite.concat(fill)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([w, c]) => w + ' ' + c)
    .join('\n');
}

function solve(buf) {
  // Sample the first 16 KiB: if words average over 16 letters, the
  // native split path is faster; either path is exact on any input.
  const m = buf.length < 16384 ? buf.length : 16384;
  let letters = 0, words = 0, inWord = false;
  for (let i = 0; i < m; i++) {
    if (CLASS[buf[i]] !== 0) {
      letters++;
      if (!inWord) { words++; inWord = true; }
    } else {
      inWord = false;
    }
  }
  if (words > 0 && letters > words * 16) return solveSplit(buf);
  return solveTable(buf);
}

let inPath = process.argv[2];
let outPath = process.argv[3];
if (!inPath) {
  const name = readdirSync('/input').find((f) => f.endsWith('.in'));
  inPath = '/input/' + name;
  outPath = '/output/' + name.slice(0, -3) + '.out';
}
const answer = solve(readFileSync(inPath));
writeFileSync(outPath, answer === '' ? '' : answer + '\n');
