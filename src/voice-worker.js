// Runs off the main/UI thread. Unknown or ambiguous input can use another reader.
const localEnglish = englishReader(voiceTable.dict, voiceTable.uk, voiceTable.variants);
self.onmessage = ({ data }) => {
  const { id, text, hint } = data;
  try {
    const r = localEnglish.prepare(text, hint);
    if (!r.error) {
      const tokens = Array.from(r.phones, (c) => voiceTable.vocab[c]);
      if (tokens.every((n) => Number.isInteger(n) && n > 0 && n <= 177)) {
        self.postMessage({ id, encoded: btoa(String.fromCharCode(...tokens)) });
        return;
      }
    }
  } catch {}
  self.postMessage({ id, encoded: '' });
};
