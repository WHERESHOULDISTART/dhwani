import * as THREE from 'three';
import { V, clamp, rand, pick, TAU } from './util.js';
import { Kit, wheel } from './cars.js';
/* Vehicles you can bump into, stand on, ram and take apart. Every car, helicopter and wreck is a few turned boxes;
   the hero is three stacked spheres pushed out of them. Pieces that come off are real rigid bodies. */
const BOX = { // [centre x,y,z, half x,y,z], measured from the ground under the middle of the vehicle
  taxi: [[0, .6, 0, 2.1, .36, .83], [-.25, 1.18, 0, .9, .27, .64]], hatch: [[.02, .6, 0, 1.8, .37, .8], [-.45, 1.2, 0, 1.0, .26, .62]], suv: [[-.05, .75, 0, 2.2, .41, .92], [-.6, 1.45, 0, 1.35, .33, .72]],
  auto: [[-.2, .97, 0, 1.1, .76, .66], [1.08, .58, 0, .24, .38, .5]], bus: [[0, 1.75, 0, 4.76, 1.35, 1.22]], truck: [[-1.25, 1.45, 0, 2.3, .98, 1.15], [2.3, 1.7, 0, 1.2, 1.25, 1.1]], scoot: [[0, .5, 0, .85, .42, .2]] };
const HELI = [[.1, .05, 0, 2.3, 1.15, 1.0], [0, 1.25, 0, .8, .3, .4], [-4.1, .6, 0, 2.1, .32, .32], [-6.1, 1.1, 0, .38, .95, .12], [.1, -1.45, 0, 1.8, .35, 1.1]];
/* how a car comes apart: door edges, bonnet edge and height, and the band of bodywork a door takes with it */
export const SEAMS = { taxi: { d: [-1, -.16, .74], h: [.98, .95], y: [.34, 1.37] }, hatch: { d: [-1, -.26, .68], h: [.94, .94], y: [.32, 1.38] }, suv: { d: [-1.28, -.34, .82], h: [1.1, 1.14], y: [.44, 1.68] } };
const Y = V(0, 1, 0), bits = n => { let c = 0; for (; n; n &= n - 1) c++; return c; };
export class Solid {
  constructor(G) { this.G = G; this.l = []; this.parts = []; this.mats = new Map(); this.max = [14, 24, 36, 52][G.q]; this.geo(); }
  /** where a vehicle is, how it is turned and how fast it is going */
  frame(o) { if (o.M) { const c = o, f = c._f || (c._f = { o: c, p: V(), q: new THREE.Quaternion(), v: V(), e: new THREE.Euler() }); f.p.set(c.x, c.y, c.z); if (c.q && c.body) { f.q.copy(c.q); f.v.copy(c.body.v); } else { f.q.setFromEuler(f.e.set(c.roll || 0, c.yaw, c.pitch || 0, 'YXZ')); const v = c.mode === 'lane' || c.mode === 'turn' ? c.v : 0; f.v.set(Math.cos(c.yaw) * v, 0, -Math.sin(c.yaw) * v); } f.b = BOX[c.k]; f.R = c.M.len / 2 + .6; return f; }
    if (o.g) { const f = o._f || (o._f = { o, b: HELI, R: 7 }); f.p = o.g.position; f.q = o.g.quaternion; f.v = o.v; return f; }
    const f = o._f || (o._f = { o, b: [[0, 0, 0, ...o.h]], R: Math.hypot(...o.h) + .2 }); f.p = o.b.p; f.q = o.b.q; f.v = o.b.v; return f; }
  /** gather what is close to the action, once a frame */
  gather() { const G = this.G, p = G.hero.pos, l = this.l; l.length = 0; for (const c of G.traffic.cars) if (c.mode !== 'off' && c !== G.drive && Math.abs(c.x - p.x) < 70 && Math.abs(c.z - p.z) < 70) l.push(this.frame(c)); for (const c of G.sky2.l) if (c.st !== 'dead') l.push(this.frame(c)); for (const q of this.parts) if (q.solid) l.push(this.frame(q)); return l; }
  /** push an upright body (feet at p) out of every vehicle; returns the hardest contact, and whether it is standing on one */
  push(p, r, h) {
    let out = null; const c = V(), n = V(), iq = new THREE.Quaternion(), H = [r, h * .5, h - r];
    for (const f of this.l) { const dx = p.x - f.p.x, dy = p.y + h * .5 - f.p.y, dz = p.z - f.p.z, R = f.R + h; if (dx * dx + dy * dy + dz * dz > R * R) continue; iq.copy(f.q).invert();
      for (const b of f.b) for (const y of H) { c.set(p.x, p.y + y, p.z).sub(f.p).applyQuaternion(iq); c.x -= b[0]; c.y -= b[1]; c.z -= b[2]; const qx = clamp(c.x, -b[3], b[3]), qy = clamp(c.y, -b[4], b[4]), qz = clamp(c.z, -b[5], b[5]); n.set(c.x - qx, c.y - qy, c.z - qz); let l = n.length(), pen; if (l >= r) continue;
        if (l > 1e-4) { n.multiplyScalar(1 / l); pen = r - l; } else { const ex = b[3] - Math.abs(c.x), ey = b[4] - Math.abs(c.y), ez = b[5] - Math.abs(c.z), m = Math.min(ex, ey, ez); n.set(m === ex ? Math.sign(c.x) || 1 : 0, m === ey && m !== ex ? Math.sign(c.y) || 1 : 0, m === ez && m !== ex && m !== ey ? Math.sign(c.z) || 1 : 0); pen = m + r; }
        n.applyQuaternion(f.q); if (n.y < 0 && n.y > -.75) { n.y = 0; n.normalize(); } p.addScaledVector(n, pen); const top = n.y > .6; if (!out || top || pen > out.pen) out = { f, o: f.o, n: n.clone(), pen, top: top || (out && out.top), on: top ? f : out && out.on }; } }
    return out;
  }
  /** first vehicle along a line */
  ray(o, d, max, skipSmall) { let best = null; const a = V(), e = V(), iq = new THREE.Quaternion(); for (const f of this.l) { if (skipSmall && (f.R < 1.8 || f.o.k === 'scoot')) continue; iq.copy(f.q).invert(); a.copy(o).sub(f.p).applyQuaternion(iq); e.copy(d).applyQuaternion(iq); for (const b of f.b) { let t0 = 0, t1 = best ? best.t : max; for (let i = 0; i < 3 && t0 <= t1; i++) { const A = a.getComponent(i) - b[i], E = e.getComponent(i), h = b[3 + i]; if (Math.abs(E) < 1e-6) { if (Math.abs(A) > h) t1 = -1; continue; } let u = (-h - A) / E, w = (h - A) / E; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); } if (t0 <= t1 && t0 > .01) best = { t: t0, o: f.o, f }; } } return best; }
  dist(f, p) { const c = V().copy(p).sub(f.p).applyQuaternion(f.q.clone().invert()); let m = 1e9; for (const b of f.b) m = Math.min(m, Math.hypot(Math.max(0, Math.abs(c.x - b[0]) - b[3]), Math.max(0, Math.abs(c.y - b[1]) - b[4]), Math.max(0, Math.abs(c.z - b[2]) - b[5]))); return m; }
  /* ---- the hero meets metal ---- */
  meet(h, k, dt) {
    const G = this.G, o = k.o, v = h.vel, rel = v.clone().sub(k.f.v), hit = -rel.dot(k.n), into = -v.dot(k.n), car = !!o.M, heli = !!o.g; if (hit <= 0) return; const sp = v.length(), dir = v.clone().normalize(), own = Math.max(0, into);
    if (h.slam && h.slam.air) { this.bash(o, 60, dir, 6); v.y = Math.min(v.y, 0); return; } // the landing itself does the rest
    if (own > 21 && !(h.ramT > G.time)) { // flat out: whatever is in the way gets wrecked
      h.ramT = G.time + .3; const heavy = car && o.M.mass > 2000; this.bash(o, sp * 2.3, dir, car ? clamp(sp * .27 * Math.sqrt(900 / o.M.mass), heavy ? 3.1 : 5, 17) : sp * .3); const at = h.center.clone().addScaledVector(dir, .7); G.fx.ring(at, 0xffb43c, .6, 5.5, .4, dir); G.fx.burst(at, [0xffd27a, 0xffffff], 26, 13, .16, .6, -14); G.fx.glass(at, dir, 16); G.audio.crash(1); G.shake(.6); G.rumble(1, 220); G.hitstop = .05; G.crowd.scare(at, 30, 1);
      if (heavy || heli) v.addScaledVector(k.n, own * 1.3); else v.multiplyScalar(.6); return; }
    if (k.top && own > 13) { this.bash(o, own * 1.5, V(0, -1, 0), 0); G.audio.crash(.6); G.shake(.3); }
    const drive = k.f.v.dot(k.n); if (car && drive > 4.5 && !k.top && !(h.ramT > G.time)) { h.ramT = G.time + .7; h.hurt(Math.min(18, drive * 1.2), h.center.clone().addScaledVector(k.n, -1)); v.copy(k.f.v).multiplyScalar(.9).addScaledVector(k.n, 3); v.y = 4; h.grounded = false; o.v = 0; G.audio.play('punch2', .8); G.traffic.horn(o); return; }
    v.addScaledVector(k.n, hit > into ? Math.max(0, into) : hit);
  }
  bash(o, d, dir, pow) { const G = this.G; if (o.M) G.traffic.hurt(o, d, dir, pow); else if (o.g) G.sky2.hit(o, d, dir, pow); else if (o.wreck) { o.hp -= d; if (o.hp <= 0) this.burst(o); } }
  strikeAt(p, dir, d) { for (const e of this.parts) if (e.wreck && this.dist(this.frame(e), p) < 1.4) { this.bash(e, d, dir, 0); this.G.audio.crash(.5); return e; } return null; }
  /** blades: a spinning disc that throws you clear */
  rotor(h, c, r = 5.2) { if (c.st !== 'fly') return; const p = V().subVectors(h.center, c.g.position).applyQuaternion(c.g.quaternion.clone().invert()), y = p.y - 1.62, d = Math.hypot(p.x, p.z); if (d > r + .4 || d < 1 || Math.abs(y) > .95) return; const s = y >= 0 ? 1 : -1, n = V(p.x / d * .5, s, p.z / d * .5).applyQuaternion(c.g.quaternion).normalize(); h.pos.addScaledVector(n, .96 - Math.abs(y)); const vn = h.vel.dot(n); if (vn < 9) h.vel.addScaledVector(n, 9 - vn); if (h.hurt(9, c.g.position) !== 'dodge') { this.G.sky2.hit(c, 26, n.clone().negate(), 3); this.G.audio.play('metal', .9, 1.3); this.G.fx.burst(h.center, [0xffd27a, 0xffffff], 22, 12, .14, .5, -10); } }
  /* ---- pieces ---- */
  geo() {
    const mk = f => { const b = new Kit(); f(b); return b.geometry(); }, g = this.g = {};
    g.door = mk(b => { b.hull([[-.42, -.42], [.4, -.42], [.42, .12], [-.42, .12]], .09, 0xffffff, 1, .03); b.box(0, .1, 0, .84, .03, .11, 0x15171a); for (const [x, y, w, h] of [[-.4, .12, .05, .42], [.38, .12, .05, .3], [-.05, .5, .72, .05]]) b.box(x, y, 0, w, h, .05, 0x202326, { under: 1 }); b.box(-.2, -.02, .05, .16, .035, .03, 0xd8dee2); b.box(0, -.3, -.05, .6, .3, .02, 0x33302c); });
    g.hood = mk(b => { b.hull([[-.42, -.02], [.42, -.09], [.42, -.06], [-.42, .02]], 1.2, 0xffffff, 1, .012); for (const z of [-.35, .35]) b.box(0, -.09, z, .7, .04, .06, 0x3a3d40); });
    g.bump = mk(b => { b.box(0, -.09, 0, .12, .18, 1.5, 0x1b1d20, { under: 1 }); b.box(.055, -.02, 0, .03, .05, 1.3, 0xb9bfc4); });
    g.panel = mk(b => { b.hull([[-.5, -.35], [.3, -.4], [.5, .1], [.1, .38], [-.45, .3]], .07, 0xffffff, 1, .02); b.box(0, 0, -.05, .7, .04, .04, 0x33302c); });
    g.engine = mk(b => { b.box(0, -.25, 0, .6, .45, .5, 0x3c4043, { under: 1 }); for (let i = 0; i < 4; i++) b.box(-.22 + i * .15, .2, 0, .09, .1, .4, 0x6c7276); b.box(.32, -.15, 0, .06, .3, .3, 0x8a4a2c); });
    g.shell = mk(b => { const rust = 0xb0673c, ash = 0x9a948c, soot = 0x5c5650; b.box(0, -.4, 0, 1.9, .1, 1.3, soot, { under: 1 }); for (const z of [-.68, .68]) { b.hull([[-1, -.38], [-.72, -.38], [-.55, -.12], [-.15, -.12], [.02, -.38], [1, -.34], [.92, .02], [.3, .12], [-.95, .08]], .07, z > 0 ? rust : ash, 0, .015, z); b.rod([-.9, .08, z], [-.55, .56, z * .85], .035, ash); b.rod([.3, .1, z], [-.1, .58, z * .85], .035, rust); b.rod([-.55, .56, z * .85], [-.1, .58, z * .85], .035, soot); } b.hull([[-.6, .55], [-.05, .58], [-.02, .62], [-.35, .67], [-.62, .6]], 1.12, rust, 0, .01); b.hull([[.3, .06], [.95, -.06], [.93, 0], [.62, .13], [.32, .11]], 1.2, ash, 0, .01); for (const z of [-.32, .32]) { b.box(-.35, -.34, z, .42, .16, .4, soot, { under: 1 }); b.box(-.56, -.2, z, .1, .56, .38, soot, { under: 1 }); for (let k = 0; k < 3; k++) b.box(-.5, -.1 + k * .14, z, .03, .03, .34, ash, { under: 1 }); } b.rod([.55, -.38, -.75], [.55, -.38, .75], .05, ash); b.box(.62, -.3, 0, .42, .3, .5, soot, { under: 1 }); });
    g.blade = mk(b => { b.box(0, -.025, 0, 4.9, .05, .27, 0x222222, { under: 1 }); b.box(2.1, -.027, 0, .3, .056, .275, 0xe0b030, { under: 1 }); });
    g.boom = mk(b => { b.geo(new THREE.CylinderGeometry(.18, .5, 4.4, 12), new THREE.Matrix4().makeRotationZ(Math.PI / 2), 0xffffff); b.box(-2.05, -.1, 0, .7, 1.5, .1, 0xffffff); b.box(-1.6, -.04, 0, .6, .08, 1.7, 0xffffff); b.box(2.15, -.4, 0, .1, .8, .8, 0x3a2c22); });
    g.wheel = wheel(true); this.half = { door: [.42, .46, .06], hood: [.42, .07, .6], bump: [.08, .1, .75], panel: [.5, .38, .06], engine: [.33, .27, .27], shell: [1, .45, .7], blade: [2.45, .06, .14], boom: [2.2, .5, .5], wheel: [1, 1, .29], hull: [2.1, 1.1, 1] };
  }
  mat(col, burnt) { const k = col + (burnt ? 'b' + burnt : ''); let m = this.mats.get(k); if (!m) this.mats.set(k, m = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: burnt === 2 ? 0xa89c92 : burnt ? 0x3a3430 : col, roughness: burnt ? .95 : .35, metalness: burnt ? 0 : .35, clearcoat: burnt ? 0 : .8, side: THREE.DoubleSide })); return m; }
  /** throw a piece into the world */
  add(kind, p, q, v, o = {}) {
    const G = this.G, s = o.s || 1, h = this.half[kind].map(x => Math.max(.06, x * s)); while (this.parts.length >= this.max) { const i = this.parts.findIndex(x => !x.wreck); this.gone(this.parts[i < 0 ? 0 : i]); } const b = G.phys.body(p, 0, h, o.mass || 24, v, o.w || V(rand(-9, 9), rand(-9, 9), rand(-9, 9))); if (!b) return null; if (q) { const J = G.phys.J, a = new J.Quat(q.x, q.y, q.z, q.w); G.phys.bi.SetRotation(b.id, a, J.EActivation_Activate); J.destroy(a); b.q.copy(q); }
    const m = new THREE.Mesh(o.geo || this.g[kind], o.mat || this.mat(o.col ?? 0xffffff, o.burnt)); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; m.position.copy(p); if (q) m.quaternion.copy(q); G.scene.add(m); const e = { b, m, h, s, t: o.life || rand(22, 34), solid: o.solid ? 1 : 0, wreck: o.wreck ? 1 : 0, hp: o.hp || 0, fire: o.fire || 0 }; this.parts.push(e); return e;
  }
  gone(e) { const i = this.parts.indexOf(e); if (i < 0) return; this.parts.splice(i, 1); this.G.phys.free(e.b); this.G.scene.remove(e.m); }
  clear() { while (this.parts.length) this.gone(this.parts[0]); }
  burst(e) { const G = this.G, p = e.b.p.clone(); G.fx.burst(p, [0xffb060, 0x8a7a68], 40, 11, .2, .9, -12); G.audio.crash(1); this.gone(e); for (let i = 0; i < 6; i++) this.add(pick(['panel', 'panel', 'engine', 'hood']), p.clone().add(V(rand(-.8, .8), rand(.2, 1), rand(-.8, .8))), null, V(rand(-7, 7), rand(4, 9), rand(-7, 7)), { burnt: 1 }); }
  /** a car loses parts as it is beaten in, starting with the side that was struck */
  shed(c, dir, pow, all) {
    const G = this.G, S = SEAMS[c.k], f = this.frame(c), q = f.q.clone(), at = (x, y, z) => V(x, y, z).applyQuaternion(q).add(f.p), out = z => V(0, 0, z).applyQuaternion(q), r = V(0, 0, 1).applyQuaternion(q), side = dir.dot(r) > 0 ? -1 : 1, col = c.col.getHex(), burnt = c.burnt || all, fling = n => n.multiplyScalar(rand(2, 5)).addScaledVector(dir, Math.min(9, pow * .5)).add(f.v).add(V(rand(-1, 1), rand(2.5, 5.5) + (all ? 5 : 0), rand(-1, 1)));
    if (S) { const want = all ? 5 : c.dent < .28 ? 0 : c.dent < .5 ? 1 : c.dent < .74 ? 3 : 5, order = side > 0 ? [1, 4, 16, 2, 8] : [2, 8, 16, 1, 4]; const lx = dir.dot(V(1, 0, 0).applyQuaternion(q)); if (lx < -.6) order.unshift(16); for (const b of order) { if (bits(c.parts) >= want) break; if (c.parts & b) continue; c.parts |= b; if (b === 16) this.add('hood', at(S.h[0] + .45, S.h[1] + .1, 0), q, fling(V(0, 1, 0)), { col, burnt, mass: 18 }); else { const z = b & 5 ? 1 : -1, x = b & 3 ? (S.d[1] + S.d[2]) / 2 : (S.d[0] + S.d[1]) / 2; this.add('door', at(x, S.y[0] + .45, z * (c.M.w / 2 + .14)), z > 0 ? q : q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI)), fling(out(z)), { col, burnt, mass: 22 }); } G.audio.play('metal', .6, rand(.8, 1.2)); } }
    else { const want = all ? 4 : Math.floor(c.dent * 4); while ((c.gen = c.gen || 0) < want) { c.gen++; const z = side * c.M.w / 2; this.add(c.gen === 2 ? 'bump' : 'panel', at(rand(-.4, .4) * c.M.len, rand(.4, .8) * c.M.h, z * 1.1), null, fling(out(side)), { col, burnt, mass: 20, s: c.M.mass > 2000 ? 1.5 : c.M.mass < 200 ? .6 : 1 }); } }
    const xs = [...c.M.wx.flatMap(x => c.M.thin ? [[x, 0]] : [[x, -1], [x, 1]]), ...(c.M.front ? [[c.M.front, 0]] : [])], lose = all ? xs.length : c.dent > .92 ? 1 : 0; for (let i = 0; bits(c.wl) < lose && i < 12; i++) { const j = Math.floor(rand(xs.length)); if (c.wl & (1 << j)) continue; c.wl |= 1 << j; const [x, z] = xs[j]; this.add('wheel', at(x, c.M.r + .1, z * (c.M.w / 2 + .12)), q, fling(out(z || side)), { s: c.M.r, mass: 16, burnt: 0, w: V(rand(-4, 4), rand(-4, 4), rand(-14, 14)) }); }
  }
  /** nothing left to dent: the shell itself breaks up and the car is gone */
  shatter(c, dir) { const G = this.G, f = this.frame(c), p = f.p.clone().add(V(0, c.M.h * .5, 0)), n = c.M.mass > 2000 ? 3 : c.M.mass < 500 ? 0 : 2; G.fx.burst(p, [0xffb060, 0xffffff, 0x8a7a68], 60, 14, .2, 1, -12); G.fx.dust(p, 2, 10); G.audio.crash(1); G.shake(.4); const a = V(1, 0, 0).applyQuaternion(f.q), q = f.q.clone(); c.mode = 'off'; G.traffic.release(c); for (let i = 0; i < n; i++) this.add('shell', p.clone().addScaledVector(a, (i - (n - 1) / 2) * 2.2), q, V(dir.x * 5, rand(3, 6), dir.z * 5).addScaledVector(a, (i - (n - 1) / 2) * 5), { mass: 260, solid: 1, wreck: 1, hp: 70, life: 40, burnt: 0, mat: this.mat(0xffffff, 2), w: V(rand(-3, 3), rand(-3, 3), rand(-3, 3)) }); for (let i = 0; i < 5; i++) this.add(pick(['panel', 'engine', 'bump']), p.clone().add(V(rand(-1, 1), rand(0, 1), rand(-1, 1))), null, V(dir.x * 6 + rand(-7, 7), rand(4, 10), dir.z * 6 + rand(-7, 7)), { burnt: 1 }); }
  update(dt) {
    const G = this.G; for (const e of [...this.parts]) { e.t -= dt; const b = e.b; e.m.position.copy(b.p); e.m.quaternion.copy(b.q); if (e.t < .7) e.m.scale.setScalar(Math.max(.001, e.s * e.t / .7)); if (e.fire > 0) { e.fire -= dt; if (Math.random() < dt * 16) G.fx.puff(b.p.x + rand(-.8, .8), b.p.y + .6, b.p.z + rand(-.8, .8), .8, 0xff8a20, { hot: 6, vy: 2, life: .5, a: .8 }); if (Math.random() < dt * 9) G.fx.puff(b.p.x, b.p.y + 1.2, b.p.z, 1.3, 0x26221f, { vy: 2.8, life: 3, a: .5 }); } if (e.t <= 0 || b.p.y < -8) this.gone(e); }
    this.gather();
  }
}
