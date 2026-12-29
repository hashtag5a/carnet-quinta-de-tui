(function(root){
'use strict';
/* Sonido de los juegos del carnet.
   Todo se genera en el móvil (no hay archivos): golpes, palo, gol, pitido, murmullo de grada y una música distinta por juego.
   El navegador solo deja sonar tras tocar la pantalla. El silencio se recuerda en el móvil (qt_sonido). */
function sound(){
  let ac=null, out=null, fx=null, music=null, noise=null, timer=0, beat=0, nextT=0, lastHit=-1, crowd=null;
  const VOL=.3; let on=true; try{ on=localStorage.getItem('qt_sonido')!=='0'; }catch(e){}
  const build=ctx=>{ ac=ctx; const c=ac.createDynamicsCompressor(); c.threshold.value=-14; c.ratio.value=6; out=ac.createGain(); out.gain.value=on?.9:0; out.connect(c); c.connect(ac.destination);
    fx=ac.createGain(); fx.gain.value=2.6; fx.connect(out); music=ac.createGain(); music.gain.value=VOL; music.connect(out);
    noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate); const d=noise.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; };
  const env=(g,t,v,a,d)=>{ g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+a); g.gain.exponentialRampToValueAtTime(.0001,t+a+d); };
  const tone=(f,t,v,d,type,to,f2,a)=>{ const o=ac.createOscillator(), g=ac.createGain(); o.type=type||'sine'; o.frequency.setValueAtTime(f,t); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+d); env(g,t,v,a||.004,d); o.connect(g); g.connect(to||fx); o.start(t); o.stop(t+d+.1); };
  const hiss=(t,v,d,f,q,type,to,a)=>{ const s=ac.createBufferSource(), b=ac.createBiquadFilter(), g=ac.createGain(); s.buffer=noise; s.loop=true; b.type=type||'bandpass'; b.frequency.value=f; b.Q.value=q||1; env(g,t,v,a||.003,d); s.connect(b); b.connect(g); g.connect(to||fx); s.start(t,Math.random()); s.stop(t+d+(a||0)+.1); return b; };
  const hz=n=>440*Math.pow(2,(n-69)/12);
  /* ---------- músicas ----------
     Una por juego, cada una con su ritmo y sus instrumentos. bar(i,t) programa la semicorchea i en el instante t.
     Todas alternan dos partes de ocho compases para que no se haga pesado. */
  let drive=null;
  const M={
    // instrumentos
    syn(n,t,v,d,type,cut,to){ const o=ac.createOscillator(), f=ac.createBiquadFilter(), g=ac.createGain(); o.type=type; o.frequency.value=hz(n); f.type='lowpass'; f.Q.value=3; f.frequency.setValueAtTime(cut,t); f.frequency.exponentialRampToValueAtTime(Math.max(120,cut*.25),t+d); env(g,t,v,.004,d); o.connect(f); f.connect(g); g.connect(to||music); o.start(t); o.stop(t+d+.1); },
    kick(t,v){ tone(150,t,v,.2,'sine',music,45); hiss(t,v*.2,.015,1800,1,'bandpass',music); },
    snare(t,v){ hiss(t,v,.13,1900,.6,'bandpass',music); tone(190,t,v*.5,.08,'triangle',music,130); },
    clap(t,v){ for(const k of [0,.012,.026]) hiss(t+k,v,k?.12:.02,1300,1.2,'bandpass',music); },
    hat(t,v,d){ hiss(t,v,d||.03,8000,1,'highpass',music); },
    string(n,t,v,d){ this.syn(n,t,v,d,'sawtooth',2600); tone(hz(n),t,v*.5,d,'triangle',music); },
    flute(n,t,v,d){ const o=ac.createOscillator(), l=ac.createOscillator(), lg=ac.createGain(), g=ac.createGain(); o.frequency.value=hz(n); l.frequency.value=5.5; lg.gain.value=hz(n)*.008; l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(v,t+.05); g.gain.setValueAtTime(v,t+d*.7); g.gain.linearRampToValueAtTime(.0001,t+d); o.connect(g); g.connect(music); o.start(t); l.start(t); o.stop(t+d+.05); l.stop(t+d+.05); },
    guitar(n,t,v,d){ if(!drive||drive.context!==ac){ drive=ac.createWaveShaper(); const c=new Float32Array(1024); for(let i=0;i<1024;i++) c[i]=Math.tanh((i/512-1)*9); drive.curve=c; const f=ac.createBiquadFilter(), g=ac.createGain(); f.type='lowpass'; f.frequency.value=2600; g.gain.value=.16; drive.connect(f); f.connect(g); g.connect(music); } for(const k of [0,7,12]){ const o=ac.createOscillator(), g=ac.createGain(); o.type='sawtooth'; o.frequency.value=hz(n+k); o.detune.value=k; g.gain.setValueAtTime(v,t); g.gain.setValueAtTime(v,t+d*.75); g.gain.linearRampToValueAtTime(.0001,t+d); o.connect(g); g.connect(drive); o.start(t); o.stop(t+d+.02); } }
  };
  const TRACKS={
    // Penaltis: suspense, latido de corazón y cuerdas pellizcadas
    penaltis:{bpm:92, vol:1.4, bar(i,t){ const s=i%16, b=Math.floor(i/16), B=b%16>=8, r=[38,38,34,33][b%4], ar=[[62,65,69],[62,65,69],[58,62,65],[57,61,64]][b%4];
      if(s===0) M.kick(t,.75); if(s===3) M.kick(t,.45); if(B&&s===8) M.kick(t,.5);
      if(s%2===0) M.syn(r+(s===14?1:0),t,.3,.18,'sawtooth',500);
      if([4,7,10,12].includes(s)) M.string(ar[[4,7,10,12].indexOf(s)%3]+(B?12:0),t,.13,.13);
      if(B&&s===0) M.syn(ar[2]+12,t,.05,2.2,'sawtooth',1500); if(s%4===2) M.hat(t,.05);
      if(b%4===3&&s>=8) M.snare(t,.03+.018*(s-8)); }},
    // Toques: samba, con surdo, tamborim, guitarra y flauta
    toques:{bpm:102, vol:.9, bar(i,t){ const s=i%16, b=Math.floor(i/16), B=b%16>=8, ch=[[50,60,65,69],[43,59,65,69],[48,59,64,67],[45,61,64,67]][b%4];
      M.hat(t,[.13,.04,.06,.1][s%4],.035); if(s===4) tone(82,t,.4,.16,'sine',music,66); if(s===12) tone(74,t,.75,.32,'sine',music,54);
      if('x.x.xx.x.x.x.xx.'[(s+(b%2)*8)%16]==='x') { tone(880,t,.1,.035,'triangle',music,620); hiss(t,.08,.02,3000,1,'bandpass',music); }
      if([0,3,6,10,13].includes(s)) ch.slice(1).forEach((n,k)=>M.syn(n,t+k*.008,.1,.22,'triangle',3000)); if(s===0||s===8) tone(hz(s?ch[0]+7-12:ch[0]-12),t,.4,.3,'triangle',music);
      if(B){ const L=[[0,81,3],[3,79,3],[6,77,6],[16,74,3],[19,77,3],[22,79,8],[32,76,3],[35,79,3],[38,83,6],[48,81,4],[52,79,4],[56,76,7]].find(x=>x[0]===i%64); if(L) M.flute(L[1],t,.13,L[2]*60/102/4); } }},
    // Portero: rock de grada, guitarra con distorsión y palmas
    portero:{bpm:100, vol:.6, bar(i,t){ const s=i%16, b=Math.floor(i/16), B=b%16>=8, r=[40,43,45,B?48:38][b%4], q=60/100/4;
      if([0,6,8].includes(s)) M.kick(t,.8); if(s===4||s===12){ M.clap(t,.3); M.snare(t,.22); } if(s%2===0) M.hat(t,s%4?.07:.04);
      if(!B){ if(s===0) M.guitar(r,t,.3,q*5); else if([6,8,10,14].includes(s)) M.guitar(r,t,.26,q*1.3); } else if(s%2===0) M.guitar(r+(s===12?3:s===14?2:0),t,s%8?.2:.3,q*(s%8?1.1:1.9));
      if(s%4===0) tone(hz(r-12),t,.4,.25,'triangle',music);
      if(B){ const L=[[0,76],[6,79],[12,81],[16,83],[24,81],[28,79],[32,81],[38,84],[44,83],[48,79],[56,76]].find(x=>x[0]===i%64); if(L) M.syn(L[1],t,.12,.45,'sawtooth',2400); } }},
    // Regate: maquinita de los ochenta, a toda velocidad
    regate:{bpm:156, vol:.95, bar(i,t){ const s=i%16, b=Math.floor(i/16), B=b%16>=8, c=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]][b%4];
      tone(hz(c[i%3]+(s%8<4?12:24)),t,.07,.07,'square',music); if(s%4!==1&&s%2===0) tone(hz(c[0]-12-(s%8===6?-12:0)),t,.16,.1,'square',music);
      if(s%8===0) tone(170,t,.6,.09,'square',music,45); if(s%8===4) hiss(t,.22,.08,2600,.5,'bandpass',music); if(s%2) hiss(t,.05,.02,9000,1,'highpass',music);
      if(B){ const L=[[0,76],[4,81],[8,84],[12,83],[14,81],[16,77],[20,81],[24,79],[28,77],[32,79],[36,76],[40,72],[44,76],[48,74],[52,79],[56,83],[60,79],[62,81]].find(x=>x[0]===i%64); if(L){ tone(hz(L[1]),t,.12,.17,'square',music); tone(hz(L[1])*1.006,t,.06,.17,'square',music); } } }},
    // Diana: disco, bombo a negras y bajo saltarín
    diana:{bpm:120, vol:.72, bar(i,t){ const s=i%16, b=Math.floor(i/16), B=b%16>=8, c=[[45,60,64,67],[50,60,66,69],[41,60,64,69],[40,59,62,68]][b%4];
      if(s%4===0) M.kick(t,.75); if(s===4||s===12) M.clap(t,.28); if(s%4===2) M.hat(t,.16,.09); else M.hat(t,.04);
      const bl='o.O.o.Oo.oO.o.O.'[s]; if(bl!=='.') M.syn(c[0]-12+(bl==='O'?12:0),t,.42,.13,'sawtooth',900);
      if([3,6,11].includes(s)) c.slice(1).forEach(n=>M.syn(n+12,t,.07,.12,'sawtooth',3200));
      if(B&&s%8===0){ const n=[[79,76],[78,81],[81,84],[80,83]][b%4][s/8]; M.syn(n,t,.09,.9,'sawtooth',2200); M.syn(n+.08,t,.07,.9,'sawtooth',2200); } }},
    // Chapas: patio de recreo, marimba y maraca
    chapas:{bpm:104, vol:1, bar(i,t){ if(i%2) return; i/=2; const CH=[[48,64,67,72],[43,62,67,71],[45,64,69,72],[41,65,69,72]], PAT=[0,2,1,3,2,1,3,2], c=CH[Math.floor(i/8)%4], k=i%8, v=Math.floor(i/32)%2;
      if(k===0||k===3||k===6) tone(hz(c[0]-(k===6?0:12)),t,.5,.46,'triangle',music);
      if(!(v===0&&(k===5||k===7))){ const n=hz(c[1+PAT[k]%3]+(PAT[k]===3?12:0)); tone(n,t,.26,.32,'sine',music); tone(n*4,t,.05,.08,'sine',music); }
      hiss(t,k%2?.10:.05,.05,7000,1,'highpass',music); }},
    // Corre: carreira alegre, bombo a galope e melodía que sobe
    corre:{bpm:144, vol:.8, bar(i,t){ const s=i%16, b=Math.floor(i/16), B=b%8>=4, c=[[48,64,67,72],[43,62,67,71],[45,60,64,69],[41,60,65,69]][b%4];
      if(s%4===0) M.kick(t,.6); if(s===4||s===12){ M.clap(t,.2); M.snare(t,.14); } if(s%2===0) M.hat(t,s%4===2?.12:.05); else if(b%4===3&&s>8) M.snare(t,.07);
      if(s%2===0) tone(hz(c[0]-(s%4?0:12)),t,.36,.15,'triangle',music); if([2,6,10,14].includes(s)) c.slice(1).forEach(n=>tone(hz(n),t,.055,.1,'square',music));
      const L=(B?[[0,79],[3,79],[6,81],[8,83],[12,84],[16,83],[19,81],[22,79],[24,74],[32,76],[35,76],[38,79],[40,81],[44,84],[48,81],[51,79],[54,77],[56,81],[60,83]]:[[0,72],[4,76],[6,79],[8,76],[16,74],[20,79],[24,71],[32,72],[36,76],[38,81],[40,76],[48,77],[52,81],[56,79],[60,74]]).find(x=>x[0]===i%64); if(L) tone(hz(L[1]),t,B?.13:.1,.16,'square',music); }}
  };
  let track=TRACKS.chapas;
  const tick=()=>{ if(ac.state!=='running') return; if(nextT<ac.currentTime) nextT=ac.currentTime+.05; while(nextT<ac.currentTime+.35){ track.bar(beat++,nextT); nextT+=15/track.bpm; } };
  const live=()=>ac&&on&&ac.state==='running';
  return {
    get on(){ return on; },
    start(cv, game){ if(TRACKS[game]&&track!==TRACKS[game]){ track=TRACKS[game]; beat=0; nextT=0; } const A=root.AudioContext||root.webkitAudioContext; if(!A) return; try{ if(!ac) build(new A()); ac.resume(); }catch(e){ return; }
      if(game) beat=0; music.gain.setTargetAtTime(VOL*track.vol,ac.currentTime,.05);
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
    _:{build,TRACKS}
  };
}
const SND=sound();
const ICON={true:'<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',false:'<path d="M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5"/>'};
/* Botón de silencio. Con slot va dentro de ese hueco (cabecera del juego); sin él, encima del lienzo. Tocar el juego arranca el sonido. */
function soundButton(cv, slot, game){
  const h=slot||cv.parentElement; h.querySelectorAll('.chsnd').forEach(b=>b.remove());
  const b=document.createElement('button'); b.type='button'; b.className='chsnd';
  b.style.cssText=(slot?'':'position:absolute;top:4px;right:4px;')+'width:44px;flex:none;height:44px;min-height:0;margin:0;padding:9px;border-radius:50%;border:2px solid #0B2F5C;background:#fff;color:#0B2F5C;box-shadow:none;display:block;cursor:pointer';
  const paint=()=>{ b.innerHTML=`<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block">${ICON[SND.on]}</svg>`; b.setAttribute('aria-label',SND.on?'Quitar o son':'Poñer o son'); };
  b.onclick=()=>{ SND.toggle(); SND.start(cv); paint(); }; paint(); slot?slot.append(b):cv.after(b);
  SND.start(cv,game); cv.addEventListener('pointerup',()=>SND.start(cv));
}
root.SND=SND; root.soundButton=soundButton;
})(window);
