/* 独立游戏的视口、场景特效。动效与对局计时相互独立。 */
(() => {
  const body = document.body;
  const world = body.dataset.world;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.querySelector('.world-fx');
  const full = document.getElementById('fullView');
  const start = document.querySelector('.game-start');
  const ctx = canvas.getContext('2d');
  const paint = getComputedStyle(body);
  const token = name => paint.getPropertyValue('--' + name).trim();
  const light = token('play-fg'), gold = token('sun'), mint = token('play-accent');

  // 网站入口只在设置中出现。原生对话框隔离焦点和点击，关掉时不触发场景里的返回。
  const settings = document.getElementById('channelMenu');
  const gear = document.getElementById('settingsBtn');
  const content = settings.querySelector('.settings-body');
  const title = document.getElementById('settingsTitle');
  const close = document.getElementById('closeSettings');
  const icon = paths => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
  const cog = '<path fill-rule="evenodd" d="m9.9 1-.56 2.64-1.45.62-2.3-1.45-2.78 2.78 1.45 2.3-.62 1.45L1 9.9v4.2l2.64.56.62 1.45-1.45 2.3 2.78 2.78 2.3-1.45 1.45.62L9.9 23h4.2l.56-2.64 1.45-.62 2.3 1.45 2.78-2.78-1.45-2.3.62-1.45L23 14.1V9.9l-2.64-.56-.62-1.45 1.45-2.3-2.78-2.78-2.3 1.45-1.45-.62L14.1 1ZM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z"/>';
  const brass = '<defs><linearGradient id="gearGold" x1="0" y1="0" x2=".25" y2="1">' +
    '<stop stop-color="var(--paper)"/><stop offset=".36" stop-color="var(--beam)"/>' +
    '<stop offset=".8" stop-color="var(--sun)"/><stop offset="1" stop-color="var(--market-sky)"/>' +
    '</linearGradient></defs>';
  gear.innerHTML = icon((world === 'tgf' ? brass : '') + cog);
  close.innerHTML = icon('<path d="m6 6 12 12M6 18 18 6"/>');
  const navIcons = {
    '.arcade-link':'<path d="M7 5h10q3 0 4 5l1 6c.65 3.8-2.8 4.8-5 2l-2-2H9l-2 2c-2.2 2.8-5.65 1.8-5-2l1-6q1-5 4-5Z"/><path d="M6 10.5h4M8 8.5v4M15.1 11.5h.1m2.6-2.4h.1"/>',
    '#sndBtn':'<path d="M11 4 6 9H3v6h3l5 5Z"/><path class="waves" d="M15 8q4 4 0 8m3-11q7 7 0 14"/><path class="silent" d="m16 10 5 5m0-5-5 5"/>',
    '.theme-toggle':'<path d="M21 13A9 9 0 1 1 11 3a7.5 7.5 0 0 0 10 10Z"/>',
    '#fullView':'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/>'
  };
  for (const [sel,paths] of Object.entries(navIcons)) {
    settings.querySelector(sel)?.insertAdjacentHTML('afterbegin',icon(paths));
  }
  const levels = settings.querySelectorAll('input[type=range]');
  function showLevel(input) {
    input.nextElementSibling.value = input.value+'%';
    input.style.setProperty('--level',input.value+'%');
  }
  for (const input of levels) input.addEventListener('input',()=>showLevel(input));

  const confirmLeave = document.createElement('section');
  confirmLeave.className = 'confirm-leave';
  confirmLeave.hidden = true;
  confirmLeave.innerHTML = '<p id="leaveNote"></p><div><button type="button">留在游戏</button><a></a></div>';
  settings.append(confirmLeave);
  const stay = confirmLeave.querySelector('button');
  const onward = confirmLeave.querySelector('a');
  let origin;
  function resetMenu() {
    title.textContent = '设置';
    settings.removeAttribute('aria-describedby');
    content.hidden = false;
    confirmLeave.hidden = true;
    origin?.focus({preventScroll:true});
    origin = null;
  }
  gear.addEventListener('click',()=>{
    if (settings.open) return;
    resetMenu();
    levels.forEach(showLevel);
    settings.showModal();
    settings.scrollTop = 0;
    gear.setAttribute('aria-expanded','true');
  });
  settings.addEventListener('close',()=>{
    gear.setAttribute('aria-expanded','false');
    origin = null;
    gear.focus({preventScroll:true});
  });
  content.addEventListener('click', e=>{
    const link = e.target.closest('a[href]');
    if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || link.target === '_blank') return;
    const active = document.querySelector('[data-leave-note]:not([hidden])');
    if (!active) return;
    e.preventDefault();
    origin = link;
    const destination = link.getAttribute('aria-label') || link.textContent.trim();
    title.textContent = '离开游戏？';
    confirmLeave.querySelector('p').textContent = active.dataset.leaveNote;
    settings.setAttribute('aria-describedby','leaveNote');
    onward.href = link.href;
    onward.textContent = '前往'+destination;
    content.hidden = true;
    confirmLeave.hidden = false;
    stay.focus();
  });
  stay.addEventListener('click',()=>settings.close());
  close.addEventListener('click',()=>settings.close());
  settings.addEventListener('keydown',e=>{
    if (e.key !== 'Escape' || confirmLeave.hidden) return;
    e.preventDefault();
    resetMenu();
  });
  settings.addEventListener('cancel',e=>{
    if (e.cancelable && !confirmLeave.hidden) { e.preventDefault(); resetMenu(); }
  });
  function outside(e) {
    const r = settings.getBoundingClientRect();
    return e.target === settings && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  }
  let onBackdrop = false;
  settings.addEventListener('pointerdown',e=>{ onBackdrop = outside(e); });
  settings.addEventListener('click',e=>{
    if (onBackdrop && outside(e)) settings.close();
    onBackdrop = false;
  });

  if (document.fullscreenEnabled) {
    full.hidden = false;
    full.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen({navigationUI:'hide'});
      } catch {
        full.title = '浏览器未允许切换全屏';
        full.textContent = full.title;
      }
    });
    document.addEventListener('fullscreenchange', () => {
      const active = !!document.fullscreenElement;
      full.title = active ? '退出全屏' : '进入全屏';
      full.setAttribute('aria-pressed',String(active));
      full.innerHTML = icon(active
        ? '<path d="M4 8h4V4m8 0v4h4M8 20v-4H4m16 0h-4v4"/>'
        : navIcons['#fullView'])+'全屏显示';
    });
  }
  // 不支持原生 popover 的浏览器保留菜单和设置入口。
  if (!('showPopover' in HTMLElement.prototype)) {
    function toggle(pop,open) {
      if (pop.hidden !== open) return;
      pop.dispatchEvent(Object.assign(new Event('beforetoggle'), {newState:open ? 'open' : 'closed'}));
      pop.hidden = !open;
    }
    const triggers = [...document.querySelectorAll('[popovertarget]')];
    for (const pop of document.querySelectorAll('[popover]')) pop.hidden = true;
    document.addEventListener('click', e => {
      const btn = triggers.find(b => b.contains(e.target));
      for (const pop of document.querySelectorAll('[popover]')) {
        if (btn?.getAttribute('popovertarget') === pop.id) {
          toggle(pop,pop.hidden);
        } else if (!pop.contains(e.target)) toggle(pop,false);
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') for (const pop of document.querySelectorAll('[popover]')) toggle(pop,false);
    });
  }
  for (const pop of document.querySelectorAll('[popover]')) {
    pop.addEventListener('beforetoggle', e => pop.dataset.open = String(e.newState === 'open'));
  }

  if (!ctx) return;
  const tau = 2 * Math.PI;
  const rand = Math.random;
  let width, height, frame, previous = 0, time = 0, sparks = [];
  let active = !start.hidden;
  const playingFx = world !== 'aim';
  const points = Array.from({length:world === 'tgf' ? 128 : 64}, (_,i)=>({
    x:rand(), y:rand(), r:.35+rand()*.95, phase:rand()*tau, i
  }));
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(1.35, devicePixelRatio, 1850 / Math.max(width,height));
    canvas.width = Math.round(width*scale);
    canvas.height = Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
  }
  function spark(x,y,r,tint) {
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.moveTo(x,y-r);
    ctx.quadraticCurveTo(x,y,x+r*.8,y);
    ctx.quadraticCurveTo(x,y,x,y+r);
    ctx.quadraticCurveTo(x,y,x-r*.8,y);
    ctx.quadraticCurveTo(x,y,x,y-r);
    ctx.fill();
  }
  // 大门中心和底图的 object-position 共享锚点，宽屏与竖屏都对齐。
  function portal() {
    const size = Math.max(width, height*16/9);
    const radius = size * .109;
    ctx.save();
    ctx.translate(width*.766,height*.415);
    ctx.rotate(time*.25);
    for (let i=0; i<3; i++) {
      ctx.rotate(tau/3);
      ctx.globalAlpha = .7;
      ctx.strokeStyle = mint;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0,0,radius,0,.78);
      ctx.stroke();
      spark(radius,0,7,light);
    }
    for (const point of points) {
      const d = (point.y+time*.22)%1;
      const angle = point.phase+time*.2;
      const x = Math.cos(angle), y = Math.sin(angle);
      ctx.globalAlpha = Math.sin(d*Math.PI)*.7;
      ctx.strokeStyle = point.i%4 ? mint : light;
      ctx.lineWidth = point.r*1.5;
      const r = radius*(.78+d*d*1.36);
      ctx.beginPath();
      ctx.moveTo(x*r,y*r);
      ctx.lineTo(x*(r+12*d),y*(r+12*d));
      ctx.stroke();
    }
    ctx.restore();
  }
  function petals(p) {
    const x = ((p.x+time*.013*p.r)%1)*width + Math.sin(time+p.phase)*36;
    const y = ((p.y+time*.047*p.r)%1)*height;
    ctx.globalAlpha = .6 * Math.sin(Math.PI*y/height);
    ctx.fillStyle = p.i%3 ? gold : tokenPink;
    ctx.beginPath();
    ctx.ellipse(x,y,p.r*4,p.r*(.45+Math.abs(Math.sin(time+p.phase))*1.5),p.phase+time,0,tau);
    ctx.fill();
  }
  const tokenPink = token('dk-game-red');
  function snowfall(p) {
    const y=((p.y+time*.045*p.r)%1)*height;
    const x=width*p.x+Math.sin(time*.65+p.phase)*30;
    ctx.globalAlpha=.28+.3*Math.sin(Math.PI*y/height);
    ctx.fillStyle=light;
    ctx.beginPath();
    ctx.arc(x,y,1.6*p.r,0,tau);
    ctx.fill();
  }
  function fireflies(p) {
    const x=p.x*width + Math.sin(p.phase+time*.53)*19;
    const y=p.y*height + Math.cos(p.phase+time*.71)*23;
    const k = (.54+.45*Math.sin(time*p.r*2+p.phase));
    ctx.globalAlpha=k;
    spark(x,y,(2+k*4)*p.r,p.i%4 ? light : gold);
  }
  const drawPoint = {ddz:petals, ghost:fireflies, tgf:snowfall}[world];
  function draw(now) {
    frame = 0;
    if (motion.matches || document.hidden) return;
    const dt = (now-previous)/1000;
    if (dt >= (active || sparks.length ? .032 : .06)) {
      previous=now;
      time+=Math.min(dt,.08);
      ctx.clearRect(0,0,width,height);
      if (active) {
        if (world === 'aim') portal();
        else points.forEach(drawPoint);
      }
      else if (playingFx) {
        // 对局区内只保留边缘动效，避免星点与目标、手牌混淆。
        ctx.save();
        ctx.beginPath();
        ctx.rect(0,0,width,height);
        ctx.rect(width*.1, height*.14, width*.8, height*.72);
        ctx.clip('evenodd');
        points.forEach(drawPoint);
        ctx.restore();
      }
      for (const p of sparks) {
        const age = time-p.born;
        ctx.globalAlpha = Math.max(0,1-age/.9);
        spark(p.x+p.dx*age,p.y+p.dy*age+220*age*age,6,p.tint);
      }
      sparks = sparks.filter(p=>time-p.born<.9);
    }
    if (active || playingFx || sparks.length) frame=requestAnimationFrame(draw);
  }
  function sync() {
    cancelAnimationFrame(frame);
    ctx.clearRect(0,0,width,height);
    frame=0;
    active = !start.hidden;
    if (motion.matches || document.hidden) { sparks=[]; return; }
    if (active || playingFx || sparks.length) frame=requestAnimationFrame(draw);
  }
  function burst(event) {
    if (motion.matches) return;
    const n = event.type === 'game:dawn' ? 18 : 64;
    sparks = Array.from({length:n},(_,i)=>({
      born:time, x:width*rand(), y:height*(.35+rand()*.54),
      dx:180*(rand()-.5),dy:-120-rand()*280,tint:i%2?gold:light
    }));
    sync();
  }
  document.addEventListener('game:celebrate',burst);
  document.addEventListener('game:dawn',burst);
  new MutationObserver(sync).observe(start,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',sync);
  new ResizeObserver(resize).observe(canvas);
  resize();
  sync();
})();
