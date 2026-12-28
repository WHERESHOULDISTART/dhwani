import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { NOISE } from './materials.js';
import { WATER, riverX } from './world.js';
import { V } from './util.js';

/* Contact-hardening soft shadows. Three depth-offset taps estimate how far away the blocker is,
   then nine taps blur the edge by that much: sharp at a wall's foot, soft at the end of its shadow. */
export function softShadows() {
  // two shadow maps for one sun: a sharp one that follows the hero, and a wide one for the rest of the city
  { const C = THREE.ShaderChunk, n = 'lights_fragment_begin', a = C[n].indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), e = C[n].indexOf('#pragma unroll_loop_end', a), f = C[n].indexOf('#endif', e), S = 'getShadow( directionalShadowMap[ K ], directionalLightShadows[ K ].shadowMapSize, directionalLightShadows[ K ].shadowIntensity, directionalLightShadows[ K ].shadowBias, directionalLightShadows[ K ].shadowRadius, vDirectionalShadowCoord[ K ] )';
    if (a < 0 || e < 0 || f < 0) console.warn('wide shadow patch skipped'); else C[n] = C[n].slice(0, a) + `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if( receiveShadow ){ vec3 nc=vDirectionalShadowCoord[ 0 ].xyz/vDirectionalShadowCoord[ 0 ].w; float ins=(1.-smoothstep(.84,.97,2.*max(abs(nc.x-.5),abs(nc.y-.5))))*step(nc.z,1.), sN=1., sF=1.; if(ins>0.) sN=${S.replaceAll('K', '0')};
    #if NUM_DIR_LIGHT_SHADOWS > 1
    if(ins<1.) sF=${S.replaceAll('K', '1')};
    #endif
    directLight.color*=mix(sF,sN,ins); }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
` + C[n].slice(f); }
  const C = THREE.ShaderChunk, k = 'shadowmap_pars_fragment', a = C[k].indexOf('shadow = (', C[k].indexOf('sampler2DShadow shadowMap')), b = C[k].indexOf('* 0.2;', a);
  if (a < 0 || b < 0) { console.warn('soft shadow patch skipped'); return; }
  C[k] = C[k].slice(0, a) + `float far=0.; for(int i=0;i<3;i++) far+=1.-texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,3,phi)*radius*3.,shadowCoord.z-.035)); far+=.6*(1.-texture(shadowMap,vec3(shadowCoord.xy,shadowCoord.z-.012)));
        radius*=mix(.8,4.2,clamp(far/3.,0.,1.)); shadow=0.; for(int i=0;i<9;i++) shadow+=texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,9,phi)*radius,shadowCoord.z)); shadow/=9.;` + C[k].slice(b + 6);
}

const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (fs, uniforms, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false }));
const HEAD = `varying vec2 u; uniform sampler2D tDepth; uniform mat4 iP; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 vpos(vec2 q){ vec2 R=vec2(textureSize(tDepth,0)); q=(floor(q*R)+.5)/R; vec4 p=iP*vec4(vec3(q,texture2D(tDepth,q).r)*2.-1.,1.); return p.xyz/p.w; }\n`;
/** Draws the scene, then adds ambient occlusion, volumetric fog and light, and motion blur from its depth buffer. */
export class ScenePass extends Pass {
  constructor(scene, camera, world, q) {
    super(); this.needsSwap = false; this.scene = scene; this.cam = camera; this.w = world; this.q = q; this.blur = 1;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q > 2 ? 4 : 2 }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const small = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.ao = small(); this.ao2 = small(); this.vol = small(); const D = { value: this.rt.depthTexture }, iP = this.iP = { value: camera.projectionMatrixInverse }, px = this.px = { value: new THREE.Vector2() };
    this.aoQ = quad(HEAD + `uniform mat4 P; void main(){ float d=texture2D(tDepth,u).r; if(d>.99999){ gl_FragColor=vec4(1.); return; } vec3 p=vpos(u); vec2 e=1.5/vec2(textureSize(tDepth,0)); vec3 x1=vpos(u+vec2(e.x,0.))-p, x2=p-vpos(u-vec2(e.x,0.)), y1=vpos(u+vec2(0.,e.y))-p, y2=p-vpos(u-vec2(0.,e.y)); vec3 n=normalize(cross(abs(x1.z)<abs(x2.z)?x1:x2,abs(y1.z)<abs(y2.z)?y1:y2)); float R=1.5, o=0., a0=ign(gl_FragCoord.xy)*6.283, sr=min(R*P[1][1]*.5/-p.z,.16);
      for(int i=0;i<AOS;i++){ float f=(float(i)+.5)/float(AOS), a=a0+float(i)*2.39996; vec2 q=u+vec2(cos(a)*P[0][0]/P[1][1],sin(a))*sr*sqrt(f); vec3 v=vpos(q)-p; float l=dot(v,v); o+=max(dot(v,n)-.02-.002*-p.z,0.)/(l+.03)*smoothstep(R*R,0.,l); } float A=clamp(1.-o*2.3/float(AOS),0.,1.); gl_FragColor=vec4(mix(A,1.,smoothstep(70.,170.,-p.z)),-p.z,0.,1.); }`, { tDepth: D, iP, P: { value: camera.projectionMatrix } }, { AOS: q > 1 ? 12 : 7 });
    this.blQ = quad('varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec2 c=texture2D(t,u).rg; float s=0.,w=0.; for(int y=-2;y<=1;y++) for(int x=-2;x<=1;x++){ vec2 v=texture2D(t,u+(vec2(x,y)+.5)*px).rg; float k=exp(-abs(v.g-c.g)*2.5/(1.+c.g*.05)); s+=v.r*k; w+=k; } gl_FragColor=vec4(w>0.?s/w:c.r,c.g,0.,1.); }', { t: { value: this.ao.texture }, px });
    this.vU = { tDepth: D, iP, iV: { value: camera.matrixWorld }, tSh: { value: null }, sM: { value: new THREE.Matrix4() }, sd: { value: V() }, sc: { value: new THREE.Color() }, fc: { value: new THREE.Color() }, den: { value: .01 }, t: { value: 0 }, eye: { value: V() } };
    this.vQ = quad(HEAD + NOISE + `uniform mat4 iV,sM; uniform sampler2DShadow tSh; uniform vec3 sd,sc,fc,eye; uniform float den,t;
      void main(){ vec3 p=vpos(u); vec3 r=(iV*vec4(p,0.)).xyz; float L=min(length(r),110.); r=normalize(r); float g=.62, c=dot(r,sd), ph=min((1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.06,.32)+.045; float T=1.; vec3 S=vec3(0.); float j=ign(gl_FragCoord.xy), last=0.;
      for(int i=0;i<VS_N;i++){ float f=(float(i)+j)/float(VS_N), s=L*f*sqrt(f), ds=s-last; last=s; vec3 w=eye+r*s; float h=max(w.y,-3.); float dn=den*(exp(-h*.055)*1.6+.22)*(.45+1.1*fN(w.xz*.045+vec2(t*.05,h*.09+t*.02))); vec4 q=sM*vec4(w,1.); q.xyz/=q.w; float sh=1.; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.) sh=texture(tSh,vec3(q.xy,q.z-.001)); float a=1.-exp(-dn*ds); S+=T*a*(sc*ph*sh+fc*.42); T*=1.-a; }
      gl_FragColor=vec4(S,T); }`, this.vU, { VS_N: q > 2 ? 28 : q > 1 ? 18 : 12 });
    this.cU = { t: { value: this.rt.texture }, tDepth: D, tA: { value: null }, tV: { value: this.vol.texture }, iP, M: { value: new THREE.Matrix4() }, px, bl: { value: 0 }, near: { value: 7 }, aoK: { value: 1 }, vK: { value: 1 }, iV: this.vU.iV, sd: this.vU.sd, sc: this.vU.sc, eye: this.vU.eye, hor: { value: new THREE.Color() }, aK: { value: 0 } };
    this.cQ = quad(HEAD + `uniform sampler2D t,tA,tV; uniform mat4 M; uniform vec2 px; uniform float bl,near,aoK,vK,aK; uniform mat4 iV; uniform vec3 sd,sc,eye,hor;
      vec3 lit(vec2 q){ return texture2D(t,q).rgb; }
      void main(){ vec3 p=vpos(u); vec4 q=M*vec4(p,1.); vec2 v=(u-(q.xy/q.w*.5+.5))*bl*smoothstep(near,near*1.7,-p.z); float l=length(v); if(l>.035) v*=.035/l; vec3 c; if(l>.0012){ c=vec3(0.); float j=ign(gl_FragCoord.xy)-.5; for(int i=0;i<8;i++) c+=min(lit(u+v*((float(i)+.5+j)/8.-.5)),vec3(12.)); c/=8.; } else c=lit(u);
      c*=mix(1.,mix(.12,1.,texture2D(tA,u).r),aoK); if(texture2D(tDepth,u).r<.99999){ // air: blue is lost first with distance, and the haze glows towards the sun
        float L=length(p); vec3 r=(iV*vec4(p,0.)).xyz/L; float hA=max(eye.y+r.y*L*.5,0.); vec3 ex=exp(-L*aK*exp(-hA*.007)*vec3(.55,.9,1.55)); float mu=max(dot(r,sd),0.); vec3 ins=hor*vec3(.8,.88,.96)+sc*(pow(mu,9.)*.11+mu*mu*.022); c=c*ex+ins*(1.-ex); }
      vec4 f=vec4(0.); for(int i=0;i<4;i++) f+=texture2D(tV,u+vec2(i&1,i>>1)*px*2.-px); f*=.25; c=mix(c,c*f.a+f.rgb,vK); gl_FragColor=vec4(c,1.); }`, this.cU);
    this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.first = 1; this.light = true;
  }
  setSize(w, h) { this.rt.setSize(w, h); const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.ao.setSize(a, b); this.ao2.setSize(a, b); this.vol.setSize(a, b); this.px.value.set(1 / a, 1 / b); }
  render(R, write, read, dt) {
    const cam = this.cam, w = this.w, sh = w.sun.shadow.map; R.setRenderTarget(this.rt); R.clear(); R.render(this.scene, cam); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.first) { this.prev.copy(this.vp); this.first = 0; }
    if (this.light) { R.setRenderTarget(this.ao); this.aoQ.render(R); R.setRenderTarget(this.ao2); this.blQ.render(R); } this.cU.tA.value = this.ao2.texture; this.cU.aoK.value = this.light ? 1 : 0;
    const vol = this.light && sh; if (vol) { const U = this.vU; U.tSh.value = sh.depthTexture || sh.texture; U.sM.value.copy(w.sun.shadow.matrix); U.sd.value.copy(w.sun.position).sub(w.sun.target.position).normalize(); U.sc.value.copy(w.sun.color).multiplyScalar(w.sun.intensity); U.fc.value.copy(w.scene.fog.color); U.den.value = w.haze; U.t.value += dt; U.eye.value.copy(cam.position); this.cU.hor.value.copy(w.skyU.hor.value); this.cU.aK.value = w.air; R.setRenderTarget(this.vol); this.vQ.render(R); } this.cU.vK.value = vol ? 1 : 0; if (!vol) this.cU.aK.value = 0;
    this.cU.M.value.multiplyMatrices(this.prev, cam.matrixWorld); this.cU.bl.value = this.blur * Math.min(1.2, .0125 / Math.max(dt, .004)); R.setRenderTarget(read); this.cQ.render(R); this.prev.copy(this.vp);
  }
}

/** Mirrors the city across the river surface, or across the street when it is wet. */
export class Reflector {
  constructor(renderer, scene, world, q) { this.R = renderer; this.s = scene; this.w = world; this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); this.k = q > 2 ? .6 : q > 1 ? .42 : .3; this.every = q > 2 ? 1 : 2; this.f = 0; this.pl = new THREE.Plane(); this.U = world.refU; this.U.tRef.value = this.rt.texture; this.hide = []; }
  size(w, h) { this.rt.setSize(Math.max(8, w * this.k | 0), Math.max(8, h * this.k | 0)); }
  update(cam) {
    const w = this.w, river = Math.abs(cam.position.x - riverX(cam.position.z)) < 62, y = river ? WATER : .03, on = cam.position.y > y + .1 && (river || w.wetness > .04) && cam.position.y < 130; this.U.refOn.value = on && !river ? 1 : 0; this.U.watOn.value = on && river ? 1 : 0; if (!on || this.f++ % this.every) return;
    const c = this.cam, up = V(0, 1, 0), p = V().setFromMatrixPosition(cam.matrixWorld), f = V(0, 0, -1).transformDirection(cam.matrixWorld), t = p.clone().add(f); c.position.set(p.x, 2 * y - p.y, p.z); c.up.set(0, -1, 0).transformDirection(new THREE.Matrix4()); const cu = V(0, 1, 0).transformDirection(cam.matrixWorld); c.up.set(cu.x, -cu.y, cu.z); c.lookAt(t.x, 2 * y - t.y, t.z); c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    // the mirrored view is flipped left to right; the lookup matrix accounts for that because it is the same matrix
    this.U.refM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const q = new THREE.Vector4(), pl = this.pl.setFromNormalAndCoplanarPoint(up, V(0, y - .05, 0)).applyMatrix4(c.matrixWorldInverse), P = c.projectionMatrix.elements; const k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); q.set((Math.sign(k.x) + P[8]) / P[0], (Math.sign(k.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); k.multiplyScalar(2 / k.dot(q)); P[2] = k.x; P[6] = k.y; P[10] = k.z + 1; P[14] = k.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const R = this.R, old = R.getRenderTarget(), au = R.shadowMap.autoUpdate, H = w.noMirror.filter(m => m.visible); H.forEach(m => m.visible = false); R.shadowMap.autoUpdate = false; R.setRenderTarget(this.rt); R.clear(); R.render(this.s, c); R.setRenderTarget(old); R.shadowMap.autoUpdate = au; H.forEach(m => m.visible = true);
  }
}

/** Captures the procedural HDR sky as an environment map, so every surface is lit by the actual sky. */
export class SkyLight {
  constructor(renderer, world) { this.g = new THREE.PMREMGenerator(renderer); this.w = world; this.s = new THREE.Scene(); const d = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), world.dome.material); this.gm = new THREE.MeshBasicMaterial(); const f = new THREE.Mesh(new THREE.CircleGeometry(49, 24), this.gm); f.rotation.x = -Math.PI / 2; f.position.y = -1.5; this.s.add(d, f); this.key = ''; this.t = 9; }
  /** image-based lighting from the street itself: photograph the city into a small cube, one face a frame, and light everything with it */
  street(R, scene, cam, dt) {
    const w = this.w, c = this.cc || (this.cc = new THREE.CubeCamera(.6, 1700, new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }))); this.ct = (this.ct ?? 1) - dt; if (this.face === undefined) this.face = 6;
    if (this.face > 5) { const p = cam.position, moved = !this.at || p.distanceTo(this.at) > 22, k = [w.time * 60 | 0, w.storm * 5 | 0, w.snow * 4 | 0].join(); if (this.ct > 0 || !(moved || k !== this.ck)) return; this.ck = k; this.at = p.clone(); this.face = 0; this.ct = 1.6; c.position.copy(p); c.position.y += 1.2; if (c.coordinateSystem !== R.coordinateSystem) { c.coordinateSystem = R.coordinateSystem; c.updateCoordinateSystem(); } c.updateMatrixWorld(true); }
    const old = R.getRenderTarget(), au = R.shadowMap.autoUpdate, U = w.refU, a = U.refOn.value, b = U.watOn.value, H = scene.children.filter(m => m.visible && !w.still.has(m)); H.forEach(m => m.visible = false); R.shadowMap.autoUpdate = false; U.refOn.value = U.watOn.value = 0; R.setRenderTarget(c.renderTarget, this.face); R.clear(); R.render(scene, c.children[this.face]); R.setRenderTarget(old); R.shadowMap.autoUpdate = au; U.refOn.value = a; U.watOn.value = b; H.forEach(m => m.visible = true);
    if (++this.face === 6) { const o = this.rt; this.rt = this.g.fromCubemap(c.renderTarget.texture); scene.environment = this.rt.texture; w.streetLit = 1; o && o.dispose(); }
  }
  update(dt) { const w = this.w; this.t += dt; const k = [w.time * 60 | 0, w.storm * 5 | 0].join(); if (w.streetLit || k === this.key || this.t < 1.2) return; this.key = k; this.t = 0; this.gm.color.copy(w.hemi.groundColor).multiplyScalar(.5 * (1 - w.night * .8)); const o = this.rt; this.rt = this.g.fromScene(this.s, .02, .1, 100, { size: 128 }); w.scene.environment = this.rt.texture; o && o.dispose(); }
}
