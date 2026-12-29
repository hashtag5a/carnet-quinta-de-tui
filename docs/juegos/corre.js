/* Corre, que empeza: o xogador chega tarde ao adestramento e corre pola Tui de verdade, da Catedral á porta azul do Gustavo Rodríguez.
   Lo abre openGame() en docs/index.html: gameCorre(g, cv, W, H, logos, spr, end) acaba llamando a end(puntos, segundos).

   La ciudad está en 3D: calles hechas con fachadas planas dibujadas (juegos/corre/*.webp), suelo, escaleras y recortes de pie.
   Medidas en "alturas": 1 = 2,5 m; el corredor mide 0,575. Cada calle tiene sus coordenadas: u = avance, v = hacia la derecha.
   La ruta (s) une los ejes de las calles con curvas, y la cámara va por esa misma ruta, detrás del corredor. */
(function(root){
'use strict';
const SND=root.SND, DIR='juegos/corre/';
const LANE=.36, ZR=1.42, F=.92, CAM=1.2;     // carriles, distancia de la cámara al corredor, zoom y altura de la cámara
const TIME=82;                               // segundos hasta el inicio del entreno
const V0=3.1, V1=4.5;                        // velocidad al salir y al llegar
const JUMP=.66, JH=.46, SLIDE=.66;           // salto (segundos, altura) y agachada
const PASO=.4, ALTO=.09;                     // peldaño: fondo y alto

/* ---------- a cidade: rúas e percorrido ---------- */
/* L: largo hasta la esquina · g: giro al final (1 derecha, -1 izquierda) · r: radio de la curva · b: bajadas [desde, hasta, cuánto, peldaños (0 = rampa)] */
const esc=(u,n)=>[u,u+n*PASO,n*ALTO,n];
const RUAS=[
  {n:'A Catedral',       L:16,   g:1, r:1.7, b:[esc(2,8)]},
  {n:'Rúa Seijas',       L:29.6, g:-1,r:1.5, b:[]},
  {n:'Porta da Pía',     L:15.5, g:1, r:1.8, b:[]},
  {n:'Rúa Ordóñez',      L:9,    g:-1,r:1.7, b:[]},
  {n:'As escaleiras',    L:18,   g:1, r:2,   b:[esc(3,11),esc(9,11)]},
  {n:'A Corredoira',     L:62,   g:1, r:2,   b:[]},
  {n:'O parque',         L:46,   g:-1,r:1.8, b:[esc(4.2,16)]},
  {n:'O xardín',         L:53.65,g:0, r:0,   b:[[16,23,.9,0]]}
];
const RT=[]; let TOTAL=0;                    // trozos de la ruta: {i,s0,s1,u0} rectos y {i,s0,s1,arco} curvas
{ let x=0,z=0,d=0,y=0,s=0,r0=0; for(let i=0;i<RUAS.length;i++){ const R=RUAS[i]; R.x=x; R.z=z; R.d=d; R.y=y; R.f=[[0,1],[1,0],[0,-1],[-1,0]][d]; R.t=[R.f[1],-R.f[0]];
    RT.push({i,s0:s,s1:s+=R.L-r0-R.r,u0:r0}); R.s=RT[RT.length-1]; if(R.r) RT.push({i,s0:s,s1:s+=R.r*Math.PI/2,arco:1});
    x+=R.f[0]*R.L; z+=R.f[1]*R.L; d=(d+R.g+4)%4; r0=R.r; for(const b of R.b) y-=b[2]; } TOTAL=s; }
const S=(i,u)=>RUAS[i].s.s0+u-RUAS[i].s.u0;                              // punto de la ruta que corresponde a la rúa i, avance u
const P=(i,u,v)=>{ const R=RUAS[i]; return [R.x+R.f[0]*u+R.t[0]*v, R.z+R.f[1]*u+R.t[1]*v]; };
const alt=(i,u)=>{ let y=RUAS[i].y; for(const b of RUAS[i].b) y-=b[2]*Math.max(0,Math.min(1,(u-b[0])/(b[1]-b[0]))); return y; };
function ruta(s){ s=Math.max(-9,Math.min(TOTAL+8,s)); const c=RT.find(c=>s<c.s1)||RT[RT.length-1], R=RUAS[c.i], h=R.d*Math.PI/2;
  if(!c.arco){ const u=c.u0+s-c.s0, p=P(c.i,u,0); return {x:p[0],z:p[1],h,y:alt(c.i,u),i:c.i,u}; }
  const a=(s-c.s0)/R.r, p=P(c.i,R.L-R.r+Math.sin(a)*R.r,R.g*(1-Math.cos(a))*R.r); return {x:p[0],z:p[1],h:h+R.g*a,y:alt(c.i,R.L),i:c.i,u:R.L,arco:1}; }
/* Pasamáns de aceiro do medio das escaleiras de Galerías (dous tramos, como na foto): saltando encima se baja patinando */
const VARAS=RUAS[4].b.map(b=>[S(4,b[0])-.1,S(4,b[1])+.1]), VH=.4;
const AMIGO=S(1,26.6);                       // punto donde se para a hablar, en la esquina de Ideas Peregrinas
const SITIOS=[[0,'A Catedral'],[S(1,2),'Rúa Seijas'],[AMIGO-7,'Ideas Peregrinas'],[S(2,2.5),'Porta da Pía'],[S(3,2),'Rúa Ordóñez'],[S(4,2),'As escaleiras'],[S(5,3),'A Corredoira'],[S(5,12),'O palco'],[S(5,22),'A igrexa branca'],[S(5,31),'O Seminario'],[S(5,52),'Os cabalos'],[S(6,3),'As escaleiras do parque'],[S(6,12.5),'O parque e a piscina'],[S(7,2),'O xardín'],[S(7,25),'O pavillón'],[S(7,46),'A porta azul']];

/* Cousas das rúas. Atlas: [folla, x, y, ancho, alto] · ALTURA: canto miden de pé */
const AT={platano:[2,2,350,440],conifera:[358,2,294,440],farol:[658,2,93,440],peregrino0:[757,2,233,420],magnolio:[996,2,351,400],chopo:[2,448,128,400],peregrino1:[136,448,224,390],peregrino2:[366,448,204,390],busto:[576,448,123,330],pilar:[705,448,94,260],tobogan:[805,448,245,230],berlingo:[1056,448,219,210],coche1:[2,854,221,200],columpio:[229,854,270,200],coche2:[505,854,243,190],furgo:[754,854,389,190],coche3:[1149,854,232,180],coche4:[2,1060,366,170],balaustre:[374,1060,433,170],arcoiris:[813,1060,236,130],seto:[2,1236,390,130]};
const CO={maceta:[648,0,286,300],cajas:[938,0,178,300],conos:[0,464,300,276],mesa:[304,464,300,271],saco:[608,464,300,241],valla:[912,464,300,238],palmera:[0,744,300,204],banco:[304,744,300,168]};
const REC={}; for(const k in AT) REC[k]=['atlas',...AT[k]]; for(const k in CO) REC[k]=['cosas',...CO[k]];
const ANCHO={conos:.27,valla:.31,saco:.27,maceta:.36,mesa:.40,cajas:.27};
const ALTURA={platano:2.6,conifera:4.4,farol:1.75,magnolio:2.2,chopo:3.2,busto:1.15,pilar:1.7,tobogan:1.25,columpio:.95,berlingo:.76,coche1:.68,coche2:.62,coche3:.6,coche4:.6,furgo:.76,arcoiris:.36,banco:.36,palmera:.62};
const BAIXO={conos:1,valla:1,saco:1};        // se saltan; las demás hay que rodearlas
const SW=370, SH=420;                        // celda de corredor.webp: 3 de carrera, salto, agachada, tropiezo, parado
const COUSAS=[['conos','maceta','valla'],['maceta','cajas','conos'],['mesa','conos','cajas'],['conos','valla','maceta'],['conos'],['mesa','conos','maceta','cajas','valla'],['cajas','valla','conos','saco'],['saco','conos','maceta','valla']];

/* Filas de obstáculos y balones. Siempre queda al menos un carril libre o que se salva saltando o agachándose; en curvas, escaleras y con el amigo, solo balones. */
const LIBRE=[[-9,S(0,9)],[S(4,1),S(4,15)],[S(6,2.5),S(6,12.5)],[AMIGO-8,AMIGO+2.5],[TOTAL-6,TOTAL+9]]; for(const c of RT) if(c.arco) LIBRE.push([c.s0-1.6,c.s1+2.2]);
function route(rnd){
  rnd=rnd||Math.random; const it=[], pick=a=>a[Math.floor(rnd()*a.length)]; let d=S(0,9.2), free=1;
  const fila=(a,b,l,y,p)=>{ for(let q=a;q<=b;q+=p||.72) it.push({d:q,l,k:'balon',y:y==null?.14:y}); };
  fila(S(0,2.6),S(0,6),1); fila(S(6,4.6),S(6,10.8),0); fila(S(6,4.6),S(6,10.8),2);
  for(const V of VARAS) fila(V[0]+.7,V[1]-.3,1,VH+.1); const L=pick([0,2]); fila(VARAS[0][0]+1,VARAS[0][0]+2.6,L); fila(VARAS[1][0]+1,VARAS[1][0]+2.6,2-L);
  for(const c of RT) if(c.arco) fila(c.s0,c.s1,RUAS[c.i].g>0?2:0);
  for(;;){
    let z; while((z=LIBRE.find(r=>d>=r[0]&&d<r[1]))) d=z[1]+.01; if(d>TOTAL-7) break;
    const p=d/TOTAL, C=COUSAS[ruta(d).i], altas=C.filter(c=>!BAIXO[c]), baixas=C.filter(c=>BAIXO[c]);
    const gap=7.6-2*p, r=rnd(), next=Math.max(0,Math.min(2,free+pick([-1,0,1])));
    const n=r<.36-.2*p?1:2; [0,1,2].filter(l=>l!==next).sort(()=>rnd()-.5).slice(0,n).forEach(l=>it.push({d,l,k:rnd()<.35||!altas.length?pick(baixas):pick(altas)}));
    let arc=0; const q=rnd(); if(d>30&&q<.2+.2*p){ it.push({d,l:next,k:pick(baixas)}); arc=1; } else if(d>50&&q<.34+.26*p) it.push({d,l:next,k:'pancarta'});
    for(let i=0;i<5;i++){ const o=(i-2)*.72, dd=d+o; if(!LIBRE.some(z=>dd>z[0]&&dd<z[1])) it.push({d:dd,l:next,k:'balon',y:arc?.14+Math.max(0,1-(o/1.5)*(o/1.5))*.44:.14}); }
    free=next; d+=gap;
  }
  return it.sort((a,b)=>a.d-b.d);
}

/* ---------- maqueta ---------- */
const TEX={emma:1.852,convento:1.806,reixas:1.862,furado:1.733,ideas:1.852,ideasf:1.34,verde:1.832,pia:1.822,artes:1.825,ordonez:1.816,galeria:1.822,caracas:1.9,corredoira:1.809,arcos:2.37,terrazas:1.806,seminario:2.359,casas:2.37,praza:1.806,lateral:2.404,igrexa:1.019,pavillon:1.941,palco:.732,cabalos:1.457,arco:.562,lousas:1,piscina:1.778,ceo:2.33,pedra:2,atlas:1,cosas:1,corredor:1};
const ALFA={igrexa:1,pavillon:1,palco:1,cabalos:1,arco:1,atlas:1,cosas:1,corredor:1};
const SOL=[.9,1.04,.96,1];                   // luz de una pared según hacia dónde mira (N, L, S, O)
function maqueta(){
  const op={}, tr=[], pe=[];                 // op: triángulos opacos por textura · tr: planos con transparencia · pe: recortes de pie
  const G=k=>op[k]||(op[k]=[]);
  const quad=(k,p,uv,l)=>{ const c=l==null?[1,1,1,1]:typeof l==='number'?[l,l,l,1]:l, a=G(k); for(const j of [0,1,2,0,2,3]) a.push(...p[j],...uv[j],...(c.length===4&&typeof c[0]==='number'?c:c[j])); };
  const dir=(i,o)=>SOL[(RUAS[i].d+o+4)%4];
  /* pared a lo largo de la rúa (v<0 izquierda, v>0 derecha); a..b = trozo de la fachada */
  const muro=(i,u0,v,h,k,o)=>{ o=o||{}; const a=o.a||0, b=o.b||1, u1=o.u1!=null?o.u1:u0+h*TEX[k]*(b-a), y=o.y!=null?o.y:alt(i,u0), left=(o.side||v)<0, A=P(i,u0,v), B=P(i,u1,v), l=dir(i,left?1:3)*(o.l||1), ta=left?a:b, tb=left?b:a, h1=o.h1!=null?o.h1:h, y1=o.y1!=null?o.y1:y, t0=o.t0||0, t1=o.t1!=null?o.t1:1;
    const p=[[A[0],y+h,A[1]],[B[0],y1+h1,B[1]],[B[0],y1,B[1]],[A[0],y,A[1]]], uv=[[ta,t0],[tb,t0],[tb,t1],[ta,t1]];
    if(ALFA[k]){ tr.push({k,p,uv,l:[l,l,l,1]}); return u1; }
    quad(k,p,uv,[[l,l,l,1],[l,l,l,1],[l*.8,l*.8,l*.82,1],[l*.8,l*.8,l*.82,1]]);
    if(!o.solo){ const s=left?-1:1, dp=o.dp||2.4, C=P(i,u0,v+s*dp), D=P(i,u1,v+s*dp), q=.86*dir(i,2), q2=.9*dir(i,0), tuv=[[0,0],[dp*.16,0],[dp*.16,h*.6],[0,h*.6]];   // costados y tejado
      quad('pedra',[[C[0],y+h,C[1]],[A[0],y+h,A[1]],[A[0],y,A[1]],[C[0],y,C[1]]],tuv,q); quad('pedra',[[B[0],y+h,B[1]],[D[0],y+h,D[1]],[D[0],y,D[1]],[B[0],y,B[1]]],tuv,q2);
      if(!o.plano){ const e=.16, A2=P(i,u0-.05,v-s*e), B2=P(i,u1+.05,v-s*e), C2=P(i,u0-.05,v+s*dp/2), D2=P(i,u1+.05,v+s*dp/2), w=(u1-u0)*1.6; quad('tella',[[C2[0],y+h+.62,C2[1]],[D2[0],y+h+.62,D2[1]],[B2[0],y+h-.03,B2[1]],[A2[0],y+h-.03,A2[1]]],[[0,0],[w,0],[w,2],[0,2]],l);
        quad('liso',[[A2[0],y+h-.03,A2[1]],[B2[0],y+h-.03,B2[1]],[B[0],y+h-.1,B[1]],[A[0],y+h-.1,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.42,.36,.31,1]); } }
    return u1; };
  /* pared de frente, que cierra la vista */
  const fronte=(i,u,v0,h,k,o)=>{ o=o||{}; const a=o.a||0, b=o.b||1, v1=o.v1!=null?o.v1:v0+h*TEX[k]*(b-a), y=o.y!=null?o.y:alt(i,u), A=P(i,u,v0), B=P(i,u,v1), l=dir(i,2)*(o.l||1), t0=o.t0||0, t1=o.t1!=null?o.t1:1, p=[[A[0],y+h,A[1]],[B[0],y+h,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]], uv=[[a,t0],[b,t0],[b,t1],[a,t1]];
    if(ALFA[k]) tr.push({k,p,uv,l:[l,l,l,1]}); else { quad(k,p,uv,l); if(!o.plano){ const C=P(i,u-.16,v0-.05), D=P(i,u-.16,v1+.05), E=P(i,u+1.2,v0-.05), J=P(i,u+1.2,v1+.05), w=(v1-v0)*1.6; quad('tella',[[E[0],y+h+.62,E[1]],[J[0],y+h+.62,J[1]],[D[0],y+h-.03,D[1]],[C[0],y+h-.03,C[1]]],[[0,0],[w,0],[w,2],[0,2]],l); } } return v1; };
  /* muro liso de pedra */
  const parede=(i,u0,u1,v,h,l,o)=>{ o=o||{}; const A=P(i,u0,v), B=P(i,u1,v), y=o.y!=null?o.y:alt(i,u0), h1=o.h1!=null?o.h1:h, w=(u1-u0)*.16; quad('pedra',[[A[0],y+h,A[1]],[B[0],y+h1,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,-h*.6],[w,-h1*.6],[w,0],[0,0]],l); };
  /* suelo; el borde junto a las paredes va más oscuro */
  const ESCALA={lousas:.86,asfalto:.7,herba:.3,terra:.75};
  const chan=(i,u0,u1,v0,v1,k,o)=>{ o=o||{}; const y0=(o.y!=null?o.y:alt(i,u0))+(o.dy||0), y1=(o.y1!=null?o.y1:o.y!=null?o.y:alt(i,u1))+(o.dy||0), e=ESCALA[k], uv=(u,v)=>[v*e,-u*e];
    const br=o.br?[[v0,v0+.4,.74,1],[v0+.4,v1-.4,1,1],[v1-.4,v1,1,.74]]:[[v0,v1,1,1]];
    for(const [a,b,la,lb] of br){ const p=[P(i,u1,a),P(i,u1,b),P(i,u0,b),P(i,u0,a)], q=o.l||1; quad(k,[[p[0][0],y1,p[0][1]],[p[1][0],y1,p[1][1]],[p[2][0],y0,p[2][1]],[p[3][0],y0,p[3][1]]],[uv(u1,a),uv(u1,b),uv(u0,b),uv(u0,a)],[[la*q,la*q,la*q,1],[lb*q,lb*q,lb*q,1],[lb*q,lb*q,lb*q,1],[la*q,la*q,la*q,1]]); } };
  /* escaleras de verdad: huella a huella, con el canto claro y la sombra del peldaño de arriba */
  const escaleira=(i,b,v0,v1)=>{ const y=alt(i,b[0]); for(let n=0;n<b[3];n++){ const a=b[0]+n*PASO, yy=y-(n+1)*ALTO, z=a+PASO; const st=(p,q,l)=>chan(i,p,q,v0,v1,'lousas',{y:yy,l});
      const A=P(i,a,v0), B=P(i,a,v1); quad('lousas',[[A[0],yy+ALTO,A[1]],[B[0],yy+ALTO,B[1]],[B[0],yy,B[1]],[A[0],yy,A[1]]],[[0,0],[2,0],[2,.06],[0,.06]],.55); st(a,a+.1,.7); st(a+.1,z-.07,n%2?.93:.99); st(z-.07,z,1.16); } };
  const pon=(i,u,v,k,o)=>{ const p=P(i,u,v); pe.push(Object.assign({k,x:p[0],z:p[1],y:alt(i,u),h:ALTURA[k]||1},o)); };

  /* 0 · Catedral: dentro do pórtico, escaleiras anchas, praza e Emma de fronte */
  chan(0,-10,2,-6,6,'lousas',{l:.9}); escaleira(0,RUAS[0].b[0],-6.5,5); chan(0,5.2,17.45,-7,4,'lousas'); chan(0,5.2,17.45,4,5,'lousas');
  fronte(0,1.6,-1.71,6,'arco',{l:.92}); for(const s of [-1,1]) parede(0,-10,1.6,s*1.4,7,.8);
  { let u=4; u=muro(0,u,-7,4,'reixas'); muro(0,u,-7,3.8,'pia',{b:.88}); } muro(0,5.55,4,5,'convento');
  /* 1 · Rúa Seijas: esquerda Emma e casas de pedra; dereita o edificio escuro, Cabalo Furado, Di Marco e Ideas Peregrinas */
  chan(1,4,28.2,-1.45,1.45,'lousas',{br:1});
  { muro(1,-7,-1.45,3.8,'pia',{b:.6}); let u=muro(1,-2.8,-1.45,4.3,'emma'); u=muro(1,u,-1.45,4,'reixas'); u=muro(1,u,-1.45,4.1,'pia'); muro(1,u,-1.45,4.3,'reixas',{u1:28.2}); }
  { let u=muro(1,4,1.45,5,'convento'); u=muro(1,u,1.45,3.5,'furado'); muro(1,u,1.45,4.9,'ideas',{u1:28.2}); }
  { const A=P(1,28.2,1.45), B=P(1,28.2,8), l=1.02, y=alt(1,28); quad('ideasf',[[B[0],y+4.9,B[1]],[A[0],y+4.9,A[1]],[A[0],y,A[1]],[B[0],y,B[1]]],[[0,0],[1,0],[1,1],[0,1]],l); }
  { let v=fronte(1,31.5,-4.85,5,'verde'); fronte(1,31.5,v,4,'pia',{b:.52}); parede(1,28.2,31.5,8,4,.95); }
  /* 2 · Porta da Pía */
  chan(2,-8,13.3,-1.4,1.9,'lousas',{br:1});
  { let u=muro(2,1.45,-1.4,4.1,'pia'); muro(2,u,-1.4,4.8,'corredoira',{a:.5,u1:13.3}); muro(2,4.85,1.9,4.6,'artes',{u1:13.3}); }
  /* 3 · Ordóñez */
  chan(3,-5,14,-2.2,2.2,'lousas',{br:1});
  { let u=muro(3,-5,-2.2,5.2,'ordonez'); muro(3,u,-2.2,4.4,'corredoira',{a:.62,u1:7.4}); muro(3,10.6,-2.2,3.8,'casas',{b:.4,u1:14}); muro(3,1.9,2.2,4.7,'galeria'); muro(3,10.46,2.2,4.4,'pia',{b:.45}); fronte(3,14,-4,4.6,'corredoira'); }
  /* 4 · Escaleiras de Galerías */
  const e4=RUAS[4].b, y4=alt(4,15); chan(4,2.2,3,-1.6,1.6,'lousas'); escaleira(4,e4[0],-1.6,1.6); chan(4,e4[0][1],e4[1][0],-1.6,1.6,'lousas'); escaleira(4,e4[1],-1.6,1.6); chan(4,e4[1][1],14.6,-1.6,1.6,'lousas');
  muro(4,2.2,-1.6,5,'pia',{b:.57,u1:7.4,y:alt(4,6)-.2}); muro(4,7.4,-1.6,3.9,'reixas',{y:y4,u1:14.6});
  parede(4,2.2,14.6,1.6,RUAS[4].y+.55-y4,.82,{y:y4,h1:2.05}); { const Y0=RUAS[4].y+.55, Y1=y4+2.05, A=P(4,2.2,1.52), B=P(4,14.6,1.52), C=P(4,2.2,1.95), D=P(4,14.6,1.95); quad('lousas',[[C[0],Y0+.06,C[1]],[D[0],Y1+.06,D[1]],[B[0],Y1+.06,B[1]],[A[0],Y0+.06,A[1]]],[[0,0],[9,0],[9,.3],[0,.3]],1.05); quad('lousas',[[A[0],Y0+.06,A[1]],[B[0],Y1+.06,B[1]],[B[0],Y1-.06,B[1]],[A[0],Y0-.06,A[1]]],[[0,0],[9,0],[9,.1],[0,.1]],.8); }
  /* 5 · Corredoira: esquerda Galerías e casas; dereita muro con arcos, terrazas, palco, igrexa branca, seminario; ao final, os cabalos */
  chan(5,-6,55.5,-2.4,2.6,'lousas'); chan(5,-6,25,2.6,3.4,'lousas'); chan(5,10.85,25,3.4,8.5,'lousas'); chan(5,55.5,70,-7,4,'lousas');
  { let u=muro(5,-5.3,-2.4,5.4,'caracas',{plano:1}); u=muro(5,u,-2.4,5,'corredoira'); u=muro(5,u,-2.4,5,'ordonez'); for(let n=0;n<4;n++) u=muro(5,u,-2.4,n%2?3.15:3.35,'casas',{u1:n===3?55.5:null}); muro(5,55.5,-7,3.4,'casas'); muro(5,63.5,-7,3.3,'casas',{b:.8}); }
  { let u=muro(5,1.6,3.4,1.95,'arcos',{plano:1}); u=muro(5,u,3.4,1.95,'arcos',{plano:1}); muro(5,2,7,4.6,'galeria',{y:alt(5,2)+1.9}); chan(5,1.6,u,3.4,7,'lousas',{y:alt(5,2)+1.95}); u=muro(5,11.2,7,5,'terrazas'); muro(5,u,7,4.6,'corredoira',{b:.6}); }
  muro(5,25,2.6,6.6,'igrexa'); { const A=P(5,25.05,2.62), B=P(5,25.05,7), y=alt(5,25); quad('pedra',[[A[0],y+2.3,A[1]],[B[0],y+2.3,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,0],[.7,0],[.7,1.4],[0,1.4]],.95); const u=26.45, C=P(5,u,2.66), D=P(5,u,4.6), E=P(5,u,6.6); const b=[.9,.88,.83,1], n=[.74,.71,.66,1], uv=[[0,0],[1,0],[1,1],[0,1]]; quad('liso',[[C[0],y+3.4,C[1]],[D[0],y+4.5,D[1]],[D[0],y,D[1]],[C[0],y,C[1]]],uv,[b,b,n,n]); quad('liso',[[D[0],y+4.5,D[1]],[E[0],y+3.4,E[1]],[E[0],y,E[1]],[D[0],y,D[1]]],uv,[b,b,n,n]); quad('tella',[[C[0],y+3.52,C[1]],[D[0],y+4.64,D[1]],[D[0],y+4.5,D[1]],[C[0],y+3.4,C[1]]],[[0,0],[3,0],[3,.4],[0,.4]],.95); quad('tella',[[D[0],y+4.64,D[1]],[E[0],y+3.52,E[1]],[E[0],y+3.4,E[1]],[D[0],y+4.5,D[1]]],[[0,0],[3,0],[3,.4],[0,.4]],.95); }
  { let u=muro(5,32.3,2.6,5,'seminario',{dp:3}); muro(5,u+1.7,2.6,5.3,'praza',{u1:55.5}); }
  for(const [u,v] of [[3.4,2.95],[21.6,2.9]]) pon(5,u,v,'platano'); pon(5,24,5.2,'platano'); pon(5,12.4,5.6,'platano');
  for(const u of [5.8,15.2,29.5,40,52]) pon(5,u,u<20?2.35:2.15,'farol'); for(const u of [10.2,19.3,38,43]) pon(5,u,2.15,'banco'); pon(5,34.4,2.1,'busto'); for(const u of [26,33,41,49]) pon(5,u,-1.95,'palmera');
  pon(5,17.6,4.5,'palco',{h:3.3,w:2.42}); for(const [u,v] of [[13.2,4.4],[20.6,4.6],[22.6,5.8]]) pon(5,u,v,'mesa',{h:.4});
  pon(5,66.4,-2.7,'cabalos',{h:2.9,w:4.2}); for(const [u,v] of [[57.5,-4.5],[69.4,-6],[69.4,3.2],[56.4,3.2]]) pon(5,u,v,'farol'); pon(5,61.5,-6,'banco');
  /* 6 · Escaleiras do parque, paseo, piscinas (esquerda) e parque infantil (dereita) */
  const R=REC.balaustre, bal=(i,a,b,x)=>{ const uv=[[R[1]/1400,R[2]/1368],[(R[1]+R[3])/1400,R[2]/1368],[(R[1]+R[3])/1400,(R[2]+R[4])/1368],[R[1]/1400,(R[2]+R[4])/1368]], n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/1.25)); for(let j=0;j<n;j++){ const m=t=>{ const w=(j+t)/n, u=a[0]+(b[0]-a[0])*w, v=a[1]+(b[1]-a[1])*w, p=P(i,u,v); return [p[0],alt(i,u),p[1]]; }, A=m(0), B=m(1), h=.46, l=x||1; tr.push({k:'atlas',p:[[A[0],A[1]+h,A[2]],[B[0],B[1]+h,B[2]],[B[0],B[1],B[2]],[A[0],A[1],A[2]]],uv,l:[l,l,l,1]}); } };
  chan(6,4,4.2,-1.7,1.7,'lousas'); escaleira(6,RUAS[6].b[0],-1.7,1.7); for(const s of [-1,1]){ bal(6,[4,s*1.72],[10.8,s*1.72]); bal(6,[4,s*1.72],[4,s>0?6.4:-8],.95); } bal(5,[70,-7],[70,4],.95);
  const yb=alt(6,20); chan(6,4.02,52,-16,40,'herba',{y:yb,dy:-.03}); chan(6,10.6,44.45,-1.7,1.7,'terra',{y:yb}); for(const s of [-1,1]) chan(6,10.6,44.45,s>0?1.7:-1.8,s>0?1.8:-1.7,'lousas',{y:yb,dy:.01});
  { const u0=13.5,u1=28.5,v0=-2.6,v1=-11, q=(u,v)=>{ const p=P(6,u,v); return [p[0],yb-.012,p[1]]; }; quad('piscina',[q(u0,v1),q(u1,v1),q(u1,v0),q(u0,v0)],[[0,0],[1,0],[1,1],[0,1]],1); }
  for(let u=12.6;u<43;u+=4.4) for(const s of [-1,1]) if(!(s<0&&u>13&&u<24)) pon(6,u+(s>0?1.6:0),s*2.35,'platano',{h:2.9}); pon(6,13,-2.35,'platano',{h:2.9}); pon(6,25,-2.35,'platano',{h:2.9});
  for(const u of [12,22,33]) pon(6,u,-2,'farol'); pon(6,17,28,'conifera'); pon(6,17.5,5.4,'tobogan'); pon(6,22.5,6,'columpio'); pon(6,26.5,4.4,'tobogan',{h:1}); pon(6,15.2,2.15,'arcoiris'); pon(6,21,2.15,'arcoiris'); pon(6,30,2.15,'arcoiris'); pon(6,36,-2.15,'arcoiris');
  for(const [u,v,k] of [[31,-7,'magnolio'],[36,-9,'conifera'],[40,-6,'magnolio'],[13,-12,'chopo'],[18,-13,'conifera'],[24,-13,'chopo'],[29,-13,'magnolio'],[14,9,'conifera'],[20,11,'magnolio'],[28,9,'chopo'],[35,7,'magnolio'],[40,8,'conifera'],[50.5,-3,'magnolio'],[50.5,1,'conifera'],[50.5,4,'magnolio'],[51,-8,'magnolio']]) pon(6,u,v,k);
  /* 7 · Xardín, piares, rampla, aparcadoiro e pavillón */
  chan(7,-1.7,16,-1.55,1.55,'terra',{y:yb}); const T=REC.seto, tuv=[[T[1]/1400,(T[2]+4)/1368],[(T[1]+T[3])/1400,(T[2]+4)/1368],[(T[1]+T[3])/1400,(T[2]+T[4])/1368],[T[1]/1400,(T[2]+T[4])/1368]];
  for(const s of [-1,1]) for(let u=2;u<15;u+=2.2){ const A=P(7,u-.05,s*1.62), B=P(7,u+2.25,s*1.62), h=.82; tr.push({k:'atlas',p:[[A[0],yb+h,A[1]],[B[0],yb+h,B[1]],[B[0],yb-.02,B[1]],[A[0],yb-.02,A[1]]],uv:tuv,l:s<0?[1.05,1.05,1.05,1]:[.85,.85,.85,1]}); const C=P(7,u-.05,s*2.5), D=P(7,u+2.25,s*2.5); quad('folla',[[C[0],yb+h-.06,C[1]],[D[0],yb+h-.06,D[1]],[B[0],yb+h-.06,B[1]],[A[0],yb+h-.06,A[1]]],[[0,0],[2,0],[2,1],[0,1]],1); }
  pon(7,15.6,-1.35,'pilar'); pon(7,15.6,1.35,'pilar'); for(const [u,v,k] of [[5,-4,'magnolio'],[11,-4.5,'conifera'],[4,4.5,'magnolio'],[10,4,'chopo'],[14,5,'magnolio'],[14.5,-5,'magnolio']]) pon(7,u,v,k);
  const yp=alt(7,30); chan(7,16,23,-1.55,1.55,'lousas'); for(const s of [-1,1]) chan(7,16,23,s>0?1.55:-20,s>0?20:-1.55,'herba',{dy:-.02}); chan(7,16,150,-90,60,'herba',{y:yp,dy:-.05}); chan(7,23,64,-14,1.9,'asfalto',{y:yp,dy:-.02}); chan(7,23,42,1.9,9,'asfalto',{y:yp,dy:-.02}); chan(7,64,110,-1.4,1.9,'asfalto',{y:yp,dy:-.02}); chan(7,45,75,-1.4,-.85,'lousas',{y:yp,dy:.03});
  for(let v=-1.5;v<1.5;v+=.5){ const A=P(7,25,v), B=P(7,25,v+.26), C=P(7,26.3,v+.26), D=P(7,26.3,v); quad('liso',[[D[0],yp+.004,D[1]],[C[0],yp+.004,C[1]],[B[0],yp+.004,B[1]],[A[0],yp+.004,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.86,.87,.88,1]); }
  for(let n=0;n<7;n++){ const u=28+n*2, A=P(7,u,-4.6), B=P(7,u+.05,-4.6), C=P(7,u+.05,-2.2), D=P(7,u,-2.2); quad('liso',[[A[0],yp+.003,A[1]],[B[0],yp+.003,B[1]],[C[0],yp+.003,C[1]],[D[0],yp+.003,D[1]]],[[0,0],[1,0],[1,1],[0,1]],[.8,.81,.83,1]); }
  [['furgo',29,-3.3],['coche1',31.2,-3],['coche2',33.2,-3.1],['coche4',35.2,-3.3],['coche3',37.2,-3],['coche2',39.6,-3.1],['coche3',30.4,5],['coche1',33,5.2],['furgo',36,5.4],['berlingo',57.4,-.95]].forEach(c=>pon(7,c[1],c[2],c[0]));
  pon(7,44,3.7,'conifera',{h:5}); for(const [u,v,k] of [[48,4.6,'chopo'],[52,5,'magnolio'],[56,4.4,'chopo'],[61,3.6,'magnolio'],[66,3,'conifera'],[70,1,'magnolio'],[72,-1,'chopo']]) pon(7,u,v,k); muro(7,47,8,2.6,'casas',{b:.5});
  fronte(7,45,-11.8,5.36,'pavillon'); { let u=muro(7,45,-1.4,4.2,'lateral',{b:.36,plano:1}); u=muro(7,u,-1.4,4.2,'lateral',{plano:1}); muro(7,u,-1.4,4.2,'lateral',{b:.36,plano:1}); const A=P(7,45,-1.3), B=P(7,64,-1.3), C=P(7,45,-6.6), D=P(7,64,-6.6); quad('liso',[[C[0],yp+5.3,C[1]],[D[0],yp+5.3,D[1]],[B[0],yp+4.2,B[1]],[A[0],yp+4.2,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.72,.75,.79,1]); }

  /* pasamáns: dous tubos paralelos e os seus postes */
  const aceiro=(i,b)=>{ const Y=u=>alt(i,u)+VH; for(const s of [-1,1]) for(const [a,c,l] of [[-.018,.018,1],[.018,.03,.62],[-.03,-.018,.7]]){ const A=P(i,b[0]-.1,s*.055+a), B=P(i,b[1]+.1,s*.055+a), C=P(i,b[1]+.1,s*.055+c), D=P(i,b[0]-.1,s*.055+c), w=l<1?-.02:0; quad('liso',[[A[0],Y(b[0])+(a<-.02?w:0),A[1]],[B[0],Y(b[1])+(a<-.02?w:0),B[1]],[C[0],Y(b[1])+(c>.02?w:0),C[1]],[D[0],Y(b[0])+(c>.02?w:0),D[1]]],[[0,0],[1,0],[1,1],[0,1]],[.86*l,.9*l,.95*l,1]); }
    for(let u=b[0]+.1;u<b[1]+.1;u+=1.42){ const A=P(i,u,-.022), B=P(i,u,.022), y=alt(i,u); quad('liso',[[A[0],y+VH,A[1]],[B[0],y+VH,B[1]],[B[0],y-.1,B[1]],[A[0],y-.1,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.62,.67,.72,1]); } };
  RUAS[4].b.forEach(b=>aceiro(4,b));
  /* moi poucos anuncios, e só en paredes: [rúa, u, v, altura do chan, ancho] */
  const val=[[3,2.5,2.17,.75,1.5],[5,49.4,2.57,1.35,1.5],[7,46,-1.37,1.35,1.7]].map(([i,u,v,h,w],n)=>{ const s=v<0?-1:1, A=P(i,u,v), B=P(i,u+w,v), y=alt(i,u)+h, H=w*.5, L=[s<0?0:1,s<0?1:0]; return {k:'anuncio'+n,p:[[A[0],y+H,A[1]],[B[0],y+H,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],uv:[[L[0],0],[L[1],0],[L[1],1],[L[0],1]],l:[1,1,1,1]}; });
  return {op,tr,pe,val};
}

/* ---------- motor ---------- */
const VS=`attribute vec3 p; attribute vec2 t; attribute vec4 c; uniform vec4 cam; uniform vec4 pj; varying vec2 u; varying vec4 k; varying float w;
void main(){ vec3 d=p-cam.xyz; float s=sin(cam.w), o=cos(cam.w), X=d.x*o-d.z*s, Z=d.x*s+d.z*o; u=t; k=c; w=Z;
  gl_Position=vec4(2.*pj.x*X, Z*(1.-2.*pj.z/pj.y)+2.*pj.x*d.y/pj.y, (Z*140.12-33.6)/139.88, Z); }`;
const FS=`precision mediump float; varying vec2 u; varying vec4 k; varying float w; uniform sampler2D m; uniform vec2 q;
void main(){ vec4 a=texture2D(m,u); if(a.a<q.x) discard; a*=k.a; a.rgb*=k.rgb; float f=smoothstep(18.,80.,w)*q.y; gl_FragColor=vec4(mix(a.rgb,vec3(.76,.88,.97)*a.a,f),a.a); }`;
function motor(w,h){
  const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const o={alpha:false,antialias:true}, gl=cv.getContext('webgl2',o)||cv.getContext('webgl',o); if(!gl) return null;
  const v2=typeof WebGL2RenderingContext!=='undefined'&&gl instanceof WebGL2RenderingContext, an=gl.getExtension('EXT_texture_filter_anisotropic');
  const sh=(t,s)=>{ const x=gl.createShader(t); gl.shaderSource(x,s); gl.compileShader(x); return x; }, pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS)); gl.linkProgram(pr); if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) return null; gl.useProgram(pr);
  const at=['p','t','c'].map(n=>gl.getAttribLocation(pr,n)), U={}; for(const n of ['cam','pj','q']) U[n]=gl.getUniformLocation(pr,n);
  at.forEach(a=>gl.enableVertexAttribArray(a)); const bind=b=>{ gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.vertexAttribPointer(at[0],3,gl.FLOAT,false,36,0); gl.vertexAttribPointer(at[1],2,gl.FLOAT,false,36,12); gl.vertexAttribPointer(at[2],4,gl.FLOAT,false,36,20); };
  const tex={}, st=[], dyn=gl.createBuffer(), gris=new Uint8Array([176,168,152,255]);
  const set=(k,im)=>{ const x=tex[k]||(tex[k]=gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D,x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    if(im) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im); else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,gris);
    const pot=im&&!(im.width&im.width-1)&&!(im.height&im.height-1), mip=im&&(v2||pot), wr=v2||pot?gl.REPEAT:gl.CLAMP_TO_EDGE, cl=ALFA[k]?gl.CLAMP_TO_EDGE:wr; if(mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,cl); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,k==='ceo'?gl.CLAMP_TO_EDGE:cl); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(an&&mip) gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); };
  const use=k=>{ if(!tex[k]) set(k,null); gl.bindTexture(gl.TEXTURE_2D,tex[k]); };
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0,0,w,h);
  const lote=L=>{ // recortes ya ordenados: junta los seguidos con la misma textura
    if(!L.length) return; const a=new Float32Array(L.length*54); let n=0; for(const e of L) for(const j of [0,1,2,0,2,3]){ a.set(e.p[j],n); a.set(e.uv[j],n+3); a.set(e.l,n+5); n+=9; }
    bind(dyn); gl.bufferData(gl.ARRAY_BUFFER,a,gl.DYNAMIC_DRAW); for(let i=0;i<L.length;){ let j=i; while(j<L.length&&L[j].k===L[i].k) j++; use(L[i].k); gl.drawArrays(gl.TRIANGLES,i*6,(j-i)*6); i=j; } };
  return { cv, set, lost:()=>gl.isContextLost(),
    fixo(op){ for(const k in op){ const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(op[k]),gl.STATIC_DRAW); st.push([k,b,op[k].length/9]); } },
    pinta(c,ceo,chan,rec){ gl.uniform4f(U.cam,c.x,c.y,c.z,c.h); gl.uniform4f(U.pj,F,c.a,c.hor,0);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(.55,.78,.95,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.uniform2f(U.q,0,0); lote(ceo); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.uniform2f(U.q,0,.55);
      for(const [k,b,n] of st){ use(k); bind(b); gl.drawArrays(gl.TRIANGLES,0,n); }
      gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform2f(U.q,0,.3); lote(chan); gl.depthMask(true); gl.uniform2f(U.q,.3,.45); lote(rec); },
    end(){ const e=gl.getExtension('WEBGL_lose_context'); if(e) e.loseContext(); } };
}
const load=src=>new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=src; });
const tea=(w,h,f)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; f(c.getContext('2d'),w,h); return c; };
const grao=(base,cores,n,r)=>tea(256,256,(b,w,h)=>{ let k=7; const rn=()=>(k=(k*16807)%2147483647)/2147483647; b.fillStyle=base; b.fillRect(0,0,w,h); for(let i=0;i<n;i++){ const x=rn()*w, y=rn()*h, z=r*(.4+rn()); b.fillStyle=cores[i%cores.length]; for(const dx of [-w,0,w]) for(const dy of [-h,0,h]){ if(x+dx<-z||x+dx>w+z||y+dy<-z||y+dy>h+z) continue; b.beginPath(); b.ellipse(x+dx,y+dy,z,z*.6,i,0,7); b.fill(); } } });

/* ---------- partida ---------- */
function gameCorre(g, cv, W0, H, logos, spr, end){
  const dpr=cv.width/W0, W=Math.min(W0,H/1.42), ox=(W0-W)/2, ac=new AbortController(), A=H/W, HOR=Math.max(.4,Math.min(.66,A-.36-F*CAM/ZR)), q=Math.min(dpr,2)*(W*dpr>900?.8:1);
  const M=motor(Math.round(W*q),Math.round(H*q)), mq=M&&maqueta(); let gold=null, intro=[];
  let st='carga', D=0, t=0, clock=TIME, lane=1, x=0, jy=0, jt=-1, sl=-1, hurt=-1, slow=0, balls=0, items=[], first=0, pop=[], last=performance.now(), endT=0, wall=0, step=0, tic=99, wait=null, ride=null, ct=0, feito=0, tot=1, v=0, press={};
  let fala=0, ft=0, fk=0, falado=0, parar=0;  // charla: 0 no, 1..3 viñeta; fk: cuánto mira la cámara al amigo; parar: pidió pararse

  const FACH=Object.keys(TEX); tot=FACH.length+2;
  const L1=k=>load(DIR+k+'.webp').then(i=>{ feito++; return i; });
  if(!M) st='erro'; else {
    M.fixo(mq.op); M.set('liso',tea(4,4,(b)=>{ b.fillStyle='#fff'; b.fillRect(0,0,4,4); }));
    M.set('tella',tea(128,128,(b)=>{ b.fillStyle='#B8593A'; b.fillRect(0,0,128,128); for(let r=0;r<4;r++) for(let c=0;c<8;c++){ b.fillStyle=['#C9694A','#BE5F40','#D17652','#B65738'][(r*3+c*5)%4]; b.beginPath(); b.roundRect?b.roundRect(c*16+1,r*32+1,14,34,6):b.rect(c*16+1,r*32+1,14,34); b.fill(); b.fillStyle='rgba(70,25,12,.35)'; b.fillRect(c*16+13,r*32,3,32); } b.fillStyle='rgba(60,20,10,.3)'; for(let r=0;r<4;r++) b.fillRect(0,r*32,128,3); }));
    M.set('asfalto',grao('#8B8D91',['rgba(255,255,255,.07)','rgba(20,25,35,.08)','rgba(200,190,170,.06)'],1500,2)); M.set('herba',grao('#79AE45',['rgba(120,175,60,.5)','rgba(80,140,45,.4)','rgba(165,200,90,.35)'],700,7));
    M.set('terra',grao('#CFB289',['rgba(230,205,165,.4)','rgba(165,130,90,.25)','rgba(190,160,120,.35)'],1300,2.2)); M.set('folla',grao('#4F8A36',['rgba(110,165,60,.6)','rgba(45,95,35,.5)','rgba(140,185,80,.45)'],900,5));
    M.set('sombra',tea(64,64,(b)=>{ const r=b.createRadialGradient(32,32,4,32,32,32); r.addColorStop(0,'rgba(18,22,40,1)'); r.addColorStop(.55,'rgba(18,22,40,.75)'); r.addColorStop(1,'rgba(18,22,40,0)'); b.fillStyle=r; b.fillRect(0,0,64,64); }));
    M.set('pancarta',tea(256,256,(b)=>{ b.fillStyle='#C8242F'; b.fillRect(0,0,12,256); b.fillRect(244,0,12,256); b.fillStyle='#fff'; b.fillRect(12,8,232,108); b.fillStyle='#0B2F5C'; b.font='700 52px Oswald, Arial, sans-serif'; b.textAlign='center'; b.textBaseline='middle'; b.fillText('A QUINTA',128,54,206); b.fillStyle='#F2B544'; b.fillRect(12,92,232,28); b.fillStyle='#C8242F'; for(const X of [70,128,186]){ b.beginPath(); b.moveTo(X-13,98); b.lineTo(X+13,98); b.lineTo(X,115); b.fill(); } }));
    const an=logos.slice().sort(()=>Math.random()-.5); mq.val.forEach((e,n)=>M.set(e.k,tea(512,256,(b)=>{ b.fillStyle='#0B2F5C'; b.fillRect(0,0,512,256); b.fillStyle='#fff'; b.fillRect(10,10,492,236); const l=an[n%an.length]; if(l){ const s=Math.min(450/l.width,206/l.height); b.drawImage(l,256-l.width*s/2,128-l.height*s/2,l.width*s,l.height*s); } })));
    gold=tea(128,128,(b)=>{ const gr=b.createRadialGradient(64,64,34,64,64,64); gr.addColorStop(0,'rgba(255,214,64,.95)'); gr.addColorStop(1,'rgba(255,214,64,0)'); b.fillStyle=gr; b.fillRect(0,0,128,128);
      const o=tea(128,128,(p)=>{ if(spr.balon) p.drawImage(spr.balon,22,22,84,84); else { p.fillStyle='#fff'; p.beginPath(); p.arc(64,64,42,0,7); p.fill(); } p.globalCompositeOperation='source-atop'; p.globalAlpha=.62; const l=p.createLinearGradient(30,24,96,104); l.addColorStop(0,'#FFE76A'); l.addColorStop(.55,'#FFC21A'); l.addColorStop(1,'#E08A00'); p.fillStyle=l; p.fillRect(0,0,128,128); }); b.drawImage(o,0,0); }); M.set('gold',gold);
    const ko=()=>{ if(st==='carga'||st==='inicio') st='erro'; };
    Promise.all([L1('inicio1'),L1('inicio2')]).then(r=>{ intro=r; if(st==='carga') st='inicio'; }).catch(ko);
    FACH.forEach(k=>L1(k).then(i=>{ if(!M.lost()) M.set(k,i); }).catch(()=>setTimeout(()=>L1(k).then(i=>{ if(!M.lost()) M.set(k,i); }).catch(ko),1500)));
  }
  const listo=()=>feito>=tot;
  const reset=()=>{ D=-3; t=0; clock=TIME; lane=1; x=0; jt=sl=hurt=-1; ride=null; slow=0; balls=0; items=route(); first=0; pop=[]; tic=99; fala=falado=parar=fk=0; v=V0*.4; st='corre'; SND.whistle(1); };
  const secs=()=>Math.max(1,Math.round(t));
  const finish=ok=>{ if(st!=='corre') return; st=ok?'chega':'tarde'; endT=0; wall=clock; if(ok){ SND.goal(true); } else { SND.whistle(1); setTimeout(()=>SND.fail(),350); } };

  /* ---------- mandos: catro botóns sempre á vista; tamén vale deslizar o dedo ou as frechas ---------- */
  const br=W*.088, BT=[{a:'left',x:W*.115,y:H-W*.125},{a:'right',x:W*.325,y:H-W*.125},{a:'up',x:W*.88,y:H-W*.325},{a:'down',x:W*.88,y:H-W*.125}], PB={x:W*.605,y:H-W*.115,w:W*.33,h:W*.15};
  const perto=()=>st==='corre'&&!falado&&!fala&&!parar&&D>AMIGO-7.5&&D<AMIGO-.3;
  const segue=()=>{ if(!fala||ft<.35) return; if(fala<3){ fala++; ft=0; SND.touch(fala*3); if(fala===3){ clock+=5; SND.goal(false); } } else { fala=0; falado=1; v=V0*.5; SND.whistle(1); } };
  const act=a=>{ if(st==='inicio'){ if(listo()){ st='conto'; ct=0; SND.kick(.3); } return; } if(st==='conto'){ if(ct>.4) reset(); return; } if(st!=='corre') return; if(fala){ segue(); return; } if(a==='parar'){ if(perto()) parar=1; return; }
    const V=(a==='left'||a==='right')&&lane!==1&&VARAS.find(v=>D>v[0]-.25&&D<v[1]); if(V&&jy<.24&&a===(lane?'left':'right')) return;
    if(ride){ if(a==='down'||a==='up') return; ride=null; jt=JUMP*.5; }
    if(a==='left'&&lane>0){ lane--; SND.dodge(step++); } else if(a==='right'&&lane<2){ lane++; SND.dodge(step++); }
    else if(a==='up'){ if(jt<0){ jt=0; sl=-1; SND.kick(.35); } else wait=[a,t]; } else if(a==='down'){ if(jt>=0) jt=Math.max(jt,JUMP*.72); if(sl<0){ sl=0; SND.shot(.3); } else wait=[a,t]; } };
  const pts=new Map(), o={signal:ac.signal};
  cv.addEventListener('pointerdown',e=>{ const r=cv.getBoundingClientRect(), k=W0/r.width, X=(e.clientX-r.left)*k-ox, Y=(e.clientY-r.top)*k; if(st!=='corre'||fala){ act('up'); return; }
    if(perto()&&Math.abs(X-PB.x)<PB.w/2+6&&Math.abs(Y-PB.y)<PB.h/2+8){ act('parar'); return; }
    const b=BT.map(b=>[Math.hypot(b.x-X,b.y-Y),b]).sort((a,b)=>a[0]-b[0])[0]; if(b[0]<br*1.35){ press[b[1].a]=.16; act(b[1].a); return; } pts.set(e.pointerId,{x:e.clientX,y:e.clientY}); },o);
  cv.addEventListener('pointermove',e=>{ const p=pts.get(e.pointerId); if(!p) return; const dx=e.clientX-p.x, dy=e.clientY-p.y; if(Math.max(Math.abs(dx),Math.abs(dy))<24) return; pts.delete(e.pointerId); act(Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down')); },o);
  for(const n of ['pointerup','pointercancel']) cv.addEventListener(n,e=>pts.delete(e.pointerId),o);
  addEventListener('keydown',e=>{ const a={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',' ':'up',Enter:'parar'}[e.key]; if(a&&cv.isConnected){ e.preventDefault(); if(!e.repeat){ press[a]=.16; act(a); } } },o);

  /* ---------- avance ---------- */
  function vara(){
    if(ride){ if(D>=ride[1]){ jt=ride===VARAS[0]?0:JUMP*.5; ride=null; if(jt===0) SND.kick(.35); } else { jt=-1; jy=VH; } return; }
    const V=VARAS.find(v=>D>=v[0]&&D<v[1]-.3); if(!V||lane!==1||Math.abs(x)>.2) return;
    if(jy>.16){ ride=V; jt=sl=-1; jy=VH; SND.shot(.4); }
    else { lane=x<0||(x===0&&Math.random()<.5)?0:2; if(hurt<0){ hurt=0; slow=.7; SND.save(); } } }
  function update(dt){
    if(fala){ ft+=dt; fk=Math.min(1,fk+dt*1.5); x+=(.1-x)*Math.min(1,dt*5); return; } fk=Math.max(0,fk-dt*1.7);
    t+=dt; clock-=dt; slow=Math.max(0,slow-dt*.5); let obx=(V0+(V1-V0)*D/TOTAL)*(1-slow); if(perto()) obx*=.62; if(parar) obx=Math.min(obx,Math.max(.7,(AMIGO-D)*2.2));
    v+=(obx-v)*Math.min(1,dt*(obx<v?9:3.2)); const D0=D; D+=v*dt;
    x+=((lane-1)*LANE-x)*Math.min(1,dt*13);
    if(!falado&&D>=AMIGO-.06&&(parar||lane===2)&&jt<0&&sl<0){ parar=0; fala=1; ft=0; v=0; SND.touch(2); return; } if(!falado&&D>AMIGO+.5) falado=1;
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
        if(!safe){ hurt=0; slow=1; v*=.2; m.hit=1; SND.save(); if(navigator.vibrate) try{ navigator.vibrate(60); }catch(e){} } } }
    const s=Math.ceil(clock); if(s<=10&&s<tic&&s>0){ tic=s; SND.tic(); }
    if(D>=TOTAL) finish(true); else if(clock<=0){ clock=0; finish(false); }
  }

  /* ---------- dibujo ---------- */
  const mix=(a,b,k)=>a+(b-a)*k, ease=k=>k*k*(3-2*k), giro=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
  const pto=(s,X)=>{ const r=ruta(s); return [r.x+Math.cos(r.h)*X, r.y, r.z-Math.sin(r.h)*X]; };
  let C=null;
  function cam(){
    let sD=st==='chega'?TOTAL-1.1*ease(Math.min(1,endT/1.3)):D; const X=x*.55, a=pto(sD-ZR,X), b=pto(sD+.9,X); let y=0; for(let j=0;j<6;j++) y+=ruta(sD-1.7+j*.62).y/6;
    const sl=ruta(sD+3).y-ruta(sD-.4).y; let c={x:a[0],y:y+CAM,z:a[2],h:Math.atan2(b[0]-a[0],b[2]-a[2]),hor:HOR+Math.max(-1.2,sl)*.07,a:A};
    if(fk>0){ const k=ease(fk), p=P(1,31.35,1.35), m=P(1,28.3,3); c={x:mix(c.x,p[0],k),z:mix(c.z,p[1],k),y:mix(c.y,alt(1,28)+.72,k),h:giro(c.h,Math.atan2(m[0]-p[0],m[1]-p[1]),k),hor:mix(c.hor,A*.47,k),a:A}; }
    if(st==='chega'){ const k=ease(Math.min(1,endT/1.3)); c.h-=.5*k; }
    return c; }
  const proj=(X,Y,Z)=>{ const dx=X-C.x, dz=Z-C.z, s=Math.sin(C.h), o=Math.cos(C.h), a=dx*o-dz*s, w=dx*s+dz*o; return {x:(.5+F*a/w)*W,y:(C.hor-F*(Y-C.y)/w)*W,w,e:F/w*W}; };
  const HOJA={atlas:[1400,1368],cosas:[1400,948]};
  function recorte(L,k,X,Y,Z,w,h,o){ o=o||{}; const dx=X-C.x, dz=Z-C.z, s=Math.sin(C.h), c=Math.cos(C.h), D3=dx*s+dz*c; if(D3<.2||D3>70||Math.abs(dx*c-dz*s)>D3*.62+w+.5) return;
    let uv=[[0,0],[1,0],[1,1],[0,1]], tx=k; const r=o.r||REC[k]; if(r){ tx=r[0]; const m=o.hoja||HOJA[tx]; const a=r[1]/m[0],b=r[2]/m[1],e=(r[1]+r[3])/m[0],f=(r[2]+r[4])/m[1]; uv=[[a,b],[e,b],[e,f],[a,f]]; }
    const ro=o.rot||0, cr=Math.cos(ro), sr=Math.sin(ro), q=(a,b)=>{ const A2=a*cr+b*sr, B2=-a*sr+b*cr; return [X+c*A2,Y+B2,Z-s*A2]; }; const l=o.al==null?1:o.al, z=D3+(o.z||0);
    L.push({k:tx,p:[q(-w/2,h),q(w/2,h),q(w/2,0),q(-w/2,0)],uv,l:[1,1,1,l],z}); }
  const sombra=(L,X,Y,Z,r,al)=>{ if(Math.hypot(X-C.x,Z-C.z)>34) return; L.push({k:'sombra',p:[[X-r,Y+.012,Z+r],[X+r,Y+.012,Z+r],[X+r,Y+.012,Z-r],[X-r,Y+.012,Z-r]],uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,al]}); };
  const enEsc=s=>{ const r=ruta(s); return !r.arco&&RUAS[r.i].b.some(b=>b[3]&&r.u>b[0]-.1&&r.u<b[1]+.1); };
  function esceario(now){
    C=cam(); const ceo=[], chan=[], L=[], s=Math.sin(C.h), c=Math.cos(C.h);
    for(let n=0;n<24;n++){ const a0=n/24*Math.PI*2, a1=(n+1)/24*Math.PI*2, q=(a,y)=>[C.x+Math.sin(a)*60,C.y+y,C.z+Math.cos(a)*60], u=a=>a/Math.PI; ceo.push({k:'ceo',p:[q(a0,66),q(a1,66),q(a1,-9),q(a0,-9)],uv:[[u(a0),0],[u(a1),0],[u(a1),1],[u(a0),1]],l:[1,1,1,1]}); }
    /* carrís: raias case transparentes, coma unha marca de auga no chan */
    if(st==='corre'&&fk<.5) for(let a=Math.floor((D-1.2)/1.5)*1.5;a<D+11;a+=1.5){ if(enEsc(a)||enEsc(a+.6)) continue; const f=Math.min(1,(D+11-a)/6)*.2*(1-fk*2); if(f<=0) continue;
      for(const X of [-1.5,-.5,.5,1.5]){ const m=[[a+.6,X*LANE-.011],[a+.6,X*LANE+.011],[a,X*LANE+.011],[a,X*LANE-.011]].map(([d,v])=>{ const p=pto(d,v); p[1]+=.014; return p; }); chan.push({k:'liso',p:m,uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,f]}); } }
    for(const e of mq.tr.concat(mq.val)){ const X=(e.p[0][0]+e.p[1][0])/2-C.x, Z=(e.p[0][2]+e.p[1][2])/2-C.z, w=X*s+Z*c; if(w<-6||w>80) continue; if(!e.r) e.r=Math.hypot(e.p[1][0]-e.p[0][0],e.p[1][2]-e.p[0][2])/2; if(w<-e.r) continue; L.push({k:e.k,p:e.p,uv:e.uv,l:e.l,z:w}); }
    for(const e of mq.pe){ const r=REC[e.k], h=e.h, w=e.w||h*(r?r[3]/r[4]:TEX[e.k]); sombra(chan,e.x,e.y,e.z,Math.min(1.6,w*(h>1.5?.42:.55)),.3); recorte(L,e.k,e.x,e.y-.01,e.z,w,h); }
    /* o amigo da porta de Ideas Peregrinas */
    if(st==='corre'&&D>AMIGO-24&&D<AMIGO+10){ const e=ease(fk), p=P(1,28.5+.45*e,1.02+1.05*e), k=fala===3||falado&&fk>0?'peregrino2':fala?'peregrino1':'peregrino0', r=REC[k], h=k==='peregrino0'?.8:.74, y=alt(1,28); sombra(chan,p[0],y,p[1],.2,.34); recorte(L,k,p[0],y+(k==='peregrino0'?Math.abs(Math.sin(now/170))*.03:0),p[1],h*r[3]/r[4],h); }
    if(fk<.3) for(let i=first;i<items.length;i++){ const m=items[i]; if(m.d>D+16) break; if(m.done||m.d<D-1.2) continue; const p=pto(m.d,(m.l-1)*LANE), al=Math.min(1,(D+16-m.d)/2);
      if(m.k==='balon'){ if(m.y<.3) sombra(chan,...p,.08,.25*al); recorte(L,'gold',p[0],p[1]+m.y-.05+Math.sin(now/220+m.d)*.012,p[2],.26,.26,{al}); }
      else if(m.k==='pancarta'){ sombra(chan,...p,.2,.2*al); recorte(L,'pancarta',p[0],p[1],p[2],.4,.68,{al}); }
      else { const r=REC[m.k], w=ANCHO[m.k]; sombra(chan,...p,w*.62,.34*al); recorte(L,m.k,p[0],p[1]-.012,p[2],w,w*r[4]/r[3],{al}); } }
    if(st==='corre'||st==='chega'||st==='tarde'){ let p=pto(D,x), al=1; if(fk>0){ const e=ease(fk), a=P(1,29.9,2.55); p=[mix(p[0],a[0],e),p[1],mix(p[2],a[1],e)]; } if(st==='chega'){ const k=ease(Math.min(1,endT/1.2)), a=P(7,53.75,-1.75); p=[mix(p[0],a[0],k),p[1],mix(p[2],a[1],k)]; al=endT>1.05?Math.max(0,1-(endT-1.05)/.25):1; }
      const quieto=fala>0, D2=st==='chega'?D+endT*3:D, f=quieto?6:hurt>=0&&hurt<.6?5:ride?4:jt>=0?3:sl>=0?4:[0,1,2,1][(Math.floor(D2*2.4)%4+4)%4], h=.6, w=h*SW/SH, bob=f<3?Math.abs(Math.sin(D2*2.4*Math.PI/2))*.02:0, lift=jy+(enEsc(D)&&jt<0&&!ride?Math.abs(Math.sin(D/PASO*Math.PI))*.05:bob);
      sombra(chan,p[0],p[1],p[2],.2*(1-lift*.6),.5*(1-lift)*al); if(hurt>=.6&&Math.floor(hurt*12)%2) al*=.45; const rot=Math.max(-.16,Math.min(.16,((lane-1)*LANE-x)*.7));
      recorte(L,'corredor',p[0],p[1]+lift-.02,p[2],w,h,{r:['corredor',f*SW,0,SW,SH],hoja:[SW*7,SH],rot,al,z:-.02}); }
    L.sort((a,b)=>b.z-a.z); M.pinta(C,ceo,chan,L); g.drawImage(M.cv,0,0,W,H);
  }
  const Fo='Oswald, Arial, sans-serif';
  function txt(s,x0,y,size,col,max,al,lw){ g.save(); g.font=`700 ${size}px ${Fo}`; const w=g.measureText(s).width; if(max&&w>max){ size*=max/w; g.font=`700 ${size}px ${Fo}`; } g.textAlign=al||'center'; g.textBaseline='middle'; g.lineJoin='round'; g.lineWidth=size*(lw||.2); g.strokeStyle='#0B2F5C'; g.strokeText(s,x0,y); g.fillStyle=col; g.fillText(s,x0,y); g.restore(); }
  function caixa(x0,y,w,h,r,c){ g.fillStyle=c; g.beginPath(); if(g.roundRect) g.roundRect(x0,y,w,h,r); else g.rect(x0,y,w,h); g.fill(); }
  const pill=(x0,y,w,h,c)=>caixa(x0,y,w,h,h/2,c);
  function boton(s,x0,y,w,h){ pill(x0-w/2,y-h/2,w,h,'#F2B544'); g.strokeStyle='#0B2F5C'; g.lineWidth=3; g.stroke(); let z=h*.5; g.font=`700 ${z}px ${Fo}`; const m=g.measureText(s).width; if(m>w*.84){ z*=w*.84/m; g.font=`700 ${z}px ${Fo}`; } g.fillStyle='#111'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(s,x0,y+h*.03); }
  function globo(lin,x0,y,px,py,z){ g.font=`700 ${z}px ${Fo}`; const w=Math.min(W*.9,Math.max(...lin.map(l=>g.measureText(l).width))+z*1.5), h=lin.length*z*1.3+z*.9, X=Math.max(W*.03,Math.min(W*.97-w,x0-w/2)); g.save(); g.strokeStyle='#0B2F5C'; g.lineWidth=3; g.lineJoin='round'; g.fillStyle='#fff'; const bx=Math.max(X+z*1.2,Math.min(X+w-z*1.2,px));
    g.beginPath(); g.moveTo(bx-z*.6,y+h-2); g.lineTo(px,py); g.lineTo(bx+z*.6,y+h-2); g.fill(); g.stroke(); caixa(X,y,w,h,z*.7,'#fff'); g.stroke(); g.beginPath(); g.moveTo(bx-z*.5,y+h); g.lineTo(px+(bx-px)*.3,py+(y+h-py)*.3); g.lineTo(bx+z*.5,y+h); g.fill();
    g.fillStyle='#0B2F5C'; g.textAlign='center'; g.textBaseline='middle'; lin.forEach((l,i)=>g.fillText(l,X+w/2,y+z*1.1+i*z*1.3)); g.restore(); return y+h; }
  function hud(){ const m=W*.035, h=W*.1, c=Math.max(0,Math.ceil(clock)), low=clock<10&&st==='corre';
    pill(m,m,W*.27,h,low&&Math.floor(clock*4)%2?'#E23D4B':fala?'#1BA672':'rgba(11,47,92,.88)'); g.strokeStyle='#fff'; g.lineWidth=2; g.beginPath(); g.arc(m+h*.5,m+h*.5,h*.27,0,7); g.moveTo(m+h*.5,m+h*.32); g.lineTo(m+h*.5,m+h*.5); g.lineTo(m+h*.62,m+h*.56); g.stroke();
    g.fillStyle='#fff'; g.font=`700 ${h*.62}px ${Fo}`; g.textAlign='left'; g.textBaseline='middle'; g.fillText(`${Math.floor(c/60)}:${String(c%60).padStart(2,'0')}`,m+h*.92,m+h*.54);
    pill(W-m-W*.24,m,W*.24,h,'rgba(11,47,92,.88)'); if(gold) g.drawImage(gold,W-m-W*.24-h*.08,m-h*.08,h*1.16,h*1.16); g.fillStyle='#FFE27A'; g.textAlign='right'; g.fillText(balls,W-m-h*.35,m+h*.54);
    const y=m+h+W*.03, w=W-2*m, u=Math.max(0,Math.min(1,D/TOTAL)); pill(m,y,w,W*.014,'rgba(255,255,255,.55)'); pill(m,y,Math.max(W*.014,w*u),W*.014,'#F2B544'); g.fillStyle='#2F7FD6'; g.fillRect(m+w-W*.02,y-W*.014,W*.025,W*.04); g.fillStyle='#fff'; g.strokeStyle='#0B2F5C'; g.lineWidth=2; g.beginPath(); g.arc(m+w*u,y+W*.007,W*.015,0,7); g.fill(); g.stroke();
    let n=SITIOS.length-1; while(n>0&&D<SITIOS[n][0]) n--; const s=Math.max(0,D)-SITIOS[n][0]; if(st==='corre'&&!fala&&s<6.5&&(n!==2||D<AMIGO-6)){ g.globalAlpha=Math.max(0,Math.min(1,s/.8+.1,(6.5-s)/1.5)); txt(SITIOS[n][1],W/2,y+W*.075,W*.062,'#fff',W*.9); g.globalAlpha=1; } }
  function mandos(dt){ for(const b of BT){ const on=press[b.a]>0; if(on) press[b.a]-=dt; const r=br*(on?.93:1); g.beginPath(); g.arc(b.x,b.y,r,0,7); g.fillStyle=on?'rgba(242,181,68,.95)':'rgba(11,47,92,.5)'; g.fill(); g.strokeStyle='rgba(255,255,255,.9)'; g.lineWidth=2.5; g.stroke();
      g.save(); g.translate(b.x,b.y); g.rotate({up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2}[b.a]); g.fillStyle=on?'#0B2F5C':'#fff'; g.beginPath(); g.moveTo(0,-r*.5); g.lineTo(r*.52,r*.34); g.lineTo(-r*.52,r*.34); g.closePath(); g.lineJoin='round'; g.lineWidth=r*.14; g.strokeStyle=g.fillStyle; g.fill(); g.stroke(); g.restore(); } }
  const capa=(im,z,dx,dy)=>{ if(!im) return; const k=Math.max(W/im.width,H/im.height)*z, w=im.width*k, h=im.height*k; g.drawImage(im,(W-w)/2+(dx||0),(H-h)*.97+(dy||0),w,h); };
  const FALA=[['Ei, para un momento!'],['Onde vas con tanta présa?'],['Chegas tarde ao adestramento?','Toma auga e colle forzas!']];

  function paint(now,dt){
    g.setTransform(dpr,0,0,dpr,0,0); if(ox>0){ g.fillStyle='#8CC8F2'; g.fillRect(0,0,W0,H); }
    g.save(); g.translate(ox,0); g.beginPath(); g.rect(0,0,W,H); g.clip();
    if(st==='carga'||st==='erro'){ g.fillStyle='#2F9BEA'; g.fillRect(0,0,W,H); txt(st==='erro'?'Non se puido cargar. Pecha e proba outra vez.':'Cargando…',W/2,H/2,W*.06,'#fff',W*.92); }
    else if(st==='inicio'){ capa(intro[0],1.02+Math.sin(now/2600)*.012); txt('Corre,',W/2,W*.15,W*.17,'#FFE27A'); txt('que empeza!',W/2,W*.31,W*.15,'#fff',W*.92);
      if(listo()){ const k=1+Math.sin(now/260)*.03; boton('Xogar',W/2,H-W*.13,W*.56*k,W*.16*k); } else { pill(W*.2,H-W*.13,W*.6,W*.05,'rgba(255,255,255,.7)'); pill(W*.2,H-W*.13,Math.max(W*.05,W*.6*feito/tot),W*.05,'#F2B544'); } }
    else if(st==='conto'){ const B=1.5, s=ct>=B, k=s?Math.max(0,1-(ct-B)/.35):0; if(!s){ capa(intro[0],1.03+ct*.03); if(ct>.25) globo(['Ha, ha, ha!'],W*.27,H*.5,W*.2,H*.63,W*.05); if(ct>.75) globo(['Outra, outra!'],W*.74,H*.44,W*.7,H*.6,W*.05); }
      else { capa(intro[1],1.06,Math.sin(ct*70)*k*W*.02,Math.cos(ct*61)*k*W*.015); const z=1+k*.7; g.save(); g.translate(W/2,W*.27); g.scale(z,z); g.rotate(-.035); caixa(-W*.46,-W*.17,W*.92,W*.34,W*.05,'#E23D4B'); g.strokeStyle='#fff'; g.lineWidth=5; g.stroke(); txt('CHEGAS TARDE',0,-W*.068,W*.135,'#fff',W*.84); txt('AO ADESTRAMENTO!',0,W*.075,W*.115,'#FFE27A',W*.84); g.restore(); }
      if(ct>3.7){ g.fillStyle=`rgba(255,255,255,${Math.min(1,(ct-3.7)/.3)})`; g.fillRect(0,0,W,H); } }
    else {
      esceario(now);
      for(const p of pop){ const u=p.t/.35, c=pto(D,p.x), a0=proj(c[0],c[1]+p.y,c[2]); g.strokeStyle=`rgba(255,226,122,${1-u})`; g.lineWidth=3; for(let i=0;i<8;i++){ const a=i*Math.PI/4, r0=W*(.02+.05*u), r1=r0+W*.025*(1-u); g.beginPath(); g.moveTo(a0.x+Math.cos(a)*r0,a0.y+Math.sin(a)*r0); g.lineTo(a0.x+Math.cos(a)*r1,a0.y+Math.sin(a)*r1); g.stroke(); } }
      if(hurt>=0&&hurt<.18){ g.fillStyle=`rgba(226,61,75,${.35*(1-hurt/.18)})`; g.fillRect(0,0,W,H); }
      if(st==='corre'&&t<.35&&!fala){ g.fillStyle=`rgba(255,255,255,${1-t/.35})`; g.fillRect(0,0,W,H); }
      const am=P(1,28.5+.45*ease(fk),1.02+1.05*ease(fk)), ay=alt(1,28);
      if(perto()||(parar&&!fala)){ const p=proj(am[0],ay+.84,am[1]); if(p.w>.6) globo(FALA[0],p.x-W*.06,Math.max(W*.27,p.y-W*.24),p.x,Math.max(W*.4,p.y),W*.05); if(!parar) boton('Parar',PB.x,PB.y,PB.w*(1+Math.sin(now/160)*.04),PB.h); }
      if(fala&&fk>.7){ const p=proj(am[0],ay+.76,am[1]); const n=fala>1?2:1; globo(FALA[n],W/2,Math.max(W*.24,p.y-W*(.2+.065*FALA[n].length)),p.x,p.y,W*.052); if(fala===3) txt('+5 segundos',W/2,H*.66,W*.12*(1+Math.max(0,.3-ft)),'#FFE27A'); boton(fala===1?'Falar':fala===2?'Beber auga':'Seguir correndo',W/2,H-W*.13,W*.62,W*.16); }
      if(fala||st!=='chega') hud(); if(st==='corre'&&!fala) mandos(dt);
      if(st==='chega'){ hud(); for(let i=0;i<46;i++){ const a=i*2.4, u=endT*.5; g.fillStyle=['#F2B544','#E23D4B','#2F7FD6','#1BA672','#fff'][i%5]; g.save(); g.translate(W*((i*.618)%1)+Math.sin(a+endT*4)*W*.03,H*(((i*i*.377+i*.13)%1)*1.1+u-.5)); g.rotate(a+endT*6); g.fillRect(-W*.012,-W*.006,W*.024,W*.012); g.restore(); }
        txt('Chegaches!',W/2,H*.3,W*.16,'#FFE27A',W*.92); txt(`Sóbranche ${Math.floor(wall)} segundos`,W/2,H*.3+W*.14,W*.07,'#fff',W*.9); }
      if(st==='tarde'){ let n=SITIOS.length-1; while(n>0&&D<SITIOS[n][0]) n--; g.fillStyle=`rgba(11,47,92,${Math.min(.5,endT)})`; g.fillRect(0,0,W,H); txt('Empezou sen ti',W/2,H*.36,W*.13,'#fff',W*.92); txt(`Quedaches en: ${SITIOS[n][1]}`,W/2,H*.36+W*.13,W*.062,'#FFE27A',W*.92); }
    }
    g.restore();
  }
  const close=()=>{ ac.abort(); if(M) M.end(); };
  function frame(now){
    if(!document.body.contains(cv)) return close();
    const dt=Math.min(.05,(now-last)/1000); last=now; if(st==='corre') update(dt); else if(st==='chega'||st==='tarde') endT+=dt; else if(st==='conto'){ const a=ct; ct+=dt; if(a<1.5&&ct>=1.5){ SND.whistle(1); if(navigator.vibrate) try{ navigator.vibrate(120); }catch(e){} } if(ct>4) reset(); }
    pop=pop.filter(p=>(p.t+=dt)<.35); paint(now,dt);
    if(endT>2.5){ const s=balls+(st==='chega'?20+2*Math.floor(wall):0); close(); return end(s,secs()); }
    requestAnimationFrame(frame);
  }
  gameCorre.test={get s(){ return {st,D,t,clock,lane,x,jy,balls,hurt,items,first,fala,falado,listo:listo()}; },act,jump:d=>{ D=d; first=0; },reset,set:o=>{ if(o.clock!=null) clock=o.clock; if(o.falado!=null) falado=o.falado; }};
  requestAnimationFrame(frame);
}
gameCorre._={route,ruta,S,TOTAL,TIME,BAIXO,AMIGO,VARAS,RUAS,LIBRE};
if(typeof module!=='undefined'&&module.exports) module.exports=gameCorre; else root.gameCorre=gameCorre;
})(typeof window!=='undefined'?window:globalThis);
