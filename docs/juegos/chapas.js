/* Chapas: fútbol sala con chapas, visto desde arriba. Lo abre openGame() en docs/index.html, como los demás juegos:
   gameChapas(g, cv, W, H, logos, spr, end) acaba llamando a end(rivales ganados seguidos, segundos).
   Medidas en unidades de pista: 100 de ancho x 140 de largo. El equipo 0 (la Quinta) ataca hacia arriba. */
(function(root){
'use strict';
const FW=100, FH=140, GOAL=19, GD=9, CR=6.2, BR=3.6, POST=1.2;   // GOAL = media portería, GD = fondo de la red
const STEP=1/120, VMAX=250, DRAG=.95, FRIC=62;
const MB=.32, MC=1;

/* ---------- física ---------- */
function formation(){
  const t0=[[50,131],[26,112],[74,112],[38,88],[62,88]];
  const b=[];
  t0.forEach(([x,y],i)=>b.push({x,y,vx:0,vy:0,r:CR,m:MC,team:0,n:i?i+6:1,a:0}));
  t0.forEach(([x,y],i)=>b.push({x:FW-x,y:FH-y,vx:0,vy:0,r:CR,m:MC,team:1,n:i?i+6:1,a:0}));
  b.push({x:FW/2,y:FH/2,vx:0,vy:0,r:BR,m:MB,team:-1,a:0});
  return b;
}
const POSTS=[[FW/2-GOAL,0],[FW/2+GOAL,0],[FW/2-GOAL,FH],[FW/2+GOAL,FH]];
/* Avanza un paso. Devuelve 0 si marca el equipo 0, 1 si marca el 1, -1 si nada. hit(fuerza) avisa de los golpes. */
function step(bs, hit){
  const ball=bs[bs.length-1];
  for(const o of bs){
    const v=Math.hypot(o.vx,o.vy); if(!v) continue;
    const nv=Math.max(0, v-(FRIC+DRAG*v)*STEP), k=nv/v; o.vx*=k; o.vy*=k;
    o.x+=o.vx*STEP; o.y+=o.vy*STEP; o.a+=(o.vx/o.r)*STEP*.6;
    const e=o===ball?.78:.62;
    const wx=Math.abs(o.vx), wy=Math.abs(o.vy);
    if(o.x<o.r||o.x>FW-o.r){ if(hit) hit(wx,'banda'); }
    if(o.x<o.r){ o.x=o.r; o.vx=Math.abs(o.vx)*e; } else if(o.x>FW-o.r){ o.x=FW-o.r; o.vx=-Math.abs(o.vx)*e; }
    const mouth=o===ball && Math.abs(o.x-FW/2)<GOAL;
    if(!mouth){ if(hit&&(o.y<o.r||o.y>FH-o.r)) hit(wy,'banda'); if(o.y<o.r){ o.y=o.r; o.vy=Math.abs(o.vy)*e; } else if(o.y>FH-o.r){ o.y=FH-o.r; o.vy=-Math.abs(o.vy)*e; } }
  }
  if(ball.y<BR*2||ball.y>FH-BR*2) for(const [px,py] of POSTS){
    const dx=ball.x-px, dy=ball.y-py, d=Math.hypot(dx,dy)||.001, min=BR+POST;
    if(d<min){ const nx=dx/d, ny=dy/d, vn=ball.vx*nx+ball.vy*ny; ball.x=px+nx*min; ball.y=py+ny*min; if(vn<0){ ball.vx-=1.7*vn*nx; ball.vy-=1.7*vn*ny; if(hit) hit(-vn,'palo'); } }
  }
  for(let i=0;i<bs.length;i++) for(let j=i+1;j<bs.length;j++){
    const a=bs[i], b=bs[j], dx=b.x-a.x, dy=b.y-a.y, min=a.r+b.r, d2=dx*dx+dy*dy;
    if(d2>=min*min) continue;
    const d=Math.sqrt(d2)||.001, nx=dx/d, ny=dy/d, im=1/a.m+1/b.m, pen=(min-d)/im;
    a.x-=nx*pen/a.m; a.y-=ny*pen/a.m; b.x+=nx*pen/b.m; b.y+=ny*pen/b.m;
    const vn=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny; if(vn>=0) continue;
    const J=-(1+.86)*vn/im; a.vx-=J*nx/a.m; a.vy-=J*ny/a.m; b.vx+=J*nx/b.m; b.vy+=J*ny/b.m;
    if(hit) hit(-vn,b===ball?'balon':'chapa');
  }
  if(ball.y<-BR*.6) return 0; if(ball.y>FH+BR*.6) return 1; return -1;
}
const still = bs => bs.every(o=>!o.vx&&!o.vy);
const clone = bs => bs.map(o=>({x:o.x,y:o.y,vx:0,vy:0,r:o.r,m:o.m,team:o.team,n:o.n,a:o.a}));
function run(bs, max){ for(let i=0;i<max;i++){ const g=step(bs); if(g>=0) return g; if(still(bs)) break; } return -1; }

/* ---------- la máquina ----------
   Prueba tiros en una copia de la pista, elige y luego falla un poco: cuanto más nivel, menos falla. */
const aiCfg = lvl => ({ err:Math.max(.02, .34*Math.pow(.74, lvl-1)), miss:Math.max(0,.9-.2*lvl) });
function value(bs, team, g){
  if(g===team) return 1000; if(g===1-team) return -1000;
  const b=bs[bs.length-1], gy=team===0?0:FH, own=FH-gy;
  let v=-Math.hypot(b.x-FW/2,b.y-gy)+.35*Math.hypot(b.x-FW/2,b.y-own);
  let me=1e9, op=1e9;
  for(let i=0;i<bs.length-1;i++){ const o=bs[i], d=Math.hypot(o.x-b.x,o.y-b.y); if(o.team===team){ if((o.y-b.y)*(gy-b.y)<0) me=Math.min(me,d); } else if((o.y-b.y)*(own-b.y)<0) op=Math.min(op,d); }
  return v-Math.min(me,60)*.25+Math.min(op,60)*.45;
}
function think(bs, team, lvl, rnd){
  rnd=rnd||Math.random; const c=aiCfg(lvl), ball=bs[bs.length-1], opts=[];
  for(let i=0;i<bs.length-1;i++){ const o=bs[i]; if(o.team!==team) continue;
    const dx=ball.x-o.x, dy=ball.y-o.y, d=Math.hypot(dx,dy), base=Math.atan2(dy,dx), half=Math.asin(Math.min(1,(CR+BR)*.92/d));
    for(let k=-4;k<=4;k++) for(const p of [.4,.7,1]){
      const a=base+half*k/4, s=clone(bs); s[i].vx=Math.cos(a)*VMAX*p; s[i].vy=Math.sin(a)*VMAX*p;
      const g=run(s,260); opts.push({i,a,p,v:value(s,team,g)}); } }
  opts.sort((x,y)=>y.v-x.v);
  const pick=rnd()<c.miss ? opts[Math.floor(rnd()*Math.min(45,opts.length))] : opts[0];
  const gauss=(rnd()+rnd()+rnd()-1.5)/.5*.58;
  return {i:pick.i, a:pick.a+gauss*c.err, p:Math.max(.25,Math.min(1,pick.p*(1+(rnd()-.5)*c.err*1.5)))};
}
const RIVALS=['Los del recreo','Los del barrio','Los de tercero','Los primos mayores','Los del pabellón','Los que nunca fallan','Los profes','Los veteranos','Los imposibles'];
const rivalName = l => RIVALS[Math.min(l,RIVALS.length)-1]+(l>RIVALS.length?' '+(l-RIVALS.length+1):'');
const COLORS=['#E23D4B','#F08A1D','#7A3FC4','#12915F','#D6338A','#0E7C93','#B5541C','#4A4F9E','#23272F'];

/* ---------- sonido ----------
   Todo se genera en el móvil (no hay archivos): golpes, palo, gol, pitido, murmullo de grada y una música suave.
   El navegador solo deja sonar tras tocar la pantalla. El silencio se recuerda en el móvil (qt_sonido). */
function sound(){
  let ac=null, out=null, fx=null, music=null, noise=null, timer=0, beat=0, nextT=0, lastHit=-1, crowd=null;
  let on=true; try{ on=localStorage.getItem('qt_sonido')!=='0'; }catch(e){}
  const build=ctx=>{ ac=ctx; const c=ac.createDynamicsCompressor(); c.threshold.value=-14; c.ratio.value=6; out=ac.createGain(); out.gain.value=on?.9:0; out.connect(c); c.connect(ac.destination);
    fx=ac.createGain(); fx.gain.value=2.6; fx.connect(out); music=ac.createGain(); music.gain.value=.3; music.connect(out);
    noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate); const d=noise.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; };
  const env=(g,t,v,a,d)=>{ g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+a); g.gain.exponentialRampToValueAtTime(.0001,t+a+d); };
  const tone=(f,t,v,d,type,to,f2,a)=>{ const o=ac.createOscillator(), g=ac.createGain(); o.type=type||'sine'; o.frequency.setValueAtTime(f,t); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+d); env(g,t,v,a||.004,d); o.connect(g); g.connect(to||fx); o.start(t); o.stop(t+d+.1); };
  const hiss=(t,v,d,f,q,type,to,a)=>{ const s=ac.createBufferSource(), b=ac.createBiquadFilter(), g=ac.createGain(); s.buffer=noise; s.loop=true; b.type=type||'bandpass'; b.frequency.value=f; b.Q.value=q||1; env(g,t,v,a||.003,d); s.connect(b); b.connect(g); g.connect(to||fx); s.start(t,Math.random()); s.stop(t+d+(a||0)+.1); return b; };
  // música: cuatro acordes alegres a 104, con bajo, punteo tipo marimba y maraca
  const CH=[[48,64,67,72],[43,62,67,71],[45,64,69,72],[41,65,69,72]], PAT=[0,2,1,3,2,1,3,2], hz=n=>440*Math.pow(2,(n-69)/12), Q=60/104/2;
  const bar=(i,t)=>{ const c=CH[Math.floor(i/8)%4], k=i%8, v=Math.floor(i/32)%2;
    if(k===0||k===3||k===6) tone(hz(c[0]-(k===6?0:12)+(k===6?0:12)),t,.5,Q*1.6,'triangle',music);
    if(!(v===0&&(k===5||k===7))){ const n=hz(c[1+PAT[k]%3]+(PAT[k]===3?12:0)); tone(n,t,.26,.32,'sine',music); tone(n*4,t,.05,.08,'sine',music); }
    hiss(t,k%2?.10:.05,.05,7000,1,'highpass',music); };
  const tick=()=>{ if(ac.state!=='running') return; if(nextT<ac.currentTime) nextT=ac.currentTime+.05; while(nextT<ac.currentTime+.35){ bar(beat++,nextT); nextT+=Q; } };
  const live=()=>ac&&on&&ac.state==='running';
  return {
    get on(){ return on; },
    start(cv){ const A=root.AudioContext||root.webkitAudioContext; if(!A) return; try{ if(!ac) build(new A()); ac.resume(); }catch(e){ return; }
      if(!timer){ if(!crowd){ crowd=ac.createBufferSource(); crowd.buffer=noise; crowd.loop=true; const b=ac.createBiquadFilter(), g=ac.createGain(); b.type='bandpass'; b.frequency.value=480; b.Q.value=.6; g.gain.value=.05; crowd.connect(b); b.connect(g); g.connect(music); crowd.start(); }
        timer=setInterval(()=>{ if(!document.body.contains(cv)) return this.stop(); if(document.hidden){ if(ac.state==='running') ac.suspend(); } else { if(ac.state!=='running') ac.resume(); tick(); } },100); } },
    stop(){ clearInterval(timer); timer=0; if(ac) ac.suspend(); },
    toggle(){ on=!on; try{ localStorage.setItem('qt_sonido',on?'1':'0'); }catch(e){} if(out) out.gain.setTargetAtTime(on?.9:0,ac.currentTime,.02); return on; },
    hit(v,kind){ if(!live()||v<9) return; const t=ac.currentTime; if(t-lastHit<.028) return; lastHit=t; const p=Math.min(1,v/220), q=.12+.75*p;
      if(kind==='palo'){ tone(1180,t,q*.6,.5,'sine'); tone(1790,t,q*.35,.35,'sine'); hiss(t,q*.4,.05,3000); }
      else if(kind==='balon'){ tone(210+60*p,t,q*.9,.13,'sine',fx,90); hiss(t,q*.35,.04,1500); }
      else if(kind==='banda'){ tone(150,t,q*.6,.1,'triangle',fx,80); hiss(t,q*.2,.05,700); }
      else { const f=2300+Math.random()*500; tone(f,t,q*.4,.07,'triangle'); tone(f*1.52,t,q*.22,.05,'sine'); hiss(t,q*.4,.03,4200); } },
    shot(p){ if(!live()) return; const t=ac.currentTime; hiss(t,.12+.3*p,.12,1200+1600*p,.8); },
    goal(good){ if(!live()) return; const t=ac.currentTime; hiss(t,good?.26:.1,good?1.5:.7,good?950:420,.5,'bandpass',fx,.12); hiss(t+.05,good?.14:.05,1.2,1900,.7,'bandpass',fx,.2);
      if(good) [72,76,79,84,79,84].forEach((n,i)=>tone(hz(n),t+i*.11,.14,i===5?.6:.16,'triangle')); else [64,60,57].forEach((n,i)=>tone(hz(n),t+i*.17,.11,.24,'triangle')); },
    whistle(n){ if(!live()) return; for(let i=0;i<(n||1);i++){ const t=ac.currentTime+i*.28, d=i===(n||1)-1?.4:.15; const o=ac.createOscillator(), l=ac.createOscillator(), lg=ac.createGain(), g=ac.createGain(); o.type='triangle'; o.frequency.value=2650; l.frequency.value=38; lg.gain.value=150; l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(.06,t+.02); g.gain.setValueAtTime(.06,t+d); g.gain.linearRampToValueAtTime(.0001,t+d+.05); o.connect(g); g.connect(fx); o.start(t); l.start(t); o.stop(t+d+.1); l.stop(t+d+.1); } },
    _:{build,bar,Q}
  };
}
const SND=sound();
const ICON={true:'<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',false:'<path d="M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5"/>'};
function soundButton(cv){
  const h=cv.parentElement; h.querySelectorAll('.chsnd').forEach(b=>b.remove());
  const b=document.createElement('button'); b.type='button'; b.className='chsnd';
  b.style.cssText='position:absolute;top:4px;right:4px;width:44px;height:44px;min-height:0;margin:0;padding:9px;border-radius:50%;border:2px solid #0B2F5C;background:#fff;color:#0B2F5C;box-shadow:none;display:block;cursor:pointer';
  const paint=()=>{ b.innerHTML=`<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block">${ICON[SND.on]}</svg>`; b.setAttribute('aria-label',SND.on?'Quitar el sonido':'Poner el sonido'); };
  b.onclick=()=>{ SND.toggle(); SND.start(cv); paint(); }; paint(); cv.after(b);
}

/* ---------- dibujo ---------- */
function capSprite(px, team, color, escudo, n){
  const c=document.createElement('canvas'), R=px, S=Math.ceil(R*2.5); c.width=c.height=S; const g=c.getContext('2d'); g.translate(S/2,S/2);
  const teeth=21, edge=(k)=>{ g.beginPath(); for(let i=0;i<=teeth*8;i++){ const a=i/(teeth*8)*Math.PI*2, r=R*k*(.965+.035*Math.cos(a*teeth)); g.lineTo(Math.cos(a)*r,Math.sin(a)*r); } g.closePath(); };
  g.save(); g.translate(R*.05,R*.12); edge(1); g.fillStyle='rgba(0,20,60,.3)'; g.fill(); g.restore();
  const m=g.createLinearGradient(-R,-R,R,R); 
  if(team===0){ m.addColorStop(0,'#FFF1B8'); m.addColorStop(.5,'#F2B544'); m.addColorStop(1,'#B97A12'); } else { m.addColorStop(0,'#fff'); m.addColorStop(.35,color); m.addColorStop(1,color); }
  edge(1); g.fillStyle=m; g.fill(); g.lineWidth=Math.max(1,R*.04); g.strokeStyle='rgba(0,0,0,.35)'; g.stroke();
  if(team===0&&escudo){ g.save(); g.beginPath(); g.arc(0,0,R*.8,0,7); g.clip(); g.drawImage(escudo,-R*.8,-R*.8,R*1.6,R*1.6); g.restore(); }
  else { g.beginPath(); g.arc(0,0,R*.8,0,7); g.fillStyle=team===0?'#111':'#fff'; g.fill(); g.fillStyle=team===0?'#F2B544':color; g.font=`700 ${Math.round(R*.95)}px Oswald, Arial, sans-serif`; g.textAlign='center'; g.textBaseline='middle'; g.fillText(n,0,R*.06); }
  g.beginPath(); g.arc(0,0,R*.8,0,7); g.strokeStyle='rgba(0,0,0,.25)'; g.stroke();
  const sh=g.createLinearGradient(0,-R,0,R*.2); sh.addColorStop(0,'rgba(255,255,255,.45)'); sh.addColorStop(1,'rgba(255,255,255,0)');
  g.beginPath(); g.ellipse(0,-R*.42,R*.56,R*.3,0,0,7); g.fillStyle=sh; g.fill();
  return c;
}
/* Un partido. o: {g, cv, W, H, mode:'cpu'|'duo', level, escudo, balon, logos, done(r)} */
function start(o){
  const VW=106, TOP=17, VH=FH+2*TOP;              // pista + bandas; arriba y abajo, portería y vallas
  const {g, cv, W, H:HH}=o, dpr=cv.width/W;
  const k=Math.min(W/VW, HH/VH), ox=(W-FW*k)/2, oy=(HH-FH*k)/2;
  const duo=o.mode==='duo', need=duo?3:2, lvl=o.level||1, color=duo?'#E23D4B':COLORS[(lvl-1)%COLORS.length], ac=new AbortController();
  const X=x=>ox+x*k, Y=y=>oy+y*k;
  const spr=[capSprite(CR*k*dpr,0,'',o.escudo,'')]; const rivals={}; for(const n of [1,7,8,9,10]) rivals[n]=capSprite(CR*k*dpr,1,color,null,n);

  /* la pista y las porterías no cambian: se pintan una vez, en dos capas, y las vallas se mueven entre las dos */
  const fg=document.createElement('canvas'); fg.width=cv.width; fg.height=cv.height;
  const bg=document.createElement('canvas'); bg.width=cv.width; bg.height=cv.height;
  (function(){ let b=bg.getContext('2d'); b.scale(dpr,dpr); const under=b, over=fg.getContext('2d'); over.scale(dpr,dpr);
    b.fillStyle='#FFCB3D'; b.fillRect(0,0,W,HH);
    const f=b.createLinearGradient(0,oy,0,oy+FH*k); f.addColorStop(0,'#38A8FF'); f.addColorStop(.5,'#1E8EF0'); f.addColorStop(1,'#38A8FF');
    b.fillStyle='#0F6FCB'; b.fillRect(X(-3),Y(-3),(FW+6)*k,(FH+6)*k); b.fillStyle=f; b.fillRect(X(0),Y(0),FW*k,FH*k);
    b.fillStyle='rgba(255,255,255,.05)'; for(let i=0;i<7;i+=2) b.fillRect(X(0),Y(i*20),FW*k,20*k);
    b.strokeStyle='rgba(255,255,255,.95)'; b.lineWidth=Math.max(1.5,.7*k); b.strokeRect(X(0),Y(0),FW*k,FH*k);
    b.beginPath(); b.moveTo(X(0),Y(FH/2)); b.lineTo(X(FW),Y(FH/2)); b.stroke(); b.beginPath(); b.arc(X(FW/2),Y(FH/2),14*k,0,7); b.stroke();
    b.fillStyle='#fff'; b.beginPath(); b.arc(X(FW/2),Y(FH/2),1*k,0,7); b.fill();
    for(const s of [0,1]){ const y=s?FH:0, d=s?-1:1, r=24, P=GOAL*.6;
      b.beginPath(); b.moveTo(X(FW/2-P-r),Y(y)); b.arc(X(FW/2-P),Y(y),r*k,Math.PI,s?Math.PI*1.5:Math.PI*.5,!s); b.lineTo(X(FW/2+P),Y(y+d*r)); b.arc(X(FW/2+P),Y(y),r*k,s?Math.PI*1.5:Math.PI*.5,0,!s); b.stroke();
      b.beginPath(); b.arc(X(FW/2),Y(y+d*r),1*k,0,7); b.fill(); b.beginPath(); b.arc(X(FW/2),Y(y+d*40),1*k,0,7); b.fill();
      // red y portería a rayas, por encima de las vallas
      b=over; b.fillStyle='#FFCB3D'; b.fillRect(X(FW/2-GOAL-3.4),s?Y(FH+3):0,(GOAL*2+6.8)*k,s?HH-Y(FH+3):Y(-3));
      const gy=s?Y(FH):Y(-GD); b.fillStyle='#0B4F96'; b.fillRect(X(FW/2-GOAL),gy,GOAL*2*k,GD*k); b.save(); b.beginPath(); b.rect(X(FW/2-GOAL),gy,GOAL*2*k,GD*k); b.clip(); b.strokeStyle='rgba(255,255,255,.55)'; b.lineWidth=1;
      for(let q=0;q<=GOAL*2;q+=2.4){ b.beginPath(); b.moveTo(X(FW/2-GOAL+q),gy); b.lineTo(X(FW/2-GOAL+q),gy+GD*k); b.stroke(); } for(let q=0;q<=GD;q+=2.4){ b.beginPath(); b.moveTo(X(FW/2-GOAL),gy+q*k); b.lineTo(X(FW/2+GOAL),gy+q*k); b.stroke(); } b.restore();
      const bar=(x,y1,w,h,n,ver)=>{ for(let i=0;i<n;i++){ b.fillStyle=i%2?'#fff':'#E02B2B'; ver?b.fillRect(x,y1+h*i/n,w,h/n+.5):b.fillRect(x+w*i/n,y1,w/n+.5,h); } };
      const t=1.8*k; bar(X(FW/2-GOAL)-t,gy,t,GD*k,3,1); bar(X(FW/2+GOAL),gy,t,GD*k,3,1); bar(X(FW/2-GOAL)-t,s?gy+GD*k:gy-t,GOAL*2*k+2*t,t,9,0); b=under;
    } })();

  /* tira con todos los logos seguidos: arriba corre hacia un lado y abajo hacia el otro */
  const LH=10.5*k, LW=LH*1.75, LG=1.6*k, L=o.logos||[], strip=L.length?document.createElement('canvas'):null, SW=L.length*(LW+LG);
  if(strip){ strip.width=Math.ceil(SW*dpr); strip.height=Math.ceil(LH*dpr); const b=strip.getContext('2d'); b.scale(strip.width/SW,dpr); L.forEach((im,i)=>{ const x=i*(LW+LG)+LG/2; b.fillStyle='#fff'; b.fillRect(x,0,LW,LH); const sc=Math.min(LW*.92/im.width,LH*.88/im.height); b.drawImage(im,x+(LW-im.width*sc)/2,(LH-im.height*sc)/2,im.width*sc,im.height*sc); }); }
  const boards=now=>{ if(!strip) return; const off=(now/1000*9*k)%SW; for(const [y,x0] of [[Y(0)-4.5*k-LH,-off],[Y(FH)+4.5*k,off-SW]]) for(let x=x0;x<W;x+=SW) if(x+SW>0) g.drawImage(strip,x,y,SW,LH); };

  let bs=formation(), turn=0, score=[0,0], phase='aim', aim=null, t0=performance.now(), acc=0, last=t0, msg='', msgT=0, shown=false, plan=null, first=true, conf=[], shake=0, stopped=false;
  const say=(m,t)=>{ msg=m; msgT=t||performance.now(); };
  const txt=(s,x,y,size,col,rot)=>{ g.save(); g.translate(x,y); if(rot) g.rotate(Math.PI); g.font=`700 ${Math.round(size)}px Oswald, Arial, sans-serif`; g.textAlign='center'; g.textBaseline='middle'; g.lineJoin='round'; g.lineWidth=size*.18; g.strokeStyle='#0B2F5C'; g.strokeText(s,0,0); g.fillStyle=col||'#fff'; g.fillText(s,0,0); g.restore(); };
  const fire=(i,a,p)=>{ SND.shot(p); bs[i].vx=Math.cos(a)*VMAX*p; bs[i].vy=Math.sin(a)*VMAX*p; phase='move'; acc=0; t0=performance.now(); };
  const aimOf=()=>{ const c=bs[aim.i], dx=c.x-aim.x, dy=c.y-aim.y, d=Math.hypot(dx,dy), p=Math.min(1,(d-CR*.6)/30); return p<=.06?null:{a:Math.atan2(dy,dx),p}; };
  const arrow=(c,a,p)=>{ const len=(CR+6+p*30)*k, col=p<.45?'#FFE27A':p<.8?'#FFB02E':'#FF5A36'; g.save(); g.translate(X(c.x),Y(c.y)); g.rotate(a);
    g.strokeStyle='rgba(255,255,255,.95)'; g.fillStyle=col; g.lineWidth=2; const w=2.1*k, h=4.6*k, s=(CR+1.5)*k; g.beginPath(); g.moveTo(s,-w); g.lineTo(len-h,-w); g.lineTo(len-h,-h*.95); g.lineTo(len+h*.6,0); g.lineTo(len-h,h*.95); g.lineTo(len-h,w); g.lineTo(s,w); g.closePath(); g.fill(); g.stroke(); g.restore(); };
  const goal=(who,now)=>{ SND.goal(who===0||duo); score[who]++; phase='goal'; say(who===0||duo?'¡GOOOL!':'Gol de ellos',now); shake=1; try{ if(navigator.vibrate) navigator.vibrate(who===0||duo?[40,40,90]:30); }catch(e){}
    if(who===0||duo) for(let i=0;i<70;i++) conf.push({x:FW/2+(Math.random()-.5)*50,y:who===0?4:FH-4,vx:(Math.random()-.5)*110,vy:(who===0?1:-1)*(20+Math.random()*110),c:['#F2B544','#fff','#E23D4B','#5BE08A','#111'][i%5],r:Math.random()*6}); };
  const frame=now=>{
    if(stopped||!document.body.contains(cv)) return; const dt=Math.min(.05,(now-last)/1000); last=now;
    if(phase==='move'||phase==='goal'){ acc+=dt; let gl=-1; while(acc>=STEP){ acc-=STEP; const r=phase==='move'?step(bs,SND.hit):(stepNet(bs),-1); if(r>=0){ gl=r; break; } }
      if(gl>=0) goal(gl,now);
      else if(phase==='move'&&still(bs)){ turn=1-turn; phase='aim'; t0=now; plan=null; } }
    if(phase==='goal'&&now-msgT>1500){ const w=score[0]>=need?0:score[1]>=need?1:-1;
      if(w>=0){ phase='end'; stopped=true; ac.abort(); draw(now); g.setTransform(dpr,0,0,dpr,0,0); o.done({winner:w,gf:score[0],ga:score[1],level:lvl}); return; }
      turn=1-lastGoal(); bs=formation(); phase='aim'; t0=now; plan=null; msg=''; }
    if(phase==='aim'&&turn===1&&!duo){ if(!plan&&now-t0>350){ plan=think(bs,1,lvl); plan.t=performance.now(); } if(plan&&now-plan.t>750){ fire(plan.i,plan.a,plan.p); plan=null; } }
    draw(now); requestAnimationFrame(frame);
  };
  let prev=[0,0]; const lastGoal=()=>{ const w=score[0]>prev[0]?0:1; prev=score.slice(); return w; };
  const stepNet=b=>{ const bl=b[b.length-1]; const lim=GD-BR*.9; step(b); bl.x=Math.max(FW/2-GOAL+BR,Math.min(FW/2+GOAL-BR,bl.x)); if(bl.y<-lim){bl.y=-lim;bl.vy=0;bl.vx*=.5} if(bl.y>FH+lim){bl.y=FH+lim;bl.vy=0;bl.vx*=.5} if(bl.y>-BR&&bl.y<10){bl.y=-BR;bl.vy=0} if(bl.y<FH+BR&&bl.y>FH-10){bl.y=FH+BR;bl.vy=0} };
  const draw=now=>{
    g.setTransform(1,0,0,1,0,0); g.drawImage(bg,0,0); g.setTransform(dpr,0,0,dpr,0,0); boards(now); g.drawImage(fg,0,0,W,HH);
    if(shake>0){ shake=Math.max(0,shake-.04); g.translate((Math.random()-.5)*6*shake,(Math.random()-.5)*6*shake); }
    // marcador en el centro, sobre la pista
    g.save(); g.font=`700 ${15*k}px Oswald, Arial, sans-serif`; g.textBaseline='middle'; g.textAlign='center'; g.fillStyle='rgba(255,255,255,.34)';
    if(duo){ g.save(); g.translate(X(14),Y(FH/2-10)); g.rotate(Math.PI); g.fillText(score[1],0,0); g.restore(); } else g.fillText(score[1],X(14),Y(FH/2-10)); g.fillText(score[0],X(14),Y(FH/2+11)); g.restore();
    const my=phase==='aim'&&(turn===0||duo);
    if(my&&!aim){ const pu=.5+.5*Math.sin(now/260); g.strokeStyle=`rgba(255,240,150,${.45+.5*pu})`; g.lineWidth=.9*k; for(const c of bs) if(c.team===turn){ g.beginPath(); g.arc(X(c.x),Y(c.y),(CR+1.1+pu*.9)*k,0,7); g.stroke(); } }
    for(const c of bs){ if(c.team<0) continue; const s=c.team?rivals[c.n]:spr[0], z=s.width/dpr; g.save(); g.translate(X(c.x),Y(c.y)); g.rotate(c.a+(duo&&c.team?Math.PI:0)); g.drawImage(s,-z/2,-z/2,z,z); g.restore(); }
    const b=bs[bs.length-1], br=BR*k; g.fillStyle='rgba(0,20,60,.3)'; g.beginPath(); g.ellipse(X(b.x)+br*.15,Y(b.y)+br*.3,br,br*.95,0,0,7); g.fill();
    g.save(); g.translate(X(b.x),Y(b.y)); g.rotate(b.a); if(o.balon) g.drawImage(o.balon,-br,-br,2*br,2*br); else { g.fillStyle='#fff'; g.beginPath(); g.arc(0,0,br,0,7); g.fill(); } g.restore();
    if(aim){ const q=aimOf(); if(q) arrow(bs[aim.i],q.a,q.p); } if(plan) arrow(bs[plan.i],plan.a,plan.p*Math.min(1,(now-plan.t)/450));
    if(first&&my&&!aim){ const c=bs[4], t=(now/1500)%1, e=Math.min(1,t*1.5); arrow(c,-Math.PI/2-.35,e*.8); const hx=X(c.x)+Math.sin(.35)*e*24*k, hy=Y(c.y)+Math.cos(.35)*e*24*k; g.fillStyle='rgba(255,255,255,.95)'; g.strokeStyle='#0B2F5C'; g.lineWidth=2; g.beginPath(); g.arc(hx,hy,3.4*k,0,7); g.fill(); g.stroke(); txt('Tira hacia atrás y suelta',W/2,Y(FH/2-24),7.2*k); }
    else if(phase==='aim'&&!msg&&now-t0<900&&!aim){ const s=duo?(turn?'Turno rojo':'Turno Quinta'):(turn?rivalName(lvl):'Te toca'); if(!(turn&&!duo)) txt(s,W/2,Y(FH/2),8.5*k,'#FFE27A',duo&&turn); }
    if(conf.length){ for(const c of conf){ c.x+=c.vx/60; c.y+=c.vy/60; c.vx*=.96; c.vy*=.96; c.r+=.2; g.save(); g.translate(X(c.x),Y(c.y)); g.rotate(c.r); g.fillStyle=c.c; g.fillRect(-1.3*k,-.7*k,2.6*k,1.4*k); g.restore(); } if(phase!=='goal'&&phase!=='end') conf=[]; }
    if(phase==='goal'||phase==='end'){ const z=Math.min(1,(now-msgT)/200), rot=duo&&score[1]>prev[1]; txt(msg,W/2,Y(FH/2)-(rot?-1:1)*4*k,18*k*(.6+.4*z),'#FFD23F',rot); txt(rot?`${score[1]} - ${score[0]}`:`${score[0]} - ${score[1]}`,W/2,Y(FH/2)+(rot?-1:1)*13*k,11*k,'#fff',rot); }
  };
  const P=e=>{ const r=cv.getBoundingClientRect(); return {x:(e.clientX-r.left-ox)/k, y:(e.clientY-r.top-oy)/k}; };
  cv.addEventListener('pointerdown',e=>{ if(aim||phase!=='aim'||(turn===1&&!duo)) return; const p=P(e); let bi=-1, bd=CR*1.9; bs.forEach((c,i)=>{ if(c.team!==turn) return; const d=Math.hypot(c.x-p.x,c.y-p.y); if(d<bd){ bd=d; bi=i; } }); if(bi<0) return;
    e.preventDefault(); try{ cv.setPointerCapture(e.pointerId); }catch(_){} aim={i:bi,x:p.x,y:p.y,id:e.pointerId}; msg=''; });
  cv.addEventListener('pointermove',e=>{ if(aim&&e.pointerId===aim.id){ const p=P(e); aim.x=p.x; aim.y=p.y; } },{signal:ac.signal});
  cv.addEventListener('pointerup',e=>{ if(!aim||e.pointerId!==aim.id) return; const p=P(e); aim.x=p.x; aim.y=p.y; const q=aimOf(), i=aim.i; aim=null; if(q){ first=false; fire(i,q.a,q.p); } },{signal:ac.signal});
  cv.addEventListener('pointercancel',e=>{ if(aim&&e.pointerId===aim.id) aim=null; },{signal:ac.signal});
  requestAnimationFrame(frame);
  return {get bs(){return bs}, get phase(){return phase}, get turn(){return turn}, get score(){return score}, at:(x,y)=>[X(x),Y(y)]};
}

/* Pantalla con botones dibujada en el lienzo */
function menu(g, cv, W, H, paint, buttons){
  const ac=new AbortController(), bw=Math.min(W*.8,300), bh=54, gap=12, y0=H*.6;
  const box=buttons.map((b,i)=>({x:(W-bw)/2,y:y0+i*(bh+gap),b}));
  paint(); g.save(); g.textAlign='center'; g.textBaseline='middle';
  box.forEach(({x,y,b},i)=>{ g.fillStyle=i?'#FFFCF5':'#F2B544'; g.strokeStyle='#0B2F5C'; g.lineWidth=3; g.beginPath(); if(g.roundRect) g.roundRect(x,y,bw,bh,16); else g.rect(x,y,bw,bh); g.fill(); g.stroke();
    g.fillStyle='#111'; g.font='600 20px Oswald, Arial, sans-serif'; g.fillText(b[0],W/2,y+bh/2+1); });
  g.restore();
  cv.addEventListener('pointerup',e=>{ const r=cv.getBoundingClientRect(), x=e.clientX-r.left, y=e.clientY-r.top; const q=box.find(q=>x>=q.x&&x<=q.x+bw&&y>=q.y&&y<=q.y+bh); if(q){ ac.abort(); q.b[1](); } },{signal:ac.signal});
}
function title(g, s, x, y, size, col, max){ g.save(); g.font=`700 ${size}px Oswald, Arial, sans-serif`; const w=g.measureText(s).width; if(max&&w>max){ size*=max/w; g.font=`700 ${size}px Oswald, Arial, sans-serif`; }
  g.textAlign='center'; g.textBaseline='middle'; g.lineJoin='round'; g.lineWidth=size*.18; g.strokeStyle='#0B2F5C'; g.strokeText(s,x,y); g.fillStyle=col; g.fillText(s,x,y); g.restore(); }

function gameChapas(g, cv, W, H, logos, spr, end){
  let won=0, t0=0; const dpr=cv.width/W, esc=spr.escudo||null;
  soundButton(cv); cv.addEventListener('pointerup',()=>SND.start(cv),{once:true});
  const play=(mode,done)=>{ SND.start(cv); setTimeout(()=>SND.whistle(1),150); gameChapas.match=start({g,cv,W,H,mode,level:won+1,escudo:esc,balon:spr.balon,logos,done}); };
  const secs=()=>Math.max(1,Math.round((performance.now()-t0)/1000));
  const back=()=>{ g.fillStyle='#1E8EF0'; g.fillRect(0,0,W,H); g.strokeStyle='rgba(255,255,255,.35)'; g.lineWidth=4; g.beginPath(); g.arc(W/2,H*.3,W*.36,0,7); g.stroke(); g.beginPath(); g.moveTo(0,H*.3); g.lineTo(W,H*.3); g.stroke(); };
  const cap=(x,y,R,team,col,n)=>{ const c=capSprite(R*dpr,team,col,esc,n), z=c.width/dpr; g.drawImage(c,x-z/2,y-z/2,z,z); };
  const intro=()=>menu(g,cv,W,H,()=>{ back(); cap(W*.27,H*.2,W*.14,0,'',''); cap(W*.73,H*.2,W*.14,1,COLORS[0],7); title(g,'VS',W/2,H*.2,W*.09,'#fff');
    title(g,'¿Cuántos rivales aguantas?',W/2,H*.41,W*.085,'#FFE27A',W*.92); title(g,'Cada uno falla menos que el anterior',W/2,H*.5,W*.05,'#fff',W*.9); },
    [['Contra la máquina',()=>{ won=0; t0=performance.now(); play('cpu',after); }],['Dos en este móvil',()=>play('duo',afterDuo)]]);
  const after=r=>{ SND.whistle(3); if(r.winner!==0) return end(won,secs()); won++;
    menu(g,cv,W,H,()=>{ back(); cap(W/2,H*.18,W*.15,1,COLORS[won%COLORS.length],7); title(g,`${won} ${won===1?'rival fuera':'rivales fuera'}`,W/2,H*.38,W*.11,'#FFE27A',W*.92); title(g,'Ahora: '+rivalName(won+1),W/2,H*.49,W*.075,'#fff',W*.92); },
      [['Siguiente rival',()=>play('cpu',after)],['Me planto aquí',()=>end(won,secs())]]); };
  const afterDuo=r=>{ SND.whistle(3); menu(g,cv,W,H,()=>{ back(); if(r.winner===0) cap(W/2,H*.18,W*.15,0,'',''); else cap(W/2,H*.18,W*.15,1,'#E23D4B',7); title(g,r.winner===0?'Gana la Quinta':'Ganan los rojos',W/2,H*.38,W*.11,'#FFE27A',W*.92); title(g,`${Math.max(r.gf,r.ga)} - ${Math.min(r.gf,r.ga)}`,W/2,H*.49,W*.09,'#fff'); },
    [['Revancha',()=>play('duo',afterDuo)],['Volver',intro]]); };
  g.setTransform(dpr,0,0,dpr,0,0); intro();
}
gameChapas._={formation,step,think,run,still,clone,VMAX,aiCfg,SND};
if(typeof module!=='undefined'&&module.exports) module.exports=gameChapas; else root.gameChapas=gameChapas;
})(typeof window!=='undefined'?window:globalThis);
