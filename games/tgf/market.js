/* 灯河夜市。夜次只推进经营，不读取设备日历。rng 可替换为固定序列做回放测试。 */
const NightMarket = (() => {
  const stalls = [
    {name:'阿福小食', owner:'福叔', line:'蒸笼刚揭盖，尝尝热乎的。'},
    {name:'山野装备', owner:'小满', line:'去山里还是逛城里？都给你备好了。'},
    {name:'电波商店', owner:'阿舟', line:'新到的机子，随便试。'},
    {name:'花间手作', owner:'阿棠', line:'小东西都能包成礼物。'},
    {name:'云裳衣铺', owner:'如意', line:'来看看这批新绣的花样。'},
    {name:'玉兰香坊', owner:'玉兰', line:'试试新调的梅花香。'},
    {name:'香雪烘焙', owner:'老麦', line:'咖啡配刚出炉的蛋挞，正好。'},
    {name:'暖爪小屋', owner:'阿梨', line:'带件礼物给家里的小家伙吧。'},
    {name:'后巷珍藏', owner:'老周', line:'有件宝贝明晚有藏家来收，看看价签。'},
  ];

  // 图集编号、商品、常态价格、常态进货量。全部币值为游戏内定价。
  const spec = [
    [
      [0,'山楂糖葫芦',12,86], [1,'蜜烤红薯',9,92], [2,'蟹粉小笼',26,58], [3,'桂花汤圆',18,70],
      [4,'现煮烤奶',21,62], [20,'开心果可颂',32,48], [21,'冰抹茶拿铁',24,56], [22,'章鱼小丸子',16,80],
    ], [
      [5,'羊毛围巾',118,24], [6,'触屏手套',48,45], [7,'变色雪镜',429,11], [8,'钛保温杯',189,20],
      [9,'花样冰鞋',680,8], [23,'露营氛围灯',89,30], [24,'轻量徒步包',299,16], [25,'防水徒步靴',359,15],
    ], [
      [10,'空间音频耳机',699,9], [11,'磁吸充电宝',129,24], [12,'AI 拍摄眼镜',2199,5], [13,'运动手表',1199,7],
      [14,'复古掌机',458,12], [26,'AI 陪伴机器人',559,10], [27,'掌上航拍机',2799,4], [28,'即时成像相机',849,8],
    ], [
      [15,'珐琅冰箱贴',39,46], [16,'招财猫摆件',88,24], [17,'花笺手账',49,38], [18,'非遗花灯',159,17],
      [19,'雪景水晶球',129,22], [29,'设计师盲盒',69,29], [30,'水豚毛绒挂件',59,32], [31,'鲸鱼立牌',36,52],
    ], [
      [45,'梅花绣旗袍',580,10], [46,'织锦口金包',198,20], [47,'薄款黑丝袜',39,45], [48,'牡丹绣花鞋',218,17],
      [49,'暖绒披肩',285,14], [50,'真丝方巾',119,25], [51,'羊绒贝雷帽',89,28], [52,'手工长靴',449,11],
    ], [
      [53,'白梅香水',329,13], [54,'胭脂口红',128,22], [55,'山茶护手霜',29,48], [56,'桃花腮红',69,30],
      [57,'流光眼影盘',158,20], [58,'珍珠面霜',239,16], [59,'鎏金花镜',108,25], [60,'琥珀精华露',419,12],
    ], [
      [61,'榛果咖啡',26,60], [62,'草莓奶油蛋糕',39,43], [63,'炭烧蛋挞',8,98], [64,'缤纷马卡龙',42,38],
      [65,'洛神花果汽水',18,65], [66,'生巧礼盒',116,26], [67,'云南咖啡豆',89,32], [68,'手摇磨豆机',265,18],
    ], [
      [69,'铃铛项圈',28,50], [70,'爪印瓷碗',39,40], [71,'发声小黄鸭',15,72], [72,'鲜鱼猫罐头',12,82],
      [73,'太空猫包',168,21], [74,'云朵猫窝',99,26], [75,'智能喂食器',389,13], [76,'实木猫爬架',529,9],
    ], [
      [32,'珐琅怀表',235,5], [33,'窑变青瓷',980,4], [34,'限量机械犬',3800,3], [35,'初版随身听',120,6],
    ],
  ];
  const alley=spec.length-1;
  const sites=[
    {name:'花桥渡口', favorites:[0,3,4,5], line:'游客爱买小食、手作、服饰和香粉'},
    {name:'雪岭山门', favorites:[1,2,6,7], line:'山客偏爱装备、数码、烘焙和宠物用品'},
  ];
  const visitors=['游客陈叔','林掌柜','摄影师小方','街坊周姨'];
  const groups = spec.map((list, stall) => list.map(([sprite,name,base,lot]) =>
    ({id:'w'+sprite, sprite, name, base, lot, stall, black:stall===alley})));
  // 珍品占额外展位，不挤掉常规货和订单。进场先给一件买得起的，之后整袋抽完再洗牌。
  const rares = [
    [0,'金箔草莓大福',98,4], [0,'星河气泡水',158,3], [1,'极光羽绒服',1380,2],
    [1,'星轨联名雪板',3299,1], [2,'鎏金桌宠',1199,2], [2,'晶透限定掌机',2480,1],
    [3,'点翠流苏簪',368,3], [3,'窑变锦鲤',880,2], [2,'全息鲸投影仪',4880,1],
  ].map(([stall,name,base,lot],i)=>({stall,name,base,lot,id:'w'+(i+36),sprite:i+36,rare:true}));
  rares.push(...[
    [4,'金蝶高跟鞋',899,2], [5,'孔雀珐琅香瓶',1260,1], [6,'月华庆典蛋糕',488,3], [7,'花灯猫屋',698,2],
  ].map(([stall,name,base,lot],i)=>({stall,name,base,lot,id:'w'+(77+i),sprite:77+i,rare:true})));
  const goods = groups.flat().concat(rares);
  const catalog = new Map(goods.map(g=>[g.id,g]));
  const events = [
    ['夜跑队收操', '跑友排队补给',0,[1,2,4,21]],
    ['美食博主探店', '镜头里的小吃走俏',0,[0,3,20,22]],
    ['雪场夜滑', '雪具摊忙不过来',1,[5,6,7,9]],
    ['露营车队进城', '户外社团补装备',1,[8,23,24,25]],
    ['掌机联机夜', '玩家在找随身数码',2,[10,11,14]],
    ['AI 体验展', '试用区排起长龙',2,[12,13,26]],
    ['城市漫游团', '游客专挑随手礼',3,[15,16,18,19]],
    ['同好交换会', '手账和潮玩人气旺',3,[17,29,30,31]],
    ['冬衣巡游', '绣衣与披肩供不应求',4,[45,47,48,49]],
    ['搭配课开讲', '配饰在街口走俏',4,[46,50,51,52]],
    ['游园梳妆会', '彩妆摊前排起长队',5,[53,54,56,57]],
    ['降温预报', '街坊选购护肤好物',5,[55,58,59,60]],
    ['甜点试吃会', '甜点师忙着加炉',6,[61,62,63,64]],
    ['咖啡节开幕', '客人来淘咖啡器具',6,[65,66,67,68]],
    ['萌宠市集', '宠物用品热卖',7,[69,70,71,72]],
    ['小猫领养日', '新主人来添置猫具',7,[73,74,75,76]],
    ['街拍挑战', '摄影社来采风',2,[12,27,28]],
  ];
  const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
  const count = s => Object.values(s.inv).reduce((sum,x)=>sum+x.qty,0);
  const stockValue = s => Object.entries(s.inv).reduce((v,[id,x])=>v+x.qty*s.bid[id],0);
  const total = s => s.cash + s.deposit - s.debt + stockValue(s);
  const owing = (s,id) => s.order?.id===id && !s.order.filled && s.order.until>=s.day ? s.order.qty : 0;
  // 同一批货全城同价。不同局长的起始资金和固定支出各自配套。
  const modes={
    15:{days:15,label:'快闪局',cash:8000,debt:0,  wage:240,tea:80,rest:16,rents:[0,80,350,1200],charity:800},
    30:{days:30,label:'经典局',cash:2000,debt:500,wage:120,tea:35,rest:8, rents:[0,40,180,600], charity:400},
    60:{days:60,label:'马拉松',cash:500, debt:200,wage:60, tea:12,rest:4, rents:[0,15,80,300],  charity:150},
  };
  const rules=s=>modes[s.days] || modes[30];
  const bonusGuests=s=>Math.min(3,Math.floor((s.karma||0)/rules(s).charity));
  function expenses(s) {
    const final=s.day===s.days;
    const rent=rules(s).rents[s.wh || 0];
    const interest=final?0:Math.ceil(s.debt*4/1000);
    const savings=final?0:Math.floor(s.deposit*15/10000);
    return {rent,interest,savings,unpaid:Math.max(0,rent-s.cash)};
  }
  function settleNight(s) {
    const bill=expenses(s);
    s.cash-=bill.rent-bill.unpaid;
    s.deposit+=bill.savings;
    s.debt+=bill.interest+bill.unpaid;
    if (s.day<s.days) s.health=Math.min(100,s.health+4);
    return bill;
  }

  // 存款由玩家自己取。所有输入都按显示的整数成交，不截断超额委托。
  function transfer(s,action,amount) {
    if (s.over || !Number.isSafeInteger(amount) || amount<=0) return false;
    if (action==='in' && amount<=s.cash) s.deposit+=amount;
    else if (action==='out' && amount<=s.deposit) { s.deposit-=amount; s.cash+=amount; return true; }
    else if (action==='repay' && amount<=Math.min(s.cash,s.debt)) s.debt-=amount;
    else return false;
    s.cash-=amount;
    return true;
  }

  // 新订单先留货。议价中的商品只在成交、谢客或收摊时释放。
  const pending=(s,id)=>s.offer?.id===id?s.offer.units:0;
  const freeUnits=(s,id)=>Math.max(0,(s.inv[id]?.qty||0)-owing(s,id)-pending(s,id));
  function sale(s,id,units,price) {
    const money=price*units, profit=money-take(s,id,units);
    s.cash+=money;
    s.takings+=money;
    s.profit+=profit;
    s.units+=units;
    if (!s.inv[id] && s.collector?.id===id) s.collector=null;
    return {id,units,money,profit};
  }
  function deliver(s) {
    const o=s.order;
    if (s.over || !o || !owing(s,o.id) || (s.inv[o.id]?.qty||0)<o.qty) return null;
    o.filled=true;
    s.filled++;
    return sale(s,o.id,o.qty,o.unit);
  }
  function take(s,id,qty) {
    const slot = s.inv[id];
    const cost = Math.round(slot.cost*qty/slot.qty);
    slot.qty -= qty;
    slot.cost -= cost;
    if (!slot.qty) delete s.inv[id];
    return cost;
  }
  function quote(s,id,capacity) {
    const free=capacity-count(s), held=s.inv[id]?.qty || 0;
    const price=s.prices[id], stock=s.stock[id];
    const max=s.available[id] ? Math.max(0,Math.min(free,stock,Math.floor(s.cash/price))) : 0;
    const reason=!s.available[id]?'暂未出摊':!stock?'今夜售罄':free<=0?'库存已满'
      : price>s.cash?'还差 '+(price-s.cash).toLocaleString('zh-CN')+' 金':'';
    const needed=Math.max(0,owing(s,id)-held);
    const demand=s.trading && s.visitsLeft && !catalog.get(id).black ? Math.max(0,s.customers[id]-pending(s,id)-freeUnits(s,id)) : 0;
    const suggested=Math.min(max,needed || demand);
    return {held,price,max,bid:s.bid[id],reason,needed,demand,suggested};
  }

  // 批发价与回收价分开。只在确认成交时扣款、占仓、变更货源。
  function trade(s,id,side,qty,capacity,listOnArrival) {
    const g=catalog.get(id);
    if (!g || s.over || !Number.isSafeInteger(qty) || qty<=0) return null;
    const q=quote(s,id,capacity);
    if (side==='buy' && qty<=q.max) {
      const cost=q.price*qty;
      s.cash-=cost;
      s.stock[id]-=qty;
      const slot=s.inv[id] ||= {qty:0,cost:0,listed:!g.black && (listOnArrival ?? !g.rare)};
      slot.qty+=qty;
      slot.cost+=cost;
      return {money:-cost};
    }
    if (side==='sell' && qty<=freeUnits(s,id)) {
      s.returned[id]+=qty;
      return sale(s,id,qty,q.bid);
    }
    return null;
  }

  function create(s,random=Math.random) {
    const pick = a => a[Math.floor(random()*a.length)];
    const between = (a,b) => a+(b-a)*random();
    const shuffled = list => {
      const copy=list.slice();
      for (let i=copy.length-1;i>0;i--) {
        const j=Math.floor(random()*(i+1));
        [copy[i],copy[j]]=[copy[j],copy[i]];
      }
      return copy;
    };
    const age={}, flow={}, supply={}, bags=[], cases=[];
    let dry=0, lastRare;
    Object.assign(s,{prices:{},bid:{},prev:{},stock:{},available:{},returned:{},history:{},
      demand:{},customers:{},retail:{},booking:null,collection:null,profit:0,takings:0,units:0,visitsLeft:0,site:null,trading:true,offer:null,shelves:[],order:null,filled:0,tip:null});
    for (const {id} of goods) { age[id]=0; flow[id]=0; supply[id]=0; s.returned[id]=0; }

    // 每个摊保留两件、换两件。候选按离架夜数优先，避免冷门商品长时间消失。
    function rotate(list,index) {
      const old=(s.shelves[index] || []).filter(g=>!g.rare);
      const incoming=shuffled(list.filter(g=>!old.includes(g))).sort((a,b)=>age[b.id]-age[a.id]);
      const size=index===alley ? 3 : 4;
      const fresh=incoming.slice(0,old.length ? (index===alley ? 1 : 2) : size);
      const keep=shuffled(old).sort((a,b)=>Number(!!owing(s,b.id))-Number(!!owing(s,a.id))
        || Number(s.stock[b.id]>0)-Number(s.stock[a.id]>0));
      if (index===alley && s.booking) keep.sort((a,b)=>Number(a.id===s.booking.id)-Number(b.id===s.booking.id));
      const shelf=keep.slice(0,size-fresh.length).concat(fresh);
      // 热点商品至少有一件上架。保留最久未上架的候选位。
      if (index===s.news.stall && !shelf.some(g=>s.news.items.includes(g.sprite))) {
        const wanted=pick(list.filter(g=>s.news.items.includes(g.sprite) && old.includes(g)))
          || pick(incoming.filter(g=>s.news.items.includes(g.sprite)));
        if (wanted) {
          const replace=old.includes(wanted)?shelf.findIndex(g=>old.includes(g) && !owing(s,g.id)):-1;
          shelf[replace<0 ? size-1 : replace]=wanted;
        }
      }
      for (const g of list) {
        s.available[g.id]=shelf.includes(g);
        age[g.id]=s.available[g.id] ? 0 : age[g.id]+1;
      }
      return shelf;
    }

    // 均值回归叠加客流、余货、回售和短期趋势。卖回的商品次夜才进入供给。
    function open() {
      s.offer=null;
      s.prev={...s.prices};
      if (!bags.length) {
        const next=shuffled(events);
        if (next.at(-1)[2]===s.news?.stall) next.reverse();
        bags.push(...next);
      }
      const [name,line,stall,items]=bags.pop();
      s.news={name,line,stall,items};
      s.visitsLeft=Math.floor(between(6,11))+bonusGuests(s);
      const due=s.booking;
      s.shelves=groups.map(rotate);
      for (const g of rares) s.available[g.id]=false;
      s.rare=null;
      if (s.day===1 || dry>=2 || random()<.44) {
        if (!cases.length) {
          cases.push(...shuffled(rares));
          const first=cases.findIndex(g=>s.day===1 ? g.base*1.5<=s.cash : g!==lastRare);
          if (first>0) cases.unshift(cases.splice(first,1)[0]);
        }
        s.rare=lastRare=cases.shift();
        s.available[s.rare.id]=true;
        s.shelves[s.rare.stall].push(s.rare);
        dry=0;
      } else dry++;
      // 仅收购离架的珍品，避免同一晚循环进货套利。
      const owned=rares.filter(g=>g!==s.rare && s.inv[g.id]);
      s.collector=owned.length && random()<.48 ? pick(owned) : null;
      const tip=s.tip;
      const signal=tip && random()<.75 ? tip.dir : 0;
      s.tip=null;
      for (const g of goods) {
        const {id,lot,base,black}=g, listed=s.available[id];
        const popular=items.includes(g.sprite);
        const demand=clamp(between(.76,1.18)+(popular ? .64 : stall===g.stall ? .18 : 0),.65,1.85);
        const restock=listed ? between(.44,1.04)*lot : 0;
        const leftover=Math.max(0,supply[id]-lot*between(.34,.68)*demand);
        const qty=g.rare ? (listed ? Math.ceil(between(.01,lot)) : 0)
          : clamp(Math.round(leftover+restock+s.returned[id]*.72),listed ? 1 : 0,lot*2);
        const pressure=(demand-1)*.28 + (.92-qty/lot)*.16;
        const prev=s.prev[id] || base;
        const spread=black ? .29 : base>500 ? .12 : .18;
        const rumor=tip?.id===id ? signal*.23 : 0;
        flow[id]=flow[id]*.24+between(-spread,spread)+rumor;
        const target=base*(1+pressure);
        const move=clamp((target-prev)*.42+base*flow[id],-prev*.32,prev*.46);
        const price=clamp(Math.round(prev+move),Math.ceil(base*.52),Math.ceil(base*1.95));
        s.prices[id]=price;
        s.bid[id]=Math.max(1,Math.floor(price*(s.collector===g ? 1.35 : black ? .91 : .958)));
        s.stock[id]=listed ? qty : 0;
        supply[id]=qty;
        s.returned[id]=0;
        s.demand[id]=demand;
        s.retail[id]=Math.ceil(price*(1.08+demand*.13));
        s.customers[id]=Math.max(1,Math.round(lot*demand*between(.14,.34)));
        const series=s.history[id] ||= [];
        series.push(price);
        if (series.length>7) series.shift();
      }
      // 后巷有一件明晚离架的约收品。买卖不在同夜，收价在进货前锁定。
      s.collection=null;
      if (due && s.inv[due.id]) {
        s.collection=due;
        s.bid[due.id]=Math.max(s.bid[due.id],due.price);
        s.collector=catalog.get(due.id);
      }
      const alleyShelf=s.shelves[alley];
      const affordable=alleyShelf.filter(g=>s.prices[g.id]<=s.cash);
      const featured=pick(affordable.length?affordable:alleyShelf);
      s.booking=s.day===s.days ? null : {id:featured.id,price:Math.ceil(s.prices[featured.id]*1.25)};
      if (tip) return {id:tip.id,delta:s.prices[tip.id]-s.prev[tip.id]};
    }

    function order(capacity,days) {
      if (!s.orders || s.day>days || (s.order && s.order.until>=s.day)) return;
      const free=capacity-count(s), budget=s.cash;
      const options=s.shelves.slice(0,alley).flat().filter(g=>!g.rare).map(g=>{
        const held=s.inv[g.id]?.qty||0, price=s.prices[g.id];
        const affordable=Math.floor(budget/price);
        const buyable=Math.min(s.stock[g.id],free,Math.max(affordable?1:0,Math.floor(affordable*.62)));
        return {g,possible:held+buyable};
      }).filter(a=>a.possible>0);
      if (!options.length) {s.order=null;return;}
      const pool=options.filter(a=>a.g.id!==s.order?.id);
      const choices=pool.length?pool:options;
      const hot=choices.filter(a=>a.g.stall===s.news.stall);
      const {g,possible}=pick(hot.length && random()<.6 ? hot : choices);
      s.order={id:g.id,qty:Math.min(possible,Math.ceil(between(.12,.38)*g.lot)),
        unit:Math.ceil(s.prices[g.id]*between(1.24,1.4)),until:Math.min(days,s.day+2),filled:false};
    }

    // 摊位、库存、小店和成交用同一份标价。尚未选址时按普通街价计算。
    const local=id=>sites[s.site]?.favorites.includes(catalog.get(id).stall);
    const storePrice=id=>Math.round(s.retail[id]*(local(id)?1.08:1));

    // 自动零售只接保本价以上的客单。藏家出价更高时也由玩家亲自决定。
    const protectedStock=id=>{
      const slot=s.inv[id], price=storePrice(id);
      return !!slot && (price*slot.qty<slot.cost || s.bid[id]>price);
    };
    const canSell=id=>s.inv[id]?.listed && !catalog.get(id).black && s.customers[id]>0 && freeUnits(s,id)>0;
    const canAutoSell=id=>canSell(id) && !protectedStock(id);

    // 客流、需求、库存是一份账。街坊自动购买与亲自接客从同一个队列扣减。
    function visitBuyer(preferred,manual=false) {
      if (s.over || !s.trading || !s.visitsLeft || s.offer) return null;
      const picks=Object.keys(s.inv).filter(manual?canSell:canAutoSell);
      if (!picks.length || (preferred && !picks.includes(preferred))) return null;
      const weight=id=>s.demand[id]**2*(local(id)?2:1);
      let ticket=random()*picks.reduce((sum,id)=>sum+weight(id),0);
      const id=preferred || picks.find(key=>(ticket-=weight(key))<0) || picks.at(-1);
      const g=catalog.get(id);
      const units=Math.min(s.inv[id].qty-owing(s,id),s.customers[id],Math.ceil(between(.01,Math.max(1,g.lot*.09*s.demand[id]))));
      const price=storePrice(id);
      s.visitsLeft--;
      return {id,units,price,buyer:Math.floor(random()*visitors.length)};
    }

    function settle(offer) {
      const {id,units,buyer,price}=offer;
      if (s.over || !s.inv[id]?.listed || units>s.customers[id] || units>s.inv[id].qty-owing(s,id)) return null;
      s.customers[id]-=units;
      return {...sale(s,id,units,price),buyer};
    }

    function purchase() {
      const guest=visitBuyer();
      return guest && settle(guest);
    }
    function arrive(preferred) {
      const guest=visitBuyer(preferred,true);
      if (!guest) return null;
      const tag=guest.price;
      const price=Math.max(1,Math.round(tag*between(.86,1.15)));
      const limit=Math.max(price,Math.round(tag*between(.95,1.25)));
      s.offer={...guest,price,tag,limit,final:false};
      return s.offer;
    }
    function respond(action) {
      const o=s.offer;
      if (s.over || !o || !['accept','decline','bargain'].includes(action)) return null;
      if (action==='bargain') {
        if (o.final) return null;
        const ask=Math.ceil(o.price*1.1);
        if (ask<=o.limit) o.price=ask;
        else if (o.limit>o.price || random()<.5) {
          o.price=o.limit;
          o.final=true;
          return {final:true};
        } else action='decline';
      }
      s.offer=null;
      if (action==='decline') return {left:true};
      return settle(o);
    }

    // 议价不跨夜。未成交的客人回到队尾，收摊按货架标价结算，不自动接受砍价。
    function close() {
      if (s.offer) s.visitsLeft++;
      s.offer=null;
      const receipts=[];
      for (let sale=purchase();sale;sale=purchase()) receipts.push(sale);
      for (const {id} of goods) if (s.available[id]) supply[id]=s.stock[id];
      return receipts;
    }
    return {open,order,purchase,arrive,respond,close,storePrice,protectedStock,canAutoSell};
  }
  return {modes,expenses,settleNight,transfer,stockValue,freeUnits,pending,deliver,bonusGuests,goods,stalls,groups,alley,visitors,sites,rares,catalog,create,count,total,trade,quote,take,owing};
})();
if (typeof module!=='undefined') module.exports=NightMarket;
