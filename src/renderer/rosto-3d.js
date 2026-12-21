(function(){
if(typeof THREE==='undefined' || !THREE.GLTFLoader || !THREE.OrbitControls){ console.warn('three.js indisponível: o rosto fica desativado e o orb segue normal.'); return; }
// Modelo 3D e textura da pele: arquivos normais na pasta assets\rosto (servidos pelo app como app://jarvis/assets/...).
const ROSTO_GLB_URL = 'app://jarvis/assets/rosto/rosto.glb';
const ROSTO_PELE_URL = 'app://jarvis/assets/rosto/pele.jpg';

// ===== integração orb <-> rosto =====
let rostoPronto=false, rostoVisivel=false, trans=null, estado='orb', aguardaOrb=false;
let modoDesejado='repouso';   // o orb do avatar diz se quer 'normal' (rosto) ou 'repouso' (bola)
const LEVE = !new URLSearchParams(location.search).has('completo');   // modo leve; abra com ?completo para o visual completo
const palco=document.getElementById('palco'), cena=document.getElementById('cena');
const P0=0.65, DUR_IN=2.6, DUR_OUT=2.2;   // rosto nasce já ~65% desfragmentado e se forma em 2,6 s; desmonta em 2,2 s

const canvas = document.getElementById('cena');
const renderer = new THREE.WebGLRenderer({canvas, antialias:!LEVE, alpha:true, powerPreference:LEVE?'low-power':'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, LEVE?1:1.5));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
const hues = [0,-25,60]; let fundoAtual = 0;
renderer.setClearColor(0x000000,0);

// iluminação de ambiente simples (sem arquivo externo)
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50,32,16),
  new THREE.MeshBasicMaterial({color:0x1f5aa0, side:THREE.BackSide})));
[[10,12,10,0xffffff,30],[-14,6,-6,0x88aaff,18],[0,-8,12,0xffccaa,12]].forEach(([x,y,z,c,s])=>{
  const m = new THREE.Mesh(new THREE.BoxGeometry(s/3,s/3,1), new THREE.MeshBasicMaterial({color:c}));
  m.position.set(x,y,z); m.lookAt(0,0,0); envScene.add(m);
});
scene.environment = pmrem.fromScene(envScene,0.04).texture;

const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1000);
const controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotate = false;   // rotação só manual
controls.enablePan = false;    // mantém o modelo sempre centralizado

const luz = new THREE.DirectionalLight(0xbfe0ff, 0.7);
luz.position.set(3,5,4);
scene.add(luz);

// ---------- efeito de desfragmentação ----------
const skinTex = new THREE.Texture();
const skinImg = new Image();
skinImg.onload = ()=>{ skinTex.image = skinImg; skinTex.needsUpdate = true; };
skinImg.src = ROSTO_PELE_URL;
skinTex.minFilter = THREE.LinearMipmapLinearFilter; skinTex.magFilter = THREE.LinearFilter;
skinTex.generateMipmaps = true; skinTex.anisotropy = LEVE?2:8;
const U = { uProg:{value:1}, uTime:{value:0}, uFala:{value:0}, uTile:{value:60}, uSkinTex:{value:skinTex}, uPivV:{value:new THREE.Vector3()}, uRotV:{value:new THREE.Matrix3()}, uOlhoK:{value:0}, uOlhoI:{value:0}, uOlhoC0:{value:new THREE.Vector3()}, uOlhoC1:{value:new THREE.Vector3()}, uOlhoR:{value:0}, uOlhoAx:{value:new THREE.Vector3(1,0,0)}, uOlhoW0:{value:new THREE.Vector3()}, uOlhoW1:{value:new THREE.Vector3()}, uOlhoRW:{value:0} };   // uOlhoK: 0..1 cor do olho (azul->vermelho); uOlhoI: 0..1 intensidade do brilho (respira); uOlhoW/uOlhoRW: centros e raio da pupila em espaço do mundo (luz vermelha na pele)
// mapeia a posição do modelo (x,y) para o recorte da foto (u,v)
function skinUV(x,y){
  const Y=[[0.087,715],[0.13,600],[0.15,525],[0.205,423],[0.245,290],[0.30,150]];
  let py;
  if(y<=Y[0][0]) py=Y[0][1]+(Y[0][0]-y)*2800;
  else if(y>=Y[Y.length-1][0]) py=Y[Y.length-1][1]-(y-Y[Y.length-1][0])*2800;
  else for(let i=0;i<Y.length-1;i++){ if(y<=Y[i+1][0]){ const t=(y-Y[i][0])/(Y[i+1][0]-Y[i][0]); py=Y[i][1]+(Y[i+1][1]-Y[i][1])*t; break; } }
  const px = 576 + x*2800;
  return [(px-300)/550, 1-(py-130)/670];
}   // uProg: 0 = montado, 1 = desfeito em poeira

const CAB_V = `
attribute vec3 aCen; attribute vec3 aDir; attribute vec4 aRnd;
attribute float aNk; attribute vec3 aNd; varying float vNk;
attribute float aHw; attribute vec3 aJw; uniform float uFala; uniform vec3 uPivV; uniform mat3 uRotV;
uniform float uProg; uniform float uTime;
varying float vK; varying vec3 vP; varying vec3 vW;
#ifdef SKIN
attribute vec2 aSkin; varying vec2 vSkin;
#endif
#ifdef SKINP
attribute vec2 aSkinP; varying vec2 vSkinP;
#endif
#ifdef WAVE
attribute vec3 aWv; varying float vWave;
#endif
float fragK(){ float t=clamp((uProg-aRnd.x)/0.4,0.0,1.0); return t*t*(3.0-2.0*t); }
mat3 fragRot(float ang){
  vec3 ax=normalize(cross(aDir,vec3(0.31,0.87,0.38))+vec3(1e-6));
  float c=cos(ang), s=sin(ang);
  mat3 K=mat3(0.0,ax.z,-ax.y, -ax.z,0.0,ax.x, ax.y,-ax.x,0.0);
  return mat3(1.0)+s*K+(1.0-c)*K*K;
}
// giro contínuo dos cacos quando o modelo está desfeito
float fragAng(float k){ return k*(aRnd.y*7.0+uTime*aRnd.y*1.4) + aNk*(1.0-k)*aRnd.y*2.4; }
// ciclo contínuo de cada caco: nasce -> fica -> se solta -> some -> nasce de novo
float flowU(){ return fract(uTime*(0.09+0.09*fract(aRnd.z*37.1))+aRnd.z*17.0); }
float flowRaw(){ return clamp((flowU()-0.5)/0.5,0.0,1.0); }
float flowOn(){
  float w=smoothstep(0.5,1.0,aRnd.w+(aRnd.z-0.5)*0.3);   // só as bordas se soltam
  return clamp(w*(1.0-fragK())*2.0,0.0,1.0);
}`;
const NORMAL_V = `{ float k=fragK(); float cc=flowRaw()*flowOn(); objectNormal = fragRot(fragAng(k)+cc*aRnd.y*8.0)*objectNormal; }`;
const POS_V = `{
  vP=transformed;
  vW=(modelMatrix*vec4(transformed,1.0)).xyz;
#ifdef SKIN
  vSkin=aSkin;
#endif
#ifdef SKINP
  vSkinP=aSkinP;
#endif
  float k=fragK();
  float on=flowOn();
  float raw=flowRaw();
  float cc=raw*on;
  float grow=smoothstep(0.0,0.08,flowU());
  float shrink=1.0-smoothstep(0.5,1.0,raw);
  float sizeF=mix(1.0,grow*shrink,on);
  float ease=1.0-pow(1.0-k,3.0);
  float ce=1.0-pow(1.0-cc,2.0);
  vec3 off=transformed-aCen;
  off=fragRot(fragAng(k)+cc*aRnd.y*8.0)*off*mix(1.0,0.28,k)*sizeF*mix(1.0,0.5,aNk*(1.0-k));
  vec3 drift=aDir*ease*(1.0+0.16*sin(uTime*1.3+aRnd.z*40.0));
  float ga=uTime*0.14*aRnd.y*k; float gc=cos(ga), gs=sin(ga);
  drift.xz=mat2(gc,-gs,gs,gc)*drift.xz;                     // órbita lenta quando desfeito
  drift+=aDir*0.6*ce + cross(aDir,vec3(0.0,1.0,0.0))*0.15*ce; // fluxo contínuo para fora
  vK=max(k,cc*0.9);
  vNk=aNk*(1.0-k);
  transformed=aCen+off+drift;
  {
    // pescoço desfragmentado em repouso: cacos se afastam/descem conforme a altura (aNk)
    float de=aNk*aNk*(3.0-2.0*aNk);
    transformed+=aNd*de*(1.0-k)*(1.0+0.10*sin(uTime*0.9+aRnd.z*40.0));
  }
  // boca: pele de baixo, dentes de baixo e mandíbula descem conforme o brilho da fala (aJw = peso de cada vértice)
  transformed+=aJw*uFala*(1.0-k);
#ifdef WAVE
  {
    // placas independentes: cada uma sobe e desce no seu próprio ritmo (sem onda coordenada)
    float h=pow(max(sin(aWv.x+uTime*aWv.z),0.0),3.0);
    transformed+=normalize(objectNormal)*h*aWv.y*(1.0-k);
    vWave=h*(1.0-k);
  }
#endif
}`;
// giro da cabeça: só a cabeça gira (peso aHw); a base/pescoço baixo fica parada. Feito no espaço da câmera.
const HEAD_V = `{
  vec3 hrel = mvPosition.xyz - uPivV;
  mvPosition.xyz = uPivV + mix(hrel, uRotV*hrel, aHw);
  gl_Position = projectionMatrix*mvPosition;
#ifndef FLAT_SHADED
  vNormal = normalize(mix(vNormal, uRotV*vNormal, aHw));
#endif
}`;
const GLOW_F = `totalEmissiveRadiance += vec3(0.15,0.75,1.0)*(sin(vK*3.14159)*1.1 + vK*0.3);`;

const HOLO_F = `{
  // Mosaico branco brilhante: cada placa recebe luz de forma diferente (como na referência),
  // com sombreamento de forma (olhos, nariz, boca), juntas escuras e reflexos nítidos.
  vec3 sourceColor = gl_FragColor.rgb;
  float sourceLum = dot(sourceColor, vec3(0.299,0.587,0.114));
  float sourceBlue = smoothstep(0.14,0.40,sourceColor.b-max(sourceColor.r,sourceColor.g));

  vec3 q = vP*uTile;
  vec3 localCell = fract(q);
  vec3 cell = floor(q);
  float seed  = fract(sin(dot(cell,vec3(12.9898,78.233,37.719)))*43758.5453);
  float seed2 = fract(sin(dot(cell,vec3(39.346,11.135,83.155)))*24634.6345);
  float seed3 = fract(sin(dot(cell,vec3(73.156,52.235,9.151)))*57452.2237);

  vec3 edge = min(localCell,1.0-localCell);
  float bevel = min(min(edge.x,edge.y),edge.z);
  float seam = 1.0-smoothstep(0.03,0.11,bevel);
  float bevelLight = smoothstep(0.10,0.22,bevel);

  vec3 N = normalize(normal);
  vec3 V = normalize(vViewPosition);
  vec3 L = normalize(vec3(-0.40,0.65,0.65));
  vec3 H = normalize(L+V);

  // cada placa fica levemente inclinada -> brilho diferente por placa
  vec3 Nt = normalize(N + (vec3(seed,seed2,seed3)-0.5)*0.62);

  float lamb = max(dot(Nt,L),0.0);
  float form = clamp(dot(N,L)*0.5+0.5,0.0,1.0);          // sombreamento de forma (suave)
  float facing = smoothstep(0.0,0.65,max(dot(N,V),0.0));  // bordas ficam mais escuras

  float lit = 0.55*form + 0.45*lamb;
  lit *= mix(0.55,1.0,facing);
  lit *= 0.90+0.10*seed;

  // brilho original do modelo preserva detalhes finos (lábios, sobrancelhas, órbitas)
  float detail = mix(1.0, clamp(sourceLum*1.5,0.55,1.1), 0.35);
  lit *= detail;

  vec3 shadowCol = vec3(0.30,0.33,0.37);
  vec3 lightCol  = vec3(1.0,1.0,1.0);
  vec3 col = mix(shadowCol, lightCol, smoothstep(0.12,0.85,lit));

  // reflexos: largo + pontos nítidos em algumas placas
  float ndh = max(dot(Nt,H),0.0);
  col += vec3(1.0)*pow(ndh,24.0)*0.18;
  col += vec3(1.0)*pow(ndh,140.0)*0.9*step(0.55,seed2);

  // juntas escuras entre as placas + leve brilho na quina
  col = mix(col, vec3(0.20,0.22,0.26), seam*0.80);
  col += vec3(1.0)*bevelLight*0.03;

  float wSkin = 0.0;
#ifdef SKIN
  {
    // pele da foto de referência projetada sobre a malha do rosto
    vec3 sk = texture2D(uSkinTex, vSkin).rgb * 1.05;
    sk *= mix(0.72,1.0,facing);
    float r = length((vSkin-vec2(0.495,0.493))/vec2(0.30,0.41));
    wSkin = 1.0-smoothstep(0.78,1.0,r);
    col = mix(col, clamp(sk,0.0,1.0), wSkin);
  }
#endif
#ifdef SKINP
  {
    // camada de pele (testa da foto) em espelho continuo: cobre o topo/fundo da cabeca
    // e substitui o branco procedural na borda do rosto
    vec2 mp = abs(mod(vSkinP,2.0)-1.0);
    vec3 sp = texture2D(uSkinTex, vec2(0.28,0.66)+mp*vec2(0.44,0.18)).rgb*1.05;
    sp *= mix(0.72,1.0,facing);
    sp *= mix(0.80,1.08,form);
    float wp = 1.0-wSkin;
    col = mix(col, clamp(sp,0.0,1.0), wp);
    wSkin = 1.0;
  }
#endif
  // olhos e detalhes azuis originais
  vec3 blueDetail = sourceColor*vec3(0.42,0.78,1.25);
  float gI = uOlhoK*uOlhoI;   // modo trabalhando: 0 = normal, 1 = a todo vapor (respira)
  float lumE = dot(col, vec3(0.333));
#ifdef EYE
  // coordenadas 2D no plano do olho mais próximo (para desenhar íris, arco giratório, retículo e núcleo)
  vec2 d0 = (vP-uOlhoC0).xy;
  vec2 d1 = (vP-uOlhoC1).xy;
  vec2 dEye = (dot(d0,d0) < dot(d1,d1)) ? d0 : d1;
  float dp = length(dEye);
  float prot = step(0.0001,uOlhoR);
  float rNorm = dp / max(uOlhoR,0.0001);
  float ang = atan(dEye.y, dEye.x + 1e-6);
  // o olho continua azul fora do modo trabalhando
  float eyeMask = clamp(sourceBlue,0.0,1.0);
  col = mix(col, blueDetail, eyeMask*0.92*(1.0-wSkin));
  // fundo escuro/carmesim profundo ao redor da íris para a lente brilhante saltar como nos olhos robóticos
  float outerEye = (1.0-smoothstep(1.05, 2.0, rNorm)) * uOlhoK * prot;
  vec3 darkSocket = vec3(0.14,0.006,0.004)*(0.55+0.45*lumE+0.35*gI);
  col = mix(col, darkSocket, outerEye*0.95);
  // aro externo vermelho vivo da íris
  float outerIris = smoothstep(0.72, 0.84, rNorm) * (1.0-smoothstep(0.98, 1.14, rNorm)) * uOlhoK * prot;
  float ticks = 0.5 + 0.5*cos(ang*18.0 - uTime*1.6);
  vec3 redIris = vec3(1.0,0.06,0.01)*(0.85+0.65*gI)*(0.72+0.35*pow(ticks,3.0));
  col = mix(col, redIris, outerIris*0.96);
  // anel interno escuro com marcas radiais (contraste nítido entre o aro vermelho e o anel dourado)
  float darkRing = smoothstep(0.24, 0.34, rNorm) * (1.0-smoothstep(0.46, 0.56, rNorm)) * uOlhoK * prot;
  vec3 innerTex = mix(vec3(0.08,0.003,0.003), vec3(0.95,0.10,0.015), pow(ticks,4.0)*0.45);
  col = mix(col, innerTex, darkRing*0.94);
  // anel dourado-âmbar giratório brilhante (íris principal)
  float ringBand = smoothstep(0.50, 0.58, rNorm) * (1.0-smoothstep(0.74, 0.84, rNorm)) * uOlhoK * prot;
  float rotA = ang - uTime*2.1;
  float arcMask = 0.38 + 0.62*smoothstep(-0.40, 0.25, sin(rotA));
  vec3 goldRing = mix(vec3(1.0,0.28,0.01), vec3(1.0,0.86,0.14), arcMask)*(1.18+0.72*gI);
  col = mix(col, goldRing, ringBand*0.97);
  // retículo de mira fino cruzando a íris
  float crossW = 0.050;
  float crossLine = max(1.0-smoothstep(0.0, crossW, abs(dEye.y/max(uOlhoR,0.0001))),
                        1.0-smoothstep(0.0, crossW, abs(dEye.x/max(uOlhoR,0.0001))));
  float crossMask = crossLine * smoothstep(0.26, 0.38, rNorm) * (1.0-smoothstep(0.96, 1.30, rNorm)) * uOlhoK * prot;
  col += vec3(1.0,0.34,0.05)*crossMask*(0.48+0.42*gI);
  // pupila: miolo incandescente quente (branco-âmbar no centro com halo laranja)
  float coreHalo = (1.0-smoothstep(0.14, 0.36, rNorm)) * uOlhoK * prot;
  float coreWhite = (1.0-smoothstep(0.0, 0.19, rNorm)) * uOlhoK * prot;
  col = mix(col, vec3(1.0,0.38,0.04)*(1.28+0.68*gI), coreHalo*0.95);
  col = mix(col, vec3(1.0,0.96,0.84)*(1.12+0.42*gI), coreWhite*0.98);
#else
  col = mix(col, blueDetail, sourceBlue*0.92*(1.0-wSkin));
#endif
#ifndef EYE
  // luz vermelha dos olhos transbordando na pele ao redor (modo trabalhando), num raio curto
  float dw = min(length(vW-uOlhoW0), length(vW-uOlhoW1));
  float prot = step(0.0001,uOlhoRW);
  float spill = (1.0-smoothstep(uOlhoRW*1.00, uOlhoRW*2.55, dw)) * uOlhoK * uOlhoI * prot;
  col = mix(col, vec3(0.88,0.06,0.014)*(0.58+0.45*lumE+0.40*gI), spill*0.44);
  col += vec3(1.0,0.18,0.03)*spill*0.22;
  float quente = (1.0-smoothstep(uOlhoRW*0.75, uOlhoRW*1.48, dw)) * uOlhoK * uOlhoI * prot;
  col += vec3(1.0,0.28,0.06)*quente*0.32;
#endif

  // cacos do pescoço: azul-aço escuro com facetas claras aleatórias (como na referência)
  col = mix(col, col*vec3(0.40,0.52,0.72)*(0.55+1.15*seed2), vNk*0.9);
#ifdef WAVE
  col *= 1.0 + 0.22*vWave;   // placa levantada fica mais clara
#endif
  // leve brilho nos fragmentos em movimento
  col += vec3(0.55,0.80,1.0)*vK*0.08;
  gl_FragColor.rgb = clamp(col,0.0,1.0);
}`;

const SKIN_MATS = new Set(['face1','material_12']);
// peças da cabeça que giram rígidas; o resto vai de 0 (base) a 1 (cabeça) conforme a altura
const HEAD_RIGID = new Set(['face1','material_12','teath1','skull_jaw','skull__top','top_head','back_head']);
// região do pescoço: começa logo abaixo do queixo (y≈0.108) e fica totalmente solta perto de y≈0.01
const NECK_Y0 = 0.108, NECK_Y1 = 0.010;
const NECK_EXCL = new Set(['face1','material_12','teath1','skull_jaw']);
function sstep(a,b,x){ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); }
// partes que recebem a camada de pele da testa (topo e fundo da cabeça + borda do rosto)
const SKINP_MATS = new Set(['face1','top_head','head_top_and_back_neck','back_head']);
// projeção azimutal a partir do alto da cabeça (sem emenda no cocuruto); coordenadas em "patches" de pele
function skinPUV(x,y,z){
  const dx=x, dy=y-0.20, dz=z-0.01;
  const L=Math.hypot(dx,dy,dz)||1e-6;
  const th=Math.acos(Math.max(-1,Math.min(1,dy/L)));
  const h=Math.hypot(dx,dz)||1e-6, r=th*0.12;
  return [(r*dx/h)/0.0864+0.5, (r*dz/h)/0.0432+0.5];
}
// ---------- boca: mandíbula que abre ao falar ----------
// Pele de baixo do rosto, dentes e mandíbula ganham um deslocamento por vértice (aJw); a fala (uFala) multiplica.
// A dobradiça da mandíbula fica perto da orelha; JAW_ANG é o quanto abre quando a fala está no máximo.
const JAW_MATS = new Set(['face1','teath1','skull_jaw']);
const JAW_HY = 0.165, JAW_HZ = 0.045, JAW_ANG = 0.17;
function jawW(mn,x,y){
  if(mn==='skull_jaw') return 1;
  if(mn==='teath1') return sstep(0.1311,0.1288,y);             // só os dentes de baixo descem
  const hb = 0.0011 + 0.020*sstep(0.026,0.048,Math.abs(x));      // linha da boca: corte seco no meio, suave nos cantos
  return sstep(0.1300+hb, 0.1300-hb, y);
}
const TILE_EXCL = new Set(['wire','accessories','spin','teath1','material_12']);
const TILE_SRC = [];   // triângulos de onde as lascas se soltam
const materiaisPreparados = new Set();
function prepararMaterial(mat){
  if(materiaisPreparados.has(mat)) return;
  materiaisPreparados.add(mat);
  mat.onBeforeCompile = sh=>{
    sh.uniforms.uPivV = U.uPivV; sh.uniforms.uRotV = U.uRotV; sh.uniforms.uProg = U.uProg; sh.uniforms.uTime = U.uTime; sh.uniforms.uFala = U.uFala; sh.uniforms.uTile = U.uTile; sh.uniforms.uSkinTex = U.uSkinTex; sh.uniforms.uOlhoK = U.uOlhoK; sh.uniforms.uOlhoI = U.uOlhoI; sh.uniforms.uOlhoC0 = U.uOlhoC0; sh.uniforms.uOlhoC1 = U.uOlhoC1; sh.uniforms.uOlhoR = U.uOlhoR; sh.uniforms.uOlhoAx = U.uOlhoAx; sh.uniforms.uOlhoW0 = U.uOlhoW0; sh.uniforms.uOlhoW1 = U.uOlhoW1; sh.uniforms.uOlhoRW = U.uOlhoRW;
    const skin = SKIN_MATS.has(mat.name), skinP = SKINP_MATS.has(mat.name);
    if(mat.name==='material_12'){ sh.fragmentShader='#define EYE\n'+sh.fragmentShader; }   // só a malha dos olhos recebe a pupila vermelha
    if(skin){ sh.vertexShader='#define SKIN\n'+sh.vertexShader; sh.fragmentShader='#define SKIN\n'+sh.fragmentShader; }
    if(skinP){ sh.vertexShader='#define SKINP\n#define WAVE\n'+sh.vertexShader; sh.fragmentShader='#define SKINP\n#define WAVE\n'+sh.fragmentShader; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>','#include <common>\n'+CAB_V)
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+NORMAL_V)
      .replace('#include <begin_vertex>','#include <begin_vertex>\n'+POS_V)
      .replace('#include <project_vertex>','#include <project_vertex>\n'+HEAD_V);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vK; varying float vNk; varying vec3 vP; varying vec3 vW; uniform float uTile; uniform float uTime; uniform float uOlhoK; uniform float uOlhoI; uniform vec3 uOlhoC0; uniform vec3 uOlhoC1; uniform float uOlhoR; uniform vec3 uOlhoAx; uniform vec3 uOlhoW0; uniform vec3 uOlhoW1; uniform float uOlhoRW;\n#if defined(SKIN) || defined(SKINP)\nuniform sampler2D uSkinTex;\n#endif\n#ifdef SKIN\nvarying vec2 vSkin;\n#endif\n#ifdef SKINP\nvarying vec2 vSkinP;\n#endif\n#ifdef WAVE\nvarying float vWave;\n#endif')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+GLOW_F)
      .replace('#include <dithering_fragment>','#include <dithering_fragment>\n'+HOLO_F);
  };
  mat.customProgramCacheKey = ()=>'mosaico-pele-15'+(mat.name==='material_12'?'-eye':'')+(SKIN_MATS.has(mat.name)?'-skin':'')+(SKINP_MATS.has(mat.name)?'-p':'');
  mat.needsUpdate = true;
}

// transforma cada triângulo em um "caquinho" independente
function fragmentarModelo(modelo){
  modelo.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(modelo);
  const centro = caixa.getCenter(new THREE.Vector3());
  const tam = Math.max(...caixa.getSize(new THREE.Vector3()).toArray());
  const minY = caixa.min.y, altura = caixa.max.y - caixa.min.y;
  const sx = caixa.getSize(new THREE.Vector3()).x;
  let sc=1; modelo.traverse(o=>{ if(o.isMesh && sc===1) sc=o.matrixWorld.getMaxScaleOnAxis(); });
  U.uTile.value = 110*sc/tam;

  modelo.traverse(obj=>{
    if(!obj.isMesh || obj.geometry.attributes.aCen) return;
    obj.frustumCulled = false;
    const mw = obj.matrixWorld;
    const inv3 = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(mw).invert());
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry;
    const pos = g.attributes.position, n = pos.count;
    const cen = new Float32Array(n*3), dir = new Float32Array(n*3), rnd = new Float32Array(n*4);
    const hwA = new Float32Array(n), nkA = new Float32Array(n), ndA = new Float32Array(n*3), nkOn = !NECK_EXCL.has(obj.material.name), nv = new THREE.Vector3();
    const c = new THREE.Vector3(), cw = new THREE.Vector3(), d = new THREE.Vector3(), a = new THREE.Vector3();
    for(let t=0; t<n; t+=3){
      c.set(0,0,0);
      for(let k=0;k<3;k++) c.add(a.fromBufferAttribute(pos,t+k));
      c.multiplyScalar(1/3);
      cw.copy(c).applyMatrix4(mw);
      if(!TILE_EXCL.has(obj.material.name)){
        const tA=new THREE.Vector3().fromBufferAttribute(pos,t).applyMatrix4(mw);
        const tB=new THREE.Vector3().fromBufferAttribute(pos,t+1).applyMatrix4(mw);
        const tC=new THREE.Vector3().fromBufferAttribute(pos,t+2).applyMatrix4(mw);
        const tn=new THREE.Vector3().subVectors(tB,tA).cross(new THREE.Vector3().subVectors(tC,tA));
        const ar=tn.length()*0.5;
        if(ar>1e-12){ tn.normalize(); TILE_SRC.push({p:cw.clone(), n:tn, a:ar*(obj.material.name==='face1'?3:1)*(cw.y<0.11?5:1)}); }
      }
      // direção: para fora do rosto + aleatória
      d.copy(cw).sub(centro).normalize().multiplyScalar(0.7);
      d.x += (Math.random()-0.5)*1.6; d.y += (Math.random()-0.5)*1.6; d.z += (Math.random()-0.5)*1.6;
      d.normalize().multiplyScalar(tam*(0.18+Math.random()*0.85));
      d.applyMatrix3(inv3);              // converte da escala do mundo para a escala da peça
      // pescoço: quanto mais baixo, mais o triângulo se solta (borda irregular) e cai/abre para fora
      const hw = HEAD_RIGID.has(obj.material.name) ? 1 : sstep(0.02,0.11,cw.y);
      let dis = 0; nv.set(0,0,0);
      if(nkOn){
        const base = sstep(NECK_Y0, NECK_Y1, cw.y);
        dis = Math.min(1, Math.max(0, base + (Math.random()-0.5)*0.4*Math.min(1,base*3)));
        if(dis>0){
          const hl = Math.hypot(cw.x, cw.z)||1, mag = 0.035+Math.random()*0.11;
          nv.set((cw.x/hl)*(0.4+Math.random()*0.7)+(Math.random()-0.5)*0.6,
                 -(0.5+Math.random()*0.9),
                 (cw.z/hl)*(0.4+Math.random()*0.7)+(Math.random()-0.5)*0.6).multiplyScalar(mag).applyMatrix3(inv3);
        }
      }
      const yN = Math.min(1,Math.max(0,(cw.y-minY)/altura));
      const delay = 0.6*(0.55*Math.random()+0.45*(1-yN));   // de cima para baixo
      const rz = Math.random(), ry = Math.random()*2-1;
      for(let k=0;k<3;k++){
        const i=t+k;
        hwA[i]=hw; nkA[i]=dis; ndA[i*3]=nv.x; ndA[i*3+1]=nv.y; ndA[i*3+2]=nv.z;
        cen[i*3]=c.x; cen[i*3+1]=c.y; cen[i*3+2]=c.z;
        dir[i*3]=d.x; dir[i*3+1]=d.y; dir[i*3+2]=d.z;
        rnd[i*4]=delay; rnd[i*4+1]=ry; rnd[i*4+2]=rz; rnd[i*4+3]=Math.max(Math.abs(cw.x-centro.x)/(0.5*sx), Math.min(1,Math.max(0,(0.3-yN)/0.3)));
      }
    }
    if(SKIN_MATS.has(obj.material.name)){
      const sk = new Float32Array(n*2), pw = new THREE.Vector3();
      for(let i=0;i<n;i++){
        pw.fromBufferAttribute(pos,i).applyMatrix4(mw);
        const uv = skinUV(pw.x,pw.y);
        sk[i*2]=uv[0]; sk[i*2+1]=uv[1];
      }
      g.setAttribute('aSkin', new THREE.BufferAttribute(sk,2));
    }
    if(SKINP_MATS.has(obj.material.name)){
      const sp2 = new Float32Array(n*2), pw2 = new THREE.Vector3();
      for(let i=0;i<n;i++){
        pw2.fromBufferAttribute(pos,i).applyMatrix4(mw);
        const uv = skinPUV(pw2.x,pw2.y,pw2.z);
        sp2[i*2]=uv[0]; sp2[i*2+1]=uv[1];
      }
      g.setAttribute('aSkinP', new THREE.BufferAttribute(sp2,2));
      // placas: posição do mundo quantizada em células; cada célula = uma placa com fase, ritmo e atividade próprios
      const wv = new Float32Array(n*3), amp = 0.0030/(mw.getMaxScaleOnAxis()||1), Q = 0.0042, q3 = new THREE.Vector3();
      const hsh = (i,j,k)=>{ const h=Math.sin(i*12.9898+j*78.233+k*37.719)*43758.5453; return h-Math.floor(h); };
      for(let t=0;t<n;t+=3){
        let X=0,Y=0,Z=0;
        for(let k=0;k<3;k++){ q3.fromBufferAttribute(pos,t+k).applyMatrix4(mw); X+=q3.x; Y+=q3.y; Z+=q3.z; }
        const ci=Math.floor(X/3/Q), cj=Math.floor(Y/3/Q), ck=Math.floor(Z/3/Q);
        const ph = hsh(ci,cj,ck)*6.2831, sp = 1.2+1.8*hsh(cj,ck,ci), ativa = hsh(ck,ci,cj)<0.6 ? 1 : 0;
        for(let k=0;k<3;k++){ wv[(t+k)*3]=ph; wv[(t+k)*3+1]=amp*ativa; wv[(t+k)*3+2]=sp; }
      }
      g.setAttribute('aWv', new THREE.BufferAttribute(wv,3));
    }
    {
      // deslocamento da mandíbula (espaço local da peça): gira em torno da dobradiça, com o queixo recuando só um pouco
      const jw = new Float32Array(n*3);
      if(JAW_MATS.has(obj.material.name)){
        const pj = new THREE.Vector3(), dj = new THREE.Vector3();
        for(let i=0;i<n;i++){
          pj.fromBufferAttribute(pos,i).applyMatrix4(mw);
          const w = jawW(obj.material.name, pj.x, pj.y);
          if(w<=0) continue;
          dj.set(0, -(pj.z-JAW_HZ), 0.45*(pj.y-JAW_HY)).multiplyScalar(w*JAW_ANG).applyMatrix3(inv3);
          jw[i*3]=dj.x; jw[i*3+1]=dj.y; jw[i*3+2]=dj.z;
        }
      }
      g.setAttribute('aJw', new THREE.BufferAttribute(jw,3));
    }
    g.setAttribute('aHw', new THREE.BufferAttribute(hwA,1));
    g.setAttribute('aNk', new THREE.BufferAttribute(nkA,1));
    g.setAttribute('aNd', new THREE.BufferAttribute(ndA,3));
    g.setAttribute('aCen', new THREE.BufferAttribute(cen,3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir,3));
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd,4));
    obj.geometry = g;
    prepararMaterial(obj.material);
  });
  return tam;
}

// ---------- lascas que se soltam da pele (como na referência) ----------
const TILE_V = `
attribute vec3 aOrg; attribute vec3 aDir; attribute vec3 aSz; attribute vec4 aRnd; attribute float aTyp;
uniform float uTime; uniform float uProg; uniform float uTam; uniform vec3 uPivV; uniform mat3 uRotV;
varying vec3 vN; varying vec3 vV; varying float vTyp; varying float vSeed; varying float vLife;
mat3 rotAx(vec3 ax, float ang){
  float c=cos(ang), s=sin(ang);
  mat3 K=mat3(0.0,ax.z,-ax.y, -ax.z,0.0,ax.x, ax.y,-ax.x,0.0);
  return mat3(1.0)+s*K+(1.0-c)*K*K;
}
void main(){
  float rate = 0.10+0.20*aRnd.y;
  float life = fract(uTime*rate + aRnd.x);
  float dens = mix(0.20,1.0,smoothstep(0.0,0.85,uProg));      // poucas montado, muitas desfeito
  float on = step(aRnd.z,dens);
  float reach = uTam*(0.05+0.40*aRnd.w)*(0.45+1.7*uProg);
  float e = 1.0-pow(1.0-life,2.2);
  float sc = smoothstep(0.0,0.07,life)*(1.0-smoothstep(0.6,1.0,life))*on;
  vec3 dir = normalize(aDir);
  vec3 off = dir*reach*e;
  float a2 = uTime*0.6+aRnd.x*40.0;
  off += cross(dir,vec3(0.0,1.0,0.0))*sin(a2)*reach*0.12*e + vec3(0.0,1.0,0.0)*reach*0.10*e*(0.5+aRnd.y);
  vec3 ax = normalize(cross(dir,vec3(0.31,0.87,0.38))+vec3(1e-5));
  float ang = aRnd.w*6.2831 + uTime*(1.0+3.0*aRnd.y)*(0.4+life);
  mat3 R = rotAx(ax,ang);
  vec3 wp = aOrg + off + R*(position*aSz*sc);
  vec4 mv = modelViewMatrix*vec4(wp,1.0);
  float hw = smoothstep(0.02,0.11,aOrg.y);
  vec3 hrel = mv.xyz-uPivV; mv.xyz = uPivV+mix(hrel,uRotV*hrel,hw);
  vN = normalize(mix(normalMatrix*(R*normal), uRotV*(normalMatrix*(R*normal)), hw));
  vV = -mv.xyz; vTyp=aTyp; vSeed=aRnd.x; vLife=life;
  gl_Position = projectionMatrix*mv;
}`;
const TILE_F = `
uniform float uTime; uniform sampler2D uSkinTex;
varying vec3 vN; varying vec3 vV; varying float vTyp; varying float vSeed; varying float vLife;
void main(){
  vec3 N = normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V = normalize(vV);
  vec3 L = normalize(vec3(-0.40,0.65,0.65));
  vec3 H = normalize(L+V);
  float d = max(dot(N,L),0.0);
  float sp = pow(max(dot(N,H),0.0),50.0);
  float glint = pow(max(sin(uTime*(2.0+4.0*vSeed)+vSeed*60.0),0.0),10.0);
  // cor = pele do rosto (foto de referencia): testa / bochechas / sombra do queixo
  float h1 = fract(vSeed*7.13+0.31), h2 = fract(vSeed*3.77+0.57);
  vec2 uv;
  if(vTyp<0.5){ uv = vec2(0.28+0.44*h1, 0.66+0.18*h2); }
  else if(vTyp<1.5){ uv = vec2(h1<0.5 ? 0.22+0.32*h1 : 0.62+0.32*(h1-0.5), 0.30+0.20*h2); }
  else { uv = vec2(0.35+0.30*h1, 0.10+0.10*h2); }
  vec3 skin = (texture2D(uSkinTex,uv).rgb + texture2D(uSkinTex,uv+vec2(0.015,0.010)).rgb + texture2D(uSkinTex,uv-vec2(0.010,0.015)).rgb)/3.0;
  vec3 col = skin*(0.62+0.55*d);
  col += vec3(1.0)*sp*(0.6+1.0*glint);
  gl_FragColor = vec4(clamp(col,0.0,1.0),1.0);
}`;
function criarTiles(modelo, tam){
  if(!TILE_SRC.length) return;
  const N = LEVE ? 3500 : 8000;
  const cum = new Float64Array(TILE_SRC.length); let tot=0;
  for(let i=0;i<TILE_SRC.length;i++){ tot+=TILE_SRC[i].a; cum[i]=tot; }
  const centro = new THREE.Box3().setFromObject(modelo).getCenter(new THREE.Vector3());
  // o centro do modelo no espaço local (modelo ainda sem deslocamento de cena aplicado aos filhos)
  const inv = new THREE.Matrix4().copy(modelo.matrixWorld).invert();
  centro.applyMatrix4(inv);
  const org=new Float32Array(N*3), dir=new Float32Array(N*3), sz=new Float32Array(N*3), rnd=new Float32Array(N*4), typ=new Float32Array(N);
  const v=new THREE.Vector3(), o=new THREE.Vector3();
  for(let i=0;i<N;i++){
    const r=Math.random()*tot; let lo=0, hi=cum.length-1;
    while(lo<hi){ const m=(lo+hi)>>1; if(cum[m]<r) lo=m+1; else hi=m; }
    const T=TILE_SRC[lo];
    o.copy(T.p).applyMatrix4(inv);
    const nl=T.n.clone().transformDirection(inv);
    v.copy(o).sub(centro);
    if(nl.dot(v)<0) nl.negate();
    const d=new THREE.Vector3().copy(nl).multiplyScalar(0.55).add(v.clone().normalize().multiplyScalar(0.45));
    d.x+=(Math.random()-0.5)*0.5; d.y+=(Math.random()-0.5)*0.5; d.z+=(Math.random()-0.5)*0.5;
    if(T.p.y<0.11){ d.y -= 0.9*Math.min(1,(0.11-T.p.y)/0.09); }   // cacos do pescoço caem e abrem
    d.normalize();
    org[i*3]=o.x; org[i*3+1]=o.y; org[i*3+2]=o.z;
    dir[i*3]=d.x; dir[i*3+1]=d.y; dir[i*3+2]=d.z;
    const rs=Math.random();
    const size = tam*(0.0035 + Math.pow(rs,2.4)*0.011)*(LEVE?1.3:1);
    sz[i*3]=size; sz[i*3+1]=size*(0.35+0.65*Math.random()); sz[i*3+2]=size*(0.12+0.28*Math.random());
    rnd[i*4]=Math.random(); rnd[i*4+1]=Math.random(); rnd[i*4+2]=Math.random(); rnd[i*4+3]=Math.random();
    const q=Math.random(); typ[i]= q<0.70 ? 0 : (q<0.88 ? 1 : 2);
  }
  const base=new THREE.BoxGeometry(1,1,1);
  const g=new THREE.InstancedBufferGeometry();
  g.index=base.index; g.setAttribute('position',base.attributes.position); g.setAttribute('normal',base.attributes.normal);
  g.setAttribute('aOrg',new THREE.InstancedBufferAttribute(org,3));
  g.setAttribute('aDir',new THREE.InstancedBufferAttribute(dir,3));
  g.setAttribute('aSz',new THREE.InstancedBufferAttribute(sz,3));
  g.setAttribute('aRnd',new THREE.InstancedBufferAttribute(rnd,4));
  g.setAttribute('aTyp',new THREE.InstancedBufferAttribute(typ,1));
  g.instanceCount=N;
  g.boundingBox=new THREE.Box3(centro.clone(),centro.clone());   // não interfere no enquadramento
  g.boundingSphere=new THREE.Sphere(centro.clone(),tam);
  const m=new THREE.ShaderMaterial({
    uniforms:{uTime:U.uTime,uProg:U.uProg,uTam:{value:tam},uSkinTex:U.uSkinTex,uPivV:U.uPivV,uRotV:U.uRotV},
    vertexShader:TILE_V, fragmentShader:TILE_F, side:THREE.DoubleSide
  });
  const mesh=new THREE.Mesh(g,m); mesh.frustumCulled=false;
  modelo.add(mesh);
}

// nuvem de poeira brilhante ao redor (como na referência)
let nuvem = null;
const UN = { uTime:U.uTime, uProg:U.uProg, uK:{value:1}, uAlpha:{value:1} };
function criarNuvem(tam){
  const N = LEVE ? 600 : 1300;
  const p = new Float32Array(N*3), s = new Float32Array(N);
  for(let i=0;i<N;i++){
    let x,y,z; do{ x=Math.random()*2-1; y=Math.random()*2-1; z=Math.random()*2-1; }while(x*x+y*y+z*z>1 || x*x+y*y+z*z<0.01);
    const l = Math.sqrt(x*x+y*y+z*z), f = 0.9+Math.random()*0.75;
    p[i*3]=x/l*tam*0.38*f; p[i*3+1]=y/l*tam*0.55*f; p[i*3+2]=z/l*tam*0.38*f;
    s[i]=Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p,3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(s,1));
  const m = new THREE.ShaderMaterial({
    uniforms:Object.assign({uSize:{value:tam},uSkinTex:U.uSkinTex},UN),
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float uTime,uProg,uK,uSize; attribute float aSeed; varying float vS; varying float vA;
      void main(){
        vec3 p=position;
        float a=uTime*(0.10+aSeed*0.22)*(aSeed>0.5?1.0:-1.0);
        float c=cos(a), s=sin(a);
        p.xz=mat2(c,-s,s,c)*p.xz;
        p.y+=sin(uTime*0.8+aSeed*30.0)*uSize*0.02;
        float tt=fract(uTime*(0.035+aSeed*0.05)+aSeed*9.0);
        p*=mix(0.7,1.5,tt);
        vA=smoothstep(0.0,0.18,tt)*smoothstep(1.0,0.7,tt);
        p*=1.0+uProg*0.45;
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_Position=projectionMatrix*mv;
        float sw=uSize*0.0045*(0.35+aSeed*0.30)*(1.0+uProg*0.15);
        gl_PointSize=max(1.0,sw*uK/-mv.z);
        vS=aSeed;
      }`,
    fragmentShader:`
      uniform float uProg; uniform sampler2D uSkinTex; varying float vS; varying float vA;
      void main(){
        float d=length(gl_PointCoord-0.5);
        if(d>0.5) discard;
        float a=smoothstep(0.5,0.0,d)*(0.22+0.28*uProg)*vA;
        vec3 sk=texture2D(uSkinTex,vec2(0.28+0.44*fract(vS*13.1),0.66+0.18*fract(vS*5.7))).rgb;
        gl_FragColor=vec4(sk*1.1,a);
      }`
  });
  nuvem = new THREE.Points(g,m);
  nuvem.frustumCulled = false;
  scene.add(nuvem);
}


// ---------- vida: giro suave da cabeça, olhar, piscadas e respiração ----------
let vida = null;
// recentra a geometria dos olhos no próprio centro (para poder piscar sem deslocar)
function prepararOlhos(modelo){
  modelo.updateMatrixWorld(true);
  let olho = null;
  modelo.traverse(o=>{ if(o.isMesh && o.material && o.material.name==='material_12') olho=o; });
  if(!olho) return null;
  olho.geometry.computeBoundingBox();
  const c = olho.geometry.boundingBox.getCenter(new THREE.Vector3());
  olho.geometry.translate(-c.x,-c.y,-c.z);
  olho.position.add(c.clone().multiply(olho.scale).applyQuaternion(olho.quaternion));
  olho.updateMatrix(); olho.updateMatrixWorld(true);
  return olho;
}
function iniciarVida(modelo, olho){
  modelo.updateMatrixWorld(true);
  modelo.rotation.order = 'YXZ';
  const V = { modelo, base:modelo.position.clone(), olho, tmp:new THREE.Vector3(), ang:[0,0,0], pivot:new THREE.Vector3(0,0.07,0.01),
    yaw:0, pit:0, gy:0, gp:0, prox:0, ex:0, ey:0, sx:0, sy:0, proxSac:0, pisca:2.5, p0:-10 };
  if(olho){
    const rel = new THREE.Matrix4().copy(modelo.matrixWorld).invert().multiply(olho.parent.matrixWorld);
    V.toParent = new THREE.Matrix3().setFromMatrix4(rel.clone().invert());   // vetor do modelo -> espaço do pai do olho
    V.olhoPos = olho.position.clone(); V.escY = olho.scale.y;
  }
  vida = V;
}
// converte a rotação da cabeça (espaço do modelo) para o espaço da câmera, usado nos shaders
const _E = new THREE.Euler(0,0,0,'YXZ'), _Rw = new THREE.Matrix4(), _Mi = new THREE.Matrix4(), _Rv = new THREE.Matrix4(), _pw = new THREE.Vector3();
function uniformesCabeca(){
  if(!vida) return;
  camera.updateMatrixWorld();
  const Mv = camera.matrixWorldInverse;
  _E.set(vida.ang[0], vida.ang[1], vida.ang[2], 'YXZ');
  _Rw.makeRotationFromEuler(_E);
  _Mi.copy(Mv).invert();
  _Rv.copy(Mv).multiply(_Rw).multiply(_Mi);
  U.uRotV.value.setFromMatrix4(_Rv);
  _pw.copy(vida.pivot); vida.modelo.localToWorld(_pw); _pw.applyMatrix4(Mv);
  U.uPivV.value.copy(_pw);
}
function novoAlvoOlhar(agora){
  const k = escuta ? 0.35 : (falando ? 0.4 : 1);
  vida.gy = (Math.random()*2-1)*0.30*k;                         // giro lateral (até ~17°)
  vida.gp = (Math.random()*2-1)*0.07*k + (escuta ? 0.03 : 0);   // inclinação
  vida.prox = agora + 2.2 + Math.random()*3.8;
}
const _hp = new THREE.Vector3(), _hq = new THREE.Vector3();
const MOUSE_ZONA = 2.0;   // raios da cabeça: dentro disso o rosto acompanha o mouse; fora, ele olha ao redor sozinho
function olharMouse(){
  if(!vida) return null;
  vida.modelo.updateMatrixWorld(true);
  _hp.set(0,0.19,0.02); vida.modelo.localToWorld(_hp); _hp.project(camera);
  _hq.set(0.075,0.19,0.02); vida.modelo.localToWorld(_hq); _hq.project(camera);
  const rx = Math.max(0.02, Math.abs(_hq.x-_hp.x)*MOUSE_ZONA);
  const ry = rx*(innerWidth/innerHeight);
  const dx = (mouseX-_hp.x)/rx, dy = (-mouseY-_hp.y)/ry;    // mouseY vem com y para baixo
  if(Math.hypot(dx,dy) > 1) return null;
  return { gy: Math.max(-1,Math.min(1,dx))*0.34, gp: Math.max(-1,Math.min(1,-dy))*0.09 };
}
function atualizarVida(agora, dt){
  const V = vida; if(!V) return;
  const mp = (agora-mouseT < 4) ? olharMouse() : null;      // só segue o mouse quando ele está perto/em cima do rosto
  if(mp){ V.gy = mp.gy; V.gp = mp.gp + (escuta?0.03:0); V.prox = agora+0.5; }
  else if(agora > V.prox) novoAlvoOlhar(agora);
  const f = 1 - 0.6*U.uProg.value;                                // menos movimento quando desfragmenta
  const sm = 1-Math.exp(-dt*1.4);                                 // cabeça: lenta e suave
  V.yaw += (V.gy-V.yaw)*sm; V.pit += (V.gp-V.pit)*sm;
  const rol = -V.yaw*0.08 + 0.012*Math.sin(agora*0.37) + 0.04*escutaK;
  V.ang[0] = V.pit*f + 0.004*Math.sin(agora*1.55) + 0.03*falaNivel*f;   // respiração = leve inclinação da cabeça
  V.ang[1] = (V.yaw + (falando ? 0.022*Math.sin(agora*1.1)*Math.sin(agora*0.43+1.0) + 0.012*falaNivel*Math.sin(agora*2.3) : 0))*f; V.ang[2] = rol*f;
  if(!V.olho) return;
  // olhos: chegam antes da cabeça (saccade rápida) + microssacadas
  if(agora > V.proxSac){ V.sx=(Math.random()-0.5)*0.0010; V.sy=(Math.random()-0.5)*0.0006; V.proxSac=agora+0.4+Math.random()*1.1; }
  const cl = (x,m)=>Math.max(-m,Math.min(m,x));
  const tx = cl((V.gy-V.yaw)/0.25,1)*0.0028 + V.sx;
  const ty = -cl((V.gp-V.pit)/0.07,1)*0.0018 + V.sy;
  const se = 1-Math.exp(-dt*16);
  V.ex += (tx-V.ex)*se; V.ey += (ty-V.ey)*se;
  V.tmp.set(V.ex,V.ey,0).applyMatrix3(V.toParent);
  V.olho.position.copy(V.olhoPos).add(V.tmp);
  // piscar (às vezes duplo)
  if(agora > V.pisca){ V.p0 = agora; V.pisca = agora + (Math.random()<0.18 ? 0.35 : 2.4+Math.random()*3.6); }
  const tb = (agora-V.p0)/0.17;
  V.olho.scale.y = V.escY*(1 - 0.93*((tb>=0&&tb<=1) ? Math.sin(Math.PI*tb) : 0));
}

let inicio = null;
function enquadrar(obj){
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const centro = box.getCenter(new THREE.Vector3());
  obj.position.sub(centro); // centraliza no meio
  obj.updateMatrixWorld(true);
  obj.position.sub(new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3())); // ajuste fino
  const maior = Math.max(size.x,size.y,size.z);
  // enquadramento inicial próximo (cabeça grande na tela); em tela vertical afasta um pouco
  const folga = Math.max(1, 0.9/Math.max(0.3, innerWidth/innerHeight));
  const dist = maior / (2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))) * 1.4 * folga;
  camera.position.set(0, dist*0.12, dist);
  camera.near = maior/100; camera.far = maior*100;
  camera.updateProjectionMatrix();
  controls.target.set(0,0,0);
  controls.maxPolarAngle = Math.PI*0.53;
  controls.minDistance = maior*0.3;
  controls.maxDistance = maior*12;
  controls.update();
  inicio = {pos:camera.position.clone(), alvo:controls.target.clone()};
}

// carrega o modelo do arquivo e converte
fetch(ROSTO_GLB_URL).then(r=>{ if(!r.ok) throw new Error('rosto.glb: HTTP '+r.status); return r.arrayBuffer(); }).then(buf=>{ new THREE.GLTFLoader().parse(buf, '', gltf=>{
  const modelo = gltf.scene;
  scene.add(modelo);
  const olhoMesh = prepararOlhos(modelo);
  const tam = fragmentarModelo(modelo);
  enquadrar(modelo);
  iniciarVida(modelo, olhoMesh);
  calcOlhosLoc(olhoMesh);
  criarTiles(modelo,tam);
  criarNuvem(tam);
  ajustar();
  try{ renderer.compile(scene,camera); }catch(e){}   // pré-compila os shaders para a transição não travar
  cicloInicio = performance.now()/1000 - 8.4;   // começa já "se montando"
  rostoPronto = true; window.__rostoPronto = true;
}, err=>{ console.error(err); });
}).catch(err=>{ console.error('Rosto 3D: nao consegui carregar o modelo', err); });

// quanto o rosto desce na tela (fracao da altura): 0.105 = cerca de 2 cm neste notebook (tela 34 x 19 cm). Aumente para descer mais, diminua para subir.
const DESCER_ROSTO = 0.105;
function ajustar(){
  const w=innerWidth,h=innerHeight;
  renderer.setSize(w,h,false);
  camera.aspect=w/h; camera.setViewOffset(w,h,0,Math.round(h*(0.05-DESCER_ROSTO)),w,h); camera.updateProjectionMatrix();
  UN.uK.value = (h*renderer.getPixelRatio())/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
}
addEventListener('resize',ajustar); ajustar();

// ---------- controle do ciclo ----------
// 4 s montado -> 3,2 s desfazendo -> 1,2 s em poeira -> 3,2 s montando
let auto = false, alvoManual = 0, cicloInicio = 0;
const FASES = [4, 3.2, 1.2, 3.2];
function pCiclo(t){
  const total = FASES.reduce((a,b)=>a+b,0);
  t = ((t%total)+total)%total;
  if(t<FASES[0]) return 0; t-=FASES[0];
  if(t<FASES[1]) return t/FASES[1]; t-=FASES[1];
  if(t<FASES[2]) return 1; t-=FASES[2];
  return 1-t/FASES[3];
}

const bFrag=document.getElementById('bFrag'), bRep=document.getElementById('bRep'), bEsc=document.getElementById('bEsc');
const bFal=document.getElementById('bFal');
// ao sair do modo trabalhando (que gira o modelo), a câmera volta suavemente para a frente do rosto
let eqNivel = 0;   // nível suavizado (fala ou escuta) que move o equalizador
let falK = 0;   // 0..1: sintetizador de voz visível só no modo falando (entra e sai suave)
let trabK = 0;   // 0..1: pulsação dos anéis só no modo trabalhando (entra e sai suave)
const respEl = document.querySelector('#aneisfundo .resp'), ondasEl = document.querySelector('#aneisfundo .ondas'), ondasInEl = document.querySelector('#aneisfundo .ondasIn');
let voltando = false;
controls.addEventListener('start', ()=>{ voltando = false; });   // se o usuário pegar o modelo, cancela o retorno
const _sp = new THREE.Spherical(), _s0 = new THREE.Spherical(), _off = new THREE.Vector3();
function voltarFrente(){ if(inicio) voltando = true; }
let escuta=false, pulso=1, falando=false, trabalhando=false, escutaK=0, baseFala=false, baseEsc=false, speakExt=false, speakPrev=false;   // escutaK: escuta suavizada (0..1), evita saltos entre modos
function modo(m){ // 'repouso' | 'escuta' | 'fala' | 'manual'
  if(m!=='manual') voltarFrente();
  auto=false; trabalhando=false; escuta=baseEsc=(m==='escuta'); falando=baseFala=(m==='fala');
  if(falando){ silProx=0; silRest=0; if(vida) vida.prox=0; }   // começa a falar já e olha para a frente
  if(vida) vida.prox = Math.min(vida.prox, performance.now()/1000 + 0.4);   // novo alvo do olhar logo, e a cabeça chega suavemente
  bRep.classList.toggle('on',m==='repouso'); if(m!=='manual') bFrag.classList.remove('on'); bEsc.classList.toggle('on',m==='escuta'); bFal.classList.toggle('on',m==='fala');
}
bRep.onclick=()=>{ modo('repouso'); alvoManual=0; bFrag.classList.remove('on'); };
bEsc.onclick=()=>{ modo('escuta'); alvoManual=0; bFrag.classList.remove('on'); };
bFal.onclick=()=>{ modo(falando ? 'repouso' : 'fala'); alvoManual=0; bFrag.classList.remove('on'); };
bFrag.onclick=()=>{
  modo('manual'); alvoManual = alvoManual===1 ? 0 : 1;
  bFrag.classList.toggle('on', alvoManual===1);
  trabalhando = alvoManual===1;
  if(!trabalhando) voltarFrente();
};
document.getElementById('bFundo').onclick=()=>{fundoAtual=(fundoAtual+1)%hues.length;document.getElementById('palco').style.filter='hue-rotate('+hues[fundoAtual]+'deg)'};
document.getElementById('bReset').onclick=()=>{if(inicio){camera.position.copy(inicio.pos);controls.target.copy(inicio.alvo);controls.update()}};

// ---------- fala: sílabas simuladas (abre e fecha a boca como numa conversa) ----------
// Para ligar numa voz de verdade depois: defina window.nivelFala = () => número de 0 a 1 (volume da voz).
let falaNivel = 0, silT0 = 0, silDur = 0.18, silAmp = 0, silProx = 0, silRest = 0;
// ---------- ligação com o Jarvis (volume real da voz / microfone / mouse) ----------
let extLvl=0, extT=-1e9, extMic=0, extMicT=-1e9, mouseX=0, mouseY=0, mouseT=-1e9, lvlSuave=0;
function extFresh(agora){ return (agora-extT)<0.45; }

// ---------- transformação em emoji branco feito de PARTÍCULAS (2 s): rosto vira poeira, as partículas formam o emoji e se dispersam; sem núcleo ----------
const EMO_DUR = 2.0, EMO_TAM = 0.32;
let emo = null, emoQuad = null, emoNucK = 1;
const emoGeo = {}, _em1 = new THREE.Vector3(), _em2 = new THREE.Vector3();
const EMO_V = `attribute vec3 aRnd; attribute float aB; uniform float uReveal,uSz,uK,uTime; varying float vB,vA;
void main(){
  float d = aRnd.x*0.50;
  float t = clamp((uReveal-d)/0.50,0.0,1.0); t = t*t*(3.0-2.0*t);
  vec3 far = vec3((aRnd.y-0.5)*1.7,(aRnd.z-0.5)*1.7,(fract(aRnd.x*7.3)-0.5)*0.5);
  vec3 p = mix(far, vec3(position.xy,0.0), t);
  p.xy += vec2(sin(uTime*3.0+aRnd.x*40.0), cos(uTime*2.6+aRnd.y*40.0))*0.004;
  vec4 mv = modelViewMatrix*vec4(p,1.0);
  gl_Position = projectionMatrix*mv;
  gl_PointSize = max(1.6, uSz*(0.75+0.5*aRnd.z)*uK/(-mv.z));
  vB = aB; vA = t;
}`;
const EMO_F = `varying float vB,vA;
void main(){
  float d = length(gl_PointCoord-0.5); if(d>0.5) discard;
  float a = smoothstep(0.5,0.12,d)*vA;
  gl_FragColor = vec4(vec3(0.62+0.38*vB), a*(0.40+0.60*vB));
}`;
function emojiGeometria(chr){
  if(emoGeo[chr]) return emoGeo[chr];
  const c=document.createElement('canvas'); c.width=c.height=256;
  const x=c.getContext('2d');
  x.font='200px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
  x.textAlign='center'; x.textBaseline='middle'; x.fillText(chr,128,138);
  const d=x.getImageData(0,0,256,256).data;
  let mx=0.2;
  for(let i=0;i<d.length;i+=4){ if(d[i+3]>128){ const l=(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])/255; if(l>mx) mx=l; } }
  const ss=(a,b,v)=>{ const t=Math.min(1,Math.max(0,(v-a)/(b-a))); return t*t*(3-2*t); };
  const pos=[], rnd=[], br=[], step=2.4;
  for(let yy=0; yy<256; yy+=step) for(let xx=0; xx<256; xx+=step){
    const px=Math.max(0,Math.min(255,Math.floor(xx+(Math.random()-0.5)*step)));
    const py=Math.max(0,Math.min(255,Math.floor(yy+(Math.random()-0.5)*step)));
    const i=(py*256+px)*4;
    if(d[i+3]<128) continue;
    const l=(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])/255;
    const b=0.30+0.70*ss(0.12,0.85,Math.min(1,l/mx));          // corpo = branco; olhos/boca = poucas partículas escuras
    if(b<0.5 && Math.random()<0.75) continue;
    pos.push((px-128)/256, -(py-138)/256, 0); rnd.push(Math.random(),Math.random(),Math.random()); br.push(b);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('aRnd',new THREE.Float32BufferAttribute(rnd,3));
  g.setAttribute('aB',new THREE.Float32BufferAttribute(br,1));
  return emoGeo[chr]=g;
}
function iniciarEmoji(chr){
  if(emo || !vida || !chr) return;
  const g = emojiGeometria(chr);
  if(!g.getAttribute('position').count) return;
  if(!emoQuad){
    emoQuad = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms:{ uReveal:{value:0}, uSz:{value:0.004}, uK:UN.uK, uTime:U.uTime },
      vertexShader:EMO_V, fragmentShader:EMO_F,
      transparent:true, depthTest:false, depthWrite:false, blending:THREE.AdditiveBlending }));
    emoQuad.renderOrder = 10; emoQuad.frustumCulled = false; emoQuad.visible = false;
    scene.add(emoQuad);
  } else emoQuad.geometry = g;
  emo = { t0: performance.now()/1000 };
}
function desenharEmoji(agora, u, dt){
  const ativo = u>=0;
  emoNucK += ((ativo?0:1)-emoNucK)*(1-Math.exp(-dt*12));
  if(!ativo || !emoQuad || !vida) return;
  const ss=(a,b,v)=>{ const t=Math.min(1,Math.max(0,(v-a)/(b-a))); return t*t*(3-2*t); };
  const reveal = u<0.5 ? ss(0.10,0.34,u) : 1-ss(0.70,0.94,u);
  const oculto = u>0.30 && u<0.74;                       // o rosto some enquanto o emoji está formado
  vida.modelo.visible = !oculto; if(nuvem) nuvem.visible = !oculto;
  vida.modelo.updateMatrixWorld(true);
  _em1.set(0,0.19,0.02); vida.modelo.localToWorld(_em1);
  _em2.set(0,0.29,0.02); vida.modelo.localToWorld(_em2);
  const S = EMO_TAM*_em1.distanceTo(_em2)/0.10;
  emoQuad.position.copy(_em1); emoQuad.quaternion.copy(camera.quaternion);
  emoQuad.scale.setScalar(S);
  emoQuad.material.uniforms.uSz.value = S*0.0125;
  emoQuad.material.uniforms.uReveal.value = reveal;
  emoQuad.visible = reveal>0.001;
}

// boca natural: tira o ruído de fundo, curva suave (sílabas abrem mais, vogais fracas abrem pouco) e leve variação orgânica
function bocaDeNivel(v, agora){
  let g = Math.min(1, Math.max(0, (v-0.035)/0.46));
  let open = Math.pow(g, 0.72);
  open *= 0.90 + 0.10*Math.sin(agora*8.7+1.3)*Math.sin(agora*4.9);
  return Math.min(1, open*0.95);
}
function atualizarFala(agora){
  if(extFresh(agora)) return bocaDeNivel(extLvl, agora);
  if(typeof window.nivelFala === 'function'){ const v = Number(window.nivelFala()); return Math.max(0, Math.min(1, isFinite(v) ? v : 0)); }
  if(agora >= silProx){
    let folga;
    if(silRest > 0){ silRest--; folga = 0.01 + Math.random()*0.035; }                       // próxima sílaba da mesma palavra
    else{ silRest = Math.floor(Math.random()*4);                                              // palavra nova (1 a 4 sílabas)
          folga = Math.random()<0.14 ? 0.5+Math.random()*0.5 : 0.10+Math.random()*0.12; }    // às vezes respira
    silT0 = agora + folga; silDur = 0.13 + Math.random()*0.10;
    silAmp = Math.random()<0.12 ? 0.06 : 0.35 + Math.random()*0.65;                          // de vez em quando fecha os lábios (m, b, p)
    silProx = silT0 + silDur;
  }
  const u = (agora - silT0) / silDur;
  return (u>=0 && u<=1) ? silAmp*Math.pow(Math.sin(Math.PI*u),0.8) : 0;
}

// ---------- modo trabalhando: pupila vermelha + brilho/feixe nos olhos que respira ----------
// uOlhoK (0..1) = cor do olho, azul -> vermelho (~0,5 s para entrar e sair); uOlhoI (0..1) = intensidade do brilho, respira num ciclo de ~2,6 s.
// Além do shader (íris vermelha, miolo quente e luz na pele), existem os halos DOM (feixes), mas estão desligados (HALO_DOM=false): passavam por cima das pálpebras.
let olhoTrab = 0, olhosLoc = null;
const HALO_DOM = true;    // brilho óptico aditivo (screen) + feixe discreto individual em cada olho no modo trabalhando
const OLHO_TRAB = true;   // modo trabalhando: pupila/íris vermelha/dourada + brilho que pulsa; a luz transborda na pele pelo shader
const _ov = new THREE.Vector3();
// feixe único cruzando o nariz desligado para manter os feixes discretos por olho
const FEIXE_DOM = false;
const raio = document.createElement('div');
raio.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;mix-blend-mode:screen;opacity:0;will-change:transform,opacity;border-radius:50%;filter:blur(1.5px);'
  + 'background:linear-gradient(90deg,rgba(255,0,0,0) 0%,rgba(255,25,15,.80) 20%,rgba(255,110,80,1) 50%,rgba(255,25,15,.80) 80%,rgba(255,0,0,0) 100%);'
  + 'box-shadow:0 0 14px 4px rgba(255,20,10,.65),0 0 34px 10px rgba(255,0,0,.35);';
palco.appendChild(raio);
const feixes = [0,1].map(()=>{
  const d = document.createElement('div');
  d.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;mix-blend-mode:screen;opacity:0;will-change:transform,opacity;';
  d.innerHTML = '<div style="position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,rgba(255,220,130,.38) 0%,rgba(255,85,20,.26) 24%,rgba(220,15,5,.10) 52%,rgba(200,0,0,0) 76%)"></div>'
    + '<div style="position:absolute;left:0;right:0;top:50%;height:2.5px;margin-top:-1.25px;border-radius:999px;filter:blur(0.6px);background:linear-gradient(90deg,rgba(255,0,0,0) 0%,rgba(255,45,10,.35) 24%,rgba(255,225,140,.80) 50%,rgba(255,45,10,.35) 76%,rgba(255,0,0,0) 100%);box-shadow:0 0 8px 1px rgba(255,45,10,.38);"></div>';
  palco.appendChild(d); return d;
});
// acha o centro de cada olho: divide os vértices da malha dos olhos em esquerdo/direito (pela posição no mundo) e tira a média de cada lado
function calcOlhosLoc(o){
  const pos = o && o.geometry && o.geometry.attributes && o.geometry.attributes.position; if(!pos) return;
  o.updateMatrixWorld(true);
  const w = new THREE.Vector3(), p = new THREE.Vector3(), n = pos.count;
  let mx = 0;
  for(let i=0;i<n;i++){ w.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld); mx += w.x; }
  mx /= n;
  const acc = [new THREE.Vector3(), new THREE.Vector3()], cnt = [0,0];
  for(let i=0;i<n;i++){ p.fromBufferAttribute(pos,i); w.copy(p).applyMatrix4(o.matrixWorld); const k = w.x < mx ? 0 : 1; acc[k].add(p); cnt[k]++; }
  if(cnt[0] && cnt[1]){
    olhosLoc = [acc[0].multiplyScalar(1/cnt[0]), acc[1].multiplyScalar(1/cnt[1])];
    // tamanho da pupila: fração da distância típica (mediana) dos pontos de cada olho até o centro dele. Para pupila maior/menor, mude PUPILA_F.
    const PUPILA_F = 0.50, ds = [];
    for(let i=0;i<n;i++){ p.fromBufferAttribute(pos,i); w.copy(p).applyMatrix4(o.matrixWorld); ds.push(p.distanceTo(olhosLoc[w.x < mx ? 0 : 1])); }
    ds.sort((a,b)=>a-b);
    U.uOlhoC0.value.copy(olhosLoc[0]); U.uOlhoC1.value.copy(olhosLoc[1]);
    U.uOlhoR.value = ds[Math.floor(ds.length/2)]*PUPILA_F;
    // centros e raio da pupila no espaço do mundo: alimentam a luz vermelha que transborda na pele (todas as peças)
    U.uOlhoW0.value.copy(olhosLoc[0]).applyMatrix4(o.matrixWorld);
    U.uOlhoW1.value.copy(olhosLoc[1]).applyMatrix4(o.matrixWorld);
    U.uOlhoRW.value = U.uOlhoR.value * o.matrixWorld.getMaxScaleOnAxis();
    // sentido horizontal do olho (para o feixe): o eixo local em que o olho é mais largo
    const sv = [0,0,0];
    for(let i=0;i<n;i++){ p.fromBufferAttribute(pos,i); const c = olhosLoc[w.copy(p).applyMatrix4(o.matrixWorld).x < mx ? 0 : 1]; sv[0]+=(p.x-c.x)*(p.x-c.x); sv[1]+=(p.y-c.y)*(p.y-c.y); sv[2]+=(p.z-c.z)*(p.z-c.z); }
    const ia = (sv[0]>=sv[1] && sv[0]>=sv[2]) ? 0 : (sv[1]>=sv[2] ? 1 : 2);
    U.uOlhoAx.value.set(ia===0?1:0, ia===1?1:0, ia===2?1:0);
  }
}
function atualizarOlhosTrab(agora, dt){
  olhoTrab += ((trabalhando?1:0)-olhoTrab)*(1-Math.exp(-dt*6));              // ~0,5 s para ir e voltar
  const resp = 0.5 + 0.5*Math.sin(agora*(Math.PI*2/2.6) - Math.PI/2);        // respiração lenta, ciclo de 2,6 s
  const inten = olhoTrab*(0.85 + 0.15*resp);                                  // quase no máximo o tempo todo, com pulso leve por cima
  U.uOlhoK.value = OLHO_TRAB ? olhoTrab : 0; U.uOlhoI.value = OLHO_TRAB ? inten : 0;
  const vis = inten*(1-U.uProg.value);
  if(!(HALO_DOM || FEIXE_DOM) || !olhosLoc || !vida || !vida.olho || vis < 0.01){ for(const f of feixes) f.style.opacity = 0; raio.style.opacity = 0; return; }
  const o = vida.olho; o.updateMatrixWorld(true);
  const Mv = camera.matrixWorldInverse, piv = U.uPivV.value, rot = U.uRotV.value, pts = [];
  for(let i=0;i<2;i++){
    _ov.copy(olhosLoc[i]).applyMatrix4(o.matrixWorld).applyMatrix4(Mv);   // espaço da câmera
    _ov.sub(piv).applyMatrix3(rot).add(piv);                              // mesma rotação de cabeça que o shader aplica
    _ov.applyMatrix4(camera.projectionMatrix);
    pts.push([(_ov.x*0.5+0.5)*innerWidth, (-_ov.y*0.5+0.5)*innerHeight]);
  }
  const sp = Math.hypot(pts[0][0]-pts[1][0], pts[0][1]-pts[1][1]);
  const ang = Math.atan2(pts[1][1]-pts[0][1], pts[1][0]-pts[0][0]);
  const R = sp*0.30*(0.90 + 0.30*inten);                                       // halo suave + feixe óptico discreto por olho
  const pisca = Math.max(0, Math.min(1, o.scale.y/(vida.escY||1)));            // some junto com a piscada
  const tremor = 0.94 + 0.06*Math.sin(agora*18)*Math.sin(agora*6.7);
  const op = Math.min(0.88, vis*0.80*pisca*tremor).toFixed(3);
  feixes.forEach((f,i)=>{
    if(!HALO_DOM){ f.style.opacity = 0; return; }
    f.style.width = f.style.height = (2*R)+'px';
    f.style.transform = 'translate('+(pts[i][0]-R)+'px,'+(pts[i][1]-R)+'px) rotate('+ang+'rad)';
    f.style.opacity = op;
  });
  // feixe horizontal: passa pelos dois olhos, mais longo, grosso e forte quanto maior a intensidade; tremula levemente e some junto com a piscada
  if(FEIXE_DOM){
    const cx = (pts[0][0]+pts[1][0])/2, cy = (pts[0][1]+pts[1][1])/2;
    const ang = Math.atan2(pts[1][1]-pts[0][1], pts[1][0]-pts[0][0]);
    const L = sp*(1.7+1.0*inten), H = Math.max(3, sp*0.05*(0.7+0.9*inten));
    const tremor = 0.92 + 0.08*Math.sin(agora*21) * Math.sin(agora*7.3);
    raio.style.width = L+'px'; raio.style.height = H+'px';
    raio.style.transform = 'translate('+(cx-L/2)+'px,'+(cy-H/2)+'px) rotate('+ang+'rad)';
    raio.style.opacity = Math.min(1, vis*pisca*tremor*1.05).toFixed(3);
  }
}

let ultimo = performance.now()/1000, _desenhado = 0;
(function loop(){
  requestAnimationFrame(loop);
  {
    const n = performance.now()/1000;
    // Rosto visível e descoberto roda a ~60 fps (2 fps quando outra janela está por cima; ~7 Hz quando oculto no modo orb)
    const _int = ((!rostoVisivel && !aguardaOrb && estado === modoDesejado) ? 0.15 : (LEVE ? (1/60 - 0.001) : 0));
    if(_int && n - _desenhado < _int) return;
    _desenhado = n;
  }
  const agora = performance.now()/1000, dt = Math.min(0.1, agora-ultimo); ultimo = agora;
  // orb -> rosto: o rosto começa a se formar quando o orb já está bem desmontado
  reconciliar();
  if(aguardaOrb && window.__orb && window.__orb.dis()>=0.5){ aguardaOrb=false; iniciarTrans('in'); }
  if(!rostoVisivel) return;   // rosto oculto (orb em cena): não desenha nada
  U.uTime.value = agora;
  let emoU = -1;
  if(emo){ emoU = (agora-emo.t0)/EMO_DUR; if(emoU>=1){ emo=null; emoU=-1; if(emoQuad) emoQuad.visible=false; if(vida) vida.modelo.visible=true; if(nuvem) nuvem.visible=true; } }
  speakExt = extFresh(agora) && extLvl > 0.03;          // a voz do Jarvis está tocando
  falando = baseFala || speakExt;
  escuta = baseEsc || ((agora-extMicT)<0.8 && !falando);  // microfone captando
  if(speakExt && !speakPrev) voltarFrente();
  speakPrev = speakExt;
  const alvo = emoU>=0 ? (emoU<0.72 ? 1 : 0) : (auto ? pCiclo(agora-cicloInicio) : (speakExt ? 0 : alvoManual));   // falando: o rosto se remonta
  const passo = emoU>=0 ? dt/0.5 : (auto ? 0.8 : (speakExt ? 1/1.1 : 1/3.2)) * dt;
  if(trans) atualizarTransicao(agora);   // durante a transição orb<->rosto o progresso é controlado por ela
  else { const p = U.uProg.value; U.uProg.value = p + Math.max(-passo, Math.min(passo, alvo-p)); }
  trabK += ((trabalhando?1:0)-trabK)*(1-Math.exp(-dt*3));
  if(respEl) respEl.style.opacity = (0.75 + 0.25*Math.sin(agora*1.05)*trabK).toFixed(3);
  if(ondasEl) ondasEl.style.opacity = trabK.toFixed(3);
  if(ondasInEl) ondasInEl.style.opacity = escutaK.toFixed(3);
  falK += ((falando?1:(escuta?0.55:0))-falK)*(1-Math.exp(-dt*4));
  {
    // nível do que "ouve": para ligar um microfone de verdade, defina window.nivelEscuta = () => número de 0 a 1
    let amb = 0;
    if(escuta){
      if(typeof window.nivelEscuta === 'function'){ const v = Number(window.nivelEscuta()); amb = isFinite(v) ? Math.max(0,Math.min(1,v)) : 0; }
      else amb = 0.30 + 0.32*Math.abs(Math.sin(agora*2.3)*Math.sin(agora*0.9+1.0)) + 0.12*Math.sin(agora*5.1)*Math.sin(agora*0.5);
    }
    const alvoEq = falando ? falaNivel : amb;
    eqNivel += (alvoEq-eqNivel)*(1-Math.exp(-dt*12));
  }
  // pulsar suave enquanto escuta
  // fala: a boca segue as sílabas (abre rápido, fecha um pouco mais devagar); fora do modo falando ela fecha sozinha
  const fAlvo = falando ? atualizarFala(agora) : 0;
  falaNivel += (fAlvo-falaNivel)*(1-Math.exp(-dt*(fAlvo>falaNivel ? 30 : 18)));
  U.uFala.value = falaNivel;
  escutaK += ((escuta?1:0)-escutaK)*(1-Math.exp(-dt*2.5));   // entra/sai do modo escutando aos poucos
  const alvoP = 1 + 0.035*escutaK*Math.sin(agora*4.5) + 0.03*falaNivel;
  pulso += (alvoP-pulso)*Math.min(1,dt*8);
  renderer.toneMappingExposure = 1.1 + 0.15*escutaK*(0.5+0.5*Math.sin(agora*4.5)) + 0.12*falaNivel;
  atualizarVida(agora, dt);
  // modo trabalhando: o modelo gira devagar sozinho (arrastar continua funcionando)
  controls.autoRotate = false; controls.autoRotateSpeed = 1.44;   // rosto não gira sozinho (arrastar continua funcionando)
  if(voltando && inicio && (!trabalhando || speakExt)){
    _off.copy(camera.position).sub(controls.target); _sp.setFromVector3(_off);
    _off.copy(inicio.pos).sub(inicio.alvo); _s0.setFromVector3(_off);
    let d = _s0.theta-_sp.theta; d = Math.atan2(Math.sin(d),Math.cos(d));   // caminho mais curto
    const k = 1-Math.exp(-dt*2.2);
    _sp.theta += d*k; _sp.phi += (_s0.phi-_sp.phi)*k; _sp.radius += (_s0.radius-_sp.radius)*k;
    _off.setFromSpherical(_sp); camera.position.copy(controls.target).add(_off);
    if(Math.abs(d)<0.002 && Math.abs(_s0.phi-_sp.phi)<0.002) voltando = false;
  }
  controls.update();
  uniformesCabeca();
  atualizarOlhosTrab(agora, dt);
  desenharEmoji(agora, emoU, dt);
  renderer.render(scene,camera);
})();

// ---------- API para o Jarvis (postMessage) ----------
function aplicarEstado(st){
  switch(st){
    case 'speaking':  modo('fala'); alvoManual=0; bFrag.classList.remove('on'); break;
    case 'listening': modo('escuta'); alvoManual=0; bFrag.classList.remove('on'); break;
    case 'thinking':  modo('repouso'); alvoManual=0; bFrag.classList.remove('on'); break;
    case 'executing': modo('manual'); alvoManual=0; trabalhando=true; bFrag.classList.add('on'); break;   // só no modo trabalhando: íris robótica vermelha/dourada e brilho pulsante
    default:          modo('repouso'); alvoManual=0; bFrag.classList.remove('on');
  }
}
window.nivelEscuta = ()=>{
  const a = performance.now()/1000;
  if(a-extMicT<0.8) return Math.min(1, 0.10+extMic*1.5);
  return 0.30 + 0.32*Math.abs(Math.sin(a*2.3)*Math.sin(a*0.9+1.0));
};
addEventListener('message', e=>{
  const d = e.data;
  if(!d || d.__jarvis!==1 || e.source!==parent) return;
  const agora = performance.now()/1000;
  switch(d.cmd){
    case 'state': aplicarEstado(d.v); break;
    case 'emoji': iniciarEmoji(String(d.v||'🙂')); break;
    case 'level': extLvl = Math.max(0,Math.min(1,+d.v||0)); extT = agora; break;
    case 'listenLevel': extMic = Math.max(0,Math.min(1,+d.v||0)); extMicT = agora; break;
    case 'listen': if(d.v===false){ extMicT=-1e9; if(baseEsc) aplicarEstado('idle'); } else aplicarEstado('listening'); break;
    case 'mouse': mouseX = Math.max(-1,Math.min(1,+d.x||0)); mouseY = Math.max(-1,Math.min(1,+d.y||0)); mouseT = agora; break;
  }
});
// o rosto olha para o mouse quando ele passa perto (usa o próprio mouse da página; o Jarvis ainda pode enviar 'mouse' por postMessage)
addEventListener('pointermove', e=>{
  mouseX = Math.max(-1,Math.min(1, e.clientX/innerWidth*2-1));
  mouseY = Math.max(-1,Math.min(1, e.clientY/innerHeight*2-1));
  mouseT = performance.now()/1000;
});
document.body.classList.toggle('demo', location.hash==='#demo');

// ---------- transição orb <-> rosto ----------
const orbCv = document.getElementById('c');   // canvas do orb: fica oculto enquanto o rosto está ativo
const OPACIDADE_ROSTO_ATIVO = 1.0; // rosto totalmente visível quando o modo rosto está ativado
function mostrarRosto(v){
  rostoVisivel=v; palco.style.display = v ? 'block' : 'none';
  if(!v){ cena.style.opacity = 0; orbCv.style.visibility = ''; }
}
function iniciarTrans(tipo){
  trans = { tipo, t0: performance.now()/1000, orbDone:false };
  if(tipo==='out') orbCv.style.visibility = '';   // voltando para a bola: o orb pode reaparecer
  if(tipo==='in'){
    // se o Jarvis já está trabalhando quando o rosto começa a se formar, o modo trabalhando não se perde
    if(trabalhando){ modo('manual'); trabalhando = true; bFrag.classList.add('on'); }
    else aplicarEstado('idle');                               // rosto em repouso, olhando de frente
    if(inicio){ camera.position.copy(inicio.pos); controls.target.copy(inicio.alvo); controls.update(); }
    U.uProg.value = P0; cena.style.opacity = 0; mostrarRosto(true);
  }
}
function atualizarTransicao(agora){
  const T = trans, dur = T.tipo==='in' ? DUR_IN : DUR_OUT;
  const u = Math.min(1,(agora-T.t0)/dur), e = u*u*(3-2*u);
  if(T.tipo==='in'){
    U.uProg.value = P0*(1-e);                                 // desfragmentado -> rosto montado
    cena.style.opacity = Math.min(OPACIDADE_ROSTO_ATIVO,u/0.22);
  } else {
    U.uProg.value = e;                                        // rosto montado -> poeira
    cena.style.opacity = OPACIDADE_ROSTO_ATIVO * (1 - sstep(0.55,1.0,u));
    if(!T.orbDone && u>=0.45){ T.orbDone=true; window.__orb.reassemble(); }   // o orb se monta enquanto o rosto some
  }
  if(u>=1){
    if(T.tipo==='in'){ estado='rosto'; U.uProg.value=0; cena.style.opacity=OPACIDADE_ROSTO_ATIVO; orbCv.style.visibility='hidden'; }   // rosto pronto: o orb não aparece mais
    else { estado='orb'; U.uProg.value=1; mostrarRosto(false); }
    trans=null;
  }
}
// ===== ligação com o avatar =====
// O avatar (bola) avisa o modo: 'normal' = rosto aparece; 'repouso' = volta a ser a bola. Painéis, sons e chamada ao Jarvis continuam sendo do avatar.
window.__rostoModo = m => { modoDesejado = (m==='normal') ? 'normal' : 'repouso'; };
function reconciliar(){
  if(!window.__orb) return;
  if(estado==='orb' && modoDesejado==='normal' && rostoPronto && !trans && window.__orb.dis()<0.01){
    estado='paraRosto'; aguardaOrb=true;
    window.__orb.disassemble();                                  // a bola desmonta (com o som) e o rosto se forma em seguida
  } else if(estado==='paraRosto' && aguardaOrb && modoDesejado==='repouso'){
    aguardaOrb=false; estado='orb'; window.__orb.reassemble();   // desistiu antes do rosto começar: a bola se monta de volta
  } else if(estado==='rosto' && modoDesejado==='repouso' && !trans){
    estado='paraOrb'; iniciarTrans('out');                       // rosto desmonta e vira a bola
  }
}
// duplo clique no rosto = mesmo gesto do duplo clique na bola (liga/desliga a conversa)
cena.addEventListener('dblclick', ()=>{
  const oM = window.__orbModo; if(!oM) return;
  oM.modo(oM.info().modo==='normal' ? 'repouso' : 'normal');
  try{ parent.postMessage({__jarvis_call:1},'*'); }catch(e){}
});
// sintetizador de voz: com o rosto na tela, ele se posiciona logo abaixo da cabeça (e não da bola)
(function(){
  const g0 = window.__orb && window.__orb.geom; if(!g0) return;
  window.__orb.geom = () => {
    const g = g0(), op = +cena.style.opacity || 0;
    if(!rostoVisivel || op<=0.01) return g;
    const queixo = innerHeight*0.56;                              // altura do queixo do rosto na tela
    return { cx: innerWidth/2, cy: queixo - g.R*1.04, R: g.R, k: g.k, vis: Math.max(g.vis, op) };
  };
})();

})();
