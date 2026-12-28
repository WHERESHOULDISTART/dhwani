import { groundHeight } from './world.js';
/* Enemy pathfinding on Recast/Detour navmeshes (recastnavigation/recastnavigation, MIT) via recast-navigation-js.
   A mesh is built around each fight as it starts, instead of one huge mesh for the whole city. */
export class Nav {
  constructor(world) { this.w = world; this.ready = false; this.load(); }
  async load() { try { const [c, g] = await Promise.all([import('@recast-navigation/core'), import('@recast-navigation/generators')]); await c.init(); this.C = c; this.g = g; this.ready = true; } catch (e) { console.warn('Navmesh unavailable:', e); } }
  build(cx, cz, half = 52) {
    if (!this.ready) return; const P = [], I = [], st = 2, n = half * 2 / st + 1, x0 = cx - half, z0 = cz - half;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * st, z = z0 + j * st; P.push(x, groundHeight(x, z), z); if (i && j) { const a = j * n + i; I.push(a - n - 1, a - 1, a, a - n - 1, a, a - n); } }
    for (const b of this.w.boxes) { if (b.x1 < x0 || b.x0 > cx + half || b.z1 < z0 || b.z0 > cz + half || b.y0 > 14) continue; const o = P.length / 3; for (const y of [b.y0, b.y1]) P.push(b.x0, y, b.z0, b.x1, y, b.z0, b.x1, y, b.z1, b.x0, y, b.z1); for (const f of [[4, 7, 6], [4, 6, 5], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]]) I.push(o + f[0], o + f[1], o + f[2]); }
    const t = performance.now(), r = this.g.generateSoloNavMesh(P, I, { cs: .45, ch: .25, walkableSlopeAngle: 50, walkableHeight: 8, walkableClimb: 3, walkableRadius: 2 }); this.at = { x: cx, z: cz }; if (!r.success) { this.q = null; return; } if (this.mesh) { this.q && this.q.destroy(); this.mesh.destroy(); } this.mesh = r.navMesh; this.q = new this.C.NavMeshQuery(r.navMesh); this.ms = performance.now() - t;
  }
  ensure(p) { if (this.ready && (!this.at || Math.hypot(this.at.x - p.x, this.at.z - p.z) > 28)) this.build(p.x, p.z); }
  /** next corner on the way from a to b, or null */
  toward(a, b) { if (!this.q) return null; const r = this.q.computePath({ x: a.x, y: a.y, z: a.z }, { x: b.x, y: b.y, z: b.z }, { halfExtents: { x: 3, y: 5, z: 3 } }); if (!r.success) return null; return r.path.find(p => Math.hypot(p.x - a.x, p.z - a.z) > 1) || null; }
}
