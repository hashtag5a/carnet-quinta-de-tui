(function(root){
'use strict';
/* Sonido de los juegos del carnet.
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
    kick(p){ if(!live()) return; const t=ac.currentTime; p=Math.min(1,p||.6); tone(170+60*p,t,.2+.2*p,.14,'sine',fx,62); hiss(t,.12+.14*p,.05,1300); hiss(t+.02,.04+.08*p,.25,900+900*p,.8,'bandpass',fx,.05); },
    save(){ if(!live()) return; const t=ac.currentTime; hiss(t,.3,.07,620,.8); tone(130,t,.3,.12,'sine',fx,70); hiss(t+.05,.12,.8,900,.5,'bandpass',fx,.1); tone(hz(76),t+.08,.1,.12,'triangle'); tone(hz(81),t+.18,.1,.25,'triangle'); },
    miss(){ if(!live()) return; const t=ac.currentTime; hiss(t,.2,.6,420,.6,'bandpass',fx,.12); tone(240,t,.2,.35,'triangle',fx,150); },
    touch(n){ if(!live()) return; const t=ac.currentTime, P=[0,2,4,7,9]; n=Math.min(n,20); tone(190,t,.3,.1,'sine',fx,95); hiss(t,.1,.03,1700); tone(hz(67+P[n%5]+12*Math.floor(n/5)*.5),t+.01,.07,.14,'triangle'); },
    target(big){ if(!live()) return; const t=ac.currentTime; hiss(t,.16,.05,2600); (big?[79,83,86,91]:[79,86]).forEach((n,i)=>tone(hz(n),t+i*.07,.13,.18,'triangle')); },
    dodge(n){ if(!live()) return; const t=ac.currentTime; hiss(t,.2,.12,1500,.9,'bandpass',fx,.03); tone(hz(72+(n%5)*2),t,.13,.08,'triangle'); },
    extra(){ if(!live()) return; const t=ac.currentTime; [67,72,79].forEach((n,i)=>tone(hz(n),t+i*.07,.12,.14,'triangle')); },
    fail(){ if(!live()) return; const t=ac.currentTime; tone(110,t,.32,.2,'sine',fx,50); hiss(t,.18,.08,500); [62,58,53].forEach((n,i)=>tone(hz(n),t+.12+i*.15,.11,.22,'triangle')); },
    tic(){ if(!live()) return; tone(1250,ac.currentTime,.13,.06,'triangle'); },
    whistle(n){ if(!live()) return; for(let i=0;i<(n||1);i++){ const t=ac.currentTime+i*.28, d=i===(n||1)-1?.4:.15; const o=ac.createOscillator(), l=ac.createOscillator(), lg=ac.createGain(), g=ac.createGain(); o.type='triangle'; o.frequency.value=2650; l.frequency.value=38; lg.gain.value=150; l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(.06,t+.02); g.gain.setValueAtTime(.06,t+d); g.gain.linearRampToValueAtTime(.0001,t+d+.05); o.connect(g); g.connect(fx); o.start(t); l.start(t); o.stop(t+d+.1); l.stop(t+d+.1); } },
    _:{build,bar,Q}
  };
}
const SND=sound();
const ICON={true:'<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',false:'<path d="M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5"/>'};
/* Botón de silencio. Con slot va dentro de ese hueco (cabecera del juego); sin él, encima del lienzo. Tocar el juego arranca el sonido. */
function soundButton(cv, slot){
  const h=slot||cv.parentElement; h.querySelectorAll('.chsnd').forEach(b=>b.remove());
  const b=document.createElement('button'); b.type='button'; b.className='chsnd';
  b.style.cssText=(slot?'':'position:absolute;top:4px;right:4px;')+'width:44px;flex:none;height:44px;min-height:0;margin:0;padding:9px;border-radius:50%;border:2px solid #0B2F5C;background:#fff;color:#0B2F5C;box-shadow:none;display:block;cursor:pointer';
  const paint=()=>{ b.innerHTML=`<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block">${ICON[SND.on]}</svg>`; b.setAttribute('aria-label',SND.on?'Quitar el sonido':'Poner el sonido'); };
  b.onclick=()=>{ SND.toggle(); SND.start(cv); paint(); }; paint(); slot?slot.append(b):cv.after(b);
  SND.start(cv); cv.addEventListener('pointerup',()=>SND.start(cv));
}
root.SND=SND; root.soundButton=soundButton;
})(window);
