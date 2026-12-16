// A check-in is a deliberate action on the local calendar day. A quiz, reading
// record, or the end of one batch alone does not prove the daily plan is done.
const checkedIn = (d) => !!d?.checkIn;
function checkStatus(plan = tasks()) {
  const d = dayStats(plan.day);
  const signed = checkedIn(d);
  const left = plan.total + plan.later;
  const ready = !signed && left === 0 && d.n + d.r > 0;
  return { plan, d, signed, left, ready };
}

function checkEntry(state = checkStatus()) {
  const { plan, ready, signed, left } = state;
  const label = signed ? '今日已签到' : ready ? '立即签到' : '今日签到';
  const icon = signed ? 'CircleCheck' : ready ? 'CalendarCheck' : 'LockKeyhole';
  const hint = left ? '还差 ' + fmt(left) + ' 词' : '查看签到条件';
  return btn(
    ready ? 'checkIn' : 'checkStatus',
    plan.day,
    I(icon, 17) + label + (signed || ready || !left ? '' : '<span>' + hint + '</span>'),
    'checkEntry ' + (signed ? 'signed' : ready ? 'ready' : 'locked'),
    signed ? '今日已签到，查看签到记录' : ready ? '立即签到' : '今日签到，' + hint,
  );
}

// Never rely on a previously rendered enabled button. In particular an old
// result screen must not sign for yesterday, or for a new day's empty plan.
function signToday(requestedDay) {
  const now = Date.now(),
    state = checkStatus(tasks(now));
  if (requestedDay !== state.plan.day) {
    go('home');
    toast('日期已更新，请查看今天的学习任务。');
    return;
  }
  if (!state.ready) {
    if (dialog.open) paintPop();
    else redraw();
    toast(state.signed ? '今天已经签到过了。' : '请先完成今天的背词任务。');
    return;
  }
  state.d.checkIn = timeTxt(now);
  save();
  closeAll();
  redraw();
  pop('checkStatus', requestedDay, { success: true });
}

function checkWeek(day) {
  return (
    '<div class="checkWeek" role="list" aria-label="近七天签到记录">' +
    Array.from({ length: 7 }, (_, i) => {
      const key = dayAfter(day, i - 6),
        d = dayDate(key),
        signed = checkedIn(st.days[key]);
      return `<div role="listitem" aria-label="${key} ${signed ? '已签到' : '未签到'}" class="${signed ? 'signed' : ''} ${i === 6 ? 'current' : ''}"><small>${i === 6 ? '今天' : '周' + '日一二三四五六'[d.getDay()]}</small><span>${signed ? I('Check', 17) : d.getDate()}</span></div>`;
    }).join('') +
    '</div>'
  );
}

function checkPanel(success = false) {
  const { plan, d, ready, signed, left } = checkStatus(),
    { day, total, additions, regular, relearn, later } = plan;
  const run = streak(checkedIn, day),
    count = Object.values(st.days).filter(checkedIn).length;
  let headline,
    line,
    action,
    detail = '';
  if (signed) {
    headline = '连续签到 ' + run + ' 天';
    line = shortDate(dayDate(day)) + ' ' + d.checkIn + ' 签到 · 累计 ' + count + ' 天';
    detail = `<div class="checkTotals">${I('BookOpenCheck', 17)}今天新学 ${d.n} 词 · 复习旧词 ${d.reviewKeys.length} 词</div>`;
    action = btn('close', '', '完成', 'primary fill');
  } else if (ready) {
    headline = '今天的背词任务已完成';
    line = '新学 ' + d.n + ' 词 · 复习旧词 ' + d.reviewKeys.length + ' 词';
    action = btn('checkIn', day, I('CalendarCheck') + '立即签到', 'primary fill');
  } else if (left) {
    // The review list includes relearning and previously learned additions.
    // Show each word once, in the same priority order as the study queue.
    const extra = additions.filter((k) => !card(k)?.relearn).length;
    const review = total - regular - extra - relearn.length;
    const rows = [
      ['计划新词', regular],
      ['到期复习', review],
      ['待重学', relearn.length],
      ['今日加学', extra],
      ['稍后复习', later],
    ];
    headline = '还差 ' + fmt(left) + ' 词';
    line = '完成今天的全部背词任务后，就能签到。';
    detail =
      '<div class="checkTasks">' +
      rows
        .filter(([, n]) => n)
        .map(([name, n]) => `<span>${name} <b>${fmt(n)}</b></span>`)
        .join('') +
      '</div>';
    if (relearn.length) detail += '<p class="checkHelp">重学词需要连续选两次「认识」。</p>';
    if (later) detail += '<p class="checkHelp">下一次复习在今天 ' + timeTxt(plan.nextDue) + '。</p>';
    action = total
      ? btn('begin', 'all', (d.n + d.r ? '继续学习' : '开始学习') + I('ArrowRight', 17), 'primary fill')
      : btn('close', '', '知道了', 'outline fill');
  } else {
    headline = '今天还没背过单词';
    line = '至少背一个词，并完成今天的全部任务后才能签到。';
    action =
      countBook(book()) < book().words.length
        ? btn('begin', 'extra', '加学一组' + I('ArrowRight', 17), 'primary fill')
        : btn('nav', 'books', '选择新词书', 'primary fill');
  }
  return `<div class="checkPanel ${signed ? 'signed' : ''} ${success ? 'fresh' : ''}">
    <div class="checkArt">${art(signed ? 8 : 4)}${signed ? '<i>' + I('Check', 21) + '</i>' : ''}</div>
    <h2>${headline}</h2><p>${line}</p>${detail}${checkWeek(day)}
    ${action}
    ${signed && canCreate()?creativeButton(checkStatus(),'signedCreate'):''}
  </div>`;
}

function dayCheckLine(key, d) {
  if (key > localDay()) return '';
  if (key < localDay())
    return checkedIn(d)
      ? `<div class="dayCheck past">${I('CalendarCheck', 17)}${d.checkIn} 已签到</div>`
      : activeDay(d)
        ? '<div class="dayCheck past secondary">当天有学习记录，未签到</div>'
        : '';
  if (checkedIn(d))
    return `<div class="dayCheck apart"><b>${d.checkIn} 已签到</b>${btn('checkStatus', key, '近七天记录' + I('ChevronRight', 15), 'link')}</div>`;
  const state = checkStatus();
  return `<div class="dayCheck apart"><b>${state.ready ? '背词任务已完成' : '今日进度'}</b>${checkEntry(state)}</div>`;
}
