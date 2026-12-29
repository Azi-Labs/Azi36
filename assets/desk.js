/* Azi36 的小电脑。以屏幕为正面，Y 轴向上。圆角矩形沿 Z 轴放样。
   零件共用网格，顶点着色器负责相机、机壳分解与键程，片元着色器绘制 CRT。 */
(async () => {
  let canvas = document.querySelector('#desk');
  if (!canvas) return;
  // 两条渲染路径都只采样一次机身贴图，先等页眉徽章就绪。加载失败时保留文字。
  // file: 下同一目录的图片也可能污染画布，离线预览只印字。
  const badge = location.protocol === 'file:' ? null : document.querySelector('.site-header .logo-mark');
  await badge?.decode().catch(() => {});
  const stage = canvas.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });

  const vertex = `#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 pigment;
    layout(location=3) in vec2 uv;
    layout(location=4) in float kind;
    layout(location=5) in float part;
    uniform vec2 angle;
    uniform vec3 state;  // 时间、拆解进度、深色模式
    out float keyLight;
    out vec3 p, n, color, eye;
    out vec2 tex;
    flat out float material;
    void main(){
      p = point;
      n = normal;
      color = pigment;
      tex = uv;
      material = kind;
      vec2 c = cos(angle), s = sin(angle);
      mat3 camera = mat3(c.x, -s.x*s.y, s.x*c.y,
                        0., c.y, s.y,
                        -s.x, -c.x*s.y, c.x*c.y);
      float split = state.y;
      vec3 pos = point;
      keyLight = 0.;
      if (part == 1.) pos.z -= 1.75*split;
      if (part == 2.) pos.z += 1.06*split;
      if (part == 3.) pos.z += 1.8*split;
      if (part >= 1. && part <= 4.) pos.y += .33*split;
      if (part >= 5.) pos.z += .36*split;
      if (part > 4. && part < 200.) {
        // 用按键序号把波纹打散，各顶点始终与同一键帽一起移动。
        keyLight = pow(max(0.,cos(2.5*state.x + part*7.05)),14.);
        pos.y += .16*split - keyLight*.035;
      }
      vec3 v = camera * (pos - vec3(0., -.37, .44));
      eye = transpose(camera) * (vec3(0.,0.,19.) - v);
      gl_Position = vec4(v.xy / (vec2(3.69,2.7675)*(1.+.17*split)), -v.z / 10., 1. - v.z/19.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    in vec3 p, n, color, eye;
    in vec2 tex;
    in float keyLight;
    uniform vec3 state;
    flat in float material;
    uniform sampler2D labels;
    uniform sampler2D phosphor;
    uniform float message;
    uniform float brightness;
    uniform vec2 gaze;
    uniform float blink;
    out vec4 pixel;
    float box(vec2 q, vec2 b) {
      vec2 d = abs(q) - b;
      return length(max(d,0.)) + min(0.,max(d.x,d.y));
    }
    float shadow(vec2 c, vec2 b, float radius) {
      return 1.-smoothstep(-radius,radius,box(p.xz-c,b));
    }
    vec3 face(vec2 q, vec2 g) {
      vec2 cell = (g-gaze)*40.;
      vec2 m = vec2(abs(cell.x),cell.y);
      float d = box(m-vec2(9.,-2.), vec2(2.,max(.48,4.*blink)));
      d = min(d,box(m-vec2(0.,7.),vec2(3.,1.)));
      d = min(d,box(m-vec2(3.5,5.5),vec2(1.5)));
      d = min(d,box(m-vec2(5.,4.),vec2(1.,2.)));
      float cheek = box(m-vec2(13.,4.), vec2(2.,1.));
      float w = max(fwidth(cell.x)*.62,.12);
      vec3 rgb = vec3(.006,.032,.052) + vec3(.012,.105,.107) * (1.-smoothstep(.1,.68,length(q)));
      rgb += vec3(.015,.81,.82) * .48 * exp(-max(0.,d)*.39);
      rgb = mix(rgb,vec3(.58,1.14,1.11),1.-smoothstep(-w,w,d));
      rgb = mix(rgb,vec3(.08,.59,.60),1.-smoothstep(-w,w,cheek));
      return rgb;
    }
    vec3 crt() {
      vec2 q = (tex-.5) * vec2(1.43,1.);
      vec2 g = q * (1.+.12*dot(q,q));
      vec3 rgb;
      if (message > .5) rgb = vec3(.008,.062,.078)+texture(phosphor,.5 + g / vec2(1.43,1.)).rgb;
      else rgb = face(q,g);
      rgb = mix(vec3(.006,.032,.052),rgb,brightness);
      rgb *= .93 + .07*cos(g.y*415.);
      rgb += vec3(.01,.098,.10)*exp(-abs(fract(state.x*.23)-.5-g.y)*16.);
      float edge = box(q,vec2(.53,.30));
      rgb *= 1.-.74*smoothstep(.12,.205,edge);
      vec3 r = reflect(-normalize(eye),normalize(vec3(q.x,-q.y,1.)));
      float window = 1.-smoothstep(.17,.24,abs(r.x+.78));
      rgb += vec3(.46,.76,.91) * (.23*smoothstep(.18,.72,r.y)+.14*window*smoothstep(.08,.48,r.y));
      rgb += .046 * smoothstep(.18,.20,-q.y-q.x*.26) * (1.-smoothstep(-.69,.09,q.x));
      rgb += .04 * smoothstep(.22,.5,q.y);
      return rgb;
    }
    void main(){
      if (material == 1.) {
        float a = .24*shadow(vec2(.32,-.23), vec2(1.68,1.16),1.18)
          +.42*shadow(vec2(.08,.00), vec2(1.35,1.02),.30)
          +.18*shadow(vec2(.06,2.04), vec2(1.60,.56),.46)
          +.25*shadow(vec2(.015,2.14), vec2(1.46,.43),.12)
          +.20*shadow(vec2(2.22,1.52), vec2(.28,.39),.22);
        float dist = length(p.xz-vec2(0.,.4));
        float fade = 1.-smoothstep(1.4,3.25,dist);
        float intensity = (1.-min(1.,a*1.8))*(.11+.025*sin(state.x*1.6))*fade;
        vec3 tint = mix(vec3(.07,.53,.57),vec3(.02,.78,.74),state.z);
        pixel = vec4(tint*intensity, min(1.,intensity+a));
        return;
      }
      if (material == 2.) { pixel=vec4(crt(),1.); return; }
      vec3 N = normalize(n), V = normalize(eye);
      vec3 L = normalize(vec3(-.53,.85,.52));
      float light = dot(N,L);
      vec3 R = reflect(-V,N);
      float fresnel = pow(1.-clamp(dot(N,V),0.,1.),3.);
      vec3 base = color;
      if(material == 3.) base = texture(labels,tex).rgb;
      float shade = .67 + .26*light + .055*N.y + .135*N.z + .11*N.x;
      shade *= mix(.60,1.,smoothstep(-1.68,-.80,p.y));
      if (p.z > 1.13 || p.x > 1.68) shade = .65+.27*light+.064*N.y+.04*N.z+.11*N.x;
      if (material == 4.) {
        shade *= mix(.71,1.,smoothstep(-1.44,-1.34,p.y));
        float glyph = box(tex-vec2(.35,.33),vec2(.10,.056));
        base *= .58+.42*smoothstep(-.06,.1,glyph);
      }
      vec3 rgb = base * shade;
      rgb += vec3(.014,.042,.052) * (1.-light);
      rgb += .075 * smoothstep(.76,1.,dot(R,L)) + .085*fresnel;
      rgb += vec3(.94,1.,1.) * .18 * smoothstep(.62,1.,dot(R,normalize(vec3(.8,.5,-.5))));
      if (state.z > .5) {
        vec3 cyan = vec3(.11,1.,.91);
        vec3 metal = vec3(.33,.39,.46) * pow(color.r, 3.);
        if(color.g-color.r > .15) metal = cyan*color.g;
        if(color.r-color.b > .34) metal = cyan;
        if(material == 3.) metal = vec3(.29,.36,.42)+vec3(.38,.60,.59)*(1.-base.r);
        if(material == 4.) metal *= mix(.33,1.,smoothstep(.3,.95,base.r));
        float spec = smoothstep(.5,.97,dot(R,normalize(vec3(-.65,1.,.20))));
        float rim = smoothstep(.36,1.,dot(R,normalize(vec3(1.,.28,-.77))));
        float strip = smoothstep(.32,.97,dot(R,normalize(vec3(.04,.53,-1.))));
        rgb = metal*shade*mix(.74,1.16,smoothstep(-1.6,1.5,p.y));
        rgb += vec3(.53,.72,.88) * (.27*spec + .42*strip + .18*fresnel);
        rgb += cyan * (.29*rim + .12*fresnel + .035*max(0.,N.x));
        rgb += cyan * .32 * keyLight;
        rgb += cyan*.25*exp(-abs(p.y+1.46)*18.)*smoothstep(.35,.65,color.g)*(1.-color.r);
        if (p.z>1.121 && p.z<1.18) {
          float edge = box(p.xy-vec2(0.,.26),vec2(.99,.65));
          rgb += cyan*.12*exp(-abs(edge-.21)*22.);
        }
        if (color.g-color.r>.42) rgb += cyan*(.32+.17*sin(state.x*3.));
      }
      pixel = vec4(rgb,1.);
    }`;

  function makeProgram() {
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    return program;
  }
  const program = makeProgram();
  if (gl && !program) {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
    gl = null;
  }

  const { sin, cos, PI } = Math;
  const vertices = [], indices = [], parts = [];
  let part = 0;
  const white = 0xfff8e9, ivory = 0xece7d9, rim = 0xb6b3a8, gap = 0x3e4543;
  const ink = 0x141d20, jade = 0x008a83, deep = 0x07585b, amber = 0xffa411;
  const front = ([x,y,z]) => [x,y,z];
  const top = ([x,y,z]) => [x,z,-y];
  const side = ([x,y,z]) => [z,y,-x];
  const rear = ([x,y,z]) => [-x,y,-z];
  const left = ([x,y,z]) => [-z,y,x];

  // 面板截面从背面走向正面。每一圈可以独立收缩，用于凹入屏幕和键帽斜面。
  function shell(center, profile, axis = front, steps = 8) {
    if (!gl) steps = Math.min(steps,4);
    const ring = (steps+1)*4;
    let last;
    for (const [w,h,r,z,slope,paint,kind=0] of profile) {
      const start = vertices.length / 12;
      const rgb = [(paint>>16)/255, ((paint>>8)&255)/255, (paint&255)/255];
      const emit = (x,y,normal) => {
        const local = axis([x,y,z]);
        parts.push(part);
        vertices.push(...local.map((a,i)=>a+center[i]), ...axis(normal), ...rgb,
          x/w+.5, .5-y/h, kind);
      };
      for (let i=0; i<ring; i++) {
        const corner = Math.floor(i/(steps+1));
        const a = (corner + i%(steps+1)/steps)*PI/2;
        const x = (corner===1 || corner===2 ? -1 : 1)*(w/2-r) + r*cos(a);
        const y = (corner>1 ? -1 : 1)*(h/2-r) + r*sin(a);
        emit(x,y,[cos(a)*cos(slope), sin(a)*cos(slope),sin(slope)]);
        if (last !== undefined) {
          const j = (i+1)%ring;
          indices.push(last+i,last+j,start+i, start+i,last+j,start+j);
        }
      }
      last = start;
    }
    // 封住首尾截面，单个截面就是一张贴图平面。
    const first = last - (profile.length-1)*ring;
    for (let i=1; i<ring-1; i++) {
      if (first !== last) indices.push(first,first+i+1,first+i);
      indices.push(last,last+i,last+i+1);
    }
  }

  function block(center,w,h,d,r,b,paint,axis=front,steps=6) {
    const profile = [];
    for (const sign of [-1,1]) {
      for(let i=0;i<=4;i++){
        const a = (i/4+(sign-1)/2)*PI/2;
        const inset = b*(1-cos(a));
        profile.push([w-2*inset,h-2*inset,Math.max(.0001,r-inset),
          sign*(d/2-b)+sin(a)*b,a,paint]);
      }
    }
    shell(center,profile,axis,steps);
  }

  // 主机与底座
  block([0,-1.571,0],2.78,2.03,.22,.22,.07,deep,top);
  block([0,-1.456,0],2.87,2.13,.15,.21,.05,jade,top);
  part = 1;
  block([0,0,-.27],3.01,3.01,1.76,.27,.22,ivory);
  block([0,0,.585],3.01,3.01,.11,.26,.025,0x959382);
  for(let i=0;i<10;i++){
    const z=.32-i*.127;
    block([1.502,.75,z],.076,.72,.018,.038,.008,rim,side,4);
    block([1.509,.75,z],.057,.69,.012,.028,.005,gap,side,4);
  }
  for(let i=0;i<6;i++) block([1.507,-1.12+i*.092,-.23],1.26,.048,.014,.024,.006,gap,side,3);
  for(let i=0;i<9;i++) block([-1.507,.31+i*.088,-.25],1.20,.048,.014,.024,.006,gap,left,3);
  block([0,-.1,-1.15],2.14,1.96,.04,.16,.017,rim,rear);
  for(let i=0;i<12;i++) block([-.81+i*.146,0,-1.177],.076,1.35,.018,.03,.008,gap,rear,4);

  // 主板与散热片，合上时藏在机壳内部。
  part = 4;
  block([0,0,.12],2.52,2.60,.09,.12,.03,deep);
  block([0,.25,.24],1.17,1.17,.20,.08,.044,gap);
  for(let i=0;i<10;i++){
    block([-.45+.10*i,.25,.37],.05,1.03,.12,.02,.016,rim);
    block([0,-.53-.057*i,.18],1.75,.018,.025,.008,.007,jade);
    for (const x of [-.93,.93]) block([x,.99-.2*i,.21],.34,.13,.10,.02,.018,ink);
  }

  part = 2;
  block([0,0,.86],3.06,3.06,.52,.27,.115,white);

  // CRT 玻璃与内嵌边框
  part = 3;
  block([0,.26,1.04],2.65,1.94,.16,.31,.066,ink);
  shell([0,.26,1.122],[
    [2.72,2.02,.32,0,1.57,white], [2.68,1.98,.30,.012,1.9,ivory],
    [2.52,1.82,.26,.025,2.44,rim], [2.44,1.74,.25,.033,2.1,0x777971],
    [2.40,1.70,.24,.036,1.57,ink], [2.36,1.66,.237,.038,1.57,ink,2]
  ], front,16);
  part = 2;
  block([.62,-.913,1.126],1.25,.141,.043,.066,.02,rim);
  block([.62,-.916,1.151],1.18,.079,.018,.038,.008,ink);
  block([1.026,-1.159,1.142],.394,.155,.071,.045,.028,0xc2b69e);
  block([1.025,-1.143,1.178],.34,.117,.068,.038,.025,amber);
  block([.13,-1.145,1.133],.087,.087,.051,.043,.022,jade);

  // 丝印标签
  const label = document.createElement('canvas');
  label.width=512; label.height=160;
  const ctx = label.getContext('2d');
  ctx.fillStyle='#fff8e9'; ctx.fillRect(0,0,512,160);
  if (badge?.naturalWidth) ctx.drawImage(badge,10,12,136,136);
  ctx.font='bold 118px Arial'; ctx.fillStyle='#282f2f';
  ctx.fillText('Azi36',badge?.naturalWidth ? 178 : 100,121);
  shell([-.89,-1.015,1.122],[[.81,.253,.03,0,PI/2,white,3]]);

  // 键盘
  part = 200;
  block([0,-1.573,2.14],3.07,1.00,.19,.123,.068,ivory,top);
  block([0,-1.488,2.14],2.91,.86,.07,.06,.033,gap,top);
  const keyRows = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1], [1.5,1,1,1,1,1,1,1,1,1,1,1,1.5],
    [1.75,1,1,1,1,1,1,1,1,1,1,2.25], [1.25,1.25,1,6,1,1.25,1.25,1]
  ];
  part = 4;
  keyRows.forEach((row,j)=>{
    let x=-1.40;
    row.forEach((size,i)=>{
      part++;
      const w=size*.20;
      const paint = j===0 && i===0 || j===2 && i===row.length-1 ? amber :
        i===row.length-1 || i===0 || j===3 && (i===1 || i===6) ? jade : white;
      shell([x+w/2,-1.436,1.84+j*.2],[
        [w-.009,.192,.03,-.02,.08,rim],
        [w-.025,.173,.025,.031,.19,paint,4],
        [w-.048,.152,.025,.084,.46,paint,4],
        [w-.072,.128,.02,.094,PI/2,paint,size===6?0:4]
      ],top,3);
      x+=w;
    });
  });

  // 鼠标与连线
  part = 0;
  block([2.22,-1.62,1.52],.57,.842,.115,.25,.048,deep,top);
  block([2.22,-1.50,1.52],.58,.854,.232,.25,.115,white,top);
  block([2.22,-1.386,1.38],.014,.19,.018,.006,.005,gap,top);
  block([2.22,-1.388,1.365],.077,.19,.104,.038,.036,jade,top);
  function cable(at) {
    const start = vertices.length/12;
    for(let i=0;i<=56;i++){
      const t = i/56;
      const [x,z] = at(t), [nx,nz] = at(t+.001);
      const a = Math.atan2(nz-z,nx-x);
      for(let j=0;j<10;j++){
        const b = j*PI/5;
        const u = cos(b)*sin(a), v=sin(b), w=-cos(b)*cos(a);
        parts.push(part);
        vertices.push(x+.037*u,-1.593+.037*v,z+.037*w,u,v,w,.04,.33,.34,0,0,0);
        const k=start+i*10+j,l=start+i*10+(j+1)%10;
        if(i) indices.push(k,k-10,l,l,l-10,k-10);
      }
    }
  }
  cable(t=>[1.3+2.42*t-.84*t*t, -.26-1.3*t+1.57*t*t]);
  cable(t=>[2.88+.74*t-3.46*t*t+2.06*t*t*t, .01+1.84*t-2.39*t*t+1.73*t*t*t]);
  // 阴影只落在地面上，透明处保留网页的背景
  shell([0,-1.69,0],[[12,12,.01,0,PI/2,0,1]],top,1);

  // 显示器用单独的纹理。仅在字符变化时重绘，旋转、遮挡和拆解都由屏幕网格处理。
  const messages = [
    ['whoami', 'Azi36', '读作「矮子」'],
    ['ls', '博客  产品', '游戏  音乐', 68],
    ['ping', 'pong!'],
    ['cat 灵感.md', '先把网站', '做完。', 68],
    ['pwd', '/home/azi36', '摸鱼中', 62]
  ];
  const responses = {
    name: ['whoami','矮子','哎呦喂～'],
    hello: ['hello','你好呀！','欢迎光临'],
    avatar: ['ping','pong!']
  };
  let reaction;
  const monitor = document.createElement('canvas');
  monitor.width = 512;
  monitor.height = 360;
  const crt = monitor.getContext('2d', {alpha:false, willReadFrequently:!gl});
  const typeface = 'Consolas, "Cascadia Mono", "Microsoft YaHei", monospace';
  const launchers = [...document.querySelectorAll('.launchers button')];
  const hint = document.querySelector('.desk-hint');
  const detail = hint.querySelector('a');
  const dismiss = hint.querySelector('button');
  const splitKey = document.querySelector('.split-key');
  let app = null, started = 0;
  // 在屏幕纹理上画五个小程序的开场。只在画面变化时上传，静止后复用纹理。
  function drawApp(key, progress) {
    const t = 1 - (1 - progress) ** 3;
    crt.save();
    crt.fillStyle = '#03151d';
    crt.fillRect(0,0,512,360);
    crt.fillStyle = '#e3fffc';
    crt.font = 'bold 50px ' + typeface;
    crt.fillText(app.getAttribute('aria-label'), 59, 90);
    crt.lineWidth = 9;
    crt.lineCap = 'round';
    crt.strokeStyle = crt.fillStyle = '#50f5db';
    if (key === 'design') {
      ['#ffac8a','#ff81af','#b295ff','#789eff','#50f5db'].forEach((color,i) => {
        crt.fillStyle = color;
        crt.fillRect(58 + i*81, 140, 74, 131*Math.min(1,t*(1.8-i*.2)));
      });
    } else if (key === 'chain') {
      crt.fillRect(110,195,292*t,9);
      for (let i=0;i<3;i++) {
        const w = Math.min(88,Math.max(0, (t*3-i)*88));
        crt.fillStyle = '#123658';
        crt.fillRect(111+i*144-w/2,200-w/2,w,w);
        if (w) crt.strokeRect(111+i*144-w/2,200-w/2,w,w);
      }
    } else if (key === 'im') {
      crt.beginPath();
      crt.arc(362,174,37,0,2*PI);
      crt.fillStyle = '#ffc592';
      crt.fill();
      crt.fillStyle = '#799eff';
      crt.fill(new Path2D('M53 254L183 132L318 254Z'));
      crt.fillStyle = '#53eedd';
      crt.fill(new Path2D('M196 254L298 171L449 254Z'));
      crt.fillRect(56,275,396*t,9);
    } else if (key === 'screen') {
      crt.setLineDash([18,12]);
      crt.strokeRect(66,133,327*t,140*t);
      crt.setLineDash([]);
      crt.translate(66+327*t,133+140*t);
      crt.fillStyle = '#ffb58e';
      crt.fill(new Path2D('M-14 -23L46 3L21 9L9 34Z'));
    } else {
      crt.fillText('> '+ 'ls -a'.slice(0,Math.ceil(progress*9)),60,183);
      if (progress>.6) crt.fillText('src  docs  _',60,260);
    }
    crt.restore();
  }
  let monitorPixels, textKey, message = 0, brightness = 1, page = 0, reading = 0;
  function updateScreen() {
    if (app) {
      const step = reduced.matches ? 18 : Math.min(18,Math.floor((time-started)*16));
      const key = app.dataset.app + step;
      if (textKey === key) return;
      textKey = key;
      brightness = message = 1;
      drawApp(app.dataset.app, step/18);
    } else {
      if (!drawMessage()) return;
    }
    if (gl) {
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,monitor);
      gl.generateMipmap(gl.TEXTURE_2D);
    } else {
      monitorPixels = crt.getImageData(0,0,monitor.width,monitor.height).data;
    }
  }
  function drawMessage() {
    const [cmd,first,second,size] = reaction || messages[page];
    const progress = reduced.matches ? 3 : reading;
    // 先熄灭，再切换内容。两条渲染路径的每一帧只绘制一种内容。
    const start = 1.46, end = 5.4;
    message = Number(progress>=start && progress<end);
    brightness = Math.min(1, Math.abs(progress-start)/.12, Math.abs(progress-end)/.12);
    if (!message) return;
    const chars = Math.min(cmd.length, Math.max(0, Math.floor((progress-1.56)*11)));
    const done = progress > 1.74 + cmd.length/11;
    const key = [first,chars,done].join('/');
    if (textKey===key) return;
    textKey = key;
    crt.fillStyle = '#000';
    crt.fillRect(0,0,monitor.width,monitor.height);
    crt.textBaseline = 'middle';
    crt.shadowColor = '#00dbc9';
    crt.shadowBlur = 11;
    function line(text, y, size, color) {
      crt.fillStyle = color;
      crt.font = 'bold '+size+'px '+typeface;
      crt.fillText(text,60,y,398);
    }
    const y = second ? 89 : 120;
    line('$ '+cmd.slice(0,chars)+(done ? '' : '_'),y,60,'#53f2d9');
    if (done) {
      line(first,y+98,size || (second ? 76 : 94),'#dbfff9');
      if (second) line(second,270,size || 62,'#bafff8');
    }
    crt.shadowBlur = 0;
    return true;
  }

  // 一些内嵌浏览器禁用 WebGL。沿用同一组顶点、索引与交互，在较小的
  // 深度缓冲中画三角形。每帧只投影一次，省略玻璃反射等逐像素光照。
  function softwareRenderer() {
    const context = canvas.getContext('2d');
    const decal = ctx.getImageData(0,0,label.width,label.height).data;
    const v = new Float32Array(vertices);
    const faces = new Uint32Array(indices);
    const screen = new Float32Array(parts.length * 6);
    let image, depth;
    return (horizontal,vertical,gx,gy,blinkAmount) => {
      const { width, height } = canvas;
      if (!image || image.width !== width) {
        image = context.createImageData(width,height);
        depth = new Float32Array(width*height);
      }
      const pixels = image.data;
      pixels.fill(0);
      depth.fill(-Infinity);
      const night = dark();
      const sx = sin(horizontal), cx = cos(horizontal), sy = sin(vertical), cy = cos(vertical);
      const scale = width / (7.38*(1+.17*split));
      for (let i=0, j=0, k=0; i<parts.length; i++,j+=12,k+=6) {
        const id = parts[i];
        const key = id>=5 && id<200;
        const pulse = key ? Math.max(0,cos(time*2.5+id*7.05))**14 : 0;
        const x = v[j];
        const y = v[j+1]+.37+split*(id>=1 && id<=4 ? .33 : key ? .16 : 0)-.035*pulse;
        const z = v[j+2]-.44+split*(id===1 ? -1.75 : id===2 ? 1.06 : id===3 ? 1.8 : id>=5 ? .36 : 0);
        const turn = x*sx+z*cx;
        const distance = y*sy+turn*cy;
        const zoom = 1/(1-distance/19);
        screen[k] = width/2 + scale*zoom*(x*cx-z*sx);
        screen[k+1] = height/2 - scale*zoom*(y*cy-turn*sy);
        screen[k+2] = zoom;
        const nx=v[j+3], ny=v[j+4], nz=v[j+5], r=v[j+6], g=v[j+7], b=v[j+8];
        const light = .69-.09*nx+.28*ny+.25*nz;
        const rim = (1-Math.min(1,Math.abs(nx*sx*cy+ny*sy+nz*cx*cy)))**3;
        if (night) {
          const silver = light*r*r*r;
          const glow = Math.max(0,g-r)*light + rim*.22 + .35*pulse + .17*Math.max(0,nx);
          screen[k+3] = 92*silver + 24*glow + rim*44;
          screen[k+4] = 108*silver + 224*glow;
          screen[k+5] = 132*silver + 210*glow;
        } else {
          screen[k+3] = 255*r*light;
          screen[k+4] = 255*g*light;
          screen[k+5] = 255*b*light;
        }
      }
      for(let i=0;i<faces.length;i+=3) {
        const a=faces[i]*6, b=faces[i+1]*6, c=faces[i+2]*6;
        const material = v[c*2+11];
        if(material===1) continue;
        const x=screen[a], y=screen[a+1], dx=screen[b]-x, dy=screen[b+1]-y;
        const ex=screen[c]-x, ey=screen[c+1]-y, area=dx*ey-dy*ex;
        if(Math.abs(area)<.002) continue;
        const x0=Math.max(0, Math.ceil(x+Math.min(0,dx,ex)));
        const y0=Math.max(0, Math.ceil(y+Math.min(0,dy,ey)));
        const x1=Math.min(width-1, Math.floor(x+Math.max(0,dx,ex)));
        const y1=Math.min(height-1, Math.floor(y+Math.max(0,dy,ey)));
        for(let py=y0;py<=y1;py++) {
          let u=((x0-x)*ey-(py-y)*ex)/area, w=((py-y)*dx-(x0-x)*dy)/area;
          for(let px=x0;px<=x1;px++,u+=ey/area,w-=dy/area) {
            const t=1-u-w;
            if(u<0 || w<0 || t<0) continue;
            const index=py*width+px, z=t*screen[a+2]+u*screen[b+2]+w*screen[c+2];
            if(z<=depth[index]) continue;
            depth[index]=z;
            const p=index*4;
            pixels[p+3]=255;
            if(material===2 || material===3) {
              const s=(t*screen[a+2]*v[a*2+9]+u*screen[b+2]*v[b*2+9]+w*screen[c+2]*v[c*2+9])/z;
              const h=(t*screen[a+2]*v[a*2+10]+u*screen[b+2]*v[b*2+10]+w*screen[c+2]*v[c*2+10])/z;
              if(material===3) {
                const d=4*((h*159|0)*512+(s*511|0));
                pixels[p]=night?160-decal[d]*.4:decal[d];
                pixels[p+1]=night?222-decal[d]*.6:decal[d+1];
                pixels[p+2]=night?235-decal[d]*.6:decal[d+2];
                continue;
              }
              if (message) {
                const at=4*((h*(monitor.height-1)|0)*monitor.width+(s*(monitor.width-1)|0));
                pixels[p]=2+monitorPixels[at]*brightness;
                pixels[p+1]=16+monitorPixels[at+1]*brightness;
                pixels[p+2]=20+monitorPixels[at+2]*brightness;
                continue;
              }
              const X=Math.abs(((s-.5)*1.43-gx)*40), Y=(h-.5-gy)*40;
              const eye=Math.max(Math.abs(X-9)-2, Math.abs(Y+2)-Math.max(.5,blinkAmount*4));
              const smile=Math.min(Math.max(X-3,Math.abs(Y-7)-1),Math.max(Math.abs(X-4)-1,Math.abs(Y-5)-1),
                Math.max(Math.abs(X-5)-1,Math.abs(Y-3)-1));
              const d=Math.min(eye,smile);
              const light=brightness*(d<=0 ? 1 : .46*Math.exp(-.55*d));
              pixels[p]=5+92*light;
              pixels[p+1]=28+230*light;
              pixels[p+2]=34+214*light;
            } else {
              for(let channel=0;channel<3;channel++) {
                pixels[p+channel]=t*screen[a+3+channel]+u*screen[b+3+channel]+w*screen[c+3+channel];
              }
            }
          }
        }
      }
      context.putImageData(image,0,0);
    };
  }

  function gpuRenderer() {
    const labels = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,labels);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,label);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,monitor);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(gl.getUniformLocation(program,'phosphor'),1);
    const messageLevel = gl.getUniformLocation(program,'message');
    const intensity = gl.getUniformLocation(program,'brightness');
    function upload(target,data){
      gl.bindBuffer(target,gl.createBuffer());
      gl.bufferData(target,data,gl.STATIC_DRAW);
    }
    upload(gl.ARRAY_BUFFER,new Float32Array(vertices));
    upload(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices));
    let byteOffset=0;
    for(const [i,size] of [3,3,3,2,1].entries()){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,48,byteOffset);
      byteOffset+=4*size;
    }
    upload(gl.ARRAY_BUFFER,new Uint8Array(parts));
    gl.enableVertexAttribArray(5);
    gl.vertexAttribPointer(5,1,gl.UNSIGNED_BYTE,false,0,0);
    gl.enable(gl.DEPTH_TEST);
    const count = indices.length;
    const angle = gl.getUniformLocation(program,'angle');
    const gaze = gl.getUniformLocation(program,'gaze');
    const blink = gl.getUniformLocation(program,'blink');
    const state = gl.getUniformLocation(program,'state');
    return (horizontal,vertical,gx,gy,blinkAmount) => {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(state,time,split,dark());
      gl.uniform2f(angle,horizontal,vertical);
      gl.uniform2f(gaze,gx,gy);
      gl.uniform1f(blink,blinkAmount);
      gl.uniform1f(messageLevel,message);
      gl.uniform1f(intensity,brightness);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    };
  }
  const draw = gl ? gpuRenderer() : softwareRenderer();
  vertices.length = indices.length = 0;
  const poster = stage.querySelector('.poster');
  const rest = .56;
  let yaw = rest, pitch = .34, lookX = 0, lookY = 0;
  let frame = 0, previous = 0, time = 0, drag, moved = false;
  let inView = false, split = 0, target = 0, revealTurn = 0;
  let intro = reduced.matches ? 0 : 1, nextChange = 5.5+Math.random()*1.8;
  let velocity = 0, direction = 1;
  const root = document.documentElement;
  const dark = () => root.dataset.theme === 'dark' ? 1 : 0;
  const limit = (n, max) => Math.min(max,Math.max(-max,n));
  const wrap = a => Math.atan2(sin(a),cos(a));

  function setSplit(open, manual) {
    target = Number(open);
    stage.setAttribute('aria-pressed', String(open));
    splitKey.querySelector('span').textContent = open ? '装回电脑' : '拆开电脑';
    // 从正面看，零件沿视线重叠。分离时稍转向侧面，拖动可随时接管。
    if (open && !split) {
      const a = wrap(yaw);
      revealTurn = Math.abs(a)<1 ? (Math.abs(a)<.15 ? direction : Math.sign(a))-a :
        Math.abs(a)>PI-1 ? Math.sign(a)*(PI-1)-a : 0;
    } else if (!manual) revealTurn = 0;
    nextChange = time + (open ? (manual ? 10 : 2.8+Math.random()*1.1) : 9+Math.random()*11);
    invalidate();
  }

  function takeControl() {
    intro = 0;
    velocity = 0;
    nextChange = Math.max(nextChange,time+10);
  }

  function preview(button) {
    app = button;
    started = time;
    textKey = reaction = null;
    reading = 0;
    for (const el of launchers) el.setAttribute('aria-pressed', String(el === app));
    detail.hidden = dismiss.hidden = !app;
    hint.querySelector('span').hidden = !!app;
    if (app) {
      detail.href = 'products/az-' + app.dataset.app + '.html';
      detail.textContent = app.getAttribute('aria-label') + ' · ' + app.dataset.task + ' ↗';
      takeControl();
      if (target) setSplit(false,false);
      if (reduced.matches) yaw = .22;
    }
    invalidate();
  }

  function animate(dt) {
    time += dt;
    if (app) {
      if (!drag) yaw += (.22-wrap(yaw))*(1-Math.exp(-dt*6));
      return;
    }
    // 正面缓慢转动，给终端留出阅读时间；背面加速转过。
    const side = Math.min(1,Math.max(0,(Math.abs(wrap(yaw))-.55)/1.45));
    const speed = .16 + 1.15*side*side*(3-2*side);
    // 轻微自转与指针增量叠加，松手时从当前角速度平滑过渡到自转速度。
    const speedNow = drag ? .045 : speed*(1-split)+.075*split;
    velocity *= Math.exp(-5*dt);
    if (reaction && !drag && reading<5.4) {
      yaw += (.24-wrap(yaw))*(1-Math.exp(-dt*4));
    } else yaw += dt*(direction*speedNow+velocity);
    if (intro) {
      const last = intro;
      intro = Math.max(0,intro-dt/2.8);
      yaw -= .55*(cos(PI*intro)-cos(PI*last));
    }
    yaw = wrap(yaw);
    const orbit = direction*yaw;
    if (!drag && time>=nextChange && (target || (orbit>.15 && orbit<1.16))) {
      setSplit(!target,false);
    }
    // 只在开始打字前等待屏幕转到正面。中途改变视角不重置内容。
    if (reading>1.2 || Math.abs(yaw)<.88) reading += dt;
    if (reading>6.5) {
      reaction = null;
      page = (page+1)%messages.length;
      reading -= 6.5;
    }
  }

  function render() {
    updateScreen();
    const blinkTime = Math.abs(time%4.7-.95);
    const blinkAmount = reduced.matches ? 1 : Math.min(1,blinkTime*9);
    draw(yaw,pitch+.042*sin(time*1.19),lookX-.045*sin(time*1.25),lookY,blinkAmount);
  }
  // 只按可见时长计时，切换标签或滚动离屏后不补跑动画。
  function tick(now) {
    frame = 0;
    if (gl?.isContextLost() || !inView || document.hidden) {
      previous = 0;
      return;
    }
    const elapsed = previous ? now-previous : 0;
    const changing = split !== target;
    const play = !reduced.matches;
    const interval = gl ? (changing || intro || Math.abs(velocity)>.08 || Math.abs(yaw)>1.1 ? 14 : 30) : 49;
    if (play && !drag && elapsed && elapsed<interval) { invalidate(); return; }
    const dt = Math.min(.065,elapsed/1000);
    previous = now;
    if (play) animate(dt);
    if (split!==target) {
      const last = split;
      split += (target-split)*(1-Math.exp(-5*dt));
      if (reduced.matches || Math.abs(target-split)<.002) split = target;
      yaw += revealTurn*(split-last);
    }
    render();
    if (play || split!==target) invalidate();
    else previous = 0;
  }
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const scale = Math.min(2,Math.max(1.3,devicePixelRatio));
    const width = Math.min(gl ? 1200 : 680, 4*Math.ceil(stage.clientWidth*scale/4));
    if (!width || canvas.width === width) return;
    canvas.width = width;
    canvas.height = width * .75;
    invalidate();
  }
  stage.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button!==0 || canvas.hidden) return;
    velocity = intro = 0;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, stamp:e.timeStamp, speed:0};
    moved = false;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!e.isPrimary || canvas.hidden) return;
    if (drag) {
      if (e.pointerId!==drag.id) return;
      const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
      if (!moved && Math.hypot(dx,dy)<5) return;
      if (!moved) {
        if (app) preview(null);
        takeControl();
      }
      moved = true;
      reaction = null;
      revealTurn = 0;
      const delta = -dx * 2*PI/stage.clientWidth;
      yaw = wrap(yaw+delta);
      pitch = .30+limit(pitch-.30+dy/stage.clientHeight*.65,.16);
      const ms = Math.max(1,e.timeStamp-drag.stamp);
      drag.speed += (limit(1000*delta/ms,5)-drag.speed)*(1-Math.exp(-ms/38));
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.stamp = e.timeStamp;
    } else {
      if (reduced.matches || e.pointerType!=='mouse') return;
      lookX = limit((e.offsetX/stage.clientWidth-.5)*.23,.084);
      lookY = limit((e.offsetY/stage.clientHeight-.4)*.16,.05);
    }
    invalidate();
  });
  stage.addEventListener('pointerleave', () => {
    if (lookX || lookY) { lookX = lookY = 0; invalidate(); }
  });
  stage.addEventListener('lostpointercapture', e => {
    if (e.pointerId!==drag?.id) return;
    if (moved && !reduced.matches) {
      velocity = drag.speed*Math.exp(-Math.max(0,e.timeStamp-drag.stamp)/65);
      if (Math.abs(velocity)>.28) direction = Math.sign(velocity);
      nextChange = time+(target ? 7 : 10);
    }
    drag = null;
    invalidate();
  });
  stage.addEventListener('click', e => {
    if (moved && e.detail) { moved = false; return; }
    moved = false;
    if (app) preview(null);
    reaction = null;
    takeControl();
    setSplit(!target,true);
  });
  stage.addEventListener('keydown', e => {
    if (canvas.hidden) return;
    if (e.key === 'ArrowLeft') yaw += PI/8;
    else if (e.key === 'ArrowRight') yaw -= PI/8;
    else if (e.key === 'Home') {
      yaw = rest; pitch = .34;
      setSplit(false,true);
    }
    else return;
    e.preventDefault();
    if (app) preview(null);
    revealTurn = 0;
    takeControl();
    invalidate();
  });

  document.addEventListener('azi:signal',e => {
    if (!inView || !Object.hasOwn(responses,e.detail) || drag) return;
    if (app) preview(null);
    reaction = responses[e.detail];
    reading = 1.46;
    takeControl();
    if (target) setSplit(false,false);
    invalidate();
  });

  resize();
  render();
  if (gl?.isContextLost()) return;
  canvas.hidden = false;
  poster.hidden = true;
  stage.disabled = false;
  splitKey.hidden = false;
  splitKey.addEventListener('click', () => stage.click());
  for (const button of launchers) {
    button.addEventListener('click', () => preview(app === button ? null : button));
  }
  function exitPreview() {
    app?.focus({preventScroll:true});
    preview(null);
  }
  dismiss.addEventListener('click', exitPreview);
  document.addEventListener('keydown', e => {
    // Safari 鼠标点击按钮后焦点可能仍在 body。
    if (app && e.key === 'Escape' && (e.target === document.body || stage.parentElement.contains(e.target))) {
      exitPreview();
    }
  });
  stage.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight Home');
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    invalidate();
  }).observe(stage);
  const observer = new MutationObserver(invalidate);
  observer.observe(root,{attributes:true,attributeFilter:['data-theme']});
  document.addEventListener('visibilitychange', invalidate);
  reduced.addEventListener('change', invalidate);
  canvas.addEventListener('webglcontextlost', () => {
    canvas.hidden = true;
    poster.hidden = false;
    stage.disabled = true;
    splitKey.hidden = true;
    stage.removeAttribute('aria-keyshortcuts');
  });
})();
