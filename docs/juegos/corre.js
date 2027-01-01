/* Corre, que empeza: o xogador chega tarde ao adestramento e corre pola Tui de verdade, da Catedral á porta azul do Gustavo Rodríguez.
   Lo abre openGame() en docs/index.html: gameCorre(g, cv, W, H, logos, spr, end) acaba llamando a end(puntos, segundos).

   La ciudad está en 3D: calles hechas con fachadas planas dibujadas (juegos/corre/*.webp), suelo, escaleras y recortes de pie.
   Medidas en "alturas": 1 = 2,5 m; el corredor mide 0,575. Cada calle tiene sus coordenadas: u = avance, v = hacia la derecha.
   La ruta (s) une los ejes de las calles con curvas, y la cámara va por esa misma ruta, detrás del corredor. */
(function(root){
'use strict';
const SND=root.SND, DIR='juegos/corre/';
const LANE=.36, ZR=1.42, F=.92, CAM=1.2;     // carriles, distancia de la cámara al corredor, zoom y altura de la cámara
let TIME=84;                                 // segundos hasta el inicio del entreno (cambia con cada carrera)
const V0=3.1, V1=4.5;                        // velocidad al salir y al llegar
const JUMP=.66, JH=.46, SLIDE=.66;           // salto (segundos, altura) y agachada
const PASO=.4, ALTO=.09;                     // peldaño: fondo y alto

/* ---------- a cidade: rúas e percorrido ---------- */
/* w: cuánto se aparta el corredor del eje a lo largo de la calle (para acercarse al palco o al pabellón) */
const sua=(a,b,u)=>{ const t=Math.max(0,Math.min(1,(u-a)/(b-a))); return t*t*(3-2*t); };
/* L: largo hasta la esquina · g: giro al final (1 derecha, -1 izquierda) · r: radio de la curva · b: bajadas [desde, hasta, cuánto, peldaños (0 = rampa)] */
const esc=(u,n)=>[u,u+n*PASO,n*ALTO,n];
/* Dos carreras: 0 = curta (nivel 1), 1 = longa (se abre al llegar a tiempo en la corta). Las rúas 0-5 son comunes; ORDE dice por cuáles pasa cada una. */
const BASE=[
  {n:'A Catedral',       L:16,   g:1, r:1.7, b:[esc(2,8)]},
  {n:'Rúa Seijas',       L:29.6, g:-1,r:1.5, b:[]},
  {n:'Porta da Pía',     L:15.5, g:1, r:1.8, b:[]},
  {n:'Rúa Ordóñez',      L:9,    g:-1,r:1.7, b:[]},
  {n:'As escaleiras',    L:18,   g:1, r:2,   b:[esc(3,11),esc(9,11)]},
  {n:'A Corredoira',     L:64,   g:1, r:2,   b:[esc(55.6,4)], w:u=>2.1*(sua(7.5,14.5,u)-sua(16.5,24.5,u))},
  {n:'O parque',         L:46,   g:-1,r:1.8, b:[esc(4.2,16)]},
  {n:'O xardín',         L:18.2, g:1, r:1.5, b:[]},
  {n:'A baixada',        L:11,   g:-1,r:1.7, b:[esc(2,4),[3.6,9,1,0]]},
  {n:'O aparcadoiro',    L:32.65,g:0, r:0,   b:[], w:u=>-3*sua(8,19,u)},
  {n:'Augusto Besada',   L:62,   g:0, r:0,   b:[]},
  {n:'Rúa Colón',        L:114,  g:0, r:0,   b:[]},
  {n:'O atallo',         L:12.9, g:1, r:2.2, b:[], de:[11,38,0]},
  {n:'Rúa Casal Aboy',   L:88,   g:0, r:0,   b:[]},
  {n:'Mártires de Sobredo', L:52, g:1, r:2.2, b:[]},
  {n:'O Rosal',          L:44,   g:1, r:2,   b:[]},
  {n:'Rúa Ourense',      L:24,   g:-1,r:2,   b:[], u0:11},
  {n:'A praza de a3',    L:11,   g:-1,r:2,   b:[]},                 // de O Rosal (18) éntrase sempre na praza (17 e 19); a 15 é a mesma rúa enteira, só para a maqueta
  {n:'O Rosal',          L:19,   g:1, r:2,   b:[]},
  {n:'A praza de a3',    L:25,   g:1, r:2,   b:[]},
  {n:'Rúa do Rollo',     L:44,   g:-1,r:2,   b:[]},
  {n:'Irmáns Maristas',  L:36,   g:0, r:0,   b:[]}
];

const ORDE=[[0,1,2,3,4,5,6,7,8,9],[0,1,2,3,4,5,10,11,12,13,14,18,17,19,16,20,21]], VAR=[{},{5:{L:39.2,g:-1,b:[]}}], CLOCK=[84,175], NOVAS=['besada','concello','salvado','concellol','toldo','obra','nobel','farmacia','besadae','besadad','doce','bloquel','bloquep','area','coloni','amarelo','muroc','dequip','xoguetes','ladrillo','pony','adoquin','casal','potel','pedrac','longo','brancob','casap','comercio','portal','rosa','escoita','saude','alipa','esquina','brancos','verdes','pote','verxa','decora','van','vanf','chaflan','garaxe','atico','cristal','rosal','a3','andar','tras','praza3','donos','rollo1','azulf','rollo2','hedra','vella','horta','celosia','maris','marisl','porche','mel','longal','crema','pavil','ocre','murohedra','cedros','pilar','bpony','pazoa','pazol','pazog','pazob'];
let RUAS, RT, TOTAL, LONGA=0, VARAS, AMIGO, SEGREDO, MARCAS, SITIOS, LIBRE, MIRA, SALTO=0, LADO=-1; const hai=i=>ORDE[LONGA].includes(i);
function carreira(n){                        // coloca las rúas una detrás de otra y recalcula todo lo que depende de la ruta
  LONGA=n; TIME=CLOCK[n]; RUAS=BASE.map((R,i)=>Object.assign({},R,VAR[n][i])); RT=[]; let x=0,z=0,d=0,y=0,s=0,r0=0;   // RT: trozos de la ruta, {i,s0,s1,u0} rectos y {i,s0,s1,arco} curvas
  SALTO=0; for(const i of ORDE[n]){ const R=RUAS[i]; if(R.de){ [x,z]=P(...R.de); r0=0; SALTO=s; } if(R.u0){ x-=[0,1,0,-1][d]*R.u0; z-=[1,0,-1,0][d]*R.u0; r0+=R.u0; } R.x=x; R.z=z; R.d=d; R.y=y; R.f=[[0,1],[1,0],[0,-1],[-1,0]][d]; R.t=[R.f[1],-R.f[0]];
    RT.push({i,s0:s,s1:s+=(R.L-r0-R.r)/(R.k||1),u0:r0}); R.s=RT[RT.length-1]; if(R.r) RT.push({i,s0:s,s1:s+=R.r*Math.PI/2,arco:1});
    x+=R.f[0]*R.L; z+=R.f[1]*R.L; d=(d+R.g+4)%4; r0=R.r; for(const b of R.b) y-=b[2]; }
  TOTAL=s; if(n) for(const k of ['x','z','d','y','f','t']) RUAS[15][k]=RUAS[18][k]; sitios(); }
const S=(i,u)=>RUAS[i].s.s0+(u-RUAS[i].s.u0)/(RUAS[i].k||1);                              // punto de la ruta que corresponde a la rúa i, avance u
const P=(i,u,v)=>{ const R=RUAS[i]; return [R.x+R.f[0]*u+R.t[0]*v, R.z+R.f[1]*u+R.t[1]*v]; };
const alt=(i,u)=>{ let y=RUAS[i].y; for(const b of RUAS[i].b) y-=b[2]*Math.max(0,Math.min(1,(u-b[0])/(b[1]-b[0]))); return y; };
/* A carreira longa vai costa abaixo coma na realidade (altitudes do modelo do terreo). alza() é o desnivel en cada punto do mapa; a maqueta constrúese chá e dóbrase ao final. */
const liña=(L,v)=>{ if(v<=L[0][0]) return L[0][1]; for(let n=1;n<L.length;n++) if(v<L[n][0]){ const [a,p]=L[n-1], [b,q]=L[n]; return p+(q-p)*(v-a)/(b-a); } return L[L.length-1][1]; };
const COSTA_R=[[-117,0],[-103,.76],[-88,1.52],[-75,2.24]], COSTA_Z=[[86,0],[112,-.85],[150,-1.75],[166,-2.15],[196,-3.2],[226,-4.1]], COSTA_X=[[88,0],[128,-.55],[166,-1.6],[172,-1.75],[213,-4.35]];
function alza(x,z){ if(!LONGA) return 0; if(x>140&&z<118.5){ const a=alza(x,118.5), m=1-sua(104,115,z); return a+(alza(194,118.5)-a)*m+liña(COSTA_R,-z)-.8*sua(214,231,x)*(1-sua(80,90,z)); } if(z<80) return 0; const w=sua(82.5,92,x)*(1-sua(197,206,z)), c=liña(COSTA_Z,z); if(!w) return c; const b=liña(COSTA_Z,162), q=liña(COSTA_X,x), k=sua(180,203,x)*(1-sua(157.4,159.4,z)); return c+(b+q+(COSTA_X[4][1]-q)*k-c)*w; }
function ruta(s){ s=Math.max(-9,Math.min(TOTAL+8,s)); const n=RT.findIndex(c=>s<c.s1), k=SALTO&&LADO>=0?RT.findIndex(c=>c.s0===SALTO):0, j=n<0?RT.length-1:n, c=RT[k?(LADO?Math.max(k,j):Math.min(k-1,j)):j], R=RUAS[c.i], h=R.d*Math.PI/2;
  if(!c.arco){ const u=c.u0+(s-c.s0)*(R.k||1), w=R.w, p=P(c.i,u,w?w(u):0); return {x:p[0],z:p[1],h:w?h+Math.atan((w(u+.05)-w(u-.05))*10):h,y:alt(c.i,u)+alza(p[0],p[1]),i:c.i,u}; }
  const a=(s-c.s0)/R.r, p=P(c.i,R.L-R.r+Math.sin(a)*R.r,R.g*(1-Math.cos(a))*R.r); return {x:p[0],z:p[1],h:h+R.g*a,y:alt(c.i,R.L)+alza(p[0],p[1]),i:c.i,u:R.L,arco:1}; }
/* Pasamáns de aceiro do medio das escaleiras de Galerías (dous tramos, como na foto): saltando encima se baja patinando */
const VH=.4;
function sitios(){
VARAS=RUAS[4].b.map(b=>[S(4,b[0])-.1,S(4,b[1])+.1]);
AMIGO=S(1,26.6);                       // punto donde se para a hablar, en la esquina de Ideas Peregrinas
SEGREDO=LONGA?S(11,34):S(6,36);                       // a marca do chan que agocha un xogo
/* Marcas no chan, a un lado da carreira, repartidas por todo o percorrido: [rúa, u, v] */
MARCAS=[[0,10,.98],[1,8,-.93],[1,16,.93],[2,6,-.9],[2,10.6,1.05],[3,5,-1],[5,4,1],[5,7.4,-1.1],[5,27,1.1],[5,32,-1.05],[5,37,1.15],[5,42,-1.05],[5,47,1.15],[5,52,-1.05],[6,16,1.05],[6,23,-1.05],[6,29,1.05],[9,12,1],[10,13,1.05],[10,20,-1.05],[10,27,1.05],[10,34,-1.05],[10,41,1.05],[10,48,-1.05],[10,55,1.05],[11,13,-1.05],[11,21,1.05],[11,28,-1.05],[11,42,1.05],[11,62,-1.05],[11,71,1.05],[11,80,-1.05],[11,89,1.05],[13,9,1.05],[13,17,-1.05],[13,25,1.05],[13,41,-1.05],[13,49,1.05],[13,65,1.05],[13,73,1.05],[14,9,1.05],[14,20,-1.05],[14,28,1.05],[14,36,-1.05],[14,44,1.05],[18,9,-1.05],[16,19,-1.05],[20,14,1.05],[20,27,-1.05],[21,12,1.05],[21,24,1.05]].filter(m=>hai(m[0])&&m[1]<RUAS[m[0]].L-3);
SITIOS=[[0,0,'A Catedral'],[1,2,'Rúa Seijas'],[1,13.6,'Ideas Peregrinas'],[2,2.5,'Porta da Pía'],[3,2,'Rúa Ordóñez'],[4,2,'As escaleiras'],[5,3,'A Corredoira'],[5,9.5,'O palco'],[5,22,'A igrexa branca'],[5,31,'O Seminario'],[5,54,'Os cabalos'],[6,3,'As escaleiras do parque'],[6,12.5,'O parque e a piscina'],[7,2,'O xardín'],[8,1,'A baixada ao pavillón'],[9,5,'O pavillón'],[9,25,'A porta azul'],[5,21.5,'Praza de Frei Rosendo Salvado',1],[10,4,'Augusto Besada'],[10,16,'Nobel'],[10,32,'Doce Ópticos'],[10,56,'Rúa Colón'],[11,3,'Área Panorámica'],[11,39,'Dequip'],[11,47,'Pony Express'],[11,63,'Rúa Colón'],[11,93,'Casa Pote'],[12,.3,'O atallo! Punto de control gardado'],[13,3,'Rúa Casal Aboy'],[13,30,'Escoita'],[13,50,'Alipa'],[13,66,'Pazo do Pilar'],[14,1,'Mártires de Sobredo'],[14,8.5,'A furgoneta'],[14,24,'Mártires de Sobredo'],[18,2,'O Rosal'],[17,3,'a3 arquitectura'],[16,14,'Rúa Ourense'],[20,3,'Rúa do Rollo'],[21,3,'Irmáns Maristas']].filter(q=>hai(q[0])&&q[1]<RUAS[q[0]].L&&(q[3]==null||q[3]===LONGA)&&!(LONGA&&/Seminario|igrexa/.test(q[2]))).map(q=>[q[0]?S(q[0],q[1]):0,q[2]]);
MIRA=LONGA?[[S(5,19.5),S(5,35),-.29],[S(10,58),S(11,17),.27],[S(11,46.5),S(11,57.5),-.25],[S(11,95),S(11,108),-.27],[S(13,64),S(13,89),-.33],[S(14,5),S(14,14.4),-.2],[S(18,2.4),S(18,14.6),-.36],[S(17,8.2),S(19,3.4),.34]]:[];   // tramos en que la cámara se vuelve un poco para que se vea lo importante
const z=(i,a,j,b)=>hai(i)&&hai(j)?[[S(i,a),S(j,b)]]:[];
LIBRE=[[-9,S(0,9)],[S(4,1),S(4,15)],[AMIGO-9,AMIGO+2.5],[S(5,9.5),S(5,19)],[SEGREDO-6,SEGREDO+5],[TOTAL-6,TOTAL+9],...z(6,2.5,6,12.5),...z(7,5.6,7,10.6),...z(7,13,9,3),...z(10,60,11,3),...z(11,107,12,6),...z(13,71,13,81),...z(14,8,14,13.6)]; if(!LONGA) LIBRE.push([S(5,54.4),S(5,58.5)]); for(const c of RT) if(c.arco) LIBRE.push([c.s0-1.6,c.s1+2.2]);
}

/* Cousas das rúas. Atlas: [folla, x, y, ancho, alto] · ALTURA: canto miden de pé */
const AT={platano:[2,2,350,440],conifera:[358,2,294,440],farol:[658,2,93,440],peregrino0:[757,2,233,420],magnolio:[996,2,351,400],chopo:[2,448,128,400],peregrino1:[136,448,224,390],peregrino2:[366,448,204,390],busto:[576,448,123,330],pilar:[705,448,94,260],tobogan:[805,448,245,230],berlingo:[1056,448,219,210],coche1:[2,854,221,200],columpio:[229,854,270,200],coche2:[505,854,243,190],furgo:[754,854,389,190],coche3:[1149,854,232,180],coche4:[2,1060,366,170],balaustre:[374,1060,433,170],arcoiris:[813,1060,236,130],seto:[2,1236,390,130]};
const CO={maceta:[648,0,286,300],cajas:[938,0,178,300],conos:[0,464,300,276],mesa:[304,464,300,271],saco:[608,464,300,241],valla:[912,464,300,238],palmera:[0,744,300,204],banco:[304,744,300,168]};
const RU={poda2:[2,2,448,460],trisfarol:[456,2,204,440],cedro:[666,2,414,440],poda1:[1086,2,348,430],farolpe:[2,468,84,420],piarfarol:[92,468,130,380],arbore:[228,468,255,380],parasol:[489,468,352,380],oliveira:[847,468,202,330],torre:[1055,468,306,300],lapida:[1367,468,98,260],gasoli:[2,894,287,240],bamban:[295,894,316,230],cabalete:[617,894,159,230],cica:[782,894,276,220],monolito:[1064,894,109,190],terraza:[1179,894,279,190],xardineira:[2,1140,277,150],bancogris:[285,1140,262,140],bancocor:[553,1140,279,130],bancolar:[838,1140,252,120],valado:[1096,1140,251,120],fonte:[2,1296,152,120],bancover:[160,1296,175,110]};      // o que se ve de verdade en cada sitio, debuxado coas fotos diante
// o coordinador do club, na porta azul: 0 benvida, 1 convida a pasar, 2 reloxo, 3 berro cariñoso
const XA={xaco0:[2,5,343,617],xaco1:[351,2,284,620],xaco2:[641,3,214,619],xaco3:[861,5,247,617]};
const BE={arborina:[2,2,239,440],farolgris:[249,2,124,440],bancomad:[381,2,311,170],papeleira:[700,2,134,190],obras:[381,210,309,170],obrasb:[698,210,309,170]};   // mobiliario de Augusto Besada
const CB={poteferro:[2,2,202,420],canizo:[212,2,388,360],platan:[608,2,260,400],testo:[876,2,128,240],valazul:[1012,2,302,240],copa:[1322,2,291,440]};   // Casa Pote e Casal Aboy
/* Coches: s costado (mirando á esquerda), r traseira, f fronte; a e b, onde está o morro e a cola a cada altura AH; c, cor do teito */
const AH=[0,.32,.5,.62,.74,.86,.95,1], AUTO={"vermello":{"h":0.6,"s":[4,4,541,200],"r":[557,4,249,200],"f":[818,4,253,200],"a":[0.0,0.0,0.03,0.129,0.299,0.377,0.449],"b":[1.0,1.0,0.982,0.98,0.95,0.911,0.895],"c":[0.8,0.17,0.14]},"gris":{"h":0.6,"s":[4,216,603,200],"r":[619,216,247,200],"f":[878,216,253,200],"a":[0.0,0.0,0.028,0.133,0.295,0.373,0.458],"b":[1.0,1.0,0.985,0.982,0.952,0.912,0.851],"c":[0.7,0.73,0.77]},"branco":{"h":0.66,"s":[4,428,488,200],"r":[504,428,212,200],"f":[728,428,217,200],"a":[0.0,0.0,0.023,0.141,0.32,0.406,0.531],"b":[1.0,1.0,0.992,0.988,0.945,0.9,0.84],"c":[0.93,0.94,0.95]},"azul":{"h":0.61,"s":[4,640,480,200],"r":[496,640,234,200],"f":[742,640,236,200],"a":[0.0,0.0,0.037,0.146,0.29,0.375,0.452],"b":[1.0,1.0,0.981,0.981,0.952,0.921,0.883],"c":[0.17,0.31,0.56]},"furgon":{"h":0.77,"s":[4,852,468,200],"r":[484,852,204,200],"f":[700,852,204,200],"a":[0.0,0.0,0.041,0.203,0.271,0.35,0.434],"b":[1.0,0.985,0.985,0.981,0.972,0.957,0.944],"c":[0.94,0.95,0.95]},"negro":{"h":0.58,"s":[4,1064,613,200],"r":[629,1064,260,200],"f":[901,1064,257,200],"a":[0.0,0.003,0.02,0.114,0.294,0.362,0.424],"b":[1.0,1.0,0.982,0.982,0.94,0.822,0.746],"c":[0.24,0.25,0.28]}}, COMO={coche1:'branco',coche2:'azul',coche3:'vermello',coche4:'gris',furgo:'furgon',negro:'negro'};
// os donos do Pony Express, na porta do local (teñen dado permiso): 0 chaman, 1 convidan, 2 polgar arriba
const DN={donoa0:[2,7,213,515],donoa1:[223,24,214,498],donoa2:[445,25,194,497],donob0:[647,2,211,520],donob1:[866,18,208,504],donob2:[1082,19,188,503]};
const PZ={escada:[2,2,368,330],varanda:[378,2,448,170],xardin:[834,2,533,200],iuca:[1375,2,237,400],colector:[1620,2,219,220],farolv:[1847,2,83,440]};   // O Rosal e a praza de a3
const PL={"camelia":[2,2,415,400],"amarela":[425,2,333,260],"boxo":[766,2,297,260],"balconete":[1071,2,303,220],"sinalt":[1382,2,97,300],"poste":[1487,2,119,400]};   // xardín do Pazo do Pilar
const CE={"cedrog":[2,2,541,440],"iglu":[551,2,231,220],"contedor":[790,2,209,200],"buzons":[1007,2,352,110],"sinalr":[1367,2,97,300],"arbonua":[1472,2,367,400]};   // cruce do cedro
const REC={}; for(const k in CE) REC[k]=['cedros',...CE[k]]; for(const k in PL) REC[k]=['pilar',...PL[k]]; for(const k in DN) REC[k]=['donos',...DN[k]]; for(const k in PZ) REC[k]=['praza3',...PZ[k]]; for(const k in CB) REC[k]=['casal',...CB[k]]; for(const k in BE) REC[k]=['besada',...BE[k]]; for(const k in XA) REC[k]=['xaco',...XA[k]]; for(const k in RU) REC[k]=['rua',...RU[k]]; for(const k in AT) REC[k]=['atlas',...AT[k]]; for(const k in CO) REC[k]=['cosas',...CO[k]];
const ANCHO={conos:.27,valla:.31,saco:.27,maceta:.36,mesa:.40,cajas:.27,fonte:.46};
const ALTURA={platano:2.6,conifera:4.4,farol:1.75,magnolio:2.2,chopo:3.2,busto:1.15,pilar:1.7,tobogan:1.25,columpio:.95,berlingo:.76,coche1:.68,coche2:.62,coche3:.6,coche4:.6,furgo:.76,arcoiris:.36,banco:.36,palmera:.62,poda1:2.7,poda2:2.8,trisfarol:2.2,cedro:4.6,farolpe:1.75,piarfarol:1.5,arbore:1.75,parasol:1.05,oliveira:.95,torre:1.45,lapida:.95,gasoli:1.15,bamban:1,cabalete:.56,cica:.85,monolito:.62,terraza:.48,xardineira:.5,bancogris:.38,bancocor:.42,bancolar:.36,valado:.42,bancover:.34,arborina:1.35,farolgris:2.3,bancomad:.4,papeleira:.42,obras:.46,obrasb:.46,poteferro:2.9,canizo:1.9,platan:1.7,testo:.85,valazul:.9,copa:2.3,escada:1.25,varanda:.55,xardin:.75,iuca:1.9,colector:.66,farolv:2.2,cedrog:5.6,iglu:.72,contedor:.5,buzons:.42,sinalr:1.15,arbonua:3,camelia:2.3,amarela:1.3,boxo:1.4,sinalt:1.1,poste:3.6};
const BAIXO={conos:1,valla:1,saco:1};        // se saltan; las demás hay que rodearlas
const SW=370, SH=420;                        // celda de corredor.webp: 3 de carrera, salto, agachada, tropiezo, parado
const COUSAS=[['conos','maceta','valla'],['maceta','cajas','conos'],['mesa','conos','cajas'],['conos','valla','maceta'],['conos'],['mesa','conos','maceta','cajas','valla'],['cajas','valla','conos','saco'],['conos','maceta'],['conos'],['saco','conos','valla','cajas'],['maceta','mesa','conos','valla','cajas'],['conos','valla','saco','cajas'],['conos'],['conos','maceta','valla','cajas','mesa'],['conos','valla','cajas','saco','maceta'],['conos','maceta','valla','cajas'],['conos','valla','cajas'],['maceta','conos','valla'],['conos','valla','cajas'],['maceta','conos','valla','cajas'],['conos','cajas','valla'],['conos','valla','cajas','maceta']];

/* Filas de obstáculos y balones. Siempre queda al menos un carril libre o que se salva saltando o agachándose; en curvas, escaleras y con el amigo, solo balones. */
function route(rnd){
  rnd=rnd||Math.random; const it=[], pick=a=>a[Math.floor(rnd()*a.length)]; let d=S(0,9.2), free=1;
  const fila=(a,b,l,y,p)=>{ for(let q=a;q<=b;q+=p||.72) it.push({d:q,l,k:'balon',y:y==null?.14:y}); };
  fila(S(0,2.6),S(0,6),1); if(hai(6)){ fila(S(6,4.6),S(6,10.8),0); fila(S(6,4.6),S(6,10.8),2); }
  /* Ideas Peregrinas: hai que cambiar de carril mentres o veciño avisa */
  fila(AMIGO-8.6,AMIGO-7,1); fila(AMIGO-6.2,AMIGO-4.7,2); it.push({d:AMIGO-5.4,l:1,k:'conos'}); fila(AMIGO-3.8,AMIGO-2.3,1); fila(AMIGO-1.4,AMIGO+.8,0); it.push({d:AMIGO-1.2,l:1,k:'conos'});
  /* o palco, a fonte do xardín e a baixada empedrada */
  fila(S(5,10),S(5,12.9),1); fila(S(5,14),S(5,15.6),2); fila(S(5,16.6),S(5,18.4),0); if(!LONGA) fila(S(5,55),S(5,58),pick([0,2])); if(hai(7)){ it.push({d:S(7,8),l:1,k:'fonte'}); { const a=pick([0,2]); fila(S(7,6.4),S(7,9.4),a); } fila(S(7,13.4),S(7,16),1); fila(S(8,2),S(8,5),0); fila(S(8,5.8),S(8,8.8),2); } if(hai(10)) fila(S(10,60.4),S(11,2.6),1);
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
  return it.filter(m=>m.k==='balon'||!MARCAS.some(([i,u,v])=>Math.abs(m.d-S(i,u))<1.3&&m.l===(v>0?2:0))).sort((a,b)=>a.d-b.d);
}

/* ---------- maqueta ---------- */
const TEX={xaco:1,laxe:1,coios:1,nave:1.778,rua:1,emma:1.852,convento:1.806,reixas:1.862,furado:1.733,ideas:1.825,ideasf:1.354,verde:1.832,pia:1.822,artes:1.825,ordonez:1.816,galeria:1.822,caracas:1.9,corredoira:1.809,arcos:2.37,terrazas:1.806,seminario:2.359,casas:2.37,praza:1.806,lateral:2.404,igrexa:1.019,pavillon:1.941,palco:.794,cabalos:1.457,arco:.562,lousas:1,piscina:1.778,ceo:2.33,pedra:2,atlas:1,cosas:1,corredor:1,
  besada:1,concello:2.293,salvado:.811,concellol:1.797,toldo:1.805,obra:1.797,nobel:1.267,farmacia:1.199,besadae:1.797,besadad:1.797,doce:2.416,bloquel:1.389,bloquep:1.382,area:2.524,coloni:1.797,amarelo:1.381,muroc:1.815,dequip:1.396,xoguetes:1.341,ladrillo:1.347,pony:1.396,adoquin:1,
  casal:1,potel:2.429,pedrac:1.481,longo:1.813,brancob:1.333,casap:1.788,comercio:1.346,portal:1.847,rosa:.781,escoita:1.333,saude:2.899,alipa:1.3,esquina:1.347,brancos:1.785,verdes:.824,pote:1.613,verxa:3.454,decora:1.347,
  van:2.329,vanf:.866,chaflan:1.666,garaxe:1.975,atico:2.083,cristal:1.374,rosal:1.333,a3:1.805,andar:1.778,tras:1.813,praza3:1,donos:1,pilar:1,bpony:1,autos:1,pilar:1,pazoa:2.369,pazol:2.457,pazog:2.579,pazob:1.778,bpony:1.544,cedros:1,rollo1:1.843,azulf:0.777,rollo2:1.843,hedra:2.678,vella:2.369,horta:3.288,celosia:3.32,maris:1.824,marisl:1.05,porche:2.495,mel:1.932,longal:2.443,crema:1.806,pavil:4.12,ocre:1.881,murohedra:3.098};
const ALFA={crema:1,hedra:1,horta:1,celosia:1,pavil:1,murohedra:1,cedros:1,pilar:1,bpony:1,casal:1,casap:1,portal:1,brancos:1,van:1,vanf:1,chaflan:1,garaxe:1,atico:1,praza3:1,donos:1,pilar:1,bpony:1,pote:1,verxa:1,concello:1,salvado:1,doce:1,area:1,besada:1,xaco:1,igrexa:1,pavillon:1,palco:1,cabalos:1,arco:1,atlas:1,cosas:1,rua:1,corredor:1};
carreira(0);
const SOL=[.9,1.04,.96,1];                   // luz de una pared según hacia dónde mira (N, L, S, O)
const HOJAS={cedros:[1847,444],autos:[1200,1272],pilar:[1614,404],atlas:[1400,1368],cosas:[1400,948],rua:[1500,1418],xaco:[1114,624],besada:[1015,444],casal:[1621,444],praza3:[1938,444],donos:[1278,524]};
let PONY=0;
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
    if(!o.solo){ const s=left?-1:1, dp=o.dp||2.4, m=.035, C=P(i,u0+m,v+s*dp), D=P(i,u1-m,v+s*dp), A1=P(i,u0+m,v), B1=P(i,u1-m,v), q=.86*dir(i,2), q2=.9*dir(i,0), tuv=[[0,0],[dp*.16,0],[dp*.16,h*.6],[0,h*.6]];   // costados y tejado
      if(!o.sen0) quad('pedra',[[C[0],y+h,C[1]],[A1[0],y+h,A1[1]],[A1[0],y,A1[1]],[C[0],y,C[1]]],tuv,q); if(!o.sen) quad('pedra',[[B1[0],y+h,B1[1]],[D[0],y+h,D[1]],[D[0],y,D[1]],[B1[0],y,B1[1]]],tuv,q2);
      if(!o.plano){ const e=.16, A2=P(i,u0-.05,v-s*e), B2=P(i,u1+.05,v-s*e), C2=P(i,u0-.05,v+s*dp/2), D2=P(i,u1+.05,v+s*dp/2), w=(u1-u0)*1.6; quad('tella',[[C2[0],y+h+.62,C2[1]],[D2[0],y+h+.62,D2[1]],[B2[0],y+h-.03,B2[1]],[A2[0],y+h-.03,A2[1]]],[[0,0],[w,0],[w,2],[0,2]],l);
        quad('liso',[[A2[0],y+h-.03,A2[1]],[B2[0],y+h-.03,B2[1]],[B[0],y+h-.1,B[1]],[A[0],y+h-.1,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.42,.36,.31,1]); } }
    return u1; };
  /* pared de frente, que cierra la vista */
  const fronte=(i,u,v0,h,k,o)=>{ o=o||{}; const a=o.a||0, b=o.b||1, v1=o.v1!=null?o.v1:v0+h*TEX[k]*(b-a), y=o.y!=null?o.y:alt(i,u), A=P(i,u,v0), B=P(i,u,v1), l=dir(i,2)*(o.l||1), t0=o.t0||0, t1=o.t1!=null?o.t1:1, p=[[A[0],y+h,A[1]],[B[0],y+h,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]], uv=[[a,t0],[b,t0],[b,t1],[a,t1]];
    if(ALFA[k]) tr.push({k,p,uv,l:[l,l,l,1]}); else { quad(k,p,uv,l); if(!o.plano){ const C=P(i,u-.16,v0-.05), D=P(i,u-.16,v1+.05), E=P(i,u+1.2,v0-.05), J=P(i,u+1.2,v1+.05), w=(v1-v0)*1.6; quad('tella',[[E[0],y+h+.62,E[1]],[J[0],y+h+.62,J[1]],[D[0],y+h-.03,D[1]],[C[0],y+h-.03,C[1]]],[[0,0],[w,0],[w,2],[0,2]],l); } } return v1; };
  /* muro liso de pedra */
  const parede=(i,u0,u1,v,h,l,o)=>{ o=o||{}; const A=P(i,u0,v), B=P(i,u1,v), y=o.y!=null?o.y:alt(i,u0), h1=o.h1!=null?o.h1:h, w=(u1-u0)*.16; quad('pedra',[[A[0],y+h,A[1]],[B[0],y+h1,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,-h*.6],[w,-h1*.6],[w,0],[0,0]],l); };
  /* suelo; el borde junto a las paredes va más oscuro */
  const ESCALA={laxe:.42,adoquin:.75,goma:.6,lousas:.86,asfalto:.7,herba:.3,terra:.75};
  const chan=(i,u0,u1,v0,v1,k,o)=>{ o=o||{}; const y0=(o.y!=null?o.y:alt(i,u0))+(o.dy||0), y1=(o.y1!=null?o.y1:o.y!=null?o.y:alt(i,u1))+(o.dy||0), e=ESCALA[k], uv=(u,v)=>[v*e,-u*e];
    const br=o.br?[[v0,v0+.4,.74,1],[v0+.4,v1-.4,1,1],[v1-.4,v1,1,.74]]:[[v0,v1,1,1]];
    for(const [a,b,la,lb] of br){ const p=[P(i,u1,a),P(i,u1,b),P(i,u0,b),P(i,u0,a)], q=o.l||1; quad(k,[[p[0][0],y1,p[0][1]],[p[1][0],y1,p[1][1]],[p[2][0],y0,p[2][1]],[p[3][0],y0,p[3][1]]],[uv(u1,a),uv(u1,b),uv(u0,b),uv(u0,a)],[[la*q,la*q,la*q,1],[lb*q,lb*q,lb*q,1],[lb*q,lb*q,lb*q,1],[la*q,la*q,la*q,1]]); } };
  /* escaleras de verdad: huella a huella, con el canto claro y la sombra del peldaño de arriba */
  const escaleira=(i,b,v0,v1)=>{ const y=alt(i,b[0]); for(let n=0;n<b[3];n++){ const a=b[0]+n*PASO, yy=y-(n+1)*ALTO, z=a+PASO; const st=(p,q,l)=>chan(i,p,q,v0,v1,i>4?'laxe':'lousas',{y:yy,l});
      const A=P(i,a,v0), B=P(i,a,v1); quad('lousas',[[A[0],yy+ALTO,A[1]],[B[0],yy+ALTO,B[1]],[B[0],yy,B[1]],[A[0],yy,A[1]]],[[0,0],[2,0],[2,.06],[0,.06]],.55); st(a,a+.1,.7); st(a+.1,z-.07,n%2?.93:.99); st(z-.07,z,1.16); } };
  /* coche en 3D, paralelo á beirarrúa e pegado a ela; o.g = cara a onde mira (0 = no sentido da carreira, PI = de fronte), o.y = desnivel */
  const coche=(i,u,v,k,o)=>{ o=o||{}; const c=AUTO[k], h=c.h, L=h*c.s[2]/c.s[3], wf=h*c.f[2]/c.f[3], B=wf*.43, g=o.g||0, y=alt(i,u)+(o.y||0)+.012, C=Math.cos(g), S_=Math.sin(g), z=HOJAS.autos;
    const q=(a,b,e)=>{ const d=L/2-a*L, p=P(i,u+d*C-b*S_,v+d*S_+b*C); return [p[0],y+e*h,p[1]]; }, uv=(r,x,e)=>[(r[0]+x*r[2])/z[0],(r[1]+(1-e)*r[3])/z[1]];
    for(const s of [-1,1]) for(const [e0,e1,b0,b1] of [[0,.55,B,B],[.55,1,B,B-wf*.1]]) quad('autos',[q(0,s*b1,e1),q(1,s*b1,e1),q(1,s*b0,e0),q(0,s*b0,e0)],[uv(c.s,0,e1),uv(c.s,1,e1),uv(c.s,1,e0),uv(c.s,0,e0)],.96);
    for(const [r,x,s] of [[c.f,c.a,1],[c.r,c.b,-1]]) for(let n=0;n<7;n++){ const e0=AH[n], e1=AH[n+1], a0=x[n], a1=x[Math.min(6,n+1)], w=s*wf/2; quad('autos',[q(a1,w,e1),q(a1,-w,e1),q(a0,-w,e0),q(a0,w,e0)],[uv(r,0,e1),uv(r,1,e1),uv(r,1,e0),uv(r,0,e0)],1); }
    const w=B-wf*.09; quad('liso',[q(c.a[6]-.02,-w,.965),q(c.b[6]+.02,-w,.965),q(c.b[6]+.02,w,.965),q(c.a[6]-.02,w,.965)],[[0,0],[1,0],[1,1],[0,1]],[...c.c,1]);
    quad('liso',[q(-.02,-B-.05,.012),q(1.02,-B-.05,.012),q(1.02,B+.05,.012),q(-.02,B+.05,.012)],[[0,0],[1,0],[1,1],[0,1]],o.terra?[.5,.44,.36,1]:[.38,.39,.42,1]); };
  const pon=(i,u,v,k,o)=>{ if(COMO[k]){ const b=Math.abs(Math.abs(v)-1.42)<.06; return coche(i,u,b?Math.sign(v)*1.27:v,COMO[k],Object.assign({g:b&&v<0?Math.PI:0},o)); } const p=P(i,u,v); pe.push(Object.assign({k,x:p[0],z:p[1],y:alt(i,u),h:ALTURA[k]||1},o)); };

  /* 0 · Catedral: dentro do pórtico, escaleiras anchas, praza e Emma de fronte */
  chan(0,-10,2,-6,6,'lousas',{l:.9}); escaleira(0,RUAS[0].b[0],-6.5,5); chan(0,5.2,17.45,-7,4,'lousas'); chan(0,5.2,17.45,4,5,'lousas');
  fronte(0,1.6,-1.71,6,'arco',{l:.92}); for(const s of [-1,1]) parede(0,-10,1.6,s*1.4,7,.8);
  { let u=4; u=muro(0,u,-7,4,'reixas'); muro(0,u,-7,3.8,'pia',{b:.88}); } muro(0,5.55,4,5,'convento');
  /* 1 · Rúa Seijas: esquerda Emma e casas de pedra; dereita o edificio escuro, Cabalo Furado, Di Marco e Ideas Peregrinas */
  chan(1,4,28.2,-1.45,1.45,'lousas',{br:1});
  { muro(1,-7,-1.45,3.8,'pia',{b:.6}); let u=muro(1,-2.8,-1.45,4.3,'emma'); u=muro(1,u,-1.45,4,'reixas'); u=muro(1,u,-1.45,4.1,'pia'); muro(1,u,-1.45,4.3,'reixas',{u1:28.2}); }
  { let u=muro(1,4,1.45,5,'convento'); u=muro(1,u,1.45,3.5,'furado'); muro(1,u,1.45,4.5,'ideas',{u1:28.2,sen:1}); }
  { const A=P(1,28.2,1.45), B=P(1,28.2,7.55), l=1.04, y=alt(1,28); quad('ideasf',[[B[0],y+4.5,B[1]],[A[0],y+4.5,A[1]],[A[0],y,A[1]],[B[0],y,B[1]]],[[0,0],[1,0],[1,1],[0,1]],l); }
  { let v=fronte(1,31.5,-4.85,5,'verde'); fronte(1,31.5,v,4,'pia',{b:.52}); parede(1,28.2,31.5,8,4,.95); pon(1,28.75,1.72,'cabalete',{h:.62});
    { const y=alt(1,28)+1.5, C=P(1,27.95,.86), D=P(1,27.95,1.45); quad('rotulo',[[C[0],y+.8,C[1]],[D[0],y+.8,D[1]],[D[0],y,D[1]],[C[0],y,C[1]]],[[0,0],[1,0],[1,1],[0,1]],1.05); const E=P(1,27.98,.86), J=P(1,27.98,1.45); quad('rotulo',[[J[0],y+.8,J[1]],[E[0],y+.8,E[1]],[E[0],y,E[1]],[J[0],y,J[1]]],[[0,0],[1,0],[1,1],[0,1]],1); } }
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
  /* 5 · Corredoira, tal como nas fotos: ata o palco, rúa peonil entre casas; despois da igrexa ábrese: beirarrúa ancha á dereita e, á esquerda, a estrada un chanzo máis alta */
  { const y=alt(5,2), K=[.78,.76,.74,1];
  chan(5,-6,24.3,-2.4,2.6,'laxe'); chan(5,-6,25,2.6,3.4,'laxe'); chan(5,10.85,25,3.4,8.5,'laxe'); chan(5,24.3,55.6,-2.35,2.6,'laxe');
  { let u=muro(5,-5.3,-2.4,5.4,'caracas',{plano:1}); u=muro(5,u,-2.4,5,'corredoira'); muro(5,u,-2.4,5,'ordonez',{u1:24}); }
  { const E0=LONGA?46:24.3, A=P(5,E0,-2.35), B=P(5,53.4,-2.35), e=.09; quad('liso',[[A[0],y+e,A[1]],[B[0],y+e,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,0],[1,0],[1,1],[0,1]],K);
    chan(5,E0,53.4,-2.5,-2.35,'lousas',{dy:e,l:1.08}); chan(5,E0,53.4,-5.5,-2.5,'asfalto',{dy:e-.01}); chan(5,E0,53.4,-6.3,-5.5,'lousas',{dy:e+.05,l:.95}); if(!LONGA) chan(5,24.3,26,-14,-5.5,'asfalto',{dy:e-.01});
    for(let n=0;n<13;n++){ const a=26.5+n*2.1; if(a>E0) chan(5,a,a+.9,-4.02,-3.96,'liso',{dy:e+.01,l:.95}); }
    for(let n=0;n<6;n++) chan(5,49.6+n*.34,49.8+n*.34,-5.3,-2.7,'liso',{dy:e+.01,l:.93}); }
  { let u=LONGA?46:26; for(let n=0;u<53;n++) u=muro(5,u,-6.3,n%2?3.15:3.35,'casas',{u1:u+8>53?53.2:null}); }
  { let u=muro(5,1.6,3.4,1.95,'arcos',{plano:1}); u=muro(5,u,3.4,1.95,'arcos',{plano:1}); muro(5,2,7,4.6,'galeria',{y:y+1.9}); chan(5,1.6,u,3.4,7,'lousas',{y:y+1.95}); u=muro(5,11.2,8,5,'terrazas'); muro(5,u,8,4.6,'corredoira',{b:.6}); }
  muro(5,25,2.6,6.6,'igrexa'); { const A=P(5,25.05,2.62), B=P(5,25.05,7), y=alt(5,25); quad('pedra',[[A[0],y+2.3,A[1]],[B[0],y+2.3,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,0],[.7,0],[.7,1.4],[0,1.4]],.95); const u=26.45, C=P(5,u,2.66), D=P(5,u,4.6), E=P(5,u,6.6); const b=[.9,.88,.83,1], n=[.74,.71,.66,1], uv=[[0,0],[1,0],[1,1],[0,1]]; quad('liso',[[C[0],y+3.4,C[1]],[D[0],y+4.5,D[1]],[D[0],y,D[1]],[C[0],y,C[1]]],uv,[b,b,n,n]); quad('liso',[[D[0],y+4.5,D[1]],[E[0],y+3.4,E[1]],[E[0],y,E[1]],[D[0],y,D[1]]],uv,[b,b,n,n]); quad('tella',[[C[0],y+3.52,C[1]],[D[0],y+4.64,D[1]],[D[0],y+4.5,D[1]],[C[0],y+3.4,C[1]]],[[0,0],[3,0],[3,.4],[0,.4]],.95); quad('tella',[[D[0],y+4.64,D[1]],[E[0],y+3.52,E[1]],[E[0],y+3.4,E[1]],[D[0],y+4.5,D[1]]],[[0,0],[3,0],[3,.4],[0,.4]],.95); }
  { let u=muro(5,32.3,2.6,5,'seminario',{dp:3}); muro(5,u+1.7,2.6,5.3,'praza',{u1:55.3}); }
  /* o palco, coa súa base de cantaría, as terrazas arredor e as árbores podadas do medio */
  pon(5,19.6,5.5,'palco',{h:3.7,w:2.94}); for(const [u,v] of [[15.6,6.3],[22.6,3.9],[23,6]]) pon(5,u,v,'mesa',{h:.42});
  pon(5,3.4,2.9,'poda1',{h:2.4}); pon(5,17.4,-.75,'poda2',{h:2.4}); if(!LONGA) pon(5,21.8,-1.35,'poda1',{h:2.3}); pon(5,12.6,-1.35,'trisfarol'); pon(5,15.2,-1.2,'bancogris'); pon(5,5.8,2.35,'trisfarol'); pon(5,24.6,3,'trisfarol');
  /* xardineiras, bancos e farois de tres brazos entre a beirarrúa e a estrada */
  for(const [u,v,k,h] of [[25.6,-2,'xardineira'],[27,-2.05,'cica'],[28.6,-2,'trisfarol'],[30,-2.05,'arbore'],[31.6,-1.9,'bancogris'],[33,-2,'xardineira'],[34.4,-2.05,'cica'],[37.4,-2.3,'gasoli'],[39.6,-2,'xardineira'],[41,-2,'trisfarol'],[42.4,-2.05,'cica'],[45.6,-2.05,'arbore'],[47,-1.9,'bancogris'],[48.2,-2.05,'cica'],[51.8,-2,'xardineira'],[52.8,-2,'trisfarol'],[54,-2.1,'cica'],[54.9,-2.1,'arbore'],[33.6,2.15,'bancogris'],[35.6,2.15,'bancogris']]) if(!LONGA||v>0||u>47) pon(5,u,v,k,h?{h}:null);
  pon(5,34.6,2.1,'busto'); for(const [u,k] of [[29.4,'coche1'],[33.8,'coche3'],[43.6,'coche2'],[46.6,'coche1']]) if(!LONGA||u>47) pon(5,u,-5,k);
  /* os chanzos que baixan á praza dos cabalos, coa balaustrada aos dous lados e a rampla á dereita */
  if(!LONGA){ escaleira(5,RUAS[5].b[0],-2.35,1.2); chan(5,55.6,57.2,1.2,1.9,'laxe',{l:.95}); chan(5,57.2,72,-4.4,4,'laxe'); chan(5,55.6,57.2,1.9,4,'laxe',{l:.9});
  { const f=[y+.09,y+.09,alt(5,60)-1.1]; chan(5,53.4,55.6,-7.4,-2.5,'asfalto',{dy:.08}); chan(5,55.6,76,-7.4,-4.6,'asfalto',{y:y+.08,y1:f[2]}); const A=P(5,53.4,-2.35), B=P(5,55.6,-2.35); quad('pedra',[[A[0],y+.3,A[1]],[B[0],y+.3,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,0],[.4,0],[.4,.2],[0,.2]],1);
    const C=P(5,53.2,-7.4), E=P(5,76,-7.4); quad('pedra',[[C[0],y+2,C[1]],[E[0],y+1.5,E[1]],[E[0],y-1.4,E[1]],[C[0],y-.1,C[1]]],[[0,-1.2],[3.6,-1],[3.6,1],[0,0]],.86); quad('folla',[[C[0],y+2.12,C[1]],[E[0],y+1.62,E[1]],[E[0],y+.95,E[1]],[C[0],y+1.5,C[1]]],[[0,0],[11,0],[11,.5],[0,.5]],.9); }
  pon(5,62,-9.6,'cedro',{h:5.2}); pon(5,70,-10,'cedro',{h:4.4}); } }
  if(!LONGA){ pon(5,68.4,-2.6,'cabalos',{h:2.9,w:4.2}); pon(5,71.4,-.6,'arcoiris'); for(const [u,v] of [[59,-4.1],[71.5,-4.1],[71.4,3.5],[58.4,3.4]]) pon(5,u,v,'farol'); }

  /* 6 · Escaleiras do parque, paseo de laxes con plátanos podados, piscinas (esquerda) e parque infantil (dereita) */
  const tira=(i,a,b,k,hh,paso,l0)=>{ const r=REC[k], z=HOJAS[r[0]], uv=[[r[1]/z[0],r[2]/z[1]],[(r[1]+r[3])/z[0],r[2]/z[1]],[(r[1]+r[3])/z[0],(r[2]+r[4])/z[1]],[r[1]/z[0],(r[2]+r[4])/z[1]]], n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/paso)), l=l0||1;
    for(let j=0;j<n;j++){ const m=t=>{ const w=(j+t)/n, u=a[0]+(b[0]-a[0])*w, v=a[1]+(b[1]-a[1])*w, p=P(i,u,v); return [p[0],alt(i,u),p[1]]; }, A=m(0), B=m(1); tr.push({k:r[0],p:[[A[0],A[1]+hh,A[2]],[B[0],B[1]+hh,B[2]],[B[0],B[1],B[2]],[A[0],A[1],A[2]]],uv,l:[l,l,l,1]}); } };
  const bal=(i,a,b,x)=>tira(i,a,b,'balaustre',.46,1.25,x);
  /* sebe recortada: fronte, tapa e volta */
  const sebe=(i,a,b,h,o)=>{ o=o||{}; const g=o.g||.7, y=o.y!=null?o.y:alt(i,a[0]), du=b[0]-a[0], dv=b[1]-a[1], L=Math.hypot(du,dv), nu=-dv/L*g, nv=du/L*g, A=P(i,...a), B=P(i,...b), C=P(i,b[0]+nu,b[1]+nv), D=P(i,a[0]+nu,a[1]+nv), w=L*1.1, t=(p,q)=>quad('folla',[[p[0],y+h,p[1]],[q[0],y+h,q[1]],[q[0],y,q[1]],[p[0],y,p[1]]],[[0,0],[w,0],[w,h*1.1],[0,h*1.1]],[[.92,.95,.9,1],[.92,.95,.9,1],[.55,.62,.55,1],[.55,.62,.55,1]]);
    t(A,B); t(D,C); t(A,D); t(B,C); quad('folla',[[D[0],y+h,D[1]],[C[0],y+h,C[1]],[B[0],y+h,B[1]],[A[0],y+h,A[1]]],[[0,0],[w,0],[w,g],[0,g]],1.12); };
  /* tubo con postes (varanda) */
  const tubo=(i,a,b,h,c,paso)=>{ const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/paso)), q=t=>{ const u=a[0]+(b[0]-a[0])*t, p=P(i,u,a[1]+(b[1]-a[1])*t); return [p[0],alt(i,u),p[1]]; };
    for(let j=0;j<n;j++){ const A=q(j/n), B=q((j+1)/n), e=.022; for(const k of h) quad('liso',[[A[0],A[1]+k+e,A[2]],[B[0],B[1]+k+e,B[2]],[B[0],B[1]+k-e,B[2]],[A[0],A[1]+k-e,A[2]]],[[0,0],[1,0],[1,1],[0,1]],c); }
    for(let j=0;j<=n;j++){ const A=q(j/n), f=P(i,.03,0), z=P(i,0,.03), o=P(i,0,0), T=h[0]; for(const w of [f,z]){ const dx=w[0]-o[0], dz=w[1]-o[1]; quad('liso',[[A[0]-dx,A[1]+T,A[2]-dz],[A[0]+dx,A[1]+T,A[2]+dz],[A[0]+dx,A[1]-.05,A[2]+dz],[A[0]-dx,A[1]-.05,A[2]-dz]],[[0,0],[1,0],[1,1],[0,1]],c.map((x,n)=>n<3?x*.85:1)); } } };
  if(LONGA) longa(); else {
  chan(6,4,4.2,-1.7,1.7,'lousas'); escaleira(6,RUAS[6].b[0],-1.7,1.7); for(const s of [-1,1]){ bal(6,[4,s*1.72],[10.6,s*1.72]); } bal(6,[4,1.72],[4,6.6],.95); bal(6,[4,-1.72],[4,-8],.95); bal(5,[72,-4.4],[72,4],.95); bal(5,[55.7,-4.4],[72,-4.4],.95); bal(5,[55.45,-4.4],[55.45,-2.35]); bal(5,[55.45,1.9],[55.45,2.75]);
  const yb=alt(6,20); chan(6,4.02,52,-16,40,'herba',{y:yb,dy:-.03}); chan(6,10.6,44.45,-1.7,1.7,'laxe',{y:yb}); for(const s of [-1,1]) chan(6,s>0?15.2:13,44.45,s>0?1.7:-1.8,s>0?1.8:-1.7,'lousas',{y:yb,dy:.02});
  chan(6,10.6,15.2,1.7,4.4,'laxe',{y:yb}); chan(6,10.6,13,-4,-1.7,'laxe',{y:yb}); chan(6,12.6,15.2,4.4,12,'terra',{y:yb,dy:-.01});   // a explanada ao pé das escaleiras
  for(const [r0,r1] of [[1.62,1.86],[2.5,2.68]]) for(let n=0;n<14;n++){ const a0=n/14*Math.PI-Math.PI/2, a1=(n+1)/14*Math.PI-Math.PI/2, q=(r,a)=>{ const p=P(6,10.65+Math.cos(a)*r*1.15,Math.sin(a)*r); return [p[0],yb+.014,p[1]]; }; quad('lousas',[q(r1,a0),q(r1,a1),q(r0,a1),q(r0,a0)],[[n*.4,0],[n*.4+.4,0],[n*.4+.4,.2],[n*.4,.2]],.86); }
  pon(6,10.85,-2,'piarfarol'); pon(6,10.85,2,'piarfarol');
  { const u0=11.6,u1=31,v0=-3.7,v1=-14.4, q=(u,v)=>{ const p=P(6,u,v); return [p[0],yb-.012,p[1]]; }; quad('piscina',[q(u0,v1),q(u1,v1),q(u1,v0),q(u0,v0)],[[0,0],[1,0],[1,1],[0,1]],1); tubo(6,[13.8,-6.15],[22,-6.15],[.34,.2,.08],[.25,.5,.36,1],1); tubo(6,[13.8,-6.15],[13.8,-12],[.34,.2,.08],[.25,.5,.36,1],1); muro(6,23.2,-9.3,.5,'liso',{u1:24.6,dp:1,plano:1,l:.86}); muro(6,17,-15.4,1.05,'liso',{u1:29,dp:3,l:.98}); for(let n=0;n<6;n++){ const A=P(6,18+n*1.9,-15.37), B=P(6,18.9+n*1.9,-15.37); quad('liso',[[A[0],yb+.8,A[1]],[B[0],yb+.8,B[1]],[B[0],yb,B[1]],[A[0],yb,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.42,.5,.55,1]); } }
  sebe(6,[13.4,-3.5],[27,-3.5],.44,{y:yb,g:.6}); tubo(6,[27,-3],[31.4,-3],[.44,.3,.16],[.2,.42,.3,1],.9); sebe(6,[31.4,-3.5],[33.4,-3.5],.5,{y:yb,g:.7});
  sebe(6,[15.8,3.9],[19.2,3.9],.5,{y:yb}); sebe(6,[32.4,1.95],[44,1.95],.52,{y:yb,g:.8});
  chan(6,20,31.6,3,10.4,'goma',{y:yb,dy:-.012}); tira(6,[20,10.4],[31.6,10.4],'valado',.42,1.05); tira(6,[31.6,3],[31.6,10.4],'valado',.42,1.05); tira(6,[27.8,3],[31.6,3],'valado',.4,1.05); sebe(6,[19.8,4.6],[19.8,10],.5,{y:yb,g:-.4});
  for(const [u,v,k,h] of [[22.4,4.5,'torre'],[25.4,4.3,'bamban'],[28.6,5.4,'torre',1.3],[24.4,7.6,'bamban'],[27.4,8.4,'columpio'],[23.6,9.4,'bancover'],[26.2,9.6,'bancover'],[21.2,3.3,'bancover'],
    [14.9,3.3,'bancocor',.5],[14.9,4.6,'arbore',1.1],[19.5,2.45,'lapida'],[14.2,-2.35,'monolito'],[17,-2.15,'bancolar'],[24.6,-2.15,'bancolar'],[36,-2.15,'bancolar'],[21,-2.1,'farolpe'],[31.8,-2.1,'farolpe'],[41,-2.2,'farolpe'],[26.6,2.2,'farolpe'],[36.5,1.9,'farolpe']]) pon(6,u,v,k,h?{h}:null);
  [18.6,22.8,29.4,33.8,38.2,42.6].forEach((u,n)=>pon(6,u,-2.45,n%2?'poda2':'poda1')); [17.2,20.6,24,28.2,32.8,37.2,41.6].forEach((u,n)=>pon(6,u,2.45+(u>32?.55:0),n%2?'poda1':'poda2')); pon(6,25.4,6.6,'poda1',{h:2.2}); pon(6,29.6,7.6,'poda2',{h:2.2}); pon(6,22,7.4,'poda2',{h:2.2});
  for(const [u,v,k,h] of [[38,-9,'magnolio',2.8],[43.2,-4.6,'magnolio',3.6],[13,-16,'conifera'],[21,-18,'chopo',4],[27,-18,'conifera'],[32,-13,'chopo',3.8],[14,13,'conifera'],[20,13,'magnolio'],[28,13,'chopo'],[35,6,'magnolio',2.6],[40,6.4,'cedro',4],[50.5,-3,'magnolio'],[50.5,1,'conifera'],[50.5,4,'magnolio'],[51,-8,'magnolio']]) pon(6,u,v,k,h?{h}:null);

  /* 7 · Xardín: camiño de terra entre parterres de aceiro oxidado, a fonte no medio e a saída entre os dous piares */
  chan(7,-1.7,15.4,-1.5,1.5,'terra',{y:yb});
  for(const s of [-1,1]) for(const [a,b] of [[2,6.8],[8.6,13]]){ const A=P(7,a,s*1.58), B=P(7,b,s*1.58), C=P(7,a,s*4.6); quad('liso',[[A[0],yb+.13,A[1]],[B[0],yb+.13,B[1]],[B[0],yb-.02,B[1]],[A[0],yb-.02,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.66,.35,.2,1]); quad('liso',[[A[0],yb+.13,A[1]],[C[0],yb+.13,C[1]],[C[0],yb-.02,C[1]],[A[0],yb-.02,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.56,.29,.17,1]); sebe(7,[a+.15,s*1.78],[b-.1,s*1.78],.4,{y:yb,g:s*.75}); }
  for(const s of [-1,1]) sebe(7,[15.2,s*1.45],[15.2,s*12],.98,{y:yb,g:s*-.6});
  pon(7,15.3,-1.28,'pilar'); pon(7,15.3,1.28,'pilar'); pon(7,16.1,1.95,'farol',{h:2}); for(const [u,v,k,h] of [[5,-6,'magnolio'],[11,-6.5,'chopo'],[4,6.5,'magnolio',2.8],[10,6,'magnolio'],[14,9,'conifera']]) pon(7,u,v,k,h?{h}:null);

  /* 8 · A baixada: relanzo, chanzos cara á dereita e rampla empedrada, co aparcadoiro abaixo á esquerda */
  const yp=alt(9,1), b8=RUAS[8].b, cinta=(i,k,a,b,l,uv)=>{ const [A,B]=[a,b].map(e=>e.map(([u,v,y])=>{ const p=P(i,u,v); return [p[0],y,p[1]]; })); quad(k,[A[1],B[1],B[0],A[0]],uv||[[0,0],[1,0],[1,1],[0,1]],l); };
  chan(7,15.4,19.6,-2.4,2,'laxe',{y:yb}); chan(7,-20,15.9,6,26,'herba',{y:yb,dy:-.02}); escaleira(8,b8[0],-1.35,1.4);
  { const [ra,rb]=b8[1]; let u=ra; for(;u<rb-.01;){ const e=Math.min(rb,u+2.7), k=(e-u)/2.7; cinta(8,'coios',[[u,-1.35,alt(8,u)],[e,-1.35,alt(8,e)]],[[u,1.35,alt(8,u)],[e,1.35,alt(8,e)]],1.04,[[0,1-k],[1,1-k],[1,1],[0,1]]); u=e; }
    cinta(8,'coios',[[rb,-1.35,yp],[rb+2.7,-1.35,yp]],[[rb,1.35,yp],[rb+2.7,1.35,yp]],1.04);
    for(const [a,b] of [[-2.4,2],[2,ra],[ra,6.3],[6.3,rb]]){ const x=alt(8,Math.max(0,a)), z=alt(8,Math.max(0,b)); cinta(8,'herba',[[a,-2.6,yp],[b,-2.6,yp]],[[a,-1.36,x],[b,-1.36,z]],.95,[[0,0],[.8,0],[.8,.8],[0,.8]]); if(a>=2) cinta(8,'herba',[[a,1.4,x],[b,1.4,z]],[[a,2.4,yb],[b,2.4,yb]],.9,[[0,0],[.8,0],[.8,.8],[0,.8]]); }
    cinta(8,'herba',[[rb,1.4,yp],[20,1.4,yp]],[[rb,2.4,yb],[20,2.4,yb]],.88,[[0,0],[1,0],[1,3],[0,3]]); cinta(8,'herba',[[-30,-2.6,yp],[-2.4,-2.6,yp]],[[-30,2.4,yb],[-2.4,2.4,yb]],.9,[[0,0],[2,0],[2,6],[0,6]]);
    parede(8,4.2,7,1.42,alt(8,4.2)-alt(8,7)+.42,.8,{y:alt(8,7)-.05,h1:.4}); }
  tubo(8,[-1.6,-1.32],[2,-1.32],[.42],[.8,.83,.87,1],1.2); tubo(8,[2,-1.32],[3.6,-1.32],[.42],[.8,.83,.87,1],1.6); tubo(8,[3.6,-1.32],[9,-1.32],[.42],[.8,.83,.87,1],1.35); for(const u of [4.4,5.4,6.8,8]) pon(8,u,-1.8,'magnolio',{h:.42});
  /* a caseta de pedra do final da baixada */
  { const h=.98; parede(8,7.4,11.2,1.5,h+alt(8,7.4)-yp-.1,.92,{y:yp,h1:h}); const A=P(8,7.4,1.5), B=P(8,7.4,4), z=alt(8,7.4)+h-.1; quad('pedra',[[A[0],z,A[1]],[B[0],z,B[1]],[B[0],yp,B[1]],[A[0],yp,A[1]]],[[0,0],[.5,0],[.5,.6],[0,.6]],.8); cinta(8,'liso',[[7.2,1.38,z+.03],[11.3,1.38,yp+h+.03]],[[7.2,4,z+.2],[11.3,4,yp+h+.2]],[.62,.64,.66,1]); for(const [a,b,c,d,k] of [[9.4,10,0,.74,[.55,.3,.2,1]],[8.2,8.8,.62,.8,[.16,.17,.2,1]]]){ const C=P(8,a,1.485), D=P(8,b,1.485); quad('liso',[[C[0],yp+d,C[1]],[D[0],yp+d,D[1]],[D[0],yp+c,D[1]],[C[0],yp+c,C[1]]],[[0,0],[1,0],[1,1],[0,1]],k); } }

  /* 9 · Paso de peóns, nave rosa, aparcadoiro e pavillón */
  chan(9,-60,120,-90,60,'herba',{y:yp,dy:-.05}); chan(9,-2.2,24,-24,6.4,'asfalto',{y:yp,dy:-.02}); chan(9,-2.2,2.4,6.4,44,'asfalto',{y:yp,dy:-.02}); chan(9,24,64,-4.4,-1.1,'asfalto',{y:yp,dy:-.02}); chan(9,24,54,-4.4,-3.9,'lousas',{y:yp,dy:.03});
  for(let n=0;n<9;n++) chan(9,1.7+n*.56,2+n*.56,-1.15,1.15,'liso',{y:yp,dy:-.002,l:.93}); for(let n=0;n<8;n++) chan(9,2.6,4,1.9+n*.5,2.15+n*.5,'liso',{y:yp,dy:-.003,l:.9});
  { const w=RUAS[9].w; for(let u=8;u<44;u+=1.5) for(const [a,b,k,e,l] of [[1.5,1.62,'lousas',.06,1.1],[1.62,4.3,'lousas',.05,[.98,.84,.76,1]]]){ const q=(u,v)=>[u,w(u)+v,yp+e]; cinta(9,k,[q(u,a),q(u+1.5,a)],[q(u,b),q(u+1.5,b)],l,[[a*.8,-(u+1.5)*.8],[b*.8,-(u+1.5)*.8],[b*.8,-u*.8],[a*.8,-u*.8]].slice()); } }
  for(let n=0;n<7;n++){ const u=9+n*2; chan(9,u,u+.05,-7.8,-5.4,'liso',{y:yp,dy:-.002,l:.86}); }
  { const u=muro(9,2.6,6.4,2.7,'nave',{plano:1,dp:14}); muro(9,u,6.4,2.7,'nave',{b:.8,plano:1,dp:14}); const A=P(9,2.58,6.4), B=P(9,2.58,20.4), l=dir(9,2)*.97; quad('nave',[[B[0],yp+2.7,B[1]],[A[0],yp+2.7,A[1]],[A[0],yp,A[1]],[B[0],yp,B[1]]],[[1.8,0],[.2,0],[.2,1],[1.8,1]],l); quad('liso',[...[[2.4,6.2],[12,6.2]].map(([u,v])=>{ const p=P(9,u,v); return [p[0],yp+2.7,p[1]]; }),...[[12,13],[2.4,13]].map(([u,v])=>{ const p=P(9,u,v); return [p[0],yp+3.6,p[1]]; })],[[0,0],[1,0],[1,1],[0,1]],[.78,.8,.82,1]); }
  fronte(8,33,-6,2.7,'casas',{b:.6,y:yp});
  [['furgo',10,-7.2],['coche1',12.2,-6.6],['coche2',14.2,-6.8],['coche4',16.2,-7],['coche3',18.2,-6.6],['coche2',20.6,-6.8],['coche3',5.4,-4.2],['coche1',4,-6.6],['coche2',7,-9],['coche4',9.6,-11.6],['coche1',13,-12],['berlingo',36.4,-3.95]].forEach(c=>pon(9,c[1],c[2],c[0]));
  pon(9,14.6,3,'cedro',{h:3.8}); for(const [u,v,k] of [[22,3.6,'magnolio'],[28,2.8,'chopo'],[32,2.2,'magnolio'],[36,2.4,'chopo'],[41,1,'magnolio'],[46,.4,'conifera'],[50,-2,'magnolio'],[52,-4,'chopo']]) pon(9,u,v,k);
  fronte(9,23.94,-14.8,5.36,'pavillon'); { let u=muro(9,24,-4.4,4.2,'lateral',{b:.36,plano:1,sen0:1}); u=muro(9,u,-4.4,4.2,'lateral',{plano:1}); muro(9,u,-4.4,4.2,'lateral',{b:.36,plano:1}); const A=P(9,24,-4.3), B=P(9,43,-4.3), C=P(9,24,-9.6), D=P(9,43,-9.6); quad('liso',[[C[0],yp+5.3,C[1]],[D[0],yp+5.3,D[1]],[B[0],yp+4.2,B[1]],[A[0],yp+4.2,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.72,.75,.79,1]); }

  }
  /* ---------- só na carreira longa: praza de Frei Rosendo Salvado, Augusto Besada e Colón ---------- */
  function longa(){
    let NB=0, DO=0; const y=alt(5,2), lam=(i,u,v,k,h)=>pon(i,u,v,k,h?{h}:null);
    /* tellado a catro augas, de tella vella */
    const hip=(i,u0,u1,v0,v1,h,s,e)=>{ e=e==null?.3:e; const a=u0-e, b=u1+e, c=Math.min(v0,v1)-e, d=Math.max(v0,v1)+e, m=Math.min(b-a,d-c)/2, U=[a+m,b-m], V=[c+m,d-m], X=(u,v,z)=>{ const p=P(i,u,v); return [p[0],y+z,p[1]]; }, k=1.6, F=(p,l,f)=>quad('tella',p,[[f,0],[l-f,0],[l,m*k],[0,m*k]],[.6,.86,.98,1].map((x,n)=>n<3?x*s[3]:1));
      const A=X(a,c,h), B=X(b,c,h), C=X(b,d,h), D=X(a,d,h), h2=h+s[0]; F([X(U[1],V[1],h2),X(U[0],V[1],h2),D,C],(b-a)*k,m*k); F([X(U[0],V[1],h2),X(U[0],V[0],h2),A,D],(d-c)*k,m*k); F([X(U[1],V[0],h2),X(U[1],V[1],h2),C,B],(d-c)*k,m*k); };
    /* bordo de pedra cunha tapa clara */
    const muriño=(i,a,b,v,h,g)=>{ parede(i,a,b,v,h,.95); const A=P(i,a,v-.02), B=P(i,b,v-.02), C=P(i,b,v+g), D=P(i,a,v+g); quad('lousas',[[D[0],y+h,D[1]],[C[0],y+h,C[1]],[B[0],y+h,B[1]],[A[0],y+h,A[1]]],[[0,0],[(b-a)*.6,0],[(b-a)*.6,.2],[0,.2]],1.06); const E=P(i,a,v), F=P(i,a,v+g); quad('pedra',[[E[0],y+h,E[1]],[F[0],y+h,F[1]],[F[0],y,F[1]],[E[0],y,E[1]]],[[0,0],[.1,0],[.1,.2],[0,.2]],.82); };
    /* a praza: o palacio ao fondo, a estatua coa fonte no medio */
    chan(5,24,36.95,-7.6,-2.35,'adoquin',{l:1.02}); muro(5,24.2,-7.6,5.56,'concello'); { const h=3.62, A=P(5,24.4,-7.62), B=P(5,36.9,-7.62), C=P(5,36.9,-10), D=P(5,24.4,-10); quad('tella',[[D[0],y+h+.5,D[1]],[C[0],y+h+.5,C[1]],[B[0],y+h-.02,B[1]],[A[0],y+h-.02,A[1]]],[[0,0],[16,0],[16,2],[0,2]],1); }
    lam(5,31,-4.7,'salvado',3.3); lam(5,26.4,-6.4,'trisfarol',2.5); lam(5,35,-6.5,'trisfarol',2.5); lam(5,26.6,-2.9,'xardineira'); lam(5,35.4,-3,'xardineira');
    /* 10 · Augusto Besada: á esquerda, o costado do palacio e as casas de pedra; á dereita, a do toldo verde, a obra, a farmacia, Nobel e Doce */
    chan(10,2.35,7.62,-2.25,3,'laxe',{l:1.03}); chan(10,7.62,62,-3,3,'laxe',{l:1.03}); chan(10,11,61.6,-.98,.98,'adoquin',{dy:.012}); for(const v of [-1.02,.96]) chan(10,11,61.6,v,v+.06,'lousas',{dy:.022,l:1.1});
    { let u=muro(10,7.62,-2.35,3.62,'concellol',{sen0:1}); u=muro(10,u,-2.35,3.62,'concellol',{b:.75}); parede(10,u,u+2.4,-9,4,.9); chan(10,u,u+2.4,-9,-3,'laxe'); fronte(10,u+2.4,-9,4,'pia',{v1:-2.4}); u=muro(10,u+2.4,-2.35,4.1,'besadae'); u=muro(10,u,-2.35,4.2,'reixas'); u=muro(10,u,-2.35,7.4,'bloquel',{plano:1}); u=muro(10,u,-2.35,6.4,'xoguetes',{plano:1}); muro(10,u,-2.35,7,'bloquep',{plano:1,u1:62,b:Math.min(1,(62-u)/9.67)}); }
    { muro(5,41.52,-2.55,4,'toldo',{u1:45.8,a:.4,sen0:1}); let u=muro(10,2.55,2.35,4,'toldo',{sen0:1}); u=muro(10,u,2.35,4.2,'obra'); u=muro(10,u,2.35,4.7,'farmacia'); NB=u-.05; u=muro(10,u,2.35,5,'nobel'); parede(10,u,u+2.2,9,4,.9); chan(10,u,u+2.2,3,9,'laxe'); fronte(10,u+2.2,2.4,4,'pia',{v1:9}); u=muro(10,u+2.2,2.35,3.9,'besadad'); const d=u; DO=u+4.9; u=muro(10,u,2.35,3.72,'doce'); parede(10,d,d+.05,2.4,3,.9); { const Y=2.95, A=P(10,d,2.4), B=P(10,u,2.4), C=P(10,u,5), D=P(10,d,5); quad('tella',[[D[0],y+Y+.5,D[1]],[C[0],y+Y+.5,C[1]],[B[0],y+Y,B[1]],[A[0],y+Y,A[1]]],[[0,0],[14,0],[14,2],[0,2]],.95); } u=muro(10,u,2.35,7,'bloquep',{plano:1}); muro(10,u,2.35,6.4,'coloni',{plano:1,a:.5,u1:62,b:Math.min(1,.5+(62-u)/11.5)}); }
    /* letreiros de bandeira: correndo, a fachada vese moi de lado */
    const bandeira=(i,u,v,k,w,h,b,uv)=>{ const s=v<0?1:-1, A=P(i,u,s>0?v:v-w), B=P(i,u,s>0?v+w:v); tr.push({k,p:[[A[0],y+b+h,A[1]],[B[0],y+b+h,B[1]],[B[0],y+b,B[1]],[A[0],y+b,A[1]]],uv:uv||[[0,0],[1,0],[1,1],[0,1]],l:[1.04,1.04,1.04,1]}); }; bandeira(10,NB,2.33,'bnobel',.72,.72,1.55); bandeira(10,DO,2.33,'bdoce',.7,.7,1.5); bandeira(11,54.3,-2.48,'bpony',1.2,1.2/TEX.bpony,1.72); { const A=P(11,54.31,-2.5), B=P(11,54.31,-1.2); quad('liso',[[A[0],y+2.55,A[1]],[B[0],y+2.55,B[1]],[B[0],y+2.51,B[1]],[A[0],y+2.51,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.2,.19,.18,1]); }
    for(let n=0;n<8;n++) lam(10,9.9+n*.76,1.78+(n?0:.02),n%2?'obrasb':'obras');                                              // a obra que hai agora
    [[5.4,1.5],[13.4,-1.5],[19.6,1.5],[25.2,-1.5],[31.2,1.5],[37,-1.5],[43.4,1.5],[49.2,-1.5],[54.8,1.5],[59.4,-1.5]].forEach(([u,v])=>lam(10,u,v,'arborina'));
    [[7.4,-1.75],[30.4,1.8],[34.2,-1.8],[46.6,1.8],[58,-1.8]].forEach(([u,v])=>lam(10,u,v,'farolgris')); [[11,-1.7],[23.8,-1.65],[35.4,1.7],[40.6,-1.65],[52,1.7],[56.6,-1.65]].forEach(([u,v])=>lam(10,u,v,'bancomad')); [[9.4,-1.5],[29.4,1.6],[42,1.65],[51,-1.6]].forEach(([u,v])=>lam(10,u,v,'papeleira'));
    /* 11 · o cruce e a rúa Colón: Área Panorámica á dereita, o edificio amarelo, Dequip na esquina e, enfronte, o Pony Express */
    chan(11,0,8.6,-26,26,'asfalto'); chan(11,-.02,1.1,-26,-2.3,'laxe',{dy:.05}); chan(11,-.02,1.1,2.3,26,'laxe',{dy:.05}); chan(11,8.6,160,-2.8,2.8,'asfalto'); chan(11,8.6,160,-3,-1.65,'laxe',{dy:.05}); chan(11,8.6,48.4,1.65,2.7,'laxe',{dy:.05}); chan(11,53.4,160,1.65,2.7,'laxe',{dy:.05}); const beira=(p,q)=>{ const A=P(11,...p), B=P(11,...q); quad('liso',[[A[0],y+.055,A[1]],[B[0],y+.055,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.62,.61,.59,1]); }; beira([8.6,-1.65],[160,-1.65]); beira([8.6,1.65],[48.4,1.65]); beira([53.4,1.65],[160,1.65]); beira([8.6,-16],[8.6,-1.65]); beira([8.6,1.65],[8.6,14]); chan(11,8.6,9.4,-16,-3,'laxe',{dy:.052}); chan(11,8.6,9.5,2.7,14,'laxe',{dy:.05}); chan(11,58,190,-60,-2.4,'herba',{dy:-.06}); chan(11,90.9,190,2.4,60,'herba',{dy:-.06}); chan(13,2.4,126,-40,40,'herba',{dy:-.07});
    for(const [a,b,v] of [[8.6,160,-1.72],[8.6,48.4,1.65],[53.4,160,1.65]]) chan(11,a,b,v,v+.07,'lousas',{dy:.066,l:1.12}); for(let n=0;n<72;n++) chan(11,11.4+n*2,12.3+n*2,-.03,.03,'liso',{dy:.012,l:.95});
    for(const u of [1.5,9,54.2,100.4]) for(let n=0;n<6;n++) chan(11,u,u+1.3,-1.5+n*.54,-1.2+n*.54,'liso',{dy:.013,l:.94});
    { fronte(11,8.6,-15.5,6.6,'ladrillo',{v1:-6.8}); let u=muro(11,8.6,-2.5,3.7,'besadad',{a:.525}); fronte(11,8.58,-6.8,3.7,'besadad',{a:.525,v1:-2.5}); u=muro(11,u,-2.5,7,'ladrillo',{plano:1}); u=muro(11,u,-2.5,6.9,'coloni',{plano:1}); u=muro(11,u,-2.5,6.6,'xoguetes',{plano:1}); u=muro(11,u,-2.5,7.2,'bloquel',{plano:1,u1:54.4,b:Math.min(1,(54.4-u)/10)}); u=54.4;
      const p=muro(11,u,-2.5,3,'pony',{plano:1}); muro(11,u,-2.5,4.2,'dequip',{y:y+3,t1:.74,u1:p,a:.15,b:.62,plano:1}); PONY=(u+p)/2; u=muro(11,p,-2.5,7,'coloni',{plano:1}); u=muro(11,u,-2.5,5.2,'casap'); u=muro(11,u+.6,-2.5,6.6,'bloquep',{plano:1}); tira(11,[u,-2.55],[u+8,-2.55],'valazul',.95,1.2); sebe(11,[u+8,-2.6],[101.4,-2.6],.62,{g:-.9}); for(const [a,v,k,h] of [[90,-6,'magnolio',2],[93.6,-4.4,'cedro',2.6],[97.4,-5.4,'magnolio',2.3],[100.2,-6.4,'chopo',3]]) lam(11,a,v,k,h); }
    /* Casa Pote: o patio cuberto de canizo, a entrada de fronte, o pote de ferro colgado e a casa baixa pegada á beirarrúa */
    chan(11,101.4,107.2,-9.5,-2.5,'lousas',{dy:.052,l:.96}); fronte(11,107.2,-8.35,3.55,'pote',{v1:-2.62}); fronte(11,107.9,-12,2.5,'casas',{v1:-7.6}); lam(11,103,-5.35,'canizo',1.85); lam(11,103.6,-7.3,'canizo',1.85); lam(11,104.6,-4.25,'platan',1.55); lam(11,106.3,-3,'testo',.8); lam(11,107.05,-2.38,'poteferro',3);
    { let u=muro(11,107.2,-2.52,1.5,'potel'); u=muro(11,u,-2.5,3.3,'casas'); u=muro(11,u+2,-2.5,6.2,'esquina',{plano:1}); u=muro(11,u,-2.5,6.9,'coloni',{plano:1}); muro(11,u,-2.5,6.6,'xoguetes',{plano:1}); }
    { const a=10.4, b=27.2, H=6.66, A=11; chan(11,8.6,28.4,2.5,14,'herba',{dy:.2}); muro(11,a,6.2,H,'area'); fronte(11,a+.02,6.2,H*.545,'area',{a:.004,b:.16,t0:.455,v1:10.2,l:.97});
      for(const [q,z] of [[9.4,17.6],[20,28.2]]) muriño(11,q,z,2.5,.44,.2); { const D=P(11,9.4,2.5), E=P(11,9.4,14); quad('pedra',[[D[0],y+.44,D[1]],[E[0],y+.44,E[1]],[E[0],y,E[1]],[D[0],y,D[1]]],[[0,0],[1.6,0],[1.6,.26],[0,.26]],.86); }
      for(let n=0;n<4;n++) chan(11,17.6,20,2.5+n*.22,n<3?2.72+n*.22:6.2,'lousas',{dy:.055+n*.06,l:.92+.05*n}); for(const [u,v] of [[11.2,3.3],[17,3.2],[20.6,3.2],[23.6,3.3]]) lam(11,u,v,'trisfarol',2.5);
      chan(11,28.2,30.4,2.5,14,'laxe',{dy:.04}); { const h=1.5, B=P(11,29.2,2.8), C=P(11,29.2,5.2); quad('valla',[[B[0],y+.5+h,B[1]],[C[0],y+.5+h,C[1]],[C[0],y+.5,C[1]],[B[0],y+.5,B[1]]],[[0,0],[1,0],[1,1],[0,1]],1.03); for(const v of [2.9,5.1]){ const D=P(11,29.22,v-.04), E=P(11,29.22,v+.04); quad('liso',[[D[0],y+.6,D[1]],[E[0],y+.6,E[1]],[E[0],y,E[1]],[D[0],y,D[1]]],[[0,0],[1,0],[1,1],[0,1]],[.5,.52,.55,1]); } }
      fronte(11,30.4,2.5,7.4,'amarelo',{plano:1}); let u=muro(11,30.42,2.5,7.4,'amarelo',{plano:1,a:.6,sen0:1}); u=muro(11,u,2.5,3.3,'muroc'); u=muro(11,u,2.5,6.9,'ladrillo',{plano:1,u1:48.4,b:Math.min(1,(48.4-u)/9.3)}); }
    { const h=6.9, u=53.4, c=1.3, Q=(a,b,t0,t1)=>{ const A=P(11,...a), B=P(11,...b); quad('dequip',[[A[0],y+h,A[1]],[B[0],y+h,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[t0,0],[t1,0],[t1,1],[t0,1]],1.02); };
      Q([u+c,2.5],[u,2.5+c],.31,.69); fronte(11,u,2.5+c,h,'dequip',{plano:1,a:.0,v1:14}); muro(11,u+c,2.5,h,'dequip',{plano:1,sen0:1}); chan(11,u-.6,u+c,1.65,2.5+c,'laxe',{dy:.08});
      muriño(11,64.5,75.6,2.5,1,.2); chan(11,64.4,75.6,2.7,14,'herba',{dy:.3}); [[67,4.2],[70,5],[74,4.4]].forEach(([a,v],n)=>lam(11,a,v,n%3?'conifera':'cedro'));
      let u2=muro(11,75.6,2.5,3.6,'casas'); u2=muro(11,u2,2.5,6.7,'brancob',{plano:1}); tira(11,[u2,2.55],[100,2.55],'valazul',.95,1.2); lam(11,96,5.5,'cedro',3.6); lam(11,98.6,7,'conifera',4); chan(11,100,102.2,2.4,20,'asfalto',{dy:.052}); fronte(11,102.2,2.55,4.3,'pedrac',{v1:7}); u2=muro(11,102.22,2.5,4.3,'pedrac',{sen0:1}); u2=muro(11,u2,2.5,5.6,'longo',{plano:1}); u2=muro(11,u2,2.5,5.6,'longo',{plano:1}); u2=muro(11,u2,2.5,6.9,'ladrillo',{plano:1}); muro(11,u2,2.5,6.9,'coloni',{plano:1}); fronte(11,158,-8,6.6,'bloquep',{plano:1}); fronte(11,157.9,-1,6.6,'amarelo',{plano:1});
      { const A=P(11,113.6,-2.5), B=P(11,113.6,2.5); tr.push({k:'atallo',p:[[A[0],y+4,A[1]],[B[0],y+4,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],uv:[[0,0],[1,0],[1,1],[0,1]],l:[1.05,1.05,1.05,1],ata:SALTO}); } }
    [[13,-1.42,'coche1'],[17.4,-1.42,'coche3'],[24,-1.42,'coche2'],[34,-1.42,'coche1'],[43,-1.42,'coche2'],[62,-1.42,'coche1'],[66.4,-1.42,'coche4'],[78,-1.42,'coche2'],[82,1.42,'coche3'],[86.4,1.42,'coche1'],[112,1.42,'coche4'],[120,1.42,'coche2'],[126,-1.42,'coche1']].forEach(([u,v,k])=>lam(11,u,v,k)); [[31,-2.05],[41,2.1],[57.6,2.1],[66,-2.05],[76,2.1],[88,-2.05],[97,2.1],[110,2.1]].forEach(([u,v])=>lam(11,u,v,'farolgris')); [[51,-2.1],[60.4,-2.1]].forEach(([u,v])=>lam(11,u,v,'xardineira',.4));
    /* 13 · Casal Aboy: Dequip na esquina, os comercios, o portalón dos abetos, Escoita, Alipa e, ao fondo, o Pazo do Pilar; á dereita, o centro de saúde e a praza */
    { const C2=13, W=2.5; chan(C2,2.8,150,-1.7,1.7,'asfalto'); for(const [a,b,e] of [[1.65,72.2,-1],[74.6,88.4,-1],[93.4,150,-1],[1.65,39.4,1],[50.2,88.4,1],[93.4,110.2,1],[114.2,137.2,1],[142.8,150,1]]){ const p=e*1.65, z=e*2.75; chan(C2,a,b,Math.min(p,z),Math.max(p,z),'laxe',{dy:.056}); const A=P(C2,a,p), B=P(C2,b,p); quad('liso',[[A[0],y+.06,A[1]],[B[0],y+.06,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.62,.61,.59,1]); chan(C2,a,b,e<0?p-.07:p,e<0?p:p+.07,'lousas',{dy:.07,l:1.12}); }
      chan(C2,72.2,74.6,-30,-1.7,'asfalto'); chan(C2,88.4,93.4,-40,-1.7,'asfalto'); chan(C2,88.4,93.4,1.7,40,'asfalto'); chan(C2,39.4,50.2,1.7,34,'asfalto');
      for(const u of [3.4,38,50.6,74.9,87]) for(let n=0;n<6;n++) chan(C2,u,u+1.3,-1.5+n*.54,-1.2+n*.54,'liso',{dy:.016,l:.94});
      let u=muro(C2,14,-W,6.8,'comercio',{plano:1}); u=muro(C2,u,-W-.05,5,'portal'); chan(C2,u-9.4,u,-16,-2.5,'herba',{dy:.02}); u=muro(C2,u,-W,7.6,'rosa',{plano:1}); const E0=u; u=muro(C2,u,-W,4.1,'escoita',{plano:1}); muro(C2,E0,-W,3.4,'bloquel',{y:y+4.1,t1:.6,u1:u,b:.7,plano:1}); lam(C2,u+1.2,-2.1,'terraza',.5); u=muro(C2,u,-W,6.6,'bloquep',{plano:1,b:.55}); u=muro(C2,u,-W,6.8,'esquina',{plano:1}); const A0=u; u=muro(C2,u,-W,4.3,'alipa',{plano:1}); muro(C2,A0,-W,3,'esquina',{y:y+4.3,t1:.62,u1:u,b:.75,plano:1}); muro(C2,u,-W,5.8,'decora',{plano:1,u1:72.2}); 
      bandeira(C2,E0+2.3,-W+.02,'escoita',1.08,.4,1.72,[[.4,.562],[.605,.562],[.605,.662],[.4,.662]]); bandeira(C2,A0+2.5,-W+.02,'balipa',.8,.8,1.8);
      /* o Pazo do Pilar: a verxa de ferro entre piares de cantaría e, detrás do xardín, a casa */
      chan(C2,74.6,88,-20,-2.4,'laxe',{dy:.02}); chan(C2,75.2,88,-20,-2.7,'herba',{dy:.05}); { let x=75; for(const [a,b] of [[0,.5],[.06,.5],[.06,.5],[.5,1]]) x=muro(C2,x,-2.56,1.62,'verxa',{a,b}); parede(C2,75,75.05,-2.6,1.2,.9); fronte(C2,75.02,-4.3,1.62,'verxa',{b:.32,v1:-2.6});
        const X=(k,p,q,h,uv,l)=>{ const A=P(C2,...p), B=P(C2,...q); quad(k,[[A[0],y+h,A[1]],[B[0],y+h,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],uv||[[0,0],[1,0],[1,1],[0,1]],l||1); };
        X('pazol',[75.2,-11],[75.2,-4.7],2.6,null,.93); X('pazoa',[75.2,-4.7],[80.2,-4.7],2.6); X('pedra',[80.2,-4.7],[80.2,-6.2],2.6,[[0,0],[.3,0],[.3,.5],[0,.5]],.85); hip(C2,75.2,80.2,-11,-4.7,2.55,[1.15,0,0,1],.32);
        X('pazog',[80.2,-6.2],[85,-6.2],2.15); X('pazob',[85,-5],[88,-5],2.5); X('pazob',[85,-9],[85,-5],2.5,[[0,0],[.5,0],[.5,1],[0,1]],.86); hip(C2,79.6,86,-10,-6.2,2.1,[.95,0,0,.95],.3); hip(C2,85,88,-9.4,-5,2.45,[.95,0,0,1],.3);
        { const r=REC.balconete, z=HOJAS.pilar, A=P(C2,83.4,-7.4), B=P(C2,85.6,-7.4), C_=P(C2,83.4,-9), k=[r[1]/z[0],r[2]/z[1],(r[1]+r[3])/z[0],(r[2]+r[4])/z[1]]; tr.push({k:'pilar',p:[[A[0],y+4,A[1]],[B[0],y+4,B[1]],[B[0],y+2.6,B[1]],[A[0],y+2.6,A[1]]],uv:[[k[0],k[1]],[k[2],k[1]],[k[2],k[3]],[k[0],k[3]]],l:[1,1,1,1]}); quad('liso',[[C_[0],y+4,C_[1]],[A[0],y+4,A[1]],[A[0],y+2.6,A[1]],[C_[0],y+2.6,C_[1]]],[[0,0],[1,0],[1,1],[0,1]],[.86,.84,.8,1]); } hip(C2,83.4,85.6,-9.4,-7.4,3.98,[.7,0,0,1],.28);
        lam(C2,75.9,-3.35,'camelia',2.5); lam(C2,82,-4,'amarela',1.5); lam(C2,79,-3.6,'boxo',.95); lam(C2,87.3,-3.5,'boxo',1.7); lam(C2,78.6,-14.5,'cedro',6); lam(C2,82,-15.5,'conifera',6.4); lam(C2,76,-16,'cedro',5.4); lam(C2,74.75,-5.6,'farolv',2.1); lam(C2,74.8,-4.1,'sinalt',1.15); lam(C2,88.3,-2.3,'poste',4.2);   }
      let v=muro(C2,2.52,W,6.9,'ladrillo',{plano:1,sen0:1}); v=muro(C2,v,W,6.9,'coloni',{plano:1,b:.4}); v=muro(C2,v,W,4.7,'saude',{plano:1,b:.62}); v=muro(C2,v,W,4.7,'saude',{plano:1,a:.2,u1:39.4,b:.2+(39.4-v)/13.63});
      { const h=4.7, A=P(C2,39.4,W), B=P(C2,39.4,16); quad('saude',[[B[0],y+h,B[1]],[A[0],y+h,A[1]],[A[0],y,A[1]],[B[0],y,B[1]]],[[0,0],[.95,0],[.95,1],[0,1]],.96); }
      fronte(C2,50.8,3.3,5.4,'brancos'); v=muro(C2,50.8,3.25,5.4,'brancos'); v=muro(C2,v,3.25,5.6,'brancos'); v=muro(C2,v,W+.5,6.9,'coloni',{plano:1,u1:80}); muro(C2,80,W+.5,5.6,'longo',{plano:1,u1:88,b:.79}); fronte(C2,48,16,5.4,'brancos'); chan(C2,50.2,88.4,2.7,3.3,'laxe',{dy:.055});
      [51.6,55,58.6,62.2,66,70,74,78].forEach((a,n)=>lam(C2,a,2.2,'copa',2.2+(n%3)*.12)); [[42,8],[46,11],[44,18],[40.6,22]].forEach(([a,w],n)=>lam(C2,a,w,n%2?'copa':'arbore')); [[42.4,5.4,'coche1'],[44.6,6.4,'coche3'],[46.8,5.4,'coche2'],[43.4,13,'coche4'],[46.4,14.4,'coche1']].forEach(([a,w,k])=>lam(C2,a,w,k));
      { const K=['azul','negro','branco','vermello','gris','negro','azul','gris','branco'], M_=[[7.4,-1],[9.8,-1],[16.8,-1],[31.6,-1],[10.6,1],[12.9,1],[20.8,1],[23.1,1],[27,1],[33,1],[35.3,1]]; for(let a=53.4,n=0;a<86;a+=2.08,n++) if((a<73.6||a>77.4)&&n!==6) M_.push([a,1]); M_.forEach(([a,s],n)=>coche(C2,a,s*1.27,n===2||n===9?'furgon':K[(n*4+1)%9])); } [[12,2.1],[25,2.1],[37,2.1],[51,-2.1],[69,-2.05],[86.6,-2.1]].forEach(([a,w])=>lam(C2,a,w,'farolgris')); lam(C2,30.4,2.2,'bancogris'); }
    /* 14 · Mártires de Sobredo: na esquina a casa das galerías brancas; a furgoneta diante do garaxe; o bloque dos cristais azuis; á dereita o bloque verde, o xardín e o edificio das bufardas */
    { const W=2.5, H=6.2, YR=y-.95; const canto=(i,p,q)=>{ const A=P(i,...p), B=P(i,...q); quad('liso',[[A[0],y+.06,A[1]],[B[0],y+.06,B[1]],[B[0],y-.08,B[1]],[A[0],y-.08,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.62,.61,.59,1]); }; const rua=(i,a,b,e)=>{ canto(i,[a,e*1.65],[a,e*2.76]); canto(i,[b,e*1.65],[b,e*2.76]); const p=e*1.65, z=e*2.75; chan(i,a,b,Math.min(p,z),Math.max(p,z),'laxe',{dy:.056}); const A=P(i,a,p), B=P(i,b,p); quad('liso',[[A[0],y+.06,A[1]],[B[0],y+.06,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.62,.61,.59,1]); chan(i,a,b,e<0?p-.07:p,e<0?p:p+.07,'lousas',{dy:.07,l:1.12}); };
      const raias=(i,u)=>{ for(let n=0;n<6;n++) chan(i,u,u+1.3,-1.5+n*.54,-1.2+n*.54,'liso',{dy:.016,l:.94}); }, cima=(i,a,b,v,y0,h)=>muro(i,a,v,h,'tras',{y:y+y0,u1:b,b:Math.min(1,(b-a)/11.24),t1:h/H,plano:1});
      chan(14,-30,38,40,110,'herba',{dy:-.07}); chan(14,38,54.1,-40,16.3,'herba',{dy:-.07}); chan(14,56,110,-40,2.8,'herba',{dy:-.07}); chan(14,38,54.1,21.7,110,'herba',{dy:-.2}); chan(14,54.1,56,-40,2.8,'herba',{dy:-.07}); chan(14,54.1,56,24,110,'herba',{dy:-.07}); chan(14,56,110,40.6,110,'herba',{dy:-.07});
      { const Z=y-1.9; chan(14,54.1,58,2.8,24,'herba',{y:y-.02,y1:Z,l:.86}); chan(14,56,58.6,24,40.6,'herba',{y:y-.05,y1:Z,l:.86}); chan(14,57.9,76,2.8,40.6,'terra',{y:Z,l:.96}); chan(14,54,54.12,2.8,24,'lousas',{dy:.03,l:.9}); { const A=P(14,54.1,24), B=P(14,56,24), C=P(14,58,24); quad('herba',[[A[0],y-.02,A[1]],[B[0],y-.03,B[1]],[C[0],Z,C[1]],[C[0],Z,C[1]]],[[0,0],[1,0],[2,1],[2,1]],.8); } chan(14,76,79,2.8,40.6,'herba',{y:Z,y1:y-.3,l:.9}); chan(14,79,120,2.8,40.6,'herba',{y:y-.3}); for(const [a,b] of [[2.8,4.6],[40.6,37.6]]){ const A=P(14,a<9?54.1:56,a), B=P(14,79,a), C=P(14,76,b), D=P(14,58.8,b); quad('herba',[[A[0],y-.05,A[1]],[B[0],y-.05,B[1]],[C[0],Z+.02,C[1]],[D[0],Z+.02,D[1]]],[[0,0],[6,0],[6,1],[0,1]],.86); }
        const K=['gris','branco','azul','vermello','negro','furgon','gris']; for(let n=0;n<19;n++) for(const [v,g] of [[-8.6,Math.PI/2],[-13.4,-Math.PI/2],[-17.4,-Math.PI/2]]) if((n*7+Math.round(-v))%5) coche(15,6.6+n*1.66,v+((n*13)%5)*.06,K[(n*3+Math.round(-v))%7],{g:g+((n*11)%5-2)*.03,y:-1.9,terra:1}); } chan(14,38,43.8,16.3,21.7,'herba',{dy:-.07}); chan(14,49.4,54.1,16.3,21.7,'herba',{dy:-.07}); for(const u of [6,46]) raias(14,u);
      muro(14,6,-W,4.2,'chaflan'); fronte(14,5.98,-9,4.2,'chaflan',{a:.07,v1:-W-.02}); muro(14,13,-W,3.6,'garaxe'); chan(14,13.4,20,-12,-2.6,'herba',{dy:.03});
      /* a furgoneta: costado e fronte, coa forma do morro */
      { const u0=14.1, h=1.24, w=h*TEX.van, va=-1.2, vb=va-h*TEX.vanf, l=[1,1,1,1], q=(u,v,b)=>{ const p=P(14,u,v); return [p[0],y+b*h,p[1]]; }; tr.push({k:'van',p:[q(u0,va-.06,1),q(u0+w,va-.06,1),q(u0+w,va-.06,0),q(u0,va-.06,0)],uv:[[0,0],[1,0],[1,1],[0,1]],l});
        const K=[[1,.02,0],[.66,.03,.4],[.53,.1,.55],[.27,.25,.86],[0,.27,1]]; for(let n=0;n<4;n++){ const [t0,x0,b0]=K[n], [t1,x1,b1]=K[n+1]; tr.push({k:'vanf',p:[q(u0+w*x1,vb,b1),q(u0+w*x1,va,b1),q(u0+w*x0,va,b0),q(u0+w*x0,vb,b0)],uv:[[0,t1],[1,t1],[1,t0],[0,t0]],l}); }
        const A=P(14,u0-.1,vb+.05), B=P(14,u0-.1,va+.1), C=P(14,u0+w*.93,va+.1), D=P(14,u0+w*.93,vb+.05); quad('liso',[[D[0],y+.02,D[1]],[C[0],y+.02,C[1]],[B[0],y+.02,B[1]],[A[0],y+.02,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.36,.37,.4,1]); }
      { let u=muro(14,22,-W,H,'cristal',{plano:1}); fronte(14,21.98,-6.6,H,'rosal',{v1:-W,b:.496,t1:.8,plano:1}); u=muro(14,u,-W,H,'cristal',{plano:1}); sebe(14,[u+.6,-2.9],[62,-2.9],.5,{g:-.8}); [[42,-5,'magnolio',2.4],[46,-6.5,'cedro',3.4],[50.5,-5,'magnolio',2.2],[56,-7,'cedro',3.8]].forEach(([a,v,k,h])=>lam(14,a,v,k,h)); }
      muro(14,6,W,7.4,'verdes',{plano:1}); fronte(14,5.98,W+.02,7.4,'verdes',{plano:1}); chan(14,12.1,21.6,2.75,24,'herba',{dy:.06}); sebe(14,[13,3.1],[21.4,3.1],.42,{g:.7}); chan(14,22.2,26.2,1.7,40,'asfalto',{dy:.004}); chan(14,26.2,28,2.75,18,'laxe',{dy:.056}); raias(14,19.6); [[15.4,5.4,'magnolio',2.2],[20,7,'cedro',3],[20.4,10,'magnolio',2.4]].forEach(([a,v,k,h])=>lam(14,a,v,k,h));
      fronte(14,28,W,7,'atico'); muro(14,28.03,W,5.8,'tras',{u1:38,b:.95,dp:9}); chan(14,38,45.4,2.75,10.4,'herba',{dy:.02}); tira(14,[38,2.62],[45.4,2.62],'varanda',.5,1.24); lam(14,40.4,5,'iuca',1.8); lam(14,42.6,4,'xardin',.7); lam(14,43,8,'iuca',2); muro(14,45.4,W,H,'rosal',{u1:49.5,b:.496,plano:1});
      [[8.6,1,'azul'],[10.9,1,'negro'],[13.2,1,'gris'],[17,1,'branco'],[29.4,1,'gris'],[31.7,1,'negro'],[34.6,1,'vermello'],[40.4,1,'azul'],[42.7,1,'furgon'],[24.6,-1,'branco'],[27,-1,'vermello'],[29.3,-1,'gris'],[33.4,-1,'azul'],[40,-1,'negro'],[56,-1,'branco']].forEach(([a,s,k])=>coche(14,a,s*1.27,k,{g:s<0?Math.PI:0})); [[14,2.2],[27.2,2.2],[39,2.2],[21.4,-2.2],[36,-2.2]].forEach(([a,v])=>lam(14,a,v,'farolv'));
      fronte(14,92,-16,6.4,'xoguetes',{plano:1}); fronte(14,92,-2,5.6,'amarelo',{plano:1}); for(const [a,v] of [[70,-3],[74,3],[78,-7],[72,8]]) lam(14,a,v,'magnolio',2.8);
      /* 15 · O Rosal: á dereita os bloques, co oco da praza no medio; á esquerda o aparcadoiro e o campo */
      chan(15,1.7,42.3,-1.7,1.7,'asfalto'); chan(14,49.2,50.35,1.65,2.8,'laxe',{dy:.056}); chan(14,53.65,54.8,1.65,2.8,'laxe',{dy:.056}); canto(14,[53.65,1.65],[53.65,2.8]); canto(14,[53.65,1.65],[54.8,1.65]); canto(14,[50.35,1.65],[50.35,2.8]); canto(14,[49.2,1.65],[50.35,1.65]); canto(15,[42.35,1.65],[42.35,2.8]); canto(15,[41.2,1.65],[42.35,1.65]); chan(15,41.2,42.35,1.65,2.8,'laxe',{dy:.056}); chan(15,41.2,42.35,-2.8,-1.65,'laxe',{dy:.056}); rua(15,2.8,16.6,1); rua(15,21.4,41.2,1);  chan(15,16.5,21.5,1.68,2.52,'laxe',{dy:.007}); raias(15,3.1); raias(15,39);
      { let u=muro(15,2.5,W,H,'rosal',{plano:1,dp:4.1}); muro(15,u,W,H,'rosal',{plano:1,dp:4.1,u1:16.3,b:(16.3-u)/8.27}); u=muro(15,21.7,W,H,'rosal',{plano:1,dp:4.1}); u=muro(15,u,W,H,'rosal',{plano:1}); muro(15,u,W,H,'rosal',{plano:1,u1:41.5,b:(41.5-u)/8.27}); }
      chan(15,1.7,24,-2.05,-1.7,'asfalto'); chan(15,24,41.2,-3.9,-1.7,'asfalto'); chan(15,24,41.2,-4,-3.88,'lousas',{dy:.03,l:.9}); for(let n=12;n<25;n++){ const a=9.4+n*1.28, A=P(15,a,-1.75), B=P(15,a+.06,-1.75), C=P(15,a+1.2,-3.8), D=P(15,a+1.14,-3.8); quad('liso',[[D[0],y+.012,D[1]],[C[0],y+.012,C[1]],[B[0],y+.012,B[1]],[A[0],y+.012,A[1]]],[[0,0],[1,0],[1,1],[0,1]],.95); }
      { const K=['gris','furgon','vermello','negro','azul','branco','gris','negro','vermello']; for(let n=12;n<24;n++) if(n!==19) coche(15,9.4+n*1.28+1.22,-2.86,K[n%9],{g:2.09}); [[5.6,'azul'],[7.9,'branco'],[10.2,'gris'],[12.5,'negro'],[24.4,'vermello'],[26.7,'gris'],[29,'azul'],[31.3,'branco'],[33.6,'negro']].forEach(([a,k])=>coche(15,a,1.27,k)); } [[.6,-2.5],[1.5,-2.5],[2.4,-2.5]].forEach(([a,v])=>lam(15,a,v,'colector')); [[8.4,2.2],[24,2.2],[34,2.2]].forEach(([a,v])=>lam(15,a,v,'farolv')); lam(15,3.4,-2.08,'poste',4); lam(15,23.4,-3.4,'poste',4); [[12,-29,'magnolio'],[19,-31,'cedro'],[27,-29,'magnolio'],[36,-30,'chopo']].forEach(([a,v,k])=>lam(15,a,v,k,3));
      /* 17 · o paso entre os bloques, coa rampla do garaxe a un lado */
      chan(17,2.5,14.02,-2.72,1.1,'adoquin'); chan(17,2.5,2.8,1.1,2.7,'adoquin'); chan(17,8,14.02,1.1,2.72,'adoquin'); muro(17,W,-2.7,H,'rosal',{u1:6.6,b:.496,solo:1}); muro(17,W,2.7,H,'rosal',{u1:6.6,b:.496,solo:1}); chan(17,2.8,8,1.1,2.66,'lousas',{y,y1:YR,l:.86}); for(const v of [1.1,2.66]) parede(17,2.8,8,v,.95,.62,{y:YR});
      { const q=(v,h)=>{ const p=P(17,7.98,v); return [p[0],y+h,p[1]]; }; quad('liso',[q(1.1,.0),q(2.66,.0),q(2.66,-.95),q(1.1,-.95)],[[0,0],[1,0],[1,1],[0,1]],[.2,.2,.22,1]); } tira(17,[2.9,1.06],[8,1.06],'varanda',.44,1.05); tira(17,[8.02,1.06],[8.02,2.6],'varanda',.44,.9);
      /* 19 · a praza: a3 arquitectura e a súa escaleira, o muro branco, os xardíns coas iucas e o muro gris coa varanda */
      chan(19,-16.5,-2.7,-4.4,3,'adoquin'); chan(19,2.7,22.27,-4.4,3,'adoquin'); muro(19,-14.2,3,H,'tras',{plano:1,u1:-3.4}); let u=muro(19,-3.4,3,3.5,'a3',{plano:1}); cima(19,-3.4,u,3,3.5,2.7); const u1=muro(19,u,3,4.4,'andar',{plano:1}); cima(19,u,u1,3,4.4,1.8); lam(19,-3.9,2.3,'escada',1.45);
      muro(19,-16.5,-4.4,H,'tras',{plano:1,u1:-2.7}); { let v=muro(19,2.7,-4.4,H,'tras',{plano:1}); muro(19,v,-4.4,H,'tras',{plano:1,u1:22.5,b:(22.5-v)/11.24}); }
      parede(19,u1,22.2,3,1.05,.72); chan(19,u1,22.2,3,14,'herba',{y:y+1.03}); tira(19,[u1+.05,2.98],[22.2,2.98],'varanda',.5,1.24); { const A=P(19,22.2,3), B=P(19,22.2,14); quad('pedra',[[B[0],y+1.05,B[1]],[A[0],y+1.05,A[1]],[A[0],y,A[1]],[B[0],y,B[1]]],[[0,0],[1.6,0],[1.6,.6],[0,.6]],.8); }
      muriño(19,4.2,19.5,-1.75,.2,-.14); chan(19,4.2,19.5,-3.4,-1.89,'terra',{dy:.16,l:.62}); [[5.2,-2.3],[8.6,-2.4],[11.8,-2.3],[15,-2.4],[18.2,-2.3]].forEach(([a,v])=>lam(19,a,v,'xardin',.8)); [[6.8,-2.7],[13.4,-2.7],[17,-2.8]].forEach(([a,v],n)=>lam(19,a,v,'iuca',1.9+n*.1)); lam(19,-5.4,-2.6,'iuca',2); lam(19,-4.4,-1.8,'xardin',.8); [[3.4,-1.5],[12.4,2.6],[20.6,-1.6]].forEach(([a,v])=>lam(19,a,v,'farolv')); lam(19,9.6,-1.5,'bancomad'); [[14,6,'magnolio',2.4],[18.6,5,'magnolio',2.2]].forEach(([a,v,k,h])=>pon(19,a,v,k,{h,y:y+1}));
      /* 16 · rúa Ourense: o valo publicitario baleiro de fronte e o edificio azul ao fondo */
      chan(16,-24,90,-1.7,1.7,'asfalto'); rua(16,-24,22.3,-1); rua(16,25.7,90,-1); rua(16,2.8,8.9,1); rua(16,13.2,90,1); chan(16,8.8,13.3,1.68,2.76,'laxe',{dy:.007}); muro(16,W,W,H,'rosal',{u1:6.6,b:.496,solo:1}); raias(16,15);
      { const q=(v,h)=>{ const p=P(19,30.4,v); return [p[0],y+h,p[1]]; }, uv=[[0,0],[1,0],[1,1],[0,1]]; quad('liso',[q(-3,3.1),q(1.4,3.1),q(1.4,1.1),q(-3,1.1)],uv,[.2,.36,.3,1]); const z=(v,h)=>{ const p=P(19,30.36,v); return [p[0],y+h,p[1]]; }; quad('asfalto',[z(-2.9,3),z(1.3,3),z(1.3,1.2),z(-2.9,1.2)],[[0,0],[2,0],[2,1],[0,1]],1.5); for(const v of [-2,.4]) quad('liso',[q(v,1.1),q(v+.1,1.1),q(v+.1,0),q(v,0)],uv,[.3,.3,.3,1]); }
      for(let u=28,n=0;n<3;n++) u=muro(16,u,W+.6,H,'rosal',{plano:1}); fronte(16,27.98,W+.6,H,'rosal',{plano:1}); [[17,3.6,'magnolio',2.2],[22,4.4,'cedro',3],[25.4,3.4,'magnolio',2]].forEach(([a,v,k,h])=>lam(16,a,v,k,h)); [[-8,-5,'magnolio',2.6],[4,-9,'cedro',3.4]].forEach(([a,v,k,h])=>lam(16,a,v,k,h)); [[18.4,1.42,'coche1'],[29.5,-1.42,'coche3'],[31.8,-1.42,'coche4'],[30,1.42,'coche2']].forEach(([a,v,k])=>lam(16,a,v,k)); [[15,2.2],[27.2,-2.2]].forEach(([a,v])=>lam(16,a,v,'farolv')); fronte(16,86,-10,6,'bloquel',{plano:1}); fronte(16,86,-1.6,6,'coloni',{plano:1}); 
      const Q=(k,i,p,q,h,uv,l,dy)=>{ const A=P(i,...p), B=P(i,...q), b=y+(dy||0); quad(k,[[A[0],b+h,A[1]],[B[0],b+h,B[1]],[B[0],b,B[1]],[A[0],b,A[1]]],uv||[[0,0],[1,0],[1,1],[0,1]],l||1); }, T_=k=>TEX[k], lado=(i,u,v0,v1,h,k,l)=>Q(k||'pedra',i,[u,v0],[u,v1],h,k?null:[[0,0],[Math.abs(v1-v0)*.16,0],[Math.abs(v1-v0)*.16,h*.6],[0,h*.6]],l||.85);
      /* 20 · rúa do Rollo: estreita e costa arriba; á esquerda os muros vellos, á dereita os bloques */
      chan(20,2.7,71,2.7,60,'herba',{dy:-.2}); chan(20,2.7,40,-10.3,-1.7,'herba',{dy:-.2}); chan(20,1.6,42.4,-1.7,1.7,'asfalto'); chan(20,39.6,41.25,2.75,10,'laxe',{dy:.056}); chan(20,2.7,5.7,2.5,5.6,'laxe',{dy:.05}); chan(20,45.6,90,-1.7,1.7,'asfalto'); rua(20,2.75,41.2,1); rua(20,46.8,90,1); rua(20,48,90,-1); chan(20,41.2,42.35,1.65,2.76,'laxe',{dy:.05}); chan(20,41.2,42.35,-2.76,-1.65,'laxe',{dy:.05});
      chan(20,2.7,9.4,-9,-1.65,'laxe',{dy:.056}); canto(20,[2.72,-1.65],[2.72,-9]); canto(20,[2.72,-1.65],[9.4,-1.65]); chan(20,9.4,41.2,-2.2,-1.65,'lousas',{dy:.03,l:.9});
      raias(20,3); raias(20,14.5); raias(20,38.6); for(const u of [7.4,24]) { const a=P(20,u,-.14), b=P(20,u,.14), c=P(20,u+.7,.14), d=P(20,u+.7,-.14), e=P(20,u,-.36), f=P(20,u,.36), g=P(20,u-.7,0), z=p=>[p[0],y+.016,p[1]]; quad('liso',[z(d),z(c),z(b),z(a)],[[0,0],[1,0],[1,1],[0,1]],.95); quad('liso',[z(e),z(f),z(g),z(g)],[[0,0],[1,0],[1,1],[1,1]],.95); }
      { let u=muro(20,9.4,-2.2,2,'hedra'); lado(20,9.4,-2.2,-5,1.3); u=muro(20,u,-2.2,2.9,'vella',{plano:1}); lado(20,u,-2.2,-6.4,2.9); lado(20,u-2.9*T_('vella'),-2.2,-6.4,2.9); hip(20,u-2.9*T_('vella'),u,-6.4,-2.2,2.86,[.9,0,0,.95],.2);
        u=muro(20,u,-2.2,2,'horta'); u=muro(20,u,-2.2,2.5,'celosia',{u1:36.4,b:Math.min(1,(36.4-u)/(2.5*T_('celosia')))}); }
      [[10.9,-3.7,'magnolio',4],[14,-4,'cedro',4.4],[5.4,-10,'magnolio',3.4],[8.6,-9.4,'cedro',4.2],[3.6,-13,'magnolio',3],[24,-5.2,'arbonua',3.4],[27.6,-4.6,'magnolio',2.8],[31,-6,'arbonua',3.6]].forEach(([a,v,k,h])=>lam(20,a,v,k,h)); lam(20,5.2,-4.6,'arbore',1.9); lam(20,4.2,-7,'bancocor'); lam(20,7,-7,'bancocor'); lam(20,8.6,-2.6,'farolv');
      { const h=6.6; Q('azulf',20,[3,5.2],[5.6,2.5],h); let u=muro(20,5.6,2.5,h,'rollo1',{plano:1}); u=muro(20,u,2.5,h,'rollo2',{plano:1}); muro(20,u,2.5,h,'rollo1',{u1:39.6,a:0,b:Math.min(1,(39.6-u)/(h*T_('rollo1'))),plano:1}); lado(20,39.6,2.5,9,h,'marisl',1); let w=26.9+2.3; for(let n=0;n<4;n++) w=muro(16,w,-2.9,h,n%2?'rollo2':'rollo1',{plano:1}); }
      coche(20,20.6,-1.27,'negro',{g:Math.PI}); lam(20,11.6,2.2,'farolv'); lam(20,30,2.2,'farolv');
      /* 21 · Irmáns Maristas: casas de cantaría á esquerda, o bloque gris á dereita cos coches en batería e, ao fondo, o cruce do cedro */
      chan(21,-40,37,-1.7,1.7,'asfalto'); chan(21,37,46,-9,9,'asfalto'); chan(21,46,72,-4.7,1.7,'asfalto'); chan(21,37.4,41.6,-34,-9,'asfalto'); chan(21,8,33.4,1.7,4.1,'asfalto'); chan(21,1.65,8,1.7,4.1,'asfalto'); chan(21,2.75,33.4,-2.75,-1.65,'laxe',{dy:.056}); canto(21,[2.75,-1.65],[33.4,-1.65]); canto(21,[2.75,-1.65],[2.75,-2.75]); chan(21,2,33.4,4.1,5.2,'laxe',{dy:.056}); canto(21,[2,4.1],[33.4,4.1]); rua(21,-40,-2.8,1); rua(21,-40,-2.8,-1);
      { let u=muro(21,3,-2.7,2.5,'porche',{plano:1}); lado(21,3,-2.7,-6,2.5); hip(21,3,u,-6,-2.7,2.46,[.8,0,0,.95],.3); let w=muro(21,u,-2.7,3.9,'mel',{plano:1}); lado(21,u,-2.7,-7,3.9,null,.95); lado(21,w,-2.7,-7,3.9); hip(21,u,w,-7,-2.7,3.86,[1,0,0,1],.25);
        u=muro(21,w,-2.7,2.6,'longal',{plano:1}); hip(21,w,u,-6.4,-2.7,2.56,[.85,0,0,.95],.25); lado(21,u,-2.7,-6.4,2.6); parede(21,u,33.2,-2.7,1.5,.92); lado(21,33.2,-2.7,-9,1.5); lam(21,u+2.6,-5,'arbonua',3); }
      { const h=6.6, c=5.2; let u=muro(21,6.4,c,h,'maris',{plano:1}); u=muro(21,u,c,h,'maris',{u1:32.4,b:(32.4-u)/(h*T_('maris')),plano:1}); lado(21,6.4,c+6.4,c,h,'marisl',.95); lado(21,32.4,c,c+6.4,h,'marisl',.92); }
      { const K=['vermello','negro','branco','azul','vermello','gris','negro','branco','azul','gris']; for(let n=0;n<14;n++) if(n!==5&&n!==11) coche(21,10.4+n*1.62,2.95,K[(n*3)%10],{g:-2.05}); for(let n=0;n<15;n++) chan(21,9.5+n*1.62,9.56+n*1.62,1.9,4.05,'liso',{dy:.014,l:.95}); [[6.2,'gris'],[8.6,'negro'],[10.9,'azul'],[16.6,'gris'],[18.9,'azul'],[21.2,'branco'],[26.6,'vermello'],[28.9,'branco']].forEach(([a,k])=>coche(21,a,-1.27,k)); }
      for(let n=0;n<4;n++) lam(21,3.4+n*1.05,2.7,n?'contedor':'iglu'); for(let u=9;u<31;u+=2.4) chan(21,u,u+1,-.03,.03,'liso',{dy:.014,l:.95}); raias(21,34); lam(21,2.9,-2.2,'farolv'); lam(21,20,-2.45,'farolv');
      /* a esquina de enfronte: o bloque amarelo, e a rúa que segue */
      { const h=6.2; Q('marisl',20,[58,-3.4-6*T_('marisl')],[58,-3.4],6); Q('ocre',21,[-4.4-h*T_('ocre'),5],[-4.4,5],h); Q('ocre',20,[49,4.4],[49+h*T_('ocre'),4.4],h,[[1,0],[0,0],[0,1],[1,1]],.92); chan(21,-20,-2.75,2.75,5,'laxe',{dy:.056}); let u=muro(20,58,-3.4,6,'maris',{plano:1}); muro(20,u,-3.4,6,'maris',{plano:1}); muro(20,62,4.4,6,'bloquep',{plano:1}); fronte(20,92,-9,6,'coloni',{plano:1}); fronte(20,92,2.8,6,'bloquel',{plano:1}); lam(20,56,-3.6,'magnolio',2.6); coche(20,52,-1.27,'negro',{g:Math.PI}); coche(20,55,-1.27,'gris',{g:Math.PI}); fronte(21,-38,-9,6,'rosal',{plano:1}); fronte(21,-38,.5,6,'coloni',{plano:1}); [-9,-17,-25].forEach(u=>muro(21,u-8.3,-2.8,4,'casas',{u1:u,b:Math.min(1,8.3/(4*T_('casas')))})); }
      /* o cruce do cedro */
      { const A=P(21,48,-15.6), B=P(21,48,-15.6+5.8*T_('crema')); tr.push({k:'crema',p:[[A[0],y+5.8,A[1]],[B[0],y+5.8,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,1]}); } chan(21,45.4,66,-20,-4.6,'laxe',{dy:.056}); canto(21,[45.4,-20],[45.4,-4.6]); canto(21,[45.4,-4.6],[66,-4.6]); { const A=P(21,66,-6.4), B=P(21,66,-6.4+3.3*T_('pavil')); tr.push({k:'pavil',p:[[A[0],y+3.3,A[1]],[B[0],y+3.3,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,1]}); }
      chan(21,43.4,70,1.6,9,'herba',{dy:.05}); canto(21,[43.4,1.6],[43.4,9]); canto(21,[43.4,1.6],[70,1.6]); lam(21,46.6,4.4,'cedrog'); lam(21,44.6,2.6,'sinalr'); lam(21,45,5.6,'boxo',1); lam(21,48.4,2.4,'boxo',.9); { const A=P(21,44.6,6.4), B=P(21,60,9), h=3; for(const [a,b,c,d] of [[[56,2.9],[51.6,10],0,1],[[51.6,10],[47.4,17],0,1]]){ const A=P(21,...a), B=P(21,...b); tr.push({k:'murohedra',p:[[A[0],y+h,A[1]],[B[0],y+h,B[1]],[B[0],y,B[1]],[A[0],y,A[1]]],uv:[[c,0],[d,0],[d,1],[c,1]],l:[.95,.95,.95,1]}); } }
      chan(21,33.4,37.2,3,9,'herba',{dy:.05}); chan(21,33.4,37.4,-9,-1.65,'laxe',{dy:.056}); canto(21,[33.4,-1.65],[37.4,-1.65]); canto(21,[37.4,-9],[37.4,-1.65]); lam(21,36.6,-2.2,'farolv'); lam(21,35,-3,'poste',4); chan(21,33.4,37.4,1.65,3,'laxe',{dy:.056}); canto(21,[33.4,1.65],[37.4,1.65]); lam(21,35.4,2.3,'buzons'); lam(21,37,2.6,'iglu'); lam(21,35.6,5.2,'boxo',1.2);
      [[56,-4.1,'gris',0],[58.6,-4.1,'negro',0],[50,1.1,'azul',0],[52.4,1.1,'branco',0]].forEach(([a,v,k,g])=>coche(21,a,v,k,{g})); lam(21,42.8,-13,'farolv'); [[80,-14,'magnolio',3],[84,-4,'cedro',4],[82,6,'magnolio',3.4]].forEach(([a,v,k,h])=>lam(21,a,v,k,h)); }
  }
  /* pasamáns: dous tubos paralelos e os seus postes */
  const aceiro=(i,b)=>{ const Y=u=>alt(i,u)+VH; for(const s of [-1,1]) for(const [a,c,l] of [[-.018,.018,1],[.018,.03,.62],[-.03,-.018,.7]]){ const A=P(i,b[0]-.1,s*.055+a), B=P(i,b[1]+.1,s*.055+a), C=P(i,b[1]+.1,s*.055+c), D=P(i,b[0]-.1,s*.055+c), w=l<1?-.02:0; quad('liso',[[A[0],Y(b[0])+(a<-.02?w:0),A[1]],[B[0],Y(b[1])+(a<-.02?w:0),B[1]],[C[0],Y(b[1])+(c>.02?w:0),C[1]],[D[0],Y(b[0])+(c>.02?w:0),D[1]]],[[0,0],[1,0],[1,1],[0,1]],[.86*l,.9*l,.95*l,1]); }
    for(let u=b[0]+.1;u<b[1]+.1;u+=1.42){ const A=P(i,u,-.022), B=P(i,u,.022), y=alt(i,u); quad('liso',[[A[0],y+VH,A[1]],[B[0],y+VH,B[1]],[B[0],y-.1,B[1]],[A[0],y-.1,A[1]]],[[0,0],[1,0],[1,1],[0,1]],[.62,.67,.72,1]); } };
  RUAS[4].b.forEach(b=>aceiro(4,b));
  if(LONGA){ // dobrar a maqueta: os triángulos longos pártense para que sigan a costa
    for(const k in op){ const a=op[k], o=[], T=(p,q,r,n)=>{ const e=[[p,q,r],[q,r,p],[r,p,q]].map(([m,s])=>Math.hypot(m[0]-s[0],m[2]-s[2])), j=e.indexOf(Math.max(...e)); if(n&&e[j]>(p[0]>172?2.4:5)&&(p[2]>75||p[0]>140)){ const [m,s,u]=[[p,q,r],[q,r,p],[r,p,q]][j], c=m.map((v,i)=>(v+s[i])/2); T(m,c,u,n-1); T(c,s,u,n-1); } else for(const v of [p,q,r]){ o.push(v[0],v[1]+alza(v[0],v[2]),v[2],v[3],v[4],v[5],v[6],v[7],v[8]); } };
      for(let i=0;i<a.length;i+=27) T(a.slice(i,i+9),a.slice(i+9,i+18),a.slice(i+18,i+27),17); op[k]=o; }
    const ve=new Set(); for(const e of tr) e.p=e.p.map(v=>[v[0],v[1]+alza(v[0],v[2]),v[2]]); for(const e of pe) e.y+=alza(e.x,e.z); }
  return {op,tr,pe};
}

/* ---------- motor ---------- */
const VS=`attribute vec3 p; attribute vec2 t; attribute vec4 c; uniform vec4 cam; uniform vec4 pj; varying vec2 u; varying vec4 k; varying float w;
void main(){ vec3 d=p-cam.xyz; float s=sin(cam.w), o=cos(cam.w), X=d.x*o-d.z*s, Z=d.x*s+d.z*o; u=t; k=c; w=Z;
  gl_Position=vec4(2.*pj.x*X, Z*(1.-2.*pj.z/pj.y)+2.*pj.x*d.y/pj.y, (Z*(140.+pj.w)-280.*pj.w)/(140.-pj.w), Z); }`;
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
    fixo(op){ for(const [,b] of st) gl.deleteBuffer(b); st.length=0; for(const k in op){ const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(op[k]),gl.STATIC_DRAW); st.push([k,b,op[k].length/9]); } },
    pinta(c,ceo,chan,rec){ gl.uniform4f(U.cam,c.x,c.y,c.z,c.h); gl.uniform4f(U.pj,F,c.a,c.hor,c.preto||.12);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(.55,.78,.95,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.uniform2f(U.q,0,0); lote(ceo); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.uniform2f(U.q,.5,.55);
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
  const M=motor(Math.round(W*q),Math.round(H*q)); let mq=null, gold=null, intro=[];
  const punto=v=>{ try{ if(v===1) localStorage.setItem('corre_punto','1'); else if(v===0) localStorage.removeItem('corre_punto'); return localStorage.getItem('corre_punto')==='1'; }catch(e){ if(v!=null) gameCorre.punto=!!v; return !!gameCorre.punto; } };   // punto de control no atallo da carreira longa
  const PROBA=!!root.CORRE_PROBA, aberta=()=>{ if(PROBA) return true; try{ return localStorage.getItem('corre_longa')==='1'; }catch(e){ return false; } }; let tramo=0, abriu=0;   // a longa ábrese ao chegar a tempo na curta
  let st='carga', D=0, t=0, clock=TIME, lane=1, x=0, jy=0, jt=-1, sl=-1, hurt=-1, slow=0, balls=0, items=[], first=0, pop=[], last=performance.now(), endT=0, wall=0, step=0, tic=99, wait=null, ride=null, ct=0, feito=0, tot=1, v=0, press={};
  let onde=null, marcas=[], carta=null, segredo=0, st2=0, salto=0;   // segredo: 0 sen atopar, 1 aberto, 2 feito
  let fala=0, ft=0, fk=0, falado=0, parar=0;  // charla: 0 no, 1..3 viñeta; fk: cuánto mira la cámara al amigo; parar: pidió pararse

  const xa={}, FACH=n=>Object.keys(TEX).filter(k=>n||!NOVAS.includes(k));
  let coloca=null, monta=null;
  const L1=k=>load(DIR+k+'.webp').then(i=>{ feito++; return i; });
  if(!M) st='erro'; else {
    M.set('liso',tea(4,4,(b)=>{ b.fillStyle='#fff'; b.fillRect(0,0,4,4); }));
    M.set('tella',tea(128,128,(b)=>{ b.fillStyle='#B8593A'; b.fillRect(0,0,128,128); for(let r=0;r<4;r++) for(let c=0;c<8;c++){ b.fillStyle=['#C9694A','#BE5F40','#D17652','#B65738'][(r*3+c*5)%4]; b.beginPath(); b.roundRect?b.roundRect(c*16+1,r*32+1,14,34,6):b.rect(c*16+1,r*32+1,14,34); b.fill(); b.fillStyle='rgba(70,25,12,.35)'; b.fillRect(c*16+13,r*32,3,32); } b.fillStyle='rgba(60,20,10,.3)'; for(let r=0;r<4;r++) b.fillRect(0,r*32,128,3); }));
    M.set('asfalto',grao('#8B8D91',['rgba(255,255,255,.07)','rgba(20,25,35,.08)','rgba(200,190,170,.06)'],1500,2)); M.set('herba',grao('#79AE45',['rgba(120,175,60,.5)','rgba(80,140,45,.4)','rgba(165,200,90,.35)'],700,7));
    M.set('goma',grao('#5FA564',['rgba(120,190,110,.4)','rgba(60,120,75,.35)'],1500,1.6));
    M.set('terra',grao('#CFB289',['rgba(230,205,165,.4)','rgba(165,130,90,.25)','rgba(190,160,120,.35)'],1300,2.2)); M.set('folla',grao('#4F8A36',['rgba(110,165,60,.6)','rgba(45,95,35,.5)','rgba(140,185,80,.45)'],900,5));
    M.set('sombra',tea(64,64,(b)=>{ const r=b.createRadialGradient(32,32,4,32,32,32); r.addColorStop(0,'rgba(18,22,40,1)'); r.addColorStop(.55,'rgba(18,22,40,.75)'); r.addColorStop(1,'rgba(18,22,40,0)'); b.fillStyle=r; b.fillRect(0,0,64,64); }));
    M.set('pancarta',tea(256,256,(b)=>{ b.fillStyle='#C8242F'; b.fillRect(0,0,12,256); b.fillRect(244,0,12,256); b.fillStyle='#fff'; b.fillRect(12,8,232,108); b.fillStyle='#0B2F5C'; b.font='700 52px Oswald, Arial, sans-serif'; b.textAlign='center'; b.textBaseline='middle'; b.fillText('A QUINTA',128,54,206); b.fillStyle='#F2B544'; b.fillRect(12,92,232,28); b.fillStyle='#C8242F'; for(const X of [70,128,186]){ b.beginPath(); b.moveTo(X-13,98); b.lineTo(X+13,98); b.lineTo(X,115); b.fill(); } }));
    /* marcas de auga no chan: cada patrocinador ou colaborador, unha soa vez por carreira. A de Mensatui escintila e agocha un segredo (hai que saltarlle enriba) */
    const nome=l=>l.nome||(/([\w-]+)\.\w+$/.exec(l.src||'')||[])[1]||'', limpo=(l,w,h,m)=>tea(w,h,(b)=>{ const s=Math.min(w*m/l.width,h*m/l.height), x=(w-l.width*s)/2, y=(h-l.height*s)/2; b.drawImage(l,x,y,l.width*s,l.height*s);
      try{ const d=b.getImageData(0,0,w,h), a=d.data; for(let i=0;i<a.length;i+=4){ const n=Math.min(a[i],a[i+1],a[i+2]); if(n>200) a[i+3]*=Math.max(0,(255-n)/55); } b.putImageData(d,0,0); }catch(e){} });
    const forte=logos.find(l=>nome(l)==='mensatui')||logos[0], an=logos.filter(l=>l!==forte).sort(()=>Math.random()-.5), cantas=Math.min(an.length,MARCAS.length);
    coloca=()=>{ marcas=[];
    const cadro=(s,v,w,l)=>[[s+l/2,v-w/2],[s+l/2,v+w/2],[s-l/2,v+w/2],[s-l/2,v-w/2]].map(([d,x])=>{ const r=ruta(d); return [r.x+Math.cos(r.h)*x,r.y+.016,r.z-Math.sin(r.h)*x]; });
    for(let n=0;n<cantas;n++){ const [i,u,v]=MARCAS[Math.floor(n*MARCAS.length/cantas)], s=S(i,u); marcas.push({k:'marca'+n,s,p:cadro(s,v,.98,1.5)}); M.set('marca'+n,tea(512,256,(b,w,h)=>{ b.fillStyle='rgba(255,255,255,.82)'; b.beginPath(); b.roundRect?b.roundRect(6,6,w-12,h-12,46):b.rect(6,6,w-12,h-12); b.fill(); b.drawImage(limpo(an[n],w,h,.8),0,0); })); }
    if(forte){ marcas.push({k:'segredo',s:SEGREDO,p:cadro(SEGREDO,0,1.62,2.3),forte:1}); carta=limpo(forte,640,320,.92); M.set('segredo',tea(512,256,(b,w,h)=>{ b.fillStyle='#FFE27A'; b.beginPath(); b.roundRect?b.roundRect(2,2,w-4,h-4,52):b.rect(2,2,w-4,h-4); b.fill(); b.fillStyle='#fff'; b.beginPath(); b.roundRect?b.roundRect(14,14,w-28,h-28,42):b.rect(14,14,w-28,h-28); b.fill(); b.drawImage(limpo(forte,w,h,.8),0,0); })); }
    };
    M.set('valla',tea(512,320,(b,w,h)=>{ b.fillStyle='#8d9298'; b.fillRect(0,0,w,h); b.fillStyle='#fff'; b.fillRect(12,12,w-24,h-24); b.fillStyle='#C8242F'; b.fillRect(12,h-122,w-24,110); b.fillStyle='#0B2F5C'; b.textAlign='center'; b.textBaseline='middle'; b.font='700 78px Oswald, Arial, sans-serif'; b.fillText('Ti tamén es',w/2,62,w-60); b.fillText('de A Quinta',w/2,146,w-60); b.fillStyle='#fff'; b.font='700 66px Oswald, Arial, sans-serif'; b.fillText('#eusondeaquinta',w/2,h-66,w-44); }));
    { const ban=(k,w,h,f)=>M.set(k,tea(w,h,b=>{ b.textAlign='center'; b.textBaseline='middle'; f(b,w,h); })), F=(b,z)=>b.font=`700 ${z}px Oswald, Arial, sans-serif`;
      ban('bnobel',256,256,(b)=>{ b.fillStyle='#2b2b2b'; b.fillRect(0,0,256,256); b.fillStyle='#FFE800'; b.fillRect(8,8,240,240); b.fillStyle='#1d1d1b'; F(b,46); b.fillText('LIBRERÍA',128,68,210); F(b,92); b.fillText('Nobel',128,164,214); });
      ban('bdoce',256,256,(b)=>{ b.fillStyle='#6B4A38'; b.beginPath(); b.arc(128,128,124,0,7); b.fill(); b.fillStyle='#fff'; b.font='800 92px Barlow, Arial, sans-serif'; b.fillText('doce',128,112,210); F(b,34); b.fillText('ÓPTICOS',128,184,150); });
ban('balipa',256,256,(b)=>{ b.fillStyle='#E9EFEB'; b.fillRect(0,0,256,256); b.strokeStyle='#8D979A'; b.lineWidth=12; b.strokeRect(6,6,244,244); b.fillStyle='#2f3437'; b.font='800 92px Barlow, Arial, sans-serif'; b.fillText('Alipa',128,112,214); b.font='500 44px Barlow, Arial, sans-serif'; b.fillText('cociñas',128,182,200); });
      ban('atallo',640,512,(b,w,h)=>{ const c=b.createRadialGradient(320,328,24,320,328,182); c.addColorStop(0,'rgba(255,255,255,.95)'); c.addColorStop(.55,'rgba(255,233,140,.8)'); c.addColorStop(1,'rgba(255,196,40,.0)'); b.fillStyle=c; b.fillRect(60,128,520,h-128); b.strokeStyle='rgba(255,255,255,.75)'; b.lineWidth=7; for(let n=0;n<5;n++){ b.beginPath(); for(let a=0;a<44;a++){ const g=a/44*3.6+n*1.257, r=12+a*3.5; b.lineTo(320+Math.cos(g)*r,328+Math.sin(g)*r); } b.stroke(); }
        b.fillStyle='#0B2F5C'; b.fillRect(24,60,26,h-60); b.fillRect(w-50,60,26,h-60); b.fillStyle='#C8242F'; b.beginPath(); b.roundRect?b.roundRect(8,8,w-16,118,26):b.rect(8,8,w-16,118); b.fill(); b.strokeStyle='#FFE27A'; b.lineWidth=8; b.stroke(); b.fillStyle='#fff'; b.font='700 92px Oswald, Arial, sans-serif'; b.fillText('ATALLO!',w/2,72,w-60); });
    }
    M.set('rotulo',tea(192,260,(b,w,h)=>{ b.fillStyle='#4a4033'; b.fillRect(0,0,w,h); b.fillStyle='#F6C51B'; b.fillRect(6,6,w-12,h-12); b.fillStyle='#23576b'; b.textAlign='center'; b.beginPath(); b.arc(w/2,88,40,0,7); b.fill(); b.fillStyle='#e9b98d'; b.beginPath(); b.arc(w/2,88,24,0,7); b.fill(); b.fillStyle='#5a3a22'; b.beginPath(); b.arc(w/2,98,24,0,Math.PI); b.fill(); b.fillStyle='#2b2b2b'; b.font=`800 34px Oswald, Arial, sans-serif`; b.fillText('IDEAS',w/2,178); b.fillText('PEREGRINAS',w/2,218,w-28); }));
    M.set('luz',tea(64,128,(b,w,h)=>{ const l=b.createLinearGradient(0,0,0,h); l.addColorStop(0,'rgba(255,226,122,0)'); l.addColorStop(1,'rgba(255,226,122,.75)'); b.fillStyle=l; b.fillRect(0,0,w,h); }));
    M.set('estrela',tea(64,64,(b)=>{ b.translate(32,32); b.fillStyle='#FFF6C8'; b.beginPath(); for(let n=0;n<8;n++){ const r=n%2?6:30, a=n*Math.PI/4; b.lineTo(Math.cos(a)*r,Math.sin(a)*r); } b.fill(); }));
    gold=tea(128,128,(b)=>{ const gr=b.createRadialGradient(64,64,34,64,64,64); gr.addColorStop(0,'rgba(255,214,64,.95)'); gr.addColorStop(1,'rgba(255,214,64,0)'); b.fillStyle=gr; b.fillRect(0,0,128,128);
      const o=tea(128,128,(p)=>{ if(spr.balon) p.drawImage(spr.balon,22,22,84,84); else { p.fillStyle='#fff'; p.beginPath(); p.arc(64,64,42,0,7); p.fill(); } p.globalCompositeOperation='source-atop'; p.globalAlpha=.62; const l=p.createLinearGradient(30,24,96,104); l.addColorStop(0,'#FFE76A'); l.addColorStop(.55,'#FFC21A'); l.addColorStop(1,'#E08A00'); p.fillStyle=l; p.fillRect(0,0,128,128); }); b.drawImage(o,0,0); }); M.set('gold',gold);
    const ko=()=>{ if(st==='carga'||st==='inicio') st='erro'; };
    Promise.all([L1('inicio1'),L1('inicio2')]).then(r=>{ intro=r; if(st==='carga') st='inicio'; }).catch(ko);
    monta=n=>{ if(LONGA!==n||!mq){ carreira(n); mq=maqueta(); M.fixo(mq.op); coloca(); } const F=FACH(n).filter(k=>!xa[k]); tot+=F.length; F.forEach(k=>{ xa[k]=1; L1(k).then(i=>{ if(!M.lost()) M.set(k,i); }).catch(()=>setTimeout(()=>L1(k).then(i=>{ if(!M.lost()) M.set(k,i); }).catch(ko),1500)); }); };
    tot=2; monta(0);
  }
  const TARDE0=1.7, porta=()=>hai(9)&&(st==='chega'||st==='tarde'&&endT>TARDE0), ENTRA=3.1, fin=()=>!hai(9)?4.2:st==='chega'?5:TARDE0+5.6;   // o final na porta azul; ao chegar tarde, primeiro di onde quedaches
  const listo=()=>feito>=tot;
  const reset=()=>{ D=tramo===1?S(13,60):tramo?S(12,.2):-3; t=0; clock=tramo?Math.ceil(TIME*(TOTAL-D)/TOTAL):TIME; lane=1; x=0; jt=sl=hurt=-1; ride=null; slow=0; balls=0; items=route(); first=0; pop=[]; tic=99; fala=parar=fk=segredo=salto=0; falado=tramo?1:0; v=V0*.4; st='corre'; SND.whistle(1); };
  const secs=()=>Math.max(1,Math.round(t));
  const finish=ok=>{ if(st!=='corre') return; st=ok?'chega':'tarde'; endT=0; wall=clock; onde=SITIOS.filter(q=>D>=q[0]).pop()||SITIOS[0]; if(ok){ if(LONGA) punto(0); if(!LONGA&&!aberta()) abriu=1; if(!LONGA) try{ localStorage.setItem('corre_longa','1'); }catch(e){} SND.goal(true); } else { SND.whistle(1); setTimeout(()=>SND.fail(),350); } };

  /* ---------- mandos: catro botóns sempre á vista; tamén vale deslizar o dedo ou as frechas ---------- */
  const br=W*.088, BT=[{a:'left',x:W*.115,y:H-W*.125},{a:'right',x:W*.325,y:H-W*.125},{a:'up',x:W*.88,y:H-W*.325},{a:'down',x:W*.88,y:H-W*.125}], PB={x:W*.605,y:H-W*.115,w:W*.33,h:W*.15};
  const perto=()=>st==='corre'&&!falado&&!fala&&!parar&&D>AMIGO-10&&D<AMIGO-.3;
  const segue=()=>{ if(!fala||ft<.35) return; if(fala<3){ fala++; ft=0; SND.touch(fala*3); if(fala===3){ clock+=5; SND.goal(false); } } else { fala=0; falado=1; v=V0*.5; SND.whistle(1); } };
  /* no inicio: un botón por carreira (a longa, pechada ata chegar a tempo na curta) */
  const NIV=()=>[{n:0,t:'Carreira curta',s:'Nivel 1'},{n:1,t:'Carreira longa',s:aberta()?'Nivel 2':'Chega a tempo na curta para abrila',pecha:!aberta()},...(aberta()&&punto()?[{n:1,tr:2,t:'Seguir desde o atallo',s:'O teu punto de control na longa'}]:[]),...(PROBA?[{n:1,tr:1,t:'Só o tramo novo',s:'Do Pazo do Pilar a a3'}]:[])].map((b,i,L)=>({...b,x:W/2,y:H-W*(.115+.185*(L.length-1-i)),w:W*.78,h:W*.155}));
  let quere=null, non=0; const elixe=b=>{ if(b.pecha){ non=1; SND.fail(); return; } quere=b; tramo=b.tr||0; monta(b.n); SND.kick(.3); }, arrinca=()=>{ quere=null; if(tramo) reset(); else { st='conto'; ct=0; } };
  const act=a=>{ if(st==='inicio'){ if(!quere&&listo()) elixe(NIV()[0]); return; } if(st==='conto'){ if(ct>.4) reset(); return; } if((st==='chega'||st==='tarde')&&endT>1.6){ if(!hai(9)) endT=fin(); else if(st==='tarde'&&endT<TARDE0+2.2) endT=TARDE0+2.2; else endT=Math.max(endT,fin()); return; } if(st!=='corre') return; if(fala){ segue(); return; } if(segredo===1){ if(st2>.6){ segredo=2; v=V0*.6; SND.whistle(1); } return; } if(a==='parar'){ if(perto()) parar=1; return; }
    const V=(a==='left'||a==='right')&&lane!==1&&VARAS.find(v=>D>v[0]-.25&&D<v[1]); if(V&&jy<.24&&a===(lane?'left':'right')) return;
    if(ride){ if(a==='down'||a==='up') return; ride=null; jt=JUMP*.5; }
    if(a==='left'&&lane>0){ lane--; SND.dodge(step++); } else if(a==='right'&&lane<2){ lane++; SND.dodge(step++); }
    else if(a==='up'){ if(jt<0){ jt=0; sl=-1; SND.kick(.35); } else wait=[a,t]; } else if(a==='down'){ if(jt>=0) jt=Math.max(jt,JUMP*.72); if(sl<0){ sl=0; SND.shot(.3); } else wait=[a,t]; } };
  const pts=new Map(), o={signal:ac.signal};
  cv.addEventListener('pointerdown',e=>{ const r=cv.getBoundingClientRect(), k=W0/r.width, X=(e.clientX-r.left)*k-ox, Y=(e.clientY-r.top)*k; if(st==='inicio'){ if(quere||!listo()) return; const b=NIV().find(b=>Math.abs(X-b.x)<b.w/2&&Math.abs(Y-b.y)<b.h/2+3); if(b) elixe(b); return; } if(st!=='corre'||fala||segredo===1){ act('up'); return; }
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
    if(segredo===1){ st2+=dt; return; }
    t+=dt; clock-=dt; slow=Math.max(0,slow-dt*.5); let obx=(V0+(V1-V0)*D/TOTAL)*(1-slow); if(parar) obx=Math.min(obx,Math.max(.7,(AMIGO-D)*2.2));
    v+=(obx-v)*Math.min(1,dt*(obx<v?9:3.2)); const D0=D; D+=v*dt; if(SALTO&&D0<SALTO&&D>=SALTO){ punto(1); SND.goal(false); }
    x+=((lane-1)*LANE-x)*Math.min(1,dt*13);
    if(!falado&&D>=AMIGO-.06&&(parar||lane===2)&&jt<0&&sl<0){ parar=0; fala=1; ft=0; v=0; SND.touch(2); return; } if(!falado&&D>AMIGO+.5) falado=1;
    if(jt>=0){ jt+=dt; const u=jt/JUMP; jy=u>=1?0:4*JH*u*(1-u); if(u>=1) jt=-1; if(!segredo&&jy>.05&&Math.abs(D-SEGREDO)<1.15) salto=1; } else jy=0;
    if(salto&&jt<0){ salto=0; segredo=1; st2=0; balls+=10; v=0; SND.goal(true); return; }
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
    let sD=porta()?TOTAL-1.1*ease(st==='tarde'?1:Math.min(1,endT/1.3)):D; const X=x*.55, a=pto(sD-ZR,X), b=pto(sD+.9,X); let y=0; for(let j=0;j<6;j++) y+=ruta(sD-1.7+j*.62).y/6;
    const sl=ruta(sD+3).y-ruta(sD-.4).y; let c={x:a[0],y:y+CAM,z:a[2],h:Math.atan2(b[0]-a[0],b[2]-a[2]),hor:HOR+Math.max(-1.2,sl)*.07,a:A};
    for(const [a0,b0,w] of MIRA) if(D>a0&&D<b0) c.h+=w*Math.pow(Math.sin((D-a0)/(b0-a0)*Math.PI),2);
    if(fk>0){ const k=ease(fk), p=P(1,32.6,3.15), m=P(1,28.2,3.35); c={x:mix(c.x,p[0],k),z:mix(c.z,p[1],k),y:mix(c.y,alt(1,28)+1.4,k), preto:mix(.12,1.36,k*k),h:giro(c.h,Math.atan2(m[0]-p[0],m[1]-p[1]),k),hor:mix(c.hor,A*.47,k),a:A}; }
    if(porta()){ const k=ease(st==='tarde'?1:Math.min(1,endT/1.3)), p=P(9,32,-1.2), m=P(9,32.95,-4.4); c={...c,x:mix(c.x,p[0],k),z:mix(c.z,p[1],k),y:mix(c.y,alt(9,33)+.95,k),h:giro(c.h,Math.atan2(m[0]-p[0],m[1]-p[1]),k),hor:mix(c.hor,A*.42,k)}; }
    return c; }
  const proj=(X,Y,Z)=>{ const dx=X-C.x, dz=Z-C.z, s=Math.sin(C.h), o=Math.cos(C.h), a=dx*o-dz*s, w=dx*s+dz*o; return {x:(.5+F*a/w)*W,y:(C.hor-F*(Y-C.y)/w)*W,w,e:F/w*W}; };
  const HOJA=HOJAS;
  function recorte(L,k,X,Y,Z,w,h,o){ o=o||{}; const dx=X-C.x, dz=Z-C.z, s=Math.sin(C.h), c=Math.cos(C.h), D3=dx*s+dz*c; if(D3<.2||D3>70||Math.abs(dx*c-dz*s)>D3*.62+w+.5) return;
    let uv=[[0,0],[1,0],[1,1],[0,1]], tx=k; const r=o.r||REC[k]; if(r){ tx=r[0]; const m=o.hoja||HOJA[tx]; const a=r[1]/m[0],b=r[2]/m[1],e=(r[1]+r[3])/m[0],f=(r[2]+r[4])/m[1]; uv=[[a,b],[e,b],[e,f],[a,f]]; }
    const ro=o.rot||0, cr=Math.cos(ro), sr=Math.sin(ro), q=(a,b)=>{ const A2=a*cr+b*sr, B2=-a*sr+b*cr; return [X+c*A2,Y+B2,Z-s*A2]; }; const l=o.al==null?1:o.al, z=D3+(o.z||0);
    L.push({k:tx,p:[q(-w/2,h),q(w/2,h),q(w/2,0),q(-w/2,0)],uv,l:[1,1,1,l],z}); }
  const sombra=(L,X,Y,Z,r,al)=>{ if(Math.hypot(X-C.x,Z-C.z)>34) return; L.push({k:'sombra',p:[[X-r,Y+.012,Z+r],[X+r,Y+.012,Z+r],[X+r,Y+.012,Z-r],[X-r,Y+.012,Z-r]],uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,al]}); };
  const enEsc=s=>{ const r=ruta(s); return !r.arco&&RUAS[r.i].b.some(b=>b[3]&&r.u>b[0]-.1&&r.u<b[1]+.1); };
  const xaco=()=>{ const p=P(9,33.4,-3.75); return [p[0],alt(9,33),.84,p[1]]; };
  const PDONOS=[[57,-1.86,.84],[57.35,-2.2,.79]];
  const dono=(n,now)=>{ const [u,v,h]=PDONOS[n], p=P(11,u,v), d=S(11,u)-D; return {p,y:alt(11,u)+alza(p[0],p[1])+.055+(d>4?Math.abs(Math.sin(now/170+n*1.3))*.025:0),h,d,k:'dono'+'ab'[n]+(d>7?(Math.floor(now/700+n)%2):d>4?1-n%2:2)}; };
  function esceario(now){
    LADO=SALTO?+(D>=SALTO):-1; C=cam(); const ceo=[], chan=[], L=[], s=Math.sin(C.h), c=Math.cos(C.h);
    for(let n=0;n<24;n++){ const a0=n/24*Math.PI*2, a1=(n+1)/24*Math.PI*2, q=(a,y)=>[C.x+Math.sin(a)*60,C.y+y,C.z+Math.cos(a)*60], u=a=>a/Math.PI; ceo.push({k:'ceo',p:[q(a0,66),q(a1,66),q(a1,-9),q(a0,-9)],uv:[[u(a0),0],[u(a1),0],[u(a1),1],[u(a0),1]],l:[1,1,1,1]}); }
    /* carrís: raias case transparentes, coma unha marca de auga no chan */
    if(st==='corre'&&fk<.5) for(let a=Math.floor((D-1.2)/1.5)*1.5;a<D+11;a+=1.5){ if(enEsc(a)||enEsc(a+.6)) continue; const f=Math.min(1,(D+11-a)/6)*.2*(1-fk*2); if(f<=0) continue;
      for(const X of [-1.5,-.5,.5,1.5]){ const m=[[a+.6,X*LANE-.011],[a+.6,X*LANE+.011],[a,X*LANE+.011],[a,X*LANE-.011]].map(([d,v])=>{ const p=pto(d,v); p[1]+=.014; return p; }); chan.push({k:'liso',p:m,uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,f]}); } }
    for(const m of marcas){ const d=m.s-D; if(d<-2||d>19||fk>.4) continue; const f=Math.min(1,(19-d)/5); if(!m.forte){ chan.push({k:m.k,p:m.p,uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,.72*f]}); continue; }
      if(segredo===2){ chan.push({k:m.k,p:m.p,uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,.5*f]}); continue; } const b=.5+.5*Math.sin(now/170), r=ruta(m.s), c0=Math.cos(r.h), s0=Math.sin(r.h); chan.push({k:m.k,p:m.p,uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,(.72+.28*b)*f]});
      for(const [a,e] of [[0,1],[3,2],[0,3],[1,2]]){ const A=m.p[a], B=m.p[e], h=.22+.2*b; L.push({k:'luz',p:[[A[0],A[1]+h,A[2]],[B[0],B[1]+h,B[2]],B,A],uv:[[0,0],[1,0],[1,1],[0,1]],l:[1,1,1,f],z:d+1.4+(a===3?-1.1:a===0&&e===1?1.1:0)}); }
      for(let n=0;n<7;n++){ const u=(now/900+n*.37)%1, x=((n*.618)%1-.5)*1.5, q=((n*.377)%1-.5)*2; recorte(L,'estrela',r.x+c0*x+s0*q,r.y+.1+u*.7,r.z-s0*x+c0*q,.16*Math.sin(u*Math.PI),.16*Math.sin(u*Math.PI),{al:f*Math.sin(u*Math.PI)}); } }
    for(const e of mq.tr){ if(e.ata&&D>=e.ata) continue; const X=(e.p[0][0]+e.p[1][0])/2-C.x, Z=(e.p[0][2]+e.p[1][2])/2-C.z, w=X*s+Z*c; if(w<-6||w>80) continue; if(!e.r) e.r=Math.hypot(e.p[1][0]-e.p[0][0],e.p[1][2]-e.p[0][2])/2; if(w<-e.r) continue; L.push({k:e.k,p:e.p,uv:e.uv,l:e.l,z:w}); }
    for(const e of mq.pe){ const r=REC[e.k], h=e.h, w=e.w||h*(r?r[3]/r[4]:TEX[e.k]); sombra(chan,e.x,e.y,e.z,Math.min(1.6,w*(h>1.5?.42:.55)),.3); recorte(L,e.k,e.x,e.y-.01,e.z,w,h); }
    /* os donos do Pony Express, saudando na porta */
    if(LONGA&&st==='corre'&&D>S(11,30)&&D<S(11,59)) for(const n of [0,1]){ const o=dono(n,now), r=REC[o.k], e=o.h/500; sombra(chan,o.p[0],alt(11,55)+alza(o.p[0],o.p[1])+.056,o.p[1],.2,.34); recorte(L,o.k,o.p[0],o.y,o.p[1],r[3]*e,r[4]*e); }
    /* o amigo da porta de Ideas Peregrinas */
    if(st==='corre'&&D>AMIGO-24&&D<AMIGO+10){ const e=ease(fk), p=P(1,28.5+.7*e,1.02+.98*e), k=fala===3||falado&&fk>0?'peregrino2':fala?'peregrino1':'peregrino0', r=REC[k], h=k==='peregrino0'?.8:.74, y=alt(1,28); sombra(chan,p[0],y,p[1],.2,.34); recorte(L,k,p[0],y+(k==='peregrino0'?Math.abs(Math.sin(now/170))*.03:0),p[1],h*r[3]/r[4],h); }
    if(fk<.3) for(let i=first;i<items.length;i++){ const m=items[i]; if(m.d>D+16) break; if(m.done||m.d<D-1.2) continue; const p=pto(m.d,(m.l-1)*LANE), al=Math.min(1,(D+16-m.d)/2);
      if(m.k==='balon'){ if(m.y<.3) sombra(chan,...p,.08,.25*al); recorte(L,'gold',p[0],p[1]+m.y-.05+Math.sin(now/220+m.d)*.012,p[2],.26,.26,{al}); }
      else if(m.k==='pancarta'){ sombra(chan,...p,.2,.2*al); recorte(L,'pancarta',p[0],p[1],p[2],.4,.68,{al}); }
      else { const r=REC[m.k], w=ANCHO[m.k]; sombra(chan,...p,w*.62,.34*al); recorte(L,m.k,p[0],p[1]-.012,p[2],w,w*r[4]/r[3],{al}); } }
    if(hai(9)&&(D>TOTAL-26||porta())){ const a=xaco(), q=st==='chega'?endT-1.1:endT-TARDE0-.35, k=st==='tarde'?(q>1.85?'xaco3':'xaco2'):q>1.5&&st==='chega'?'xaco1':'xaco0', r=REC[k], h=a[2]*r[4]/612; sombra(chan,a[0],a[1],a[3],.2,.34); recorte(L,k,a[0],a[1]-.01,a[3],h*r[3]/r[4],h); }
    if(st==='corre'||st==='chega'||st==='tarde'){ const tl=st==='tarde'&&porta(); let p=tl?(b=>[b[0],alt(9,33),b[1]])(P(9,32.5,-2.95)):pto(D,x), al=1; if(fk>0){ const e=ease(fk), a=P(1,29.7,3.3); p=[mix(p[0],a[0],e),p[1],mix(p[2],a[1],e)]; } if(st==='chega'&&hai(9)){ const k=ease(Math.min(1,endT/1.25)), e=Math.max(0,Math.min(1,(endT-ENTRA)/1.1)), a=P(9,32.5,-2.95), b=P(9,32.8,-4.36); p=[mix(mix(p[0],a[0],k),b[0],e),p[1],mix(mix(p[2],a[1],k),b[1],e)]; al=1-Math.max(0,(e-.8)/.2); }
      const quieto=fala>0||tl||st==='chega'&&(endT>1.2&&endT<ENTRA||endT>ENTRA+1.1), D2=st==='chega'?D+endT*3:D, f=quieto?6:hurt>=0&&hurt<.6?5:ride?4:jt>=0?3:sl>=0?4:[0,1,2,1][(Math.floor(D2*2.4)%4+4)%4], h=.6, w=h*SW/SH, bob=f<3?Math.abs(Math.sin(D2*2.4*Math.PI/2))*.02:0, lift=jy+(enEsc(D)&&jt<0&&!ride?Math.abs(Math.sin(D/PASO*Math.PI))*.05:bob);
      sombra(chan,p[0],p[1],p[2],.2*(1-lift*.6),.5*(1-lift)*al); if(hurt>=.6&&Math.floor(hurt*12)%2) al*=.45; const rot=Math.max(-.16,Math.min(.16,((lane-1)*LANE-x)*.7));
      recorte(L,'corredor',p[0],p[1]+lift-.02,p[2],w,h,{r:['corredor',f*SW,0,SW,SH],hoja:[SW*7,SH],rot,al,z:-.02}); }
    L.sort((a,b)=>b.z-a.z); M.pinta(C,ceo,chan,L); g.drawImage(M.cv,0,0,W,H); LADO=-1;
    if(SALTO&&st==='corre'){ const q=D-SALTO, f=q<0?Math.max(0,1+q/1.6):Math.max(0,1-q/3); if(f>0){ g.fillStyle=`rgba(255,250,225,${f*f*(3-2*f)})`; g.fillRect(0,0,W,H); } }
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
    let n=SITIOS.length-1; while(n>0&&D<SITIOS[n][0]) n--; const s=Math.max(0,D)-SITIOS[n][0]; if(st==='corre'&&!fala&&s<6.5&&(n!==2||D<AMIGO-8)){ g.globalAlpha=Math.max(0,Math.min(1,s/.8+.1,(6.5-s)/1.5)); txt(SITIOS[n][1],W/2,y+W*.075,W*.062,'#fff',W*.9); g.globalAlpha=1; } }
  function mandos(dt){ for(const b of BT){ const on=press[b.a]>0; if(on) press[b.a]-=dt; const r=br*(on?.93:1); g.beginPath(); g.arc(b.x,b.y,r,0,7); g.fillStyle=on?'rgba(242,181,68,.95)':'rgba(11,47,92,.5)'; g.fill(); g.strokeStyle='rgba(255,255,255,.9)'; g.lineWidth=2.5; g.stroke();
      g.save(); g.translate(b.x,b.y); g.rotate({up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2}[b.a]); g.fillStyle=on?'#0B2F5C':'#fff'; g.beginPath(); g.moveTo(0,-r*.5); g.lineTo(r*.52,r*.34); g.lineTo(-r*.52,r*.34); g.closePath(); g.lineJoin='round'; g.lineWidth=r*.14; g.strokeStyle=g.fillStyle; g.fill(); g.stroke(); g.restore(); } }
  const capa=(im,z,dx,dy)=>{ if(!im) return; const k=Math.max(W/im.width,H/im.height)*z, w=im.width*k, h=im.height*k; g.drawImage(im,(W-w)/2+(dx||0),(H-h)*.97+(dy||0),w,h); };
  const FALA=[['Ei, para un momento!'],['Onde vas con tanta présa?'],['Chegas tarde ao adestramento?','Toma auga e colle forzas!']];

  function paint(now,dt){
    g.setTransform(dpr,0,0,dpr,0,0); if(ox>0){ g.fillStyle='#8CC8F2'; g.fillRect(0,0,W0,H); }
    g.save(); g.translate(ox,0); g.beginPath(); g.rect(0,0,W,H); g.clip();
    if(st==='carga'||st==='erro'){ g.fillStyle='#2F9BEA'; g.fillRect(0,0,W,H); txt(st==='erro'?'Non se puido cargar. Pecha e proba outra vez.':'Cargando…',W/2,H/2,W*.06,'#fff',W*.92); }
    else if(st==='inicio'){ capa(intro[0],1.02+Math.sin(now/2600)*.012); txt('Corre,',W/2,W*.15,W*.17,'#FFE27A'); txt('que empeza!',W/2,W*.31,W*.15,'#fff',W*.92);
      if(quere&&listo()) arrinca(); else if(listo()&&!quere){ non=Math.max(0,non-dt); for(const b of NIV()){ const d=b.pecha&&non>.5?Math.sin(now/18)*W*.012:0; pill(b.x-b.w/2+d,b.y-b.h/2,b.w,b.h,b.pecha?'rgba(214,222,232,.95)':b.tr?'#fff':'#F2B544'); g.strokeStyle='#0B2F5C'; g.lineWidth=3; g.stroke(); g.textAlign='center'; g.textBaseline='middle'; g.fillStyle=b.pecha?'#56657a':'#0B2F5C'; g.font=`700 ${W*.066}px ${Fo}`; g.fillText(b.t,b.x+d,b.y-b.h*.16,b.w*.8); g.font=`600 ${W*.036}px ${Fo}`; g.fillText(b.s,b.x+d,b.y+b.h*.27,b.w*.84);
        if(b.pecha){ const x0=b.x-b.w*.42+d, z=W*.03; g.fillRect(x0-z*.6,b.y-z*.2,z*1.4,z*1.1); g.lineWidth=z*.24; g.strokeStyle='#56657a'; g.beginPath(); g.arc(x0+z*.1,b.y-z*.25,z*.42,Math.PI,0); g.stroke(); } } } else { pill(W*.2,H-W*.13,W*.6,W*.05,'rgba(255,255,255,.7)'); pill(W*.2,H-W*.13,Math.max(W*.05,W*.6*feito/tot),W*.05,'#F2B544'); } }
    else if(st==='conto'){ const B=1.5, s=ct>=B, k=s?Math.max(0,1-(ct-B)/.35):0; if(!s){ capa(intro[0],1.03+ct*.03); if(ct>.25) globo(['Ha, ha, ha!'],W*.27,H*.5,W*.2,H*.63,W*.05); if(ct>.75) globo(['Outra, outra!'],W*.74,H*.44,W*.7,H*.6,W*.05); }
      else { capa(intro[1],1.06,Math.sin(ct*70)*k*W*.02,Math.cos(ct*61)*k*W*.015); const z=1+k*.7; g.save(); g.translate(W/2,W*.27); g.scale(z,z); g.rotate(-.035); caixa(-W*.46,-W*.17,W*.92,W*.34,W*.05,'#E23D4B'); g.strokeStyle='#fff'; g.lineWidth=5; g.stroke(); txt('CHEGAS TARDE',0,-W*.068,W*.135,'#fff',W*.84); txt('AO ADESTRAMENTO!',0,W*.075,W*.115,'#FFE27A',W*.84); g.restore(); }
      if(ct>3.7){ g.fillStyle=`rgba(255,255,255,${Math.min(1,(ct-3.7)/.3)})`; g.fillRect(0,0,W,H); } }
    else {
      esceario(now);
      for(const p of pop){ const u=p.t/.35, c=pto(D,p.x), a0=proj(c[0],c[1]+p.y,c[2]); g.strokeStyle=`rgba(255,226,122,${1-u})`; g.lineWidth=3; for(let i=0;i<8;i++){ const a=i*Math.PI/4, r0=W*(.02+.05*u), r1=r0+W*.025*(1-u); g.beginPath(); g.moveTo(a0.x+Math.cos(a)*r0,a0.y+Math.sin(a)*r0); g.lineTo(a0.x+Math.cos(a)*r1,a0.y+Math.sin(a)*r1); g.stroke(); } }
      if(hurt>=0&&hurt<.18){ g.fillStyle=`rgba(226,61,75,${.35*(1-hurt/.18)})`; g.fillRect(0,0,W,H); }
      if(st==='corre'&&t<.35&&!fala){ g.fillStyle=`rgba(255,255,255,${1-t/.35})`; g.fillRect(0,0,W,H); }
      const am=P(1,28.5+.7*ease(fk),1.02+.98*ease(fk)), ay=alt(1,28);
      if(perto()||(parar&&!fala)){ const p=proj(am[0],ay+.84,am[1]); if(p.w>.6) globo(FALA[0],p.x-W*.06,Math.max(W*.27,p.y-W*.24),p.x,Math.max(W*.4,p.y),W*.05); if(!parar) boton('Parar',PB.x,PB.y,PB.w*(1+Math.sin(now/160)*.04),PB.h); }
      if(fala&&fk>.7){ const p=proj(am[0],ay+.76,am[1]); const n=fala>1?2:1; globo(FALA[n],W/2,Math.min(p.y-W*.24,W*(.53-.05*FALA[n].length)),p.x,p.y,W*.052); if(fala===3) txt('+5 segundos',W/2,H*.66,W*.12*(1+Math.max(0,.3-ft)),'#FFE27A'); boton(fala===1?'Falar':fala===2?'Beber auga':'Seguir correndo',W/2,H-W*.13,W*.62,W*.16); }
      if(LONGA&&st==='corre'&&D>S(11,49.8)&&D<S(11,55.4)){ const o=dono(0,now), p=proj(o.p[0],o.y+o.h,o.p[1]); if(p.w>1) globo(['Corre, que non chegas!'],p.x+W*.12,Math.max(W*.29,p.y-W*.2),p.x,p.y-W*.01,W*.046); }
      if(fala||!porta()) hud(); if(st==='corre'&&!fala&&segredo!==1) mandos(dt);
      if(segredo===1){ const k=Math.min(1,st2/.25), z=k*(1+.12*Math.sin(Math.min(1,st2/.45)*Math.PI)); g.fillStyle=`rgba(11,47,92,${.55*k})`; g.fillRect(0,0,W,H); g.save(); g.translate(W/2,H*.44); g.scale(z,z); caixa(-W*.43,-W*.4,W*.86,W*.8,W*.06,'#fff'); g.strokeStyle='#F2B544'; g.lineWidth=5; g.stroke(); if(carta) g.drawImage(carta,-W*.33,-W*.33,W*.66,W*.33); g.restore();
        if(st2>.25){ txt('Atopaches un segredo!',W/2,H*.44+W*.07,W*.078,'#FFE27A',W*.78); txt('+10 balóns',W/2,H*.44+W*.2,W*.11,'#fff',W*.78); g.font=`600 ${W*.043}px ${Fo}`; g.fillStyle='#0B2F5C'; g.textAlign='center'; g.fillText('Aquí haberá un xogo de Mensatui',W/2,H*.44+W*.33,W*.78); } if(st2>.6) boton('Seguir correndo',W/2,H-W*.13,W*.62,W*.16); }
      if(st==='chega'){ hud(); for(let i=0;i<46;i++){ const a=i*2.4, u=endT*.5; g.fillStyle=['#F2B544','#E23D4B','#2F7FD6','#1BA672','#fff'][i%5]; g.save(); g.translate(W*((i*.618)%1)+Math.sin(a+endT*4)*W*.03,H*(((i*i*.377+i*.13)%1)*1.1+u-.5)); g.rotate(a+endT*6); g.fillRect(-W*.012,-W*.006,W*.024,W*.012); g.restore(); }
        if(!hai(9)){ g.fillStyle=`rgba(11,47,92,${Math.min(.45,endT)})`; g.fillRect(0,0,W,H); txt('Ata aquí o tramo novo',W/2,H*.36,W*.11,'#FFE27A',W*.92); txt('Continuará…',W/2,H*.36+W*.13,W*.08,'#fff',W*.92); } else txt('Chegaches!',W/2,W*.3,W*.15,'#FFE27A',W*.92); if(abriu) txt('Abriches a carreira longa!',W/2,W*.44,W*.07,'#fff',W*.9); txt(`Sóbranche ${Math.floor(wall)} segundos`,W/2,H-W*.18,W*.075,'#fff',W*.9); }
      if(st==='tarde'){ if(!porta()){ g.fillStyle=`rgba(11,47,92,${Math.min(.5,endT)})`; g.fillRect(0,0,W,H); txt('Empezou sen ti',W/2,H*.36,W*.13,'#fff',W*.92); txt(`Quedaches en: ${onde[1].split('!')[0]}`,W/2,H*.36+W*.13,W*.062,'#FFE27A',W*.92); if(LONGA&&punto()) txt('Podes seguir desde o atallo',W/2,H*.36+W*.24,W*.062,'#fff',W*.92); }
        const f=hai(9)?1-Math.abs(endT-TARDE0)/.3:0; if(f>0){ g.fillStyle=`rgba(11,47,92,${f})`; g.fillRect(0,0,W,H); } }
      if(porta()){ const q=st==='chega'?endT-1.1:endT-TARDE0-.35; if(q>0){ const a=xaco(), p=proj(a[0],a[1]+a[2]*.97,a[3]), z=W*.058*Math.min(1,.6+q*2); globo(st==='chega'?['Benvido ao adestramento!']:q<1.85?['Chega vostede tarde.']:['Non sabe a que hora','é o adestramento?'],W*.5,p.y-W*.27,p.x,p.y-W*.01,z); } }
    }
    g.restore();
  }
  const close=()=>{ ac.abort(); if(M) M.end(); };
  function frame(now){
    if(!document.body.contains(cv)) return close();
    const dt=Math.min(.05,(now-last)/1000); last=now; if(st==='corre') update(dt); else if(st==='chega'||st==='tarde') endT+=dt; else if(st==='conto'){ const a=ct; ct+=dt; if(a<1.5&&ct>=1.5){ SND.whistle(1); if(navigator.vibrate) try{ navigator.vibrate(120); }catch(e){} } if(ct>4) reset(); }
    pop=pop.filter(p=>(p.t+=dt)<.35); paint(now,dt);
    if(endT>fin()){ const s=balls+(st==='chega'?20+2*Math.floor(wall):0); close(); return end(s,secs()); }
    requestAnimationFrame(frame);
  }
  gameCorre.test={get s(){ return {st,D,t,clock,lane,x,jy,segredo,balls,hurt,items,first,fala,falado,listo:listo()}; },act,monta:n=>monta(n),set tramo(v){ tramo=v; },jump:d=>{ D=d; first=0; },reset,set:o=>{ if(o.clock!=null) clock=o.clock; if(o.falado!=null) falado=o.falado; }};
  requestAnimationFrame(frame);
}
gameCorre._={P,alza,route,ruta,S,BAIXO,carreira,get SEGREDO(){ return SEGREDO; },get MARCAS(){ return MARCAS; },get TOTAL(){ return TOTAL; },get TIME(){ return TIME; },get AMIGO(){ return AMIGO; },get VARAS(){ return VARAS; },get RUAS(){ return RUAS; },get LIBRE(){ return LIBRE; },get SITIOS(){ return SITIOS; }};
if(typeof module!=='undefined'&&module.exports) module.exports=gameCorre; else root.gameCorre=gameCorre;
})(typeof window!=='undefined'?window:globalThis);
