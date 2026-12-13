/* ============================================
   音乐电台 · Azi36 Radio v6
   Audius 在线曲库 / 站内原声 / 收藏 / 本地导入
   歌词：LRCLIB 开放接口 · 唱机：进度联动与电平显示
   ============================================ */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

  /* ---------- 封面 ---------- */
  const COVER = {
    ddz: '<img class="ost-art" src="../assets/img/toy-ddz.webp" alt="">',
    tgf: '<img class="ost-art" src="../assets/img/toy-tgf.webp" alt="">',
    aim: '<img class="ost-art" src="../assets/img/toy-aim.webp" alt="">',
    loc: '<svg class="label-art" viewBox="0 0 100 100" aria-hidden="true">' +
      '<path fill="currentColor" d="M-10 74 33 2h14L4 74zm32 8L65 10h14L36 82zm32 8 43-72h14L68 90z"/>' +
      '<circle cx="24" cy="15" r="8" fill="currentColor"/></svg>',
  };

  /* ---------- 歌单库 ---------- */
  const LRC_DDZ =
    '[00:00.00]（纯音乐）\n[00:04.00]二胡起手\n[00:12.00]古筝跟上\n[00:24.00]木鱼：哒\n' +
    '[00:36.00]弹指一挥，牌已出完\n[00:52.00]对面：要不起\n[01:10.00]（循环收尾，准备再来一局）';

  const PLAYLISTS = [
    {
      name: '原声',
      tracks: [
        { src: '../games/ddz/bgm.mp3', title: '出牌快感', sub: '斗地主主题曲 · 二胡×古筝×木鱼', cover: 'ddz', duration: 108, lrc: LRC_DDZ },
        { src: '../games/tgf/bgm.mp3', title: '深夜负重', sub: '地摊经济大亨主题曲 · 钢琴×弦乐×脉冲', cover: 'tgf', duration: 192 },
        { src: '../games/aim/bgm.mp3', title: '心流', sub: '幽灵靶场主题曲 · Rhodes 匀速律动', cover: 'aim', duration: 187 },
      ],
    },
    { name: '在线', dynamic: true, tracks: [] },
    { name: '收藏', fav: true, tracks: [] },
    { name: '本地', local: true, tracks: [] },
    { name: '歌单', opened: true, tracks: [] },   // 底部广场点开的 QQ 歌单落在这
    { name: '历史', history: true, tracks: [] },
    { name: '播放队列', tracks: [] },
  ];
  const PL_HOT = 1, PL_FAV = 2, PL_LOC = 3, PL_OPEN = 4, PL_HIST = 5, PL_QUEUE = 6;
  const PAGE_SIZE = 10;

  const { createTransport, restore, keyOf, localTrack } = window.AziAudio;
  const compact = (t) => ({
    t: t.title, s: t.sub, a: t.artist || '', img: t.img || '',
    q: t.qqMid, n: t.ncmId, au: t.au, d: t.duration, link: t.link, preview: t.preview,
    u: (t.qqMid || t.ncmId || t.local || t.au) ? undefined : t.src,
    c: t.cover, loc: t.local ? 1 : undefined, db: t.dbId,
  });
  const expand = (c) => ({
    title: c.t, name: c.t, sub: c.s, artist: c.a, img: c.img, imgBig: c.img,
    qqMid: c.q, ncmId: c.n, src: c.u, cover: c.c, local: !!c.loc, dbId: c.db,
    au: c.au, duration: c.d, preview: c.preview || (typeof c.u === 'string' && c.u.includes('itunes.apple.com/')), link: c.link,
    lrc: c.c === 'ddz' ? LRC_DDZ : undefined,
  });
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 满了就算了 */ } };
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  // 纯文本版：无痕模式 / 禁用 cookie 时 localStorage 一碰就抛，
  // 而下面这些读取全在初始化阶段，不包起来整个音乐频道会白屏
  const lsRaw = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const lsPut = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 存不了就算了 */ } };
  const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) { /* 同上 */ } };

  const readTracks = (key) => {
    const data = lsGet(key);
    if (!Array.isArray(data)) return [];
    return data.filter((v) => v && (v.title || v.t) && (!v.loc || v.db != null))
      .map((v) => v.title ? v : expand(v));
  };
  PLAYLISTS[PL_FAV].tracks = readTracks('mu-favs').filter((t) => !t.local);
  PLAYLISTS[PL_HIST].tracks = readTracks('mu-history');
  const favKey = (t) => keyOf(compact(t));
  const isFaved = (t) => tracksOf(PL_FAV).some((x) => favKey(x) === favKey(t));
  const saveFavs = () => lsSet('mu-favs', tracksOf(PL_FAV).map(compact));
  const addFav = (t) => {
    if (t.local || isFaved(t)) return false;
    tracksOf(PL_FAV).push(t);
    return true;
  };
  const saveHistory = () => lsSet('mu-history', tracksOf(PL_HIST).map(compact));
  const pushHistory = (t) => {
    if (!t || t.local && t.dbId == null) return;
    const list = tracksOf(PL_HIST);
    const at = list.findIndex((x) => favKey(x) === favKey(t));
    if (at >= 0) list.splice(at, 1);
    list.unshift(t);
    if (list.length > 60) list.length = 60;
    saveHistory();
    renderTabs();
  };

  // 固定正在听的队列，翻页、搜索、收藏和历史排序均不改变上下首。
  let queue = [], queueName = '', nowThrottle = 0;
  const writeQueue = () => lsSet('mu-queue', { name: queueName, k: source(), q: queue.map(compact) });
  const writeNow = () => {
    const t = nowTrack();
    if (!t || t.local && t.dbId == null) lsDel('mu-now');
    else lsSet('mu-now', {
      cur: compact(t), i: cur, p: player.position, d: player.duration,
      pl: player.status === 'playing', k: source(), ts: Date.now(),
    });
    window.dispatchEvent(new Event('azi-now'));
  };

  const ICN_PLAY = '<svg class="icn" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>';
  const ICN_PAUSE = '<svg class="icn" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="4.6" height="16" rx="1.4"/><rect x="14.4" y="4" width="4.6" height="16" rx="1.4"/></svg>';
  const ICN_LOOP = '<svg class="icn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>';
  const ICN_LOOP1 = '<svg class="icn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>';
  const ICN_HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
  const ICN_DISC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3a9 9 0 0 1 0 18"/></svg>';

  /* 在线曲库与已有的私人音源 */
  let apiUrl = lsRaw('mu-api').replace(/\/$/, '');
  let apiCookie = lsRaw('mu-api-cookie');
  let qqUrl = lsRaw('mu-qq').replace(/\/$/, '');
  const sourceNames = { audius: 'Audius', itunes: 'Apple 试听', qq: 'QQ 音乐', ncm: '网易云' };
  const preferred = lsRaw('mu-source');
  let provider = (preferred === 'qq' && qqUrl || preferred === 'ncm' && apiUrl || preferred === 'itunes') ? preferred : 'audius';
  const source = () => provider;
  const fetchJson = async (url, options = {}) => {
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 12000);
    try {
      const response = await fetch(url, { signal: request.signal, ...options });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return await response.json();
    } finally { clearTimeout(timer); }
  };
  /* 两个网关共用一把口令墙钥匙（公网网关不设防等于请全世界白嫖 VIP） */
  const qqKey = () => lsRaw('mu-qq-key');
  const gw = (path) =>
    fetchJson(apiUrl + path + (path.includes('?') ? '&' : '?') + 'timestamp=' + Date.now()
      + (apiCookie ? '&cookie=' + encodeURIComponent(apiCookie) : ''),
      { headers: { 'X-Azi-Key': qqKey() } });
  /* 不带 credentials：网关默认用服务端存的 cookie（data/cookie.json），
     浏览器无需回传凭证。去掉后跨域可用通配 *，file:// 本地也能测。 */
  const qq = (path, opts) => fetchJson(qqUrl + path, {
    ...opts,
    headers: { 'X-Azi-Key': qqKey(), ...(opts && opts.headers) },
  });

  let plView = PL_HOT, cur = -1, playNotice = '', lastPlayed = null;
  let loopOne = lsRaw('mu-loop') === '1';
  let lrcLines = [];
  const durCache = Object.create(null);
  const unavailable = new Set(), failedCovers = new Set();
  const tracksOf = (p) => p === PL_QUEUE ? queue : PLAYLISTS[p].tracks;
  const nowTrack = () => queue[cur];
  const player = createTransport({
    change(status, note) {
      playNotice = note;
      const t = nowTrack();
      if (status === 'error' && t) unavailable.add(favKey(t));
      if (status === 'playing' && t) {
        unavailable.delete(favKey(t));
        initViz(t);
        t.duration = player.duration || t.duration;
        if (lastPlayed !== t) { pushHistory(t); lastPlayed = t; }
      }
      renderNow();
      writeNow();
    },
    progress(position, duration, immediate) {
      updateProgress(position, duration);
      syncLyrics();
      const time = performance.now();
      if (immediate || (player.status === 'playing' && time - nowThrottle > 1000)) {
        nowThrottle = time;
        writeNow();
      }
    },
    ended() {
      if (nowTrack()?.preview) player.cue(compact(nowTrack()), false, 0, player.duration);
      else step(loopOne ? 0 : 1);
    },
  });
  const { audio } = player;
  const fmt = (s) => {
    if (!Number.isFinite(s)) return '0:00';
    const m = Math.floor(s / 60), x = Math.floor(s % 60);
    return m + ':' + String(x).padStart(2, '0');
  };

  const attr = (s) => esc(s).replace(/"/g, '&quot;');
  const imageOf = (t, large = false) => {
    const src = large && t.imgBig || t.img;
    return src && !failedCovers.has(src) && /^https:\/\//i.test(src)
      ? `<img src="${attr(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : Object.hasOwn(COVER, t.cover) ? COVER[t.cover] : COVER.loc;
  };
  document.querySelector('.mu-window').addEventListener('error', (e) => {
    if (e.target.matches?.('.mu-cover img,.thumb img')) {
      failedCovers.add(e.target.getAttribute('src'));
      e.target.outerHTML = COVER.loc;
    }
  }, true);
  const emptyText = (p) => PLAYLISTS[p].fav ? '点歌曲旁的爱心，把喜欢的歌留在这里'
    : PLAYLISTS[p].local ? '导入设备上的音乐，在此浏览器播放'
    : PLAYLISTS[p].history ? '听过的歌曲会保存在这里' : '暂无曲目';

  const renderList = () => {
    const list = tracksOf(plView);
    const online = plView === PL_HOT;
    $('muSearch').hidden = !online;
    $('muImport').hidden = !PLAYLISTS[plView].local;
    $('muOpened').hidden = !(PLAYLISTS[plView].opened && list.length);
    if (!$('muOpened').hidden) $('openName').textContent = PLAYLISTS[plView].name;
    $('searchFeedback').hidden = !online || !searchMessage;
    $('searchMessage').textContent = searchMessage;
    $('retrySearch').hidden = !searchFailed;
    $('clearSearch').hidden = !hotQ;
    $('trackList').setAttribute('aria-busy', String(online && searching));
    renderPager();
    const key = nowTrack() && favKey(nowTrack());
    const focused = document.activeElement?.closest('#trackList [data-i]')?.dataset.i;
    $('trackList').innerHTML = list.length
      ? list.map((t, i) => {
          const isNow = key && key === favKey(t);
          const active = isNow && player.active;
          const favorite = isFaved(t);
          const side = t.local
            ? (plView === PL_LOC ? `<button class="del" data-del="${i}" aria-label="移除"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>` : '')
            : `<button class="fav ${favorite ? 'on' : ''}" data-fav="${i}" aria-label="收藏 ${attr(t.title)}" aria-pressed="${favorite}">${ICN_HEART}</button>`;
          const dur = unavailable.has(favKey(t)) ? '重试' : t.duration ? fmt(t.duration) : durCache[t.src] || durCache['ncm' + t.ncmId] || durCache['qq' + t.qqMid] || '…';
          const promo = t.preview && /^https:\/\/(music|itunes)\.apple\.com\//.test(t.link) ? `<a class="store-link" title="在 Apple Music 中打开" aria-label="在 Apple Music 中打开" href="${attr(t.link)}" target="_blank" rel="noopener noreferrer">Apple Music ↗</a>` : '';
          return `<li data-i="${i}" class="${isNow ? 'on' : ''}${active ? ' playing' : ''}">
            <button class="track-select" aria-label="${active ? '暂停' : t.preview ? '试听' : '播放'} ${attr(t.title)}">
              <span class="no">${String(i + 1).padStart(2, '0')}</span>
              <span class="mu-eq"><i></i><i></i><i></i></span>
              <span class="thumb">${imageOf(t)}</span>
              <span class="meta"><b>${esc(t.title)}</b><span>${t.preview ? '试听 · ' : ''}${esc(t.sub)}</span></span>
            </button>
            ${promo}${side}<span class="dur">${dur}</span>
          </li>`;
        }).join('')
      : online ? '' : `<li class="mu-empty">${emptyText(plView)}</li>`;
    if (focused != null) $('trackList').children[focused]?.querySelector('.track-select')?.focus({preventScroll:true});
  };

  /* 时长预读小工具 */
  const probeDur = (t) => {
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.src = t.src;
    probe.addEventListener('loadedmetadata', () => { t.duration = probe.duration; durCache[t.src] = fmt(probe.duration); renderList(); });
  };


  /* 启动时从 IndexedDB 捞回本地曲库 */
  const rowToTrack = (row) => ({
    src: URL.createObjectURL(row.blob),
    title: row.name.replace(/\.[^.]+$/, ''),
    sub: `本地 · ${(row.name.split('.').pop() || '').toUpperCase()}`,
    cover: 'loc',
    local: true,
    dbId: row.id,
  });
  localTrack('getAll').catch(() => []).then((rows) => {
    if (!rows.length) return;
    rows.forEach((row) => {
      const t = rowToTrack(row);
      PLAYLISTS[PL_LOC].tracks.push(t);
      probeDur(t);
    });
    renderTabs();
    renderNow();
  });

  /* 推荐、搜索、翻页只替换浏览列表，较旧的请求不能覆盖新结果。 */
  let hotQ = '', hotPage = 0, hotMore = false, searching = false;
  let searchMessage = '', searchFailed = false, requestId = 0;
  const renderPager = () => {
    $('muPager').hidden = plView !== PL_HOT || searching || !(hotPage > 0 || hotMore);
    $('pgInfo').textContent = '第 ' + (hotPage + 1) + ' 页';
    $('pgPrev').disabled = hotPage === 0;
    $('pgNext').disabled = !hotMore;
  };
  const onlineTracks = async (q, page) => {
    const params = new URLSearchParams({ limit: PAGE_SIZE, offset: page * PAGE_SIZE, app_name: 'Azi36' });
    if (q) params.set('query', q);
    const { data } = await fetchJson('https://api.audius.co/v1/tracks/' + (q ? 'search' : 'trending') + '?' + params);
    return {
      more: data.length >= PAGE_SIZE,
      rows: data.filter((t) => t.id && t.is_streamable && !t.is_stream_gated && t.access?.stream !== false && t.is_available !== false && !t.is_delete)
        .map((t) => ({
          au: t.id, title: t.title, name: t.title, artist: t.user.name, duration: t.duration,
          sub: [t.user.name, t.genre].filter(Boolean).join(' · '),
          img: t.artwork?.['150x150'] || t.artwork?.['480x480'], imgBig: t.artwork?.['480x480'],
          link: t.permalink ? 'https://audius.co' + t.permalink : 'https://audius.co',
        })),
    };
  };
  const previews = async (q, page) => {
    const params = new URLSearchParams({ term: q, country: 'hk', media: 'music', entity: 'song', limit: PAGE_SIZE, offset: page * PAGE_SIZE });
    const { results } = await fetchJson('https://itunes.apple.com/search?' + params);
    return {
      more: results.length === PAGE_SIZE,
      rows: results.filter((r) => r.previewUrl && r.trackViewUrl).map((r) => ({
        src: r.previewUrl, title: r.trackName, name: r.trackName, artist: r.artistName,
        preview: true, link: r.trackViewUrl, sub: r.artistName + ' · ' + (r.collectionName || '单曲'),
        img: r.artworkUrl100, imgBig: r.artworkUrl100?.replace('100x100', '600x600'), duration: 30,
      })),
    };
  };
  const search = async (q = '', page = 0) => {
    const id = ++requestId;
    hotQ = q;
    hotPage = page;
    hotMore = false;
    searching = true;
    searchFailed = false;
    searchMessage = q ? '正在搜索…' : '正在加载在线曲库…';
    // 首屏等候推荐时也能立刻点播原声，用户主动搜索时则只显示本次结果。
    PLAYLISTS[PL_HOT].tracks = !q && !page && !nowTrack() ? tracksOf(0) : [];
    renderList();
    const query = q || (provider === 'audius' ? '' : '林俊杰');
    try {
      let results;
      if (provider === 'audius') results = await onlineTracks(query, page);
      else if (provider === 'itunes') results = await previews(query, page);
      else if (provider === 'qq') {
        const d = await qq('/search?key=' + encodeURIComponent(query) + '&pageNo=' + (page + 1) + '&pageSize=' + PAGE_SIZE);
        const songs = d.data?.list;
        if (!Array.isArray(songs)) throw new Error();
        results = { rows: qqSongsToTracks(d), more: songs.length >= PAGE_SIZE };
      } else {
        const d = await gw('/cloudsearch?keywords=' + encodeURIComponent(query) + '&limit=' + PAGE_SIZE + '&offset=' + page * PAGE_SIZE);
        const songs = d.result?.songs;
        if (!Array.isArray(songs)) throw new Error();
        results = { rows: songs.map((s) => ({
          ncmId: s.id, title: s.name, name: s.name, artist: s.ar?.[0]?.name,
          duration: s.dt / 1000, sub: (s.ar || []).map((a) => a.name).join('/') + ' · ' + (s.al?.name || '单曲'),
          img: s.al?.picUrl && s.al.picUrl + '?param=200y200', imgBig: s.al?.picUrl && s.al.picUrl + '?param=600y600',
        })), more: songs.length >= PAGE_SIZE };
      }
      if (id !== requestId) return;
      hotMore = results.more;
      PLAYLISTS[PL_HOT].tracks = results.rows;
      searchMessage = results.rows.length ? '' : '当前音源没有可播结果，可换个音源或关键词';
    } catch (e) {
      if (id !== requestId) return;
      searchFailed = true;
      PLAYLISTS[PL_HOT].tracks = [];
      searchMessage = sourceNames[provider] + ' 暂时无法连接';
    }
    if (id !== requestId) return;
    searching = false;
    if (!tracksOf(PL_HOT).length && !page) {
      PLAYLISTS[PL_HOT].tracks = tracksOf(0);
      searchMessage += '，下方可播放站内原声';
    }
    if (plView === PL_HOT) {
      $('trackList').scrollTop = 0;
      renderList();
      if (!nowTrack()) renderNow();
    }
  };
  let previousTab = PL_HOT;
  const renderQueueLink = () => {
    const link = $('muCount');
    link.disabled = !queue.length;
    link.setAttribute('aria-pressed', plView === PL_QUEUE && !$('library').hidden);
    link.title = queue.length ? '播放队列 · ' + queue.length + ' 首' : '播放后可查看队列';
    link.setAttribute('aria-label', link.title);
  };
  $('muCount').onclick = () => {
    const leaving = plView === PL_QUEUE && !$('library').hidden;
    if (plView !== PL_QUEUE) previousTab = plView;
    plView = leaving ? previousTab : PL_QUEUE;
    setView(false);
    renderTabs();
    renderNow();
    const list = $('trackList'), selected = list.querySelector('li.on');
    list.scrollTop = selected ? selected.offsetTop - list.offsetTop - list.clientHeight / 2 + selected.offsetHeight / 2 : 0;
  };
  const updateSources = () => {
    const keys = ['audius', 'itunes'];
    if (qqUrl) keys.push('qq');
    if (apiUrl) keys.push('ncm');
    $('provider').innerHTML = keys.map((k) => '<option value="' + k + '">' + sourceNames[k] + '</option>').join('');
    $('provider').value = provider;
    renderQueueLink();
    $('qInput').placeholder = provider === 'itunes' ? '搜索 Apple Music 试听' : '搜索歌曲或音乐人';
  };
  const switchSource = (next, remember = true) => {
    if (player.status === 'error') { cur = -1; player.cue(null, false); }
    provider = next;
    if (remember) lsPut('mu-source', next);
    updateSources();
    loadPlaza();
    search($('qInput').value.trim());
  };
  $('provider').onchange = (e) => switchSource(e.target.value);
  $('qInput').onsearch = () => { if (!$('qInput').value && hotQ) search(); };
  $('qBtn').onclick = () => search($('qInput').value.trim());
  $('qInput').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('qBtn').click(); };
  $('clearSearch').onclick = () => { $('qInput').value = ''; search(); };
  $('retrySearch').onclick = () => search(hotQ, hotPage);
  $('pgPrev').onclick = () => { if (hotPage > 0) search(hotQ, hotPage - 1); };
  $('pgNext').onclick = () => { if (hotMore) search(hotQ, hotPage + 1); };

  /* ---------- 本地导入：浏览器能解的都吃，解不了的把话说明白 ---------- */
  const EXT_MIME = {
    mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac',
    ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg; codecs="opus"',
    wav: 'audio/wav', webm: 'audio/webm', mp4: 'audio/mp4',
  };
  const SNOB_EXTS = ['ape', 'wma', 'wv', 'dsf', 'dff', 'aiff', 'aif', 'tta', 'tak', 'mka'];

  $('impBtn').addEventListener('click', () => $('impFile').click());
  $('impFile').addEventListener('change', async () => {
    const files = [...$('impFile').files];
    $('impFile').value = '';
    if (!files.length) return;
    const probe = document.createElement('audio');
    const pending = [];
    const skipped = [];
    for (const f of files) {
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const mime = EXT_MIME[ext] || f.type;
      if (!mime || !probe.canPlayType(mime) || SNOB_EXTS.includes(ext)) {
        skipped.push(f.name);
        continue;
      }
      const row = { name: f.name, blob: f };
      pending.push(localTrack('add', row).catch(() => null).then((id) => rowToTrack({ ...row, id })));
    }
    $('impNote').textContent = '正在导入…';
    const added = await Promise.all(pending);
    const temporary = added.filter((t) => t.dbId == null).length;
    tracksOf(PL_LOC).push(...added);
    added.forEach(probeDur);
    $('impNote').textContent = [
      added.length && '已导入 ' + added.length + ' 首',
      temporary && '浏览器未能保存，其中 ' + temporary + ' 首仅本次可播',
      skipped.length && '当前浏览器不支持 ' + skipped.slice(0, 3).join('、'),
    ].filter(Boolean).join(' · ');
    renderTabs();
    renderNow();
  });

  /* ---------- 歌词：本地 LRC 优先，搜来的歌问 LRCLIB（免费开放接口） ---------- */
  const parseLrc = (raw) => {
    if (!raw) return [];
    return raw.split('\n').map((line) => {
      const m = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
      return m ? { t: Number(m[1]) * 60 + Number(m[2]), text: m[3].trim() } : null;
    }).filter(Boolean).sort((a, b) => a.t - b.t);
  };

  const renderLyrics = () => {
    const t = nowTrack() || firstInView();
    if (t && !t.lrc && !t.plain && !t.lrcTried && t.artist) {
      t.lrcTried = true;
      $('lyricsBox').innerHTML = '<p class="lrc-empty">找词中……</p>';
      fetch(`https://lrclib.net/api/get?artist_name=${encodeURIComponent(t.artist)}&track_name=${encodeURIComponent(t.name)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d) { t.lrc = d.syncedLyrics || null; t.plain = d.plainLyrics || null; } })
        .catch(() => {})
        .finally(() => { if ((nowTrack() || firstInView()) === t) { renderLyrics(); syncLyrics(); } });
      return;
    }
    /* 30 秒试听是从整首里剪的，时间轴对不上——给整词自己看，不做假同步 */
    if (t && t.preview && (t.lrc || t.plain)) {
      lrcLines = [];
      const lines = t.lrc ? parseLrc(t.lrc).map((l) => l.text) : t.plain.split('\n');
      $('lyricsBox').innerHTML =
        '<p class="lrc-note">试听片段仅显示完整歌词，时间轴不同步</p>' +
        lines.map((l) => `<p>${esc(l) || '…'}</p>`).join('');
      return;
    }
    lrcLines = parseLrc(t && t.lrc);
    if (lrcLines.length) {
      $('lyricsBox').innerHTML = lrcLines.map((l, i) => `<p data-l="${i}">${esc(l.text) || '…'}</p>`).join('');
    } else if (t && t.plain) {
      $('lyricsBox').innerHTML = t.plain.split('\n').map((l) => `<p>${esc(l) || '…'}</p>`).join('');
    } else {
      $('lyricsBox').innerHTML = `<p class="lrc-empty">${t ? (t.artist ? '暂无歌词' : '纯音乐 · 闭眼听') : '还没放歌'}</p>`;
    }
  };

  const syncLyrics = () => {
    if (!lrcLines.length || $('lyricsBox').hidden) return;
    let idx = -1;
    for (let i = 0; i < lrcLines.length; i++) { if (player.position >= lrcLines[i].t) idx = i; else break; }
    const onEl = $('lyricsBox').querySelector('p.on');
    const tgt = $('lyricsBox').querySelector(`p[data-l="${idx}"]`);
    if (onEl && onEl !== tgt) onEl.classList.remove('on');
    if (tgt && tgt !== onEl) {
      tgt.classList.add('on');
      const box = $('lyricsBox');
      box.scrollTo({ top: box.scrollTop + tgt.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + tgt.clientHeight / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  };

  const setView = (lrc) => {
    $('lyricView').hidden = $('lyricsBox').hidden = !lrc;
    $('library').hidden = lrc;
    $('viewLrc').setAttribute('aria-pressed', lrc);
    renderQueueLink();
    if (lrc) { renderLyrics(); syncLyrics(); }
    const panel = lrc ? $('lyricView') : $('library');
    if (panel.getBoundingClientRect().top > innerHeight * .55) panel.scrollIntoView({block:'start'});
  };
  $('viewDisc').onclick = () => setView(false);
  $('viewLrc').onclick = () => setView($('lyricView').hidden);

  /* ---------- 播放控制 ---------- */
  const firstInView = () => tracksOf(plView)[0] || tracksOf(0)[0];
  const renderNow = () => {
    renderQueueLink();
    const t = nowTrack() || firstInView();
    const key = favKey(t);
    if ($('coverBox').dataset.key !== key) {
      $('coverBox').dataset.key = key;
      $('coverBox').innerHTML = imageOf(t, true);
    }
    $('nowTitle').textContent = t.title;
    $('nowTitle').title = t.title;
    $('jumpTrack').textContent = [t.title, t.artist].filter(Boolean).join(' · ');
    $('nowSub').textContent = playNotice || t.sub;
    $('nowSub').title = $('nowSub').textContent;
    const failed = player.status === 'error';
    $('nowSub').classList.toggle('has-error', failed);
    $('listenElsewhere').hidden = !failed;
    $('tryPreview').hidden = !t.au && !t.qqMid && !t.ncmId;
    $('playBtn').innerHTML = player.active ? ICN_PAUSE : ICN_PLAY;
    $('playBtn').setAttribute('aria-label', player.active ? '暂停' : player.status === 'error' ? '重试播放' : '播放');
    turntable?.state(key, $('playBtn').getAttribute('aria-label'));
    $('nowFav').hidden = Boolean(t.local);
    $('nowFav').classList.toggle('on', isFaved(t));
    $('nowFav').setAttribute('aria-pressed', isFaved(t));
    $('nowFav').title = isFaved(t) ? '取消收藏' : '收藏';
    const origin = $('songOrigin');
    origin.hidden = !t.link || !/^https:\/\/(?:audius\.co|music\.apple\.com|itunes\.apple\.com)\//i.test(t.link);
    if (!origin.hidden) {
      origin.href = t.link;
      origin.textContent = t.au ? 'Audius ↗' : '在 Apple Music 中打开 ↗';
    }
    if (!nowTrack()) updateProgress(0, t.duration || 0);
    renderList();
    if (!$('lyricsBox').hidden) { renderLyrics(); syncLyrics(); }
    if (nowTrack() && 'mediaSession' in navigator && window.MediaMetadata) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || 'Azi36', album: queueName });
        navigator.mediaSession.playbackState = player.status === 'playing' ? 'playing' : 'paused';
      } catch (e) { /* 系统媒体控件不可用时仍可直接播放 */ }
    }
  };
  const updateProgress = (position, duration) => {
    const fraction = duration ? Math.min(1, position / duration) : 0;
    $('progBar').style.setProperty('--played', fraction * 100 + '%');
    turntable?.progress(fraction);
    $('tCur').textContent = fmt(position);
    $('tDur').textContent = fmt(duration);
    $('progWrap').setAttribute('aria-valuenow', Math.floor(position));
    $('progWrap').setAttribute('aria-valuemax', Math.floor(duration));
    $('progWrap').setAttribute('aria-valuetext', fmt(position) + ' / ' + fmt(duration));
  };
  const playIndex = (index, auto = true, position = 0, duration = 0) => {
    if (!queue.length) return;
    cur = (index + queue.length) % queue.length;
    const t = nowTrack();
    const c = compact(t);
    if (t.local && t.src) c.u = t.src;
    player.cue(c, auto, position, duration);
  };
  const select = (p, i, auto = true) => {
    if (!tracksOf(p).length) p = 0;
    played.length = 0;
    queue = tracksOf(p).slice();
    queueName = tracksOf(p) === tracksOf(0) ? PLAYLISTS[0].name : PLAYLISTS[p].name;
    writeQueue();
    playIndex(i, auto);
  };
  const prepare = () => { if (!nowTrack()) select(plView, 0, false); };
  let shuffle = false;
  const played = [];
  const step = (by) => {
    if (!nowTrack()) return select(plView, by);
    let i = (cur + by + queue.length) % queue.length;
    if (shuffle && by && queue.length > 1) {
      if (by < 0 && played.length) i = played.pop();
      else {
        if (by > 0) played.push(cur);
        if (played.length > 80) played.shift();
        i = (cur + 1 + Math.floor(Math.random() * (queue.length - 1))) % queue.length;
      }
    }
    playIndex(i, !queue[i].preview);
  };
  $('shuffleBtn').onclick = () => {
    shuffle = !shuffle;
    played.length = 0;
    $('shuffleBtn').setAttribute('aria-pressed', shuffle);
    $('shuffleBtn').title = shuffle ? '关闭随机播放' : '随机播放';
    if (shuffle && loopOne) $('loopBtn').click();
  };
  const play = () => nowTrack() ? player.play() : select(plView, 0);
  const toggle = () => player.active ? player.pause() : play();
  $('tryPreview').onclick = () => {
    const t = nowTrack();
    if (!t) return;
    $('qInput').value = (tracksOf(PL_HOT).includes(t) && hotQ) || t.title;
    setView(false);
    plView = PL_HOT;
    renderTabs();
    switchSource('itunes', false);
    $('muSearch').scrollIntoView({ block: 'nearest' });
  };
  $('tryOriginal').onclick = () => {
    setView(false);
    plView = 0;
    renderTabs();
    select(0, 0);
  };
  $('playBtn').onclick = toggle;
  $('prevBtn').onclick = () => step(-1);
  $('nextBtn').onclick = () => step(1);

  $('plTabs').onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    plView = Number(b.dataset.p);
    renderTabs();
    renderNow();
    $('trackList').scrollTop = 0;
  };

  const removeLocal = async (i) => {
    played.length = 0;
    const list = tracksOf(PL_LOC), t = list[i];
    if (!t) return;
    if (t.dbId != null) {
      try { await localTrack('delete', t.dbId); }
      catch (e) { $('impNote').textContent = '未能移除本地文件，请重试'; return; }
    }
    if (!list.includes(t)) return;
    list.splice(list.indexOf(t), 1);
    const key = favKey(t);
    const keep = (x) => favKey(x) !== key;
    const active = nowTrack();
    const inQueue = queue.findIndex((x) => !keep(x));
    if (inQueue >= 0) {
      queue.splice(inQueue, 1);
      writeQueue();
      if (active && !keep(active)) {
        cur = -1;
        player.cue(null, false);
      } else {
        cur = queue.indexOf(active);
        writeNow();
      }
    }
    PLAYLISTS[PL_HIST].tracks = tracksOf(PL_HIST).filter(keep);
    PLAYLISTS[PL_OPEN].tracks = tracksOf(PL_OPEN).filter(keep);
    saveHistory();
    URL.revokeObjectURL(t.src);
    renderTabs();
    renderNow();
  };
  const toggleFavorite = t => {
    if (isFaved(t)) PLAYLISTS[PL_FAV].tracks = tracksOf(PL_FAV).filter(x => favKey(x) !== favKey(t));
    else addFav(t);
    saveFavs();
    renderTabs();
    renderNow();
  };
  $('nowFav').innerHTML = ICN_HEART;
  $('nowFav').onclick = () => toggleFavorite(nowTrack() || firstInView());
  $('trackList').onclick = (e) => {
    const li = e.target.closest('[data-i]');
    if (!li || e.target.closest('a')) return;
    const i = Number(li.dataset.i);
    const t = tracksOf(plView)[i];
    if (!t) return;
    if (e.target.closest('.del')) return removeLocal(i);
    if (e.target.closest('.fav')) return toggleFavorite(t);
    if (nowTrack() && favKey(t) === favKey(nowTrack())) toggle();
    else select(plView, i);
  };

  const bar = $('progWrap');
  const scrub = (e) => {
    const rect = bar.getBoundingClientRect();
    player.seek((e.clientX - rect.left) / rect.width * player.duration);
  };
  bar.onpointerdown = (e) => {
    if (e.button !== 0) return;
    prepare();
    bar.setPointerCapture(e.pointerId);
    scrub(e);
  };
  bar.onpointermove = (e) => { if (bar.hasPointerCapture(e.pointerId)) scrub(e); };
  bar.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    prepare();
    const points = { ArrowLeft: player.position - 5, ArrowRight: player.position + 5, Home: 0, End: player.duration };
    e.preventDefault();
    player.seek(points[e.key]);
  };

  const renderLoop = () => {
    $('loopBtn').innerHTML = loopOne ? ICN_LOOP1 : ICN_LOOP;
    $('loopBtn').setAttribute('aria-pressed', loopOne);
    $('loopBtn').title = loopOne ? '单曲循环' : '列表循环';
  };
  $('loopBtn').addEventListener('click', () => {
    if (shuffle) $('shuffleBtn').click();
    loopOne = !loopOne;
    lsPut('mu-loop', loopOne ? '1' : '0');
    renderLoop();
  });

  let previousVolume = audio.volume || .7;
  const renderVolume = () => {
    const silent = audio.volume === 0 || audio.muted;
    const value = silent ? 0 : Math.round(audio.volume * 100);
    $('vol').value = $('gain').value = value;
    $('vol').style.setProperty('--volume', value + '%');
    $('deck').style.setProperty('--gain', (value * 2.7 - 135) + 'deg');
    $('mute').setAttribute('aria-label', silent ? '取消静音' : '静音');
    $('mute').setAttribute('aria-pressed', silent);
    $('mute').title = silent ? '已静音，点击恢复声音' : '静音';
    $('muteText').hidden = !silent;
  };
  const setVolume = (value) => {
    if (audio.volume) previousVolume = audio.volume;
    audio.volume = value;
    audio.muted = value === 0;
    lsPut('mu-vol', String(Math.round(value * 100)));
    renderVolume();
  };
  $('vol').oninput = () => setVolume(Number($('vol').value) / 100);
  $('mute').onclick = () => setVolume(audio.muted || audio.volume === 0 ? previousVolume : 0);
  audio.addEventListener('volumechange', renderVolume);
  renderVolume();

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', player.pause);
      navigator.mediaSession.setActionHandler('seekto', (e) => player.seek(e.seekTime));
    } catch (e) { /* 媒体快捷键为可选能力 */ }
  }

  const renderTabs = () => {
    const inQueue = plView === PL_QUEUE;
    $('plTabs').innerHTML = inQueue
      ? '<button id="queueBack" aria-label="返回曲库" data-p="' + previousTab + '">‹ 曲库</button><strong>播放队列 · ' + queue.length + '</strong>'
      : [PL_HOT, 0, PL_FAV, PL_LOC, PL_HIST, PL_OPEN].map(i => {
        const p = PLAYLISTS[i];
        if (p.opened && !p.tracks.length) return '';
        const label = p.opened ? '歌单' : p.name;
        return '<button class="' + (i === plView ? 'on' : '') + '" data-p="' + i + '" aria-pressed="' + (i === plView) + '">' + label + '</button>';
      }).join('');
  };

  // 只旁听站内原声和本地文件。可视化失效或远端音频无 CORS 时，原生输出保持独立。
  let actx, analyser, freq, tap;
  const initViz = (t) => {
    if (tap) tap.disconnect();
    tap = analyser = freq = null;
    if (!audio.captureStream || !(t.local || t.src?.startsWith('../games/'))) return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume().catch(() => {});
      tap = actx.createMediaStreamSource(audio.captureStream());
      analyser = actx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = .8;
      tap.connect(analyser);
      freq = new Uint8Array(analyser.frequencyBinCount);
    } catch (e) { analyser = null; }
  };
  const turntable = window.createTurntable?.({
    player, toggle, prepare,
    levels() {
      if (!analyser || !freq) return null;
      analyser.getByteFrequencyData(freq);
      return [Math.max(...freq.subarray(0, 12)) / 255, Math.max(...freq.subarray(12)) / 255];
    },
  });

  // 动效脚本未加载时，唱片点击和主播放器仍可用。
  if (!turntable) {
    $('disc').onclick = $('power').onclick = toggle;
    $('gain').oninput = () => setVolume(Number($('gain').value) / 100);
  }

  /* ---------- 设置：音源选择 + 双网关 ---------- */
  let qrTimer = null;
  const showPane = (src) => {
    document.querySelectorAll('#srcSeg button').forEach((b) => b.classList.toggle('on', b.dataset.src === src));
    document.querySelectorAll('.src-pane').forEach((p) => { p.hidden = p.dataset.pane !== src; });
  };
  $('setBtn').addEventListener('click', () => {
    $('apiUrl').value = apiUrl;
    $('qqUrl').value = qqUrl;
    $('qqKeyInput').value = qqKey();
    $('ncmKeyInput').value = qqKey();   // 两个网关共用一把口令
    showPane(provider);
    $('apiStatus').textContent = apiCookie ? '已登录（凭证存在本机）' : (apiUrl ? '网关已配置，未登录' : '');
    $('setModal').showModal();
  });

  /* 公开音源可直接切换，私人网关验证成功后再启用。 */
  $('srcSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    showPane(b.dataset.src);
    const next = b.dataset.src;
    if (next === 'audius' || next === 'itunes') switchSource(next);
  });

  /* QQ 音乐：存地址 + 把粘来的 cookie 登记进网关（多脏都行，我来洗） */
  $('qqSave').addEventListener('click', () => {
    qqUrl = $('qqUrl').value.trim().replace(/\/$/, '');
    lsPut('mu-qq', qqUrl);
    lsPut('mu-qq-key', $('qqKeyInput').value.trim());
    if (!qqUrl) { switchSource(provider === 'qq' ? 'audius' : provider); $('qqStatus').textContent = '已清除'; return; }
    const raw = $('qqCookie').value
      .replace(/^cookie:\s*/i, '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!raw) {
      // 只存地址：测个连通性
      $('qqStatus').textContent = '测试中……';
      qq('/user/cookie').then(() => { switchSource('qq'); $('qqStatus').textContent = '已连接 QQ 音乐网关'; })
        .catch(() => { $('qqStatus').textContent = '连不上网关——地址不对或还没部署'; });
      return;
    }
    if (!qqUrl) { $('qqStatus').textContent = '先填网关地址：https://music-qq.azi36.com'; return; }
    if (!qqKey()) { $('qqStatus').textContent = '先填网关口令那一栏（部署时给你的那串）'; return; }
    if (!/uin=/.test(raw) || !/qm_keyst=/.test(raw)) {
      $('qqStatus').textContent = '这串里没找到 uin 或 qm_keyst——多半复制成别的行了（要「请求标头」里的 Cookie）';
      return;
    }
    $('qqStatus').textContent = '登记中……';
    // setCookie 存的是服务端全局登录态，成功回 {result:100}；别再去读 /user/cookie（那只回浏览器 cookie，永远是空）
    qq('/user/setCookie', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: raw }),
    })
      .then((d) => {
        if (!d || d.result !== 100) throw 0;
        $('qqStatus').textContent = '已选择 QQ 音乐';
        $('qqCookie').value = '';
        switchSource('qq');
        // 抓 uin 存下来：拉「我的歌单」要显式带 id（网关默认读浏览器 cookie=空）
        const uin = ((raw.match(/\buin=([^;]+)/) || [])[1] || '').replace(/\D/g, '');
        if (uin) lsPut('mu-qq-uin', uin);
        loadPlaza();   // 登记完立刻刷新底部歌单广场
      })
      .catch(() => { $('qqStatus').textContent = '登记没成——连不上网关。若你是直接双击打开 HTML 的，浏览器会拦跨域，用本地服务器打开或等上线后再试'; });
  });
  $('setClose').onclick = () => $('setModal').close();
  $('setModal').onclose = () => clearInterval(qrTimer);

  const pollQr = (key) => {
    clearInterval(qrTimer);
    qrTimer = setInterval(() => {
      gw(`/login/qr/check?key=${key}`).then((d) => {
        if (d.code === 803) {
          clearInterval(qrTimer);
          apiCookie = d.cookie || '';
          lsPut('mu-api-cookie', apiCookie);
          switchSource('ncm');
          $('qrArea').hidden = true;
          $('apiStatus').textContent = '已选择网易云音乐';
        } else if (d.code === 800) {
          clearInterval(qrTimer);
          $('apiStatus').textContent = '二维码过期了，再点一次「保存并测试」';
        } else if (d.code === 802) {
          $('apiStatus').textContent = '扫到了——手机上点确认';
        }
      }).catch(() => {});
    }, 3000);
  };

  $('apiSave').addEventListener('click', () => {
    apiUrl = $('apiUrl').value.trim().replace(/\/$/, '');
    lsPut('mu-api', apiUrl);
    lsPut('mu-qq-key', $('ncmKeyInput').value.trim());   // 共用口令
    clearInterval(qrTimer);
    $('qrArea').hidden = true;
    if (!apiUrl) { switchSource(provider === 'ncm' ? 'audius' : provider); $('apiStatus').textContent = '已清除'; return; }
    $('apiStatus').textContent = '测试中……';
    gw('/login/qr/key').then((d) => {
      const key = d.data && d.data.unikey;
      if (!key) throw 0;
      $('apiStatus').textContent = '网关在线 ✓ 拉取登录二维码……';
      return gw(`/login/qr/create?key=${key}&qrimg=true`).then((c) => {
        $('qrImg').src = c.data.qrimg;
        $('qrArea').hidden = false;
        $('apiStatus').textContent = '网关在线 ✓ 用网易云 App 扫码';
        pollQr(key);
      });
    }).catch(() => { $('apiStatus').textContent = '连不上网关——地址不对，或后端还没部署'; });
  });

  /* ---------- 底部「歌单广场」：我的自建/收藏歌单 + 粘链接开任意歌单 + 一键导入收藏 ---------- */
  const qqReady = () => !!qqUrl && !!qqKey();
  const setPlaza = (msg, warn) => {
    const el = $('plazaStatus');
    el.textContent = msg || '';
    el.classList.toggle('warn', !!warn);
    el.hidden = !msg;
  };
  const normPl = (v, kind) => ({
    tid: String(v.tid || v.dissid || v.dirid || ''),
    name: v.diss_name || v.dissname || v.title || '未命名歌单',
    cover: (v.diss_cover || v.logo || v.cover || v.picurl || '').replace(/^http:/, 'https:'),
    count: v.song_cnt != null ? v.song_cnt : (v.songnum != null ? v.songnum : (v.total || 0)),
    kind,
  });
  const qqSongsToTracks = (d) => {
    const songs = (d && d.data && (d.data.songlist || d.data.list)) || [];
    return songs.filter((s) => s && s.songmid).map((s) => {
      const t = {
        qqMid: s.songmid,
        title: s.songname || s.name || '未知曲目',
        name: s.songname || s.name || '',
        artist: (s.singer && s.singer[0] && s.singer[0].name) || '',
        sub: `${(s.singer || []).map((a) => a.name).join('/')} · ${s.albumname || (s.album && s.album.name) || '单曲'}`,
        img: s.albummid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${s.albummid}.jpg` : '',
        imgBig: s.albummid ? `https://y.gtimg.cn/music/photo_new/T002R500x500M000${s.albummid}.jpg` : '',
      };
      if (s.interval) durCache['qq' + s.songmid] = fmt(s.interval);
      return t;
    });
  };
  const fetchSongs = (tid) => qq(`/songlist?id=${encodeURIComponent(tid)}`).then(qqSongsToTracks);

  const openPlaylist = (tid, name) => {
    if (!qqReady()) { setPlaza('先在右上角设置里配好 QQ 网关地址和口令', true); return; }
    setPlaza('翻开歌单……');
    fetchSongs(tid).then((rows) => {
      if (!rows.length) { setPlaza('这个歌单空的，或者需要权限', true); return; }
      PLAYLISTS[PL_OPEN].tracks = rows;
      PLAYLISTS[PL_OPEN].name = name || '歌单';
      PLAYLISTS[PL_OPEN].openTid = String(tid);
      setView(false);
      plView = PL_OPEN;
      renderTabs(); renderList();
      setPlaza('');
      const w = document.querySelector('.mu-window');
      if (w) w.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(() => setPlaza('打不开——网关没接住或链接不对', true));
  };

  const importPlaylist = (tid, name) => {
    if (!qqReady()) { setPlaza('先配好 QQ 网关', true); return; }
    setPlaza(`正在把《${name}》搬进收藏……`);
    fetchSongs(tid).then((rows) => {
      let n = 0;
      rows.forEach((t) => { if (addFav(t)) n += 1; });
      saveFavs(); renderTabs();
      if (plView === PL_FAV) renderList();
      setPlaza(n ? `已把 ${n} 首收进收藏${n < rows.length ? `（另 ${rows.length - n} 首本来就有）` : ''} ♥` : '这些歌收藏里都有了');
    }).catch(() => setPlaza('导入失败——网关没接住', true));
  };

  const parseTid = (s) => {
    s = (s || '').trim();
    const m = s.match(/(?:playlist|dissid|list|id)[\/=]?(\d{3,})/i) || s.match(/(\d{5,})/);
    return m ? m[1] : '';
  };

  const cardHtml = (p) => `
    <div class="plaza-card" role="button" tabindex="0" data-tid="${attr(p.tid)}" data-name="${attr(p.name)}" title="${attr(p.name)}">
      <span class="pc-cover">${p.cover ? `<img src="${attr(p.cover)}" alt="" loading="lazy">` : ICN_DISC}<em class="pc-play">${ICN_PLAY}</em><i class="pc-imp" data-imp="1" role="button" tabindex="0" aria-label="导入到收藏" title="全部导入收藏">${ICN_HEART}</i></span>
      <b class="pc-name">${attr(p.name)}</b>
      <span class="pc-cnt">${p.count} 首</span>
    </div>`;

  const renderGrid = (gridId, groupId, list) => {
    const grid = $(gridId), group = $(groupId);
    if (!list.length) { group.hidden = true; grid.innerHTML = ''; return; }
    group.hidden = false;
    grid.innerHTML = list.map(cardHtml).join('');
  };

  const loadPlaza = () => {
    const uin = lsRaw('mu-qq-uin');
    $('plazaSection').hidden = source() !== 'qq' || !qqReady();
    if ($('plazaSection').hidden) {
      $('plazaSelf').hidden = true; $('plazaColl').hidden = true;
      $('plazaEmpty').hidden = false;
      $('plazaEmpty').textContent = '切到 QQ 音乐并登录后，你的自建/收藏歌单会摆在这；也能直接在上面粘一个歌单链接打开。';
      return;
    }
    if (!uin) {
      $('plazaSelf').hidden = true; $('plazaColl').hidden = true;
      $('plazaEmpty').hidden = false;
      $('plazaEmpty').textContent = '已接管 QQ 音乐——去设置里重新登记一次 cookie 就能抓到你的歌单（早前的登记没存 uin）。';
      return;
    }
    $('plazaEmpty').hidden = true;
    setPlaza('翻你的唱片架……');
    Promise.all([
      qq(`/user/songlist?id=${uin}`).then((d) => ((d.data && d.data.list) || []).map((v) => normPl(v, 'self'))).catch(() => []),
      qq(`/user/collect/songlist?id=${uin}&pageSize=60`).then((d) => ((d.data && d.data.list) || []).map((v) => normPl(v, 'collect'))).catch(() => []),
    ]).then(([self, coll]) => {
      setPlaza('');
      renderGrid('gridSelf', 'plazaSelf', self.filter((p) => p.tid));
      renderGrid('gridColl', 'plazaColl', coll.filter((p) => p.tid));
      if (!self.length && !coll.length) {
        $('plazaEmpty').hidden = false;
        $('plazaEmpty').textContent = '没抓到歌单——可能你还没建过、也没收藏过歌单。上面粘个链接也能听。';
      }
    });
  };

  $('plazaGo').addEventListener('click', () => {
    const raw = $('plazaInput').value;
    const tid = parseTid(raw);
    if (!tid) { setPlaza('没认出歌单 ID——粘完整的歌单链接，或直接粘那串数字', true); return; }
    openPlaylist(tid, '歌单 ' + tid);
  });
  $('plazaInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('plazaGo').click(); });

  $('muPlaza').addEventListener('click', (e) => {
    const imp = e.target.closest('[data-imp]');
    const card = e.target.closest('.plaza-card');
    if (!card) return;
    if (imp) { e.preventDefault(); e.stopPropagation(); importPlaylist(card.dataset.tid, card.dataset.name); return; }
    openPlaylist(card.dataset.tid, card.dataset.name);
  });

  $('openImp').addEventListener('click', () => {
    const p = PLAYLISTS[PL_OPEN];
    if (p.openTid) importPlaylist(p.openTid, p.name);
    else { let n = 0; p.tracks.forEach((t) => { if (addFav(t)) n += 1; }); saveFavs(); renderTabs(); setPlaza(n ? `已收 ${n} 首 ♥` : '都收过了'); }
  });

  // 在列表里向下滚动后，可从控制条直接回到唱机。
  $('jumpTrack').onclick = () => window.scrollTo({ top: 0 });
  new IntersectionObserver(([entry]) => {
    $('jumpTrack').hidden = entry.isIntersecting || entry.boundingClientRect.top > 0;
  }, {rootMargin: '-65px 0px 0px'}).observe($('nowTitle'));

  const restoreNow = () => {
    const saved = restore();
    if (!saved) return renderNow();
    queue = saved.queue.map(expand);
    queueName = saved.name;
    playIndex(saved.i, saved.pl && !queue[saved.i].preview, saved.p, saved.d);
  };
  window.AziPlayer = {
    host: true, toggle,
    next: () => step(1), prev: () => step(-1),
    seek: (fraction) => player.seek(fraction * player.duration),
    stop() {
      cur = -1;
      player.cue(null, false);
    },
  };
  window.addEventListener('pagehide', () => { if (player.active) writeNow(); });
  updateSources();
  renderLoop();
  restoreNow();
  renderTabs();
  loadPlaza();
  search();
})();
