/* 展台只维护一个轮播计时器。停留、操作或切出页面后，回来重新计时。 */
(() => {
  'use strict';
  const links = [...document.querySelectorAll('.pick-main')];
  const stage = document.querySelector('.exhibits');
  const gallery = document.querySelector('.gallery');
  const exhibits = links.map(a => document.getElementById(a.getAttribute('aria-controls')));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = -1, timer;
  const holds = new Set();

  function update() {
    clearTimeout(timer);
    const play = !reduced.matches && !document.hidden && !holds.size;
    stage.setAttribute('aria-live', play ? 'off' : 'polite');
    if (play) timer = setTimeout(() => select(current + 1, false, true), 8000);
  }
  function hold(reason, on) {
    if (holds.has(reason) === on) return;
    if (on) holds.add(reason); else holds.delete(reason);
    update();
  }

  function show(index) {
    const next = (index + links.length) % links.length;
    if (next === current) return update();
    const previous = exhibits[current];
    const incoming = exhibits[next];
    const animate = previous && !reduced.matches;
    stage.dataset.direction = index < current ? 'back' : 'forward';
    document.body.dataset.p = incoming.dataset.p;

    // 只留一对同位置的展品，出场一开始就移除旧链接的点击和键盘焦点。
    exhibits.forEach((panel, i) => {
      panel.inert = i !== next;
      if (i !== next) panel.hidden = !(animate && panel === previous);
      if (i === next) links[i].setAttribute('aria-current', 'true');
      else links[i].removeAttribute('aria-current');
    });
    if (incoming.hidden) {
      incoming.hidden = false;
      if (animate) {
        incoming.classList.add('entering');
        // 记录起始姿态。中途反向时保留当前姿态，让 CSS 从中间接续。
        void incoming.offsetWidth;
        incoming.classList.remove('entering');
      }
    }
    if (animate) {
      const movement = previous.querySelector('.object-stage').getAnimations()
        .find(a => a.transitionProperty === 'transform');
      if (movement) {
        movement.onfinish = () => { if (previous.inert) previous.hidden = true; };
      } else previous.hidden = true;
    }
    current = next;
    update();
  }
  function select(index, focus, automatic = false) {
    show(index);
    if (!automatic || links.some(link => link.hash === location.hash)) {
      history.replaceState(history.state, '', links[current].hash);
    }
    if (focus) links[current].focus({ preventScroll: true });
  }

  reduced.addEventListener('change', () => {
    if (reduced.matches) exhibits.forEach(panel => { panel.hidden = panel.inert; });
    update();
  });
  document.addEventListener('visibilitychange',update);
  new IntersectionObserver(([entry]) => {
    hold('outside',entry.intersectionRatio < .35);
  }, { threshold:.35 }).observe(stage);
  const interactive = '.feature-copy,.prod-face,.pick';
  gallery.addEventListener('pointerover', e => {
    if (e.pointerType === 'mouse') hold('hover', !!e.target.closest(interactive));
  });
  gallery.addEventListener('pointerleave', () => hold('hover',false));
  gallery.addEventListener('pointerdown', () => hold('touch',true));
  for (const event of ['pointerup','pointercancel']) {
    window.addEventListener(event, () => hold('touch',false));
  }
  gallery.addEventListener('focusin', e => hold('keyboard',e.target.matches(':focus-visible')));
  gallery.addEventListener('focusout', () => hold('keyboard',false));
  links.forEach((link, i) => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      select(i, false);
    });
    link.addEventListener('keydown', event => {
      const dest = { ArrowRight:i + 1, ArrowLeft:i - 1, Home:0, End:links.length - 1, ' ':i };
      if (!Object.hasOwn(dest,event.key)) return;
      event.preventDefault();
      select(dest[event.key], true);
    });
  });
  const fromHash = () => show(Math.max(0,links.findIndex(link => link.hash === location.hash)));
  window.addEventListener('hashchange',fromHash);
  fromHash();
  // 在展品之外横划可切换。拖模型和纵向滚动各自保留原来的手势。
  let touch;
  stage.addEventListener('touchstart', e => {
    touch = e.touches.length === 1 && !e.target.closest('[data-orbit].interactive,a') ? e.touches[0] : null;
  }, { passive:true });
  stage.addEventListener('touchend', e => {
    if (!touch) return;
    const point = e.changedTouches[0];
    const dx = point.clientX - touch.clientX;
    if (Math.abs(dx) > Math.max(55, Math.abs(point.clientY - touch.clientY) * 2)) {
      select(current - Math.sign(dx), false);
    }
    touch = null;
  });
})();
