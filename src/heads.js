import * as THREE from 'three';
/* Head shapes sampled from GNM Head, Google's statistical model of the human head (Apache 2.0, see CREDITS.md).
   They were sampled, given expressions and simplified with meshoptimizer offline; nobody in particular is depicted.
   Positions are stored around the middle of the head, 1.695 m above the feet. */
const buf = await fetch(new URL('../assets/heads.bin', import.meta.url)).then(r => r.arrayBuffer()), hl = new DataView(buf).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
const raw = n => { const [o, k, t] = M.parts[n]; return new ({ i2: Int16Array, u2: Uint16Array, u1: Uint8Array }[t])(buf, 4 + hl + o, k); };
const meters = n => Float32Array.from(raw(n), v => v / M.q), O = [0, 1.695, .012];
export const EYES = { at: M.eyes, r: M.er };
/** kind: 'near' or 'far' with an outfit's name, or 'hero' */
export function head(kind, who = 'pos') {
  const p = meters(`${kind}.${who}`), u = Float32Array.from(raw(kind + '.uv'), v => v / 10000), c = Float32Array.from(raw(kind + '.col'), v => v / 255), h = { p, u, c, i: raw(kind + '.idx'), ear: raw(kind + '.ear'), n: p.length / 3, O };
  // the shoulders belong to the clothes: draw the base of the neck in
  for (let i = 0; i < p.length; i += 3) { const y = p[i + 1]; if (y > -.125) continue; const z = p[i + 2] + .016, r = Math.hypot(p[i], z), k = Math.min(1, (-.125 - y) / .05), m = .064 - k * .014; if (r > m) { const f = (m + (r - m) * Math.max(0, .35 - k)) / r; p[i] *= f; p[i + 2] = z * f - .016; } }
  if (kind === 'hero') { h.part = raw('hero.part'); h.morph = Object.fromEntries(['blink', 'shout', 'smile', 'frown'].map(k => [k, meters('hero.' + k)])); } return h;
}
/** how far the scalp is from the middle of the head in any direction, ears left out: hair and hats are fitted to it */
export function scalp(h) {
  const W = 48, H = 24, R = new Float32Array(W * H), { p, i, ear } = h, put = (x, y, z) => { const r = Math.hypot(x, y, z), a = (Math.atan2(x, z) / Math.PI / 2 + 1) % 1, b = Math.acos(y / r) / Math.PI, k = Math.min(H - 1, b * H | 0) * W + (a * W | 0) % W; if (r > R[k]) R[k] = r; };
  for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3]; if (ear[i[t]] || ear[i[t + 1]] || ear[i[t + 2]] || p[a + 1] < -.13) continue; for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6 - u; v++) { const f = u / 6, g = v / 6, e = 1 - f - g; put(p[a] * f + p[b] * g + p[c] * e, p[a + 1] * f + p[b + 1] * g + p[c + 1] * e, p[a + 2] * f + p[b + 2] * g + p[c + 2] * e); } }
  for (let n = 0; n < 6; n++) { const q = R.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!q[y * W + x]) { let s = 0, k = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = y + dy < 0 || y + dy >= H ? 0 : q[(y + dy) * W + (x + dx + W) % W]; if (v) { s += v; k++; } } if (k) R[y * W + x] = s / k; } }
  return (x, y, z) => { const l = Math.hypot(x, y, z) || 1, a = ((Math.atan2(x, z) / Math.PI / 2 + 1) % 1) * W - .5, b = Math.acos(y / l) / Math.PI * H - .5, x0 = Math.floor(a), y0 = Math.floor(b), fx = a - x0, fy = b - y0, g = (i, j) => R[Math.min(H - 1, Math.max(0, j)) * W + ((i % W) + W) % W]; return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy; };
}
/** an eyeball that looks along +z */
export function eyeball(tex) { const g = new THREE.SphereGeometry(EYES.r, 24, 24); g.rotateX(Math.PI / 2); return new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: tex, roughness: .25, clearcoat: 1, clearcoatRoughness: .04 })); }
