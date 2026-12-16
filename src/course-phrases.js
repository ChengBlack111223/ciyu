// Build lazily after restoring user decks. A lookup examines only candidates
// with the same first word. Keep offsets in the unmodified article for clipping.
let coursePhrases;
function resetCoursePhrases() {
  coursePhrases = null;
}
function buildPhraseIndex(keys, rowFor) {
  const heads = new Map();
  for (const k of keys) {
    if (!/[ ‐‑-]/.test(k)) continue;
    const row = rowFor(k);
    const entry = { k, row };
    const starts = new Set(usageForms(k, row).map((s) => engTokens(s)[0]?.toLowerCase()));
    for (const head of starts) {
      if (!head) continue;
      if (!heads.has(head)) heads.set(head, []);
      heads.get(head).push(entry);
    }
  }
  return heads;
}
function courseMatches(text, active, accept, heads, tokens) {
  const hits = [];
  for (let i = 0; i < tokens.length; i++) {
    const m = tokens[i],
      candidates = heads.get(m[0].toLowerCase());
    if (!candidates) continue;
    let best;
    for (const entry of candidates) {
      const k = entry.k;
      if (!accept(k)) continue;
      const pattern = (entry.pattern ??= new RegExp(usagePattern(k, entry.row).source, 'iuy'));
      pattern.lastIndex = m.index;
      const surface = pattern.exec(text)?.[0];
      if (!surface) continue;
      const exact = active(k);
      if (best && (best.exact !== exact ? best.exact : best.surface.length >= surface.length)) continue;
      let to = i;
      const end = m.index + surface.length;
      while (to + 1 < tokens.length && tokens[to + 1].index < end) to++;
      if (to === i || tokens[to].index + tokens[to][0].length !== end) continue;
      best = { k, surface, exact, index: m.index, from: i, to, sentence: text };
    }
    if (best) {
      hits.push(best);
      i = best.to;
    }
  }
  return hits;
}
function expressionsIn(text, tokens = Array.from(text.matchAll(wordPattern())), only = false) {
  const id = book().id,
    inBook = (k) => bookIndex[k]?.includes(id) === true;
  coursePhrases ??= buildPhraseIndex(Object.keys(bookIndex), data);
  return courseMatches(text, inBook, (k) => available(k) && (!only || inBook(k)), coursePhrases, tokens);
}
function mineOccurrences(text, only) {
  const tokens = Array.from(text.matchAll(wordPattern())),
    expressions = expressionsIn(text, tokens, only);
  const used = new Set(),
    results = [];
  for (const entry of expressions) {
    results.push(entry);
    // A matching expression is a single task. For expressions from other
    // courses, keep any single words that belong to the selected book.
    if (entry.exact) for (let i = entry.from; i <= entry.to; i++) used.add(i);
  }
  for (const [i, m] of tokens.entries()) {
    if (used.has(i)) continue;
    const surface = m[0],
      k = wordLookup(surface);
    results.push({ k, surface, index: m.index });
  }
  return results.sort((a, b) => a.index - b.index || b.surface.length - a.surface.length);
}
