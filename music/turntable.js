/* 唱机只读取播放器状态，控制指令交给原有的播放队列。 */
window.createTurntable = function (options) {
  'use strict';
  const { player, toggle, levels, prepare } = options;
  const $ = id => document.getElementById(id);
  const deck = $('deck'), disc = $('disc'), wave = $('progWave');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const meters = deck.querySelectorAll('.vu i');
  const clamp = n => Math.min(1, Math.max(0, n));
  let running = false, progress = 0, song = '', rotation = 0, drag;
  const point = e => {
    const r = disc.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };

  // 一圈对应整曲，过 ±π 分界时保持角度连续。轻点和拖动只触发一种操作。
  disc.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return;
    drag = { x: e.clientX, y: e.clientY, angle: point(e), fraction: progress, moved: false };
    disc.setPointerCapture(e.pointerId);
  };
  disc.onpointermove = e => {
    if (!drag || !disc.hasPointerCapture(e.pointerId)) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    if (!drag.moved) prepare();
    if (!player.duration || !drag) return;
    const angle = point(e), d = angle - drag.angle;
    const delta = Math.atan2(Math.sin(d), Math.cos(d));
    drag.moved = true;
    drag.angle = angle;
    drag.fraction = clamp(drag.fraction + delta / (2 * Math.PI));
    rotation += delta;
    disc.classList.add('dragging');
    disc.style.setProperty('--scrub', rotation + 'rad');
    player.seek(drag.fraction * player.duration);
  };
  disc.onlostpointercapture = () => disc.classList.remove('dragging');
  disc.onclick = e => { if (!e.detail || !drag?.moved) toggle(); drag = null; };
  $('power').onclick = toggle;
  $('gain').oninput = e => {
    $('vol').value = e.target.value;
    $('vol').dispatchEvent(new Event('input'));
  };
  deck.onpointermove = e => {
    if (motion.matches || e.pointerType !== 'mouse' || e.buttons) return;
    const rect = deck.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / rect.width);
    deck.style.setProperty('--tilt', (x - .5) * 4 + 'deg');
    deck.style.setProperty('--light', x * 100 + '%');
  };
  deck.onpointerleave = () => {
    deck.style.removeProperty('--tilt');
    deck.style.removeProperty('--light');
  };

  // 进度刻度按曲目固定，用作定位标尺。远端音频无需跨域解码。
  const drawScale = () => {
    const ctx = wave.getContext('2d');
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = wave.clientWidth, h = wave.clientHeight;
    if (!ctx || !w || !h) return;
    wave.width = Math.round(ratio * w);
    wave.height = Math.round(ratio * h);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    let seed = 1;
    for (const c of song) seed = Math.imul(seed, 31) + c.charCodeAt(0);
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    const bars = Math.max(12, Math.floor(w / 4));
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = getComputedStyle(wave).color;
    ctx.beginPath();
    for (let i = 0; i < bars; i++) {
      const x = (i + .5) * w / bars;
      const env = .53 + .28 * Math.sin(i / 8) + .18 * Math.sin(i / 3);
      const size = 1 + (.18 + .72 * random()) * env * h / 2;
      ctx.moveTo(x, h / 2 - size);
      ctx.lineTo(x, h / 2 + size);
    }
    ctx.stroke();
    const url = 'url("' + wave.toDataURL() + '")';
    $('progBar').style.maskImage = url;
  };

  // 短时间的音量峰值只作用于电平灯，缓慢释放，避免频繁大幅跳动。
  let frame, last = 0, visible = true;
  const value = [.15, .15];
  function animate(time) {
    frame = requestAnimationFrame(animate);
    const dt = Math.min(60, time - last);
    if (dt < 32) return;
    last = time;
    const samples = levels() || [.54 + .14 * Math.sin(time * .003), .61 + .17 * Math.sin(time * .004)];
    meters.forEach((m, i) => {
      const delta = samples[i] - value[i];
      value[i] += delta * (1 - Math.exp(-dt / (delta > 0 ? 105 : 310)));
      m.style.setProperty('--empty', (100 - 100 * value[i]).toFixed(1) + '%');
    });
  }
  function syncMotion() {
    cancelAnimationFrame(frame);
    const active = running && visible && !document.hidden && !motion.matches;
    disc.classList.toggle('spin', active);
    if (active) frame = requestAnimationFrame(animate);
    else meters.forEach(m => m.style.removeProperty('--empty'));
  }
  drawScale();
  new ResizeObserver(drawScale).observe(wave);
  new MutationObserver(drawScale).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    syncMotion();
  }).observe(deck);
  motion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  return {
    state(key, label) {
      running = player.status === 'playing';
      deck.classList.toggle('engaged', running || player.position > 0);
      deck.classList.toggle('loading', player.status === 'loading');
      for (const control of [disc, $('power')]) control.setAttribute('aria-label', label);
      if (song !== key) { song = key; drag = null; drawScale(); }
      syncMotion();
    },
    progress(fraction) {
      progress = clamp(fraction || 0);
      deck.classList.toggle('engaged', running || progress > 0);
      deck.style.setProperty('--angle', (22 + 23 * progress) + 'deg');
    },
  };
};
