// Use full surfaces in examples, the reader, gap questions and both AI tutors.
// Only transitive, separable phrasal verbs admit a short object in the middle.
// In particular “look it up” is valid while “look it after” is not.
const separableVerbs = new Set(
  'pick up|find out|point out|set up|take on|give up|make up|get back|look up|figure out|take out|take off|work out|wake up|carry out|take over|hold up|pull out|turn around|take up|put up|bring back|bring up|bring in|open up|check out|put out|break down|keep up|put down|cut off|turn back|pull up|set out|clean up|shut down|turn over|slow down|wind up|turn up|line up|take back|lay out|hang up|pay off|break up|bring out|pull back|build up|throw out|put on|get down|move in|call out|turn down|back up|put back|send out|blow up|set off|make out|shut up|turn off|bring about|lay down|bring down|hold back|write down|move back|fill out|rule out|move up|pick out|take down|give back|hand over|sum up|pass on|take in|set down|sort out|follow up|fill in|give out|break off|put off|close down|put in|roll out'.split(
    '|',
  ),
);
function usageForms(k, record, surface = '') {
  const forms = [
    k,
    surface,
    ...(record?.[4] || '')
      .split('/')
      .filter((x) => /^[s3idptr]:/.test(x))
      .map((x) => x.slice(2)),
  ];
  if (k === 'equipe') forms.push('équipe');
  if (k === 'congratulation' || k === 'outskirt') forms.push(k + 's');
  return Array.from(new Set(forms.filter(Boolean))).sort((a, b) => b.length - a.length);
}
const phraseSpace = '[ \\t\\u00a0]+';
const objectPronoun = '(?:me|us|you|him|her|it|them|this|that|these|those)';
const objectArticle = '(?:a|an|the|my|your|his|her|its|our|their|this|that|these|those|some)';
const objectToken =
  "(?!(?:to|and|or|but|at|in|of|on|as|is|are|was|were|with|from|when|then|for|that|who|while|if|will|can|should|not|now|here|there)\\b)[a-z][a-z'’‐‑-]{0,26}";
// At most a determiner and two words. Do not skip arbitrary clauses or punctuation.
const shortObject = '(?:' + objectPronoun + '|' + objectArticle + '(?:' + phraseSpace + objectToken + '){1,2}?)';
function usagePattern(k, record, surface = '') {
  const escape = (s) =>
    s
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/['’]/g, "['’]")
      .replace(/ +/g, phraseSpace)
      .replace(/-/g, '[-‐‑ ]');
  const alternatives = usageForms(k, record, surface).map((s) => {
    const words = s.split(' ');
    if (separableVerbs.has(k) && words.length === 2 && words[1] === k.split(' ')[1])
      return escape(words[0]) + phraseSpace + '(?:' + shortObject + phraseSpace + ')?' + escape(words[1]);
    if (
      ['take into consideration', 'make aware', 'make available', 'make visible', 'make explicit'].includes(k) &&
      words.slice(1).join(' ') === k.split(' ').slice(1).join(' ')
    )
      return (
        escape(words[0]) + phraseSpace + '(?:' + shortObject + phraseSpace + ')?' + escape(words.slice(1).join(' '))
      );
    if (k === 'play a role in' && s.endsWith(' a role in'))
      return (
        escape(words[0]) +
        phraseSpace +
        'an?' +
        phraseSpace +
        '(?:(?:important|leading|active|vital|essential|crucial|major|key|small|central|significant|critical|pivotal|decisive|minor|positive)' +
        phraseSpace +
        ')?role' +
        phraseSpace +
        'in'
      );
    if (k === 'draw a conclusion' && s.endsWith(' a conclusion'))
      return escape(words[0]) + phraseSpace + '(?:a' + phraseSpace + 'conclusion|conclusions)';
    return escape(s);
  });
  return new RegExp('(?<![\\p{L}\\p{N}])(' + alternatives.join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
}
function usageParts(ex, k, record) {
  if (!ex?.[0]) return [];
  const result = ex[0].split(usagePattern(k, record, ex[6]));
  if (result.length === 1 && /^[a-z]{3,}$/i.test(k)) {
    const stem = k.endsWith('e') ? k.slice(0, -1) : k;
    const pattern = new RegExp('(?<![a-z])(' + k + '(?:s|d|ed|ing)|' + stem + 'ing)(?![a-z])', 'ig');
    return ex[0].split(pattern);
  }
  return result;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { usagePattern, usageParts, usageForms };
