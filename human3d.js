// P90D — personnage 3D holographique musclé (Three.js), modélisé de façon procédurale.
(function(){
  const T = window.THREE;
  if(!T){ window.Human3D = null; return; }

  const VS = `
    varying vec3 vW; varying vec3 vN; varying vec3 vV;
    void main(){
      vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vV = normalize(cameraPosition - w.xyz);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FS = `
    uniform float uTime, uCharge, uHi, uBase, uGrid, uFr;
    uniform vec3 uTop, uBot, uHiCol;
    varying vec3 vW; varying vec3 vN; varying vec3 vV;
    void main(){
      vec3 N = normalize(vN);
      float fr = pow(1.0 - abs(dot(N, normalize(vV))), 2.2);
      float h = clamp(vW.y / 1.85, 0.0, 1.0);
      vec3 col = mix(uBot, uTop, h);
      // grille : lignes horizontales + méridiens
      float gy = abs(fract(vW.y * 38.0) - 0.5);
      float ga = abs(fract((atan(vW.z, vW.x) / 6.2832) * 90.0) - 0.5);
      float grid = (1.0 - smoothstep(0.0, 0.06, gy)) * 0.6 + (1.0 - smoothstep(0.0, 0.05, ga)) * 0.35;
      // charge : lumineux sous le niveau, éteint au-dessus, avec un front brillant
      float lit = smoothstep(uCharge + 0.015, uCharge - 0.015, h);
      float front = (1.0 - smoothstep(0.0, 0.01, abs(h - uCharge))) * step(0.01, uCharge) * step(uCharge, 0.99);
      float pulse = 0.75 + 0.25 * sin(uTime * 4.0);
      vec3 c = mix(col, uHiCol, min(1.0, uHi * 1.4) * (0.6 + 0.4 * lit));
      float a = (uBase + fr * uFr + grid * uGrid) * (0.42 + 0.58 * lit);
      a += uHi * lit * 0.6 * pulse;
      c += front * vec3(0.5, 0.8, 0.8);
      a += front * 0.45;
      gl_FragColor = vec4(c * a, a);
    }`;

  const OCC = new T.MeshBasicMaterial({colorWrite:false, depthWrite:true});
  function mat(hi, muscle){
    return new T.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { uTime:{value:0}, uCharge:{value:1}, uHi:{value:hi||0}, uBase:{value:muscle?.07:.09}, uGrid:{value:muscle?.3:.45}, uFr:{value:muscle?.7:.95},
        uTop:{value:new T.Color('#67e8f9')}, uBot:{value:new T.Color('#a78bfa')}, uHiCol:{value:new T.Color('#FACC15')} }
    });
  }
  const V = (x,y,z)=>new T.Vector3(x,y,z);

  // segment « tour » entre deux points avec un profil de rayon [t, r]
  function limb(a, b, prof, sx, sz){
    const pts = prof.map(([t,r])=>new T.Vector2(r, t));
    const g = new T.LatheGeometry(pts, 28);
    const m = new T.Mesh(g);
    const dir = new T.Vector3().subVectors(b,a), len = dir.length();
    m.scale.set(sx||1, len, sz||1);
    m.quaternion.setFromUnitVectors(V(0,1,0), dir.normalize());
    m.position.copy(a);
    return m;
  }
  function blob(p, s, rot){
    const m = new T.Mesh(new T.SphereGeometry(1, 28, 20));
    m.position.copy(p); m.scale.set(s[0], s[1], s[2]);
    if(rot) m.rotation.set(rot[0]||0, rot[1]||0, rot[2]||0);
    return m;
  }
  function rbox(p, s){
    const g = new T.CapsuleGeometry(.5, .2, 6, 12); const m = new T.Mesh(g);
    m.position.copy(p); m.scale.set(s[0], s[1], s[2]); return m;
  }

  function build(I){
    const root = new T.Group(), parts = [];
    const add = (m, g)=>{
      const hi = g && I[g] ? I[g] : 0; m.material = mat(hi, !!g); m.userData.g = g; m.renderOrder = 2; root.add(m); parts.push(m);
      // occulteur invisible : cache l'intérieur et l'arrière du corps → volume plein
      const o = new T.Mesh(m.geometry, OCC); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale).multiplyScalar(.965); o.renderOrder = 1; root.add(o);
      return m; };
    // ---- tronc ----
    add(limb(V(0,.9,0), V(0,1.5,0), [[0,.15],[.1,.155],[.25,.135],[.45,.14],[.62,.165],[.8,.185],[.92,.17],[1,.12]], 1.25, .72));
    add(limb(V(0,1.5,0), V(0,1.62,0), [[0,.06],[.5,.055],[1,.05]]));                          // cou
    add(blob(V(0,.93,0), [.175,.11,.115]));                                                       // bassin
    add(blob(V(0,1.755,.005), [.093,.118,.105]));                                                 // tête
    add(blob(V(0,1.66,.035), [.05,.035,.04]));                                                    // menton
    add(blob(V(0,1.5,-.07), [.13,.06,.05], [0.5,0,0]), 'traps');                                  // trapèzes (dos)
    // abdos (4 rangées x 2)
    for(let r=0;r<4;r++) for(const s of [-1,1]) add(rbox(V(s*.04, 1.27 - r*.072, .1 - r*.004), [.066,.052,.04]), 'core');
    for(const s of [-1,1]){
      const X = s;
      // pectoraux
      add(blob(V(X*.082,1.37,.085), [.1,.075,.06], [0,0,X*-.15]), 'pecs');
      // obliques / dentelés
      add(blob(V(X*.15,1.2,.05), [.045,.11,.06]), 'core');
      // grands dorsaux
      add(blob(V(X*.12,1.3,-.07), [.08,.16,.05], [0,0,X*.25]), 'lats');
      // bas du dos
      add(blob(V(X*.04,1.08,-.1), [.035,.1,.035]), 'core');
      // fessiers
      add(blob(V(X*.08,.9,-.08), [.1,.1,.08]), 'glutes');
      // ---- bras ----
      const sh = V(X*.25,1.47,0), el = V(X*.3,1.18,-.02), wr = V(X*.32,.92,.02);
      add(blob(V(X*.25,1.445,0), [.078,.085,.08]), 'delts');                                   // deltoïde
      add(limb(sh, el, [[0,.06],[.3,.062],[.7,.052],[1,.042]]));                                  // bras
      add(blob(new T.Vector3().lerpVectors(sh,el,.5).add(V(0,0,.035)), [.04,.085,.04]), 'biceps');
      add(blob(new T.Vector3().lerpVectors(sh,el,.45).add(V(X*.01,0,-.04)), [.045,.1,.042]), 'triceps');
      add(limb(el, wr, [[0,.044],[.25,.048],[.7,.035],[1,.028]]), 'fore');                        // avant-bras
      add(blob(V(X*.325,.86,.02), [.028,.065,.045]));                                              // main
      add(blob(el, [.046,.046,.046])); add(blob(wr, [.03,.03,.032]));                              // coude, poignet
      // ---- jambes ----
      const hp = V(X*.1,.92,0), kn = V(X*.11,.5,.01), an = V(X*.11,.08,-.01);
      add(limb(hp, kn, [[0,.095],[.25,.095],[.7,.07],[1,.055]]));                                 // cuisse
      add(blob(new T.Vector3().lerpVectors(hp,kn,.45).add(V(X*.02,0,.045)), [.06,.16,.05]), 'quads');
      add(blob(V(X*.085,.56,.045), [.035,.05,.03]), 'quads');                                     // vaste interne
      add(blob(new T.Vector3().lerpVectors(hp,kn,.5).add(V(0,0,-.05)), [.055,.14,.045]), 'hams');
      add(blob(V(X*.11,.5,.045), [.035,.035,.025]));                                               // rotule
      add(blob(kn, [.058,.06,.058])); add(blob(an, [.032,.035,.034]));                             // genou, cheville
      add(limb(kn, an, [[0,.055],[.2,.062],[.5,.048],[.85,.03],[1,.028]]));                       // jambe
      add(blob(V(X*.11,.37,-.04), [.045,.1,.04]), 'calves');                                       // mollet
      add(blob(V(X*.11,.035,.05), [.045,.03,.1]));                                                 // pied
    }
    // plateforme
    const ring = new T.Mesh(new T.RingGeometry(.42, .44, 96), new T.MeshBasicMaterial({color:0xFACC15, transparent:true, opacity:.55, blending:T.AdditiveBlending, side:T.DoubleSide, depthWrite:false}));
    ring.rotation.x = -Math.PI/2; root.add(ring);
    const ring2 = new T.Mesh(new T.RingGeometry(.2, .46, 96), new T.MeshBasicMaterial({color:0x67e8f9, transparent:true, opacity:.06, blending:T.AdditiveBlending, side:T.DoubleSide, depthWrite:false}));
    ring2.rotation.x = -Math.PI/2; root.add(ring2);
    return {root, parts};
  }

  class Human3D {
    constructor(canvas, opt){
      this.cv = canvas; this.opt = Object.assign({spin:.5, charge:1}, opt||{});
      this.r = new T.WebGLRenderer({canvas, alpha:true, antialias:true});
      this.r.setPixelRatio(Math.min(2, window.devicePixelRatio||1));
      this.scene = new T.Scene();
      this.cam = new T.PerspectiveCamera(28, 1, .1, 50);
      this.cam.position.set(0, 1.0, this.opt.dist || 4.3); this.cam.lookAt(0, .88, 0);
      this.I = {}; this.model = null; this.yaw = 0; this.drag = 0; this.charge = this.opt.charge; this.t = 0;
      this.setMuscles(this.opt.muscles || {});
      let lx = null;
      canvas.addEventListener('pointerdown', e=>{ lx = e.clientX; try{ canvas.setPointerCapture(e.pointerId); }catch(_){} });
      canvas.addEventListener('pointermove', e=>{ if(lx!==null){ this.yaw += (e.clientX-lx)*.012; lx = e.clientX; this.drag = 1.5; } });
      const up = ()=>{ lx = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    }
    setMuscles(I){
      const key = JSON.stringify(I); if(key===this.key) return; this.key = key; this.I = I;
      if(this.model){ this.scene.remove(this.model.root); this.model.parts.forEach(p=>{ p.geometry.dispose(); p.material.dispose(); }); }
      this.model = build(I); this.scene.add(this.model.root);
    }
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
      this.model.root.rotation.y = this.yaw;
      for(const p of this.model.parts){ const u = p.material.uniforms; if(!u) continue; u.uTime.value = this.t; u.uCharge.value = this.charge; }
      this.r.render(this.scene, this.cam);
    }
  }
  window.Human3D = Human3D;
})();
