// 一次只保留一个计时循环。切换标签页或打开导航时冻结时间。
(() => {
  const $ = id => document.getElementById(id);
  const round = $('catchRound'), field = $('ghostZone'), ghost = $('ghost');
  const panel = $('catchPanel'), start = $('catchStart');
  const duration = 30000, record = 'azi-catch-best';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let state = 'idle', best = 0, score, hits, streak, longest, place, gold;
  let remaining, expires, jumpAt, frame;

  function clock() {
    const seconds = Math.ceil(remaining / 1000);
    const timer = $('catchTime');
    if (timer.textContent !== seconds + ' s') timer.textContent = seconds + ' s';
    timer.classList.toggle('hot', seconds <= 5 && seconds > 0);
  }
  function hud() {
    $('catchScore').textContent = score + ' 分';
    $('catchCombo').textContent = streak + ' 连击';
    clock();
    $('catchBest').textContent = '最佳 ' + best;
    $('catchProgress').style.transform = 'scaleX(' + remaining / duration + ')';
  }
  function show(title, body, button) {
    $('catchMessage').textContent = title;
    $('catchMessage').hidden = !title;
    $('catchInfo').textContent = body;
    start.textContent = button;
    $('pauseCatch').hidden = true;
    round.hidden = true;
    panel.hidden = false;
    panel.dataset.state = state;
    if (state === 'paused') panel.dataset.leaveNote = '离开后，本轮挑战的分数和连击会清零。';
    else delete panel.dataset.leaveNote;
    if (state !== 'idle') start.focus({preventScroll:true});
  }
  function reset() {
    state = 'idle';
    try { best = Number(localStorage.getItem(record)) || 0; } catch {}
    score = hits = streak = longest = 0;
    place = -1;
    remaining = duration;
    show('', '30 秒内抓住尽可能多的幽灵。连续命中加分，每第五只双倍，点空就会断连。', '开始挑战');
    hud();
  }
  function move(now) {
    // 九个落点无重叠，桌面可以用数字键直接选对应位置。
    place = place < 0 ? 4 : (place + 1 + Math.floor(Math.random() * 8)) % 9;
    ghost.style.left = (place % 3 + .5) / 3 * 100 + '%';
    ghost.style.top = (Math.floor(place / 3) + .5) / 3 * 100 + '%';
    gold = (hits + 1) % 5 === 0;
    ghost.classList.toggle('gold', gold);
    const key = document.createElement('span');
    key.textContent = place + 1;
    ghost.replaceChildren(key);
    ghost.setAttribute('aria-label', (gold ? '双倍幽灵，数字 ' : '幽灵，数字 ') + (place + 1));
    jumpAt = now + Math.max(700, 1750 - Math.floor(hits/5) * 180);
  }
  function update(now) {
    remaining = Math.max(0,expires - now);
    if (!remaining) {
      state = 'done';
      cancelAnimationFrame(frame);
      if (score > best) {
        best = score;
        document.dispatchEvent(new Event('game:celebrate'));
        try { localStorage.setItem(record,String(best)); } catch {}
      }
      show(score + ' 分','抓住 ' + hits + ' 只 · 最高 ' + longest + ' 连击','再来一局');
      if (hits >= 5) $('catchInfo').textContent += ' · 404 页还藏着一只';
      hud();
      return false;
    }
    if (!reduce.matches && now >= jumpAt) {
      streak = 0;
      move(now);
      hud();
    }
    return true;
  }
  function tick() {
    if (state !== 'playing' || !update(performance.now())) return;
    clock();
    if (!reduce.matches) $('catchProgress').style.transform = 'scaleX(' + remaining / duration + ')';
    else $('catchProgress').style.transform = 'scaleX(' + Math.ceil(remaining / 1000) / 30 + ')';
    frame = requestAnimationFrame(tick);
  }
  function play() {
    if (state === 'playing') return;
    if (state === 'done') reset();
    state = 'playing';
    panel.hidden = true;
    round.hidden = false;
    $('pauseCatch').hidden = false;
    const now = performance.now();
    expires = now + remaining;
    move(now);
    field.focus({preventScroll:true});
    $('ghostScore').textContent = matchMedia('(pointer: fine)').matches ? '按对应数字键或点击幽灵 · 空格暂停' : '点中金色幽灵，得分翻倍。';
    tick();
  }
  function pause() {
    if (state !== 'playing' || !update(performance.now())) return;
    state = 'paused';
    cancelAnimationFrame(frame);
    show('已暂停','本轮 ' + score + ' 分 · 剩余 ' + Math.ceil(remaining/1000) + ' 秒','继续');
  }
  function tap(correct) {
    const now = performance.now();
    if (state !== 'playing' || !update(now)) return;
    if (!correct) { streak = 0; hud(); return; }
    streak++;
    longest = Math.max(streak,longest);
    const gain = (10 + Math.min(10,streak-1)) * (gold ? 2 : 1);
    hits++;
    score += gain;
    if (!reduce.matches) {
      const pop = document.createElement('b');
      pop.className = 'catch-pop';
      pop.style.left = ghost.style.left;
      pop.style.top = ghost.style.top;
      pop.textContent = '+' + gain;
      field.append(pop);
      setTimeout(() => pop.remove(),480);
    }
    move(now);
    hud();
  }
  start.addEventListener('click', play);
  $('pauseCatch').addEventListener('click', pause);
  $('settingsBtn').addEventListener('click', pause);
  field.addEventListener('click', e => {
    if (e.target === ghost || e.target === field) tap(e.target === ghost);
  });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || $('channelMenu').open) return;
    if (state === 'playing' && (e.key === 'Escape' || e.code === 'Space')) {
      e.preventDefault();
      if (!e.repeat) pause();
    } else if (state === 'playing' && /^[1-9]$/.test(e.key) && !e.repeat) {
      tap(Number(e.key) === place + 1);
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide',pause);
  reset();
})();
