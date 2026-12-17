/* 小展品共用一个 WebGL 上下文。每个模型一次绘制，只有进入视口的展品才更新。 */
(() => {
  const faces = [...document.querySelectorAll('.prod[data-p] .prod-face, [data-toy], .console-face')];
  if (!faces.length) return;
  const handheld = !!document.querySelector('.console-face');
  const buffer = document.createElement('canvas');
  const gl = buffer.getContext('webgl2', {alpha:true,antialias:true,powerPreference:'low-power'});
  if (!gl) return;
  const gallery = !!document.querySelector('.prod-face[data-orbit]');
  const size = buffer.width = buffer.height = handheld || gallery ? 768 : document.body.classList.contains('in-game') ? 640 : 384;
  const program = gl.createProgram();
  function attach(type,source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 paint;
    layout(location=3) in float material;
    layout(location=4) in float group;
    uniform vec4 view;
    uniform vec2 motion;
    out vec3 n, tint, pos;
    out vec2 uv;
    flat out float kind;
    mat2 turn(float a) {
      return mat2(cos(a),sin(a),-sin(a),cos(a));
    }
    void main(){
      float t=motion.x, hit=motion.y;
      vec3 p=point;
      n=normal;
      uv=vec2(point.x,point.y-.022)/vec2(2.87,1.724)+.5;
      tint=paint;
      kind=material;
      // 色卡的四片共用转轴。
      if(group>=1. && group<=4.){
        float spread=.42+.075*hit+.026*sin(t*1.23);
        mat2 r=turn(.16-(4.-group)*spread);
        p.xy=r*p.xy+vec2(-.62,-.9);
        n.xy=r*n.xy;
      }
      // 节点和连接杆以中心为原点。连接杆端点始终埋在相邻节点内。
      if(group>=5. && group<13.){
        int i=int(group)-5;
        vec3 dir=2.*vec3(i&1,(i>>1)&1,(i>>2)&1)-1.;
        p+=dir*(.082*hit+.024*sin(t*1.6));
      }
      if(group>=13. && group<=15.) {
        int i=int(group)-13;
        float d=.082*hit+.024*sin(t*1.6);
        p+=sign(p)*d;
        tint*=.92+.18*sin(t*2.+float(i));
      }
      // 机械键、命令光标和图像调节组件。
      if(group>=20. && group<26.){
        float press=pow(max(0.,sin(t*3.6+group*2.35)),6.);
        p.z-=.065*press;
        tint+=vec3(.20,.14,.32)*press;
      }
      if(group==26.) tint*=.62+.38*cos(t*4.);
      if(material==7.) uv=(point.xy+vec2(.10,.04))/vec2(2.31,1.72)+.5;
      if(group==30.) p.z-=.13*hit+.026*sin(t);
      if(group==31.) p.z-=.065*hit+.014*sin(t);
      if(group>=32. && group<=34.) p.z+=.11*hit+.026*sin(t*1.2);
      if(group==33.) p.x+=.11*sin(t*1.12)+.25*hit;
      if(group==34.) p.x-=.13*sin(t*.93)+.23*hit;
      if(group==40.){
        mat2 r=turn(t*.7+hit*.9);
        p.xy=r*(p.xy-vec2(0,.18))+vec2(0,.18);
        n.xy=r*n.xy;
      }
      if(group>=41. && group<=43.){
        mat2 r=turn((42.-group)*(.52+.13*hit+.046*cos(t*2.)));
        p.xy=r*p.xy+vec2((group-42.)*.122,-.89);
        n.xy=r*n.xy;
      }
      if(group==44.) p.y+=.092*sin(2.8*t+2.*sign(p.x))+.1*hit;
      if(group==45.) p.y+=.122*cos(1.8*t+sign(p.x)*2.);
      if(group==47.) {
        p.yz=turn(.18)*(p.yz-vec2(.89,-.03))+vec2(.89,-.03);
        n.yz=turn(.18)*n.yz;
      }
      if(group==46.) p.y+=.147*sin(2.65*t)+.1*hit;
      // Az-Screen 的取景框合焦，图钉沿针轴落下。
      if(group==50.) p.xy*=1.+.014*sin(1.5*t)-.075*hit;
      if(group==51.) p+=vec3(.71,.48,.52)*(.052+.047*sin(1.5*t)-.09*hit);
      if(group==52.) p.y-=.05*hit;
      mat2 yaw=turn(view.x),pitch=turn(view.y),roll=turn(view.z);
      p.xz=yaw*p.xz; n.xz=yaw*n.xz;
      p.yz=pitch*p.yz; n.yz=pitch*n.yz;
      p.xy=roll*p.xy; n.xy=roll*n.xy;
      pos=p;
      p.y+=.044*sin(t*1.35);
      gl_Position=vec4(p.xy/view.w,-p.z*.16,1.-p.z/13.);
    }`);
  attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec3 n,tint,pos;
    in vec2 uv;
    uniform sampler2D lcd;
    flat in float kind;
    out vec4 color;
    void main(){
      vec3 N=normalize(n), V=normalize(vec3(0,0,13)-pos);
      vec3 R=reflect(-V,N);
      float key=max(0.,dot(N,normalize(vec3(-.56,.81,.64))));
      float side=max(0.,dot(N,normalize(vec3(1.,.42,-.22))));
      float edge=pow(1.-max(0.,dot(N,V)),3.);
      float softbox=smoothstep(.73,1.,dot(R,normalize(vec3(-.56,.87,.35))));
      float bar=1.-smoothstep(.12,.2,abs(R.x*.84+.34*R.y+.56));
      float top=smoothstep(.25,.98,R.y);
      float gloss=kind==1. ? .54 : kind==2. ? .92 : .29;
      vec3 base=tint*(.52+.55*key+.16*side+.11*N.y)*(.95+.06*pos.y);
      base+=vec3(.27,.50,.72)*(.16*side+.07*edge);
      base+=gloss*(.50*softbox+.34*bar*(.25+top)+.52*top+.48*edge);
      base+=vec3(.29,.58,.92)*smoothstep(.75,.97,-R.z)*.34;
      if(kind==2.) base+=vec3(.08,.18,.33)*max(0.,-R.y);
      if(kind==3.) base=tint*1.2+vec3(.13)*key;
      if(kind==4.) base=tint*(.86+.32*key)+.06*softbox;
      if(kind==5.) base=tint*(.46+.54*key)+vec3(.06,.12,.19)*edge;
      if(kind==8.) {
        vec3 enamel=mix(vec3(.15,.24,.80),vec3(.26,.65,1.),clamp(.22+uv.y*.71-uv.x*.32,0.,1.));
        float gleam=1.-smoothstep(.0,.8,abs(uv.x-.18+.38*(1.-uv.y)));
        base=enamel*(.65+.48*key)+.15*gleam*vec3(.32,.70,1.)+.15*bar*top+.28*edge;
        base*=1.-.28*exp(-6.*length(uv-vec2(.715,.218)));
      }
      if(kind==6.) {
        vec3 pixels=texture(lcd,clamp(uv,vec2(.001),vec2(.999))).rgb;
        base=pixels*(.97+.03*sin(uv.y*603.))+.11*bar+.05*top;
      }
      if(kind==7.) {
        // 正面 UV 来自模型空间，图案随图稿旋转，山脊采用像素导数柔化边缘。
        vec2 q=clamp(uv,0.,1.);
        float aa=max(.001,min(.013,fwidth(q.x)+fwidth(q.y)));
        base=mix(vec3(1.,.62,.32),vec3(.93,.29,.60),smoothstep(.28,.985,q.y));
        float sun=length((q-vec2(.285,.665))*vec2(1.34,1.));
        base+=vec3(.20,.12,.01)*exp(-6.*sun);
        base=mix(base,vec3(1.,.94,.68),1.-smoothstep(.122-aa,.122+aa,sun));
        float peak= .70-1.30*abs(q.x-.713);
        float hill= .51-1.02*abs(q.x-.293);
        float horizon=max(peak,hill);
        vec3 rock=mix(vec3(.62,.33,.79),vec3(.90,.54,.78),smoothstep(.16,.70,q.y));
        float edgeX=peak>hill?.713:.293;
        rock=mix(rock,vec3(.49,.24,.66),smoothstep(edgeX-aa,edgeX+aa,q.x+.15*(q.y-horizon)));
        base=mix(base,rock,smoothstep(-aa,aa,horizon-q.y));
        float slope=.27+.12*sin(6.*q.x+1.)-.12*abs(q.x-.27);
        base=mix(base,vec3(.43,.21,.62),smoothstep(-aa,aa,slope-q.y));
        float fg=.13+.095*sin(5.*q.x-1.78)+.06*q.x;
        base=mix(base,vec3(.22,.16,.43),smoothstep(-aa,aa,fg-q.y));
        base=base*(.9+.1*key)+.045*bar+.08*top;
      }
      color=vec4(base,1);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.viewport(0,0,size,size);
  const view=gl.getUniformLocation(program,'view'), motion=gl.getUniformLocation(program,'motion');
  const {cos,sin,PI}=Math;
  const silver=0xc2d3e4, dark=0x182039, ink=0x090d21, steel=0x53647e;
  const vertices=[], indices=[];
  let group=0;

  // 带圆角和倒角的实体，最后两个参数用于安装斜向按键与侧面零件。
  function box(x,y,z,w,h,d,r,paint,material=0,angle=0,axis='z') {
    const b=Math.min(r*.78,d*.38,.058);
    const steps = r>=Math.min(w,h)*.49 ? 14 : 5;
    const ring = (steps+1)*4;
    const start=vertices.length/11;
    const ca=cos(angle),sa=sin(angle);
    const red=(paint>>16)/255, green=(paint>>8&255)/255, blue=(paint&255)/255;
    const orient=(u,v,a)=>{
      const f=u*ca-v*sa,g=u*sa+v*ca;
      return axis==='x' ? [a,g,-f] : axis==='y' ? [f,a,-g] : [f,g,a];
    };
    for(let l=0;l<6;l++) {
      const slope=[-PI/2,-PI/4,0,0,PI/4,PI/2][l];
      const radius=r-b*(1-cos(slope));
      const zz=(l>=3 ? 1 : -1)*(d*.5-b)+b*sin(slope);
      for(let i=0;i<ring;i++) {
        const corner=Math.floor(i/(steps+1));
        const a=(corner+i%(steps+1)/steps)*PI*.5;
        const u=(corner===1||corner===2 ? -1:1)*(w*.5-r)+radius*cos(a);
        const v=(corner>=2 ? -1:1)*(h*.5-r)+radius*sin(a);
        const [xx,yy,depth]=orient(u,v,zz);
        const normal=orient(cos(a)*cos(slope),sin(a)*cos(slope),sin(slope));
        vertices.push(x+xx,y+yy,z+depth,...normal,red,green,blue,material,group);
        if(!l) continue;
        const j=start+l*ring+i, k=i===ring-1 ? j-ring+1 : j+1;
        indices.push(j-ring,k-ring,k,j-ring,k,j);
      }
    }
    const end=start+5*ring;
    for(let i=1;i<ring-1;i++) indices.push(start,start+i+1,start+i,end,end+i,end+i+1);
  }
  function disc(x,y,z,r,d,c,m=1,axis='z') {
    box(x,y,z,r*2,r*2,d,r,c,m,0,axis);
  }
  function orb(x,y,z,rx,ry,rz,c,m=0,skirt=false) {
    const start=vertices.length/11, row=49;
    for(let j=0;j<=24;j++){
      const a=PI*j/24, s=sin(a);
      for(let i=0;i<row;i++){
        const b=2*PI*i/(row-1);
        const hem=skirt && j>11;
        const radius=hem ? (j>20 ? Math.cos((j-20)*PI/8) : 1) : s;
        const u=cos(b)*radius,v=cos(a),w=sin(b)*radius;
        const wave=hem ? .115*Math.cos(b*7)*Math.pow(-v,3)*radius : 0;
        vertices.push(x+rx*u,y+ry*v+wave,z+rz*w,u,hem ? (j>20 ? v : 0) : v,w,(c>>16)/255,(c>>8&255)/255,(c&255)/255,m,group);
        if(!i || !j) continue;
        const k=start+j*row+i;
        indices.push(k-row-1,k-row,k,k-row-1,k,k-1);
      }
    }
  }
  const models = {
    aim() {
      // 双层支架、同轴发光环和围绕靶心运行的三颗光球。
      group=0;
      disc(0,-1.12,0,.82,.16,0x141b41,1,'y');
      disc(0,-1.02,0,.72,.084,0x24cfff,3,'y');
      disc(0,-.976,0,.69,.066,0x2445a5,1,'y');
      box(0,-.72,0,.46,.57,.39,.086,steel);
      disc(0,.18,0,1.07,.32,0x254ed0);
      disc(0,.18,.15,1.024,.106,0x99f8ff,1);
      disc(0,.18,.205,.956,.106,ink);
      for(let i=0;i<24;i++) {
        const a=2*PI*i/24;
        box(.923*cos(a),.18+.923*sin(a),.262,.044,i%3===0?.084:.027,.02,.012,0x58dbff,3,a+PI/2);
      }
      for(const [i,col] of [0x29cfff,0x173296,0x6affff,0x11164b,0xff4267].entries()){
        disc(0,.18,.294+i*.058,.819-i*.153,.074,col,i===0||i===2?3:1);
      }
      disc(0,.18,.563,.124,.05,0xffc2af,3);
      group=40;
      for(let i=0;i<3;i++)orb(1.34*cos(i*2.094),.18+1.34*sin(i*2.094),.04,.125,.125,.125,0x42eaff,1);
      return [.48,.24,-.14,1.71];
    },
    ddz() {
      // 按牌根展开，四种花色由独立的圆盘和倒角实体拼出。
      for(let i=0;i<3;i++){
        group=41+i;
        const z=(i-1)*.19, color=i===1?0x191439:0xd11e47;
        box(0,1,z,1.26,1.91,.127,.108,0xe5b05f);
        box(0,1,z+.046,1.213,1.865,.106,.098,0xfff6e9,4);
        for(const side of [-1,1]){
          const x=side*.435,y=1-side*.696;
          box(x,y,z+.102,.157,.157,.023,.013,color,4,PI/4);
        }
        if(i===0) box(0,1,z+.13,.442,.442,.064,.025,color,4,PI/4);
        else {
          const s=i===1?-1:1;
          box(0,1,z+.135,.464,.464,.051,.028,color,4,PI/4);
          for(const sign of [-1,1])disc(sign*.149,1+.145*s,z+.135,.186,.055,color,4);
          if(i===1) box(0,.669,z+.13,.16,.185,.048,.018,color,4);
        }
      }
      for(const sign of [-1,1]){
        group=44;
        const x=sign*1.04,y=sign*.68,z=.52;
        disc(x,y,z,.348,.128,0xdf933f,1);
        disc(x,y,z+.063,.308,.033,sign===1?0x13a58a:0xc92559,4);
        for(let j=0;j<8;j++){
          const a=j*PI/4;
          box(x+.267*cos(a),y+.267*sin(a),z+.088,.093,.083,.018,.014,0xffefc3,4,a);
        }
        disc(x,y,z+.09,.19,.027,0xffc553);
        disc(x,y,z+.109,.131,.024,0xc98835);
      }
      return [-.22,.22,.035,1.76];
    },
    tgf() {
      const oak=0x894022,gilt=0xffae39;
      group=0;
      box(0,-1.02,0,2.17,.197,1.46,.073,oak);
      box(0,-.708,0,1.99,.56,1.27,.053,0xf29b42);
      for(let j=-4;j<=4;j++) box(j*.207,-.715,.642,.168,.395,.06,.012,0xc0642c);
      box(0,-.43,0,2.15,.119,1.43,.044,0xffc26a);
      for(const x of [-.94,.94])for(const z of [-.535,.535])box(x,z>0?.156:.258,z,.105,z>0?1.18:1.413,.1,.02,oak);
      for(let j=-4;j<=4;j++) {
        const col=j%2?0xffeed0:0xeb4436;
        group=47;
        box(j*.268,.89,-.03,.27,1.615,.116,.024,col,0,0,'y');
        group=0;
        box(j*.268,.607,.733,.27,.37,.098,.086,col);
      }
      box(0,1.034,-.816,2.54,.136,.133,.04,oak);
      for(let j=0;j<7;j++){
        const c=[0xffb51a,0xec5232,0xa2c53c][Math.floor(j/2.5)];
        for(const k of [0,1])orb(-.74+j*.245,-.231+k*.127,.473-k*.285,.155,.155,.155,c);
      }
      for(let j=-1;j<2;j++) box(j*.617,-.307,.617,.57,.147,.084,.03,oak);
      group=44;
      for(let j=0;j<2;j++){
        const x=j?1.22:-1.11,y=j?.106:.23;
        disc(x,y,.77,.206,.089,gilt,1);
        disc(x,y,.822,.151,.02,0xdc7f20);
        box(x,y,.844,.12,.12,.018,.022,0xffdd5c,3,PI/4);
      }
      return [.43,.34,-.045,1.87];
    },
    ghost() {
      const pearl=0xf0eaff;
      group=46;
      orb(0,.226,0,.771,.842,.65,pearl,0,true);
      for(const s of [-1,1]){
        orb(.78*s,.029+s*.13,.11,.247,.235,.248,pearl);
        orb(.266*s,.368,.605,.091,.132,.055,0x261857,5);
        orb(.266*s-.019,.412,.658,.025,.034,.016,0xfcffff,3);
        orb(.435*s,.17,.541,.108,.059,.038,0xff7fa5,4);
      }
      for(let j=0;j<7;j++)orb((j-3)*.029,.127+.005*(j-3)**2,.651,.026,.027,.015,0x221446,5);
      group=45;
      for(const [x,y,z,c] of [[-1.05,.74,0,0xffd071],[1.08,-.52,.31,0x64fffa],[.78,1.041,-.28,0xff9dd6]]){
        box(x,y,z,.21,.21,.21,.026,c,1,.785);
        for(const a of [0,PI/2])box(x,y,z,.064,.468,.086,.03,c,3,a);
      }
      return [-.33,.135,-.21,1.53];
    },

    handheld() {
      // 一体机身、肩键、独立摇杆与按键。面板上方一个独立网格作液晶屏。
      const violet=0x7354f4, lilac=0xd3caff, teal=0x42f4ec;
      group=0;
      box(0,0,-.135,4.88,2.32,.46,.47,0x6744d6);
      box(0,0,.045,4.94,2.34,.14,.46,0x26204a,1);
      box(0,0,.151,4.96,2.32,.154,.46,0xb99aff);
      box(0,0,.215,4.93,2.28,.119,.45,lilac);
      for(const sign of [-1,1]){
        // 护边，扳键和防滑齿。
        box(sign*1.849,1.126,-.107,.768,.342,.18,.089,dark,1,0,'y');
        box(sign*1.849,1.216,-.1,.672,.255,.083,.084,violet,1,0,'y');
        for(let j=0;j<5;j++) box(sign*2.465,-.193+j*.106,-.122,.3,.046,.033,.022,dark,0,0,'x');
        for(let j=0;j<4;j++) box(sign*(1.77+j*.101),-.862,.278,.049,.192,.021,.024,0x544d95,5,-sign*.25);
        disc(sign*2.237,.795,.276,.051,.022,0x756cac);
        disc(sign*2.237,.795,.29,.028,.008,dark,5);
      }
      box(0,0,.278,3.206,2.134,.095,.203,0x6652c3);
      box(0,0,.321,3.152,2.082,.068,.181,0x181431,1);
      box(0,.022,.354,2.946,1.8,.032,.107,ink,5);
      box(0,.022,.374,2.87,1.724,.019,.083,ink,6);
      for(let j=0;j<3;j++)disc(-1.286+j*.09,.964,.356,.022,.014,j===0?teal:steel,3);
      box(0,-.947,.36,.363,.035,.014,.017,0x9184d4,3);

      const stick=(x,y,r)=>{
        disc(x,y,.302,r+.064,.072,0x6554b9);
        disc(x,y,.345,r+.033,.066,ink,1);
        disc(x,y,.386,r+.006,.07,violet,1);
        disc(x,y,.445,r-.036,.098,0x26204a,0);
        disc(x,y,.507,r-.074,.033,dark);
        disc(x,y,.526,r-.101,.011,0x403967,5);
      };
      stick(-2,.441,.249);
      stick(2,-.425,.208);
      disc(-2,-.372,.291,.331,.039,0x9482ea);
      for(const a of [0,PI/2]){
        box(-2,-.372,.352,.572,.186,.128,.062,dark,0,a);
        box(-2,-.372,.419,.517,.137,.018,.043,0x423774,0,a);
      }
      disc(-2,-.372,.431,.076,.021,dark,0);
      for(let j=0;j<4;j++){
        const a=j*PI/2;
        const x=2+.211*cos(a),y=.391+.211*sin(a);
        group=0;
        disc(x,y,.296,.142,.039,0x6554b9);
        disc(x,y,.316,.125,.035,ink);
        group=20+j;
        disc(x,y,.387,.109,.141,[0xf74393,teal,violet,0xffac3f][j]);
        disc(x,y,.457,.084,.015,[0xff79af,0x44ded9,0xa893ff,0xfec357][j]);
      }
      group=0;
      for(let j=0;j<8;j++)box(-.436+j*.122,1.159,-.083,.058,.23,.026,.028,dark,5,0,'y');
      box(.91,1.169,-.041,.351,.133,.061,.064,dark,0,0,'y');
      return [-.34,.34,.184,2.79];
    },
    design() {
      const swatches=[
        [0x4a3e98,0x7151e3,0x9778ff,0xbca9ff,0xe8dfff],
        [0x16439e,0x226aff,0x4796ff,0x78baff,0xc0e4ff],
        [0x016194,0x008eb9,0x06bfe1,0x79ecfc,0xbaf9ff],
        [0x03665d,0x00a486,0x0ad4b1,0x5af4d3,0xbaffeb]
      ];
      for(const [i,colors] of swatches.entries()){
        group=i+1;
        const z=(i-1.5)*.145;
        box(0,.93,z,.80,2.62,.14,.11,i===3?0xe2f2ff:0x92aaca);
        box(0,1.185,z+.069,.74,2.04,.014,.048,steel,5);
        colors.forEach((c,k)=>box(0,.389+k*.397,z+.085,.716,.381,.041,.028,c,4));
        for(let k=0;k<3;k++)box(.24-k*.059,-.195,z+.075,.022,.107,.011,.01,steel,5);
      }
      disc(-.026,-.082,.305,.151,.045,dark);
      disc(-.026,-.082,.34,.116,.048,silver);
      disc(-.026,-.082,.37,.06,.026,steel);
      box(-.026,-.082,.386,.083,.017,.01,.008,dark,5,.72);
      return [-.39,.32,-.19,1.83];
    },
    chain() {
      const paint=[0x2069bc,0x77ceff,0x598ffa,0x8de3ff,0x438be2,0x1963cc,0x86ddff,0x3888ff];
      const h=.535;
      for(let i=0;i<8;i++) {
        group=i+5;
        const x=(i&1?1:-1)*h,y=(i&2?1:-1)*h,z=(i&4?1:-1)*h;
        box(x,y,z,.865,.865,.865,.123,paint[i],1);
        if(z>0) {
          box(x,y,z+.427,.65,.65,.026,.098,0x164376,1);
          box(x,y,z+.448,.588,.588,.033,.085,paint[i],0);
          if(i===6) {
            for(const a of [-1,1])for(const b of [-1,1])
              box(x+a*.118,y+b*.118,z+.472,.163,.163,.025,.03,0x1357af,5);
          } else {
            box(x,y-.171,z+.47,.28,.047,.014,.022,0x96ecff,3);
          }
        }
        if(x>0) {
          for(let j=0;j<3;j++) box(x+.433,y-.11+.11*j,z,.425,.045,.021,.02,0x0c407b,5,0,'x');
        }
        if(y>0) {
          box(x,y+.43,z,.61,.61,.017,.084,0x3772bf,0,0,'y');
          box(x,y+.45,z,.54,.54,.036,.068,paint[i],1,0,'y');
        }
      }
      for(const a of [-h,h])for(const b of [-h,h]){
        group=13; disc(0,a,b,.11,.68,0x63eaff,3,'x');
        group=14; disc(a,0,b,.11,.68,0x63eaff,3,'y');
        group=15; disc(a,b,0,.11,.68,0x63eaff,3);
      }
      group=0;
      box(0,0,0,.44,.44,.44,.06,0x52e7ff,3);
      return [.68,.49,-.03,1.94];
    },
    screen() {
      // 两层铝壳、磨砂背板、蓝色釉面和独立悬起的白色取景标记。
      group=0;
      box(-.07,0,-.11,2.48,2.36,.64,.42,0x2542a9,1);
      box(-.07,0,-.384,2.42,2.31,.13,.39,0x366ff0);
      box(-.07,0,-.449,2.14,2.04,.034,.32,0x2237a0);
      for(let j=0;j<5;j++) box(-.07,.22-j*.11,-.48,.66,.048,.03,.024,0x122769);
      box(-.07,0,.141,2.49,2.37,.095,.42,0x162b80);
      box(-.07,0,.221,2.51,2.39,.144,.43,0x78b9ff,1);
      box(-.07,0,.291,2.405,2.286,.114,.389,0x3b71fc,8);
      for(let j=0;j<4;j++) box(1.174,-.52+j*.13,-.12,.324,.063,.023,.028,0x112472,0,0,'x');
      box(-.66,1.183,-.11,.67,.36,.08,.084,0x15216a,0,0,'y');
      group=52;
      box(-.66,1.235,-.11,.515,.28,.113,.075,0x62edff,1,0,'y');
      group=50;
      for(const x of [-1,1]) for(const y of [-1,1]){
        const a=-.07+x*.91,b=y*.855;
        box(a-x*.182,b,.369,.466,.123,.05,.055,0x1744b2);
        box(a,b-y*.18,.373,.123,.46,.053,.055,0x1744b2);
        box(a-x*.182,b,.421,.482,.127,.11,.061,0xf4fbff,4);
        box(a,b-y*.18,.423,.127,.48,.112,.061,0xf4fbff,4);
      }
      group=0;
      // 符号按桌面应用的 A 字折线制作，右下角的圆点由橘红色图钉代替。
      for(const [z,dy,c,m] of [[.378,-.039,0x1b41b2,0],[.443,0,0xf8fcff,4]]){
        box(-.32,.004+dy,z,.196,1.27,.13,.098,c,m,-.439);
        box(.137,.16+dy,z+.002,.196,.924,.13,.098,c,m,.48);
        box(.14,-.163+dy,z+.004,.49,.192,.13,.096,c,m);
      }
      group=51;
      // 在局部坐标里旋出金属针、收腰的钉身与高光帽，再将整组倾斜安装。
      const begin=vertices.length;
      disc(0,0,.26,.045,.658,0xdce5ff,2);
      disc(0,0,.596,.294,.12,0xd12f14);
      disc(0,0,.65,.28,.089,0xff582e,1);
      disc(0,0,.81,.15,.345,0xf6361d,1);
      disc(0,0,.98,.194,.096,0xe5351c);
      disc(0,0,1.062,.252,.157,0xff5839,1);
      orb(0,0,1.127,.217,.217,.045,0xff7654,1);
      const a=.663,b=1.194;
      for(let i=begin;i<vertices.length;i+=11){
        for(const j of [i,i+3]){
          const u=vertices[j],v=vertices[j+1],w=vertices[j+2];
          const x=u*cos(b)+w*sin(b);
          vertices[j]=x*cos(a)-v*sin(a)+(i===j?.394:0);
          vertices[j+1]=x*sin(a)+v*cos(a)-(i===j?.535:0);
          vertices[j+2]=w*cos(b)-u*sin(b)+(i===j?.344:0);
        }
      }
      group=0;
      return [.38,.25,.14,1.84];
    },
    term() {
      group=0;
      box(0,0,-.13,2.48,2.14,.74,.26,0x554099);
      box(0,0,.196,2.5,2.16,.112,.26,dark);
      box(0,0,.29,2.53,2.19,.15,.27,0xb5a3fc);
      box(0,.17,.374,2.24,1.51,.101,.205,0x7969b0);
      box(0,.17,.413,2.135,1.415,.116,.17,0x251f44,1);
      box(0,.17,.478,1.985,1.267,.07,.134,ink,5);
      for(const [j,c] of [0xf67cb0,0xffbf67,0x63eff2].entries()) disc(-.77+j*.156,.631,.524,.043,.013,c,3);
      for(const a of [-1,1]) box(-.33,.11+a*.136,.534,.476,.117,.042,.057,0xafa4ff,3,-a*.73);
      group=26;
      box(.323,-.125,.535,.492,.112,.035,.046,0x9e83ff,3);
      group=0;
      box(0,-.804,.368,2.09,.327,.067,.072,dark);
      for(let j=0;j<6;j++){
        group=20+j;
        box(-.841+j*.331,-.804,.452,.285,.207,.146,.04,j===5?0x63e4de:j%2?0xc1b4ff:0x9278f4);
      }
      group=0;
      for(let j=0;j<7;j++)box(1.24,-.32+j*.116,-.095,.393,.054,.019,.021,ink,5,0,'x');
      for(let j=0;j<2;j++)box(-.62+j*1.24,1.09,-.1,.67,.26,.056,.057,dark,0,0,'y');
      return [.48,.28,.145,1.89];
    },
    im() {
      // 三层实体图稿，前板内嵌风景，裁切角标和调色滑块各占独立的深度。
      group=30;
      box(.13,.08,-.56,2.53,1.95,.17,.20,0x7556b8,0,.10);
      box(.13,.08,-.48,2.48,1.90,.055,.18,0xd7c7ff,0,.10);
      group=31;
      box(.025,.04,-.24,2.52,1.94,.16,.20,0xd475a8,0,.048);
      box(.025,.04,-.16,2.47,1.89,.055,.18,0xffb6dc,0,.048);
      group=0;
      box(-.10,-.04,.10,2.55,1.96,.242,.19,0xb13c77);
      box(-.10,-.04,.205,2.55,1.96,.12,.19,0xff98bd);
      box(-.10,-.04,.265,2.47,1.88,.069,.16,0xffdae7);
      box(-.10,-.04,.30,2.31,1.72,.058,.114,0xffffff,7);
      // 裁剪标记不与画面共面，旋转时不抢占同一个深度值。
      for(const x of [-1,1]) for(const y of [-1,1]){
        if(x===1 && y===-1) continue;
        const cx=-.10+x*1.026, cy=-.04+y*.74;
        box(cx-x*.132,cy,.355,.327,.067,.041,.023,0xfff9f9,4);
        box(cx,cy-y*.136,.358,.067,.329,.048,.024,0xfff9f9,4);
      }
      group=32;
      box(.67,-.627,.454,1.27,.768,.178,.145,0x502549);
      box(.67,-.627,.546,1.259,.749,.074,.142,0x873967);
      box(.67,-.627,.58,1.208,.693,.06,.118,0x371b42,5);
      for (let j=0;j<2;j++) {
        group=32;
        const y=j?-.755:-.495, x=j?.88:.47;
        const col=j?0xffbc71:0xff80b4;
        box(.67,y,.626,.943,.068,.049,.033,0x875581);
        box(.67,y,.651,.918,.026,.02,.012,col,3);
        group=33+j;
        disc(x,y,.7,.114,.104,col);
        disc(x,y,.749,.083,.031,0xfff5e9,4);
      }
      group=0;
      return [-.49,.25,-.135,2.04];
    }
  };

  // 掌机屏幕使用独立像素画布，在 GPU 上随面板做透视和遮挡。
  function cartridge(){
    const lcd=document.createElement('canvas');
    lcd.width=160; lcd.height=96;
    const c=lcd.getContext('2d');
    const sky=c.createLinearGradient(0,0,0,96);
    sky.addColorStop(0,'#141448'); sky.addColorStop(.67,'#5529a2'); sky.addColorStop(1,'#ff65b5');
    const sprite=[
      '...WWWW...','..WWWWWW..','.WWWWWWWW.','.WWWWWWWW.','.WWBWWBWW.',
      '.WWBWWBWW.','WPPWWWWPPW','WWWBBBBWWW','.WWWBBWWW.','.WWWWWWWW.',
      '.W.WWW.WW.'
    ];
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,param,gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    const rect=(x,y,w,h,color)=>{ c.fillStyle=color; c.fillRect(Math.floor(x),Math.floor(y),w,h); };
    let previous=-1;
    return (t,hot)=>{
      const frame=Math.floor(t*16);
      if(frame===previous) return;
      previous=frame;
      rect(0,0,160,96,sky);
      for(let i=0;i<24;i++){
        const x=(160+i*71-t*(i%2+1)*4%160)%160, y=i*17%67+4;
        rect(x,y,1,1,i%2?'#99ddff':'#fff');
        if(i%5===1 && sin(t+i)>.1){rect(x-1,y,3,1,'#ffe791');rect(x,y-1,1,3,'#ffe791');}
      }
      for(let i=0;i<22;i++){
        const x=(i*8+176-t*7%176)%176-8, y=52+i*11%23;
        rect(x,y,8,40,'#291960');
        rect(x+2,y+4,2,2,'#8143b6');
      }
      for(let i=0;i<10;i++){
        const x=(i*18+180-t*17%180)%180-18;
        const y=74+i*17%8;
        rect(x,y,18,30,'#100b36');
        rect(x,y,18,2,'#64ffff');
        rect(x+3,y+5,4,2,'#8547b9');
      }
      const y=32+sin(t*2.7)*5-hot*10;
      const palette={W:'#efffff',B:'#131340',P:'#ff76aa'};
      sprite.forEach((row,i)=>[...row].forEach((v,j)=>{
        if(v!=='.') rect(59+j*4,y+i*4,4,4,palette[v]);
      }));
      for(let j=0;j<3;j++){
        const x=11+12*j;
        ['0110110','1111111','1111111','0111110','0011100','0001000'].forEach((row,i)=>{
          for(let k=0;k<7;k++)if(row[k]==='1')rect(x+k,9+i,1,1,'#ff6298');
        });
      }
      for(let i=0;i<4;i++) {
        const x=111+i*10,y=37+sin(t*2+i)*6;
        rect(x,y,6,8,'#ff8b25');rect(x+1,y-1,4,8,'#ffed71');rect(x+1,y,1,5,'#fff');
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,lcd);
    };
  }
  const screen=handheld ? cartridge() : null;
  const items=faces.map(face=>{
    const card=face.closest('.prod, .handheld, .play, .stage-prop');
    const hero=face.classList.contains('console-face');
    const name=hero ? 'handheld' : face.dataset.toy || card.dataset.p;
    const offset=indices.length, camera=models[name]();
    const canvas=hero ? buffer : document.createElement('canvas');
    if(!hero) canvas.width=canvas.height=face.matches('.stage-prop, [data-orbit]') ? size : 384;
    const ctx=hero ? null : canvas.getContext('2d');
    face.append(canvas);
    const item={face,card,ctx,camera,offset,count:indices.length-offset,active:false,x:0,y:0,hot:0};
    if (face.hasAttribute('data-orbit')) {
      bindOrbit(item);
      return item;
    }
    card.addEventListener('pointermove',e=>{
      if(e.pointerType!=='mouse') return;
      const rect=card.getBoundingClientRect();
      item.x=(e.clientX-rect.left)/rect.width-.5;
      item.y=(e.clientY-rect.top)/rect.height-.5;
    });
    card.addEventListener('pointerleave',()=>{item.x=item.y=0;});
    return item;
  });
  function upload(target,array) {
    gl.bindBuffer(target,gl.createBuffer());
    gl.bufferData(target,array,gl.STATIC_DRAW);
  }
  upload(gl.ARRAY_BUFFER,new Float32Array(vertices));
  upload(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices));
  let offset=0;
  [3,3,3,1,1].forEach((n,i)=>{
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,offset);
    offset+=n*4;
  });
  vertices.length=indices.length=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0, last=0;

  // 产品展台在三维相机上旋转，首页和游戏沿用各自的悬停响应。
  function bindOrbit(item) {
    const { face,card } = item;
    const orbit = item.orbit = { angle:0, pitch:0, drag:null, turn:0, lift:0 };
    face.classList.add('interactive');
    face.tabIndex = 0;
    face.setAttribute('role','group');
    const label=card.dataset.p==='screen'?'Az-Screen':'Az-'+card.dataset.p;
    face.setAttribute('aria-label', label+' 三维模型，可拖动或用方向键旋转，回车复位');
    face.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      face.setPointerCapture(e.pointerId);
      orbit.drag = { x:e.clientX, y:e.clientY, turn:orbit.angle, lift:orbit.pitch };
      face.classList.add('grabbing');
    });
    const limit = p => Math.min(.88, Math.max(-1.08, p));
    face.addEventListener('pointermove', e => {
      if (!orbit.drag || !face.hasPointerCapture(e.pointerId)) return;
      const ratio = 4.5 / face.offsetWidth;
      orbit.angle = orbit.drag.turn - (e.clientX - orbit.drag.x) * ratio;
      orbit.pitch = limit(orbit.drag.lift + (e.clientY - orbit.drag.y) * ratio * .55);
      request();
    });
    face.addEventListener('lostpointercapture', () => {
      orbit.drag = null;
      face.classList.remove('grabbing');
    });
    face.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') orbit.angle += PI/8;
      else if (e.key === 'ArrowRight') orbit.angle -= PI/8;
      else if (e.key === 'ArrowUp') orbit.pitch = limit(orbit.pitch - .2);
      else if (e.key === 'ArrowDown') orbit.pitch = limit(orbit.pitch + .2);
      else if (e.key === 'Enter' || e.key === 'Home') orbit.pitch = orbit.angle = 0;
      else return;
      e.preventDefault();
      request();
    });
  }
  function paint(item,now,dt) {
    const {card,ctx,camera,face}=item;
    const [azimuth,pitch,roll,scale]=camera;
    item.start ??= now;
    const t=reduced.matches ? 0 : (now-item.start)*.001;
    const target=Number(!reduced.matches && (item.orbit ? face : card).matches(':hover,:focus-within'));
    const blend = 1-Math.exp(-dt*10);
    item.hot += (target-item.hot)*blend;
    item.yaw = (item.yaw||0)*(1-blend)+item.x*target*blend;
    item.tilt = (item.tilt||0)*(1-blend)+item.y*target*blend;
    const orbit=item.orbit;
    if (orbit) {
      const weight = reduced.matches || orbit.drag ? 1 : blend;
      orbit.turn += (orbit.angle-orbit.turn)*weight;
      orbit.lift += (orbit.pitch-orbit.lift)*weight;
    }
    const pixels=ctx ? ctx.canvas.width : size;
    gl.viewport(0,0,pixels,pixels);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(view,azimuth+(orbit?.turn || 0)+.13*sin(t*.75)-.6*item.yaw,
      pitch+(orbit?.lift || 0)+.045*sin(t)-.38*item.tilt,
      roll+.032*sin(t*.72),scale+.06*item.hot);
    gl.uniform2f(motion,t,item.hot);
    if(screen && !ctx) screen(t,item.hot);
    gl.drawElements(gl.TRIANGLES,item.count,gl.UNSIGNED_INT,item.offset*4);
    if(ctx) {
      ctx.clearRect(0,0,pixels,pixels);
      ctx.drawImage(buffer,0,size-pixels,pixels,pixels,0,0,pixels,pixels);
    }
    const poster=face.querySelector('img');
    if(!poster.hidden) poster.hidden=true;
  }
  function request() {
    if(!frame && !document.hidden && !gl.isContextLost() && items.some(it=>it.active))
      frame=requestAnimationFrame(draw);
  }
  function draw(now) {
    frame=0;
    if(document.hidden || gl.isContextLost() || document.querySelector('dialog[open]')) return;
    const dt=Math.min(.1,(now-last)*.001);
    if(!reduced.matches && dt<.032) {request();return;}
    last=now;
    // 小画布先从共享缓冲区取走各自的帧，掌机最后留在可见的 WebGL 画布上。
    for(const item of items) if(item.active && item.ctx) paint(item,now,dt);
    if(handheld && items[0].active) paint(items[0],now,dt);
    if(!reduced.matches) request();
  }
  const io=new IntersectionObserver(entries=>{
    for(const e of entries) items.find(i=>i.face===e.target).active=e.isIntersecting;
    request();
  },{rootMargin:'80px'});
  for(const it of items)io.observe(it.face);
  document.addEventListener('visibilitychange',request);
  reduced.addEventListener('change',request);
  document.addEventListener('close',request,true);
  buffer.addEventListener('webglcontextlost',()=>{
    io.disconnect();
    for(const it of items) {
      if(it.orbit) {
        it.face.classList.remove('interactive','grabbing');
        for(const attr of ['role','tabindex','aria-label']) it.face.removeAttribute(attr);
      }
      it.face.querySelector('img').hidden=false;
      it.face.querySelector('canvas')?.remove();
    }
  });
})();
