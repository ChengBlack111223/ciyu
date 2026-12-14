// Match complete surface forms. The same matcher is used in example cards,
// oral practice and fill-in-the-blank. Never highlight "he" in "the".
function usagePattern(k, record, surface = '') {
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
  const alternatives = Array.from(new Set(forms.filter(Boolean)))
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]"));
  return new RegExp('(?<![\\p{L}])(' + alternatives.join('|') + ')(?![\\p{L}])', 'giu');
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
if (typeof module !== 'undefined' && module.exports) module.exports = { usagePattern, usageParts };
