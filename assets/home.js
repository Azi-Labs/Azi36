// 只在可见的首屏运行动画，触屏始终保留自然滑动。
(() => {
  const hero = document.querySelector('.hero');
  const prism = hero.querySelector('.prism');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  let visible = true;
  let frame = 0;

  function center() {
    cancelAnimationFrame(frame);
    frame = 0;
    prism.style.removeProperty('--px');
    prism.style.removeProperty('--py');
  }

  function update() {
    const active = visible && !document.hidden && motion.matches;
    hero.classList.toggle('paused', !active);
    if (!active || !mouse.matches) center();
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(hero);
  }
  motion.addEventListener('change', update);
  mouse.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  update();

  hero.addEventListener('pointermove', event => {
    if (frame || event.pointerType !== 'mouse' || !motion.matches || !mouse.matches) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const r = hero.getBoundingClientRect();
      prism.style.setProperty('--px', ((event.clientX - r.left) / r.width - .5) * 22 + 'px');
      prism.style.setProperty('--py', ((event.clientY - r.top) / r.height - .5) * 14 + 'px');
    });
  });
  hero.addEventListener('pointerleave', center);

  // 点击招呼或名字才换上彩蛋文案，之后恢复介绍，不自动轮播。
  const line = hero.querySelector('.intro-line');
  const original = line.textContent;
  let restore;
  function greet(button, reply) {
    button.addEventListener('click', () => {
      clearTimeout(restore);
      line.textContent = reply;
      restore = setTimeout(() => { line.textContent = original; }, 3600);
      if (!motion.matches) return;
      const r = button.getBoundingClientRect();
      window.aziConfetti?.(r.left + r.width / 2, r.top + r.height / 2, 14);
      const easing = getComputedStyle(hero).getPropertyValue('--ease');
      button.querySelectorAll('span, path').forEach((el, n) => {
        el.getAnimations().forEach(a => a.cancel());
        el.animate([{ transform: 'none' }, { transform: 'translateY(-.1em)' }, { transform: 'none' }],
          { duration: 490, delay: n * 45, easing });
      });
    });
  }
  greet(hero.querySelector('.welcome-egg'), '你好呀，欢迎来我的小站逛逛。');
  greet(hero.querySelector('.name-badge'), 'Azi 读作「矮子」，记住了吗？');
})();
