/* The home ground at six in the evening, as the owner described it (31 Dec 2026): good grass, tall nets on the boundary, the players'
   cars behind them, plain fields and a main road far off. No houses, no stadium. Sizes are in metres; the sun is ahead of the
   camera, so shadows fall towards you. Everything is drawn here: no images to download. engine.js calls draw(). */
import * as T from 'three';

/** null where 3D can't run, or only slowly without a graphics chip: the pictures are used instead. `font` paints the scorers' board. */
export function createGround(holder, font, signal) {
  const canvas = document.createElement('canvas'); canvas.id = 'view'; holder.replaceChildren(canvas);
  let gl; try { gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }); } catch { return null; }
  const phone = Math.min(innerWidth, innerHeight) < 700;
  let dpr = Math.min(devicePixelRatio || 1, phone ? 1.75 : 2);
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .5, 900), V = (x, y, z) => new T.Vector3(x, y, z), C = (c) => new T.Color(c);
  scene.fog = new T.Fog('#edd3ae', 90, 620);
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)], span = (a, b) => a + rnd() * (b - a);

  /* light */
  const sunDir = V(-.42, .30, -.86).normalize();
  const sun = new T.DirectionalLight('#ffdcae', 4.0), hemi = new T.HemisphereLight('#d3e0ee', '#7d8a55', 1.75);
  sun.position.copy(sunDir).multiplyScalar(170); sun.castShadow = true; sun.shadow.mapSize.set(phone ? 2048 : 4096, phone ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 80, bottom: -60, near: 10, far: 380 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12; sun.shadow.radius = 3;
  scene.add(sun, hemi);

  /* many small shapes become one mesh, so a phone draws them in one go */
  function merge(list) {
    const p = [], n = [], u = [], c = [];
    for (const [g0, col] of list) { const g = g0.index ? g0.toNonIndexed() : g0, k = C(col); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array);
      for (let i = 0; i < g.attributes.position.count; i++) c.push(k.r, k.g, k.b); }
    const g = new T.BufferGeometry(); [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]].forEach(([k, a, s]) => g.setAttribute(k, new T.Float32BufferAttribute(a, s))); return g;
  }
  const box = (w, h, d, x, y, z, ry = 0) => new T.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
  const cyl = (a, b, h, x, y, z, s = 10) => new T.CylinderGeometry(a, b, h, s).translate(x, y, z);
  const rod = (a, b, r = .04) => { const d = b.clone().sub(a), g = new T.CylinderGeometry(r, r, d.length(), 6); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(.5); return g.translate(m.x, m.y, m.z); };
  const add = (g, m, cast = true, get = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = get; scene.add(o); return o; };
  const plain = new T.MeshLambertMaterial({ vertexColors: true });

  /* sky */
  const S = { night: { value: 0 }, sun: { value: sunDir } };
  const sky = new T.Mesh(new T.SphereGeometry(700, 32, 20), new T.ShaderMaterial({ uniforms: S, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform float night; uniform vec3 sun;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 n=normalize(d); float y=max(n.y,0.); vec3 day=mix(vec3(.955,.80,.62),vec3(.80,.835,.84),smoothstep(0.,.22,y)); day=mix(day,vec3(.52,.67,.79),smoothstep(.16,.75,y));
        float s=max(dot(n,normalize(vec3(sun.x,.12,sun.z))),0.); day=mix(day,vec3(1.,.83,.62),pow(s,7.)*.65); day=mix(day,vec3(1.,.95,.84),pow(s,90.)*.9);
        vec2 q=n.xz/(y+.12); float c=vn(q*vec2(.9,3.2))*.55+vn(q*vec2(2.1,7.))*.3+vn(q*vec2(5.,15.))*.15; day=mix(day,vec3(1.,.93,.83),smoothstep(.52,.86,c)*smoothstep(.03,.2,y)*.6);
        vec3 nt=mix(vec3(.17,.17,.24),vec3(.028,.045,.10),smoothstep(0.,.45,y)); nt+=vec3(.30,.13,.06)*pow(s,4.)*exp(-y*9.);
        gl_FragColor=vec4(mix(day,nt,night),1.); }` })); scene.add(sky);

  /* the ground: mown grass, a rolled turf pitch and a white boundary, with plain fields all round */
  const gm = new T.MeshLambertMaterial({ color: '#fff' });
  gm.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wp; float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return vn(p)*.5+vn(p*2.03+9.)*.25+vn(p*4.1+3.)*.15+vn(p*8.3+5.)*.10; }
      float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,r=b-a; return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.)); }
      float chalk(float d,float w){ float a=max(fwidth(d),.01); return 1.-smoothstep(w-a*.5,w+a,abs(d)); }`)
      .replace('#include <color_fragment>', `vec2 p=wp.xz; float r=length(p), far=distance(cameraPosition,wp), fine=exp(-far*.012);
      float m=fb(p*.5+20.), k=vn(p*7.)*.6+vn(p*19.)*.4, lay=smoothstep(-.12-fwidth(p.x),.12+fwidth(p.x),sin(p.x*3.14159/5.));
      vec3 g=mix(vec3(.335,.505,.225),vec3(.395,.570,.265),lay); g=mix(g,vec3(.47,.58,.29),smoothstep(.55,.8,m)*.35); g*=.90+.20*mix(.5,k,.2+.8*fine);
      /* fields: long plots with a raised edge between them, each a slightly different crop */
      vec2 q=p+vec2((vn(p*.011)-.5)*26.,(vn(p*.013+7.)-.5)*20.), c=vec2(62.,38.); q.x+=step(1.,mod(floor(q.y/c.y),2.))*27.; vec2 id=floor(q/c), f=abs(fract(q/c)-.5)*c; float kind=h2(id+3.);
      vec3 crop=kind<.40?vec3(.40,.545,.24):kind<.68?vec3(.49,.585,.28):kind<.86?vec3(.62,.63,.33):vec3(.72,.66,.38); float row=sin((kind<.5?p.x:p.y)*4.2)*.5+.5; crop*=.90+.12*row*exp(-far*.02)+.08*fb(p*.35);
      float edge=min(c.x*.5-f.x,c.y*.5-f.y); crop=mix(vec3(.43,.47,.25),crop,smoothstep(.5,1.3,edge));
      g=mix(g,crop,smoothstep(43.,45.,r+(m-.5)*3.));
      vec2 b=abs(p); float turf=smoothstep(.12,-.12,max(b.x-1.5,b.y-10.4)+(k-.5)*.2); vec3 pi=vec3(.80,.72,.52)*(.94+.10*vn(p*vec2(6.,1.2))); pi=mix(pi,vec3(.72,.62,.44),smoothstep(1.3,.2,length((p-vec2(0.,sign(p.y)*8.))*vec2(1.,.6)))*.5); g=mix(g,pi,turf);
      g=mix(g,vec3(.97),chalk(r-34.,.16)*.95);
      float cr=max(chalk(b.y-8.6,.05)*step(b.x,1.32),max(chalk(b.y-7.4,.05)*step(b.x,1.8),chalk(b.x-1.32,.04)*step(7.4,b.y)*step(b.y,9.8))); g=mix(g,vec3(1.),cr);
      diffuseColor.rgb*=pow(g,vec3(2.2));`);
  };
  add(new T.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), gm, false);

  /* the main road, a few fields away: a low bank, traffic and street lamps */
  const bits = [], lamps = [], RZ = -205; bits.push([box(1200, 1.1, 11, 0, .55, RZ), '#6f7352'], [box(1200, .1, 8, 0, 1.15, RZ), '#77777a']);
  for (let x = -300; x < 300; x += 34) { bits.push([cyl(.1, .16, 8.5, x, 5.3, RZ - 5.2, 6), '#7d8285'], [box(.12, .12, 2.2, x, 9.5, RZ - 4.2), '#7d8285']); lamps.push([box(.7, .3, .9, x, 9.4, RZ - 3.2), '#fff']); }
  const car = (x, c) => { bits.push([box(4.1, .8, 1.7, x, 1.9, RZ + 2), c], [box(2.2, .7, 1.55, x - .2, 2.6, RZ + 2), '#2c3338']); lamps.push([box(.14, .28, 1.3, x + 2.1, 1.95, RZ + 2), '#fff']); };
  const lorry = (x, c) => { bits.push([box(6.4, 2.7, 2.4, x - 1.2, 3.2, RZ - 1.6), c], [box(1.9, 2.2, 2.3, x + 3.2, 2.9, RZ - 1.6), '#c96b2c']); lamps.push([box(.14, .3, 1.8, x + 4.2, 2.3, RZ - 1.6), '#fff']); };
  car(-118, '#e8e6e0'); car(-52, '#9c2f28'); car(-6, '#e8e6e0'); car(44, '#3b4b5c'); car(97, '#d8d6cf'); lorry(-84, '#8f6a3d'); lorry(22, '#3f6f5a'); lorry(128, '#8f6a3d');

  /* what a team brings: bikes, chairs, kit bags and a scorer's board */
  const bike = (x, z, ry, c) => { const q = (g, k) => bits.push([g.rotateY(ry).translate(x, 0, z), k]); for (const a of [-.62, .62]) q(new T.TorusGeometry(.27, .075, 6, 14).translate(a, .32, 0), '#1a1a1c');
    q(box(.62, .42, .34, -.42, .68, 0), c); q(box(.85, .13, .3, -.3, .95, 0), '#1c1b1c'); q(box(.55, .1, .34, .16, .38, 0), c); q(rod(V(.62, .32, 0), V(.42, 1.08, 0), .05), c); q(box(.16, .55, .4, .5, .72, 0), c); q(rod(V(.42, 1.1, -.32), V(.42, 1.1, .32), .025), '#222'); };
  for (let i = 0; i < 3; i++) bike(-25 + i * 1.5, -38 - i * .7, 1.9, pick(['#8f2a24', '#26282c', '#77797c']));
  const chair = (x, z, ry, c) => { const q = (g) => bits.push([g.rotateY(ry).translate(x, 0, z), c]); q(box(.5, .06, .5, 0, .45, 0)); q(box(.5, .5, .06, 0, .75, -.24)); for (const a of [-.22, .22]) for (const b of [-.22, .22]) q(box(.05, .45, .05, a, .22, b)); };
  for (let i = 0; i < 8; i++) chair(-39.5 + span(-.6, .6), -14 + i * 1.25, Math.PI / 2 + span(-.5, .5), pick(['#a5322b', '#a5322b', '#e8e4da', '#2c5a86']));
  for (let i = 0; i < 6; i++) bits.push([new T.CapsuleGeometry(.24, .75, 4, 8).rotateZ(Math.PI / 2).rotateY(span(0, 3)).translate(-39 + span(-.8, .8), .25, 0 + i * .8), pick(['#1f2a3a', '#7d2520', '#26282c', '#35523f'])]);
  // the players' cars, nose in, a few metres behind the net
  const side = (pts, w) => new T.ExtrudeGeometry(new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y))), { depth: w - .16, bevelEnabled: true, bevelThickness: .08, bevelSize: .07, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -(w - .16) / 2);
  const parked = (deg, c, suv, R = 45) => { const a = deg * Math.PI / 180, x = Math.sin(a) * R, z = -Math.cos(a) * R, ry = Math.atan2(-Math.cos(a), -Math.sin(a)) + span(-.05, .05), h = suv ? .22 : 0, q = (g, k) => bits.push([g.scale(1.42, 1.42, 1.42).rotateY(ry).translate(x, 0, z), k]);
    q(side([[-1.9, .36], [1.86, .36], [1.92, .66 + h * .6], [1.72, .84 + h], [.95, .95 + h], [-1.86, .98 + h], [-1.94, .7]], 1.7), c);
    q(side(suv ? [[-1.8, 1.16], [1, 1.16], [.42, 1.68], [-1.68, 1.70]] : [[-1.72, .94], [1.05, .94], [.34, 1.42], [-1.25, 1.44]], 1.46), '#27323a');
    q(side(suv ? [[-1.7, 1.69], [.4, 1.67], [.3, 1.76], [-1.6, 1.78]] : [[-1.28, 1.42], [.33, 1.40], [.2, 1.48], [-1.1, 1.50]], 1.42), c);
    for (const X of [-1.2, 1.2]) for (const Z of [-.76, .76]) { q(new T.CylinderGeometry(.33, .33, .22, 16).rotateX(Math.PI / 2).translate(X, .33, Z), '#17181a'); q(new T.CylinderGeometry(.19, .19, .24, 10).rotateX(Math.PI / 2).translate(X, .33, Z), '#a9adb0'); }
    for (const Z of [-.58, .58]) q(box(.1, .15, .36, 1.93, .72 + h * .7, Z), '#f4f1e4'); q(box(.08, .13, .6, 1.96, .52 + h * .5, 0), '#1d1f21'); q(box(.03, .11, .42, 2.0, .42, 0), '#f3f1e8');
    for (const Z of [-.82, .82]) q(box(.14, .13, .18, .72, 1.04 + h, Z * 1.08), c); };
  [[-8, '#eceae4', 0], [-3, '#b9bdbf', 1], [2.2, '#eceae4', 1], [7.4, '#8e2a22', 0], [12.6, '#eceae4', 0], [18, '#2d3237', 1], [23.2, '#a7acb0', 0], [32, '#eceae4', 1], [37.2, '#35506b', 0], [42.6, '#eceae4', 0], [48, '#6d6f70', 1], [-58, '#eceae4', 0], [-63.4, '#a7acb0', 1], [-69, '#8e2a22', 0]].forEach((p) => parked(...p));

  // tall nets on the boundary: poles, a cable along the top and mesh between them
  const NR = 35.6, NH = 13, P = 26, spot = (i) => { const a = (i + .5) / P * Math.PI * 2; return V(Math.sin(a) * NR, 0, -Math.cos(a) * NR); }, netFar = [], netNear = [], poleNear = [], poleFar = [];
  for (let i = 0; i < P; i++) { const a = spot(i), b = spot(i + 1), near = a.z > 14 && b.z > 14, to = near ? poleNear : poleFar; to.push([cyl(.09, .13, NH, a.x, NH / 2, a.z, 8), '#5c666a']);
    const n = 6, pos = [], uv = [], nor = [], idx = []; let l = null; const w = a.distanceTo(b);
    for (let k = 0; k <= n; k++) { const q = a.clone().lerp(b, k / n), y = NH - Math.sin(k / n * Math.PI) * .45, top = V(q.x, y, q.z); if (l) to.push([rod(l, top, .03), '#4d5659']); l = top; pos.push(q.x, .05, q.z, q.x, y, q.z); uv.push(k / n * w / 2, 0, k / n * w / 2, y / 2); nor.push(0, 1, 0, 0, 1, 0); if (k) { const o = k * 2; idx.push(o - 2, o, o - 1, o - 1, o, o + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); (near ? netNear : netFar).push([g, '#fff']); }
  const mesh = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 3.4; for (let i = 0; i <= 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); } const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; })();
  const netM = new T.MeshLambertMaterial({ map: mesh, color: '#24382f', transparent: true, opacity: .95, depthWrite: false, side: T.DoubleSide });
  add(merge(netFar), netM, false, false); add(merge(poleFar), plain, false); // no shadows from these: on the grass, a long shadow means money owed
  const front = [add(merge(netNear), netM, false, false), add(merge(poleNear), plain, false)]; // the stretch behind the camera's shoulder: seen only from above

  // stumps
  for (const z of [-8.9, 8.9]) for (const x of [-.13, 0, .13]) bits.push([cyl(.035, .035, 1, x, .5, z, 8), '#f3e2c0']);
  add(merge(bits), plain);
  const lampM = new T.MeshBasicMaterial({ color: '#8f9294', fog: false }); add(merge(lamps), lampM, false, false);
  // the scorer's board: painted tin
  { const c = document.createElement('canvas'); c.width = 512; c.height = 320; const x = c.getContext('2d'), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const draw = () => { x.fillStyle = '#1b2b24'; x.fillRect(0, 0, 512, 320); x.strokeStyle = '#d9d2bf'; x.lineWidth = 8; x.strokeRect(6, 6, 500, 308); x.fillStyle = '#efe9d8'; x.textAlign = 'left'; x.font = `600 52px ${font}`; x.fillText('Office XI', 30, 70); x.fillText('Home XI', 30, 210); x.textAlign = 'right'; x.font = `600 96px ${font}`; x.fillText('143/8', 484, 130); x.fillText('139', 484, 275); t.needsUpdate = true; };
    draw(); document.fonts?.load(`600 52px ${font}`).then(draw, () => {});
    add(new T.PlaneGeometry(5.6, 3.5).rotateY(.35).translate(-19, 3.1, -40.8), new T.MeshLambertMaterial({ map: t, side: T.DoubleSide, emissive: '#fff', emissiveMap: t, emissiveIntensity: .12 }));
    add(merge([[cyl(.08, .08, 4.8, -21.4, 2.4, -40.1), '#5f4a38'], [cyl(.08, .08, 4.8, -16.6, 2.4, -41.9), '#5f4a38']]), plain); }

  /* trees: clouds of small leaf cards */
  { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    for (let i = 0; i < 210; i++) { const a = span(0, 6.283), r = Math.sqrt(rnd()) * 100; x.save(); x.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); x.rotate(span(0, 6.283)); const v = Math.floor(span(150, 255)); x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(0, 0, span(9, 17), span(4, 7), 0, 0, 7); x.fill(); x.restore(); }
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; const cards = [], trunks = [];
    const tree = (x0, z0, h, R) => { const col = pick(['#7c8a48', '#8a934c', '#6f8046', '#949652']); trunks.push([cyl(.18, .34, h * .6, x0, h * .3, z0, 7), '#5a4636']); for (let i = 0; i < 4; i++) trunks.push([rod(V(x0, h * .45, z0), V(x0 + span(-.6, .6) * R, h * .8, z0 + span(-.6, .6) * R), .1), '#5a4636']);
      for (let i = 0; i < (phone ? 48 : 80); i++) { const d = V(span(-1, 1), span(-.75, 1), span(-1, 1)).normalize().multiplyScalar(Math.pow(rnd(), .4)), s = span(1.2, 2.0) * (phone ? 1.4 : 1) * R / 3.4, g = new T.PlaneGeometry(s, s).rotateX(span(0, 3.14)).rotateY(span(0, 3.14)); const N = g.attributes.normal; for (let j = 0; j < 4; j++) N.setXYZ(j, d.x * .8, Math.abs(d.y) * .6 + .5, d.z * .8);
        cards.push([g.translate(x0 + d.x * R, h * .82 + d.y * R * .72, z0 + d.z * R), '#' + C(col).multiplyScalar(span(.75, 1.35)).getHexString()]); } };
    // a couple beside the ground, then lines of them along the fields and the road
    tree(-52, -40, 9, 4.4); tree(-59, -33, 7.5, 3.6); tree(56, -20, 8.5, 4.2);
    for (let i = 0; i < (phone ? 26 : 40); i++) tree(-230 + i * (phone ? 18 : 11.6) + span(-5, 5), RZ - span(13, 40), span(8, 14), span(4, 7));
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; tree(s * span(82, 190), span(-165, -70), span(7, 11), span(3.4, 5.4)); }
    const leaf = new T.MeshLambertMaterial({ map: tx, alphaTest: .45, vertexColors: true, side: T.DoubleSide });
    leaf.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; // both sides of a leaf catch the light
    add(merge(cards), leaf, true, false); add(merge(trunks), plain); }

  /* the players, a little larger than life so they read on a phone. Four ways to stand; Arjun, the second, keeps wicket */
  const skin = ['#7a4f35', '#8c5d3f', '#6b432c', '#a06f4c'], NAVY = '#1f2d47';
  const limb = (a, b, r0, r1) => { const d = b.clone().sub(a), g = new T.CylinderGeometry(r1, r0, d.length(), 9, 1), m = a.clone().add(b).multiplyScalar(.5); return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(m.x, m.y, m.z); };
  const ball = (r, p, sx = 1, sy = 1, sz = 1) => new T.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(p.x, p.y, p.z);
  const body = (i) => { const a = [], sk = pick(skin), kit = pick(['#f3efe5', '#ece7da', '#f6f3ea']), keeper = i === 1, pose = keeper ? 3 : i % 4, put = (g, c) => a.push([g, c]);
    const crouch = pose === 3 ? .13 : 0, hip = .93 - crouch, lean = pose === 3 ? .16 : pose === 1 ? .05 : 0, top = (x, y, z = 0) => V(x, y - crouch, z + lean * (y - .9) * 1.9);
    for (const s of [-1, 1]) {
      const wide = pose === 3 ? .23 : pose === 0 ? .17 : .12, stride = pose === 1 ? s * .16 : 0, foot = V(s * wide, .09, stride), knee = V(s * (wide * .72 + .03), .5 - crouch * .35, stride * .4 + (crouch ? .15 : .03)), h = V(s * .095, hip, 0);
      put(limb(h, knee, .105, .078), kit); put(ball(.078, knee), kit); put(limb(knee, foot, .076, .066), kit);   // trousers, a little loose
      put(ball(.075, V(foot.x, .055, foot.z + .055), .82, .7, 1.75), '#f7f5ee'); put(box(.115, .03, .26, foot.x, .016, foot.z + .055), '#3a3d40');
      if (keeper) put(new T.CapsuleGeometry(.095, .36, 3, 9).scale(1, 1, .62).translate(foot.x, .36, foot.z + .085), '#fbfaf5');
      const sh = top(s * .195, 1.43), el = [top(s * .43, 1.2, -.05), top(s * .27, 1.17, -.08 * s), top(s * .3, 1.2, .07), top(s * .29, 1.2, .14)][pose], hand = [top(s * .2, 1.0, .09), top(s * .29, .93, .1 - .12 * s), top(-s * .1, 1.22, .22), top(s * .14, 1.0, .33)][pose];
      put(ball(.082, sh), kit); put(limb(sh, el, .078, .066), kit); put(ball(.05, el), sk); put(limb(el, hand, .049, .036), sk); put(ball(keeper ? .078 : .047, hand, 1, 1.2, .9), keeper ? '#c9562c' : sk);
    }
    // a shirt wider at the shoulders than the waist, and a collar
    const shirt = new T.LatheGeometry([[.158, .84], [.168, .92], [.152, 1.05], [.176, 1.26], [.188, 1.38], [.16, 1.46], [.07, 1.505]].map(([x, y]) => new T.Vector2(x, y)), 14), q = shirt.attributes.position;
    for (let k = 0; k < q.count; k++) { const y = q.getY(k), v = top(q.getX(k) * 1.14, y, q.getZ(k) * .70); q.setXYZ(k, v.x, v.y, v.z); } shirt.computeVertexNormals(); put(shirt, kit);
    const nk = top(0, 1.53), hd = top(0, 1.665, .012); put(cyl(.052, .062, .11, nk.x, nk.y, nk.z, 9), sk); put(new T.TorusGeometry(.068, .018, 5, 12).rotateX(Math.PI / 2).translate(nk.x, nk.y - .035, nk.z), NAVY);
    put(ball(.108, hd, .9, 1.16, 1), sk); put(ball(.111, V(hd.x, hd.y + .018, hd.z - .016), .93, 1.08, .97), '#1d1614'); put(ball(.02, V(hd.x, hd.y - .012, hd.z + .108)), sk);
    if (i % 5 === 3) { put(cyl(.215, .225, .018, hd.x, hd.y + .062, hd.z, 18), '#f3efe2'); put(cyl(.1, .122, .1, hd.x, hd.y + .115, hd.z, 14), '#f3efe2'); }   // a sun hat
    else { put(new T.SphereGeometry(.124, 14, 7, 0, 6.3, 0, 1.55).scale(.94, .92, 1.02).translate(hd.x, hd.y + .045, hd.z), NAVY); put(new T.CylinderGeometry(.095, .095, .014, 12, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.35).rotateX(.16).translate(hd.x, hd.y + .052, hd.z + .1), NAVY); }
    return merge(a); };
  const shade = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d'), t = new T.CanvasTexture(c); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineCap = 'round'; x.filter = 'blur(1.5px)'; const Y = (m) => 508 - m * 270, X = (m) => 64 + m * 112; // feet at the bottom, 1.85 m tall
    const l = (w, ...p) => { x.lineWidth = w; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(X(a), Y(b)) : x.moveTo(X(a), Y(b))); x.stroke(); };
    for (const s of [-1, 1]) { l(21, [s * .16, .03], [s * .09, .86]); l(14, [s * .2, 1.4], [s * .4, 1.12], [s * .19, .94]); } l(46, [0, .95], [0, 1.36]); l(18, [0, 1.3], [0, 1.66]); x.beginPath(); x.ellipse(X(0), Y(1.66), 16, 42, 0, 0, 7); x.fill();
    x.filter = 'none'; x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 508, 0, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = g; x.fillRect(0, 0, 128, 512); return t; })();
  const sg = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, .5), K = 1.55, dir = Math.atan2(-sunDir.x, -sunDir.z);
  const men = Array.from({ length: 16 }, (_, i) => { const g = new T.Group(), b = new T.Mesh(body(i), plain); b.scale.setScalar(K); b.rotation.y = i === 1 ? 0 : span(-.9, .9); b.receiveShadow = true; const s = new T.Mesh(sg, new T.MeshBasicMaterial({ map: shade, color: '#1a120c', transparent: true, depthWrite: false, opacity: .6, fog: false, polygonOffset: true, polygonOffsetFactor: -2 })); s.position.y = .03; s.rotation.y = dir; g.add(b, s); g.visible = false; g.s = s; g.b = b; scene.add(g); return g; });

  let W = 0, H = 0; const size = () => { W = canvas.clientWidth; H = canvas.clientHeight; gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; }; size();
  // Leaving the page gives the graphics memory back
  signal.addEventListener('abort', () => { scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); sun.shadow.map?.dispose(); gl.dispose(); gl.forceContextLoss(); });
  gl.shadowMap.needsUpdate = true;
  const mixC = (a, b, t) => C(a).lerp(C(b), t), v = V(0, 0, 0);
  let slow = 0, last = 0, stuck = 0;
  return {
    size, dims: () => [W, H],
    /** Nothing is moving, so nothing is drawn: don't count the pause as a slow phone. */
    rest() { last = 0; },
    /** s: { pos, to, fov, ox, oy, night, men: [{ x, z, on, len }] }. `len`: how long the player's shadow is (what they still owe). */
    draw(s, now) {
      // A phone that can't keep up gets fewer pixels, never a slideshow. Still under 10 pictures a second with the fewest: it says so (false), and the engine uses the pictures
      if (last && dpr <= .8) { stuck = Math.max(0, stuck + (now - last > 100 ? 1 : -1)); if (stuck > 15) return false; }
      if (last) { slow += now - last > 100 ? 5 : now - last > 28 ? 1 : -.5; slow = Math.max(0, slow); if (slow > 24 && dpr > .8) { dpr = Math.max(.8, dpr * .8); slow = 0; size(); } } last = now;
      cam.position.set(...s.pos); cam.fov = s.fov; cam.setViewOffset(W, H, s.ox * W, s.oy * H, W, H); cam.up.set(0, 1, 0); cam.lookAt(...s.to); cam.updateMatrixWorld(); sky.position.copy(cam.position);
      const n = s.night;
      S.night.value = n; sun.intensity = 4 - 1.5 * n; sun.color.copy(mixC('#ffdcae', '#a9c0ff', n)); hemi.intensity = 1.75 - .55 * n; hemi.color.copy(mixC('#d3e0ee', '#8ba3dd', n)); scene.fog.color.copy(mixC('#edd3ae', '#1d2233', n)); scene.fog.near = 90 + s.pos[1]; scene.fog.far = 620 + s.pos[1] * 1.5;
      lampM.color.copy(mixC('#8f9294', '#fffaf0', n));
      men.forEach((g, i) => { const m = s.men[i]; g.visible = !!m && m.on > .01; if (!g.visible) return; g.position.set(m.x, 0, m.z); g.b.scale.setScalar(K * m.on); const L = 9.2 * m.len; g.s.visible = L > .05; g.s.scale.set(2.4, 1, Math.max(L, .01)); g.s.material.opacity = (.62 - .12 * n) * m.on; });
      front.forEach((o) => o.visible = s.pos[1] > 30);
      gl.render(scene, cam); return true;
    },
    place(x, y, z) { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
  };
}
