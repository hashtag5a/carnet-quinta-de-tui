/* Corre, que empeza: o xogador chega tarde ao partido e corre pola Tui de verdade, da Catedral á porta azul do Gustavo Rodríguez.
   Lo abre openGame() en docs/index.html: gameCorre(g, cv, W, H, logos, spr, end) acaba llamando a end(puntos, segundos).

   El fondo es un dibujo por tramo (juegos/corre/1..10.webp) convertido en calle: un sombreador reparte cada punto entre suelo,
   dos paredes y fondo, y lo mueve según su distancia. Todo se mide en "alturas de cámara": el corredor mide unas 0,5.
   Un punto (X, altura Y, distancia Z) sale en pantalla en x = fuga + X/Z, y = horizonte + (1-Y)/Z, con el ancho como unidad. */
(function(root){
'use strict';
const SND=root.SND, DIR='juegos/corre/';
const LANE=.36, HOR=.5, FAR=13;              // separación entre carriles, altura del horizonte, distancia a la que aparecen las cosas
const TIME=73, LEN=36;                       // segundos hasta el pitido inicial y largo de cada tramo
const V0=4.5, V1=6.2;                        // velocidad al salir y al llegar
const JUMP=.64, JH=.46, SLIDE=.62;           // salto (segundos, altura) y agachada

/* vx, vy: punto de fuga del dibujo · l, r: paredes · b: distancia del fondo · go: cuánto se avanza dentro del dibujo · sm: hasta dónde el suelo del dibujo está libre
   esc: escaleras [desde, hasta, media anchura] · ve: lado que se deja despejado para que se vea el sitio · lado: qué se pasa a los lados */
const TRAMOS=[
  {n:'A Catedral',        vx:.50,vy:.60, l:1.3,r:1.3,b:5.3, go:1.6, sm:4,   esc:[-2,9,2],    lado:['valla'], cosas:['conos','valla','maceta']},
  {n:'As escaleiras',     vx:.50,vy:.62, l:1.3,r:1.1,b:5.5, go:1.6, sm:3.2, esc:[2,13,.62],  lado:['valla'], cosas:['maceta','conos','valla']},
  {n:'O palco',           vx:.45,vy:.82, l:1.15,r:1.3,b:8,  go:1.4, sm:3,   ve:1,            lado:['valla','banco'], cosas:['mesa','conos','maceta','mesa']},
  {n:'A igrexa branca',   vx:.52,vy:.61, l:.90,r:1.1,b:25,  go:2.2, sm:14,  ve:1,            lado:['farola','valla','palmera'], cosas:['valla','maceta','conos']},
  {n:'O Seminario',       vx:.51,vy:.636,l:.84,r:.86,b:25,  go:2.4, sm:14,  ve:1,            lado:['banco','farola','valla','palmera'], cosas:['maceta','valla','cajas','conos']},
  {n:'Os cabalos',        vx:.50,vy:.55, l:.75,r:.92,b:5,   go:1.6, sm:4,   ve:-1,           lado:['farola','valla'], cosas:['conos','valla','maceta']},
  {n:'O parque e a piscina',vx:.49,vy:.60,l:.62,r:.62,b:25, go:2.6, sm:14,  ve:-1, esc:[1,12,.55], lado:['platano','valla','platano','banco'], cosas:['valla','saco','cajas','conos']},
  {n:'O xardín',          vx:.51,vy:.64, l:.95,r:.95,b:3.4, go:1.3, sm:2.7, lado:['seto','valla','seto'], cosas:['maceta','saco','conos']},
  {n:'O pavillón',        vx:.45,vy:.70, l:1.6,r:1.45,b:5.5,go:1.9, sm:4,   lado:['valla'], cosas:['conos','saco','cajas','valla']},
  {n:'A porta azul',      vx:.72,vy:.70, l:1.1,r:.55,b:12,  go:1.6, sm:3.6, lado:['valla'], cosas:['saco','conos','cajas']}
];
/* Pasamanos de aceiro do medio das escaleiras de Galerías (dous tramos, como na foto): parte a escalera en dos; saltando encima se baja patinando */
const VARAS=[[LEN+2.4,LEN+6.7],[LEN+8.5,LEN+12.8]], VH=.4;
const PORTA={x:-1.46,z:4.17};                // la puerta azul dentro del último dibujo
/* Recortes de cosas.webp y tamaño (ancho) en alturas de cámara */
const REC={farola:[0,0,124,460],platano:[128,0,376,460],cipres:[508,0,136,460],maceta:[648,0,286,300],cajas:[938,0,178,300],conos:[0,464,300,276],mesa:[304,464,300,271],saco:[608,464,300,241],valla:[912,464,300,238],palmera:[0,744,300,204],banco:[304,744,300,168],seto:[608,744,300,139]};
const ANCHO={farola:.40,platano:1.5,cipres:.52,palmera:.8,banco:.62,seto:.95, conos:.27,valla:.31,saco:.27, maceta:.36,mesa:.40,cajas:.27};
const BAIXO={conos:1,valla:1,saco:1};        // se saltan; las demás hay que rodearlas
const SW=370, SH=420;                        // celda de corredor.webp: 3 de carrera, salto, agachada, tropiezo

/* ---------- recorrido ---------- */
/* Filas de obstáculos y balones de toda la carrera. Siempre queda al menos un carril libre o que se salva saltando o agachándose. */
function route(rnd){
  rnd=rnd||Math.random; const total=TRAMOS.length*LEN, it=[]; let d=17, free=1;
  const pick=a=>a[Math.floor(rnd()*a.length)];
  while(d<total-9){
    if(d>VARAS[0][0]-4&&d<VARAS[1][1]+1){ for(const V of VARAS){ for(let q=V[0]+.7;q<V[1];q+=.72) it.push({d:q,l:1,k:'balon',y:VH+.1}); } const L=pick([0,2]); for(let i=0;i<6;i++) it.push({d:VARAS[i<3?0:1][0]+1+(i%3)*.72,l:i<3?L:2-L,k:'balon',y:.14}); d=VARAS[1][1]+4.5; free=1; continue; }
    const p=d/total, T=TRAMOS[Math.min(TRAMOS.length-1,Math.floor(d/LEN))], altas=T.cosas.filter(c=>!BAIXO[c]), baixas=T.cosas.filter(c=>BAIXO[c]);
    const gap=9.2-2.6*p, r=rnd(); let next=Math.max(0,Math.min(2,free+pick([-1,0,1])));
    const n=r<.34-.2*p?1:2, others=[0,1,2].filter(l=>l!==next).sort(()=>rnd()-.5).slice(0,n);
    others.forEach(l=>it.push({d,l,k:rnd()<.3||!altas.length?pick(baixas):pick(altas)}));
    let arc=0; const q=rnd();
    if(d>40&&q<.2+.2*p){ it.push({d,l:next,k:pick(baixas)}); arc=1; }
    else if(d>70&&q<.36+.28*p){ it.push({d,l:next,k:'pancarta'}); }
    const m=5; for(let i=0;i<m;i++){ const o=(i-(m-1)/2)*.72; it.push({d:d+o,l:next,k:'balon',y:arc?.14+Math.max(0,1-(o/1.7)*(o/1.7))*.44:.14}); }
    free=next; d+=gap;
  }
  return it.sort((a,b)=>a.d-b.d);
}

/* ---------- fondo ---------- */
const VS='attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FS=`precision highp float; varying vec2 v; uniform sampler2D t; uniform vec2 sz, vp, c; uniform float hor, dw, run, blur, al, mid, sm; uniform vec3 box;
const float IH=1.7704;
vec4 T(float X,float Y,float Z){ return texture2D(t, clamp(vec2(vp.x+X/Z,(vp.y+Y/Z)/IH),.002,.998)); }
void main(){
  float dx=v.x*sz.x-c.x, dy=v.y*sz.y-hor, b=box.z-dw, zg=dy>1e-4?1./dy:1e5, zw=dx<0.?box.x/max(-dx,1e-4):box.y/max(dx,1e-4), z=min(min(zg,zw),b);
  vec4 col=T(dx*z,dy*z,z+dw);
  if(zg<=min(zw,b)){ float X=dx*zg, e=1.-smoothstep(.5,.62,abs(X-mid)); e*=1.-smoothstep(sm*.5,sm,zg+dw);
    if(e>0.){ float S=min(1.6,sm*.3), f1=fract(run/S), f2=fract(run/S+.5), w=abs(1.-2.*f1); vec4 s=vec4(0.);
      for(int i=0;i<5;i++){ float k=float(i)*.2*blur; s+=mix(T(X,1.,zg+S*f1+k),T(X,1.,zg+S*f2+k),w); }
      col=mix(col,s*.2,e); } }
  gl_FragColor=vec4(col.rgb*al,al);
}`;
function backdrop(w,h){
  const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
  const gl=cv.getContext('webgl',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true}); if(!gl) return null;
  const sh=(type,src)=>{ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); return s; };
  const pr=gl.createProgram(); gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS)); gl.linkProgram(pr);
  if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) return null;
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const a=gl.getAttribLocation(pr,'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  const U={}; for(const n of ['sz','vp','c','hor','dw','run','blur','al','mid','sm','box']) U[n]=gl.getUniformLocation(pr,n);
  gl.viewport(0,0,w,h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.uniform2f(U.sz,1,h/w); gl.uniform1f(U.hor,HOR);
  const tex=new Map();
  return { cv, lost:()=>gl.isContextLost(),
    draw(img,T,cx,mid,dw,run,blur,al){
      let x=tex.get(img); if(!x){ x=gl.createTexture(); tex.set(img,x); gl.bindTexture(gl.TEXTURE_2D,x); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
        for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D,k,v); }
      gl.bindTexture(gl.TEXTURE_2D,x); gl.uniform2f(U.vp,T.vx,T.vy); gl.uniform2f(U.c,cx,0); gl.uniform1f(U.dw,dw); gl.uniform1f(U.run,run); gl.uniform1f(U.blur,blur); gl.uniform1f(U.al,al); gl.uniform1f(U.mid,mid); gl.uniform1f(U.sm,T.sm); gl.uniform3f(U.box,T.l,T.r,T.b);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4); },
    drop(img){ const x=tex.get(img); if(x){ gl.deleteTexture(x); tex.delete(img); } },
    end(){ const e=gl.getExtension('WEBGL_lose_context'); if(e) e.loseContext(); } };
}
const load=src=>new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=src; });

/* ---------- partida ---------- */
function gameCorre(g, cv, W0, H, logos, spr, end){
  const dpr=cv.width/W0, W=Math.min(W0,H/1.42), ox=(W0-W)/2, ac=new AbortController();
  const ZR=1/Math.min(.95,H/W-HOR-.1), total=TRAMOS.length*LEN, q=Math.min(dpr,1.5);
  const bg=backdrop(Math.round(W*q),Math.round(H*q)), fondos=[]; let corredor=null, cosas=null, gold=null;
  let st='carga', D=0, t=0, clock=TIME, lane=1, x=0, jy=0, jt=-1, sl=-1, hurt=-1, slow=0, balls=0, items=[], first=0, side=[], pop=[], last=performance.now(), endT=0, wall=0, step=0, tic=99, away=0, wait=null, ride=null;

  const need=i=>{ if(i<TRAMOS.length&&!fondos[i]){ fondos[i]={img:null}; load(DIR+(i+1)+'.webp').then(m=>fondos[i].img=m).catch(()=>{ setTimeout(()=>{ fondos[i]=null; },1500); }); } };
  need(0); need(1);
  Promise.all([load(DIR+'corredor.webp'),load(DIR+'cosas.webp')]).then(r=>{ [corredor,cosas]=r; gold=goldBall(); st=st==='carga'?'inicio':st; }).catch(()=>{ st='erro'; });
  function goldBall(){ const c=document.createElement('canvas'), S=128; c.width=c.height=S; const b=c.getContext('2d'), gr=b.createRadialGradient(64,64,34,64,64,64);
    gr.addColorStop(0,'rgba(255,214,64,.95)'); gr.addColorStop(1,'rgba(255,214,64,0)'); b.fillStyle=gr; b.fillRect(0,0,S,S);
    const o=document.createElement('canvas'); o.width=o.height=S; const p=o.getContext('2d'); if(spr.balon) p.drawImage(spr.balon,22,22,84,84); else { p.fillStyle='#fff'; p.beginPath(); p.arc(64,64,42,0,7); p.fill(); }
    p.globalCompositeOperation='source-atop'; p.globalAlpha=.62; const l=p.createLinearGradient(30,24,96,104); l.addColorStop(0,'#FFE76A'); l.addColorStop(.55,'#FFC21A'); l.addColorStop(1,'#E08A00'); p.fillStyle=l; p.fillRect(0,0,S,S);
    b.drawImage(o,0,0); return c; }

  /* laterales: farolas, árboles, vallas de patrocinadores… a cada lado, a la velocidad real */
  let ad=0; for(let d=3;d<total+6;d+=2.7) for(const s of [-1,1]){ const T=TRAMOS[Math.min(TRAMOS.length-1,Math.floor(d/LEN))], i=Math.round(d/2.7)+(s>0?1:0), k=T.lado[i%T.lado.length];
    if(d>total-6||(T.ve===s&&d%LEN<LEN*.7)||(T.esc&&d%LEN>T.esc[0]-1&&d%LEN<T.esc[1]+1)||(T===TRAMOS[TRAMOS.length-1]&&s<0)) continue; side.push({d:d+(s>0?1.1:0),s,k:k==='valla'?'anuncio':k,ad:k==='valla'?ad++:0}); }

  const reset=()=>{ D=0; t=0; clock=TIME; lane=1; x=0; jt=sl=hurt=-1; ride=null; slow=0; balls=0; items=route(); first=0; pop=[]; tic=99; away=0; st='corre'; SND.whistle(1); };
  const secs=()=>Math.max(1,Math.round(t));
  const finish=ok=>{ if(st!=='corre') return; st=ok?'chega':'tarde'; endT=0; wall=clock; if(ok){ SND.goal(true); } else { SND.whistle(1); setTimeout(()=>SND.fail(),350); } };

  /* mandos: deslizar o flechas. Tocar a un lado también cambia de carril */
  const act=a=>{ if(st==='inicio'){ reset(); return; } if(st!=='corre') return;
    const V=(a==='left'||a==='right')&&lane!==1&&VARAS.find(v=>D>v[0]-.25&&D<v[1]); if(V&&jy<.24&&a===(lane?'left':'right')) return;
    if(ride){ if(a==='down') return; if(a==='up'){ return; } ride=null; jt=JUMP*.5; }
    if(a==='left'&&lane>0){ lane--; SND.dodge(step++); } else if(a==='right'&&lane<2){ lane++; SND.dodge(step++); }
    else if(a==='up'){ if(jt<0){ jt=0; sl=-1; SND.kick(.35); } else wait=[a,t]; } else if(a==='down'){ if(jt>=0) jt=Math.max(jt,JUMP*.72); if(sl<0){ sl=0; SND.shot(.3); } else wait=[a,t]; } };
  let p0=null; const o={signal:ac.signal};
  cv.addEventListener('pointerdown',e=>{ p0={x:e.clientX,y:e.clientY,id:e.pointerId}; if(st==='inicio'){ p0=null; reset(); } },o);
  cv.addEventListener('pointermove',e=>{ if(!p0||p0.id!==e.pointerId) return; const dx=e.clientX-p0.x, dy=e.clientY-p0.y; if(Math.max(Math.abs(dx),Math.abs(dy))<24) return;
    act(Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down')); p0=null; },o);
  cv.addEventListener('pointerup',e=>{ if(!p0) return; const r=cv.getBoundingClientRect(), u=(e.clientX-r.left-ox)/W; p0=null; act(u<.38?'left':u>.62?'right':'up'); },o);
  cv.addEventListener('pointercancel',()=>{ p0=null; },o);
  addEventListener('keydown',e=>{ const a={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',' ':'up'}[e.key]; if(a&&cv.isConnected){ e.preventDefault(); if(!e.repeat) act(a); } },o);

  /* ---------- avance ---------- */
  function vara(){
    if(ride){ if(D>=ride[1]){ jt=ride===VARAS[0]?0:JUMP*.5; ride=null; if(jt===0) SND.kick(.35); } else { jt=-1; jy=VH; } return; }
    const V=VARAS.find(v=>D>=v[0]&&D<v[1]-.3); if(!V||lane!==1||Math.abs(x)>.2) return;
    if(jy>.16){ ride=V; jt=sl=-1; jy=VH; SND.shot(.4); }
    else { lane=x<0||(x===0&&Math.random()<.5)?0:2; if(hurt<0){ hurt=0; slow=.7; SND.save(); } } }
  function update(dt){
    t+=dt; clock-=dt; const v=(V0+(V1-V0)*D/total)*(1-slow); slow=Math.max(0,slow-dt*.5); const D0=D; D+=v*dt;
    x+=((lane-1)*LANE-x)*Math.min(1,dt*14);
    if(jt>=0){ jt+=dt; const u=jt/JUMP; jy=u>=1?0:4*JH*u*(1-u); if(u>=1) jt=-1; } else jy=0;
    vara();
    if(sl>=0){ sl+=dt; if(sl>SLIDE) sl=-1; }
    if(wait&&jt<0&&sl<0){ if(t-wait[1]<.22){ const a=wait[0]; wait=null; act(a); } else wait=null; }
    if(hurt>=0){ hurt+=dt; if(hurt>1.25) hurt=-1; }
    for(let i=first;i<items.length;i++){ const m=items[i]; if(m.d>D+1) break; if(m.done) continue;
      if(m.d<D-1.5){ if(i===first) first++; continue; }
      const mx=(m.l-1)*LANE;
      if(m.k==='balon'){ if(m.d<=D+.12&&Math.abs(mx-x)<.2){ const cy=jy+(sl>=0?.12:.26); if(Math.abs(m.y+.08-cy)<.3){ m.done=1; balls++; SND.touch(balls%12); pop.push({x:mx,y:m.y+.1,t:0}); } } }
      else if(m.d<=D&&m.d>D0-.02&&!m.past){ m.past=1; if(hurt>=0||Math.abs(mx-x)>.235) continue;
        const safe=m.k==='pancarta'?sl>=0:BAIXO[m.k]?jy>.13:false;
        if(!safe){ hurt=0; slow=1; m.hit=1; SND.save(); if(navigator.vibrate) try{ navigator.vibrate(60); }catch(e){} } } }
    const s=Math.ceil(clock); if(s<=10&&s<tic&&s>0){ tic=s; SND.tic(); }
    const i=Math.floor(D/LEN); need(i); need(i+1); if(i>1&&bg&&fondos[i-2]&&fondos[i-2].img&&!fondos[i-2].off){ bg.drop(fondos[i-2].img); fondos[i-2].off=1; }
    if(D>=total) finish(true); else if(clock<=0){ clock=0; finish(false); }
  }

  /* ---------- dibujo ---------- */
  const mix=(a,b,k)=>a+(b-a)*k, ease=k=>k*k*(3-2*k);
  function cam(){ // tramo actual y paso suave al siguiente
    let i=Math.min(TRAMOS.length-1,Math.floor(D/LEN)), u=Math.min(1,D/LEN-i), k=0; const ok=n=>fondos[n]&&fondos[n].img;
    if(i<TRAMOS.length-1&&u>.93) k=ease((u-.93)/.07);
    while(i>0&&!ok(i)){ i--; u=1; k=0; } if(k&&!ok(i+1)) k=0;
    const c=mix(TRAMOS[i].vx,(TRAMOS[i+1]||TRAMOS[i]).vx,k); return {i,u,k,c,m:(.5-c)*ZR};
  }
  let C=null;
  const PX=(X,Z)=>(C.c+(X+C.m)/Z)*W, PY=(Y,Z)=>(HOR+(1-Y)/Z)*W;
  function fondo(){
    const T=TRAMOS[C.i], im=fondos[C.i]&&fondos[C.i].img; if(!im){ g.fillStyle='#8CC8F2'; g.fillRect(0,0,W,H); return; }
    const adv=u=>u*T.go, im2=C.k?fondos[C.i+1].img:null, T2=TRAMOS[C.i+1], bl=st==='corre'?.3*(1-slow):.02;
    if(bg&&!bg.lost()){ bg.draw(im,T,C.c,C.m,adv(C.u),D,bl,1); if(im2) bg.draw(im2,T2,C.c,C.m,0,D,bl,C.k); g.drawImage(bg.cv,0,0,W,H); }
    else { const z=1+C.u*.35, f=(m,Q,al)=>{ g.globalAlpha=al; const w=W*z, h=w*1.7704; g.drawImage(m,C.c*W-Q.vx*w,HOR*W-Q.vy*w,w,h); g.globalAlpha=1; }; f(im,T,1); if(im2) f(im2,T2,C.k); }
  }
  /* escaleras: peldaños de granito que bajan hacia el corredor */
  const ESC=TRAMOS.map((T,i)=>T.esc&&[i*LEN+T.esc[0],i*LEN+T.esc[1],T.esc[2]]).filter(Boolean), PASO=.46, enEsc=d=>ESC.some(e=>d>e[0]&&d<e[1]);
  function escaleras(){ for(const [a,b,hw] of ESC){ if(D-1>b||D+FAR<a) continue;
    const q=(X0,X1,z0,z1,c)=>{ g.fillStyle=c; g.beginPath(); g.moveTo(PX(X0,z0),PY(0,z0)); g.lineTo(PX(X1,z0),PY(0,z0)); g.lineTo(PX(X1,z1),PY(0,z1)); g.lineTo(PX(X0,z1),PY(0,z1)); g.fill(); };
    for(let n=Math.floor((b-a)/PASO)-1;n>=0;n--){ const z=a+n*PASO-D+ZR, z0=Math.max(.5,z), z1=z+PASO; const rel=a>VARAS[0][0]-1&&a<VARAS[0][0]&&z+D-ZR>VARAS[0][1]+.2&&z+D-ZR<VARAS[1][0]-.7; if(z1<=.52||z>6.5) continue; g.globalAlpha=Math.min(1,(6.5-z)/2.5);
      q(-hw,hw,z0,z1,n%2?'#C9BCA4':'#C2B49B'); for(let j=0,X=-hw+(n%3)*.21;X<hw;X+=.62+((n*7+j++)%3)*.13) q(X,X+.008,z0,z1,'rgba(92,80,62,.5)');
      if(rel) continue; if(z1-.14>.5) q(-hw,hw,Math.max(.5,z1-.14),z1-.03,'#E3D9C4'); q(-hw,hw,Math.max(.5,z1-.03),z1,'#6F6350'); if(z+.1>.5) q(-hw,hw,z0,z+.1,'rgba(80,68,52,.28)'); } }
    g.globalAlpha=1; }
  function barra(V){ // un tramo del pasamanos: dos tubos paralelos con las puntas redondas y sus postes
    const z0=Math.max(.45,V[0]-D+ZR), z1=V[1]-D+ZR; if(z1<.7||z0>9) return; const a=Math.min(1,(9-z0)/2), w=.055; g.save(); g.globalAlpha=a; g.lineCap='round';
    g.fillStyle='rgba(30,30,40,.22)'; g.beginPath(); g.moveTo(PX(-w,z0),PY(0,z0)); g.lineTo(PX(w,z0),PY(0,z0)); g.lineTo(PX(w,z1),PY(0,z1)); g.lineTo(PX(-w,z1),PY(0,z1)); g.fill();
    for(let d=V[1]-.25;d>V[0];d-=1.9){ const z=d-D+ZR; if(z<.62) continue; for(const [c,k] of [['#6E7780',.03],['#D9E0E6',.013]]){ g.strokeStyle=c; g.lineWidth=k/z*W; g.beginPath(); g.moveTo(PX(0,z),PY(0,z)); g.lineTo(PX(0,z),PY(VH-.02,z)); g.stroke(); } }
    for(const [c,k,o] of [['#66707A',1,0],['#C9D1D8',.62,.004],['#FFFFFF',.2,.01]]) { g.fillStyle=c; for(const s of [-1,1]){ const t=.016*k; g.beginPath(); g.moveTo(PX(s*w-t,z0),PY(VH+o,z0)); g.lineTo(PX(s*w+t,z0),PY(VH+o,z0)); g.lineTo(PX(s*w+t,z1),PY(VH+o,z1)); g.lineTo(PX(s*w-t,z1),PY(VH+o,z1)); g.fill(); }
      g.strokeStyle=c; for(const z of [z1,z0]){ if(z===z0&&z0<=.45) continue; g.lineWidth=.032*k/z*W; g.beginPath(); g.moveTo(PX(-w,z),PY(VH+o,z)); g.lineTo(PX(w,z),PY(VH+o,z)); g.stroke(); } }
    g.restore(); }
  function lineas(){ g.fillStyle='rgba(255,255,255,.62)'; const off=D%1.3; for(const X of [-1.5*LANE,-.5*LANE,.5*LANE,1.5*LANE]) for(let a=-off;a<9;a+=1.3){ const z0=ZR*.72+a, z1=z0+.55; if(z1<.6||enEsc(D+z0-ZR)||enEsc(D+z1-ZR)) continue; const n=Math.max(z0,.6), w=.011;
      g.globalAlpha=Math.min(1,(9-a)/5)*.8; g.beginPath(); g.moveTo(PX(X-w,n),PY(0,n)); g.lineTo(PX(X+w,n),PY(0,n)); g.lineTo(PX(X+w,z1),PY(0,z1)); g.lineTo(PX(X-w,z1),PY(0,z1)); g.fill(); } g.globalAlpha=1; }
  const sombra=(X,Z,r,a)=>{ g.fillStyle=`rgba(20,25,45,${a})`; g.beginPath(); g.ellipse(PX(X,Z),PY(0,Z),r/Z*W,r*.3/Z*W,0,0,7); g.fill(); };
  function cosa(k,X,Z){ const r=REC[k], w=ANCHO[k], h=w*r[3]/r[2]; sombra(X,Z,w*.5,.26); g.drawImage(cosas,r[0],r[1],r[2],r[3],PX(X-w/2,Z),PY(h,Z)+.012*W/Z,w/Z*W,h/Z*W); }
  function logo(L,x0,y0,w,h){ if(!L) return; const s=Math.min(w*.9/L.width,h*.82/L.height); g.drawImage(L,x0+(w-L.width*s)/2,y0+(h-L.height*s)/2,L.width*s,L.height*s); }
  function anuncio(s,Z){ const w=.86, h=.42, X=s.s*1.12-w/2, x0=PX(X,Z), y0=PY(h+.1,Z), pw=w/Z*W, ph=h/Z*W, b=ph*.05; sombra(s.s*1.12,Z,w*.5,.24);
    g.fillStyle='#0B2F5C'; g.fillRect(x0+pw*.1,y0+ph,pw*.05,.1/Z*W); g.fillRect(x0+pw*.85,y0+ph,pw*.05,.1/Z*W); g.fillRect(x0,y0,pw,ph); g.fillStyle='#fff'; g.fillRect(x0+b,y0+b,pw-2*b,ph-2*b); logo(logos[s.ad%logos.length],x0+b,y0+b,pw-2*b,ph-2*b); }
  function pancarta(m,Z){ const X=(m.l-1)*LANE, hw=.18, x0=PX(X-hw,Z), x1=PX(X+hw,Z), y0=PY(.66,Z), y1=PY(.36,Z), yb=PY(0,Z), w=x1-x0, p=Math.max(2,w*.045); sombra(X,Z,.19,.2);
    g.fillStyle='#C8242F'; g.fillRect(x0-p,y0-p,p,yb-y0+p); g.fillRect(x1,y0-p,p,yb-y0+p); g.fillStyle='#F2B544'; g.fillRect(x0,y0,w,y1-y0); g.fillStyle='#fff'; g.fillRect(x0+p,y0+p,w-2*p,(y1-y0)*.72-p); logo(logos.length?logos[(m.ad||(m.ad=1+Math.floor(m.d)))%logos.length]:null,x0+p,y0+p,w-2*p,(y1-y0)*.72-p);
    g.fillStyle='#C8242F'; const cy=y1-(y1-y0)*.13, a=w*.06; for(const f of [.25,.5,.75]){ g.beginPath(); g.moveTo(x0+w*f-a,cy-a*.6); g.lineTo(x0+w*f+a,cy-a*.6); g.lineTo(x0+w*f,cy+a*.7); g.fill(); } }
  function corre(X,Z,extra){ const f=hurt>=0&&hurt<.6?5:ride?4:jt>=0?3:sl>=0?4:[0,1,2,1][Math.floor(D*2.1)%4], h=.575, w=h*SW/SH, bob=f<3?Math.abs(Math.sin(D*2.1*Math.PI/2))*.018:0, lift=jy+(enEsc(D)&&st==='corre'&&jt<0&&!ride?Math.abs(Math.sin(D/PASO*Math.PI))*.05:bob);
    sombra(X,Z,.15*(1-lift*.6),.34*(1-lift)); if(hurt>=.6&&Math.floor(hurt*12)%2) g.globalAlpha=.45; g.globalAlpha*=extra==null?1:extra;
    const tilt=Math.max(-.16,Math.min(.16,((lane-1)*LANE-x)*.7)); g.save(); g.translate(PX(X,Z),PY(lift,Z)); g.rotate(tilt); g.drawImage(corredor,f*SW,0,SW,SH,-w/2/Z*W,-h/Z*W+.012*W/Z,w/Z*W,h/Z*W); g.restore(); g.globalAlpha=1; }
  const F='Oswald, Arial, sans-serif';
  function txt(s,x0,y,size,col,max,al,lw){ g.save(); g.font=`700 ${size}px ${F}`; const w=g.measureText(s).width; if(max&&w>max){ size*=max/w; g.font=`700 ${size}px ${F}`; } g.textAlign=al||'center'; g.textBaseline='middle'; g.lineJoin='round'; g.lineWidth=size*(lw||.2); g.strokeStyle='#0B2F5C'; g.strokeText(s,x0,y); g.fillStyle=col; g.fillText(s,x0,y); g.restore(); }
  function pill(x0,y,w,h,c){ g.fillStyle=c; g.beginPath(); if(g.roundRect) g.roundRect(x0,y,w,h,h/2); else g.rect(x0,y,w,h); g.fill(); }
  function hud(){ const m=W*.035, h=W*.1, c=Math.max(0,Math.ceil(clock)), low=clock<10&&st==='corre';
    pill(m,m,W*.27,h,low&&Math.floor(clock*4)%2?'#E23D4B':'rgba(11,47,92,.88)'); g.strokeStyle='#fff'; g.lineWidth=2; g.beginPath(); g.arc(m+h*.5,m+h*.5,h*.27,0,7); g.moveTo(m+h*.5,m+h*.32); g.lineTo(m+h*.5,m+h*.5); g.lineTo(m+h*.62,m+h*.56); g.stroke();
    g.fillStyle='#fff'; g.font=`700 ${h*.62}px ${F}`; g.textAlign='left'; g.textBaseline='middle'; g.fillText(`${Math.floor(c/60)}:${String(c%60).padStart(2,'0')}`,m+h*.92,m+h*.54);
    pill(W-m-W*.24,m,W*.24,h,'rgba(11,47,92,.88)'); if(gold) g.drawImage(gold,W-m-W*.24-h*.08,m-h*.08,h*1.16,h*1.16); g.fillStyle='#FFE27A'; g.textAlign='right'; g.fillText(balls,W-m-h*.35,m+h*.54);
    const y=m+h+W*.035, x0=m, w=W-2*m, u=Math.min(1,D/total); pill(x0,y,w,W*.018,'rgba(255,255,255,.6)'); pill(x0,y,Math.max(W*.018,w*u),W*.018,'#F2B544'); g.fillStyle='#2F7FD6'; g.fillRect(x0+w-W*.022,y-W*.018,W*.03,W*.046); g.fillStyle='#fff'; g.strokeStyle='#0B2F5C'; g.lineWidth=2; g.beginPath(); g.arc(x0+w*u,y+W*.009,W*.017,0,7); g.fill(); g.stroke();
    const s=D-Math.floor(D/LEN)*LEN; if(st==='corre'&&s>1&&s<13){ g.globalAlpha=Math.min(1,(s-1)/1.5,(13-s)/2); txt(TRAMOS[Math.floor(D/LEN)].n,W/2,y+W*.095,W*.075,'#fff',W*.9); g.globalAlpha=1; } }
  function xesto(x0,y,s,dir){ g.save(); g.translate(x0,y); g.rotate({up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2}[dir]); g.fillStyle='#F2B544'; g.strokeStyle='#0B2F5C'; g.lineWidth=s*.12; g.lineJoin='round'; g.beginPath(); g.moveTo(0,-s); g.lineTo(s*.8,0); g.lineTo(s*.3,0); g.lineTo(s*.3,s*.8); g.lineTo(-s*.3,s*.8); g.lineTo(-s*.3,0); g.lineTo(-s*.8,0); g.closePath(); g.stroke(); g.fill(); g.restore(); }

  function paint(now){
    g.setTransform(dpr,0,0,dpr,0,0); if(ox>0){ g.fillStyle='#8CC8F2'; g.fillRect(0,0,W0,H); }
    g.save(); g.translate(ox,0); g.beginPath(); g.rect(0,0,W,H); g.clip(); C=cam(); fondo();
    if(st!=='carga'&&st!=='erro'&&corredor){
      escaleras(); if(st!=='chega') lineas();
      const L=[]; for(const V of VARAS) if(V[1]>D-.6&&V[0]<D+9) L.push([D<V[0]?V[0]-D+ZR:Math.min(ZR+.01,V[1]-D+ZR),()=>barra(V)]); for(const s of side){ const Z=s.d-D+ZR; if(Z>.45&&Z<FAR) L.push([Z,()=>s.k==='anuncio'?(logos.length&&anuncio(s,Z)):cosa(s.k,s.s*(s.k==='platano'?1.15:s.k==='seto'?1.12:.92),Z)]); }
      for(let i=first;i<items.length;i++){ const m=items[i], Z=m.d-D+ZR; if(Z>FAR) break; if(Z<.5||m.done) continue; const X=(m.l-1)*LANE;
        L.push([Z,m.k==='balon'?()=>{ const r=.085, y=m.y+.08+Math.sin(now/220+m.d)*.012; if(!m.y||m.y<.3) sombra(X,Z,.05,.22); g.drawImage(gold,PX(X-r*1.5,Z),PY(y+r*1.5,Z),r*3/Z*W,r*3/Z*W); }:m.k==='pancarta'?()=>pancarta(m,Z):()=>cosa(m.k,X,Z)]); }
      if(st==='chega'){ const k=ease(Math.min(1,endT/1.15)), T=TRAMOS[TRAMOS.length-1], zE=PORTA.z-T.go; const Z=mix(ZR,zE,k), X=mix(x,PORTA.x-C.m,k); L.push([Z-.01,()=>corre(X,Z,endT>1?Math.max(0,1-(endT-1)/.25):1)]); }
      else L.push([ZR-.01,()=>corre(x,ZR)]);
      L.sort((a,b)=>b[0]-a[0]).forEach(([Z,f])=>{ g.globalAlpha=Z>FAR-2?(FAR-Z)/2:1; f(); g.globalAlpha=1; });
      for(const p of pop){ const u=p.t/.35, X=PX(p.x,ZR), Y=PY(p.y,ZR); g.strokeStyle=`rgba(255,226,122,${1-u})`; g.lineWidth=3; for(let i=0;i<8;i++){ const a=i*Math.PI/4, r0=W*(.03+.06*u), r1=r0+W*.03*(1-u); g.beginPath(); g.moveTo(X+Math.cos(a)*r0,Y+Math.sin(a)*r0); g.lineTo(X+Math.cos(a)*r1,Y+Math.sin(a)*r1); g.stroke(); } }
      if(hurt>=0&&hurt<.18){ g.fillStyle=`rgba(226,61,75,${.35*(1-hurt/.18)})`; g.fillRect(0,0,W,H); }
      if(st!=='inicio') hud();
      if(st==='inicio'){ g.fillStyle='rgba(11,47,92,.42)'; g.fillRect(0,0,W,H); txt('Corre,',W/2,H*.12,W*.17,'#FFE27A'); txt('que empeza!',W/2,H*.12+W*.16,W*.15,'#fff',W*.92); txt('Da Catedral ao Gustavo Rodríguez',W/2,H*.12+W*.29,W*.06,'#fff',W*.92);
        const y=H*.53, s=W*.05, f=W*.05; xesto(W*.18,y,s,'left'); xesto(W*.3,y,s,'right'); txt('cambiar',W*.24,y+W*.1,f,'#fff'); xesto(W*.52,y,s,'up'); txt('saltar',W*.52,y+W*.1,f,'#fff'); xesto(W*.78,y,s,'down'); txt('agacharse',W*.78,y+W*.1,f,'#fff');
        const k=1+Math.sin(now/260)*.03, bw=W*.6*k, bh=W*.16*k; g.save(); pill(W/2-bw/2,H*.8-bh/2,bw,bh,'#F2B544'); g.strokeStyle='#0B2F5C'; g.lineWidth=3; g.stroke(); g.fillStyle='#111'; g.font=`700 ${W*.075*k}px ${F}`; g.textAlign='center'; g.textBaseline='middle'; g.fillText('Correr',W/2,H*.8+W*.004); g.restore(); }
      if(st==='chega'){ for(let i=0;i<46;i++){ const a=i*2.4, u=endT*.5; g.fillStyle=['#F2B544','#E23D4B','#2F7FD6','#1BA672','#fff'][i%5]; g.save(); g.translate(W*((i*.618)%1)+Math.sin(a+endT*4)*W*.03,H*(((i*i*.377+i*.13)%1)*1.1+u-.5)); g.rotate(a+endT*6); g.fillRect(-W*.012,-W*.006,W*.024,W*.012); g.restore(); }
        txt('Chegaches!',W/2,H*.36,W*.16,'#FFE27A',W*.92); txt(`Sóbranche ${Math.floor(wall)} segundos`,W/2,H*.36+W*.14,W*.07,'#fff',W*.9); }
      if(st==='tarde'){ g.fillStyle=`rgba(11,47,92,${Math.min(.5,endT)})`; g.fillRect(0,0,W,H); txt('Empezou sen ti',W/2,H*.36,W*.13,'#fff',W*.92); txt(`Quedaches en: ${TRAMOS[Math.min(TRAMOS.length-1,Math.floor(D/LEN))].n}`,W/2,H*.36+W*.13,W*.062,'#FFE27A',W*.92); }
    } else txt(st==='erro'?'Non se puido cargar. Pecha e proba outra vez.':'Cargando…',W/2,H/2,W*.06,'#fff',W*.92);
    g.restore();
  }
  const close=()=>{ ac.abort(); if(bg) bg.end(); };
  function frame(now){
    if(!document.body.contains(cv)) return close();
    const dt=Math.min(.05,(now-last)/1000); last=now; if(st==='corre') update(dt); else if(st==='chega'||st==='tarde') endT+=dt; else if(st==='inicio') D=0;
    pop=pop.filter(p=>(p.t+=dt)<.35); paint(now);
    if(endT>2.3){ const s=balls+(st==='chega'?20+2*Math.floor(wall):0); close(); return end(s,secs()); }
    requestAnimationFrame(frame);
  }
  gameCorre.test={get s(){ return {st,D,t,clock,lane,x,jy,balls,hurt,items,first}; },act,jump:d=>{ D=d; },set:o=>{ if(o.clock!=null) clock=o.clock; }};
  requestAnimationFrame(frame);
}
gameCorre._={route,TRAMOS,LEN,TIME,BAIXO};
if(typeof module!=='undefined'&&module.exports) module.exports=gameCorre; else root.gameCorre=gameCorre;
})(typeof window!=='undefined'?window:globalThis);
