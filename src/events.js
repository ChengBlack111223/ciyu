function redraw() {
  const y = window.scrollY,
    typed = $('#spelling')?.value;
  render();
  if (typed && $('#spelling')) $('#spelling').value = typed;
  window.scrollTo(0, y);
}
function refreshMain() {
  if (!['game', 'study'].includes(view)) redraw();
}
function toggleStar(k) {
  if (!known(k)) return;
  const old = !!st.starred[k];
  if (old) delete st.starred[k];
  else st.starred[k] = Date.now();
  save();
  for (let a of $$('[data-act=star]'))
    if (a.dataset.v === k) {
      a.classList.toggle('starred', !old);
      a.title = old ? '收藏单词' : '取消收藏';
      a.setAttribute('aria-label', a.title);
    }
  if (view === 'notes') redraw();
  toast(old ? '已取消收藏' : '已加入我的收藏');
}
function showDetail(k) {
  if (!known(k)) return;
  let o = currentPop();
  if (o?.type === 'search') {
    st.recent = uniq([k, ...st.recent]).slice(0, 10);
    save();
  }
  if (o?.type === 'online' && overlay.at(-2)?.type === 'detail' && overlay.at(-2)?.value === k) {
    popBack();
    return;
  }
  pop('detail', k);
}
function drill(list) {
  if (!list.length) {
    toast('当前没有可以练习的单词。');
    return;
  }
  openPractice(0, list);
}
function doAction(a, v, el) {
  if(a.startsWith('coach'))return coachAction(a,el);
  if(a.startsWith('mine'))return mineAction(a,v);
  if(a.startsWith('seek'))return seekAction(a,v,el);
  if(/^ai[A-Z]/.test(a))return studioAction(a,v,el);
  if (a.startsWith('discover')) return discoveryAction(a, v);
  if (a.startsWith('dictate')) return dictateAction(a, v);
  if (a.startsWith('radio')) return radioAction(a, v, el);
  if (a.startsWith('phrase')) return phraseAction(a, v);
  if (a.startsWith('phonetic')) return ipaAction(a, v, el);
  if (a.startsWith('piece')) return pieceAction(a, v);
  if (a.startsWith('family')) return familyAction(a, v, el);
  if (a === 'useRevision') return setNewRevision(v);
  if (
    [
      'readingCenter',
      'readingPin',
      'libraryTab',
      'libraryPage',
      'libraryClear',
      'readingStep',
      'readingAmount',
      'readingNews',
      'topicBoost',
      'readingRadio',
      'readingApply',
    ].includes(a)
  )
    return libraryAction(a, v, el);
  if (a === 'blankFromRead') {
    if (reader?.a.id === v) {
      endReadingSound();
      const list = originalBlanks(clipList(v));
      if (list.length) openPractice(4, list, 'clips');
    }
    return;
  }
  if (a === 'oralFromRead') {
    if (reader?.a.id === v && clipList(v).length) {
      endReadingSound();
      openPractice(5, clipList(v), 'clips');
    }
    return;
  }
  if (a.startsWith('oral')) return oralAction(a, v, el);
  if (
    [
      'readingTargets',
      'refreshFeed',
      'shuffleFeed',
      'readHistory',
      'openArticle',
      'otherEdition',
      'readSize',
      'pointWord',
      'dismissWord',
      'readerForm',
      'hearSurface',
      'hearOriginal',
      'speakOriginal',
      'sayPoint',
      'wordCn',
      'addClip',
      'markRead',
      'sayParagraph',
      'playArticle',
      'readTranslate',
    ].includes(a)
  )
    return readingAction(a, v, el);
  const o = currentPop();
  switch (a) {
    case 'nav':
      go(v);
      break;
    case 'close':
      stopSpeech();
      closeAll();
      break;
    case 'back':
      popBack();
      break;
    case 'confirm': {
      let cb = o.cb;
      popBack();
      cb();
      break;
    }
    case 'read':
      pop(a,v,{mineStrict:!!picked[0]?.strictMode});break;
    case 'guide':
    case 'search':
    case 'profile':
    case 'credits':
    case 'settings':
    case 'scheduleInfo':
    case 'plan':
    case 'date':
    case 'note':
    case 'online':
      pop(a, v);
      break;
    case 'netretry':
      onlineLookup(v);
      break;
    case 'newRemote':
      editList('', [v + '|' + supplementalGloss(v)], '在线查词');
      break;
    case 'clip':
      playClip(+v);
      break;
    case 'clearRecent':
      st.recent = [];
      save();
      paintPop();
      break;
    case 'simulate':
      $('#curveBox').innerHTML = curvePreview(+v);
      break;
    case 'checkIn':
      signToday(v);
      break;
    case 'checkStatus':
      pop('checkStatus', localDay());
      break;
    case 'postcard':
      pop(a, v);
      break;
    case 'savepost':
      savePost(+v);
      break;
    case 'backup':
      dump();
      break;
    case 'restore':
      $('#backupfile').click();
      break;
    case 'extra':
      begin('extra');
      break;
    case 'begin':
      begin(v);
      break;
    case 'flip':
      flip();
      break;
    case 'rate':
      rate(+v);
      break;
    case 'leave':
      leave();
      break;
    case 'undo':
      undo();
      break;
    case 'undoLast':
      undoResult();
      break;
    case 'star':
      toggleStar(v);
      break;
    case 'savenote': {
      let note = $('#noteval').value.trim();
      if (note) st.notes[v] = note;
      else delete st.notes[v];
      save();
      popBack();
      redraw();
      toast(note ? '笔记已保存' : '笔记已清空');
      break;
    }
    case 'detail':
      showDetail(v);
      break;
    case 'addPlan': {
      if (!known(v) || !available(v) || pendingClip(v)) break;
      confirmDo('加入今日学习', '把 ' + W(v) + ' 放进今天的学习队列，第一次评分后再安排复习。', '加入今日学习', () => {
        saveClip(v);
        paintPop();
        refreshMain();
        toast('已加入今日学习。');
      });
      break;
    }
    case 'restoreWord': {
      if (!card(v)?.retired) break;
      confirmDo('恢复学习', '让 ' + W(v) + ' 重新加入今天的复习？', '恢复学习', () => {
        const c = card(v);
        Object.assign(c, { retired: false, relearn: false, hits: 0, due: Date.now(), step: -1, days: 0, streak: 0 });
        save();
        paintPop();
        refreshMain();
        toast('已恢复，今天就可以复习。');
      });
      break;
    }
    case 'removeClip': {
      if (pendingClip(v)) {
        const sourceId = st.clips[v].id;
        delete st.clips[v];
        forgetUnusedReading(sourceId);
        save();
        if (dialog.open) paintPop();
        refreshMain();
        toast('已取消今日加学。');
      }
      break;
    }
    case 'pinEx':
      togglePin(v, +el.dataset.index);
      break;
    case 'revealPin':
      el.closest('.pinRow').outerHTML = pinListRow(v, false);
      break;
    case 'allEx':
      pop('allEx', v);
      if (!examplesFor(v).length) $('#moreWeb button')?.click();
      break;
    case 'playEx':
    case 'synthEx':
    case 'humanEx':
      speakExample(examplesFor(v)[+el.dataset.index], el, a === 'synthEx', a === 'humanEx');
      break;
    case 'siblingEx':
      stopSpeech();
      {
        const box = el.closest('.sampleBox');
        box.innerHTML = sampleContents(v, +el.dataset.index, box.classList.contains('fullSample'));
      }
      break;
    case 'findExamples':
      loadExamples(v, el);
      break;
    case 'translateSynonym':
      if (canQuery(v)) translateLine(v, el);
      break;
    case 'translateOrigin':
      translateLine(rootDB.origins[v][0], el);
      break;
    case 'translateEx':
      translateLine(examplesFor(v)[+el.dataset.index][0], el);
      break;
    case 'pinVoice':
      chooseVoice(v, Number(el.dataset.index));
      break;
    case 'drillVariant': {
      const n = Number(el.dataset.index);
      if (available(v) && voiceBySense(v, n) && !['game', 'study', 'listen'].includes(view))
        launchGame(5, [v], 1, 'variant:' + n, false);
      break;
    }
    case 'listenVariant': {
      const a = voiceBySense(v, Number(el.dataset.index))?.clip;
      if (a && (a.src || prefs().audio !== 'device'))
        speak(W(v), false, {
          el,
          senseClip: a,
          onend: (ok) => {
            if (!ok) toast('这个读音暂时无法播放，试试下方的例句或发音页。');
          },
        });
      break;
    }
    case 'soundSense':
      speak(heteronyms(v)[+el.dataset.index][3], false, {
        el,
        sentence: true,
        hint: { key: v, sense: +el.dataset.index },
      });
      break;
    case 'useAudio': {
      const u=wordUsage(v);
      if(u.ex) speakExample(u.ex,el);
      else speak(u.en,false,{el,sentence:true});
      break;
    }
    case 'speak':
    case 'slow':
    case 'example':
      if (a === 'example') speakExample(clozeInfo(v)?.ex || data(v)[5], el);
      else speak(W(v), a === 'slow', { el });
      break;
    case 'cycle':
      wordOffset++;
      $('#daily').innerHTML = dailyWord();
      break;
    case 'month':
    case 'today':
      month = a === 'today' ? dayDate(today) : new Date(month.getFullYear(), month.getMonth() + Number(v), 1);
      $('#calendar').innerHTML = calendar();
      break;
    case 'resetShelf':
      bookQuery='';
      bookFilter='全部';
      render();
      break;
    case 'bookfilter':
      bookFilter = v;
      render();
      break;
    case 'shelfback':
      listing = null;
      render(true);
      break;
    case 'bookwords':
      if (view !== 'books') go('books');
      listing = newListing(v);
      render(true);
      break;
    case 'switch':
      prefs().book = v;
      save();
      go('home');
      toast('已切换至「' + book().title + '」');
      break;
    case 'notetab':
      notebook = v;
      if (view !== 'notes') go('notes');
      else {
        listing = newListing();
        render(true);
      }
      break;
    case 'range':
      statsDays = +v;
      render();
      break;
    case 'listfilter':
      listing.filter = v;
      listing.page = 0;
      render();
      break;
    case 'page':
      listing.page += Number(v);
      render(true);
      break;
    case 'mask':
      listing.hide = !listing.hide;
      render();
      break;
    case 'unmask':
      el.classList.remove('masked');
      el.dataset.act = 'detail';
      el.title = '查看单词';
      el.setAttribute('aria-label', '查看单词');
      break;
    case 'exportlist': {
      let list = listPool();
      if (list.length) exportList(list);
      else toast('暂时没有可导出的单词。');
      break;
    }
    case 'shadowPins': {
      const list = activePool(listPool());
      if (list.length) openPractice(5, list, 'pins', true);
      else toast('这些词已经设为免学。');
      break;
    }
    case 'drilllist':
      if (activePool(listPool()).length) drill(listPool());
      else toast('列表中没有可以练习的词。熟悉词已免学。');
      break;
    case 'removeError':
      delete st.errors[v];
      save();
      render();
      toast('已移出错词本');
      break;
    case 'create':
    case 'editbook':
      editList(v);
      break;
    case 'importcsv':
      $('#wordfile').click();
      break;
    case 'template':
      download(
        '词屿导入模板.csv',
        '\ufeff单词,释义,英文例句,例句翻译\r\nexplore,,,\r\ntake a break,休息一下,It is time to take a break.,该休息一下了。',
        'text/csv;charset=utf-8',
      );
      break;
    case 'savebook':
      saveBook();
      break;
    case 'deletebook':
      confirmDo(
        '删除自建词书',
        '仅移除「' + book(v).title + '」这本词书。已学进度、补充释义、复习安排和笔记仍会保留。',
        '删除词书',
        () => {
          st.custom = st.custom.filter((b) => b.id !== v);
          if (prefs().book === v) prefs().book = 'cet4';
          save();
          indexWords();
          go('books');
          toast('词书已删除');
        },
        true,
      );
      break;
    case 'sample':
      $('#article').value =
        'A gentle breeze blew across the island. We left the harbor before sunrise to explore a quiet beach. As the tide turned, a tiny sail appeared on the horizon. From the lighthouse, we caught a glimpse of a dolphin in the waves.';
      extract();
      break;
    case 'extract':
      extract();
      break;
    case 'pickall':
      picked.forEach((r) => (r.on = v === 'new' ? !card(r.k) && !pendingClip(r.k) : v === 'all'));
      $('#candidates').innerHTML = readingWords();
      $('#pickedFooter').innerHTML = readerFooter();
      break;
    case 'collect':
    case 'createPicked': {
      let list = picked.filter((r) => r.on).map((r) => r.k);
      if (!list.length) {
        toast('请先选词');
        break;
      }
      if (a === 'collect') {
        list.forEach((k) => (st.starred[k] ??= Date.now()));
        save();
        refreshMain();
        toast('已收藏 ' + list.length + ' 词。');
      } else editList('', list, '阅读摘词 · ' + shortDate(Date.now()));
      break;
    }
    case 'chooseAvatar':
      o.avatar = +v;
      $$('[data-act=chooseAvatar]').forEach((e) => e.classList.toggle('selected', e === el));
      break;
    case 'saveProfile': {
      let n = $('#nickname').value.trim();
      if (!n) {
        toast('请先填写昵称。');
        break;
      }
      prefs().name = n;
      prefs().avatar = o.avatar ?? prefs().avatar;
      save();
      popBack();
      redraw();
      break;
    }
    case 'auto':
    case 'autospeech':
      prefs().auto = !prefs().auto;
      if(!prefs().auto){clearTimeout(voiceTimer);dropStudySound();}
      save();
      if (a === 'auto') paintPop();
      else {
        redraw();
        toast(prefs().auto ? '已开启自动发音' : '已关闭自动发音');
      }
      break;
    case 'audio':
    case 'accent':
    case 'theme':
      stopSpeech();
      prefs()[a] = v;
      if(a==='accent'||a==='audio')dropStudySound();
      save();
      theme();
      paintPop();
      redraw();
      break;
    case 'newsList':
      pop('newsList');refreshNews();break;
    case 'newsUpdate':
      refreshNews(true);break;
    case 'newsDaily':
      prefs().newsDaily=!prefs().newsDaily;clearNews();save();paintPop();redraw();break;
    case 'articles':
      prefs().articles = !prefs().articles;
      clearNews();
      save();
      paintPop();
      redraw();
      break;
    case 'directAudio': {
      speak(W(v), false, { el, provider: 'oxford', accent: el.dataset.accent });
      break;
    }
    case 'humanFirst':
      stopSpeech();
      prefs().humanFirst = !prefs().humanFirst;
      save();
      paintPop();
      redraw();
      break;
    case 'hearNarrator':
      speak('When will the next train arrive at the station?', false, { sentence: true, el });
      break;
    case 'testvoice':
      speak('explore', false, { el });
      break;
    case 'goal':
      $('#goal').value = v;
      $('#goal').dispatchEvent(new Event('input', { bubbles: true }));
      break;
    case 'savePlan': {
      let goal = $('#goal').valueAsNumber;
      if (!(goal >= 0 && goal <= 200 && Number.isInteger(goal))) {
        toast('请输入 0 至 200 的整数。');
        break;
      }
      Object.assign(prefs(), {
        goal,
        batch: +$('#batch').value,
        order: $('#order').value,
        target: +$('#target').value,
      });
      save();
      closeAll();
      redraw();
      toast('学习计划已更新。');
      break;
    }
    case 'listenSetup':
      listenSetup();
      break;
    case 'listenlist': {
      let l = listPool();
      if (activePool(l).length) listenSetup(l, !listing.id && notebook === 'pins');
      else toast('列表中没有可以播放的词。熟悉词已免学。');
      break;
    }
    case 'listenNow':
      listenStart(o);
      break;
    case 'exitlisten':
      go('lab');
      break;
    case 'listenConfig':
      haltStream();
      render();
      listenSetup(streamState.seq);
      break;
    case 'track':
      changeTrack(streamState.at + Number(v));
      break;
    case 'tracklist':
      haltStream();
      render();
      pop('tracklist');
      break;
    case 'jumptrack':
      closeAll();
      changeTrack(+v);
      break;
    case 'playpause':
      playToggle();
      break;
    case 'maskListen':
      streamState.hide = !streamState.hide;
      render();
      break;
    case 'viewtrack':
      haltStream();
      render();
      showDetail(v);
      break;
    case 'listenLoop':
      streamState.loop = !streamState.loop;
      render();
      toast(streamState.loop ? '已开启整组循环' : '切换为顺序播放');
      break;
    case 'listenSpeed': {
      let speeds = [0.7, 0.85, 1, 1.15, 1.3];
      streamState.speed = speeds[(speeds.indexOf(streamState.speed) + 1) % speeds.length];
      render();
      break;
    }
    case 'mode':
      openPractice(+v);
      break;
    case 'sentencePractice':
      if (o?.fullLine !== undefined) {
        o.fullLine = !o.fullLine;
        paintPop();
        break;
      }
      prefs()[a] = !prefs()[a];
      save();
      paintPop();
      break;
    case 'blindPractice':
    case 'echoCheck':
    case 'echoCompare':
      prefs()[a] = !prefs()[a];
      save();
      paintPop();
      break;
    case 'earSwitch':
      if (v === '7') {
        o.earBack = practiceSource;
        practiceSource = 'sounds';
      } else practiceSource = o.earBack;
      practiceMode = +v;
      paintPop();
      break;
    case 'switchmode':
      practiceMode = +v;
      paintPop();
      break;
    case 'practiceCount':
      practiceCount = +v;
      paintPop();
      break;
    case 'play':
      launchGame(
        practiceMode,
        practiceSource === 'selected' ? o.list : poolFor(practiceSource),
        practiceCount,
        practiceContext(o),
        useWholeLine(o),
      );
      break;
    case 'earSelect':
      earSelect(+v);
      break;
    case 'earReplay':
      earReplay(v === 'slow');
      break;
    case 'answer':
      answer(game.choices[+v]);
      break;
    case 'skip':
      answer('');
      break;
    case 'submit': {
      let val = $('#spelling').value.trim();
      if (!val) {
        toast('先输入拼写，或选择「暂时想不起来」。');
        break;
      }
      answer(val);
      break;
    }
    case 'clozeTranslate':
      translateLine(clozeInfo(v).ex[0], el);
      break;
    case 'clue':
      el.textContent = clozeInfo(v).cn;
      el.disabled = true;
      el.classList.add('translation');
      break;
    case 'hint':
      game.hint = 1;
      $('#hintbox').textContent = game.items[game.at][0].toUpperCase() + '…';
      $('#spelling').focus();
      break;
    case 'next':
      nextQuestion();
      break;
    case 'again':
      launchGame(report.mode, report.pool, report.count, report.source, report.line);
      break;
    case 'retry': {
      let words = report.items.filter((i) => !i.ok).map((i) => i.k);
      launchGame(
        report.mode === -1 || (report.mode === 3 && words.length < 2) ? 0 : report.mode,
        words,
        words.length,
        report.source,
        report.line,
        report.mode === 7 ? new Map(report.items.map((i) => [i.k, i.variant])) : null,
      );
      break;
    }
    case 'pair':
      pair(el.dataset.side, v);
      break;
  }
}
document.addEventListener('click', (e) => {
  lastInput = performance.now();
  let el = e.target.closest('button[data-act]');
  if (el && !el.disabled) doAction(el.dataset.act, el.dataset.v, el);
});
document.addEventListener('input', (e) => {
  let t = e.target,
    v = t.value;
  if(t.id==='talkDraft'&&currentPop()?.type==='aiStudio'){
    currentPop().transcript=v.slice(0,6500);
    return editedCoach(currentPop());
  }
  if(t.id==='seekQuery')return editSeek(v);
  if(t.id==='aiDraft')return updateDraft(v);
  if(t.id==='aiBase')return aiKeyChanged();
  if (t.id === 'heardText' && currentPop()?.type === 'dictation') {
    const item = currentPop();
    item.attempt = v;
    if (item.outcome) {
      item.outcome = null;
      $('.dictateResult').innerHTML = '';
      $('[data-act=dictateReset]').textContent = '清空重写';
    }
  }
  if (t.id === 'airSeek') airSeek(+v);
  if (t.id === 'webKeyword') discoveryEdited(v);
  if (t.id === 'readingSearch') filterArticles('q', v);
  if (t.id === 'findbooks') {
    bookQuery = v;
    $('#bookshelf').innerHTML = shelf();
  }
  if (t.id === 'findlist') {
    listing.query = v;
    listing.page = 0;
    $('#listbody').innerHTML = listBody();
  }
  if (t.id === 'familySearch') {
    let o = currentPop();
    o.q = v;
    o.page = 0;
    $('#familyGrid').innerHTML = catalogGrid(o);
  }
  if (t.id === 'q') {
    currentPop().q = v;
    $('#searchresults').innerHTML = searchBlock(v);
  }
  if (t.id === 'goal') {
    $$('[data-act=goal]').forEach((b) => b.classList.toggle('selected', b.dataset.v === v));
    $('#goalhint').textContent = estimate(+v);
  }
  if (t.id === 'entries' || t.id === 'bookName') {
    clearTimeout(pulseTimer);
    pulseTimer = setTimeout(() => {
      if ($('#entries')) testEntries();
    }, 200);
  }
  if (t.id === 'article') {
    reading = v;
    resetMining();
    picked = [];
    $('#pickedFooter').innerHTML = '';
    $('#candidates').innerHTML = '';
  }
});
document.addEventListener('change', (e) => {
  let t = e.target,
    v = t.value;
  if(t.id==='aiProvider' && currentPop()?.type==='aiSettings' && Object.hasOwn(aiProviders,v)){currentPop().provider=v;paintPop();return;}
  if(t.id==='seekChannel'&&currentPop()?.type==='seek')return editSeek($('#seekQuery').value,v);
  if(t.id==='coachAuto' && currentPop()?.type==='aiStudio')currentPop().autoMark=t.checked;
  if(t.id==='mineStrict' && currentPop()?.type==='read')return setMiningRule(t.checked);
  if(t.id==='aiTheme' && currentPop()?.type==='aiStudio' && aiTopics[+v])currentPop().topic=+v;
  if (t.id === 'airSeek' && reader?.air) keepAir(reader);
  if (t.id === 'audioSource' && ['online', 'oxford', 'youdao', 'device'].includes(v)) {
    stopSpeech();
    dropStudySound();
    prefs().audio = v;
    save();
    paintPop();
    redraw();
  }
  if (t.id === 'narrator' && ['female', 'male', 'online'].includes(v)) {
    stopSpeech();
    prefs().narrator = v;
    save();
  }
  if (t.id === 'speed') {
    prefs().speed = +v;
    save();
  }
  if (t.id === 'readingGrade') filterArticles('level', v);
  if (t.id === 'readingTheme') filterArticles('topic', +v);
  if (t.id === 'practiceFrom') {
    practiceSource = v;
    paintPop();
  }
  if (t.id === 'wordfile' || t.id === 'backupfile') {
    readFile(t.files?.[0], t.id === 'backupfile');
    t.value = '';
  }
  if (t.dataset.pick) {
    let item = picked.find((r) => r.k === t.dataset.pick);
    item.on = t.checked;
    $('#pickedFooter').innerHTML = readerFooter();
  }
});
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  popBack();
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    let b = dialog.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) popBack();
  }
});
document.addEventListener('keydown', (e) => {
  lastInput = performance.now();
  if (!st || e.isComposing || e.keyCode === 229 || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
  let k = e.key.toLowerCase(),
    el = e.target;
  if (el.matches('input,textarea,select')) {
    if(e.key==='Enter' && el.id==='seekQuery' && !e.isComposing){e.preventDefault();return seekAction('seekRun');}
    if (e.key === 'Enter' && el.id === 'webKeyword') {
      e.preventDefault();
      runDiscovery();
      return;
    }
    if (e.key === 'Enter' && el.id === 'heardText' && !e.shiftKey) {
      e.preventDefault();
      dictateAction('dictateSubmit');
      return;
    }
    if (e.key === 'Enter' && el.id === 'spelling') {
      e.preventDefault();
      doAction('submit');
    }
    if (e.key === 'Enter' && el.id === 'q') {
      e.preventDefault();
      $('#searchresults [data-act=detail]')?.click() || undefined;
    }
    return;
  }
  if (dialog.open) return;
  let fire = (a) => {
    e.preventDefault();
    a();
  };
  if (view === 'reader' && reader?.air) {
    if (k === ' ' && (!el.closest('button') || el.closest('.airDock'))) return fire(() => radioAction('radioToggle'));
    if (k === 'arrowleft' || k === 'arrowright')
      return fire(() => radioAction('radioStep', k === 'arrowleft' ? -1 : 1));
  }
  if (view === 'listen') {
    if (k === 'escape') fire(() => go('lab'));
    if (k === ' ') fire(playToggle);
    if (k === 'arrowleft' || k === 'arrowright')
      fire(() => changeTrack(streamState.at + (k === 'arrowright' ? 1 : -1)));
    if (k === 's') fire(() => toggleStar(streamState.seq[streamState.at]));
    return;
  }
  if (view === 'reader' && k === 'escape')
    return fire(() => {
      if (reader.finger >= 0) readingAction('dismissWord');
      else go('home');
    });
  if (k === '/' && view !== 'game') fire(() => pop('search'));
  else if (k === 'escape' && ['study', 'game'].includes(view)) fire(leave);
  else if (view === 'study') {
    let w = study.queue[study.at];
    if (k === ' ' || (k === 'enter' && !el.closest('button'))) fire(flip);
    if (study.flip && /^[1234]$/.test(k)) fire(() => rate(+k - 1));
    if (k === 'r') fire(() => speak(W(w)));
    if (k === 's') fire(() => toggleStar(w));
    if (k === 'z') fire(undo);
  } else if (view === 'game') {
    if (game.resolved && (k === 'enter' || k === ' ')) fire(nextQuestion);
    else if (game.mode === 7) {
      if (k === 'r') fire(() => earReplay());
      else if (!game.resolved && /^[12]$/.test(k)) fire(() => earSelect(+k - 1));
    } else if (game.mode === 6) {
      if (k === 'r') fire(() => speak(W(game.items[game.at])));
      else if (!game.resolved && /^[1-9]$/.test(k)) fire(() => pieceAction('piecePick', +k - 1));
      else if (!game.resolved && k === 'backspace') fire(() => pieceAction('pieceDrop', ''));
      else if (!game.resolved && k === 'enter' && !el.closest('button')) fire(() => pieceAction('pieceSubmit', ''));
    } else if (game.mode === 5 && k === 'r') fire(() => oralAction('oralListen', 'normal'));
    else if (
      game.mode === 5 &&
      !game.resolved &&
      k === ' ' &&
      !el.closest('button:not([data-act=oralEnd]):not([data-act=oralStart])')
    )
      fire(() => oralAction(mic?.recording ? 'oralEnd' : 'oralStart'));
    else if (!game.resolved && [0, 1, 4].includes(game.mode) && /^[1234]$/.test(k))
      fire(() => answer(game.choices[+k - 1]));
    else if (k === 'r' && game.mode < 3) fire(() => speak(W(game.items[game.at])));
  }
});

window.addEventListener('online', () => {
  if (!st || !prefs().articles) return;
  if (recommendations && !recommendations.busy && recommendations.items.some((a) => !a.radio && !a.live))
    recommendations.tried = false;
  if (view === 'home') refreshArticles();
  else if (view === 'reader' && reader && !reader.a.radio && !reader.a.live && !reader.revision && !reader.feed.busy)
    verifyReading(reader);
});
