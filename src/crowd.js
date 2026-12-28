import * as THREE from 'three';
import { V, clamp, damp, dampAng, angDiff, rand, pick, TAU, Batch } from './util.js';
import { groundHeight } from './world.js';
import { FACES } from './faces.js';
import { peopleMats, wardrobe, OUTFITS, CL, FRAMES, PAT, CLOCK } from './people.js';
/* Who is on the street and what they do about it. People live on the pavements around the player, cross with the
   lights, chat, check phones and open umbrellas; when something happens they stare, film, cheer, duck or run. */
const SAY = { flee: ['भागो!', 'Run!', 'Arre baap re!', 'Hato, hato!', 'Not again!', 'My scooter!'], film: ['Are you getting this?', 'Send it to the family group!', 'Record it, record it!'], cheer: ['Veer! Veer!', 'वाह!', 'Shabash, beta!', 'That’s our boy!'], point: ['Up there, look!', 'वो देखो!', 'He’s flying!'], down: ['My back…', 'Arre! Careful!', 'I’m fine. I’m fine.'], fist: ['Watch where you’re going!', 'Andha hai kya?', 'I’m walking here, bhai!'], rain: ['Not my clean shirt!', 'Chai weather.', 'The laundry!'], chat: ['Kya haal hai?', 'Two rupees more, final.', 'Did you hear the bells?', 'My cousin knows him.'], cower: ['Bachao!', 'Make it stop!'] };
const SK = [[.4, .2, .115], [.5, .27, .165], [.34, .16, .09], [.58, .34, .22], [.27, .12, .065], [.54, .3, .185]], C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const TOP = ['#e9e2d0', '#2f6fb0', '#d9583b', '#e2a52e', '#2f8f83', '#b0276a', '#8fb7d9', '#f0c9c0', '#5d7a3a', '#7a3f8c'].map(C), BOT = ['#23262e', '#4a3b2c', '#6b6452', '#1f3350', '#8a7a5c'].map(C), SIL = ['#d11f4a', '#f08a1c', '#0f8f7a', '#7a1f8c', '#f2b81f', '#1c5fb8', '#c2185b', '#3f9b3a'].map(C);
const WOOL = ['#6b2233', '#2f4a3c', '#3a4766', '#8a5a2c', '#5a4a44', '#9a8c78', '#23303f', '#7a3a24'].map(C), JACK = ['#c23b2a', '#1f4f8a', '#d98a1c', '#26443a', '#2b2f38', '#7a2a4c', '#4f7f8a', '#8a8f94', '#b8a27a'].map(C);
const O = 21.3;
export class Crowd {
  constructor(G) {
    this.G = G; const w = this.w = G.world, q = G.q; this.n = q > 2 ? 190 : q > 1 ? 150 : q ? 90 : 44; const { m, d } = peopleMats(q); this.mat = m;
    this.key = new Map(w.blocks.map(b => [b[0] + ',' + b[1], b])); this.t = 0; this.barks = 0;
    const cap = this.n + 30; this.meshes = wardrobe().map((g, o) => g.map((geo, lod) => { const im = new THREE.InstancedMesh(geo, m, cap), A = {}; for (const [n, k] of [['iA', 4], ['iB', 4], ['iT', 3], ['iL', 3], ['iC', 3], ['iS', 3]]) { A[n] = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, A[n]); } im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.customDepthMaterial = d; im.castShadow = !!lod; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; G.scene.add(im); const M = { im, A, n: 0, s: 0 }; im.onBeforeShadow = () => { im.count = M.s; }; im.onAfterShadow = () => { im.count = M.n; }; return M; }));
    // hand-held things: umbrellas and phones
    const um = new Batch(), ug = new THREE.SphereGeometry(.62, 8, 4, 0, TAU, 0, Math.PI * .36); um.at(ug, 0, -.02, 0, 0xffffff); um.at(new THREE.CylinderGeometry(.008, .008, .85, 5), 0, .18, 0, 0x555555); this.um = w.inst(um.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .6 }), Array.from({ length: cap }, () => 0), (o, l, i, k) => { o.scale.setScalar(.001); k.setColorAt(i, new THREE.Color(pick([0x1d1f24, 0x1d1f24, 0xc23b3b, 0x2d5fa8, 0xe2a52e]))); }); this.um.count = 0;
    const ph = new Batch(); ph.box(0, -.075, 0, .075, .15, .01, 0x15171c); ph.box(0, -.066, .0055, .066, .132, .002, 0x9fd8ff); this.ph = w.inst(ph.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3 }), Array.from({ length: cap }, () => 0), o => o.scale.setScalar(.001), false); this.ph.count = 0;
    this.list = Array.from({ length: this.n }, (_, i) => this.make(i)); this.riders = []; this.extra = []; this.o = new THREE.Object3D(); this.M = new THREE.Matrix4(); this.box = document.querySelector('#barks'); this.first = 1;
  }
  make(i) {
    const o = pick([0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 4, 5, 6, 6, 7, 8, 9, 9]), F = OUTFITS[o], sari = F.n === 'sari', p = { i, o, on: false, x: 0, y: .2, z: 0, yaw: rand(TAU), sp: 0, st: 'walk', t: 0, ph: rand(1), clip: CL.idle, old: CL.idle, bl: 0, look: 0, fear: 0, nerve: Math.random(), v: rand(1.05, 1.65) * (F.kid ? 1.15 : F.old ? .7 : 1), sc: F.kid ? rand(.66, .8) : rand(.95, 1.08) * (F.fem ? .94 : 1.0), sk: pick(SK), vy: 0, vx: 0, vz: 0, umb: Math.random() < .5, side: Math.random() < .5 ? 1 : -1 };
    let t = pick(TOP), l = pick(BOT), a = pick(SIL), p1 = 0, p2 = 0; const n = F.n; if (sari) { t = pick(WOOL); l = pick(SIL); p2 = Math.random() < .75 ? pick([PAT.rose, PAT.vine, PAT.redsilk, PAT.indigo, PAT.paisley]) + 1 : 0; } else if (n === 'salwar') { t = pick(SIL); l = pick([C('#e6dcc6'), ...WOOL]); a = pick(WOOL); p1 = pick([0, 0, PAT.cream + 1, PAT.indigo + 1, PAT.redsilk + 1]); } else if (n === 'kurta') { t = pick([C('#e6dfcd'), C('#d3bd96'), C('#9db6c0'), C('#c49a6c')]); l = C('#ddd5c4'); a = pick(WOOL); } else if (n === 'elder') { t = pick([C('#b9ab94'), C('#8b8074'), C('#5d5148')]); l = C('#cfc6b4'); a = pick(SIL); } else if (n === 'pupil') { t = pick([C('#7a1f2c'), C('#1f4a3a'), C('#1d2f55')]); l = C('#4b4f58'); } else if (n === 'guard') { t = C('#8a7a4e'); l = C('#3a3526'); a = C('#f08a1c'); } else if (n === 'monk') { t = C('#d9971f'); l = C('#6d1420'); a = C('#7a1826'); } else { t = pick(JACK); if (n === 'jeans' || n === 'hiker') l = pick([C('#27405f'), C('#1c2b40'), C('#4c6480')]); }
    p.face = pick(F.face);
    p.T = t; p.L = l; p.C = a; p.pat = p1 + p2 * 10 + p.face * 100; p.grey = FACES[p.face].grey ? 1 : 0; return p;
  }
  blockNear(x, z, r0, r1) { const l = this.w.blocks.filter(([a, b]) => { const d = Math.hypot(a - x, b - z); return d >= r0 && d <= r1; }); return l.length ? pick(l) : null; }
  /** put someone back on a pavement, out of sight unless the city is just loading */
  place(p, h) {
    const near = this.first || this.G.state === 'title', b = this.blockNear(h.x, h.z, near ? 0 : 55, 135); p.on = !!b; if (!b) return; const s = pick([0, 1, 2, 3]), u = rand(-O, O), o = O + rand(-1.1, .9), [x, z] = [[u, o], [o, u], [u, -o], [-o, u]][s]; p.b = b; p.x = b[0] + x; p.z = b[1] + z; p.y = groundHeight(p.x, p.z); p.vx = p.vz = p.vy = 0; p.fear = 0; p.off = o - O; if (!near) { const c = this.G.camera, d = V(p.x - c.position.x, 0, p.z - c.position.z), f = c.getWorldDirection(V()); if (d.length() < 85 && d.normalize().dot(f) > .45) { p.on = false; return; } } this.corner(p, s); this.set(p, 'walk'); if (Math.random() < .2) { this.set(p, 'talk'); p.t = rand(5, 25); p.yaw = rand(TAU); }
  }
  corner(p, s) { const c = [[1, 1], [1, 1], [1, -1], [-1, 1]][s ?? 0].map((v, i) => v * (Math.random() < .5 && i === (s & 1) ? -1 : 1)); p.cx = c[0]; p.cz = c[1]; this.goal(p); }
  goal(p) { const o = O + p.off; p.gx = p.b[0] + p.cx * o; p.gz = p.b[1] + p.cz * o; }
  next(p) { // at a corner: carry on round the block, or cross the road with the lights
    if (Math.random() < .42) { const ax = Math.random() < .5, nb = this.key.get(ax ? `${p.b[0] + p.cx * 60},${p.b[1]}` : `${p.b[0]},${p.b[1] + p.cz * 60}`); if (nb) { p.cross = { ax, nb }; this.set(p, 'wait'); p.t = 14; return; } }
    if (Math.random() < .5) p.cx *= -1; else p.cz *= -1; this.goal(p); if (Math.random() < .12) { this.set(p, pick(['talk', 'film', 'talk'])); p.t = rand(3, 12); }
  }
  set(p, st) { p.st = st; p.t = 0; p.said = 0; }
  bark(p, k, ch = .3) { if (this.G.state !== 'play' || !this.box || this.barks > 4 || Math.random() > ch) return; const d = Math.hypot(p.x - this.G.hero.pos.x, p.z - this.G.hero.pos.z); if (d > 34) return; const e = document.createElement('span'); e.textContent = pick(SAY[k]); this.box.append(e); this.barks++; p.bark = { e, t: 2.4 }; }
  scare(at, r, k = 1) { for (const p of this.list) { if (!p.on || p.st === 'air' || p.st === 'down') continue; const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < r && Math.abs(at.y - p.y) < r) { p.fear = Math.max(p.fear, k * (1.2 - d / r)); p.sx = at.x; p.sz = at.z; p.delay = rand(.04, .4) + d * .006; } } }
  /** shove people off their feet; they always get up again */
  knock(at, r, pow) { let n = 0; for (const p of this.list) { if (!p.on || p.st === 'air') continue; const dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz); if (d > r || Math.abs(at.y - p.y) > r + 1.5) continue; const k = pow * (1.1 - d / r); p.vx = dx / (d || 1) * k; p.vz = dz / (d || 1) * k; p.vy = 2.5 + k * .45; p.yaw = Math.atan2(-dx, -dz); this.set(p, 'air'); p.fear = 1; p.sx = at.x; p.sz = at.z; n++; } return n; }
  /** a driver jumps out and runs */
  eject(x, z, yaw, as) { const h = this.G.hero.pos; let b = null, bd = 60; for (const p of this.list) { const d = p.on ? Math.hypot(p.x - h.x, p.z - h.z) : 999; if (d > bd) { bd = d; b = p; } } if (!b) return; b.on = true; b.x = x; b.z = z; b.y = groundHeight(x, z); b.yaw = yaw; b.b = this.w.blocks.reduce((a, c) => Math.hypot(c[0] - x, c[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? c : a); b.off = 0; b.cx = b.cz = 1; this.goal(b); if (as) { for (const k of ['o', 'T', 'L', 'C', 'sk', 'pat', 'grey', 'sc']) b[k] = as[k]; b.fear = 0; this.set(b, 'cheer'); b.t = -4; this.bark(b, 'cheer', 1); return; } b.fear = 1; b.sx = h.x; b.sz = h.z; b.delay = 0; this.set(b, 'walk'); }
  update(dt) { CLOCK.value += dt;
    const G = this.G, h = G.hero, hp = G.state === 'title' ? G.camera.position : h.pos, rain = G.weather.rain, sig = G.traffic, foes = G.enemies.filter(e => e.alive); this.t += dt; const fast = h.vel.length(), low = hp.y < 26, wow = G.state === 'play' && low && (h.flying || G.combat || h.beam);
    if ((this.ft = (this.ft || 0) - dt) < 0) { this.ft = .35; for (const e of foes) this.scare(e.foot || e.pos, 15, .8); if (G.combat && Math.random() < .3) this.scare(hp, 13, .55); }
    for (const p of this.list) {
      const dx = hp.x - p.x, dz = hp.z - p.z, dist = Math.hypot(dx, dz); if (!p.on || dist > 165) { this.place(p, hp); if (!p.on) continue; }
      p.t += dt; let want = p.v, face = null, clip = 'idle', rate = .5, mx = 0, mz = 0; p.dist = dist;
      if (p.delay > 0 && (p.delay -= dt) <= 0 && p.fear > .15 && !['flee', 'cower', 'air', 'down', 'up'].includes(p.st)) { const n = p.nerve + (1 - p.fear) * .5; if (n < .3) { this.set(p, 'cower'); p.t = -rand(2, 5); this.bark(p, 'cower', .3); } else if (n > 1.12) { this.set(p, 'film'); p.t = -rand(5, 11); this.bark(p, 'film', .5); } else { this.set(p, 'flee'); p.t = -rand(3.5, 8); this.bark(p, 'flee', .35); } }
      p.fear = Math.max(0, p.fear - dt * .12);
      switch (p.st) {
        case 'walk': case 'cross': {
          const gx = p.gx - p.x, gz = p.gz - p.z, l = Math.hypot(gx, gz); if (l < .7) { if (p.st === 'cross') { p.b = p.cross.nb; p.cx = p.cross.ax ? -p.cx : p.cx; p.cz = p.cross.ax ? p.cz : -p.cz; p.cross = null; p.st = 'walk'; } this.next(p); break; }
          mx = gx / l; mz = gz / l; const wet = rain > .35; if (wet && !p.umb) { want = p.v * 2.3; clip = 'rain'; rate = 1.7; if (!p.said) { p.said = 1; this.bark(p, 'rain', .12); } } else { if (p.st === 'cross') want *= 1.35; const S = OUTFITS[p.o].n === 'sari'; clip = wet || (G.weather.snow > .5 && p.umb && p.i & 1) ? 'umb' : S ? 'walkS' : p.i % 9 === 0 ? 'walkP' : 'walk'; rate = want / (S ? 1.0 : 1.55); }
          if (wow && dist < 38 && dist > 5 && p.st === 'walk' && Math.random() < dt * .9 && p.fear < .2) { const k = G.combat ? 'film' : h.flying ? pick(['point', 'cheer', 'film']) : 'film'; this.set(p, k); p.t = -rand(2.5, 6); this.bark(p, k, .4); }
          else if (G.state === 'play' && dist < 5 && h.grounded && fast < 10 && Math.random() < dt * .25 && !p.met) { p.met = 1; this.set(p, 'cheer'); p.t = -rand(1.5, 3); this.bark(p, 'cheer', .7); }
          if (dist < 1 && h.grounded && Math.abs(hp.y - p.y) < 1.2) { if (fast > 9.5) { this.knock(hp, 1.1, fast * .45); this.bark(p, 'fist', .8); } else { p.x -= dx / (dist || 1) * dt * 2; p.z -= dz / (dist || 1) * dt * 2; } } break; }
        case 'wait': face = Math.atan2(p.cross.ax ? p.cx : 0, p.cross.ax ? 0 : p.cz); if (sig && sig.walk(p.cross.ax) && p.t > .3) { p.st = 'cross'; const o = O + p.off, nb = p.cross.nb; p.gx = nb[0] + (p.cross.ax ? -p.cx : p.cx) * o; p.gz = nb[1] + (p.cross.ax ? p.cz : -p.cz) * o; } break;
        case 'talk': clip = 'talk'; rate = .4; if (!p.said && dist < 14) { p.said = 1; this.bark(p, 'chat', .3); } if (p.t > (p.stay || (p.stay = rand(6, 22)))) { p.stay = 0; this.set(p, 'walk'); } break;
        case 'film': case 'point': case 'cheer': case 'fist': clip = p.st; rate = p.st === 'cheer' ? 1.3 : .5; face = Math.atan2(dx, dz); if (p.t > 0) this.set(p, 'walk'); break;
        case 'cower': clip = 'cower'; rate = .6; if (p.t > 0) { this.set(p, p.fear > .3 ? 'flee' : 'walk'); p.t = p.st === 'flee' ? -4 : 0; } break;
        case 'flee': { let ax = p.x - p.sx, az = p.z - p.sz; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; const s = Math.sin(p.i * 7.3) * .5; mx = ax * Math.cos(s) - az * Math.sin(s); mz = ax * Math.sin(s) + az * Math.cos(s); want = p.v * 3.4; clip = p.nerve < .55 ? 'panic' : 'run'; rate = 1.9; if (p.stuck > .25) { const q = mx; mx = -mz * p.side; mz = q * p.side; } if (p.t > 0) { this.home(p); this.set(p, 'walk'); } break; }
        case 'air': p.vy -= 20 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; clip = 'air'; rate = 1.2; { const q = V(p.x, p.y, p.z); this.w.resolve(q, .4, 1); p.x = q.x; p.z = q.z; const g = this.w.surface(p.x, p.z, p.y + .5); if (p.y <= g && p.vy < 0) { p.y = g; if (p.vy < -7) { p.vy *= -.25; p.vx *= .5; p.vz *= .5; G.fx.puff(p.x, g + .2, p.z, .8, 0xb9a88c); } else { this.set(p, 'down'); p.t = -rand(1.2, 3); this.bark(p, 'down', .5); } } } break;
        case 'down': clip = 'down'; rate = .3; if (p.t > 0) { this.set(p, 'up'); p.ph = 0; } break;
        case 'up': clip = 'up'; rate = .85; if (p.t > 1.1) { this.set(p, p.fear > .25 ? 'flee' : 'fist'); p.t = p.st === 'flee' ? -5 : -2; if (p.st === 'fist') this.bark(p, 'fist', .6); } break;
      }
      const go = mx || mz ? want : 0; p.sp = damp(p.sp, go, 7, dt); if (go) { const ox = p.x, oz = p.z; p.x += mx * p.sp * dt; p.z += mz * p.sp * dt; face = Math.atan2(mx, mz); if (p.st === 'flee' || p.st === 'cross') { const q = this._q || (this._q = V()); q.set(p.x, p.y, p.z); this.w.resolve(q, .4, 1.7); p.x = q.x; p.z = q.z; const mv = Math.hypot(p.x - ox, p.z - oz) / (p.sp * dt + 1e-5); p.stuck = mv < .5 ? (p.stuck || 0) + dt : Math.max(0, (p.stuck || 0) - dt * .4); if (Math.random() < dt * .3) p.side *= -1; } const g = groundHeight(p.x, p.z); if (g < -1.5) { p.x = ox; p.z = oz; p.sx = p.x + mx; p.sz = p.z + mz; } else p.y = damp(p.y, g, 14, dt); }
      if (face !== null) p.yaw = dampAng(p.yaw, face, 8, dt);
      // heads follow the hero, or whatever just went bang
      const see = p.st !== 'air' && p.st !== 'down' && dist < 26 && G.state === 'play' ? clamp(angDiff(p.yaw, Math.atan2(dx, dz)), -1.15, 1.15) : 0; p.look = damp(p.look, Math.abs(angDiff(p.yaw, Math.atan2(dx, dz))) < 2 ? see : 0, 5, dt);
      const cl = CL[clip]; if (cl !== p.clip) { p.old = p.f0 ?? p.clip; p.bl = 1; p.clip = cl; if (clip !== 'up') p.ph = rand(1); } p.bl = Math.max(0, p.bl - dt * 5.5); p.ph += rate * dt; if (clip === 'up') p.ph = Math.min(p.ph, .955); else p.ph %= 1;
      if (p.bark) { const b = p.bark; b.t -= dt; const v = V(p.x, p.y + 2.15 * p.sc, p.z).project(G.camera); if (b.t < 0 || v.z > 1 || G.state !== 'play') { b.e.remove(); p.bark = null; this.barks--; } else b.e.style.transform = `translate(-50%,-100%) translate(${((v.x * .5 + .5) * innerWidth).toFixed(1)}px,${((-v.y * .5 + .5) * innerHeight).toFixed(1)}px)`; }
    }
    this.first = 0; this.draw();
  }
  home(p) { p.b = this.w.blocks.reduce((a, c) => Math.hypot(c[0] - p.x, c[1] - p.z) < Math.hypot(a[0] - p.x, a[1] - p.z) ? c : a); const x = p.x - p.b[0], z = p.z - p.b[1]; p.cx = x > 0 ? 1 : -1; p.cz = z > 0 ? 1 : -1; this.goal(p); p.stuck = 0; }
  draw() {
    const o = this.o, cam = this.G.camera.position, f = this.G.camera.getWorldDirection(this._f || (this._f = V())); for (const L of this.meshes) { L[0].n = L[1].n = 0; L.near = []; } let nu = 0, np = 0; const wet = this.G.weather.rain > .35 || this.G.weather.snow > .5, far = this.G.q > 1 ? 34 : 20;
    const write = (m, p, clip, ph) => {
      const i = m.n++, A = m.A; o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.yaw, 0); o.scale.setScalar(p.sc); o.updateMatrix(); m.im.setMatrixAt(i, o.matrix);
      const F = ph * FRAMES, a = Math.floor(F), up = clip === CL.up; p.f0 = clip + a % FRAMES; A.iA.setXYZW(i, p.f0, clip + (up ? Math.min(FRAMES - 1, a + 1) : (a + 1) % FRAMES), F - a, p.look || 0); A.iB.setXYZW(i, p.old || 0, p.bl || 0, p.pat, p.grey); A.iT.setXYZ(i, ...p.T); A.iL.setXYZ(i, ...p.L); A.iC.setXYZ(i, ...p.C); A.iS.setXYZ(i, ...p.sk); };
    const put = (p, clip, ph) => {
      const dx = p.x - cam.x, dz = p.z - cam.z, d = Math.hypot(dx, dz, p.y - cam.y); if (d > 22 && dx * f.x + dz * f.z + (p.y - cam.y) * f.y < -4) return; const near = d < far, L = this.meshes[p.o]; if (near) L.near.push([p, clip, ph]); write(L[near ? 0 : 1], p, clip, ph);
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw), hand = (x, y, z) => o.position.set(p.x + (x * c + z * s) * p.sc, p.y + y * p.sc, p.z + (-x * s + z * c) * p.sc); if (clip === CL.umb && wet) { hand(-.2, 1.72, .22); o.rotation.set(.08, p.yaw, 0, 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); this.um.setMatrixAt(nu++, o.matrix); } else if (d < 40 && (clip === CL.film || clip === CL.walkP)) { if (clip === CL.film) hand(0, 1.62, .5); else hand(-.17, 1.3, .33); o.rotation.set(clip === CL.film ? 0 : -.9, p.yaw + Math.PI, 0, 'YXZ'); if (clip === CL.film) o.rotateZ(Math.PI / 2); o.scale.setScalar(1.05); o.updateMatrix(); this.ph.setMatrixAt(np++, o.matrix); } o.rotation.order = 'XYZ'; };
    for (const p of this.list) if (p.on) put(p, p.clip, p.ph); for (const p of this.riders) put(p, CL.sit, 0); for (const p of this.extra) put(p, p.clip, p.ph);
    // the light version also stands in for near people when shadows are drawn
    for (const L of this.meshes) { const f = L[1], n = f.n; for (const a of L.near) write(f, ...a); f.s = f.n; f.n = n; }
    for (const L of this.meshes) for (const m of L) { m.im.count = m.n; if (!m.n && !m.s) continue; m.im.instanceMatrix.needsUpdate = true; for (const k in m.A) m.A[k].needsUpdate = true; } this.um.count = nu; this.ph.count = np; this.um.instanceMatrix.needsUpdate = this.ph.instanceMatrix.needsUpdate = true;
  }
}
