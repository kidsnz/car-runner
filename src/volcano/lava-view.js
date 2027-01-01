import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../config.js';
import { road } from '../bend.js';

// 火山の主役の絵：落ちる印・噴石・マグマの塊・溶岩流・遠くの噴火。ルールは volcano-run.js
// 動きは全部 run.t と o.id だけで決まる。同じ種類の物は1回の描画にまとめ、数は最初に決めて使い回す。
const clamp = (k, a = 0, b = 1) => Math.min(b, Math.max(a, k)), smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const mix = (a, b, k) => a + (b - a) * k;
const slam = (k) => { const c = clamp(k) - 1; return 1 + c * c * (2.7 * c + 1.7); };
const hash = (a, b = 0) => { let t = Math.imul((a | 0) + 0x6d2b79f5 ^ Math.imul(b + 11, 0x9e3779b1), 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const G = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };

const VENT = { x: 0, y: 13, z: -290 };   // 噴火口
const FLIGHT = 0.3;                      // 印が出るより、これだけ早く火口を飛び立つ（秒）
const FALL = 4.9, LIP = { x: 8.9, y: 3.9, run: 2.7 }; // 溶岩流：滝の長さ・こぼれる口
const MAX = { rock: 6, lava: 8, decal: 40, wall: 12, flow: 4, bits: 360, puffs: 190, plume: 84 };

// --- 影絵具（GLSL） ---
const NOISE = /* glsl */`
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec2 cells(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; // 近い順に2つ。差が割れ目
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h22(i+g)-f; float d=dot(r,r); if(d<a){b=a;a=d;} else if(d<b) b=d; }
  return sqrt(vec2(a,b)); }
vec3 heat(float t){ t=clamp(t,0.,1.); // 冷えた殻 → 白熱
  vec3 c=mix(${G('#2a1a20')},${G('#8a1a08')},smoothstep(0.,.18,t));
  c=mix(c,${G('#f04a0c')},smoothstep(.15,.36,t)); c=mix(c,${G('#ff8a1c')},smoothstep(.34,.55,t));
  c=mix(c,${G('#ffc53a')},smoothstep(.52,.75,t)); return mix(c,${G('#fff6cf')},smoothstep(.74,1.,t)); }`;
const FLATN = 'vec3 n=normalize(cross(dFdx(vView),dFdy(vView))); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); float lit=dot(n,up);';
const bendU = () => { const { bendSize, bendPhase } = THREE.ShaderLib.basic.uniforms; return bendSize ? { bendSize, bendPhase } : {}; };
const clock = { value: 0 };
/** 道なりに曲がる自前の材料。vert は vec3 transformed を作り、frag は color と a（濃さ）と add（1 なら足し算の光）を決める */
function paint(head, vert, frag, more = {}, uniforms = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: clock, ...bendU(), ...uniforms }, side: THREE.DoubleSide, fog: false,
    vertexShader: `#include <common>\n#include <clipping_planes_pars_vertex>\nuniform float uT; varying vec3 vView; ${head}\n${NOISE}\nvoid main(){ vec3 transformed=position; ${vert}\n#include <project_vertex>\n vView=mvPosition.xyz; }`,
    fragmentShader: `uniform float uT; varying vec3 vView; ${head.replace(/attribute[^;]*;/g, '')}\n${NOISE}\nvoid main(){ vec3 color=vec3(1.); float a=1.,add=0.; ${frag}\n gl_FragColor=vec4(color,1.);\n#include <colorspace_fragment>\n gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add)); }`,
    ...more,
  });
}
const CLEAR = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const FAR = { defines: { NO_BEND: '' } };

// --- 形 ---
/** 角ばった岩。辺の一部だけが「割れ目」になる（edge：その辺までの近さ） */
function crag(seed, [w, h, d], cracked, detail = 1, at = [0, 0, 0], tilt = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), key = (x) => Math.round(x * 500);
  const cuts = Array.from({ length: 7 }, (_, i) => new THREE.Vector4(...new THREE.Vector3(hash(seed, i) - 0.5, hash(seed, i + 20) - 0.5, hash(seed, i + 40) - 0.5).normalize(), 0.62 + hash(seed, i + 60) * 0.2));
  const ids = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const id = Math.imul(key(v.x), 73856093) ^ Math.imul(key(v.y), 19349663) ^ Math.imul(key(v.z), 83492791); ids.push(id);
    v.multiplyScalar(0.84 + hash(id, seed) * 0.34);
    for (const c of cuts) { const over = v.x * c.x + v.y * c.y + v.z * c.z - c.w; if (over > 0) v.set(v.x - c.x * over, v.y - c.y * over, v.z - c.z * over); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()), m = g.boundingBox.getCenter(new THREE.Vector3());
  g.translate(-m.x, -m.y, -m.z).scale(w / s.x, h / s.y, d / s.z).rotateZ(tilt).translate(...at);
  const edge = [], col = [], A = new THREE.Color('#2b2027'), B = new THREE.Color('#56444c'), c = new THREE.Color();
  for (let f = 0; f < p.count; f += 3) {
    const hot = [0, 1, 2].map((k) => { const a = ids[f + (k + 1) % 3], b = ids[f + (k + 2) % 3]; return hash(Math.min(a, b) ^ Math.imul(Math.max(a, b), 31), seed) < cracked ? 0 : 1; });
    for (let k = 0; k < 3; k++) edge.push(...[0, 1, 2].map((j) => (j === k ? 1 : 0) + hot[j] * 9));
    c.copy(A).lerp(B, hash(ids[f] ^ ids[f + 1] ^ ids[f + 2], 5)); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.computeVertexNormals();
  return g;
}
const tint = (g, hex, vary = 0.1, seed = 1) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, col = [], c = new THREE.Color(); for (let f = 0; f < n; f += 3) { c.set(hex).offsetHSL(0, 0, (hash(f, seed) - 0.5) * vary); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b); } q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(9), 3)); q.deleteAttribute('uv'); return q; };

export function createLavaView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3(), s3 = new THREE.Vector3(), axis = new THREE.Vector3(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), ID = new THREE.Quaternion();
  const pools = [];
  /** 同じ形をまとめて描く。put(位置・向き・大きさ・4つの数) */
  const pool = (geo, material, max, order = 0, shadow = false) => {
    const mesh = new THREE.InstancedMesh(geo.clone(), material, max), data = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    data.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.setAttribute('aI', data); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.castShadow = shadow; mesh.count = 0; root.add(mesh);
    const p = {
      mesh, max, n: 0,
      put(x, y, z, sx, sy, sz, rot, a, b, c, d) {
        if (p.n >= max) return;
        mesh.setMatrixAt(p.n, m4.compose(w.set(x, y, z), rot || ID, s3.set(sx, sy, sz))); data.setXYZW(p.n++, a, b, c, d);
      },
      done() { mesh.count = p.n; mesh.visible = p.n > 0; if (p.n) mesh.instanceMatrix.needsUpdate = data.needsUpdate = true; p.n = 0; },
    };
    pools.push(p); return p;
  };

  // 岩（割れ目が光る）：aI.x = 熱さ
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  stone.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 edge; attribute vec4 aI; varying vec3 vEdge; varying vec4 vI; varying vec3 vP;\nvoid main() { vEdge=edge; vI=aI; vP=position;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vEdge; varying vec4 vI; varying vec3 vP;\n${NOISE}\nvoid main() {`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float wide=(.035+.10*vn(vP*2.3+vI.y))*(.65+.5*vI.x); float e=min(vEdge.x,min(vEdge.y,vEdge.z));
        float seam=1.-smoothstep(wide*.6,wide,e), warmth=1.-smoothstep(wide*.5,wide+.34,e);
        totalEmissiveRadiance += vColor.rgb*.42 + heat(.25+.75*vI.x)*seam*(.35+1.1*vI.x) + ${G('#ff4a10')}*warmth*vI.x*.42 + ${G('#ff5a18')}*vI.z;`);
  };
  stone.customProgramCacheKey = () => 'lava-stone';
  const rocks = [[3, 0.36], [8, 0.42], [21, 0.34], [34, 0.4]].map(([seed, k]) => pool(crag(seed, [2.55, 2.35, 2.8], k), stone, MAX.rock, 0, true));
  const shade = new THREE.MeshDepthMaterial(); // 空にある間は、道に影を落とさない（関係ない車線に影が出て紛らわしい）
  shade.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 aI;\nvoid main() {').replace('#include <project_vertex>', 'transformed *= 1.0 - aI.w;\n#include <project_vertex>'); };
  for (const r of rocks) r.mesh.customDepthMaterial = shade;
  // 落ちた所：めくれた路面
  const slabs = []; for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + hash(i, 3) * 0.3, s = 0.4 + hash(i, 4) * 0.35; slabs.push(tint(new THREE.TetrahedronGeometry(1).scale(s, s * 0.75, s * 0.8).rotateY(hash(i, 5) * 6).rotateX(-0.4).translate(Math.cos(a) * 1.22, 0.05, Math.sin(a) * 1.62), i % 3 ? '#7d7080' : '#5c505e', 0.08, i)); }
  const rim = pool(mergeGeometries(slabs.map((g) => { g.deleteAttribute('normal'); g.computeVertexNormals(); return g; })), stone, MAX.lava, 0, true);
  // 溶岩流のこぼれ口（道の外の岩）
  const ledge = pool(mergeGeometries([crag(51, [4.6, 5.6, 4.4], 0.3, 1, [11.4, 1.7, 0]), crag(52, [3, 5.6, 2.7], 0.34, 1, [9.7, 1.9, -3], 0.12), crag(53, [2.9, 5, 2.6], 0.34, 1, [9.6, 1.5, 3], 0.1), crag(54, [2.2, 2, 3], 0.4, 1, [8.6, 0.3, 0.3])]), stone, MAX.flow, 0, true);

  // --- 路面：印・矢印・ひび・照り返し（1枚の板に、種類ごとの絵） ---
  // aI = 種類, 進み, 半分の幅, 半分の長さ
  const decal = pool(new THREE.PlaneGeometry(2, 2, 2, 8).rotateX(-Math.PI / 2), paint('attribute vec4 aI; varying vec4 vI; varying vec2 vP;', 'vI=aI; vP=position.xz*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));', /* glsl */`
    float k=vI.y; vec2 H=vI.zw;
    if(vI.x<.5){ // 印：外の輪＋縮む輪＋濃くなる影
      float r=length(vP/H), px=fwidth(r)*1.2, ang=atan(vP.y/H.y,vP.x/H.x);
      float R=mix(1.9,.62,k), ring=1.-smoothstep(.10,.10+px,abs(r-R)), rimr=1.-smoothstep(.07,.07+px,abs(r-.93));
      rimr*=.55+.45*step(.0,sin(ang*8.+uT*5.)); ring*=step(r,1.12)*smoothstep(0.,.1,k);
      float dark=(1.-smoothstep(.35,.9,r))*mix(.25,.8,k), g=max(ring,rimr);
      vec3 hot=mix(${G('#ff2a0c')},${G('#ffb030')},ring*.8+.2*sin(uT*18.)*k);
      color=mix(${G('#1c0a10')},hot,g); float fill=(1.-smoothstep(.8,1.,r))*.34; color=mix(mix(${G('#ff3a10')},color,step(.01,dark+g)),color,smoothstep(0.,.3,dark+g));
      a=max(max(dark,g),fill)*smoothstep(0.,.07,k);
    } else if(vI.x<1.5){ // 流れ込む矢印。左(-X)から右へ
      float u=vP.x+H.x, z=abs(vP.y); float c=fract((u+z*.62-uT*7.5)/1.7);
      float bar=smoothstep(.5,.56,c)*(1.-smoothstep(.94,1.,c)); vec2 e=H-abs(vP); float ed=min(e.x,e.y);
      float line=1.-smoothstep(.14,.2,ed); float g=max(bar*step(.35,e.y),line);
      color=mix(${G('#2a0a0c')},mix(${G('#ff3410')},${G('#ffb838')},bar*.75),g); a=mix(mix(.18,.62,k),.95,g)*step(0.,ed)*smoothstep(0.,.08,k);
    } else if(vI.x<2.5){ // ひび：k = 冷めた割合
      float r=length(vP/H), ang=atan(vP.y,vP.x), s=H.x*7.+vI.w; float j=vn(vec3(vP*1.7,s))*1.1;
      float n=9.; float cell=(ang+j*.55)/6.2832*n; float id=floor(cell); float l=.55+.45*h13(vec3(id,s,2.));
      float wd=(.075*(1.-r/l)+.012); float line=1.-smoothstep(wd*.6,wd,abs(fract(cell)-.5)*r*1.4);
      line*=step(r,l); float burn=1.-smoothstep(.25,.95,r+j*.12);
      color=mix(${G('#1d1218')},heat(mix(.8,.05,k)),line*(1.-k*.6)); a=max(burn*.62,line*.95);
    } else { // 照り返し：k = 明るさ
      float r=length(vP/H); color=mix(${G('#ff5a14')},${G('#ffc060')},(1.-r)*.5); a=pow(clamp(1.-r,0.,1.),1.7)*k; add=1.; }
    if(a<.004) discard;`, { ...CLEAR, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX.decal, 1);
  // 印の光の幕：路面の輪だけでは遠くで線になるので、立ち上がりを付ける。aI = 進み, 矢印の向き（0 なら輪）, 横, 強さ
  const wall = pool(mergeGeometries([new THREE.CylinderGeometry(1, 1, 1, 26, 1, true).translate(0, 0.5, 0)]), paint('attribute vec4 aI; varying vec4 vI; varying vec2 vU;', 'vI=aI; vU=uv;', /* glsl */`
    float h=vU.y, k=vI.x; float stripe=.55+.45*step(.5,fract(vU.x*13.+uT*.7));
    float foot=1.-smoothstep(.0,.13,h), body=pow(1.-h,1.6);
    color=mix(${G('#ff3a0e')},${G('#ffc04a')},foot*.7+body*.35+k*.2); a=(body*.72*stripe+foot*.95)*vI.w; add=.5;`, CLEAR), MAX.wall, 4);
  const sign = pool(new THREE.PlaneGeometry(2, 1, 1, 1).translate(0, 0.5, 0), paint('attribute vec4 aI; varying vec4 vI; varying vec2 vU;', 'vI=aI; vU=uv;', /* glsl */`
    float u=(vI.y>0.?1.-vU.x:vU.x)*vI.z*2., h=vU.y; float c=fract((u+abs(h-.5)*1.5-uT*7.5)/1.7);
    float bar=smoothstep(.45,.52,c)*(1.-smoothstep(.93,1.,c))*step(abs(h-.5),.42), foot=1.-smoothstep(0.,.1,h);
    color=mix(${G('#ff3a0e')},${G('#ffc04a')},bar); a=max(bar*.85,max(foot*.8,.13))*vI.w; add=.55;`, CLEAR), MAX.flow, 4);

  // --- 溶岩（塊・溜まり・冠・流れ） ---
  // crust = 冷えて殻になった割合（縁から）
  const LAVA = /* glsl */`
    ${FLATN}
    vec2 cc=cells(vQ.xz*1.15+vec2(0.,vI.w)); float gap=cc.y-cc.x, wob=vn(vec3(vQ.xz*1.3,uT*.8+vI.w));
    float cool=smoothstep(.10,.24,vCrust+wob*.34-.17-(1.-smoothstep(.02,.24,gap))*.55);
    float t=.44+.42*smoothstep(.25,.8,wob)+.16*lit-.08*vCrust+vBoost+.12*(1.-smoothstep(.03,.14,gap)); t=floor(t*9.+.5)/9.; t=mix(t,t+.1*lit,.6);
    vec3 shell=mix(${G('#2a1a20')},${G('#5a3034')},clamp(lit*.7,0.,1.)); color=mix(heat(t),shell+heat(.3)*.10,cool);`;
  const lavaHead = 'attribute vec4 aI; varying vec4 vI; varying vec3 vQ; varying float vCrust,vBoost;';
  const blob = pool(new THREE.IcosahedronGeometry(1, 3), paint(lavaHead, /* glsl */`
    vI=aI; vCrust=-.4; vBoost=.05; vec3 p=position; float j=vn(p*1.6+vec3(0.,uT*3.4,aI.w))-.5, i=vn(p*3.1-vec3(uT*2.6,0.,aI.w))-.5;
    transformed=p*(1.+j*.62+i*.3); vQ=transformed*1.6;`, LAVA), MAX.lava);
  const RINGS = 9, SEG = 30, disc = new THREE.RingGeometry(0.0001, 1, SEG, RINGS).rotateX(-Math.PI / 2);
  const pool7 = pool(disc, paint(lavaHead, /* glsl */`
    // aI = 広がり, 殻, 高さ, 種
    vI=aI; float r=length(position.xz), an=atan(position.z,position.x); vec2 dir=vec2(cos(an),sin(an));
    float sq=pow(pow(abs(dir.x),2.6)+pow(abs(dir.y),2.6),-1./2.6); float edge=.9+.17*vn(vec3(dir*2.1,aI.w))+.05*sin(an*7.+aI.w);
    vec2 xz=dir*r*sq*edge*vec2(1.5,3.5)*aI.x; float body=sqrt(max(0.,1.-pow(r,3.4)));
    float lump=vn(vec3(xz*.95,aI.w+uT*.5)); vec2 b=cells(xz*.62+aI.w); float beat=fract(uT*.7+aI.w); 
    transformed=vec3(xz.x,(body*(.26+.34*lump)*aI.z)+.02,xz.y); vQ=vec3(xz.x,0.,xz.y);
    vCrust=mix(-.3,smoothstep(.15,1.,r)*1.3,aI.y); vBoost=.02;`, LAVA), MAX.lava);
  const crownGeo = new THREE.CylinderGeometry(1, 1, 1, 22, 4, true).translate(0, 0.5, 0);
  const crown = pool(crownGeo, paint(lavaHead, /* glsl */`
    vI=aI; float h=position.y, an=atan(position.z,position.x), tooth=.35+.65*pow(vn(vec3(cos(an)*3.2,sin(an)*3.2,aI.w)),1.2)*1.5;
    transformed=vec3(position.x*(1.+h*h*.55),h*tooth,position.z*(1.+h*h*.3)); vQ=vec3(an*2.,h,h*2.)*1.2; vCrust=-.5; vBoost=.10-h*.16;`, LAVA), MAX.lava);
  const sheet = pool(new THREE.PlaneGeometry(1, 2, 34, 12).translate(0.5, 0, 0), paint(lavaHead, /* glsl */`
    // aI = 先までの長さ, 左右, 殻, 種。position.x = 0〜1（元→先）, y = -1〜1（幅）
    vI=aI; float F=aI.x, l=position.x*F, q=clamp(l/${FALL.toFixed(2)},0.,1.), on=max(0.,l-${FALL.toFixed(2)}), vv=position.y, d=F-l;
    vec2 c=vec2(${LIP.x.toFixed(2)}-${LIP.run.toFixed(2)}*q-on, ${LIP.y.toFixed(2)}*(1.-q*q)); vec2 nn=normalize(mix(vec2(-q*2.4,1.),vec2(0.,1.),smoothstep(.85,1.1,l/${FALL.toFixed(2)})));
    float side=vn(vec3(l*.9,vv>0.?3.:8.,aI.w)); float wide=mix(1.25,2.5,smoothstep(.35,1.15,l/${FALL.toFixed(2)}))*(.9+.16*side);
    float tip=.55+.45*vn(vec3(vv*2.2,aI.w,1.)); float round_=sqrt(clamp(1.-pow(1.-clamp(d/1.0,0.,1.),2.),0.,1.));
    float lump=vn(vec3(l*.9-uT*1.6,vv*2.6,aI.w)); float th=(.34+.20*lump+.30*exp(-pow((d-.95)/.6,2.)))*round_*sqrt(max(0.,1.-pow(abs(vv),3.2)));
    c+=nn*th; c.x+=(1.-tip)*1.0*smoothstep(1.6,0.,d)*step(${FALL.toFixed(2)},F)*(1.-.5*round_);
    transformed=vec3(c.x*aI.y,c.y+.02,vv*wide*mix(1.,.86,1.-round_)); vQ=vec3(l*1.0-uT*(1.-aI.z)*1.4,0.,vv*2.4);
    vCrust=mix(-.35,smoothstep(.45,1.,abs(vv))*.9+smoothstep(1.6,.2,d)*.35,aI.z); vBoost=.10*(1.-q)-.02;`, LAVA), MAX.flow);

  // 飛び散る粒：aI.x = 熱さ（0 なら石）, y = 石の明るさ
  const bits = pool(new THREE.IcosahedronGeometry(1, 0), paint('attribute vec4 aI; varying vec4 vI;', 'vI=aI;', `${FLATN}
    vec3 rock=mix(${G('#2c2128')},${G('#8d7f8e')},vI.y)*(.55+.6*max(0.,lit)); color=mix(rock,heat(vI.x+.12*lit),step(.02,vI.x));`), MAX.bits);
  // 煙・火の玉・光のにじみ：aI = 明るさ（煙）, 濃さ, 足し算, 熱さ
  const puffs = pool(new THREE.IcosahedronGeometry(1, 1), paint('attribute vec4 aI; varying vec4 vI; varying float vF; varying vec3 vN;', 'vI=aI; vN=normalize((viewMatrix*instanceMatrix*vec4(normalize(position),0.)).xyz);', `${FLATN}
    float face=clamp(dot(normalize(vN),normalize(-vView)),0.,1.); vec3 smoke=mix(${G('#3a2c34')},${G('#b8a4ac')},vI.x)*(.8+.3*lit);
    color=mix(smoke,heat(vI.w),step(.01,vI.w)); a=vI.y*mix(smoothstep(.0,.75,face),pow(face,2.2),vI.z); add=vI.z; if(a<.004) discard;`, CLEAR), MAX.puffs, 3);
  // 火の尾：+Y へ細くなる。aI = 種, 強さ
  const tail = pool(new THREE.CylinderGeometry(0.02, 1, 1, 12, 9, true).translate(0, 0.5, 0), paint('attribute vec4 aI; varying vec4 vI; varying float vH; varying vec3 vN;', /* glsl */`
    vI=aI; vH=position.y; float an=atan(position.z,position.x); float f=vn(vec3(cos(an)*1.6,sin(an)*1.6-aI.x,vH*4.-uT*9.));
    transformed.xz*=(.75+.6*f)*(1.+.25*sin(vH*3.1416)); transformed.y*=.8+.4*f; vN=normalize((viewMatrix*instanceMatrix*vec4(position.x,0.,position.z,0.)).xyz);`, /* glsl */`
    float face=abs(dot(normalize(vN),normalize(-vView))); color=heat(mix(1.,.34,pow(vH,.7))); a=(1.-smoothstep(.25,1.,vH))*(.35+.65*face)*vI.y; add=.55;`, CLEAR), MAX.lava * 2, 2);

  // --- 遠くの噴火（曲げない・霞ませない） ---
  const level = { value: 0 }, big = { value: 0 }, bolt = { value: -1 }, glare = { value: 0 }, ratio = { value: 1.78 };
  const far = (geo, material, order = 0) => { const m = new THREE.Mesh(geo, material); m.frustumCulled = false; m.renderOrder = order; root.add(m); return m; };
  const cone = new THREE.CylinderGeometry(11, 46, 24, 18, 4, true), cp = cone.attributes.position;
  for (let i = 0; i < cp.count; i++) { const an = Math.round(Math.atan2(cp.getZ(i), cp.getX(i)) * 50), y = cp.getY(i), k = 0.86 + hash(an === -157 ? 157 : an, Math.round(y)) * 0.3; cp.setXYZ(i, cp.getX(i) * k, y + (y > 11 ? (k - 1) * 14 : 0), cp.getZ(i) * k); }
  const mount = far(cone, paint('varying vec3 vP;', 'vP=position;', `${FLATN}
    float an=atan(vP.z,vP.x); float gl=smoothstep(2.,12.,vP.y+vn(vec3(an*6.,2.,1.))*4.); float vein=smoothstep(.80,.9,vn(vec3(an*7.,vP.y*.09-uT*.05,4.)));
    color=mix(${G('#2a1c26')},${G('#4a3040')},clamp(.4+lit*.5,0.,1.))+heat(.32+.25*uL)*(gl*(.18+.5*uL)+vein*(.35+.5*uL));`, FAR, { uL: level }));
  mount.material.fragmentShader = `uniform float uL;\n${mount.material.fragmentShader}`;
  mount.position.set(VENT.x, 7, VENT.z);
  const jet = far(new THREE.CylinderGeometry(1, 1, 1, 14, 18, true).translate(0, 0.5, 0), paint('uniform float uL,uB; varying float vH; varying vec3 vN;', /* glsl */`
    vH=position.y; float an=atan(position.z,position.x), f=vn(vec3(cos(an)*1.5,sin(an)*1.5+uT*.7,vH*5.-uT*4.5)), g=vn(vec3(cos(an)*3.,sin(an)*3.,vH*11.-uT*8.));
    float r=mix(3.2,8.5,uB)*(.55+vH*vH*1.5)*(.6+.7*f+.35*g); transformed=vec3(position.x*r,vH*(.82+.36*f)*mix(4.,mix(44.,104.,uB),uL),position.z*r);
    vN=normalize((viewMatrix*vec4(position.x,0.,position.z,0.)).xyz);`, /* glsl */`
    float face=abs(vN.z); color=heat(1.02-vH*.62-(1.-face)*.25); a=(1.-smoothstep(.55,1.,vH))*smoothstep(.0,.35,face)*smoothstep(.1,.35,uL); add=.25;`, { ...CLEAR, ...FAR }, { uL: level, uB: big }), 1);
  jet.position.set(VENT.x, VENT.y, VENT.z);
  // 噴煙：下から赤く照らされる
  const plume = pool(new THREE.IcosahedronGeometry(1, 1), paint('attribute vec4 aI; varying vec4 vI; varying float vY;', 'vI=aI; vY=(instanceMatrix*vec4(position,1.)).y;', `${FLATN}
    vec3 dark=mix(${G('#261b25')},${G('#75606c')},clamp(.4+.6*lit,0.,1.)); float under=clamp(.12-lit*.95,0.,1.);
    color=mix(dark,heat(.30),under*vI.x*.9)+heat(.26)*vI.x*vI.x*.22;`, FAR), MAX.plume);
  // 噴水の粒
  const spray = pool(new THREE.OctahedronGeometry(1, 0), paint('attribute vec4 aI; varying vec4 vI;', 'vI=aI;', 'color=heat(vI.x);', FAR), 130);
  // 火山雷
  const zig = []; for (let b = 0; b < 5; b++) {
    const side = b % 2 ? 1 : -1; const strand = (x, y, n, wd, sx) => { let px = x, py = y; for (let i = 0; i < n; i++) { const nx = px + (hash(b * 40 + i, n) - 0.5) * 13 + sx, ny = py - 5 - hash(b * 40 + i, 9) * 5, k = wd * (1 - i / n) + 0.25; zig.push([b, px - k, py, px + k, py, nx + k * 0.8, ny, nx - k * 0.8, ny]); px = nx; py = ny; if (i === 2 && wd > 0.7) strand(px, py, 4, 0.55, side * 5); } };
    strand(side * (12 + hash(b, 1) * 26), 92 - hash(b, 2) * 14, 7, 1.05, -side * 1.5);
  }
  const zg = new THREE.BufferGeometry(); zg.setAttribute('position', new THREE.Float32BufferAttribute(zig.flatMap(([, x0, y0, x1, y1, x2, y2, x3, y3]) => [x0, y0, 0, x1, y1, 0, x2, y2, 0, x0, y0, 0, x2, y2, 0, x3, y3, 0]), 3)); zg.setAttribute('which', new THREE.Float32BufferAttribute(zig.flatMap(([b]) => Array(6).fill(b)), 1));
  const bolts = far(zg, paint('attribute float which; uniform float uK; varying float vK;', 'vK=which; if(abs(which-uK)>.5) transformed=vec3(0.,-900.,0.);', `color=${G('#efe6ff')}; a=.95;`, { ...CLEAR, ...FAR }, { uK: bolt }), 2);
  bolts.position.set(VENT.x, 0, VENT.z + 34);
  // 大噴火の照り返し：画面全体にうすく足す
  const flood = far(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uG: glare, uR: ratio }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform float uG,uR; varying vec2 vP; void main(){ float r=length((vP-vec2(0.,.55))*vec2(uR,1.)*vec2(.62,.8)); gl_FragColor=vec4(mix(${G('#ffb060')},${G('#ff4a18')},clamp(r,0.,1.))*uG*(.35+.65*exp(-r*r*2.2)),1.); }`,
  }), 9);
  flood.onBeforeRender = (r, s, cam) => { ratio.value = cam.aspect || 1.78; };

  // --- 道の曲がり：飛んでくる物は、曲がらない火口から曲がった道へ渡るので、差を引いておく ---
  const STEP = 12, bendX = new Float32Array(27), bendY = new Float32Array(27);
  const readBend = () => { for (let i = 0; i < 27; i++) { const r = road(i * STEP); bendX[i] = r.x; bendY[i] = r.y; } };
  const bent = (list, d) => { const k = clamp(d / STEP, 0, 25.99), i = Math.floor(k); return mix(list[i], list[i + 1], k - i); };
  /** o が時刻 s に居る所（いまの車から見て）。v に入れる */
  const fly = (run, o, s) => {
    const t0 = o.fall.mark - FLIGHT, u = clamp((s - t0) / (o.fall.land - t0)), g = run.gapTo(o, s), rise = (o.type === 'magma' ? 30 : 25) + hash(o.id, 7) * 5, x1 = run.laneX(o.lane) + bent(bendX, g), y1 = (o.type === 'magma' ? 0.5 : 0.65) + bent(bendY, g);
    const near = 1 - (1 - u) ** 1.7, wide = (o.lane - 1) * 46 + (hash(o.id, 9) - 0.5) * 50; // 先に近くまで来て、最後は上から突っ込む
    v.set(mix(VENT.x, x1, near) + wide * 4 * u * (1 - u) * (1 - near * 0.55) , mix(VENT.y + 14, y1, u) + rise * 4 * u * (1 - u) * (1 - 0.35 * u), mix(VENT.z + 20, -g, near));
    v.z += run.dist() - run.dist(s); // 置いてきた煙は、道と一緒に流れる
    const d = -v.z; v.x -= bent(bendX, d); v.y -= bent(bendY, d);
    return u;
  };

  const hist = []; let last = null;
  /** 時刻 s の噴火の強さ */
  const power = (s) => { let k = 0.1; for (const e of hist) if (s > e.start) k = Math.max(k, (e.big ? 1 : 0.6) * smooth((s - e.start) / 0.45) * (1 - smooth((s - e.end) / 1.8))); return k; };
  const hugeness = (s) => { let k = 0; for (const e of hist) if (e.big && s > e.start) k = Math.max(k, smooth((s - e.start) / 0.7) * (1 - smooth((s - e.end) / 2.2))); return k; };

  const spinOf = (id, turn) => { axis.set(hash(id, 1) - 0.5, hash(id, 2) - 0.5, hash(id, 3) - 0.5).normalize(); return q.setFromAxisAngle(axis, turn); };
  const rest = (id) => q2.setFromAxisAngle(UP, Math.floor(hash(id, 4) * 2) * Math.PI + (hash(id, 5) - 0.5) * 0.5);
  /** 粒をまとめて飛ばす。n 個、age 秒目、速さ (横, 上, 前後) */
  const burst = (id, n, age, x, y, z, vx, vy, vz, size, hot, life, shade = 0.3) => {
    if (age < 0 || age > life) return;
    for (let i = 0; i < n; i++) {
      const a = hash(id, i * 7 + 100) * 6.283, r = 0.35 + 0.65 * hash(id, i * 7 + 101), up = vy * (0.4 + 0.8 * hash(id, i * 7 + 102)), gr = 24;
      let py = y + up * age - gr / 2 * age * age, ag = age; const T = (up + Math.sqrt(up * up + 2 * gr * y)) / gr;
      if (py < 0.08) { const b = age - T, u2 = up * 0.35; py = Math.max(0.08, 0.08 + u2 * b - gr / 2 * b * b); if (hot) ag = T; else ag = T + Math.min(b, (2 * u2) / gr); if (hot && b > 0.18) continue; } // 石は1回はねる。しぶきは消える
      const s = size * (0.45 + 0.9 * hash(id, i * 7 + 103)) * (1 - smooth((age / life - 0.6) / 0.4)); if (s < 0.01) continue;
      bits.put(x + Math.cos(a) * r * (vx * ag + 0.4), py, z + Math.sin(a) * r * (Math.abs(vz) * ag + 0.4), s, s * (hot ? 1.35 : 0.85), s, spinOf(id * 31 + i, age * 9 + i), hot ? hot * (1 - 0.35 * age / life) : 0, shade + 0.4 * hash(i, id), 0, 0);
    }
  };
  /** 突き破ったとき：車の前へ飛ぶ。side = 左右へ分ける強さ */
  const scatter = (o, x, n, age, hot, side, size) => {
    for (let i = 0; i < n; i++) {
      const h = (k) => hash(o.id * 13 + i, k), dir = i % 2 ? 1 : -1, vx = side ? dir * (4 + 11 * h(1)) : (h(1) - 0.5) * 24, vy = 3 + 9 * h(2), y = Math.max(0.1, 0.4 + 1.2 * h(3) + vy * age - 13 * age * age);
      const z = -2.6 - (side ? 2 + 9 * h(4) : 9 + 24 * h(4)) * age - (h(5) - 0.5) * 2.5, s = size * (0.4 + h(6)) * (1 - smooth((age - 0.55) / 0.35));
      if (s > 0.01) bits.put(x + (h(7) - 0.5) * 1.8 + vx * age, y, z, s * (0.7 + 0.6 * h(9)), s * (hot ? 1.7 : 0.6 + 0.5 * h(10)), s * (hot ? 0.8 : 1.2), spinOf(o.id * 17 + i, age * 11), hot ? 0.9 - 0.36 * h(8) - 0.2 * age : (i % 5 ? 0 : 0.6), 0.1 + 0.3 * h(8), 0, 0);
    }
  };

  function flying(run, o, t) { // 火口から道まで
    const { mark, land } = o.fall, x = run.laneX(o.lane), z = -run.gapTo(o), k = clamp((t - mark) / (land - mark)), long = o.type === 'magma' ? 3.5 : 2.5;
    if (t >= mark) {
      decal.put(x, 0.06, z, 1.7, 1, long * 1.1, null, 0, k, 1.62, long * 1.05);
      const w0 = mix(1, 0.72, k); wall.put(x, 0.05, z, 1.55 * w0, mix(6.5, 2, k), long * w0, null, k, 0, 0, smooth(k / 0.08) * (0.75 + 0.25 * Math.sin(t * 16)));
    }
    if (t < mark - FLIGHT) return;
    fly(run, o, t - 0.09); const bx = v.x, by = v.y, bz = v.z, u = fly(run, o, t), px = v.x, py = v.y, pz = v.z, s = mix(3.4, 1, u ** 1.5); // 遠くでは大きめに描く
    axis.set(bx - px, by - py, bz - pz); const len = axis.length() || 1; q2.setFromUnitVectors(UP, axis.multiplyScalar(1 / len));
    if (o.type === 'bomb') {
      rocks[o.id % 4].put(px, py, pz, s, s, s, spinOf(o.id, (1 - u) * 13).multiply(rest(o.id)), 1, o.id % 17, 0.05, 1);
      q2.setFromUnitVectors(UP, axis.set(bx - px, by - py, bz - pz).normalize());
      axis.set(bx - px, by - py, bz - pz).normalize(); tail.put(px + axis.x * 0.5 * s, py + axis.y * 0.5 * s, pz + axis.z * 0.5 * s - 0.6 * s, 1.3 * s, 11 * Math.sqrt(s), 1.35 * s, q2, o.id % 13, 0.95, 0, 0);
    } else {
      blob.put(px, py, pz, 1.25 * s, 1.6 * s, 1.25 * s, q2, 0, 0, 0, o.id % 13);
      tail.put(px, py, pz, 1.2 * s, 7.5 * Math.sqrt(s), 1.2 * s, q2, o.id % 13, 0.8, 0, 0);
      for (let i = 1; i < 9; i++) { fly(run, o, t - i * 0.022 - 0.02); const d = s * (0.5 - i * 0.04) * (0.7 + 0.5 * hash(o.id, i)); bits.put(v.x + (hash(o.id, i + 30) - 0.5) * 1.6 * s, v.y + (hash(o.id, i + 40) - 0.5) * s, v.z, d, d * 1.5, d, q2, 0.8, 0, 0, 0); }
    }
    const eye = 1 + 4.4 * s / Math.hypot(px, py - 5, pz - 8); puffs.put(px * eye, 5 + (py - 5) * eye, 8 + (pz - 8) * eye, 3.4 * s, 3.4 * s, 3.4 * s, null, 0, 0.6, 1, 0.5); // 光は岩の向こう側に置く。前にあると岩が白くぼける
    for (let i = 1; i < 13; i++) { // 煙の尾：だんだん太く薄く
      const age = i * 0.05 + (t % 0.05), born = t - age; if (born < mark - FLIGHT) break;
      const uu = fly(run, o, born), sc = mix(2.6, 0.8, uu) * (0.7 + age * 1.9); puffs.put(v.x + (hash(o.id, Math.round(born * 20)) - 0.5) * sc, v.y + age * 1.5, v.z, sc, sc, sc, spinOf(o.id + i, i), 0.35, 0.34 * (1 - age / 0.68), 0, age < 0.14 ? 0.5 : 0);
    }
    if (u > 0.5) decal.put(x, 0.05, z, 5, 1, 9, null, 3, 0.75 * smooth((u - 0.5) / 0.5), 5, 9);
  }

  function landed(run, o, t) { // 道に残る姿
    const a = t - o.fall.land, x = run.laneX(o.lane), z = -run.gapTo(o), gone = o.smash ? t - o.smash.t : -1;
    if (gone > 0.9) return;
    const flash = 1 - smooth(a / 0.3);
    if (o.type === 'bomb') {
      decal.put(x, 0.05, z, 2.5, 1, 3.4, null, 2, smooth(a / 1.6), 2.5, 3.4);
      if (gone < 0) {
        const jolt = Math.exp(-a * 9) * Math.sin(a * 34) * 0.16, heatNow = mix(1, 0.5, smooth(a / 1.5));
        rocks[o.id % 4].put(x, 0.65 + jolt, z, 1, 1, 1, rest(o.id), heatNow, o.id % 17, 0.12 * flash, 0);
        const r = slam(a / 0.16); rim.put(x, 0, z, r, r, r, q.setFromAxisAngle(UP, hash(o.id, 6) * 0.6), 0, 0, 0, 0);
        decal.put(x, 0.055, z, 3.2, 1, 4.6, null, 3, 0.35 * heatNow + 0.6 * flash, 3.2, 4.6);
        burst(o.id, 20, a, x, 0.5, z, 7, 11, 7, 0.24, 0, 1.0, 0.25); burst(o.id + 500, 12, a, x, 0.6, z, 6, 12, 6, 0.13, 0.85, 0.7);
      } else { scatter(o, x, 36, gone, 0, 0, 0.34); scatter({ id: o.id + 400 }, x, 26, gone, 1, 0, 0.13); }
      if (a < 0.55 && gone < 0) for (let i = 0; i < 12; i++) { // 砂ぼこりの輪。すぐ晴れる
        const an = i / 12 * 6.283 + o.id, r = 1.2 + 2.2 * (1 - (1 - a / 0.55) ** 2), sc = 0.35 + a * 1.1; puffs.put(x + Math.cos(an) * r * 0.8, 0.3 + a * 0.7, z + Math.sin(an) * r * 1.3, sc, sc * 0.75, sc, spinOf(i + o.id, i), 0.75, 0.42 * (1 - a / 0.55), 0, 0);
      }
    } else if (o.type === 'magma') {
      const out = gone < 0 ? 1 : 1 + gone * 0.5, thick = (gone < 0 ? 1 : Math.max(0, 1 - gone * 3)) * mix(1.5, 1, smooth(a / 0.35));
      if (thick > 0) pool7.put(x, 0, z, out, 1, 1, null, slam(a / 0.24), smooth((a - 0.05) / 2.2), thick, o.id % 13);
      decal.put(x, 0.045, z, 3.1, 1, 6, null, 3, gone < 0 ? 0.5 + 0.5 * flash : 0.4 * (1 - gone / 0.9), 3.1, 6);
      if (gone >= 0) { scatter(o, x, 64, gone, 1, 1, 0.25); return; }
      if (a < 0.16) blob.put(x, 0.5 * (1 - a / 0.16), z, 1.3 + a * 2, 1.4 * (1 - a / 0.17), 1.5 + a * 9, null, 0, 0, 0, o.id % 13);
      if (a < 0.5) { const k = a / 0.5, r = 0.55 + 0.45 * Math.sqrt(k); crown.put(x, -0.1, z, 1.35 * r, 3 * Math.sin(Math.min(1, k * 1.05) * Math.PI) ** 0.8 + 0.01, 3 * r, null, 0, 0, 0, o.id % 13); }
      burst(o.id, 30, a, x, 0.4, z, 5, 12, 9, 0.23, 0.82, 0.95);
      for (let i = 0; i < 5; i++) { // 泡：ふくらんで、はじける
        const c = t * (0.9 + 0.3 * hash(o.id, i + 50)) + hash(o.id, i + 60), n = Math.floor(c), f = c - n, bx = x + (hash(o.id + n, i) - 0.5) * 1.9, bz = z + (hash(o.id + n, i + 9) - 0.5) * 5, big = 0.22 + 0.24 * hash(o.id + n, i + 19);
        if (a < 0.3) break;
        if (f < 0.8) { const s = big * smooth(f / 0.7) * (1 + 0.25 * smooth((f - 0.65) / 0.15)); bits.put(bx, 0.36, bz, s, s * 1.1, s, spinOf(i + n, i), 0.86, 0, 0, 0); }
        else for (let j = 0; j < 4; j++) { const g = (f - 0.8) * 1.1, an = j * 1.57 + i; bits.put(bx + Math.cos(an) * g * 2.6, 0.5 + 4 * g - 12 * g * g, bz + Math.sin(an) * g * 2.6, 0.08, 0.1, 0.08, null, 0.95, 0, 0, 0); }
      }
    }
  }

  function flow(run, b, t) { // 横の岩から。b.list の車線を全部おおう
    const o = b.list[0], { mark, land } = o.fall, z = -run.gapTo(o), far0 = b.list.length > 1 ? -1.55 : 1.85, end = FALL + LIP.x - LIP.run - far0, sm = b.list.find((c) => c.smash)?.smash, gone = sm ? t - sm.t : -1;
    if (z < -CFG.view) return;
    const pre = smooth((t - mark + 0.25) / 0.4), a = t - land, u = clamp((t - mark - 0.35) / (land - mark - 0.35)), F = u < 0.32 ? FALL * (u / 0.32) ** 1.5 : mix(FALL, end, 1 - (1 - (u - 0.32) / 0.68) ** 1.7);
    ledge.put(0, 0, z, 1, 1, 1, b.side < 0 ? q2.setFromAxisAngle(UP, Math.PI) : null, pre * (0.75 + 0.25 * Math.sin(t * 14) * (a < 0 ? 1 : 0)), 3, 0.05 * pre, 0);
    if (t < mark) return;
    const half = (5.1 - far0 + 0.1) / 2, cx = b.side * (far0 + half - 0.1), k = clamp((t - mark) / (land - mark)), turn = b.side > 0 ? q.setFromAxisAngle(UP, Math.PI) : null;
    if (a < 0) {
      decal.put(cx, 0.06, z, half, 1, 2.5, turn, 1, k, half, 2.5);
      sign.put(cx, 0.1, z + 2.5, half, 3, 1, null, k, b.side, half, smooth(k / 0.08) * (1 - 0.5 * smooth((k - 0.7) / 0.3)));
      puffs.put(b.side * LIP.x, LIP.y, z, 4, 4, 4, null, 0, 0.45 * pre, 1, 0.5);
    }
    if (u > 0 && gone < 0.3) sheet.put(0, 0, z, 1, gone < 0 ? 1 : Math.max(0.01, 1 - gone * 3.4), 1, null, Math.max(0.4, F), b.side, smooth((a - 0.1) / 1.7) * 0.95, o.id % 13);
    if (gone >= 0) { if (gone < 0.9) for (const c of b.list) scatter(c, run.laneX(c.lane), 50, gone, 1, 1, 0.25); return; }
    if (u > 0.2) {
      const head = b.side * (u < 0.32 ? LIP.x - LIP.run : LIP.x - LIP.run - (F - FALL));
      decal.put(cx, 0.045, z, half + 1.5, 1, 5, null, 3, 0.55 * smooth((u - 0.3) / 0.4), half + 1.5, 5);
      if (a < 0.5) for (let i = 0; i < 16; i++) { // 先と滝つぼのしぶき
        const c = t * 2.6 + hash(o.id, i), f = c % 1, n = Math.floor(c), up = 3 + 4 * hash(n, i), fromFall = i % 2, s = (0.1 + 0.16 * hash(n, i + 5)) * (1 - f) * (1 - smooth(a / 0.5)); if (s < 0.01) continue;
        bits.put((fromFall ? b.side * 6.4 : head) - b.side * f * (fromFall ? 1.5 : 1.8), Math.max(0.1, 0.4 + up * f * 0.5 - 3.4 * f * f), z + (hash(n, i + 7) - 0.5) * 4.6, s, s * 1.3, s, null, 0.92, 0, 0, 0);
      }
    }
    if (a > 0) burst(o.id, 14, a, b.side * (far0 + 0.6), 0.4, z, 2.4, 7, 3, 0.2, 1, 0.6);
  }

  function eruption(t, time) {
    const L = power(t), B = hugeness(t); level.value = L; big.value = B;
    const H = 118;
    for (let i = 0; i < MAX.plume; i++) {
      const life = 4.6, c = t / life + i / MAX.plume + 7, n = Math.floor(c), a = c - n, born = t - a * life, p = power(born), g = hugeness(born), id = i * 53 + n;
      if (p < 0.2 && i % 3) continue; // ふだんは、まばらに
      const top = p < 0.2 ? 40 : mix(80, H, g), y = VENT.y + 8 + top * a ** 0.72, r = (p < 0.2 ? 2.6 + 7 * a : mix(5, 9, g) + mix(17, 33, g) * a ** 0.8) * (0.75 + 0.5 * hash(id, 2)) * smooth(a / 0.05) * (1 - smooth((a - 0.72) / 0.28));
      const wide = (3 + 22 * a * a) * (p < 0.2 ? 0.4 : mix(0.9, 1.7, g)), an = hash(id, 3) * 6.283;
      if (r > 0.05) plume.put(VENT.x + Math.cos(an) * wide + a * a * 14, y, VENT.z - 12 - r * 0.95 + Math.sin(an) * wide * 0.4, r, r * 0.9, r, spinOf(id, a * 2.4 + i), clamp((1 - a) ** 2 * (0.4 + 0.6 * L) + 0.05 * B, 0, 1), 0, 0, 0);
    }
    if (L > 0.15) for (let i = 0; i < 130; i++) { // 弧を描いて落ちる火の粒
      const c = t * (0.36 + 0.14 * hash(i, 1)) + hash(i, 2) + 5, n = Math.floor(c), a = c - n, born = t - a / 0.42, p = power(born), g = hugeness(born); if (p < 0.2) continue;
      const id = i * 91 + n, up = (0.55 + 0.45 * hash(id, 4)) * mix(46, 104, g) * p ** 0.5, out = (hash(id, 5) - 0.5) * mix(74, 150, g), s = mix(0.9, 1.7, g) * (0.5 + hash(id, 6)) * (1 - a * 0.5);
      spray.put(VENT.x + out * a, VENT.y + 8 + up * 4 * a * (1 - a) * 0.95 - 10 * a * a, VENT.z + 6 + hash(id, 7) * 14, s, s * 1.9, s, null, 1 - 0.55 * a, 0, 0, 0);
    }
    // 雷：1秒に2回まで（まぶしすぎないように）
    const slot = t * 1.7, si = Math.floor(slot), sf = slot - si, on = B > 0.55 && hash(si, 77) < 0.75 && sf < 0.2; bolt.value = on ? Math.floor(hash(si, 78) * 5) : -1; bolts.visible = on;
    jet.visible = L > 0.12;
    glare.value = (0.17 + 0.02 * Math.sin(time * 5) + 0.015 * Math.sin(time * 8.3)) * B + (on ? 0.05 : 0); flood.visible = glare.value > 0.003;
  }

  const hide = () => { root.visible = false; };
  return {
    hide,
    warm(draw) {
      root.visible = true; for (const p of pools) { p.mesh.visible = true; p.mesh.count = Math.max(1, p.mesh.count); }
      for (const m of [jet, bolts, flood, mount]) m.visible = true;
      draw(); hide();
    },
    sync(run, time) {
      if (!run?.sets) { hide(); return; }
      root.visible = true; clock.value = time % 600;
      const { t } = run;
      if (last !== run) { last = run; hist.length = 0; }
      for (const s of run.sets) if (!hist.some((e) => e.set === s)) hist.push({ set: s, start: s.start, end: s.beats.at(-1).ta - 0.7, big: s.big });
      while (hist.length && hist[0].end < t - 9) hist.shift();
      readBend(); eruption(t, time);
      for (const o of run.obstacles) {
        if (!o.beat) continue;
        const gap = run.gapTo(o); if (gap < -20) continue;
        if (o.type === 'flow') { if (o === o.beat.list[0]) flow(run, o.beat, t); } else if (t < o.fall.land) { if (t > o.fall.mark - FLIGHT) flying(run, o, t); } else landed(run, o, t);
      }
      for (const p of pools) p.done();
    },
  };
}
