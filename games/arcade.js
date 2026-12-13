(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const choices = document.querySelectorAll('.play-grid .play');
  for (const card of choices) {
    card.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || reduce.matches) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--ry', ((e.clientX - rect.left)/rect.width - .5)*14+'deg');
      card.style.setProperty('--rx', (.5 - (e.clientY - rect.top)/rect.height)*14+'deg');
    });
  }
  document.getElementById('quickPlay').addEventListener('click', () => choices[Math.floor(Math.random()*choices.length)].click());
})();
