// Convert only the hand-edited pronunciations in phonetics.txt. Long vowels and
// stress in the small English neural model are encoded differently from display IPA.
const fs = require('node:fs'),
  path = require('node:path');
function toTokens(ipa, uk) {
  let t = ipa
    .replace(/\./g, '')
    .replace(/r/g, 'ɹ')
    .replace(/dʒ/g, 'ʤ')
    .replace(/tʃ/g, 'ʧ')
    .replaceAll('eɪ', 'A')
    .replaceAll('aɪ', 'I')
    .replaceAll('ɔɪ', 'Y')
    .replaceAll('aʊ', 'W')
    .replaceAll('oʊ', 'O')
    .replaceAll('əʊ', 'Q')
    .replaceAll('ɝː', 'ɜɹ')
    .replaceAll('ɝ', 'ɜɹ')
    .replaceAll('ɚ', 'əɹ')
    .replaceAll('eə', uk ? 'ɛː' : 'ɛə')
    .replaceAll('e', 'ɛ')
    .replaceAll('g', 'ɡ');
  if (uk) t = t.replaceAll('æ', 'a');
  else t = t.replaceAll('ː', '');
  const v = 'AIOQWYaiuæɑɒɔəɛɜɪʊʌ';
  let out = '',
    stress = t.includes('ˈ') ? '' : 'ˈ';
  for (let c of t) {
    if (c === 'ˈ' || c === 'ˌ') {
      stress = c;
      continue;
    }
    if (stress && v.includes(c)) {
      out += stress;
      stress = '';
    }
    out += c;
  }
  return out;
}
function variantsFor(uk = false, source = 'phonetics.txt') {
  const table = Object.create(null);
  for (const row of fs.readFileSync(source, 'utf8').split(/\r?\n/)) {
    if (!row || row.startsWith('#')) continue;
    const [key, us, gb, tag] = row.split('|');
    if (tag) (table[key] ??= []).push(toTokens(uk ? gb : us, uk));
  }
  return table;
}
// Selected gaps in the bundled texts, based on the en_US ipa-dict / CMU list.
// CMU's unstressed and stressed ER are distinct here. These are hints for the
// two narrators, not transcriptions displayed as dictionary pronunciations.
function cmuTokens(source, uk) {
  const primary = source
    .replace(/ɫ/g, 'l')
    .replace(/hw/g, 'w')
    .replace(/[əɝ]/g, (c, i) => {
      const strong = /[ˈˌ][^æɑɔəɝɛɪaiuʊeo]*$/.test(source.slice(0, i));
      return c === 'ɝ' ? (strong ? 'ɝ' : 'ɚ') : strong ? 'ʌ' : 'ə';
    });
  let p = toTokens(primary, uk);
  if (uk)
    p = p
      .replace(/O/g, 'Q')
      .replace(/ɜɹ/g, 'ɜː')
      .replace(/ɑɹ(?=[^ˌˈAaɛiɪOQuɔɒə]|$)/g, 'ɑː')
      .replace(/ɑ(?!ː)/g, 'ɒ')
      .replace(/ɔ/g, 'ɔː')
      .replace(/ɹ(?![ˈˌ]?[AIOQWYaiuæɑɒɔəɛɜɪʊʌ])/g, '')
      .replace(/([ˌˈ])([iu])(?=[^ː]|$)/g, '$1$2ː');
  return p;
}
function makeLexicon(folder, uk = false) {
  const load = (f) => JSON.parse(fs.readFileSync(path.join(folder, f + '.json'), 'utf8'));
  const u = uk ? 'gb' : 'us';
  const dict = Object.assign(Object.create(null), load(u + '_silver'), load(u + '_gold'));
  return dict;
}
// The existing IPA overlay is used only for gaps in the Misaki vocabulary.
// Prefer a known spelling variant to letter-by-letter guesswork.
function gapEntries(dict, entries, uk) {
  const table = Object.create(null);
  const assign = (k, p) => {
    table[k] = p;
    dict[k] = p;
  };
  for (const [k, d] of Object.entries(entries)) {
    if (dict[k] || dict[d[0]] || !/^[a-z]+$/.test(k) || k.length < 3) continue;
    const ipa = d[uk ? 2 : 1] || d[uk ? 1 : 2];
    if (!ipa) continue;
    const p = toTokens(ipa, uk);
    if (!/^[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻbdfhjklmnpstvwzðŋɡɹɾʃʊʒʤʧθᵊˌˈː]+$/.test(p) || p.length > 56) continue;
    assign(k, p);
  }
  for (const [k, ipa] of Object.entries(require('./voice-extra.json'))) {
    if (dict[k]) continue;
    const p = cmuTokens(ipa, uk);
    if (/^[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻbdfhjklmnpstvwzðŋɡɹɾʃʊʒʤʧθᵊˌˈː]+$/.test(p)) assign(k, p);
  }
  // Course examples contain names and technical terms outside the base
  // pronunciation model. Never replace a curated pronunciation with a guess.
  for (const [k, pair] of Object.entries(require('./course-voice.json'))) {
    if (dict[k]) continue;
    const p = toTokens(pair[uk ? 1 : 0], uk);
    if (/^[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻbdfhjklmnpstvwzðŋɡɹɾʃʊʒʤʧθᵊˌˈː]+$/.test(p)) assign(k,p);
  }
  for (const [k, both] of Object.entries({
    marie: ['məɹˈi', 'məɹˈiː'],
    leon: ['lˈiɑn', 'lˈiːɒn'],
    poorest: ['pˈʊɹəst', 'pˈɔːɹɪst'],
    heavier: ['hˈɛviəɹ', 'hˈɛviə'],
    youtube: ['jˈutub', 'jˈuːʧuːb'],
    wiki: ['wˈɪki', 'wˈɪki'],
    wikipedia: ['wˌɪkipˈidiə', 'wˌɪkipˈiːdiə'],
    leibniz: ['lˈIbnɪts', 'lˈIbnɪts'],
    al: ['ˈæl', 'ˈal'],
    st: ['sˈAnt', 'sˈAnt'],
    oregon: ['ˈɔɹɪɡən', 'ˈɒɹɪɡən'],
    sincerest: ['sɪnsˈɪɹɪst', 'sɪnsˈɪəɹɪst'],
    protestors: ['pɹˈOtɛstəɹz', 'pɹˈQtɛstəz'],
    bookshelves: ['bˈʊkʃˌɛlvz', 'bˈʊkʃˌɛlvz'],
    antiderivative: ['ˌæntidəɹˈɪvətɪv', 'ˌantidɪɹˈɪvətɪv'],
    subscript: ['sˈʌbskɹɪpt', 'sˈʌbskɹɪpt'],
    sitemap: ['sˈItmˌæp', 'sˈItmˌap'],
    skincare: ['skˈɪnkˌɛɹ', 'skˈɪnkˌɛː'],
    flatback: ['flˈætbˌæk', 'flˈatbˌak'],
    leafcutter: ['lˈifkˌʌɾəɹ', 'lˈiːfkˌʌtə'],
    undergone: ['ˌʌndəɹɡˈɔn', 'ˌʌndəɡˈɒn'],
    qipao: ['ʧˈipˌW', 'ʧˈiːpˌW'],
    mahjong: ['mɑʒˈɑŋ', 'mɑːʒˈɒŋ'],
    shanghainese: ['ʃˌæŋhInˈiz', 'ʃˌaŋhInˈiːz'],
    toki: ['tˈOki', 'tˈQki'],
    pona: ['pˈOnə', 'pˈQnə'],
    jamin: ['ʤˈAmɪn', 'ʤˈAmɪn'],
    farid: ['fəɹˈid', 'fəɹˈiːd'],
    pokemon: ['pˈOkəmˌɑn', 'pˈQkəmˌɒn'],
    ctrl: ['kəntɹˈOl', 'kəntɹˈQl'],
    pocketknives: ['pˈɑkət nˌIvz', 'pˈɒkɪt nˌIvz'],
    phrasebook: ['fɹˈAzbˌʊk', 'fɹˈAzbˌʊk'],
    downloader: ['dˈWnlˌOdəɹ', 'dˈWnlˌQdə'],
    fifa: ['fˈifə', 'fˈiːfə'],
    spongebob: ['spˈʌnʤbˌɑb', 'spˈʌnʤbˌɒb'],
    fibonacci: ['fˌɪbənˈɑʧi', 'fˌɪbənˈɑːʧi'],
    ouija: ['wˈiʤə', 'wˈiːʤə'],
    aquarium: ['əkwˈɛɹiəm', 'əkwˈɛːɹiəm'],
    wollongong: ['wˈʊlənɡɔŋ', 'wˈʊlənɡɒŋ'],
    adlib: ['ˈæd lˌɪb', 'ˈad lˌɪb'],
    denouement: ['dˌAnumˈɑn', 'dˌAnuːmˈɒn'],
    et: ['ɛt', 'ɛt'],
    cetera: ['sˈɛtəɹə', 'sˈɛtᵊɹə'],
    sci: ['sˈI', 'sˈI'],
    fi: ['fˈI', 'fˈI'],
    wi: ['wˈI', 'wˈI'],
    withdrew: ['wɪðdɹˈu', 'wɪðdɹˈuː'],
    withdrawn: ['wɪðdɹˈɔn', 'wɪðdɹˈɔːn'],
    quran: ['kəɹˈɑn', 'kʊɹˈɑːn'],
    bouteflika: ['butəflˈikə', 'buːtəflˈiːka'],
    fyodor: ['fjˈɔdɔɹ', 'fjˈɔːdɔː'],
    putin: ['pˈutɪn', 'pˈuːtɪn'],
    tebboune: ['tɛbˈun', 'tɛbˈuːn'],
    ravenswood: ['ɹˈAvənzwʊd', 'ɹˈAvənzwʊd'],
    lojban: ['lˈɔʒbɑn', 'lˈɒʒban'],
    musa: ['mˈusə', 'mˈuːsə'],
    musée: ['mjuzˈA', 'mjuːzˈA'],
    french: ['fɹˈɛnʧ', 'fɹˈɛnʧ'],
    non: ['nˌɑn', 'nˌɒn'],
    turvy: ['tˈɜɹvi', 'tˈɜːvi'],
    capita: ['kˈæpɪtə', 'kˈapɪtə'],
    avant: ['əvˌɑnt', 'avˌɒn'],
    de: ['də', 'də'],
    le: ['lə', 'lə'],
    multi: ['mˌʌlti', 'mˌʌlti'],
    prefecture: ['pɹˈifɛkʧəɹ', 'pɹˈiːfɛkʧə'],
    eiffel: ['ˈIfᵊl', 'ˈIfᵊl'],
    karl: ['kˈɑɹl', 'kˈɑːl'],
    paul: ['pˈɔl', 'pˈɔːl'],
    linda: ['lˈɪndə', 'lˈɪndə'],
    hong: ['hˈɔŋ', 'hˈɒŋ'],
    kong: ['kˈɔŋ', 'kˈɒŋ'],
    freshwater: ['fɹˈɛʃwˌɔɾəɹ', 'fɹˈɛʃwˌɔːtə'],
    saltwater: ['sˈɔltwˌɔɾəɹ', 'sˈɒltwˌɔːtə'],
    galapagos: ['ɡəlˈɑpəɡəs', 'ɡəlˈapəɡəs'],
    tuition: ['tuˈɪʃən', 'tjuˈɪʃᵊn'],
    kilometres: ['kɪlˈɑməɾəɹz', 'kɪlˈɒmɪtəz'],
    km: ['kˌA ˈɛm', 'kˌA ˈɛm'],
    sq: ['skwˈɛɹ', 'skwˈɛː'],
    ms: ['mˈɪz', 'mˈɪz'],
    tv: ['tˌi vˈi', 'tˌiː vˈiː'],
    ohp: ['ˌO ˌAʧ pˈi', 'ˌQ ˌAʧ pˈiː'],
    cd: ['sˌi dˈi', 'sˌiː dˈiː'],
    dvd: ['dˌi vˌi dˈi', 'dˌiː vˌiː dˈiː'],
    vcd: ['vˌi sˌi dˈi', 'vˌiː sˌiː dˈiː'],
  }))
    assign(k, both[uk ? 1 : 0]);
  return table;
}
module.exports = { toTokens, variantsFor, makeLexicon, gapEntries };
