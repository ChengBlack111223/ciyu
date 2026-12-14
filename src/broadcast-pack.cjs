const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto');
const { engTokens } = require('./articles.js');
function loadBroadcasts() {
  const episodes = JSON.parse(fs.readFileSync('broadcast/episodes.json', 'utf8'));
  const ids = new Set(),
    sounds = [];
  for (const a of episodes) {
    assert.match(a.id, /^voa-\d{5,10}$/);
    assert.ok(!ids.has(a.id));
    ids.add(a.id);
    const id = a.id.slice(4),
      file = 'broadcast/' + id + '.mp3',
      name = 'radio-' + id;
    const r = a.radio,
      b = fs.readFileSync(file),
      lines = a.text.split('\n');
    assert.equal(crypto.createHash('sha256').update(b).digest('hex'), r.sha256);
    assert.equal(b.length, r.bytes);
    assert.ok(b.length > 80000 && b.length < 2600000);
    assert.ok(a.title && a.zh && a.art >= 18 && a.art < 75 && a.theme === 9 && r.by && r.story && r.date);
    assert.match(r.url, /^https:\/\/learningenglish\.voanews\.com\/a\/[a-zA-Z0-9_-]+\/\d+\.html$/);
    assert.ok(r.url.endsWith('/' + id + '.html'));
    assert.match(r.media, /^https:\/\/voa-audio\.voanews\.eu\/vle\/[a-zA-Z0-9_./-]+\.mp3$/);
    assert.equal(lines.length, r.cn.length);
    assert.equal(lines.length, r.times.length);
    assert.ok(r.duration >= 16000 && r.duration < 280000);
    assert.ok(r.start >= 0 && Number.isFinite(r.start));
    assert.ok(engTokens(a.text).length >= 28 && a.text.length <= 4100);
    let end = 0;
    lines.forEach((line, i) => {
      const t = r.times[i],
        words = engTokens(line);
      assert.ok(line.length < 690 && words.length && r.cn[i]?.match(/[\u3400-\u9fff]/));
      assert.equal(t.length, 2 + words.length, a.id + ' line ' + i);
      assert.ok(t.every((x) => Number.isInteger(x) && x >= 0 && x <= r.duration));
      assert.ok(t[0] >= end - 2 && t[1] > t[0] + 160, 'Caption order ' + a.id + ' ' + i);
      assert.ok(t.slice(2).every((u, j) => u >= t[0] && u < t[1] && (!j || u >= t[j + 1])));
      end = t[1];
    });
    assert.ok(
      r.quiz.length === 6 && r.quiz[0] && new Set(r.quiz.slice(1, 4)).size === 3 && lines[r.quiz[4]] && r.quiz[5],
    );
    sounds.push({ name, file, bytes: b });
  }
  const credit = episodes
    .map((a) => a.radio.story + '\n' + a.radio.by + ' (' + a.radio.date + ')\n' + a.radio.url + '\n' + a.radio.media)
    .join('\n\n');
  return { episodes, sounds, credit };
}
module.exports = loadBroadcasts;
