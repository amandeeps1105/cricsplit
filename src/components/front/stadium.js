/* The live 3D ground. draw({day..night, lights, camera}) is called by engine.js every frame.
   Sizes are in metres. The picture is worked out by small shaders, so there are no images to download. */
import * as T from 'three';

/** null where 3D can't run, or only slowly without a graphics chip: the pictures are used instead. */
export function createStadium(holder, font, signal) {
  const canvas = document.createElement('canvas'); canvas.id = 'view'; holder.replaceChildren(canvas);
  let gl;
  try { gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }); } catch { return null; }
  gl.outputColorSpace = T.LinearSRGBColorSpace;
  const phone = Math.min(innerWidth, innerHeight) < 700;
  let dpr = Math.min(devicePixelRatio || 1, phone ? 1.75 : 2);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 0.08, 2400);
  const N = 10;
  const U = {
    night: { value: 0 }, flood: { value: 0 }, time: { value: 0 }, sun: { value: new T.Vector3(0.5, 0.6, 0.4) },
    warm: { value: 0 }, moon: { value: 0 }, focus: { value: 0 }, eye: { value: new T.Vector3() }
  };
  const COMMON = `
    uniform float night, flood, time, warm, focus, moon; uniform vec3 sun, eye;
    float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    vec3 horizon(){ vec3 d=mix(vec3(.86,.905,.925),vec3(.98,.77,.62),warm); return mix(d,vec3(.075,.105,.155),night); }
    vec3 haze(vec3 c, vec3 w){ float d=length(w.xz-eye.xz); c=mix(c,horizon(),(1.-exp(-max(d-60.,0.)*.0021))*.88); /* seen from above, everything outside the rope goes dark */ return c*mix(vec3(1.),vec3(.09,.135,.14),focus*smoothstep(66.5,82.,length(w.xz))); }
    /* does the roof's rim stand between this point and the sun? (a cylinder of radius 101, 41 high) */
    float sunlit(vec3 w){ vec2 s=normalize(sun.xz); float b=dot(w.xz,s), c=dot(w.xz,w.xz)-101.*101.; float t=-b+sqrt(max(b*b-c,0.));
      float y=w.y+t*sun.y/length(sun.xz); return smoothstep(40.,42.5,y); }
    vec3 light(vec3 col, vec3 n, float lit){
      vec3 sunc=mix(vec3(1.,.97,.9),vec3(1.,.62,.36),warm)*(1.-night);
      vec3 amb=mix(mix(vec3(.60,.635,.68),vec3(.64,.58,.64),warm),vec3(.10,.13,.19),night);
      vec3 fl=vec3(.95,1.,1.08)*flood*(.68+.32*max(n.y,0.));
      amb+=moon*night*vec3(.35,.44,.59)*(.55+.45*max(dot(n,normalize(vec3(.30,.50,-.81))),0.)); /* a night match before its lights are on */
      return col*(amb+sunc*.62*max(dot(n,normalize(sun)),0.)*lit+fl*night); }`;
  const VS = `varying vec3 w; varying vec3 nn; varying vec2 vuv;
    void main(){ vuv=uv; vec4 p=vec4(position,1.); vec3 n=normal;
    #ifdef USE_INSTANCING
      p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
    #endif
      p=modelMatrix*p; w=p.xyz; nn=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*p; }`;
  const mat = (fs, extra = {}, opt = {}) => new T.ShaderMaterial({ uniforms: { ...U, ...extra }, vertexShader: opt.vs || VS,
    fragmentShader: `varying vec3 w; varying vec3 nn; varying vec2 vuv; ${COMMON} ${fs}`, side: opt.side ?? T.FrontSide, transparent: !!opt.tr, depthWrite: opt.dw ?? true, blending: opt.bl ?? T.NormalBlending });
  const add = (g, m) => { const o = new T.Mesh(g, m); scene.add(o); return o; };

  // Sky: day, dusk and night in one, with clouds, stars and a moon
  const sky = add(new T.SphereGeometry(1500, 32, 20), mat(`
    void main(){ vec3 d=normalize(w-eye); float y=max(d.y,0.);
      vec3 day=mix(horizon(),mix(vec3(.50,.685,.85),vec3(.36,.45,.66),warm),pow(smoothstep(0.,mix(.52,.46,warm),y),mix(.72,.55,warm)));
      vec3 nite=mix(vec3(.085,.12,.18),vec3(.016,.024,.042),smoothstep(0.,.42,y));
      vec3 c=mix(day,nite,night);
      vec2 q=d.xz/(y+.16)*1.35+vec2(time*.006,0.);
      float n=vn(q)*.5+vn(q*2.1+7.)*.27+vn(q*4.3+3.)*.15+vn(q*9.1)*.08;
      float cl=smoothstep(.50,.80,n)*smoothstep(.02,.2,y);
      c=mix(c,mix(mix(vec3(.97,.98,.985),vec3(1.,.80,.70),warm),vec3(.11,.145,.205),night),cl*mix(.8,.5,night));
      vec2 sp=vec2(atan(d.x,-d.z)*90.,d.y*130.); vec2 id=floor(sp), f=fract(sp)-.5; float r=h21(id);
      c+=step(.982,r)*smoothstep(.13,.0,length(f+(vec2(h21(id+3.),h21(id+9.))-.5)*.6))*night*(1.-cl)*smoothstep(.05,.3,y)*(.55+.45*sin(time*1.4+r*400.));
      float m=distance(d,normalize(vec3(.30,.50,-.81))); float disc=smoothstep(.0235,.0222,m);
      c=mix(c,vec3(.93,.92,.88)*(.78+.22*vn(d.xy*95.)),disc*night); c+=night*vec3(.10,.12,.16)*exp(-m*16.);
      gl_FragColor=vec4(c,1.); }`, {}, { side: T.BackSide, dw: false }));

  // The field: mowing stripes, rope, circle, pitch and creases, all in one flat plane
  add(new T.CircleGeometry(76, 72).rotateX(-Math.PI / 2), mat(`
    float line(float d,float h){ float a=fwidth(d); return 1.-smoothstep(h-a,h+a,abs(d)); }
    void main(){ vec2 p=w.xz; float r=length(p), near=exp(-distance(w,eye)*.05);
      float a=fwidth(p.x)/7.; float s=smoothstep(-a-.03,a+.03,sin(p.x*3.14159/6.6));
      vec3 g=mix(vec3(.225,.355,.255),vec3(.285,.435,.305),s);
      g*=.93+.14*vn(p*.35); g*=1.+near*(vn(p*18.)-.5)*.55;
      float ang=atan(p.y,p.x); g=mix(g,vec3(.92),line(r-28.,.13+fwidth(r)*.35)*step(.45,fract(ang*13.))*.75);
      vec2 b=abs(p); float pe=smoothstep(.06,-.06,max(b.x-1.6,b.y-11.7)+(vn(p*3.)-.5)*.12);
      vec3 pi=vec3(.80,.755,.67)*(.93+.10*vn(p*vec2(9.,1.6))+near*.08*(vn(p*40.)-.5));
      float wk=1.4; float fw=fwidth(b.y);
      pi=mix(pi,vec3(1.),max(line(b.y-10.06,.03+fw*.3)*step(b.x,1.32),line(b.y-8.84,.03+fw*.3)));
      pi=mix(pi,vec3(1.),line(b.x-1.32,.03+fwidth(b.x)*.3)*step(8.84,b.y)*step(b.y,11.3));
      g=mix(g,pi,pe);
      float ro=line(r-66.,.3); g=mix(g,vec3(1.02),ro); g=mix(g,vec3(.34,.40,.40),smoothstep(70.,70.4,r));
      /* the wicket's own long shadow */
      vec2 sd=-normalize(sun.xz); vec2 k=p-vec2(0.,10.06); float al=dot(k,sd), ac=abs(abs(dot(k,vec2(-sd.y,sd.x)))-.0)-.12;
      float sh=smoothstep(.02,-.02,ac)*step(0.,al)*smoothstep(1.7,.4,al)*.35*(1.-night);
      vec3 c=light(g*(1.-sh),vec3(0.,1.,0.),sunlit(w)); c*=1.-.28*smoothstep(56.,76.,r);
      gl_FragColor=vec4(haze(c,w),1.); }`)).position.y = 0;
  add(new T.CircleGeometry(1500, 48).rotateX(-Math.PI / 2), mat(`
    void main(){ vec2 p=w.xz; float s=smoothstep(-.1,.1,sin(p.x*.35)); vec3 g=mix(vec3(.33,.42,.35),vec3(.37,.465,.385),s)*(.9+.2*vn(p*.02));
      gl_FragColor=vec4(haze(light(g,vec3(0,1,0),1.)*mix(1.,.5,night),w),1.); }`)).position.y = -0.6;

  // The bowl
  const lathe = (pts, fs, extra) => add(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), 160), mat(fs, extra, { side: T.DoubleSide }));
  const crowd = `
    uniform float rows; void main(){ float ang=atan(w.z,w.x), r=length(w.xz); vec2 g=vec2(ang*r/.62,w.y/rows); vec2 q=vec2(ang*560.,floor(g.y)+.5);
      vec2 id=vec2(floor(ang*150.),floor(g.y)); vec2 f=fract(vec2(ang*150.,g.y)); float k=h21(id);
      float fw=max(fwidth(g.y),fwidth(w.y)/rows); float sharp=1.-smoothstep(.22,.75,fw);
      float body=smoothstep(.5,.36,length((f-vec2(.5,.42))*vec2(1.,.9)))*step(.14,k);
      vec3 shirt=k<.34?vec3(.74,.76,.78):k<.60?vec3(.47,.51,.57):k<.76?vec3(.27,.36,.50):k<.86?vec3(.62,.50,.46):vec3(.20,.24,.30);
      vec3 seat=vec3(.27,.31,.37); vec3 c=mix(seat,shirt,body);
      vec3 far=vec3(.46,.49,.53)*(.80+.40*h21(floor(vec2(ang*150.,g.y)/max(1.,floor(fw*1.6)))));
      c=mix(far,c,sharp);
      float ai=abs(fract(ang*20./6.28318)-.5); c=mix(c,vec3(.55,.58,.62),smoothstep(.022,.014,.5-ai)*.9);
      vec3 n=normalize(vec3(-w.x*.5,r,-w.z*.5)); vec3 o=light(c,n,sunlit(w+vec3(0.,.3,0.)))*mix(1.,.66,night);
      float tw=step(.985,h21(id+31.))*step(.35,sin(time*.8+k*90.)); o+=tw*night*vec3(.75,.8,.9)*smoothstep(.45,.1,length(f-.5));
      gl_FragColor=vec4(haze(o,w),1.); }`;
  lathe([[75, 1.6], [92, 12]], crowd, { rows: { value: .62 } });
  lathe([[89, 16], [112, 34]], crowd, { rows: { value: .68 } });
  const solid = (c, glow = 0) => `void main(){ vec3 n=normalize(nn); if(dot(n,eye-w)<0.) n=-n; vec3 c=light(vec3(${c}),n,sunlit(w+vec3(0.,.4,0.))); c+=night*flood*vec3(.75,.82,.95)*${glow.toFixed(2)}; gl_FragColor=vec4(haze(c,w),1.); }`;
  lathe([[75, 0], [75, 1.6]], solid('.90,.92,.94', .1));
  lathe([[92, 12], [92.2, 16], [89, 16]], solid('.20,.24,.30'));
  lathe([[88.8, 14.9], [88.8, 16.6]], solid('.93,.95,.97', .25));
  lathe([[112, 34], [113, 40]], solid('.16,.19,.24'));
  lathe([[100, 41.4], [99.6, 40.6], [100, 40], [122, 38.4], [124, 39.6], [122, 42.2], [100, 41.4]], `void main(){ vec3 n=normalize(nn); if(dot(n,eye-w)<0.) n=-n; float r=length(w.xz);
    vec3 c=light(vec3(.735,.755,.775),n,1.); float ang=atan(w.z,w.x); c*=1.-.10*smoothstep(.47,.5,abs(fract(ang*60./6.28318)-.5));
    c+=night*flood*vec3(.80,.88,1.)*smoothstep(108.,99.6,r)*.75; gl_FragColor=vec4(haze(c,w),1.); }`);
  lathe([[124, 39.6], [126, 30], [122, -0.6]], `void main(){ vec3 n=normalize(nn); if(dot(n,eye-w)<0.) n=-n; float ang=atan(w.z,w.x); float f=abs(fract(ang*90./6.28318)-.5);
    vec3 c=mix(vec3(.66,.70,.75),vec3(.42,.47,.54),smoothstep(.30,.33,f)*smoothstep(31.,30.,w.y)*smoothstep(3.,4.,w.y)); gl_FragColor=vec4(haze(light(c,n,1.),w),1.); }`);

  // Floodlight towers: each one has its own switch
  const on = Array.from({ length: N }, () => ({ value: 0 })), glows = [];
  const gt = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(235,243,255,1)'); g.addColorStop(.18, 'rgba(200,220,255,.42)'); g.addColorStop(.5, 'rgba(150,185,245,.09)'); g.addColorStop(1, 'rgba(120,160,240,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
  const pole = new T.CylinderGeometry(.55, .95, 30, 10), head = new T.BoxGeometry(15, 8.6, 1.1), pm = mat(solid('.52,.57,.63'));
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i + .5) * 2 * Math.PI / N, x = Math.cos(a) * 111, z = Math.sin(a) * 111;
    add(pole, pm).position.set(x, 55, z);
    const h = add(head, mat(`uniform float on; void main(){ vec3 n=normalize(nn); vec3 c=light(vec3(.40,.45,.51),n,1.);
      if(vuv.x>0.&&dot(n,normalize(vec3(-w.x,-20.,-w.z)))>.6){ vec2 g=vuv*vec2(8.,5.), f=fract(g)-.5; float aa=fwidth(g.x); float l=mix(smoothstep(.43,.36,length(f)),.55,smoothstep(.2,.6,aa));
        c=mix(c,mix(vec3(.80,.85,.90),vec3(1.),.0),l); c+=on*vec3(1.5)*mix(.55,1.,l); } gl_FragColor=vec4(haze(c,w),1.); }`, { on: on[i] }));
    h.position.set(x, 72, z); h.lookAt(0, 12, 0);
    const s = new T.Sprite(new T.SpriteMaterial({ map: gt, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    s.position.set(x * .975, 71.6, z * .975); s.scale.set(66, 66, 1); scene.add(s); glows.push(s);
  }

  // The wicket, both ends
  // CricSplit printed up each stump, twice: under the bails, and lower down where the phone stands
  const print = { value: null };
  { const c = document.createElement('canvas'); c.width = 384; c.height = 2048; const x = c.getContext('2d'), tx = new T.CanvasTexture(c); tx.anisotropy = gl.capabilities.getMaxAnisotropy(); print.value = tx;
    const draw = () => { x.fillStyle = '#000'; x.fillRect(0, 0, 384, 2048); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; const em = 124; // the texture is .132 m round and .715 m tall
      for (const at of [.27, .80]) { x.save(); x.translate(192, 2048 * at); x.scale(1, (2048 / .715) / (384 / .132)); x.rotate(-Math.PI / 2); x.font = `700 ${em}px ${font}`; x.fillText('CricSplit', 34, 4);
        x.translate(-em * 2.35 + 34, 0); x.rotate(-Math.PI / 4); for (const d of [0, 1]) { x.rotate(d * Math.PI); x.beginPath(); x.arc(0, -4, 42, Math.PI, 0); x.fill(); } x.restore(); }
      tx.needsUpdate = true; };
    draw(); document.fonts?.load(`700 100px ${font}`).then(draw, () => {}); }
  const wood = mat(`uniform sampler2D print; void main(){ vec3 n=normalize(nn); vec3 c=vec3(.95,.79,.58)*(.92+.12*vn(vec2(w.x*220.,w.y*7.)));
    if(abs(n.y)<.5&&w.y<.716) c=mix(c,vec3(.045,.06,.08),texture2D(print,vuv).r*.94); c=light(c,n,1.); c+=pow(max(dot(reflect(-normalize(sun),n),normalize(eye-w)),0.),22.)*.22*(1.-night); gl_FragColor=vec4(haze(c,w),1.); }`, { print });
  const st = new T.CylinderGeometry(.021, .021, .715, 28).rotateY(Math.PI), bl = new T.CylinderGeometry(.0145, .0145, .112, 14).rotateZ(Math.PI / 2), bk = new T.CylinderGeometry(.0215, .0215, .054, 14).rotateZ(Math.PI / 2);
  for (const z of [-10.06, 10.06]) {
    for (const x of [-.09, 0, .09]) add(st, wood).position.set(x, .357, z);
    if (z < 0) for (const x of [-.046, .046]) { add(bl, wood).position.set(x, .731, z); add(bk, wood).position.set(x, .731, z); }
  }

  // The near bails glow when a payment is approved, and fly when the last one is
  const zing = { value: 0 }, lit = mat(`uniform float zing; void main(){ vec3 n=normalize(nn); vec3 c=light(vec3(1.,.90,.72),n,1.); c=mix(c,vec3(.55,1.,.74)*1.15,zing); gl_FragColor=vec4(c,1.); }`, { zing });
  const bails = [-.046, .046].map((x) => { const g = new T.Group(); for (const q of [bl, bk]) g.add(new T.Mesh(q, lit)); g.position.set(x, .731, 10.06); scene.add(g);
    const s = new T.Sprite(new T.SpriteMaterial({ color: 0x55ffa5, map: gt, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.set(.8, .8, 1); g.add(s); g.s = s; return g; });

  // Grass blades, only where the camera comes down
  const G = phone ? 7000 : 16000, blade = new T.BufferGeometry();
  blade.setAttribute('position', new T.BufferAttribute(new Float32Array([-.004, 0, 0, .004, 0, 0, .0026, .5, .06, -.0026, .5, .06, 0, 1, .22]), 3));
  blade.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  blade.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, .5, 0, .5, .5, 1]), 2)); blade.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
  const grass = new T.InstancedMesh(blade, mat(`void main(){ vec3 c=mix(vec3(.17,.29,.20),vec3(.43,.59,.37),vuv.y)*(.82+.36*h21(floor(w.xz*90.))); gl_FragColor=vec4(haze(light(c,vec3(0.,1.,0.),sunlit(vec3(w.x,0.,w.z))),w),1.); }`, {}, { side: T.DoubleSide }), G);
  { const o = new T.Object3D(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < G; i++) { const d = Math.pow(rnd(), 1.5) * 9; o.position.set(-1.68 - rnd() * 6.5, 0, 14.6 - d); o.rotation.set((rnd() - .5) * .5, rnd() * 6.28, 0); const s = .035 + rnd() * .04; o.scale.set(s * 22, s, s); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); } }
  grass.frustumCulled = false; scene.add(grass);

  let W = 0, H = 0;
  const size = () => { W = canvas.clientWidth; H = canvas.clientHeight; gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; };
  size(); addEventListener('resize', () => { if (canvas.clientWidth !== W || Math.abs(canvas.clientHeight - H) > 120) size(); }, { signal });
  // Leaving the page gives the graphics memory back
  signal.addEventListener('abort', () => { scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); gt.dispose(); print.value.dispose(); gl.dispose(); gl.forceContextLoss(); });
  const v = new T.Vector3(), clamp = (x) => Math.min(1, Math.max(0, x));
  let slow = 0, last = 0, stuck = 0;
  return {
    aspect: () => W / H, size: () => [W, H],
    draw(s, now) {
      // A phone that can't keep up gets fewer pixels, never a slideshow. Still under 10 pictures a second with the fewest: it says so (false), and the engine uses the pictures
      if (last && dpr <= .8) { stuck = Math.max(0, stuck + (now - last > 100 ? 1 : -1)); if (stuck > 15) return false; }
      if (last) { slow += now - last > 100 ? 5 : now - last > 28 ? 1 : -.5; slow = Math.max(0, slow); if (slow > 24 && dpr > .8) { dpr = Math.max(.8, dpr * .8); slow = 0; size(); } } last = now;
      cam.position.set(...s.pos); cam.fov = s.fov; cam.setViewOffset(W, H, s.ox * W, s.oy * H, W, H); cam.lookAt(...s.to); cam.updateMatrixWorld();
      U.eye.value.copy(cam.position); U.time.value = now / 1000; U.night.value = s.night; U.warm.value = s.warm; U.focus.value = s.focus; U.moon.value = s.moon;
      const e = s.sun; U.sun.value.set(.80 * Math.cos(e), Math.sin(e), .60 * Math.cos(e));
      zing.value = s.zing; const p = Math.min(s.pop, 1.6);
      bails.forEach((b, i) => { const d = i ? 1 : -1; b.s.material.opacity = Math.max(s.zing, p > 0 && p < 1.6 ? .8 : 0); b.visible = !(s.pop > 1.6);
        b.position.set(d * .046 + d * p * .34, .731 + p * 1.5 - p * p * 1.55, 10.06 - p * .25); b.rotation.set(p * 9, 0, d * p * 7); if (p > 0) zing.value = 1; });
      let sum = 0; for (let i = 0; i < N; i++) { const l = clamp(s.lights[i]); on[i].value = l; sum += l; glows[i].material.opacity = l * (.35 + .65 * s.night); }
      U.flood.value = sum / N; sky.position.copy(cam.position); grass.visible = cam.position.y < 12;
      gl.render(scene, cam); return true;
    },
    place(x, z, y = 0) { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
  };
}
