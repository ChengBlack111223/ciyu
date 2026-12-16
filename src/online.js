const canQuery = (k) => /^[a-z][a-z' -]{0,59}$/i.test(k);
let onlineController,
  onlineAudio,
  clips = [];
const responseCache = new Map();
function remoteStop() {
  if (onlineController) onlineController.abort();
  if (onlineAudio) {
    onlineAudio.pause();
    onlineAudio = null;
  }
}
async function getJSON(url, signal) {
  let r = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    referrerPolicy: 'no-referrer',
    credentials: 'omit',
  });
  if (!r.ok) throw Error(r.status === 404 ? 'missing' : 'offline');
  return r.json();
}
const safeUrl = (u) =>
  /^https:\/\/(?:commons\.wikimedia\.org|en\.wiktionary\.org|creativecommons\.org|dictionaryapi\.dev)\/[^\s"<>'\\]*$/.test(
    u,
  );
const refLink = (url, title) =>
  safeUrl(url)
    ? `<a href="${esc(url)}" rel="noreferrer noopener" target="_blank">${esc(title)}${I('ExternalLink', 12)}</a>`
    : esc(title);
function synonymPill(w) {
  const k = normalize(w);
  const local = known(k);
  const zh = local ? relatedGloss(k) : supplementalGloss(k);
  if (zh)
    return btn(
      local ? 'detail' : 'online',
      k,
      `<span lang="en">${esc(w)}</span><span class="relativeZh">${esc(zh)}</span>`,
      'wordPill',
      local ? brief(k) : 'ECDICT 简释 · ' + zh,
    );
  const cached = translations.get(w);
  const translate = cached
    ? '参考译文 · ' + esc(cached)
    : btn('translateSynonym', w, '在线翻译', 'textlink', '单独查询这个近义词的中文意思');
  return `<span class="wordPill synonymLookup">${btn(local ? 'detail' : 'online', k, esc(w), 'textlink')}<span class="relativeZh">${translate}</span></span>`;
}
function onlineContent(obj, k) {
  let sets = obj.slice(0, 3),
    list = sets.flatMap((o) => o.meanings || []).slice(0, 6),
    defs = list.flatMap((x) => x.definitions || []),
    related = uniq(
      list
        .concat(defs)
        .flatMap((x) => x.synonyms || [])
        .filter((w) => typeof w === 'string' && canQuery(w) && normalize(w) !== k),
    ).slice(0, 12);
  let title = sets[0].license || {},
    urls = uniq(sets.flatMap((o) => o.sourceUrls || []));
  let html = list
    .map(
      (x) =>
        `<section class="netmean"><span class="tag">${esc(x.partOfSpeech)}</span>${(x.definitions || [])
          .slice(0, 4)
          .map(
            (d) =>
              `<p>${esc(d.definition)}</p>${d.example ? '<div class="secondary">' + esc(d.example) + '</div>' : ''}`,
          )
          .join('')}</section>`,
    )
    .join('');
  return `<div id="clips" class="row"></div><div id="playing" class="small secondary"></div>
 ${related.length ? `<div class="spaced"><b>近义词</b><div class="relatives onlineSynonyms">${related.map(synonymPill).join('')}</div></div>` : ''}${html}
 <p class="source">${refLink('https://dictionaryapi.dev/', 'Free Dictionary API')} · ${urls.map((u) => refLink(u, 'Wiktionary')).join(' ')} · ${refLink(title.url || '', title.name || '原始许可')}</p>
 ${!known(k) && !supplementalGloss(k) ? btn('newRemote', k, '为这个词补充中文释义', 'subtle fill') : ''}`;
}
async function onlineLookup(k) {
  if (!canQuery(k)) return;
  remoteStop();
  clips = [];
  const control = new AbortController();
  onlineController = control;
  const signal = control.signal,
    el = $('#onlineBody');
  try {
    let res = responseCache.get(k);
    if (!res) {
      res = await getJSON('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(k), signal);
      if (!Array.isArray(res) || !res.length) throw Error('missing');
      if (responseCache.size >= 120) responseCache.clear();
      responseCache.set(k, res);
    }
    if (signal.aborted) return;
    el.innerHTML = onlineContent(res, k);
    const ids = uniq(
      res
        .flatMap((o) => o.phonetics || [])
        .map((x) => x.sourceUrl?.match(/commons\.wikimedia\.org\/w\/index\.php\?curid=(\d+)/)?.[1])
        .filter(Boolean),
    ).slice(0, 6);
    if (ids.length) await loadClips(ids, signal, k);
  } catch (e) {
    if (signal.aborted) return;
    el.innerHTML = `<p class="copy">${e.message === 'missing' ? '在线词典暂未收录这个词，试试换成原形。' : '这次没有连上在线词典。你仍可以使用本机词典和发音。'}</p><div class="row actions spaced">${btn('netretry', k, I('RefreshCw', 16) + '重试', 'subtle')}${known(k) ? btn('detail', k, '本机释义', 'outline') : btn('newRemote', k, '添加释义', 'outline')}</div>`;
  }
}
async function loadClips(ids, signal, k) {
  let clipEl = $('#clips');
  if (!clipEl) return;
  clipEl.innerHTML = '<span class="hint">正在查找原声录音…</span>';
  try {
    const resp = await getJSON(
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Cuser%7Cextmetadata&iiextmetadatafilter=Artist%7CLicenseShortName%7CLicenseUrl&pageids=' +
        ids.join('%7C'),
      signal,
    );
    if (signal.aborted) return;
    for (let page of Object.values(resp.query.pages)) {
      let info = page.imageinfo?.[0],
        src = info?.url?.split('?')[0];
      if (!src || !/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/.+\.(?:ogg|oga|wav|mp3)$/i.test(src))
        continue;
      let meta = info.extmetadata,
        accent = page.title.match(/en[-_ ]([a-z]{2})[-_ ]/i)?.[1]?.toLowerCase();
      let label = { us: '美式', uk: '英式', gb: '英式', au: '澳式', ca: '加式' }[accent] || '英语';
      let attr = meta?.Artist?.value || '';
      let user = attr.match(/\/wiki\/User:([^"&<>?]+)["?]/i)?.[1];
      let author = user ? user.replaceAll('_', ' ') : attr.replace(/<[^>]*>/g, '').trim();
      if (
        !author ||
        author.length > 50 ||
        author.includes('http') ||
        author.includes('%') ||
        (!user && author.split(/\s+/).length > 6)
      )
        author = info.user;
      clips.push({
        src,
        label,
        author,
        url: info.descriptionurl,
        license: meta?.LicenseShortName?.value || '许可',
        lic: (meta?.LicenseUrl?.value || '').replace('http:', 'https:'),
      });
    }
    clipEl.innerHTML = clips
      .map((a, i) => btn('clip', i, I('AudioLines', 16) + a.label + '原声', 'subtle compact'))
      .join('');
  } catch {
    if (!signal.aborted) clipEl.innerHTML = '<span class="hint">本次没有加载到录音，可点上方的发音按钮。</span>';
  }
}
async function playClip(i) {
  const c = clips[i];
  if (!c) return;
  stopSpeech();
  if (onlineAudio) onlineAudio.pause();
  const el = $('#playing'),
    audio = new Audio(c.src);
  onlineAudio = audio;
  audio.playbackRate = prefs().speed;
  el.innerHTML = refLink(c.url, 'Wikimedia Commons') + ' · ' + esc(c.author) + ' · ' + refLink(c.lic, c.license);
  try {
    await audio.play();
  } catch {
    if (onlineAudio === audio) toast('录音加载失败，可点单词旁的发音按钮。');
  }
}
