const emblems = [
  ['初遇海鸥', 'Hello, little reader.', '完成首次单词学习', 1],
  ['扬帆出港', 'A day under sail.', '累计学习 20 个新词', 20],
  ['灯塔守望', 'Keep the light on.', '连续学习 3 天', 3],
  ['跃出深蓝', 'Dive a little deeper.', '专项练习答对 100 题', 100],
  ['乘风远行', 'Up with the wind.', '累计完成 200 次复习', 200],
  ['月色归航', 'Under the same moon.', '累计学习 30 天', 30],
];
function medals() {
  let counters = [0, 0, 0, 0, 0, 0],
    dates = Array(6).fill(''),
    run = 0,
    last = '';
  for (let d of Object.keys(st.days).sort()) {
    let r = st.days[d];
    if (!activeDay(r)) continue;
    run = last && ordinal(d) === ordinal(last) + 1 ? run + 1 : 1;
    last = d;
    counters[0] += r.n + r.r;
    counters[1] += r.n;
    counters[2] = Math.max(counters[2], run);
    counters[3] += r.ok;
    counters[4] += r.r;
    counters[5]++;
    counters.forEach((v, i) => {
      if (!dates[i] && v >= emblems[i][3]) dates[i] = d;
    });
  }
  return emblems.map(([name, eng, rule, goal], i) => ({
    i,
    name,
    eng,
    rule,
    goal,
    n: counters[i],
    date: dates[i],
  }));
}
function album(compact = false) {
  let m = medals(),
    done = m.filter((x) => x.date).length;
  return `<section class="album ${compact ? 'compactalbum' : 'paper block'}"><div class="apart"><h2>海岛集邮册</h2><span class="secondary small">已收集 ${done} / 6</span></div>
 <div class="stampgrid">${m.map((x) => btn('postcard', x.i, `<span class="medalimg">${art(6 + x.i)}${x.date ? '' : I('LockKeyhole', 17)}</span><b>${x.name}</b><small>${x.date ? x.date.replaceAll('-', '.') : '进度 ' + x.n + ' / ' + x.goal}</small>`, x.date ? 'earned' : 'lockedstamp', x.rule)).join('')}</div><p class="hint">点击邮票查看收集条件，已获得的邮票可以制作纪念明信片。</p></section>`;
}
function prize() {
  let m = medals().filter((x) => x.date === localDay());
  if (!m.length) return '';
  const x = m.at(-1);
  return btn(
    'postcard',
    x.i,
    art(x.i + 6) + `<span>今日收集 · ${x.name}<small>查看纪念明信片</small></span>${I('ChevronRight', 18)}`,
    'prize',
  );
}
function postcard(i) {
  let m = medals()[i];
  if (!m.date)
    return `<div class="unearned">${art(i + 6)}<h3>${m.name}</h3><p>${m.rule}</p>${bar(m.n, m.goal)}<small>当前进度 ${m.n} / ${m.goal}</small></div>`;
  requestAnimationFrame(() => drawPost(i));
  return `<canvas id="cardimage" width="1200" height="850" aria-label="${m.name}纪念明信片"></canvas><div class="hint">明信片仅包含昵称、获得日期和当天的学习数量。图片保存在你的设备。</div>${btn('savepost', i, I('Download', 18) + '保存为图片', 'primary fill', '', 'disabled')}`;
}
async function drawPost(i) {
  let canvas = $('#cardimage');
  if (!canvas) return;
  let ctx = canvas.getContext('2d'),
    m = medals()[i],
    d = dayStats(m.date);
  let img = new Image();
  img.src = IMG[i + 6];
  await Promise.all([img.decode(), document.fonts.ready]);
  if (canvas !== $('#cardimage')) return;
  function label(txt, x, y, font, color = '#163d36', w = 1000) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(txt, x, y, w);
  }
  const font = (size, b = 600) => b + ' ' + size + 'px DM,"Microsoft YaHei",sans-serif';
  ctx.fillStyle = '#faf6e9';
  ctx.fillRect(0, 0, 1200, 850);
  ctx.strokeStyle = '#e1dcca';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 1148, 798);
  label('词屿', 77, 117, font(46, 800), '#087c6b');
  label('W O R D   I S L A N D', 201, 111, font(22, 750), '#438e81');
  label('No. 0' + (i + 1) + '   /   06', 956, 110, font(25), '#607c71');
  ctx.save();
  ctx.translate(314, 425);
  ctx.rotate(-0.065);
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.shadowColor = '#42320c22';
  ctx.drawImage(img, -242, -242, 484, 484);
  ctx.restore();
  label(m.date.replaceAll('-', '  /  '), 624, 250, font(26), '#916841');
  label(m.name, 620, 349, font(70, 700));
  label(m.eng, 622, 423, '500 39px Lora, Georgia, serif', '#265a4e', 477);
  ctx.beginPath();
  ctx.strokeStyle = '#b5c3ac';
  ctx.setLineDash([5, 6]);
  ctx.moveTo(625, 466);
  ctx.lineTo(1115, 466);
  ctx.stroke();
  label(prefs().name, 625, 547, font(34, 700), '#16463e', 470);
  label(m.rule, 625, 608, font(31, 450), '#4b655c');
  ctx.beginPath();
  ctx.setLineDash([]);
  ctx.moveTo(80, 704);
  ctx.lineTo(1120, 704);
  ctx.stroke();
  label('新学  ' + d.n + '  词', 82, 767, font(28), '#246052', 310);
  label('复习  ' + d.r + '  次', 460, 767, font(28), '#246052', 310);
  label('练习  ' + d.q + '  题', 850, 767, font(28), '#246052', 260);
  const b = $('[data-act=savepost]');
  if (b) b.disabled = false;
}
function savePost(i) {
  $('#cardimage').toBlob((blob) => {
    if (!blob) {
      toast('图片生成失败，请稍后再试。');
      return;
    }
    download('词屿-' + emblems[i][0] + '.png', blob, 'image/png');
  }, 'image/png');
}
