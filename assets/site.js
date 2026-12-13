/* ============================================
   azi36.com 全站交互脚本
   滚动显现 · 卡片光斑 · 导航阴影 · 数字滚动
   ============================================ */

(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 0.0 存储小助手 ----------
     Safari 无痕、浏览器禁 cookie 时 localStorage 一读就抛异常。
     整个脚本在同一个 IIFE 里，任何一处抛错都会把后面所有交互带走，
     所以所有存取都从这里过一遍，失败就当没这功能。 */
  const store = {
    get(k, fallback = null) {
      try { const v = localStorage.getItem(k); return v === null ? fallback : v; } catch (e) { return fallback; }
    },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 存不了就算了 */ } },
    getJSON(k, fallback) {
      try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch (e) { return fallback; }
    },
    setJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 同上 */ } },
    session: {
      get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* 同上 */ } },
    },
  };

  /* ---------- 0.1 深浅色：全站统一入口 ----------
     导航开关与深浅色资源共用当前主题。
     head 里的内联脚本负责在首帧前把存下来的主题贴上去（防白闪）。 */
  const prefersDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = () => {
    const t = document.documentElement.getAttribute('data-theme');
    return t === 'dark' ? true : t === 'light' ? false : prefersDark();
  };
  const root = document.documentElement;
  // 旧日报没有预设主题，和新页面使用相同的默认值。
  if (!root.hasAttribute('data-theme')) root.dataset.theme = 'dark';
  const updateThemeUI = () => {
    const color = getComputedStyle(root).getPropertyValue('--bg').trim();
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.content = color);
    document.querySelectorAll('.theme-toggle').forEach(btn => btn.setAttribute('aria-pressed', String(isDark())));
  };
  window.aziToggleTheme = () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    store.set('azi-theme', root.dataset.theme);
    updateThemeUI();
  };
  updateThemeUI();
  document.querySelectorAll('.theme-toggle').forEach(btn => btn.addEventListener('click', window.aziToggleTheme));

  /* ---------- 0. Twemoji：emoji 统一渲染成 SVG ----------
     CDN 加载失败时优雅降级为系统 emoji */
  const emojify = el => { if (window.twemoji) twemoji.parse(el, { folder: 'svg', ext: '.svg' }); };
  emojify(document.body);

  /* ---------- 1. 导航：滚动后加阴影 ---------- */
  const header = document.querySelector('.site-header');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    // 同一页的频道或站标只回顶部；文章中的当前频道仍可返回目录。
    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = e.target.closest('.site-nav > a, .site-logo, .footer-col > a');
      if (!a || a.href !== location.origin + location.pathname + location.search) return;
      e.preventDefault();
      if (location.hash) history.replaceState(history.state,'',a.href);
      window.scrollTo({top:0});
    });
  }

  /* ---------- 2. 滚动显现动画 ----------
     自动作用于 main 的直接子元素和所有卡片，
     同一网格里的卡片会依次错开出现 */
  const targets = [];
  document.querySelectorAll('main > :not(.card-grid, .desk-intro, .showcase, .prod-grid, .posts)').forEach(el => {
    if (el.matches('.page-desc')) el.style.setProperty('--d','90ms');
    targets.push(el);
  });
  document.querySelectorAll('.card-grid, .prod-grid, .showcase, .posts').forEach(group => {
    [...group.children].forEach((el,i) => {
      el.style.setProperty('--d', (i%4)*75+'ms');
      targets.push(el);
    });
  });

  if (!reduceMotion && 'IntersectionObserver' in window) {
    // 首屏已经绘制的节点始终可见，避免加载延迟时先显示又被隐藏。
    const belowFold = targets.filter(el => el.getBoundingClientRect().top >= innerHeight);
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0 });
    belowFold.forEach(el => {
      el.classList.add('reveal');
      io.observe(el);
    });
    document.addEventListener('focusin',e => e.target.closest('.reveal')?.classList.add('visible'));
  }

  /* ---------- 3. 卡片鼠标光斑追踪 ----------
     mousemove 一秒能来上百次，每次都写 CSS 变量会逼浏览器反复重算样式；
     用 rAF 攒一帧只写一次，效果一样但不掉帧 */
  if (!reduceMotion) {
    let spotCard = null, spotX = 0, spotY = 0, spotQueued = false;
    const flushSpot = () => {
      spotQueued = false;
      if (!spotCard) return;
      spotCard.style.setProperty('--mx', spotX + 'px');
      spotCard.style.setProperty('--my', spotY + 'px');
    };
    document.querySelectorAll('.card, .feature').forEach(card => {
      card.addEventListener('mousemove', e => {
        const r = card.getBoundingClientRect();
        spotCard = card; spotX = e.clientX - r.left; spotY = e.clientY - r.top;
        if (!spotQueued) { spotQueued = true; requestAnimationFrame(flushSpot); }
      });
    });
  }

  /* ---------- 6.4 文章目录：自动生成 + 滚动高亮 ----------
     页面上放 <nav class="toc-list"></nav>，自动收集 .article 里的 h2 */
  const tocList = document.querySelector('.toc-list');
  const article = document.querySelector('.article');
  if (tocList && article) {
    const heads = article.querySelectorAll('h2');
    heads.forEach((h, i) => {
      if (!h.id) h.id = 'sec-' + (i + 1);
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent;
      tocList.appendChild(a);
    });
    const spy = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        tocList.querySelectorAll('a').forEach(x => x.classList.remove('on'));
        const link = tocList.querySelector('a[href="#' + e.target.id + '"]');
        if (link) link.classList.add('on');
      });
    }, { rootMargin: '-70px 0px -65% 0px' });
    heads.forEach(h => spy.observe(h));
  }

  /* ---------- 6.4b 日记目录：静态锚点 + 同款滚动高亮 ---------- */
  const diaryToc = document.querySelector('.diary-toc');
  if (diaryToc) {
    const entries = document.querySelectorAll('.diary-entry[id]');
    const dspy = new IntersectionObserver(es => {
      es.forEach(e => {
        if (!e.isIntersecting) return;
        diaryToc.querySelectorAll('a').forEach(x => x.classList.remove('on'));
        const link = diaryToc.querySelector('a[href="#' + e.target.id + '"]');
        if (link) link.classList.add('on');
      });
    }, { rootMargin: '-70px 0px -55% 0px' });
    entries.forEach(el => dspy.observe(el));
  }

  /* ---------- 6.8 访客计数 ----------
     后端在自有服务器（经 api.azi36.com 暴露）；
     同一会话只计一次，API 不可达时静默隐藏 */
  const visitEl = document.getElementById('visitCount');
  if (visitEl) {
    const API = 'https://api.azi36.com';
    const path = store.session.get('azi-counted') ? '/count' : '/hit';
    fetch(API + path).then(r => r.json()).then(d => {
      if (typeof d.total !== 'number') return;
      store.session.set('azi-counted', '1');
      visitEl.textContent = '访问 ' + d.total.toLocaleString() + ' 次'
        + (typeof d.people === 'number' ? ' · 访客 ' + d.people.toLocaleString() + ' 人' : '');
      visitEl.hidden = false;
    }).catch(() => { /* 后端未就绪时保持隐藏 */ });
  }

  /* ---------- 6.8b 产品访问量 ----------
     每张产品卡一个 data-site（后端登记的站点键）；一次请求拿全部，按键分发。
     产品站自己的记录由各站引的 assets/hit.js 负责，这里只读不写 */
  const prodStats = document.querySelectorAll('.prod-stat[data-site]');
  if (prodStats.length) {
    fetch('https://api.azi36.com/sites').then(r => r.json()).then(d => {
      prodStats.forEach(el => {
        const s = d && d[el.dataset.site];
        if (!s || typeof s.visits !== 'number') return;
        // 对外的说法：累计 N 人使用 M 次（「访问 / 访客」是后台口径，别露出来）
        el.innerHTML = '累计 <b>' + (s.visitors || 0).toLocaleString() + '</b> 人使用 <b>' + s.visits.toLocaleString() + '</b> 次';
        el.hidden = false;
      });
    }).catch(() => { /* 后端未就绪时保持隐藏 */ });
  }

  /* 日报页「显示原文」：整页切一个 class，选择记在本地 */
  const origBtn = document.querySelector('[data-toggle-orig]');
  if (origBtn) {
    const apply = (on) => {
      document.body.classList.toggle('show-orig', on);
      origBtn.setAttribute('aria-pressed', String(on));
      origBtn.textContent = on ? '隐藏原文' : '显示原文';
    };
    apply(store.get('azi-daily-orig') === '1');
    origBtn.addEventListener('click', () => {
      const on = !document.body.classList.contains('show-orig');
      store.set('azi-daily-orig', on ? '1' : '0');
      apply(on);
    });
  }

  /* ---------- 6.9 文章阅读统计 + 点赞 ----------
     每篇文章一个 slug（data-page）；阅读同一会话只计一次 */
  const pageStats = document.getElementById('pageStats');
  if (pageStats) {
    const API = 'https://api.azi36.com';
    const slug = pageStats.dataset.page;
    const likeBtn = document.getElementById('pageLike');

    const renderStats = (d) => {
      if (typeof d.reads !== 'number') return;
      document.getElementById('psReads').textContent =
        `读过 ${d.reads.toLocaleString()} 次 · ${d.readers.toLocaleString()} 人`;
      likeBtn.querySelector('i').textContent = d.likes;
      if (d.liked) likeBtn.classList.add('on');
      pageStats.hidden = false;
    };

    // 每次打开都记一次「读过」（人数按 IP 去重由服务端负责；刷子有每日限量兜底）
    fetch(`${API}/pages/${slug}/hit`, { method: 'POST' })
      .then(r => r.json()).then(renderStats).catch(() => {});

    likeBtn.addEventListener('click', () => {
      if (likeBtn.classList.contains('on')) return;
      likeBtn.classList.add('on');
      fetch(`${API}/pages/${slug}/like`, { method: 'POST' })
        .then(r => r.json()).then(d => {
          if (typeof d.likes === 'number') likeBtn.querySelector('i').textContent = d.likes;
        }).catch(() => {});
    });
  }

  /* ---------- 6.10 文章留言板 ----------
     留言与点赞走后端（PG 落库，按 data-page 归属文章）；点过赞的 id 记在本地防手滑 */
  const msgList = document.getElementById('msgList');
  if (msgList) {
    const API = 'https://api.azi36.com';
    const board = msgList.closest('.msg-board');
    const msgPage = (board && board.dataset.page) || 'home';
    // 后端返回的内容一律当不可信：& < > " ' 全转义，属性和文本位置都安全
    const escMsg = (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const likedSet = new Set(store.getJSON('azi-liked', []));

    const msgRow = (m) => `
      <div class="msg">
        <div class="msg-head"><b>${escMsg(m.name)}</b><time>${escMsg(m.date || '')}</time></div>
        <p>${escMsg(m.text)}</p>
        <button class="msg-like${likedSet.has(String(m.id)) ? ' on' : ''}" data-like="${escMsg(m.id)}" aria-label="点赞">
          ♥ <i>${escMsg(m.likes || 0)}</i>
        </button>
      </div>`;

    const renderMsgs = (msgs) => {
      msgList.innerHTML = msgs.length
        ? msgs.map(msgRow).join('')
        : '<p class="msg-empty">留言本还空着——第一页留给你。</p>';
    };

    fetch(`${API}/msgs?page=${msgPage}`).then(r => r.json())
      .then(d => renderMsgs(d.msgs || []))
      .catch(() => { msgList.innerHTML = '<p class="msg-empty">留言本暂时打不开，回头再来。</p>'; });

    const sendBtn = document.getElementById('msgSend');
    const nameEl = document.getElementById('msgName');
    const msgTextEl = document.getElementById('msgText');
    if (sendBtn && msgTextEl) sendBtn.addEventListener('click', () => {
      const name = nameEl ? nameEl.value.trim() : '';
      const text = msgTextEl.value.trim();
      if (!text) { msgTextEl.focus(); return; }
      const btn = sendBtn;
      btn.disabled = true; btn.textContent = '寄出中…';
      fetch(API + '/msgs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, text, page: msgPage }),
      }).then(r => r.json()).then(d => {
        btn.disabled = false; btn.textContent = '留下';
        if (!d.ok) { btn.textContent = d.error || '没发出去'; setTimeout(() => { btn.textContent = '留下'; }, 2000); return; }
        msgTextEl.value = '';
        const empty = msgList.querySelector('.msg-empty');
        if (empty) empty.remove();
        msgList.insertAdjacentHTML('afterbegin', msgRow(d.msg));
      }).catch(() => { btn.disabled = false; btn.textContent = '网络开小差了'; setTimeout(() => { btn.textContent = '留下'; }, 2000); });
    });

    msgList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-like]');
      if (!btn) return;
      const id = btn.dataset.like;
      if (likedSet.has(id)) return;
      likedSet.add(id);
      store.setJSON('azi-liked', [...likedSet]);
      btn.classList.add('on');
      fetch(`${API}/msgs/${id}/like`, { method: 'POST' }).then(r => r.json()).then(d => {
        if (typeof d.likes === 'number') btn.querySelector('i').textContent = d.likes;
      }).catch(() => {});
    });
  }

  /* ---------- 7. 撒花特效（全站可用） ----------
     用法：window.aziConfetti(x, y) 在屏幕坐标处散开像素。
     粒子放在 popover 宿主里：popover 与 dialog 同属顶层（top layer），
     每次爆炸前重新 show 一次即可压在最晚打开的弹窗之上 */
  window.aziConfetti = function (x, y, count = 20) {
    if (reduceMotion) return;
    let layer = document.getElementById('aziConfettiLayer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'aziConfettiLayer';
      layer.setAttribute('popover', 'manual');
      layer.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;' +
        'background:none;border:0;margin:0;padding:0;pointer-events:none;overflow:hidden;';
      document.body.appendChild(layer);
    }
    try {
      if (layer.matches(':popover-open')) layer.hidePopover();
      layer.showPopover();
    } catch (e) { /* 老浏览器没有 Popover API：粒子仍会落在 body 层 */ }
    const host = layer.isConnected && layer.matches(':popover-open') ? layer : document.body;

    for (let i=0; i<count; i++) {
      const pixel = document.createElement('i');
      pixel.className = 'signal-pixel';
      pixel.style.left = x+'px';
      pixel.style.top = y+'px';
      host.append(pixel);
      const a = Math.random()*2*Math.PI, r = 35+Math.random()*110;
      pixel.animate([
        { transform: 'scale(.4)', opacity: 0 },
        { opacity: 1, offset: .14 },
        { transform: 'translate('+Math.cos(a)*r+'px,'+(Math.sin(a)*r+18)+'px) scale(.3)', opacity: 0 }
      ],{duration: 560+Math.random()*480,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=()=>pixel.remove();
    }
  };

  // 首屏文字与电脑共享同一条彩蛋信号，重复点击替换当前回应。
  const greeting = document.querySelector('.welcome-egg');
  if (greeting) {
    const title = document.querySelector('.name-badge');
    const line = document.querySelector('.intro-line');
    const phrases = [line.textContent,'先让它跑起来，再慢慢打磨。','写累了，听首歌，玩局游戏。'];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const easing = getComputedStyle(root).getPropertyValue('--ease');
    let i = 0, timer, swap, pulse;
    document.addEventListener('azi:signal', () => {
      if (motion.matches) return;
      clearTimeout(pulse);
      document.body.classList.add('signaling');
      pulse = setTimeout(() => document.body.classList.remove('signaling'), 700);
    });
    function typeLine(copy) {
      clearTimeout(swap);
      if (motion.matches) { line.textContent = copy; return; }
      const out = line.animate([{opacity:1},{opacity:0,transform:'translateY(-5px)'}],150);
      swap = setTimeout(() => {
        out.cancel();
        line.textContent = copy;
        line.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:480,easing});
      },145);
    }
    function cycle() {
      clearTimeout(timer);
      if (motion.matches || document.hidden) return;
      timer = setTimeout(() => {
        if (line.getBoundingClientRect().bottom>0) typeLine(phrases[++i%phrases.length]);
        cycle();
      },5400);
    }
    function signal(kind,copy,source) {
      typeLine(copy);
      cycle();
      document.dispatchEvent(new CustomEvent('azi:signal',{detail:kind}));
      if (!motion.matches) {
        const r=source.getBoundingClientRect();
        window.aziConfetti(r.left+r.width*.5,r.top+r.height*.5,14);
      }
    }
    title.addEventListener('click',() => {
      signal('name','读作「矮子」。哎呦喂，轻点！',title);
      if (motion.matches) return;
      title.querySelectorAll('span').forEach((el,n) => el.animate([
        {transform:'none'},{transform:'translateY(-.16em) rotate(-6deg)',color:'var(--brand)'},{transform:'none'}
      ],{duration:520,delay:n*48,easing}));
    });
    greeting.addEventListener('click',() => {
      signal('hello','你好呀，欢迎光临我的小站。',greeting);
    });
    motion.addEventListener('change',cycle);
    document.addEventListener('visibilitychange',cycle);
    cycle();
  }
})();

/* ---------- 7. header 彩蛋：换脸徽标 + 头像大爆炸 ---------- */
(function () {

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;


  // 站长头像：轻点=就地放烟花（不跳转）；拖拽=弹弓，松手满屏飞、撞墙反弹、最后飞回窝里收尾
  var gh = document.querySelector('.nav-gh');
  if (gh && gh.querySelector('img')) {
    function burst(cx,cy,n) { window.aziConfetti(cx,cy,n); }
    function boom(cx, cy, n) {
      if (!flying) { gh.classList.remove('boom'); void gh.offsetWidth; gh.classList.add('boom'); }
      burst(cx, cy, n);
    }
    // 飘一句嘴硬的话
    var SAYS = ['哎哟', '别戳了', '痒', '嗯？', '干嘛', '轻点', '再戳打你', '有完没完'];
    function sayEgg(cx, cy) {
      if (reduceMotion) return;
      var s = document.createElement('span');
      s.className = 'gh-frag'; s.style.fontSize = '13px'; s.style.fontWeight = '700';
      s.textContent = SAYS[Math.floor(Math.random() * SAYS.length)];
      s.style.left = cx + 'px'; s.style.top = cy + 'px';
      document.body.appendChild(s);
      s.animate([
        { transform: 'translate(-50%,-50%) scale(.7)', opacity: 1 },
        { transform: 'translate(-50%,-140%) scale(1)', opacity: 0 }
      ], { duration: 900, easing: 'cubic-bezier(.16,.8,.35,1)' }).onfinish = function () { s.remove(); };
    }

    var down = null, dragging = false, flying = false, samples = [];
    var clickN = 0, lastClick = 0, flyer = null, home = null;

    // 造克隆体来飞，本体留原地 visibility:hidden 占位——布局不塌，Keep Smile 不会顶上来
    function liftOff() {
      home = gh.getBoundingClientRect();
      flyer = gh.cloneNode(true);
      flyer.classList.add('gh-flyer');
      flyer.style.cssText = 'position:fixed;margin:0;pointer-events:none;left:' + home.left +
        'px;top:' + home.top + 'px;width:' + home.width + 'px;height:' + home.height + 'px;z-index:9999';
      flyer.setAttribute('aria-hidden','true');
      flyer.tabIndex=-1;
      document.body.appendChild(flyer);
      gh.style.visibility = 'hidden';
      flying = true;
    }
    function land() {
      if (flyer) { flyer.remove(); flyer = null; }
      gh.style.visibility = '';
      flying = false;
    }

    // 轻点：随机小彩蛋；短时间连点攒怒气，戳满 5 下就炸开、自己满屏乱弹
    function clickEgg() {
      if (flying) return;
      document.dispatchEvent(new CustomEvent('azi:signal',{detail:'avatar'}));
      var r = gh.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var now = performance.now();
      clickN = (now - lastClick < 900) ? clickN + 1 : 1;
      lastClick = now;
      if (clickN >= 5) {
        clickN = 0;
        boom(cx, cy, 26); sayEgg(cx, cy);
        if (!reduceMotion) { liftOff(); var ang = Math.random() * 6.28; fling(home.left, home.top, Math.cos(ang) * 26, Math.sin(ang) * 26); }
        return;
      }
      boom(cx, cy, 8 + Math.floor(Math.random() * 8));
      if (Math.random() < 0.4) sayEgg(cx, cy);
    }

    gh.addEventListener('click', function (e) { e.preventDefault(); if (!e.detail) clickEgg(); });

    gh.addEventListener('pointerdown', function (e) {
      if (flying) return;
      e.preventDefault();
      down = { x: e.clientX, y: e.clientY };
      dragging = false;
      samples = [{ t: performance.now(), x: e.clientX, y: e.clientY }];
      try { gh.setPointerCapture(e.pointerId); } catch (_) {}
    });

    gh.addEventListener('pointermove', function (e) {
      if (!down) return;
      var moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (!dragging && moved > 6 && !reduceMotion) { liftOff(); dragging = true; }
      if (dragging && flyer) {
        flyer.style.left = (e.clientX - home.width / 2) + 'px';
        flyer.style.top = (e.clientY - home.height / 2) + 'px';
        samples.push({ t: performance.now(), x: e.clientX, y: e.clientY });
        if (samples.length > 5) samples.shift();
      }
    });

    gh.addEventListener('pointerup', function (e) {
      if (!down) return;
      try { gh.releasePointerCapture(e.pointerId); } catch (_) {}
      var wasDrag = dragging;
      down = null; dragging = false;
      if (!wasDrag) { clickEgg(); return; }
      var vx = 0, vy = 0;
      if (samples.length >= 2) {
        var a = samples[0], b = samples[samples.length - 1], dt = Math.max(16, b.t - a.t);
        vx = (b.x - a.x) / dt * 16; vy = (b.y - a.y) / dt * 16;
      }
      fling(parseFloat(flyer.style.left), parseFloat(flyer.style.top), vx, vy);
    });

    gh.addEventListener('pointercancel', function () { if (down) { down=null; dragging=false; land(); } });

    function fling(x, y, vx, vy) {
      if (!flyer) return;
      var W = window.innerWidth, H = window.innerHeight, sz = home.width, m = 4;
      var start = performance.now(), last = start, bounces = 0, angle = 0;
      if (Math.hypot(vx, vy) < 6) { var a0 = Math.random() * 6.28; vx = Math.cos(a0) * 15; vy = Math.sin(a0) * 15; }
      function step(now) {
        var dt = Math.min(2.2, (now - last) / 16.67); last = now;
        x += vx * dt; y += vy * dt;
        vx *= 0.997; vy *= 0.997;                 // 摩擦更小，弹得久（治「弹一半就停」）
        var hit = false, sq = 1;
        if (x < m) { x = m; vx = -vx * 0.82; bounces++; hit = true; } else if (x > W - sz - m) { x = W - sz - m; vx = -vx * 0.82; bounces++; hit = true; }
        if (y < m) { y = m; vy = -vy * 0.82; bounces++; hit = true; } else if (y > H - sz - m) { y = H - sz - m; vy = -vy * 0.82; bounces++; hit = true; }
        if (hit) { burst(x + sz / 2, y + sz / 2, 6); sq = 0.78; }   // 撞墙：爆炸 + 挤压
        angle += vx * 0.7;                        // 边飞边转，「乱飞」才有动感
        flyer.style.left = x + 'px'; flyer.style.top = y + 'px';
        flyer.style.transform = 'rotate(' + angle + 'deg) scale(' + sq + ')';
        if (Math.hypot(vx, vy) > 0.3 && (now - start) < 7000 && bounces < 40) requestAnimationFrame(step);
        else returnHome(x, y, angle);
      }
      requestAnimationFrame(step);
    }

    function returnHome(x, y, angle) {
      if (!flyer) { land(); return; }
      var hx = home.left, hy = home.top;
      var anim = flyer.animate(
        [{ left: x + 'px', top: y + 'px', transform: 'rotate(' + angle + 'deg)' },
         { left: hx + 'px', top: hy + 'px', transform: 'rotate(360deg)' }],
        { duration: 680, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
      anim.onfinish = function () {
        flyer.style.left = hx + 'px'; flyer.style.top = hy + 'px'; flyer.style.transform = '';
        flyer.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(.85)' }, { transform: 'scale(1)' }],
          { duration: 460, easing: 'cubic-bezier(0.22, 1.14, 0.36, 1)' }
        );
        burst(hx + home.width / 2, hy + home.height / 2, 8);   // 落窝收尾烟花
        setTimeout(land, 280);
      };
    }
  }

  // ---------- 星级拆成单颗，好让 hover 时一颗颗填充长大（真日期跳过） ----------
  document.querySelectorAll('.rec-score, .card-meta .date').forEach(function (el) {
    var txt = el.textContent;
    if (!/[★☆]/.test(txt)) return;
    var html = '';
    for (var i = 0; i < txt.length; i++) {
      if (txt[i] === '★') html += '<i class="on">★</i>';
      else if (txt[i] === '☆') html += '<i class="off">☆</i>';
    }
    el.innerHTML = html;
  });


})();
