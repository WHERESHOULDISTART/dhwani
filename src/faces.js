import * as THREE from 'three';
import { rng, clamp, TAU } from './util.js';
/* Painted faces. Colour plus opacity over the wearer's own skin tone, drawn in centimetres around the middle of the
   head, so one set of drawings serves every skin colour. */
const RX = 10, RY = 13.2, SPAN = 1.8, V0 = .72, VH = .68;
/** texture coordinates for a point of a unit sphere whose sphere-map u is given */
export const faceUV = (u, v) => [(u - .25) * SPAN + .5, (V0 - v) / VH];
export const FACES = [
  { k: 'm', stub: .5 }, { k: 'm', mous: 1, stub: .25 }, { k: 'm', beard: 1, mous: 1 }, { k: 'm', beard: .8, mous: 1, grey: 1, age: 1 }, { k: 'm', mous: 1, grey: 1, age: .8, stub: .3 },
  { k: 'f', lip: '#a8433f' }, { k: 'f', lip: '#b3203a', bindi: '#c01030', kohl: 1 }, { k: 'f', lip: '#a0504a', bindi: '#7a1022', age: .9, grey: 1 }, { k: 'f', lip: '#b8586a', kohl: .7, blush: 1.5 }, { k: 'c', blush: 1.4 }, { k: 'm' }, { k: 'm', stub: .8, mous: .6 }];
export function paintFace(g, N, o, seed = 1) {
  const r = rng(seed * 97 + 5), sx = N * SPAN / TAU / RX, sy = N / VH / Math.PI / RY, HC = o.grey ? '150,146,140' : '22,13,9';
  const q = (X, Y) => { const y = clamp(Y / RY, -.98, .98), x = clamp(X / RX / Math.sqrt(1 - y * y), -.999, .999); return [(Math.asin(x) / TAU * SPAN + .5) * N, (V0 - 1 + Math.acos(y) / Math.PI) / VH * N]; };
  const at = (X, Y, f, m = 1) => { const [x, y] = q(X, Y); g.save(); g.translate(x, y); g.scale(sx * m, sy); f(); g.restore(); };
  const spot = (X, Y, rx, ry, c, a) => at(X, Y, () => { g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); });
  const line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w * sx; g.lineCap = 'round'; g.beginPath(); const p = pts.map(e => q(...e)); g.moveTo(...p[0]); if (p.length === 3) g.quadraticCurveTo(...p[1], ...p[2]); else p.slice(1).forEach(e => g.lineTo(...e)); g.stroke(); };
  const hair = (n, pick, len, dir, a, w = .1) => { for (let i = 0; i < n; i++) { const [X, Y, k = 1] = pick(); if (r() > k) continue; const d = dir(X, Y) + (r() - .5) * .5, L = len * (.6 + r() * .8); line([[X, Y], [X + Math.sin(d) * L, Y - Math.cos(d) * L]], w, `rgba(${HC},${a * (.6 + r() * .4)})`); } };
  const f = o.k === 'f', kid = o.k === 'c';
  // light and shade that small geometry cannot carry
  for (const s of [-1, 1]) { spot(s * 3.7, 1.3, 2.7, 2.0, '58,22,14', .42); spot(s * 5.1, -2.9, 2.9, 2.5, '205,70,55', .15 * (o.blush || 1)); spot(s * 1.5, -1.6, .75, 3.2, '60,24,14', .17); spot(s * 2.6, -5, 1.4, 2.0, '60,24,14', .14); }
  spot(0, -.9, .65, 3.2, '255,214,180', .17); spot(0, -3.3, .9, .8, '255,205,175', .15); spot(0, 5, 5, 1.7, '255,214,180', .08); spot(0, -8.4, 1.8, .55, '50,18,10', .32);
  for (const s of [-1, 1]) { at(s * .78, -4.25, () => { g.fillStyle = 'rgba(38,12,8,.8)'; g.beginPath(); g.ellipse(0, 0, .38, .2, s * -.35, 0, 7); g.fill(); }); line([[s * 1.45, -3.2], [s * 1.75, -3.9], [s * 1.2, -4.35]], .13, 'rgba(60,22,14,.42)'); }
  // eyes
  for (const s of [-1, 1]) at(s * 3.7, 1.05, () => {
    const h = kid ? 1.25 : f ? 1.12 : .95, eye = () => { g.beginPath(); g.moveTo(-1.65, .28); g.quadraticCurveTo(-.6, -1.12 * h, .5, -.86 * h); g.quadraticCurveTo(1.3, -.6, 1.75, -.02); g.quadraticCurveTo(.6, 1.0, -1.65, .28); g.closePath(); };
    if (o.real) { g.strokeStyle = 'rgba(48,18,11,.5)'; g.lineWidth = .14; g.beginPath(); g.moveTo(-1.6, -.5); g.quadraticCurveTo(-.2, -1.7, 1.9, -.6); g.stroke(); return; }
    g.save(); eye(); g.fillStyle = '#e6ddd3'; g.fill(); g.clip(); g.fillStyle = 'rgba(170,80,70,.35)'; g.beginPath(); g.arc(-1.6, .28, .32, 0, 7); g.fill();
    const I = g.createRadialGradient(0, -.08, .1, 0, -.08, .74); I.addColorStop(0, '#2c1408'); I.addColorStop(.6, '#5a3016'); I.addColorStop(1, '#180a05'); g.fillStyle = I; g.beginPath(); g.arc(0, -.08, .74, 0, 7); g.fill(); g.fillStyle = '#080403'; g.beginPath(); g.arc(0, -.08, .33, 0, 7); g.fill();
    const S = g.createLinearGradient(0, -1, 0, .3); S.addColorStop(0, 'rgba(30,10,8,.75)'); S.addColorStop(1, 'rgba(30,10,8,0)'); g.fillStyle = S; g.fillRect(-2, -1.3, 4, 1.6); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(s * -.24 , -.34, .15, 0, 7); g.fill(); g.restore();
    g.lineCap = 'round'; g.strokeStyle = 'rgba(16,7,5,.95)'; g.lineWidth = f ? .24 + (o.kohl || 0) * .1 : .16; g.beginPath(); g.moveTo(-1.65, .26); g.quadraticCurveTo(-.6, -1.12 * h, .5, -.86 * h); g.quadraticCurveTo(1.3, -.6, f ? 2.05 : 1.75, f ? -.28 : -.02); g.stroke();
    g.strokeStyle = `rgba(40,14,9,${o.kohl ? .75 : .38})`; g.lineWidth = o.kohl ? .14 : .09; g.beginPath(); g.moveTo(1.7, .02); g.quadraticCurveTo(.6, 1.0, -1.55, .3); g.stroke(); g.strokeStyle = 'rgba(48,18,11,.5)'; g.lineWidth = .12; g.beginPath(); g.moveTo(-1.5, -.35); g.quadraticCurveTo(-.2, -1.75 * h, 1.8, -.55); g.stroke();
    if (o.age) { g.strokeStyle = `rgba(56,22,13,${.4 * o.age})`; g.lineWidth = .1; for (const k of [0, 1]) { g.beginPath(); g.moveTo(-1.3, .95 + k * .5); g.quadraticCurveTo(.3, 1.7 + k * .5, 1.7, .8 + k * .4); g.stroke(); } for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(2.2, .1 + k * .25); g.lineTo(3.2, .1 + k * .75); g.stroke(); } }
  }, s);
  // brows, hair by hair
  for (const s of [-1, 1]) { const w = f ? .3 : kid ? .3 : .5; for (let i = 0; i < 150; i++) { const t = r(), X = s * (1.75 + t * 4), Y = 2.55 + Math.sin(t * 2.3) * .85 - t * .35 + (r() - .5) * w * 1.7 * (1 - t * .65); line([[X, Y], [X + s * .5, Y + .24 * (1 - t * 1.7)]], .1, `rgba(${HC},${kid ? .5 : .75})`); } }
  // mouth
  { const c = o.lip || (kid ? '#a85a50' : '#8a4438'), a = f ? .82 : .5; g.globalAlpha = a; g.fillStyle = c; const P = p => { g.beginPath(); p.forEach(([k, ...e], i) => { const m = []; for (let j = 0; j < e.length; j += 2) m.push(...q(e[j], e[j + 1])); k ? g.quadraticCurveTo(...m) : i ? g.lineTo(...m) : g.moveTo(...m); }); g.closePath(); g.fill(); }; const w = kid ? 1.9 : f ? 2.25 : 2.45; P([[0, -w, -6.8], [1, -1.1, -6.05, -.5, -5.95], [1, 0, -6.25, .5, -5.95], [1, 1.1, -6.05, w, -6.8], [1, 0, -7.05, -w, -6.8]]); P([[0, -w * .96, -6.85], [1, -1, -7.9, 0, -7.95], [1, 1, -7.9, w * .96, -6.85], [1, 0, -7.0, -w * .96, -6.85]]); g.globalAlpha = 1; spot(0, -7.4, 1, .32, '255,200,190', f ? .4 : .2); line([[-w, -6.78], [0, -7.05], [w, -6.78]], .15, 'rgba(38,10,8,.8)'); for (const s of [-1, 1]) spot(s * (w + .2), -6.75, .4, .4, '40,12,8', .4); }
  if (o.age) { for (const s of [-1, 1]) line([[s * 1.8, -4], [s * 3.3, -5.2], [s * 3.2, -7]], .16, `rgba(56,22,13,${.42 * o.age})`); for (const y of [4.1, 4.9, 5.7]) line([[-4, y], [0, y + .5], [4, y]], .12, `rgba(56,22,13,${.3 * o.age})`); for (const s of [-1, 1]) line([[s * .55, 2.2], [s * .5, 3.2]], .12, `rgba(56,22,13,${.35 * o.age})`); }
  // beard, moustache, stubble
  const jaw = (X, Y) => { const ax = Math.abs(X), top = ax > 6.8 ? 1.2 : -5.4 - Math.max(0, 1 - Math.abs(ax - 4.3) / 2.8) * .3 + Math.max(0, ax - 3.8) * .95; const mouth = Math.hypot(X / 3, (Y + 6.9) / 1.35); return clamp((top - Y) / 1.1) * clamp((mouth - .85) * 4); }, cheek = () => { const X = (r() * 2 - 1) * 9.4, Y = -12.6 + r() * 14; return [X, Y, jaw(X, Y)]; }, down = X => Math.PI - X * .05, lipH = () => { const X = (r() * 2 - 1) * 2.9; return [X, -5.7 + r() * .85 - Math.abs(X) * .16 + .25]; };
  if (o.stub) { for (let i = 0; i < 9000; i++) { const [X, Y, k] = r() < .12 ? [...lipH(), .8] : cheek(); if (r() > k) continue; const [x, y] = q(X, Y); g.fillStyle = `rgba(${HC},${o.stub * .42})`; g.fillRect(x, y, 1.4, 1.4); } }
  const fine = o.real ? .042 : .1; if (o.beard) { for (let i = 0; i < 1500; i++) { const [X, Y, k] = cheek(); if (r() < k) spot(X, Y, .8, .8, HC, (o.real ? .15 : .2) * o.beard); } hair(o.real ? 15000 : 6500, cheek, o.real ? .5 : .9, down, .8 * o.beard, fine); }
  if (o.mous) { for (let i = 0; i < 70; i++) { const [X, Y] = lipH(); spot(X, Y, .55, .35, HC, .3 * o.mous); } hair(o.real ? 1500 : 520, lipH, o.real ? .5 : .75, X => Math.PI - X * .42, .85 * o.mous, fine); }
  if (o.bindi) at(0, 3.15, () => { g.fillStyle = o.bindi; g.beginPath(); g.arc(0, 0, .42, 0, 7); g.fill(); g.fillStyle = 'rgba(255,220,200,.4)'; g.beginPath(); g.arc(-.12, -.12, .12, 0, 7); g.fill(); });
  // roots under the hairline
  for (let i = 0; i < 900; i++) { const X = (r() * 2 - 1) * 9.4, Y = 7 + r() * 1.4 - Math.max(0, Math.abs(X) - 5) * 1.25; spot(X, Y, .7, .8, HC, .16); line([[X, Y - .2], [X * 1.03, Y + .5]], .08, `rgba(${HC},.4)`); } if (!f && !kid) hair(700, () => { const s = r() < .5 ? -1 : 1; return [s * (8.6 + r() * .9), -1.5 + r() * 6]; }, .8, down, .55);
}
/** every face as one texture array */
export function faceArray(N) {
  const L = FACES.length, d = new Uint8Array(N * N * 4 * L), c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
  FACES.forEach((o, l) => { g.clearRect(0, 0, N, N); paintFace(g, N, o, l + 1); const m = g.getImageData(0, 0, N, N).data; for (let i = 0; i < m.length; i += 4) if (!m[i + 3]) { m[i] = 96; m[i + 1] = 50; m[i + 2] = 34; } for (let i = 0; i < N; i++) for (const j of [i, (N - 1) * N + i, i * N, i * N + N - 1]) m[j * 4 + 3] = 0; d.set(m, l * N * N * 4); });
  const t = new THREE.DataArrayTexture(d, N, N, L); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** a head of hair with a natural hairline; uv.y is 0 at the edge so the material can feather it */
export function hairCap(hi, f, crop, ax, R) {
  const S = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, g = new THREE.SphereGeometry(1, hi ? 48 : 14, hi ? 22 : 7), p = g.attributes.position, U = g.attributes.uv, TH = Math.PI * (crop === true ? .56 : .61), k = crop === true ? 0 : 1;
  for (let i = 0; i < p.count; i++) { const v0 = 1 - U.getY(i), a = (U.getX(i) - .25) * TAU, ff = S(.1, .8, Math.cos(a)), th = v0 * (TH - Math.PI * ff * (f ? .265 + .04 * Math.exp(-((a / .22) ** 2)) : crop === 2 ? .3 + .012 * Math.cos(a * 6) - .03 * S(.35, .8, Math.abs(a > Math.PI ? a - TAU : a)) : .262 + .02 * Math.cos(a * 6))), y = Math.cos(th), x = Math.sin(a) * Math.sin(th), z = Math.cos(a) * Math.sin(th), up = Math.max(0, y), fr = clamp(z * 1.5), line = ff * S(.75, 1, v0), tuft = f ? 0 : (Math.sin(a * 7 + y * 9) * .5 + Math.sin(a * 13 - y * 15) * .35 + Math.sin(x * 23 + z * 17) * .4) * .022 * up, vol = 1.012 + k * (up * (f ? .07 : .13) + tuft + (f ? .03 : 0));
    p.setXYZ(i, x * (ax + .004) * vol * (1 - line * .1), y * .137 * vol - (f ? Math.exp(-((x / .05) ** 2)) * .005 * clamp(z * 3 + .6) : 0) + (f ? 0 : k * fr * up * .012), (z * .117 - .003) * vol * (1 - line * .12));
    if (R) { const X = x * (ax + .004), Y = y * .137, Z = z * .117 - .003, l = Math.hypot(X, Y, Z), e = S(1, .8, v0), q = (R(X, Y, Z) + .0012 + e * .004 + Math.max(0, vol - 1) * l * (.25 + .75 * e)) / l, part = f ? Math.exp(-((x / .05) ** 2)) * .005 * clamp(z * 3 + .6) : 0; p.setXYZ(i, X * q, Y * q - part, Z * q); } }
  g.computeVertexNormals(); return g;
}
