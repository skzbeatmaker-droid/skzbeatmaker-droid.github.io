// P90D — personnage 3D réaliste en hologramme.
// Corps : maillage de base MakeHuman (licence CC0), morphé en homme jeune musclé.
import * as THREE from './vendor/three.module.min.js';

const VS = `
  uniform float uBreath;
  varying vec3 vW; varying vec3 vN; varying vec3 vV; varying vec3 vB;
  void main(){
    vB = position;
    vec3 p = position;
    // respiration : la cage thoracique se gonfle légèrement
    float chest = smoothstep(1.05, 1.3, p.y) * (1.0 - smoothstep(1.42, 1.52, p.y));
    p.xz *= 1.0 + uBreath * 0.018 * chest;
    vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FS = `
  uniform float uTime, uCharge, uPecs, uDelts, uTri, uCore;
  uniform vec3 uTop, uBot, uHiCol;
  varying vec3 vW; varying vec3 vN; varying vec3 vV; varying vec3 vB;
  float band(float d, float w){ return 1.0 - smoothstep(0.0, w, abs(d)); }
  float win(float x, float a, float b, float e){ return smoothstep(a-e, a+e, x) * (1.0 - smoothstep(b-e, b+e, x)); }
  void main(){
    vec3 N = normalize(vN);
    float fr = pow(1.0 - abs(dot(N, normalize(vV))), 2.0);
    float h = clamp(vB.y / 1.8, 0.0, 1.0);
    vec3 col = mix(uBot, uTop, h);
    float g1 = 1.0 - smoothstep(0.0, 0.08, abs(fract(vB.y * 52.0) - 0.5) - 0.42);
    float g2 = 1.0 - smoothstep(0.0, 0.08, abs(fract((vB.x * 0.8 + vB.z) * 52.0) - 0.5) - 0.42);
    float grid = max(g1 * 0.75, g2 * 0.4);
    float ax = abs(vB.x), front = smoothstep(0.0, 0.05, vB.z), back = 1.0 - smoothstep(-0.06, 0.0, vB.z);
    float pecs  = (1.0 - smoothstep(.7, 1.0, length((vec2(ax, vB.y) - vec2(.085, 1.335)) / vec2(.085, .075)))) * front;
    float delts = 1.0 - smoothstep(.7, 1.0, length((vec2(ax, vB.y) - vec2(.235, 1.42)) / vec2(.065, .085)));
    float tri   = (1.0 - smoothstep(.7, 1.0, length((vec2(ax, vB.y) - vec2(.255, 1.26)) / vec2(.06, .13)))) * back;
    float core  = (1.0 - smoothstep(.75, 1.0, length((vec2(ax, vB.y) - vec2(0.0, 1.09)) / vec2(.115, .16)))) * front;
    float hi = max(max(pecs * uPecs, delts * uDelts), max(tri * uTri, core * uCore));
    float L = 0.0;
    L += band(vB.x, .003) * win(vB.y, .95, 1.42, .01) * front;                          // ligne médiane
    L += band(vB.y - (1.255 + 1.25 * vB.x * vB.x), .004) * step(ax, .17) * front;          // bas des pectoraux
    L += band(vB.y - 1.19, .003) * step(ax, .075) * front;                                  // abdos
    L += band(vB.y - 1.13, .003) * step(ax, .075) * front;
    L += band(vB.y - 1.07, .003) * step(ax, .075) * front;
    L += band(ax - .075, .003) * win(vB.y, .97, 1.24, .01) * front;                         // bords des abdos
    L += band(vB.y - (.93 + 1.5 * (ax - .02)), .004) * win(ax, .02, .14, .01) * front;      // pli de l'aine
    L += band(ax - .2, .003) * win(vB.y, 1.34, 1.48, .01);                                  // deltoïdes
    L += band(vB.y - (1.43 - 1.6 * ax * ax), .003) * step(ax, .16) * front;                 // clavicules
    L = min(L, 1.0);
    float lit = smoothstep(uCharge + 0.01, uCharge - 0.01, h);
    float edge = (1.0 - smoothstep(0.0, 0.008, abs(h - uCharge))) * step(0.01, uCharge) * step(uCharge, 0.99);
    float hl = 0.6 + 0.4 * lit;
    float pulse = 0.75 + 0.25 * sin(uTime * 4.0);
    vec3 c = mix(col, uHiCol, min(1.0, hi * 1.5) * 0.9);
    float a = (0.06 + fr * 0.95 + grid * 0.28 + L * 0.6) * (0.62 + 0.38 * lit);
    a += hi * hl * 0.45 * pulse;
    c = mix(c, uHiCol, edge * 0.5); a += edge * 0.25;
    gl_FragColor = vec4(c * a, a);
  }`;

let GEO = null;
function loadBody(){
  if(!GEO) GEO = fetch(new URL('./vendor/body.bin', import.meta.url).href).then(r=>r.arrayBuffer()).then(buf=>{
    const dv = new DataView(buf), nv = dv.getUint32(0,true), nt = dv.getUint32(4,true);
    const pos = new Float32Array(buf.slice(8, 8+nv*12)), idx = new Uint16Array(buf.slice(8+nv*12, 8+nv*12+nt*6));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos,3)); g.setIndex(new THREE.BufferAttribute(idx,1)); g.computeVertexNormals();
    return g;
  });
  return GEO;
}

class Human3D {
  constructor(canvas, opt){
    this.cv = canvas; this.opt = Object.assign({spin:.5, charge:1, dist:4.3}, opt||{});
    this.r = new THREE.WebGLRenderer({canvas, alpha:true, antialias:true});
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio||1));
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(28, 1, 1.5, 9);
    this.cam.position.set(0, .95, this.opt.dist); this.cam.lookAt(0, .8, 0);
    this.yaw = 0; this.drag = 0; this.charge = this.opt.charge; this.t = 0; this.I = this.opt.muscles || {};
    this.root = new THREE.Group(); this.scene.add(this.root);
    const ringM = (c, o)=>new THREE.MeshBasicMaterial({color:c, transparent:true, opacity:o, blending:THREE.AdditiveBlending, side:THREE.DoubleSide, depthWrite:false});
    const r1 = new THREE.Mesh(new THREE.RingGeometry(.42,.44,96), ringM(0xFACC15,.55)); r1.rotation.x = -Math.PI/2; this.root.add(r1);
    const r2 = new THREE.Mesh(new THREE.RingGeometry(.2,.46,96), ringM(0x67e8f9,.06)); r2.rotation.x = -Math.PI/2; this.root.add(r2);
    this.mat = new THREE.ShaderMaterial({ vertexShader:VS, fragmentShader:FS, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
      uniforms:{ uTime:{value:0}, uBreath:{value:0}, uCharge:{value:1}, uPecs:{value:0}, uDelts:{value:0}, uTri:{value:0}, uCore:{value:0},
        uTop:{value:new THREE.Color('#67e8f9')}, uBot:{value:new THREE.Color('#a78bfa')}, uHiCol:{value:new THREE.Color('#FACC15')} } });
    this.ready = loadBody().then(g=>{
      const m = new THREE.Mesh(g, this.mat); m.renderOrder = 2;
      const occ = new THREE.Mesh(g, new THREE.ShaderMaterial({ colorWrite:false, depthWrite:true, uniforms:this.mat.uniforms,
        vertexShader:`uniform float uBreath; void main(){ vec3 p = position; float chest = smoothstep(1.05, 1.3, p.y) * (1.0 - smoothstep(1.42, 1.52, p.y)); p.xz *= 1.0 + uBreath * 0.018 * chest; p -= normal * 0.006; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
        fragmentShader:`void main(){ gl_FragColor = vec4(0.0); }` })); occ.renderOrder = 1;
      this.root.add(occ); this.root.add(m); this.body = m;
    }).catch(()=>{ this.failed = true; });
    this.setMuscles(this.I);
    let lx = null;
    canvas.addEventListener('pointerdown', e=>{ lx = e.clientX; try{ canvas.setPointerCapture(e.pointerId); }catch(_){} });
    canvas.addEventListener('pointermove', e=>{ if(lx!==null){ this.yaw += (e.clientX-lx)*.012; lx = e.clientX; this.drag = 1.5; } });
    const up = ()=>{ lx = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }
  setMuscles(I){ this.I = I || {}; const u = this.mat.uniforms; u.uPecs.value = this.I.pecs||0; u.uDelts.value = this.I.delts||0; u.uTri.value = this.I.triceps||0; u.uCore.value = this.I.core||0; }
  resize(){
    const r = this.cv.getBoundingClientRect(); if(!r.width || !r.height) return false;
    const w = Math.round(r.width), h = Math.round(r.height);
    if(w!==this.w || h!==this.h){ this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w/h; this.cam.updateProjectionMatrix(); }
    return true;
  }
  frame(dt){
    if(!this.resize()) return;
    this.t += dt;
    if(this.drag>0) this.drag -= dt; else this.yaw += dt * this.opt.spin;
    this.root.rotation.y = this.yaw;
    const u = this.mat.uniforms; u.uTime.value = this.t; u.uCharge.value = this.charge; u.uBreath.value = Math.sin(this.t * 1.6);
    this.r.render(this.scene, this.cam);
  }
  dispose(){ try{ this.r.dispose(); }catch(e){} }
}
window.Human3D = Human3D;
window.dispatchEvent(new Event('h3ready'));
