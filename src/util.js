import * as THREE from 'three';
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export function rng(seed) { let s = seed >>> 0; const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.range = (a, b) => a + f() * (b - a); f.pick = a => a[Math.floor(f() * a.length)]; return f; }
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const _c = new THREE.Color(), _v = V(), _nm = new THREE.Matrix3();
/** Accumulates many shapes into one vertex-coloured geometry, so a whole district is a single draw call. */
export class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, n, col, uv) {
    const o = this.p.length / 3; _c.set(col);
    for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(_c.r, _c.g, _c.b); }
    this.u.push(...(uv || [0.004, 0.004, 0.004, 0.004, 0.004, 0.004, 0.004, 0.004]));
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** y is the bottom. o.bay = [bayWidth, floorHeight] tiles a 4x4 facade texture in whole windows. */
  box(x, y, z, w, h, d, col, o = {}) {
    const X = w / 2, Z = d / 2, s = Math.sin(o.ry || 0), c = Math.cos(o.ry || 0);
    const P = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], N = (a, e) => [a * c + e * s, 0, -a * s + e * c];
    const uv = len => {
      if (!o.bay) return null;
      const nu = Math.max(1, Math.round(len / o.bay[0])) / 4, nv = Math.max(1, Math.round(h / o.bay[1])) / 4;
      const a = Math.floor((o.off || 0) * 4) / 4, b = Math.floor((o.off || 0) * 16 % 4) / 4;
      return [a, b, a + nu, b, a + nu, b + nv, a, b + nv];
    };
    this.quad(P(-X, 0, Z), P(X, 0, Z), P(X, h, Z), P(-X, h, Z), N(0, 1), col, uv(w));
    this.quad(P(X, 0, -Z), P(-X, 0, -Z), P(-X, h, -Z), P(X, h, -Z), N(0, -1), col, uv(w));
    this.quad(P(X, 0, Z), P(X, 0, -Z), P(X, h, -Z), P(X, h, Z), N(1, 0), col, uv(d));
    this.quad(P(-X, 0, -Z), P(-X, 0, Z), P(-X, h, Z), P(-X, h, -Z), N(-1, 0), col, uv(d));
    this.quad(P(-X, h, Z), P(X, h, Z), P(X, h, -Z), P(-X, h, -Z), [0, 1, 0], o.top || col);
    if (o.under) this.quad(P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), [0, -1, 0], col);
    return this;
  }
  geo(g, m, col) {
    const o = this.p.length / 3, p = g.attributes.position, n = g.attributes.normal; _c.set(col); _nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.u.push(0.004, 0.004); this.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(o + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.i.push(o + i);
    return this;
  }
  at(g, x, y, z, col, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    return this.geo(g, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)), col);
  }
  get empty() { return !this.p.length; }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('color', F(this.c, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
  mesh(mat, cast = true, recv = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
}
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
