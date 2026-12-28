import * as THREE from 'three';
import { V } from './util.js';
/** Verlet cloth: structural, shear and bend constraints, wind, and collision with spheres on the body. */
export class Cloth {
  constructor(scene, mat, nx, ny, w, h, pins, flare = 0) {
    this.nx = nx; this.ny = ny; this.pins = pins; const n = this.n = nx * ny; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.init = 0; this.w = w; this.h = h; const c = [], sx = w / (nx - 1), sy = h / (ny - 1), id = (x, y) => y * nx + x, L = (a, b, l, k) => c.push(a, b, l, k);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const X = sx * (1 + flare * y / (ny - 1)); if (x < nx - 1) L(id(x, y), id(x + 1, y), X, 1); if (y < ny - 1) L(id(x, y), id(x, y + 1), sy, 1); if (x < nx - 1 && y < ny - 1) { L(id(x, y), id(x + 1, y + 1), Math.hypot(X, sy), .5); L(id(x + 1, y), id(x, y + 1), Math.hypot(X, sy), .5); } if (y < ny - 2) L(id(x, y), id(x, y + 2), sy * 2, .25); if (x < nx - 2) L(id(x, y), id(x + 2, y), X * 2, .12); }
    this.c = c; const g = this.g = new THREE.BufferGeometry(), uv = [], ix = []; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) uv.push(x / (nx - 1), 1 - y / (ny - 1)); for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) { const a = id(x, y); ix.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); this.m = new THREE.Mesh(g, mat); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; scene.add(this.m); this.a = pins.map(() => V());
  }
  step(dt, t, back, vel, col, floor) {
    const { p, o, nx, ny, c, a, pins } = this; pins.forEach((q, i) => q.getWorldPosition(a[i])); const top = (x, out) => { const f = x / (nx - 1) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(f)); return a.length < 2 ? out.copy(a[0]) : out.copy(a[i]).lerp(a[i + 1], f - i); }, v = this.v || (this.v = V());
    top(0, v); if (!this.init || Math.hypot(p[0] - v.x, p[1] - v.y, p[2] - v.z) > 4) { this.init = 1; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { top(x, v); const i = (y * nx + x) * 3, d = y / (ny - 1) * this.h; p[i] = o[i] = v.x + back.x * d * .25; p[i + 1] = o[i + 1] = v.y - d; p[i + 2] = o[i + 2] = v.z + back.z * d * .25; } }
    const sub = 2, h = Math.min(dt, .033) / sub, h2 = h * h;
    for (let s = 0; s < sub; s++) {
      for (let i = nx; i < this.n; i++) { const k = i * 3, ph = i * .37, gust = 2.2 + Math.sin(t * 2.3) * 1.4, wx = back.x * gust + Math.sin(t * 4.1 + ph) * 2.2, wz = back.z * gust + Math.cos(t * 3.7 + ph * 1.3) * 2.2; for (let d = 0; d < 3; d++) { const q = p[k + d], ac = d === 1 ? -9.5 + Math.sin(t * 5 + ph) * .9 : d === 0 ? wx : wz; p[k + d] += (q - o[k + d]) * .982 + ac * h2; o[k + d] = q; } }
      for (let x = 0; x < nx; x++) { top(x, v); p[x * 3] = v.x; p[x * 3 + 1] = v.y; p[x * 3 + 2] = v.z; }
      for (let it = 0; it < 4; it++) { for (let i = 0; i < c.length; i += 4) { const A = c[i] * 3, B = c[i + 1] * 3, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, f = (l - c[i + 2]) / l * c[i + 3], wa = c[i] < nx ? 0 : 1, wb = c[i + 1] < nx ? 0 : 1, W = wa + wb; if (!W) continue; const fa = f * wa / W, fb = f * wb / W; p[A] += dx * fa; p[A + 1] += dy * fa; p[A + 2] += dz * fa; p[B] -= dx * fb; p[B + 1] -= dy * fb; p[B + 2] -= dz * fb; }
        for (let i = nx; i < this.n; i++) { const k = i * 3; for (const S of col) { const dx = p[k] - S.x, dy = p[k + 1] - S.y, dz = p[k + 2] - S.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < S.r * S.r) { const l = Math.sqrt(d2) || 1e-4, f = S.r / l; p[k] = S.x + dx * f; p[k + 1] = S.y + dy * f; p[k + 2] = S.z + dz * f; } } if (p[k + 1] < floor) p[k + 1] = floor; } }
    }
    this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
  }
}
