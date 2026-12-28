import * as THREE from 'three';
import { V, rand, pick, TAU, clamp, canvasTex } from './util.js';
import { Device, Bubble } from './enemies.js';
import { groundHeight, riverX, HILL, RAIL_LEN, RAIL_Y } from './world.js';

export const CAST = { veer: ['Veer', '#ffb43c'], ustad: ['Ustad Jibran', '#3fe0d0'], chiku: ['Chiku', '#ff7d5c'], nish: ['Nishabd', '#b9a8ff'], tara: ['A voice on the tape', '#fff0c0'] };
export const SWARA = [['Sa', 'सा'], ['Re', 'रे'], ['Ga', 'ग'], ['Pa', 'प'], ['Dha', 'ध']];

const say = (...l) => G => ({ start() { G.ui.dialog(l, () => this.done = true); }, update() { return this.done; }, talk: true });
const go = (label, p, r = 9, o = {}) => G => ({ label, mark: () => p, start() { o.start && o.start(G); }, update() { return G.hero.center.distanceTo(p) < r && (!o.land || G.hero.grounded); } });
const doing = (label, flag) => G => ({ label, start() { G.flags[flag] = 0; }, update() { return G.flags[flag]; } });
const act = f => G => ({ start() { f(G); }, update: () => true });
const fight = (label, c, waves, r = 11) => G => ({
  label, w: -1, start() { G.arena = c; }, mark() { return G.hero.pos.distanceTo(c) > 40 ? c : null; },
  update(dt) { if (G.enemies.some(e => e.alive)) return false; this.d = (this.d || 0) - dt; if (this.d > 0) return false; this.w++; this.d = .8; if (this.w >= waves.length) return true; let i = 0; const n = waves[this.w].length; for (const t of waves[this.w]) { const a = i++ * TAU / n + this.w; G.spawn(t, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, c.y + 2); } if (waves.length > 1) G.ui.toast(`Wave ${this.w + 1} of ${waves.length}`); return false; }, end() { G.arena = null; } });
const swara = (i, p) => G => ({
  label: `Take back the note ${SWARA[i][0]}`, mark: () => p, start() { const g = this.g = new THREE.Group(), t = canvasTex(256, 256, c => { c.fillStyle = '#fff1c4'; c.font = '800 150px Georgia,"Kohinoor Devanagari",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffb43c'; c.shadowBlur = 30; c.fillText(SWARA[i][1], 128, 138); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); s.material.color.setScalar(1.8); s.scale.setScalar(3); g.add(s); for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.7 + k * .35, .035, 8, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(k & 1 ? 0x3fe0d0 : 0xffb43c).multiplyScalar(2) })); g.add(r); } g.position.copy(p); G.scene.add(g); },
  update(dt) { this.g.children.forEach((c, k) => { if (k) { c.rotation.x += dt * k * .6; c.rotation.y += dt * .8; } }); if (Math.random() < .5) G.fx.p(p.x + rand(-2, 2), p.y - 2, p.z + rand(-2, 2), 0, 3, 0, 0xffb43c, .3, 1); if (G.hero.center.distanceTo(p) > 3.4) return false; G.takeNote(i); return true; }, end() { G.scene.remove(this.g); } });
const props = (label, make, guard) => G => ({ start() { this.l = make(G); this.n = this.l.length; G.props.push(...this.l); if (guard) guard(G); }, get label() { return `${label} (${this.l ? this.n - this.l.filter(p => p.alive).length : 0}/${this.n || 0})`; }, mark() { let b = null, d = 1e9; for (const p of this.l) if (p.alive) { const q = p.pos.distanceTo(G.hero.pos); if (q < d) { d = q; b = p.pos; } } return b; }, update() { return this.l.every(p => !p.alive); }, end() { G.props = G.props.filter(p => !this.l.includes(p)); this.l.forEach(p => p.remove()); } });
export const rings = (label, pts, time, onDone) => G => ({
  i: 0, t: time, get label() { return `${label} (${this.i}/${pts.length})`; }, get timer() { return this.t; }, mark() { return pts[this.i]; },
  start() { this.i = 0; this.t = time; this.m = pts.map((p, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(5, .28, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffb43c, transparent: true })); m.position.copy(p); const q = pts[i + 1] || p.clone().multiplyScalar(2).sub(pts[i - 1]); m.lookAt(q); G.scene.add(m); return m; }); },
  update(dt) { this.t -= dt; this.m.forEach((m, i) => { m.visible = i >= this.i && i < this.i + 3; m.material.color.set(i === this.i ? 0xffb43c : 0x3fe0d0).multiplyScalar(i === this.i ? 2 : .8); m.material.opacity = i === this.i ? 1 : .4; m.rotation.z += dt; }); if (G.hero.center.distanceTo(pts[this.i]) < 6.2) { G.fx.ring(pts[this.i].clone(), 0xffb43c, 5, 14, .5, G.hero.vel); G.audio.echo(); G.hero.en = Math.min(G.hero.maxEn, G.hero.en + 22); this.i++; if (this.i >= pts.length) { onDone && onDone(G, time - this.t); return true; } } if (this.t <= 0) return 'fail'; return false; }, end() { this.m.forEach(m => G.scene.remove(m)); } });
const train = () => G => ({
  stage: 0, t: 170, hold: 0, start() { const T = G.world.train; T.target = 33; T.v = 24; T.s = RAIL_LEN - 60; this.clamps = [1, 2, 3, 4].map(i => new Device(G, V(), { hp: 70, r: 1.2, scale: .55, follow: p => { const c = T.cars[i].position; p.set(c.x, c.y + 5.1, c.z); } })); this.clamps.forEach(c => c.update(0)); G.props.push(...this.clamps); G.chaseVel = true; this.spawnT = 6; },
  get timer() { return this.t; }, get label() { return this.stage ? 'Fly to the front of the engine and hold {interact} to brake' : `Smash the silencer clamps on the carriages (${this.clamps ? 4 - this.clamps.filter(c => c.alive).length : 0}/4)`; },
  front() { const c = G.world.train.cars[0], a = c.rotation.y; return V(c.position.x + Math.cos(a) * 10.4, c.position.y + .9, c.position.z - Math.sin(a) * 10.4); },
  mark() { if (this.stage) return this.front(); const l = this.clamps.filter(c => c.alive); return l.length ? l.sort((a, b) => a.pos.distanceTo(G.hero.pos) - b.pos.distanceTo(G.hero.pos))[0].pos : null; },
  update(dt) {
    this.t -= dt; this.spawnT -= dt; const T = G.world.train, h = G.hero; if (this.spawnT < 0 && G.enemies.filter(e => e.alive).length < 3) { this.spawnT = 8; const p = this.mark(); if (p) G.spawn('moth', p.x + rand(-14, 14), p.z + rand(-14, 14), p.y + 8); }
    if (!this.stage && this.clamps.every(c => !c.alive)) { this.stage = 1; G.ui.toast('The brakes are free, but the driver cannot hear the signal!'); }
    if (this.stage) { const f = this.front(), near = h.center.distanceTo(f) < 11; G.prompt = near ? 'Hold {interact} to brake the train' : null; if (near && G.input.down('interact')) { h.holding = true; h.flying = true; h.vel.set(0, 0, 0); h.pos.copy(f).y -= 1; h.yaw = T.cars[0].rotation.y - Math.PI / 2; this.hold += dt; T.target = 33 * (1 - this.hold / 5); T.v = Math.min(T.v, T.target + 4); G.shake(.12); G.fx.burst(V(f.x, RAIL_Y, f.z), 0xffb43c, 3, 9, .25, .5); G.progress = this.hold / 5; if (this.hold > 5) return true; } else { h.holding = false; T.target = 33 * (1 - this.hold / 5); G.progress = this.hold ? this.hold / 5 : null; } }
    if (this.t <= 0) return 'fail'; return false;
  }, end() { G.hero.holding = false; G.prompt = null; G.progress = null; G.chaseVel = false; this.clamps.forEach(c => c.alive && c.remove()); G.props = G.props.filter(p => !this.clamps.includes(p)); }, win() { const T = G.world.train; T.v = T.target = 0; setTimeout(() => T.target = 20, 25000); }, lose() { G.world.train.target = 20; } });
const boss = () => G => ({ label: 'Reach Nishabd: shatter his slabs, then strike', start() { this.b = G.spawn('boss', HILL.x, HILL.z - 8, HILL.h + 2); G.boss = this.b; G.arena = V(HILL.x, HILL.h, HILL.z); }, mark() { return G.hero.pos.distanceTo(this.b.pos) > 45 ? this.b.pos : null; }, update() { return !this.b.alive; }, end() { G.boss = null; G.arena = null; if (this.b.wave) G.scene.remove(this.b.wave.m); G.enemies.forEach(e => e !== this.b && e.alive && e.die()); } });

const gx = riverX(0) + 60, S = 'veer', U = 'ustad', C = 'chiku', N = 'nish';
export const CHAPTERS = [
  { title: 'The Morning the Bells Stopped', where: 'Ghanta Ghar', time: .31, start: V(-30, 0, 205), yaw: Math.PI, steps: [
    say([U, 'Veer! Put down that radio and listen.'], [S, 'I am listening, Ustad-ji. There is nothing to hear. No horns. No bells. No birds.'], [U, 'Exactly. Dharamshala was the loudest city in the hills, and this morning it stopped.'], [S, 'Grandfather’s headphones are still humming. They caught something: one last echo, going round and round.'], [U, 'Then it has chosen you. Sound does not vanish, child. It looks for somewhere to live. Go to the clock tower and see who is keeping it out.']),
    go('Run to the clock tower: {move} to move, {boost} to sprint', V(0, 1, 32), 16),
    say([S, 'My feet are barely touching the ground. It is like the whole street is a drum skin.'], [U, 'Then jump. And when the air catches you, trust it: press {jump} again.']),
    go('Fly to the tower’s bell: {jump} to jump, {jump} again to fly, {down} to descend', V(0, 44, 8), 9),
    doing('Dive off the tower: hold {f} and {down}, then press {jump} to swoop', 'swoop'),
    say([S, 'The bell has no voice. Somebody packed it with… grey felt?'], [C, 'Bhaiya! Down here! The grey ones are back and they’re stuffing up the fountain!'], [S, 'Stay behind something, Chiku.'], [U, 'You know the rhythm, Veer. Strike on the beat. Watch the ring, and land your hits on the sam.']),
    fight('Drive out the Hushlings: {attack} to strike, on the beat', V(0, .3, 27), [['hush', 'hush', 'hush'], ['hush', 'hush', 'damper', 'hush']], 9),
    say([C, 'You kicked it into MUSIC! It turned into music!'], [U, 'Look up. The first note is loose. Sa: the one every other note is measured from.']),
    swara(0, V(0, 6, 32)),
    say([S, 'I can hear the pigeons. And… is the paint on that wall brighter?'], [U, 'Sound and colour were always neighbours here. There are four more notes to find. Try the river next.'])] },
  { title: 'Lamps on a Quiet River', where: 'Sangam Ghats', time: .735, start: V(gx + 25, 0, 40), yaw: -Math.PI / 2, steps: [
    say([C, 'Bhaiya, everyone at the ghats is inside bubbles. They’re shouting. I can see them shouting. But nothing comes out.'], [S, 'Then we go and pop some bubbles.']),
    go('Go down to the Sangam Ghats', V(riverX(0) + 52, 0, 5), 14),
    props('Free the silenced citizens: strike the bubbles', G => [[48, -72, 0xd9583b], [42, -38, 0xe2a52e], [50, -8, 0x2f8f83], [40, 24, 0xb0276a], [47, 55, 0x2d5fa8], [52, 80, 0xf5ecd8]].map(([d, z, c]) => { const x = riverX(z) + d; return new Bubble(G, V(x, groundHeight(x, z), z), c); }), G => { [-60, 0, 60].forEach(z => { G.spawn('hush', riverX(z) + 58, z, 1); G.spawn('hush', riverX(z) + 60, z + 6, 1); }); G.spawn('damper', riverX(20) + 60, 20, 1); }),
    say([U, 'Above you! Moths. They drink sound out of the air.'], [S, 'I’ve got a note or two to feed them. Right click, or K, throws a sound bolt.']),
    fight('Clear the moths and their keepers', V(riverX(5) + 50, 0, 5), [['moth', 'moth', 'moth'], ['moth', 'moth', 'damper', 'damper', 'hush']], 13),
    swara(1, V(riverX(5) + 20, 3, 5)),
    say([N, 'You are very loud.'], [S, 'Who is this? How are you on this frequency?'], [N, 'I gave this city the only gift it never had. Give it back its peace, mechanic, and go home.'], [S, 'Peace and silence aren’t the same thing.'])] },
  { title: 'The Runaway 8:40', where: 'Dharamshala Station', time: .4, start: V(0, .2, 262), yaw: 0, steps: [
    say([C, 'The 8:40 Local didn’t stop! It’s just going round and round!'], [U, 'The driver steers by the whistle and the signal bell. With no sound, he does not know he is running away.'], [S, 'What’s bolted to the roof of those carriages?'], [U, 'Silencer clamps. Break all four. And Veer, the viaduct will not take that speed for long.']),
    go('Get up to the platform roof', V(0, 14, 318), 14),
    train(),
    say([S, 'Everybody off, slowly! You’re all right. You’re all right.'], [C, 'You stopped a TRAIN. With your HANDS. Chai is free for you forever. I decided.']),
    fight('Hold the station against the ambush', V(0, .3, 262), [['hush', 'hush', 'damper', 'moth'], ['baffle', 'hush', 'hush', 'moth']], 12),
    swara(2, V(0, 7, 262)),
    say([N, 'Twenty-one years ago a crowd ran on that very platform. My Tara called out to me. She was six.'], [N, 'A thousand people shouting. Horns. Loudspeakers. No one heard her. I did not hear her.'], [S, '…You’re not stealing the sound. You’re punishing it.'])] },
  { title: 'The Mill That Ate the Noise', where: 'Shor Mills', time: .9, storm: .55, rain: 1, start: V(-195, 1, 150), yaw: -Math.PI / 2, steps: [
    say([U, 'His name was Samar Vaidya, the finest acoustic engineer in the country. After the station, he shut himself inside the old mill.'], [S, 'And built machines that swallow sound. I can feel them from the bridge.'], [U, 'Three pylons. The big ones carry foam shields, so do not waste your fists on them. Use the Taal Slam. Press {slam}.']),
    go('Cross the river to Shor Mills', V(-255, 1, 20), 26),
    props('Destroy the damper pylons', G => [[-252, -78], [-272, 34], [-250, 104]].map(([x, z]) => new Device(G, V(x, G.world.surface(x, z, 40) + 4.6, z), { hp: 170, scale: 1.1, r: 2 })), G => { for (const [x, z] of [[-252, -78], [-272, 34], [-250, 104]]) { G.spawn('hush', x + 6, z + 5, 1); G.spawn('damper', x + 7, z - 5, 1); G.spawn('hush', x + 9, z, 1); } G.spawn('baffle', -262, 34, 1); }),
    say([C, 'Bhaiya, something REALLY big just stood up inside the shed.'], [S, 'Thank you, Chiku. Very helpful.']),
    fight('Defeat the Foreman', V(-250, .2, 20), [['foreman', 'hush', 'hush'], ['damper', 'damper', 'moth', 'moth']], 12),
    swara(3, V(-250, 4, 20)),
    say([S, 'There’s a tape recorder here. The label says “Tara, station, do not play”.'], [U, 'He kept it. All these years, he kept it and could not listen.'], [S, 'Then somebody should.'])] },
  { title: 'The Listening', where: 'Listening Hill', time: .27, storm: 1, rain: 1, start: V(30, .2, 24), yaw: 2.2, steps: [
    say([N, 'One switch, mechanic. When my mast wakes, there will be no more sirens. No more shouting. Nobody will ever be drowned out again.'], [S, 'Nobody will ever be heard again, either.'], [U, 'The storm has cut the roads. You will have to fly, and quickly. Hold {boost} to boost.']),
    rings('Fly through the storm to Listening Hill', [V(45, 26, -10), V(90, 44, -40), V(120, 62, -85), V(105, 74, -135), V(65, 60, -175), V(85, 48, -225), V(130, 58, -262), V(180, 72, -285), V(235, 80, -275), V(250, 66, -240)], 75),
    say([N, 'You came through the thunder. You must have heard how ugly it is.'], [S, 'I heard someone who’s been alone with one sound for twenty-one years.'], [N, 'Then you will understand why I must finish this.']),
    boss(),
    say([S, 'I’m not going to hit you again. I’m going to press play.'], ['tara', '“Papa! Papa, I found the balloon man! I’m by the blue door, I’m not scared. I’ll sing so you can find me.”'], [N, '…She was singing.'], [S, 'She wasn’t calling for help. She was helping you listen.'], [N, 'All that noise, and I took away the one thing… Take it. Take the last note. Let the city sing.']),
    swara(4, V(HILL.x, HILL.h + 4, HILL.z + 4)),
    act(G => G.finale()),
    say([U, 'Sa, Re, Ga, Pa, Dha. Do you hear that, Veer?'], [S, 'Horns. Pressure cookers. Somebody’s terrible harmonium.'], [C, 'That’s ME. I’ve been practising!'], [S, 'It’s perfect, Chiku. Don’t ever stop.'])] }];

/** Runs a chapter one step at a time; each step doubles as a checkpoint. */
export class Story {
  constructor(G) { this.G = G; this.ch = -1; }
  begin(i, step = 0) { this.stop(); const c = CHAPTERS[i], G = this.G; this.ch = i; this.i = step; G.setNotes(i); G.world.time = c.time; G.stormTo = c.storm || 0; G.weather.to = c.rain || 0; G.place(c.start, c.yaw); G.ui.chapter(i, c); G.audio.combat = 0; this.wait = 2.6; this.cur = null; }
  startStep() { const G = this.G, s = this.cur = CHAPTERS[this.ch].steps[this.i](G); this.cp = { p: G.hero.pos.clone(), y: G.hero.yaw }; s.start && s.start(); }
  update(dt) {
    if (this.side) { const r = this.side.update(dt); if (r) { this.side.end && this.side.end(); if (r === 'fail') this.G.ui.toast('Out of time. The marker is still there if you want another go.'); this.side = null; } }
    if (this.ch < 0) return; if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.startStep(); return; } const r = this.cur.update(dt);
    if (r === 'fail') { this.G.ui.toast('Too slow. Try again!'); this.retry(); } else if (r) { this.cur.end && this.cur.end(); this.cur.win && this.cur.win(); this.i++; if (this.i >= CHAPTERS[this.ch].steps.length) { const c = this.ch; this.ch = -1; this.cur = null; this.G.chapterDone(c); } else this.startStep(); }
  }
  retry() { const c = this.cur, G = this.G; if (this.ch < 0 || !c) { G.place(V(0, .3, 24), Math.PI); return; } c.end && c.end(); c.lose && c.lose(); G.clearFoes(); G.place(this.cp.p, this.cp.y); this.startStep(); }
  stop() { for (const k of ['cur', 'side']) { const s = this[k]; if (s && s.end && !s.talk) s.end(); this[k] = null; } this.ch = -1; this.G.ui.closeDialog(); this.G.clearFoes(); }
  get active() { return this.side || (this.ch >= 0 && this.wait <= 0 ? this.cur : null); }
}
