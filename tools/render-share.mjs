// 可选的离线制图工具。发布直接使用仓库里的成图，无需安装依赖或运行此脚本。
// 本地需 Playwright、Chromium、sharp 和中文字体。例：node tools/render-share.mjs home az-im
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sharp = require('sharp');
const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const image = name => `<img alt="" src="data:image/webp;base64,${fs.readFileSync(path.join(root, 'assets/img', name + '.webp')).toString('base64')}">`;
const badge = read('assets/favicon.svg');
const css = read('assets/style.css') + read('music/music.css') + read('tools/share.css');

// 直接使用产品页的工程线稿和电台的唱机。卡片离线渲染，不加载站点脚本或第三方资源。
const prints = new Map([...read('products/index.html').matchAll(
  /<article class="prod exhibit" data-p="(\w+)"[\s\S]*?(<svg class="blueprint"[\s\S]*?<\/svg>)/g
)].map(([, id, svg]) => [id, svg]));
const deck = read('music/index.html').match(/<div class="deck"[\s\S]*?<\/svg>\s*<\/div>\s*<\/div>/)[0]
  .replace('class="deck"', 'class="deck engaged"')
  .replace('id="coverBox">', 'id="coverBox">' + badge);

function product(id, name, line) {
  if (!prints.has(id)) throw new Error(`产品页缺少 ${id} 的线稿`);
  return {
    theme: 'ch-studio product', section: '产品', id, title: ({screen:'Az-Screen', term:'AzTerm'})[id] ?? 'Az-' + id, name, line,
    art: prints.get(id) + image('icons/' + id)
  };
}
const game = (id, title, line) => ({
  theme: 'ch-purple game', section: '游戏厅', title, line,
  scene: image('world-' + id), art: id === 'tgf' ? '' : image('toy-' + id)
});
const cards = {
  home: { title: 'Azi36', line: '写代码，做工具，偶尔也做点小游戏。', art: read('assets/img/spectrum.svg') + image('prism') },
  blog: { theme: 'ch-orange journal', title: '博客', line: '建站笔记与开发日记', art: image('notebook') },
  'github-pages': {
    theme: 'ch-orange journal story', section: '博客', title: 'GitHub Pages',
    name: '免费部署静态网站', line: '从上传代码到绑定自己的域名', art: image('pages-rocket')
  },
  'cloudflare-cdn': {
    theme: 'ch-orange journal story', section: '博客', title: 'Cloudflare',
    name: '免费 CDN 加速', line: '给 GitHub Pages 配置缓存和域名', art: image('cdn-globe')
  },
  fable: {
    theme: 'ch-orange journal story', section: '博客', title: 'C某F 的',
    name: '打工日记', line: '他负责想，我负责搬砖。', art: image('diary-bot')
  },
  products: {
    title: 'Az 系列', line: '开源工具与交互实验',
    art: ['im', 'term', 'design', 'chain', 'screen'].map(id => image('icons/' + id)).join('')
  },
  'az-im': product('im', '图像处理', '在本机批量压缩、转格式、抠图'),
  'az-term': product('term', 'SSH 终端', '连接服务器、传文件、建隧道'),
  'az-screen': product('screen', '截图与贴图', '圈出重点，贴在桌面上对照'),
  'az-design': product('design', '配色与排版', '从一个主色生成深浅两套配色'),
  'az-chain': product('chain', '链上实验室', '动手做 44 个区块链实验'),
  games: { theme: 'ch-purple', title: '游戏厅', line: '自己闯关，或约朋友来一局。', art: image('handheld') },
  aim: game('aim', '幽灵靶场', '七种玩法，练反应和准度。'),
  ghost: game('ghost', '抓幽灵', '30 秒内，你能抓住几只？'),
  ddz: game('ddz', '斗地主', '和好友开一桌，或挑战六关残局。'),
  tgf: game('tgf', '地摊经济大亨', '在灯河夜市摆摊，赚下第一桶金。'),
  music: { theme: 'ch-radio', title: '音乐电台', line: '在线听歌，重温游戏原声。', art: deck }
};

function template(key, { theme = '', section, title, name, line, id, scene, art }) {
  return `<!doctype html><html lang="zh-CN" data-theme="dark"><meta charset="utf-8"><style>${css}</style>
    <body class="cover card-${key} ${theme}" data-p="${id || ''}">
      ${scene ? '<div class="scene">' + scene + '</div>' : '<div class="texture"></div>'}
      <div class="visual">${art}</div>
      <div class="signature">${badge}<b>${key === 'home' ? 'azi36.com' : 'Azi36'}</b>${section ? '<span>' + section + '</span>' : ''}</div>
      <div class="copy">
        ${key === 'tgf' ? image('market-title') : '<div class="title">' + title + '</div>'}
        ${name ? '<div class="subject">' + name + '</div>' : ''}
        <div class="line">${line}</div>
      </div>
    </body></html>`;
}

const only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  fs.mkdirSync(path.join(root, 'assets/img/share'), { recursive: true });
  for (const key of only.length ? only : Object.keys(cards)) {
    if (!Object.hasOwn(cards, key)) throw new Error(`未知卡片 ${key}`);
    await page.setContent(template(key, cards[key]));
    await page.evaluate(async () => {
      await Promise.all([...document.images].map(i => i.decode()));
      await document.fonts.ready;
      for (const el of document.querySelectorAll('body, .copy, .signature')) {
        const { left, top, right, bottom } = el.getBoundingClientRect();
        if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) {
          throw new Error(`卡片内容越界：${el.className}`);
        }
      }
    });
    const file = key === 'home' ? 'assets/img/og.png' : `assets/img/share/${key}.jpg`;
    const pixels = sharp(await page.screenshot()).resize(1200, 630);
    const output = key === 'home' ? pixels.png({ compressionLevel: 9 }) :
      pixels.jpeg({ quality: 91, chromaSubsampling: '4:4:4', mozjpeg: true });
    const { size } = await output.toFile(path.join(root, file));
    console.log(file, Math.round(size / 1024) + ' KiB');
  }
} finally {
  await browser.close();
}
