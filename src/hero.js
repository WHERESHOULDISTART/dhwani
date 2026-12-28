import * as THREE from 'three';
import { Beam } from './beam.js';
import { V, clamp, lerp, damp, dampAng, TAU, rand } from './util.js';
import { RAIL_Y } from './world.js';
import { buildVeer, Echo } from './veer.js';

const GOLD = 0xffb43c, TEAL = 0x3fe0d0;
/* Player controller, moves and procedural animation. The body itself is built in veer.js. */
export class Hero {
  constructor(scene, game) {
    this.game = game; this.scene = scene; this.pos = V(-30, 0, 205); this.vel = V(); this.center = V(); this.yaw = Math.PI; this.flying = false; this.grounded = true;
    this.maxHp = 100; this.maxEn = 100; this.hp = 100; this.en = 100; this.naad = 0; this.atk = null; this.combo = 0; this.comboT = 0; this.inv = 0; this.dashT = 0; this.slam = null; this.shield = 0; this.sinceHit = 9; this.anim = 0; this.power = 1; this.castT = 0; this.stun = 0; this.pitch = 0; this.roll = 0; this.airT = 0; this.dive = 0; this.swoop = 0;
    this.build();
  }
  build() {
    this.ray = new Beam(this.game);
    buildVeer(this, GOLD); this.echoes = [GOLD, TEAL, 0xff5c7a, 0x86a8ff, 0xfff0c0].map(c => new Echo(this, c));
    this.bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 3), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, a: { value: 0 } }, vertexShader: 'varying vec3 n,v,p; void main(){ p=position; n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); v=normalize(-q.xyz); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec3 n,v,p; uniform float t,a; void main(){ float f=pow(1.-abs(dot(n,v)),2.); float w=.5+.5*sin(p.y*14.-t*12.); gl_FragColor=vec4(mix(vec3(1.,.6,.15),vec3(.3,1.,.9),w)*(f*1.8+w*.12),a); }' })); this.scene.add(this.bubble);
  }
  /* ---------- control ---------- */
  hurt(d, from) {
    if (this.dead || this.inv > 0) return 'dodge'; if (this.game.drive) { this.inv = .3; this.game.traffic.hurt(this.game.drive, d * 1.4, V()); this.game.audio.crash(.4); this.game.shake(.3); return 'hit'; }
    if (this.shield > 0) { this.game.audio.shield(); this.game.fx.ring(this.center, TEAL, .5, 3, .35, V().subVectors(from, this.center)); if (this.shield < .28) { this.naad = Math.min(100, this.naad + 12); this.game.ui.pop('PARRY!', '#7ff5e6'); return 'parry'; } this.en = Math.max(0, this.en - d * .8); d *= .12; }
    this.hp -= d; this.sinceHit = 0; this.inv = .35; this.game.shake(.35); this.game.audio.hurt(); this.game.rumble(.7, 180); this.game.ui.flash(); this.game.fx.burst(this.center, 0x9a86ff, 10, 5);
    const k = V().subVectors(this.center, from).setY(0).normalize(); this.vel.addScaledVector(k, 5); if (this.hp <= 0) { this.hp = 0; this.dead = true; this.game.onDeath(); } return 'hit';
  }
  spend(n) { if (this.en < n) { this.game.ui.lowEnergy(); return false; } this.en -= n; return true; }
  update(dt, I, cam) {
    const G = this.game, w = G.world, fx = G.fx; this.dt = dt; this.inv -= dt; this.sinceHit += dt; this.comboT -= dt; this.castT -= dt; this.dashT -= dt; this.stun -= dt; if (this.comboT < 0) this.combo = 0;
    if (this.sinceHit > 5) this.hp = Math.min(this.maxHp, this.hp + 9 * dt);
    const fwd = V(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)), right = V(-fwd.z, 0, fwd.x), ctl = G.control && !this.dead && !this.goonj, mx = ctl ? I.mx : 0, my = ctl ? I.my : 0, wish = V().addScaledVector(fwd, my).addScaledVector(right, mx); if (wish.length() > 1) wish.normalize(); const moving = wish.length() > .1;
    const boost = ctl && I.down('boost') && this.en > 1; this.boosting = boost && moving;
    this.en = Math.min(this.maxEn, this.en + (this.boosting && this.flying ? -5 : 13) * dt);
    if (ctl) {
      if (I.hit('jump')) { if (this.dive > .3) this.startSwoop(fwd); else if (this.grounded) { this.vel.y = 9.6; this.grounded = false; this.airT = 0; G.audio.whoosh(.3); } else if (!this.flying && !this.slam) { this.flying = true; this.vel.y = Math.max(this.vel.y, 5); fx.ring(this.pos.clone(), GOLD, .4, 3.4, .5); G.audio.whoosh(.7); G.emit('fly'); } }
      if (I.hit('drop') && this.flying) this.flying = false;
      if (I.hit('boost') && moving && this.dashT < -.35) { this.dashT = .2; this.inv = Math.max(this.inv, .28); G.audio.whoosh(1); fx.ring(this.center.clone(), TEAL, .4, 2.4, .35, wish); this.vel.addScaledVector(wish, this.flying ? 26 : 18); }
      if (I.hit('attack')) this.attack(wish); if (I.hit('bolt')) this.bolt(cam); this.boltT = I.down('bolt') ? (this.boltT || 0) + dt : 0; if (I.hit('slam')) this.startSlam();
      if (I.hit('slow') && G.slowT <= 0 && this.spend(40)) { G.slowT = 4.5; G.audio.slow(); fx.ring(this.center.clone(), 0x86a8ff, 1, 40, 1); G.ui.pop('VILAMBIT', '#b9ccff'); }
      if (I.hit('ult') && this.naad >= 100) this.ultimate();
      this.shield = I.down('shield') && this.en > 2 && !this.atk ? this.shield + dt : 0; if (this.shield) this.en -= 11 * dt;
    } else this.shield = 0;
    this.beam = this.ray.update(dt, ctl && (I.down('beam') || this.boltT > .38), cam);
    if (this.goonj) this.runGoonj(dt);
    // movement
    const top = w.trainTop(this.pos);
    if (this.slam) { this.slam.t += dt; if (this.slam.air) { this.vel.set(0, -58, 0); if (Math.random() < .9) fx.p(this.pos.x + rand(-.5, .5), this.pos.y + 1.5, this.pos.z + rand(-.5, .5), 0, 14, 0, GOLD, .5, .4); } else { this.vel.x *= .8; this.vel.z *= .8; if (this.slam.t > .22 && !this.slam.done) this.slamHit(6.5, 26); if (this.slam.t > .5) this.slam = null; } }
    else if (this.flying) {
      const up = ctl ? (I.down('jump') ? 1 : 0) - (I.down('down') ? 1 : 0) : 0, p = clamp(-cam.pitch, -1.2, 1.2), sp = this.boosting ? 62 : 27, d = V().addScaledVector(fwd, my * Math.cos(p)).addScaledVector(right, mx); d.y = my * Math.sin(p) * (Math.abs(p) > .16 ? 1 : 0) + up * .75; if (d.length() > 1) d.normalize(); let k = this.boosting ? 2.6 : 3.4; const tx = d.multiplyScalar(sp); this.swoop -= dt; const agl = this.pos.y - w.surface(this.pos.x, this.pos.z, this.pos.y); if (ctl && I.down('down') && my > .3 && (this.dive > 0 || agl > 9) && this.swoop < .8) { if (!this.dive) G.audio.whoosh(1); this.dive += dt; tx.copy(fwd).multiplyScalar(30).setY(-Math.min(66, 34 + this.dive * 40)); k = 3; const eta = agl / Math.max(12, -this.vel.y); if (eta < 1.3) G.cue('{jump}', 'Swoop', eta / 1.3); if (Math.random() < .7) fx.p(this.center.x + rand(-1, 1), this.center.y + 1.5, this.center.z + rand(-1, 1), 0, 8, 0, TEAL, .28, .4); } else { if (this.dive > .3 && this.swoop < 0) this.startSwoop(fwd); this.dive = 0; } if (this.swoop > 0) { const q = this.swoopV * (.55 + .45 * this.swoop / 1.6); tx.set(fwd.x * Math.cos(p), Math.sin(p) + .08, fwd.z * Math.cos(p)).multiplyScalar(q); k = 5; } if (this.atk) tx.multiplyScalar(.2); if (this.beam) tx.multiplyScalar(.45); for (const a of ['x', 'y', 'z']) this.vel[a] = damp(this.vel[a], tx[a], k, dt);
      if (this.boosting && this.vel.length() > 40) { const b = V().copy(this.vel).normalize(); this.trailT = (this.trailT || 0) - dt; if (this.trailT < 0) { this.trailT = .11; fx.ring(this.center.clone().addScaledVector(b, -1.4), GOLD, .5, 2.6, .5, b, .5); } fx.p(this.center.x + rand(-.4, .4), this.center.y + rand(-.4, .4), this.center.z + rand(-.4, .4), 0, 0, 0, Math.random() < .5 ? GOLD : TEAL, .3, .55); }
    } else {
      const sp = boost ? 17 : 8.8, k = this.grounded ? 10 : 2.6, m = this.atk ? .15 : this.beam ? .5 : 1; this.vel.x = damp(this.vel.x, wish.x * sp * m, k, dt); this.vel.z = damp(this.vel.z, wish.z * sp * m, k, dt); this.vel.y -= 25 * dt;
    }
    if (this.atk) { const T = this.atk.target; if (T && T.alive && this.atk.t < this.atk.hitAt) { const d = V().subVectors(T.pos, this.center), l = d.length() - T.r - 1.1; if (l > 0) { d.normalize(); const s = Math.min(l / Math.max(.03, this.atk.hitAt - this.atk.t), 34); if (this.flying || d.y > .5) { this.vel.copy(d).multiplyScalar(s); } else { this.vel.x = d.x * s; this.vel.z = d.z * s; } } } }
    if (this.ride) { const o = this.ride.o; if ((o.mode && o.mode !== 'off') || (o.g && o.st !== 'dead')) this.pos.addScaledVector(this.ride.v, dt); this.ride = null; }
    const steps = Math.max(1, Math.ceil(this.vel.length() * dt / .45)); let gy = -99;
    for (let i = 0; i < steps; i++) { const h = dt / steps, py = this.pos.y; this.pos.addScaledVector(this.vel, h); if (this.pos.y > 170) this.pos.y = 170; const sv = this.vel.length(), vx = this.vel.x, vz = this.vel.z; if (w.resolve(this.pos, .45, 1.9) && this.flying && sv > 40 && Math.hypot(vx, vz) > 30 && !(this.crashT > G.time)) this.crash(V(vx, this.vel.y, vz), sv); const k = G.solid.push(this.pos, .42, 1.85); if (k) { this.center.copy(this.pos).setY(this.pos.y + 1.15); G.solid.meet(this, k, dt); } gy = w.surface(this.pos.x, this.pos.z, Math.max(py, this.pos.y), .7); if (k && k.top && this.vel.y < 3) { if (this.pos.y > gy) { gy = this.pos.y; this.ride = k.on; } } if (this.pos.y <= gy) break; }
    for (const c of G.sky2.l) G.solid.rotor(this, c);
    this.pos.x = clamp(this.pos.x, -470, 690); this.pos.z = clamp(this.pos.z, -470, 470);
    let onTrain = false; if (top && this.pos.y > top.y - 1.4 && !this.boosting && this.vel.y <= .5 && this.pos.y < top.y + .6 && top.y > gy) { gy = top.y; onTrain = true; this.pos.x += top.dx * w.train.v * dt; this.pos.z += top.dz * w.train.v * dt; }
    // roof overhead
    for (const b of w.near(this.pos.x, this.pos.z)) if (this.vel.y > 0 && this.pos.x > b.x0 && this.pos.x < b.x1 && this.pos.z > b.z0 && this.pos.z < b.z1 && this.pos.y < b.y0 && this.pos.y + 2 > b.y0) { this.pos.y = b.y0 - 2; this.vel.y = 0; }
    const was = this.grounded; this.grounded = false;
    if (this.pos.y <= gy + .02 || (was && !this.flying && this.vel.y <= 0 && this.pos.y < gy + .55)) {
      const vy = this.vel.y; this.pos.y = gy; if (this.vel.y < 0) this.vel.y = 0; if (this.slam && this.slam.air) { const f = this.slam.from - gy; this.slamHit(clamp(7 + f * .22, 7, 17), clamp(28 + f * .8, 28, 75)); this.slam = { t: .25, done: true }; }
      if (this.flying && vy <= .2 && !(I.down('jump') && ctl)) { if (this.dive > .3) { this.slamHit(9, 34); this.slam = { t: .25, done: true }; G.ui.pop('IMPACT', '#ffd76a'); } else if (vy < -30) { fx.ring(this.pos.clone(), GOLD, 1, 9, .5); G.shake(.4); G.audio.slam(); G.wreck.crater(this.pos.clone(), clamp(-vy * .11, 3, 6), 26); G.crowd.knock(this.pos, 4, 6); } this.flying = false; }
      if (!this.flying) { this.grounded = true; if (!was && vy < -21) { G.wreck.crater(this.pos.clone(), clamp(-vy * .1, 2.5, 4.5), 16); G.shake(.35); G.audio.slam(.6); G.crowd.scare(this.pos, 16, .8); } if (!was && vy < -12) { fx.burst(this.pos, 0xd9c4a0, 10, 4, .3, .4); G.audio.step(1); } }
    } else this.airT += dt;
    this.water = w.isWater(this.pos.x, this.pos.z, this.pos.y); if (this.grounded && this.water && Math.hypot(this.vel.x, this.vel.z) > 3 && Math.random() < .5) { fx.ring(V(this.pos.x, this.pos.y + .05, this.pos.z), 0x9fe8ff, .2, 1.6, .6, null, .4); }
    const hs = Math.hypot(this.vel.x, this.vel.z), T = this.atk && this.atk.target; let face = this.yaw; if (T && T.alive) face = Math.atan2(T.pos.x - this.pos.x, T.pos.z - this.pos.z); else if (this.castT > 0 || this.shield) face = cam.yaw; else if (moving && hs > .5) face = Math.atan2(wish.x, wish.z); const old = this.yaw; this.yaw = dampAng(this.yaw, face, T ? 25 : this.flying ? 6 : 12, dt); this.turn = damp(this.turn || 0, (this.yaw - old) / Math.max(dt, .001), 8, dt);
    this.center.copy(this.pos).setY(this.pos.y + 1.15);
    if (this.atk) { const a = this.atk; a.t += dt; if (!a.hit && a.t >= a.hitAt) { a.hit = true; this.land(a); } if (a.t >= a.dur) { this.atk = null; if (this.queued) { this.queued = false; this.attack(wish); } } }
    if (this.grounded && hs > 2 && !this.atk) { const st = Math.floor(this.anim / Math.PI); if (st !== this.stp) { this.stp = st; G.audio.foot(this.water, clamp(hs / 14, .4, 1)); } }
    this.animate(dt, hs);
  }
  /** flying flat out into a wall leaves a hole in it */
  crash(v, sp) { const G = this.game, d = v.clone().normalize(), p = this.center.clone().addScaledVector(d, .8); this.crashT = G.time + .5; G.wreck.hit(p, d, sp * 3.4, clamp(sp * .055, 2.4, 4)); G.shake(.8); G.rumble(1, 260); G.audio.slam(1); G.fx.ring(p, GOLD, 1, 8, .45, d); this.vel.set(-v.x * .28, 6, -v.z * .28); G.hitstop = .07; G.crowd.scare(p, 40, 1.1); }
  startSwoop(fwd) { const G = this.game; this.swoopV = Math.min(88, 50 + this.dive * 34); this.dive = 0; this.swoop = 1.6; this.vel.copy(fwd).multiplyScalar(this.swoopV).setY(7); this.en = Math.min(this.maxEn, this.en + 18); G.fx.ring(this.center.clone(), GOLD, 1, 9, .6, fwd); G.audio.whoosh(1); G.shake(.3); G.flags.swoop = 1; G.phys.blast(this.pos, 9, 7); }
  attack(wish) {
    if (this.slam) return; if (this.atk) { if (this.atk.t > this.atk.dur * .35) this.queued = true; return; }
    const G = this.game; this.combo = this.combo % 3 + 1; this.comboT = 1.1; const k = this.combo - 1, face = wish && wish.length() > .1 ? wish : V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); let best = null, bs = 1e9;
    for (const t of G.targets()) { if (!t.alive) continue; const d = V().subVectors(t.pos, this.center), l = d.length() - t.r; if (l > 9 || (!this.flying && Math.abs(d.y) > 5.5 + t.r)) continue; const s = l - d.normalize().dot(face) * 3; if (s < bs) { bs = s; best = t; } }
    this.atk = { k, t: 0, dur: [.32, .34, .5][k], hitAt: [.13, .15, .24][k], target: best, crit: G.audio.onBeat() }; G.audio.whoosh(.35 + k * .15);
  }
  land(a) {
    const G = this.game, f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), p = this.center.clone().addScaledVector(f, 1.2); if (!this.atk.target) { const o = this.center.clone(), q = G.world.ray(o, f, 2.6); if (q < 2.5) { G.wreck.hit(o.addScaledVector(f, q + .2), f, [18, 22, 55][a.k], [.8, .9, 1.7][a.k]); G.shake(.2); G.audio.hit(a.k, a.crit); } if (!G.traffic.strikeAt(p, f, [16, 18, 40][a.k], [2.2, 3.4, 13][a.k])) G.sky2.strikeAt(p, f, [18, 20, 44][a.k], [3, 4, 11][a.k]) || G.solid.strikeAt(p, f, [18, 20, 44][a.k]); G.wreck.topple(p, 1.1, f); } G.fx.ring(p, a.crit ? 0xffe27a : GOLD, .2, [1.5, 1.9, 3.6][a.k], .28, f, .8); let any = false;
    for (const t of G.targets()) if (t.alive) { const d = V().subVectors(t.pos, this.center), l = d.length() - t.r; if (l < (a.k === 2 ? 4.2 : 2.7) && (l < .8 || d.normalize().dot(f) > .1)) { G.strike(t, [13, 14, 27][a.k] * (a.crit ? 1.8 : 1), f, { kind: 'melee', heavy: a.k === 2 }); any = true; } }
    if (a.k === 2 || any) G.phys.blast(p, a.k === 2 ? 4 : 2.4, a.k === 2 ? 9 : 5); if (any) { this.naad = Math.min(100, this.naad + (a.crit ? 9 : 4.5)); G.hitstop = a.k === 2 ? .09 : .045; G.shake(a.k === 2 ? .3 : .12); G.audio.hit(a.k, a.crit); G.rumble(a.k === 2 ? .7 : .3, a.k === 2 ? 160 : 70); if (a.crit) G.ui.pop('SAM!', '#ffd76a'); }
  }
  bolt(cam) {
    if (this.slam || !this.spend(11)) return; const G = this.game; this.castT = .3; const d = V(Math.sin(cam.yaw) * Math.cos(cam.pitch), -Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)); let best = null, bs = .8; for (const t of G.targets()) if (t.alive) { const q = V().subVectors(t.pos, G.camera.position), l = q.length(), c = q.normalize().dot(d); if (l < 75 && c - l * .001 > bs) { bs = c - l * .001; best = t; } }
    const crit = G.audio.onBeat(), o = this.center.clone().add(V(Math.sin(cam.yaw), .15, Math.cos(cam.yaw))), dir = best ? V().subVectors(best.pos, o).normalize() : d; G.fx.bolt({ pos: o, vel: dir.multiplyScalar(48), target: best, dmg: crit ? 30 : 18, col: crit ? 0xffe27a : TEAL, size: crit ? .6 : .42 }); G.audio.bolt(crit); if (crit) G.ui.pop('SAM!', '#ffd76a');
  }
  startSlam() { if (this.slam || !this.spend(20)) return; const air = !this.grounded && this.pos.y - this.game.world.surface(this.pos.x, this.pos.z, this.pos.y) > 2; this.flying = false; this.atk = null; this.slam = { t: 0, air, from: this.pos.y }; }
  slamHit(r, dmg) { this.slam && (this.slam.done = true); const G = this.game; G.phys.blast(this.pos, r + 2, 6 + r * .55); G.wreck.crater(this.pos.clone(), r * .8, dmg); G.crowd.knock(this.pos, r * .8, 7 + r * .3); G.crowd.scare(this.pos, r * 4, 1.1); G.traffic.blast(this.pos, r, dmg * .9); G.sky2.blast(this.pos, r, dmg); G.birds.startle(this.pos, 60); G.fx.ring(this.pos.clone().setY(this.pos.y + .15), GOLD, 1, r, .55); G.fx.ring(this.pos.clone().setY(this.pos.y + .25), TEAL, .5, r * .7, .7); G.fx.burst(this.pos, [GOLD, 0xd9c4a0], 34, r * 1.3, .4, .7); G.shake(.6); G.audio.slam(); G.rumble(1, 260); for (const t of G.targets()) if (t.alive && Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < r + t.r && Math.abs(t.pos.y - this.pos.y) < 7 + t.r) G.strike(t, dmg, V().subVectors(t.pos, this.pos).setY(0).normalize(), { kind: 'slam', heavy: true }); }
  /** Goonj: five echo-selves step out on successive half-beats and repeat Veer's strikes, then everything rings at once. */
  ultimate() {
    const G = this.game; this.naad = 0; this.inv = 3.1; this.goonj = { t: 0, n: 0 }; this.slam = null; this.atk = null; this.vel.set(0, 0, 0); G.audio.ult(); G.shake(.5); G.ui.pop('GOONJ', '#ffe9b0', true); G.rumble(.6, 400); G.fx.ring(this.center.clone(), GOLD, 1, 26, 1);
  }
  runGoonj(dt) {
    const G = this.game, g = this.goonj; g.t += dt; this.vel.multiplyScalar(1 - Math.min(1, 6 * dt)); this.combo = g.n % 3; if (!this.atk) { const k = g.n % 3; this.atk = { k, t: 0, dur: .3, hitAt: 9, target: null }; }
    if (g.n < 5 && g.t > .28 + g.n * .3) { const l = G.targets().filter(t => t.alive && t.pos.distanceTo(this.center) < 26).sort((a, b) => a.pos.distanceTo(this.center) - b.pos.distanceTo(this.center)), T = l.length ? l[g.n % l.length] : null, a = this.yaw + g.n * TAU / 5, yaw = T ? Math.atan2(T.pos.x - this.pos.x, T.pos.z - this.pos.z) + g.n * .5 : a, p = T ? V(T.pos.x - Math.sin(yaw) * (T.r + 1), T.device || T.fly || T.slab ? T.pos.y - 1.1 : T.foot ? T.foot.y : T.pos.y - 1.1, T.pos.z - Math.cos(yaw) * (T.r + 1)) : V(this.pos.x + Math.sin(a) * 4, this.pos.y, this.pos.z + Math.cos(a) * 4);
      this.echoes[g.n].show(p, yaw); const c = p.clone().setY(p.y + 1.1), f = V(Math.sin(yaw), 0, Math.cos(yaw)); G.fx.ring(c.clone().add(f), this.echoes[g.n].mat.uniforms.c.value, .4, 5, .45, f); G.fx.burst(c, this.echoes[g.n].mat.uniforms.c.value, 18, 9, .35, .5, 0); G.audio.goonj(g.n); G.shake(.25); G.phys.blast(p, 5, 10); for (const t of G.targets()) if (t.alive && t.pos.distanceTo(c) < 4.6 + t.r) G.strike(t, 42, f, { kind: 'ult', heavy: true }); g.n++; this.atk = null; }
    if (g.t > 2.05 && !g.end) { g.end = 1; for (let i = 0; i < 4; i++) G.fx.ring(this.center.clone(), [GOLD, TEAL, 0xff5c7a, 0xfff0c0][i], 1, 18 + i * 5, .7 + i * .15); G.fx.burst(this.center, [GOLD, TEAL, 0xff5c7a], 140, 28, .55, 1.1, 0); G.audio.slam(1); G.audio.free(); G.shake(1); G.rumble(1, 600); G.phys.blast(this.pos, 26, 18); for (const t of G.targets()) if (t.alive && t.pos.distanceTo(this.center) < 28) G.strike(t, 70, V().subVectors(t.pos, this.center).normalize(), { kind: 'ult', heavy: true }); }
    if (g.t > 2.4) { this.goonj = null; this.atk = null; }
  }
  /* ---------- procedural animation ---------- */
  animate(dt, hs) {
    const j = this.j, P = { hy: 0, hx: 0, hr: 0, hz: 0, torso: [0, 0, 0], head: [0, 0, 0], lA: [0, 0, .14], rA: [0, 0, -.14], lF: [-.25, 0, 0], rF: [-.25, 0, 0], lT: [0, 0, .04], rT: [0, 0, -.04], lS: [.05, 0, 0], rS: [.05, 0, 0] }; let k = 14, pitch = 0, roll = 0; const t = this.game.time, sp = this.vel.length();
    this.anim += dt * (this.grounded ? clamp(hs * .95 + 1.2, 0, 14.5) : 3); const a = this.anim, s = Math.sin(a), c = Math.cos(a);
    if (this.atk) {
      k = 30; const u = this.atk.t / this.atk.dur, h = this.atk.hitAt / this.atk.dur, on = u > h * .55;
      if (this.atk.k === 0) { P.torso = on ? [.18, -.75, 0] : [.05, .55, 0]; P.lA = on ? [-1.5, 0, -.15] : [.5, 0, .4]; P.lF = on ? [-.05, 0, 0] : [-1.8, 0, 0]; P.rA = [.5, 0, -.4]; P.rF = [-1.7, 0, 0]; P.lT = [-.85, 0, .1]; P.lS = [.9, 0, 0]; P.rT = [.55, 0, -.1]; P.rS = [.3, 0, 0]; P.hy = -.13; }
      else if (this.atk.k === 1) { P.hr = on ? -.9 : .4; P.torso = [-.35, on ? .5 : 0, 0]; P.rT = on ? [-1.75, 0, -.35] : [-1.2, 0, -.3]; P.rS = on ? [.05, 0, 0] : [1.7, 0, 0]; P.lT = [.12, 0, .1]; P.lA = [-.6, 0, .9]; P.lF = [-1.4, 0, 0]; P.rA = [.4, 0, -1]; P.rF = [-.6, 0, 0]; }
      else { P.hy = on ? -.2 : .1; P.torso = on ? [.42, 0, 0] : [-.38, 0, 0]; P.head = on ? [-.3, 0, 0] : [.1, 0, 0]; P.lA = on ? [-1.62, 0, -.12] : [.75, 0, .5]; P.rA = on ? [-1.62, 0, .12] : [.75, 0, -.5]; P.lF = P.rF = on ? [-.04, 0, 0] : [-2.1, 0, 0]; P.lT = on ? [-1.15, 0, .08] : [-1.3, 0, .1]; P.lS = on ? [1.05, 0, 0] : [1.6, 0, 0]; P.rT = on ? [.6, 0, -.1] : [.1, 0, -.1]; P.rS = [.25, 0, 0]; }
    } else if (this.slam) { k = 24; if (this.slam.air) { P.lA = [-2.9, 0, .2]; P.rA = [-2.9, 0, -.2]; P.lT = [-1.5, 0, .2]; P.lS = [2, 0, 0]; P.rT = [-.3, 0, -.1]; P.rS = [1.2, 0, 0]; } else { const up = this.slam.t < .16; P.hy = up ? .1 : -.42; P.torso = up ? [-.3, 0, 0] : [.85, 0, 0]; P.lA = up ? [-2.8, 0, .2] : [-.9, 0, .25]; P.rA = up ? [-2.8, 0, -.2] : [.8, 0, -.5]; P.lF = [-.1, 0, 0]; P.lT = [-1.6, 0, .25]; P.lS = [1.7, 0, 0]; P.rT = [.1, 0, -.2]; P.rS = [1.9, 0, 0]; } }
    else if (this.flying) {
      k = 8; const f = clamp((sp - 6) / 30), loc = Math.atan2(this.vel.y, Math.max(1, hs)); pitch = f * (1.36 - loc * .8); roll = clamp(-this.turn * .28, -.7, .7) * f; if (this.dive) pitch = 2.35; const b = Math.sin(t * 2.2) * .06, q = Math.sin(t * 9) * .05 * f;
      P.hy = b; P.torso = [-.12 * f, 0, 0]; P.head = [-.85 * f, 0, 0]; if (this.boosting || this.dive || this.swoop > 0) { P.lA = [.35, 0, .32]; P.rA = [.35, 0, -.32]; P.lF = P.rF = [-.12, 0, 0]; } else { P.lA = [-.2 + b, 0, .75 - f * .1]; P.rA = [-.2 + b, 0, -.75 + f * .1]; P.lF = P.rF = [-.5, 0, 0]; } P.lT = [-.55 * (1 - f) + q, 0, .05]; P.lS = [1 * (1 - f) + .12, 0, 0]; P.rT = [.12 - q, 0, -.05]; P.rS = [.35 * (1 - f) + .1 + f * .35, 0, 0];
    } else if (!this.grounded) { k = 10; const u = this.vel.y > 0; P.lT = u ? [-1.1, 0, .08] : [-.5, 0, .12]; P.lS = u ? [1.5, 0, 0] : [.7, 0, 0]; P.rT = u ? [.25, 0, -.08] : [.1, 0, -.12]; P.rS = [.6, 0, 0]; P.lA = [-.3, 0, u ? .7 : 1.3]; P.rA = [.3, 0, u ? -.7 : -1.3]; P.torso = [.12, 0, 0]; }
    else if (hs > .8) { const r = clamp(hs / 9), q = clamp((hs - 9) / 8), A = .45 + r * .4 + q * .22; k = 22; P.hy = -.04 * r + Math.abs(c) * .07 * r - .03; P.lT = [-s * A - .14 * r, 0, .02]; P.rT = [s * A - .14 * r, 0, -.02]; P.lS = [Math.max(.12, .2 + (c > 0 ? c * 1.5 * r : 0) + q * .2), 0, 0]; P.rS = [Math.max(.12, .2 + (c < 0 ? -c * 1.5 * r : 0) + q * .2), 0, 0]; P.hr = -s * .16 * r; P.hz = c * .055 * r * (1 - q * .4); P.hx = c * .018 * r; P.lT[1] = P.rT[1] = s * .13 * r; P.lT[2] -= c * .055 * r; P.rT[2] -= c * .055 * r; P.torso = [.1 * r + q * .3 + Math.abs(s) * .03 * r, s * .32 * r, -c * .075 * r]; P.head = [-.08 * r - q * .22 - Math.abs(s) * .025 * r, -s * .15 * r, c * .015 * r]; if (q > .5) { P.lA = [.75 + s * .1, 0, .3]; P.rA = [.75 - s * .1, 0, -.3]; P.lF = P.rF = [-.2, 0, 0]; } else { const l = Math.sin(a - .3); P.lA = [l * A * .95, 0, .16]; P.rA = [-l * A * .95, 0, -.16]; P.lF = [-1.1 * r + Math.min(0, l) * .45 * r, 0, 0]; P.rF = [-1.1 * r + Math.min(0, -l) * .45 * r, 0, 0]; } roll = clamp(-this.turn * .05, -.22, .22); }
    else { const b = Math.sin(t * 1.9) * .025, w = Math.sin(t * .42); P.hx = w * .02; P.hz = -w * .03; P.hy = -.012 + b * .3; P.torso = [.02 + b, .12, w * .04]; P.head = [-b, -.12 + Math.sin(t * .5) * .16, 0]; P.lT = [-.1, 0, .09]; P.lS = [.14, 0, 0]; P.rT = [.07, 0, -.09]; P.lA = [.03, 0, .17 + b]; P.rA = [-.08, 0, -.17 - b]; P.lF = [-.3, 0, 0]; P.rF = [-.38, 0, 0]; if (this.game.combat) { P.hy = -.1; P.lT = [-.5, 0, .12]; P.lS = [.75, 0, 0]; P.rT = [.35, 0, -.14]; P.rS = [.35, 0, 0]; P.lA = [-.95, 0, .2]; P.lF = [-1.2, 0, 0]; P.rA = [-.3, 0, -.25]; P.rF = [-1.9, 0, 0]; P.torso = [.12, .35, 0]; P.head = [-.05, -.35, 0]; } }
    if (!this.atk && !this.slam) { if (this.castT > 0) { P.lA = [-1.55, 0, -.1]; P.rA = [-1.55, 0, .1]; P.lF = P.rF = [-.05, 0, 0]; k = 26; } else if (this.shield) { P.lA = [-1.5, 0, -.35]; P.rA = [-1.5, 0, .35]; P.lF = [-1.1, 0, 0]; P.rF = [-1.1, 0, 0]; k = 20; } else if (this.holding) { P.lA = [-1.35, 0, .1]; P.rA = [-1.35, 0, -.1]; P.torso = [.35, 0, 0]; } }
    for (const n of ['torso', 'head', 'lA', 'rA', 'lF', 'rF', 'lT', 'rT', 'lS', 'rS']) { const r = j[n].rotation, q = P[n]; r.x = damp(r.x, q[0], k, dt); r.y = damp(r.y, q[1], k, dt); r.z = damp(r.z, q[2], k, dt); }
    j.hips.position.y = damp(j.hips.position.y, .96 + P.hy, k, dt); j.hips.rotation.y = damp(j.hips.rotation.y, P.hr, k, dt); j.hips.rotation.z = damp(j.hips.rotation.z, P.hz, k, dt); j.hips.position.x = damp(j.hips.position.x, P.hx, k, dt);
    this.pitch = damp(this.pitch, pitch, 6, dt); this.roll = damp(this.roll, roll, 6, dt); this.piv.rotation.set(this.pitch, 0, this.roll); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.visible = !(this.inv > 0 && this.dashT < 0 && this.sinceHit < .4 && Math.floor(t * 24) % 2);
    this.armM.emissiveIntensity = 1.1 + this.game.audio.pulse() * 1.8 + this.naad * .015; this.glowM.emissiveIntensity = .5 + this.game.audio.pulse() * 1.1 + this.naad * .008; this.ringM.emissiveIntensity = 1.4 + this.game.audio.pulse() * 2.4;
    const U = this.bubble.material.uniforms; U.t.value = t; U.a.value = damp(U.a.value, this.shield ? .9 : 0, 14, dt); this.bubble.visible = U.a.value > .02; this.bubble.position.copy(this.center); this.mimic(dt, t); this.root.updateMatrixWorld(true); this.simCloth(dt, t);
  }
  /** blinking, glancing about, and a face that follows the fight */
  mimic(dt, t) {
    const f = this.face.morphTargetInfluences, G = this.game, act = this.atk || (this.slam && !this.slam.air) || this.goonj || this.castT > 0; this.blinkT = (this.blinkT ?? 2) - dt; if (this.blinkT < -.16) this.blinkT = 1.6 + Math.random() * 3.6;
    f[0] = this.blinkT < 0 ? Math.sin(Math.min(1, -this.blinkT / .16) * Math.PI) : damp(f[0], G.combat ? .1 : .04, 10, dt); f[1] = damp(f[1], act ? .85 : this.sinceHit < .3 ? .5 : 0, act ? 26 : 9, dt); f[3] = damp(f[3], G.combat || act ? .95 : 0, 7, dt); f[2] = damp(f[2], !G.combat && !act && this.sinceHit > 3 ? .28 + .3 * Math.max(0, Math.sin(t * .23)) : 0, 3, dt);
    this.gazeT = (this.gazeT ?? 0) - dt; if (this.gazeT < 0) { this.gazeT = .5 + Math.random() * 2.2; this.gz = [(Math.random() - .5) * .5, (Math.random() - .5) * .18]; } for (const e of this.eyes) { e.rotation.y = damp(e.rotation.y, G.combat ? this.gz[0] * .3 : this.gz[0], 30, dt); e.rotation.x = damp(e.rotation.x, this.gz[1], 30, dt); }
  }
  simCloth(dt, t) {
    const back = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), v = V(); for (const c of this.cols) { c.o.getWorldPosition(v); c.x = v.x; c.y = v.y; c.z = v.z; }
    for (const c of this.cloth) c.step(dt, t, back, this.vel, this.cols, this.pos.y + .04); for (const e of this.echoes) e.update(dt, t);
  }
}
