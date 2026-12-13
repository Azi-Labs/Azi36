/* ============================================================
   Azi36 全站迷你播放器
   - 音乐页(music.js 掌管音频)：本脚本只当遥控——导航图标/popover 调 window.AziPlayer，
     并靠 'azi-now' 事件实时反映当前曲。
   - 其余页：本脚本自带音频引擎，从本地 mu-now/mu-queue 接力续播（上一首/下一首/历史），
     并把状态写回，回到音乐页时无缝接上。记忆退出用的就是这套。
   跨页真·无缝做不到（整页刷新会销毁音频），这里是「断点续播」：切页有极短重缓冲，
   浏览器自动播放被拦时图标上出现「继续」，点一下接着放。
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const LS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const LSs = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 满了算了 */ } };
  // 纯文本读取也得包起来：无痕模式下 localStorage 一读就抛，会把整个播放器带走
  const LSt = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const LSd = (k) => { try { localStorage.removeItem(k); } catch (e) { /* 同上 */ } };
  const isMusic = !!document.querySelector('.mu-window');   // 音乐页：只当遥控，不自建音频
  const navSide = document.querySelector('.nav-side');
  // 将播放状态放进导航「音乐」链接。各页到 music/ 的相对深度不一样，
  // 音乐页自己那条还是 './'，所以认文字不认 href。
  const musicLink = [...document.querySelectorAll('.site-nav a')]
    .find((a) => a.textContent.trim() === '音乐');
  if (!musicLink && !navSide) return;

  const fmt = (s) => {
    if (!Number.isFinite(s) || s < 0) return '0:00';
    const m = Math.floor(s / 60), x = Math.floor(s % 60);
    return m + ':' + String(x).padStart(2, '0');
  };

  const cfg = () => ({
    qqUrl: LSt('mu-qq').replace(/\/$/, ''),
    apiUrl: LSt('mu-api').replace(/\/$/, ''),
    key: LSt('mu-qq-key'),
    apiCookie: LSt('mu-api-cookie'),
  });

  // 各页共用同一套取流、断点和错误处理。队列只记录歌曲标识，不存签名直链。
  const musicRoot = new URL('../music/', document.currentScript.src);
  const keyOf = (c) => {
    if (!c) return '';
    if (c.au) return 'au:' + c.au;
    if (c.q) return 'qq:' + c.q;
    if (c.n) return 'ncm:' + c.n;
    if (c.loc && c.db != null) return 'local:' + c.db;
    return c.u || c.t;
  };
  const playable = (c) => c && (c.au || c.n || c.q || (typeof c.u === 'string' && c.u) || (c.loc && c.db != null));
  const restore = () => {
    const now = LS('mu-now'), saved = LS('mu-queue');
    if (!playable(now?.cur)) return null;
    const queue = Array.isArray(saved?.q) ? saved.q.filter(playable) : [];
    const i = queue.findIndex((c) => keyOf(c) === keyOf(now.cur));
    return { ...now, name: saved?.name || '播放队列', queue: i < 0 ? [now.cur] : queue, i: Math.max(0, i) };
  };

  // 音乐页与迷你播放器共用本机曲库，持久化时只保存条目编号。
  const localTrack = (method, value) => new Promise((resolve, reject) => {
    const req = indexedDB.open('mu-local', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction('tracks', method === 'add' || method === 'delete' ? 'readwrite' : 'readonly');
        const store = tx.objectStore('tracks');
        const read = method === 'getAll' ? store.getAll() : store[method](value);
        tx.oncomplete = () => resolve(read.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
  const localFile = (id) => localTrack('get', id).then((row) => {
    if (!row?.blob) throw new Error();
    return row.blob;
  });
  const resolveUrl = (c, signal) => {
    if (c.au) return 'https://api.audius.co/v1/tracks/' + encodeURIComponent(c.au) + '/stream?app_name=Azi36';
    if (c.loc) return c.u || localFile(c.db);
    if (c.u) {
      const url = new URL(c.u, musicRoot);
      // 三首站内原声都不足 1 MB，完整读入可让不支持 Range 的静态服务也能拖动进度条。
      if (/^\.\.\/games\/(?:ddz|tgf|aim)\/bgm\.mp3$/.test(c.u) && url.protocol !== 'file:') {
        return fetch(url, { signal }).then((r) => {
          if (!r.ok) throw new Error();
          return r.blob();
        });
      }
      return url.href;
    }
    const g = cfg();
    let url;
    if (c.q && g.qqUrl) url = g.qqUrl + '/song/url?id=' + encodeURIComponent(c.q);
    if (c.n && g.apiUrl) url = g.apiUrl + '/song/url/v1?id=' + encodeURIComponent(c.n) + '&level=exhigh&timestamp=' + Date.now()
      + (g.apiCookie ? '&cookie=' + encodeURIComponent(g.apiCookie) : '');
    if (!url) return '';
    return fetch(url, { signal, headers: { 'X-Azi-Key': g.key } })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then(({ data }) => {
        const value = c.q ? data : data?.[0]?.url;
        return typeof value === 'string' ? value.replace(/^http:/, 'https:') : '';
      });
  };

  const createTransport = ({ change, progress, ended }) => {
    // 保持原生音频输出。跨域 CDN 不一定允许 Web Audio 读取音频。
    const audio = new Audio();
    const saved = parseInt(LSt('mu-vol'), 10);
    audio.volume = (Number.isNaN(saved) ? 70 : Math.min(100, Math.max(0, saved))) / 100;
    audio.preload = 'metadata';
    let track, position = 0, duration = 0, status = 'idle';
    let request, timer, objectUrl, seeking = false, generation = 0;
    const emit = (next, note = '') => {
      status = next;
      change(status, note);
    };
    const cancel = () => {
      generation++;
      clearTimeout(timer);
      request?.abort();
    };
    const unload = () => {
      cancel();
      audio.pause();
      if (audio.hasAttribute('src')) { audio.removeAttribute('src'); audio.load(); }
      if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
    };
    const fail = (reason) => {
      unload();
      emit('error', reason || (track?.loc ? '本地音频不可用，请重新导入' : '加载失败，点播放重试或换一首'));
    };
    const waitForAudio = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fail('连接超时，点播放重试或换一首'), 18000);
      emit('loading', '正在缓冲…');
    };
    const play = async () => {
      if (!track || status === 'playing' || status === 'loading') return;
      cancel();
      const id = generation;
      request = new AbortController();
      waitForAudio();
      try {
        if (!audio.hasAttribute('src')) {
          const result = resolveUrl(track, request.signal);
          const url = typeof result === 'string' ? result : await result;
          if (id !== generation) return;
          if (!url) return fail('音源未授权或已失效，请在音乐页检查设置');
          seeking = position > 0;
          audio.src = url instanceof Blob ? (objectUrl = URL.createObjectURL(url)) : url;
        }
        await audio.play();
      } catch (error) {
        if (id !== generation) return;
        if (error.name === 'NotAllowedError') {
          clearTimeout(timer);
          emit('paused', '浏览器已暂停自动播放，点播放继续');
        } else fail();
      }
    };
    const pause = () => {
      if (!seeking && audio.readyState && !audio.ended) position = audio.currentTime;
      cancel();
      audio.pause();
      if (track) emit('paused');
    };
    const cue = (c, auto, pos = 0, dur = 0) => {
      unload();
      track = c;
      position = Number.isFinite(pos) ? Math.max(0, pos) : 0;
      duration = dur || c?.d || 0;
      status = 'idle';
      seeking = false;
      progress(position, duration);
      if (auto && c) play();
      else emit(c ? 'paused' : 'idle');
    };
    const seek = (seconds) => {
      if (!duration || !Number.isFinite(seconds)) return;
      position = Math.max(0, Math.min(seconds, duration));
      if (audio.readyState >= 1 && audio.hasAttribute('src')) audio.currentTime = position;
      else seeking = true;
      progress(position, duration, true);
    };
    audio.addEventListener('loadedmetadata', () => {
      if (!track || !audio.hasAttribute('src')) return;
      if (Number.isFinite(audio.duration)) duration = audio.duration;
      if (seeking && duration) audio.currentTime = Math.min(position, Math.max(0, duration - .05));
      seeking = false;
      progress(position, duration);
    });
    audio.addEventListener('playing', () => {
      if (audio.paused || !track) return;
      clearTimeout(timer);
      emit('playing');
    });
    audio.addEventListener('waiting', () => {
      if (!audio.paused && status === 'playing') waitForAudio();
    });
    audio.addEventListener('pause', () => {
      if (audio.paused && !audio.ended && status === 'playing') pause();
    });
    audio.addEventListener('timeupdate', () => {
      if (!track || seeking || !audio.hasAttribute('src') || !audio.readyState) return;
      position = audio.currentTime;
      if (Number.isFinite(audio.duration)) duration = audio.duration;
      progress(position, duration);
    });
    audio.addEventListener('error', () => { if (track && audio.error && audio.hasAttribute('src')) fail(); });
    audio.addEventListener('ended', () => { if (track && audio.ended) ended(); });
    return { audio, cue, play, pause, seek, get status() { return status; },
      get active() { return status === 'playing' || status === 'loading'; },
      get position() { return position; }, get duration() { return duration; } };
  };
  window.AziAudio = { createTransport, restore, keyOf, localTrack };

  /* ---------- DOM：导航 EQ 图标 + popover ---------- */
  const ICN = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="4.6" height="16" rx="1.4"/><rect x="14.4" y="4" width="4.6" height="16" rx="1.4"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="19 20 9 12 19 4 19 20"/><rect x="4" y="5" width="2.4" height="14" rx="1"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="5 4 15 12 5 20 5 4"/><rect x="17.6" y="5" width="2.4" height="14" rx="1"/></svg>',
  };
  const disc = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#e9e9ee"/><circle cx="20" cy="20" r="9" fill="none" stroke="#b8b8c2" stroke-width="1.6"/><circle cx="20" cy="20" r="2" fill="#b8b8c2"/></svg>');

  const wrap = document.createElement('div');
  wrap.className = 'nav-player';
  wrap.hidden = true;
  const indicator = document.createElement(musicLink ? 'span' : 'button');
  indicator.className = 'np-icon';
  indicator.innerHTML = '<span class="np-eq"><i></i><i></i><i></i><i></i></span>';
  wrap.innerHTML = `
    <div class="np-pop" hidden>
      <button class="np-close" aria-label="关闭播放器" title="关闭播放器（停止播放）">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <div class="np-head">
        <img class="np-cover" alt="">
        <div class="np-meta"><b class="np-title">—</b><span class="np-sub"></span></div>
      </div>
      <div class="np-bar"><i class="np-fill"></i></div>
      <div class="np-time"><span class="np-cur">0:00</span><span class="np-dur">0:00</span></div>
      <div class="np-ctrl">
        <button class="np-prev" aria-label="上一首">${ICN.prev}</button>
        <button class="np-play big" aria-label="播放/暂停">${ICN.play}</button>
        <button class="np-next" aria-label="下一首">${ICN.next}</button>
        <a class="np-open" href="${isMusic ? '#' : (location.pathname.includes('/') && !location.pathname.endsWith('/') ? './' : '') + 'music/'}" aria-label="打开音乐频道" title="去音乐频道">${'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'}</a>
      </div>
    </div>`;
  // 导航只保留一个音乐入口。浮层作为同级元素，避免在链接内嵌套按钮。
  if (musicLink) {
    indicator.setAttribute('aria-hidden', 'true');
    musicLink.append(indicator);
    musicLink.classList.add('music-link');
    musicLink.insertAdjacentElement('afterend', wrap);
    $('.np-pop', wrap).id = 'navMusicPopover';
    musicLink.setAttribute('aria-controls', 'navMusicPopover');
  } else {
    wrap.prepend(indicator);
    navSide.insertBefore(wrap, navSide.querySelector('.nav-gh') || null);
  }
  // 修正「去音乐频道」链接的相对路径（子目录页面要回上级）
  const openLink = $('.np-open', wrap);
  if (!isMusic) {
    const depth = location.pathname.replace(/\/[^/]*$/, '/').split('/').filter(Boolean).length;
    openLink.setAttribute('href', (depth > 0 ? '../'.repeat(depth) : './') + 'music/');
  } else {
    openLink.setAttribute('href', './');
  }

  const el = {
    icon: indicator, pop: $('.np-pop', wrap), close: $('.np-close', wrap),
    cover: $('.np-cover', wrap), title: $('.np-title', wrap), sub: $('.np-sub', wrap),
    fill: $('.np-fill', wrap), cur: $('.np-cur', wrap), dur: $('.np-dur', wrap),
    play: $('.np-play', wrap), prev: $('.np-prev', wrap), next: $('.np-next', wrap),
  };

  const trigger = musicLink || el.icon;
  let pinned = false, hideTimer;
  const openPop = () => {
    if (wrap.hidden) return;
    clearTimeout(hideTimer);
    el.pop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => { if (!el.pop.hidden && !wrap.hidden) wrap.classList.add('open'); });
  };
  const closePop = () => {
    clearTimeout(hideTimer);
    trigger.setAttribute('aria-expanded', 'false');
    wrap.classList.remove('open');
    hideTimer = setTimeout(() => { el.pop.hidden = true; }, 180);
  };
  const inside = (e) => e.composedPath().includes(wrap) || e.composedPath().includes(trigger);
  for (const target of [trigger, wrap]) {
    target.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') openPop(); });
    target.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !pinned) hideTimer = setTimeout(closePop, 155);
    });
  }
  el.icon.addEventListener('click', (e) => {
    e.preventDefault();
    pinned = !pinned;
    if (pinned) openPop(); else closePop();
  });
  trigger.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || wrap.hidden) return;
    e.preventDefault();
    pinned = true;
    openPop();
    el.play.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.pop.hidden) {
      pinned = false;
      closePop();
      trigger.focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', (e) => {
    if (!el.pop.hidden && !inside(e)) { pinned = false; closePop(); }
  });
  const hidePlayer = () => {
    pinned = false;
    clearTimeout(hideTimer);
    trigger.removeAttribute('aria-expanded');
    trigger.removeAttribute('aria-label');
    trigger.removeAttribute('aria-keyshortcuts');
    trigger.classList.remove('has-track', 'is-playing');
    wrap.classList.remove('open', 'playing');
    el.pop.hidden = true;
    wrap.hidden = true;
  };

  /* ---------- 关闭：点 × 就彻底收摊 ----------
     停止播放 + 抹掉跨页记忆 mu-now + 收起导航图标。
     下次在音乐页放歌，mu-now 重新写上，图标自己回来。 */
  let closed = false;
  let stopAudio = null;      // 非音乐页的音频引擎晚一点才建，建好后往这儿挂个停止入口
  const shutDown = () => {
    closed = true;
    pinned = false;
    if (isMusic) {
      // 音乐页的音频归 music.js 管，让它自己停（顺带清掉 mu-now）
      if (window.AziPlayer && window.AziPlayer.stop) window.AziPlayer.stop();
      else LSd('mu-now');
    } else {
      if (stopAudio) stopAudio();
      LSd('mu-now');
    }
    hidePlayer();
  };
  el.close.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); shutDown(); });

  /* ---------- 渲染：把 mu-now 画到图标/popover ---------- */
  let curState = { c: null, p: 0, d: 0, pl: false };
  const failedCovers = new Set();
  el.cover.onerror = () => {
    if (el.cover.src !== disc) { failedCovers.add(el.cover.src); el.cover.src = disc; }
  };
  const paint = () => {
    const c = curState.c;
    if (closed || !c) return hidePlayer();
    wrap.hidden = false;
    trigger.classList.add('has-track');
    trigger.setAttribute('aria-keyshortcuts', 'ArrowDown');
    trigger.classList.toggle('is-playing', !!curState.pl);
    trigger.setAttribute('aria-label', '音乐，' + (curState.pl ? '正在播放' : '已暂停') + '，' + c.t);
    el.icon.title = (curState.pl ? '正在播放' : '已暂停') + ' · ' + c.t;
    const image = c.img && !failedCovers.has(c.img) ? c.img : disc;
    if (el.cover.getAttribute('src') !== image) el.cover.src = image;
    el.title.textContent = c.t || '—';
    el.sub.textContent = c.s || '';
    el.cur.textContent = fmt(curState.p);
    el.dur.textContent = fmt(curState.d);
    el.fill.style.width = (curState.d ? Math.min(100, (curState.p / curState.d) * 100) : 0) + '%';
    el.play.innerHTML = curState.pl ? ICN.pause : ICN.play;
    wrap.classList.toggle('playing', !!curState.pl);
  };

  /* ============ 音乐页：遥控模式 ============ */
  if (isMusic) {
    const pull = () => {
      const now = LS('mu-now');
      if (now?.cur) closed = false;
      curState = now && now.cur ? { c: now.cur, p: now.p, d: now.d, pl: now.pl } : { c: null };
      paint();
    };
    window.addEventListener('azi-now', pull);
    window.addEventListener('storage', (e) => { if (e.key === 'mu-now') pull(); });
    el.play.addEventListener('click', () => window.AziPlayer && window.AziPlayer.toggle());
    el.prev.addEventListener('click', () => window.AziPlayer && window.AziPlayer.prev());
    el.next.addEventListener('click', () => window.AziPlayer && window.AziPlayer.next());
    el.fill.parentElement.addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      window.AziPlayer?.seek((e.clientX - r.left) / r.width);
    });
    pull();
    // AziPlayer 可能晚于本脚本就绪，稍后再拉一次
    setTimeout(pull, 300);
    return;
  }

  /* 非音乐页只恢复已经选定的曲目。 */
  const saved = restore();
  if (!saved) return;
  const queue = saved.queue;
  let idx = saved.i, lastSave = 0, lastPlayed;
  const writeNow = () => {
    if (closed) return;
    LSs('mu-now', { cur: queue[idx], i: idx, p: player.position, d: player.duration,
      pl: player.status === 'playing', k: saved.k, ts: Date.now() });
  };
  const player = createTransport({
    change(status, note) {
      const c = queue[idx];
      curState = { c, p: player.position, d: player.duration, pl: player.active };
      paint();
      if (note) el.sub.textContent = note;
      if (status === 'playing' && lastPlayed !== c) {
        lastPlayed = c;
        const prior = LS('mu-history');
        const history = Array.isArray(prior) ? prior.filter((v) => keyOf(v) !== keyOf(c)) : [];
        LSs('mu-history', [c, ...history.slice(0, 59)]);
      }
      writeNow();
    },
    progress(p, d, immediate) {
      curState.p = p;
      curState.d = d;
      el.cur.textContent = fmt(p);
      el.dur.textContent = fmt(d);
      el.fill.style.width = (d ? Math.min(100, p / d * 100) : 0) + '%';
      const now = performance.now();
      if (immediate || (player.status === 'playing' && now - lastSave > 1000)) { lastSave = now; writeNow(); }
    },
    ended() {
      if (queue[idx].preview) player.cue(queue[idx], false);
      else go(LSt('mu-loop') === '1' ? 0 : 1);
    },
  });
  const cue = (auto, p, d) => {
    const c = queue[idx];
    if ('mediaSession' in navigator && window.MediaMetadata) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: c.t || '', artist: c.a || 'Azi36', album: saved.name }); }
      catch (e) { /* 部分浏览器没有系统媒体控件 */ }
    }
    player.cue(c, auto, p, d);
  };
  const go = (offset) => {
    idx = (idx + offset + queue.length) % queue.length;
    cue(!queue[idx].preview);
  };
  stopAudio = () => { player.cue(null, false); };
  el.play.addEventListener('click', () => player.active ? player.pause() : player.play());
  el.prev.addEventListener('click', () => go(-1));
  el.next.addEventListener('click', () => go(1));
  el.fill.parentElement.addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    player.seek(((e.clientX - r.left) / r.width) * player.duration);
  });
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', player.play);
      navigator.mediaSession.setActionHandler('pause', player.pause);
      navigator.mediaSession.setActionHandler('previoustrack', () => go(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => go(1));
    } catch (e) { /* 浏览器未实现此操作 */ }
  }
  window.addEventListener('pagehide', () => { if (player.active) writeNow(); });
  cue(saved.pl && !queue[idx].preview, saved.p, saved.d);
})();
