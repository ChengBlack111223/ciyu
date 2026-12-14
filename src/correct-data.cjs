// Run after the original data pipeline. Keep legacy keys so imported notes/cards still open.
const fs = require('fs');
const file = 'lexicon.json',
  db = JSON.parse(fs.readFileSync(file, 'utf8'));
const fix = {
  core: ['core', 'kɔːr', 'kɔː', 'n. 核心，要点，果核\nadj. 核心的，最重要的'],
  fax: ['fax', 'fæks', 'fæks', 'n. 传真，传真机\nv. 发传真'],
  ms: ['Ms', 'mɪz', 'mɪz', 'n. 女士（置于姓或姓名前，不表明婚姻状况）'],
  pets: ['pets', 'pets', 'pets', 'n. 宠物（pet 的复数）\nv. 抚摸（pet 的第三人称单数）'],
  sac: ['sac', 'sæk', 'sæk', 'n. 囊，液囊'],
  am: ['am', 'æm', 'æm', 'v. 是（be 的第一人称单数现在式，常弱读为 /əm/）'],
  aids: ['AIDS', 'eɪdz', 'eɪdz', 'n. 艾滋病（获得性免疫缺陷综合征）'],
  cd: ['CD', 'ˌsiːˈdiː', 'ˌsiːˈdiː', 'n. 激光唱片，光盘'],
  dvd: ['DVD', 'ˌdiː viː ˈdiː', 'ˌdiː viː ˈdiː', 'n. 数字多功能光盘，数字影碟'],
  phd: ['PhD', 'ˌpiː eɪtʃ ˈdiː', 'ˌpiː eɪtʃ ˈdiː', 'n. 博士学位，博士（Doctor of Philosophy）'],
  tv: ['TV', 'ˌtiːˈviː', 'ˌtiːˈviː', 'n. 电视机，电视节目'],
  vcd: ['VCD', 'ˌviː siː ˈdiː', 'ˌviː siː ˈdiː', 'n. 视频光盘，影碟（Video CD）'],
  ohp: ['OHP', 'ˌoʊ eɪtʃ ˈpiː', 'ˌəʊ eɪtʃ ˈpiː', 'n. 投影仪（overhead projector 的缩写）'],
  'up-to-date': ['up-to-date', 'ˌʌp tə ˈdeɪt', 'ˌʌp tə ˈdeɪt', 'adj. 最新的，跟上时代的'],
  'account for': ['account for', 'əˈkaʊnt fɔːr', 'əˈkaʊnt fɔː', 'phr. 占（某个比例），解释，说明……的原因'],
  'in spite of': ['in spite of', 'ɪn ˈspaɪt əv', 'ɪn ˈspaɪt əv', 'prep. 尽管，虽然'],
  'ice cream': ['ice cream', 'ˈaɪs kriːm', 'ˌaɪs ˈkriːm', 'n. 冰激凌'],
  'bring about': ['bring about', 'brɪŋ əˈbaʊt', 'brɪŋ əˈbaʊt', 'phr. 引起，导致，使发生'],
  'space shuttle': ['space shuttle', 'ˈspeɪs ʃʌtəl', 'ˈspeɪs ʃʌtəl', 'n. 航天飞机'],
  'thousand-fold': ['thousand-fold', 'ˈθaʊzənd foʊld', 'ˈθaʊzənd fəʊld', 'adj. 千倍的\nadv. 千倍地'],
};
for (let [k, vals] of Object.entries(fix)) {
  if (!db.dict[k]) throw new Error('Missing ' + k);
  db.dict[k].splice(0, 4, ...vals);
}
for (const line of fs.readFileSync('lexical-fixes.txt', 'utf8').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const [k, w, meaning] = line.split('|');
  if (!db.dict[k] || w.toLowerCase() !== k || !meaning) throw new Error(line);
  db.dict[k][0] = w;
  db.dict[k][3] = meaning.replaceAll('\\n', '\n');
}
// 'lives' is the third person of 'live', but its plural reading belongs to 'life'.
db.dict.live[4] = db.dict.live[4]
  .split('/')
  .filter((x) => x !== 's:lives')
  .join('/');
const aliases = new Map([
  ['reservior', 'reservoir'],
  ['uptodate', 'up-to-date'],
]);
for (let b of db.books) {
  b.words = [...new Set(b.words.filter((k) => k !== 'cance').map((k) => aliases.get(k) || k))];
}
fs.writeFileSync(file, JSON.stringify(db));
