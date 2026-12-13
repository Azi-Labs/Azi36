/* 夜景与日落共用建筑轮廓。窗口位置固定，不在滚动时重画。 */
(() => {
  const stage = document.querySelector('.game-sky');
  if (!stage) return;
  const ns = 'http://www.w3.org/2000/svg';
  const city = document.createElementNS(ns,'svg');
  city.setAttribute('viewBox','0 0 1680 500');
  city.setAttribute('preserveAspectRatio','none');
  const shape = (parent,cls,path) => {
    const node = document.createElementNS(ns,'path');
    node.setAttribute('class',cls);
    node.setAttribute('d',path);
    parent.append(node);
  };
  let seed = 36;
  const rand = n => Math.floor((seed = (seed*16807)%2147483647)/2147483647*n);
  for (let layer=0; layer<2; layer++) {
    const row = document.createElementNS(ns,'g');
    row.setAttribute('opacity',layer ? '.94' : '.48');
    let towers='',windows='',signs='';
    for(let x=-10; x<1680;) {
      const w = 20+rand(54);
      const edge = Math.pow(Math.abs(x-840)/840,4);
      const h = (layer?28:55)+rand(layer?45:65)+Math.floor(edge*(80+rand(135)));
      towers += 'M'+x+' 500v-'+h+'h'+w+'v'+h+'z';
      if (rand(4)===0) {
        towers += 'M'+(x+6)+' '+(501-h)+'v-12h'+(w-12)+'v12z';
        towers += 'M'+(x+9)+' '+(492-h)+'v-24h2v24z';
        signs += 'M'+(x+8)+' '+(466-h)+'h4v3h-4z';
      }
      for(let j=0;j<3;j++) {
        const y=510-h+9*j;
        if (rand(4)===0) windows+='M'+(x+5)+' '+y+'h'+(w-10)+'v2h-'+(w-10)+'z';
      }
      if(w>34 && rand(4)===1) signs+='M'+(x+w-8)+' '+(506-h)+'h3v'+Math.min(h-12,48)+'h-3z';
      x += w+2+rand(6);
    }
    shape(row,'tower',towers);
    shape(row,'beam',signs);
    shape(row,'glint',windows);
    city.append(row);
  }
  let stars='';
  for(let i=0;i<19;i++) {
    stars+='M'+rand(1680)+' '+(60+rand(292))+'l1.3 5 5 1.3-5 1.3-1.3 5-1.3-5-5-1.3 5-1.3z';
  }
  shape(city,'glint',stars);
  stage.prepend(city);
})();
