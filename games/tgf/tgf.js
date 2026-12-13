/* 地摊经济大亨 · 灯河夜市。基于 Carlo 2019 版的经营玩法。 */
(function () {
  'use strict';

  const ALLEY=NightMarket.alley;
  const WH=[
    {name:'摊边货箱',cap:100}, {name:'瓦檐小仓',cap:300},
    {name:'河口货栈',cap:800}, {name:'港口大仓',cap:2000},
  ];
  const MODES=NightMarket.modes;
  let mode=30, DAYS=30;
  const rules=()=>MODES[mode];

  /* ---------- 工具 ---------- */
  const $ = (id) => document.getElementById(id);
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const fmt = (n) => Math.round(n).toLocaleString('zh-CN');
  const pick = (arr) => arr[rand(0, arr.length - 1)];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  const NAME_A=['沈','顾','陆','林','叶','苏','许','姜','程','乔'];
  const names={
    hero:['云舟','知远','景行','明川','承风','砚青','时安','怀瑾','望舒','临江'],
    heroine:['清歌','知夏','映雪','听澜','念安','栀月','如初','南星','晚晴','青萝'],
  };
  const randomName=()=>pick(NAME_A)+pick(names[document.body.dataset.role] || names.hero);
  let autoName=!localStorage.getItem('tgf-name');

  /* ---------- 声音：BGM 无缝循环 + WebAudio 合成音效 ----------
     一个按钮管静音，设置里的滑块分管音效/音乐（和斗地主同一套操作习惯） */
  const SND = (() => {
    const loadV = (k, d) => {
      const v = parseInt(localStorage.getItem(k), 10);
      return Math.min(100, Math.max(0, Number.isNaN(v) ? d : v)) / 100;
    };
    let muted = localStorage.getItem('tgf-mute') === '1';
    let vSfx = loadV('tgf-vol-sfx', 100);
    let vBgm = loadV('tgf-vol-bgm', 55);
    let ctx = null, master = null;
    let buf = null, bSrc = null, bGain = null, loading = false, wantBgm = false;
    const bgmTarget = () => 0.4 * vBgm;
    const ac = () => {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = vSfx;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    };
    const note = (f, t, dur, type = 'sine', vol = 0.12) => {
      const c = ac();
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, c.currentTime + t);
      g.gain.setValueAtTime(vol, c.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + t + dur);
      o.connect(g).connect(master);
      o.start(c.currentTime + t);
      o.stop(c.currentTime + t + dur + 0.02);
    };
    const seq = {
      buy:     () => { note(520, 0, 0.07, 'triangle', 0.12); note(392, 0.07, 0.1, 'triangle', 0.1); },
      sell:    () => { note(784, 0, 0.07, 'triangle', 0.12); note(1046, 0.08, 0.12, 'triangle', 0.12); },
      day:     () => { note(330, 0, 0.1, 'sine', 0.08); note(440, 0.1, 0.14, 'sine', 0.08); },
      luck:    () => [660, 880, 1100].forEach((f, i) => note(f, i * 0.07, 0.12, 'triangle', 0.09)),
      ouch:    () => { note(220, 0, 0.16, 'sawtooth', 0.1); note(165, 0.13, 0.22, 'sawtooth', 0.09); },
      bust:    () => [700, 500, 700, 500].forEach((f, i) => note(f, i * 0.11, 0.1, 'square', 0.1)),
      win:     () => [523, 659, 784].forEach((f, i) => note(f, i * 0.08, 0.14, 'triangle', 0.11)),
      lose:    () => { note(311, 0, 0.18); note(233, 0.16, 0.3); },
      jackpot: () => [523, 659, 784, 1046, 1318].forEach((f, i) => note(f, i * 0.09, 0.18, 'triangle', 0.12)),
      end:     () => [523, 659, 784, 1046].forEach((f, i) => note(f, i * 0.12, 0.22, 'triangle', 0.12)),
      dead:    () => { note(330, 0, 0.3, 'sine', 0.12); note(233, 0.28, 0.4, 'sine', 0.12); note(175, 0.6, 0.6, 'sine', 0.12); },
    };
    const bgmLoad = () => {
      if (buf || loading) return;
      loading = true;
      fetch('bgm.mp3')
        .then((r) => r.arrayBuffer())
        .then((ab) => new Promise((res, rej) => ac().decodeAudioData(ab, res, rej)))
        .then((b) => {
          // 掐掉 mp3 编码器的首尾静音垫，循环点落在有声样本上
          const d = b.getChannelData(0);
          let a = 0, z = d.length - 1;
          while (a < z && Math.abs(d[a]) < 1e-3) a++;
          while (z > a && Math.abs(d[z]) < 1e-3) z--;
          buf = b; buf._ls = a / b.sampleRate; buf._le = z / b.sampleRate;
          loading = false;
          if (wantBgm) bgmPlay();
        })
        .catch(() => { loading = false; });
    };
    const bgmPlay = () => {
      wantBgm = true;
      if (muted || !vBgm || bSrc) return;
      if (!buf) return bgmLoad();
      const c = ac();
      if (c.state === 'suspended') return;
      bGain = c.createGain();
      bGain.gain.setValueAtTime(0.001, c.currentTime);
      bGain.gain.exponentialRampToValueAtTime(Math.max(0.002, bgmTarget()), c.currentTime + 1.5);
      bSrc = c.createBufferSource();
      bSrc.buffer = buf; bSrc.loop = true;
      bSrc.loopStart = buf._ls; bSrc.loopEnd = buf._le;
      bSrc.connect(bGain).connect(c.destination);
      bSrc.start(c.currentTime, buf._ls);
    };
    const bgmFadeOut = (fast) => {
      if (!bSrc) return;
      const c = ac(), s = bSrc, g = bGain;
      bSrc = null; bGain = null;
      try {
        g.gain.cancelScheduledValues(c.currentTime);
        g.gain.setValueAtTime(Math.max(g.gain.value, 0.001), c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (fast ? 0.2 : 0.8));
        s.stop(c.currentTime + (fast ? 0.25 : 0.9));
      } catch (e) { /* 已经停了 */ }
    };
    const duck = () => {
      if (!bGain) return;
      const c = ac(), t = c.currentTime;
      try {
        bGain.gain.cancelScheduledValues(t);
        bGain.gain.setValueAtTime(bGain.gain.value, t);
        bGain.gain.linearRampToValueAtTime(bgmTarget() * 0.4, t + 0.05);
        bGain.gain.linearRampToValueAtTime(Math.max(0.002, bgmTarget()), t + 0.8);
      } catch (e) { /* 让不了就不让 */ }
    };
    return {
      play: (n) => { if (muted || !vSfx || !seq[n]) return; try { duck(); seq[n](); } catch (e) { /* 无声胜有声 */ } },
      bgm: bgmPlay,
      kick: () => { if (wantBgm && !bSrc) bgmPlay(); },
      resume: () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
      muted: () => muted,
      setMuted: (m) => { muted = m; localStorage.setItem('tgf-mute', m ? '1' : '0'); if (m) bgmFadeOut(true); else bgmPlay(); },
      setSfx: (v) => { vSfx = v; localStorage.setItem('tgf-vol-sfx', Math.round(v * 100)); if (master) master.gain.value = v; },
      setBgm: (v) => {
        vBgm = v; localStorage.setItem('tgf-vol-bgm', Math.round(v * 100));
        if (bSrc && bGain) {
          const c = ac(), t = c.currentTime;
          try {
            bGain.gain.cancelScheduledValues(t);
            bGain.gain.setValueAtTime(Math.max(bGain.gain.value, 0.001), t);
            bGain.gain.linearRampToValueAtTime(Math.max(0.002, bgmTarget()), t + 0.15);
          } catch (e) { /* 拧不动算了 */ }
        } else if (wantBgm && v > 0) bgmPlay();
      },
      vSfx: () => vSfx,
      vBgm: () => vBgm,
    };
  })();
  document.addEventListener('pointerdown', () => { SND.resume(); SND.kick(); }, true);

  /* 经营局与市场共用一份状态。关摊时先卖货，再扣租金、计息和补货。 */
  let S = null, market;
  let playerName = localStorage.getItem('tgf-name') || '';
  const byId = id => NightMarket.catalog.get(id);
  const invCount = () => NightMarket.count(S);
  const capNow = () => WH[S.wh].cap;
  const netWorth = () => NightMarket.total(S);
  const signed=n=>(n>0?'+':'')+fmt(n);

  function newGame() {
    const M = MODES[mode];
    DAYS = M.days;
    S = {
      orders: $('orderMode').checked,
      day:1, days:DAYS, openWorth:M.cash-M.debt, openUnits:0, openProfit:0, cash: M.cash, deposit: 0, debt: M.debt, health: 100, wh: 0, inv: {},
      lotto: {tickets:[],last:null}, over:false,
      karma: 0, casinoPL: 0, diceHist: [], numHist: [], raceLast: null,
      teaDay: 0, workDay: 0, scratchDay: 0, takings:0, units:0,
    };
    market = NightMarket.create(S);
    market.open();
    market.order(capNow(),DAYS);
    selling=null;
    item=sourceItem=null;
    servingHere=moving=sourcing=false;
    for (const field of board.querySelectorAll("input")) field.value=field.defaultValue;
    horses=[];
    $('gameLog').replaceChildren();
    $('horseList').replaceChildren();
    $('gamesAtHall').firstElementChild.click();
    $('receipt').hidden=true;
    if (!S.orders) fetch(API+'/games/tgf/play',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode}),
    }).catch(()=>{});
    log(M.label+'开张。带着 '+fmt(M.cash)+' 金入场，欠款 '+fmt(M.debt)+' 金。');
    $('statDayMax').textContent = '/ '+DAYS;
    renderLotto();
    board.hidden=false;
    board.append(fx);
    place='street';
    block=0;
    camera=0;
    $('saleSlip').hidden=true;
    visit('street');
    centerOn(0,false);
  }

  function renderOrder() {
    const o=S.order;
    $('orderStrip').hidden=!o || o.filled || S.over;
    if (!o || o.filled || S.over) {
      $('deliverBtn').hidden=true;
      return;
    }
    const held=S.inv[o.id]?.qty||0;
    $('orderTitle').textContent='订单 · '+byId(o.id).name+' ×'+o.qty;
    $('orderText').textContent='单价 '+fmt(o.unit)+' · 已有 '+held+' · 第 '+o.until+' 夜截止';
    $('seekOrder').disabled=held>=o.qty;
    $('deliverBtn').hidden=held<o.qty;
    $('deliverBtn').dataset.goods=byId(o.id).name+' ×'+o.qty;
    $('deliverBtn').textContent='交货 +'+fmt(o.unit*o.qty);
  }

  $('seekOrder').addEventListener('click',()=>{
    if (S.order && !S.order.filled && !readyToDeliver(S.order.id)) shop(byId(S.order.id).stall,S.order.id);
  });
  function sparkline(id) {
    const data = S.history[id];
    if (data.length < 2) return '';
    const lo = Math.min(...data), hi = Math.max(...data);
    const points = data.map((p,i) => [i*48/(data.length-1),hi === lo ? 9 : 16-14*(p-lo)/(hi-lo)].join(','));
    return '<svg class="spark" role="img" aria-label="近期价格 ' + data.join('、') +
      '" viewBox="0 0 48 18"><polyline points="' + points.join(' ') + '"/></svg>';
  }

  function deliverOrder(automatic=false) {
    const sale=NightMarket.deliver(S);
    if (!sale) return;
    const text=(automatic?'到期交货 ':'交货 ')+byId(sale.id).name+' ×'+sale.units+' · +'+fmt(sale.money)+' 金 · 毛利 '+fmt(sale.profit);
    if (automatic) return log(text,false);
    SND.play('sell');
    message(text);
    render();
    welcomeVisitors();
  }
  $('deliverBtn').onclick=()=>deliverOrder();

  function billText({rent,interest,savings,unpaid}) {
    return [rent?'仓租 −'+fmt(rent):'',interest?'欠息 −'+fmt(interest):'',savings?'存息 +'+fmt(savings):'',
      unpaid?'租金缺口 '+fmt(unpaid)+' 记入欠款':''].filter(Boolean).join(' · ');
  }

  function nextDay() {
    if (!S || S.over || !['street','counter','own'].includes(place) || (place==='own' && (moving || S.offer))) return;
    clearTimeout(greetingTimer);
    clearTimeout(guestTimer);
    $('saleSlip').hidden=true;
    if (S.order?.until===S.day) deliverOrder(true);
    market.close().forEach(recordSale);
    const bill=NightMarket.settleNight(S);
    const units=S.units-S.openUnits, profit=S.profit-S.openProfit;
    const net=netWorth()-S.openWorth;
    const report='售出 '+units+' 件 · 毛利 '+fmt(profit)+' · 净资产 '+signed(net);
    log('收摊 · '+report+(billText(bill)?' · '+billText(bill):''),false);
    if (S.day===DAYS) return endGame(bill);
    S.day++;
    S.openWorth=netWorth();
    S.openProfit=S.profit;
    S.openUnits=S.units;
    SND.play('day');
    drawLottery();
    const tip=market.open();
    if (tip) log('茶馆回访 · '+byId(tip.id).name+' 今夜'+(tip.delta?'变动 '+fmt(tip.delta)+' 金':'价格不变'));
    if (S.order && !S.order.filled && S.day>S.order.until) log('上一份街坊订单已到期，预留的货已放回库存。');
    market.order(capNow(),DAYS);
    if (S.rare) log('珍品到货 · '+shops[S.rare.stall].name+' · '+S.rare.name+' ×'+S.stock[S.rare.id]);
    if (S.collector) log('藏家求购 '+S.collector.name+' · 每件 '+fmt(S.bid[S.collector.id])+' 金');
    log(S.news.name+'，'+S.news.line+'。');
    sourceItem=null;
    if (place==='own') {
      // 次夜仍在自家店里，昨日的柜台与商品已刷新，不能再返回旧报价。
      trail.length=0;
      visit('own');
    } else visit('street');
    flash('上夜'+report+(bill.unpaid?' · 未付仓租 '+fmt(bill.unpaid):''));
    if (!reduced.matches) $('river').animate([{filter:'brightness(.46)'},{filter:'brightness(1)'}],{duration:540});
    document.dispatchEvent(new Event('game:dawn'));
  }

  /* 钱庄的存取款与还款都按预览的金额操作。 */
  const bankNames={in:'存入',out:'取出',repay:'还款'};
  let business='in';
  const bankLimit=()=>business==='in'?S.cash:business==='out'?S.deposit:Math.min(S.cash,S.debt);
  function chooseBank(action,amount) {
    business=action;
    $('bankAmount').value=amount || '';
    renderBank();
  }
  function renderBank() {
    const limit=bankLimit(), amount=Number($('bankAmount').value);
    $('bankCash').textContent=fmt(S.cash);
    $('bankSaved').textContent=fmt(S.deposit);
    $('bankDebt').textContent=fmt(S.debt);
    for (const tab of $('bankActions').children) tab.setAttribute('aria-pressed',String(tab.dataset.bank===business));
    $('bankRepay').disabled=!S.debt;
    $('bankHalf').disabled=limit<2;
    $('bankMax').disabled=!limit;
    const valid=Number.isSafeInteger(amount) && amount>0 && amount<=limit;
    $('bankAmount').max=limit;
    $('bankAmount').placeholder='最多'+bankNames[business]+' '+fmt(limit);
    const cash=S.cash+(business==='out'?amount:-amount);
    const balance=business==='repay'?'余欠 '+fmt(S.debt-amount):'存款 '+fmt(S.deposit+(business==='out'?-amount:amount));
    $('bankPreview').textContent=valid?'办理后现金 '+fmt(cash)+' · '+balance+(cash===0?' · 将用尽现金':'')
      :!limit?(business==='out'?'当前没有存款':'目前没有可用现金'):!amount?'输入金额或选取比例':'请输入 1 至 '+fmt(limit)+' 的整数';
    $('bankConfirm').disabled=!valid;
    $('bankConfirm').textContent='确认'+bankNames[business]+(valid?' '+fmt(amount)+' 金':'');
  }
  function bank() {
    const amount=Number($('bankAmount').value);
    if (place!=='bank' || !NightMarket.transfer(S,business,amount)) return;
    const text=bankNames[business]+' '+fmt(amount)+' 金 · 现金余 '+fmt(S.cash);
    chooseBank(business==='repay' && !S.debt?'in':business);
    render();
    message(text);
  }

  function restPoints() {
    return Math.min(100-S.health,10,Math.floor(S.cash/rules().rest));
  }
  function heal() {
    const points=restPoints();
    if (S.over || !points) return;
    S.cash-=points*rules().rest;
    S.health+=points;
    message('恢复 '+points+' 点体力，花费 '+fmt(points*rules().rest)+' 金');
    render();
  }

  function renderWh() {
    const used=invCount();
    $('warehouseHint').textContent='现有 '+used+' 件货。按收摊时的仓库扣现金，租金不足的部分计入欠款。';
    $('whList').innerHTML=WH.map((w,i)=>{
      const here=i===S.wh, full=used>w.cap, rent=rules().rents[i];
      return `<button class="storehouse" data-wh="${i}" aria-current="${here}" ${here||full?'disabled':''}>
        <i aria-hidden="true" style="background-position:${i%2*100}% ${Math.floor(i/2)*100}%"></i>
        <span><strong>${w.name}</strong><b>容量 ${fmt(w.cap)} 件</b>
        <small>${rent?'本夜租金 '+fmt(rent)+' 金':'免租'}</small>
        <em>${here?'使用中':full?'多出 '+(used-w.cap)+' 件':i>S.wh?'租下':'换回'}</em></span></button>`;
    }).join('');
  }

  function switchWh(i) {
    if (S.over || !WH[i] || i===S.wh || invCount()>WH[i].cap) return;
    S.wh=i;
    message(WH[i].name+' · 可存 '+capNow()+' 件 · 每晚租金 '+fmt(rules().rents[i])+' 金');
    render();
  }


  /* ---------- 灯河游艺厅 ---------- */
  let horses = [];
  const HORSE_NAMES = ['追风少年', '老骥伏枥', '咖喱盖饭', '一马平川', '蜗牛快跑'];
  const horseMood = (s) => s >= 85 ? '状态神勇' : s >= 60 ? '跃跃欲试' : s >= 40 ? '心不在焉' : '昨晚喝多了';
  const rollHorses = () => {
    horses = [1, 2, 3, 4, 5].map((n) => {
      const strength = rand(20, 100);
      return { n, name: HORSE_NAMES[n - 1], strength, odds: +(1.2 + (100 - strength) / 28).toFixed(1) };
    });
    $('horseList').innerHTML = horses.map((h) =>
      `<label class="horse"><input type="radio" name="horse" value="${h.n}"><b>${h.name}</b><i>${horseMood(h.strength)}</i><em>${h.odds}×</em></label>`).join('');
  };

  const raceBet = () => {
    if (!guardCasino()) return;
    const sel = document.querySelector('input[name=horse]:checked');
    const bet = Number($('raceBet').value);
    if (!sel) return log('🏇 先选一匹马');
    if (!Number.isSafeInteger(bet) || bet <= 0 || bet > S.cash) return log('🏇 下注金额不对（只收现金）');
    const total = horses.reduce((s, h) => s + h.strength, 0);
    let r = Math.random() * total, winner = horses[0];
    for (const h of horses) { r -= h.strength; if (r <= 0) { winner = h; break; } }
    S.cash -= bet;
    const mine = Number(sel.value);
    S.raceLast = winner.name;
    if (winner.n === mine) {
      const win = Math.floor(bet * horses.find((h) => h.n === mine).odds);
      S.cash += win;
      S.casinoPL += win - bet;
      SND.play('win');
      log(`🏇 【${winner.name}】率先冲线！你押中了，赢得 ${fmt(win)}`);
    } else {
      S.casinoPL -= bet;
      SND.play('lose');
      log(`🏇 【${winner.name}】夺冠，你押的【${horses.find((h) => h.n === mine).name}】在半路吃草。-${fmt(bet)}`);
    }
    rollHorses(); render();
  };

  const diceBet = (big) => {
    if (!guardCasino()) return;
    const bet = Number($('diceBet').value);
    if (!Number.isSafeInteger(bet) || bet <= 0 || bet > S.cash) return log('🎲 下注金额不对');
    const d = rand(1, 6);
    S.cash -= bet;
    S.diceHist = S.diceHist.concat(d >= 4 ? '大' : '小').slice(-10);
    const won = (big && d >= 4) || (!big && d <= 3);
    if (won) { const win = Math.floor(bet * 1.95); S.cash += win; S.casinoPL += win - bet; SND.play('win'); log(`🎲 骰子开 ${d} 点（${d >= 4 ? '大' : '小'}），你赢了 ${fmt(win)}`); }
    else { S.casinoPL -= bet; SND.play('lose'); log(`🎲 骰子开 ${d} 点（${d >= 4 ? '大' : '小'}），庄家笑纳 ${fmt(bet)}`); }
    render();
  };

  const numBet = () => {
    if (!guardCasino()) return;
    const guess = Number($('numGuess').value);
    const bet = Number($('numBet').value);
    if (!/^[0-9]$/.test($('numGuess').value)) return log('🔢 猜 0-9 之间的数字');
    if (!Number.isSafeInteger(bet) || bet <= 0 || bet > S.cash) return log('🔢 下注金额不对');
    const n = rand(0, 9);
    S.cash -= bet;
    S.numHist = S.numHist.concat(n).slice(-10);
    if (n === guess) { const win = bet * 9; S.cash += win; S.casinoPL += win - bet; SND.play('jackpot'); log(`🔢 开出 ${n}！猜中了，赢 ${fmt(win)}（9 倍）`); }
    else { S.casinoPL -= bet; SND.play('lose'); log(`🔢 开出 ${n}，你猜 ${guess}。差之毫厘 -${fmt(bet)}`); }
    render();
  };

  const guardCasino = () => {
    if (S.over) return false;
    if (!S.cash) { log('现金不足，可以到钱庄取款或去驿站送货。'); return false; }
    return true;
  };

  /* ---------- 社区服务 ---------- */
  const scratch = () => {
    if (S.over || S.scratchDay===S.day) return;
    const price = 20;
    if (S.cash < price) return log('🎫 刮刮乐 20 一张，你摸了摸口袋走开了');
    S.cash -= price;
    S.scratchDay=S.day;
    const r = Math.random();
    let win = 0;
    if (r < 0.001) win = 1000;
    else if (r < 0.02) win = 250;
    else if (r < 0.10) win = 65;
    else if (r < 0.25) win = 36;
    else if (r < 0.45) win = 10;
    S.cash += win;
    SND.play(win >= 2000 ? 'jackpot' : win > 0 ? 'win' : 'lose');
    log(win >= 2000 ? `🎫 刮刮乐刮出 ${fmt(win)}！！手都在抖！` : win > 0 ? `🎫 刮出 ${fmt(win)}，回了点血` : '🎫 「谢谢惠顾」。谢什么谢。');
    render();
  };

  const buyLottery = () => {
    if (S.over || S.day===DAYS) return;
    const num = $('lottoNum').value;
    const qty=Number($('lottoQty').value);
    if (!Number.isSafeInteger(qty) || qty<1 || qty>50) return log('每次可买 1 到 50 注');
    if (!/^\d{3}$/.test(num)) return log('🎟️ 号码要三位数字（000-999）');
    const cost = qty * 2;
    if (S.cash < cost) return log('🎟️ 2 元一注，现金不够');
    S.cash -= cost;
    S.lotto.tickets.push({ num, qty });
    log(`🎟️ 购入彩票【${num}】×${qty} 注，明天开奖`);
    renderLotto(); render();
  };

  const drawLottery = () => {
    if (!S.lotto.tickets.length) { S.lotto.last = null; return; }
    const winning = String(rand(0, 999)).padStart(3, '0');
    let winQty = 0;
    S.lotto.tickets.forEach((t) => { if (t.num === winning) winQty += t.qty; });
    const prize = winQty * 2000;
    if (prize > 0) { S.cash += prize; SND.play('jackpot'); log(`🎉 彩票开奖【${winning}】——你中了 ${winQty} 注，狂揽 ${fmt(prize)}！！`); }
    else log(`🎟️ 彩票开奖【${winning}】，你的号码全军覆没`);
    S.lotto.last = winning;
    S.lotto.tickets = [];
    renderLotto();
  };

  const renderLotto = () => {
    $('lottoHeld').textContent = S.lotto.tickets.length
      ? S.lotto.tickets.map((t) => `${t.num}×${t.qty}`).join('、')
      : '无';
    $('lottoLast').textContent = S.lotto.last || '—';
  };

  const buyTip = () => {
    if (S.over || S.day===DAYS || S.teaDay===S.day) return;
    const price=rules().tea;
    if (S.cash<price) return log('茶钱还差 '+fmt(price-S.cash)+' 金。');
    const g=pick(S.shelves.slice(0,ALLEY).flat().filter(g=>!g.rare && S.stock[g.id]));
    if (!g) return log('摊位全卖空了，明晚再来。');
    S.cash-=price;
    S.teaDay=S.day;
    S.tip={id:g.id,dir:Math.random()<.5?1:-1};
    log('茶钱 −'+fmt(price)+' · 明晚'+g.name+(S.tip.dir>0?'买家会增多':'有大批货到店'));
    render();
  };

  const canWork=()=>S.workDay!==S.day && S.health>=6;
  function work() {
    if (S.over || !canWork()) return;
    S.workDay=S.day;
    S.health-=6;
    S.cash+=rules().wage;
    render();
    message('同城订单已送达 · +'+fmt(rules().wage)+' 金 · 体力 −6');
  }

  function donate() {
    const value=Number($('donateAmt').value);
    if (S.over || S.day===DAYS) return;
    if (!Number.isSafeInteger(value) || value<=0 || value>S.cash) return log('请输入现金以内的整数金额');
    const remaining=rules().charity*3-S.karma;
    if (value>remaining) return log('再捐 '+fmt(remaining)+' 金就能完成募集了');
    S.cash-=value;
    S.karma+=value;
    $('donateAmt').value='';
    message('捐出 '+fmt(value)+' 金 · 累计善心 '+fmt(S.karma));
    render();
  }

  function notice() {
    if (S.day===DAYS) return '今夜结算，剩余商品按回收价计入净资产。';
    if (S.offer) return '有位客人等你回复。收摊时剩余客人按标价选购。';
    if (!S.trading) return '已暂停营业，收摊时不会自动零售。';
    if (invCount()>=capNow()) return '库存已满，可以先出货或去仓库扩容。';
    if (S.order && !S.order.filled) return '订单用货已优先预留，截止夜备齐会自动交货。';
    if (S.order?.filled) return '累计完成 '+S.filled+' 单。'+(S.order.until<DAYS?'第 '+(S.order.until+1)+' 夜有新订单。':'本局订单已完成。');
    return '收摊时剩余客人按标价选购，存款只在取出后可用。';
  }

  /* ---------- 结算与排行 ---------- */
  const API = 'https://api.azi36.com';

  const rankHtml = (list) => list.length
    ? list.map((r, i) => {
        const m = r.mode || 30;
        const died = r.day && r.day < m ? `·第${r.day}夜收摊` : '';
        return `<li><b>${i + 1}.</b> ${esc(r.name)}<em>${m}夜局${died}</em> <span class="${r.score >= 0 ? 'up' : 'down'}">${fmt(r.score)}</span> <em>${rankDate(r.date)}</em></li>`;
      }).join('')
    : '<li>暂无记录，等你开张。</li>';

  const endGame = bill => {
    S.over = true;
    clearTimeout(guestTimer);
    board.hidden=true;
    document.querySelector('.world').append(fx);
    const score = netWorth();
    SND.play(score < 0 ? 'dead' : 'end');
    const day=S.day, finished=S;
    const book = S.orders ? 'tgf-order-rank-' + mode : 'tgf-rank';
    const best = JSON.parse(localStorage.getItem(book) || '[]');
    best.push({ name: playerName, score, day, mode, date: new Date().toLocaleDateString('sv-SE') });
    best.sort((a, b) => b.score - a.score);
    localStorage.setItem(book, JSON.stringify(best.slice(0, 10)));

    $('endTitle').textContent = score >= 100000000 ? '🐲 富可敌国！'
      : score >= 10000000 ? '👑 商界传奇'
      : score >= 1000000 ? '🏆 财务自由！'
      : score >= 0 ? '灯河夜市 · 收摊' : '🕳️ 血本无归';
    const gain=score-rules().cash+rules().debt;
    $('endDetail').innerHTML =
      '净资产 <strong>'+fmt(score)+'</strong> · 比开局 '+signed(gain)+' 金'+
      '<div class="wallet-totals">'+
      '<span>现金 <b>'+fmt(S.cash)+'</b></span><span>存款 <b>'+fmt(S.deposit)+'</b></span>'+
      '<span>库存折价 <b>'+fmt(NightMarket.stockValue(S))+'</b></span><span>欠款 <b>'+fmt(S.debt)+'</b></span></div>'+
      DAYS+' 夜售出 '+S.units+' 件 · 收入 '+fmt(S.takings)+' · 毛利 '+signed(S.profit)+
      (bill.rent?'<small>末夜仓租 '+fmt(bill.rent)+' 金已计入结算</small>':'')+
      (S.karma?'<small>累计捐出 '+fmt(S.karma)+' 金</small>':'');
    $('endScores').scrollTop=0;
    $('endRankNote').textContent = '正在上传战绩……';
    $('endRank').innerHTML = rankHtml(best.filter(row=>(row.mode||30)===mode).slice(0,5));
    // 只在盖棺定论这一刻上传一次，之后没有任何补交入口
    if (S.orders) {
      $('endRankNote').textContent = '完成 ' + S.filled + ' 单 · ' + DAYS + ' 夜订单榜（本机）';
    } else if (!S.uploaded) {
      S.uploaded = true;
      fetch(API + '/games/tgf/rank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: playerName, score, day, mode }),
      }).then((r) => r.json()).then((d) => {
        if (S!==finished) return;
        if (!d.ok) throw 0;
        $('endRankNote').textContent = `🌍 ${MODES[mode].label}全球第 ${d.rank} 名！`;
        $('endRank').innerHTML = rankHtml(d.top.slice(0, 5));
      }).catch(() => { if (S===finished) $('endRankNote').textContent = '💾 本机记录（全球榜暂时联系不上）'; });
    }

    win.classList.add('settled');
    $('endModal').hidden = false;
    $('endModal').scrollTop=0;
    if (score > 0) document.dispatchEvent(new Event('game:celebrate'));
    render();
  };

  /* 排行榜弹窗：分难度页签 + 本机记录，前三名戴奖牌 */
  // 日期统一显示为 MM-DD（老记录的 2026/8/16 也归一）
  const rankDate = (d) => esc(String(d || '').replace(/\//g, '-').replace(/^\d{4}-/, ''));

  const rankRow = (r, i) => {
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1;
    const m = r.mode || 30;
    const died = r.day && r.day < m ? `<i class="badge poor">第${r.day}夜收摊</i>` : '';
    return `<tr class="${i < 3 ? 'r' + (i + 1) : ''}">
      <td class="r-no">${medal}</td>
      <td>${esc(r.name)} ${died}</td>
      <td class="num"><b class="${r.score >= 0 ? 'up' : 'down'}">${fmt(r.score)}</b></td>
      <td class="num">${r.day || '—'}</td>
      <td class="num"><span class="dim">${rankDate(r.date)}</span></td>
    </tr>`;
  };

  const renderRankRows = (list, emptyMsg) => {
    $('rankBody').innerHTML = list.length
      ? list.map(rankRow).join('')
      : `<tr><td colspan="5" class="rank-empty">${emptyMsg}</td></tr>`;
  };

  const loadRank = (tab) => {
    document.querySelector('.rank-sub').textContent=['local','orders'].includes(tab)?'保存在这台设备上':'同一 IP 只计最高战绩 · 前 50 名';
    const current=()=>document.querySelector('.rank-tabs .on')?.dataset.rank===tab;
    document.querySelectorAll('.rank-tabs button').forEach((b) =>
      b.classList.toggle('on', b.dataset.rank === tab));
    if (tab === 'local' || tab === 'orders') {
      const list=tab==='orders'?[15,30,60].flatMap(n=>JSON.parse(localStorage.getItem('tgf-order-rank-'+n)||'[]')).sort((a,b)=>b.score-a.score)
        :JSON.parse(localStorage.getItem('tgf-rank')||'[]');
      renderRankRows(list,tab==='orders'?'勾选街坊订单后开摊，完成一局即可上榜。':'本机还没有战绩，去闯一局');
      return;
    }
    renderRankRows([], '加载中……');
    fetch(`${API}/games/tgf/rank?mode=${tab}`).then((r) => r.json())
      .then((d) => current() && renderRankRows(d.top || [], '虚位以待——第一个上榜的会是你吗？'))
      .catch(() => current() && renderRankRows([], '全球榜暂时联系不上'));
  };

  const showRank = () => {
    $('rankModal').showModal();
    loadRank(S?.orders && $('startPanel').hidden ? 'orders' : String(mode));
  };

  /* 街景、库存和摊位。点击区域与整张街景使用同一坐标系，横向滚动不改变落点。 */
  const board=document.querySelector('.market-board');
  const fx=document.querySelector('.world-fx');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const pan=$('pan'), river=$('river');
  const shops=NightMarket.stalls;
  const centers=[.142,.378,.617,.857];
  let place='street', camera=0, vendor=0, item=null, messageTimer;
  const sideTitles={own:'我的小店',ledger:'经营账本',inventory:'库存',warehouse:'码头仓库',bank:'灯河钱庄',service:'街坊巷',community:'街坊巷',casino:'灯河游艺厅'};

  function flash(text) {
    const note=$('receipt');
    clearTimeout(messageTimer);
    // 交易回执跟随摊主，不挡店牌或下方的进货操作。
    (place==='counter'?$('keeper').querySelector('.talk'):board).append(note);
    note.textContent=text;
    note.hidden=false;
    messageTimer=setTimeout(()=>note.hidden=true,2500);
  }
  function log(text,show=true) {
    const row=document.createElement('div');
    row.textContent='第 '+S.day+' 夜 · '+text;
    const book=$('gameLog');
    book.prepend(row);
    if (book.children.length>80) book.lastChild.remove();
    if (show && sideTitles[place]) flash(text);
  }
  function message(text) {
    log(text,false);
    flash(text);
  }

  // 图集按商品编号分段，货柜与摊位使用同一格。
  const atlases=[
    [77,'extra',2,2], [61,'daily',4,4], [45,'boutique',4,4], [36,'rare-art',3,3], [20,'modern',4,4], [0,'',5,4],
  ];
  function picture(g) {
    const [offset,name,cols,rows]=atlases.find(([first])=>g.sprite>=first);
    const n=g.sprite-offset;
    return `<i aria-hidden="true" class="ware ${name}" style="background-position:${n%cols*100/(cols-1)}% ${Math.floor(n/cols)*100/(rows-1)}%"></i>`;
  }
  let block=0;
  function streetView() {
    const path=inLane?'lane':block?'east':'street';
    const image=river.querySelector('img');
    if (board.dataset.view===path) return;
    board.dataset.view=path;
    image.src='../../assets/img/market-'+path+'.webp';
    const fronts=shops.slice(block*4,block*4+4);
    if (!inLane) {
      $('shopfront').innerHTML=fronts.map((s,i)=>
        `<button class="door" data-stall="${block*4+i}" style="left:${centers[i]*100}%"><span>${s.name}</span><em></em></button>`).join('');
      for (const b of $('district').children) b.setAttribute('aria-pressed',String(+b.dataset.block===block));
    }
    const shortNames=inLane?neighborNames.map(n=>n.slice(-2)):fronts.map(s=>s.name.slice(0,2));
    $('mapStops').innerHTML=shortNames.map((name,i)=>`<button data-stop="${i}">${name}</button>`).join('');
    centerOn(0,false);
    if (!reduced.matches) river.animate([{opacity:.55},{opacity:1}],{duration:320});
  }
  function switchStreet(next) {
    if (next===block || place!=='street') return;
    block=next;
    streetView();
    render();
  }
  function centerOn(i,smooth=true) {
    camera=i;
    const left=centers[i]*river.offsetWidth-pan.clientWidth/2;
    pan.scrollTo({left,behavior:smooth && !reduced.matches?'smooth':'instant'});
    const w=river.offsetWidth, view=pan.clientWidth;
    const z=Math.max(1.22,Math.min(2.56,2.62*view/w));
    const dx=pan.scrollLeft+view*.5-w*centers[i];
    const min=pan.scrollLeft+view-w-(1-centers[i])*w*(z-1);
    const max=pan.scrollLeft+centers[i]*w*(z-1);
    river.style.setProperty('--anchor',centers[i]*100+'%');
    river.style.setProperty('--shift',Math.max(min,Math.min(max,dx))+'px');
    river.style.setProperty('--zoom',z);
    updateWalk();
  }
  function updateWalk() {
    const max=pan.scrollWidth-pan.clientWidth;
    $('walk').hidden=!['street','community'].includes(place)||max<3;
    if ($('walk').hidden) return;
    const x=(pan.scrollLeft+pan.clientWidth/2)/river.offsetWidth;
    camera=centers.reduce((best,p,i)=>Math.abs(x-p)<Math.abs(x-centers[best])?i:best,camera);
    $('walkLeft').disabled=pan.scrollLeft<2;
    $('walkRight').disabled=pan.scrollLeft>max-2;
    for (const b of $('mapStops').children) b.classList.toggle('here',+b.dataset.stop===camera);
  }
  new ResizeObserver(()=>{if (!board.hidden) centerOn(place==='counter' && vendor<ALLEY?vendor%4:place==='service'?service:camera,false);}).observe(pan);
  pan.addEventListener('scroll',updateWalk,{passive:true});
  $('walkLeft').onclick=()=>centerOn(Math.max(0,camera-1));
  $('walkRight').onclick=()=>centerOn(Math.min(camera+1,3));

  const neighborNames=['速递驿站','好运票亭','听风茶馆','暖心小铺'];
  const activities=['work','ticket','tea','donate'];
  let service=0, inLane=false;
  const trail=[];
  const pages=board.querySelector('.book-pages');
  const shopsInLane=$('neighbors');
  shopsInLane.innerHTML=neighborNames.map((name,i)=>
    `<button class="door" data-visit="${i}" style="left:${centers[i]*100}%"><span>${name}</span></button>`).join('');

  // 商铺是一排并列的门面。换摊不入栈，进库存、仓库等地点才记住来路。
  function returnLabel() {
    const last=trail.at(-1)?.place;
    return '回'+(last==='counter'?shops[vendor].name:last==='ledger'?'账本':sideTitles[last] || '街上');
  }
  function goBack() {
    if (place==='street' || S.over) return;
    if (place==='own' && moving) return cancelMove();
    const previous=trail.pop();
    visit(previous?.place || 'street',previous);
  }
  function visit(next,previous) {
    if (S.over) return;
    if (next==='black') return shop(ALLEY);
    if (next==='casino' && !horses.length) rollHorses();
    const from=place;
    clearTimeout(greetingTimer);
    if (next==='bank') chooseBank(!S.cash && S.deposit?'out':'in');
    servingHere=false;
    if (next==='own') {
      moving=false;
      sourcing=previous?.sourcing || false;
      lastDeal='';
      if (!previous) sourceItem=from==='counter' && !item.black ? item : null;
    }
    if (next!==from) $('receipt').hidden=$('saleSlip').hidden=true;
    if (next==='street' || next==='counter') trail.length=0;
    else if (!previous && next!==from) {
      trail.push({place:from,camera,scroll:pages.scrollTop,selling,stockRoom:!$('stockRoom').hidden,qty:$('sellQty').value,
        sourcing,buyQty:$('popQty').value,list:$('listOnBuy').checked});
    }
    if (previous && (next==='counter' || next==='own')) {
      $('popQty').value=previous.buyQty;
      $('listOnBuy').checked=previous.list;
    }
    inLane=next==='community' || next==='service' || trail.some(step=>step.place==='community');
    place=next;
    board.dataset.place=place;
    if (place==='counter') dock('displayStand','counter');
    $('backTo').hidden=place==='street';
    $('backTo').querySelector('span').textContent=returnLabel();
    const walking=place==='street'||place==='community';
    const inRoom=!walking && place!=='counter';
    const alley=place==='counter' && vendor===ALLEY;
    board.classList.toggle('in-lane',inLane);
    board.classList.toggle('in-room',inRoom);
    board.classList.toggle('in-alley',alley);
    streetView();
    if (place==='counter' && !alley) centerOn(vendor%4,false);
    else if (walking && previous) centerOn(previous.camera,false);
    $('laneNav').hidden=place!=='community';
    $('neighbors').hidden=!inLane;
    $('shopfront').hidden=inLane;
    $('counter').hidden=place!=='counter';
    $('sideStreet').hidden=!inRoom;
    pan.inert=!walking;
    board.querySelector('.wallet button').inert=inRoom || inLane;
    if (inRoom) {
      if (place==='inventory' || place==='warehouse' && previous?.stockRoom) {
        const selected=from==='counter'?item.id:from==='own' && sourcing?sourceItem?.id:null;
        const id=previous?previous.selling:S.inv[selected]?selected:S.offer?.id;
        showStock(S.inv[id]?id:null);
        if (previous && selling) {
          $('sellQty').value=Math.max(1,Math.min(+previous.qty,+$('sellQty').max));
        }
      }
      else if (place==='warehouse') {
        $('shedsView').hidden=false;
        $('stockRoom').hidden=true;
      }
      if (place==='service') {
        board.dataset.visit=activities[service];
        centerOn(service,false);
        for (const card of $('tab-service').querySelectorAll('.casino-card')) {
          card.hidden=!card.classList.contains('c-'+activities[service]) &&
            !(service===1 && card.matches('.c-scratch,.c-lotto'));
        }
      }
      $('bookTitle').textContent=place==='service'?neighborNames[service]:sideTitles[place];
      for (const p of board.querySelectorAll('.tgf-panel')) p.hidden=p.id!=='tab-'+place;
    }
    updateWalk();
    render();
    if (inRoom) pages.scrollTop=previous?.scroll || 0;
    if (previous && place==='counter') {
      // 保留输入数量，新上限和实际扣款已由 renderDeal 重新计算。
      pose('');
      speak();
      $('stallGoods').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
    welcomeVisitors();
    if (place==='own' && S.site!==null) greetSoon();
    if (walking && from!==place) {
      (inLane?shopsInLane:$('shopfront')).children[camera]?.focus({preventScroll:true});
    } else if (inRoom) $('backTo').focus({preventScroll:true});
  }
  function enterNeighbor(i) {
    service=i;
    visit('service');
  }
  $('backTo').onclick=goBack;
  $('gamesAtHall').addEventListener('click',e=>{
    const b=e.target.closest('button');
    if (!b) return;
    for (const tab of $('gamesAtHall').children) tab.setAttribute('aria-pressed',String(tab===b));
    $('casinoFloor').querySelector('.casino-grid').dataset.game=b.dataset.game;
  });
  // 同一位店主的三张立绘共用锚点，下一张解码完成才换下当前动作。
  let poseRequest=0;
  const portraits=new Map();
  function pose(action) {
    const host=$('keeper').querySelector('.portrait'), revision=++poseRequest;
    if (vendor===ALLEY) return;
    const filename=(block?'hostseast':'hosts')+action;
    if (!portraits.has(filename)) {
      const image=new Image();
      image.src='../../assets/img/market-'+filename+'.webp';
      portraits.set(filename,image.decode().then(()=>image.src));
    }
    portraits.get(filename).then(url=>{
      if (revision!==poseRequest || place!=='counter') return;
      host.style.backgroundImage='url("'+url+'")';
      if (!reduced.matches) host.animate([{opacity:.82,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:190});
    }).catch(()=>portraits.delete(filename));
  }

  const salesLines=[
    '包好啦，趁热送到街坊手里！','包裹扎紧了，雪天路滑，慢慢走。','开机试过了，电也充满了。','给你系了根红绳，讨个好彩头。',
    '衣料都用绵纸隔好了，回去挂着。','垫了软布，瓶瓶罐罐也不怕碰。','新出炉的香味，隔着纸袋都闻得到。','替我给你家的小家伙问好呀。','钱货两清，走好。',
  ];
  const advice=[
    '这一笼刚出锅，夜游的客人都爱买。','山上刚落了雪，滑雪的客人会来补货。','挑数码，记得看看这几夜的行情。','买来送人的多，搭个花灯也好看。',
    '你看针脚，灯下才能看清这层暗纹。','凑近闻闻，后调里有一缕梅香。','来杯热咖啡？我留了靠炭火的位置。','这都是我家橘猫亲自挑过的。','后巷的宝贝不摆到街上卖。',
  ];

  function introduce() {
    board.dataset.shop=vendor;
    $('keeper').querySelector('.portrait').style.backgroundImage='';
    pose('wave');
    const corner=vendor%4;
    board.style.setProperty('--col',(corner%2)*100+'%');
    board.style.setProperty('--row',Math.floor(corner/2)*100+'%');
    $('keeperName').textContent=shops[vendor].owner;
    if (!reduced.matches) {
      $('keeper').animate([{opacity:.4,translate:'-16px 0'},{opacity:1,translate:'0'}],{duration:340});
      $('shopInterior').animate([{filter:'brightness(.64)'},{filter:'brightness(1)'}],{duration:380});
    }
  }

  function speak(line) {
    const el=$('keeperLine');
    const {id,name}=item, need=NightMarket.owing(S,id)-(S.inv[id]?.qty||0);
    if (!line) {
      if (item.black && S.booking?.id===id) line='这件明晚有人收，进货后留到明晚再去库存卖。';
      else if (need>0) line='街坊的单子还差 '+need+' 件'+name+'，我帮你数好了。';
      else if (!S.stock[id]) line=name+'今晚卖完啦，再看看别的？';
      else if (item.rare) line='这批'+name+'只剩 '+S.stock[id]+' 件，先给你留着看。';
      else if (S.news.items.includes(item.sprite)) line=S.news.name+'，今天好多人问起'+name+'。';
      else line=advice[vendor];
    }
    if (el.textContent===line) return;
    el.textContent=line;
    if (!reduced.matches) el.animate([{opacity:.35,translate:'0 4px'},{opacity:1,translate:'0'}],{duration:190});
  }

  function shop(index,id) {
    if (S.over) return;
    vendor=index;
    if (index!==ALLEY) block=Math.floor(index/4);
    const group=S.shelves[index];
    item=group.find(g=>g.id===id) || group.find(g=>NightMarket.owing(S,g.id))
      || group.find(g=>g.id===S.booking?.id && S.stock[g.id])
      || group.find(g=>NightMarket.quote(S,g.id,capNow()).max && S.news.items.includes(g.sprite))
      || group.find(g=>supplyQuote(g.id).limit) || group.find(g=>S.stock[g.id]) || group[0];
    introduce();
    visit('counter');
    choose(item.id,true);
    $('counter').scrollTop=0;
    $('stallGoods').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }

  // 存款只扩大可选数量。必须先由玩家取出差额，进货仍只扣现金。
  function supplyQuote(id) {
    const capacity=capNow(), q=NightMarket.quote(S,id,capacity);
    const budget=Math.floor((S.cash+S.deposit)/q.price);
    q.limit=S.available[id]?Math.max(0,Math.min(capacity-invCount(),S.stock[id],budget)):0;
    return q;
  }
  const shortfall=(q,qty)=>Number.isSafeInteger(qty) && qty>q.max && qty<=q.limit ? qty*q.price-S.cash : 0;
  function resetSelection(g) {
    $('listOnBuy').checked=S.inv[g.id]?.listed ?? (!g.rare && !g.black);
    const q=supplyQuote(g.id);
    $('popQty').value=q.needed>0 ? Math.min(q.needed,q.limit)||1 : 1;
  }
  function choose(id,greeting=false) {
    const g=byId(id);
    resetSelection(g);
    if (place==='own') {
      sourceItem=g;
      lastDeal='';
      return storeView();
    }
    item=g;
    if (servingHere) closeOffer();
    for (const el of $('stallGoods').children) el.setAttribute('aria-pressed',String(el.dataset.good===id));
    renderDeal();
    if (!greeting) pose('');
    speak(greeting && !item.rare && !NightMarket.owing(S,id) ? shops[vendor].line : '');
  }

  function lineOfGoods(g) {
    const mark=!S.stock[g.id]?'售罄':NightMarket.owing(S,g.id)?'订单':S.booking?.id===g.id?'明晚收':g.rare?'珍品':S.news.items.includes(g.sprite)?'热卖':'';
    return `<button class="merch${g.rare?' rare-ware':''}" data-good="${g.id}" aria-pressed="${currentGood()===g}">
      ${mark?'<em>'+mark+'</em>':''}${picture(g)}<span>${g.name}</span><b>¥ ${fmt(S.prices[g.id])}</b>
    </button>`;
  }
  function renderShop() {
    $('shopName').textContent=shops[vendor].name;
    $('shopPrev').hidden=$('shopNext').hidden=vendor===ALLEY;
    $('stallGoods').innerHTML=S.shelves[vendor].map(lineOfGoods).join('');
    renderDeal();
  }
  // 招呼的是自己小店的顾客。柜台、库存和仓库就地应答，不向供货商回售。
  const currentGood=()=>place==='own'?sourceItem:item;
  function retailAction(id) {
    if (NightMarket.pending(S,id)) return '继续议价';
    if (!NightMarket.freeUnits(S,id) || byId(id).black) return '';
    if (S.offer) return '继续议价';
    if (!S.visitsLeft || !S.customers[id]) return '';
    if (!S.inv[id].listed) return S.trading?'上架并接客':'上架并开门';
    if (!S.trading) return '开门接客';
    return place==='counter'?'小店接客':'招呼客人';
  }
  function serve(id) {
    if (S.over || (!S.offer && id && !retailAction(id))) return;
    clearTimeout(greetingTimer);
    clearTimeout(guestTimer);
    if (!S.offer) {
      if (id) S.inv[id].listed=true;
      S.trading=true;
      if (!market.arrive(id)) return;
    }
    $('receipt').hidden=$('saleSlip').hidden=true;
    servingHere=place!=='own';
    render();
    if (servingHere) $(place==='counter'?'counterReply':'stockReply').scrollIntoView({block:'nearest'});
  }

  function counterPlan(q,qty) {
    const {id,black}=currentGood();
    if (S.offer) return ['serve','继续议价'];
    if (!Number.isSafeInteger(qty) || qty<1) return ['',''];
    if (q.needed && qty===q.needed && qty<=q.max) return ['fulfill','进货并交单'];
    const retail=q.held && retailAction(id);
    if (retail) return ['serve',retail];
    if (q.held && black) return ['stock','查看库存'];
    if (invCount()>=capNow() && S.stock[id]) return ['warehouse','去扩仓'];
    if (S.stock[id] && !q.limit && S.cash<q.price && canWork()) return ['work','送货 +'+fmt(rules().wage)];
    if (q.held) return ['stock','查看库存'];
    if (q.needed && q.suggested && q.suggested!==qty) return ['fill','补单 ×'+q.suggested];
    if (!black && $('listOnBuy').checked && q.suggested>1 && q.suggested!==qty) return ['fill','按需 ×'+q.suggested];
    return ['',''];
  }
  $('counterAction').onclick=()=>{
    const q=supplyQuote(currentGood().id), qty=Number($('popQty').value);
    const [action]=counterPlan(q,qty);
    if (action==='fulfill') return doTrade(true);
    if (action==='serve') serve(currentGood().id);
    if (action==='warehouse') visit('warehouse');
    if (action==='work') enterNeighbor(0);
    if (action==='fill') quantity(q.suggested);
  };
  function renderDeal() {
    const {id,black}=currentGood();
    const q=supplyQuote(id);
    const field=$('popQty'), qty=Number(field.value);
    const valid=Number.isSafeInteger(qty) && qty>0 && qty<=q.max;
    const diff=S.prev[id]?Math.round((q.price/S.prev[id]-1)*100):0;
    $('itemName').textContent=byId(id).name;
    $('delta').textContent=diff?(diff>0?'↑':'↓')+Math.abs(diff)+'%':'';
    $('curve').innerHTML=sparkline(id);
    $('itemStock').textContent='余货 '+S.stock[id]+' · 已有 '+q.held;
    $('unitCost').textContent='进价 '+fmt(q.price);
    const gap=shortfall(q,qty);
    $('popOk').disabled=!valid && !gap;
    $('popOk').textContent=gap?'取款 '+fmt(gap):valid ? (qty===q.needed?'只进货 −':'进货 −')+fmt(q.price*qty) : !q.limit?q.reason:'限 1–'+q.limit+' 件';
    field.max=Math.max(1,q.limit);
    $('popLess').disabled=qty<=1;
    $('popMore').disabled=qty>=q.limit;
    $('popMax').disabled=!q.limit;
    const willList=S.inv[id]?.listed ?? $('listOnBuy').checked;
    $('listChoice').hidden=black || (q.held ? !NightMarket.freeUnits(S,id) : !q.limit || q.needed>=qty);
    $('listText').textContent=q.held?'在售':'进货后上架';
    $('listOnBuy').disabled=!!NightMarket.pending(S,id);
    if (q.held) $('listOnBuy').checked=willList;
    const price=market.storePrice(id);
    let note;
    if (black) {
      note=S.booking?.id===id ? '明晚保底收 '+fmt(S.booking.price)+' / 件'
        : '库存回收 '+fmt(q.bid)+(S.day===DAYS?' · 最后一夜':' · 隔夜价浮动');
    } else if (q.needed) {
      note=valid && qty===q.needed?'进货 −'+fmt(qty*q.price)+' · 交货 +'+fmt(S.order.unit*S.order.qty)
        :'订单还差 '+q.needed+' 件 · 交货价 '+fmt(S.order.unit);
    } else {
      const state=!willList?'入库留存':market.protectedStock(id)?'暂停自动卖':!S.trading?'歇业中':!S.visitsLeft?'客人已散':!q.demand?'今夜已备足':'可补 '+q.demand+' 件';
      note='零售 '+fmt(price)+' · 每件 '+signed(price-q.price)+' · '+state;
    }
    $('dealNote').textContent=gap?'货款 '+fmt(q.price*qty)+' · 存款 '+fmt(S.deposit):note;
    const [action,label]=counterPlan(q,qty);
    $('toStock').hidden=action!=='stock';
    $('toStock').textContent='查看库存';
    $('counterAction').hidden=!label || action==='stock';
    $('counterAction').textContent=label;
    const proceed=action==='fulfill' || action==='serve';
    $('counterAction').classList.toggle('primary',proceed);
    $('popOk').classList.toggle('buy-only',proceed);
  }

  $('listOnBuy').onchange=()=>{
    const id=currentGood().id;
    if (S.inv[id]) listGoods(id);
    else renderDeal();
  };
  function doTrade(fulfill=false) {
    if (S.over || servingHere || !(place==='counter' || place==='own' && !$('shopSupply').hidden && !moving)) return;
    const {id,name,black}=currentGood(), qty=Number($('popQty').value);
    const deal=NightMarket.trade(S,id,'buy',qty,capNow(),$('listOnBuy').checked);
    if (!deal) return;
    SND.play('buy');
    if (place==='counter') pose('sold');
    const reserved=NightMarket.owing(S,id);
    const filled=reserved && S.inv[id].qty>=reserved;
    const state=reserved?(filled?'订单已备齐':'已留给订单'):black?'已入库':S.inv[id].listed?(S.trading?'已上架':'已上架，待开门'):'已留存';
    const firstRetail=S.inv[id].listed && S.trading && !reserved && S.units===0 && invCount()===qty;
    if (place==='counter') speak(filled?'货齐了，可以交给街坊啦。':black && S.booking?.id===id?'明晚点街上的求购牌，就能出货。'
      :firstRetail?'可以自己接客，收摊时剩下的街坊会按标价挑货。':salesLines[vendor]);
    $('popQty').value=1;
    const receipt=name+' ×'+qty+' · −'+fmt(-deal.money)+' 金 · '+state;
    if (fulfill && filled) {
      log(receipt,false);
      if (place==='counter') speak('街坊把货取走了，钱已经收齐了。');
      else lastDeal='街坊把货取走了，钱已经收齐了。';
      return deliverOrder();
    }
    if (place==='own') {
      lastDeal=receipt;
      log(receipt,!$('proposal').getClientRects().length);
    } else message(receipt);
    render();
    if (!reduced.matches) $('statCash').animate([{scale:'1.22'},{scale:'1'}],{duration:380});
  }

  let selling=null;
  function showStock(id) {
    selling=id;
    $('sellQty').value=1;
    $('stockRoom').hidden=false;
    $('shedsView').hidden=true;
    $('whBtn').hidden=place==='warehouse';
    $('sheds').hidden=place!=='warehouse';
    $('tab-'+place).append($('stockRoom'));
    renderInventory();
  }
  function readyToDeliver(id) {
    const need=NightMarket.owing(S,id);
    return need && S.inv[id]?.qty>=need;
  }
  function drawSale() {
    const slot=S.inv[selling];
    $('outgoing').hidden=!slot || servingHere;
    for (const b of $('cabinet').querySelectorAll('[data-stock]')) b.setAttribute('aria-pressed',String(b.dataset.stock===selling));
    if (!slot) { selling=null; return; }
    const price=S.bid[selling], reserve=Math.min(slot.qty,NightMarket.owing(S,selling)), held=NightMarket.pending(S,selling);
    const max=NightMarket.freeUnits(S,selling), qty=Number($('sellQty').value);
    const valid=Number.isSafeInteger(qty) && qty>0 && qty<=max;
    const collector=S.collector?.id===selling;
    const tag=collector?'藏家出价':'回收价';
    $('sellName').textContent=byId(selling).name+' · '+tag+' '+fmt(price);
    const profit=qty*price-Math.round(slot.cost*qty/slot.qty);
    const booking=S.booking?.id===selling?'明晚保底收 '+fmt(S.booking.price)+' · ':'';
    $('sellValue').textContent=booking+(reserve?'留单 '+reserve+' 件 · ':'')+(held?'议价 '+held+' 件 · ':'')+
      (valid?'本次'+(profit<0?'亏损 ':'赚 ')+fmt(Math.abs(profit))+' 金':'可回收 '+max+' 件');
    $('sellQty').max=Math.max(1,max);
    $('sellLess').disabled=qty<=1;
    $('sellMore').disabled=qty>=max;
    $('sellMax').disabled=!max;
    $('sellOk').disabled=!valid;
    $('sellOk').textContent=valid?(collector?'售予藏家':'回收')+' +'+fmt(price*qty):'限 1–'+max+' 件';
    $('sellOk').hidden=$('sellQty').parentElement.hidden=!max;
    const label=readyToDeliver(selling)?'交货 +'+fmt(S.order.qty*S.order.unit):retailAction(selling);
    $('stockAction').hidden=!label;
    $('stockAction').textContent=label;
    $('sellOk').classList.toggle('primary',!!collector || !label && profit>=0);
  }
  $('stockAction').onclick=()=>{
    if (readyToDeliver(selling)) deliverOrder();
    else serve(selling);
  };
  function sellNow() {
    if (S.over || servingHere || !['inventory','warehouse'].includes(place)) return;
    const deal=NightMarket.trade(S,selling,'sell',Number($('sellQty').value),capNow());
    if (!deal) return;
    SND.play('sell');
    message('售出 '+byId(selling).name+' ×'+deal.units+' · +'+fmt(deal.money)+' 金 · 毛利 '+signed(deal.profit));
    if (!S.inv[selling]) selling=null;
    $('sellQty').value=1;
    render();
    welcomeVisitors();
  }
  $('sellQty').oninput=drawSale;
  $('sellQty').onkeydown=e=>{ if(e.key==='Enter') sellNow(); };
  $('sellOk').onclick=sellNow;
  $('sellLess').onclick=()=>{ $('sellQty').stepDown(); drawSale(); };
  $('sellMore').onclick=()=>{ $('sellQty').stepUp(); drawSale(); };
  $('sellMax').onclick=()=>{ $('sellQty').value=$('sellQty').max; drawSale(); };
  $('stockAtDock').onclick=()=>showStock(null);
  $('sheds').onclick=()=>{
    if (servingHere) closeOffer();
    $('shedsView').hidden=false;
    $('stockRoom').hidden=true;
    renderWh();
  };

  function cast(role) {
    document.body.dataset.role=role==='heroine'?'heroine':'hero';
    for (const button of $('casting').children) button.setAttribute('aria-pressed',String(button.dataset.role===document.body.dataset.role));
  }
  cast(localStorage.getItem('tgf-role'));
  $('casting').onclick=e=>{
    const button=e.target.closest('[data-role]');
    if (!button) return;
    cast(button.dataset.role);
    localStorage.setItem('tgf-role',button.dataset.role);
    if (autoName) $('playerName').value=randomName();
    const actor=$('startPanel').querySelector('.actor');
    if (!reduced.matches) actor.animate([{opacity:.6,translate:'12px 0'},{opacity:1,translate:'0'}],{duration:320});
  };

  // 店内议价由玩家决定，报价只对眼前这一单有效，离店不擅自接受报价。
  const sites=NightMarket.sites;
  let moving=false, greetingTimer, lastDeal='', sourcing=false, sourceItem=null, servingHere=false;
  $('siteChoices').innerHTML=sites.map((site,i)=>`<button data-site="${i}"><span><strong>${site.name}</strong>${site.line}</span></button>`).join('');
  $('supplier').innerHTML=shops.slice(0,ALLEY).map((v,i)=>`<option value="${i}">${v.name}</option>`).join('');

  // 复用进货柜台，切换货源不换场景、不重新随机报价。后巷仍需亲自前往。
  function suggestedGood() {
    const goods=S.shelves.slice(0,ALLEY).flat().filter(g=>!g.rare && S.customers[g.id] && supplyQuote(g.id).limit);
    return goods.find(g=>NightMarket.quote(S,g.id,capNow()).needed)
      || goods.find(g=>S.news.items.includes(g.sprite)) || goods[0] || S.shelves[0][0];
  }
  function selectSource(index) {
    const shelf=S.shelves[index];
    const canBuy=g=>supplyQuote(g.id).limit;
    const g=shelf.find(g=>NightMarket.quote(S,g.id,capNow()).needed)
      || shelf.find(g=>canBuy(g) && S.news.items.includes(g.sprite))
      || shelf.find(canBuy) || shelf[0];
    choose(g.id);
  }
  $('supplier').onchange=e=>selectSource(+e.target.value);
  $('prevSource').onclick=()=>selectSource((sourceItem.stall+ALLEY-1)%ALLEY);
  $('nextSource').onclick=()=>selectSource((sourceItem.stall+1)%ALLEY);
  $('restock').onclick=()=>{
    clearTimeout(greetingTimer);
    lastDeal='';
    sourcing=!sourcing;
    storeView();
  };
  $('shopOrder').onclick=()=>{
    clearTimeout(greetingTimer);
    if (!S.order || S.order.filled) return;
    if (readyToDeliver(S.order.id)) return deliverOrder();
    sourcing=true;
    choose(S.order.id);
  };
  $('emptyStock').onclick=()=>{
    if (trail.at(-1)?.place==='counter') return goBack();
    const g=suggestedGood();
    shop(g.stall,g.id);
  };
  $('finishShop').onclick=nextDay;

  function dock(element,parent) {
    if ($(element).parentNode!==$(parent)) $(parent).append($(element));
  }
  // 同一笔报价和同一组操作只挂在玩家正在用的柜台上。
  function drawGuest() {
    const o=S.offer;
    const counter=servingHere && !!o && place==='counter';
    const stock=servingHere && !!o && (place==='inventory' || place==='warehouse');
    $('counterReply').hidden=!counter;
    $('stockReply').hidden=!stock;
    $('tradeDesk').hidden=counter;
    dock('guestPanel',counter?'counterReply':stock?'stockReply':'shopDialogue');
    $('later').hidden=!servingHere;
    $('bargain').hidden=$('visitor').hidden=$('offerValue').hidden=!o;
    if (!o) return;
    $('speaker').textContent=(servingHere?'小店 · ':'')+NightMarket.visitors[o.buyer];
    $('visitor').style.backgroundPosition=(o.buyer%2*100)+'% '+(Math.floor(o.buyer/2)*100)+'%';
    const line=o.final?'最多给这么多。':o.price<o.tag?'便宜些行吗？':o.price>o.tag?'急用，加点钱。':'按标价来。';
    const slot=S.inv[o.id], profit=o.units*o.price-Math.round(o.units*slot.cost/slot.qty);
    $('proposal').textContent=line+byId(o.id).name+' ×'+o.units+'，每件 '+fmt(o.price)+' 金。';
    $('offerValue').textContent='标价 '+fmt(o.tag)+' / 件 · 本单毛利 '+signed(profit);
    const ask=$('bargain').querySelector('[data-reply=bargain]');
    ask.hidden=o.final;
    ask.textContent='还到 '+fmt(Math.ceil(o.price*1.1))+'/件';
    ask.title='加价 10%，对方同意就成交，也可能还价或离开';
    $('bargain').querySelector('[data-reply=accept]').textContent='成交 +'+fmt(o.units*o.price);
  }
  function closeOffer() {
    const inline=servingHere;
    servingHere=false;
    render();
    if (inline) {
      const anchor=place==='counter'?'tradeDesk':selling?'outgoing':'cabinet';
      $(anchor).scrollIntoView({block:'nearest'});
    }
  }
  $('later').onclick=closeOffer;

  function storeView() {
    $('sites').hidden=!moving;
    $('myStore').hidden=moving;
    const site=sites[S.site];
    board.dataset.shopfront=moving?'plan':!site?'stall':S.site?'peak':'pier';
    $('bookTitle').textContent=moving?'小店选址':site?site.name+' · 小店':'我的街边摊';
    if (moving) return;
    const o=S.offer, opened=S.trading;
    const ids=Object.keys(S.inv).filter(id=>!byId(id).black);
    const ready=ids.some(id=>S.inv[id].listed && S.customers[id] && NightMarket.freeUnits(S,id));
    if (o) sourcing=false;
    else if (!ids.length) sourcing=true;
    const buying=sourcing;
    $('myStore').classList.toggle('buying',buying);
    $('patrons').textContent=(opened?'营业中':'歇业中')+' · 余客 '+(S.visitsLeft+Number(!!o));
    $('relocate').hidden=$('openShop').hidden=$('finishShop').hidden=!!o;
    $('relocate').textContent=site?'迁店':'选店铺';
    $('openShop').textContent=opened?'歇业':'开门';
    $('finishShop').textContent=S.day===DAYS?'本局结算':'收摊过夜';
    $('stockDesk').hidden=!!o;
    $('storeShelf').hidden=buying;
    $('shopSupply').hidden=$('supplyNav').hidden=!buying;
    $('restock').hidden=!ids.length;
    $('restock').textContent=buying?'货架 '+ids.length:'进货';
    $('greet').hidden=!ready || !S.visitsLeft;
    $('greet').textContent=buying && opened?'接客':opened?'招呼客人':'开门接客';
    const order=S.order;
    $('shopOrder').hidden=!order || order.filled;
    if (order && !order.filled) {
      $('shopOrder').innerHTML=readyToDeliver(order.id)?'交货<span> +'+fmt(order.qty*order.unit)+'</span>':'备订单';
    }
    if (buying) {
      dock('displayStand','shopSupply');
      if (!sourceItem) {
        sourceItem=suggestedGood();
        resetSelection(sourceItem);
      }
      $('supplier').value=sourceItem.stall;
      $('stallGoods').innerHTML=S.shelves[sourceItem.stall].map(lineOfGoods).join('');
      renderDeal();
      // 同一批货只显示一个接客入口。
      if (retailAction(sourceItem.id)) $('greet').hidden=true;
    } else {
      $('stockDisplay').innerHTML=ids.map(id=>{
        const g=byId(id), slot=S.inv[id], units=NightMarket.freeUnits(S,id)+NightMarket.pending(S,id);
        const toggle=!units?'留单':slot.listed?'下架':'上架';
        const action=retailAction(id);
        return `<div class="rack-item${slot.listed?'':' kept'}">
          <button class="merch" data-display="${id}" aria-pressed="${o?.id===id}" aria-label="${g.name} ${action || '暂无顾客'}" ${o||!action?'disabled':''}>
            ${picture(g)}<em>×${units||slot.qty}</em><span>${g.name}</span><b>¥ ${fmt(market.storePrice(id))}</b></button>
          ${o?'':`<button data-list="${id}" aria-label="${toggle}${g.name}" ${!units?'disabled':''}>${toggle}</button>`}
        </div>`;
      }).join('');
      const current=$('stockDisplay').querySelector('[aria-pressed=true]');
      if (current) {
        const rack=$('stockDisplay');
        rack.scrollLeft+=current.getBoundingClientRect().left-rack.getBoundingClientRect().left+(current.offsetWidth-rack.clientWidth)/2;
      }
    }
    if (o) return;
    $('speaker').textContent=playerName;
    $('proposal').textContent=lastDeal || (buying
      ? !ids.length?'货架空着，选一家供货商进点货吧。':'挑好货就能直接上架，也可以留在库存里。'
      :!opened?'已暂停营业，开门就能接客。'
      :!S.visitsLeft?'客人都回家了，可以收摊了。'
      :!ready?'看看留存的货，或者再进些别的。'
      :'点货物招呼客人，点上架或下架就能调整摆货。');
  }

  function greetSoon(delay=2000) {
    clearTimeout(greetingTimer);
    if (place!=='own' || !S.trading || S.offer || moving || sourcing) return;
    greetingTimer=setTimeout(()=>{
      if (place!=='own' || S.over || moving || sourcing || S.offer) return;
      if (document.hidden || document.querySelector('dialog[open]')) return greetSoon(1200);
      if (market.arrive()) render();
    },delay);
  }
  function chooseSite(index) {
    if (S.offer || !moving || !sites[index]) return;
    S.site=index;
    S.trading=true;
    cancelMove();
    message('在'+sites[index].name+'开张了，街坊喜欢的货能多卖 8%。');
  }
  function cancelMove() {
    moving=false;
    $('backTo').querySelector('span').textContent=returnLabel();
    render();
    if (S.site!==null) greetSoon();
  }
  $('cancelSite').onclick=cancelMove;
  function reply(action) {
    const sale=market.respond(action);
    if (!sale) return;
    if (sale.final) return drawGuest();
    if (sale.left) lastDeal=action==='decline'?'这笔没谈成，货先留下。':'客人摇摇头走了，货还在。';
    else {
      SND.play('sell');
      recordSale(sale);
      lastDeal=NightMarket.visitors[sale.buyer]+' 买走 '+byId(sale.id).name+' ×'+sale.units+'，到账 '+fmt(sale.money)+' 金。';
    }
    if (place==='own' && sourceItem?.id===sale.id && !S.inv[sale.id]) resetSelection(sourceItem);
    closeOffer();
    if (place==='own') {
      if (!$('proposal').getClientRects().length) flash(lastDeal);
      greetSoon(3100);
    } else {
      flash(lastDeal);
      welcomeVisitors();
    }
  }
  $('relocate').onclick=()=>{
    clearTimeout(greetingTimer);
    moving=true;
    $('backTo').querySelector('span').textContent='回小店';
    storeView();
  };
  $('openShop').onclick=()=>{
    if (S.offer) return;
    S.trading=!S.trading;
    lastDeal='';
    render();
    greetSoon(420);
  };
  $('greet').onclick=()=>serve();

  let guestTimer, slipTimer;
  function recordSale(sale) {
    const {id,buyer,units,money,profit}=sale;
    log(NightMarket.visitors[buyer]+' 买走 '+byId(id).name+' ×'+units+' · +'+fmt(money)+' 金，毛利 '+fmt(profit)+' 金',false);
  }
  // 买卖过程中不打断输入。逛街、看货柜时展示来客，收摊会结算其他客单。
  function welcomeVisitors() {
    clearTimeout(guestTimer);
    if (!S || S.over || !S.trading || S.offer || selling && place==='inventory' || !['street','inventory','community'].includes(place) || !S.visitsLeft ||
      !Object.keys(S.inv).some(market.canAutoSell)) return;
    guestTimer=setTimeout(()=>{
      if (document.hidden || document.querySelector('dialog[open],[popover][data-open="true"]')) return welcomeVisitors();
      const sale=market.purchase();
      if (!sale) return;
      recordSale(sale);
      const {id,buyer,units,money}=sale, slip=$('saleSlip');
      slip.querySelector('i').style.backgroundPosition=(buyer%2*100)+'% '+(Math.floor(buyer/2)*100)+'%';
      slip.querySelector('span').textContent=NightMarket.visitors[buyer]+' 买走 '+byId(id).name+' ×'+units;
      slip.querySelector('b').textContent='+'+fmt(money)+' 金';
      slip.hidden=false;
      clearTimeout(slipTimer);
      slipTimer=setTimeout(()=>slip.hidden=true,3350);
      SND.play('sell');
      render();
      welcomeVisitors();
    },5400+Math.random()*2100);
  }

  function listGoods(id) {
    const slot=S.inv[id], g=byId(id);
    if (!slot || g.black || S.over || NightMarket.pending(S,id)) return;
    slot.listed=!slot.listed;
    if (place==='own') {clearTimeout(greetingTimer);lastDeal='';}
    const reserve=NightMarket.owing(S,id);
    message(g.name+(slot.listed?' 开放零售'+(reserve?'，为订单留 '+reserve+' 件':''):' 已留存，顾客无法购买'));
    render();
    welcomeVisitors();
  }

  function renderInventory() {
    const stock=Object.entries(S.inv);
    const cols=innerWidth<=570?3:innerWidth<=840?4:5;
    const size=Math.max(2,Math.ceil(stock.length/cols))*cols;
    $('capacityNote').textContent=WH[S.wh].name+' · '+invCount()+' / '+capNow()+' 件';
    $('sellingNote').textContent=stock.length ? (S.offer?'客人正在等你回复，议价中的货物已留好。':!S.trading?'小店已歇业，开门才能零售。':S.visitsLeft?'余客 '+S.visitsLeft+' 位 · 自动零售不亏本，点货物可议价或回收。':'客人已散，可留到明晚或按回收价变现。') : '货柜空着。进货后普通商品自动上架，珍品留存。';
    const focus=document.activeElement?.closest('#cabinet button')?.dataset;
    $('emptyStock').hidden=!!stock.length;
    $('cabinet').style.setProperty('--cols',cols);
    $('cabinet').innerHTML=Array.from({length:size},(_,i)=>{
      if (!stock[i]) return '<div class="vacant" aria-hidden="true"></div>';
      const [id,slot]=stock[i], g=byId(id);
      const reserved=NightMarket.owing(S,id);
      const tag=NightMarket.pending(S,id)?'议价':reserved?'留单 '+Math.min(reserved,slot.qty):S.collector===g?'高价收':slot.listed && market.protectedStock(id)?'保本停售':S.booking?.id===id?'明晚收':g.rare?'珍品':'';
      return `<div class="cubicle"><button data-stock="${id}">
        ${picture(g)}<em>×${slot.qty}</em>
        <strong>${g.name}</strong>
        <small>本 ${fmt(slot.cost/slot.qty)} · 收 ${fmt(S.bid[id])}</small>
        ${tag?'<span>'+tag+'</span>':''}</button>
        ${g.black?'<small>'+(S.booking?.id===id?'约收 '+fmt(S.booking.price):'仅库存出货')+'</small>':`<button data-list="${id}" aria-label="${g.name} 开放零售" aria-pressed="${slot.listed}" ${NightMarket.pending(S,id)?'disabled':''}>${(slot.listed?'在售 ':'上架 ')+fmt(market.storePrice(id))}</button>`}</div>`;
    }).join('');
    drawSale();
    if (focus) ($('cabinet').querySelector(focus.stock?'[data-stock='+focus.stock+']':'[data-list='+focus.list+']')||$('whBtn')).focus({preventScroll:true});
  }
  window.addEventListener('resize',()=>{if (S && !S.over && (place==='inventory' || (place==='warehouse' && $('shedsView').hidden))) renderInventory();});


  function render() {
    if (S.over) return;
    $('statDay').textContent=S.day;
    $('statCash').textContent=fmt(S.cash);
    $('statDeposit').textContent=fmt(S.deposit);
    $('statDebt').textContent=fmt(S.debt);
    $('statWorth').textContent=fmt(netWorth());
    $('statHealth').textContent=S.health+' / 100';
    $('statCap').textContent=invCount()+'/'+capNow();
    const bill=NightMarket.expenses(S);
    $('stockWorth').textContent=fmt(NightMarket.stockValue(S));
    $('closePreview').textContent='今夜售出 '+(S.units-S.openUnits)+' 件 · 毛利 '+signed(S.profit-S.openProfit)
      +'。收摊预估 '+(billText(bill) || '无额外费用');
    $('noticeBar').hidden=false;
    $('noticeBar').textContent=notice();
    $('cashHelp').hidden=S.cash>=rules().wage || !S.deposit && !canWork();
    $('cashHelp').textContent=S.deposit?'去取款':'去送货 +'+fmt(rules().wage);
    $('repayBtn').disabled=!S.debt;
    const points=restPoints();
    $('healBtn').disabled=!points;
    $('healBtn').textContent=points?'恢复 '+points+' 点 −'+fmt(points*rules().rest):S.health===100?'体力充足':'需 '+rules().rest+' 金/点';
    const news=S.news;
    const feature=S.collector || (S.rare && S.stock[S.rare.id] ? S.rare : null);
    $('bulletin').innerHTML=S.offer
      ? '<b>继续议价</b><span>'+byId(S.offer.id).name+' ×'+S.offer.units+' ›</span>'
      : feature
      ? '<b>'+(S.collector?'藏家求购':'珍品到货')+'</b><span>'+feature.name+(S.collector?' '+fmt(S.bid[feature.id]):' ×'+S.stock[feature.id])+' ›</span>'
      : '<b>'+news.name+'</b><span>'+news.line+' ›</span>';
    for (const btn of $('shopfront').children) {
      const n=+btn.dataset.stall;
      const order=S.order && !S.order.filled && byId(S.order.id).stall===n;
      const rare=S.rare?.stall===n && S.stock[S.rare.id]>0;
      btn.querySelector('em').textContent=[order?'订单':'',rare?'珍品':n===news.stall?'热卖':''].filter(Boolean).join(' · ');
      btn.classList.toggle('treasure',rare);
    }
    renderOrder();
    drawGuest();
    if (place==='counter') renderShop();
    $('cashHere').textContent=fmt(S.cash);
    if (place==='inventory') renderInventory();
    if (place==='warehouse') $('shedsView').hidden ? renderInventory() : renderWh();
    if (place==='own') storeView();
    if (place==='bank') renderBank();
    const remaining=S.visitsLeft+Number(!!S.offer);
    const closeNote=S.offer?'按标价卖':S.trading?(remaining?'余客 '+remaining+' 位':'客已散'):'已歇业';
    $('nextDayBtn').innerHTML='<span>'+(S.day===DAYS?'本局结算':'收摊过夜')+'</span><small>'+closeNote+'</small>';
    $('nextDayBtn').title=(S.trading?'剩余客人按标价选购。':'已歇业。')+(S.day===DAYS?'结算本局':'收摊进入下一夜');
    $('workBtn').disabled=!canWork();
    $('workBtn').textContent=S.workDay===S.day?'已送达':!canWork()?'体力不足':'去送货';
    $('wage').textContent='+'+fmt(rules().wage);
    $('teaPrice').textContent=fmt(rules().tea)+'/次';
    $('scratchBtn').disabled=S.scratchDay===S.day;
    $('teaBtn').disabled=S.teaDay===S.day||S.day===DAYS;
    $('lottoBuy').disabled=S.day===DAYS;
    $('donateBtn').disabled=S.day===DAYS || NightMarket.bonusGuests(S)>=3;
    $('charityRule').textContent='每累计 '+fmt(rules().charity)+' 善心，次夜起每晚多来 1 位街坊，最多 3 位。';
    $('karmaVal').textContent=fmt(S.karma)+' · 额外客流 +'+NightMarket.bonusGuests(S);
    // 赌场：战绩 + 路子
    const pl = S.casinoPL;
    $('casinoPL').innerHTML = pl === 0 ? '<em class="dim">未开张</em>'
      : `<b class="${pl > 0 ? 'up' : 'down'}">${pl > 0 ? '+' : ''}${fmt(pl)}</b>`;
    $('raceLast').textContent = S.raceLast || '—';
    $('diceHist').innerHTML = S.diceHist.length
      ? S.diceHist.map((v) => `<i class="bead ${v === '大' ? 'b-big' : 'b-small'}">${v}</i>`).join('')
      : '<span class="dim">暂无记录</span>';
    $('numHist').innerHTML = S.numHist.length
      ? S.numHist.map((v) => `<i class="bead">${v}</i>`).join('')
      : '<span class="dim">暂无记录</span>';

    // 社区
    $('teaNote').textContent = S.tip ? byId(S.tip.id).name+(S.tip.dir>0?' · 需求升温':' · 大量到货') : S.day===DAYS?'今夜收摊':'未买';

    $('nextDayBtn').disabled = S.over;
  };

  /* 柜台内直接选货、定量和成交。返回街上不会刷新价格。 */
  board.addEventListener('click',e=>{
    if (!S || S.over || !board.contains(e.target)) return;
    const b=e.target.closest('button');
    if (!b) {
      // 只有进货商铺的场景底图可点空白回街。店内交谈、整理和输入时都不会触发导航。
      if (place==='counter' && !servingHere && (e.target===board || e.target===$('counter'))) goBack();
      return;
    }
    const {place:next,stall,good,stock}=b.dataset;
    if (next) visit(next);
    else if (b.dataset.block!=null) switchStreet(+b.dataset.block);
    else if (b.dataset.visit!=null) enterNeighbor(+b.dataset.visit);
    else if (b.dataset.stop!=null) {
      const i=+b.dataset.stop;
      if (inLane) enterNeighbor(i);
      else shop(block*4+i);
    }
    else if (b.dataset.list) listGoods(b.dataset.list);
    else if (stall!=null) shop(+stall);
    else if (good && (good!==currentGood().id || servingHere)) choose(good);
    else if (stock) {
      if (servingHere) closeOffer();
      selling=selling===stock?null:stock;
      $('sellQty').value=1;
      drawSale();
      if (selling) $('outgoing').scrollIntoView({block:'nearest'});
      welcomeVisitors();
    }
    else if (b.dataset.site!=null) chooseSite(+b.dataset.site);
    else if (b.dataset.reply) reply(b.dataset.reply);
    else if (b.dataset.display && !S.offer) serve(b.dataset.display);
  });
  document.addEventListener('keydown',e=>{
    if (!S || S.over || document.querySelector('dialog[open],[popover][data-open="true"]')) return;
    if (e.key==='Escape' && !e.repeat && !document.fullscreenElement) return servingHere?closeOffer():goBack();
    if (e.target.matches('input,textarea,select')) return;
    const dir=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
    if (dir && place==='counter' && vendor<ALLEY) shop((vendor+ALLEY+dir)%ALLEY);
    else if (dir && (place==='street'||place==='community')) {
      e.preventDefault();
      const i=(camera+4+dir)%4;
      centerOn(i);
      (inLane?shopsInLane:$('shopfront')).children[i].focus({preventScroll:true});
    }
  });
  $('bulletin').onclick=()=>{
    if (S.offer) return visit('own');
    const g=S.collector || (S.rare && S.stock[S.rare.id] ? S.rare : null);
    if (S.collector) {
      visit('inventory');
      showStock(g.id);
      $('sellQty').value=$('sellQty').max;
      drawSale();
      welcomeVisitors();
    } else if (g) shop(g.stall,g.id);
    else shop(S.news.stall);
  };
  $('shopPrev').onclick=()=>shop((vendor+ALLEY-1)%ALLEY);
  $('shopNext').onclick=()=>shop((vendor+1)%ALLEY);
  $('popQty').oninput=renderDeal;
  $('popQty').onkeydown=e=>{if(e.key==='Enter') doTrade();};
  function quantity(amount) {
    $('popQty').value=Math.max(1,Math.min(Math.floor(amount),Number($('popQty').max)));
    renderDeal();
  }
  $('popMore').onclick=()=>quantity(Number($('popQty').value)+1);
  $('popLess').onclick=()=>quantity(Number($('popQty').value)-1);
  $('popMax').onclick=()=>quantity(Number($('popQty').max));
  $('popOk').onclick=()=>{
    if (S.over || servingHere) return;
    const gap=shortfall(supplyQuote(currentGood().id),Number($('popQty').value));
    if (!gap) return doTrade();
    if (NightMarket.transfer(S,'out',gap)) {
      message('取出 '+fmt(gap)+' 金 · 现金 '+fmt(S.cash));
      render();
    }
  };

  $('nextDayBtn').addEventListener('click', nextDay);
  $('bankBtn').onclick=()=>visit('bank');
  $('repayBtn').onclick=()=>{ visit('bank'); chooseBank('repay'); };
  $('bankActions').onclick=e=>{
    const action=e.target.closest('button')?.dataset.bank;
    if (action && action!==business) chooseBank(action);
  };
  $('bankAmount').oninput=renderBank;
  $('bankHalf').onclick=()=>chooseBank(business,Math.floor(bankLimit()/2));
  $('bankMax').onclick=()=>chooseBank(business,bankLimit());
  $('bankConfirm').onclick=bank;
  $('cashHelp').onclick=()=>{
    if (S.deposit) { visit('bank'); chooseBank('out'); }
    else enterNeighbor(0);
  };
  $('healBtn').addEventListener('click', heal);
  $('whList').addEventListener('click',e=>{
    const i=e.target.closest('[data-wh]')?.dataset.wh;
    if (i!=null) switchWh(Number(i));
  });
  $('rankBtn').addEventListener('click', showRank);

  $('raceGo').addEventListener('click', raceBet);
  $('diceBig').addEventListener('click', () => diceBet(true));
  $('diceSmall').addEventListener('click', () => diceBet(false));
  $('numGo').addEventListener('click', numBet);
  $('scratchBtn').addEventListener('click', scratch);
  $('lottoBuy').addEventListener('click', buyLottery);
  $('teaBtn').addEventListener('click', buyTip);
  $('workBtn').addEventListener('click', work);
  $('donateBtn').addEventListener('click', donate);
  document.querySelectorAll('dialog .tgf-close').forEach((b) =>
    b.addEventListener('click', () => b.closest('dialog').close()));

  /* ---------- 开局流程：窗口内开始面板 ---------- */
  const win = document.querySelector('.tgf-window');

  const showStart = () => {
    $('endModal').hidden = true;
    win.classList.remove('settled');
    win.classList.add('pre');
    $('startPanel').hidden = false;
  };

  const start = () => {
    playerName = ($('playerName').value.trim() || randomName()).slice(0, 12);
    localStorage.setItem('tgf-name', playerName);
    $('barName').querySelector('span').textContent = playerName;
    win.classList.remove('pre');
    $('startPanel').hidden = true;
    SND.bgm();   // 进城，起乐
    newGame();

  };

  document.querySelectorAll('.mode-card').forEach((c) =>
    c.addEventListener('click', () => {
      document.querySelectorAll('.mode-card').forEach((x) => x.classList.remove('on'));
      c.classList.add('on');
      mode = Number(c.dataset.mode);
      $('openingCash').textContent=fmt(MODES[mode].cash);
      $('openingDebt').textContent=fmt(MODES[mode].debt);
      for (const item of document.querySelectorAll('.mode-card')) item.setAttribute('aria-pressed', String(item === c));
    }));

  $('startBtn').addEventListener('click', start);
  $('playerName').addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
  $('playerName').addEventListener('input',()=>{ autoName=false; });
  $('randomName').addEventListener('click',()=>{
    autoName=true;
    $('playerName').value=randomName();
    if (!reduced.matches) $('randomName').animate([{rotate:'-18deg'},{rotate:'24deg'},{rotate:'0deg'}],{duration:285});
  });
  $('restartBtn').addEventListener('click', showStart);

  document.querySelectorAll('.rank-tabs button').forEach((b) =>
    b.addEventListener('click', () => loadRank(b.dataset.rank)));

  /* 声音总台：设置里分别调节音效和音乐 */
  const renderSndBtn = () => {
    $('sndBtn').setAttribute('aria-pressed',String(!SND.muted()));
  };
  $('sndBtn').addEventListener('click', () => { SND.setMuted(!SND.muted()); renderSndBtn(); if (!SND.muted()) SND.play('win'); });
  $('volSfx').value = Math.round(SND.vSfx() * 100);
  $('volBgm').value = Math.round(SND.vBgm() * 100);
  $('volSfx').addEventListener('input', () => { if (SND.muted()) { SND.setMuted(false); renderSndBtn(); } SND.setSfx($('volSfx').value / 100); });
  $('volSfx').addEventListener('change', () => SND.play('buy'));
  $('volBgm').addEventListener('input', () => { if (SND.muted()) { SND.setMuted(false); renderSndBtn(); } SND.setBgm($('volBgm').value / 100); });
  renderSndBtn();

  $('playerName').value = playerName || randomName();
  showStart();

  // 排行榜附带的游玩统计（静默失败）
  fetch(API + '/games/tgf/play').then((r) => r.json()).then((d) => {
    if (typeof d.plays !== 'number' || typeof d.players !== 'number') return;
    $('startStats').textContent = `夜市已开张 ${d.plays.toLocaleString('zh-CN')} 次 · ${d.players.toLocaleString('zh-CN')} 位玩家来过`;
    $('startStats').hidden = false;
  }).catch(() => {});
})();
