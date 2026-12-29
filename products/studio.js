/* 不依赖脚本也能看到全部产品。来自首页和详情页的产品锚点始终可达。 */
(() => {
  const group = document.querySelector('.filters');
  const buttons = group.querySelectorAll('button');
  const products = document.querySelectorAll('.catalog .exhibit');

  function show(platform) {
    for (const button of buttons) button.setAttribute('aria-pressed', button.dataset.filter === platform);
    for (const product of products) product.hidden = platform !== 'all' && product.dataset.platform !== platform;
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
      show(button.dataset.filter);
    });
  }
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches('.exhibit[hidden]')) {
      show('all');
      target.scrollIntoView();
    }
  });
  group.hidden = false;
})();
