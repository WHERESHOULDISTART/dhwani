import * as THREE from 'three';
import { normalFrom, roughFrom, weathered, asphalt, facade, falling, fallDepth, DMG, SNOW, NOISE } from './materials.js';
import { Batch, canvasTex, rng, clamp, lerp, smooth, V, TAU } from './util.js';

export const WATER = -2.2;
export const HILL = { x: 230, z: -230, r: 85, top: 26, h: 42 };
export const WELL = { x: -60, z: -180, half: 18, depth: 12 };
export const PLACES = [
  { n: 'Ghanta Ghar', x: 0, z: -14 }, { n: 'Dharamshala Station', x: 0, z: 300 }, { n: 'Old Bazaar', x: 30, z: 150 }, { n: 'Sangam Ghats', x: -150, z: 44 },
  { n: 'Shor Mills', x: -270, z: 10 }, { n: 'Listening Hill', x: 230, z: -230 }, { n: 'Stepwell', x: -60, z: -180 }, { n: 'Cricket Maidan', x: 122, z: 28 }, { n: 'Tower District', x: 222, z: 78 }, { n: 'Mela Ground', x: 420, z: 0 }, { n: 'Naya Dharamshala', x: 400, z: -150 }];
const riverRaw = z => -180 + 14 * Math.sin(z * 0.012);
const ghatZ = z => Math.abs(z) < 90 ? Math.floor(z / 10) * 10 + 5 : z;
export const riverX = z => riverRaw(ghatZ(z));
export const ROADS = [-90, -30, 30, 90, 150, 210, 270, 330, 390, 450, 510], ZROADS = [-270, -210, -150, -90, -30, 30, 90, 150, 210, 270];
const hillD = (x, z) => Math.hypot(x - HILL.x, z - HILL.z);

/** distance measure to the hills that ring the map; 415 is where they begin */
export const edge = (x, z) => Math.max(-x, x - 230, Math.abs(z));
export function groundHeight(x, z) {
  const m = edge(x, z);
  if (m > 415) return Math.pow(smooth(415, 560, m), 1.3) * (92 + 45 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.017) + 22 * Math.sin((x + z) * 0.05));
  const hd = hillD(x, z);
  if (hd < HILL.r) return HILL.h * smooth(HILL.r, HILL.top, hd);
  const wm = Math.max(Math.abs(x - WELL.x), Math.abs(z - WELL.z));
  if (wm < WELL.half) return -Math.min(WELL.depth, (Math.floor((WELL.half - wm) / 1.5) + 1) * 1.2);
  const d = x - riverX(z), a = Math.abs(d);
  if (a < 35) return -6;
  if (d > 0 && Math.abs(z) < 90) { if (d < 55) return -4 + Math.floor((d - 35) / 2) * 0.4; }
  else if (a < 47) return lerp(-6, 0, smooth(35, 47, a));
  if (x > -83 && x < 503 && Math.abs(z) < 263) { const bx = Math.abs(((x + 30) % 60 + 60) % 60 - 30), bz = Math.abs(((z + 30) % 60 + 60) % 60 - 30); if (bx < 23 && bz < 23) return 0.2; }
  return 0;
}
const inRiver = (x, z) => Math.abs(x - riverX(z)) < 45;

/* ---- railway loop: rounded rectangle ---- */
const RH = 330, RC = 100, RS = 2 * (RH - RC), RA = Math.PI / 2 * RC;
export const RAIL_LEN = 4 * (RS + RA), RAIL_Y = 9.6;
export function railAt(s, out = {}) {
  s = ((s % RAIL_LEN) + RAIL_LEN) % RAIL_LEN;
  const k = Math.floor(s / (RS + RA)), t = s - k * (RS + RA); let x, z, a;
  if (t < RS) { x = -RS / 2 + t; z = RH; a = 0; } else { const q = (t - RS) / RC; x = RS / 2 + Math.sin(q) * RC; z = RH - RC + Math.cos(q) * RC; a = q; }
  const r = k * Math.PI / 2, c = Math.cos(r), n = Math.sin(r);
  out.x = x * c + z * n; out.z = -x * n + z * c; out.a = a + r; out.dx = Math.cos(out.a); out.dz = -Math.sin(out.a); return out;
}

/* ---- facade textures (4 bays x 4 floors) ---- */
function facades() {
  const r = rng(7), S = 512, C = 128, lit = [];
  const cells = f => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) f(x * C, y * C, y * 4 + x); };
  const grime = (g, n = 500) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < .5 ? '60,45,30' : '255,250,235'},${r() * 0.05})`; g.fillRect(r() * S, r() * S, 4 + r() * 60, 2 + r() * 40); } };
  const arch = (g, x, y, w, h) => { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.quadraticCurveTo(x + w * .12, y + w * .1, x + w / 2, y - 6); g.quadraticCurveTo(x + w * .88, y + w * .1, x + w, y + w / 2); g.lineTo(x + w, y + h); g.closePath(); };
  const styles = [
    [g => { g.fillStyle = '#efe8dc'; g.fillRect(0, 0, S, S); grime(g); cells((x, y) => {
      g.fillStyle = '#cbbfae'; g.fillRect(x, y + 118, C, 10); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + 126, C, 2);
      g.fillStyle = '#fbf6ec'; arch(g, x + 34, y + 22, 60, 88); g.fill(); g.fillStyle = '#3a2a22'; arch(g, x + 41, y + 30, 46, 80); g.fill();
      const sh = r.pick(['#6d8f86', '#7d5a3c', '#8a4b3a', '#4f6d8a']); g.fillStyle = sh; if (r() < .7) { g.fillRect(x + 28, y + 50, 15, 60); g.fillRect(x + 85, y + 50, 15, 60); } g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 9; i++) { g.fillRect(x + 28, y + 54 + i * 6, 15, 2); g.fillRect(x + 85, y + 54 + i * 6, 15, 2); }
      g.fillStyle = '#d9cdbb'; g.fillRect(x + 26, y + 108, 76, 7); }); },
    (g, x, y) => { arch(g, x + 41, y + 30, 46, 80); g.fill(); }],
    [g => { g.fillStyle = '#ece9e2'; g.fillRect(0, 0, S, S); grime(g); cells((x, y) => {
      g.fillStyle = '#c9c4ba'; g.fillRect(x, y + 114, C, 14); g.fillStyle = '#26323c'; g.fillRect(x + 18, y + 26, 58, 88); g.fillStyle = '#46606c'; g.fillRect(x + 21, y + 29, 25, 82); g.fillRect(x + 49, y + 29, 24, 82);
      g.fillStyle = '#31404a'; g.fillRect(x + 88, y + 36, 26, 34); g.strokeStyle = '#5d5a55'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(x + 10 + i * 9, y + 78); g.lineTo(x + 10 + i * 9, y + 114); g.stroke(); } g.fillStyle = '#5d5a55'; g.fillRect(x + 8, y + 76, 78, 4);
      if (r() < .4) { g.fillStyle = '#dcdcdc'; g.fillRect(x + 88, y + 76, 28, 20); g.fillStyle = '#777'; g.beginPath(); g.arc(x + 98, y + 86, 7, 0, 7); g.fill(); } if (r() < .35) { ['#d9583b', '#e2a52e', '#2f8f83', '#f3f0e6'].forEach((c, i) => { g.fillStyle = c; g.fillRect(x + 14 + i * 16, y + 82, 12, 20 + r() * 8); }); } }); },
    (g, x, y) => { g.fillRect(x + 21, y + 29, 25, 82); g.fillRect(x + 49, y + 29, 24, 82); }],
    [g => { g.fillStyle = '#d5dde2'; g.fillRect(0, 0, S, S); cells((x, y) => { const q = g.createLinearGradient(x, y, x + C, y + C), b = r() * 24; q.addColorStop(0, `rgb(${92 + b},${132 + b},${150 + b})`); q.addColorStop(1, `rgb(${48 + b},${78 + b},${98 + b})`); g.fillStyle = q; g.fillRect(x + 4, y + 8, 58, 104); g.fillRect(x + 66, y + 8, 58, 104); g.fillStyle = '#8b979d'; g.fillRect(x, y + 114, C, 5); }); },
    (g, x, y, i) => { g.fillRect(x + 4 + (i % 2) * 62, y + 8, 58, 104); }],
    [g => { g.fillStyle = '#b9694c'; g.fillRect(0, 0, S, S); for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 16) { g.fillStyle = `rgba(${r() < .5 ? '70,25,15' : '235,160,120'},${r() * .22})`; g.fillRect(x + (y / 8 % 2) * 8, y, 15, 7); } cells((x, y) => { g.fillStyle = '#d8b79b'; arch(g, x + 30, y + 14, 68, 98); g.fill(); g.fillStyle = '#28333a'; arch(g, x + 37, y + 22, 54, 90); g.fill(); g.strokeStyle = '#8d8478'; g.lineWidth = 3; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x + 37 + i * 13.5, y + 24); g.lineTo(x + 37 + i * 13.5, y + 112); g.moveTo(x + 37, y + 30 + i * 20); g.lineTo(x + 91, y + 30 + i * 20); g.stroke(); } }); },
    (g, x, y) => { arch(g, x + 37, y + 22, 54, 90); g.fill(); }]];
  return styles.map(([base, em], si) => { const map = canvasTex(S, S, base); return new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: si === 2 ? 0.35 : 0, map, normalMap: normalFrom(map.image, si === 2 ? 1.2 : 2.6), roughnessMap: si === 2 ? roughFrom(map.image, .62, .12) : roughFrom(map.image, .16, .92),
    emissiveMap: canvasTex(S, S, g => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); cells((x, y, i) => { if (r() < (si === 3 ? .25 : .45)) { g.fillStyle = r.pick(['#ffc873', '#ffb352', '#ffe0a8', si === 2 ? '#bfe6ff' : '#ff9c4a']); em(g, x, y, i); } }); }), emissive: 0xffffff, emissiveIntensity: 0 }); });
}
/** cutaway rooms seen through broken walls */
function rooms() { const r = rng(91); return canvasTex(1024, 1024, g => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = x * 256, Y = y * 256, h = r.pick([28, 170, 205, 45, 340, 95]); const q = g.createLinearGradient(X, Y, X, Y + 220); q.addColorStop(0, `hsl(${h},28%,14%)`); q.addColorStop(1, `hsl(${h},34%,34%)`); g.fillStyle = q; g.fillRect(X, Y, 256, 256); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(X, Y, 22, 256); g.fillRect(X + 236, Y, 20, 256); g.fillStyle = '#8c8378'; g.fillRect(X, Y + 226, 256, 30); g.fillStyle = '#5b3a2c'; for (let i = 0; i < 12; i++) g.fillRect(X + i * 22, Y + 232, 19, 9); g.fillStyle = '#2a2019'; g.fillRect(X + 30 + r() * 60, Y + 140, 70, 86); g.fillStyle = r.pick(['#b5502f', '#2f7f7a', '#c79a3c', '#7d3a5c']); g.fillRect(X + 130 + r() * 30, Y + 176, 80, 50); g.fillRect(X + 126 + r() * 30, Y + 158, 24, 68); g.strokeStyle = '#1c1815'; g.lineWidth = 5; g.beginPath(); g.moveTo(X + 128, Y); g.lineTo(X + 128, Y + 34); g.moveTo(X + 88, Y + 36); g.lineTo(X + 168, Y + 36); g.stroke(); if (r() < .7) { g.fillStyle = '#e8d8a8'; g.fillRect(X + 160, Y + 74, 38, 48); g.fillStyle = '#a4452c'; g.fillRect(X + 166, Y + 80, 26, 24); } for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${r() * .16})`; g.fillRect(X + r() * 230, Y + r() * 230, 10 + r() * 50, 6 + r() * 30); } } }); }
/** a clump of foliage: lumpy, so the outline breaks up */
function leafBall() { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(x * 9 + y * 4) * .06 + Math.sin(y * 13 - z * 7) * .055 + Math.sin(z * 11 + x * 6) * .06; p.setXYZ(i, x * k, y * k, z * k); g.attributes.normal.setXYZ(i, x, y, z); } return g; }
/** leaf-sized light and dark, ragged edges, and a breeze */
function foliage(m, T) { m.side = THREE.DoubleSide; m.onBeforeCompile = s => { s.uniforms.wT = T; s.uniforms.uSn = SNOW.uSn; s.vertexShader = 'uniform float wT; varying vec3 vL; varying float vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL=position; vG=color.g-color.r; float sw=smoothstep(1.5,6.,position.y); transformed.x+=sin(wT*1.3+position.y+instanceMatrix[3].x)*.07*sw; transformed.z+=cos(wT*1.1+position.x+instanceMatrix[3].z)*.07*sw;'); s.fragmentShader = 'varying vec3 vL; varying float vG; uniform float uSn; float q3(vec3 p){ return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5); }\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if(vG>.01){ vec3 w=vL+sin(vL.yzx*7.)*.08; float a=q3(w*6.5), b=q3(w*12.+3.); float rim=abs(dot(normalize(vNormal),normalize(vViewPosition))); if(rim<.42&&b*.6+a*.4>rim*2.6) discard; diffuseColor.rgb*=.42+a*.55+b*.4; diffuseColor.rgb*=mix(.6,1.12,smoothstep(2.4,5.6,vL.y)); } else diffuseColor.rgb*=.7+.5*q3(vec3(vL.x*30.,vL.y*3.,vL.z*30.)); if(uSn>.01){ float up=inverseTransformDirection(normalize(vNormal),viewMatrix).y; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.88,.96),uSn*step(.01,vG)*smoothstep(.12,.5,up+(q3(vL*9.)-.5)*.5)); }'); }; m.customProgramCacheKey = () => 'leaf'; return m; }
const SIGNS = [['श्री राग म्यूज़िक', '#7a1f3d', '#ffe2a0'], ['Surbahar Radio Repair', '#0d4f4a', '#ffd27a'], ['चाय अड्डा · Chai Adda', '#c6541d', '#fff3d6'], ['Kulfi Corner', '#e6b325', '#4a1c12'], ['Tabla & Sons, est. 2031', '#23315c', '#f5e4bd'], ['Kangra Shawls', '#b0276a', '#fff'], ['डोसा प्लाज़ा', '#1f6b3a', '#fff6c9'], ['Pustak Mahal Books', '#efe3c4', '#5b2412'], ['Gupshup Paan', '#0f7a55', '#ffe35c'], ['Ghungroo Jewellers', '#3c1a4f', '#ffd98a'], ['Teen Taal Tailors', '#e9e2d0', '#0d4f4a'], ['Mohan Electricals', '#d22f27', '#fff'], ['लस्सी · Lassi House', '#f4f0e2', '#c6541d'], ['Chaabi Clock Works', '#2b2b2b', '#e7b45a'], ['Meetha Mithai', '#f29a2e', '#5a1030'], ['Hawa Kites', '#2aa0b8', '#fff']];
const signTex = () => canvasTex(1024, 1024, g => SIGNS.forEach(([t, bg, fg], i) => { const x = (i % 2) * 512, y = (i >> 1) * 128; g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x + 10, y + 10, 492, 108); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 60; do { g.font = `800 ${s--}px Georgia, "Kohinoor Devanagari", serif`; } while (g.measureText(t).width > 460); g.fillText(t, x + 256, y + 67); }));

export class World {
  constructor(scene, quality) {
    this.scene = scene; this.q = quality; this.boxes = []; this.grid = new Map(); this.time = 0.32; this.storm = 0; this.night = 0; this.echoSpots = [];
    this.r = rng(2024); this.r2 = rng(2070); this.mats = facades().map(facade); this.r3 = rng(4242); this.air = .001; this.buildings = []; this.bgrid = new Map(); this.extra = []; this.solid = weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); this.refU = { tRef: { value: null }, refM: { value: new THREE.Matrix4() }, refOn: { value: 0 }, watOn: { value: 0 }, wetK: { value: 0 }, rT: { value: 0 } }; this.noMirror = []; this.wetness = 0; this.haze = .01;
    this.signMat = new THREE.MeshStandardMaterial({ map: signTex(), roughness: .6, emissive: 0xffffff, emissiveIntensity: 0 }); this.signMat.emissiveMap = this.signMat.map;
    this.glow = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffb45a, emissiveIntensity: 0.1 });
    this.G = { sph: new THREE.SphereGeometry(1, 14, 10), dome: new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), cyl: new THREE.CylinderGeometry(1, 1, 1, 12), cone: new THREE.ConeGeometry(1, 1, 12), tap: new THREE.CylinderGeometry(.7, 1, 1, 12), tor: new THREE.TorusGeometry(1, .12, 6, 24), torH: new THREE.TorusGeometry(1, .16, 8, 20, Math.PI) };
    this.roadMat = asphalt(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }), this.refU); this.neons = []; this.chunks = new Map(); this.trees = []; this.palms = []; this.lamps = []; this.stalls = [];
    this.sky(); this.terrain(); this.water(); this.reg = true; this.city(); this.reg = false; this.register(); this.landmarks(); this.mela(); this.railway(); this.flush(); this.echoSpots.push(...this.extra); this.pedU = { value: 0 }; this.instanced(); this.birdsInit(); this.range(); this.future(); this.still = new Set(scene.children);
  }
  /* --- batching & collision --- */
  B(kind, x, z) { const S = kind === 'd' ? 80 : 200, k = kind + '|' + Math.floor((x + 600) / S) + '|' + Math.floor((z + 600) / S); let b = this.chunks.get(k); if (!b) this.chunks.set(k, b = Object.assign(new Batch(), { kind })); return b; }
  flush() {
    const D = fallDepth(); this.innerM = falling(new THREE.MeshStandardMaterial({ map: rooms(), roughness: .95 }), 'inner');
    for (const b of this.chunks.values()) if (!b.empty) { const k = b.kind, m = b.mesh(k === 's' || k === 'd' ? this.solid : k === 'r' ? this.roadMat : k === 'g' ? this.signMat : k === 'e' ? this.glow : k === 'i' ? this.innerM : this.mats[+k], k !== 'g' && k !== 'i'); if (k === 'd') { m.geometry.computeBoundingSphere(); this.noMirror.push(m); (this.bits || (this.bits = [])).push(m); m.castShadow = this.q > 1; } if (k === 'r') this.noMirror.push(m); else { const P = m.geometry.attributes.position, a = new Float32Array(P.count); for (let i = 0; i < P.count; i++) a[i] = this.bidAt(P.getX(i), P.getZ(i)); m.geometry.setAttribute('bid', new THREE.BufferAttribute(a, 1)); m.customDepthMaterial = D; } this.scene.add(m); } this.chunks.clear();
  }
  /** index every city building so it can be damaged and brought down on its own */
  register() {
    this.greebles();
    this.buildings.forEach((B, i) => { B.id = i + 1; B.area = B.w * B.d; B.max = B.hp = 260 + B.area * 1.1 + B.h * 14; B.cols = []; B.drop = 0; for (let x = Math.floor((B.x - B.w / 2 - 3) / 20); x <= Math.floor((B.x + B.w / 2 + 3) / 20); x++) for (let z = Math.floor((B.z - B.d / 2 - 3) / 20); z <= Math.floor((B.z + B.d / 2 + 3) / 20); z++) { const k = x * 1000 + z; (this.bgrid.get(k) || this.bgrid.set(k, []).get(k)).push(B); } });
    this.fallD = new Float32Array((this.buildings.length + 1) * 4); this.fallT = new THREE.DataTexture(this.fallD, this.buildings.length + 1, 1, THREE.RGBAFormat, THREE.FloatType); this.fallT.needsUpdate = true; DMG.uB.value = this.fallT;
    for (const b of this.boxes) { const B = this.buildingAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 0); if (B && b.y1 > 3) { b.bl = B; B.cols.push(b); } }
    for (const B of this.buildings) this.B('i', B.x, B.z).box(B.x, .2, B.z, B.w - 1.7, Math.max(2, B.low - .9), B.d - 1.7, 0xffffff, { bay: [4, [3.6, 3.3, 3.6][B.style]], off: (B.id * .37) % 1, top: 0x777068 });
    for (const B of this.buildings) if (B.h > B.low + 3) this.B('i', B.x, B.z).box(B.x, B.low, B.z, B.tw - 1.7, (B.th || B.h) - B.low - 1, B.tw - 1.7, 0xffffff, { bay: [4, 3.6], off: (B.id * .61) % 1 });
  }
  /** everything bolted to a building: roof plant, ducts, solar arrays, dishes, downpipes, meters, cables and fire stairs */
  greebles() {
    const r = this.r3, G = { ...this.G, tor: new THREE.TorusGeometry(1, .1, 4, 12), cyl: new THREE.CylinderGeometry(1, 1, 1, 10) }, busy = (x, z, y, q) => this.boxes.some(b => x + q > b.x0 && x - q < b.x1 && z + q > b.z0 && z - q < b.z1 && b.y1 > y + .3 && b.y0 < y + 2), rod = (b, p, q, R, c) => { const A = V(...p), B = V(...q), d = B.clone().sub(A), l = d.length(); b.geo(this.rodG || (this.rodG = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true)), new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(R, l, R)), c); };
    for (const B of this.buildings) {
      const b = this.B('d', B.x, B.z), t = B.h, W = (B.tw || B.w), D = (B.th ? B.tw : B.d), big = W > 14, steel = [0xb9c0c4, 0x9aa3a8, 0xd8d6cc];
      if (!B.pit) {
        for (let k = 0, n = big ? 7 : 4; k < n; k++) { const x = B.x + r.range(-.5, .5) * (W - 3.4), z = B.z + r.range(-.5, .5) * (D - 3.4), kind = r(); if (busy(x, z, t, 1.1)) continue;
          if (kind < .34) { const s = r.range(.9, 1.5); b.box(x, t + .12, z, s * 1.5, s, s, r.pick(steel), { top: 0x6c7377 }); this.col(x, t, z, s * 1.5, s + .12, s); for (const e of [-.38, .38]) { b.at(G.cyl, x + e * s, t + .13 + s, z, 0x22262a, s * .3, .06, s * .3); b.at(G.tor, x + e * s, t + .17 + s, z, 0xc7cdd1, s * .3, s * .3, s * .3, Math.PI / 2); } for (let i = 0; i < 6; i++) b.box(x, t + .25 + i * s * .13, z + s * .505, s * 1.3, .03, .02, 0x4a5257); for (const e of [-1, 1]) b.box(x + e * s * .6, t, z, .1, .13, s, 0x33383c); rod(b, [x - s * .75, t + .3, z], [x - s * .75 - 1, t + .06, z + .4], .035, 0xb06a3c); }
          else if (kind < .55) { const a = r() < .5, L = r.range(3, 6), q = r.range(.5, .8); b.box(x, t + .35, z, a ? L : q, q, a ? q : L, r.pick(steel), { under: 1 }); for (let i = 0; i <= 3; i++) { const o = (i / 3 - .5) * L; b.box(x + (a ? o : 0), t + .32, z + (a ? 0 : o), a ? .07 : q + .1, q + .06, a ? q + .1 : .07, 0x8a9297); b.box(x + (a ? o : 0), t, z + (a ? 0 : o), .08, .35, .08, 0x33383c); } b.at(G.cyl, x, t + .35 + q + .3, z, 0xaab2b6, .24, .6, .24); b.at(G.cone, x, t + 1.1 + q, z, 0x8a9297, .38, .24, .38); }
          else if (kind < .78) { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const X = x + (i - 1) * 1.12, Z = z + (j - .5) * 1.5; b.at(this.pvG || (this.pvG = new THREE.BoxGeometry(1.04, .05, 1.3)), X, t + .62, Z, 0x101f45, 1, 1, 1, .42); b.at(this.pvG, X, t + .6, Z, 0xc7cdd1, 1.04, .7, 1.03, .42); rod(b, [X, t, Z + .4], [X, t + .42, Z + .4], .025, 0x8a9297); rod(b, [X, t, Z - .45], [X, t + .78, Z - .45], .025, 0x8a9297); } }
          else if (kind < .9) { rod(b, [x, t, z], [x, t + .9, z], .05, 0x9aa3a8); b.at(G.dome, x, t + 1.0, z, 0xdfe3e4, .55, .2, .55, 2.0, r() * TAU, 0); rod(b, [x, t + 1, z], [x + .25, t + 1.45, z + .4], .02, 0x33383c); }
          else { const h = r.range(2.4, 5); rod(b, [x, t, z], [x, t + h, z], .035, 0x8a9297); for (let i = 0; i < 4; i++) rod(b, [x - .5 + i * .08, t + h - .2 - i * .3, z], [x + .5 - i * .08, t + h - .2 - i * .3, z], .015, 0xb9c0c4); }
        }
        for (const s of [-1, 1]) rod(b, [B.x - W * .36, t + .1, B.z + s * D * .3], [B.x + W * .36, t + .1, B.z + s * D * .3], .045, s > 0 ? 0xb06a3c : 0x8a9297);
      }
      if (B.style > 1 && B.style !== 3) continue; const lt = B.low, F = [[0, 1, B.w, B.d], [0, -1, B.w, B.d], [1, 0, B.d, B.w], [-1, 0, B.d, B.w]];
      for (const [nx, nz, w, dp] of F) { const on = (u, o) => [B.x + nx * (dp / 2 + o) + (nz ? u * nz : 0), B.z + nz * (dp / 2 + o) - (nx ? u * nx : 0)], bx = (u, o, y, a, h, c, col, op) => { const [x, z] = on(u, o); b.box(x, y, z, nz ? a : c, h, nz ? c : a, col, op); }, pipe = (u0, y0, u1, y1, o, R, c) => { const [a, e] = on(u0, o), [f, g] = on(u1, o); rod(b, [a, y0, e], [f, y1, g], R, c); };
        const e = w / 2 - .32; pipe(-e, .3, -e, lt - .2, .1, .065, 0x7d8286); for (let y = 2.5; y < lt; y += 3.6) bx(-e, .09, y, .2, .06, .18, 0x5d6468); pipe(-e, .3, -e, .55, .1, .08, 0x33383c); pipe(e - .1, 1.2, e - .1, lt - .5, .05, .02, 0x202326); pipe(e - .18, 1.2, e - .18, lt - .5, .05, .015, 0x202326);
        if (r() < .7) { for (let i = 0, n = 2 + (r() * 3 | 0); i < n; i++) { bx(e - .4, .09, .95 + i * .47, .3, .42, .17, 0xb7bcb6, { under: 1 }); bx(e - .4, .185, 1.12 + i * .47, .16, .16, .02, 0x15191c); } }
        for (let k = 0, n = big ? 5 : 2; k < n; k++) { const f = 2 + (r() * Math.max(1, lt / 3.4 - 3) | 0), y = f * 3.4 + .3; if (y > lt - 1.2) continue; const u = r.range(-.42, .42) * w; bx(u, .24, y, .86, .58, .36, 0xe4e4de, { under: 1, top: 0xc9cbc6 }); const [x, z] = on(u - .14, .425); b.at(G.cyl, x, y + .29, z, 0x23282c, .21, .02, .21, nz ? Math.PI / 2 : 0, 0, nx ? Math.PI / 2 : 0); b.at(G.tor, x, y + .29, z, 0xb9c0c4, .21, .21, .16, 0, nx ? Math.PI / 2 : 0, 0); for (const s of [-1, 1]) bx(u + s * .32, .2, y - .05, .05, .05, .42, 0x4a5257); pipe(u + .4, y + .1, u + .4, Math.max(.4, y - 3), .06, .022, 0xe9e4d6); }
        for (let y = 3.55; y < lt - 1; y += big ? 6.6 : 3.6) pipe(-w * .46, y, w * .46, y - .04, .07, .018, 0x1b1e21);
      }
    }
  }
  buildingAt(x, z, pad = 2.6) { let best = null, bd = pad; for (const B of this.bgrid.get(Math.floor(x / 20) * 1000 + Math.floor(z / 20)) || []) { const d = Math.max(Math.abs(x - B.x) - B.w / 2, Math.abs(z - B.z) - B.d / 2); if (d <= bd) { bd = d; best = B; } } return best; }
  bidAt(x, z) { const B = this.buildingAt(x, z); return B ? B.id : 0; }
  uncol(b) { const i = this.boxes.indexOf(b); if (i >= 0) this.boxes.splice(i, 1); for (let x = Math.floor(b.x0 / 20); x <= Math.floor(b.x1 / 20); x++) for (let z = Math.floor(b.z0 / 20); z <= Math.floor(b.z1 / 20); z++) { const l = this.grid.get(x * 1000 + z), j = l ? l.indexOf(b) : -1; if (j >= 0) l.splice(j, 1); } }
  recol(b) { this.boxes.push(b); for (let i = Math.floor(b.x0 / 20); i <= Math.floor(b.x1 / 20); i++) for (let j = Math.floor(b.z0 / 20); j <= Math.floor(b.z1 / 20); j++) { const k = i * 1000 + j; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(b); } }
  col(x, y, z, w, h, d) {
    const b = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 }; this.boxes.push(b);
    for (let i = Math.floor(b.x0 / 20); i <= Math.floor(b.x1 / 20); i++) for (let j = Math.floor(b.z0 / 20); j <= Math.floor(b.z1 / 20); j++) { const k = i * 1000 + j; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(b); }
    return b;
  }
  near(x, z) { return this.grid.get(Math.floor(x / 20) * 1000 + Math.floor(z / 20)) || []; }
  surface(x, z, y = 1e9, step = 0.7) {
    let h = groundHeight(x, z); if (inRiver(x, z) && h < WATER) h = WATER;
    for (const b of this.near(x, z)) if (x > b.x0 - .25 && x < b.x1 + .25 && z > b.z0 - .25 && z < b.z1 + .25 && b.y1 <= y + step && b.y1 > h) h = b.y1;
    return h;
  }
  isWater(x, z, y) { return y < WATER + .4 && inRiver(x, z); }
  resolve(p, r = .5, height = 1.8) {
    let hit = false;
    for (let gx = -1; gx <= 1; gx += 2) for (let gz = -1; gz <= 1; gz += 2) for (const b of this.near(p.x + gx * r, p.z + gz * r)) {
      if (p.y + height < b.y0 || p.y + .65 > b.y1) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue; hit = true;
      if (d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else { const e = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...e), i = e.indexOf(m); if (i === 0) p.x = b.x0 - r; else if (i === 1) p.x = b.x1 + r; else if (i === 2) p.z = b.z0 - r; else p.z = b.z1 + r; }
    }
    return hit;
  }
  /** distance along a ray before it hits scenery (camera, bolts) */
  ray(o, d, max) {
    for (let t = .4; t < max; t += .45) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < groundHeight(x, z) + .15) return t; for (const b of this.near(x, z)) if (x > b.x0 - .15 && x < b.x1 + .15 && y > b.y0 - .15 && y < b.y1 + .15 && z > b.z0 - .15 && z < b.z1 + .15) return t; }
    return max;
  }
  /* --- sky, sun, water --- */
  sky() {
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.hemi = new THREE.HemisphereLight(0xbfdcff, 0x8a7258, 1);
    const s = this.sun; s.castShadow = this.q > 0; s.shadow.mapSize.setScalar(this.q > 2 ? 4096 : this.q > 1 ? 2048 : 1024); const c = s.shadow.camera; c.left = c.bottom = -75; c.right = c.top = 75; c.near = 1; c.far = 420; s.shadow.bias = -.0006; s.shadow.normalBias = .06; s.shadow.radius = 1.6;
    this.scene.add(s, s.target, this.hemi); if (this.q > 0) { const f = this.far = new THREE.DirectionalLight(0xffffff, 1), k = f.shadow.camera; f.castShadow = true; f.shadow.autoUpdate = false; f.shadow.mapSize.setScalar(2048); k.left = k.bottom = -430; k.right = k.top = 430; k.near = 1; k.far = 1500; f.shadow.bias = -.0016; f.shadow.normalBias = .5; f.shadow.radius = 1.2; this.scene.add(f, f.target); this.farT = 0; this.farP = V(1e5, 0, 0); this.farL = V(); } this.scene.fog = new THREE.Fog(0xffffff, 120, 900);
    this.skyU = { sunDir: { value: V(0, 1, 0) }, top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, night: { value: 0 }, storm: { value: 0 }, t: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 sunDir,top,hor,sunC; uniform float night,storm,t;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(hor,top,pow(y,.55)); float s=max(dot(v,sunDir),0.);
        c+=sunC*(pow(s,900.)*14.+pow(s,24.)*.35+pow(s,4.)*.12)*(1.-storm*.9);
        vec3 md=normalize(vec3(-sunDir.x,abs(sunDir.y)+.35,-sunDir.z)); c+=night*vec3(.9,.95,1.)*smoothstep(.9994,.9997,dot(v,md))*2.;
        if(v.y>.01){ vec2 q=v.xz/(v.y+.18); vec2 g=floor(q*90.); c+=night*step(.9965,h(g))*(.5+.5*sin(t*2.+h(g+3.)*40.))*smoothstep(.02,.3,v.y);
          float cl=smoothstep(.5-storm*.28,.82,fb(q*1.3+t*(.008+storm*.05))); vec3 cc=mix(mix(hor*1.1,vec3(1.),.45)*(1.-night*.85)+sunC*pow(s,3.)*.4,vec3(.1,.11,.15),storm); c=mix(c,cc,cl*smoothstep(.0,.22,v.y)*(.8+storm*.2)); }
        gl_FragColor=vec4(c,1.); }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.scene.add(this.dome);
  }
  setTime(dt, focus) {
    const e = Math.sin((this.time - .25) * TAU), a = (this.time - .25) * TAU, day = smooth(-.08, .35, e), dusk = smooth(-.25, .02, e) * (1 - smooth(.05, .5, e)), st = this.storm; this.night = 1 - smooth(-.12, .12, e);
    const C = (h) => new THREE.Color(h), U = this.skyU;
    const top = C(0x0a1230).lerp(C(0x1c5fbe), day).lerp(C(0x4a3f7c), dusk * .7).lerp(C(0x1b2030), st), hor = C(0x1c2748).lerp(C(0xa9d0ea), day).lerp(C(0xff9a5c), dusk * .85).lerp(C(0x3a4152), st);
    U.top.value.copy(top); U.hor.value.copy(hor); U.sunC.value.copy(C(0xfff0cf).lerp(C(0xff8a3c), dusk)); U.night.value = this.night * (1 - st); U.storm.value = st; U.t.value += dt;
    const dir = V(Math.cos(a) * .85, e, .42).normalize(); U.sunDir.value.copy(dir);
    const L = e > -.03 ? dir : V(-dir.x, Math.abs(dir.y) + .5, -dir.z).normalize();
    this.sun.color.copy(C(0x9db8ff)).lerp(C(0xffb070), dusk).lerp(C(0xfff2dc), day); this.sun.intensity = lerp(1, 4.3, day) * (1 - st * .65) + dusk * 1.1;
    this.sun.target.position.set(Math.round(focus.x / 2) * 2, Math.max(0, focus.y - 8), Math.round(focus.z / 2) * 2); this.sun.position.copy(this.sun.target.position).addScaledVector(L, 210); if (this.far) { this.farT -= dt; if (this.farT < 0 && (Math.hypot(focus.x - this.farP.x, focus.z - this.farP.z) > 90 || this.farL.dot(L) < .9993 || this.farDirty)) { this.farT = 1.5; this.farDirty = 0; this.farP.copy(focus); this.farL.copy(L); this.far.target.position.set(Math.round(focus.x / 10) * 10, 0, Math.round(focus.z / 10) * 10); this.far.position.copy(this.far.target.position).addScaledVector(L, 750); this.far.shadow.needsUpdate = true; } }
    this.hemi.color.copy(top).lerp(C(0xffffff), .35); this.hemi.groundColor.copy(C(0x2c2a3a)).lerp(C(0xa88f70), day); this.hemi.intensity = lerp(2.1, 2.1, day) * (this.scene.environment ? .34 : 1); this.scene.environmentIntensity = lerp(1.1, .5, day) * (this.streetLit ? 1.7 : 1); this.air = this.haze * .12;
    this.haze = lerp(.0019, .0045, this.night) + dusk * .004 + st * .005; this.refU.rT.value += dt;
    this.scene.fog.color.copy(hor).lerp(top, .18); this.scene.fog.near = lerp(this.q ? 260 : 140, 50, st); this.scene.fog.far = lerp(this.q ? 1350 : 1000, 560, st);
    for (const m of this.mats) m.emissiveIntensity = this.night * 1.25; this.signMat.emissiveIntensity = this.night * .75; this.glow.emissiveIntensity = .15 + this.night * 3.2; this.lampMat && (this.lampMat.emissiveIntensity = .05 + this.night * 5);
    { const R = [70, 95, 150, 260][this.q]; for (const m of this.bits) { const c = m.geometry.boundingSphere; m.visible = Math.hypot(c.center.x - focus.x, c.center.y - focus.y, c.center.z - focus.z) < c.radius * .8 + R; } }
    this.dome.position.set(focus.x, 0, focus.z); const w = this.waterU; w.t.value += dt; w.top.value.copy(top); w.hor.value.copy(hor); w.sunDir.value.copy(L); w.sunC.value.copy(this.sun.color).multiplyScalar(this.sun.intensity * .4);
  }
  water() {
    this.waterU = { t: { value: 0 }, top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: V(0, 1, 0) }, sunC: { value: new THREE.Color() }, tRef: this.refU.tRef, refM: this.refU.refM, watOn: this.refU.watOn, rainK: this.refU.wetK };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(130, 1100), new THREE.ShaderMaterial({ transparent: true, uniforms: this.waterU,
      vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: `varying vec3 w; uniform float t,watOn,rainK; uniform vec3 top,hor,sunDir,sunC; uniform sampler2D tRef; uniform mat4 refM;
      vec2 g(vec2 p,vec2 k,float s){ return k*cos(dot(p,k)+t*s); }
      void main(){ vec2 p=w.xz; vec2 s=g(p,vec2(.4,1.1),1.4)*.05+g(p,vec2(-1.3,.7),1.9)*.035+g(p,vec2(2.6,2.2),2.7)*.018+g(p,vec2(-3.1,4.),3.3)*.012+g(p,vec2(.13,-.2),.8)*.12;
        vec3 v=normalize(cameraPosition-w), n=normalize(vec3(-s.x,1.,-s.y)); float f=.04+.96*pow(1.-max(dot(n,v),0.),4.); vec3 r=reflect(-v,n);
        vec3 sk=mix(hor,top,pow(max(r.y,0.),.5)); vec4 rc=refM*vec4(w,1.); vec2 ru=rc.xy/rc.w+n.xz*(.07+rainK*.03); sk=mix(sk,min(texture2D(tRef,ru).rgb,vec3(6.)),watOn*.92); vec3 c=mix(vec3(.03,.16,.17)*(.4+hor),sk,clamp(f*1.25+.05,0.,1.)); c+=sunC*pow(max(dot(r,sunDir),0.),180.)*4.;
        float dd=length(cameraPosition-w); c=mix(c,hor,smoothstep(300.,950.,dd)); gl_FragColor=vec4(c,.94); }` }));
    m.rotation.x = -Math.PI / 2; m.position.set(-180, WATER, 0); this.noMirror.push(m); this.scene.add(m);
  }
  terrain() {
    const N = 224, S = 1120, g = new THREE.PlaneGeometry(S + 240, S, N + 48, N); g.rotateX(-Math.PI / 2); g.translate(120, 0, 0); const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), r = rng(5);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i); let h = groundHeight(x, z); const d = x - riverX(z), m = edge(x, z), city = x > -100 && x < 520 && Math.abs(z) < 280;
      const wm = Math.max(Math.abs(x - WELL.x), Math.abs(z - WELL.z)); if (wm < WELL.half) h = -15; else if (d > 33 && d < 57 && Math.abs(z) < 95) h -= 1.6; else if (city && h < .5) h = -.12;
      p.setY(i, h); const v = r() * .12;
      if (m > 415) c.set(0x3f5a34).lerp(new THREE.Color(0x6c6a5c), smooth(45, 115, h)); else if (hillD(x, z) < HILL.r + 6) c.set(0x66853d).lerp(new THREE.Color(0xa79468), smooth(20, 42, h) * .6); else if (Math.abs(d) < 48) c.set(0x9c8763); else if (city) c.set(0x4b4744); else if (x < -215) c.set(0x8b8260); else c.set(0x84904f);
      c.offsetHSL(0, 0, v - .06); c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))); mesh.receiveShadow = true; this.scene.add(mesh);
  }
  /* --- city blocks --- */
  sign(x, y, z, w, h, face, i) {
    const u = (i % 2) * .5, v = 1 - ((i >> 1) + 1) / 8, uv = [u, v, u + .5, v, u + .5, v + .125, u, v + .125], X = w / 2, b = this.B('g', x, z);
    const c = Math.round(Math.cos(face)), s = Math.round(Math.sin(face)); b.quad([x - X * c, y, z + X * s], [x + X * c, y, z - X * s], [x + X * c, y + h, z - X * s], [x - X * c, y + h, z + X * s], [s, 0, c], 0xffffff, uv);
  }
  chhatri(x, y, z, s, col, dome) { const b = this.B('s', x, z), G = this.G; for (const i of [-1, 1]) for (const j of [-1, 1]) b.at(G.cyl, x + i * s, y + s * .9, z + j * s, col, s * .12, s * 1.8, s * .12); b.box(x, y + s * 1.8, z, s * 2.7, s * .22, s * 2.7, col, { under: 1 }); b.at(G.dome, x, y + s * 2, z, dome, s * 1.15, s * 1.2, s * 1.15); b.at(G.cone, x, y + s * 3.5, z, 0xd9a441, s * .12, s * .7, s * .12); }
  tank(x, y, z) { const b = this.B('s', x, z); b.at(this.G.cyl, x, y + 1, z, this.r.pick([0x1d1f22, 0x2b5d8a, 0xe8e4da]), .85, 1.6, .85); b.at(this.G.dome, x, y + 1.8, z, 0x333333, .85, .35, .85); }
  building(x, z, w, d, h, style, col, y = .2) {
    const r = this.r, bay = [[3.4, 3.6], [4, 3.3], [4.4, 3.6], [5.5, 6]][style]; h = Math.round(h / bay[1]) * bay[1]; if (this.reg) { const P = this.buildings[this.buildings.length - 1]; if (P && P.x === x && P.z === z) { P.h = y + h; P.tw = P.tw || w; P.th = P.th || y + h; } else this.buildings.push({ x, z, w, d, h: y + h, low: y + h, style }); }
    this.B(style, x, z).box(x, y, z, w, h, d, col, { bay, off: r(), top: style === 2 ? 0x8d9498 : 0xb8ab98 }); this.col(x, y, z, w, h, d);
    const b = this.B('s', x, z), t = y + h; if (style !== 3) for (const [a, c, e, f] of [[0, d / 2, w + .4, .35], [0, -d / 2, w + .4, .35], [w / 2, 0, .35, d], [-w / 2, 0, .35, d]]) b.box(x + a, t, z + c, e, .9, f, style === 2 ? 0xc3ccd0 : 0xe6dccb);
    return t;
  }
  /** a hipped slate roof you can stand on */
  roof(x, y, z, w, d, h, c) { if (!this.rg) { const g = this.rg = new THREE.ConeGeometry(Math.SQRT2 * .5, 1, 4).toNonIndexed(); g.rotateY(Math.PI / 4); g.computeVertexNormals(); g.setIndex([...Array(g.attributes.position.count).keys()]); } const b = this.B('s', x, z); b.at(this.rg, x, y + h / 2, z, c, w + 1.6, h, d + 1.6); if (this.reg) this.buildings[this.buildings.length - 1].pit = 1; for (let k = 0; k < 3; k++) { const q = 1 - (k + .5) / 3; this.col(x, y, z, w * q, h * (k + 1) / 3, d * q); } }
  city() {
    const slate = [0x59626e, 0x4c5a66, 0x7d3b30, 0x3b6456, 0x656b73];
    const r = this.r, pal = [0x1f9a94, 0xf0a028, 0xe26a78, 0xf4e6c4, 0xc2502f, 0x3f70c0, 0xf4cc58, 0x6fb487, 0xe98a58, 0xb894d4], apt = [0xf0dcb0, 0xe0a878, 0xb9cdd2, 0xeab89a, 0xa6cdb4, 0xd98a6a], b = (x, z) => this.B('s', x, z);
    this.blocks = [];
    // roads: strips between crossings, so nothing overlaps
    const roadOK = (x, z) => hillD(x, z) > HILL.r + 12;
    this.roadRange = { x: {}, z: {} };
    for (const x of ROADS) { let lo = 277, hi = 277; for (let z = 277; z >= -277; z -= 2) { if (!roadOK(x, z)) break; lo = z; } this.roadRange.z[x] = [lo, hi]; }
    for (const z of ZROADS) { let hi = -97; for (let x = -97; x <= 517; x += 2) { if (!roadOK(x, z)) break; hi = x; } this.roadRange.x[z] = [-97, hi]; }
    this.lanes = []; for (const x of ROADS) this.lanes.push(['z', x, this.roadRange.z[x]]); for (const z of ZROADS) { const R = this.roadRange.x[z]; if (R[1] > 0) this.lanes.push(['x', z, R]); if (R[1] < 300) this.lanes.push(['x', z, [323, 517]]); }
    const road = (x0, x1, z0, z1, c = 0x4c4b4c) => { this.B('r', (x0 + x1) / 2, (z0 + z1) / 2).quad([x0, .03, z1], [x1, .03, z1], [x1, .03, z0], [x0, .03, z0], [0, 1, 0], c); };
    for (const x of ROADS) for (let i = 0; i < ZROADS.length; i++) {
      const z = ZROADS[i], ok = z >= this.roadRange.z[x][0] || x <= this.roadRange.x[z][1] || x >= 330; if (!ok) continue; road(x - 7, x + 7, z - 7, z + 7);
      if (i < ZROADS.length - 1 && z >= this.roadRange.z[x][0]) { road(x - 7, x + 7, z + 7, z + 53); for (let k = 0; k < 6; k++) b(x, z).quad([x - .12, .05, z + 14 + k * 7], [x + .12, .05, z + 14 + k * 7], [x + .12, .05, z + 10 + k * 7], [x - .12, .05, z + 10 + k * 7], [0, 1, 0], 0xe9e4d0); for (const e of [9, 51]) for (let k = -3; k <= 3; k++) b(x, z).quad([x + k * 1.8 - .5, .05, z + e + 1.3], [x + k * 1.8 + .5, .05, z + e + 1.3], [x + k * 1.8 + .5, .05, z + e - 1.3], [x + k * 1.8 - .5, .05, z + e - 1.3], [0, 1, 0], 0xe9e4d0); }
      if (x < 510 && (x + 60 <= this.roadRange.x[z][1] || x >= 330)) { road(x + 7, x + 53, z - 7, z + 7); for (let k = 0; k < 6; k++) b(x, z).quad([x + 10 + k * 7, .05, z + .12], [x + 14 + k * 7, .05, z + .12], [x + 14 + k * 7, .05, z - .12], [x + 10 + k * 7, .05, z - .12], [0, 1, 0], 0xe9e4d0); }
    }
    for (let bx = -60; bx <= 480; bx += 60) for (let bz = -240; bz <= 240; bz += 60) {
      if (hillD(bx, bz) < HILL.r + 34) continue;
      const well = bx === WELL.x && bz === WELL.z, mela = bx === 420 && bz === 0, east = bx >= 300, ek = ((bx + bz * 2) / 60 % 3 + 3) % 3, park = (bx === 60 && bz === -60) || (bx === 180 && bz === 180) || (bx === 360 && bz === 120) || (bx === 480 && bz === -120), special = (bx === 0 && bz === 0) || (bx === 0 && bz === 240) || (bx === 120 && bz === 0) || well || park || mela;
      this.blocks.push([bx, bz]);
      if (well) for (const [a, c, e, f] of [[0, 20.5, 46, 5], [0, -20.5, 46, 5], [20.5, 0, 5, 36], [-20.5, 0, 5, 36]]) b(bx, bz).box(bx + a, -.1, bz + c, e, .3, f, 0xcdb48a);
      else b(bx, bz).box(bx, -.1, bz, 46, .3, 46, park || (bx === 120 && bz === 0) ? 0x6d8445 : special ? 0xd9b98e : 0xa89c8a);
      for (const i of [-1, 1]) for (const j of [-1, 1]) { this.lamps.push([bx + i * 22, .2, bz + j * 22]); if (r() < .7) this.trees.push([bx + i * 22, .2, bz + j * (6 + r() * 6), .7 + r() * .4]); }
      if (park) { for (let i = 0; i < 9; i++) this.trees.push([bx + r.range(-17, 17), .2, bz + r.range(-17, 17), 1.1 + r()]); b(bx, bz).at(this.G.cyl, bx, .5, bz, 0xcdb48a, 5, .6, 5); this.chhatri(bx, .8, bz, 1.8, 0xefe2c8, 0xd98a5a); this.col(bx, 0, bz, 7, .8, 7); (east ? this.extra : this.echoSpots).push([bx, 6, bz]); }
      if (mela) for (const [i, j] of [[-8, 19], [8, 19], [-19, 2], [19, -4], [8, -19.4]]) this.stall(bx + i, bz + j);
      if (special) continue;
      const bazaar = east ? ek === 1 : bz >= 60 && bx <= 120, tower = east ? ek === 0 : bx >= 180 && bz >= -120, eco = east ? this.extra : this.echoSpots;
      if (bazaar) {
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          const x = bx + i * 13, z = bz + j * 13; if (!i && !j) { this.trees.push([x, .2, z, 1]); eco.push([x, 1.5, z]); continue; } if (r() < .06) { this.stall(x, z); continue; }
          const w = 11.5 + r() * 1.3, d = 11.5 + r() * 1.3, t = this.building(x, z, w, d, r.range(7, 17), 0, r.pick(pal)), roll = r();
          if (roll < .3) { r.range(-2, 2); r.range(-2, 2); r.pick([1]); this.roof(x, t, z, w, d, 3.4, this.r2.pick(slate)); } else if (roll < .65) this.tank(x + 3, t, z - 3); else { b(x, z).box(x - 2, t, z + 1, 4, 2.6, 4, 0xe6dccb); this.col(x - 2, t, z + 1, 4, 2.6, 4); ['#d9583b', '#e2a52e', '#2f8f83', '#f3f0e6', '#b0276a'].forEach((c, k) => b(x, z).box(x + 2.2, t + 1, z - 4 + k * 1.5, .06, 1.2 + r() * .5, 1, c)); }
          const face = (nx, nz) => { const fx = x + nx * w / 2, fz = z + nz * d / 2, ang = Math.atan2(nx, nz); this.sign(fx + nx * .12, 3.5, fz + nz * .12, 6.4, 1.5, ang, Math.floor(r() * 16)); const c1 = r.pick([0xd9583b, 0xe2a52e, 0x2f8f83, 0xb0276a, 0x2d5fa8]); for (let k = -3; k < 4; k++) { const ox = nz ? k * 1.35 : nx * .9, oz = nx ? k * 1.35 : nz * .9; b(fx, fz).box(fx + ox, 3.1, fz + oz, nz ? 1.35 : 1.8, .12, nx ? 1.35 : 1.8, k & 1 ? 0xf5ecd8 : c1, { under: 1 }); } b(fx, fz).box(fx + nx * .06, .2, fz + nz * .06, nz ? 5.5 : .2, 2.7, nx ? 5.5 : .2, 0x2a211c); if (r() < .5) { const e = r() < .5 ? 5.2 : -5.2; this.neons.push([fx + (nz ? e : 0) + nx * .1, 5.4, fz + (nx ? e : 0) + nz * .1, nx, nz, Math.floor(r() * 8)]); }
            if (r() < .55 && t > 9) { const jx = fx + nx * .7, jz = fz + nz * .7; b(jx, jz).box(jx, 6.4, jz, 2.4, 2.8, 2.4, 0xf3e8d2, { under: 1 }); b(jx, jz).box(jx + nx * 1.1, 7.1, jz + nz * 1.1, nz ? 1.4 : .3, 1.6, nx ? 1.4 : .3, 0x2c1f1a); b(jx, jz).at(this.G.dome, jx, 9.2, jz, 0xc9694a, 1.35, 1, 1.35); } };
          if (i) face(i, 0); if (j) face(0, j);
        }
      } else if (tower) {
        const h = r.range(46, 98); this.building(bx, bz, 38, 38, 8, 2, 0xe6edf0); for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.neons.push([bx + nx * 19.1 + nz * 9, 3, bz + nz * 19.1 + nx * 9, nx, nz, Math.floor(r() * 8)]); const w = r.range(20, 28), t = this.building(bx, bz, w, w, h, 2, r.pick([0xffffff, 0xd8efe9, 0xf3e3cf, 0xcfdcf0]), 7.4);
        this.building(bx, bz, w * .6, w * .6, 9, 2, 0xdfe8ec, t); b(bx, bz).at(this.G.cyl, bx, t + 17, bz, 0xbfc6ca, .25, 18, .25); this.B('e', bx, bz).at(this.G.sph, bx, t + 26, bz, 0xff5040, .5); for (const s of [-1, 1]) b(bx, bz).box(bx + s * (w / 2 + .3), 7.4, bz, .5, h * .94, 3, 0xe0a05a); eco.push([bx + w / 2 - 2, t + 1.6, bz + w / 2 - 2]);
      } else for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = bx + i * 10.5, z = bz + j * 10.5, w = r.range(15, 18), d = r.range(15, 18), t = this.building(x, z, w, d, r.range(16, 36), 1, r.pick(apt)), pitched = this.r2() < .45; if (pitched) { r(); r(); this.roof(x, t, z, w, d, 4.2, this.r2.pick(slate)); } else { this.tank(x + 4, t, z + 4); this.tank(x + 2, t, z + 4.5); b(x, z).box(x - 4, t, z - 3, 4, 2.8, 5, 0xe0d5c4); this.col(x - 4, t, z - 3, 4, 2.8, 5); } if (r() < .16) eco.push([x, t + (pitched ? 5.6 : 1.5), z]); }
    }
    // strings of prayer flags over the bazaar streets
    for (const x of [-30, 30, 90]) for (let z = 48; z < 262; z += 14) if (Math.abs(((z + 30) % 60) - 30) < 24) this.flags([x - 9, 9.2, z - 2], [x + 9, 8.6, z + 2], 17, 1.5);
  }
  flags(a, c, n, sag) { for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = a[0] + (c[0] - a[0]) * t, z = a[2] + (c[2] - a[2]) * t, y = a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, L = Math.hypot(c[0] - a[0], c[2] - a[2]) / n, ry = Math.atan2(-(c[2] - a[2]), c[0] - a[0]), b = this.B('s', x, z); b.box(x, y, z, L * 1.02, .03, .03, 0xd8d2c4, { ry }); b.box(x, y - .66, z, L * .8, .64, .03, [0x2458b8, 0xf4f2ea, 0xc8302c, 0x2f8f4a, 0xf0b820][i % 5], { ry, under: 1 }); } }
  stall(x, z) { this.stalls.push(Object.assign([x, .2, z], { box: this.col(x, 0, z, 4, 1.3, 2) })); }
  landmarks() {
    const b = (x, z) => this.B('s', x, z), G = this.G, r = this.r;
    // clock tower
    { const S = b(0, 0), tier = (y, w, h, c) => { S.box(0, y, 0, w, h, w, c); S.box(0, y + h - .6, 0, w + 1.2, .6, w + 1.2, 0xf3e8d2, { under: 1 }); this.col(0, y, 0, w, h, w); };
      S.box(0, .2, 0, 20, .8, 20, 0xe6cfa6); this.col(0, 0, 0, 20, 1, 20); tier(1, 12, 9, 0xc4674a); tier(10, 10, 14, 0xd98a5a); tier(24, 8.4, 11, 0xc4674a); this.clockY = 30;
      for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { S.box(nx * 6, 1, nz * 6, nz ? 4 : .4, 6, nx ? 4 : .4, 0x33211b); for (let k = 0; k < 3; k++) S.box(nx * 5.05, 12.5 + k * 3.7, nz * 5.05, nz ? 1.6 : .3, 2.4, nx ? 1.6 : .3, 0x33211b);
        const m = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, g => { g.fillStyle = '#fff6df'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = '#3a2016'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * TAU / 12); g.fillStyle = '#3a2016'; g.fillRect(-4, -106, 8, i % 3 ? 14 : 26); g.restore(); } g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-44, -30); g.moveTo(0, 0); g.lineTo(28, -78); g.stroke(); }), emissive: 0xffd890, emissiveIntensity: .25 })); m.position.set(nx * 4.25, 30, nz * 4.25); m.rotation.y = Math.atan2(nx, nz); this.scene.add(m); }
      for (const i of [-1, 1]) for (const j of [-1, 1]) { this.chhatri(i * 5, 10, j * 5, .8, 0xf3e8d2, 0xe9d9b8); S.box(i * 3.4, 35, j * 3.4, 1, 6, 1, 0xf3e8d2); }
      S.box(0, 41, 0, 9, .7, 9, 0xf3e8d2, { under: 1 }); this.col(0, 41, 0, 9, .7, 9); S.at(G.dome, 0, 41.7, 0, 0x3f8f8a, 4, 4.6, 4); S.at(G.cone, 0, 48, 0, 0xe0a544, .4, 4, .4); S.at(G.tap, 0, 37.6, 0, 0xb87a35, 1.7, 2.8, 1.7);
      for (const i of [-1, 1]) for (const j of [-1, 1]) this.flags([i * 4.6, 41, j * 4.6], [i * 21, 7, j * 21], 26, 2.4); this.echoSpots.push([0, 36.2, 2.7]); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + .39; this.trees.push([Math.cos(a) * 17, .2, Math.sin(a) * 17, .8]); } }
    // station
    { const S = b(0, 298); this.building(0, 298, 74, 16, 12, 3, 0xffe9dc, 0); this.building(0, 297, 18, 20, 18, 3, 0xffffff, 0); for (const x of [-32, 32]) { this.building(x, 297, 9, 18, 18, 3, 0xffffff, 0); S.at(G.dome, x, 18, 297, 0xf3e8d2, 4.6, 5, 4.6); S.at(G.cone, x, 24, 297, 0xe0a544, .3, 2.4, .3); } S.at(G.dome, 0, 18, 297, 0xf3e8d2, 8.4, 8, 8.4); S.at(G.cone, 0, 27.5, 297, 0xe0a544, .4, 4, .4);
      for (let i = -3; i <= 3; i++) if (i) { S.box(i * 8.5, 0, 289.8, 4.6, 6, .5, 0x2a211c); S.at(G.torH, i * 8.5, 6, 289.7, 0xf3e8d2, 2.5, 2.5, 2); } S.box(0, 0, 286.8, 7, 9, .5, 0x2a211c); S.at(G.torH, 0, 9, 286.7, 0xf3e8d2, 3.8, 3.8, 2);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.2), new THREE.MeshStandardMaterial({ map: canvasTex(1024, 150, g => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, 1024, 150); g.fillStyle = '#1b1b1b'; g.font = '800 78px Georgia,serif'; g.textAlign = 'center'; g.fillText('धर्मशाला  DHARAMSHALA', 512, 108); }), emissive: 0xf2c230, emissiveIntensity: .12 })); m.position.set(0, 13.4, 286.8); m.rotation.y = Math.PI; this.scene.add(m);
      S.box(0, 8.3, 318, 90, 1, 9, 0xb8ab98, { under: 1 }); this.col(0, 0, 318, 90, 9.3, 9); S.box(0, 13.5, 319, 80, .3, 8, 0xc9694a, { under: 1 }); this.col(0, 13.5, 319, 80, .3, 8); for (let x = -36; x <= 36; x += 12) S.at(G.cyl, x, 11.4, 319, 0x2f6b66, .18, 4.4, .18);
      S.at(G.cyl, 0, .8, 240, 0xe6cfa6, 7, 1.2, 7); S.at(G.cyl, 0, 1.45, 240, 0x4fa6b8, 6.3, .1, 6.3); S.at(G.tap, 0, 3, 240, 0xe6cfa6, 1.2, 4, 1.2); this.col(0, 0, 240, 11, 1.4, 11); for (const x of [-15, 15]) for (const z of [-14, 0, 14]) this.palms.push([x, .2, 240 + z, 1]); this.echoSpots.push([0, 28, 297]); }
    // cricket maidan
    { const S = b(120, 0); S.at(G.cyl, 120, .22, 0, 0x8fb653, 20, .06, 20); S.box(120, .2, 0, 3, .1, 20, 0xd9bd84); for (const z of [-9, 9]) for (const k of [-.25, 0, .25]) S.box(120 + k, .3, z, .06, .8, .06, 0xf6efdc); for (const i of [-1, 1]) for (const j of [-1, 1]) { S.at(G.cyl, 120 + i * 20, 9, j * 20, 0xb9c0c4, .25, 18, .25); this.B('e', 120, 0).box(120 + i * 20, 17, j * 20, 3.2, 2, .5, 0xfff3cf, { ry: Math.atan2(-i, -j) }); } this.echoSpots.push([120, 1.6, 0]); }
    // stepwell
    { const S = b(WELL.x, WELL.z), W = WELL; for (let i = 0; i < 10; i++) { const o = W.half - i * 1.5, y = -(i + 1) * 1.2, c = i & 1 ? 0xd9b47c : 0xc79d66; for (const [a, cc, w, d] of [[0, o - .75, o * 2, 1.5], [0, -o + .75, o * 2, 1.5], [o - .75, 0, 1.5, o * 2 - 3], [-o + .75, 0, 1.5, o * 2 - 3]]) S.box(W.x + a, y - .5, W.z + cc, w, .5, d, c);
        for (const [a, cc, w, d] of [[0, o + .05, o * 2, .12], [0, -o - .05, o * 2, .12], [o + .05, 0, .12, o * 2], [-o - .05, 0, .12, o * 2]]) S.box(W.x + a, y, W.z + cc, w, 1.2, d, 0xa87f4f); }
      S.box(W.x, -13.4, W.z, 6.5, 1.55, 6.5, 0x2f8f8a); for (const i of [-1, 1]) for (const j of [-1, 1]) this.chhatri(W.x + i * 19.5, .2, W.z + j * 19.5, 1.2, 0xe6cfa6, 0xc9694a); this.echoSpots.push([W.x, -10.4, W.z]); }
    // ghats
    for (let z = -85; z < 90; z += 10) { const rx = riverX(z); for (let i = 0; i < 10; i++) b(rx + 45, z).box(rx + 36 + i * 2, -7, z, 2, 3 + i * .4, 10, i & 1 ? 0xd8b98d : 0xc9a676); if (Math.abs(z) % 30 === 25) { this.chhatri(rx + 58, 0, z, 1.7, 0xf3e8d2, 0xd98a5a); for (let k = 0; k < 3; k++) { b(rx + 50, z).at(G.cyl, rx + 46 + k * 3, .2, z + 4, 0x6b4a30, .06, 5, .06); b(rx + 50, z).at(G.cone, rx + 46 + k * 3, 1.9 + k * .4, z + 4, [0xe2a52e, 0xd9583b, 0xf5ecd8][k], 1.7, .7, 1.7); } } for (let k = 0; k < 7; k++) { const i = Math.floor(r() * 9); this.B('e', rx + 45, z).at(G.sph, rx + 36 + i * 2, -3.85 + i * .4, z + r.range(-4.5, 4.5), 0xffb347, .11); } }
    for (const z of [-55, 5, 62]) { const x = riverX(z) + 64, S = b(x, z); this.building(x, z, 9, 11, 7.2, 0, 0xf6e0b8, 0); for (let k = 0; k < 6; k++) S.box(x, 7.2 + k * 2.2, z, 8 - k * 1.2, 2.2, 9 - k * 1.35, k & 1 ? 0xe39a5b : 0xf3e0bd); S.at(G.sph, x, 21, z, 0xe0a544, .8); this.col(x, 7.2, z, 5.5, 11, 6); }
    this.echoSpots.push([riverX(5) + 45, 0, 5], [riverX(-60) + 10, 0, -60]);
    // boats
    for (let i = 0; i < 12; i++) { const z = -110 + i * 20, x = riverX(z) + 26 + r() * 6; const S = b(x, z); S.at(G.sph, x, WATER + .15, z, [0x2d5fa8, 0xc23b3b, 0xe2a52e, 0x2f8f83][i % 4], 1, .55, 3.6); S.box(x, WATER + .45, z, 1.3, .1, 4.6, 0x8a6a48); }
    // bridges
    for (const z of [-150, 150]) { const S = b(-180, z); S.box(-180, -.7, z, 172, 1, 13, 0xb8a78c, { under: 1 }); this.col(-180, -.7, z, 172, 1, 13); for (const s of [-1, 1]) { S.box(-180, .3, z + s * 6.2, 172, 1, .4, 0xe6dccb); this.col(-180, .3, z + s * 6.2, 172, 1, .4); for (let k = -1; k <= 1; k++) { S.at(G.torH, -180 + k * 46, .3, z + s * 6.4, 0xd1603d, 20, 14, 4); for (let j = -4; j <= 4; j++) S.at(G.cyl, -180 + k * 46 + j * 4, .3 + Math.sqrt(1 - (j / 5) ** 2) * 7, z + s * 6.4, 0xe6dccb, .08, Math.sqrt(1 - (j / 5) ** 2) * 14, .08); } } for (let k = -1.5; k <= 1.5; k++) S.box(-180 + k * 46, -8, z, 4, 7.4, 12, 0x9c8c74); }
    // mill district
    { const S = b(-275, 10); for (const [x, z, w, d, h] of [[-285, -70, 44, 34, 18], [-285, 90, 44, 38, 18], [-300, 10, 24, 60, 24], [-245, -110, 18, 18, 12], [-245, 130, 18, 14, 12]]) { const t = this.building(x, z, w, d, h, 3, r.pick([0xffffff, 0xffe6d8]), 0); for (let k = 0; k < Math.floor(w / 7); k++) S.at(G.tap, x - w / 2 + 4 + k * 7, t + 1, z, 0x7c7f80, 1.2, 2, 1.2); }
      for (const [x, z] of [[-308, -20], [-308, 10], [-308, 40]]) { S.at(G.tap, x, 27, z, 0xb35c40, 2.6, 54, 2.6); S.at(G.cyl, x, 53, z, 0xf3e8d2, 2.1, 1.6, 2.1); this.col(x, 0, z, 4, 54, 4); } for (let i = 0; i < 26; i++) { const x = r.range(-275, -240), z = r.range(-50, 68); if (Math.abs(z - 10) < 34 && x < -262) continue; const s = r.range(1.4, 2.6); S.box(x, 0, z, s, s, s, r.pick([0xa07a4a, 0x8a5f38, 0x5d7a80]), {}); this.col(x, 0, z, s, s, s); } this.echoSpots.push([-308, 55.5, 10], [-285, 20, 90]); }
    for (let i = 0; i < 70; i++) { const x = r.range(-405, -232), z = r.range(-405, 405); if (Math.abs(x + 330) < 12 || (x > -315 && Math.abs(z) < 145) || Math.abs(x - riverX(z)) < 50 || Math.abs(Math.abs(z) - 330) < 12) continue; (r() < .3 ? this.palms : this.trees).push([x, 0, z, 1 + r() * .8]); }
    for (let i = 0; i < 150; i++) { const x = r.range(-90, 640), z = r.range(-410, 410), m = edge(x, z); if (m < 345 || (x < 540 && Math.abs(z) < 290)) continue; this.trees.push([x, 0, z, 1 + r()]); }
    // listening hill: amphitheatre and mast
    { const H = HILL, S = b(H.x, H.z), y = H.h; S.at(G.cyl, H.x, y, H.z, 0xd9b98e, 25, .5, 25); this.col(H.x, y - 1, H.z, 34, 1.25, 34); for (let i = 0; i < 14; i++) { const a = i * TAU / 14, x = H.x + Math.cos(a) * 24, z = H.z + Math.sin(a) * 24; S.at(G.cyl, x, y + 3.5, z, 0xf3e0bd, .7, 7, .7); S.box(x, y + 7, z, 2.2, .8, 2.2, 0xe6cfa6); this.col(x, y - 1, z, 1.4, 9, 1.4); const a2 = a + TAU / 28; if (i !== 4) S.at(G.torH, H.x + Math.cos(a2) * 23.4, y + 7, H.z + Math.sin(a2) * 23.4, 0xe6cfa6, 4.5, 3, 3, 0, -a2 + Math.PI / 2); }
      const mx = H.x + 32, mz = H.z - 14, my = groundHeight(mx, mz); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.at(G.cyl, mx + i * 1.3, my + 20, mz + j * 1.3, 0xc6502f, .16, 40, .16, j * .05, 0, -i * .05); for (let k = 0; k < 12; k++) S.box(mx, my + 2 + k * 3.2, mz, 4 - k * .22, .18, 4 - k * .22, k & 1 ? 0xf3f0e6 : 0xc6502f, { under: 1 }); this.col(mx, my, mz, 2.6, 40, 2.6); this.B('e', mx, mz).at(G.sph, mx, my + 41, mz, 0xff5040, .6); this.echoSpots.push([mx, my + 43, mz], [H.x, y + 2, H.z]);
      for (let i = 0; i < 60; i++) { const a = r() * TAU, d = r.range(36, 82); this.trees.push([H.x + Math.cos(a) * d, groundHeight(H.x + Math.cos(a) * d, H.z + Math.sin(a) * d) - .2, H.z + Math.sin(a) * d, .8 + r() * .6]); } }
  }
  railway() {
    const p = {}, G = this.G, n = Math.round(RAIL_LEN / 8); for (let i = 0; i < n; i++) { const s = (i + .5) * RAIL_LEN / n; railAt(s, p); const L = RAIL_LEN / n, S = this.B('s', p.x, p.z), o = { ry: p.a, under: 1 }; S.box(p.x, 8.2, p.z, L + .3, 1, 6, 0xa99c88, o); for (const k of [-1, 1]) { const ox = p.dz * k, oz = -p.dx * k; S.box(p.x + ox * .8, 9.2, p.z + oz * .8, L + .1, .14, .12, 0x6a625a, { ry: p.a }); S.box(p.x + ox * 2.9, 9.2, p.z + oz * 2.9, L + .3, .7, .25, 0xcdbfa8, { ry: p.a }); }
      const w = Math.abs(p.dx) * L + Math.abs(p.dz) * 6, d = Math.abs(p.dz) * L + Math.abs(p.dx) * 6; this.col(p.x, 8.2, p.z, w, 1, d); if (i % 3 === 0) { S.box(p.x, -8, p.z, 2.4, 16.2, 3.4, 0xb8a78c, { ry: p.a }); this.col(p.x, -8, p.z, 3, 16.2, 3); S.box(p.x, 7.2, p.z, 3.4, 1, 6, 0xcdbfa8, { ry: p.a, under: 1 }); } }
    // the 8:40 local
    this.train = { s: 180, v: 20, target: 20, cars: [], len: 17.5 };
    for (let i = 0; i < 5; i++) { const b = new Batch(), e = new Batch(), L = 16, c = i ? 0x2b6f8f : 0xb8432f; b.box(0, .7, 0, L, 3, 3, c, { under: 1 }); b.box(0, 2.1, 0, L + .05, .95, 3.06, 0xf3e2b8); b.box(0, 3.7, 0, L - .4, .35, 2.7, 0xcfd3d2); for (let k = -3; k <= 3; k++) { e.box(k * 2.1, 2.2, 0, 1.3, .8, 3.12, 0x25343c); } for (const k of [-5.5, -4, 4, 5.5]) for (const j of [-.8, .8]) b.at(G.cyl, k, .45, j, 0x2a2a2a, .45, .2, .45, Math.PI / 2); if (!i) { b.box(L / 2 + .6, .7, 0, 1.4, 2.2, 2.7, c); e.at(G.sph, L / 2 + 1.35, 1.8, 0, 0xfff0c0, .35); b.box(L / 2 + .1, 2.9, 0, .2, .7, 2.4, 0x25343c); }
      const g = new THREE.Group(); g.add(b.mesh(this.solid), e.mesh(this.glow)); this.scene.add(g); this.train.cars.push(g); }
  }
  /** surface on top of the moving train, or null */
  trainTop(p) { for (const c of this.train.cars) { const dx = p.x - c.position.x, dz = p.z - c.position.z; if (dx * dx + dz * dz > 90) continue; const a = c.rotation.y, u = dx * Math.cos(a) - dz * Math.sin(a), v = dx * Math.sin(a) + dz * Math.cos(a); if (Math.abs(u) < 8.6 && Math.abs(v) < 1.7) return { y: RAIL_Y + 3.75, dx: Math.cos(a), dz: -Math.sin(a) }; } return null; }
  /* --- instanced props --- */
  inst(geo, mat, list, f, shadow = true) { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((l, i) => { o.rotation.set(0, 0, 0); o.scale.setScalar(1); f(o, l, i, m); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); return m; }
  instanced() {
    const r = this.r, G = this.G, ico = leafBall(), t = new Batch(), pa = new Batch(), la = new Batch(), lb = new Batch();
    const lo = new THREE.SphereGeometry(1, 8, 6);
    // deodar cedar: flat, drooping tiers
    t.at(G.tap, 0, 1.4, 0, 0x5c4432, .3, 3, .3); for (let i = 0; i < 8; i++) { const k = i / 7, R = 2.15 * (1 - k * .84), g = new THREE.ConeGeometry(1, 1, 18, 2, true), p = g.attributes.position; for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v), a = Math.atan2(x, z), q = Math.hypot(x, z), j = 1 + (Math.sin(a * 5 + i * 2) * .13 + Math.sin(a * 9 + i) * .12) * q; p.setXYZ(v, x * j, y - q * q * .28 + Math.sin(a * 9 + i) * .1 * q, z * j); } g.computeVertexNormals(); t.at(g, Math.sin(i * 2.1) * .1, 2.1 + k * 4.7, Math.cos(i * 1.7) * .1, [0x2f5a3a, 0x3a6a42, 0x2a5038][i % 3], R, 1.5 - k * .5, R, 0, i * .8, 0); }
    // rhododendron in flower
    pa.at(G.tap, 0, .9, 0, 0x6a4a38, .2, 2, .2); for (const [x, y, z, s, c] of [[0, 2.9, 0, 1.5, 0x3f7038], [.9, 2.3, .4, 1.05, 0x356030], [-.9, 2.4, -.4, 1.1, 0x4a7c3e], [.1, 2.3, -1, .95, 0x3a6a35]]) { pa.at(ico, x, y, z, c, s, s * .82, s, x, y, z); for (let k = 0; k < 9; k++) { const a = k * 2.4, e = .15 + k * .09; pa.at(lo, x + Math.cos(a) * Math.cos(e) * s, y + Math.sin(e) * s * .84, z + Math.sin(a) * Math.cos(e) * s, k & 1 ? 0xd8285a : 0xf05a80, .2, .17, .2); } }
    const sway = this.leafMat = foliage(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), this.pedU);
    this.treeM = this.inst(t.geometry(), sway, this.trees, (o, l, i, m) => { o.position.set(l[0], l[1], l[2]); o.rotation.y = r() * 6; o.scale.setScalar(l[3]); m.setColorAt(i, new THREE.Color().setHSL(.1 + r() * .1, .25, .85 + r() * .15)); });
    { // shadows come from a plain stand-in that is only drawn into the shadow map
      const b = new Batch(), low = new THREE.IcosahedronGeometry(1, 0); b.at(new THREE.CylinderGeometry(1, 1, 1, 5), 0, 1.6, 0, 0, .28, 3.4, .28); for (const [x, y, z, s] of []) b.at(low, x, y, z, 0, s, s, s); for (const [y, R, h] of [[2.6, 2, 2], [4.1, 1.5, 2], [5.7, .95, 2.6]]) b.at(new THREE.ConeGeometry(1, 1, 7), 0, y, 0, 0, R, h, R);
      const n = this.trees.length, q = this.inst(b.geometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), this.trees, () => { }); q.instanceMatrix = this.treeM.instanceMatrix; q.count = 0; q.onBeforeShadow = () => { q.count = n; }; q.onAfterShadow = () => { q.count = 0; }; this.treeM.castShadow = false; }
    this.palmM = this.inst(pa.geometry(), sway, this.palms, (o, l) => { o.position.set(l[0], l[1], l[2]); o.rotation.y = r() * 6; o.scale.setScalar(l[3]); });
    la.at(G.cyl, 0, 2.6, 0, 0x2f4f4c, .07, 5.2, .07); la.at(G.cyl, 0, .3, 0, 0x2f4f4c, .16, .6, .16); la.box(0, 5.1, 0, .12, .1, 1.4, 0x2f4f4c); for (const s of [-.7, .7]) lb.at(G.sph, 0, 4.9, s, 0xffe2ad, .22);
    { const b = new Batch(); b.box(0, 0, 0, 4, 1.1, 2, 0x7d5a3c); b.box(0, 1.1, 0, 4.2, .07, 2.2, 0xa07a4a); for (const i of [-1.8, 1.8]) for (const j of [-.9, .9]) b.at(G.cyl, i, 1.7, j, 0x5d4630, .05, 3.4, .05); for (let k = 0; k < 8; k++) b.at(G.tap, -1.75 + k * .5, 3.2, 0, k & 1 ? 0xf5ecd8 : 0xffffff, .28, .1, 1.8, 0, Math.PI / 4 * 0, 0); b.box(0, 3.25, 0, 4.4, .08, 2.6, 0xffffff, { under: 1 }); for (let k = 0; k < 11; k++) b.box(-2 + k * .4, 2.95, 1.31, .4, .32, .03, k & 1 ? 0xf5ecd8 : 0xffffff); const fr = [0xe06a2c, 0xc23b3b, 0x86a63a, 0xf2c230, 0x7a2f5c]; for (let i = 0; i < 5; i++) { b.box(-1.55 + i * .78, 1.17, .25, .7, .1, 1.2, 0x5d4630); for (let k = 0; k < 12; k++) b.at(lo, -1.8 + i * .78 + (k % 3) * .22, 1.33 + (k > 8 ? .16 : 0), -.2 + Math.floor(k / 3) * .26, fr[i], .13); } for (let i = 0; i < 6; i++) b.at(lo, -1.6 + i * .62, 2.8, -.7, i & 1 ? 0xf59a1c : 0xf7c52b, .14); this.stallM = this.stalls.length ? this.inst(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), this.stalls, (o, l, i, m) => { o.position.set(l[0], l[1], l[2]); m.setColorAt(i, new THREE.Color(r.pick([0xffd0a0, 0xffe0b0, 0xc8f0e4, 0xffc8d4]))); }) : null; }
    this.lampMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffb45a }); const pl = (o, l) => o.position.set(l[0], l[1], l[2]); this.lampM = this.inst(la.geometry(), this.solid, this.lamps, pl); this.bulbM = this.inst(lb.geometry(), this.lampMat, this.lamps, pl, false);
  }
  /** the snow peaks behind the city: ridged noise, a snow line that drops in winter, and haze */
  range() {
    const N = 300, M = 22, P = [], I = [], h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return s - Math.floor(s); }, n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); }, rd = (x, y) => { let a = .55, s = 0; for (let k = 0; k < 5; k++) { const q = 1 - Math.abs(n2(x, y) * 2 - 1); s += q * q * a; x = x * 2.07 + 5; y = y * 2.07 + 9; a *= .48; } return s; };
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = i / N * TAU, R = 690 + j / M * 470, x = 120 + Math.sin(a) * R, z = -Math.cos(a) * R, north = Math.pow(clamp(.5 + .5 * Math.cos(a)), 1.4), e = smooth(690, 1000, R) * (1 - .55 * smooth(1040, 1160, R)); const w = i === N ? 0 : i, wx = 120 + Math.sin(w / N * TAU) * R, wz = -Math.cos(w / N * TAU) * R; P.push(x, -8 + e * (90 + 330 * north) * (.35 + rd(wx * .0042 + 20, wz * .0042 + 20) * 1.15), z); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); { const n = g.attributes.normal; for (let j = 0; j <= M; j++) { const a = j * (N + 1), b = a + N, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } } const U = this.skyU;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { sunDir: U.sunDir, sunC: U.sunC, hor: U.hor, top: U.top, night: U.night, storm: U.storm, uSn: SNOW.uSn }, vertexShader: 'varying vec3 w,n; void main(){ w=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 w,n; uniform vec3 sunDir,sunC,hor,top; uniform float night,storm,uSn;\n' + NOISE + 'void main(){ vec3 N=normalize(n); if(N.y<0.) N=-N; float r=fN(w.xz*.05+w.y*.03), f=fN(w.xz*.22+w.y*.11); vec3 q=normalize(N+vec3(r-.5,0.,f-.5)*.7); vec3 c=mix(vec3(.05,.10,.06),vec3(.17,.16,.155),smoothstep(60.,150.,w.y+(r-.5)*70.))*(.6+f*.8); float L=mix(175.,20.,uSn); float s=smoothstep(L-25.,L+45.,w.y+(f-.5)*90.)*smoothstep(.34,.62,q.y+(f-.5)*.3); c=mix(c,vec3(.86,.9,.97),s); float d=max(dot(q,sunDir),0.); vec3 o=c*(sunC*d*1.35*(1.-storm*.7)*(1.-night)+mix(top,hor,.5)*.6+vec3(.02,.03,.05)*night); float hz=mix(.5,.22,smoothstep(20.,260.,w.y))+storm*.3+uSn*.12; gl_FragColor=vec4(mix(o,hor,clamp(hz,0.,.9)),1.); }' })); m.frustumCulled = false; this.scene.add(m);
  }
  /** Dharamshala in 2070: a ropeway to the hill, delivery drones, and light rings over the crossings */
  future() {
    const G = this.G, S = new Batch(), r = this.r2, W = this.rope = [V(150, 47, 262), V(150, 47, -168), V(204, 59, -208)]; this.ropeL = [0, 430, 430 + W[1].distanceTo(W[2])];
    for (const z of [240, 120, 0, -120, -168]) { for (const s of [-1, 1]) { S.box(150 + s * 9, 0, z, .9, 47, .9, 0xdfe6ea); this.col(150 + s * 9, 0, z, .9, 47, .9); } S.box(150, 46.6, z, 19.4, 1, 1.3, 0xdfe6ea, { under: 1 }); this.col(150, 46.6, z, 19.4, 1, 1.3); for (const s of [-1, 1]) this.lines2 = S.at(G.cyl, 150 + s * 9, 30, z, 0xf08a28, .62, .5, .62); }
    S.box(150, 45, 262, 14, 1, 6, 0xc9d4da, { under: 1 }); for (const k of [0, 1]) for (const s of [-3, 3]) { const a = W[k].clone(), b = W[k + 1].clone(); a.x += s; b.x += s; S.at(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, .07, 5), 0, 0, 0, 0x2a2e33); } const sm = S.mesh(this.solid); sm.frustumCulled = false; this.scene.add(sm);
    const c = new Batch(); c.box(0, -4.1, 0, 2.3, 1.2, 3.4, 0xffffff, { under: 1 }); c.box(0, -2.9, 0, 2.2, 1.2, 3.3, 0x20303a); c.box(0, -1.7, 0, 2.4, .25, 3.5, 0xffffff, { under: 1 }); c.box(0, -1.5, 0, .14, 1.55, .14, 0x30353a); c.box(0, -.1, 0, .3, .25, 1.1, 0x30353a); this.pods = this.inst(c.geometry(), this.solid, Array.from({ length: 14 }, (_, i) => i), (o, l, i, m) => m.setColorAt(i, new THREE.Color([0xd9402f, 0xf2b820, 0x2f8f83, 0x2d5fa8][i % 4])));
    const d = new Batch(); d.box(0, -.12, 0, .6, .2, .42, 0xe8edf0, { under: 1 }); d.box(0, -.5, 0, .42, .36, .42, 0xb8814a, { under: 1 }); for (const i of [-1, 1]) for (const j of [-1, 1]) { d.box(i * .36, 0, j * .3, .5, .04, .07, 0x2a2f33, { ry: -i * j * .7 }); d.at(G.cyl, i * .58, .07, j * .48, 0x8a959c, .3, .015, .3); } const nd = this.q > 1 ? 34 : this.q ? 20 : 8; this.dr = Array.from({ length: nd }, () => { const ax = r() < .5; return { ax, line: r.pick(ax ? ZROADS : ROADS), s: r.range(-90, 510), y: r.range(13, 30), v: r.range(6, 13) * (r() < .5 ? 1 : -1), o: r.range(-4, 4), p: r() * 6 }; });
    this.droneM = this.inst(d.geometry(), this.solid, this.dr, () => { }); const le = new Batch(); le.at(G.sph, 0, -.02, .26, 0xffffff, .07); le.at(G.sph, 0, -.02, -.26, 0xffffff, .07); this.droneL = this.inst(le.geometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 3.2, 3.6) }), this.dr, () => { }, false);
    const T = canvasTex(2048, 512, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 512); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; ['धर्मशाला 2070  ✦  DHARAMSHALA 2070  ✦', 'ROPEWAY TO LISTENING HILL  ▲', 'AIR 11  ✦  CLEAN SKY CITY  ✦', 'चाय  ✦  MOMO  ✦  THUKPA  ✦  CHAI'].forEach((t, i) => { let q = 92; do g.font = `800 ${q--}px "Avenir Next","Kohinoor Devanagari",sans-serif`; while (g.measureText(t).width > 1980); g.fillText(t, 1024, 64 + i * 128); }); }); T.wrapS = THREE.RepeatWrapping;
    this.hU = { t: { value: 0 }, T: { value: T }, k: { value: 1 } }; const hg = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), H = [[30, 17, 30, 0], [150, 24, 90, 1], [210, 20, -30, 2], [30, 16, 150, 3], [-30, 16, 90, 0], [330, 18, 30, 1], [390, 18, -90, 0], [90, 17, -90, 2], [450, 17, 90, 3]], hm = this.holo = new THREE.InstancedMesh(hg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.hU, vertexShader: 'varying vec2 u; varying float r,y; void main(){ u=uv; r=float(gl_InstanceID); vec4 p=modelMatrix*instanceMatrix*vec4(position,1.); y=p.y; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying vec2 u; varying float r,y; uniform sampler2D T; uniform float t,k; void main(){ float m=mod(r,4.); vec2 q=vec2(u.x*2.-t*.035,1.-(m+1.-u.y)/4.); float a=gl_FrontFacing?texture2D(T,q).r:0.; float e=smoothstep(.06,.0,u.y)+smoothstep(.94,1.,u.y); float s=.75+.25*sin(y*60.-t*9.); vec3 c=mix(vec3(.1,.85,1.),vec3(1.,.55,.15),step(1.5,m)*step(m,2.5)+step(2.5,m)); gl_FragColor=vec4(c*(a*1.5+e*.9+.045)*s*k,1.); }' }), H.length), mt = new THREE.Matrix4(); H.forEach((h, i) => hm.setMatrixAt(i, mt.makeScale(5.4, 2.1, 5.4).setPosition(h[0], h[1], h[2]))); hm.frustumCulled = false; this.scene.add(hm);
  }
  futureTick(dt, o) {
    const t = this.pedU.value, W = this.rope, L = this.ropeL, E = L[2]; for (let i = 0; i < 14; i++) { const up = i < 7, s = ((t * 5 + (i % 7) * E / 7) % E), q = up ? s : E - s, k = q > L[1] ? 1 : 0; o.position.lerpVectors(W[k], W[k + 1], (q - L[k]) / (L[k + 1] - L[k])); o.position.x += up ? 3 : -3; o.rotation.set(Math.sin(t * .9 + i) * .03, k ? Math.atan2(W[2].x - W[1].x, W[2].z - W[1].z) : 0, 0); o.scale.setScalar(1); o.updateMatrix(); this.pods.setMatrixAt(i, o.matrix); } this.pods.instanceMatrix.needsUpdate = true;
    this.dr.forEach((d, i) => { d.s += d.v * dt; if (d.s > 515) d.s = -95; if (d.s < -95) d.s = 515; const l = d.line + d.o, y = d.y + Math.sin(t * 1.3 + d.p) * .4; if (d.ax) o.position.set(d.s, y, l); else o.position.set(l, y, d.s - 210); o.rotation.set(0, d.ax ? 0 : Math.PI / 2, -d.v * .012); o.scale.setScalar(1.25); o.updateMatrix(); this.droneM.setMatrixAt(i, o.matrix); this.droneL.setMatrixAt(i, o.matrix); }); this.droneM.instanceMatrix.needsUpdate = this.droneL.instanceMatrix.needsUpdate = true;
    this.hU.t.value = t; this.hU.k.value = .55 + this.night * .75;
  }
  /** a fairground with a turning giant wheel */
  mela() {
    const x = 420, z = 0, G = this.G, b = this.B('s', x, z), W = this.wheel = new THREE.Group(), R = 15, B = new Batch(), E = new Batch(); for (const s of [-1.6, 1.6]) { for (const k of [-1, 1]) b.at(G.cyl, x + k * 4.2, 9, z + s * 1.6, 0x1f7f7c, .35, 19.5, .35, 0, 0, k * .44); B.at(G.tor, 0, 0, s, 0xe2a52e, R, R, 1.4); B.at(G.tor, 0, 0, s, 0xb0276a, R * .55, R * .55, 1.2); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; B.at(G.cyl, Math.cos(a) * R / 2, Math.sin(a) * R / 2, s, 0xf3e8d2, .1, R, .1, 0, 0, a + Math.PI / 2); E.at(G.sph, Math.cos(a + .26) * R, Math.sin(a + .26) * R, s, [0xff5c8a, 0xffd23f, 0x5ff0e0][i % 3], .28); } } B.at(G.cyl, 0, 0, 0, 0x333333, .7, 4.6, .7, Math.PI / 2);
    W.add(B.mesh(this.solid), E.mesh(this.glow, false)); W.position.set(x, 18, z); this.scene.add(W); const c = new Batch(); c.box(0, -2.1, 0, 2.2, 1, 1.9, 0xffffff, { under: 1 }); c.at(G.cone, 0, .1, 0, 0xffffff, 1.7, .8, 1.7); for (const i of [-1, 1]) for (const j of [-1, 1]) c.at(G.cyl, i * .9, -.7, j * .8, 0xf3e8d2, .05, 1.9, .05); this.cabins = this.inst(c.geometry(), this.solid, Array.from({ length: 12 }, (_, i) => i), (o, l, i, m) => m.setColorAt(i, new THREE.Color([0xd9583b, 0xe2a52e, 0x2f8f83, 0xb0276a, 0x2d5fa8, 0xf5ecd8][i % 6]))); this.wa = 0;
    b.box(x, .2, z, 12, .5, 7, 0xcdb48a); this.col(x, 0, z, 12, .7, 7); for (const [i, j, k] of [[-15, 13, 0], [15, 13, 1], [-15, -13, 2], [15, -13, 3], [0, 17, 4], [0, -17, 1]]) { const cl = [0xd9583b, 0xe2a52e, 0x2f8f83, 0xb0276a, 0x2d5fa8][k]; for (let q = 0; q < 8; q++) b.at(G.box8 || (G.box8 = new THREE.CylinderGeometry(3.1, 3.1, 2.4, 2, 1, true, 0, TAU / 8)), x + i, 1.4, z + j, q & 1 ? 0xf5ecd8 : cl, 1, 1, 1, 0, q * TAU / 8); b.at(G.cone, x + i, 3.7, z + j, cl, 3.7, 2.3, 3.7); b.at(G.sph, x + i, 5, z + j, 0xe0a544, .22); this.col(x + i, 0, z + j, 5, 2.6, 5); }
    this.extra.push([x, 35, z]);
  }
  birdsInit() {
    const k = new Batch(); k.at(new THREE.OctahedronGeometry(1), 0, 0, 0, 0xffffff, .8, 1, .04); for (let i = 1; i < 6; i++) k.box(Math.sin(i) * .15, -1 - i * .45, 0, .22, .2, .03, 0xffffff); this.kites = Array.from({ length: 16 }, () => ({ x: this.r.range(-80, 130), y: this.r.range(38, 62), z: this.r.range(60, 250), p: this.r() * 6 })); this.kiteM = this.inst(k.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.kites, (o, l, i, m) => m.setColorAt(i, new THREE.Color([0xd9432f, 0xf2c230, 0x2f8f83, 0xb0276a, 0x2d5fa8][i % 5])), false);
  }
  update(dt, hero) {
    this.pedU.value += dt; const o = this._o || (this._o = new THREE.Object3D()), T = this.train; T.v = lerp(T.v, T.target, 1 - Math.exp(-dt)); T.s += T.v * dt; const p = {}; this.futureTick(dt, o);
    this.wa += dt * .12; this.wheel.rotation.z = this.wa; for (let i = 0; i < 12; i++) { const a = this.wa + i * TAU / 12; o.position.set(420 + Math.cos(a) * 15, 18 + Math.sin(a) * 15, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); this.cabins.setMatrixAt(i, o.matrix); } this.cabins.instanceMatrix.needsUpdate = true;
    T.cars.forEach((c, i) => { railAt(T.s - i * T.len, p); c.position.set(p.x, RAIL_Y - .3, p.z); c.rotation.y = p.a; });
    const w = this.pedU.value; this.kites.forEach((k, i) => { o.position.set(k.x + Math.sin(w * .5 + k.p) * 5, k.y + Math.sin(w * .8 + k.p * 2) * 2, k.z + Math.cos(w * .4 + k.p) * 4); o.rotation.set(-.5, Math.sin(w * .3 + k.p) * .5, Math.sin(w * 1.3 + k.p) * .35); o.scale.setScalar(1.5); o.updateMatrix(); this.kiteM.setMatrixAt(i, o.matrix); }); this.kiteM.instanceMatrix.needsUpdate = true;
  }
}
