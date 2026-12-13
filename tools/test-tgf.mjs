// 仅使用模拟局面，不访问战绩服务。运行 node tools/test-tgf.mjs
import assert from 'node:assert/strict';
import M from '../games/tgf/market.js';

function game(seed, cash=8000, orders=false, days=30) {
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const s={day:1,days,inv:{},cash,orders,wh:0,health:100,deposit:0,debt:M.modes[days].debt};
  const market=M.create(s,rng);
  market.open();
  return {s,market};
}

assert.equal(M.stalls.length,M.groups.length);
assert.equal(M.catalog.size,M.goods.length);
assert.equal(new Set(M.goods.map(g=>g.sprite)).size,M.goods.length);
assert.ok(M.goods.some(g=>g.name.includes('高跟鞋')));
assert.ok(M.goods.some(g=>g.name.includes('长靴')));
const seen=new Set(), outcomes=new Set();

for (let seed=1;seed<=120;seed++) {
  const {s,market}=game(seed,[500,2000,8000][seed%3],true);
  assert.ok(s.rare && s.prices[s.rare.id]<=s.cash);
  let previous=[], dry=0;
  const bag=new Set();
  for (;s.day<=60;s.day++) {
    if (s.day>1) market.open();
    market.order(100,60);
    assert.ok(s.order && s.order.until<=60);
    const id=s.order.id;
    assert.ok(s.available[id] && !M.catalog.get(id).black);
    if (s.day===1) assert.ok(s.order.qty<=M.quote(s,id,100).max);
    assert.ok(s.shelves[s.news.stall].some(g=>s.news.items.includes(g.sprite)));
    if (s.rare) {
      dry=0;
      assert.ok(!bag.has(s.rare.id));
      bag.add(s.rare.id);
      if (bag.size===M.rares.length) bag.clear();
      assert.ok(s.stock[s.rare.id]<=s.rare.lot);
    } else assert.ok(++dry<=2);
    s.shelves.forEach((shelf,index)=>{
      const regular=shelf.filter(g=>!g.rare);
      assert.equal(regular.length,index===M.alley?3:4);
      assert.equal(new Set(shelf).size,shelf.length);
      if (previous.length) assert.equal(regular.filter(g=>!previous[index].includes(g)).length,index===M.alley?1:2);
      for (const g of shelf) {
        seen.add(g.id);
        assert.equal(g.stall,index);
        assert.ok(s.available[g.id] && s.stock[g.id]>0 && s.stock[g.id]<=2*g.lot);
        assert.ok(s.prices[g.id]>=.52*g.base && s.prices[g.id]<=Math.ceil(1.95*g.base));
        assert.ok(s.bid[g.id]<s.prices[g.id]);
        assert.ok(s.history[g.id].length<=7);
      }
    });
    previous=s.shelves;
    assert.deepEqual(market.close(),[]);
  }
}
assert.equal(seen.size,M.goods.length);

{
  const {s,market}=game(188);
  const id=s.shelves[0][0].id;
  assert.equal(M.trade(s,id,'buy',1,0),null);
  assert.equal(M.trade(s,id,'buy',s.stock[id]+1,1000),null);
  for (const invalid of [-1,.2,0,NaN,Infinity]) assert.equal(M.trade(s,id,'buy',invalid,100),null);
  assert.ok(s.shelves[M.alley].some(g=>M.quote(s,g.id,100).max));
  const budget=s.cash;
  s.deposit=budget-1;
  s.cash=1;
  assert.equal(M.trade(s,id,'buy',8,100),null);
  assert.equal(s.deposit,budget-1);
  assert.equal(M.transfer(s,'out',s.prices[id]*8-1),true);
  M.trade(s,id,'buy',8,100);
  assert.equal(s.cash,0);
  assert.equal(s.deposit,budget-s.prices[id]*8);
  assert.ok(M.trade(s,id,'sell',1,100).profit<0);
  s.inv[id].listed=false;
  assert.equal(market.purchase(),null);
  s.inv[id].listed=true;
  s.order={id,qty:4,until:s.day};
  const before=s.cash;
  const first=market.purchase();
  assert.ok(first);
  const last=[first,...market.close()];
  assert.equal(s.cash-before,last.reduce((n,sale)=>n+sale.money,0));
  assert.equal(s.inv[id].qty,4);
  assert.equal(s.inv[id].cost,s.prices[id]*4);
  assert.equal(s.units,4); // 回收一件、街坊购入三件
  assert.deepEqual(market.close(),[]);
  s.day++;
  market.open();
  assert.equal(M.owing(s,id),0);
}
{
  const {s,market}=game(21,50000);
  const id=s.rare.id;
  M.trade(s,id,'buy',1,100);
  assert.equal(s.inv[id].listed,false);
  assert.equal(market.purchase(),null);
  s.day++;
  market.open();
  assert.ok(!s.available[id]);
  assert.equal(M.trade(s,id,'buy',1,100),null);
  assert.equal(M.trade(s,id,'sell',1,100).money,s.bid[id]);
}

for (let seed=0;seed<250;seed++) {
  const {s,market}=game(seed);
  const id=s.shelves[0][0].id;
  M.trade(s,id,'buy',20,100);
  assert.equal(market.storePrice(id),s.retail[id]);
  s.site=seed%2;
  s.trading=false;
  assert.equal(market.arrive(),null);
  assert.equal(market.purchase(),null);
  assert.equal(market.close().length,0);
  s.trading=true;
  const before=s.cash, visits=s.visitsLeft;
  const offer=market.arrive();
  assert.ok(offer);
  assert.equal(offer.tag,market.storePrice(id));
  assert.equal(offer.tag,Math.round(s.retail[id]*(s.site===0?1.08:1)));
  assert.equal(market.purchase(),null);
  assert.equal(market.arrive(),null);
  assert.equal(s.visitsLeft,visits-1);
  let sale=market.respond(seed%5?'bargain':'decline');
  if (sale.final) {
    outcomes.add('counter');
    assert.equal(market.respond('bargain'),null);
    sale=market.respond('accept');
  }
  outcomes.add(sale.left?'declined':'sold');
  assert.equal(market.respond('accept'),null);
  assert.equal(s.cash,before+(sale.money||0));
  assert.equal(M.count(s),20-(sale.units||0));
  market.close();
  assert.equal(s.takings,s.cash-before);
  assert.equal(M.count(s)+s.units,20);
  assert.ok(s.visitsLeft>=0);
}
assert.equal(outcomes.size,3);

{
  const {s,market}=game(34);
  const [a,b]=s.shelves[0];
  M.trade(s,a.id,'buy',2,100,false);
  assert.equal(market.purchase(),null);
  assert.equal(s.inv[a.id].listed,false);
  s.inv[a.id].listed=true;
  s.retail[a.id]=s.prices[a.id]-1;
  assert.ok(market.protectedStock(a.id));
  assert.equal(market.purchase(),null);
  assert.equal(market.arrive(b.id),null);
  assert.equal(market.arrive(a.id).id,a.id);
  market.respond('decline');
  assert.deepEqual(market.close(),[]);
  assert.equal(s.inv[a.id].qty,2);
  s.retail[a.id]=s.prices[a.id]+1;
  assert.ok(market.canAutoSell(a.id));
  assert.ok(market.purchase().profit>0);
}

// 从每种本金出发走完整局，检查后巷约收、订单、零售和结算共同使用的账。
let nights=0;
for (const mode of Object.values(M.modes)) {
  for (let seed=0;seed<40;seed++) {
    const {s,market}=game(seed,mode.cash,true,mode.days);
    assert.equal(M.total(s),mode.cash-mode.debt);
    assert.ok(M.total(s)>0);
    assert.ok(s.shelves[M.alley].some(g=>M.quote(s,g.id,100).max>0));
    assert.ok(M.quote(s,s.booking.id,100).max>0);
    let balance=s.cash, cost=0, revenue=0, sold=0, expected=0;
    for (;s.day<=mode.days;s.day++) {
      nights++;
      if (s.day>1) market.open();
      if (s.collection) {
        const {id,price}=s.collection;
        assert.ok(!s.available[id] && s.bid[id]>=price);
        assert.equal(M.trade(s,id,'buy',1,100),null);
        const sale=M.trade(s,id,'sell',1,100);
        revenue+=sale.money;
        sold+=sale.units;
        assert.ok(sale.profit>0 && sale.money>=expected);
        assert.equal(M.trade(s,id,'sell',1,100),null);
      }
      market.order(100,mode.days);
      if (s.order && !s.order.filled) {
        const {id,qty,unit}=s.order;
        assert.equal(M.quote(s,id,100).suggested,qty);
        const deal=M.trade(s,id,'buy',qty,100);
        assert.ok(deal);
        cost-=deal.money;
        assert.equal(M.trade(s,id,'sell',1,100),null);
        assert.equal(market.purchase(),null);
        const receipt=M.deliver(s);
        assert.equal(receipt.money,qty*unit);
        assert.equal(M.deliver(s),null);
        sold+=qty;
        revenue+=receipt.money;
      }
      if (s.booking) {
        const {id,price}=s.booking;
        const deal=M.trade(s,id,'buy',1,100);
        assert.ok(deal);
        assert.ok(s.bid[id]<-deal.money && price>-deal.money);
        assert.equal(s.inv[id].listed,false);
        expected=price;
        cost-=deal.money;
      } else assert.equal(s.day,mode.days);
      const snack=s.shelves[0][0].id;
      const q=M.quote(s,snack,100);
      if (q.max>0) {
        const purchase=M.trade(s,snack,'buy',1,100);
        cost-=purchase.money;
        assert.equal(M.quote(s,snack,100).demand,q.demand-1);
        const shopper=market.arrive(snack);
        assert.ok(shopper && shopper.id===snack);
        assert.equal(M.freeUnits(s,snack),0);
        assert.equal(M.trade(s,snack,'sell',1,100),null);
        assert.equal(market.purchase(),null);
        if (seed%2) {
          const sale=market.respond('accept');
          revenue+=sale.money;
          sold+=sale.units;
        }
      }
      for (const sale of market.close()) {revenue+=sale.money; sold+=sale.units;}
      const estimate=M.expenses(s), worth=M.total(s);
      assert.deepEqual(M.settleNight(s),estimate);
      assert.equal(M.total(s),worth-estimate.rent-estimate.interest+estimate.savings);
      assert.equal(s.cash,balance+revenue-cost);
      assert.equal(s.units,sold);
      assert.equal(s.takings,revenue);
      assert.equal(s.profit,revenue-cost+Object.values(s.inv).reduce((v,x)=>v+x.cost,0));
      assert.ok(s.cash>=0 && s.debt>=0 && s.deposit>=0 && s.visitsLeft>=0);
    }
    assert.equal(M.count(s),0);
    assert.equal(s.filled,mode.days/3);
  }
}
{
  const {s}=game(700,500,true,60);
  const net=M.total(s);
  for (const amount of [NaN,0,-10,2.2,501,Infinity]) {
    for (const action of ['in','out','repay']) assert.equal(M.transfer(s,action,amount),false);
  }
  assert.equal(M.transfer(s,'repay',50),true);
  assert.equal(s.debt,150);
  assert.equal(M.transfer(s,'in',450),true);
  assert.equal(s.cash,0);
  assert.equal(M.total(s),net);
  s.wh=1;
  const {rent,unpaid,interest}=M.settleNight(s);
  assert.equal(unpaid,rent);
  assert.equal(s.deposit,450);
  assert.equal(s.debt,150+rent+interest);
  assert.ok(M.transfer(s,'out',80));
  assert.equal(s.cash,80);
  assert.equal(s.deposit,370);
  s.day=s.days;
  const last=M.settleNight(s);
  assert.deepEqual(last,{rent,interest:0,unpaid:0,savings:0});
  assert.equal(s.cash,80-rent);
  s.over=true;
  assert.equal(M.transfer(s,'out',1),false);
}
console.log(`灯河夜市通过 7,200 夜货架轮换、250 组来客议价及 ${nights} 夜三档完整经营与资金核对。`);
