/* 联机提示和双人残局共用的自然牌型。癞子变牌与联机判定仍由房间服务负责。 */
const CardPlays = (() => {
  const rank = id => id < 52 ? 3 + Math.floor(id / 4) : id === 52 ? 16 : 17;
  function groups(hand) {
    const map = new Map();
    for (const id of hand) {
      const r = rank(id);
      if (!map.has(r)) map.set(r,[]);
      map.get(r).push(id);
    }
    return [...map.entries()].sort((a,b) => a[0]-b[0]);
  }

  function beats(a,b) {
    if (!b) return true;
    if (b.kind === '王炸') return false;
    if (a.kind === '王炸' || (a.kind === '炸弹' && b.kind !== '炸弹')) return true;
    return a.kind === b.kind && a.ids.length === b.ids.length && a.top > b.top;
  }

  // 同点数的不同花色等价，只枚举一种，避免提示在相同牌型间循环。
  function moves(hand, last) {
    const result = [], sets = groups(hand);
    const add = (kind,top,ids) => {
      const move = {kind,top,ids};
      if (beats(move,last)) result.push(move);
    };
    for (const [r,cards] of sets) {
      for (let n=1; n<=cards.length; n++) {
        add(['','单张','对子','三张','炸弹'][n],r,cards.slice(0,n));
      }
      if (cards.length >= 3) {
        for (const [other,kickers] of sets) {
          if (other === r) continue;
          add('三带一',r,cards.slice(0,3).concat(kickers[0]));
          if (kickers.length >= 2) add('三带二',r,cards.slice(0,3).concat(kickers.slice(0,2)));
        }
      }
    }
    for (const [per,min,kind] of [[1,5,'顺子'],[2,3,'连对'],[3,2,'飞机']]) {
      for (let i=0; i<=sets.length-min; i++) {
        const run = [];
        for (let j=i; j<sets.length; j++) {
          const [r,ids] = sets[j];
          if (r > 14 || r !== sets[i][0]+j-i || ids.length < per) break;
          run.push(...ids.slice(0,per));
          if (j-i+1 >= min) add(kind,r,run.slice());
        }
      }
    }
    if (hand.includes(52) && hand.includes(53)) add('王炸',17,[52,53]);
    // 先展示可以直接走完的解，再尽量保留炸弹。
    const cost = m => m.ids.length === hand.length ? -1000 :
      (m.kind === '王炸' ? 200 : m.kind === '炸弹' ? 100 : 0) - m.ids.length*10 + m.top;
    return result.sort((a,b) => cost(a)-cost(b));
  }
  const read = cards => moves(cards).find(m => m.ids.length === cards.length);
  const remove = (hand,move) => hand.filter(id => !move.ids.includes(id));

  // 小残局可以完整推演到双方出完牌，缓存键保留花色。pass 之后轮到对方自由出牌。
  function solver() {
    const cache = new Map();
    const key = cards => cards.join('.');
    function best(mine,theirs,last) {
      const k = key(mine)+'/'+key(theirs)+'/'+(last ? last.kind+last.top+'-'+last.ids.length : '');
      if (cache.has(k)) return cache.get(k);
      const options = moves(mine,last);
      if (last) options.push(null);
      let index = 0, win = false;
      for (const [i,m] of options.entries()) {
        const rest = m ? remove(mine,m) : mine;
        if (!rest.length || !best(theirs,rest,m).win) {
          index = i;
          win = true;
          break;
        }
      }
      const choice = {move:options[index],win};
      cache.set(k,choice);
      return choice;
    }
    return best;
  }

  // 每关一副牌，两边不会拿到同一张。
  function deal(left,right) {
    const counts = {};
    const card = r => {
      counts[r] = (counts[r] || 0)+1;
      if (counts[r] > (r<16 ? 4 : 1)) throw Error('残局牌数超限');
      return r >= 16 ? r+36 : (r-3)*4+counts[r]-1;
    };
    return [left.map(card),right.map(card)];
  }
  return {rank,groups,moves,read,remove,solver,deal};
})();
