(() => {
/* ---------- Save profiles: "Zeke's game", "Matt's game"... each one keeps its own saved progress ---------- */
const realLS = (() => { try { return globalThis.localStorage || null; } catch (e) { return null; } })();
const PROF_META = 'profiles.thwip', PROF_SHARED = ['thwip-muted', 'thwip-gfx', 'thwip-view', 'thwip-music'];
let profMeta = { list: [], active: null, n: 0 };
try { Object.assign(profMeta, JSON.parse(realLS.getItem(PROF_META) || '{}')); } catch (e) {}
const saveProfMeta = () => { try { realLS.setItem(PROF_META, JSON.stringify(profMeta)); } catch (e) {} };
const profPrefixOf = id => !id || id === 'p1' ? '' : 'P' + id.slice(1) + '~';
// saves from before profiles existed become the first profile
try { if (!profMeta.list.length && (realLS.getItem('thwip-origin') || realLS.getItem('thwip-story') || realLS.getItem('thwip-pre'))) { profMeta.n = 1; profMeta.list.push({ id: 'p1', name: '', made: Date.now(), last: Date.now(), play: 0 }); profMeta.active = 'p1'; saveProfMeta(); } } catch (e) {}
if (profMeta.active && !profMeta.list.some(p => p.id === profMeta.active)) profMeta.active = profMeta.list[0] ? profMeta.list[0].id : null;
const profPre = profPrefixOf(profMeta.active);
const profKeysOf = pre => { const out = []; try { for (let i = 0; i < (realLS.length || 0); i++) { const k = realLS.key(i); if (!k || k === PROF_META) continue; if (pre) { if (k.startsWith(pre)) out.push(k); } else if (!/^P\d+~/.test(k) && k.startsWith('thwip') && !PROF_SHARED.includes(k)) out.push(k); } } catch (e) {} return out; };
const profK = k => PROF_SHARED.includes(k) ? k : profPre + k;
const localStorage = {
  getItem: k => realLS ? realLS.getItem(profK(k)) : null,
  setItem: (k, v) => { if (realLS) realLS.setItem(profK(k), v); },
  removeItem: k => { if (realLS) realLS.removeItem(profK(k)); },
  get length() { return profKeysOf(profPre).length; },
  key: i => { const k = profKeysOf(profPre)[i]; return k === undefined ? null : k.slice(profPre.length); }
};
const $ = id => document.getElementById(id);
const cv = $('game');
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const V3 = THREE.Vector3, UP = new THREE.Vector3(0, 1, 0);
const FIG = { leg: new THREE.CylinderGeometry(0.16, 0.12, 0.92, 10), arm: new THREE.CylinderGeometry(0.115, 0.09, 0.86, 10), hand: new THREE.SphereGeometry(0.13, 8, 6) };
const HAIRS = [0x1a1410, 0x2a1a12, 0x3a2418, 0x5a3a22, 0x8a5a2a, 0xc9a05a, 0x6b6b6b, 0x111111];
const FACE = { eye: new THREE.SphereGeometry(0.045, 8, 6), brow: new THREE.BoxGeometry(0.12, 0.025, 0.03), nose: new THREE.BoxGeometry(0.06, 0.1, 0.08), mouth: new THREE.BoxGeometry(0.13, 0.025, 0.02),
  ear: new THREE.SphereGeometry(0.06, 8, 6), cap: new THREE.SphereGeometry(0.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), long: new THREE.BoxGeometry(0.62, 0.62, 0.2), bun: new THREE.SphereGeometry(0.15, 10, 8),
  dark: new THREE.MeshBasicMaterial({ color: 0x15100c }), white: new THREE.MeshBasicMaterial({ color: 0xf4f1ea }) };

/* ---------- Renderer & scene ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a22);
scene.fog = new THREE.FogExp2(0x0d1236, 0.0042);
const camera = new THREE.PerspectiveCamera(70, 1, 0.3, 1600);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let composer = null, bloom = null;
try {
  if (THREE.EffectComposer && THREE.UnrealBloomPass && THREE.ShaderPass) {
    const rt = renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget
      ? new THREE.WebGLMultisampleRenderTarget(1, 1, { format: THREE.RGBAFormat }) : undefined;
    composer = new THREE.EffectComposer(renderer, rt);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.8);
    composer.addPass(bloom);
    // filmic grade: ACES tone curve, a touch more saturation, soft vignette
    composer.addPass(new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(vec3(l), c, 1.15);
          c = aces(c * 1.12);
          float d = distance(vUv, vec2(0.5));
          c *= 1.0 - 0.32 * smoothstep(0.38, 0.85, d);
          gl_FragColor = vec4(c, 1.0);
        }`
    }));
  }
} catch (e) { composer = null; }
function resize() {
  const w = cv.clientWidth, h = cv.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) { composer.setSize(w, h); composer.setPixelRatio && composer.setPixelRatio(renderer.getPixelRatio()); }
}
addEventListener('resize', resize); resize();

const hemi = new THREE.HemisphereLight(0x5a6ad0, 0x0a0a20, 0.6); scene.add(hemi);
const moonLight = new THREE.DirectionalLight(0xc4ceff, 0.55); moonLight.position.set(-200, 300, -150); scene.add(moonLight);
scene.add(moonLight.target);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
Object.assign(moonLight.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 1000 });
moonLight.shadow.bias = -0.0004; moonLight.shadow.normalBias = 0.4;
// gradient sky dome with a sun disc and glow
const skyU = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 c = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.5));
      float s = max(dot(d, normalize(sunDir)), 0.0);
      c += sunCol * (pow(s, 900.0) * 4.0 + pow(s, 60.0) * 0.5 + pow(s, 6.0) * 0.18);
      if (h < 0.0) c = mix(c, horizon * 0.8, clamp(-h * 4.0, 0.0, 1.0));
      gl_FragColor = vec4(c, 1.0);
    }`
}));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
const moon = new THREE.Mesh(new THREE.SphereGeometry(28, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf4f0dc, fog: false }));
moon.position.set(-420, 380, -700); scene.add(moon);
const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(42, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffe9a8, fog: false }));
scene.add(sunMesh); sunMesh.visible = false;
const starMat = new THREE.PointsMaterial({ color: 0xdfe4ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true });
{
  const n = 1400, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * 0.45, r = 1200;
    p[i * 3] = Math.cos(th) * Math.sin(ph) * r; p[i * 3 + 1] = Math.cos(ph) * r * 0.8 + 60; p[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * r;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, starMat));
}

/* ---------- Textures ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}
function glassTextures(tint) {
  const S = 512, C = 32, lit = [];
  for (let k = 0; k < 256; k++) lit.push(Math.random());
  const cell = (g, emissive) => {
    if (emissive) { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); }
    else {
      const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#9cc4e6'); gr.addColorStop(0.35, tint); gr.addColorStop(1, '#0f1a26');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
      g.fillStyle = 'rgba(255,255,255,0.10)'; for (let i = 0; i < 5; i++) { g.save(); g.translate(Math.random() * S, 0); g.rotate(0.5); g.fillRect(0, -S, 18 + Math.random() * 30, S * 3); g.restore(); }
    }
    lit.forEach((r, k) => {
      const i = k % 16, j = (k / 16) | 0, x = i * C, y = j * C;
      if (emissive) { if (r > 0.72) { g.fillStyle = r > 0.92 ? '#fff3d6' : '#cfe3ff'; g.fillRect(x + 2, y + 3, C - 4, C - 8); } return; }
      g.fillStyle = 'rgba(210,225,240,0.55)'; g.fillRect(x, y, 2, C);
      g.fillStyle = 'rgba(10,16,24,0.55)'; g.fillRect(x, y + C - 5, C, 5);
    });
  };
  return [canvasTex(S, S, g => cell(g, false)), canvasTex(S, S, g => cell(g, true))];
}
function windowTextures(wall) {
  const lit = [], blinds = [], S = 512, C = 64;
  for (let k = 0; k < 64; k++) { lit.push(Math.random()); blinds.push(Math.random()); }
  const cell = (g, emissive) => {
    if (emissive) { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); }
    else {
      g.fillStyle = wall; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * S, Math.random() * S, 2, 2 + Math.random() * 7); }
      g.fillStyle = 'rgba(0,0,0,0.2)'; for (let j = 0; j < 8; j++) g.fillRect(0, j * C, S, 5);
      g.fillStyle = 'rgba(255,255,255,0.07)'; for (let i = 0; i < 8; i++) g.fillRect(i * C, 0, 4, S);
    }
    lit.forEach((r, k) => {
      const i = k % 8, j = (k / 8) | 0, x = i * C + 14, y = j * C + 12, w = 36, h = 44;
      if (emissive) {
        if (r > 0.68) {
          g.fillStyle = r > 0.95 ? '#ffe9b8' : r > 0.85 ? '#ffd27a' : '#ffb340'; g.fillRect(x, y, w, h);
          if (blinds[k] > 0.6) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, y, w, h * blinds[k] * 0.6); }
        }
        return;
      }
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x - 3, y - 3, w + 6, h + 6);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 3, y + h, w + 6, 4);
      if (r > 0.68) { g.fillStyle = '#9a7c45'; g.fillRect(x, y, w, h); }
      else {
        const gr = g.createLinearGradient(x, y, x + w, y + h);
        gr.addColorStop(0, '#8fb0d6'); gr.addColorStop(0.45, '#33476a'); gr.addColorStop(1, '#1a2438');
        g.fillStyle = gr; g.fillRect(x, y, w, h);
      }
      if (blinds[k] > 0.6) { g.fillStyle = 'rgba(230,220,200,0.55)'; g.fillRect(x, y, w, h * blinds[k] * 0.6); }
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + w / 2 - 1, y, 2, h);
    });
  };
  return [canvasTex(S, S, g => cell(g, false)), canvasTex(S, S, g => cell(g, true))];
}

/* ---------- City layout ---------- */
const N = 26, GRID_O = 3, PITCH = 40, STREET = 12, BLOCK = PITCH - STREET, HALF = N * PITCH / 2;
const buildings = [], cells = [];
for (let i = 0; i < N * N; i++) cells.push([]);
const cellIdx = v => Math.floor((v + HALF) / PITCH);

function boxGeo(w, h, d, x, z) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, S = 1 / 32;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    if (f === 2 || f === 3) uv.setXY(i, 0.005, 0.995);
    else uv.setXY(i, uv.getX(i) * (f < 2 ? d : w) * S, uv.getY(i) * h * S);
  }
  const n = g.toNonIndexed(); g.dispose(); n.translate(x, h / 2, z); return n;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count; g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return m;
}
function nonIdx(g, x, y, z) { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); n.translate(x, y, z); return n; }

// building skins: 0-2 classic, 3 brownstone, 4 red brick, 5 limestone (art deco), 6-7 glass towers
const WALLS = ['#8c5b4b', '#7a7266', '#5c6676', '#6b3d2e', '#93452f', '#bfae8c', '#3b6488', '#22303f'];
const TINTS = [0xffffff, 0xf2eaff, 0xe8eeff, 0xffffff, 0xffffff, 0xfff6e6, 0xffffff, 0xffffff];
const GLASS = [false, false, false, false, false, false, true, true];
const bldMats = [];
const groups = WALLS.map(() => []), towerGeos = [], antennaGeos = [], beaconSpots = [], roofGeos = [], detailGeos = [];
function addBuilding(x0, z0, w, d, h, mat, y0 = 0, bare) {
  const b = { minX: x0, maxX: x0 + w, minZ: z0, maxZ: z0 + d, h, y0 };
  buildings.push(b);
  cells[cellIdx(x0 + w / 2) * N + cellIdx(z0 + d / 2)].push(b);
  groups[mat === undefined ? (Math.random() * 3) | 0 : mat].push(boxGeo(w, h - y0, d, x0 + w / 2, z0 + d / 2).translate(0, y0, 0));
  groups[GLASS[mat] ? 7 : mat === 3 || mat === 4 ? 1 : 0].push(boxGeo(w + 0.6, 0.8, d + 0.6, x0 + w / 2, z0 + d / 2).translate(0, h - 0.4, 0));
  if (bare) { const cap = new THREE.PlaneGeometry(w, d); cap.rotateX(-Math.PI / 2); roofGeos.push(nonIdx(cap, x0 + w / 2, h + 0.02, z0 + d / 2)); return b; }
  const cap = new THREE.PlaneGeometry(w, d); cap.rotateX(-Math.PI / 2);
  const cuv = cap.attributes.uv; for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * w / 12, cuv.getY(i) * d / 12);
  roofGeos.push(nonIdx(cap, x0 + w / 2, h + 0.02, z0 + d / 2));
  for (let i = Math.floor(Math.random() * 3); i > 0; i--) {
    const ax = x0 + rnd(2, w - 2), az = z0 + rnd(2, d - 2);
    detailGeos.push(nonIdx(new THREE.BoxGeometry(2.4, 1.3, 1.8), ax, h + 0.65, az));
    detailGeos.push(nonIdx(new THREE.CylinderGeometry(0.6, 0.6, 0.16, 10), ax, h + 1.38, az));
  }
  if (Math.random() < 0.5) detailGeos.push(nonIdx(new THREE.CylinderGeometry(0.25, 0.25, 1.6, 8), x0 + rnd(1.5, w - 1.5), h + 0.8, z0 + rnd(1.5, d - 1.5)));
  if (h < 110 && Math.random() < 0.3 && w > 9 && d > 9) {
    const tx = x0 + rnd(3.5, w - 3.5), tz = z0 + rnd(3.5, d - 3.5);
    towerGeos.push(nonIdx(new THREE.CylinderGeometry(2.2, 2.2, 4.4, 12), tx, h + 5.2, tz));
    towerGeos.push(nonIdx(new THREE.ConeGeometry(2.5, 1.8, 12), tx, h + 8.3, tz));
    for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]])
      towerGeos.push(nonIdx(new THREE.BoxGeometry(0.25, 3, 0.25), tx + ox, h + 1.5, tz + oz));
  }
  if (h > 130 && Math.random() < 0.6) {
    const ax = x0 + w / 2, az = z0 + d / 2, ah = rnd(10, 24);
    antennaGeos.push(nonIdx(new THREE.BoxGeometry(0.5, ah, 0.5), ax, h + ah / 2, az));
    beaconSpots.push(new V3(ax, h + ah + 0.4, az));
  }
}
const parkBlocks = [];
// origin story: 'lab' -> get bitten -> 'rest' -> sleep -> 'ned' -> 'suit' -> 'done'
let originDone = false;
try { originDone = localStorage.getItem('thwip-origin') === 'done'; } catch (e) {}
let originStep = originDone ? 'done' : 'lab';
const hasPowers = () => originStep === 'done' || originStep === 'ned' || originStep === 'build' || originStep === 'suit' || originStep === 'fight';
const crimesOn = () => originStep === 'done';
/* ---------- Home: a rooftop apartment with a window to climb out of ---------- */
const APT_BX = 7 + 3, APT_BZ = 7 + 3, APT = {};
function addSolid(x0, z0, w, d, y0, y1, list) {
  const b = { minX: x0, maxX: x0 + w, minZ: z0, maxZ: z0 + d, h: y1, y0, apt: true };
  buildings.push(b);
  cells[cellIdx(x0 + w / 2) * N + cellIdx(z0 + d / 2)].push(b);
  if (list) list.push(boxGeo(w, y1 - y0, d, x0 + w / 2, z0 + d / 2).translate(0, y0, 0));
  return b;
}
// big pieces (the school's walls) go into every grid cell they cover
function addSolidAll(x0, z0, w, d, y0, y1, list) {
  const b = { minX: x0, maxX: x0 + w, minZ: z0, maxZ: z0 + d, h: y1, y0, apt: true };
  buildings.push(b);
  for (let i = cellIdx(x0); i <= cellIdx(x0 + w); i++) for (let j = cellIdx(z0); j <= cellIdx(z0 + d); j++) cells[i * N + j].push(b);
  if (list) list.push(boxGeo(w, y1 - y0, d, x0 + w / 2, z0 + d / 2).translate(0, y0, 0));
  return b;
}
function buildApartment(x0, z0) {
  const F = 24, T = 0.6, C = F + 5.5, TOP = C + 0.6, brick = groups[4];
  // an apartment complex: a north wing (your place is on its top floor), a south wing with the street entrance,
  // and side wings around a small courtyard that your window looks out on
  addSolid(x0 + 1, z0 + 1, BLOCK - 2, 12, 0, F, brick);                    // north wing, floors below yours
  addSolid(x0 + 1, z0 + 1, 4, 12, F, TOP, brick);                          // neighbors on your floor
  addSolid(x0 + 21, z0 + 1, BLOCK - 22, 12, F, TOP, brick);
  addSolid(x0 + 5, z0 + 1, 16, 2, F, TOP, brick);
  addSolid(x0 + 1, z0 + 19, BLOCK - 2, BLOCK - 20, 0, TOP, brick);         // south wing (entrance on the street)
  addSolid(x0 + 1, z0 + 13, 3, 6, 0, TOP, brick);                          // side wings
  addSolid(x0 + BLOCK - 4, z0 + 13, 3, 6, 0, TOP, brick);
  for (const [cx2, cz2, w2, d2] of [[x0 + 14, z0 + 7, BLOCK - 2, 12], [x0 + 14, z0 + 23, BLOCK - 2, BLOCK - 20], [x0 + 2.5, z0 + 16, 3, 6], [x0 + BLOCK - 2.5, z0 + 16, 3, 6]]) {
    const cap = new THREE.PlaneGeometry(w2, d2); cap.rotateX(-Math.PI / 2); roofGeos.push(nonIdx(cap, cx2, TOP + 0.03, cz2));
    groups[0].push(boxGeo(w2 + 0.6, 0.8, d2 + 0.6, cx2, cz2).translate(0, TOP - 0.4, 0));
  }
  // a water tower on the roof, and a little courtyard tree
  towerGeos.push(nonIdx(new THREE.CylinderGeometry(2.2, 2.2, 4.4, 12), x0 + 24, TOP + 5.2, z0 + 6));
  towerGeos.push(nonIdx(new THREE.ConeGeometry(2.5, 1.8, 12), x0 + 24, TOP + 8.3, z0 + 6));
  for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) towerGeos.push(nonIdx(new THREE.BoxGeometry(0.25, 3, 0.25), x0 + 24 + ox, TOP + 1.5, z0 + 6 + oz));
  const rx0 = x0 + 5, rx1 = x0 + 21, rz0 = z0 + 3, rz1 = z0 + 13, cx = (rx0 + rx1) / 2, cz = (rz0 + rz1) / 2;
  const wx0 = cx - 3.5, wx1 = cx + 3.5, walls = [];
  addSolid(rx0, rz0, rx1 - rx0, T, F, C, walls);              // back wall
  addSolid(rx0, rz0, T, rz1 - rz0, F, C, walls);              // left
  addSolid(rx1 - T, rz0, T, rz1 - rz0, F, C, walls);          // right
  addSolid(rx0, rz1 - T, wx0 - rx0, T, F, TOP, brick);        // front, left of window (outside: the courtyard facade)
  addSolid(wx1, rz1 - T, rx1 - wx1, T, F, TOP, brick);        // front, right of window
  addSolid(wx0, rz1 - T, wx1 - wx0, T, F, F + 1, brick);      // sill
  addSolid(wx0, rz1 - T, wx1 - wx0, T, F + 4, TOP, brick);    // lintel
  addSolid(rx0, rz0, rx1 - rx0, rz1 - rz0, C, TOP, walls);    // ceiling (the roof is above it)
  scene.add(new THREE.Mesh(merge(walls), new THREE.MeshLambertMaterial({ color: 0x8a6a56 })));
  const box = (w, h, d, x, y, z, color, emissive) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, emissive: emissive || 0 }));
    m.position.set(x, y, z); scene.add(m); return m;
  };
  const plane = (w, d, x, y, z, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m);
  };
  plane(rx1 - rx0 - 2 * T, rz1 - rz0 - 2 * T, cx, F + 0.03, cz, 0x9a6438);   // wood floor
  plane(5, 3.4, cx + 1, F + 0.05, cz + 0.5, 0x9c2a2a);                          // rug
  // bed
  addSolid(rx0 + T, rz0 + T, 3.2, 5.2, F, F + 0.9, null);
  box(3.2, 0.9, 5.2, rx0 + T + 1.6, F + 0.45, rz0 + T + 2.6, 0x2f4a8a);
  box(2.4, 0.35, 0.9, rx0 + T + 1.6, F + 1.05, rz0 + T + 0.7, 0xeeeeee);
  // clothes rack where the suit hangs
  const rkx = rx0 + T + 0.7, rkz = rz0 + 7.6;
  box(0.12, 2.9, 0.12, rkx, F + 1.45, rkz - 1.2, 0x9aa0a8); box(0.12, 2.9, 0.12, rkx, F + 1.45, rkz + 1.2, 0x9aa0a8);
  box(0.1, 0.1, 2.5, rkx, F + 2.85, rkz, 0x9aa0a8);
  box(0.06, 0.06, 0.7, rkx + 0.05, F + 2.75, rkz, 0x5a3b26);
  addSolid(rkx - 0.4, rkz - 1.3, 0.8, 2.6, F, F + 2.9, null);
  APT.rackPos = new V3(rkx, F + 1.25, rkz);
  // desk with a glowing computer
  const dx = rx1 - T - 2.2, dz = rz0 + T + 0.9;
  addSolid(dx - 1.8, dz - 0.9, 3.6, 1.8, F, F + 1.5, null);
  box(3.6, 0.2, 1.8, dx, F + 1.4, dz, 0x5a3b26);
  box(0.2, 1.3, 1.6, dx - 1.6, F + 0.65, dz, 0x5a3b26);
  box(0.2, 1.3, 1.6, dx + 1.6, F + 0.65, dz, 0x5a3b26);
  box(1.7, 1.05, 0.12, dx, F + 2.1, dz - 0.4, 0x10131f);
  box(0.14, 0.6, 0.14, dx, F + 1.8, dz - 0.45, 0x222222);
  APT.room = { rx0, rx1, rz0, rz1, cx, cz, F, T, dx, dz };
  // poster
  const tex = canvasTex(256, 360, g => {
    g.fillStyle = '#ffc24d'; g.fillRect(0, 0, 256, 360);
    g.fillStyle = '#2350c8'; g.fillRect(0, 290, 256, 70);
    g.fillStyle = '#e3262f'; g.font = 'bold 84px Bangers, Impact, sans-serif'; g.textAlign = 'center';
    g.save(); g.translate(128, 190); g.rotate(-0.12); g.fillText('THWIP!', 0, 0); g.restore();
    g.fillStyle = '#eef1ff'; g.font = 'bold 30px Impact, sans-serif'; g.fillText('THE DAILY WEB', 128, 335);
  });
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.4), new THREE.MeshBasicMaterial({ map: tex }));
  poster.position.set(cx - 5.2, F + 3.4, rz0 + T + 0.02); poster.scale.setScalar(0.85); scene.add(poster);
  // ceiling lamp
  const lamp = new THREE.PointLight(0xffc98a, 1.1, 26, 1.5); lamp.position.set(cx, C - 0.9, cz); scene.add(lamp);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe2b0 }));
  bulb.position.copy(lamp.position); scene.add(bulb);
  APT.spawn = new V3(cx + 2, F + 1.25, cz + 1);
  APT.nedPos = new V3(dx, F + 1.25, dz + 1.45);
  APT.bedPos = new V3(rx0 + T + 1.6, F + 1.25, rz0 + T + 2.6);
  // front door on the right wall, and a street door at the bottom of the building
  box(0.12, 3, 1.8, rx1 - T - 0.07, F + 1.5, rz1 - 2.2, 0x3a2618);
  box(0.14, 0.14, 0.14, rx1 - T - 0.16, F + 1.4, rz1 - 1.6, 0xd9a21b);
  APT.doorIn = new V3(rx1 - T - 1.4, F + 1.25, rz1 - 2.2);
  box(2.2, 2.9, 0.16, x0 + 14, 1.45, z0 + BLOCK - 1 + 0.08, 0x3a2618);
  box(2.8, 0.25, 0.4, x0 + 14, 3.05, z0 + BLOCK - 1 + 0.2, 0x5a3b26);
  APT.doorOut = new V3(x0 + 14, 1.25, z0 + BLOCK - 1 + 2.4);
  const aptSign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.4), new THREE.MeshBasicMaterial({ map: canvasTex(512, 80, g => { g.fillStyle = '#1e2a3a'; g.fillRect(0, 0, 512, 80); g.strokeStyle = '#d9a21b'; g.lineWidth = 5; g.strokeRect(6, 6, 500, 68); g.fillStyle = '#ffd36b'; g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.fillText('PARKVIEW APARTMENTS', 256, 56); }) }));
  aptSign.position.set(x0 + 14, 4.3, z0 + BLOCK - 1 + 0.12); scene.add(aptSign);
  box(4.2, 0.18, 2.2, x0 + 14, 3.4, z0 + BLOCK - 1 + 1.1, 0x1e3a5a);
}
// New-York-style districts: a glass Financial District in the south, a Midtown of skyscrapers and art deco towers,
// brownstone streets in between, older brick and stone uptown, and a long park in the middle
const DISTRICT_NAMES = { fidi: 'Financial District', midtown: 'Midtown', village: 'The Village', uptown: 'Uptown', park: 'Central Park' };
function districtAt(x, z) {
  if (parkBlocks.some(([x0, z0]) => x >= x0 - 6 && x <= x0 + BLOCK + 6 && z >= z0 - 6 && z <= z0 + BLOCK + 6)) return 'park';
  if (z > HALF * 0.5) return 'fidi';
  if (z > -HALF * 0.5 && z < HALF * 0.12 && Math.abs(x) < HALF * 0.62) return 'midtown';
  if (z >= HALF * 0.12) return 'village';
  return 'uptown';
}
const SQUARE = new V3(-HALF + (GRID_O + 10) * PITCH, 0, -HALF + (GRID_O + 9) * PITCH); // the bright billboard square in Midtown
// art deco: stacked setbacks with a spire
function addDeco(x0, z0, w, d, h, mat) {
  const tiers = [[0, 0.55], [0.12, 0.78], [0.24, 0.92], [0.34, 1]];
  let y = 0;
  tiers.forEach(([inset, top], k) => {
    const ix = w * inset, iz = d * inset, th = h * top;
    addBuilding(x0 + ix, z0 + iz, w - 2 * ix, d - 2 * iz, th, mat, y, k < tiers.length - 1);
    y = th;
  });
  const cx = x0 + w / 2, cz = z0 + d / 2, sp = h * 0.16;
  towerGeos.push(nonIdx(new THREE.ConeGeometry(Math.min(w, d) * 0.16, sp, 8), cx, h + sp / 2, cz));
  antennaGeos.push(nonIdx(new THREE.BoxGeometry(0.4, sp * 0.8, 0.4), cx, h + sp + sp * 0.4, cz));
  beaconSpots.push(new V3(cx, h + sp * 1.8 + 0.4, cz));
}
// brownstones: rows of narrow houses with front stoops facing the street
function addRowhouses(x0, z0) {
  const depth = 12.5;
  for (const side of [0, 1]) {
    let x = x0 + 1;
    while (x < x0 + BLOCK - 4) {
      const w = Math.min(x0 + BLOCK - 1 - x, rnd(5.5, 7.5)), h = rnd(11, 18), mat = Math.random() < 0.65 ? 3 : 4;
      const zz = side ? z0 + BLOCK - 1 - depth : z0 + 1;
      addBuilding(x, zz, w - 0.15, depth, h, mat);
      const front = side ? zz + depth + 0.9 : zz - 0.9;
      detailGeos.push(nonIdx(new THREE.BoxGeometry(1.6, 1.4, 1.8), x + w / 2, 0.7, front));
      x += w;
    }
  }
}
for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
  const x0 = -HALF + bx * PITCH + STREET / 2, z0 = -HALF + bz * PITCH + STREET / 2;
  const ox = bx - GRID_O, oz = bz - GRID_O; // the original 20x20 city sits in the middle of the bigger grid
  if (bx === APT_BX && bz === APT_BZ) { buildApartment(x0, z0); continue; }
  if (ox >= 12 && ox <= 14 && oz >= 1 && oz <= 7) { parkBlocks.push([x0, z0, ox === 13 && oz === 5]); continue; }
}
// blocks kept clear for the villains' hideouts (built further down, once materials exist)
const LAIR_BLOCKS = { warehouse: [25, 6], docks: [25, 17], trainyard: [0, 13], junkyard: [0, 21], substation: [4, 3], construction: [8, 14], museum: [14, 19], printshop: [6, 18], garage: [21, 3] };
const LAIR_SET = new Set(Object.values(LAIR_BLOCKS).map(([a, b]) => a + ',' + b));
for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
  const x0 = -HALF + bx * PITCH + STREET / 2, z0 = -HALF + bz * PITCH + STREET / 2;
  if (bx === APT_BX && bz === APT_BZ) continue;
  if (LAIR_SET.has(bx + ',' + bz)) continue;
  if (parkBlocks.some(p => p[0] === x0 && p[1] === z0)) continue;
  const cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2, dist = districtAt(cx, cz);
  const r = Math.random();
  if (dist === 'fidi') {
    const core = Math.max(0, 1 - Math.hypot(cx - HALF * 0.1, cz - HALF * 0.78) / (HALF * 0.6));
    const tall = () => rnd(60, 110) + core * rnd(40, 130);
    if (r < 0.5) addBuilding(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, tall(), Math.random() < 0.6 ? 6 : 7);
    else if (r < 0.75) { const s2 = rnd(12, 16); addBuilding(x0 + 1, z0 + 1, s2 - 1, BLOCK - 2, tall(), 6); addBuilding(x0 + s2 + 1, z0 + 1, BLOCK - s2 - 2, BLOCK - 2, tall() * 0.7, Math.random() < 0.5 ? 5 : 1); }
    else addDeco(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, tall() + 20, Math.random() < 0.5 ? 5 : 1);
  } else if (dist === 'midtown') {
    const core = Math.max(0, 1 - Math.hypot(cx - SQUARE.x, cz - SQUARE.z) / (HALF * 0.75));
    const tall = () => rnd(45, 80) + core * core * rnd(60, 170) + (Math.random() < 0.05 ? 70 : 0);
    if (r < 0.32) addBuilding(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, tall(), Math.random() < 0.6 ? 6 : 7);
    else if (r < 0.58) addDeco(x0 + 1, z0 + 1, BLOCK - 2, BLOCK - 2, tall() + 25, Math.random() < 0.6 ? 5 : 1);
    else {
      const s2 = rnd(11, 17);
      addBuilding(x0 + 1, z0 + 1, s2 - 1, BLOCK - 2, tall(), (Math.random() * 3) | 0);
      addBuilding(x0 + s2 + 1, z0 + 1, BLOCK - s2 - 2, BLOCK - 2, tall() * 0.8, Math.random() < 0.5 ? 6 : 5);
    }
  } else if (dist === 'village') {
    if (r < 0.6) addRowhouses(x0, z0);
    else { const s2 = rnd(11, 17); addBuilding(x0 + 1, z0 + 1, s2 - 1, BLOCK - 2, rnd(18, 32), 4); addBuilding(x0 + s2 + 1, z0 + 1, BLOCK - s2 - 2, BLOCK - 2, rnd(16, 28), Math.random() < 0.5 ? 0 : 3); }
  } else {
    if (r < 0.35) addRowhouses(x0, z0);
    else {
      const pre = () => rnd(24, 48), m = () => [0, 1, 4, 5][(Math.random() * 4) | 0], s2 = rnd(11, 17), t2 = rnd(11, 17);
      if (r < 0.65) { addBuilding(x0 + 1, z0 + 1, s2 - 1, BLOCK - 2, pre(), m()); addBuilding(x0 + s2 + 1, z0 + 1, BLOCK - s2 - 2, BLOCK - 2, pre(), m()); }
      else {
        addBuilding(x0 + 1, z0 + 1, s2 - 1.5, t2 - 1.5, pre(), m()); addBuilding(x0 + s2 + 0.5, z0 + 1, BLOCK - s2 - 1.5, t2 - 1.5, pre(), m());
        addBuilding(x0 + 1, z0 + t2 + 0.5, s2 - 1.5, BLOCK - t2 - 1.5, pre(), m()); addBuilding(x0 + s2 + 0.5, z0 + t2 + 0.5, BLOCK - s2 - 1.5, BLOCK - t2 - 1.5, pre(), m());
      }
    }
  }
}
// the park: lawns, trees, paths and a pond
{
  const grass = [], trunks = [], leaves = [[], []], paths = [], pond = [];
  for (const [x0, z0, hasPond] of parkBlocks) {
    const g = new THREE.PlaneGeometry(BLOCK + 2.4, BLOCK + 2.4); g.rotateX(-Math.PI / 2); grass.push(nonIdx(g, x0 + BLOCK / 2, 0.14, z0 + BLOCK / 2));
    const pa = new THREE.PlaneGeometry(2.4, BLOCK); pa.rotateX(-Math.PI / 2); paths.push(nonIdx(pa, x0 + BLOCK / 2, 0.22, z0 + BLOCK / 2));
    const pb = new THREE.PlaneGeometry(BLOCK, 2.4); pb.rotateX(-Math.PI / 2); paths.push(nonIdx(pb, x0 + BLOCK / 2, 0.22, z0 + BLOCK / 2));
    if (hasPond) { const c = new THREE.CircleGeometry(8, 28); c.rotateX(-Math.PI / 2); pond.push(nonIdx(c, x0 + BLOCK / 2, 0.3, z0 + BLOCK / 2)); }
    for (let i = 0; i < 16; i++) {
      const tx = x0 + rnd(1.5, BLOCK - 1.5), tz = z0 + rnd(1.5, BLOCK - 1.5);
      if (Math.abs(tx - (x0 + BLOCK / 2)) < 2.2 || Math.abs(tz - (z0 + BLOCK / 2)) < 2.2) continue;
      if (hasPond && Math.hypot(tx - (x0 + BLOCK / 2), tz - (z0 + BLOCK / 2)) < 9.5) continue;
      const h = rnd(3, 5), r = rnd(1.8, 3);
      trunks.push(nonIdx(new THREE.CylinderGeometry(0.22, 0.32, h, 7), tx, h / 2, tz));
      leaves[i % 2].push(nonIdx(new THREE.IcosahedronGeometry(r, 1), tx, h + r * 0.6, tz));
    }
  }
  const mesh = (list, color, cast) => { if (!list.length) return; const m = new THREE.Mesh(merge(list), new THREE.MeshLambertMaterial({ color })); m.receiveShadow = true; m.castShadow = !!cast; scene.add(m); };
  mesh(grass, 0x4f8a3c); mesh(paths, 0xc9b994); mesh(pond, 0x2f6f9a);
  mesh(trunks, 0x5a3b26, true); mesh(leaves[0], 0x3f7a35, true); mesh(leaves[1], 0x5a9440, true);
}
WALLS.forEach((wall, i) => {
  const [map, em] = GLASS[i] ? glassTextures(wall) : windowTextures(wall);
  const mat = new THREE.MeshLambertMaterial({ map, emissiveMap: em, emissive: 0xffffff, color: TINTS[i] });
  bldMats.push(mat);
  const bm = new THREE.Mesh(merge(groups[i]), mat); bm.castShadow = bm.receiveShadow = true; scene.add(bm);
});
{ const tm = new THREE.Mesh(merge(towerGeos), new THREE.MeshLambertMaterial({ color: 0x6a4a36 })); tm.castShadow = tm.receiveShadow = true; scene.add(tm); }
{
  const roofTex = canvasTex(256, 256, g => {
    g.fillStyle = '#4b4d56'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) { const v = (60 + Math.random() * 50) | 0; g.fillStyle = `rgb(${v},${v},${v + 6})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, Math.random() * 256); g.lineTo(256, Math.random() * 256); g.stroke(); }
  });
  const rm = new THREE.Mesh(merge(roofGeos), new THREE.MeshLambertMaterial({ map: roofTex })); rm.receiveShadow = true; scene.add(rm);
  const dm = new THREE.Mesh(merge(detailGeos), new THREE.MeshLambertMaterial({ color: 0x8a8f99 })); dm.castShadow = dm.receiveShadow = true; scene.add(dm);
}
// clouds
const cloudTex = canvasTex(256, 128, g => {
  for (let i = 0; i < 16; i++) {
    const x = 40 + Math.random() * 176, y = 52 + Math.random() * 36, r = 18 + Math.random() * 34;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
});
cloudTex.wrapS = cloudTex.wrapT = THREE.ClampToEdgeWrapping;
const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false });
const clouds = [];
for (let i = 0; i < 20; i++) {
  const c = new THREE.Sprite(cloudMat); c.position.set(rnd(-1000, 1000), rnd(330, 520), rnd(-1000, 1000));
  const k = rnd(170, 340); c.scale.set(k, k * 0.42, 1); scene.add(c); clouds.push(c);
}
if (antennaGeos.length) scene.add(new THREE.Mesh(merge(antennaGeos), new THREE.MeshLambertMaterial({ color: 0x3a4070 })));
/* ---------- New York touches: billboard square, a suspension bridge, the far shore and a harbor statue ---------- */
{
  const ADS = [['THWIP COLA', '#e3262f', '#fff'], ['BURGER BOROUGH', '#ffc24d', '#2a1a0a'], ['THE DAILY WEB', '#1a1e45', '#eef1ff'], ['SKYLINE TV', '#2a6ac9', '#fff'],
    ['NOW PLAYING: ROBO RANGERS', '#0d0d12', '#39ff88'], ['METRO PIZZA $1', '#2f9e44', '#fff'], ['BROADWAY TONIGHT', '#7a1fa2', '#ffd34d'], ['SNEAKER CITY', '#ff6a2a', '#111']];
  const adMats = ADS.map(([txt, bg, fg]) => new THREE.MeshBasicMaterial({ map: canvasTex(512, 256, g => {
    g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(12, 12, 488, 232);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = txt.split(': '); g.font = `bold ${words.length > 1 ? 44 : 66}px Impact, sans-serif`;
    if (words.length > 1) { g.font = 'bold 30px Impact, sans-serif'; g.fillText(words[0], 256, 80); g.font = 'bold 58px Impact, sans-serif'; g.fillText(words[1], 256, 160); }
    else g.fillText(txt, 256, 132);
  }) }));
  let n = 0;
  for (const b of buildings) {
    if (b.apt || b.y0 > 0 || b.h < 26) continue;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, near = Math.hypot(cx - SQUARE.x, cz - SQUARE.z) < 62;
    if (!near && !(districtAt(cx, cz) === 'midtown' && Math.random() < 0.06)) continue;
    const faces = [[b.minX, cz, -1, 0, b.maxZ - b.minZ], [b.maxX, cz, 1, 0, b.maxZ - b.minZ], [cx, b.minZ, 0, -1, b.maxX - b.minX], [cx, b.maxZ, 0, 1, b.maxX - b.minX]];
    for (const [fx, fz, nx, nz, len] of faces) {
      if (near ? Math.random() < 0.25 : Math.random() < 0.7) continue;
      const w = Math.min(len - 2, near ? 16 : 11); if (w < 6) continue;
      for (let k = 0; k < (near ? 2 : 1); k++) {
        const y = near ? 9 + k * 10 + rnd(0, 3) : rnd(14, Math.min(b.h - 6, 40));
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), adMats[(n++) % adMats.length]);
        m.position.set(fx + nx * 0.25, y, fz + nz * 0.25); m.rotation.y = Math.atan2(nx, nz); scene.add(m);
      }
    }
  }
  // the bridge: stone towers, sagging cables and a roadway heading off across the east river
  const zb = -HALF + (GRID_O + 8) * PITCH, x0 = HALF + 4, L = 760, deckY = 22, stone = new THREE.MeshLambertMaterial({ color: 0x8a7f6c }), bits = [], cab = [];
  const put = (geo, x, y, z) => bits.push(nonIdx(geo, x, y, z));
  for (let k = 0; k < 24; k++) { const x = x0 + k * 4, y = Math.min(deckY, k * 1.05); put(new THREE.BoxGeometry(4.2, 1.2, 14), x, y, zb); }
  put(new THREE.BoxGeometry(L - 96, 1.6, 14), x0 + 96 + (L - 96) / 2, deckY, zb);
  const towersX = [x0 + 230, x0 + 560], TH = 120;
  for (const tx of towersX) {
    for (const sz of [-9, 9]) put(new THREE.BoxGeometry(7, TH, 6), tx, TH / 2 - 2, zb + sz);
    put(new THREE.BoxGeometry(7, 10, 24), tx, TH - 6, zb); put(new THREE.BoxGeometry(7, 6, 24), tx, TH * 0.52, zb); put(new THREE.BoxGeometry(9, 4, 26), tx, TH + 1, zb);
  }
  scene.add(new THREE.Mesh(merge(bits), stone));
  const cableMat = new THREE.LineBasicMaterial({ color: 0xc8ccd6 });
  for (const sz of [-8, 8]) {
    const pts = [], add = (xa, ya, xb, yb, sag) => { for (let i = 0; i <= 30; i++) { const t = i / 30, x = xa + (xb - xa) * t, y = ya + (yb - ya) * t - sag * 4 * t * (1 - t); pts.push(new V3(x, y, zb + sz)); if (i % 3 === 0 && y > deckY + 1.5 && x > x0 + 90) cab.push(new V3(x, y, zb + sz), new V3(x, deckY + 0.8, zb + sz)); } };
    add(x0 + 96, deckY + 2, towersX[0], TH, -8); add(towersX[0], TH, towersX[1], TH, TH - deckY - 8); add(towersX[1], TH, x0 + L, deckY + 2, -8);
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cab), cableMat));
  // the far shore: another skyline across the water
  const far = [];
  const shore = (xa, xb, za, zb2, count, hMax) => { for (let i = 0; i < count; i++) { const w = rnd(12, 30), d = rnd(12, 30), h = rnd(15, hMax); far.push(boxGeo(w, h, d, rnd(xa, xb), rnd(za, zb2))); } };
  shore(HALF + 520, HALF + 900, -HALF, HALF, 70, 90); shore(-HALF - 900, -HALF - 360, -HALF, HALF, 60, 70); shore(-HALF, HALF, -HALF - 900, -HALF - 380, 60, 110);
  const landGeo = new THREE.PlaneGeometry(1, 1); landGeo.rotateX(-Math.PI / 2);
  for (const [x, z, w, d] of [[HALF + 720, 0, 460, HALF * 2.6], [-HALF - 630, 0, 600, HALF * 2.6], [0, -HALF - 640, HALF * 2.6, 560]]) { const m = new THREE.Mesh(landGeo, new THREE.MeshLambertMaterial({ color: 0x2c2f38 })); m.scale.set(w, 1, d); m.position.set(x, -0.4, z); scene.add(m); }
  const fm = new THREE.Mesh(merge(far), bldMats[2]); fm.receiveShadow = true; scene.add(fm);
  // a green statue with a torch on a little island in the harbor
  const sx = -HALF * 0.35, sz2 = HALF + 230, green = new THREE.MeshLambertMaterial({ color: 0x5fa38a }), stoneL = new THREE.MeshLambertMaterial({ color: 0x9a927e });
  const add3 = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  add3(new THREE.CylinderGeometry(46, 50, 3, 28), new THREE.MeshLambertMaterial({ color: 0x4f7a3c }), sx, 0, sz2);
  add3(new THREE.CylinderGeometry(16, 16, 8, 8), stoneL, sx, 5, sz2); add3(new THREE.BoxGeometry(12, 26, 12), stoneL, sx, 22, sz2);
  add3(new THREE.CylinderGeometry(2.2, 5.5, 26, 14), green, sx, 48, sz2);
  add3(new THREE.SphereGeometry(2.6, 14, 10), green, sx, 63.5, sz2);
  for (let k = 0; k < 7; k++) { const sp = add3(new THREE.ConeGeometry(0.5, 2.6, 5), green, sx + Math.cos(k * 0.9 - 2.7) * 2.6, 66, sz2 + Math.sin(k * 0.9 - 2.7) * 1.2); sp.rotation.z = -Math.cos(k * 0.9 - 2.7) * 0.6; }
  const arm = add3(new THREE.CylinderGeometry(0.9, 1.1, 12, 8), green, sx + 3.2, 64, sz2); arm.rotation.z = -0.25;
  add3(new THREE.CylinderGeometry(1.3, 0.8, 2.4, 10), new THREE.MeshLambertMaterial({ color: 0xd9a21b }), sx + 4.7, 70.5, sz2);
  add3(new THREE.ConeGeometry(1.2, 3.2, 10), new THREE.MeshBasicMaterial({ color: 0xffc24d }), sx + 4.7, 73.2, sz2);
  add3(new THREE.BoxGeometry(5, 7, 1.2), green, sx - 2.6, 52, sz2 + 2.2).rotation.z = 0.3;
}
let districtNow = '', districtT = 0;
function updateDistrict(dt) {
  districtT -= dt; if (districtT > 0) return; districtT = 0.5;
  const el = $('district'); if (!el) return;
  if (P.inside || cut) { el.classList.remove('on'); return; }
  const d = districtAt(P.pos.x, P.pos.z);
  if (d !== districtNow) { const first = !districtNow; districtNow = d; if (!first) { el.textContent = DISTRICT_NAMES[d]; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2600); } }
}

/* ---------- Street life: restaurants & shops, street lamps, pedestrians ---------- */
const SHOPS = [
  ['PIZZA', '#e3262f', '#fff3c4', 'restaurant'], ['DINER', '#2aa6c9', '#ffffff', 'restaurant'], ['NOODLES', '#ffb000', '#2a0a0a', 'restaurant'],
  ['COFFEE', '#6b3f22', '#ffe9c4', 'restaurant'], ['TACOS', '#2f9e44', '#fff3c4', 'restaurant'], ['SUSHI', '#1d1d1d', '#ff5a5a', 'restaurant'],
  ['BURGERS', '#ff7a1a', '#ffffff', 'restaurant'], ['DELI', '#1e3a8a', '#ffd36b', 'restaurant'], ['BAKERY', '#f6a5c0', '#5a1f33', 'restaurant'],
  ['BODEGA', '#f2f2f2', '#1a1a1a', 'store'], ['GROCERY', '#2f7d4f', '#ffffff', 'store'], ['ELECTRONICS', '#0a4a8a', '#ffffff', 'store'],
  ['COMICS', '#7a2bd1', '#ffe14d', 'comics'], ['ARCADE', '#1a1040', '#39ff88', 'arcade'], ['GYM', '#2a2a30', '#ff7a1a', 'gym'],
  ['CLOTHES', '#f2e6d0', '#8a2b2b', 'clothes'], ['CINEMA', '#5a0a14', '#ffd36b', 'cinema'],
  ['SCIENCE LAB', '#e8f4ff', '#1e3a8a', 'lab'], ['HIGH SCHOOL', '#7a1f2b', '#ffd36b', 'school']
];
const signMats = SHOPS.map(([name, bg, fg]) => new THREE.MeshBasicMaterial({ map: canvasTex(256, 64, g => {
  g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
  g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(6, 6, 244, 52);
  g.fillStyle = fg; g.font = 'bold 40px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const m = g.measureText ? g.measureText(name) : null;
  if (m && m.width > 226) g.font = `bold ${Math.floor(40 * 226 / m.width)}px Bangers, Impact, sans-serif`;
  g.fillText(name, 128, 34);
}) }));
const awningMats = SHOPS.map(s => new THREE.MeshLambertMaterial({ color: new THREE.Color(s[1]) }));
const glassMat = new THREE.MeshBasicMaterial({ color: 0xffcf8a });
const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });
const poolMat = new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,214,150,1)'); r.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }),
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5
});
const DOORS = [];
{
  const signGeos = SHOPS.map(() => []), awnGeos = SHOPS.map(() => []), glassGeos = [], postGeos = [], headGeos = [], poolGeos = [], doorGeos = [];
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new V3(1, 1, 1), eu = new THREE.Euler(0, 0, 0, 'YXZ');
  const bake = (geo, pos, ry, rx = 0) => { const n = geo.index ? geo.toNonIndexed() : geo; eu.set(rx, ry, 0); q.setFromEuler(eu); mtx.compose(pos, q, one); n.applyMatrix4(mtx); return n; };
  const LAB_K = SHOPS.length - 2, SCHOOL_K = SHOPS.length - 1;
  const landmark = (tx, tz, not) => {
    let best = null, bd = Infinity;
    for (const b of buildings) {
      if (b.apt || b === not || b.maxX - b.minX < 10 || b.maxZ - b.minZ < 10) continue;
      const d = Math.hypot((b.minX + b.maxX) / 2 - tx, (b.minZ + b.maxZ) / 2 - tz);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  };
  const labB = landmark(-170, 150), schoolB = landmark(-20, -175, labB);
  for (const b of buildings) {
    if (b.apt) continue;
    let special = b === labB ? LAB_K : b === schoolB ? SCHOOL_K : -1;
    const bx0 = -HALF + cellIdx((b.minX + b.maxX) / 2) * PITCH + STREET / 2, bz0 = -HALF + cellIdx((b.minZ + b.maxZ) / 2) * PITCH + STREET / 2;
    const faces = [
      [b.minX - bx0 < 1.6, -1, 0, b.minX, (b.minZ + b.maxZ) / 2, b.maxZ - b.minZ],
      [bx0 + BLOCK - b.maxX < 1.6, 1, 0, b.maxX, (b.minZ + b.maxZ) / 2, b.maxZ - b.minZ],
      [b.minZ - bz0 < 1.6, 0, -1, (b.minX + b.maxX) / 2, b.minZ, b.maxX - b.minX],
      [bz0 + BLOCK - b.maxZ < 1.6, 0, 1, (b.minX + b.maxX) / 2, b.maxZ, b.maxX - b.minX]
    ];
    for (const [onStreet, nx, nz, fx, fz, len] of faces) {
      const isLab = special >= 0 && onStreet && len >= 7, specialK = special;
      if (isLab) special = -1;
      else if (!onStreet || len < 7 || Math.random() > 0.55) continue;
      const k = isLab ? specialK : (Math.random() * (SHOPS.length - 2)) | 0, w = Math.min(len - 1.5, 11), ry = Math.atan2(nx, nz);
      const at = (out, y) => new V3(fx + nx * out, y, fz + nz * out);
      glassGeos.push(bake(new THREE.BoxGeometry(w, 2.8, 0.1), at(0.06, 1.7), ry));
      signGeos[k].push(isLab ? bake(new THREE.PlaneGeometry(9, 2.25), at(0.14, 5), ry) : bake(new THREE.PlaneGeometry(Math.min(w * 0.75, 7), 1.6), at(0.14, 4.4), ry));
      awnGeos[k].push(bake(new THREE.BoxGeometry(w, 0.12, 2), at(1, 3.35), ry, 0.35));
      doorGeos.push(bake(new THREE.BoxGeometry(1.8, 2.6, 0.16), at(0.14, 1.3), ry));
      DOORS.push({ x: fx + nx * 2.2, z: fz + nz * 2.2, nx, nz, k, b, lobbyRoll: Math.random() < 0.6 });
    }
  }
  for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
    const x0 = -HALF + bx * PITCH + STREET / 2, z0 = -HALF + bz * PITCH + STREET / 2;
    for (const [cx, cz] of [[x0 - 2, z0 - 2], [x0 + BLOCK + 2, z0 + BLOCK + 2]]) {
      postGeos.push(bake(new THREE.BoxGeometry(0.25, 6.5, 0.25), new V3(cx, 3.25, cz), 0));
      headGeos.push(bake(new THREE.BoxGeometry(0.9, 0.3, 0.9), new V3(cx, 6.5, cz), 0));
      poolGeos.push(bake(new THREE.CircleGeometry(4.5, 16), new V3(cx, 0.08, cz), 0, -Math.PI / 2));
    }
  }
  SHOPS.forEach((s, k) => {
    if (signGeos[k].length) scene.add(new THREE.Mesh(merge(signGeos[k]), signMats[k]));
    if (awnGeos[k].length) scene.add(new THREE.Mesh(merge(awnGeos[k]), awningMats[k]));
  });
  if (glassGeos.length) scene.add(new THREE.Mesh(merge(glassGeos), glassMat));
  if (doorGeos.length) scene.add(new THREE.Mesh(merge(doorGeos), new THREE.MeshLambertMaterial({ color: 0x3a2618 })));
  scene.add(new THREE.Mesh(merge(postGeos), new THREE.MeshLambertMaterial({ color: 0x2a2e3a })));
  scene.add(new THREE.Mesh(merge(headGeos), lampMat));
  scene.add(new THREE.Mesh(merge(poolGeos), poolMat));
}
/* ---------- Interiors: one room high above the city, refitted for each kind of place ---------- */
const INT = { x: -220, z: -220, y: 900, w: 30, d: 22, h: 8 };
// the high school is its own building, also floating out of sight above the city
const SCH = { x: 60, z: -220, y: 900 }, XW = -122, ROOMS = {};
const SUBJECT_NAMES = { physics: 'Physics', history: 'History', chemistry: 'Chemistry', english: 'English' };
for (const [k, rx, num, tname] of [['physics', -17, 101, 'Mr. Okafor'], ['history', -47, 102, 'Ms. Brandt'], ['chemistry', -77, 103, 'Dr. Vasquez'], ['english', -107, 104, 'Mr. Lin']])
  ROOMS[k] = { key: k, x: SCH.x + rx, z: SCH.z - 15, y: SCH.y, w: 30, d: 22, num, tname };
let CR = ROOMS.physics;
// chalkboards: a title and a couple of lines in chalk
function drawBoardFor(R, title, lines) {
  const c = R.board.image, g = c.getContext('2d');
  g.fillStyle = '#1f3d2b'; g.fillRect(0, 0, 512, 200);
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 14; g.strokeRect(0, 0, 512, 200);
  g.fillStyle = '#e8efe6'; g.font = 'bold 32px "Barlow Condensed", sans-serif'; g.fillText(title, 28, 58, 456);
  g.font = '26px "Barlow Condensed", sans-serif'; (lines || []).slice(0, 3).forEach((l, i) => g.fillText(l, 40, 102 + i * 34, 440));
  R.board.needsUpdate = true;
}
const schWallMat = new THREE.MeshLambertMaterial({ color: 0xb8a88a });
const intWallMat = new THREE.MeshLambertMaterial({ color: 0xc9b08a });
const intFloorMat = new THREE.MeshLambertMaterial({
  map: (() => { const t = canvasTex(64, 64, g => { g.fillStyle = '#e8e2d6'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#3a3440'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); }); t.repeat.set(10, 7); return t; })()
});
const intSign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), signMats[0]);
INT.exit = new V3(INT.x, INT.y + 1.25, INT.z + INT.d / 2 - 2.5);
const intSets = {}, intLights = [], matCache = {};
const imat = (c, basic) => matCache[c + (basic ? 'b' : 'l')] ||
  (matCache[c + (basic ? 'b' : 'l')] = basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c }));
const NEON = [0xff3ea5, 0x39ff88, 0x2ad1ff, 0xffd34d, 0xff7a1a, 0xa45bff];
const PRODUCT = [0xe3262f, 0x2350c8, 0xffc24d, 0x2f9e44, 0xf2f2f2, 0xff7a1a, 0x9a5fd0];
const SKINS = [0xf1c9a5, 0xc89a7a, 0x8d5e3c, 0x5e3b25], SHIRTS2 = [0xd94f4f, 0x4f7fd9, 0xe0b84a, 0x4fae6a, 0x9a5fd0, 0xe0e0e0, 0x333333, 0xe07a3a];
const PANTS2 = [0x223355, 0x333333, 0x5a4a3a, 0x1e1e24, 0x6b6b74];
const pickOf = a => a[(Math.random() * a.length) | 0];
{
  const { x: X, z: Z, y: Y, w, d, h } = INT, T = 0.8, x0 = X - w / 2, z0 = Z - d / 2, walls = [];
  addSolid(x0 - T, z0 - T, w + 2 * T, d + 2 * T, Y - 1, Y, walls);            // floor slab
  addSolid(x0 - T, z0 - T, w + 2 * T, T, Y, Y + h, walls);                     // back wall
  addSolid(x0 - T, z0 + d, w + 2 * T, T, Y, Y + h, walls);                     // front wall (exit)
  addSolid(x0 - T, z0, T, d, Y, Y + h, walls);                                 // left
  addSolid(x0 + w, z0, T, d, Y, Y + h, walls);                                 // right
  addSolid(x0 - T, z0 - T, w + 2 * T, d + 2 * T, Y + h, Y + h + 1, walls);     // ceiling
  scene.add(new THREE.Mesh(merge(walls), intWallMat));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), intFloorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(X, Y + 0.03, Z); scene.add(floor);
  intSign.position.set(X, Y + 5.6, z0 + 0.06); scene.add(intSign);
  // exit door + sign (always there)
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3, 0.12), imat(0x3a2618)); door.position.set(X, Y + 1.5, z0 + d - 0.06); scene.add(door);
  const exitSign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.08), imat(0x2fd36a, true)); exitSign.position.set(X, Y + 3.5, z0 + d - 0.08); scene.add(exitSign);
  for (const lx of [X - 7, X + 7]) { const l = new THREE.PointLight(0xffe2b8, 1.3, 40, 2); l.position.set(lx, Y + h - 1, Z); scene.add(l); intLights.push(l); }

  const set = name => { const grp = new THREE.Group(); grp.visible = false; scene.add(grp); return (intSets[name] = { grp, solids: [], npcs: [] }); };
  const solid = (s, x, z, sw, sd, y0, y1) => { const b = addSolid(x - sw / 2, z - sd / 2, sw, sd, y0, y1, null); b.off = true; s.solids.push(b); };
  const mk = (s, bw, bh, bd, x, y, z, color, basic, isSolid) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), imat(color, basic)); m.position.set(x, y, z); s.grp.add(m);
    if (isSolid) solid(s, x, z, bw, bd, y - bh / 2, y + bh / 2);
    return m;
  };
  const batch = (s, items, basic) => {
    const by = {};
    for (const [bw, bh, bd, x, y, z, c] of items) (by[c] = by[c] || []).push(new THREE.BoxGeometry(bw, bh, bd).toNonIndexed().translate(x, y, z));
    for (const c in by) s.grp.add(new THREE.Mesh(merge(by[c]), imat(+c, basic)));
  };
  const npc = (s, x, z, ry, sit, lift = 0) => {
    const f = makeFigure({ body: 0x888888, legs: 0x333333, head: 0xc89a7a, boots: 0x111111 });
    f.g.position.set(x, Y + 1.25 + lift, z); f.g.rotation.y = ry;
    if (sit) { f.L.legL.rotation.x = f.L.legR.rotation.x = -1.45; f.L.armL.rotation.x = f.L.armR.rotation.x = -0.9; }
    s.grp.add(f.g); s.npcs.push(f); return f;
  };

  // restaurant: counter, kitchen pass, tables of diners
  {
    const s = set('restaurant');
    mk(s, w - 8, 1.3, 1.6, X, Y + 0.65, z0 + 2.3, 0x5a3b26, false, true);
    mk(s, w - 7.6, 0.15, 1.9, X, Y + 1.37, z0 + 2.3, 0xd8d8dc);
    mk(s, w - 10, 2.2, 0.1, X, Y + 2.6, z0 + 0.05, 0x9aa0a8);
    const top = new THREE.CylinderGeometry(1.2, 1.2, 0.12, 18);
    for (const tx of [x0 + 6, x0 + 15, x0 + 24]) for (const tz of [z0 + 8, z0 + 14]) {
      const t = new THREE.Mesh(top, imat(0xe9e4da)); t.position.set(tx, Y + 1.2, tz); s.grp.add(t);
      mk(s, 0.25, 1.2, 0.25, tx, Y + 0.6, tz, 0x444444); solid(s, tx, tz, 2, 2, Y, Y + 1.25);
      for (const sd of [-1, 1]) { mk(s, 0.8, 0.9, 0.8, tx + sd * 2, Y + 0.45, tz, 0x8a2b2b); npc(s, tx + sd * 2, tz, -sd * Math.PI / 2, true); }
    }
    npc(s, X + 4, z0 + 0.9, 0);
  }
  // store: aisles of products, fridge wall, checkout
  {
    const s = set('store'), items = [];
    for (const sx of [X - 10, X - 5, X + 5, X + 10]) {
      mk(s, 1.2, 2.7, 11, sx, Y + 1.35, z0 + 9.5, 0xcfd3da, false, true);
      for (const side of [-1, 1]) for (const ly of [0.55, 1.35, 2.15]) for (let i = 0; i < 9; i++)
        if (Math.random() < 0.85) items.push([0.4, 0.6, 0.9, sx + side * 0.8, Y + ly + 0.3, z0 + 4.6 + i * 1.2, pickOf(PRODUCT)]);
    }
    batch(s, items);
    mk(s, w - 4, 3.2, 0.9, X, Y + 1.6, z0 + 0.5, 0xbfe6ff, true);
    for (let i = -6; i <= 6; i++) mk(s, 0.12, 3.2, 1, X + i * 2, Y + 1.6, z0 + 0.5, 0x8a9aaa);
    mk(s, 5, 1.3, 1.6, X - 9, Y + 0.65, z0 + 18.5, 0x2a4a6a, false, true);
    mk(s, 0.8, 0.6, 0.6, X - 10, Y + 1.6, z0 + 18.5, 0x222222);
    npc(s, X - 9, z0 + 20.2, Math.PI);
    npc(s, X - 7.5, z0 + 8, Math.PI / 2); npc(s, X + 7.5, z0 + 11, -Math.PI / 2); npc(s, X + 1, z0 + 2.6, Math.PI);
  }
  // comic shop: covers on the walls, display tables, glass counter
  {
    const s = set('comics'), covers = [], stacks = [];
    for (const side of [-1, 1]) {
      mk(s, 0.3, 4.2, 16.5, X + side * (w / 2 - 0.25), Y + 2.9, z0 + 10.3, 0x3a2618);
      for (let i = 0; i < 15; i++) for (let r = 0; r < 3; r++)
        covers.push([0.06, 1.0, 0.75, X + side * (w / 2 - 0.45), Y + 1.6 + r * 1.3, z0 + 3 + i * 1.05, pickOf(PRODUCT.concat(NEON))]);
    }
    for (const tx of [X - 7, X, X + 7]) {
      mk(s, 3.5, 1.1, 2, tx, Y + 0.55, z0 + 9, 0x5a3b26, false, true);
      for (let i = 0; i < 6; i++) { const hh = 0.12 + Math.random() * 0.4; stacks.push([0.8, hh, 1, tx - 1.25 + (i % 3) * 1.25, Y + 1.1 + hh / 2, z0 + 8.5 + ((i / 3) | 0), pickOf(PRODUCT)]); }
    }
    batch(s, covers); batch(s, stacks);
    mk(s, 8, 1.2, 1.4, X + 6, Y + 0.6, z0 + 17, 0x9fd8ff, false, true);
    npc(s, X + 6, z0 + 18.6, Math.PI);
    npc(s, X - 12.6, z0 + 7, -Math.PI / 2); npc(s, X + 12.6, z0 + 12, Math.PI / 2); npc(s, X + 1, z0 + 10.6, Math.PI);
  }
  // arcade: rows of glowing cabinets, neon strips, dark carpet
  {
    const s = set('arcade');
    mk(s, w, 0.04, d, X, Y + 0.05, Z, 0x1a1030);
    const cab = (x, z, ry) => {
      const g = new THREE.Group(); g.position.set(x, Y, z); g.rotation.y = ry; s.grp.add(g);
      const add = (bw, bh, bd, px, py, pz, c, basic) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), imat(c, basic)); m.position.set(px, py, pz); g.add(m); };
      add(1.4, 2.6, 1.2, 0, 1.3, 0, 0x22123a);
      add(1.0, 0.75, 0.05, 0, 1.75, 0.62, pickOf(NEON), true);
      add(1.4, 0.35, 0.1, 0, 2.45, 0.62, pickOf(NEON), true);
      add(1.2, 0.15, 0.5, 0, 1.05, 0.8, 0x111111);
      solid(s, x, z, 1.4, 1.4, Y, Y + 2.6);
    };
    for (let i = 0; i < 8; i++) cab(x0 + 3 + i * 3.4, z0 + 1.2, 0);
    for (let i = 0; i < 4; i++) { cab(x0 + 5 + i * 3.4, z0 + 10, Math.PI); cab(x0 + 5 + i * 3.4, z0 + 11.4, 0); }
    for (let i = 0; i < 3; i++) cab(x0 + w - 1.2, z0 + 6 + i * 3.4, -Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      mk(s, w, 0.15, 0.15, X, Y + 6.4 - i * 0.45, z0 + 0.2, NEON[i], true);
      mk(s, 0.15, 0.15, d, x0 + 0.2, Y + 6.4 - i * 0.45, Z, NEON[i + 1], true);
    }
    npc(s, x0 + 3 + 3.4, z0 + 2.8, Math.PI); npc(s, x0 + 3 + 4 * 3.4, z0 + 2.8, Math.PI); npc(s, x0 + 3 + 6 * 3.4, z0 + 2.8, Math.PI);
    npc(s, x0 + 5 + 3.4, z0 + 8.4, 0); npc(s, x0 + 5 + 2 * 3.4, z0 + 13, Math.PI);
  }
  // gym: treadmills, benches, punching bags, mirror wall
  {
    const s = set('gym');
    mk(s, w, 0.04, d, X, Y + 0.05, Z, 0x1d1f26);
    for (let i = 0; i < 6; i++) {
      const tx = x0 + 3 + i * 4.5;
      mk(s, 1.2, 0.4, 2.6, tx, Y + 0.2, z0 + 2.6, 0x2a2a30, false, true);
      mk(s, 1.2, 1.2, 0.15, tx, Y + 1.4, z0 + 1.3, 0x55555f);
      mk(s, 0.9, 0.5, 0.1, tx, Y + 1.9, z0 + 1.38, 0x2ad1ff, true);
      if (i % 2 === 0) npc(s, tx, z0 + 2.8, Math.PI, false, 0.4);
    }
    for (let i = 0; i < 3; i++) {
      const bx = x0 + 6 + i * 7, bz = z0 + 10;
      mk(s, 0.8, 0.6, 2.4, bx, Y + 0.3, bz, 0x8a1c1c, false, true);
      mk(s, 3, 0.1, 0.1, bx, Y + 1.5, bz - 0.9, 0xb0b0b8);
      mk(s, 0.15, 0.9, 0.9, bx - 1.4, Y + 1.5, bz - 0.9, 0x111111); mk(s, 0.15, 0.9, 0.9, bx + 1.4, Y + 1.5, bz - 0.9, 0x111111);
      mk(s, 0.15, 1.5, 0.15, bx - 1.1, Y + 0.75, bz - 0.9, 0x55555f); mk(s, 0.15, 1.5, 0.15, bx + 1.1, Y + 0.75, bz - 0.9, 0x55555f);
      if (i !== 1) npc(s, bx + 1.6, bz, -Math.PI / 2);
    }
    const bagGeo = new THREE.CylinderGeometry(0.55, 0.55, 2.4, 14);
    for (const bx of [x0 + 5, x0 + 25]) {
      const bag = new THREE.Mesh(bagGeo, imat(0xb3131c)); bag.position.set(bx, Y + 2.6, z0 + 16); s.grp.add(bag);
      mk(s, 0.08, 4.2, 0.08, bx, Y + 5.9, z0 + 16, 0x888888);
      solid(s, bx, z0 + 16, 1.1, 1.1, Y + 1.4, Y + 3.8);
    }
    npc(s, x0 + 5, z0 + 17.6, Math.PI);
    mk(s, 0.05, 3.5, 16, x0 + 0.1, Y + 2.2, Z, 0xa8c8e0, true);
    mk(s, 1, 1, 8, x0 + w - 1, Y + 0.5, z0 + 9, 0x2a2a30, false, true);
    const bells = [];
    for (let i = 0; i < 8; i++) bells.push([0.7, 0.3, 0.3, x0 + w - 1, Y + 1.15, z0 + 5.6 + i * 0.95, 0x111111]);
    batch(s, bells);
  }
  // clothing store: racks of clothes, mannequins on a platform, register
  {
    const s = set('clothes'), hangs = [];
    for (const [rx, rz] of [[X - 9, z0 + 5], [X - 9, z0 + 11], [X + 9, z0 + 5], [X + 9, z0 + 11], [X - 3, z0 + 3.5], [X + 3, z0 + 3.5]]) {
      mk(s, 5, 0.1, 0.1, rx, Y + 2.6, rz, 0xb0b0b8);
      mk(s, 0.1, 2.6, 0.1, rx - 2.5, Y + 1.3, rz, 0xb0b0b8); mk(s, 0.1, 2.6, 0.1, rx + 2.5, Y + 1.3, rz, 0xb0b0b8);
      const c = pickOf(PRODUCT.concat(NEON));
      for (let i = 0; i < 9; i++) hangs.push([0.12, 1.5, 1.1, rx - 2.1 + i * 0.52, Y + 1.8, rz, Math.random() < 0.5 ? c : pickOf(PRODUCT)]);
      solid(s, rx, rz, 5, 1.2, Y, Y + 2.7);
    }
    batch(s, hangs);
    mk(s, 8, 0.4, 2, X, Y + 0.2, z0 + 15, 0xe8e2d6, false, true);
    for (const mx of [X - 2.5, X, X + 2.5]) {
      const f = npc(s, mx, z0 + 15, 0, false, 0.4); f.manneq = true;
      f.head.color.setHex(0xf2f2f2); f.body.color.setHex(pickOf(PRODUCT)); f.legs.color.setHex(pickOf(PANTS2));
    }
    mk(s, 0.05, 3.5, 3, x0 + w - 0.1, Y + 2, z0 + 16, 0xa8c8e0, true);
    mk(s, 4, 1.3, 1.4, X + 10, Y + 0.65, z0 + 18, 0xe8e2d6, false, true);
    npc(s, X + 10, z0 + 19.6, Math.PI);
    npc(s, X - 9, z0 + 7, Math.PI); npc(s, X + 9, z0 + 13, 0);
  }
  // science lab: benches, glowing beakers, scientists, and the spider exhibit
  {
    const s = set('lab');
    mk(s, w, 0.04, d, X, Y + 0.05, Z, 0x9aa4b0);
    for (const bx of [X - 8, X + 8]) for (const bz of [z0 + 9, z0 + 14]) {
      mk(s, 5, 1.1, 1.8, bx, Y + 0.55, bz, 0xf2f4f7, false, true);
      mk(s, 5.2, 0.1, 2, bx, Y + 1.15, bz, 0x2a3240);
      mk(s, 0.3, 0.5, 0.3, bx - 1.5, Y + 1.45, bz, 0x39ff88, true);
      mk(s, 0.3, 0.6, 0.3, bx, Y + 1.5, bz - 0.3, 0x2ad1ff, true);
      mk(s, 0.25, 0.4, 0.25, bx + 1.4, Y + 1.4, bz + 0.2, 0xff3ea5, true);
      npc(s, bx, bz + 1.6, Math.PI).coat = true;
    }
    mk(s, 2.4, 1.2, 2.4, X, Y + 0.6, z0 + 3.5, 0x2a3240, false, true);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 2), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.25, depthWrite: false }));
    glass.position.set(X, Y + 1.95, z0 + 3.5); s.grp.add(glass);
    const spider = new THREE.Group();
    const sb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), imat(0x111111)); sb.scale.set(1, 0.7, 1.3); spider.add(sb);
    const sr = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), imat(0xe3262f, true)); sr.position.set(0, 0.1, 0.02); spider.add(sr);
    for (let i = 0; i < 8; i++) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.03), imat(0x111111));
      const side = i < 4 ? -1 : 1, a = ((i % 4) - 1.5) * 0.45;
      leg.position.set(side * 0.2, -0.02, Math.sin(a) * 0.12); leg.rotation.set(0, side * a, side * -0.4); spider.add(leg);
    }
    spider.position.set(X, Y + 1.3, z0 + 3.5); s.grp.add(spider);
    INT.spider = spider; INT.spiderHome = spider.position.clone();
    INT.labCase = new V3(X, Y + 1.25, z0 + 6.2);
    const dna = canvasTex(256, 128, g => {
      g.fillStyle = '#0a1a2e'; g.fillRect(0, 0, 256, 128);
      for (let x = 0; x < 256; x += 4) {
        const y1 = 64 + Math.sin(x / 16) * 40, y2 = 64 - Math.sin(x / 16) * 40;
        g.fillStyle = '#2ad1ff'; g.fillRect(x, y1, 3, 3); g.fillStyle = '#39ff88'; g.fillRect(x, y2, 3, 3);
        if (x % 16 === 0) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, Math.min(y1, y2), 1, Math.abs(y1 - y2)); }
      }
    });
    for (const sx of [X - 9, X + 9]) { const scr = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ map: dna })); scr.position.set(sx, Y + 3, z0 + 0.1); s.grp.add(scr); }
  }
  // high school: its own building (hallway, classroom, principal's office, bathroom, cafeteria, gym)
  set('school');
  {
    const { x: SX, z: SZ } = SCH, T = 0.8, walls = [];
    const s = { grp: new THREE.Group(), solids: [], npcs: [] }; scene.add(s.grp); SCH.set = s;
    const sol = (x0, z0, sw, sd, y0, y1, list) => addSolidAll(SX + x0, SZ + z0, sw, sd, y0, y1, list);
    const solid2 = (x, z, sw, sd, y0, y1) => addSolidAll(x - sw / 2, z - sd / 2, sw, sd, y0, y1, null);
    const mk2 = (bw, bh, bd, x, y, z, color, basic, isSolid) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), imat(color, basic)); m.position.set(x, y, z); s.grp.add(m);
      if (isSolid) solid2(x, z, bw, bd, y - bh / 2, y + bh / 2);
      return m;
    };
    const rk = (bw, bh, bd, rx, y, rz, color, basic, isSolid) => mk2(bw, bh, bd, SX + rx, y, SZ + rz, color, basic, isSolid);
    const person = (rx, rz, ry, sit, cols, who, lines) => {
      const f = npc(s, SX + rx, SZ + rz, ry, sit);
      if (cols) { f.body.color.setHex(cols[0]); f.legs.color.setHex(cols[1]); f.head.color.setHex(cols[2]); f.who = who; f.lines = lines; }
      else f.student = true;
      return f;
    };
    // shell, hallway walls with doorways, room dividers
    sol(XW - T, -26 - T, 32 - XW + 2 * T, 52 + 2 * T, Y - 1, Y, walls);
    sol(XW - T, -26 - T, 32 - XW + 2 * T, 52 + 2 * T, Y + h, Y + h + 1, walls);
    sol(XW - T, -26 - T, 32 - XW + 2 * T, T, Y, Y + h, walls);
    sol(XW - T, 26, 32 - XW + 2 * T, T, Y, Y + h, walls);
    sol(XW - T, -26, T, 52, Y, Y + h, walls);
    sol(32, -26, T, 52, Y, Y + h, walls);
    const wallX = (rz, xa, xb, gaps) => {
      let x = xa;
      for (const g of gaps.concat([xb + 1.5])) {
        const e = Math.min(g - 1.5, xb);
        if (e > x) sol(x, rz - T / 2, e - x, T, Y, Y + h, walls);
        if (g <= xb) sol(g - 1.5, rz - T / 2, 3, T, Y + 3.4, Y + h, walls);
        x = g + 1.5;
      }
    };
    wallX(-4, XW, 32, [-107, -77, -47, -17, 5, 22]);
    wallX(4, XW, 32, [-99, -54, -16, 16]);
    for (const dx of [-92, -62, -32]) sol(dx - T / 2, -26, T, 22, Y, Y + h, walls);
    for (const dx of [-77, -32]) sol(dx - T / 2, 4, T, 22, Y, Y + h, walls);
    sol(-2 - T / 2, -26, T, 22, Y, Y + h, walls); sol(12 - T / 2, -26, T, 22, Y, Y + h, walls); sol(-T / 2, 4, T, 22, Y, Y + h, walls);
    scene.add(new THREE.Mesh(merge(walls), schWallMat));
    // floors
    const tile = (a, b, n) => canvasTex(64, 64, g => { g.fillStyle = a; g.fillRect(0, 0, 64, 64); g.fillStyle = b; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) g.fillRect(i * 64 / n, j * 64 / n, 64 / n, 64 / n); });
    const wood = (a, b) => canvasTex(128, 128, g => { g.fillStyle = a; g.fillRect(0, 0, 128, 128); g.fillStyle = b; for (let i = 0; i < 8; i++) { g.fillRect(0, i * 16, 128, 1); g.fillRect(((i * 37) % 128), i * 16, 1, 16); } });
    const floor = (rx0, rz0, fw, fd, tex, ru, rv) => {
      tex.repeat.set(ru, rv);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd, Math.ceil(fw / 4), Math.ceil(fd / 4)), new THREE.MeshLambertMaterial({ map: tex, color: 0xb0b0b0 }));
      m.rotation.x = -Math.PI / 2; m.position.set(SX + rx0 + fw / 2, Y + 0.03, SZ + rz0 + fd / 2); s.grp.add(m);
    };
    floor(XW, -4, 32 - XW, 8, tile('#dcd5c2', '#3f6b4f', 2), (32 - XW) / 4, 2);
    floor(-2, -26, 14, 22, tile('#2e4a7a', '#2a4370', 8), 3, 5);
    floor(12, -26, 20, 22, tile('#c3ccd4', '#9eabb8', 4), 10, 11);
    floor(-32, 4, 32, 22, tile('#e6e1d3', '#c24b3b', 2), 8, 5.5);
    floor(0, 4, 32, 22, canvasTex(512, 352, g => {
      g.fillStyle = '#c9965a'; g.fillRect(0, 0, 512, 352);
      g.fillStyle = 'rgba(90,55,25,.25)'; for (let y = 0; y < 352; y += 11) g.fillRect(0, y, 512, 1);
      g.strokeStyle = '#f4f0e8'; g.lineWidth = 4; g.strokeRect(16, 16, 480, 320);
      g.beginPath(); g.moveTo(256, 16); g.lineTo(256, 336); g.stroke();
      g.beginPath(); g.arc(256, 176, 44, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#2f5a8a'; for (const x of [16, 496]) { g.beginPath(); g.arc(x, 176, 90, x < 100 ? -Math.PI / 2 : Math.PI / 2, x < 100 ? Math.PI / 2 : Math.PI * 1.5); g.stroke(); }
      g.fillStyle = '#2f5a8a'; g.font = 'bold 40px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('HAWKS', 256, 190);
    }), 1, 1);
    // lights: four warm lamps plus glowing ceiling panels
    SCH.lights = [];
    for (const [lx, lz] of [[-17, -15], [17, -15], [-16, 15], [16, 15], [-62, -15], [-107, -15], [-77, 15]]) { const l = new THREE.PointLight(0xffeccc, 0.55, 40, 2); l.position.set(SX + lx, Y + h - 1, SZ + lz); scene.add(l); SCH.lights.push(l); }
    const panels = [];
    for (let rx = XW + 6; rx <= 28; rx += 8) panels.push([3, 0.1, 1.2, SX + rx, Y + h - 0.06, SZ, 0xfff6e0]);
    for (const [rx, rz] of [[-24, -15], [-10, -15], [5, -15], [22, -15], [-24, 15], [-8, 15], [8, 15], [24, 15], [-54, -15], [-40, -15], [-84, -15], [-70, -15], [-114, -15], [-100, -15], [-66, 15], [-48, 15], [-110, 15], [-90, 15]]) panels.push([3, 0.1, 3, SX + rx, Y + h - 0.06, SZ + rz, 0xfff6e0]);
    batch(s, panels, true);
    const sign = (text, rx, rz, face, wpx = 256, ww = 4, hh = 1, bg = '#1b2a4a', fg = '#eef1ff', y = Y + 4.3) => {
      const tex = canvasTex(wpx, Math.round(wpx * hh / ww), g => {
        g.fillStyle = bg; g.fillRect(0, 0, wpx, wpx * hh / ww); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `bold ${Math.round(wpx * hh / ww * 0.5)}px "Barlow Condensed", sans-serif`; g.fillText(text, wpx / 2, wpx * hh / ww / 2, wpx - 12);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(SX + rx, y, SZ + rz); m.rotation.y = face; s.grp.add(m);
    };

    // ---- hallway: lockers, posters, trophy case, front doors ----
    const lockers = [], runs = (gaps) => { const out = []; let a = XW + 0.6; for (const g of gaps.concat([99])) { const b = Math.min(g - 2, 28); if (b > a) out.push([a, b]); a = g + 2; } return out; };
    for (const [side, gaps] of [[-1, [-107, -77, -47, -17, 5, 22]], [1, [-99, -54, -16, 16]]]) {
      const lz = side * 3.25;
      for (const [a, b] of runs(gaps)) {
        let i = 0;
        for (let x = a + 0.45; x + 0.45 <= b; x += 0.95, i++) lockers.push([0.9, 3, 0.7, SX + x, Y + 1.5, SZ + lz, side < 0 ? (i % 2 ? 0x2f5a8a : 0x2a5180) : (i % 2 ? 0x8a2b2b : 0x7d2626)]);
        sol(a, lz - 0.35, b - a, 0.7, Y, Y + 3);
      }
    }
    batch(s, lockers);
    sign('GO HAWKS!', -6, -3.55, 0, 512, 10, 1.6, '#8a2b2b', '#ffd34d', Y + 5.2);
    sign('NO RUNNING IN THE HALLS', 12, 3.55, Math.PI, 512, 7, 1.1, '#f4efe2', '#8a2b2b', Y + 5.1);
    sign('VOTE DANNY FOR CLASS PRESIDENT', -26, 3.55, Math.PI, 512, 8, 1.2, '#2f5a8a', '#ffffff', Y + 5.1);
    sign('SCIENCE FAIR FRIDAY', 14, -3.55, 0, 512, 6, 1.1, '#2f9e44', '#ffffff', Y + 5.1);
    for (const R of Object.values(ROOMS)) sign(`ROOM ${R.num} · ${SUBJECT_NAMES[R.key].toUpperCase()}`, R.x - SX, -3.55, 0, 256, 4.6, 0.8);
    sign('LIBRARY', -54, 3.55, Math.PI, 256, 4, 0.8); sign('COMPUTER LAB', -99, 3.55, Math.PI, 256, 4.6, 0.8);
    sign('HOMECOMING DANCE · SATURDAY', -84, 3.55, Math.PI, 512, 8, 1.1, '#9a5fd0', '#ffffff', Y + 5.1);
    sign('QUIET PLEASE · STUDY HARD', -70, -3.55, 0, 512, 7, 1.1, '#f4efe2', '#2f5a8a', Y + 5.1);
    sign('PRINCIPAL', 5, -3.55, 0, 256, 4, 0.8);
    sign('RESTROOM', 22, -3.55, 0, 256, 4, 0.8);
    sign('CAFETERIA', -16, 3.55, Math.PI, 256, 4, 0.8);
    sign('GYM', 16, 3.55, Math.PI, 256, 4, 0.8);
    const trophies = [];
    batch(s, trophies, true);
    for (const dz of [-0.8, 0.8]) { rk(0.12, 3.2, 1.55, XW + 0.06, Y + 1.6, dz, 0x3a2618); rk(0.14, 1.2, 0.9, XW + 0.08, Y + 2.2, dz, 0xbfe6ff, true); }
    rk(0.08, 0.5, 1.6, XW + 0.1, Y + 3.6, 0, 0x2fd36a, true);
    SCH.exit = new V3(SX + XW + 2, Y + 1.25, SZ); SCH.entry = new V3(SX + XW + 3, Y + 1.25, SZ);
    person(XW + 2.5, 2.2, Math.PI / 2, false, [0x1e2a44, 0x1e2030, 0x8d5e3c], 'Security guard', ['Morning. Keep it moving.', 'Nobody leaves during class. Not on my watch.', 'Saw the spider guy on the news. Wild, huh?']);
    person(-8, -2.2, Math.PI); person(9, 2.2, 0); person(25, -2.2, Math.PI); person(-58, 2.2, 0); person(-88, -2.2, Math.PI); person(-112, 2.2, 0);
    // hall monitor with a sash and a cone of vision (shown while you sneak)
    const mon = person(-26, 0.4, Math.PI / 2, false, [0x4f7fd9, 0x333333, 0xf1c9a5], 'Hall monitor', ['Walk, do not run!', 'Hall pass? ...Oh, it is between classes. Carry on.', 'I see everything in these halls. Everything.']);
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.56), imat(0xffd34d)); sash.position.y = 0.3; sash.rotation.z = 0.7; mon.g.add(sash);
    const coneGeo = new THREE.CircleGeometry(10, 20, -0.5, 1); coneGeo.rotateX(-Math.PI / 2); coneGeo.rotateY(-Math.PI / 2);
    const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.42, depthWrite: false }));
    cone.position.y = -1.17; cone.visible = false; mon.g.add(cone);
    SCH.mon = { f: mon, i: 0, wait: 1, look: 0 }; SCH.cone = cone;

    // ---- classrooms: one per subject, each with its own teacher, board and decorations ----
    const TEACH = {
      physics: { cols: [0x6b4a8a, 0x3a3a44, 0x5e3b25], lines: ['Physics is everywhere. Even on the swing set.', 'Did you know a falling object speeds up by 9.8 meters per second, every second?', 'Ask me about pendulums. Actually, please do. Nobody ever does.'] },
      history: { cols: [0x2f5a3a, 0x3a3a44, 0xf1c9a5], lines: ['Those who forget history... have a quiz on Friday.', 'This city has been rebuilt more times than you would think.', 'Ask me about the bridge of 1883. I dare you.'] },
      chemistry: { cols: [0xf4f6fa, 0x2a2e36, 0xc89a7a], lines: ['Goggles. On. Always.', 'Chemistry is just cooking, but with more paperwork.', 'If something in here starts fizzing, back away slowly.'] },
      english: { cols: [0x8a5a2a, 0x2a2e36, 0xe0b08a], lines: ['Every person is the hero of their own story.', 'Have you finished the reading? Be honest.', 'Words can change the world. So can a well-placed comma.'] }
    };
    const wallArt = (R, side, w2, h2, z, draw) => {
      const tex = canvasTex(256, Math.round(256 * h2 / w2), draw);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), new THREE.MeshBasicMaterial({ map: tex }));
      m.position.set(R.x + side * (R.w / 2 - 0.06), Y + 3.4, z); m.rotation.y = -side * Math.PI / 2; s.grp.add(m);
    };
    const buildRoom = R => {
      const X = R.x, z0 = R.z - R.d / 2, cw = R.w, lab = R.key === 'chemistry', T2 = TEACH[R.key];
      floor(X - SX - 15, -26, 30, 22, lab ? tile('#d8dde2', '#b9c2cb', 4) : wood(R.key === 'english' ? '#8a5a3a' : '#a5784c', '#6a4530'), lab ? 10 : 5, lab ? 7 : 4);
      const board = canvasTex(512, 200, () => {});
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), new THREE.MeshBasicMaterial({ map: board })); bm.position.set(X - 2, Y + 3.2, z0 + 0.08); s.grp.add(bm); R.board = board;
      mk2(4, 1.1, 1.6, X + 9, Y + 0.55, z0 + 3.5, lab ? 0x22262c : 0x5a3b26, false, true);
      R.teacher = person(X - SX + 6.5, -23, 0, false, T2.cols, R.tname, T2.lines);
      if (R.key === 'chemistry') R.teacher.hair && (R.teacher.hair.mat.color.setHex(0x111111));
      const deco = [];
      if (R.key === 'physics') {
        for (const side of [-1, 1]) for (let i = 0; i < 9; i++) deco.push([0.8, 3, 1.45, X + side * (cw / 2 - 0.45), Y + 1.5, z0 + 4 + i * 1.55, side < 0 ? 0x2f5a8a : 0x8a2b2b]);
        mk2(0.15, 3.4, 0.15, X + 12.5, Y + 1.7, z0 + 18, 0x555a66); mk2(2.2, 0.12, 0.12, X + 11.5, Y + 3.4, z0 + 18, 0x555a66);
        R.bob = mk2(0.5, 0.5, 0.5, X + 10.6, Y + 1.6, z0 + 18, 0xffcc33);
        R.str = mk2(0.03, 1.7, 0.03, X + 10.6, Y + 2.5, z0 + 18, 0xdddddd);
      } else if (R.key === 'history') {
        wallArt(R, -1, 9, 4.5, z0 + 11, g => {
          g.fillStyle = '#e8dcb8'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#7fa8c9'; g.fillRect(0, 70, 256, 58);
          g.fillStyle = '#9ab07a'; g.beginPath(); g.moveTo(20, 70); g.lineTo(90, 30); g.lineTo(150, 60); g.lineTo(230, 40); g.lineTo(256, 70); g.fill();
          g.fillStyle = '#3a2a1a'; g.font = 'bold 18px "Barlow Condensed", sans-serif'; g.fillText('OUR CITY · 1625', 70, 22);
        });
        wallArt(R, 1, 11, 2.2, z0 + 11, g => {
          g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 256, 51); g.fillStyle = '#5a3b26'; g.fillRect(8, 24, 240, 3);
          g.font = 'bold 12px "Barlow Condensed", sans-serif'; [['1625', 10], ['1883', 70], ['1931', 130], ['TODAY', 200]].forEach(([t, x]) => { g.fillRect(x + 10, 18, 3, 14); g.fillText(t, x, 46); });
        });
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), imat(0x3a7ac9)); globe.position.set(X + 9.6, Y + 1.65, z0 + 3.4); s.grp.add(globe);
        for (let i = 0; i < 6; i++) deco.push([0.7, 1.4, 1.2, X + 14.2, Y + 0.7, z0 + 6 + i * 2.4, 0x7a5a3a]);
      } else if (R.key === 'chemistry') {
        wallArt(R, -1, 9, 4.5, z0 + 11, g => {
          g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, 256, 128);
          for (let r = 0; r < 7; r++) for (let c = 0; c < 18; c++) if (r > 0 || c === 0 || c === 17) { g.fillStyle = ['#ff9a9a', '#ffd36b', '#9ad0ff', '#a8e6a1', '#d6b3ff'][(r + c) % 5]; g.fillRect(4 + c * 13.8, 14 + r * 15.5, 12, 14); }
          g.fillStyle = '#1a1a1a'; g.font = 'bold 11px "Barlow Condensed", sans-serif'; g.fillText('PERIODIC TABLE OF THE ELEMENTS', 70, 10);
        });
        mk2(1.6, 3.2, 3.4, X + 13.9, Y + 1.6, z0 + 17, 0xc9ced6, false, true); mk2(0.05, 1.4, 3, X + 13.08, Y + 2.2, z0 + 17, 0xbfe6ff, true);
        mk2(1.2, 1.1, 5, X + 14.2, Y + 0.55, z0 + 9, 0x22262c, false, true);
      } else {
        for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
          deco.push([0.8, 3.4, 3.4, X + side * (cw / 2 - 0.45), Y + 1.7, z0 + 6 + i * 3.6, 0x5a3b26]);
          for (let sh = 0; sh < 4; sh++) for (let b = 0; b < 6; b++) deco.push([0.5, 0.6, 0.42, X + side * (cw / 2 - 0.9), Y + 0.55 + sh * 0.8, z0 + 4.6 + i * 3.6 + b * 0.5, pickOf(PRODUCT)]);
        }
        wallArt(R, 1, 5, 2, z0 + 2.6, g => { g.fillStyle = '#2a3a5a'; g.fillRect(0, 0, 256, 102); g.fillStyle = '#ffd36b'; g.font = 'bold 30px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('WORDS ARE POWER', 128, 62); });
        mk2(8, 0.04, 5, X + 8, Y + 0.06, z0 + 15, 0x8a2b2b);
      }
      batch(s, deco);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const dx = X - 7.5 + c * 5, dz = z0 + 7 + r * 3.2;
        if (lab) {
          mk2(2.6, 0.14, 1.4, dx, Y + 1.15, dz, 0x1e2126); mk2(2.4, 1.05, 1.2, dx, Y + 0.55, dz, 0xc9ced6);
          const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.38, 10), new THREE.MeshLambertMaterial({ color: pickOf([0x39ff88, 0x2ad1ff, 0xff6ad5, 0xffd36b]), transparent: true, opacity: 0.8 }));
          bk.position.set(dx + 0.7, Y + 1.42, dz - 0.2); s.grp.add(bk);
          solid2(dx, dz, 2.6, 1.4, Y, Y + 1.22);
        } else {
          mk2(2, 0.12, 1.2, dx, Y + 1.15, dz, 0xc9a26a); mk2(0.15, 1.1, 0.15, dx, Y + 0.55, dz, 0x555555);
          solid2(dx, dz, 2, 1.2, Y, Y + 1.2);
        }
        mk2(1, 0.8, 1, dx, Y + 0.4, dz + 1.1, 0x2f5a8a);
        if (r === 0 && c === 1) R.seat = new V3(dx, Y + 1.25, dz + 1.3);
        else if (!(r === 0 && c === 2)) { const f = npc(s, dx, dz + 1.1, Math.PI, true); f.student = true; f.room = R.key; (R.students = R.students || []).push(f); }
      }
      R.door = new V3(X, Y + 1.25, z0 + 20);
      drawBoardFor(R, SUBJECT_NAMES[R.key], ['Welcome to room ' + R.num, R.tname]);
    };
    for (const R of Object.values(ROOMS)) buildRoom(R);

    // ---- library and computer lab (south side of the west wing) ----
    floor(-77, 4, 45, 22, tile('#3a5a4a', '#355447', 8), 9, 4);
    floor(XW, 4, -77 - XW, 22, tile('#cfd4da', '#b8bec6', 4), 9, 4);
    const shelves = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 2; i++) {
      const x0 = -73 + i * 16, z = 12 + row * 4.5;
      shelves.push([10, 3.2, 0.9, SX + x0 + 5, Y + 1.6, SZ + z, 0x5a3b26]);
      for (let k = 0; k < 18; k++) for (const sz of [-0.5, 0.5]) shelves.push([0.45, 0.6 + (k % 3) * 0.08, 0.3, SX + x0 + 0.6 + k * 0.52, Y + 0.6 + ((k * 7) % 3) * 0.95, SZ + z + sz * 0.6, pickOf(PRODUCT)]);
      sol(x0, z - 0.45, 10, 0.9, Y, Y + 3.2);
    }
    batch(s, shelves);
    for (const tx of [-66, -48]) { rk(5, 0.14, 2.2, tx, Y + 1.1, 7.6, 0x8a6a4a); rk(4.6, 1, 0.2, tx, Y + 0.55, 7.6, 0x555555); sol(tx - 2.5, 6.5, 5, 2.2, Y, Y + 1.15); }
    person(-38, 22, Math.PI, false, [0x9a5fd0, 0x2a2e36, 0x8d5e3c], 'Librarian', ['Shh! ...Sorry. Habit. Welcome to the library.', 'The quietest room in the school. Usually.', 'Studying helps. Use the tables by the door.']);
    rk(4, 1.1, 1.4, -38, Y + 0.55, 20.5, 0x5a3b26, false, true);
    SCH.study = new V3(SX - 57, Y + 1.25, SZ + 9.4);
    const pcs = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
      const x = XW + 8 + i * 9, z = 10 + row * 5;
      pcs.push([6, 0.12, 1.6, SX + x, Y + 1.15, SZ + z, 0xd0d4da], [5.6, 1.05, 0.2, SX + x, Y + 0.55, SZ + z - 0.7, 0x555a66]);
      for (const ox of [-1.6, 1.6]) { pcs.push([1.3, 0.85, 0.08, SX + x + ox, Y + 1.7, SZ + z - 0.5, 0x15151c]); pcs.push([1.18, 0.72, 0.02, SX + x + ox, Y + 1.7, SZ + z - 0.45, pickOf([0x2a6ac9, 0x2a9d8f, 0x3a3f6a])]); pcs.push([1, 0.06, 0.34, SX + x + ox, Y + 1.24, SZ + z + 0.25, 0x1e2026], [0.16, 0.05, 0.24, SX + x + ox + 0.72, Y + 1.24, SZ + z + 0.25, 0x1e2026]); }
      sol(x - 3, z - 0.8, 6, 1.6, Y, Y + 1.2);
    }
    batch(s, pcs);
    SCH.pc = new V3(SX + XW + 6.4, Y + 1.25, SZ + 11.6); SCH.nedLab = new V3(SX + XW + 9.6, Y + 1.25, SZ + 11.4);

    // ---- upper floors: crossing hallways, 8 rooms each, a stairwell ----
    SCH.floorLights = { 1: SCH.lights };
    SCH.floors = { 1: { y: Y, stairs: new V3(SX + 29.5, Y + 1.25, SZ) } };
    rk(0.15, 3.4, 3, 31.9, Y + 1.7, 0, 0x5a6470); sign('STAIRS ↑', 31.85, 0, -Math.PI / 2, 256, 3, 0.8, '#2f9e44', '#ffffff', Y + 4);
    const FX = SX - 45; SCH.FX = FX;
    const floorAt = (x0, z0, fw, fd, tex, ru, rv, yy) => {
      tex.repeat.set(ru, rv);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd, Math.ceil(fw / 4), Math.ceil(fd / 4)), new THREE.MeshLambertMaterial({ map: tex, color: 0xb0b0b0 }));
      m.rotation.x = -Math.PI / 2; m.position.set(x0 + fw / 2, yy + 0.03, z0 + fd / 2); s.grp.add(m);
    };
    const upNpc = (x, z, ry, sit, yy, cols) => {
      const f = npc(s, x, z, ry, sit, yy - Y);
      if (cols) { f.body.color.setHex(cols[0]); f.legs.color.setHex(cols[1]); f.head.color.setHex(cols[2]); }
      else { f.student = true; f.room = 'upper'; }
      return f;
    };
    const UP_ROOMS = {
      2: [['art', -46, -1], ['music', -18, -1], ['class', 18, -1, 201], ['lounge', 46, -1], ['lab2', -46, 1], ['class', -18, 1, 202], ['council', 18, 1], ['class', 46, 1, 203]],
      3: [['robotics', -46, -1], ['class', -18, -1, 301], ['detention', 18, -1], ['yearbook', 46, -1], ['class', -46, 1, 302], ['drama', -18, 1], ['class', 18, 1, 303], ['storage', 46, 1]]
    };
    const ROOM_NAMES = { art: 'ART ROOM', music: 'MUSIC', lounge: "TEACHERS' LOUNGE", lab2: 'SCIENCE LAB 2', council: 'STUDENT COUNCIL', robotics: 'ROBOTICS CLUB', detention: 'DETENTION', yearbook: 'YEARBOOK', drama: 'DRAMA', storage: 'STORAGE' };
    for (const n of [2, 3]) {
      const Yf = Y + (n - 1) * 20, w2 = [], dec = [];
      const S2 = (x0, z0, sw, sd, y0, y1, list) => addSolidAll(FX + x0, SZ + z0, sw, sd, y0, y1, list === undefined ? w2 : list);
      S2(-60 - T, -30 - T, 120 + 2 * T, 60 + 2 * T, Yf - 1, Yf); S2(-60 - T, -30 - T, 120 + 2 * T, 60 + 2 * T, Yf + h, Yf + h + 1);
      S2(-60 - T, -30 - T, 120 + 2 * T, T, Yf, Yf + h); S2(-60 - T, 30, 120 + 2 * T, T, Yf, Yf + h);
      S2(-60 - T, -30, T, 60, Yf, Yf + h); S2(60, -30, T, 60, Yf, Yf + h);
      const wallR = (rz, xa, xb, gaps) => {
        let x = xa;
        for (const g of gaps.concat([xb + 1.5])) {
          const e = Math.min(g - 1.5, xb);
          if (e > x) S2(x, rz - T / 2, e - x, T, Yf, Yf + h);
          if (g <= xb) S2(g - 1.5, rz - T / 2, 3, T, Yf + 3.4, Yf + h);
          x = g + 1.5;
        }
      };
      wallR(-4, -60, -4, [-46, -18]); wallR(-4, 4, 60, [18, 46]); wallR(4, -60, -4, [-46, -18]); wallR(4, 4, 60, [18, 46]);
      for (const wx of [-4, 4]) { S2(wx - T / 2, -30, T, 26, Yf, Yf + h); S2(wx - T / 2, 4, T, 26, Yf, Yf + h); }
      for (const dx of [-32, 32]) { S2(dx - T / 2, -30, T, 26, Yf, Yf + h); S2(dx - T / 2, 4, T, 26, Yf, Yf + h); }
      scene.add(new THREE.Mesh(merge(w2), schWallMat));
      floorAt(FX - 60, SZ - 4, 120, 8, tile(n === 2 ? '#d6dce4' : '#e4dccb', n === 2 ? '#3a5a8a' : '#8a3a3a', 2), 30, 2, Yf);
      floorAt(FX - 4, SZ - 30, 8, 26, tile('#d6dce4', n === 2 ? '#3a5a8a' : '#8a3a3a', 2), 2, 6.5, Yf);
      floorAt(FX - 4, SZ + 4, 8, 26, tile('#d6dce4', n === 2 ? '#3a5a8a' : '#8a3a3a', 2), 2, 6.5, Yf);
      SCH.floorLights[n] = [];
      for (const [lx, lz] of [[-32, -17], [32, -17], [-32, 17], [32, 17], [0, 0]]) { const l = new THREE.PointLight(0xffeccc, 0.55, 40, 2); l.position.set(FX + lx, Yf + h - 1, SZ + lz); l.visible = false; scene.add(l); SCH.floorLights[n].push(l); }
      const pan = [];
      for (let x = -56; x <= 56; x += 8) pan.push([3, 0.1, 1.2, FX + x, Yf + h - 0.06, SZ, 0xfff6e0]);
      for (let z = -26; z <= 26; z += 8) pan.push([1.2, 0.1, 3, FX, Yf + h - 0.06, SZ + z, 0xfff6e0]);
      for (const rx of [-46, -18, 18, 46]) for (const rz of [-17, 17]) pan.push([3, 0.1, 3, FX + rx, Yf + h - 0.06, SZ + rz, 0xfff6e0]);
      batch(s, pan, true);
      // lockers along the long hallway
      const lk = [];
      for (const side of [-1, 1]) for (const [a, b] of [[-59.4, -48.2], [-43.8, -20.2], [-15.8, -4.8], [4.8, 15.8], [20.2, 43.8], [48.2, 59.4]]) {
        let i = 0;
        for (let x = a + 0.45; x + 0.45 <= b; x += 0.95, i++) lk.push([0.9, 3, 0.7, FX + x, Yf + 1.5, SZ + side * 3.25, n === 2 ? (i % 2 ? 0x2f7d4f : 0x2a6a44) : (i % 2 ? 0x6b3fa0 : 0x5a3590)]);
        S2(a, side * 3.25 - 0.35, b - a, 0.7, Yf, Yf + 3, null);
      }
      batch(s, lk);
      // stairwell at the north end of the cross hallway
      mk2(3, 3.4, 0.15, FX, Yf + 1.7, SZ - 29.9, 0x5a6470);
      sign(`STAIRS · FLOOR ${n}`, FX - SX, -29.85, 0, 256, 4, 0.8, '#2f9e44', '#ffffff', Yf + 4);
      SCH.floors[n] = { y: Yf, stairs: new V3(FX, Yf + 1.25, SZ - 27.5) };
      sign(n === 2 ? 'FLOOR 2 · ARTS & SCIENCE' : 'FLOOR 3 · CLUBS', FX - SX - 30, -3.55, 0, 512, 7, 1.1, '#1b2a4a', '#ffd34d', Yf + 5.1);
      sign(pickOf(['BE KIND. BE BRAVE.', 'TALENT SHOW NEXT WEEK', 'JOIN THE ROBOTICS CLUB!']), FX - SX + 30, 3.55, Math.PI, 512, 7, 1.1, '#f4efe2', '#8a2b2b', Yf + 5.1);
      for (const [type, cx, side, num] of UP_ROOMS[n]) {
        const far = side < 0 ? -30 : 30, dir = side < 0 ? 1 : -1, zz = off => SZ + far + dir * off, X0 = FX + cx;
        const face = side < 0 ? Math.PI : 0;
        floorAt(X0 - 14, SZ + Math.min(far, far + dir * 26), 28, 26, type === 'lab2' || type === 'robotics' ? tile('#d8dde2', '#b9c2cb', 4) : wood('#a5784c', '#6a4530'), 6, 5, Yf);
        sign(num ? `ROOM ${num}` : ROOM_NAMES[type], cx + FX - SX, side * 3.55, side < 0 ? 0 : Math.PI, 256, 4.4, 0.8, '#1b2a4a', '#eef1ff', Yf + 4.3);
        const back = (w3, h3, txt, bg, fg) => { const tex = canvasTex(512, Math.round(512 * h3 / w3), g => { g.fillStyle = bg; g.fillRect(0, 0, 512, 512); g.fillStyle = fg; g.font = `bold ${Math.round(512 * h3 / w3 * 0.3)}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 256 * h3 / w3, 480); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w3, h3), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(X0, Yf + 3.4, zz(0.08)); m.rotation.y = side < 0 ? 0 : Math.PI; s.grp.add(m); };
        if (type === 'class' || type === 'detention') {
          back(12, 4, type === 'detention' ? 'DETENTION: SIT. QUIETLY.' : pickOf(['ALGEBRA: solve for x', 'SPANISH: ¡Hola, clase!', 'GEOGRAPHY: rivers & maps', 'HEALTH: sleep 8 hours!', 'COMPUTER SCIENCE: loops']), type === 'detention' ? '#3a1a1a' : '#1f3d2b', '#e8efe6');
          mk2(3.6, 1.1, 1.4, X0 + 8, Yf + 0.55, zz(3), 0x5a3b26, false, true);
          for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
            const dx = X0 - 10.5 + c * 7, dz = zz(9 + r * 4.5);
            mk2(2, 0.12, 1.2, dx, Yf + 1.15, dz, 0xc9a26a); mk2(0.15, 1.1, 0.15, dx, Yf + 0.55, dz, 0x555555); solid2(dx, dz, 2, 1.2, Yf, Yf + 1.2);
            mk2(1, 0.8, 1, dx, Yf + 0.4, dz + dir * 1.1, 0x2f5a8a);
            if (type === 'class' ? Math.random() < 0.75 : r === 1 && c === 2) upNpc(dx, dz + dir * 1.1, face, true, Yf);
          }
          upNpc(X0 + 5, zz(3), side < 0 ? 0 : Math.PI, false, Yf, [pickOf([0x6b4a8a, 0x2f5a3a, 0x8a5a2a, 0x3a3f4a]), 0x2a2e36, pickOf(SKINS)]).who = type === 'detention' ? 'Detention monitor' : 'Teacher';
        } else if (type === 'art') {
          back(12, 3, 'ART IS EVERYWHERE', '#f4efe2', '#e3262f');
          for (let i = 0; i < 6; i++) {
            const ex = X0 - 10 + (i % 3) * 10, ez = zz(9 + Math.floor(i / 3) * 8);
            dec.push([0.1, 2.6, 0.1, ex - 0.5, Yf + 1.3, ez, 0x8a6a4a], [0.1, 2.6, 0.1, ex + 0.5, Yf + 1.3, ez, 0x8a6a4a], [1.8, 1.3, 0.08, ex, Yf + 2, ez - dir * 0.1, pickOf([0xff6ad5, 0x2ad1ff, 0xffd36b, 0x39ff88, 0xff7a1a])]);
            if (i % 2 === 0) upNpc(ex + 1.6, ez + dir * 1.2, face, false, Yf);
          }
          mk2(10, 0.04, 8, X0, Yf + 0.06, zz(13), 0xe8c88a);
        } else if (type === 'music') {
          back(10, 2.5, '♪ MUSIC ♪', '#1a1a2a', '#ffd36b');
          for (let i = 0; i < 4; i++) { const dr = new THREE.Mesh(new THREE.CylinderGeometry(0.5 - i * 0.05, 0.5 - i * 0.05, 0.5, 14), imat(i === 0 ? 0xc9302c : 0xd8d8dc)); dr.position.set(X0 - 8 + (i % 2) * 1.2, Yf + 0.4 + (i > 1 ? 0.5 : 0), zz(5 + Math.floor(i / 2) * 1.2)); s.grp.add(dr); }
          mk2(4, 0.9, 1.2, X0 + 6, Yf + 0.9, zz(5), 0x111111, false, true); mk2(3.6, 0.08, 0.5, X0 + 6, Yf + 1.38, zz(5) + dir * 0.3, 0xf4f4f4);
          for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4, px = X0 + Math.sin(a) * 9, pz = zz(4) + dir * Math.cos(a) * 9; mk2(1, 0.8, 1, px, Yf + 0.4, pz, 0x2a2e36); if (i % 2) upNpc(px, pz, Math.atan2(X0 - px, zz(4) - pz), true, Yf); }
        } else if (type === 'lounge') {
          back(10, 2.5, 'TEACHERS ONLY ☕', '#5a3b26', '#ffe9c4');
          mk2(6, 1, 2, X0 - 6, Yf + 0.5, zz(8), 0x5a2a3a, false, true); mk2(6, 1.4, 0.5, X0 - 6, Yf + 1.2, zz(7), 0x5a2a3a);
          mk2(1.2, 1.6, 0.9, X0 + 9, Yf + 0.8, zz(2), 0x2a2e36, false, true); mk2(2, 3.6, 1.6, X0 + 11.5, Yf + 1.8, zz(2), 0xd8d8dc, false, true);
          mk2(3, 0.12, 3, X0, Yf + 1.1, zz(13), 0x8a6a4a); solid2(X0, zz(13), 3, 3, Yf, Yf + 1.15);
          upNpc(X0 - 7, zz(8.4), face + Math.PI, true, Yf, [0x6b6b74, 0x2a2e36, 0xe0b08a]).who = 'Teacher';
          upNpc(X0 + 2, zz(13), -Math.PI / 2, false, Yf, [0x2f5a3a, 0x2a2e36, 0x8d5e3c]).who = 'Teacher';
        } else if (type === 'lab2') {
          back(12, 3, 'SCIENCE LAB 2 · GOGGLES ON', '#f4f6fa', '#2a3a8a');
          for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
            const bx = X0 - 8 + c * 8, bz = zz(9 + r * 7);
            mk2(5, 0.14, 1.6, bx, Yf + 1.15, bz, 0x1e2126); mk2(4.8, 1.05, 1.4, bx, Yf + 0.55, bz, 0xc9ced6); solid2(bx, bz, 5, 1.6, Yf, Yf + 1.22);
            for (let k = 0; k < 3; k++) dec.push([0.3, 0.45, 0.3, bx - 1.5 + k * 1.5, Yf + 1.45, bz, pickOf([0x39ff88, 0x2ad1ff, 0xff6ad5, 0xffd36b])]);
            if ((r + c) % 2 === 0) upNpc(bx, bz + dir * 1.6, face, false, Yf);
          }
        } else if (type === 'council') {
          back(12, 2.5, 'STUDENT COUNCIL · YOUR VOICE MATTERS', '#2f5a8a', '#ffffff');
          const tb = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.15, 24), imat(0x8a6a4a)); tb.position.set(X0, Yf + 1.15, zz(13)); s.grp.add(tb); solid2(X0, zz(13), 5, 5, Yf, Yf + 1.2);
          for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, px = X0 + Math.cos(a) * 4, pz = zz(13) + Math.sin(a) * 4; mk2(1, 0.8, 1, px, Yf + 0.4, pz, 0x2f5a8a); if (i % 2) upNpc(px, pz, Math.atan2(X0 - px, zz(13) - pz), true, Yf); }
        } else if (type === 'robotics') {
          back(12, 3, 'ROBOTICS CLUB · BUILD THE FUTURE', '#1a1a2a', '#2ad1ff');
          for (let i = 0; i < 3; i++) {
            const tx = X0 - 8 + i * 8, tz = zz(10); mk2(5, 0.12, 2.4, tx, Yf + 1.1, tz, 0xd0d4da); mk2(4.6, 1, 2, tx, Yf + 0.55, tz, 0x555a66); solid2(tx, tz, 5, 2.4, Yf, Yf + 1.15);
            dec.push([0.8, 0.6, 0.8, tx - 1, Yf + 1.5, tz, 0x9aa0a8], [0.5, 0.4, 0.5, tx - 1, Yf + 2, tz, 0x9aa0a8], [0.05, 0.4, 0.05, tx - 1, Yf + 2.4, tz, 0xff2a2a]);
            upNpc(tx + 1.5, tz + dir * 1.8, face, false, Yf);
          }
          mk2(1, 0.6, 1, X0 + 10, Yf + 0.3, zz(18), 0xffcc33, false, true); mk2(0.3, 2.6, 0.3, X0 + 10, Yf + 1.9, zz(18), 0xffcc33); mk2(2, 0.3, 0.3, X0 + 9, Yf + 3.2, zz(18), 0xffcc33);
        } else if (type === 'yearbook') {
          back(12, 4, 'YEARBOOK · SMILE!', '#f4efe2', '#2f5a8a');
          for (let i = 0; i < 4; i++) { const px = X0 - 9 + i * 6; mk2(4, 0.12, 1.6, px, Yf + 1.15, zz(10), 0xd0d4da); mk2(3.6, 1.05, 0.2, px, Yf + 0.55, zz(10) - dir * 0.7, 0x555a66); dec.push([1.3, 0.85, 0.08, px, Yf + 1.7, zz(10) - dir * 0.5, 0x15151c]); solid2(px, zz(10), 4, 1.6, Yf, Yf + 1.2); if (i % 2) upNpc(px, zz(10) + dir * 1.4, face, true, Yf); }
        } else if (type === 'drama') {
          back(12, 3, 'DRAMA CLUB · ALL THE WORLD IS A STAGE', '#5a0a14', '#ffd36b');
          mk2(24, 1, 8, X0, Yf + 0.5, zz(5), 0x6a4530, false, true);
          for (const sx of [-1, 1]) mk2(0.2, 6.5, 6, X0 + sx * 11, Yf + 3.5, zz(4.5), 0x8a1020);
          for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) { const px = X0 - 10 + c * 4, pz = zz(15 + r * 4); mk2(1, 0.8, 1, px, Yf + 0.4, pz, 0x8a1020); if ((r + c) % 3 === 0) upNpc(px, pz, face, true, Yf); }
          upNpc(X0, zz(5), side < 0 ? 0 : Math.PI, false, Yf + 1);
        } else {
          back(8, 2, 'STORAGE · KEEP OUT', '#3a3a40', '#ffd36b');
          for (let i = 0; i < 18; i++) dec.push([2, 1.6, 2, X0 - 10 + (i % 6) * 4, Yf + 0.8 + Math.floor(i / 6 % 2) * 1.6, zz(6 + Math.floor(i / 12) * 8), 0x9a7a4a]);
          S2(cx - 12, Math.min(far + dir * 5, far + dir * 7), 24, 2, Yf, Yf + 3.2, null);
        }
      }
      batch(s, dec);
      for (let i = 0; i < 6; i++) upNpc(FX + rnd(-50, 50), SZ + rnd(-2, 2), pickOf([0, Math.PI]), false, Yf);
    }

    // ---- principal's office ----
    rk(5, 1.1, 2, 5, Y + 0.55, -19, 0x4a2e1c, false, true);
    rk(1.2, 0.3, 0.8, 4, Y + 1.25, -19.2, 0x22262e); rk(0.6, 0.5, 0.05, 6, Y + 1.35, -19.4, 0x2ad1ff, true);
    rk(1.3, 1.8, 1.2, 5, Y + 0.9, -22.8, 0x222222);
    SCH.principal = person(5, -21.6, 0, false, [0x3a3f4a, 0x2a2e36, 0x8d5e3c], 'Principal', ["Shouldn't you be in class?", 'My door is always open. Please knock anyway.', 'Detention is not a club.']);
    rk(0.8, 4, 7, -1.2, Y + 2, -15, 0x5a3b26, false, true);
    const books = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) books.push([0.5, 0.7, 0.55, SX - 0.9, Y + 0.6 + i * 0.95, SZ - 18 + j * 0.7, pickOf(PRODUCT)]);
    batch(s, books);
    for (const fz of [-24, -22.4]) rk(1, 2.2, 1.4, 11.2, Y + 1.1, fz, 0x8a93a3, false, true);
    sign('PRINCIPAL\'S OFFICE', 5, -25.55, 0, 512, 6, 1, '#5a3b26', '#ffd34d', Y + 4.4);

    // ---- bathroom: sinks, mirrors, stalls, and the window you can climb out of ----
    rk(1.4, 1.1, 8, 13.1, Y + 0.55, -16, 0xdedede, false, true);
    for (const bz of [-19, -16, -13]) rk(0.9, 0.2, 0.9, 13.1, Y + 1.12, bz, 0xb8c4cc);
    rk(0.06, 2, 8, 12.45, Y + 2.7, -16, 0x7d9aac, true);
    for (const pz of [-22.5, -19, -15.5]) rk(5.5, 2.4, 0.12, 29.25, Y + 1.5, pz, 0x8aa0b8, false, true);
    for (const tz of [-24.2, -20.75, -17.25]) { rk(0.9, 0.9, 0.7, 31.2, Y + 0.45, tz, 0xf4f4f4, false, true); rk(0.3, 1, 0.8, 31.7, Y + 1.2, tz, 0xf4f4f4); }
    SCH.stall = new V3(SX + 28.5, Y + 1.25, SZ - 20.75);
    rk(3.4, 2.4, 0.2, 18, Y + 3.4, -25.95, 0x5a6470);
    rk(3, 2, 0.06, 18, Y + 3.4, -25.82, 0x9fd8ff, true);
    rk(3, 0.8, 0.5, 18, Y + 0.5, -25.4, 0xd8d8dc);
    SCH.window = new V3(SX + 18, Y + 1.25, SZ - 23.6);
    SCH.bathDoor = new V3(SX + 22, Y + 1.25, SZ - 5.5);

    // ---- cafeteria ----
    rk(16, 1.2, 1.4, -20, Y + 0.6, 23.8, 0x8a9aaa, false, true);
    rk(16, 0.9, 0.06, -20, Y + 1.7, 23.15, 0xcfeeff, true);
    const trays = []; for (let i = 0; i < 7; i++) trays.push([1.4, 0.15, 0.9, SX - 27 + i * 2.2, Y + 1.27, SZ + 23.8, pickOf([0xffc24d, 0x2f9e44, 0xe3262f, 0xf2e2c4, 0x9a5fd0])]);
    batch(s, trays);
    sign('TODAY: PIZZA $2 · BURGER & TOTS $3 · CHOC MILK $1', -20, 25.55, Math.PI, 512, 14, 1.3, '#1f3d2b', '#e8efe6', Y + 4);
    person(-20, 25.2, Math.PI, false, [0xf4f6fa, 0x5a4a3a, 0xc89a7a], 'Lunch lady', []).menu = true;
    for (const tx of [-23, -8]) for (const tz of [9, 14, 18.5]) {
      rk(8, 0.12, 1.8, tx, Y + 1.1, tz, 0xe6e1d3); rk(7, 1, 0.2, tx, Y + 0.55, tz, 0x666666);
      sol(tx - 4, tz - 0.9, 8, 1.8, Y, Y + 1.15);
      for (const sd of [-1, 1]) { rk(8, 0.5, 0.6, tx, Y + 0.25, tz + sd * 1.4, 0x2f5a8a); for (let k = -1; k <= 1; k++) if (Math.random() < 0.7) person(tx + k * 2.4, tz + sd * 1.4, sd < 0 ? 0 : Math.PI, true); }
    }

    // ---- gym: court, hoops, bleachers, climbing rope, coach ----
    for (const hx of [1.2, 30.8]) {
      const dir = hx < 16 ? 1 : -1;
      rk(0.3, 5, 0.3, hx, Y + 2.5, 15, 0x555a66, false, true);
      rk(0.1, 1.6, 2.6, hx + dir * 0.35, Y + 5, 15, 0xf4f4f4);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 16), imat(0xff7a1a)); rim.rotation.x = Math.PI / 2; rim.position.set(SX + hx + dir * 0.9, Y + 4.4, SZ + 15); s.grp.add(rim);
    }
    for (let i = 0; i < 3; i++) rk(26, (3 - i) * 0.6, 1.2, 16, Y + (3 - i) * 0.3, 25.4 - i * 1.2, 0x9a7a4a, false, true);
    for (let k = 0; k < 7; k++) if (Math.random() < 0.6) { const row = k % 3; npc(s, SX + 5 + k * 3.4, SZ + 25.4 - row * 1.2, Math.PI, true, (3 - row) * 0.6 - 0.45).student = true; }
    rk(0.12, 7.5, 0.12, 26, Y + 4.25, 8, 0xc9a26a);
    SCH.coach = person(16, 9, 0, false, [0xd94f4f, 0x1e1e24, 0x5e3b25], 'Coach', ['Drop and give me twenty! ...Kidding. Mostly.', 'You climbed that rope in two seconds last week. Try out for the team!', 'Hustle, hustle!']);
    SCH.gymKids = [person(11, 13, Math.PI / 2), person(21, 16, -Math.PI / 2)];
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), imat(0xff7a1a)); ball.position.set(SX + 12.4, Y + 0.4, SZ + 13); s.grp.add(ball); SCH.ball = ball;
  }
  // cinema: big screen, stepped rows of seats, concession stand
  {
    const s = set('cinema');
    const screenTex = canvasTex(512, 256, g => {
      const gr = g.createLinearGradient(0, 0, 512, 256); gr.addColorStop(0, '#1a2a6c'); gr.addColorStop(0.5, '#b21f1f'); gr.addColorStop(1, '#fdbb2d');
      g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#fff'; g.font = 'bold 54px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('WEBS OF FURY', 256, 120);
      g.font = 'bold 24px Impact, sans-serif'; g.fillText('NOW SHOWING', 256, 170);
    });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(22, 5.5), new THREE.MeshBasicMaterial({ map: screenTex }));
    scr.position.set(X, Y + 4.2, z0 + 0.1); s.grp.add(scr);
    mk(s, w, 0.04, d, X, Y + 0.05, Z, 0x3a0a14);
    for (let r = 0; r < 4; r++) {
      const rz = z0 + 7 + r * 2.6, ry = Y + r * 0.35;
      if (r) mk(s, 24, r * 0.35, 2.6, X, Y + r * 0.175, rz, 0x2a0810, false, true);
      for (let i = 0; i < 10; i++) {
        const sx = X - 10.8 + i * 2.4;
        mk(s, 1.6, 1.1, 1.2, sx, ry + 0.55, rz, 0x9c1c2a);
        if (Math.random() < 0.5) npc(s, sx, rz, Math.PI, true, r * 0.35);
      }
      solid(s, X, rz, 24, 1.2, ry, ry + 1.1);
    }
    mk(s, 6, 1.3, 1.6, X + 10, Y + 0.65, z0 + 19, 0x5a0a14, false, true);
    mk(s, 1.4, 1.6, 1.2, X + 11.5, Y + 2.1, z0 + 19, 0xffd36b, true);
    npc(s, X + 10, z0 + 20.6, Math.PI);
  }
}
function restyleInterior(k) {
  const [, bg, , kind] = SHOPS[k], dark = kind === 'arcade' || kind === 'cinema';
  for (const [name, s] of Object.entries(intSets)) { const on = name === kind; s.grp.visible = on; for (const b of s.solids) b.off = !on; }
  intSign.material = signMats[k]; intSign.visible = kind !== 'cinema';
  intWallMat.color.set(bg).lerp(new THREE.Color(dark ? 0x15151c : 0xf4ede0), dark ? 0.85 : 0.6);
  if (kind === 'lab') intWallMat.color.setHex(0x7d8a9c);
  if (kind === 'school') intWallMat.color.setHex(0xcdbf9e);
  for (const l of intLights) l.intensity = kind === 'cinema' ? 0.35 : kind === 'arcade' ? 0.7 : kind === 'lab' ? 0.75 : 1.3;
  for (const c of intSets[kind].npcs) {
    if (c.manneq) continue;
    c.g.visible = Math.random() < 0.8;
    c.body.color.setHex(c.coat ? 0xf4f6fa : pickOf(SHIRTS2)); c.head.color.setHex(pickOf(SKINS)); c.legs.color.setHex(pickOf(PANTS2));
  }
}
// pedestrians walk loops around the blocks
const PED = 240, pedData = [];
// street crowd: shaped torso, head with neck and nose, hair, eyes, swinging arms, legs with shoes
const pedGeo = {
  torso: merge([nonIdx(new THREE.BoxGeometry(0.78, 0.55, 0.42), 0, 0.2, 0), nonIdx(new THREE.BoxGeometry(0.66, 0.48, 0.38), 0, -0.27, 0),
    nonIdx(new THREE.SphereGeometry(0.14, 8, 6), -0.39, 0.33, 0), nonIdx(new THREE.SphereGeometry(0.14, 8, 6), 0.39, 0.33, 0)]),
  head: merge([nonIdx(new THREE.SphereGeometry(0.27, 12, 10).scale(0.92, 1.1, 1), 0, 0, 0), nonIdx(new THREE.CylinderGeometry(0.1, 0.11, 0.25, 8), 0, -0.33, 0),
    nonIdx(new THREE.BoxGeometry(0.05, 0.09, 0.07), 0, -0.03, 0.26)]),
  hair: nonIdx(new THREE.SphereGeometry(0.29, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.35), 0, 0.03, 0),
  long: nonIdx(new THREE.BoxGeometry(0.5, 0.5, 0.16), 0, -0.15, -0.18),
  arm: merge([nonIdx(new THREE.CylinderGeometry(0.095, 0.08, 0.8, 8), 0, -0.4, 0), nonIdx(new THREE.SphereGeometry(0.085, 8, 6).scale(0.85, 1.1, 0.7), 0, -0.82, 0)]),
  leg: merge([nonIdx(new THREE.CylinderGeometry(0.13, 0.11, 0.9, 8), 0, 0, 0), nonIdx(new THREE.BoxGeometry(0.24, 0.16, 0.38), 0, -0.4, 0.07)])
};
const pedTorso = new THREE.InstancedMesh(pedGeo.torso, new THREE.MeshLambertMaterial(), PED);
const pedHead = new THREE.InstancedMesh(pedGeo.head, new THREE.MeshLambertMaterial(), PED);
const pedLeg = new THREE.InstancedMesh(pedGeo.leg, new THREE.MeshLambertMaterial(), PED * 2);
const pedArm = new THREE.InstancedMesh(pedGeo.arm, new THREE.MeshLambertMaterial(), PED * 2);
const pedHair = new THREE.InstancedMesh(pedGeo.hair, new THREE.MeshLambertMaterial(), PED);
const pedLong = new THREE.InstancedMesh(pedGeo.long, new THREE.MeshLambertMaterial(), PED);
const pedEye = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 6, 5), new THREE.MeshBasicMaterial({ color: 0x15100c }), PED * 2);
// business people carry briefcases; haters carry protest signs
const pedCase = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.36, 0.12), new THREE.MeshLambertMaterial({ color: 0x3a2618 }), PED);
const signTex = canvasTex(256, 160, g => {
  g.fillStyle = '#f2eee2'; g.fillRect(0, 0, 256, 160);
  g.strokeStyle = '#1a1a1a'; g.lineWidth = 8; g.strokeRect(6, 6, 244, 148);
  g.fillStyle = '#b3131c'; g.font = 'bold 46px Impact, sans-serif'; g.textAlign = 'center';
  g.fillText('STOP THE', 128, 66); g.fillText('MENACE!', 128, 122);
});
signTex.wrapS = signTex.wrapT = THREE.ClampToEdgeWrapping;
const pedSign = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.3, 0.8), new THREE.MeshLambertMaterial({ map: signTex, side: THREE.DoubleSide }), PED);
const pedStick = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), new THREE.MeshLambertMaterial({ color: 0x8a6a4a }), PED);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const CITIZEN = {
  fan: { label: 'Fan', shirts: [0xd8202a, 0xc0182a], pants: [0x2350c8] },
  hater: { label: 'Grumpy citizen', shirts: [0x6b6b5a, 0x5a5048, 0x7a7466], pants: [0x4a3a2a, 0x333333] },
  business: { label: 'Business person', shirts: [0x262b36, 0x1e2330, 0x3a3f4a], pants: [0x1e2330, 0x262b36] },
  regular: { label: 'Pedestrian', shirts: [0xd94f4f, 0x4f7fd9, 0xe0b84a, 0x4fae6a, 0x9a5fd0, 0xe0e0e0, 0xe07a3a, 0x2aa6c9], pants: [0x223355, 0x333333, 0x5a4a3a, 0x6b6b74] }
};
{
  const SHIRTS = [0xd94f4f, 0x4f7fd9, 0xe0b84a, 0x4fae6a, 0x9a5fd0, 0xe0e0e0, 0x333333, 0xe07a3a, 0x2aa6c9];
  const SKIN = [0xf1c9a5, 0xc89a7a, 0x8d5e3c, 0x5e3b25], PANTS = [0x223355, 0x333333, 0x5a4a3a, 0x1e1e24, 0x6b6b74];
  const pick = a => new THREE.Color(a[(Math.random() * a.length) | 0]);
  for (let i = 0; i < PED; i++) {
    const bx = (Math.random() * N) | 0, bz = (Math.random() * N) | 0, L = BLOCK + 3.2;
    pedData.push({ x0: -HALF + bx * PITCH + STREET / 2 - 1.6, z0: -HALF + bz * PITCH + STREET / 2 - 1.6, L, p: Math.random() * 4 * L,
      sp: rnd(1.6, 2.8) * (Math.random() < 0.5 ? -1 : 1), ph: Math.random() * 6, scare: 0, shoutCd: rnd(2, 8) });
    const r = Math.random(), d = pedData[i];
    d.type = r < 0.2 ? 'fan' : r < 0.36 ? 'hater' : r < 0.58 ? 'business' : 'regular';
    if (d.type === 'business') d.sp *= 1.45;
    const look = CITIZEN[d.type];
    const shirt = pick(look.shirts), skin = pick(SKIN), hair = pick(HAIRS);
    pedTorso.setColorAt(i, shirt); pedHead.setColorAt(i, skin);
    pedArm.setColorAt(i * 2, d.type === 'business' ? shirt : skin); pedArm.setColorAt(i * 2 + 1, d.type === 'business' ? shirt : skin);
    pedHair.setColorAt(i, hair); pedLong.setColorAt(i, hair); d.bald = Math.random() < 0.1; d.longHair = !d.bald && Math.random() < 0.35;
    const pants = pick(look.pants); pedLeg.setColorAt(i * 2, pants); pedLeg.setColorAt(i * 2 + 1, pants);
  }
  for (const m of [pedTorso, pedHead, pedLeg, pedArm, pedHair, pedLong, pedEye, pedCase, pedSign, pedStick]) { m.frustumCulled = false; m.castShadow = m !== pedEye; scene.add(m); }
}
const pedDummy = new THREE.Object3D(); pedDummy.rotation.order = 'YXZ';
function updatePeds(dt) {
  for (let i = 0; i < PED; i++) {
    const d = pedData[i], per = 4 * d.L;
    // people run when the action gets close
    d.scare = Math.max(0, d.scare - dt);
    const mult = d.scare > 0 ? 3 : 1;
    // fans stop and cheer, haters stop and glare, when they recognise you nearby (not in street clothes)
    const seen = P && state === 'play' && suitOn && !P.inside && Math.hypot(P.pos.x - (d.x || 0), P.pos.z - (d.z || 0)) < 16 && P.pos.y < 30;
    d.react = seen && (d.type === 'fan' || d.type === 'hater') && d.scare <= 0;
    if (!d.talk && !d.react) d.p = ((d.p + d.sp * mult * dt) % per + per) % per;
    d.shoutCd -= dt;
    if (seen && d.shoutCd <= 0 && shoutCd <= 0 && !d.talk) { d.shoutCd = rnd(6, 12); shoutCd = 1.1; shout(d); }
    const side = Math.floor(d.p / d.L), u = d.p - side * d.L;
    let x, z, dx, dz;
    if (side === 0) { x = d.x0 + u; z = d.z0; dx = 1; dz = 0; }
    else if (side === 1) { x = d.x0 + d.L; z = d.z0 + u; dx = 0; dz = 1; }
    else if (side === 2) { x = d.x0 + d.L - u; z = d.z0 + d.L; dx = -1; dz = 0; }
    else { x = d.x0; z = d.z0 + d.L - u; dx = 0; dz = -1; }
    if (d.sp < 0) { dx = -dx; dz = -dz; }
    if (P && (Math.abs(P.pos.x - x) < 10 && Math.abs(P.pos.z - z) < 10 && P.pos.y < 6 && P.vel.length() > 18)) d.scare = 2;
    d.x = x; d.z = z;
    const still = d.talk || d.react;
    const yaw = still ? Math.atan2(P.pos.x - x, P.pos.z - z) : Math.atan2(dx, dz), sw = still ? 0 : Math.sin(time * 4 * Math.abs(d.sp) * mult + d.ph) * 0.6;
    const lift = d.react && d.type === 'fan' ? Math.abs(Math.sin(time * 7 + d.ph)) * 0.55 : 0;
    pedDummy.position.set(x, 1.4 + lift, z); pedDummy.rotation.set(0, yaw, 0); pedDummy.updateMatrix(); pedTorso.setMatrixAt(i, pedDummy.matrix);
    pedDummy.position.set(x, 2.18 + lift, z); pedDummy.updateMatrix(); pedHead.setMatrixAt(i, pedDummy.matrix);
    pedHair.setMatrixAt(i, d.bald ? HIDDEN : pedDummy.matrix); pedLong.setMatrixAt(i, d.longHair ? pedDummy.matrix : HIDDEN);
    const sy0 = Math.sin(yaw), cy0 = Math.cos(yaw);
    for (const s of [-1, 1]) {
      pedDummy.position.set(x + s * 0.095 * cy0 + 0.245 * sy0, 2.22 + lift, z - s * 0.095 * sy0 + 0.245 * cy0); pedDummy.updateMatrix(); pedEye.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), pedDummy.matrix);
      const wave = d.react && d.type === 'fan' ? -2.8 + Math.sin(time * 9 + d.ph + s) * 0.3 : -sw * s * 0.8;
      pedDummy.position.set(x + cy0 * s * 0.45, 1.78 + lift, z - sy0 * s * 0.45); pedDummy.rotation.set(wave, yaw, 0); pedDummy.updateMatrix(); pedArm.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), pedDummy.matrix);
      pedDummy.rotation.set(0, yaw, 0);
    }
    if (d.type === 'business') {
      pedDummy.position.set(x + cy0 * 0.55, 1.05 + lift, z - sy0 * 0.55); pedDummy.rotation.set(0, yaw, 0); pedDummy.updateMatrix(); pedCase.setMatrixAt(i, pedDummy.matrix);
    } else pedCase.setMatrixAt(i, HIDDEN);
    if (d.type === 'hater') {
      const wave = d.react ? Math.sin(time * 5 + d.ph) * 0.25 : 0;
      pedDummy.position.set(x + cy0 * 0.5 + sy0 * 0.2, 2.6 + wave, z - sy0 * 0.5 + cy0 * 0.2); pedDummy.rotation.set(0, yaw, 0); pedDummy.updateMatrix(); pedSign.setMatrixAt(i, pedDummy.matrix);
      pedDummy.position.set(x + cy0 * 0.5 + sy0 * 0.2, 1.75 + wave, z - sy0 * 0.5 + cy0 * 0.2); pedDummy.updateMatrix(); pedStick.setMatrixAt(i, pedDummy.matrix);
    } else { pedSign.setMatrixAt(i, HIDDEN); pedStick.setMatrixAt(i, HIDDEN); }
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    for (const s of [-1, 1]) {
      const a = sw * s, hx = x + cy * s * 0.2, hz = z - sy * s * 0.2, zl = -0.45 * Math.sin(a);
      pedDummy.position.set(hx + zl * sy, 0.93 - 0.45 * Math.cos(a) + lift, hz + zl * cy);
      pedDummy.rotation.set(a, yaw, 0); pedDummy.updateMatrix();
      pedLeg.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), pedDummy.matrix);
    }
  }
  pedTorso.instanceMatrix.needsUpdate = pedHead.instanceMatrix.needsUpdate = pedLeg.instanceMatrix.needsUpdate = true;
  pedArm.instanceMatrix.needsUpdate = pedHair.instanceMatrix.needsUpdate = pedLong.instanceMatrix.needsUpdate = pedEye.instanceMatrix.needsUpdate = true;
  pedCase.instanceMatrix.needsUpdate = pedSign.instanceMatrix.needsUpdate = pedStick.instanceMatrix.needsUpdate = true;
  shoutCd -= dt;
  updateBubbles(dt);
}
// speech bubbles: citizens shout at you as you pass
let shoutCd = 0;
const SHOUTS = {
  fan: ['WE LOVE YOU!', "You're my hero!", 'Selfie! Selfie!', 'Best. Day. EVER!', 'Thwip thwip!'],
  hater: ['Menace!', 'Get a real job!', "Who's paying for the damage?!", 'Take off the mask!', 'Wall-crawling weirdo!'],
  business: ['Watch it, I\'m on a call!', 'Time is money!', 'Some of us work for a living.', "Don't touch the suit!"],
  regular: ["Hey, it's him!", 'Whoa!', 'Look up there!', 'Go get em!']
};
const bubbles = [];
function shout(d) {
  let b = bubbles.find(x => x.life <= 0);
  if (!b) {
    if (bubbles.length >= 4) return;
    const el = document.createElement('div'); el.className = 'bubble'; el.hidden = true; $('stage').appendChild(el);
    b = { el, life: 0 }; bubbles.push(b);
  }
  b.d = d; b.life = 2.4; b.el.textContent = pickOf(SHOUTS[d.type]);
  b.el.className = 'bubble ' + d.type;
}
const bubV = new V3();
function updateBubbles(dt) {
  for (const b of bubbles) {
    if (b.life <= 0) continue;
    b.life -= dt;
    bubV.set(b.d.x, 3.3, b.d.z).project(camera);
    const on = b.life > 0 && bubV.z < 1 && Math.abs(bubV.x) < 1.1 && Math.abs(bubV.y) < 1.1 && state === 'play' && !cut;
    b.el.hidden = !on;
    if (on) b.el.style.transform = `translate(${(bubV.x + 1) / 2 * cv.clientWidth}px, ${(1 - bubV.y) / 2 * cv.clientHeight}px) translate(-50%, -100%)`;
  }
}
const blinkMat = new THREE.MeshBasicMaterial({ color: 0xff3344 });
{ const bg = new THREE.SphereGeometry(0.6, 8, 6); for (const p of beaconSpots) { const m = new THREE.Mesh(bg, blinkMat); m.position.copy(p); scene.add(m); } }

{
  const t = canvasTex(512, 512, g => {
    const S = 512, sw = (STREET / 2 - 2.2) / PITCH * S;
    g.fillStyle = '#34373f'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { const v = (42 + Math.random() * 30) | 0; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
    g.fillStyle = '#6e7381'; g.fillRect(sw, sw, S - 2 * sw, S - 2 * sw);
    g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 2;
    for (let k = sw; k < S - sw; k += 22) {
      g.beginPath(); g.moveTo(k, sw); g.lineTo(k, S - sw); g.stroke();
      g.beginPath(); g.moveTo(sw, k); g.lineTo(S - sw, k); g.stroke();
    }
    g.fillStyle = '#a3a9b6';
    g.fillRect(sw - 5, sw - 5, S - 2 * sw + 10, 5); g.fillRect(sw - 5, S - sw, S - 2 * sw + 10, 5);
    g.fillRect(sw - 5, sw - 5, 5, S - 2 * sw + 10); g.fillRect(S - sw, sw - 5, 5, S - 2 * sw + 10);
    g.fillStyle = 'rgba(255,200,80,.8)';
    for (let k = sw + 34; k < S - sw - 34; k += 40) { g.fillRect(k, 0, 20, 3); g.fillRect(k, S - 3, 20, 3); g.fillRect(0, k, 3, 20); g.fillRect(S - 3, k, 3, 20); }
    g.fillStyle = 'rgba(235,235,240,.85)';
    for (let b = 4; b < sw - 6; b += 11) {
      for (const yy of [sw + 4, S - sw - 28]) { g.fillRect(b, yy, 6, 24); g.fillRect(S - b - 6, yy, 6, 24); }
      for (const xx of [sw + 4, S - sw - 28]) { g.fillRect(xx, b, 24, 6); g.fillRect(xx, S - b - 6, 24, 6); }
    }
  });
  t.repeat.set(N, N);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(N * PITCH, N * PITCH), new THREE.MeshLambertMaterial({ map: t }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x1d3a55, emissive: 0x050a14 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -1.5; scene.add(outer);
}

// traffic: life-size cars (people are about 2.8 units tall), built as one vertex-coloured mesh each
const cars = [];
function carGeo(kind, paint) {
  const parts = [], col = new THREE.Color(), cols = [];
  const add = (geo, color, x, y, z) => { const n = nonIdx(geo, x, y, z); parts.push(n); col.setHex(color); for (let k = 0; k < n.attributes.position.count; k++) cols.push(col.r, col.g, col.b); };
  const glass = 0x1c2a3a, tire = 0x111111, rim = 0x9aa0a8, trim = 0x2a2a2e;
  const len = kind === 'van' ? 7.8 : kind === 'bus' ? 13 : 7.2, wid = kind === 'bus' ? 3.4 : 3.2;
  if (kind === 'bus' || kind === 'van') {
    const top = kind === 'bus' ? 3.6 : 3.1;
    add(new THREE.BoxGeometry(wid, top - 0.55, len), paint, 0, (top + 0.55) / 2, 0);
    add(new THREE.BoxGeometry(wid + 0.04, 0.9, len * 0.9), glass, 0, top - 0.85, -0.2);
    add(new THREE.BoxGeometry(wid * 0.92, 1.1, 0.06), glass, 0, top - 0.9, len / 2 + 0.01);
  } else {
    add(new THREE.BoxGeometry(wid, 1.05, len), paint, 0, 1.08, 0);
    add(new THREE.BoxGeometry(wid * 0.9, 0.95, len * 0.5), paint, 0, 2.05, -0.35);
    add(new THREE.BoxGeometry(wid * 0.92, 0.72, len * 0.46), glass, 0, 2.0, -0.35);
    add(new THREE.BoxGeometry(wid * 0.84, 0.7, 0.3).rotateX(0.5), glass, 0, 1.98, len * 0.21);
    if (kind === 'taxi') { add(new THREE.BoxGeometry(1.1, 0.35, 0.5), 0xfff3c4, 0, 2.7, -0.3); add(new THREE.BoxGeometry(wid + 0.02, 0.18, len * 0.9), 0x111111, 0, 1.2, 0); }
  }
  add(new THREE.BoxGeometry(wid + 0.06, 0.3, 0.3), trim, 0, 0.7, len / 2); add(new THREE.BoxGeometry(wid + 0.06, 0.3, 0.3), trim, 0, 0.7, -len / 2);
  for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.55, 0.28, 0.08), 0xfff3c4, sx * (wid / 2 - 0.45), 1.25, len / 2 + 0.03); add(new THREE.BoxGeometry(0.55, 0.25, 0.08), 0xd01020, sx * (wid / 2 - 0.45), 1.25, -len / 2 - 0.03); }
  const axles = kind === 'bus' ? [len / 2 - 2, -len / 2 + 2.4] : [len / 2 - 1.4, -len / 2 + 1.4];
  for (const az of axles) for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.58, 0.58, 0.42, 14).rotateZ(Math.PI / 2), tire, sx * (wid / 2 - 0.1), 0.58, az);
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.44, 10).rotateZ(Math.PI / 2), rim, sx * (wid / 2 - 0.1), 0.58, az);
  }
  const g = merge(parts); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return { g, len, wid, h: kind === 'bus' ? 3.6 : kind === 'van' ? 3.1 : 2.55, hood: kind === 'bus' || kind === 'van' ? 0 : 1.6 };
}
{
  const carMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const models = [['sedan', 0xc9302c], ['sedan', 0x2a5aa8], ['sedan', 0xe8e8ea], ['sedan', 0x2a2a30], ['sedan', 0x8a93c9], ['sedan', 0x2f7d4f],
    ['taxi', 0xf5c518], ['taxi', 0xf5c518], ['taxi', 0xf5c518], ['van', 0xe8e8ea], ['van', 0x3a4a5a], ['bus', 0x2a6ac9]].map(([k, c]) => carGeo(k, c));
  for (let i = 0; i < 160; i++) {
    const md = models[i % models.length], m = new THREE.Mesh(md.g, carMat); m.castShadow = true;
    const alongX = i % 2 === 0, lane = -HALF + ((Math.random() * (N + 1)) | 0) * PITCH, dir = Math.random() < 0.5 ? -1 : 1;
    const c = { m, md, alongX, lane: lane + dir * 2.6, dir, t: rnd(-HALF, HALF), speed: rnd(9, 15), v: 0, x: 0, z: 0 };
    c.boxes = [{ minX: 0, maxX: 0, minZ: 0, maxZ: 0, y0: 0.15, h: md.hood || md.h, car: c }];
    if (md.hood) c.boxes.push({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, y0: md.hood, h: md.h, car: c, cabin: true });
    cars.push(c);
    m.rotation.y = alongX ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
    scene.add(m);
  }
  cars.forEach((c, i) => { c.lk = (c.alongX ? 'x' : 'z') + c.lane; });
}
function placeCar(c) {
  if (c.alongX) { c.x = c.t; c.z = c.lane; } else { c.x = c.lane; c.z = c.t; }
  c.m.position.set(c.x, 0, c.z);
  const hl = c.md.len / 2, hw = c.md.wid / 2;
  for (const b of c.boxes) {
    // the cabin sits a little back from the middle of a sedan
    const off = b.cabin ? -0.35 * c.dir : 0, hl2 = b.cabin ? c.md.len * 0.25 : hl;
    if (c.alongX) { b.minX = c.x + off - hl2; b.maxX = c.x + off + hl2; b.minZ = c.z - hw; b.maxZ = c.z + hw; }
    else { b.minX = c.x - hw; b.maxX = c.x + hw; b.minZ = c.z + off - hl2; b.maxZ = c.z + off + hl2; }
  }
}
// cars keep a gap behind the car ahead and stop for anyone standing in the lane
function updateCars(dt) {
  for (const c of cars) {
    let want = c.speed;
    for (const o of cars) {
      if (o === c || o.lk !== c.lk) continue;
      let gap = (o.t - c.t) * c.dir; if (gap < 0) gap += HALF * 2;
      const need = (c.md.len + o.md.len) / 2 + 2.5;
      if (gap < need + 9) want = Math.min(want, gap < need ? 0 : o.v * ((gap - need) / 9));
    }
    if (P && P.pos.y < 6 && !P.inside) {
      const along = (c.alongX ? P.pos.x - c.t : P.pos.z - c.t) * c.dir, side = c.alongX ? P.pos.z - c.lane : P.pos.x - c.lane;
      if (Math.abs(side) < c.md.wid / 2 + 1.4 && along > 0 && along < c.md.len / 2 + 9) want = 0;
    }
    c.v += clamp(want - c.v, -30 * dt, 8 * dt);
    c.t += c.dir * c.v * dt;
    if (c.t > HALF) c.t -= HALF * 2; if (c.t < -HALF) c.t += HALF * 2;
    placeCar(c);
  }
}
/* ---------- Ray & collision ---------- */
let nbStamp = 0;
function nearby(minX, maxX, minZ, maxZ) {
  const a = clamp(cellIdx(minX), 0, N - 1), b = clamp(cellIdx(maxX), 0, N - 1), c = clamp(cellIdx(minZ), 0, N - 1), d = clamp(cellIdx(maxZ), 0, N - 1);
  const out = [], st = ++nbStamp;
  for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const bl of cells[i * N + j]) if (bl._nb !== st) { bl._nb = st; out.push(bl); }
  return out;
}
function ray(o, d, maxT, minT = 0.5) {
  const ex = o.x + d.x * maxT, ez = o.z + d.z * maxT;
  let hit = null;
  for (const b of nearby(Math.min(o.x, ex), Math.max(o.x, ex), Math.min(o.z, ez), Math.max(o.z, ez))) {
    if (b.off) continue;
    let t0 = 0, t1 = maxT, ok = true;
    for (const [oo, dd, lo, hi] of [[o.x, d.x, b.minX, b.maxX], [o.y, d.y, b.y0, b.h], [o.z, d.z, b.minZ, b.maxZ]]) {
      if (Math.abs(dd) < 1e-8) { if (oo < lo || oo > hi) { ok = false; break; } }
      else { let a = (lo - oo) / dd, c = (hi - oo) / dd; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break; } }
    }
    if (ok && t0 > minT && (!hit || t0 < hit.t)) hit = { t: t0, p: new V3(o.x + d.x * t0, o.y + d.y * t0, o.z + d.z * t0), b };
  }
  return hit;
}
const cN = new V3();
function collide(pos, vel, r) {
  const res = { ground: false, wallN: null, wallB: null, impact: 0 };
  for (const b of nearby(pos.x - r, pos.x + r, pos.z - r, pos.z + r)) {
    if (b.off) continue;
    const cx = clamp(pos.x, b.minX, b.maxX), cy = clamp(pos.y, b.y0, b.h), cz = clamp(pos.z, b.minZ, b.maxZ);
    cN.set(pos.x - cx, pos.y - cy, pos.z - cz);
    const d2 = cN.lengthSq(); if (d2 >= r * r) continue;
    let pen;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); cN.divideScalar(d); pen = r - d; }
    else {
      const o = [[pos.x - b.minX, -1, 0, 0], [b.maxX - pos.x, 1, 0, 0], [b.h - pos.y, 0, 1, 0], [b.y0 > 0 ? pos.y - b.y0 : Infinity, 0, -1, 0],[pos.z - b.minZ, 0, 0, -1], [b.maxZ - pos.z, 0, 0, 1]].sort((a, c) => a[0] - c[0])[0];
      cN.set(o[1], o[2], o[3]); pen = o[0] + r;
    }
    pos.addScaledVector(cN, pen);
    const vn = vel.dot(cN);
    if (vn < 0) { res.impact = Math.max(res.impact, -vn); vel.addScaledVector(cN, -vn); }
    if (cN.y > 0.6) res.ground = true;
    else if (Math.abs(cN.y) < 0.35) {
      res.wallN = Math.abs(cN.x) > Math.abs(cN.z) ? new V3(Math.sign(cN.x), 0, 0) : new V3(0, 0, Math.sign(cN.z));
      res.wallB = b;
    }
  }
  if (pos.y < 8) for (const c of cars) {
    if (Math.abs(c.x - pos.x) > 9 || Math.abs(c.z - pos.z) > 9) continue;
    for (const b of c.boxes) {
      const cx = clamp(pos.x, b.minX, b.maxX), cy = clamp(pos.y, b.y0, b.h), cz = clamp(pos.z, b.minZ, b.maxZ);
      cN.set(pos.x - cx, pos.y - cy, pos.z - cz);
      const d2 = cN.lengthSq(); if (d2 >= r * r) continue;
      let pen;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); cN.divideScalar(d); pen = r - d; } else { cN.set(0, 1, 0); pen = b.h - pos.y + r; }
      pos.addScaledVector(cN, pen);
      const vn = vel.dot(cN); if (vn < 0) vel.addScaledVector(cN, -vn);
      if (cN.y > 0.6) { res.ground = true; res.car = c; }
    }
  }
  if (pos.y <= r) { pos.y = r; if (vel.y < 0) vel.y = 0; res.ground = true; }
  const lim = HALF - 2;
  if (Math.abs(pos.x) > lim) { pos.x = Math.sign(pos.x) * lim; vel.x = 0; }
  if (Math.abs(pos.z) > lim) { pos.z = Math.sign(pos.z) * lim; vel.z = 0; }
  return res;
}
function surfaceY(x, y, z) { const h = ray(new V3(x, y + 0.5, z), new V3(0, -1, 0), 500, 0); return h ? h.p.y : 0; }

/* ---------- Figures (hero & thugs share a rig) ---------- */
// people: a shaped torso, hips, neck, skin-coloured hands, and (for everyone but the hero) a face and hair
const CIVVIES_SKIN = 0xe0b08a;
function makeFigure(c) {
  const g = new THREE.Group(), L = {}, hero = !!c.hero;
  const body = new THREE.MeshLambertMaterial({ color: c.body, emissive: c.bodyE || 0 });
  const legs = new THREE.MeshLambertMaterial({ color: c.legs, emissive: c.legsE || 0 });
  const head = new THREE.MeshLambertMaterial({ color: c.head, emissive: c.headE || 0 });
  const arms = c.arms ? new THREE.MeshLambertMaterial({ color: c.arms }) : body;
  const bootsM = c.boots ? new THREE.MeshLambertMaterial({ color: c.boots }) : legs;
  const handM = hero ? arms : head;
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  // chest tapers into the waist; hips in trouser colour
  const torso = box(0.88, 0.62, 0.48, body); torso.position.y = 0.42; g.add(torso);
  const waist = box(0.74, 0.5, 0.42, body); waist.position.y = -0.02; g.add(waist);
  const hips = box(0.78, 0.3, 0.45, legs); hips.position.y = -0.3; g.add(hips);
  for (const s of [-1, 1]) { const sh = new THREE.Mesh(FIG.hand, body); sh.scale.setScalar(1.35); sh.position.set(s * 0.44, 0.62, 0); g.add(sh); }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10), head); neck.position.y = 0.78; g.add(neck);
  let hd, hair = null;
  if (hero) { hd = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), head); hd.position.y = 1.05; g.add(hd); }
  else {
    hd = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), head); hd.scale.set(0.92, 1.1, 1); hd.position.y = 1.08; g.add(hd);
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(FACE.eye, FACE.white); w.scale.set(1.3, 0.9, 0.5); w.position.set(s * 0.11, 1.12, 0.29); g.add(w);
      const e = new THREE.Mesh(FACE.eye, FACE.dark); e.scale.setScalar(0.62); e.position.set(s * 0.11, 1.12, 0.31); g.add(e);
      const b = new THREE.Mesh(FACE.brow, FACE.dark); b.position.set(s * 0.11, 1.2, 0.3); b.rotation.z = s * -0.12; g.add(b);
      const ear = new THREE.Mesh(FACE.ear, head); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * 0.29, 1.08, 0); g.add(ear);
    }
    const nose = new THREE.Mesh(FACE.nose, head); nose.position.set(0, 1.05, 0.32); g.add(nose);
    const mouth = new THREE.Mesh(FACE.mouth, new THREE.MeshBasicMaterial({ color: 0x6a3030 })); mouth.position.set(0, 0.95, 0.3); g.add(mouth);
    const hm = new THREE.MeshLambertMaterial({ color: c.hair != null ? c.hair : HAIRS[(Math.random() * HAIRS.length) | 0] });
    const style = c.hairStyle || (Math.random() < 0.12 ? 'bald' : Math.random() < 0.35 ? 'long' : Math.random() < 0.15 ? 'bun' : 'short');
    if (style !== 'bald') {
      hair = new THREE.Group();
      const cap = new THREE.Mesh(FACE.cap, hm); cap.scale.set(0.94, 1, 1.02); cap.position.y = 1.1; cap.rotation.x = -0.35; hair.add(cap);
      if (style === 'long') { const l = new THREE.Mesh(FACE.long, hm); l.position.set(0, 0.92, -0.2); hair.add(l); }
      if (style === 'bun') { const b = new THREE.Mesh(FACE.bun, hm); b.position.set(0, 1.32, -0.22); hair.add(b); }
      g.add(hair);
    }
    hair && (hair.mat = hm);
  }
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.21, -0.32, 0);
    const leg = new THREE.Mesh(FIG.leg, legs); leg.position.y = -0.45; hip.add(leg);
    const boot = box(0.3, 0.22, 0.46, bootsM); boot.position.set(0, -0.93, 0.07); hip.add(boot);
    g.add(hip); L[s < 0 ? 'legL' : 'legR'] = hip;
    const sh = new THREE.Group(); sh.position.set(s * 0.56, 0.6, 0);
    const arm = new THREE.Mesh(FIG.arm, arms); arm.position.y = -0.42; sh.add(arm);
    const hand = new THREE.Mesh(FIG.hand, handM); hand.scale.set(0.85, 1.1, 0.7); hand.position.y = -0.9; sh.add(hand);
    g.add(sh); L[s < 0 ? 'armL' : 'armR'] = sh;
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { g, L, body, torso, legs, head, boots: bootsM, hair };
}
const hero = makeFigure({ hero: true, body: 0xd8202a, bodyE: 0x300004, legs: 0x2350c8, legsE: 0x050c30, head: 0xd8202a, headE: 0x300004, boots: 0xd8202a });
const heroMats = {};
{
  const blue = heroMats.side = new THREE.MeshLambertMaterial({ color: 0x2350c8, emissive: 0x050c30 });
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.52), blue); sideL.position.set(-0.36, 0.05, 0); hero.g.add(sideL);
  const sideR = sideL.clone(); sideR.position.x = 0.36; hero.g.add(sideR);
  heroMats.emblem = new THREE.MeshBasicMaterial({ color: 0x05071a });
  const spider = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.05), heroMats.emblem);
  spider.position.set(0, 0.35, 0.26); spider.rotation.z = Math.PI / 4; hero.g.add(spider);
  const white = heroMats.eyes = new THREE.MeshBasicMaterial({ color: 0xeef1ff });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), white);
    eye.scale.set(1, 1.5, 0.4); eye.position.set(s * 0.15, 1.1, 0.33); eye.rotation.z = -s * 0.5; hero.g.add(eye);
  }
  scene.add(hero.g);
  hero.g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const webTex = canvasTex(256, 256, g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(i * Math.PI / 4) * 200, 128 + Math.sin(i * Math.PI / 4) * 200); g.stroke(); }
    for (let r = 22; r < 200; r += 24) {
      g.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = i * Math.PI / 4, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
        if (!i) g.moveTo(x, y); else g.quadraticCurveTo(128 + Math.cos(a - Math.PI / 8) * r * 0.8, 128 + Math.sin(a - Math.PI / 8) * r * 0.8, x, y);
      }
      g.stroke();
    }
  });
  for (const m of [hero.body, hero.head, hero.boots]) { m.map = webTex; m.needsUpdate = true; }
  heroMats.webTex = webTex;
  // street clothes: hair and a face, shown when the suit is hung up
  heroMats.hair = new THREE.Mesh(new THREE.SphereGeometry(0.405, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshLambertMaterial({ color: 0x3a2418 }));
  heroMats.hair.position.y = 1.07; heroMats.hair.rotation.x = -0.25; heroMats.hair.visible = false; hero.g.add(heroMats.hair);
  heroMats.face = new THREE.Group();
  for (const sx of [-0.13, 0.13]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0x1a1a1a })); e.position.set(sx, 1.1, 0.35); heroMats.face.add(e); }
  heroMats.face.visible = false; hero.g.add(heroMats.face);
  // mask pulled up to the nose: chin, mouth and nose show, the rolled-up edge sits across the face
  const mu = heroMats.maskUp = new THREE.Group(), skin = new THREE.MeshLambertMaterial({ color: CIVVIES_SKIN }), th0 = 1.8;
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.386, 18, 8, Math.PI / 2 - 1.35, 2.7, th0, Math.PI - th0 - 0.25), skin); chin.position.y = 1.05; mu.add(chin);
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.384 * Math.sin(th0), 0.042, 8, 28), hero.head); roll.rotation.x = Math.PI / 2; roll.scale.set(1, 1, 0.8); roll.position.y = 1.05 + 0.384 * Math.cos(th0); mu.add(roll);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skin); nose.scale.set(1, 0.8, 1); nose.position.set(0, 0.925, 0.37); mu.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.02), new THREE.MeshBasicMaterial({ color: 0x6a3030 })); mouth.position.set(0, 0.86, 0.33); mouth.rotation.x = -0.5; mu.add(mouth);
  mu.visible = false; hero.g.add(mu);
}
// the mask: U pulls it up to your nose (eat, talk, breathe), U again pulls it back down
let maskUp = false, maskSeenT = 0;
function toggleMask(force) {
  if (!suitOn) { banner("You're not wearing the mask."); return; }
  maskUp = force !== undefined ? force : !maskUp; maskSeenT = 0; sfx('whoosh');
  if (force === undefined) banner(maskUp ? 'Mask up (U to pull it down)' : 'Mask down');
}
function updateMask(dt) {
  heroMats.maskUp.visible = suitOn && maskUp && !(fp && !cut);
  if (!maskUp || !suitOn) return;
  maskSeenT += dt;
  if (maskSeenT > 6 && !P.inside && P.pos.y < 4 && !cut) { maskSeenT = -40; pop('People on the street can see your face! U pulls the mask down.'); }
}

/* ---------- Suits ---------- */
const SUITS = [
  { id: 'classic', name: 'Classic', body: 0xd8202a, legs: 0x2350c8, head: 0xd8202a, boots: 0xd8202a, side: 0x2350c8, emblem: 0x05071a, eyes: 0xeef1ff },
  { id: 'black', name: 'Black Suit', body: 0x17171d, legs: 0x17171d, head: 0x17171d, boots: 0x17171d, side: 0x17171d, emblem: 0xf2f2f2, eyes: 0xf2f2f2 },
  { id: 'iron', name: 'Iron Spider', body: 0xb3131c, legs: 0xb3131c, head: 0xb3131c, boots: 0xd9a21b, side: 0xd9a21b, emblem: 0xffc24d, eyes: 0xfff2c0 },
  { id: 'stealth', name: 'Stealth', body: 0x2a2e38, legs: 0x1b1e25, head: 0x2a2e38, boots: 0x1b1e25, side: 0x1b1e25, emblem: 0x39ff88, eyes: 0x39ff88 },
  { id: 'scarlet', name: 'Scarlet', body: 0x2350c8, legs: 0xc0182a, head: 0xc0182a, boots: 0xc0182a, side: 0xc0182a, emblem: 0xc0182a, eyes: 0xeef1ff },
  { id: 'noir', name: 'Noir', body: 0x2e2e31, legs: 0x1c1c1e, head: 0x2e2e31, boots: 0x4a3420, side: 0x1c1c1e, emblem: 0x111111, eyes: 0xffc24d },
  { id: 'midnight', name: 'Midnight', body: 0x101014, legs: 0x101014, head: 0x101014, boots: 0xd8202a, side: 0xd8202a, emblem: 0xd8202a, eyes: 0xeef1ff },
  { id: 'miles', name: 'Miles Morales', body: 0x121216, legs: 0x121216, head: 0x121216, boots: 0x121216, side: 0x121216, emblem: 0xe0202c, eyes: 0xf4f4f4 },
  { id: 'arctic', name: 'Arctic', body: 0xe8ecf8, legs: 0x8c96bf, head: 0xe8ecf8, boots: 0x1b1e25, side: 0x1b1e25, emblem: 0x1b1e25, eyes: 0x5fd3ff }
];
let suitId = 'classic';
try { suitId = localStorage.getItem('thwip-suit') || 'classic'; } catch (e) {}
const hexCss = h => '#' + h.toString(16).padStart(6, '0');
/* ---------- Suit look: sculpted torso, painted textures with raised webbing, lens eyes ---------- */
const SUIT_STYLE = {
  classic: { web: 'dark', panels: true, belt: true, emblem: 'small', shorts: true },
  black: { web: 'light', panels: false, belt: false, emblem: 'big', shorts: false },
  iron: { web: 'plates', panels: true, belt: true, emblem: 'big', shorts: false },
  stealth: { web: 'glow', panels: false, belt: false, emblem: 'small', shorts: false },
  scarlet: { web: 'dark', panels: true, belt: false, emblem: 'big', shorts: false },
  noir: { web: 'light', panels: false, belt: true, emblem: 'small', shorts: false },
  midnight: { web: 'red', panels: false, belt: false, emblem: 'big', shorts: false },
  arctic: { web: 'dark', panels: true, belt: true, emblem: 'small', shorts: false },
  miles: { web: 'red', panels: false, belt: false, emblem: 'big', shorts: false, spray: true, soles: 0xe0202c }
};
const suitTexCache = {};
// suits you design yourself (saved between visits)
let mySuits = [];
try { mySuits = JSON.parse(localStorage.getItem('thwip-mysuits') || '[]'); } catch (e) {}
for (const m of mySuits) if (m && m.s && !SUITS.some(x => x.id === m.s.id)) { SUITS.push(m.s); SUIT_STYLE[m.s.id] = m.st; }
const saveMySuits = () => { try { localStorage.setItem('thwip-mysuits', JSON.stringify(mySuits)); } catch (e) {} };
function spiderGlyph(g, x, y, sz, col, big) {
  g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
  g.beginPath(); g.ellipse(0, -sz * 0.18, sz * 0.13, sz * 0.17, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(0, sz * 0.2, sz * 0.16, sz * 0.3, 0, 0, 7); g.fill();
  g.lineWidth = sz * (big ? 0.06 : 0.05);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const a0 = (-0.9 + i * 0.5), kx = Math.cos(a0) * sz * 0.35, ky = Math.sin(a0) * sz * 0.35 - sz * 0.05;
    g.beginPath(); g.moveTo(0, -sz * 0.05 + i * sz * 0.06); g.lineTo(s * kx, ky - sz * 0.12); g.lineTo(s * (kx + sz * 0.14), ky + (i < 2 ? -sz * 0.2 : sz * 0.25)); g.stroke();
  }
  g.restore();
}
// simple webbing: thin lines, a classic radial web on the chest and mask, a light grid on arms and legs
function webStrokes(g, style, draw) {
  g.strokeStyle = style === 'none' ? 'rgba(0,0,0,0)' : style === 'glow' ? 'rgba(57,255,136,.6)' : style === 'red' ? 'rgba(216,32,42,.85)' : style === 'light' ? 'rgba(220,225,235,.45)' : 'rgba(0,0,0,.55)';
  g.lineWidth = 2; draw();
}
const hexs = c => '#' + c.toString(16).padStart(6, '0');
// suit patterns: 'classic' is the usual spider web; the rest cover each part evenly
const PATTERNS = [['classic', 'Classic web'], ['none', 'No pattern'], ['grid', 'Grid'], ['diamond', 'Diamonds'], ['honey', 'Honeycomb'], ['stripes', 'Stripes'], ['dots', 'Dots'], ['zigzag', 'Lightning']];
function paintPattern(g, kind, W, H) {
  const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  if (kind === 'grid') { for (let x = 0; x <= W; x += 40) line(x, 0, x, H); for (let y = 0; y <= H; y += 40) line(0, y, W, y); }
  else if (kind === 'diamond') { for (let x = -H; x <= W + H; x += 46) { line(x, 0, x + H, H); line(x, H, x + H, 0); } }
  else if (kind === 'honey') { const r = 22, hx = r * Math.sqrt(3); for (let row = 0, y = 0; y < H + r * 2; row++, y += r * 1.5) for (let x = (row % 2) * hx / 2; x < W + hx; x += hx) { g.beginPath(); for (let k = 0; k <= 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; k ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); } }
  else if (kind === 'stripes') { const lw = g.lineWidth; g.lineWidth = 7; for (let x = 18; x < W; x += 52) line(x, 0, x, H); g.lineWidth = lw; }
  else if (kind === 'dots') { g.fillStyle = g.strokeStyle; for (let y = 16, r = 0; y < H; y += 34, r++) for (let x = 16 + (r % 2) * 17; x < W; x += 34) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); } }
  else if (kind === 'zigzag') { const lw = g.lineWidth; g.lineWidth = 4; for (let y = 20; y < H; y += 56) { g.beginPath(); for (let x = 0, k = 0; x <= W + 30; x += 30, k++) k ? g.lineTo(x, y + (k % 2 ? 18 : -18)) : g.moveTo(x, y); g.stroke(); } g.lineWidth = lw; }
}
function radialWeb(g, cx, cy, spokes, step, maxR, squash) {
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR * squash); g.stroke(); }
  for (let r = step; r < maxR; r += step) {
    g.beginPath();
    for (let i = 0; i <= spokes; i++) { const a = i / spokes * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * squash; if (!i) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  }
}
function makeSuitTextures(s) {
  if (suitTexCache[s.id]) return suitTexCache[s.id];
  const st = SUIT_STYLE[s.id] || SUIT_STYLE.classic, web = st.web === 'plates' ? 'dark' : st.web, W = 1024, H = 512, wp = st.webParts || {}, pat = st.pattern || 'classic', on = k => wp[k] !== false && pat !== 'none';
  const torso = canvasTex(W, H, g => {
    g.fillStyle = hexs(s.body); g.fillRect(0, 0, W, H);
    if (st.panels) { g.fillStyle = hexs(s.side); for (const cx of [256, 768]) { g.beginPath(); g.moveTo(cx - 50, 0); g.lineTo(cx - 130, H); g.lineTo(cx + 130, H); g.lineTo(cx + 50, 0); g.fill(); } }
    if (st.shorts) { g.fillStyle = hexs(s.legs); g.fillRect(0, 440, W, H - 440); }
    if (st.belt) { g.fillStyle = hexs(st.shorts ? s.legs : s.side); g.fillRect(0, 420, W, 22); }
    if (on('body')) webStrokes(g, web, () => { if (pat !== 'classic') { paintPattern(g, pat, W, H); return; } radialWeb(g, 512, 230, 12, 40, 560, 0.9); radialWeb(g, 0, 230, 12, 40, 560, 0.9); radialWeb(g, 1024, 230, 12, 40, 560, 0.9); });
    const big = st.emblem === 'big';
    spiderGlyph(g, 512, big ? 215 : 205, big ? 260 : 150, hexs(s.emblem), big);
    for (const bx of [0, 1024]) spiderGlyph(g, bx, 250, big ? 300 : 220, hexs(s.emblem), big);
    if (st.spray) { // spray-paint speckles around the emblem
      g.fillStyle = hexs(s.emblem);
      for (let i = 0; i < 900; i++) { const a = Math.random() * 6.28, r = 60 + Math.random() * 120, cx2 = [512, 0, 1024][i % 3]; g.globalAlpha = Math.random() * 0.7; g.fillRect(cx2 + Math.cos(a) * r, 220 + Math.sin(a) * r * 0.8, 2.5, 2.5); }
      g.globalAlpha = 1;
    }
  });
  const head = canvasTex(512, 256, g => {
    g.fillStyle = hexs(s.head); g.fillRect(0, 0, 512, 256);
    if (on('head')) webStrokes(g, web, () => { if (pat !== 'classic') { paintPattern(g, pat, 512, 256); return; } for (const cx of [128, 640, -384]) radialWeb(g, cx, 150, 12, 22, 420, 0.65); });
  });
  const limb = (col, withWeb) => canvasTex(256, 512, g => {
    g.fillStyle = hexs(col); g.fillRect(0, 0, 256, 512);
    if (withWeb && pat !== 'none') webStrokes(g, web, () => {
      if (pat !== 'classic') { paintPattern(g, pat, 256, 512); return; }
      for (let x = 0; x <= 256; x += 43) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
      for (let y = 20; y < 512; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    });
  });
  const boot = limb(s.boots, on('boots'));
  if (st.soles) { const c = boot.image, g = c.getContext('2d'); g.fillStyle = hexs(st.soles); g.fillRect(0, 512 - 70, 256, 70); boot.needsUpdate = true; }
  return (suitTexCache[s.id] = { torso, head, arm: limb(s.body, on('arms')), leg: limb(s.legs, wp.legs !== undefined ? wp.legs : s.legs === s.body || web !== 'dark'), boot });
}
// the sculpted torso (shoulders, chest, narrow waist, hips) used when the suit is on
heroMats.torsoMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
heroMats.armMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
{
  const prof = [[0.36, -0.46], [0.37, -0.3], [0.33, -0.12], [0.38, 0.1], [0.45, 0.34], [0.47, 0.52], [0.4, 0.68], [0.22, 0.8], [0.12, 0.86]].map(([r, y]) => new THREE.Vector2(r, y));
  const lathe = new THREE.LatheGeometry(prof, 32, Math.PI);
  const torso = new THREE.Mesh(lathe, heroMats.torsoMat); torso.scale.set(1, 1, 0.62); torso.castShadow = true;
  hero.g.add(torso); heroMats.suitTorso = torso;
  heroMats.boxParts = hero.g.children.slice(0, 3);
  for (const side of ['armL', 'armR']) hero.L[side].traverse(o => { if (o.isMesh) o.material = heroMats.armMat; });
  for (const o of hero.g.children.slice(3, 5)) o.material = heroMats.armMat;
  // remove the old flat panels, emblem and eye blobs (the textures and lenses replace them)
  for (const o of hero.g.children.slice()) if (o.isMesh && (o.material === heroMats.side || o.material === heroMats.emblem || o.material === heroMats.eyes)) hero.g.remove(o);
  // lens eyes with thick dark frames
  const lens = new THREE.Shape();
  lens.moveTo(0.015, -0.02); lens.quadraticCurveTo(0.0, 0.05, 0.05, 0.085); lens.quadraticCurveTo(0.13, 0.115, 0.2, 0.06);
  lens.quadraticCurveTo(0.225, 0.02, 0.19, -0.03); lens.quadraticCurveTo(0.12, -0.085, 0.05, -0.07); lens.quadraticCurveTo(0.02, -0.055, 0.015, -0.02);
  const lg = new THREE.ShapeGeometry(lens, 12); lg.translate(-0.1, 0, 0);
  heroMats.frame = new THREE.MeshBasicMaterial({ color: 0x07070c, side: THREE.DoubleSide });
  heroMats.eyes.side = THREE.DoubleSide;
  heroMats.lenses = new THREE.Group();
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(sx * 0.15, 1.115, 0.338); eg.rotation.set(-0.12, sx * 0.42, sx * -0.05); eg.scale.set(sx, 1, 1);
    const fr = new THREE.Mesh(lg, heroMats.frame); fr.scale.setScalar(1.24); fr.position.z = -0.006; eg.add(fr);
    const ln = new THREE.Mesh(lg, heroMats.eyes); eg.add(ln);
    heroMats.lenses.add(eg);
  }
  hero.g.add(heroMats.lenses);
}
function suitLook(on, s) {
  heroMats.suitTorso.visible = on; for (const o of heroMats.boxParts) o.visible = !on;
  heroMats.lenses.visible = on;
  if (on) {
    const tx = makeSuitTextures(s);
    for (const [m, t] of [[heroMats.torsoMat, tx.torso], [hero.head, tx.head], [heroMats.armMat, tx.arm], [hero.legs, tx.leg], [hero.boots, tx.boot]]) {
      m.color.setHex(0xffffff); m.emissive && m.emissive.setHex(0x0b0b0e); m.map = t; m.needsUpdate = true;
    }
    hero.body.color.setHex(s.body);
  } else {
    for (const [m, c] of [[heroMats.armMat, CIVVIES.body], [heroMats.torsoMat, CIVVIES.body]]) { m.color.setHex(c); if (m.map) { m.map = null; m.needsUpdate = true; } }
  }
}

function applySuit(id) {
  const s = SUITS.find(x => x.id === id) || SUITS[0];
  suitId = s.id;
  for (const [mat, c] of [[hero.body, s.body], [hero.legs, s.legs], [hero.head, s.head], [hero.boots, s.boots], [heroMats.side, s.side]]) {
    mat.color.setHex(c); mat.emissive.setHex(c).multiplyScalar(0.12);
  }
  heroMats.emblem.color.setHex(s.emblem); heroMats.eyes.color.setHex(s.eyes);
  suitLook(true, s);
  heroMats.emblem.visible = heroMats.eyes.visible = true;
  heroMats.hair.visible = heroMats.face.visible = false;
  try { localStorage.setItem('thwip-suit', s.id); } catch (e) {}
  document.querySelectorAll('.suit').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === s.id)));
  return s;
}
function renderSuitList() {
  $('suitList').innerHTML = SUITS.filter(s => s.id !== '__preview').map(s =>
    `<button class="suit" type="button" data-id="${s.id}" aria-pressed="${s.id === suitId}"><i style="--a:${hexCss(s.body)};--b:${hexCss(s.legs === s.body ? s.emblem : s.legs)}"></i>${String(s.name).replace(/[&<>"]/g, '')}</button>`).join('');
}
renderSuitList();
$('suitList').addEventListener('click', e => { const b = e.target.closest('.suit'); if (b) { applySuit(b.dataset.id); if (!suitOn && originDone) setSuitOn(true); else if (!originDone) setSuitOn(false); } });
applySuit(suitId);

/* ---------- Danny ---------- */
const ned = makeFigure({ hair: 0x1a1410, hairStyle: 'short', body: 0xe0a23a, legs: 0x3a4a6a, head: 0xb9875f, boots: 0x222222 });
ned.g.scale.set(1.15, 1, 1.15);
{
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.08), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  glasses.position.set(0, 1.12, 0.33); ned.g.add(glasses);
  const headset = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 16, Math.PI), new THREE.MeshLambertMaterial({ color: 0x222222 }));
  headset.position.set(0, 1.1, 0); ned.g.add(headset);
  const chair = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1, 1.1), new THREE.MeshLambertMaterial({ color: 0x222831 }));
  chair.position.copy(APT.nedPos).add(new V3(0, -0.75, 0.25)); scene.add(chair);
}
ned.g.position.copy(APT.nedPos); ned.g.rotation.y = Math.PI;
ned.L.legL.rotation.x = ned.L.legR.rotation.x = -1.45;
scene.add(ned.g);
/* ---------- The suit on its hanger ---------- */
let suitOn = true;
const CIVVIES = { body: 0x3d6fb6, legs: 0x2a3a5a, head: CIVVIES_SKIN, boots: 0xeeeeee };
const hung = makeFigure({ hero: true, body: 0xd8202a, legs: 0x2350c8, head: 0xd8202a, boots: 0xd8202a });
const hungEyes = new THREE.MeshBasicMaterial({ color: 0xeef1ff });
for (const sx of [-1, 1]) {
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), hungEyes);
  eye.scale.set(1, 1.5, 0.4); eye.position.set(sx * 0.15, 1.1, 0.33); eye.rotation.z = -sx * 0.5; hung.g.add(eye);
}
hung.g.position.copy(APT.rackPos).add(new V3(0.3, 0.32, 0)); hung.g.rotation.y = Math.PI / 2;
hung.L.armL.rotation.z = -0.2; hung.L.armR.rotation.z = 0.2; hung.L.legL.rotation.z = -0.05; hung.L.legR.rotation.z = 0.05;
hung.g.visible = false; scene.add(hung.g);
function setSuitOn(on) {
  suitOn = on; if (!on) maskUp = false;
  if (on && originStep === 'suit') { try { gear.shooters = true; saveGear(); } catch (e) {} }
  const s = SUITS.find(x => x.id === suitId) || SUITS[0];
  if (on) applySuit(s.id);
  else {
    for (const [m, c] of [[hero.body, CIVVIES.body], [hero.legs, CIVVIES.legs], [hero.head, CIVVIES.head], [hero.boots, CIVVIES.boots], [heroMats.side, CIVVIES.body]]) {
      m.color.setHex(c); m.emissive.setHex(0); if (m.map) { m.map = null; m.needsUpdate = true; }
    }
    heroMats.emblem.visible = heroMats.eyes.visible = false;
    suitLook(false, s);
    heroMats.hair.visible = heroMats.face.visible = true;
    for (const [m, c] of [[hung.body, s.body], [hung.legs, s.legs], [hung.head, s.head], [hung.boots, s.boots]]) m.color.setHex(c);
    for (const m of [hung.body, hung.head, hung.boots]) { m.map = heroMats.webTex; m.needsUpdate = true; }
    hungEyes.color.setHex(s.eyes);
  }
  hung.g.visible = !on && (originStep === 'done' || originStep === 'suit');
}
function needSuit() { if (!hasPowers()) { banner("You're just a regular teenager. For now..."); return; } if (originStep === 'ned' || originStep === 'build') { banner('No web-shooters yet. Build them with Danny at your desk!'); return; } if (originStep === 'suit') { banner('Your new suit is in the closet!'); return; } banner('Your web-shooters are with your suit. Go home and suit up!'); }
function updateNed(dt) {
  if (P) placeNed();
  const target = nedLook && P ? Math.atan2(P.pos.x - ned.g.position.x, P.pos.z - ned.g.position.z) : nedRy;
  let d = target - ned.g.rotation.y;
  while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  ned.g.rotation.y += d * Math.min(1, 6 * dt);
  // Danny only types when he's sitting at a computer (his desk at home, the school computer lab)
  const talking = cut && cut.kind === 'shots' && cut.shots[cut.i] && cut.shots[cut.i].cap && cut.shots[cut.i].cap[0] === 'Danny';
  const atPC = nedAt === 'home' || nedAt === 'lab', inClass = nedAt.startsWith('class'), ph = time % 16;
  const k = Math.min(1, 10 * dt), to = (o, x) => { o.rotation.x += (x - o.rotation.x) * k; };
  updateMonitor(dt);
  if (hang) { const kk = hang.kind === 'kart'; to(ned.L.armR, kk ? -1.25 + Math.sin(time * 23) * 0.06 : -0.35); to(ned.L.armL, kk ? -1.25 + Math.cos(time * 19) * 0.06 : -0.3); return; }
  if (talking) { to(ned.L.armR, -0.9 + Math.sin(time * 7) * 0.45); to(ned.L.armL, -0.5 + Math.cos(time * 5) * 0.25); }
  else if (nedLook) { to(ned.L.armL, -0.3); to(ned.L.armR, -0.4 + Math.sin(time * 6) * 0.35); }
  else if (atPC && ph > 13.5) { to(ned.L.armL, Math.PI - 0.4); to(ned.L.armR, Math.PI - 0.4); } // stretch break
  else if (atPC && ph > 11) { to(ned.L.armL, -0.4); to(ned.L.armR, -1.9 + Math.sin(time * 3) * 0.1); } // snack
  else if (atPC) { ned.L.armL.rotation.x = -1.1 + Math.sin(time * 20) * 0.08; ned.L.armR.rotation.x = -1.1 + Math.cos(time * 18) * 0.08; }
  else if (inClass) { to(ned.L.armL, -0.8); to(ned.L.armR, ph > 12 ? -2.3 : -0.9 + Math.sin(time * 2.2) * 0.06); } // arms on the desk, sometimes chin in hand
  else { to(ned.L.armL, 0.05 + Math.sin(time * 1.4) * 0.03); to(ned.L.armR, ph > 14 ? Math.PI - 0.5 + Math.sin(time * 9) * 0.3 : 0.05 + Math.cos(time * 1.4) * 0.03); } // standing around, the odd wave
}
const webMat = new THREE.MeshBasicMaterial({ color: 0xeef1ff });
const webMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 6), webMat);
webMesh.visible = false; scene.add(webMesh);
const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2; scene.add(shadow);

/* ---------- Particles ---------- */
const PCOUNT = 400, pPos = new Float32Array(PCOUNT * 3), pCol = new Float32Array(PCOUNT * 3), pVel = [], pLife = new Float32Array(PCOUNT);
for (let i = 0; i < PCOUNT; i++) { pVel.push(new V3()); pPos[i * 3 + 1] = -999; }
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.6, vertexColors: true }));
pts.frustumCulled = false; scene.add(pts);
let pNext = 0;
const tmpCol = new THREE.Color();
function burst(p, n, sp, color = 0xff7a55) {
  tmpCol.setHex(color);
  for (let k = 0; k < n; k++) {
    const i = pNext; pNext = (pNext + 1) % PCOUNT;
    pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
    pCol[i * 3] = tmpCol.r; pCol[i * 3 + 1] = tmpCol.g; pCol[i * 3 + 2] = tmpCol.b;
    pVel[i].set(rnd(-1, 1), rnd(-0.3, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.3, 1) * sp); pLife[i] = rnd(0.4, 0.9);
  }
  pGeo.attributes.color.needsUpdate = true;
}
function updateParticles(dt) {
  for (let i = 0; i < PCOUNT; i++) {
    if (pLife[i] <= 0) continue;
    pLife[i] -= dt; pVel[i].y -= 30 * dt;
    pPos[i * 3] += pVel[i].x * dt; pPos[i * 3 + 1] += pVel[i].y * dt; pPos[i * 3 + 2] += pVel[i].z * dt;
    if (pLife[i] <= 0) pPos[i * 3 + 1] = -999;
  }
  pGeo.attributes.position.needsUpdate = true;
}

/* ---------- Thugs & crimes ---------- */
const CRIMES = 10;
const crimes = [], thugs = [], bullets = [], webShots = [];
const webBlobGeo = new THREE.SphereGeometry(1, 12, 10);
const webBlobMat = new THREE.MeshBasicMaterial({ color: 0xeef1ff, transparent: true, opacity: 0.55 });
const gunGeo = new THREE.BoxGeometry(0.16, 0.22, 0.6), gunMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
const bulletGeo = new THREE.SphereGeometry(0.22, 8, 6), bulletMat = new THREE.MeshBasicMaterial({ color: 0xffd36b });
const shotGeo = new THREE.SphereGeometry(0.35, 8, 6);
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const beaconGeo = new THREE.CylinderGeometry(2.6, 2.6, 500, 16, 1, true);
const JACKETS = [0x2f7d4f, 0x7a5a2a, 0x3d6a8a, 0x6b6b6b], GUNNER_JACKET = 0x6b3fa0;
// police show up once a crime is stopped
const policeCars = [];
const policeBody = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), policeDark = new THREE.MeshLambertMaterial({ color: 0x15151c });
const sirenR = new THREE.MeshBasicMaterial({ color: 0xff2a3a }), sirenB = new THREE.MeshBasicMaterial({ color: 0x2a6aff });
function spawnPolice(c) {
  const g = new THREE.Group();
  const part = (w, h, d, m, x, y) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); p.position.set(x, y, 0); g.add(p); };
  part(2.3, 1.2, 4.8, policeBody, 0, 0.8); part(2.1, 0.8, 2.4, policeDark, 0, 1.8);
  part(0.8, 0.3, 0.4, sirenR, -0.45, 2.35); part(0.8, 0.3, 0.4, sirenB, 0.45, 2.35);
  if (c.b) { g.position.set(c.b.minX - 3.5, 0, (c.b.minZ + c.b.maxZ) / 2); }
  else { g.position.set(c.pos.x + 4, 0, c.pos.z); g.rotation.y = Math.PI / 2; }
  scene.add(g); policeCars.push(g);
}

function makeThug(pos, crime, homeB, gunner) {
  const f = makeFigure({ hairStyle: 'bald', body: gunner ? GUNNER_JACKET : JACKETS[(Math.random() * JACKETS.length) | 0], legs: 0x1e2030, head: 0xc89a7a, arms: 0xc89a7a, boots: 0x111111 });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.62), new THREE.MeshLambertMaterial({ color: 0x15151c })); cap.position.y = 1.32; f.g.add(cap);
  f.torso.material = f.body;
  if (gunner) { const gun = new THREE.Mesh(gunGeo, gunMat); gun.position.set(0, -0.85, 0.25); f.L.armR.add(gun); }
  const blob = new THREE.Mesh(webBlobGeo, webBlobMat); blob.scale.set(0.85, 1.35, 0.6); blob.position.y = 0.2; blob.visible = false; f.g.add(blob);
  f.g.position.copy(pos); scene.add(f.g);
  const t = { ...f, blob, pos: pos.clone(), vel: new V3(), hp: gunner ? 3 : 4, gunner, state: 'idle', timer: 0, cool: rnd(0.5, 1.5), stun: 0, webbed: 0, kT: 0,
    home: pos.clone(), homeB, crime, down: false, flash: 0, yaw: Math.random() * 6, onGround: true, fallFrom: pos.y };
  thugs.push(t); crime.thugs.push(t);
  return t;
}
function setupCrimes() {
  for (const t of thugs) scene.remove(t.g); thugs.length = 0;
  for (const c of crimes) scene.remove(c.beacon); crimes.length = 0;
  for (const b of bullets) scene.remove(b.m); bullets.length = 0;
  for (const s of webShots) scene.remove(s.m); webShots.length = 0;
  for (const p of policeCars) scene.remove(p); policeCars.length = 0;
  const roofs = buildings.filter(b => !b.apt && b.h > 18 && b.h < 95 && b.maxX - b.minX >= 11 && b.maxZ - b.minZ >= 11);
  const sites = [];
  let tries = 0;
  while (sites.length < CRIMES && tries++ < 2000) {
    let s;
    if (sites.length % 2 === 0 && roofs.length) {
      const b = roofs[(Math.random() * roofs.length) | 0];
      s = { pos: new V3((b.minX + b.maxX) / 2, b.h, (b.minZ + b.maxZ) / 2), b };
    } else {
      const i = 1 + ((Math.random() * (N - 1)) | 0), j = 1 + ((Math.random() * (N - 1)) | 0);
      s = { pos: new V3(-HALF + i * PITCH, 0, -HALF + j * PITCH), b: null };
    }
    if (Math.hypot(s.pos.x - APT.spawn.x, s.pos.z - APT.spawn.z) < 60) continue;
    if (sites.some(o => Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z) < 70)) continue;
    sites.push(s);
  }
  for (const s of sites) {
    const beacon = new THREE.Mesh(beaconGeo, beaconMat); beacon.position.set(s.pos.x, s.pos.y + 250, s.pos.z); beacon.visible = crimesOn(); scene.add(beacon);
    const c = { pos: s.pos, b: s.b, beacon, thugs: [], done: false };
    const n = 3 + ((Math.random() * 3) | 0);
    for (let k = 0; k < n; k++) {
      let x, z;
      if (s.b) { x = rnd(s.b.minX + 2, s.b.maxX - 2); z = rnd(s.b.minZ + 2, s.b.maxZ - 2); }
      else { const a = Math.random() * Math.PI * 2, r = rnd(2, 5); x = s.pos.x + Math.cos(a) * r; z = s.pos.z + Math.sin(a) * r; }
      const th = makeThug(new V3(x, s.pos.y + R, z), c, s.b, k % 3 === 2);
      if (k === 3) giveShield(th); else if (k === 4) makeBrute(th);
    }
    crimes.push(c);
  }
  $('crimeTotal').textContent = crimes.length;
}

/* ---------- Game state ---------- */
const R = 1.2, GRAV = 38, SMASH = 24, MAXWEB = 110;
let state = 'title', P = null, yaw = Math.PI * 0.25, pitch = 0.25, time = 0, runTime = 0;
let score = 0, kos = 0, crimesDone = 0, best = 0, hitstop = 0, shake = 0, bannerT = 0;
try { best = +localStorage.getItem('thwip3d-best') || 0; } catch (e) {}
$('best').textContent = best;

function reset() {
  yaw = Math.PI; pitch = 0.15;
  if (P && P.food) hero.L.armR.remove(P.food);
  if (P && P.bag) hero.L.armL.remove(P.bag);
  nedQuest = 'none'; nedMet = false; nedCd = 0; sneak = null; sneakDay = -1;
  P = { pos: APT.spawn.clone(), vel: new V3(), onGround: true, web: null, face: new V3(0, 0, -1), wall: null, wallCd: 0,
    hp: 100, lastHurt: -99, invul: 0, combo: 0, comboT: 0, step: 0, lastAtk: -9, atkCd: 0, atkAnim: 0, kick: false, pending: null, focus: 0, dodgeT: 0, dodgeCd: 0, chargeAt: -1,
    webHeld: false, chainT: 0, webAge: 0, zipT: 0, shotCd: 0, lastSide: 1, boostCd: 0, stickT: 0, trick: null, airTricks: 0, cash: 20, fed: 0, sugar: 0, nedFood: false };
  score = 0; kos = 0; crimesDone = 0; runTime = 0;
  originStep = originDone ? 'done' : 'lab'; originBuilt = 0; if (!originDone) gear.shooters = false; P.woozy = 0; $('stage').classList.remove('woozy');
  if (INT.spider) { INT.spider.position.copy(INT.spiderHome); INT.spider.visible = true; }
  labTrip = false;
  if (fight) { scene.remove(fight.victim.g); fight = null; }
  baronReset();
  if (lecture) { lecture = null; $('notebook').hidden = true; }
  if (dance) { dance = null; $('danceBar').hidden = true; }
  blackout = false;
  if (typeof pe !== 'undefined' && pe) { pe = null; $('peBar').hidden = true; peBall.visible = false; }
  if (cut) { cut = null; thread.visible = false; setCaption(null); $('stage').classList.remove('cine'); $('cineSkip').hidden = true; }
  setupCrimes(); hud(true);
  if (lab) closeLab();
  storyReset(); $('bossBar').hidden = true;
  preReset();
  if (!originDone) setSuitOn(false);
}
function start() {
  if (!profMeta.active) { renderProfiles(); $('profiles').hidden = false; const i = $('pNewName'); if (i && i.focus) i.focus(); return; }
  audio(); reset(); state = 'play';
  $('title').hidden = true; $('over').hidden = true; $('cross').hidden = false; $('obj').hidden = false;
  banner('Press M for the map and your quests');
  lock();
}
function finish(won) {
  if (state !== 'play') return;
  state = 'over'; P.web = null; $('wp').hidden = true; webMesh.visible = false; $('cross').hidden = true; $('obj').hidden = true;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  if (won) score += Math.max(0, 5000 - Math.floor(runTime) * 10);
  const isBest = score > best;
  if (isBest) { best = score; try { localStorage.setItem('thwip3d-best', best); } catch (e) {} }
  $('best').textContent = best;
  $('overTitle').textContent = won ? 'City saved!' : 'Grounded';
  $('cause').textContent = (won ? 'Every gang is webbed up for the police.' : 'The gangs got the better of you.') + (isBest ? ' New best score!' : '');
  $('cause').classList.toggle('newbest', isBest);
  $('rScore').textContent = score; $('rTime').textContent = fmt(runTime);
  $('rCrimes').textContent = crimesDone; $('rKos').textContent = kos;
  setTimeout(() => { $('over').hidden = false; $('again').focus(); }, won ? 1200 : 900);
}
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let lastHud = '';
function hud(force) {
  const fb = $('focusBar'); if (fb) { fb.hidden = !hasPowers(); const segs = fb.querySelectorAll ? fb.querySelectorAll('i') : []; for (let k = 0; k < segs.length; k++) { const v = clamp((P.focus || 0) - k, 0, 1); segs[k].firstChild.style.width = (v * 100) + '%'; segs[k].classList.toggle('full', v >= 1); } }
  const key = score + '|' + kos + '|' + crimesDone + '|' + Math.ceil(P.hp) + '|' + P.combo + '|' + (P.fed > 0) + '|' + (P.sugar > 0) + '|' + P.cash + '|' + ((P.focus || 0) >= 1);
  $('fed').hidden = !(P.fed > 0); $('sugar').hidden = !(P.sugar > 0); $('cash').textContent = '$' + P.cash;
  if (key === lastHud && !force) return; lastHud = key;
  $('score').textContent = score; $('kos').textContent = kos; $('crimes').textContent = crimesDone;
  $('hpBar').style.width = Math.max(0, P.hp) + '%';
  $('combo').textContent = 'x' + P.combo + ' combo' + (P.combo >= FINISH_AT || (P.focus || 0) >= 1 ? ' · K: FINISHER' : '');
  $('combo').classList.toggle('on', P.combo >= 2);
}
function banner(text) { const b = $('banner'); b.textContent = text; b.classList.add('on'); bannerT = 2.2; }

/* ---------- Webs & swinging ---------- */
const camDir = new V3();
function aimHit() {
  camera.getWorldDirection(camDir);
  return ray(camera.position, camDir, 170);
}
function camFwd() { return new V3(-Math.sin(yaw), 0, -Math.cos(yaw)); }
function findAnchor() {
  const a = aimHit();
  if (a && a.p.y > P.pos.y + 3 && a.p.distanceTo(P.pos) < MAXWEB) return a.p;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const dir = hs > 6 ? new V3(P.vel.x / hs, 0, P.vel.z / hs) : camFwd();
  // blend toward where the camera looks so steering follows the view
  dir.lerp(camFwd(), hs > 6 ? 0.35 : 1).normalize();
  const side = new V3(dir.z, 0, -dir.x);
  let best = null, bestS = -Infinity, bestSide = 0;
  for (const ahead of [22, 32, 44]) for (const lat of [0, -14, 14, -26, 26]) for (const up of [30, 42, 20]) {
    const target = P.pos.clone().addScaledVector(dir, ahead).addScaledVector(side, lat); target.y += up;
    const d = target.sub(P.pos).normalize();
    const h = ray(P.pos, d, MAXWEB);
    if (!h) continue;
    const above = h.p.y - P.pos.y; if (above < 6) continue;
    const rel = h.p.clone().sub(P.pos), fwd = rel.dot(dir), sl = rel.dot(side), l = Math.abs(sl);
    // like the console games: anchors sit ahead and off to one side, alternating left and right
    const s = -Math.abs(above - 32) * 0.5 - Math.abs(fwd - 28) * 0.35 - Math.abs(l - 10) * 0.12 + (l > 4 && Math.sign(sl) !== P.lastSide ? 5 : 0);
    if (s > bestS) { bestS = s; best = h.p; bestSide = Math.sign(sl); }
  }
  if (best) { P.lastSide = bestSide || -P.lastSide; return best; }
  // fallback: the side of any taller building within reach
  let bd = Infinity;
  const probe = P.pos.clone().addScaledVector(dir, 25);
  for (const b of nearby(P.pos.x - 90, P.pos.x + 90, P.pos.z - 90, P.pos.z + 90)) {
    if (b.h < P.pos.y + 6) continue;
    const p = new V3(clamp(probe.x, b.minX, b.maxX), Math.min(b.h, P.pos.y + 34), clamp(probe.z, b.minZ, b.maxZ));
    const d = p.distanceTo(P.pos); if (d < bd && d < MAXWEB) { bd = d; best = p; }
  }
  return best;
}
function fireWeb() {
  if (state !== 'play' || P.web) return;
  if (!webReady(0.7)) return;
  const anchor = findAnchor();
  if (!anchor) { sfx('miss'); return; }
  if (P.wall) { P.wall = null; P.wallCd = 0.3; }
  if (P.onGround) { P.vel.y = Math.max(P.vel.y, 11); P.onGround = false; }
  const d = anchor.distanceTo(P.pos);
  P.web = { a: anchor, len: d, target: Math.max(8, d * 0.82) };
  P.webAge = 0;
  const floorClear = anchor.y - R - 1.5;
  if (floorClear > 8) P.web.target = Math.min(P.web.target, floorClear);
  webMesh.visible = true; sfx('thwip');
}
function releaseWeb(chain) {
  if (!P || !P.web) return;
  const a = P.web.a; P.web = null; webMesh.visible = false;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (hs > 8) {
    const good = P.vel.y > 2 && P.pos.y > a.y - 30;
    P.vel.y += good ? 11 : 5;
    P.vel.x += P.vel.x / hs * (good ? 7 : 3); P.vel.z += P.vel.z / hs * (good ? 7 : 3);
  }
  if (chain) P.chainT = 0.14;
}
function zip() {
  if (state !== 'play') return;
  if (!webReady(1)) return;
  const h = aimHit();
  if (!h || h.p.distanceTo(P.pos) > 140) {
    // mid-air web zip: a quick forward burst
    if (!P.onGround && !P.wall && P.boostCd <= 0) {
      if (P.web) releaseWeb(false);
      P.vel.addScaledVector(camFwd(), 26); P.vel.y = Math.max(P.vel.y, 0) + 7; P.boostCd = 0.7;
      burst(P.pos, 8, 6, 0xeef1ff); sfx('thwip');
    } else sfx('miss');
    return;
  }
  if (P.web) { P.web = null; webMesh.visible = false; }
  if (P.wall) { P.wall = null; P.wallCd = 0.2; }
  const d = h.p.clone().sub(P.pos).normalize();
  P.vel.copy(d).multiplyScalar(62); P.vel.y += 4; P.zipT = 0.5; P.onGround = false;
  P.zipLine = { a: h.p, t: 0.25 };
  sfx('thwip');
}

/* ---------- Combat ---------- */
function hurtPlayer(dmg, from) {
  if (gear.upg && gear.upg.armor) dmg *= 0.75;
  if (P.invul > 0 || P.dodgeT > 0 || state !== 'play') return;
  P.hp -= dmg; P.invul = 0.45; P.lastHurt = runTime; P.combo = 0;
  const d = P.pos.clone().sub(from); d.y = 0; d.normalize();
  P.vel.addScaledVector(d, 14); P.vel.y += 6;
  if (P.wall) { P.wall = null; P.wallCd = 0.4; }
  shake = 0.5; sfx('hurt'); burst(P.pos, 8, 8, 0xff3344);
  const h = $('hurt'); h.style.opacity = 1; setTimeout(() => h.style.opacity = 0, 140);
  if (P.hp <= 0) { P.hp = 0; hud(true); finish(false); }
}
function pickTarget(range) {
  const fwd = camFwd(); let best = null, bs = Infinity;
  for (const t of thugs) {
    if (t.down) continue;
    const d = t.pos.distanceTo(P.pos); if (d > range) continue;
    const dir = t.pos.clone().sub(P.pos); dir.y = 0; dir.normalize();
    const s = d - dir.dot(fwd) * 4;
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}
const back = () => keys.s || joy.y < -0.5;
function attack() {
  if (state !== 'play' || P.atkCd > 0) return;
  if (back() && !P.onGround && !P.wall && P.pos.y - surfaceY(P.pos.x, P.pos.y - R, P.pos.z) > 3) { groundSlam(); return; }
  if (back() && P.onGround) { const lt = pickTarget(5); if (lt && blocks(lt)) { blocked(lt); P.atkCd = 0.3; return; } if (lt && lt.brute) pop('Too heavy to launch!'); else if (lt) { launcher(lt); return; } }
  P.step = (runTime - P.lastAtk < 0.75) ? (P.step + 1) % 3 : 0;
  P.lastAtk = runTime; P.atkCd = 0.26; P.atkAnim = 0.22; P.kick = P.step === 2;
  const speed = P.vel.length(), air = !P.onGround && !P.wall;
  const t = pickTarget(air && speed > SMASH ? 16 : 9);
  if (!t) { sfx('whoosh'); return; }
  const dir = t.pos.clone().sub(P.pos), dist = dir.length(); dir.normalize();
  P.face.set(dir.x, 0, dir.z).normalize();
  if (P.web) releaseWeb(false);
  if (P.wall) { P.wall = null; P.wallCd = 0.3; }
  const dive = air && speed > SMASH;
  if (dist > 2.2) P.vel.copy(dir).multiplyScalar(Math.min(dive ? 60 : 32, dist * 9));
  P.pending = { t, at: dive ? Math.min(0.3, dist / 50) : 0.1, dmg: dive ? 3 : P.kick ? 2 : 1, dive };
  sfx('whoosh');
}
/* ---------- New moves ---------- */
const FINISH_AT = 8;
let popT = null, senseNow = false, swung = null, yankLine = null;
function pop(text) {
  const el = $('pop'); el.textContent = text; el.classList.add('on');
  clearTimeout(popT); popT = setTimeout(() => el.classList.remove('on'), 750);
}
function launcher(t) {
  P.atkCd = 0.4; P.atkAnim = 0.3; P.kick = false; P.step = 0; P.uppercut = 0.35;
  const dir = t.pos.clone().sub(P.pos).setY(0).normalize();
  P.face.copy(dir);
  hitThug(t, 1, dir, 2);
  t.vel.set(dir.x * 2, 21, dir.z * 2); t.juggle = 1.4; t.stun = Math.max(t.stun, 1.6); t.kT = 1;
  P.vel.y = 18; P.onGround = false;
  pop('LAUNCHER!');
}
function groundSlam() {
  P.atkCd = 0.5; P.slam = true; P.vel.set(0, -70, 0);
  if (P.web) { P.web = null; webMesh.visible = false; }
  pop('GROUND SLAM!'); sfx('whoosh');
}
function shockwave() {
  shake = 0.9; hitstop = 0.08; sfx('kick'); burst(P.pos, 40, 16, 0x9aa3d6);
  let n = 0;
  for (const t of thugs) {
    if (t.down) continue;
    const d = t.pos.clone().sub(P.pos), dist = d.length();
    if (dist > 8 || Math.abs(d.y) > 4) continue;
    d.setY(0).normalize(); hitThug(t, 2, d, 16); t.vel.y = 12; t.juggle = 0.6; n++;
  }
  if (n > 1) pop(`SLAM x${n}!`);
}
const yankMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), webMat); yankMesh.visible = false; scene.add(yankMesh);
function lineBetween(m, a, b) {
  const d = b.clone().sub(a), len = d.length();
  m.visible = true; m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, Math.max(0.01, len), 1); m.quaternion.setFromUnitVectors(UP, d.normalize());
}
function webYank() {
  if (state !== 'play' || (P.yankCd || 0) > 0 || swung) return;
  if (!webReady(2)) return;
  const t = pickTarget(30); P.yankCd = 0.7;
  if (!t) { sfx('miss'); return; }
  if (t.boss || t.brute) { pop('Too heavy to yank!'); sfx('miss'); return; }
  if (t.shield) { breakShield(t, 'SHIELD YANKED!'); yankLine = { t: 0.3, target: t }; sfx('thwip'); return; }
  const d = P.pos.clone().sub(t.pos), dist = d.length(); d.normalize();
  t.vel.copy(d).multiplyScalar(Math.min(32, dist * 3.2)); t.vel.y = 7; t.kT = 0.6; t.stun = Math.max(t.stun, 1.4); t.state = 'chase';
  if (t.gunner) {
    t.gunner = false;
    for (const c of [...t.L.armR.children]) if (c.geometry === gunGeo) t.L.armR.remove(c);
    pop('DISARMED!');
  } else pop('WEB YANK!');
  yankLine = { t: 0.3, target: t }; sfx('thwip');
  P.combo++; P.comboT = 2.5; score += 10 * P.combo;
}
function webSwingThrow() {
  if (state !== 'play' || (P.yankCd || 0) > 0 || swung) return;
  if (!webReady(2)) return;
  const t = pickTarget(18); P.yankCd = 1.2;
  if (!t) { sfx('miss'); return; }
  if (t.boss || t.brute) { pop('Too heavy to throw!'); sfx('miss'); return; }
  swung = { t: 0, th: t, a0: Math.atan2(t.pos.z - P.pos.z, t.pos.x - P.pos.x), hit: new Set() };
  t.stun = 3; t.state = 'chase'; pop('WEB SWING!'); sfx('thwip');
}
const handV = new V3();
function updateMoves(dt) {
  fightTick(dt);
  P.uppercut = Math.max(0, (P.uppercut || 0) - dt); P.yankCd = Math.max(0, (P.yankCd || 0) - dt); P.counter = Math.max(0, (P.counter || 0) - dt);
  handV.set(P.pos.x, P.pos.y + 0.6, P.pos.z);
  if (yankLine) {
    yankLine.t -= dt;
    if (yankLine.t <= 0 || yankLine.target.down) { yankLine = null; yankMesh.visible = false; }
    else lineBetween(yankMesh, handV, yankLine.target.pos.clone().setY(yankLine.target.pos.y + 0.4));
  }
  if (swung) {
    const sw = swung, th = sw.th; sw.t += dt;
    const a = sw.a0 + sw.t * Math.PI * 2 * 1.4;
    th.pos.set(P.pos.x + Math.cos(a) * 5, P.pos.y + 1.6, P.pos.z + Math.sin(a) * 5); th.vel.set(0, 0, 0);
    th.g.position.copy(th.pos); th.g.rotation.z = Math.sin(sw.t * 20) * 0.5;
    lineBetween(yankMesh, handV, th.pos);
    for (const o of thugs) if (o !== th && !o.down && !sw.hit.has(o) && o.pos.distanceTo(th.pos) < 2.6) {
      sw.hit.add(o); hitThug(o, 2, o.pos.clone().sub(P.pos).setY(0).normalize(), 20);
    }
    if (sw.t >= 0.95 || th.down) {
      swung = null; yankMesh.visible = false; th.g.rotation.z = 0;
      camera.getWorldDirection(camDir);
      const d = camDir.clone(); d.y = Math.max(0.15, d.y); d.normalize();
      if (!th.down) hitThug(th, 2, d, 0);
      th.vel.copy(d).multiplyScalar(36); th.kT = 1.2; th.thrown = 1.2; th.thrownHit = new Set();
      sfx('whoosh'); if (sw.hit.size) pop(`WEB SWING x${sw.hit.size + 1}!`);
    }
  }
}
function finisher() {
  if (state !== 'play') return;
  const useFocus = P.combo < FINISH_AT;
  if (useFocus && (P.focus || 0) < 1) { pop(`Finisher needs a full focus bar or an x${FINISH_AT} combo`); return; }
  const t = pickTarget(12);
  if (!t) { sfx('miss'); return; }
  if (useFocus) P.focus -= 1;
  if (t.shield) breakShield(t);
  const d = t.pos.clone().sub(P.pos); d.y = 0; d.normalize();
  P.pos.copy(t.pos).addScaledVector(d, -1.8); P.pos.y = Math.max(P.pos.y, t.pos.y); P.vel.set(0, 0, 0); P.face.copy(d);
  P.atkAnim = 0.5; P.kick = true;
  hitstop = 0.35; shake = 1; burst(t.pos, 40, 14, 0xffd36b); sfx('kick'); sfx('splat');
  if (t.boss) { t.hp -= 8; t.flash = 0.3; t.vel.copy(d).multiplyScalar(6); if (t.hp <= 0) knockOut(t); }
  else { t.vel.copy(d).multiplyScalar(14); t.vel.y = 10; knockOut(t); }
  score += 200; P.combo = 0; P.comboT = 0;
  banner('FINISHER! +200');
}
/* ---------- Fighting 2.0: dodge roll, focus, heavy hits, shield thugs, brutes, air combos ---------- */
const FOCUS_MAX = 3, HEAVY_T = 0.45;
const fightTips = {};
function addFocus(n) { P.focus = Math.min(FOCUS_MAX, (P.focus || 0) + n); }
function inCombat() {
  if (story.fight || bullets.length) return true;
  for (const t of thugs) if (!t.down && t.state !== 'idle' && t.pos.distanceTo(P.pos) < 18) return true;
  return false;
}
// fall damage: spider powers soak up a lot, but a long drop still hurts. Tap Shift just before landing to roll out of it
let fallTip = false;
function fallDamage(speed) {
  if (state !== 'play' || cut || P.inside) return;
  const safe = hasPowers() ? 46 : 17, k = hasPowers() ? 1.5 : 2.6;
  if (speed <= safe) return;
  const roll = P.rollBuf > 0;
  let dmg = Math.min(hasPowers() ? 75 : 60, (speed - safe) * k) * (roll ? 0.3 : 1) * (gear.upg && gear.upg.armor ? 0.75 : 1);
  dmg = Math.round(dmg); if (dmg < 1) return;
  P.hp -= dmg; P.lastHurt = runTime; P.combo = 0; P.rollBuf = 0;
  shake = Math.min(1, 0.3 + dmg / 60); burst(P.pos.clone().setY(P.pos.y - 1), 10 + dmg / 3, 8, 0x9aa3d6);
  if (roll) { P.dodgeT = 0.32; P.dodgeDir = P.face.clone().setY(0).normalize(); sfx('whoosh'); pop(`ROLL LANDING! -${dmg}`); }
  else { sfx('hurt'); const hu = $('hurt'); if (hu && hu.style) { hu.style.opacity = 1; setTimeout(() => hu.style.opacity = 0, 160); } pop(`OUCH! Fall damage -${dmg}`); }
  if (!fallTip && !roll) { fallTip = true; setTimeout(() => banner('Tip: tap Shift right before you land to roll and take way less damage'), 900); }
  if (P.hp <= 0) { P.hp = 0; hud(true); finish(false); }
}
function dodge() {
  if (state !== 'play' || cut || (P.dodgeCd || 0) > 0 || P.wall || P.sling || !hasPowers()) return false;
  const { f, r } = inputAxes(), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const d = new V3(-sy * f + cy * r, 0, -cy * f - sy * r);
  if (d.lengthSq() < 0.01) d.set(sy, 0, cy); // no direction held: hop back
  d.normalize();
  if (P.web) releaseWeb(false);
  P.dodgeT = 0.32; P.dodgeDir = d; P.dodgeCd = 0.5; P.pending = null; P.face.copy(d);
  if (!P.onGround) P.vel.y = Math.max(P.vel.y, 3);
  burst(P.pos, 8, 5, 0xeef1ff); sfx('whoosh');
  if (senseNow) { senseNow = false; hitstop = 0.3; P.counter = 2; P.invul = Math.max(P.invul, 0.7); addFocus(0.5); pop('PERFECT DODGE! Next hit x2'); sfx('trick'); }
  return true;
}
function focusHeal() {
  if (state !== 'play' || cut || !hasPowers()) return;
  if ((P.focus || 0) < 1) { pop('Fill a focus bar first: land hits and dodges'); sfx('miss'); return; }
  if (P.hp >= 100) { pop('Already at full health'); return; }
  P.focus -= 1; P.hp = Math.min(100, P.hp + 45); P.lastHurt = -99;
  burst(P.pos, 24, 7, 0x39ff88); sfx('trick'); pop('FOCUS HEAL +45');
}
function attackDown() { if (state !== 'play') return; P.chargeAt = runTime; P.chargeReady = false; }
function attackUp() {
  if (P.chargeAt === undefined || P.chargeAt < 0) return;
  const held = runTime - P.chargeAt; P.chargeAt = -1; P.chargeReady = false;
  if (held >= HEAVY_T && hasPowers()) heavyAttack(); else attack();
}
function heavyAttack() {
  if (state !== 'play') return;
  const t = pickTarget(11);
  P.atkCd = 0.45; P.atkAnim = 0.35; P.kick = true; P.step = 0; P.heavy = 0.35; P.lastAtk = runTime;
  sfx('whoosh');
  if (!t) return;
  const dir = t.pos.clone().sub(P.pos), dist = dir.length(); dir.y = 0; dir.normalize();
  P.face.copy(dir);
  if (P.web) releaseWeb(false);
  if (dist > 2.4) P.vel.copy(dir).multiplyScalar(Math.min(38, dist * 9));
  P.pending = { t, at: 0.12, dmg: 3, heavy: true };
}
// shield thugs block punches from the front
function blocks(t) {
  if (!t.shield || t.stun > 0.5 || t.webbed > 0) return false;
  const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw), dx = P.pos.x - t.pos.x, dz = P.pos.z - t.pos.z, d = Math.hypot(dx, dz) || 1;
  return (fx * dx + fz * dz) / d > 0.25;
}
function blocked(t) {
  const d = P.pos.clone().sub(t.pos).setY(0).normalize();
  P.vel.copy(d).multiplyScalar(10); P.vel.y = Math.max(P.vel.y, 3);
  t.flash = 0.08; t.cool = Math.min(t.cool, 0.2); shake = 0.2; hitstop = 0.04;
  burst(t.pos.clone().addScaledVector(d, 0.8).setY(t.pos.y + 0.5), 8, 6, 0x9fd8ff); sfx('stick');
  pop('BLOCKED! Hold F for a heavy hit, yank the shield (H) or hit from behind');
}
function breakShield(t, how) {
  if (!t.shield) return;
  t.shield = false; if (t.shieldMesh) t.g.remove(t.shieldMesh);
  burst(t.pos.clone().setY(t.pos.y + 0.6), 20, 9, 0x9fd8ff); sfx('kick'); pop(how || 'SHIELD BROKEN!');
  t.stun = Math.max(t.stun, 1.2); addFocus(0.2);
}
const shieldGeo = new THREE.BoxGeometry(1.15, 1.6, 0.12), shieldMat = new THREE.MeshLambertMaterial({ color: 0x2a4a7a, transparent: true, opacity: 0.85 });
function giveShield(t) {
  if (t.gunner || t.boss) return t;
  t.shield = true; t.shieldMesh = new THREE.Mesh(shieldGeo, shieldMat); t.shieldMesh.position.set(0, 0.35, 0.7); t.g.add(t.shieldMesh);
  return t;
}
function makeBrute(t) { if (t.gunner) return t; t.brute = true; t.hp = 10; t.g.scale.setScalar(1.25); return t; }
// health bars over thugs once they've been hit
const barBgMat = new THREE.SpriteMaterial({ color: 0x111326, depthTest: false }), barFgMat = new THREE.SpriteMaterial({ color: 0xff3344, depthTest: false });
function thugBar(t, dist) {
  if (t.boss) return;
  if (t.maxHp === undefined) t.maxHp = t.hp;
  const show = !t.down && t.hp < t.maxHp && dist < 45;
  if (!t.bar) {
    if (!show) return;
    const bg = new THREE.Sprite(barBgMat), fg = new THREE.Sprite(barFgMat);
    bg.scale.set(1.3, 0.14, 1); fg.scale.set(1.2, 0.08, 1); bg.position.y = fg.position.y = 2.2; bg.renderOrder = 998; fg.renderOrder = 999;
    t.g.add(bg); t.g.add(fg); t.bar = { bg, fg };
  }
  t.bar.bg.visible = t.bar.fg.visible = show;
  if (show) { const r = clamp(t.hp / t.maxHp, 0.02, 1); t.bar.fg.scale.x = 1.2 * r; t.bar.fg.center.x = 0.5 / r; }
}
function fightTip(t) {
  if (t.shield && !fightTips.shield) { fightTips.shield = true; banner('Shield thug! Hold F for a heavy hit, yank the shield (H), or hit from behind'); }
  else if (t.brute && !fightTips.brute) { fightTips.brute = true; banner('Brute! Light hits won\'t stop his slam. Dodge it (Shift), then hit back'); }
}
function fightTick(dt) {
  P.rollBuf = Math.max(0, (P.rollBuf || 0) - dt);
  P.dodgeCd = Math.max(0, (P.dodgeCd || 0) - dt); P.heavy = Math.max(0, (P.heavy || 0) - dt);
  if (P.dodgeT > 0) { P.dodgeT -= dt; if (P.dodgeDir) { P.vel.x = P.dodgeDir.x * 28; P.vel.z = P.dodgeDir.z * 28; } }
  if (P.onGround || P.wall) P.airHits = 0;
  if (P.chargeAt >= 0 && hasPowers()) {
    if (!P.chargeReady && runTime - P.chargeAt >= HEAVY_T) { P.chargeReady = true; sfx('stick'); pop('HEAVY HIT READY: let go!'); }
    if (P.chargeReady && Math.random() < 0.5) burst(P.pos.clone().setY(P.pos.y + 0.5), 1, 3, 0xffb020);
  }
}
function resolveHit() {
  const h = P.pending; P.pending = null;
  if (!h.t || h.t.down || h.t.pos.distanceTo(P.pos) > (h.dive ? 4.5 : 3.6)) return;
  const dir = h.t.pos.clone().sub(P.pos); dir.y = 0; dir.normalize();
  if (h.t.shield && (h.heavy || h.dive)) breakShield(h.t);
  else if (blocks(h.t)) { blocked(h.t); return; }
  hitThug(h.t, h.dmg, dir, h.dive ? 26 : h.heavy ? 24 : h.dmg > 1 ? 20 : 7);
  if (h.heavy) { shake = 0.6; hitstop = 0.12; burst(h.t.pos.clone().setY(h.t.pos.y + 0.6), 22, 12, 0xffb020); pop('HEAVY HIT!'); if (h.t.brute) h.t.stun = Math.max(h.t.stun, 1.2); }
  if (h.dive) { P.vel.multiplyScalar(0.2); P.vel.y = 12; banner('Dive kick!'); }
  else P.vel.multiplyScalar(0.25);
  if (!h.dive && !P.onGround && !P.wall) {
    P.vel.y = Math.max(P.vel.y, 5); P.airHits = (P.airHits || 0) + 1;
    if (!h.t.down && !h.t.onGround) { h.t.vel.y = Math.max(h.t.vel.y, 7); h.t.juggle = 0.9; }
    if (P.airHits >= 3) pop(`AIR COMBO x${P.airHits}!`);
  }
}
function hitThug(t, dmg, dir, kb) {
  if (maskUp) { toggleMask(false); pop('Mask down. Fight time!'); }
  if (t.webbed > 0) dmg *= 2;
  if (P.counter > 0 && kb > 0) { dmg *= 2; P.counter = 0; pop('COUNTER!'); }
  if (P.fed > 0) dmg *= 1.5;
  const armor = t.brute && dmg < 3 && t.state === 'windup';
  if (armor) kb *= 0.15;
  t.hp -= dmg; t.flash = 0.12; t.flinch = 0.18; addFocus(0.06 * dmg);
  if (!armor) { t.state = 'chase'; t.timer = 0; t.stun = Math.max(t.stun, t.brute ? 0.2 : 0.45); }
  t.vel.addScaledVector(dir, kb); t.vel.y += kb > 15 ? 10 : 4; t.kT = kb > 15 ? 0.6 : 0.2;
  P.combo++; P.comboT = 2.5; score += 10 * P.combo;
  hitstop = dmg > 1 ? 0.09 : 0.05; shake = dmg > 1 ? 0.45 : 0.25;
  burst(t.pos.clone().setY(t.pos.y + 0.6), 12, 10, 0xffd36b);
  sfx(dmg > 1 ? 'kick' : 'punch');
  if (!t.onGround) { t.juggle = Math.max(t.juggle || 0, 0.7); t.vel.y = Math.max(t.vel.y, 5); }
  if (t.hp <= 0) knockOut(t);
}
function knockOut(t) {
  if (t.down) return;
  t.down = true; t.blob.visible = true; kos++; score += 100; P.cash += 5; if (P) addFocus(0.15);
  if (!t.boss) goonDown(t);
  const c = t.crime;
  if (c.gang) return;
  if (c.storyKind) { storyKO(t, c); return; }
  if (c.baron) {
    if (!c.done && c.thugs.every(x => x.down)) { c.done = true; spawnPolice(c); setTimeout(() => { if (state === 'play' && baronStep === 'fight') baronOutro(); }, 900); }
    return;
  }
  if (c.sneak) {
    if (!c.done && c.thugs.every(x => x.down)) { c.done = true; spawnPolice(c); sneakWon(); }
    return;
  }
  if (c.story) {
    fight.kos++;
    if (fight.kos === 1) banner('Nice! Press R to web them up. Webbed thugs take double damage');
    else if (fight.kos === 2) banner('Watch for !! and jump out of the way');
    if (!c.done && c.thugs.every(x => x.down)) { c.done = true; spawnPolice(c); setTimeout(() => { if (fight && state === 'play') fightOutro(); }, 900); }
    return;
  }
  if (!c.done && c.thugs.every(x => x.down)) {
    c.done = true; crimesDone++; score += 500; P.cash += 25; sideDone('crime');
    if (baronStep === 'none' && preStep === 'done') setTimeout(baronTip, 2500);
    scene.remove(c.beacon); spawnPolice(c);
    banner(crimesDone === crimes.length ? 'City saved!' : 'Crime stopped! +500 · +$25');
    sfx('win');
    if (crimesDone === crimes.length) finish(true);
  }
}
function webShot() {
  if (state !== 'play' || P.shotCd > 0) return;
  if (!webReady(2)) return;
  const t = pickTarget(40);
  P.shotCd = 0.5;
  if (!t) { sfx('miss'); return; }
  const m = new THREE.Mesh(shotGeo, webMat); m.position.copy(P.pos); scene.add(m);
  webShots.push({ m, t, life: 1.5 });
  sfx('thwip');
}

/* ---------- Update ---------- */
const keys = {}, joy = { x: 0, y: 0 };
const wish = new V3(), tmp = new V3(), tmp2 = new V3();
function inputAxes() {
  return { f: clamp((keys.w ? 1 : 0) - (keys.s ? 1 : 0) + joy.y, -1, 1), r: clamp((keys.d ? 1 : 0) - (keys.a ? 1 : 0) + joy.x, -1, 1) };
}
function update(dt) {
  runTime += dt;
  P.invul = Math.max(0, P.invul - dt); P.wallCd = Math.max(0, P.wallCd - dt); P.atkCd = Math.max(0, P.atkCd - dt);
  P.atkAnim = Math.max(0, P.atkAnim - dt); P.shotCd = Math.max(0, P.shotCd - dt); P.zipT = Math.max(0, P.zipT - dt);
  P.boostCd = Math.max(0, P.boostCd - dt); P.stickT = Math.max(0, P.stickT - dt);
  P.fed = Math.max(0, (P.fed || 0) - dt); P.sugar = Math.max(0, (P.sugar || 0) - dt);
  if (nedQuest === 'cooldown' && (nedCd -= dt) <= 0) nedQuest = 'none';
  if (P.eatT > 0) {
    P.eatT -= dt; P.eatTick -= dt;
    if (P.eatTick <= 0) { P.eatTick = 0.35; sfx('munch'); burst(new V3(P.pos.x, P.pos.y + 1.1, P.pos.z), 3, 2, 0xf2c14e); }
    if (P.eatT <= 0) {
      if (P.food) hero.L.armR.remove(P.food); P.food = null;
      const it = P.eatItem || { n: 'Food', hp: 100 };
      P.hp = Math.min(100, P.hp + it.hp);
      if (it.fed) P.fed = Math.max(P.fed, it.fed);
      if (it.sugar) P.sugar = Math.max(P.sugar || 0, it.sugar);
      sfx('trick'); banner(`${it.n}! ${describeFood(it)}`);
    }
  }
  if (P.dive && (P.web || P.wall)) P.dive = false;
  if (P.woozy > 0 && (P.woozy -= dt) <= 0) $('stage').classList.remove('woozy');
  if (P.trick) {
    if (P.onGround || P.wall || P.web) { if (P.onGround) banner('Sloppy landing!'); P.trick = null; }
    else {
      P.trick.t += dt;
      if (P.trick.t >= P.trick.dur) {
        P.airTricks++;
        const pts = P.trick.pts * P.airTricks;
        score += pts; P.combo++; P.comboT = 2.5;
        banner(`${P.trick.name}${P.airTricks > 1 ? ' x' + P.airTricks : ''} +${pts}`);
        sfx('trick'); P.trick = null;
      }
    }
  }
  if (P.onGround || P.wall) P.airTricks = 0;
  if (P.comboT > 0) { P.comboT -= dt; if (P.comboT <= 0) P.combo = 0; }
  if (runTime - P.lastHurt > (P.fed > 0 ? 2 : 5)) P.hp = Math.min(100, P.hp + (P.fed > 0 ? 14 : 7) * dt);
  if (P.zipLine) { P.zipLine.t -= dt; if (P.zipLine.t <= 0) P.zipLine = null; }

  let { f, r } = inputAxes();
  if (P.sling) { P.sling.t += dt; f = 0; r = 0; P.vel.x = 0; P.vel.z = 0; }
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  wish.set(-sy * f + cy * r, 0, -cy * f - sy * r);
  if (wish.lengthSq() > 1) wish.normalize();
  const v = P.vel;

  // chaining: holding the web button re-fires after each release
  if (P.chainT > 0) { P.chainT -= dt; if (P.chainT <= 0 && P.webHeld && !P.web) fireWeb(); }
  else if (P.webHeld && !P.web && !P.wall && !P.onGround && v.y < -4 && runTime % 0.25 < dt) fireWeb();

  if (P.wall) { updateWall(dt, f, r); }
  else {
    if (P.zipT <= 0) v.y -= GRAV * dt;
    if (P.web) {
      P.webAge += dt;
      if (P.web.len > P.web.target) P.web.len = Math.max(P.web.target, P.web.len - 22 * dt);
      const hs = Math.hypot(v.x, v.z);
      // steering: the swing turns toward where you hold the stick / WASD
      if (wish.lengthSq() > 0.05 && hs > 4) {
        const cur = Math.atan2(v.x, v.z), want = Math.atan2(wish.x, wish.z);
        let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        const turn = clamp(d, -2.2 * dt, 2.2 * dt), c = Math.cos(turn), s = Math.sin(turn);
        const nx = v.x * c + v.z * s, nz = -v.x * s + v.z * c; v.x = nx; v.z = nz;
      }
      // momentum: swings build toward cruising speed through the bottom of the arc
      P.swingT = (P.swingT || 0) + dt;
      if (P.pos.y < P.web.a.y && hs > 1) {
        const cruise = (P.sugar > 0 ? 56 : 46) * (1 + Math.min(P.swingT / 10, 1) * 0.4), push = hs < cruise ? 22 : 6;
        v.x += v.x / hs * push * dt; v.z += v.z / hs * push * dt;
      } else if (hs <= 1) v.addScaledVector(camFwd(), 20 * dt);
      // auto-chain near the top of the forward arc
      tmp.subVectors(P.pos, P.web.a); tmp.y = 0;
      if (P.webHeld && P.webAge > 0.4 && v.y > 0 && tmp.dot(v) > 0 && P.pos.y > P.web.a.y - P.web.len * 0.45) releaseWeb(true);
    } else if (P.onGround) {
      // momentum: keep running and you build speed over distance; stopping or turning hard loses it
      const base = sneakTop() || (hasPowers() ? (keys.shift ? 27 : 17) : (keys.shift ? 15 : 10)) * (P.sugar > 0 ? 1.25 : 1), hs = Math.hypot(v.x, v.z);
      const fwd = hs > 0.5 && wish.lengthSq() > 0.25 ? (wish.x * v.x + wish.z * v.z) / (hs * Math.sqrt(wish.lengthSq())) : -1;
      if (fwd > 0.7 && hs > base * 0.8) P.runT = (P.runT || 0) + dt; else if (fwd < 0.2) P.runT = 0; else P.runT = Math.max(0, (P.runT || 0) - dt * 2);
      P.swingT = Math.max(0, (P.swingT || 0) - dt * 3);
      const top = base * (sneakTop() ? 1 : 1 + Math.min((P.runT || 0) / 5, 1) * (hasPowers() ? 0.8 : 0.35)), rate = hs > top + 1 ? 2.5 : hs > base ? 3 : 10;
      v.x += (wish.x * top - v.x) * Math.min(1, rate * dt); v.z += (wish.z * top - v.z) * Math.min(1, rate * dt);
    } else v.addScaledVector(wish, 16 * dt);
    v.multiplyScalar(Math.exp(-0.02 * dt));
    P.pos.addScaledVector(v, dt);

    if (P.web) {
      tmp.subVectors(P.pos, P.web.a); const d = tmp.length();
      if (d > P.web.len) {
        tmp.divideScalar(d); P.pos.copy(P.web.a).addScaledVector(tmp, P.web.len);
        const vr = v.dot(tmp); if (vr > 0) v.addScaledVector(tmp, -vr);
      }
    }
    const sp = v.length(); if (sp > 95) v.multiplyScalar(95 / sp);

    const preSpeed = v.length();
    const vy0 = v.y, res = collide(P.pos, v, R), wasG = P.onGround;
    P.onGround = res.ground;
    if (!wasG && res.ground && res.impact > 16) sfx('land');
    if (!wasG && res.ground && !P.slam) fallDamage(-vy0);
    if (res.car) { const c = res.car; P.pos[c.alongX ? 'x' : 'z'] += c.dir * c.v * dt; }
    if (P.dive && res.ground) P.dive = false;
    if (P.slam && res.ground) { P.slam = false; shockwave(); }
    if (res.impact > 30 && res.wallN) { burst(P.pos, 6, 6, 0x9aa3d6); }
    if (res.wallN && hasPowers() && P.wallCd <= 0 && !P.pending && (keys.c || P.stickT > 0)) {
      {
        P.wall = { n: res.wallN, b: res.wallB };
        if (P.web) { P.web = null; webMesh.visible = false; }
        v.set(0, Math.max(0, Math.min(v.y, 12)), 0);
        sfx('stick');
      }
    } else if (res.wallN && hasPowers() && P.wallCd <= 0 && !P.pending && keys.shift) {
      // wall-running: sprint into a wall to run up it, or hit one at an angle in the air to run along it
      const n = res.wallN, side = new V3(n.z, 0, -n.x), along = v.dot(side), into = -wish.dot(n);
      const sideRun = !P.onGround && Math.abs(along) > 12;
      if (sideRun || into > 0.3) {
        P.wall = sideRun
          ? { n, b: res.wallB, run: 'side', rd: side.clone().multiplyScalar(Math.sign(along)), speed: clamp(Math.abs(along), 24, 45), t: 0 }
          : { n, b: res.wallB, run: 'up', speed: 24, t: 0 };
        if (P.web) { P.web = null; webMesh.visible = false; }
        sfx('stick');
      }
    }
  }
  if (P.pending) { P.pending.at -= dt; if (P.pending.at <= 0) resolveHit(); }

  updateThugs(dt);
  updateMoves(dt);
  updateProjectiles(dt);
}
function updateWall(dt, f, r) {
  const { n, b } = P.wall, v = P.vel;
  const side = new V3(n.z, 0, -n.x);
  const camRight = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
  const s = camRight.dot(side);
  const sideAmt = r * (Math.abs(s) > 0.2 ? Math.sign(s) : 1);
  const spd = keys.shift ? 18 : 10;
  const w = P.wall;
  if (w.run) {
    w.t += dt;
    if (!keys.shift || (w.run === 'side' && w.t > 2.4) || (w.run === 'up' && w.t > 3.5)) {
      P.wall = null; P.wallCd = 0.35;
      if (w.run === 'side') v.copy(w.rd).multiplyScalar(w.speed * 0.8); else v.set(n.x * 4, 6, n.z * 4);
      return;
    }
    if (w.run === 'up') v.set(side.x * sideAmt * 6, w.speed, side.z * sideAmt * 6);
    else v.copy(w.rd).multiplyScalar(w.speed).setY(clamp(5 - w.t * 7 + f * 8, -10, 12));
    if (Math.random() < 0.3) burst(P.pos.clone().addScaledVector(n, -R), 1, 3, 0x9aa3d6);
  } else v.set(side.x * sideAmt * spd * 0.8, f * spd, side.z * sideAmt * spd * 0.8);
  P.pos.addScaledVector(v, dt);
  // stick to the face
  if (n.x) P.pos.x = (n.x > 0 ? b.maxX : b.minX) + n.x * R;
  else P.pos.z = (n.z > 0 ? b.maxZ : b.minZ) + n.z * R;
  // wrap around corners
  if (n.x) {
    if (P.pos.z > b.maxZ + 0.2) { P.wall.n = new V3(0, 0, 1); P.pos.z = b.maxZ + R; P.pos.x = n.x > 0 ? b.maxX - 0.6 : b.minX + 0.6; }
    else if (P.pos.z < b.minZ - 0.2) { P.wall.n = new V3(0, 0, -1); P.pos.z = b.minZ - R; P.pos.x = n.x > 0 ? b.maxX - 0.6 : b.minX + 0.6; }
  } else {
    if (P.pos.x > b.maxX + 0.2) { P.wall.n = new V3(1, 0, 0); P.pos.x = b.maxX + R; P.pos.z = n.z > 0 ? b.maxZ - 0.6 : b.minZ + 0.6; }
    else if (P.pos.x < b.minX - 0.2) { P.wall.n = new V3(-1, 0, 0); P.pos.x = b.minX - R; P.pos.z = n.z > 0 ? b.maxZ - 0.6 : b.minZ + 0.6; }
  }
  if (P.wall.n !== n && P.wall.run === 'side') P.wall.rd = n.clone().negate();
  // climb over the top onto the roof
  if (P.pos.y > b.h + 0.2) {
    P.pos.y = b.h + R + 0.3; P.pos.addScaledVector(P.wall.n, -(R + 1));
    const k2 = P.wall.run ? 1.8 : 1;
    v.set(-P.wall.n.x * 7 * k2, 8 * k2, -P.wall.n.z * 7 * k2);
    P.wall = null; P.wallCd = 0.3; P.onGround = false;
    return;
  }
  if (P.pos.y < R) { P.pos.y = R; P.onGround = true; if (f < 0) { P.wall = null; P.wallCd = 0.4; } }
  else P.onGround = false;
  // bump into a neighbouring building while crawling
  collide(P.pos, tmp2.set(0, 0, 0), R);
}

function updateThugs(dt) {
  let sense = false, busy = 0;
  for (const t of thugs) if (!t.down && !t.gunner && t.state === 'windup') busy++;
  for (const t of thugs) {
    const dist = t.pos.distanceTo(P.pos);
    if (dist > 160 && !t.down) continue;
    t.flash = Math.max(0, t.flash - dt);
    thugBar(t, dist);
    t.body.emissive.setHex(t.flash > 0 ? 0xffffff : t.state === 'windup' ? (t.brute ? (Math.sin(time * 30) > 0 ? 0xff6a00 : 0x661100) : 0x881010) : 0x000000);
    // physics
    if (swung && swung.th === t) continue;
    t.vel.y -= GRAV * dt * (t.juggle > 0 ? 0.3 : 1);
    if (t.juggle > 0) t.juggle -= dt;
    if (t.thrown > 0) {
      t.thrown -= dt;
      for (const o of thugs) if (o !== t && !o.down && !t.thrownHit.has(o) && o.pos.distanceTo(t.pos) < 2.4) {
        t.thrownHit.add(o); hitThug(o, 2, o.pos.clone().sub(t.pos).setY(0).normalize(), 16);
      }
    }
    if (t.onGround && t.kT <= 0) { t.vel.x *= Math.exp(-10 * dt); t.vel.z *= Math.exp(-10 * dt); }
    t.kT = Math.max(0, t.kT - dt);
    t.pos.addScaledVector(t.vel, dt);
    const wasGround = t.onGround;
    const res = collide(t.pos, t.vel, R);
    t.onGround = res.ground;
    if (!t.onGround && wasGround) t.fallFrom = t.pos.y;
    if (t.onGround && !wasGround && t.fallFrom - t.pos.y > 14 && !t.down && !t.boss) { knockOut(t); burst(t.pos, 10, 8, 0x9aa3d6); }
    if (t.homeB && t.kT <= 0 && t.onGround && Math.abs(t.pos.y - (t.homeB.h + R)) < 0.5) {
      t.pos.x = clamp(t.pos.x, t.homeB.minX + 1, t.homeB.maxX - 1); t.pos.z = clamp(t.pos.z, t.homeB.minZ + 1, t.homeB.maxZ - 1);
    }
    t.g.position.copy(t.pos);
    if (t.down) {
      t.g.rotation.x += (-Math.PI / 2 - t.g.rotation.x) * Math.min(1, 8 * dt);
      t.g.position.y = t.pos.y - 0.7;
      continue;
    }
    t.flinch = Math.max(0, (t.flinch || 0) - dt); t.g.rotation.x = -t.flinch * 2;
    t.webbed = Math.max(0, t.webbed - dt); t.blob.visible = t.webbed > 0;
    t.cool -= dt;
    const dx = P.pos.x - t.pos.x, dz = P.pos.z - t.pos.z, dh = Math.hypot(dx, dz), dy = P.pos.y - t.pos.y;
    const L = t.L, k = Math.min(1, 12 * dt);
    const pose = (aR, aL, lL, lR) => {
      L.armR.rotation.x += (aR - L.armR.rotation.x) * k; L.armL.rotation.x += (aL - L.armL.rotation.x) * k;
      L.legL.rotation.x += (lL - L.legL.rotation.x) * k; L.legR.rotation.x += (lR - L.legR.rotation.x) * k;
    };
    if (t.stun > 0 || t.webbed > 0) {
      t.stun = Math.max(0, t.stun - dt);
      if (t.state === 'windup') t.state = 'chase';
      pose(0.3, 0.3, 0, 0); t.g.rotation.y = t.yaw; continue;
    }
    const aware = (crimesOn() || (t.crime.story && fight && fight.started && !cut)) && dh < 32 && Math.abs(dy) < 10;
    if (aware) { t.yaw = Math.atan2(dx, dz); if (dh < 20) fightTip(t); }
    t.g.rotation.y = t.yaw;
    let walk = 0;
    if (t.state === 'windup') {
      t.timer -= dt;
      if (t.timer < (gear.upg.sense ? 0.6 : 0.35) && dist < (gear.upg.sense ? 9 : 6) + (t.brute ? 2 : 0)) sense = true;
      if (t.gunner) pose(-Math.PI / 2, 0, 0, 0); else pose(-2.6, 0.2, 0.3, -0.3);
      if (t.timer <= 0) {
        if (t.gunner) {
          const m = new THREE.Mesh(bulletGeo, bulletMat);
          const o = t.pos.clone(); o.y += 0.6; m.position.copy(o); scene.add(m);
          const aim = P.pos.clone().sub(o).normalize();
          bullets.push({ m, v: aim.multiplyScalar(38), life: 2 });
          sfx('shot');
        } else if (t.brute) {
          shake = Math.max(shake, 0.4); sfx('kick'); burst(t.pos.clone().setY(t.pos.y - 0.8), 26, 12, 0xff8a3a);
          if (dh < 5.5 && dy < 2.2 && dy > -3) hurtPlayer(24, t.pos);
        } else if (dh < 3.4 && Math.abs(dy) < 2.6) hurtPlayer(14, t.pos);
        t.state = 'recover'; t.timer = t.gunner ? 0.4 : t.brute ? 1 : 0.6;
      }
    } else if (t.state === 'recover') {
      t.timer -= dt; pose(-Math.PI / 2, 0, 0, 0);
      if (t.timer <= 0) { t.state = 'chase'; t.cool = t.gunner ? rnd(1.6, 2.6) : rnd(0.6, 1.3); }
    } else if (aware && state === 'play') {
      t.state = 'chase';
      const dirX = dx / (dh || 1), dirZ = dz / (dh || 1);
      if (t.gunner) {
        const want = dh < 9 ? -1 : dh > 22 ? 1 : 0;
        if (t.onGround && t.kT <= 0) { t.vel.x = dirX * 5 * want; t.vel.z = dirZ * 5 * want; }
        walk = want;
        if (t.cool <= 0 && dh < 34) { t.state = 'windup'; t.timer = 0.6; }
      } else {
        const reach = t.brute ? 4 : 3, wait = busy >= 2 && dh < 6;
        if (wait && t.onGround && t.kT <= 0) {
          // two already swinging: circle and wait for a turn
          const side = t.side || (t.side = Math.random() < 0.5 ? 1 : -1), back = dh < 4 ? -0.6 : 0.2;
          t.vel.x = (-dirZ * side + dirX * back) * 3.5; t.vel.z = (dirX * side + dirZ * back) * 3.5; walk = 0.6;
        } else if (dh > reach - 0.6 && t.onGround && t.kT <= 0) { const sp = t.brute ? 5.5 : 7.5; t.vel.x = dirX * sp; t.vel.z = dirZ * sp; walk = 1; }
        if (!wait && dh < reach && Math.abs(dy) < 2.6 && t.cool <= 0) { t.state = 'windup'; t.timer = t.brute ? 0.9 : 0.6; busy++; }
      }
      if (!walk) pose(-0.4, -0.4, 0, 0);
    } else {
      t.state = 'idle';
      const hx = t.home.x - t.pos.x, hz = t.home.z - t.pos.z, hd = Math.hypot(hx, hz);
      if (hd > 3 && t.onGround) { t.vel.x = hx / hd * 3; t.vel.z = hz / hd * 3; t.yaw = Math.atan2(hx, hz); walk = 0.5; }
      if (!walk) pose(0, 0, 0, 0);
    }
    if (walk) { const s = Math.sin(time * 11) * 0.8; pose(s, -s, -s, s); }
  }
  senseNow = sense || bullets.some(b => b.m.position.distanceTo(P.pos) < 14);
  $('sense').classList.toggle('on', senseNow);
}
function updateProjectiles(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]; b.life -= dt;
    const step = b.v.length() * dt, dir = b.v.clone().normalize();
    const wall = ray(b.m.position, dir, step, 0);
    b.m.position.addScaledVector(b.v, dt);
    let gone = b.life <= 0 || !!wall;
    if (!gone && b.m.position.distanceTo(P.pos) < 1.5) { hurtPlayer(9, b.m.position); gone = true; }
    if (gone) { scene.remove(b.m); bullets.splice(i, 1); }
  }
  for (let i = webShots.length - 1; i >= 0; i--) {
    const s = webShots[i]; s.life -= dt;
    const target = s.t.pos.clone(); target.y += 0.4;
    const d = target.sub(s.m.position), len = d.length();
    s.m.position.addScaledVector(d.normalize(), Math.min(len, 80 * dt));
    if (len < 1.2) {
      if (!s.t.down) { s.t.webbed = 4; s.t.stun = 4; s.t.state = 'chase'; s.t.flash = 0.1; P.combo++; P.comboT = 2.5; score += 10 * P.combo; burst(s.m.position, 10, 6, 0xeef1ff); sfx('splat'); }
      s.life = 0;
    }
    if (s.life <= 0) { scene.remove(s.m); webShots.splice(i, 1); }
  }
}

/* ---------- Day / night cycle ---------- */
const DAY_LEN = 480; // seconds for a full 24 hours
let dayT = 0.71;     // start late afternoon, so the first sunset comes quickly
const col = h => new THREE.Color(h);
const PAL = {
  sky:   [col(0x02030c), col(0x3d7fd6), col(0x2b3a7a)],
  fog:   [col(0x141a3e), col(0xbcd6ee), col(0xff9a5c)],
  cloud: [col(0x2a3050), col(0xffffff), col(0xffa982)],
  hSky:  [col(0x5a6ad0), col(0xe8f0ff), col(0xffb08a)],
  hGnd:  [col(0x0a0a20), col(0x5a5a66), col(0x3a2a40)],
  light: [col(0xc4ceff), col(0xfff1dc), col(0xffa070)]
};
const mix3 = (p, day, dusk, out) => out.copy(p[0]).lerp(p[1], day).lerp(p[2], dusk);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sunDir = new V3();
let lastTod = '';
function updateSky(dt) {
  const prevT = dayT;
  dayT = (dayT + dt * (keys.t ? 40 : 1) / DAY_LEN) % 1;
  if (dayT < prevT) dayNum++;
  const th = (dayT - 0.25) * Math.PI * 2, s = Math.sin(th);
  const day = smooth(-0.12, 0.3, s), dusk = Math.max(0, 1 - Math.abs(s) / 0.22) * 0.7;
  mix3(PAL.sky, day, dusk, skyU.top.value);
  mix3(PAL.fog, day, dusk, skyU.horizon.value);
  scene.fog.color.copy(skyU.horizon.value); scene.background.copy(skyU.horizon.value);
  scene.fog.density = 0.0036 - day * 0.0012;
  mix3(PAL.cloud, day, dusk, cloudMat.color); cloudMat.opacity = 0.45 + 0.4 * day;
  mix3(PAL.hSky, day, dusk, hemi.color); mix3(PAL.hGnd, day, dusk, hemi.groundColor);
  hemi.intensity = 0.45 + day * 0.35;
  sunDir.set(Math.cos(th) * 0.85, s, -0.45).normalize();
  sunMesh.position.copy(sunDir).multiplyScalar(900); sunMesh.visible = s > -0.1;
  moon.position.copy(sunDir).multiplyScalar(-850); moon.visible = s < 0.1;
  const focus = P ? P.pos : sunDir.clone().set(0, 0, 0);
  moonLight.position.copy(focus).addScaledVector(sunDir, s > 0 ? 420 : -420);
  moonLight.target.position.copy(focus); moonLight.target.updateMatrixWorld();
  skyU.sunDir.value.copy(sunDir).multiplyScalar(s > -0.15 ? 1 : -1);
  mix3(PAL.light, day, dusk, skyU.sunCol.value); skyU.sunCol.value.multiplyScalar(s > -0.15 ? 1 : 0.12);
  if (bloom) bloom.strength = 0.28 + 0.55 * (1 - day);
  mix3(PAL.light, day, dusk, moonLight.color);
  moonLight.intensity = s > 0 ? 0.3 + day * 0.65 : 0.35;
  starMat.opacity = 1 - day;
  for (const m of bldMats) m.emissiveIntensity = 1 - day * 0.85;
  const night = 1 - day;
  lampMat.color.setRGB(0.45 + 0.55 * night, 0.45 + 0.44 * night, 0.45 + 0.18 * night);
  poolMat.opacity = 0.5 * night;
  glassMat.color.setRGB(0.55 + 0.45 * night, 0.5 + 0.31 * night, 0.42 + 0.12 * night);
  for (const m of signMats) m.color.setScalar(0.7 + 0.3 * night);
  if (typeof blackout !== 'undefined' && blackout) { for (const m of bldMats) m.emissiveIntensity *= 0.06; lampMat.color.setScalar(0.25); poolMat.opacity = 0; glassMat.color.setScalar(0.35); for (const m of signMats) m.color.setScalar(0.35); }
  const h24 = dayT * 24, hh = Math.floor(h24), mm = Math.floor((h24 - hh) * 6) * 10;
  const tod = `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
  if (tod !== lastTod) { lastTod = tod; $('tod').textContent = tod; }
}

function updateWorld(dt) {
  updateSky(dt);
  updatePeds(dt);
  for (const c of clouds) { c.position.x += dt * 5; if (c.position.x > 1000) c.position.x = -1000; }
  const flip = Math.sin(time * 12) > 0;
  sirenR.color.setHex(flip ? 0xff2a3a : 0x330008); sirenB.color.setHex(flip ? 0x0a1440 : 0x2a6aff);
  updateCars(dt);
  blinkMat.color.setHex(Math.sin(time * 3) > 0 ? 0xff3344 : 0x401018);
  beaconMat.opacity = 0.16 + Math.sin(time * 4) * 0.06;
  updateParticles(dt);
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('on'); }
}

/* ---------- Hero pose & camera ---------- */
const upV = new V3(), fwV = new V3(), rtV = new V3(), basis = new THREE.Matrix4(), qT = new THREE.Quaternion();
const camTarget = new V3(), camOff = new V3();
let camDist = 9;
const baseQ = new THREE.Quaternion(), trickQ = new THREE.Quaternion(), AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
function poseHero(dt) {
  const v = P.vel, hs = Math.hypot(v.x, v.z);
  if (P.wall && P.wall.run) P.face.copy(P.wall.run === 'up' ? UP : P.wall.rd);
  else if (P.wall) P.face.copy(P.wall.n).negate();
  else if (hs > 1 && !P.pending && P.atkAnim <= 0) P.face.set(v.x / hs, 0, v.z / hs);
  else if (state === 'title') P.face.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  if (P.dive) upV.copy(P.vel).normalize();
  else if (P.wall && P.wall.run) upV.copy(P.wall.n);
  else if (P.web) upV.subVectors(P.web.a, P.pos).normalize();
  else if (!P.onGround && !P.wall) upV.set(P.face.x * clamp(v.y * -0.004, -0.3, 0.3), 1, P.face.z * clamp(v.y * -0.004, -0.3, 0.3)).normalize();
  else upV.set(0, 1, 0);
  fwV.copy(P.face).addScaledVector(upV, -P.face.dot(upV));
  if (fwV.lengthSq() < 1e-4) fwV.set(0, 0, 1);
  fwV.normalize(); rtV.crossVectors(upV, fwV);
  basis.makeBasis(rtV, upV, fwV); qT.setFromRotationMatrix(basis);
  baseQ.slerp(qT, 1 - Math.exp(-14 * dt));
  hero.g.quaternion.copy(baseQ);
  if (P.trick) {
    const k = clamp(P.trick.t / P.trick.dur, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const a = e * Math.PI * 2, ty = P.trick.type;
    if (ty === 'front') trickQ.setFromAxisAngle(AX, a);
    else if (ty === 'back') trickQ.setFromAxisAngle(AX, -a);
    else if (ty === 'side') trickQ.setFromAxisAngle(AZ, a * P.trick.dir);
    else trickQ.setFromAxisAngle(AY, a * 2);
    hero.g.quaternion.multiply(trickQ);
  }
  if (P.dodgeT > 0) { trickQ.setFromAxisAngle(AX, (1 - P.dodgeT / 0.32) * Math.PI * 2); hero.g.quaternion.multiply(trickQ); }
  hero.g.position.copy(P.pos);
  hero.g.visible = (!fp || !!cut) && !(P.invul > 0 && Math.floor(time * 20) % 2) && !bench;

  const L = hero.L, k = 1 - Math.exp(-16 * dt);
  const set = (o, x, z) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.z += (z - o.rotation.z) * k; };
  if (P.sit) { set(L.legL, -1.45, 0); set(L.legR, -1.45, 0); set(L.armL, -0.9, -0.1); set(L.armR, -0.9, 0.1); }
  else if (P.slam) { set(L.armR, Math.PI, 0.4); set(L.armL, Math.PI, -0.4); set(L.legL, -0.2, 0.1); set(L.legR, 0.2, -0.1); }
  else if (P.uppercut > 0) { set(L.armR, Math.PI - 0.3, 0.1); set(L.armL, -0.6, -0.3); set(L.legL, -0.6, 0); set(L.legR, 0.4, 0); }
  else if (P.sling) {
    set(L.legL, -1.3, 0.15); set(L.legR, -0.5, -0.15); set(L.armR, -1.4, 0.35); set(L.armL, -1.4, -0.35);
    const hand = P.pos.clone(); hand.y += 0.5;
    P.sling.a.forEach((a, i) => {
      const m = slingMeshes[i], d = a.clone().sub(hand), len = d.length();
      m.visible = true; m.position.copy(hand).addScaledVector(d, 0.5); m.scale.set(1, len, 1); m.quaternion.setFromUnitVectors(UP, d.normalize());
    });
  } else if (P.dive) { set(L.armR, Math.PI, 0.22); set(L.armL, Math.PI, -0.22); set(L.legL, 0.08, 0.05); set(L.legR, -0.08, -0.05); }
  else if (P.dodgeT > 0) { set(L.armR, -1.3, 0.3); set(L.armL, -1.3, -0.3); set(L.legL, -1.9, 0); set(L.legR, -1.9, 0); }
  else if (P.trick) {
    if (P.trick.type === 'spin') { set(L.armR, 0, 1.5); set(L.armL, 0, -1.5); set(L.legL, 0, 0.1); set(L.legR, 0, -0.1); }
    else { set(L.armR, -1.3, 0.3); set(L.armL, -1.3, -0.3); set(L.legL, -1.9, 0); set(L.legR, -1.9, 0); }
  } else if (P.atkAnim > 0) {
    if (P.kick) { set(L.legR, -1.6, 0); set(L.legL, 0.3, 0); set(L.armR, -0.5, 0.6); set(L.armL, -0.5, -0.6); }
    else if (P.step === 0) { set(L.armR, -Math.PI / 2, 0); set(L.armL, -0.6, -0.2); set(L.legL, -0.3, 0); set(L.legR, 0.3, 0); }
    else { set(L.armL, -Math.PI / 2, 0); set(L.armR, -0.6, 0.2); set(L.legL, 0.3, 0); set(L.legR, -0.3, 0); }
  } else if (P.wall && P.wall.run) {
    const run = Math.sin(time * 18);
    set(L.armR, -run * 1.1, 0.15); set(L.armL, run * 1.1, -0.15); set(L.legL, -run * 1.2, 0); set(L.legR, run * 1.2, 0);
  } else if (P.wall) {
    const c = Math.sin(time * 12) * Math.min(1, Math.abs(P.vel.y) + Math.abs(P.vel.x) + Math.abs(P.vel.z));
    set(L.armR, Math.PI - 0.5 + c * 0.5, 0.2); set(L.armL, Math.PI - 0.5 - c * 0.5, -0.2);
    set(L.legL, -0.9 + c * 0.5, 0.3); set(L.legR, -0.9 - c * 0.5, -0.3);
  } else if (P.web) { set(L.armR, Math.PI, 0.1); set(L.armL, -0.3, 0.9); set(L.legL, 0.5, 0); set(L.legR, -0.6, 0); }
  else if (P.onGround) {
    const run = Math.sin(time * (8 + hs * 0.35)) * Math.min(1, hs / 8);
    set(L.armR, -run * 0.9, 0.1); set(L.armL, run * 0.9, -0.1); set(L.legL, -run, 0); set(L.legR, run, 0);
  } else { set(L.armR, -0.4, 1.2); set(L.armL, -0.4, -1.2); set(L.legL, 0.6, 0.15); set(L.legR, -0.3, -0.15); }

  const line = P.web ? P.web.a : P.zipLine ? P.zipLine.a : null;
  webMesh.visible = !!line;
  if (line) {
    tmp.copy(P.pos).addScaledVector(upV, 1.5);
    tmp2.subVectors(line, tmp); const len = tmp2.length();
    webMesh.position.copy(tmp).addScaledVector(tmp2, 0.5);
    webMesh.scale.set(1, len, 1);
    webMesh.quaternion.setFromUnitVectors(UP, tmp2.normalize());
  }
  const gy = surfaceY(P.pos.x, P.pos.y - R + 0.1, P.pos.z), hgt = P.pos.y - R - gy;
  shadow.position.set(P.pos.x, gy + 0.06, P.pos.z);
  shadow.scale.setScalar(clamp(1 - hgt * 0.01, 0.35, 1));
  shadow.material.opacity = clamp(0.5 - hgt * 0.006, 0.08, 0.5);
}
let camRoll = 0;
let fp = false;
try { fp = localStorage.getItem('thwip-view') === 'first'; } catch (e) {}
function setView(first) {
  fp = first;
  $('view').textContent = fp ? '1st person' : '3rd person';
  try { localStorage.setItem('thwip-view', fp ? 'first' : 'third'); } catch (e) {}
  if (P && state === 'play') banner(fp ? 'First-person view' : 'Third-person view');
}
function updateCamera(dt) {
  const hsp = Math.hypot(P.vel.x, P.vel.z);
  // camera swings around behind you when you stop steering it, like the console games
  if (state === 'play' && !fp && time - lastLook > 0.8 && hsp > 12 && !P.wall && !P.onGround) {
    let d = Math.atan2(-P.vel.x, -P.vel.z) - yaw;
    while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    yaw += d * (1 - Math.exp(-1.6 * dt));
    pitch += (0.18 - pitch) * (1 - Math.exp(-1.2 * dt));
  }
  camOff.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const sp = P.vel.length();
  if (fp) {
    // first person: eyes at head height, looking where the mouse points
    const bob = P.onGround ? Math.sin(time * 12) * Math.min(0.06, Math.hypot(P.vel.x, P.vel.z) * 0.004) : 0;
    camera.position.set(P.pos.x, P.pos.y + 1.05 + bob, P.pos.z);
    if (shake > 0) { camera.position.x += rnd(-shake, shake) * 0.4; camera.position.y += rnd(-shake, shake) * 0.4; shake = Math.max(0, shake - dt * 2); }
    camTarget.copy(camera.position).sub(camOff);
    camera.lookAt(camTarget);
  } else {
    camTarget.set(P.pos.x, P.pos.y + 2, P.pos.z);
    let want = 9 + Math.min(6, sp * 0.08);
    const h = ray(camTarget, camOff, want, 0.1);
    if (h) want = Math.max(1.5, h.t - 0.6);
    camDist += (want - camDist) * (want < camDist ? 1 : 1 - Math.exp(-4 * dt));
    camera.position.copy(camTarget).addScaledVector(camOff, camDist);
    if (shake > 0) { camera.position.x += rnd(-shake, shake); camera.position.y += rnd(-shake, shake); shake = Math.max(0, shake - dt * 2); }
    if (camera.position.y < 0.6) camera.position.y = 0.6;
    camera.lookAt(camTarget);
  }
  // bank into the swing
  let roll = 0;
  if (P.web) {
    tmp.subVectors(P.web.a, P.pos).normalize();
    roll = -clamp(tmp.x * Math.cos(yaw) - tmp.z * Math.sin(yaw), -1, 1) * 0.22;
  }
  camRoll += (roll - camRoll) * (1 - Math.exp(-4 * dt));
  camera.rotateZ(camRoll);
  const fov = 70 + Math.min(22, sp * 0.3);
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix(); }
}
/* ---------- Food: menus you order from ---------- */
const MENUS = {
  'HIGH SCHOOL': [{ n: 'Pizza square', p: 2, hp: 35, m: 'slice' }, { n: 'Burger and tots', p: 3, hp: 55, m: 'burger' }, { n: 'Chocolate milk', p: 1, hp: 15, sugar: 40, m: 'cup' }],
  PIZZA: [{ n: 'Cheese slice', p: 3, hp: 35, m: 'slice' }, { n: 'Pepperoni slice', p: 4, hp: 50, m: 'slice' }, { n: 'Whole pizza', p: 14, hp: 100, fed: 120, m: 'pizza' }],
  DINER: [{ n: 'Pancake stack', p: 6, hp: 60, m: 'pancakes' }, { n: 'Cheeseburger', p: 7, hp: 70, fed: 45, m: 'burger' }, { n: 'Milkshake', p: 4, hp: 25, sugar: 60, m: 'shake' }],
  NOODLES: [{ n: 'Ramen', p: 8, hp: 70, fed: 60, m: 'bowl' }, { n: 'Dumplings', p: 5, hp: 45, m: 'dumplings' }, { n: 'Bubble tea', p: 4, hp: 15, sugar: 60, m: 'boba' }],
  COFFEE: [{ n: 'Espresso', p: 3, hp: 10, sugar: 75, m: 'cup' }, { n: 'Latte', p: 4, hp: 20, sugar: 45, m: 'cup' }, { n: 'Blueberry muffin', p: 3, hp: 35, m: 'muffin' }],
  TACOS: [{ n: 'Taco', p: 3, hp: 35, m: 'taco' }, { n: 'Burrito', p: 8, hp: 100, fed: 60, m: 'burrito' }, { n: 'Churros', p: 4, hp: 20, sugar: 50, m: 'churro' }],
  SUSHI: [{ n: 'Salmon roll', p: 6, hp: 55, m: 'sushi' }, { n: 'Sushi platter', p: 16, hp: 100, fed: 120, m: 'platter' }, { n: 'Green tea', p: 2, hp: 15, m: 'tea' }],
  BURGERS: [{ n: 'Burger', p: 6, hp: 60, m: 'burger' }, { n: 'Double burger', p: 9, hp: 100, fed: 60, m: 'burger' }, { n: 'Fries', p: 3, hp: 30, m: 'fries' }],
  DELI: [{ n: 'Turkey sandwich', p: 6, hp: 60, m: 'sandwich' }, { n: 'Bagel', p: 3, hp: 30, m: 'bagel' }, { n: 'Chicken soup', p: 5, hp: 45, fed: 45, m: 'soup' }],
  BAKERY: [{ n: 'Donut', p: 2, hp: 15, sugar: 60, m: 'donut' }, { n: 'Croissant', p: 3, hp: 30, m: 'croissant' }, { n: 'Chocolate cake', p: 5, hp: 40, sugar: 45, m: 'cake' }],
  BODEGA: [{ n: 'Chips', p: 2, hp: 20, m: 'chips' }, { n: 'Bacon, egg and cheese', p: 5, hp: 55, fed: 30, m: 'sandwich' }, { n: 'Soda', p: 2, hp: 10, sugar: 40, m: 'soda' }],
  GROCERY: [{ n: 'Apple', p: 1, hp: 20, m: 'apple' }, { n: 'Banana', p: 1, hp: 20, sugar: 20, m: 'banana' }, { n: 'Protein bar', p: 3, hp: 35, fed: 45, m: 'bar' }],
  ELECTRONICS: [{ n: 'Energy drink', p: 3, hp: 10, sugar: 90, m: 'can' }, { n: 'Candy bar', p: 1, hp: 15, sugar: 30, m: 'candy' }]
};
function foodModel(key) {
  const g = new THREE.Group();
  const add = (geo, c, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: c })); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const cyl = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const cups = { shake: [0xf6c6d8, 0xffffff], boba: [0xd9b48a, 0x222222], tea: [0x9ccf7a, 0xeeeeee], cup: [0xf2f2f2, 0x8a5a32], soda: [0xd8202a, 0xdddddd], can: [0x2ad1ff, 0x111111] };
  const bowls = { bowl: [0xc0302a, 0xf0deb0], soup: [0xeeeeee, 0xe8c25a], dumplings: [0x2a2a2a, 0xf2ead8] };
  if (key === 'slice') { add(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 12, 1, false, 0, Math.PI / 4), 0xf2c14e, 0, 0, 0, Math.PI / 2); add(cyl(0.07, 0.07, 0.08, 10), 0xb3261e, 0.1, 0.3, 0.02, Math.PI / 2); }
  else if (key === 'pizza') { add(cyl(0.6, 0.6, 0.08, 20), 0xf2c14e, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 5; i++) add(cyl(0.08, 0.08, 0.1, 10), 0xb3261e, Math.cos(i * 1.3) * 0.35, Math.sin(i * 1.3) * 0.35, 0.02, Math.PI / 2); }
  else if (key === 'burger') { add(cyl(0.3, 0.3, 0.1), 0xd99a4e); add(cyl(0.31, 0.31, 0.09), 0x5a3020, 0, 0.09); add(cyl(0.33, 0.33, 0.03), 0x4fae3a, 0, 0.15); add(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xd99a4e, 0, 0.17); }
  else if (key === 'pancakes') { for (let i = 0; i < 3; i++) add(cyl(0.32, 0.32, 0.08), 0xd9a05a, 0, i * 0.09); add(new THREE.BoxGeometry(0.12, 0.06, 0.12), 0xfff3a0, 0, 0.28); }
  else if (cups[key]) { add(cyl(0.17, 0.13, 0.45, 12), cups[key][0]); add(cyl(0.175, 0.16, 0.1, 12), cups[key][1], 0, 0.2); }
  else if (bowls[key]) { add(cyl(0.35, 0.22, 0.3), bowls[key][0]); add(cyl(0.32, 0.32, 0.04), bowls[key][1], 0, 0.14); }
  else if (key === 'muffin' || key === 'cake') { add(cyl(0.22, 0.17, 0.25), key === 'cake' ? 0x4a2a1a : 0xc68a4a); add(new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), key === 'cake' ? 0x2a1a10 : 0x6a4aa0, 0, 0.12); }
  else if (key === 'taco') { add(new THREE.CylinderGeometry(0.3, 0.3, 0.55, 12, 1, true, 0, Math.PI), 0xf2c14e, 0, 0, 0, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.5, 0.12, 0.3), 0x4fae3a, 0, 0.1); }
  else if (key === 'burrito' || key === 'churro') { add(cyl(key === 'churro' ? 0.07 : 0.17, key === 'churro' ? 0.07 : 0.17, 0.7, 10), key === 'churro' ? 0xc6863a : 0xe8d6a8); }
  else if (key === 'sushi' || key === 'platter') { const n = key === 'platter' ? 3 : 1; for (let i = 0; i < n; i++) { add(cyl(0.16, 0.16, 0.22, 12), 0x1d3a24, (i - (n - 1) / 2) * 0.36); add(cyl(0.13, 0.13, 0.23, 12), 0xf6f6f0, (i - (n - 1) / 2) * 0.36); add(cyl(0.05, 0.05, 0.24, 8), 0xff7a4a, (i - (n - 1) / 2) * 0.36); } }
  else if (key === 'fries') { add(new THREE.BoxGeometry(0.3, 0.32, 0.18), 0xd8202a); for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.04, 0.3, 0.04), 0xf2c14e, -0.1 + i * 0.05, 0.22); }
  else if (key === 'sandwich') { add(new THREE.BoxGeometry(0.6, 0.09, 0.42), 0xe8c48a, 0, -0.09); add(new THREE.BoxGeometry(0.62, 0.06, 0.44), 0xd2697a); add(new THREE.BoxGeometry(0.6, 0.09, 0.42), 0xe8c48a, 0, 0.09); }
  else if (key === 'bagel' || key === 'donut') add(new THREE.TorusGeometry(0.22, 0.1, 8, 18), key === 'donut' ? 0xf6a5c0 : 0xd9a05a);
  else if (key === 'croissant' || key === 'banana') add(new THREE.TorusGeometry(0.25, 0.08, 8, 14, Math.PI * 0.9), key === 'banana' ? 0xf5d64a : 0xd9a05a);
  else if (key === 'apple') { add(new THREE.SphereGeometry(0.22, 14, 10), 0xd8202a); add(new THREE.BoxGeometry(0.03, 0.12, 0.03), 0x5a3b26, 0, 0.24); }
  else if (key === 'bar' || key === 'candy') add(new THREE.BoxGeometry(0.5, 0.14, 0.2), key === 'bar' ? 0x2f9e44 : 0x6b3f22);
  else { add(new THREE.BoxGeometry(0.42, 0.55, 0.12), 0xffc24d); add(new THREE.BoxGeometry(0.43, 0.12, 0.13), 0xe3262f); }
  g.position.set(0, -0.98, 0.18);
  return g;
}
const describeFood = it => [it.hp >= 100 ? 'full health' : `+${it.hp} health`, it.fed ? 'Well fed' : '', it.sugar ? 'Sugar rush' : ''].filter(Boolean).join(', ');
function eat(it) {
  if (P.eatT > 0) return;
  P.food = foodModel(it.m); hero.L.armR.add(P.food);
  P.eatT = 2; P.eatTick = 0; P.eatItem = it;
  banner('Eating: ' + it.n);
}
function bagModel() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.32), new THREE.MeshLambertMaterial({ color: 0xb08a5a })));
  g.position.set(0, -1.05, 0.1); return g;
}
function removeBag() { if (P.bag) hero.L.armL.remove(P.bag); P.bag = null; }

/* ---------- Talking ---------- */
const dlg = { open: false, choices: [], seq: 0, onClose: null };
function say(name, text, choices) {
  dlg.open = true; dlg.seq++; dlg.choices = choices;
  for (const k in keys) keys[k] = false;
  $('dlgName').textContent = name; $('dlgText').textContent = text;
  const box = $('dlgChoices'); box.innerHTML = '';
  choices.forEach((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'choice';
    b.textContent = `${i + 1}. ${c.label}`; b.addEventListener('click', () => pick(i)); box.appendChild(b);
  });
  $('dlg').hidden = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
}
function pick(i) {
  const c = dlg.choices[i]; if (!c) return;
  const seq = dlg.seq;
  if (c.fn) c.fn();
  if (dlg.seq === seq) closeDlg();
}
function closeDlg() {
  dlg.open = false; $('dlg').hidden = true;
  const f = dlg.onClose; dlg.onClose = null; if (f) f();
  if (state === 'play') lock();
}
function crimeLine() {
  let best = null, bd = Infinity;
  for (const c of crimes) { if (c.done) continue; const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); if (d < bd) { bd = d; best = c; } }
  if (!best) return null;
  const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const a = Math.atan2(best.pos.x - P.pos.x, -(best.pos.z - P.pos.z));
  const dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  return `trouble about ${Math.round(bd)} m ${dir} of here, ${best.b ? 'up on a rooftop' : 'down on the street'}`;
}
// Danny: your best friend and guy in the chair, at the desk in your apartment
let nedQuest = 'none', nedMet = false, nedCd = 0, nedLook = false;
const NED_IDLE = [
  l => `Still ${l} crime${l === 1 ? '' : 's'} on the scanner. No pressure.`,
  () => "I'm hacking... I mean helping. Definitely helping.",
  () => 'Guy in the chair, reporting for duty!',
  () => 'I built a police scanner out of a toaster. Long story.'
];
const NED_TIPS = [
  'Hold Shift and sprint at a building to run right up it.',
  'Falling? Press X to dive head-first. Looks way cooler.',
  'Web a thug with R first. Webbed guys take double damage.',
  'Eat a real meal before a big fight. Well fed means you hit way harder.',
  'Let go of a swing near the top of the arc and you fly way higher.',
  'Press Space in mid-air for tricks. Chain them for a multiplier!',
  'Coffee, donuts, energy drinks... sugar rush makes you faster. Science!'
];
const NED_BYE = ['Be careful out there!', 'Bring back souvenirs!', 'Try not to get punched in the face.'];
// cutscene: you tell Danny about the spider bite, then show him by sticking to the wall
function nedBiteScene() {
  const r = APT.room, F = r.F, N = ned.g.position.clone(), H = new V3(N.x - 2.1, P.pos.y, N.z + 0.5);
  const WALL = new V3(r.cx + 1.0, F + 3.4, r.rz0 + r.T + R * 0.95), dir = N.clone().sub(H).setY(0).normalize(), side = new V3(-dir.z, 0, dir.x);
  const stand = () => { P.wall = null; P.web = null; P.pos.copy(H); P.vel.set(0, 0, 0); P.onGround = true; P.face.copy(dir); };
  const head = v => v.clone().setY(v.y + 0.9);
  const overMe = k => [H.clone().addScaledVector(dir, -1.6 + k * 0.25).addScaledVector(side, -0.9).setY(H.y + 1.35), head(N)];
  const overNed = k => [N.clone().addScaledVector(dir, 1.6 - k * 0.25).addScaledVector(side, 0.9).setY(N.y + 1.35), head(H)];
  const onWall = k => [new V3(WALL.x - 2.5 + k * 0.4, F + 2.4, WALL.z + 4.2), WALL.clone()];
  const nedOnWall = k => [new V3(r.cx - 0.5 + k * 0.4, F + 2.6, r.cz + 3.8), new V3((WALL.x + N.x) / 2, F + 2.2, (WALL.z + N.z) / 2)];
  nedLook = true; stand();
  startShots([
    { dur: 3.2, cap: ['', 'The next morning. Danny let himself in again. He is already at your desk, typing.'], cam: k => [new V3(r.cx - 4.5 + k, F + 3.6 - k * 0.6, r.cz + 3.6), head(N)] },
    { dur: 2.8, cap: ['Danny', "Morning! Wait. Why are you looking at me like that? Did you get... taller?"], cam: overMe },
    { dur: 3, cap: ['You', "Danny. Something happened at the lab yesterday. A spider bit me."], cam: overNed },
    { dur: 2.6, cap: ['Danny', "Okay, gross. Did you at least put a band-aid on it?"], cam: overMe },
    { dur: 3.4, cap: ['You', "No, listen. I woke up and I can see without my glasses. I feel strong. Like, REALLY strong. And my hands... watch."], cam: overNed },
    { dur: 2.6, cap: ['', 'You crouch... and jump.'],
      tick: k => {
        if (k < 0.3) { P.pos.copy(H); P.pos.y = H.y - k * 0.6; return; }
        const u = Math.min(1, (k - 0.3) / 0.45); P.pos.lerpVectors(H, WALL, u); P.pos.y += Math.sin(u * Math.PI) * 1.2; P.onGround = false; P.face.copy(WALL.clone().sub(H).setY(0).normalize());
        if (u >= 1 && !P.wall) { P.wall = { n: new V3(0, 0, 1), b: null }; shake = 0.25; sfx('stick'); }
      }, cam: k => [new V3(r.cx - 1.5, F + 2.2 + k * 0.6, r.cz + 3.4), P.pos.clone()] },
    { dur: 3, cap: ['Danny', "...WHAT. WHAT?! You're on the WALL. You're ON the WALL!"], enter: () => { P.pos.copy(WALL); P.wall = { n: new V3(0, 0, 1), b: null }; }, cam: nedOnWall },
    { dur: 2.6, cap: ['You', "Yeah. I can't really explain it either. It's kind of awesome?"], cam: onWall },
    { dur: 3, cap: ['Danny', "Shut up. SHUT UP. That's the coolest thing that has ever happened to anyone. EVER."], cam: nedOnWall },
    { dur: 2.6, cap: ['You', 'So... what do I do now?'], enter: () => { stand(); shake = 0.2; sfx('land'); }, cam: overNed },
    { dur: 4, cap: ['Danny', "Isn't it obvious? You need a suit! And web-shooters! Like a spider! I don't know how to make any of that... but together? We might."], cam: overMe },
    { dur: 3.4, cap: ['Danny', "You've got the brains for chemistry, I've got the tools. Right here, at your desk. Partners?"], cam: k => [H.clone().add(N).multiplyScalar(0.5).addScaledVector(side, -3.4 + k * 0.5).setY(H.y + 1.1), H.clone().add(N).multiplyScalar(0.5).setY(H.y + 0.7)] },
    { dur: 2.2, cap: ['You', 'Partners.'], cam: k => [H.clone().add(N).multiplyScalar(0.5).addScaledVector(side, -2.9 + k * 0.3).setY(H.y + 1.0), H.clone().add(N).multiplyScalar(0.5).setY(H.y + 0.7)] }
  ], () => {
    stand(); nedLook = false;
    say('Danny', "Okay. Step one is web fluid. Ready when you are.", [{ label: "Let's build it together.", fn: originBuildNext }, { label: 'Later.', fn: () => { originStep = 'build'; } }]);
  }, { voice: 'talkingwithned', length: 29.35 });
}
function talkNed() {
  if (originStep === 'lab') {
    say('Danny', "Dude, the field trip to the science lab is today! It's on your map. Don't be late again.", [
      { label: 'Where is it?', fn: () => { tracked = 'origin'; say('Danny', 'Check your map, press M. I marked it for you.', [{ label: 'Thanks, Danny.' }]); } },
      { label: "I'm going, I'm going." }
    ]);
    return;
  }
  if (originStep === 'rest') { say('Danny', "Whoa, you look terrible. Go lie down, man. Your bed's right there.", [{ label: 'Okay...' }]); return; }
  if (originStep === 'ned' && !cut) { nedBiteScene(); return; }
  if (originStep === 'ned') {
    say('Danny', "Morning! Wait. Why are you looking at me like that?", [
      { label: 'A spider bit me at the lab. Now I can climb walls.', fn: () => say('Danny', "Shut up. SHUT UP. That's the coolest thing that has ever happened to anyone!", [
        { label: "So what do I do now?", fn: () => {
          say('Danny', "Isn't it obvious? You need a suit! And web-shooters! Like a spider! I don't know how to make any of that... but together we might. You've got the brains for chemistry, I've got the tools. Right here, at your desk.", [
            { label: "Let's build it together.", fn: originBuildNext }, { label: 'Later.', fn: () => { originStep = 'build'; } }]);
        } }
      ]) }
    ]);
    return;
  }
  if (originStep === 'build') { originBuildNext(); return; }
  if (originStep === 'suit') { say('Danny', "Go on, OUR suit's in your closet! I need to see this.", [{ label: 'On it.' }]); return; }
  if (baronStep === 'ned') { baronNed(); return; }
  if (storyStep === 'fair' && nedAt === 'lab') { fairNed(); return; }
  if (baronStep === 'tail') { say('Danny', "Follow the van! Stay high and don't get too close. It's on your map.", [{ label: 'On it.' }]); return; }
  if (baronStep === 'listen') { say('Danny', "Get on a roof near that warehouse and LISTEN. If they see you, they'll stop talking.", [{ label: 'On it.' }]); return; }
  if (baronStep === 'spy' || baronStep === 'watch') { say('Danny', "The waterfront meeting! Get on a roof and just watch. Don't fight. Not yet.", [{ label: 'On it.' }]); return; }
  if (baronStep === 'raid' || baronStep === 'fight') { say('Danny', "The docks! Stop the Baron's shipment!", [{ label: 'On it.' }]); return; }
  if (originStep === 'fight') { say('Danny', "Dude, the scanner says there's a mugging two blocks from here! It's on your map. Go, go, go!", [{ label: 'On my way.' }]); return; }
  const left = crimes.filter(c => !c.done).length;
  const line = !nedMet ? `Dude, you're finally up! The police scanner's going crazy. ${left} crimes out there right now.`
    : P.nedFood ? 'Wait. Is that... food? For me?' : pickOf(NED_IDLE)(left);
  nedMet = true;
  const ch = [];
  if (P.nedFood) ch.push({ label: "Here's your food, buddy.", fn: () => {
    P.nedFood = false; removeBag(); sideDone('food'); nedQuest = 'cooldown'; nedCd = 150; P.cash += 15; score += 200;
    banner('Quest complete! Danny paid you back: +$15 · +200'); sfx('trick');
    say('Danny', "You're the best! Here, I owe you. Now go get those guys!", [{ label: 'Anytime.' }]);
  } });
  ch.push({ label: 'Where should I go?', fn: () => { const c = crimeLine(); say('Danny', c ? `Scanner says there's ${c}.` : "The scanner's quiet. You actually did it!", [{ label: 'On it.' }, { label: 'Something else...', fn: talkNed }]); } });
  nedSchoolChoices(ch);
  if (nedQuest === 'none') ch.push({ label: 'You hungry?', fn: () => { nedQuest = 'active'; banner('New quest: get food to go for Danny'); say('Danny', "Starving. If you pass a restaurant, grab me something to go? I'll pay you back.", [{ label: 'Sure thing.' }]); } });
  else if (nedQuest === 'active' && !P.nedFood) ch.push({ label: 'About that food...', fn: () => say('Danny', 'Any restaurant works. Just ask for something to go for me!', [{ label: 'Got it.' }]) });
  if (nedAt === 'home' && originStep === 'done') ch.push({ label: 'Build gadgets (workshop)', fn: workshop });
  ch.push({ label: 'Say something (type)...', fn: () => typeTo('ned') });
  ch.push({ label: 'Just hang out...', fn: talkNedMore });
  ch.push({ label: 'See you later.', fn: () => say('Danny', pickOf(NED_BYE), [{ label: 'Bye.' }]) });
  say('Danny', nedAt !== 'home' && !P.nedFood ? pickOf(['Hey! Saved you a seat. Well, I sat near a seat.', 'Dude, school is so weird when you know what I know.', 'Psst. Act normal. Super normal.']) : line, ch);
}
const PED_HELLO = ["Whoa, it's you! The web-slinger!", 'Hey! Love your work!', 'Oh! You scared me.', 'Nice suit. Is that spandex?',
  'My kid has your poster on his wall!', "Can't talk, late for work. Okay, maybe a minute."];
function talkPed(d) {
  d.talk = true; dlg.onClose = () => { d.talk = false; };
  const who = CITIZEN[d.type].label;
  const trouble = (prefix, none) => () => { const c = crimeLine(); say(who, c ? `${prefix} ${c}.` : none, [{ label: 'Thanks.' }]); };
  if (!suitOn) {
    say('Pedestrian', pickOf(['Huh? Do I know you, kid?', 'Can I help you?', "Sorry, I don't have any change."]), [
      { label: 'Seen that web-slinger guy around?', fn: () => say('Pedestrian', d.type === 'hater' ? "That menace? Don't get me started." : d.type === 'fan' ? 'I WISH. I would literally faint.' : 'Swinging around somewhere, probably.', [{ label: 'Ha. Okay.' }]) },
      { label: 'Never mind.' }
    ]);
    return;
  }
  if (d.type === 'fan') {
    const ch = [];
    if (!d.signed) ch.push({ label: 'Want an autograph?', fn: () => { d.signed = true; score += 50; banner('Autograph! +50'); sfx('snap'); say(who, "I'm never washing this hand again. NEVER.", [{ label: 'Please do wash it.' }]); } });
    if (!d.selfie) ch.push({ label: 'Want a selfie?', fn: () => { d.selfie = true; score += 25; banner('Selfie! +25'); sfx('snap'); say(who, "AHHH! I'm posting this everywhere!", [{ label: 'Stay safe.' }]); } });
    ch.push({ label: 'Seen any trouble?', fn: trouble('For you? Anything! There is', 'Nope! You already saved everyone!') });
    ch.push({ label: 'Stay safe out there.', fn: () => say(who, 'I will! For you!', [{ label: 'Bye.' }]) });
    say(who, pickOf(["OH MY GOSH. It's really you!", "I'm your biggest fan. Like, THE biggest.", 'I have every newspaper clipping about you!']), ch);
  } else if (d.type === 'hater') {
    const soft = crimesDone >= 5;
    say(who, soft ? 'Hmph. Okay. Maybe you have been helping a little. Do not let it go to your head.'
      : pickOf(['Oh great, the menace.', 'You cause more damage than the criminals do!', "Why the mask? What are you hiding?"]), [
      { label: "I'm just trying to help.", fn: () => say(who, soft ? '...Thanks, I guess.' : pickOf(['Help? You swung through my laundry!', 'Hmph. Prove it.', 'Yeah, yeah. We will see.']), [{ label: 'Okay then.' }]) },
      { label: 'Seen any trouble?', fn: trouble('Besides you? Fine. There is', 'Just you, swinging around.') },
      { label: 'Have a nice day!', fn: () => say(who, "Don't tell me what kind of day to have!", [{ label: 'Yikes.' }]) }
    ]);
  } else if (d.type === 'business') {
    const ch = [{ label: 'Seen any trouble?', fn: trouble('Yes, and it is bad for business. There is', 'No, and the markets love it.') }];
    ch.push({ label: 'Need a lift?', fn: () => {
      if (!d.tipped) { d.tipped = true; P.cash += 10; banner('+$10 tip'); sfx('snap'); say(who, 'Ha! No. But here, $10 for keeping the streets safe. Good for property values.', [{ label: 'Uh, thanks!' }]); }
      else say(who, "I'll take a cab, thanks.", [{ label: 'Fair.' }]);
    } });
    ch.push({ label: 'Have a good meeting.', fn: () => say(who, 'Every meeting is a good meeting if you close the deal.', [{ label: 'Okay...' }]) });
    say(who, pickOf(["Make it quick, I'm late for a meeting.", 'Do you have an appointment?', 'Time is money, web-guy.']), ch);
  } else {
    const ch = [{ label: 'Seen any trouble?', fn: trouble('Yeah! There is', "Nope. Thanks to you, it's been quiet!") }];
    if (!d.selfie) ch.push({ label: 'Want a selfie?', fn: () => { d.selfie = true; score += 25; banner('Selfie! +25'); sfx('snap'); say(who, 'No way! My friends are gonna freak out!', [{ label: 'Stay safe.' }]); } });
    ch.push({ label: 'Stay safe out there.', fn: () => say(who, pickOf(['You too!', 'Thanks, web-head!', "Go get 'em!"]), [{ label: 'Bye.' }]) });
    say(who, pickOf(PED_HELLO), ch);
  }
}
const SHOP_TALK = {
  restaurant: ['Best food in the city, I swear.', "Don't tell anyone, but I eat here every day."],
  store: ["They're out of my favorite chips again.", 'Do you need a basket? You look like you need a basket.'],
  comics: ["Is it true you're in one of these?", 'Mint condition. Please do not touch.'],
  arcade: ['I just beat the high score! Wanna try?', 'One more round. Okay, five more.'],
  gym: ['Do you even lift... buildings?', 'Leg day. Every day is leg day.'],
  clothes: ['Does this jacket make me look heroic?', 'They should sell your suit here.'],
  cinema: ["Shh! The movie's on!", 'This is the part where he swings in!'],
  school: ['Did you do the homework?', 'Can I copy your notes? Just kidding. Unless...?', 'I heard there is a pop quiz today.', 'The cafeteria pizza is a square. Why is it a square?', 'Did you see the spider guy on the news? So cool.', 'Coach says the rope climb is on Friday. I am doomed.'],
  lab: ['Please do not touch the exhibits.', 'Our spiders are genetically enhanced. Fascinating, right?', 'Field trip? The spider exhibit is at the back.']
};
function talkNpc(f) {
  if (f && f.menu) { openMenu(); return; }
  const kind = SHOPS[P.inside.k][3], who = (f && f.who) || (kind === 'school' ? 'Classmate' : kind === 'lab' ? 'Scientist' : 'Customer');
  say(who, pickOf((f && f.lines) || SHOP_TALK[kind]), [
    { label: 'Seen any trouble?', fn: () => { const c = crimeLine(); say(who, c ? `The news said there's ${c}.` : 'Quiet day, thanks to you.', [{ label: 'Thanks!' }]); } },
    { label: 'Enjoy your day.' }
  ]);
}
function openMenu() {
  const [name, , , kind] = SHOPS[P.inside.k], menu = MENUS[name] || MENUS.BODEGA, who = kind === 'store' ? 'Cashier' : kind === 'school' ? 'Lunch lady' : 'Cook';
  const title = name.charAt(0) + name.slice(1).toLowerCase();
  const ch = menu.map(it => ({ label: `${it.n}: $${it.p} (${describeFood(it)})`, fn: () => {
    if (P.cash < it.p) { say(who, "You're a little short. Stop some crimes and come back!", [{ label: 'Okay.' }]); return; }
    P.cash -= it.p; sfx('snap'); eat(it);
  } }));
  if (nedQuest === 'active' && !P.nedFood) ch.push({ label: 'Something to go, for Danny: $5', fn: () => {
    if (P.cash < 5) { say(who, "You're a little short for that.", [{ label: 'Okay.' }]); return; }
    P.cash -= 5; P.nedFood = true; P.bag = bagModel(); hero.L.armL.add(P.bag);
    say(who, "One to go! Here's your bag.", [{ label: 'Thanks!' }]); banner('Quest updated: bring the food home to Danny');
  } });
  ch.push({ label: 'Nothing, thanks.' });
  say(who, `${kind === 'store' ? 'Hey there!' : kind === 'school' ? "Lunch line's open, hon." : `Welcome to ${title}!`} What can I get you? You have $${P.cash}.`, ch);
}
/* ---------- Cutscene: the spider bite ---------- */
let cut = null, lastCap = '', labTrip = false;
const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), new THREE.MeshBasicMaterial({ color: 0xeef1ff }));
thread.visible = false; scene.add(thread);
const CAPS = [
  [0.3, 3.2, 'Guide', '...and this is our genetically enhanced spider exhibit. Please stay with the group.'],
  [3.2, 5.4, 'Guide', 'Each of these spiders was engineered to be stronger, faster and smarter than nature intended.'],
  [5.4, 7.5, '', '(Something stirs inside the glass...)'],
  [7.5, 8.6, 'You', 'OW!'],
  [8.6, 13, 'You', 'Something bit me...'],
  [13, 17.6, 'You', "I don't feel so good. I should go home."]
];
// the bite voice clip starts at 7.5s and runs 10.05s, so the lab scene lasts until it ends
const BITE_END = 7.5 + 10.1;
const easeIO = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
function startCutscene() {
  cut = { t: 0, X: INT.x, Y: INT.y, z0: INT.z - INT.d / 2, from: INT.exit.clone(), bitten: false };
  for (const k in keys) keys[k] = false;
  P.vel.set(0, 0, 0); P.web = null; P.wall = null; P.dive = false;
  INT.spider.visible = true; INT.spider.position.copy(INT.spiderHome);
  $('stage').classList.add('cine'); $('cineSkip').hidden = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
}
function setCaption(c) {
  const key = c ? c[2] + c[3] : '';
  if (key === lastCap) return; lastCap = key;
  $('cineCap').innerHTML = c ? (c[2] ? `<b>${c[2]}</b>` : '') + c[3] : '';
}
const camLook = new V3(), handPos = new V3();
function updateCutscene(dt) {
  if (cut.kind === 'travel') { updateTravel(dt); return; }
  if (cut.kind === 'shots') { updateShots(dt); return; }
  if (cut.kind === 'hang') { updateHang(dt); return; }
  if (cut.kind === 'build') { updateBench(dt); return; }
  const c = cut; c.t += dt;
  const t = c.t, { X, Y, z0 } = c, stand = INT.labCase, sp = INT.spider, home = INT.spiderHome;
  // you walk up to the exhibit
  if (t < 4.5) {
    const k = clamp((t - 0.4) / 4, 0, 1);
    P.pos.lerpVectors(c.from, stand, easeIO(k));
    P.vel.set(0, 0, k > 0 && k < 1 ? -3.4 : 0);
  } else { P.pos.copy(stand); P.vel.set(0, 0, 0); P.face.set(0, 0, -1); }
  P.onGround = true;
  // the spider climbs out and drops onto your hand on a thread
  handPos.set(X + 0.5, Y + 1.5, stand.z - 0.6);
  if (t >= 4.6 && t < 5.6) sp.position.set(home.x, home.y + (t - 4.6) * 1.5, home.z);
  else if (t >= 5.6 && t < 7.5) {
    const k = easeIO((t - 5.6) / 1.9);
    sp.position.set(home.x + (handPos.x - home.x) * k, home.y + 1.5 + (handPos.y - home.y - 1.5) * k, home.z + (handPos.z - home.z) * k);
  }
  thread.visible = t >= 5.6 && t < 7.5;
  if (thread.visible) {
    const top = new V3(home.x, Y + 2.75, home.z), d = sp.position.clone().sub(top), len = d.length();
    thread.position.copy(top).addScaledVector(d, 0.5); thread.scale.set(1, Math.max(0.01, len), 1);
    thread.quaternion.setFromUnitVectors(UP, d.normalize());
  }
  if (t >= 7.5 && !c.bitten) {
    c.bitten = true; sfx('hurt'); shake = 0.5; playVoice('spiderbite');
    burst(handPos, 12, 4, 0xe3262f);
    const h = $('hurt'); h.style.opacity = 1; setTimeout(() => h.style.opacity = 0, 220);
  }
  if (t >= 8.1) sp.visible = false;
  if (t >= 8.4) $('stage').classList.add('woozy');
  // camera shots
  const shots = [
    [0, 4.5, [X + 11, Y + 5.5, z0 + 20], [X + 8, Y + 4.5, z0 + 15], [X, Y + 1.5, z0 + 9]],
    [4.5, 7.5, [X + 3, Y + 2.8, z0 + 7.4], [X + 2.3, Y + 2.5, z0 + 6.7], [X, Y + 2, z0 + 4]],
    [7.5, 8.6, [X + 2.8, Y + 2.2, z0 + 4.9], [X + 2.5, Y + 2.1, z0 + 5.1], [X + 0.4, Y + 1.7, stand.z - 0.4]],
    [8.6, 13, [X + 0.9, Y + 2.35, z0 + 4.85], [X + 0.6, Y + 2.3, z0 + 5.05], [X, Y + 2.25, stand.z]],
    [13, BITE_END, [X + 1.6, Y + 2.6, z0 + 6.2], [X + 3.2, Y + 3.4, z0 + 9.5], [X, Y + 1.6, stand.z]]
  ];
  const sh = shots.find(x => t < x[1]) || shots[shots.length - 1], k = clamp((t - sh[0]) / (sh[1] - sh[0]), 0, 1);
  camera.position.set(sh[2][0] + (sh[3][0] - sh[2][0]) * k, sh[2][1] + (sh[3][1] - sh[2][1]) * k, sh[2][2] + (sh[3][2] - sh[2][2]) * k);
  if (shake > 0) { camera.position.x += rnd(-shake, shake) * 0.3; camera.position.y += rnd(-shake, shake) * 0.3; shake = Math.max(0, shake - dt * 2); }
  camLook.set(sh[4][0], sh[4][1], sh[4][2]); camera.lookAt(camLook);
  if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
  setCaption(CAPS.find(x => t >= x[0] && t < x[1]));
  if (t >= BITE_END) endCutscene();
}
function walkSeg(from, to, dur, cap, cam, woozy) { return { from, to, dur, cap, cam, woozy }; }
function streetMid(a, b) {
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  const i = clamp(Math.round((mx + HALF) / PITCH), 1, N - 1), sx = -HALF + i * PITCH;
  const z = clamp(mz, -HALF + 30, HALF - 30);
  return { sx, from: new V3(sx + 4.6, R, z - 5), to: new V3(sx + 4.6, R, z + 5) };
}
function tripSegs(kind) {
  const D = LAB_DOOR, n = new V3(D.nx, 0, D.nz), tg = new V3(D.nz, 0, -D.nx), door = new V3(D.x, R, D.z);
  const home = APT.doorOut.clone(), mid = streetMid(home, door);
  const midCam = (p) => [new V3(mid.sx + 1, 15, p.z - 15), p.clone().setY(p.y + 1)];
  if (kind === 'toLab') return [
    walkSeg(home, home.clone().add(new V3(8, 0, 0)), 3.6, ['You', "Field trip day. Can't be late again..."],
      (p) => [new V3(p.x + 4, 2.4, p.z + 6.5), p.clone().setY(p.y + 0.9)]),
    walkSeg(mid.from, mid.to, 3, ['', '(Across town...)'], midCam),
    walkSeg(door.clone().addScaledVector(tg, 8), door, 3.6, ['', 'The Science Lab'],
      (p) => [door.clone().addScaledVector(n, 8).addScaledVector(tg, -3).setY(3), p.clone().setY(p.y + 1)])
  ];
  const F = APT.bedPos.y - 1.25;
  return [
    walkSeg(door, door.clone().addScaledVector(tg, -7), 3.6, ['You', 'Everything is... spinning...'],
      (p) => [door.clone().addScaledVector(n, 7).addScaledVector(tg, -6).setY(2.4), p.clone().setY(p.y + 1)], true),
    walkSeg(mid.to, mid.from, 3, ['', '(Somehow, you make it home...)'], midCam, true),
    walkSeg(APT.doorIn.clone(), APT.bedPos.clone().add(new V3(2.2, 0, 0.6)), 3.8, ['You', 'I just need to... lie down...'],
      (p) => [new V3(APT.bedPos.x + 7, F + 3.8, APT.bedPos.z + 5), p.clone().setY(p.y + 0.8)], true)
  ];
}
function flashCut() {
  const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1;
  setTimeout(() => { f.style.transition = ''; f.style.opacity = 0; }, 40);
}
function startTravel(kind) {
  cut = { kind: 'travel', trip: kind, segs: tripSegs(kind), i: -1, t: 0 };
  for (const k in keys) keys[k] = false;
  P.vel.set(0, 0, 0); P.web = null; P.wall = null; P.dive = false; P.inside = null;
  $('stage').classList.add('cine'); $('cineSkip').hidden = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  nextSeg();
}
function nextSeg() {
  cut.i++; cut.t = 0;
  const sg = cut.segs[cut.i];
  if (!sg) { finishTravel(); return; }
  P.pos.copy(sg.from); flashCut();
  setCaption([0, 0, sg.cap[0], sg.cap[1]]);
}
const travelDir = new V3(), travelSide = new V3();
function updateTravel(dt) {
  const sg = cut.segs[cut.i]; cut.t += dt;
  const k = clamp(cut.t / sg.dur, 0, 1);
  travelDir.subVectors(sg.to, sg.from); const len = travelDir.length(); travelDir.normalize();
  P.pos.lerpVectors(sg.from, sg.to, k);
  if (sg.woozy) { travelSide.set(travelDir.z, 0, -travelDir.x); P.pos.addScaledVector(travelSide, Math.sin(cut.t * 2.6) * 0.35); }
  P.vel.copy(travelDir).multiplyScalar(len / sg.dur * (sg.woozy ? 0.8 : 1)); P.onGround = true;
  const [cp, cl] = sg.cam(P.pos, k);
  camera.position.copy(cp); camera.lookAt(cl);
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  if (cut.t >= sg.dur) nextSeg();
}
function finishTravel() {
  const trip = cut.trip; cut = null; setCaption(null);
  if (trip === 'toLab') {
    // straight through the doors and into the lab
    P.inside = LAB_DOOR; restyleInterior(LAB_DOOR.k); P.pos.copy(INT.exit); P.vel.set(0, 0, 0); yaw = 0;
    flashCut(); startCutscene();
    return;
  }
  $('stage').classList.remove('cine'); $('cineSkip').hidden = true;
  fading = true; const f = $('fade'); f.style.transition = 'opacity 1s'; f.style.opacity = 1;
  setTimeout(() => {
    P.inside = null; P.pos.copy(APT.bedPos).add(new V3(2.2, 0, 0.6)); P.vel.set(0, 0, 0); yaw = -Math.PI / 2; pitch = 0.15;
    wakeUp();
    f.style.opacity = 0; setTimeout(() => { f.style.transition = ''; }, 1000); fading = false;
    if (state === 'play') lock();
  }, 1300);
}
function endCutscene() {
  if (!cut) return;
  if (cut.kind === 'shots') { endShots(); return; }
  if (cut.kind === 'hang') { endHang(); return; }
  if (cut.kind === 'build') { benchClose(false); return; }
  if (cut.kind === 'travel') { if (cut.trip === 'toLab') finishTravel(); else { cut.i = cut.segs.length; finishTravel(); } return; }
  cut = null; thread.visible = false; setCaption(null);
  if (voiceNow) { try { voiceNow.pause(); } catch (e) {} }
  $('stage').classList.remove('cine'); $('cineSkip').hidden = true;
  if (INT.spider) INT.spider.visible = false;
  P.pos.copy(INT.labCase); P.vel.set(0, 0, 0);
  originStep = 'rest'; P.woozy = 40; $('stage').classList.add('woozy');
  startTravel('home');
}
function spiderExhibit() {
  say('Exhibit', 'GENETICALLY ENHANCED SPIDER. Please do not tap the glass.', [
    { label: 'Tap the glass', fn: spiderBite },
    { label: 'Lean in for a closer look', fn: spiderBite }
  ]);
}
function spiderBite() {
  INT.spider.position.set(P.pos.x, P.pos.y + 0.2, P.pos.z);
  sfx('hurt'); shake = 0.4; burst(new V3(P.pos.x, P.pos.y + 0.4, P.pos.z), 10, 4, 0xe3262f); playVoice('spiderbite');
  originStep = 'rest'; P.woozy = 40; $('stage').classList.add('woozy');
  banner('Ow! Something bit you...');
  say('You', "OW! It bit me! Where did it... I don't feel so good. I should go home and lie down.", [{ label: 'Head home' }]);
}
function wakeUp() {
  originStep = 'ned'; dayT = 0.3; P.hp = 100; P.woozy = 0; $('stage').classList.remove('woozy');
  if (INT.spider) { INT.spider.position.copy(INT.spiderHome); INT.spider.visible = true; }
  banner('You wake up feeling... different');
  setTimeout(() => { playVoice('wakingup'); say('You', 'Whoa. I feel strong. My eyesight is perfect. And my hands are... sticky? I need to tell Danny.', [{ label: 'Find Danny' }]); }, 300);
}
/* ---------- First fight: a mugging near home, with cutscenes ---------- */
let fight = null;
function finishOrigin() {
  // suited up: the scanner picks up a mugging nearby
  originStep = 'fight';
  const S = new V3(APT.doorOut.x + 40, 0, APT.doorOut.z);
  const c = { pos: S, b: null, thugs: [], done: false, story: true };
  const leader = makeThug(new V3(S.x, R, S.z + 3), c, null, false);
  leader.hp = 6; leader.g.scale.setScalar(1.15); leader.body.color.setHex(0x8a2b2b);
  makeThug(new V3(S.x - 2.4, R, S.z + 2.2), c, null, false);
  makeThug(new V3(S.x + 2.4, R, S.z + 2.4), c, null, false);
  const victim = makeFigure({ body: 0x3d6fb6, legs: 0x333333, head: 0xc89a7a, boots: 0x111111 });
  victim.g.position.set(S.x, R, S.z - 1.4); victim.L.armL.rotation.x = victim.L.armR.rotation.x = Math.PI - 0.3;
  scene.add(victim.g);
  fight = { S, c, leader, victim, started: false, kos: 0 };
  banner('New quest: First patrol');
}
function faceThugs(target) { for (const t of fight.c.thugs) { t.yaw = Math.atan2(target.x - t.pos.x, target.z - t.pos.z); t.g.rotation.y = t.yaw; } }
function startShots(shots, onEnd, opts) {
  cut = { kind: 'shots', shots, i: -1, t: 0, onEnd, voice: opts && opts.voice };
  if (cut.voice) { const total = opts.length, sum = shots.reduce((a, s) => a + s.dur, 0); for (const s of shots) s.dur *= total / sum; playVoice(cut.voice); }
  for (const k in keys) keys[k] = false;
  P.vel.set(0, 0, 0); P.dive = false; P.wall = null;
  $('stage').classList.add('cine'); $('cineSkip').hidden = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  nextShot();
}
function endShots() {
  const f = cut.onEnd; if (cut.voice && voiceNow) { try { voiceNow.pause(); } catch (e) {} } cut = null; setCaption(null);
  $('stage').classList.remove('cine'); $('cineSkip').hidden = true;
  f(); if (state === 'play') lock();
}
function nextShot() {
  cut.i++; cut.t = 0;
  const sh = cut.shots[cut.i];
  if (!sh) { endShots(); return; }
  if (sh.enter) sh.enter();
  const text = sh.cap ? sh.cap[1] || '' : '';
  sh.len = window.__fastCuts || cut.voice ? sh.dur : Math.max(sh.dur, 1.3 + text.split(/\s+/).length * 0.3);
  cut.typed = 0; cut.full = text;
  if (cut.i > 0 && cut.shots[cut.i - 1].cam === sh.cam) {} else flashCut();
  setCaption(null); setCaption([0, 0, sh.cap ? sh.cap[0] : '', '']);
  const el = $('cineCap'); if (el && el.classList) el.classList.remove('done');
}
function typeCaption() {
  const sh = cut.shots[cut.i], rate = cut.voice && sh ? Math.max(48, cut.full.length / (sh.dur * 0.6)) : 48;
  const n = Math.min(cut.full.length, Math.floor(cut.t * rate));
  if (n === cut.typed) return; cut.typed = n;
  const el = $('cineCap'); if (!el || !el.querySelector) return;
  let a = el.querySelector('.ca'), b = el.querySelector('.cb');
  if (!a) { a = document.createElement('span'); a.className = 'ca'; b = document.createElement('span'); b.className = 'cb'; el.appendChild(a); el.appendChild(b); }
  a.textContent = cut.full.slice(0, n); b.textContent = cut.full.slice(n);
  if (n >= cut.full.length) el.classList.add('done');
}
function advanceShot() {
  if (!cut || cut.kind !== 'shots') return endCutscene();
  const sh = cut.shots[cut.i]; if (!sh) return;
  if (cut.voice) return; // a voiced scene plays in time with the recording; Esc skips it
  if (cut.typed < cut.full.length) { cut.t = Math.max(cut.t, cut.full.length / 48 + 0.01); typeCaption(); return; }
  if (sh.tick) sh.tick(1, 0);
  nextShot();
}
function updateShots(dt) {
  const sh = cut.shots[cut.i]; cut.t += dt;
  // the camera move eases to a stop, then holds still for a couple of seconds before the next shot
  const len = sh.len || sh.dur, hold = window.__fastCuts || cut.voice ? 0 : 2, k = clamp(cut.t / len, 0, 1);
  if (sh.tick) sh.tick(k, dt);
  typeCaption();
  const [cp, cl] = sh.cam(easeIO(k));
  camera.position.copy(cp);
  if (shake > 0) { camera.position.x += rnd(-shake, shake) * 0.4; camera.position.y += rnd(-shake, shake) * 0.4; shake = Math.max(0, shake - dt * 2); }
  camera.lookAt(cl);
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  if (cut.t >= len + hold) nextShot();
}
function fightIntro() {
  const { S, leader, victim } = fight, L = new V3(S.x - 9, R, S.z + 5);
  const H0 = new V3(S.x - 32, 26, S.z + 9), C = new V3(S.x - 15, 9, S.z + 7), anchor = new V3(S.x - 12, 46, S.z - 8);
  fight.started = true;
  const land = () => {
    P.web = null; webMesh.visible = false; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true;
    const d = leader.pos.clone().sub(L); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.set(d.x, 0, d.z).normalize();
  };
  startShots([
    { dur: 3.2, cap: ['Thug', 'Hand over the wallet. Nice and slow.'],
      enter: () => { faceThugs(victim.g.position); P.pos.copy(H0); },
      cam: k => [new V3(S.x + 6 - k, 2.2, S.z + 7 - k * 0.6), new V3(S.x, 1.6, S.z + 0.6)] },
    { dur: 2.6, cap: ['You', 'Hey! Put the wallet down.'],
      enter: () => { P.web = { a: anchor, len: 50, target: 50 }; P.onGround = false; },
      tick: k => {
        const u = 1 - k;
        P.pos.set(u * u * H0.x + 2 * u * k * C.x + k * k * L.x, u * u * H0.y + 2 * u * k * C.y + k * k * (L.y + 0.6), u * u * H0.z + 2 * u * k * C.z + k * k * L.z);
        P.vel.set(2 * u * (C.x - H0.x) + 2 * k * (L.x - C.x), 2 * u * (C.y - H0.y) + 2 * k * (L.y - C.y), 2 * u * (C.z - H0.z) + 2 * k * (L.z - C.z));
        if (k > 0.7 && P.web) { P.web = null; webMesh.visible = false; }
      },
      cam: () => [new V3(S.x - 6, 3.2, S.z + 16), P.pos.clone()] },
    { dur: 2.8, cap: ['Thug', "Who's gonna make me? Some kid in pajamas?"],
      enter: () => { land(); shake = 0.7; burst(L, 22, 10, 0x9aa3d6); sfx('kick'); faceThugs(L); },
      cam: k => [new V3(S.x - 3 + k, 2.1, S.z + 9.5), new V3(leader.pos.x, 1.9, leader.pos.z)] },
    { dur: 2.6, cap: ['You', "It's a SUIT. ...Okay. Let's do this."],
      cam: k => { const d = leader.pos.clone().sub(L).setY(0).normalize(); return [L.clone().addScaledVector(d, 2.6 - k * 0.3).setY(2.2), L.clone().setY(2.1)]; } }
  ], () => {
    land(); faceThugs(L);
    for (const t of fight.c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); }
    banner('Fight! Right-click or F to punch');
  });
}
function fightOutro() {
  const { S, victim } = fight, V = victim.g.position;
  const stand = new V3(V.x + 1.7, R, V.z + 2);
  startShots([
    { dur: 3, cap: ['Citizen', 'Th-thank you! Who ARE you?'],
      enter: () => {
        P.web = null; P.wall = null; P.pos.copy(stand); P.vel.set(0, 0, 0); P.onGround = true;
        P.face.set(V.x - stand.x, 0, V.z - stand.z).normalize();
        victim.L.armL.rotation.x = victim.L.armR.rotation.x = 0; victim.g.rotation.y = Math.atan2(stand.x - V.x, stand.z - V.z);
      },
      cam: k => [new V3(S.x + 4.5 - k, 2.3, S.z + 5), new V3((V.x + stand.x) / 2, 1.7, (V.z + stand.z) / 2)] },
    { dur: 3, cap: ['You', 'Just your friendly neighbor. Get home safe!'],
      cam: k => { const d = new V3(V.x - stand.x, 0, V.z - stand.z).normalize(); return [stand.clone().addScaledVector(d, 2.4 - k * 0.3).setY(2.2), stand.clone().setY(2.1)]; } },
    { dur: 4, cap: ['', 'The city has a new protector.'],
      enter: () => { victim.g.visible = false; },
      cam: k => [new V3(stand.x, 3 + k * k * 70, stand.z + 6 + k * 40), stand.clone().setY(1)] }
  ], () => { victim.g.visible = false; completeOrigin(); });
}
function completeOrigin() {
  originStep = 'done'; originDone = true;
  try { localStorage.setItem('thwip-origin', 'done'); } catch (e) {}
  for (const c of crimes) if (!c.done) c.beacon.visible = true;
  banner('Origin complete! Crimes are on your map');
  if (baronStep === 'none') setTimeout(() => {
    preSet('cat'); ringsSet('todo');
    textFrom('ned', 'DUDE. You were amazing. Also: some lady near your place is yelling about a cat stuck on a roof. Classic hero stuff!');
    setTimeout(() => textFrom('ned', "Oh, and I set up a ring course in the sky if you want to practice swinging. Totally optional. No pressure. (Some pressure.)", [
      { label: "Cool, I'll try it sometime.", reply: 'They will be there whenever you are ready!' },
      { label: 'Nah, skip the rings.', reply: 'Fine. FINE. Taking them down. I worked hard on those...', fn: () => ringsSet('skipped') }
    ]), 2200);
  }, 4000);
  sfx('win');
}
function closet() {
  if (originStep === 'build') { say('Closet', "Just your hoodie. You and Danny haven't finished the suit yet.", [{ label: 'Close' }]); return; }
  if (originStep === 'lab' || originStep === 'rest' || originStep === 'ned') { say('Closet', 'Just your regular clothes. Nothing special here... yet.', [{ label: 'Close' }]); return; }
  if (originStep === 'suit') {
    say('Closet', "The suit you and Danny made is hanging here, duct tape and all. Danny's note on the hanger: \"Recipe card for the web fluid is on your desk. Don't tell anyone. -N\"", [
      { label: 'Suit up!', fn: () => { setSuitOn(true); finishOrigin(); say('You', "With great... uh. Okay, let's go.", [{ label: 'Go!' }]); } },
      { label: 'Pick a different look', fn: () => say('Closet', 'Which suit?', SUITS.map(s => ({ label: s.name, fn: () => { applySuit(s.id); setSuitOn(true); finishOrigin(); } }))) }
    ]);
    return;
  }
  const cur = SUITS.find(s => s.id === suitId) || SUITS[0], sn = /suit$/i.test(cur.name) ? cur.name : cur.name + ' suit';
  const pickSuit = (page = 0) => {
    const all = SUITS.filter(s => s.id !== '__preview'), per = 7, list = all.slice(page * per, page * per + per);
    say('Closet', `Which suit? (${page + 1}/${Math.ceil(all.length / per)})`, list.map(s => ({ label: s.name + (s.id.startsWith('my') ? ' ✂' : ''), fn: () => { applySuit(s.id); setSuitOn(true); banner('Suited up: ' + s.name); sfx('stick'); } }))
      .concat(all.length > per ? [{ label: 'More suits...', fn: () => pickSuit((page + 1) % Math.ceil(all.length / per)) }] : []).concat([{ label: 'Never mind.' }]));
  };
  if (suitOn) say('Closet', `You're wearing the ${sn}.`, [
    { label: 'Hang up the suit', fn: () => { setSuitOn(false); banner('Suit hung up'); sfx('stick'); } },
    { label: 'Switch to another suit', fn: () => pickSuit(0) },
    { label: 'Design a new suit ✂', fn: openDesigner },
    { label: 'Never mind.' }
  ]);
  else say('Closet', `Your ${sn} is hanging on the rack.`, [
    { label: `Put on the ${sn}`, fn: () => { setSuitOn(true); banner('Suited up!'); sfx('stick'); } },
    { label: 'Put on a different suit', fn: () => pickSuit(0) },
    { label: 'Design a new suit ✂', fn: openDesigner },
    { label: 'Never mind.' }
  ]);
}
function talkTo(t) {
  if (t.talk === 'friend') { talkFriend(t.id); return; }
  if (t.talk === 'maya') { talkMaya(); return; }
  if (t.talk === 'may') { talkMay(); return; }
  if (t.talk === 'mom') { talkMom(); return; }
  if (t.talk === 'storynpc') { story.npc.talk(); return; }
  if (t.talk === 'prenpc') { pre.npc.talk(); return; }
  if (t.talk === 'ned') { nedLook = true; dlg.onClose = () => { nedLook = false; }; talkNed(); }
  else if (t.talk === 'rack') closet();
  else if (t.talk === 'ped') talkPed(t.d);
  else talkNpc(t.f);
}

/* ---------- Doors & interactions ---------- */
let nearDoor = null, lastPrompt = '', fading = false;
function updateDoors() {
  nearDoor = null;
  if (state === 'play' && (P.onGround || (P.vel.length() < 6 && !P.web && !P.wall)) && !fading && !dlg.open) {
    if (P.inside) {
      const kind = SHOPS[P.inside.k][3], z0 = INT.z - INT.d / 2;
      if (P.inside.gang) nearDoor = gangSpot();
      else if (P.inside.tower) nearDoor = towerSpot();
      else if (kind === 'school') nearDoor = schoolSpot();
      else if (Math.hypot(P.pos.x - INT.exit.x, P.pos.z - INT.exit.z) < 3.2) nearDoor = 'exit';
      else if (P.eatT > 0) nearDoor = null;
      else if (kind === 'restaurant' && P.pos.z < z0 + 6 && Math.abs(P.pos.x - INT.x) < 11) nearDoor = 'order';
      else if (kind === 'store' && Math.hypot(P.pos.x - (INT.x - 9), P.pos.z - (z0 + 16.4)) < 3.2) nearDoor = 'order';
      else if (kind !== 'school') for (const f of intSets[kind].npcs) {
        if (!f.manneq && f.g.visible && Math.hypot(P.pos.x - f.g.position.x, P.pos.z - f.g.position.z) < 3) { nearDoor = { talk: 'npc', f }; break; }
      }
      if (kind === 'lab' && originStep === 'lab' && Math.hypot(P.pos.x - INT.labCase.x, P.pos.z - INT.labCase.z) < 3) nearDoor = 'spider';
    } else if (Math.hypot(P.pos.x - APT.doorIn.x, P.pos.z - APT.doorIn.z) < 2.4 && Math.abs(P.pos.y - APT.doorIn.y) < 3) nearDoor = 'aptDown';
    else if (originStep === 'rest' && Math.hypot(P.pos.x - APT.bedPos.x, P.pos.z - APT.bedPos.z) < 3.4 && Math.abs(P.pos.y - APT.bedPos.y) < 3) nearDoor = 'sleep';
    else if (Math.hypot(P.pos.x - APT.rackPos.x, P.pos.z - APT.rackPos.z) < 3 && Math.abs(P.pos.y - APT.rackPos.y) < 3) nearDoor = { talk: 'rack' };
    else if (Math.hypot(P.pos.x - HW_DESK.x, P.pos.z - HW_DESK.z) < 2.6 && Math.abs(P.pos.y - HW_DESK.y) < 3) nearDoor = 'homework';
    else if (mayFig.g.visible && Math.hypot(P.pos.x - mayFig.g.position.x, P.pos.z - mayFig.g.position.z) < 3 && Math.abs(P.pos.y - mayFig.g.position.y) < 3) nearDoor = { talk: 'may' };
    else if (Math.hypot(P.pos.x - ned.g.position.x, P.pos.z - ned.g.position.z) < 3.6 && Math.abs(P.pos.y - ned.g.position.y) < 3) nearDoor = { talk: 'ned' };
    else if (momFig.g.visible && Math.hypot(P.pos.x - momFig.g.position.x, P.pos.z - momFig.g.position.z) < 3 && Math.abs(P.pos.y - momFig.g.position.y) < 3) nearDoor = { talk: 'mom' };
    else if (P.pos.y < 4 && Math.hypot(P.pos.x - APT.doorOut.x, P.pos.z - APT.doorOut.z) < 2.6) nearDoor = 'aptUp';
    else if (ROOF_DOOR && Math.hypot(P.pos.x - ROOF_DOOR.x, P.pos.z - ROOF_DOOR.z) < 2.6 && Math.abs(P.pos.y - ROOF_DOOR.y) < 2.5) nearDoor = 'roofDoor';
    else if (P.pos.y < 4) {
      for (const d of DOORS) if (Math.abs(d.x - P.pos.x) < 2.6 && Math.abs(d.z - P.pos.z) < 2.6 && !(storyStep === 'tower' && d.b === CROWN)) { nearDoor = d; break; }
      if (!nearDoor) for (const d of pedData) if (Math.abs(d.x - P.pos.x) < 2.6 && Math.abs(d.z - P.pos.z) < 2.6) { nearDoor = { talk: 'ped', d }; break; }
    }
  }
  if (state === 'play' && !fading && !dlg.open && P.vel.length() < 8) { const ms = mayaSpot(); if (ms) nearDoor = ms; }
  if (mayaAt === 'date' || lab || designer) nearDoor = null;
  if (state === 'play' && !fading && !dlg.open) { const sn = storyNpcSpot(); if (sn) nearDoor = sn; }
  if (state === 'play' && !fading && !dlg.open) { const gs = gangDoorSpot(); if (gs) nearDoor = gs; }
  if (state === 'play' && !fading && !dlg.open && pre.npc && !P.inside && P.pos.y < 6 && Math.hypot(P.pos.x - pre.npc.f.g.position.x, P.pos.z - pre.npc.f.g.position.z) < 3.2) nearDoor = { talk: 'prenpc' };
  const text = typeof nearDoor === 'string' && nearDoor.startsWith('gang') ? gangPrompt(nearDoor)
    : nearDoor === 'exit' || nearDoor === 'frontLocked' ? 'Press X to go outside'
    : nearDoor === 'stall' ? (suitOn ? 'Press X to change out of your suit' : 'Press X to change in the stall')
    : nearDoor === 'window' ? 'Press X to climb out the window'
    : nearDoor === 'order' ? 'Press X to order food'
    : nearDoor === 'aptDown' ? 'Press X to take the stairs down'
    : nearDoor === 'aptUp' ? 'Press X to go up to your apartment'
    : nearDoor === 'sleep' ? 'Press X to sleep'
    : nearDoor === 'spider' ? 'Press X to look at the spider'
    : nearDoor === 'pe' ? 'Press X to join PE class'
    : nearDoor === 'stairs' ? 'Press X to take the stairs'
    : nearDoor === 'roofDoor' ? 'Press X to go back inside'
    : nearDoor === 'study' ? (hwTodo() ? 'Press X to do homework or study' : 'Press X to study your notes')
    : nearDoor === 'homework' ? (hasPowers() && !gear.shooters ? 'Press X to use your desk (web-shooters here)' : 'Press X to use your desk')
    : nearDoor === 'pc' ? 'Press X to read the city news'
    : nearDoor === 'class' ? (sneak && sneak.stage === 'return' ? 'Press X to slip back into your seat' : 'Press X to take your seat')
    : nearDoor && nearDoor.talk === 'rack' ? 'Press X to open your closet'
    : nearDoor && nearDoor.talk === 'ned' ? 'Press X to talk to Danny'
    : nearDoor && nearDoor.talk === 'may' ? 'Press X to talk to Aunt Rose'
    : nearDoor && nearDoor.talk === 'mom' ? 'Press X to talk to Mom'
    : nearDoor && nearDoor.talk === 'ped' ? `Press X to talk to ${suitOn ? CITIZEN[nearDoor.d.type].label.toLowerCase().replace(/^(fan|grumpy citizen|business person|pedestrian)$/, m => (m === 'pedestrian' ? 'someone' : (/^[aeiou]/.test(m) ? 'an ' : 'a ') + m)) : 'someone'}`
    : nearDoor && nearDoor.talk === 'friend' ? (fst(nearDoor.id).lvl ? `Press X to talk to ${FRIENDS[nearDoor.id].name}` : 'Press X to say hi to someone new')
    : nearDoor && nearDoor.talk === 'maya' ? 'Press X to talk to Maya'
    : nearDoor && nearDoor.talk === 'storynpc' ? (story.npc.prompt || `Press X to talk to ${story.npc.name}`)
    : nearDoor && nearDoor.talk === 'prenpc' ? `Press X to talk to ${pre.npc.name}`
    : nearDoor && nearDoor.f && nearDoor.f.who ? `Press X to talk to the ${nearDoor.f.who.toLowerCase()}`
    : nearDoor && nearDoor.talk ? 'Press X to talk'
    : nearDoor && !P.inside && isLobby(nearDoor) ? `Press X to go inside (${SHOPS[nearDoor.k][0]} + ${TW.floors - 1} floors of shops)`
    : nearDoor ? `Press X to go into ${SHOPS[nearDoor.k][0]}` : '';
  if (text !== lastPrompt) { lastPrompt = text; $('prompt').textContent = text; $('prompt').hidden = !text; }
}
function useDoor() {
  const target = nearDoor;
  if (!target || fading) return;
  if (target === 'order') { openMenu(); return; }
  if (target === 'spider') { spiderExhibit(); return; }
  if (target === 'class') { sitInClass(); return; }
  if (target === 'pe') { peIntro(); return; }
  if (target === 'gangIn') { gangEnter(); return; }
  if (target === 'gangOut') { gangLeave(); return; }
  if (target === 'gangUp') { gangUp(); return; }
  if (target === 'stairs') { useStairs(); return; }
  if (target === 'roofDoor') { goFloor(3); return; }
  if (target === 'study') { if (hwTodo()) say('Library', 'What do you want to do?', [{ label: 'Do my homework', fn: doHomework }, { label: 'Study my notes', fn: studyLibrary }, { label: 'Never mind.' }]); else studyLibrary(); return; }
  if (target === 'homework') { deskMenu(); return; }
  if (target === 'pc') { newsTerminal(); return; }
  if (target === 'frontLocked') { say('Security guard', pickOf(['Nobody leaves during class. Not on my watch.', 'Back to class, kid. These doors stay shut until the bell.']), [{ label: 'Fine...' }]); return; }
  if (target === 'stall') { stallChange(); return; }
  if (target === 'window') { sneakEscaped(); return; }
  if (target.talk) { talkTo(target); return; }
  fading = true; $('fade').style.opacity = 1;
  setTimeout(() => {
    if (target === 'aptDown') { P.pos.copy(APT.doorOut); yaw = Math.PI; }
    else if (target === 'aptUp') { P.pos.copy(APT.doorIn); yaw = Math.PI / 2; }
    else if (target === 'sleep') { wakeUp(); }
    else if (target === 'exit') {
      const d = P.inside; P.inside = null;
      if (d.fromTower) { P.inside = d.fromTower; P.pos.set(d.x, d.y, d.z); yaw = 0; }
      else { P.pos.set(d.x, R, d.z); yaw = Math.atan2(-d.nx, -d.nz); }
    } else if (!P.inside && isLobby(target)) enterTower(target);
    else if (SHOPS[target.k][3] === 'school') {
      P.inside = target; restyleSchool(); banner(SHOPS[target.k][0]);
      if (sneak && sneak.stage === 'return') {
        P.pos.copy(SCH.window); yaw = Math.PI;
        if (!sneak.wasSuit && suitOn) setSuitOn(false);
        banner('Back in through the bathroom window');
      } else { P.pos.copy(SCH.entry); yaw = -Math.PI / 2; }
      if (storyStep === 'graduation') setTimeout(graduationScene, 400);
    } else {
      P.inside = target; restyleInterior(target.k);
      P.pos.copy(INT.exit); yaw = 0;
      banner(SHOPS[target.k][0]);
      if (SHOPS[target.k][3] === 'lab' && originStep === 'lab') startCutscene();
      if (storyStep === 'dance' && SHOPS[target.k][3] === 'clothes') setTimeout(outfitShop, 350);
      if (target === DATE_DOOR && storyStep === 'date') { if (suitOn) banner("Maya's here! Change out of your suit first"); else setTimeout(dateScene, 350); }
    }
    P.vel.set(0, 0, 0); P.web = null; P.wall = null; webMesh.visible = false; pitch = 0.15; camDist = 4;
    $('fade').style.opacity = 0; fading = false;
  }, target === 'sleep' ? 1400 : 260);
  sfx('stick');
}
/* ---------- Quests, waypoints & map ---------- */
let customWP = null, tracked = 'auto', mapOpen = false;
const RESTAURANT_DOORS = DOORS.filter(d => SHOPS[d.k][3] === 'restaurant');
function nearestCrime() {
  let best = null, bd = Infinity;
  for (const c of crimes) { if (c.done) continue; const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z); if (d < bd) { bd = d; best = c; } }
  return best;
}
function nearestRestaurant() {
  let best = null, bd = Infinity;
  for (const d of RESTAURANT_DOORS) { const dd = Math.hypot(d.x - P.pos.x, d.z - P.pos.z); if (dd < bd) { bd = dd; best = d; } }
  return best;
}
const LAB_DOOR = DOORS.find(d => SHOPS[d.k][3] === 'lab');
const SCHOOL_DOOR = DOORS.find(d => SHOPS[d.k][3] === 'school');
let dayNum = 0, classDay = -1;
const schoolHours = () => dayT >= 0.27 && dayT < 0.6;
const QUIZ = [
  ['A web line pulls you toward its anchor. What is that force called?', 'Tension', 'Friction', 'Magnetism'],
  ['You swing fastest at the bottom of the arc. Why?', 'Gravity turns height into speed', 'The web stretches', 'The air pushes you'],
  ['What is F = m × a called?', "Newton's second law", "Ohm's law", "Hooke's law"],
  ['Without air, which falls faster: a bowling ball or a feather?', 'They fall at the same rate', 'The bowling ball', 'The feather'],
  ['Spider silk is stronger than steel of the same...', 'Weight', 'Color', 'Temperature'],
  ['What is 9.8 m/s² on Earth?', 'Acceleration due to gravity', 'The speed of sound', 'Escape velocity'],
  ['How many legs does a spider have?', '8', '6', '10']
];
function sitInClass() {
  if (todaysClass() === 'pe' && !sneak && classDay !== dayNum && schoolHours()) { say('Teacher', "No class in here today, it's a PE day! Coach is waiting in the gym.", [{ label: 'On my way.' }]); return; }
  if (sneak && sneak.stage === 'return') { sneakBack(); return; }
  if (sneak) return;
  if (classDay === dayNum) { say('Teacher', 'Class is done for today. Go do your homework!', [{ label: 'Okay.' }]); return; }
  if (!schoolHours()) { say('Teacher', dayT < 0.27 ? "School doesn't start until 8:00. Go back to bed!" : "School's out! Come back tomorrow morning.", [{ label: 'Okay.' }]); return; }
  classCutscene();
}
// class as a cutscene: walk in, sit down, the lesson, then the quiz (you answer), the reaction and the bell
function classCutscene() {
  if (cut) return;
  const X = CR.x, Y = CR.y, z0 = CR.z - CR.d / 2, seat = new V3(CR.seat.x, Y + 1.25, CR.seat.z - 0.2);
  const late = dayT > 0.375, teacher = CR.teacher, aisle = new V3(X, Y + 1.25, seat.z), from = P.pos.clone();
  const tHead = () => teacher.g.position.clone().setY(Y + 2.3), offer = sneakChance(), hwIn = turnInHomework();
  const sitDown = () => { P.pos.copy(seat); P.vel.set(0, 0, 0); P.sit = true; P.onGround = true; P.face.set(0, 0, -1); yaw = 0; pitch = 0.2; };
  startShots([
    { dur: 3.4, cap: [CR.tname, late ? "You're late! Take your seat." : 'Good morning, everyone. Take your seats.'],
      tick: k => {
        if (k < 0.55) { P.pos.lerpVectors(from, aisle, k / 0.55); P.vel.subVectors(aisle, from).setY(0).multiplyScalar(1 / (3.4 * 0.55)); P.onGround = true; }
        else if (k < 0.85) { P.pos.lerpVectors(aisle, seat, (k - 0.55) / 0.3); P.vel.subVectors(seat, aisle).multiplyScalar(1 / (3.4 * 0.3)); }
        else if (!P.sit) sitDown();
        teacher.g.rotation.y = 0;
      },
      cam: k => [new V3(X + 12 - k, Y + 5, z0 + 20), new V3(X - 2, Y + 2, z0 + 7)] },
    ...(hwIn ? [{ dur: 3.2, cap: [CR.tname, hwIn.missing && !hwIn.good ? `Homework, please. ...Nothing? That is a zero. ${hwIn.pts} points.` : hwIn.missing ? `Pass your homework forward. Someone is missing one. You know who you are.` : `Homework, please. ...Very nice work! +${hwIn.pts}`],
      enter: () => { sitDown(); banner(hwIn.missing ? `Missing homework! ${hwIn.pts}` : `Homework turned in! +${hwIn.pts}`); sfx(hwIn.missing ? 'miss' : 'trick'); },
      cam: k => [new V3(X + 3.2 + k * 0.4, Y + 2.4, z0 + 7.5), tHead()] }] : []),
    { dur: 3.2, cap: [CR.tname, subj().intro + (suitOn ? ' And... why are you in costume? Never mind.' : '')],
      enter: sitDown,
      tick: () => { teacher.L.armR.rotation.x = -1.3 + Math.sin(time * 4) * 0.4; },
      cam: k => [new V3(X + 3.2 + k * 0.4, Y + 2.4, z0 + 7.5), tHead()] },
    { dur: 3, cap: nedAt === 'class' ? ['Danny', studyTip ? "Psst. Don't worry. I've got the flash cards." : pickOf(['Psst. Did you study for this? ...Me neither.', `Psst. ${subj().name} again? My brain is full.`, 'Psst. You look like you slept on a web.'])] : ['Classmate', pickOf(['Psst. Did you study for this?', 'Psst. I heard it is a pop quiz.', 'Psst. You look like you slept on a web.'])],
      cam: k => [new V3(seat.x + 3.4, Y + 2.3, seat.z + 3.4 - k * 0.3), seat.clone().setY(Y + 1.9)] },
    offer ? { dur: 3.2, cap: ['Police scanner', '*bzzt* All units: armed robbery in progress. Suspects are armed. *bzzt*'],
      enter: () => { teacher.g.rotation.y = Math.PI; teacher.L.armR.rotation.x = -2.2; sfx('scanner'); },
      cam: k => [seat.clone().add(new V3(0.9, 0.75 + k * 0.1, 0.9)), seat.clone().add(new V3(0, 0.1, -0.9))]}
    : { dur: 2.6, cap: [CR.tname, 'Notebooks out, everyone. Let us begin.'],
      enter: () => { teacher.L.armR.rotation.x = -1.6; },
      cam: k => [new V3(X - 2, Y + 2.6, z0 + 8.5 - k), new V3(X - 2, Y + 3.1, z0)] }
  ], () => {
    sitDown(); teacher.L.armR.rotation.x = 0;
    if (offer) sneakOffer(late); else { teacher.g.rotation.y = 0; startLecture(late); }
  });
}
function askQuiz(late) {
  const [q, ...answers] = pickOf(QUIZZES[todaysClass()] || QUIZ), order = [0, 1, 2].sort(() => Math.random() - 0.5), tip = studyTip;
  studyTip = false;
  say('Teacher', q + (tip ? "  (Danny whispers: 'It's the one with the star!')" : ''), order.map(i => ({ label: answers[i] + (tip && i === 0 ? ' ★' : ''), fn: () => classOutro(i === 0, answers[0], late) })));
}
function classOutro(ok, right, late) {
  const X = CR.x, Y = CR.y, z0 = CR.z - CR.d / 2, teacher = CR.teacher;
  const pts = Math.round((ok ? 150 : 40) * (late ? 0.5 : 1));
  classDay = dayNum; score += pts; if (ok) P.cash += 5;
  const tHead = () => teacher.g.position.clone().setY(Y + 2.3);
  startShots([
    { dur: 2.8, cap: ['Teacher', ok ? pickOf(['Correct! Excellent work.', 'Exactly right. Someone did the reading!']) : `Not quite. The answer is: ${right}.`],
      enter: () => { teacher.L.armR.rotation.x = ok ? -2.6 : -0.6; },
      cam: k => [new V3(X + 3.4, Y + 2.4, z0 + 7.5 - k * 0.4), tHead()] },
    { dur: 2.4, cap: ['', '*BRRRIIIIING!*'],
      enter: () => { sfx('bell'); teacher.L.armR.rotation.x = 0; },
      cam: k => [new V3(X - 10, Y + 6 + k, z0 + 19), new V3(X, Y + 1.5, z0 + 9)] },
    { dur: 2, cap: ['Teacher', `Class dismissed! ${pickOf(['Read chapter four tonight.', 'Study for the test on Friday.', 'Homework is on the board.'])}`],
      cam: k => [new V3(X - 10 + k, Y + 6.5, z0 + 19), new V3(X, Y + 1.5, z0 + 9)] }
  ], () => { P.sit = false; P.pos.set(X, Y + 1.25, P.pos.z + 1.8); endClass(ok, pts); });
}
function endClass(ok, pts, grade) {
  sideDone('class');
  if (todaysClass() !== 'pe') studentsLeave(CR);
  fading = true; const f = $('fade'); f.style.transition = 'opacity .8s'; f.style.opacity = 1;
  setTimeout(() => {
    dayT = 0.625; banner(`Class dismissed! Grade: ${grade || (ok ? 'A' : 'C')} · +${pts}`); sfx(ok ? 'win' : 'snap');
    f.style.opacity = 0; setTimeout(() => { f.style.transition = ''; }, 800); fading = false;
  }, 1000);
}
/* ---------- School building: rooms, the hall monitor's patrol, talking spots ---------- */
// which room of the school a point is in (the hallway runs east-west through the middle)
function schoolRoom(p) {
  if (p.y > SCH.y + 10) return 'upper';
  const x = p.x - SCH.x, z = p.z - SCH.z;
  if (z > -4 && z < 4) return 'hall';
  if (z <= -4) {
    if (x >= 12) return 'bath';
    if (x >= -2) return 'office';
    return Math.abs(p.x - CR.x) < 15 ? 'class' : 'room';
  }
  return x < -77 ? 'comp' : x < -32 ? 'lib' : x < 0 ? 'cafe' : 'gym';
}
function schoolSpot() {
  const p = P.pos;
  { const fl = SCH.floors[schoolFloor(p)].stairs; if (Math.hypot(p.x - fl.x, p.z - fl.z) < 2.6 && Math.abs(p.y - fl.y) < 3) return 'stairs'; }
  { const fr = friendSpot(); if (fr) return fr; }
  if (p.y > SCH.y + 10) { if (sneak && sneak.stage !== 'fight') return null; for (const f of SCH.set.npcs) if (f.g.visible && Math.abs(f.g.position.y - p.y) < 3 && Math.hypot(p.x - f.g.position.x, p.z - f.g.position.z) < 3) return { talk: 'npc', f }; return null; }
  const room = schoolRoom(p), esc = sneak && sneak.stage === 'escape', ret = sneak && sneak.stage === 'return';
  if (Math.hypot(p.x - SCH.exit.x, p.z - SCH.exit.z) < 3) return esc ? 'frontLocked' : 'exit';
  if (esc && room === 'bath' && Math.hypot(p.x - SCH.window.x, p.z - SCH.window.z) < 2.6) return 'window';
  if (room === 'bath' && Math.hypot(p.x - SCH.stall.x, p.z - SCH.stall.z) < 2.4) return 'stall';
  if (!esc && room === 'class' && Math.hypot(p.x - CR.seat.x, p.z - CR.seat.z) < 2.6) return 'class';
  if (!esc && !ret && nedNear()) return { talk: 'ned' };
  if (!esc && !ret && Math.hypot(p.x - SCH.study.x, p.z - SCH.study.z) < 2.6) return 'study';
  if (!esc && !ret && Math.hypot(p.x - SCH.pc.x, p.z - SCH.pc.z) < 2.2) return 'pc';
  if (!esc && !ret && room === 'gym' && todaysClass() === 'pe' && classDay !== dayNum && schoolHours() && Math.hypot(p.x - SCH.coach.g.position.x, p.z - SCH.coach.g.position.z) < 3.2) return 'pe';
  if (esc || ret || P.eatT > 0) return null;
  if (room === 'cafe' && p.z - SCH.z > 20.4 && Math.abs(p.x - (SCH.x - 20)) < 8.5) return 'order';
  for (const f of SCH.set.npcs) if (f.g.visible && Math.abs(f.g.position.y - p.y) < 3 && Math.hypot(p.x - f.g.position.x, p.z - f.g.position.z) < 3) return { talk: 'npc', f };
  return null;
}
// class is "in session" until it is actually over: students and Danny stay put while you're in the middle of it
function inClassNow() {
  return !!(P && P.inside && SHOPS[P.inside.k][3] === 'school' && (P.sit || lecture || pe || (cut && cut.kind === 'shots') || (sneak && sneak.stage !== 'fight')));
}
const classInSession = () => inClassNow() || (schoolHours() && classDay !== dayNum);
function restyleSchool() {
  SCH.roomKey = null;
  for (const f of SCH.set.npcs) if (f.student) {
    f.present = Math.random() < 0.8; f.g.visible = f.present && (!f.room || f.room === 'upper' || classInSession());
    f.body.color.setHex(pickOf(SHIRTS2)); f.head.color.setHex(pickOf(SKINS)); f.legs.color.setHex(pickOf(PANTS2));
  }
}
function stallChange() {
  if (originStep !== 'done') { say('You', 'Just washing up. Nothing to see here.', [{ label: 'Okay.' }]); return; }
  fading = true; $('fade').style.opacity = 1; sfx('stick');
  setTimeout(() => {
    setSuitOn(!suitOn); banner(suitOn ? 'Suited up in the stall' : 'Back in your regular clothes');
    $('fade').style.opacity = 0; fading = false;
  }, 400);
}
// the hall monitor walks the hallway end to end, stopping to look around
const MON_PATH = [[XW + 6, 'end'], [-62, 'look'], [-17, 'look'], [26, 'end'], [-17, 'look'], [-62, 'look']];
function updateSchool(dt) {
  const m = SCH.mon, g = m.f.g, L = m.f.L;
  SCH.ball.position.y = SCH.y + 0.4 + Math.abs(Math.sin(time * 4.2)) * 2.2;
  SCH.cone.visible = !!(sneak && P.inside && (sneak.stage === 'escape' || sneak.stage === 'return'));
  if (!sneak && !lecture && !cut && !pe) CR = ROOMS[todaysClass()] || ROOMS.physics;
  const inSch = !!(P.inside && SHOPS[P.inside.k][3] === 'school');
  const flNow = inSch ? schoolFloor(P.pos) : 0;
  for (const n of [1, 2, 3]) { const L2 = SCH.floorLights[n]; if (L2[0].visible !== (flNow === n)) for (const l of L2) l.visible = flNow === n; }
  updateWalkers(dt);
  const sess = classInSession(), rk2 = sess + ':' + dayNum;
  if (SCH.roomKey !== rk2) {
    SCH.roomKey = rk2;
    for (const f of SCH.set.npcs) if (f.student && f.room && f.room !== 'upper' && !walkers.some(w => w.f === f)) {
      if (f.present === undefined) f.present = Math.random() < 0.8;
      f.g.visible = f.present && sess;
    }
  }
  { const R = ROOMS.physics, a = Math.sin(time * 2.2) * 0.5; R.bob.position.set(R.x + 10.6 + Math.sin(a) * 1.7, SCH.y + 3.4 - Math.cos(a) * 1.7, R.bob.position.z); R.str.position.set(R.x + 10.6 + Math.sin(a) * 0.85, SCH.y + 3.4 - Math.cos(a) * 0.85, R.str.position.z); R.str.rotation.z = -a; }
  if (dlg.open || cut) return;
  if (m.wait > 0) {
    m.wait -= dt;
    g.rotation.y = m.look + Math.sin(m.wait * 2.4) * 0.55;
    L.legL.rotation.x = L.legR.rotation.x = 0;
    return;
  }
  const [tx, kind] = MON_PATH[m.i], dx = SCH.x + tx - g.position.x;
  if (Math.abs(dx) < 0.1) {
    m.i = (m.i + 1) % MON_PATH.length;
    const nx = SCH.x + MON_PATH[m.i][0] - g.position.x;
    if (kind === 'end') { m.wait = 2; m.look = nx > 0 ? Math.PI / 2 : -Math.PI / 2; }
    else if (Math.random() < 0.6) { m.wait = 1.6; m.look = Math.random() < 0.5 ? 0 : Math.PI; }
    return;
  }
  g.position.x += Math.sign(dx) * Math.min(Math.abs(dx), 2.4 * dt);
  g.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
  L.legL.rotation.x = Math.sin(time * 8) * 0.5; L.legR.rotation.x = -L.legL.rotation.x;
}
function monitorSees() {
  const g = SCH.mon.f.g, dx = P.pos.x - g.position.x, dz = P.pos.z - g.position.z, dist = Math.hypot(dx, dz);
  if (Math.abs(P.pos.y - g.position.y) > 4) return false;
  if (dist < 1.7) return true;
  if (Math.abs(P.pos.z - SCH.z) > 4.6 || dist > 10) return false;
  return (dx * Math.sin(g.rotation.y) + dz * Math.cos(g.rotation.y)) / dist > Math.cos(0.5);
}

/* ---------- Quest: sneak out of class to stop a robbery ---------- */
let sneak = null, sneakDay = -1, sneakCount = 0;
const SNEAK_TIME = 150;
const fmtT = t => { t = Math.max(0, Math.ceil(t)); return `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`; };
// the first class after you get your powers always has a robbery; after that it's a coin flip
// sneaking out is rare: once as part of the story, then only every so often (remembered between visits)
try { sneakCount = +localStorage.getItem('thwip-sneaks') || 0; } catch (e) {}
const sneakChance = () => todaysClass() !== 'pe' && originStep === 'done' && sneakDay !== dayNum && (sneakCount === 0 || (dayNum - lastSneakDay >= 5 && Math.random() < 0.12));
let lastSneakDay = sneakCount ? 0 : -99;
// tiptoe in class, walk softly in the halls
function sneakTop() {
  if (!sneak || !P.inside || (sneak.stage !== 'escape' && sneak.stage !== 'return')) return 0;
  return sneak.stage === 'escape' && schoolRoom(P.pos) === 'class' ? 3.6 : 6.5;
}
function sneakOffer(late) {
  sneakDay = dayNum; lastSneakDay = dayNum;
  sneakCount++; try { localStorage.setItem('thwip-sneaks', sneakCount); } catch (e) {}
  const stay = () => { CR.teacher.g.rotation.y = 0; banner('You stayed in class. The police handled it.'); startLecture(late); };
  say('You', "An armed robbery? The police are on it... but I could get there faster. If anyone sees me leave, I'm dead.", [
    { label: 'Sneak out of class', fn: () => sneakStart(late) },
    { label: 'Stay in class. The police can handle this one.', fn: stay }
  ]);
  dlg.onClose = () => { if (!sneak && !lecture) stay(); };
}
function sneakStart(late) {
  sneak = { stage: 'escape', late, phase: 'write', pt: rnd(2.4, 3.4), caught: 0, wasSuit: suitOn, t: SNEAK_TIME, freeze: null, c: null, props: [], started: false, missed: false };
  standInAisle();
  banner('Sneak out! Use the bathroom window');
}
function seatPos() { return new V3(CR.seat.x, CR.y + 1.25, CR.seat.z - 0.2); }
// step out from behind the desk into the aisle so you don't snag on it
function standInAisle() { P.sit = false; P.pos.set(CR.x, CR.y + 1.25, seatPos().z); P.vel.set(0, 0, 0); P.onGround = true; }
function sitAtSeat() { P.pos.copy(seatPos()); P.vel.set(0, 0, 0); P.sit = true; P.onGround = true; P.face.set(0, 0, -1); yaw = 0; pitch = 0.2; }
function sneakHud(cls, big, small) {
  const hud = $('sneakHud'); hud.hidden = false; hud.className = cls;
  if ($('sneakBig').textContent !== big) $('sneakBig').textContent = big;
  if ($('sneakSmall').textContent !== small) $('sneakSmall').textContent = small;
}
function updateSneak(dt) {
  const inSchool = P.inside && SHOPS[P.inside.k][3] === 'school', room = inSchool ? schoolRoom(P.pos) : null;
  if (sneak.stage === 'escape' && !inSchool) { sneak = null; $('sneakHud').hidden = true; return; }
  if (inSchool && (sneak.stage === 'escape' || sneak.stage === 'return')) {
    if (monitorSees()) { sneakCaught(SCH.mon.f, 'monitor'); return; }
    if (room === 'office') { sneakCaught(SCH.principal, 'principal'); return; }
  }
  if (sneak.stage === 'escape') {
    const teacher = CR.teacher;
    sneak.pt -= dt;
    if (sneak.phase === 'write') {
      teacher.g.rotation.y = Math.PI; teacher.L.armR.rotation.x = -2.2 + Math.sin(time * 9) * 0.15;
      if (sneak.pt <= 0) { sneak.phase = 'turn'; sneak.pt = 0.75; if (room === 'class') sfx('trick'); }
    } else if (sneak.phase === 'turn') {
      teacher.g.rotation.y = Math.PI * Math.max(0, sneak.pt / 0.75); teacher.L.armR.rotation.x = -1;
      if (sneak.pt <= 0) { sneak.phase = 'watch'; sneak.pt = rnd(1.6, 2.6); sneak.freeze = P.pos.clone(); }
    } else {
      teacher.g.rotation.y = 0; teacher.L.armR.rotation.x = 0;
      const f = sneak.freeze;
      if (room === 'class' && (Math.hypot(P.pos.x - f.x, P.pos.z - f.z) > 0.35 || Math.abs(P.pos.y - f.y) > 0.6)) { sneakCaught(teacher, 'teacher'); return; }
      if (sneak.pt <= 0) { sneak.phase = 'write'; sneak.pt = rnd(2, 3.4); }
    }
    if (room === 'class') sneakHud(sneak.phase === 'write' ? 'go' : sneak.phase === 'turn' ? 'warn' : 'stop',
      sneak.phase === 'write' ? 'Go! The teacher is writing' : sneak.phase === 'turn' ? 'Turning around!' : 'Freeze!', 'Tiptoe out the door at the back');
    else if (room === 'hall') sneakHud('warn', 'Avoid the hall monitor', 'Stay out of the red light. The restroom is down the hall');
    else if (room === 'bath') sneakHud('go', 'Climb out the window', suitOn ? 'Press X at the window' : 'Change in a stall first, or just go');
    else sneakHud('', 'Hiding...', 'Wait for the hall monitor to pass');
    return;
  }
  if (!sneak.missed) {
    sneak.t -= dt;
    if (sneak.t <= 0) {
      sneak.missed = true; classDay = dayNum; sfx('bell');
      if (sneak.stage === 'return') { banner('*BRRING* You missed class!'); sneakFinish(); return; }
      banner('*BRRING* The bell rang. You missed the quiz!');
    }
  }
  if (sneak.missed) { $('sneakHud').hidden = true; }
  else sneakHud(sneak.t < 30 ? 'stop' : '', fmtT(sneak.t),
    sneak.stage === 'fight' ? 'until the bell · stop the robbery' : inSchool ? 'until the bell · sneak back to your seat. Avoid the hall monitor' : 'until the bell · get back to school');
  if (sneak.stage === 'fight' && !sneak.started && !P.inside && Math.hypot(P.pos.x - sneak.c.pos.x, P.pos.z - sneak.c.pos.z) < 38 && P.pos.y < 60) robberyIntro();
}
function sneakFinish() {
  const props = sneak.props; sneak = null; $('sneakHud').hidden = true;
  setTimeout(() => { for (const m of props) scene.remove(m); }, 8000);
}
const CAUGHT = {
  teacher: ['Teacher', ['Hey! Where do you think you are going?', 'Excuse me. Did I say you could get up?', 'Freeze! ...Back to your seat, please.']],
  monitor: ['Hall monitor', ['Hall pass? ...No? Back to class!', 'Freeze! Where is your hall pass?', 'Wandering the halls during class? I do not think so.']],
  principal: ['Principal', ["Shouldn't you be in class? Out. Now.", 'In my office during class? Back to your seat!']]
};
function sneakCaught(fig, who) {
  const Y = SCH.y, from = P.pos.clone(), fp = fig.g.position.clone(), d = new V3(from.x - fp.x, 0, from.z - fp.z);
  if (d.lengthSq() < 1e-4) d.set(0, 0, 1); d.normalize();
  const side = new V3(d.z, 0, -d.x), ret = sneak.stage === 'return', oldRy = fig.g.rotation.y;
  if (!ret) { sneak.caught++; score = Math.max(0, score - 50); }
  sfx('caught'); $('sneakHud').hidden = true;
  const [name, lines] = CAUGHT[who];
  startShots([
    { dur: 2.4, cap: [name, ret ? (who === 'principal' ? 'Where have YOU been? Get to class.' : 'THERE you are. Get to class. Now.') : pickOf(lines)],
      enter: () => { fig.g.rotation.y = Math.atan2(d.x, d.z); fig.L.armR.rotation.x = -1.6; P.vel.set(0, 0, 0); P.face.set(-d.x, 0, -d.z); },
      cam: k => [fp.clone().addScaledVector(d, -1.8).addScaledVector(side, 0.9).setY(Y + 2.6), from.clone().setY(Y + 1.8 + k * 0.05)] },
    { dur: 2.2, cap: ['You', pickOf(ret ? ['Sorry! The bathroom line was long.', 'On my way! Totally on my way.'] : ['Uh... just stretching!', 'I was looking for the bathroom. Wrong door.', 'Bathroom? ...No? Okay.'])],
      enter: () => { fig.L.armR.rotation.x = 0; if (!ret) standInAisle(); },
      cam: k => ret ? [from.clone().addScaledVector(d, -2.2).setY(Y + 1.95 + k * 0.05), from.clone().setY(Y + 1.9)]
        : [new V3(CR.x + 0.4, Y + 1.95, seatPos().z - 2.4 + k * 0.2), P.pos.clone().setY(Y + 1.9)] }
  ], () => {
    if (who !== 'monitor') fig.g.rotation.y = who === 'teacher' ? oldRy : 0;
    if (ret) { sneak.busted = who; sneakBack(); return; }
    standInAisle(); sneak.phase = 'write'; sneak.pt = rnd(2.6, 3.6);
    banner('Caught! -50. Back to class');
  });
}
function sneakEscaped() {
  const door = P.inside; $('sneakHud').hidden = true;
  fading = true; $('fade').style.opacity = 1; sfx('stick');
  setTimeout(() => {
    P.inside = null; P.pos.set(door.x, R, door.z); P.vel.set(0, 0, 0); P.web = null; P.wall = null; yaw = Math.atan2(-door.nx, -door.nz);
    CR.teacher.g.rotation.y = 0; CR.teacher.L.armR.rotation.x = 0;
    $('fade').style.opacity = 0; fading = false;
    suitUpScene(door);
  }, 260);
}
function suitUpScene(door) {
  const n = new V3(door.nx, 0, door.nz), D = new V3(door.x, R, door.z), spot = D.clone().addScaledVector(n, 3.5);
  const side = new V3(n.z, 0, -n.x);
  let changed = suitOn;
  const change = () => { if (changed) return; changed = true; setSuitOn(true); gear.shooters = true; saveGear(); burst(spot.clone().setY(1.4), 26, 6, 0xe3262f); sfx('thwip'); };
  startShots([
    { dur: 2.6, cap: ['You', "Out the window. Nobody saw me. I think."],
      tick: k => { P.pos.lerpVectors(D, spot, Math.min(1, k * 1.4)); P.vel.copy(n).multiplyScalar(k < 0.7 ? 3 : 0); P.onGround = true; P.face.copy(n); },
      cam: k => [D.clone().addScaledVector(n, 11 - k).addScaledVector(side, 4).setY(3.2), P.pos.clone().setY(1.6)] },
    { dur: 2.6, cap: ['You', suitOn ? "Suit's already on. Let's go!" : 'Quick change in the alley... and done.'],
      enter: () => { P.pos.copy(spot); P.vel.set(0, 0, 0); P.face.copy(n).negate(); },
      tick: k => { if (k > 0.45) change(); },
      cam: k => [spot.clone().addScaledVector(n, 3.4 - k * 0.4).addScaledVector(side, 0.8).setY(2.1), spot.clone().setY(1.8)] }
  ], () => {
    change(); P.face.copy(n); spawnRobbery();
    sneak.stage = 'fight';
    banner(`Stop the robbery! The bell rings in ${fmtT(sneak.t)}`); sfx('win');
  });
}
function spawnRobbery() {
  const cand = [];
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const x = -HALF + i * PITCH, z = -HALF + j * PITCH, dd = Math.hypot(x - SCHOOL_DOOR.x, z - SCHOOL_DOOR.z);
    if (dd > 90 && dd < 150 && Math.hypot(x - APT.spawn.x, z - APT.spawn.z) > 30) cand.push(new V3(x, 0, z));
  }
  const S = cand.length ? pickOf(cand) : new V3(clamp(SCHOOL_DOOR.x + 100, -HALF + PITCH, HALF - PITCH), 0, SCHOOL_DOOR.z);
  const c = { pos: S, b: null, thugs: [], done: false, sneak: true };
  const boss = makeThug(new V3(S.x, R, S.z + 2), c, null, false);
  boss.hp = 6; boss.g.scale.setScalar(1.12); boss.body.color.setHex(0x2b4a8a);
  makeThug(new V3(S.x - 2.6, R, S.z + 1.2), c, null, false);
  makeThug(new V3(S.x + 2.6, R, S.z + 1.6), c, null, true);
  makeThug(new V3(S.x + 0.6, R, S.z - 2.4), c, null, false);
  for (const t of c.thugs) { t.yaw = Math.atan2(5 - (t.pos.x - S.x), -(t.pos.z - S.z)); t.g.rotation.y = t.yaw; }
  // getaway van with money bags
  const van = new THREE.Group();
  const part = (w, h, dd, col, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), new THREE.MeshLambertMaterial({ color: col })); m.position.set(x, y, z); m.castShadow = true; van.add(m); };
  part(2.5, 2.3, 5.4, 0x2c2f38, 0, 1.55, 0); part(2.3, 1, 1.2, 0x111418, 0, 1.9, 2.75);
  for (const [x, z] of [[-1.2, -1.8], [1.2, -1.8], [-1.2, 1.8], [1.2, 1.8]]) part(0.3, 0.8, 0.8, 0x0c0c0c, x, 0.4, z);
  part(0.7, 0.6, 0.7, 0x8a7a4a, -0.5, 0.3, -3.4); part(0.6, 0.55, 0.6, 0x8a7a4a, 0.4, 0.28, -3.3);
  van.position.set(S.x + 5, 0, S.z); scene.add(van);
  sneak.c = c; sneak.props = [van];
}
function robberyIntro() {
  const S = sneak.c.pos, boss = sneak.c.thugs[0], L = new V3(S.x - 9, R, S.z);
  sneak.started = true;
  const face = p => { for (const t of sneak.c.thugs) { t.yaw = Math.atan2(p.x - t.pos.x, p.z - t.pos.z); t.g.rotation.y = t.yaw; } };
  const land = () => {
    P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true;
    const d = boss.pos.clone().sub(L); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.set(d.x, 0, d.z).normalize();
  };
  startShots([
    { dur: 2.8, cap: ['Robber', 'Load the van! Move, move, move!'],
      cam: k => [new V3(S.x - 4 + k, 2, S.z + 8), new V3(S.x + 2, 1.5, S.z)] },
    { dur: 2.8, cap: ['You', pickOf(["Sorry, guys. I've got a pop quiz in ten minutes. Let's make this quick.", "Hi! I'm on a bathroom break, so let's speed this up."])],
      enter: () => { land(); shake = 0.6; burst(L, 22, 10, 0x9aa3d6); sfx('kick'); face(L); },
      cam: k => { const d = boss.pos.clone().sub(L).setY(0).normalize(); return [L.clone().addScaledVector(d, 2.6 - k * 0.3).setY(2.2), L.clone().setY(2.1)]; } },
    { dur: 2.2, cap: ['Robber', "It's the spider kid! Get him!"],
      cam: k => [new V3(S.x - 3 - k * 0.5, 2.1, S.z - 3.5), new V3(boss.pos.x, 1.9, boss.pos.z)] }
  ], () => {
    land(); face(L);
    for (const t of sneak.c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); }
    banner('Clock is ticking. Take them down!');
  });
}
function sneakWon() {
  score += 400; P.cash += 20; sfx('win');
  if (sneak.missed) { banner('Robbery stopped! ...but you missed class'); sneakFinish(); return; }
  sneak.stage = 'return';
  banner('Robbery stopped! Now get back to class!');
}
// back at your seat: the teacher noticed, a classmate saw the news, and you still get the quiz
function sneakBack() {
  if (cut) return;
  const X = CR.x, Y = CR.y, z0 = CR.z - CR.d / 2, seat = seatPos(), teacher = CR.teacher, from = P.pos.clone();
  const aisle = new V3(X, Y + 1.25, seat.z), late = sneak.late, busted = sneak.busted, bonus = busted ? 0 : 300 + Math.round(sneak.t) * 4;
  const tHead = () => teacher.g.position.clone().setY(Y + 2.3);
  sneakFinish();
  startShots([
    { dur: 3.4, cap: ['Teacher', busted === 'principal' ? 'The principal walked you here personally. Sit. Down.' : busted ? 'The hall monitor found you wandering? Sit. Down.' : 'Nice of you to rejoin us. That was a VERY long bathroom break.'],
      tick: k => {
        if (k < 0.55) { P.pos.lerpVectors(from, aisle, k / 0.55); P.vel.subVectors(aisle, from).setY(0).multiplyScalar(1 / (3.4 * 0.55)); P.onGround = true; }
        else if (k < 0.85) { P.pos.lerpVectors(aisle, seat, (k - 0.55) / 0.3); P.vel.subVectors(seat, aisle).multiplyScalar(1 / (3.4 * 0.3)); }
        else if (!P.sit) sitAtSeat();
        teacher.g.rotation.y = Math.atan2(P.pos.x - teacher.g.position.x, P.pos.z - teacher.g.position.z);
        teacher.L.armL.rotation.x = teacher.L.armR.rotation.x = -0.5;
      },
      cam: k => [new V3(X + 12 - k, Y + 5, z0 + 20), new V3(X - 2, Y + 2, z0 + 7)] },
    { dur: 3.2, cap: ['Classmate', pickOf(['Dude! Someone in a mask just stopped a robbery downtown. It is all over the news!', 'Psst. Why are you so sweaty?', 'Psst. The spider guy is trending again. You totally missed it.'])],
      enter: sitAtSeat,
      cam: k => [new V3(seat.x + 3.4, Y + 2.3, seat.z + 3.4 - k * 0.3), seat.clone().setY(Y + 1.9)] },
    { dur: 2.4, cap: ['You', pickOf(['Huh. Wild. ...Did I miss the quiz?', 'Crazy. Anyway. Quiz?'])],
      cam: k => [new V3(seat.x + 0.4, Y + 1.95, seat.z - 2.1 + k * 0.2), seat.clone().setY(Y + 1.9)] },
    { dur: 2.4, cap: ['Teacher', 'Just in time. Pop quiz! Eyes on the board.'],
      enter: () => { teacher.g.rotation.y = 0; teacher.L.armL.rotation.x = 0; teacher.L.armR.rotation.x = -1.6; },
      cam: k => [new V3(X - 2, Y + 2.6, z0 + 8.5 - k), new V3(X - 2, Y + 3.1, z0)] }
  ], () => {
    sitAtSeat(); teacher.L.armR.rotation.x = 0;
    if (busted) banner('Busted! No sneak bonus');
    else { score += bonus; P.cash += 10; banner(`Snuck back in! +${bonus}`); }
    askQuiz(late);
  });
}

/* ---------- Story: the Baron, the crime boss behind it all ---------- */
let baronDone = false;
try { baronDone = localStorage.getItem('thwip-baron') === 'done'; } catch (e) {}
let baronStep = baronDone ? 'done' : 'none', baron = null;
const GOON_SUIT = 0x1c1c24;
function baronReset() {
  if (baron) for (const m of baron.props) scene.remove(m);
  baron = null; baronStep = baronDone ? 'done' : 'none';
  if (typeof spyClear === 'function') spyClear();
}
// after your first stopped crime, Danny finds the calling cards
function baronTip() {
  if (baronStep !== 'none' || originStep !== 'done' || state !== 'play') return;
  baronStep = 'ned'; tracked = 'auto';
  textFrom('ned', 'Dude. Come home. You need to see this. Like, NOW.', [{ label: 'On my way.', reply: 'Hurry!!' }, { label: 'What is it?', reply: 'Not over text. Just come home. It is about the crimes.' }]);
}
function baronNed() {
  say('Danny', "Dude. Look at this. Every thug you've webbed up had one of these in their pocket.", [
    { label: 'A gold card with a crown on it?', fn: () => say('Danny', "It's a calling card. They ALL work for the same guy. The street calls him the Baron. The robberies, the muggings, all of it. ...But here's the weird part: there's a second symbol on the back. Like even the Baron reports to someone.", [
      { label: 'Where do I find him?', fn: () => {
        startTail(); baronStep = 'tail'; tracked = 'baron';
        say('Danny', "We don't. Not yet. Nobody even knows what he looks like. But my cousin's friend's uncle says a black van picks up from the Baron's guys every day. Follow it. From FAR away. If they see you, they'll never lead us to him.", [{ label: "Spy mode. Got it." }]);
        banner('New quest: Tail the van');
      } }
    ]) }
  ]);
}
function goonDress(t, brute) {
  t.body.color.setHex(GOON_SUIT); t.L.armR.children[0].material.color.setHex(GOON_SUIT);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.06), imat(0xffcc33)); tie.position.set(0, 0.35, 0.27); t.g.add(tie);
  if (brute) { t.hp = 10; t.g.scale.setScalar(1.25); t.brute = true; }
  else if (!t.gunner) t.hp = 5;
}
function sedan(x, z, ry) {
  const g = new THREE.Group();
  const part = (w, h, d, col, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), imat(col)); m.position.set(px, py, pz); m.castShadow = true; g.add(m); };
  part(5.2, 1.1, 2.3, 0x0c0c10, 0, 0.85, 0); part(2.8, 0.9, 2.1, 0x15151c, -0.3, 1.8, 0); part(2.7, 0.7, 2.15, 0x3a4a5a, -0.3, 1.8, 0);
  for (const [wx, wz] of [[-1.7, -1.1], [1.7, -1.1], [-1.7, 1.1], [1.7, 1.1]]) part(0.8, 0.8, 0.3, 0x050505, wx, 0.4, wz);
  part(0.1, 0.3, 1.8, 0xfff3c4, -2.62, 0.95, 0);
  g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
}
function spawnBaronMeet() {
  const cand = [];
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    if (i !== 1 && i !== N - 1 && j !== 1 && j !== N - 1) continue;
    const x = -HALF + i * PITCH, z = -HALF + j * PITCH;
    if (Math.hypot(x - APT.spawn.x, z - APT.spawn.z) > 140 && (!SCHOOL_DOOR || Math.hypot(x - SCHOOL_DOOR.x, z - SCHOOL_DOOR.z) > 60)) cand.push(new V3(x, 0, z));
  }
  const S = LAIRS.docks ? LAIRS.docks.S.clone() : cand.length ? pickOf(cand) : new V3(-HALF + PITCH, 0, -HALF + PITCH);
  const c = { pos: S, b: null, thugs: [], done: false, baron: true };
  // the Baron: huge, burgundy suit, black hat, gold cane
  const B = makeFigure({ hairStyle: 'bald', body: 0x5a1020, legs: 0x2a0a12, head: 0xc89a7a, arms: 0x5a1020, boots: 0x111111 });
  B.torso.scale.set(1.35, 1, 1.6); B.g.scale.setScalar(1.6);
  B.L.armR.children[0].material.color.setHex(0x5a1020);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 18), imat(0x111114)); brim.position.y = 1.33; B.g.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.45, 18), imat(0x111114)); crown.position.y = 1.58; B.g.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.385, 0.1, 18), imat(0x5a1020)); band.position.y = 1.42; B.g.add(band);
  const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), imat(0xffcc33)); cane.position.set(0, -0.95, 0.15); B.L.armR.add(cane);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), imat(0xffcc33)); knob.position.set(0, -0.1, 0.15); B.L.armR.add(knob);
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 16, Math.PI), imat(0xffcc33)); chain.rotation.z = Math.PI; chain.position.set(0, 0.62, 0.42); B.g.add(chain);
  B.g.position.set(S.x, 2.1, S.z - 2); scene.add(B.g);
  const carA = sedan(S.x - 4, S.z - 4.6, 0), carB = sedan(S.x + 7, S.z - 4.6, Math.PI);
  // the crew, in a half circle facing the boss
  const n = 6;
  for (let k = 0; k < n; k++) {
    const a = 0.35 + (Math.PI - 0.7) * k / (n - 1);
    const t = makeThug(new V3(S.x + Math.cos(a) * 5.2, R, S.z - 2 + Math.sin(a) * 5.2), c, null, k === 1 || k === 4);
    goonDress(t, k === 2);
    t.yaw = Math.atan2(S.x - t.pos.x, S.z - 2 - t.pos.z); t.g.rotation.y = t.yaw;
  }
  baron = { S, c, B, carA, carB, props: [B.g, carA, carB] };
}
function faceGoons(p) { for (const t of baron.c.thugs) if (!t.down) { t.yaw = Math.atan2(p.x - t.pos.x, p.z - t.pos.z); t.g.rotation.y = t.yaw; } }
function baronIntro() {
  const { S, B, carA, c } = baron, Bp = B.g.position, head = new V3(Bp.x, 3.7, Bp.z);
  // a rooftop overlooking the meeting
  let spot = null, bd = Infinity;
  for (const b of buildings) {
    if (b.apt || b.h < 12 || b.h > 60) continue;
    const rx = clamp(S.x, b.minX + 1.5, b.maxX - 1.5), rz = clamp(S.z, b.minZ + 1.5, b.maxZ - 1.5), d = Math.hypot(rx - S.x, rz - S.z);
    if (d < bd && d < 32) { bd = d; spot = new V3(rx, b.h + R, rz); }
  }
  if (!spot) spot = new V3(S.x, R, S.z + 22);
  const toS = new V3(S.x - spot.x, 0, S.z - spot.z).normalize(), L = new V3(S.x, R, S.z + 9), goon = c.thugs[0];
  const perch = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(spot); P.vel.set(0, 0, 0); P.onGround = true; P.face.copy(toS); };
  const land = () => {
    P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true;
    const d = new V3(S.x - L.x, 0, S.z - L.z); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.copy(d.normalize());
  };
  baronStep = 'watch';
  startShots([
    { dur: 3.2, cap: ['', 'Pier 9, on the waterfront. The whole crew is here. Stay quiet...'], enter: perch,
      cam: k => [new V3(S.x + 18 - k * 3, 14 - k * 4, S.z + 22 - k * 3), new V3(S.x, 1.5, S.z - 1)] },
    { dur: 3.6, cap: ['The Baron', 'Gentlemen. Every week, our profits go down. And every week, the reason is the same.'],
      cam: k => [new V3(Bp.x + 2.5, 1.3, Bp.z + 5 - k * 0.5), head] },
    { dur: 2.6, cap: ['Goon', "The spider, boss. He's everywhere."],
      cam: () => [new V3(Bp.x - 1.4, 3.6, Bp.z - 1.2), new V3(goon.pos.x, 1.9, goon.pos.z)] },
    { dur: 3, cap: ['The Baron', 'Then he goes... NOWHERE.'],
      tick: k => { B.L.armR.rotation.x = k < 0.5 ? -1.8 * (k / 0.5) : -1.8 + Math.min(1, (k - 0.5) / 0.08) * 1.8; if (k > 0.58 && !baron.slam) { baron.slam = true; shake = 0.8; sfx('kick'); burst(new V3(Bp.x, 0.3, Bp.z + 0.6), 14, 6, 0xffcc33); } },
      cam: k => [new V3(Bp.x + 0.9, 3.9, Bp.z + 3.4 - k * 0.3), head] },
    { dur: 4, cap: ['The Baron', "This city has one king. Every bank, every block, every street. By the end of the month, it's all MINE."],
      cam: k => { const a = 0.6 + k * 0.8; return [new V3(Bp.x + Math.sin(a) * 7, 3, Bp.z + Math.cos(a) * 7), new V3(Bp.x, 3, Bp.z)]; } },
    { dur: 3.6, cap: ['The Baron', '*ring ring* ...Yes, sir. The shipment will be ready. The spider? A minor pest. It will be handled.'],
      enter: () => { B.L.armL.rotation.x = -2.7; sfx('buzz'); },
      cam: k => [new V3(Bp.x + 0.9, 3.9, Bp.z + 3.4 - k * 0.3), head] },
    { dur: 2.4, cap: ['Goon', 'Uh... boss? Who was that?'],
      cam: () => [new V3(Bp.x - 1.4, 3.6, Bp.z - 1.2), new V3(goon.pos.x, 1.9, goon.pos.z)] },
    { dur: 3.4, cap: ['The Baron', 'The man I answer to. Nobody sees his face. Nobody says his name. Now get back to work.'],
      enter: () => { B.L.armL.rotation.x = 0; },
      cam: k => [new V3(Bp.x + 2.5, 1.3, Bp.z + 5 - k * 0.5), head] },
    { dur: 2.8, cap: ['You', "Wait. Even the crime boss has a BOSS? Great. Just great."],
      cam: k => [spot.clone().addScaledVector(toS, 2.4 - k * 0.2).setY(spot.y + 0.9), spot.clone().setY(spot.y + 0.7)] },
    { dur: 3.6, cap: ['The Baron', 'The shipment moves at the docks. If the spider shows up... he will learn what happens to bugs.'],
      cam: k => { const a = 2.2 + k * 0.6; return [new V3(Bp.x + Math.sin(a) * 7, 3, Bp.z + Math.cos(a) * 7), new V3(Bp.x, 3, Bp.z)]; } },
    { dur: 3, cap: ['', 'The Baron gets in his car. He never knew you were there.'],
      enter: () => { B.g.visible = false; baron.carX = carA.position.x; sfx('whoosh'); },
      tick: k => { carA.position.x = baron.carX - k * k * 70; },
      cam: () => [spot.clone().addScaledVector(toS, -1.5).setY(spot.y + 2.2), new V3(S.x, 1, S.z - 3)] }
  ], () => {
    perch(); carA.visible = false;
    for (const t of c.thugs) { scene.remove(t.g); const i = thugs.indexOf(t); if (i >= 0) thugs.splice(i, 1); } c.thugs.length = 0; c.done = true;
    banner('Spy mission complete! +500'); score += 500; sfx('win');
    setTimeout(() => {
      textFrom('ned', "DUDE. You saw the Baron. In person. And he has a BOSS?? Okay, the docks shipment is on your map. No more hiding. Go stop it.", [{ label: "Let's do this.", reply: 'Be careful!!' }]);
      startRaid(); banner('New quest: Stop the shipment');
    }, 2500);
  });
}
function baronOutro() {
  const L = P.pos.clone(), f = P.face.clone().setY(0).normalize();
  startShots([
    { dur: 3, cap: ['Danny (phone)', "Dude! Did you just fight the BARON's guys? It's all over the scanner!"],
      enter: () => { P.web = null; P.wall = null; P.vel.set(0, 0, 0); },
      cam: k => [L.clone().addScaledVector(f, 2.6 - k * 0.3).setY(L.y + 1), L.clone().setY(L.y + 0.8)] },
    { dur: 3, cap: ['You', "He got away, Danny. But now I know who's running this city."],
      cam: k => [L.clone().addScaledVector(f, 2.2).add(new V3(f.z * 1.2, 0, -f.x * 1.2)).setY(L.y + 0.9), L.clone().setY(L.y + 0.8)] },
    { dur: 3.2, cap: ['Danny (phone)', "And now he knows who YOU are. Well, not who you ARE. You know what I mean. That's bad, right?"],
      cam: k => [L.clone().addScaledVector(f, 3.4 + k).setY(L.y + 1.6), L.clone().setY(L.y + 0.8)] },
    { dur: 3.6, cap: ['', 'NEW ENEMY: THE BARON. Take down his crew to draw him out.'],
      cam: k => [new V3(L.x, L.y + 3 + k * k * 80, L.z + 6 + k * 50), L.clone()] }
  ], () => {
    baronStep = 'done'; baronDone = true;
    try { localStorage.setItem('thwip-baron', 'done'); } catch (e) {}
    score += 1000; P.cash += 50; sfx('win');
    banner("The Baron's crew is on your map · +1000");
    setTimeout(() => { if (storyStep === 'locked') { storySet('meet'); banner('New quest: The new student'); } }, 4000);
    const props = baron.props; setTimeout(() => { for (const m of props) scene.remove(m); }, 8000);
  });
}

/* ---------- Class schedule: a different subject every day (PE is basketball in the gym) ---------- */
const SUBJ_ORDER = ['pe', 'history', 'chemistry', 'english', 'physics'];
const SUBJECTS = {
  physics: { name: 'Physics', board: ['PHYSICS: Forces & Motion', 'F = m × a', 'Notebooks out!'], intro: 'Today we are talking about forces and motion.' },
  history: { name: 'History', board: ['HISTORY: Our City', 'Founded 1625 · Bridges 1883', 'Notebooks out!'], intro: 'Today: how this city was built, one bridge at a time.' },
  chemistry: { name: 'Chemistry', board: ['CHEMISTRY: Reactions', 'H₂O · NaCl · CO₂', 'Notebooks out!'], intro: 'Goggles on, everyone. Today we mix things. Carefully.' },
  english: { name: 'English', board: ['ENGLISH: Heroes in Stories', 'Theme · Character · Conflict', 'Notebooks out!'], intro: 'Today we read about heroes. Real ones and made-up ones.' },
  pe: { name: 'PE', board: [], intro: '' }
};
const QUIZZES = {
  physics: QUIZ,
  history: [
    ['What connects the two sides of a river so people can cross?', 'A bridge', 'A tunnel of trees', 'A very long ladder'],
    ['What do we call a person who writes down history as it happens?', 'A journalist', 'A plumber', 'A mime'],
    ['Why were the first big cities built next to rivers and harbors?', 'For trade and water', 'For the views', 'For the fish only'],
    ['What is a document that sets the basic rules of a country called?', 'A constitution', 'A menu', 'A receipt'],
    ['Old skyscrapers were made possible by which material?', 'Steel frames', 'Cardboard', 'Bubble wrap']
  ],
  chemistry: [
    ['What is the chemical formula for water?', 'H₂O', 'CO₂', 'NaCl'],
    ['What is table salt made of?', 'Sodium and chlorine', 'Sugar and sand', 'Iron and air'],
    ['What do plants breathe in to make food?', 'Carbon dioxide', 'Helium', 'Glitter'],
    ['What is the center of an atom called?', 'The nucleus', 'The crust', 'The yolk'],
    ['What is pH 7?', 'Neutral', 'Very acidic', 'Radioactive']
  ],
  english: [
    ['What is the main problem in a story called?', 'The conflict', 'The cover', 'The index'],
    ['A word that describes a noun is called...', 'An adjective', 'A verb', 'A semicolon'],
    ['"With great power comes great responsibility" is an example of a...', 'Theme', 'Typo', 'Footnote'],
    ['The main character of a story is the...', 'Protagonist', 'Antagonist', 'Narrator always'],
    ['"The city never sleeps" is an example of...', 'Personification', 'A recipe', 'A palindrome']
  ]
};
const todaysClass = () => SUBJ_ORDER[dayNum % SUBJ_ORDER.length];
const subj = () => SUBJECTS[todaysClass()];
function drawBoard() {
  const s = subj(), c = CR.board.image, g = c.getContext('2d');
  g.fillStyle = '#1f3d2b'; g.fillRect(0, 0, 512, 200);
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 14; g.strokeRect(0, 0, 512, 200);
  g.fillStyle = '#e8efe6'; g.font = 'bold 32px "Barlow Condensed", sans-serif'; g.fillText(s.board[0] || 'NO CLASS TODAY: PE IN THE GYM', 28, 58);
  g.font = '28px "Barlow Condensed", sans-serif'; g.fillText(s.board[1] || '', 40, 108); g.fillText(s.board[2] || '', 40, 156);
  CR.board.needsUpdate = true;
}

/* ---------- Danny goes to school too ---------- */
let nedAt = 'home', nedRy = Math.PI, nedStudyDay = -1, nedGameCd = 0, studyTip = false;
function nedSpot() {
  if (nedAt === 'fair' || nedAt === 'grad') return nedAt;
  if (storyStep === 'fair') return 'lab';
  if (storyStep === 'nedrescue' && story.nedPos) return 'rescue';
  if (originStep !== 'done' || (sneak && sneak.stage !== 'escape')) return 'home';
  if (!inClassNow() && (!schoolHours() || classDay === dayNum)) return 'home';
  return todaysClass() === 'pe' ? 'gym' : 'class:' + todaysClass();
}
function placeNed() {
  const want = nedSpot();
  if (want === nedAt) return;
  nedAt = want;
  const sit = want !== 'gym' && want !== 'rescue';
  if (want === 'home') { ned.g.position.copy(APT.nedPos); nedRy = Math.PI; }
  else if (want.startsWith('class:')) { const R = ROOMS[want.slice(6)] || CR; ned.g.position.set(R.x + 2.5, R.y + 1.25, R.z - R.d / 2 + 8.1); nedRy = Math.PI; }
  else if (want === 'lab') { ned.g.position.copy(SCH.nedLab); nedRy = Math.PI; }
  else if (want === 'rescue') { ned.g.position.copy(story.nedPos); nedRy = 0; }
  else { ned.g.position.set(SCH.x + 7, SCH.y + 1.25, SCH.z + 20.5); nedRy = Math.PI; }
  ned.g.rotation.y = nedRy;
  ned.L.legL.rotation.x = ned.L.legR.rotation.x = sit ? -1.45 : 0;
}
const nedNear = () => nedAt !== 'home' && nedAt !== 'rescue' && P.inside && SHOPS[P.inside.k][3] === 'school' && Math.hypot(P.pos.x - ned.g.position.x, P.pos.z - ned.g.position.z) < 3.4;
function nedWhere() {
  if (nedAt === 'home') return { detail: "He's at the desk in your apartment", pos: ned.g.position, lift: 2.6 };
  if (nedAt === 'rescue') return { detail: 'Outside your building', pos: ned.g.position, lift: 2.6 };
  const inSchool = P.inside && SHOPS[P.inside.k][3] === 'school';
  return { detail: nedAt === 'gym' ? "He's in the school gym" : nedAt === 'lab' ? "He's in the school computer lab" : nedAt === 'rescue' ? 'He needs help!' : `He's in room ${CR.num} at school`, pos: inSchool ? ned.g.position : new V3(SCHOOL_DOOR.x, 0, SCHOOL_DOOR.z), lift: inSchool ? 2.6 : 5, inner: inSchool };
}
const NED_LIFE = [
  "I'm building a 5,000-piece model of the whole city. I'm on block three. Of four hundred.",
  'My mom thinks I am studying right now. I am. Sort of. I am studying YOU.',
  'I joined the robotics club. Our robot can almost open a door.',
  "I've been working on my own superhero name. 'The Guy in the Chair.' Too long? It's perfect.",
  "Yesterday I ate cereal for dinner. Dad says it's 'a phase'. It's a lifestyle."
];
const SUIT_RATES = {
  classic: "Classic. Timeless. Red and blue never go out of style.", black: 'The black suit? Moody. I love it. Very mysterious.',
  iron: 'Gold trim? You look like a very expensive spider.', stealth: 'I literally cannot see you right now. Are you there?',
  scarlet: 'Bold choice. Very... scarlet.', noir: 'Dude. You look like a black-and-white movie.', midnight: 'Midnight! Perfect for night patrols.',
  arctic: 'The Arctic suit! You look like a snow cone. A tough snow cone.'
};
function talkNedMore() {
  const ch = [];
  if (nedAt === 'home') {
    ch.push({ label: 'Couch: play Mega Kart Turbo', fn: () => { if (nedGameCd > runTime) { say('Danny', 'My thumbs need a break. Give me a minute. You almost broke my controller.', [{ label: 'Fair.' }]); return; } say('Danny', "Mega Kart Turbo? You're ON. Loser buys pizza.", [{ label: "Let's go!", fn: () => startHang('kart') }, { label: 'Maybe later.' }]); } });
    ch.push({ label: 'Couch: watch a video together', fn: () => say('Danny', 'Ooh. What are we watching?', VIDEOS.map(v => ({ label: v.title, fn: () => startHang('video', v) })).concat([{ label: 'Never mind.' }])) });
  } else ch.push({ label: 'Wanna play video games?', fn: () => {
    if (nedGameCd > runTime) { say('Danny', 'My thumbs need a break. You almost broke my controller last time.', [{ label: 'Fair.' }]); return; }
    nedGameCd = runTime + 60;
    say('Danny', "Mega Kart Turbo? You're ON. Loser buys pizza.", [
      { label: 'Go all out', fn: () => { const win = Math.random() < 0.55; if (win) { score += 50; sfx('win'); } else sfx('snap');
        say('Danny', win ? 'NOOO! How do you dodge the shells like that?! Oh. Spider-sense. CHEATER.' : 'HA! First place! Spider-sense does not work on banana peels, my friend.', [{ label: win ? 'Pizza is on you.' : 'Rematch later.' }]); } },
      { label: 'Let Danny win', fn: () => { score += 25; say('Danny', "...Did you just let me win? I'm choosing to believe I'm amazing.", [{ label: 'You ARE amazing.' }]); } }
    ]);
  } });
  ch.push({ label: "How's life, man?", fn: () => say('Danny', pickOf(NED_LIFE), [{ label: 'Ha. Classic Danny.' }, { label: 'Something else...', fn: talkNedMore }]) });
  if (suitOn) ch.push({ label: 'Rate my suit.', fn: () => say('Danny', SUIT_RATES[suitId] || 'Ten out of ten. No notes.', [{ label: 'Thanks, Danny.' }]) });
  if (baronStep === 'done') ch.push({ label: 'What do you know about the Baron?', fn: () => say('Danny', pickOf([
    'Nobody knows his real name. Everyone just calls him the Baron. Even his mom, probably.',
    'Word is he owns half the buildings downtown. And the other half are scared of him.',
    'Every crew you take down hurts his business. Keep going and he will have to show his face.'
  ]), [{ label: 'Good to know.' }, { label: 'Something else...', fn: talkNedMore }]) });
  ch.push({ label: 'Got any tips?', fn: function tip() { say('Danny', pickOf(NED_TIPS), [{ label: 'Thanks, Danny.' }, { label: 'Another tip?', fn: tip }]); } });
  ch.push({ label: 'See you later.', fn: () => say('Danny', pickOf(NED_BYE), [{ label: 'Bye.' }]) });
  say('Danny', 'What do you wanna talk about?', ch);
}
function nedSchoolChoices(ch) {
  if (nedAt === 'home') return;
  ch.push({ label: 'What class do we have?', fn: () => say('Danny', todaysClass() === 'pe'
    ? ({ hoops: 'PE! Basketball. Try not to dunk from the ceiling. People will notice.', rope: "PE! Rope climb. Climb like a normal human, okay? Slowly. Ish.", dodge: "PE! Dodgeball. You can't get hit by anything. Get hit by SOMETHING. For realism.", sprint: "PE! Sprint race against Aiyana from track. Do NOT break the sound barrier." })[peAct()]
    : `${subj().name}. ${pickOf(["I heard there's a pop quiz.", 'I did all the reading. Ask me anything.', "Sit next to me, I'll save your seat."])}`, [{ label: 'Cool.' }]) });
  if (todaysClass() !== 'pe' && nedStudyDay !== dayNum && classDay !== dayNum) ch.push({ label: 'Help me study?', fn: () => {
    nedStudyDay = dayNum; studyTip = true;
    say('Danny', "Okay, I made flash cards. I'll whisper the answer if the quiz gets hard. That's not cheating, that's... teamwork.", [{ label: "You're a lifesaver." }]);
  } });
}

/* ---------- PE: basketball shooting in the gym ---------- */
let pe = null;
const peBall = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshLambertMaterial({ color: 0xff7a1a }));
peBall.visible = false; scene.add(peBall);
const PE_SPOTS = [[4.5, 0], [5.5, 2.5], [7, -2.5], [8.5, 3], [10, 0]];
const rimPos = () => new V3(SCH.x + 2.1, SCH.y + 4.4, SCH.z + 15);
function peIntro() {
  if (cut) return;
  if (peAct() !== 'hoops') { peActIntro(peAct()); return; }
  const C = SCH.coach.g.position, Y = SCH.y;
  startShots([
    { dur: 3.4, cap: ['Coach', "Alright, listen up! Today: basketball. Five shots, each one farther out. Make three and you pass!"],
      enter: () => { P.pos.set(C.x - 2, Y + 1.25, C.z + 3); P.vel.set(0, 0, 0); P.face.set(1, 0, -1).normalize(); },
      cam: k => [new V3(SCH.x + 28 - k * 2, Y + 6, SCH.z + 22), new V3(SCH.x + 12, Y + 1.5, SCH.z + 13)] },
    { dur: 2.8, cap: ['Danny', nedAt === 'gym' ? "Dude. You can stick to walls. This should be easy." : 'Psst. You got this!'],
      cam: k => [ned.g.position.clone().add(new V3(1.8, 1, -2.6 + k * 0.3)), ned.g.position.clone().add(new V3(0, 0.6, 0))] },
    { dur: 2.6, cap: ['Coach', 'Eyes on the rim, elbows in. Shoot when the bar hits the green. GO!'],
      enter: () => { sfx('bell'); },
      cam: k => [C.clone().add(new V3(1.6, 0.8, 2.6 - k * 0.3)), C.clone().add(new V3(0, 0.7, 0))] }
  ], () => {
    pe = { i: 0, made: 0, phase: 'aim', t: 0, k: 0 };
    $('peBar').hidden = false; updatePeHud(); peBall.visible = true;
    banner('Space, F or click to shoot');
  });
}
function updatePeHud() { $('peShot').textContent = Math.min(5, pe.i + 1); $('peMade').textContent = pe.made; }
function peSpot() { const [dx, dz] = PE_SPOTS[pe.i], r = rimPos(); return new V3(r.x + dx, SCH.y + R, r.z + dz); }
function peShoot() {
  if (!pe || pe.phase !== 'aim') return;
  const zone = 0.17 - pe.i * 0.022, off = Math.abs(pe.m - 0.5);
  pe.result = off < zone ? 'make' : off < zone * 2.2 ? 'rim' : 'air';
  const r = rimPos(), from = peSpot().add(new V3(0, 1.6, 0));
  const side = new V3(rnd(-1, 1), 0, rnd(-1, 1)).normalize();
  pe.from = from; pe.to = pe.result === 'make' ? r.clone() : pe.result === 'rim' ? r.clone().addScaledVector(side, 0.55).add(new V3(0, 0.1, 0)) : r.clone().add(new V3(rnd(-1.5, 1.5), rnd(-1.2, -0.4), rnd(-2, 2)));
  pe.phase = 'fly'; pe.k = 0; pe.dur = 0.95 + PE_SPOTS[pe.i][0] * 0.04; pe.h = 2.2 + PE_SPOTS[pe.i][0] * 0.22;
  P.atkAnim = 0.3; sfx('whoosh');
}
function updatePE(dt) {
  if (pe.act) { updatePE2(dt); return; }
  const spot = peSpot(), r = rimPos(), d = new V3(r.x - spot.x, 0, r.z - spot.z).normalize();
  P.pos.copy(spot); P.vel.set(0, 0, 0); P.onGround = true; P.face.copy(d); yaw = Math.atan2(-d.x, -d.z); pitch = 0.08;
  if (pe.phase === 'aim') {
    pe.t += dt; pe.m = 0.5 + 0.5 * Math.sin(pe.t * (2.4 + pe.i * 0.4));
    const zone = 0.17 - pe.i * 0.022;
    $('peZone').style.left = (50 - zone * 100) + '%'; $('peZone').style.width = (zone * 200) + '%';
    $('peNeedle').style.left = (pe.m * 100) + '%';
    peBall.position.copy(spot).add(new V3(d.x * 0.5, 1.7, d.z * 0.5));
  } else if (pe.phase === 'fly') {
    pe.k = Math.min(1, pe.k + dt / pe.dur);
    peBall.position.lerpVectors(pe.from, pe.to, pe.k); peBall.position.y += 4 * pe.h * pe.k * (1 - pe.k);
    if (pe.k >= 1) {
      pe.phase = 'after'; pe.t2 = 0; pe.vel = new V3();
      if (pe.result === 'make') { pe.made++; pe.vel.set(0, -4, 0); sfx('trick'); pop(pickOf(['SWISH!', 'Bucket!', 'Nothing but net!'])); }
      else if (pe.result === 'rim') { pe.vel.copy(pe.to).sub(r).setY(0).normalize().multiplyScalar(5).setY(3); sfx('kick'); pop('Off the rim!'); }
      else { pe.vel.set(0, -3, 0); sfx('miss'); pop('Airball!'); }
      updatePeHud();
    }
  } else {
    pe.t2 += dt; pe.vel.y -= 20 * dt; peBall.position.addScaledVector(pe.vel, dt);
    if (peBall.position.y < SCH.y + 0.42) { peBall.position.y = SCH.y + 0.42; pe.vel.y = Math.abs(pe.vel.y) * 0.55; }
    if (pe.t2 > 1.3) {
      pe.i++;
      if (pe.i >= 5) { peOutro(); return; }
      pe.phase = 'aim'; pe.t = rnd(0, 3); updatePeHud();
    }
  }
}
function peOutro() {
  const made = pe.made, C = SCH.coach.g.position, Y = SCH.y;
  pe = null; $('peBar').hidden = true; peBall.visible = false;
  const grade = made >= 5 ? 'A+' : made >= 4 ? 'A' : made >= 3 ? 'B' : 'C', ok = made >= 3, pts = made * 60 + (made >= 5 ? 200 : 0);
  classDay = dayNum; score += pts; if (ok) P.cash += 5;
  startShots([
    { dur: 3, cap: ['Coach', made >= 5 ? 'FIVE FOR FIVE?! Have you considered joining the team?!' : made >= 4 ? 'Great shooting! That is how it is done.' : made >= 3 ? 'You pass. Not bad, not bad.' : 'Hit the showers, and practice your form.'],
      cam: k => [C.clone().add(new V3(1.6, 0.8, 2.6 - k * 0.3)), C.clone().add(new V3(0, 0.7, 0))] },
    { dur: 2.8, cap: ['Danny', made >= 4 ? 'Dude, you were on FIRE. Not literally. ...Right?' : made >= 3 ? 'Solid! Middle of the pack. Very normal. Very not suspicious.' : 'It is okay. Basketball is not everyone’s thing. Not even superhero... I mean, YOU.'],
      cam: k => [ned.g.position.clone().add(new V3(1.8, 1, -2.6 + k * 0.3)), ned.g.position.clone().add(new V3(0, 0.6, 0))] },
    { dur: 2.2, cap: ['', '*BRRRIIIIING!*'], enter: () => sfx('bell'),
      cam: k => [new V3(SCH.x + 28, Y + 6 + k, SCH.z + 22), new V3(SCH.x + 12, Y + 1.5, SCH.z + 13)] }
  ], () => endClass(ok, pts, grade));
}

/* ---------- More PE: a different activity each PE day (rope climb, basketball, dodgeball, sprint race) ---------- */
// the catch: you have superpowers, so the hard part is looking like a normal kid while you win
const PE_ACTS = ['rope', 'hoops', 'dodge', 'sprint'];
const PE_NAMES = { rope: 'Rope climb', hoops: 'Basketball', dodge: 'Dodgeball', sprint: 'Sprint race' };
const peAct = () => PE_ACTS[Math.floor(dayNum / SUBJ_ORDER.length) % PE_ACTS.length];
const PE_GRADE_PTS = { 'A+': 400, A: 300, B: 180, C: 60 };
const peKids = [];
const peBalls = [];
function peKid(x, z, ry, look) {
  const f = makeFigure(look || { body: pickOf(SHIRTS2), legs: pickOf(PANTS2), head: pickOf(SKINS), boots: 0xf2f2f2 });
  f.g.position.set(x, SCH.y + 1.25, z); f.g.rotation.y = ry || 0; scene.add(f.g); peKids.push(f); return f;
}
function dodgeBall(color) {
  let b = peBalls.find(x => !x.visible);
  if (!b) { b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshLambertMaterial({ color: 0xd2232a })); scene.add(b); peBalls.push(b); }
  b.material.color.setHex(color || 0xd2232a); b.visible = true; return b;
}
function peCleanup() {
  for (const f of peKids) scene.remove(f.g); peKids.length = 0;
  for (const b of peBalls) b.visible = false;
  if (SCH.gymKids) for (const k of SCH.gymKids) k.g.visible = true;
  if (SCH.coachHome) SCH.coach.g.position.copy(SCH.coachHome);
  if (SCH.ropeTop) SCH.ropeTop.visible = false;
  $('pe2').hidden = true;
}
function pe2Hud(top, meter, sus, hint) {
  $('pe2').hidden = false; $('pe2Top').innerHTML = top; $('pe2Hint').textContent = hint || '';
  $('pe2Track').hidden = !meter;
  if (meter) {
    $('pe2Fill').style.width = (clamp(meter.v, 0, 1) * 100) + '%';
    $('pe2Fill').style.background = meter.v > meter.red ? '#ff4d4d' : meter.v > meter.lo ? '#39ff88' : '#ffd34d';
    $('pe2Zone').style.left = (meter.lo * 100) + '%'; $('pe2Zone').style.width = ((meter.red - meter.lo) * 100) + '%';
    $('pe2Red').style.left = (meter.red * 100) + '%'; $('pe2Red').style.width = ((1 - meter.red) * 100) + '%';
  }
  $('pe2SusWrap').hidden = sus == null;
  if (sus != null) { $('pe2Sus').style.width = (clamp(sus, 0, 1) * 100) + '%'; $('pe2SusWrap').classList.toggle('hot', sus > 0.7); }
}
// suspicion: classmates notice when you go faster than a human could
function peSus(dt, over) {
  if (!over) { pe.sus = Math.max(0, pe.sus - dt * 0.05); return; }
  const before = pe.sus; pe.sus = Math.min(1.2, pe.sus + dt * 0.45);
  if (before < 0.35 && pe.sus >= 0.35) pop(pickOf(['Whoa, look at that kid...', 'Did you SEE that?!', 'Hold on, how...']));
  if (before < 0.7 && pe.sus >= 0.7) { pop('Phones are coming out!'); sfx('snap'); }
  if (before < 1 && pe.sus >= 1) { pop('EVERYONE is staring!'); shake = 0.2; }
}
function gymCam(local) { return new V3(SCH.x + local[0], SCH.y + local[1], SCH.z + local[2]); }
const PE_INTROS = {
  rope: [
    ['Coach', "Rope climb! Up to the red tape at the top, nice and steady. Sixteen seconds on the clock."],
    ['Danny', "Dude. Climb like a NORMAL person. If you shoot up that rope like a spider, everybody's gonna film it."],
    ['Coach', 'Tap to climb (Space, F or click). Keep the bar in the green. GO!']
  ],
  dodge: [
    ['Coach', "Dodgeball! You're on your own against these four. Get hit three times and you're out."],
    ['Danny', "You have a literal sixth sense for incoming stuff. Try to look surprised, at least once."],
    ['Coach', 'A and D to move, Space, F or click to throw. When the thrower winds up, MOVE!']
  ],
  sprint: [
    ['Coach', "Sprint race! Down to the far wall and back. Aiyana from the track team is running too."],
    ['Danny', "Win, sure. But if you beat the school record by, like, ten seconds, people will ask questions."],
    ['Coach', 'Tap A and D (or the arrow keys) one after the other to run. Stay in the green: fast, but human. GO!']
  ]
};
function peActIntro(act) {
  const C = SCH.coach.g.position, Y = SCH.y, L = PE_INTROS[act];
  const target = act === 'rope' ? gymCam([26, 4, 8]) : act === 'sprint' ? gymCam([16, 1.5, 19]) : gymCam([16, 1.5, 15]);
  startShots([
    { dur: 3.4, cap: L[0], enter: () => { P.pos.set(C.x - 2, Y + R, C.z + 3); P.vel.set(0, 0, 0); P.face.set(1, 0, -1).normalize(); if (act !== 'rope') peSetup(act); },
      cam: k => [gymCam([16 - 10 + k * 2, 7, 24]), target] },
    { dur: 3, cap: L[1], cam: k => [ned.g.position.clone().add(new V3(1.8, 1, -2.6 + k * 0.3)), ned.g.position.clone().add(new V3(0, 0.6, 0))] },
    { dur: 3, cap: L[2], enter: () => sfx('bell'), cam: k => [C.clone().add(new V3(1.6, 0.8, 2.6 - k * 0.3)), C.clone().add(new V3(0, 0.7, 0))] }
  ], () => { if (act === 'rope') peSetup(act); pe.started = true; });
}
function peSetup(act) {
  peCleanup();
  if (SCH.gymKids) for (const k of SCH.gymKids) k.g.visible = false;
  if (!SCH.coachHome) SCH.coachHome = SCH.coach.g.position.clone();
  pe = { act, t: 0, sus: 0, started: false };
  if (act === 'rope') {
    pe.h = 0; pe.v = 0; pe.limit = 16; pe.top = 5.6;
    if (!SCH.ropeTop) { SCH.ropeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 8), new THREE.MeshBasicMaterial({ color: 0xe3262f })); scene.add(SCH.ropeTop); }
    SCH.ropeTop.position.set(SCH.x + 26, SCH.y + 7.6, SCH.z + 8); SCH.ropeTop.visible = true;
  } else if (act === 'dodge') {
    SCH.coach.g.position.set(SCH.x + 16, SCH.y + 1.25, SCH.z + 5); SCH.coach.g.rotation.y = 0;
    pe.z = 14.5; pe.lives = 3; pe.cd = 0; pe.flying = []; pe.next = 2;
    pe.opps = [9, 12.5, 16.5, 20].map(z => ({ f: peKid(SCH.x + 26, SCH.z + z, -Math.PI / 2), z, goal: z, out: false, wind: 0, fall: 0 }));
  } else {
    pe.s = 0; pe.v = 0; pe.last = null;
    pe.runners = [
      { f: peKid(0, 0, 0, FRIENDS.aiyana ? FRIENDS.aiyana.look : null), z: 17.5, s: 0, v: 5.6, name: 'Aiyana' },
      { f: peKid(0, 0, 0), z: 20.5, s: 0, v: 5.1, name: 'Marcus' },
      { f: peKid(0, 0, 0), z: 22, s: 0, v: 4.7, name: 'Jen' }
    ];
    for (const r of pe.runners) { r.v *= rnd(0.97, 1.03); r.f.g.position.set(SCH.x + 4, SCH.y + 1.25, SCH.z + r.z); r.f.g.rotation.y = Math.PI / 2; }
    pe.len = 48;
  }
}
// the player pushes a button during a PE activity
function pePress(code) {
  if (!pe) return;
  if (!pe.act || pe.act === 'hoops') { if (['Space', 'KeyF', 'KeyX', 'Enter', 'Click'].includes(code)) peShoot(); return; }
  if (!pe.started || pe.over) return;
  if (pe.act === 'rope') {
    if (['Space', 'KeyF', 'KeyW', 'ArrowUp', 'Enter', 'Click'].includes(code)) { pe.v = Math.min(1.1, pe.v + 0.14); P.atkAnim = 0.18; }
  } else if (pe.act === 'sprint') {
    const foot = ['KeyA', 'ArrowLeft'].includes(code) ? 'L' : ['KeyD', 'ArrowRight'].includes(code) ? 'R' : code === 'Click' ? (pe.last === 'L' ? 'R' : 'L') : null;
    if (!foot) return;
    if (foot === pe.last) { pe.v = Math.max(0, pe.v - 0.06); pop('Stumble!'); }
    else pe.v = Math.min(1.1, pe.v + 0.13);
    pe.last = foot;
  } else if (pe.act === 'dodge') {
    if (code === 'KeyA' || code === 'ArrowLeft') pe.left = true;
    if (code === 'KeyD' || code === 'ArrowRight') pe.right = true;
    if (['Space', 'KeyF', 'Enter', 'Click'].includes(code) && pe.cd <= 0) peThrow();
  }
}
function peRelease(code) {
  if (!pe || pe.act !== 'dodge') return;
  if (code === 'KeyA' || code === 'ArrowLeft') pe.left = false;
  if (code === 'KeyD' || code === 'ArrowRight') pe.right = false;
}
function peThrow() {
  pe.cd = 0.75; P.atkAnim = 0.3; sfx('whoosh');
  const b = dodgeBall(0xe8e8f0); b.position.set(SCH.x + 7, SCH.y + 1.8, SCH.z + pe.z);
  pe.flying.push({ b, mine: true, x: 7, z: pe.z, z0: pe.z, tz: pe.z, sp: 20 });
}
function updatePE2(dt) {
  const Y = SCH.y;
  if (pe.act === 'rope') {
    const rx = SCH.x + 26, rz = SCH.z + 8;
    P.pos.set(rx, Y + R + 0.3 + pe.h, rz + 0.55); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(0, 0, -1); yaw = 0; pitch = 0.25;
    if (!pe.started || pe.over) return;
    pe.t += dt; pe.v = Math.max(0, pe.v - pe.v * 1.6 * dt);
    pe.h = Math.min(pe.top, pe.h + pe.v * 1.15 * dt);
    peSus(dt, pe.v > 0.75);
    pe2Hud(`Height <b>${(pe.h / pe.top * 100) | 0}%</b> · Time <b>${Math.max(0, pe.limit - pe.t).toFixed(1)}</b>s`, { v: pe.v, lo: 0.4, red: 0.75 }, pe.sus, 'Tap Space, F or click to climb. Green is fast but human; red gets you noticed');
    if (pe.h >= pe.top) { pe.over = true; sfx('trick'); pop('You touched the tape!'); setTimeout(() => peWrap(), 900); }
    else if (pe.t >= pe.limit) { pe.over = true; sfx('miss'); pop("Time's up!"); setTimeout(() => peWrap(), 900); }
    return;
  }
  if (pe.act === 'sprint') {
    const pathX = s => s < 24 ? 4 + s : 28 - (s - 24);
    const place = (s, z, dir, g) => { g.position.set(SCH.x + pathX(Math.min(s, pe.len)), Y + 1.25, SCH.z + z); g.rotation.y = dir; };
    const dirOf = s => s < 24 ? Math.PI / 2 : -Math.PI / 2;
    if (pe.started && !pe.over) {
      pe.t += dt; pe.v = Math.max(0, pe.v - pe.v * 1.4 * dt);
      pe.s += pe.v * 10 * dt;
      peSus(dt, pe.v > 0.82);
      for (const r of pe.runners) {
        const kick = pe.len - r.s < 10 ? 1.06 : 1;
        r.s += r.v * kick * dt * (r.s > 23 && r.s < 25 ? 0.6 : 1);
        if (r.s >= pe.len && !r.time) r.time = pe.t;
      }
      if (pe.s >= pe.len) {
        pe.over = true; pe.time = pe.t; pe.place = 1 + pe.runners.filter(r => r.time && r.time < pe.t).length;
        sfx(pe.place === 1 ? 'trick' : 'kick'); pop(pe.place === 1 ? 'FIRST PLACE!' : `You finished #${pe.place}`);
        setTimeout(() => peWrap(), 1100);
        if (!pe) return;
      }
      const ahead = pe.runners.filter(r => r.s > pe.s).length + 1;
      pe2Hud(`Place <b>#${ahead}</b> · ${pe.s < 24 ? 'To the wall' : 'Back to the line'} · <b>${pe.t.toFixed(1)}</b>s`, { v: pe.v, lo: 0.55, red: 0.82 }, pe.sus, 'Tap A then D, over and over (or ← →). Green: fast but human');
    }
    for (const r of pe.runners) {
      place(r.s, r.z, dirOf(r.s), r.f.g);
      const sw = pe.started && r.s < pe.len ? Math.sin(time * 13 + r.z) * 0.9 : 0;
      r.f.L.legL.rotation.x = sw; r.f.L.legR.rotation.x = -sw; r.f.L.armL.rotation.x = -sw; r.f.L.armR.rotation.x = sw;
    }
    const px = pathX(Math.min(pe.s, pe.len)), dir = pe.s < 24 ? 1 : -1;
    P.pos.set(SCH.x + px, Y + R, SCH.z + 19); P.onGround = true;
    P.vel.set(pe.started && !pe.over ? dir * pe.v * 10 : 0, 0, 0); P.face.set(dir, 0, 0); yaw = Math.atan2(-dir, 0); pitch = 0.2;
    return;
  }
  // dodgeball
  P.pos.set(SCH.x + 6, Y + R, SCH.z + pe.z); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(1, 0, 0); yaw = -Math.PI / 2; pitch = 0.12;
  if (!pe.started || pe.over) return;
  pe.t += dt; pe.cd -= dt;
  const mv = (pe.right ? 1 : 0) - (pe.left ? 1 : 0);
  pe.z = clamp(pe.z + mv * 7 * dt, 7, 22);
  P.vel.set(0, 0, mv * 7);
  const alive = pe.opps.filter(o => !o.out);
  for (const o of pe.opps) {
    if (o.out) { o.fall = Math.min(1, o.fall + dt * 3); o.f.g.rotation.z = o.fall * 1.4; o.f.g.position.y = Y + 1.25 - o.fall * 0.8; continue; }
    if (Math.abs(o.goal - o.z) < 0.2 && Math.random() < dt * 0.8) o.goal = clamp(o.z + rnd(-3, 3), 7, 22);
    o.z += clamp(o.goal - o.z, -3 * dt, 3 * dt);
    o.f.g.position.z = SCH.z + o.z;
    if (o.wind > 0) {
      o.wind -= dt; o.f.L.armR.rotation.x = -2.6; o.warn.visible = true; o.warn.position.set(o.f.g.position.x, Y + 3.2, o.f.g.position.z);
      if (o.wind <= 0) {
        o.f.L.armR.rotation.x = 0.4; o.warn.visible = false; sfx('whoosh');
        const b = dodgeBall(); b.position.set(SCH.x + 25.5, Y + 2, SCH.z + o.z);
        pe.flying.push({ b, mine: false, x: 25.5, z: o.z, z0: o.z, tz: pe.z + (Math.random() < 0.35 ? mv * 1.5 : 0), sp: 15 + Math.min(6, pe.t * 0.15) });
      }
    } else o.f.L.armR.rotation.x *= 0.9;
  }
  pe.next -= dt;
  if (pe.next <= 0 && alive.length) {
    const o = pickOf(alive);
    if (!o.warn) { o.warn = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), new THREE.MeshBasicMaterial({ color: 0xff3030 })); scene.add(o.warn); peKids.push({ g: o.warn }); }
    o.wind = Math.max(0.4, 0.75 - pe.t * 0.01); pe.next = Math.max(0.7, 1.7 - pe.t * 0.03) * rnd(0.8, 1.2);
  }
  for (const f of pe.flying.slice()) {
    const dir = f.mine ? 1 : -1;
    f.x += dir * f.sp * dt;
    const k = f.mine ? (f.x - 7) / 19 : (25.5 - f.x) / 19.5;
    f.z = f.z0 + (f.tz - f.z0) * clamp(k, 0, 1);
    f.b.position.set(SCH.x + f.x, Y + 2 - k * 0.6, SCH.z + f.z);
    if (f.mine && f.x >= 26) {
      const hit = pe.opps.find(o => !o.out && Math.abs(o.z - f.z) < 0.85);
      if (hit) { hit.out = true; if (hit.warn) hit.warn.visible = false; sfx('kick'); pop(pickOf(["You're OUT!", 'Got him!', 'Direct hit!'])); burst(f.b.position.clone(), 6, 3, 0xffffff); }
      f.b.visible = false; pe.flying.splice(pe.flying.indexOf(f), 1);
    } else if (!f.mine && f.x <= 6.4) {
      if (Math.abs(pe.z - f.z) < 0.9) { pe.lives--; sfx('hurt'); shake = 0.3; pop(pe.lives > 0 ? 'OOF! Hit!' : 'You got hit... you are out!'); }
      else if (Math.abs(pe.z - f.z) < 1.6) pop(pickOf(['Close one!', 'Spider-sense!', 'Whoosh!']));
      f.b.visible = false; pe.flying.splice(pe.flying.indexOf(f), 1);
    } else if (f.x < 0 || f.x > 32) { f.b.visible = false; pe.flying.splice(pe.flying.indexOf(f), 1); }
  }
  const outs = pe.opps.filter(o => o.out).length;
  pe2Hud(`Lives <b>${'●'.repeat(Math.max(0, pe.lives))}${'○'.repeat(3 - Math.max(0, pe.lives))}</b> · Out <b>${outs}</b>/4`, null, null, 'A / D to move · Space, F or click to throw · red ◆ = they are about to throw');
  if (outs >= 4 || pe.lives <= 0) { pe.over = true; for (const o of pe.opps) if (o.warn) o.warn.visible = false; setTimeout(() => peWrap(), 1100); }
}
function peWrap() {
  if (!pe) return;
  const p = pe, C = SCH.coach.g.position, Y = SCH.y;
  let grade, coach, nedL;
  const staring = p.sus >= 1, watched = p.sus >= 0.5;
  if (p.act === 'rope') {
    const top = p.h >= p.top;
    grade = !top ? (p.h > p.top * 0.6 ? 'B' : 'C') : staring ? 'B' : p.t < 11 && !watched ? 'A+' : 'A';
    coach = !top ? "Out of time! You'll get it next week. Work on that grip." : staring ? `${p.t.toFixed(1)} SECONDS?! Did you just... RUN up the rope?! I'm calling the track coach. And maybe a doctor.` : 'Nice and steady, right to the top! That is textbook.';
    nedL = staring ? "Dude. DUDE. Three people filmed that. I'm gonna tell them it was a trick of the light." : top ? 'Perfect! Fast, but like, a normal amount of fast. You are a master of being average.' : 'Hey, at least nobody suspects anything. Silver lining!';
  } else if (p.act === 'sprint') {
    grade = p.place === 1 ? (staring ? 'B' : 'A+') : p.place === 2 ? 'A' : p.place === 3 ? 'B' : 'C';
    coach = p.place === 1 && staring ? `${p.time.toFixed(1)} seconds... that is faster than the state record. Faster than CARS. Who ARE you?` : p.place === 1 ? `First place, ${p.time.toFixed(1)} seconds! Aiyana, you've got competition!` : p.place === 2 ? 'Second place! Right on Aiyana\'s heels. Good hustle!' : 'You finished! Keep working on that pace.';
    nedL = staring ? "Aiyana is LOOKING at you. Like, a lot. She's suspicious. Or impressed. Or both. Both is bad!" : p.place === 1 ? "You beat the track star without breaking the sound barrier. That's growth." : 'Nice. Nobody would ever guess you can outrun a subway.';
  } else {
    const outs = p.opps.filter(o => o.out).length, won = outs >= 4;
    grade = won ? (p.lives >= 3 ? 'A+' : 'A') : outs >= 2 ? 'B' : 'C';
    coach = won && p.lives >= 3 ? 'Not a SCRATCH on you! Four against one, and you just... saw everything coming.' : won ? 'One against four, and you WON! Somebody get this kid on a team.' : 'Out! Shake it off, good effort.';
    nedL = won && p.lives >= 3 ? 'You dodged a ball that was BEHIND you. Did anybody else see that? Please say no.' : won ? 'Great game. And getting hit once? Very convincing. Very human.' : "Wait, did you lose on PURPOSE? ...Genius. Total cover.";
  }
  pe = null; peCleanup();
  const ok = grade !== 'C', pts = PE_GRADE_PTS[grade];
  classDay = dayNum; score += pts; if (ok) P.cash += 5;
  P.pos.set(C.x - 2, Y + R, C.z + 3); P.vel.set(0, 0, 0);
  startShots([
    { dur: 3.2, cap: ['Coach', coach], cam: k => [C.clone().add(new V3(1.6, 0.8, 2.6 - k * 0.3)), C.clone().add(new V3(0, 0.7, 0))] },
    { dur: 3, cap: ['Danny', nedL], cam: k => [ned.g.position.clone().add(new V3(1.8, 1, -2.6 + k * 0.3)), ned.g.position.clone().add(new V3(0, 0.6, 0))] },
    { dur: 2.2, cap: ['', '*BRRRIIIIING!*'], enter: () => sfx('bell'), cam: k => [gymCam([6, 7 + k, 24]), gymCam([16, 1.5, 15])] }
  ], () => endClass(ok, pts, grade));
}

/* ---------- Story: Maya Reyes, the school paper, and taking down the Baron ---------- */
// meet → photo → date → ambush → apology → tower → finale → done
let storyStep = 'locked', storyLove = 0, story = { props: [] };
try { storyStep = localStorage.getItem('thwip-story') || 'locked'; storyLove = +localStorage.getItem('thwip-love') || 0; } catch (e) {}
function saveStory() { try { localStorage.setItem('thwip-story', storyStep); localStorage.setItem('thwip-love', String(storyLove)); } catch (e) {} }
function love(n) { if (!n) return; storyLove += n; saveStory(); pop(`Maya ♥ +${n}`); sfx('trick'); }
const hearts = () => `Maya ♥ ${storyLove}`;
const maya = makeFigure({ body: 0x2a9d8f, legs: 0x26324a, head: 0xb98263, arms: 0x2a9d8f, boots: 0xf2f2f2, hair: 0x2a1a12, hairStyle: 'long' });
{
  const cam = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.2), new THREE.MeshLambertMaterial({ color: 0x15151c })); cam.position.set(0, -0.95, 0.12); maya.L.armR.add(cam);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 10).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x333a44 })); lens.position.set(0, -0.95, 0.27); maya.L.armR.add(lens);
  const pony = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.6, 8), new THREE.MeshLambertMaterial({ color: 0x2a1a12 })); pony.position.set(0, 1.0, -0.38); pony.rotation.x = 0.4; maya.g.add(pony);
  maya.g.visible = false; scene.add(maya.g);
}
let mayaAt = null;
function placeMaya(where, pos, ry, sit) {
  mayaAt = where; maya.g.visible = !!where;
  if (!where) return;
  maya.g.position.copy(pos); maya.g.rotation.y = ry || 0;
  maya.L.legL.rotation.x = maya.L.legR.rotation.x = sit ? -1.45 : 0;
  maya.L.armL.rotation.x = maya.L.armR.rotation.x = sit ? -0.9 : 0;
}
const PARK = (() => { const b = parkBlocks.find(p => !p[2]) || parkBlocks[0]; if (!b) return new V3(0, 1.2, 0); const x = b[0] + BLOCK / 2, z = b[1] + BLOCK / 2; return new V3(x, surfaceY(x, 20, z) + R, z); })();
const DATE_DOOR = (() => { const pz = DOORS.filter(d => SHOPS[d.k][0] === 'PIZZA'); const list = pz.length ? pz : RESTAURANT_DOORS; let best = list[0], bd = Infinity; for (const d of list) { const dd = Math.hypot(d.x - APT.spawn.x, d.z - APT.spawn.z); if (dd < bd) { bd = dd; best = d; } } return best; })();
const CROWN = (() => { let best = null; for (const b of buildings) if (!b.apt && b.y0 < 1 && b.maxX - b.minX >= 14 && b.maxZ - b.minZ >= 14 && (!best || b.h > best.h)) best = b; return best; })();
function storySet(step) {
  storyStep = step; saveStory(); storyEnter();
}
function storyClear() {
  for (const m of story.props) scene.remove(m);
  if (story.gang) gtPurge();
  story = { props: [] }; placeMaya(null);
}
function storyEnter() {
  storyClear();
  const s = storyStep;
  if (s === 'mission') { missionEnter(); return; }
  if (s === 'break') return;
  if (s === 'meet') placeMaya('school', new V3(SCH.x + 10, SCH.y + 1.25, SCH.z - 2.2), Math.PI);
  else if (s === 'photo' || s === 'apology' || s === 'finale') placeMaya('city', PARK, s === 'finale' ? Math.PI / 2 : 0);
  else if (s === 'ambush') spawnAmbush();
  else if (s === 'tower') spawnTower();
  else enterAct2(s);
}
function storyReset() {
  if (storyStep === 'locked' && baronStep === 'done') storyStep = 'meet';
  if (storyStep === 'done') storyStep = 'fair';
  storyEnter();
}
function mayaSpot() {
  if (!maya.g.visible || cut || (mayaAt !== 'school' && mayaAt !== 'city')) return null;
  const inSch = !!(P.inside && SHOPS[P.inside.k][3] === 'school');
  if ((mayaAt === 'school') !== inSch || (mayaAt === 'city' && P.inside)) return null;
  if (sneak && sneak.stage !== 'fight') return null;
  if (Math.hypot(P.pos.x - maya.g.position.x, P.pos.z - maya.g.position.z) < 3.2 && Math.abs(P.pos.y - maya.g.position.y) < 3) return { talk: 'maya' };
  return null;
}
function talkMaya() {
  maya.g.rotation.y = Math.atan2(P.pos.x - maya.g.position.x, P.pos.z - maya.g.position.z);
  const s = storyStep;
  if (s === 'meet') {
    const next = () => say('Maya', "Thanks. I write for the school paper. I'm chasing a huge story: the spider hero. Nobody has a good photo of them yet.", [
      { label: 'A photo? That sounds dangerous.', fn: () => { say('Maya', "Dangerous is my middle name. Actually it's Elena. But still. I'm camping out at the park tonight. That's where they swing by.", [{ label: 'Good luck, Maya.' }]); meetDone(); } },
      { label: "I bet you'll get one.", fn: () => { love(1); say('Maya', "Count on it. I'll be at the park tonight. That's where they swing by. See you around, locker neighbor.", [{ label: 'See you around.' }]); meetDone(); } }
    ]);
    say('Maya', "*CRASH* Ugh, my books! ...Oh. Hi. Sorry. I'm new. I'm Maya.", [
      { label: 'Let me help you with those.', fn: () => { love(1); next(); } },
      { label: "Hi! I'm... uh... yeah. Hi.", fn: () => { love(1); say('Maya', "Ha. Smooth. That's okay, I'm a little nervous too. New school and all.", [{ label: '...So, what brings you here?', fn: next }]); } }
    ]);
    return;
  }
  if (s === 'photo') {
    say('Maya', suitOn ? 'Is that... no, wait, get a little closer! Let me get my camera ready!' : "Shh! I'm waiting for the spider. You should go, it might get dangerous out here.", [{ label: suitOn ? 'Okay!' : 'Right. Leaving. Totally leaving.' }]);
    if (suitOn) dlg.onClose = () => { if (!cut) photoScene(); };
    return;
  }
  if (s === 'apology') {
    if (suitOn) { say('Maya', "Oh! Spider! Hi. I'm, uh, waiting for someone. Someone normal. No offense.", [{ label: 'None taken.' }]); banner('Maya wants to see the real you. Lose the suit'); return; }
    say('Maya', 'Hey. You ran out on me at dinner. Again.', [
      { label: "I'm sorry. You deserve better than me disappearing.", fn: () => { love(2); apologyNext(); } },
      { label: 'I went to get help for your dad! ...Kind of.', fn: () => { love(1); apologyNext(); } },
      { label: 'Something came up. It was important.', fn: () => apologyNext() }
    ]);
    return;
  }
  if (s === 'finale') {
    if (suitOn) { say('Maya', 'Spider? I am kind of waiting for someone. Someone without a mask.', [{ label: 'Right. Sorry.' }]); banner('Go as yourself. Lose the suit'); return; }
    finaleScene(); return;
  }
  if (s === 'dance2') {
    if (suitOn) { say('Maya', storyReveal ? 'No masks at homecoming, hero. Go change!' : 'Um, the spider? At homecoming? I am waiting for my date...', [{ label: 'Right. Brb.' }]); return; }
    danceScene(); return;
  }
  if (ACT2.includes(s)) {
    say('Maya', pickOf(["Hey you. Pizza after school? I'll let you pick the toppings.", 'My article won an award! I thanked "a friend" in the speech.', "Danny says you're 'busy tonight'. Busy, huh? Be careful out there."]), [{ label: "Can't wait.", fn: () => love(0) }, { label: 'See you later, Maya.' }]);
  }
}
function meetDone() {
  storySet('photo');
  banner('New quest: Front page photo');
}
// at the park, in the suit: Maya gets her photo
function photoScene() {
  if (cut) return;
  const M = maya.g.position.clone(), d = new V3(Math.sin(maya.g.rotation.y), 0, Math.cos(maya.g.rotation.y)), L = M.clone().addScaledVector(d, 4);
  const side = new V3(d.z, 0, -d.x);
  startShots([
    { dur: 2.8, cap: ['Maya', "Whoa! It's... it's YOU! Hold on, hold on!"],
      enter: () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true; P.face.copy(d).negate(); burst(L, 16, 8, 0x9aa3d6); },
      cam: k => [M.clone().addScaledVector(side, 5 - k).addScaledVector(d, 2).setY(M.y + 1.2), M.clone().addScaledVector(d, 2).setY(M.y + 0.4)] },
    { dur: 2.4, cap: ['You', '(deep voice) Evening, citizen. Nice camera.'],
      cam: k => [L.clone().addScaledVector(d, -2.4 + k * 0.2).setY(L.y + 0.9), L.clone().setY(L.y + 0.7)] },
    { dur: 2.6, cap: ['Maya', 'Can I get a photo? For the school paper? Please?'],
      enter: () => { maya.L.armR.rotation.x = -1.5; maya.L.armL.rotation.x = -1.3; },
      cam: k => [M.clone().addScaledVector(d, 2.4 - k * 0.2).setY(M.y + 0.9), M.clone().setY(M.y + 0.75)] }
  ], () => {
    storySet('date'); placeMaya('city', M, maya.g.rotation.y); maya.L.armR.rotation.x = -1.5; maya.L.armL.rotation.x = -1.3;
    say('Maya', 'Okay! Three, two, one...', [
      { label: 'Strike a heroic pose', fn: () => { love(1); flashCut(); sfx('snap'); say('Maya', 'PERFECT. Front page, baby!', [{ label: '(swing away)' }]); } },
      { label: 'Do a goofy pose', fn: () => { love(2); flashCut(); sfx('snap'); say('Maya', 'HA! Okay, that is... adorable. Wait, can I say that to a superhero?', [{ label: '(swing away, blushing under the mask)' }]); } },
      { label: 'Swing away mysteriously', fn: () => { flashCut(); sfx('snap'); say('Maya', "Hey! Come back! ...Ugh. That's still a really good shot.", [{ label: '(thwip)' }]); } }
    ]);
    dlg.onClose = () => { placeMaya(null); setTimeout(() => { if (storyStep === 'date') { textFrom('maya', "Hey, it's Maya! Danny gave me your number, hope that's okay."); setTimeout(() => textFrom('maya', `I GOT THE PHOTO!!! Pizza at ${SHOPS[DATE_DOOR.k][0]} to celebrate? 🍕`, [{ label: 'YES. I am there.', reply: 'Yay! See you there :)', fn: () => love(1) }, { label: 'Sounds fun!', reply: 'It is a plan!' }]), 1800); } }, 1500); };
  });
}
// pizza with Maya (no suit allowed)
function dateScene() {
  if (cut) return;
  const Y = INT.y, x0 = INT.x - INT.w / 2, z0 = INT.z - INT.d / 2, tx = x0 + 15, tz = z0 + 14;
  for (const f of intSets.restaurant.npcs) if (Math.abs(f.g.position.z - tz) < 0.5 && Math.abs(Math.abs(f.g.position.x - tx) - 2) < 0.5) f.g.visible = false;
  const hs = new V3(tx - 2, Y + 1.25, tz), ms = new V3(tx + 2, Y + 1.25, tz);
  const sit = () => { P.pos.copy(hs); P.vel.set(0, 0, 0); P.sit = true; P.onGround = true; P.face.set(1, 0, 0); yaw = -Math.PI / 2; pitch = 0.2; placeMaya('date', ms, -Math.PI / 2, true); };
  const heroCam = k => [new V3(tx + 3.6, Y + 2.4, tz + 1.2 - k * 0.2), hs.clone().setY(Y + 1.9)];
  const mayaCam = k => [new V3(tx - 3.6, Y + 2.4, tz - 1.2 + k * 0.2), ms.clone().setY(Y + 1.9)];
  sit();
  startShots([
    { dur: 3, cap: ['Maya', 'You actually showed up on time. I am impressed.'], enter: sit,
      cam: k => [new V3(tx - 1, Y + 3.6, tz + 7 - k * 0.5), new V3(tx, Y + 1.6, tz)] },
    { dur: 2.4, cap: ['You', "I'm full of surprises."], cam: heroCam }
  ], () => {
    sit();
    dlg.onClose = () => { if (!cut) dateExit(); };
    say('Maya', 'So. Tell me something about you that nobody knows.', [
      { label: "I'm secretly really good at physics.", fn: () => { love(1); dateQ2("Nerd. I love it. Okay, my turn."); } },
      { label: 'I can backflip off a building. ...Kidding.', fn: () => { love(2); dateQ2("Ha! Liar. ...Wait, you're not serious. Are you? Okay, my turn."); } },
      { label: 'Uh... I like pizza?', fn: () => dateQ2("That's... literally everyone. But okay. My turn.") }
    ]);
  });
  function dateQ2(reply) {
    say('Maya', reply + " My dad's a city building inspector. He refused to sign off on Crown Tower. That's the Baron's building. Now he's getting threats.", [
      { label: "That's awful. Is he okay?", fn: () => { love(1); dateBuzz(); } },
      { label: "The spider will help. I just know it.", fn: () => { love(1); dateBuzz(); } }
    ]);
  }
  function dateBuzz() {
    startShots([
      { dur: 2.2, cap: ['', '*BZZT* *BZZT*'], enter: sit, cam: heroCam },
      { dur: 3, cap: ['Danny (text)', "DUDE. The Baron's goons are chasing a city inspector's car downtown. It's on the scanner!"], enter: () => textFrom('ned', "DUDE. The Baron's goons are chasing a city inspector's car downtown. It's on the scanner!"), cam: heroCam },
      { dur: 2.8, cap: ['Maya', "...My dad just texted. Someone's following him. Oh no. Oh no no no."], enter: () => { maya.L.armR.rotation.x = -2.4; }, cam: mayaCam }
    ], () => {
      sit(); dlg.onClose = dateExit;
      say('Maya', "I have to call the police, I have to—", [
        { label: "Stay here. I'll... get help!", fn: () => love(0) },
        { label: "I'm so sorry. I have to go.", fn: () => love(0) }
      ]);
    });
  }
}
function dateExit() {
  if (story.leaving) return; story.leaving = true;
  fading = true; $('fade').style.opacity = 1;
  setTimeout(() => {
    const d = DATE_DOOR; P.sit = false; P.inside = null; P.pos.set(d.x, R, d.z); P.vel.set(0, 0, 0); yaw = Math.atan2(-d.nx, -d.nz);
    $('fade').style.opacity = 0; fading = false;
    storySet('ambush');
    if (!suitOn) { setSuitOn(true); burst(P.pos, 24, 6, 0xe3262f); sfx('thwip'); }
    gear.shooters = true; saveGear();
    banner("Suited up in the alley. Save Maya's dad!");
  }, 500);
}
// the Baron's goons corner Maya's dad
function spawnAmbush() {
  const cand = [];
  for (let i = 2; i < N - 1; i++) for (let j = 2; j < N - 1; j++) {
    const x = -HALF + i * PITCH, z = -HALF + j * PITCH, dd = Math.hypot(x - DATE_DOOR.x, z - DATE_DOOR.z);
    if (dd > 90 && dd < 180) cand.push(new V3(x, 0, z));
  }
  const S = cand.length ? pickOf(cand) : new V3(0, 0, 0);
  const c = { pos: S, b: null, thugs: [], done: false, storyKind: 'ambush' };
  const dad = makeFigure({ body: 0x6b6b74, legs: 0x2a2e36, head: 0xb98263, boots: 0x111111, hair: 0x6b6b6b, hairStyle: 'short' });
  const gl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.06), new THREE.MeshBasicMaterial({ color: 0x111111 })); gl.position.set(0, 1.12, 0.31); dad.g.add(gl);
  dad.g.position.set(S.x, R, S.z - 2); dad.L.armL.rotation.x = dad.L.armR.rotation.x = Math.PI - 0.3; scene.add(dad.g);
  const car = sedan(S.x - 4, S.z - 4.6, 0);
  for (let k = 0; k < 5; k++) {
    const a = 0.4 + (Math.PI - 0.8) * k / 4;
    const t = makeThug(new V3(S.x + Math.cos(a) * 5, R, S.z - 2 + Math.sin(a) * 5), c, null, k === 1 || k === 3);
    goonDress(t, k === 2);
    t.yaw = Math.atan2(S.x - t.pos.x, S.z - 2 - t.pos.z); t.g.rotation.y = t.yaw;
  }
  story = { props: [dad.g, car], S, c, dad, started: false };
}
function ambushIntro() {
  const { S, c, dad } = story, D = dad.g.position, L = new V3(S.x, R, S.z + 9), goon = c.thugs[2];
  story.started = true;
  const land = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true; const d = new V3(S.x - L.x, 0, S.z - L.z).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.copy(d); };
  startShots([
    { dur: 3, cap: ['Goon', 'Sign the papers, inspector. The Baron is losing his patience.'],
      cam: k => [new V3(D.x + 3, 2, D.z + 4.5 - k * 0.4), new V3(D.x, 1.7, D.z)] },
    { dur: 2.8, cap: ['Mr. Reyes', 'Never! That tower is not safe. People could get hurt!'],
      cam: k => [new V3(D.x - 1.4, 2.2, D.z + 2.4), new V3(D.x, 2, D.z)] },
    { dur: 2.6, cap: ['You', "Pretty sure the inspector said no."],
      enter: () => { land(); shake = 0.6; burst(L, 22, 10, 0x9aa3d6); sfx('kick'); for (const t of c.thugs) { t.yaw = Math.atan2(L.x - t.pos.x, L.z - t.pos.z); t.g.rotation.y = t.yaw; } },
      cam: k => { const d = new V3(goon.pos.x - L.x, 0, goon.pos.z - L.z).normalize(); return [L.clone().addScaledVector(d, 2.6 - k * 0.3).setY(2.2), L.clone().setY(2.1)]; } }
  ], () => { land(); for (const t of c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); } banner("Protect Maya's dad!"); });
}
function ambushOutro() {
  const { dad } = story, D = dad.g.position, stand = new V3(D.x + 1.8, R, D.z + 2);
  dad.L.armL.rotation.x = dad.L.armR.rotation.x = 0;
  startShots([
    { dur: 3.4, cap: ['Mr. Reyes', "Thank you! Those were the Baron's men. He runs everything from Crown Tower, the tallest building in the city."],
      enter: () => { P.web = null; P.wall = null; P.pos.copy(stand); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(D.x - stand.x, 0, D.z - stand.z).normalize(); dad.g.rotation.y = Math.atan2(stand.x - D.x, stand.z - D.z); },
      cam: k => [new V3(D.x - 2.5, 2.2, D.z + 4 - k * 0.3), new V3((D.x + stand.x) / 2, 1.8, (D.z + stand.z) / 2)] },
    { dur: 2.6, cap: ['You', 'Crown Tower. Got it. Get somewhere safe, sir.'],
      cam: k => { const d = new V3(D.x - stand.x, 0, D.z - stand.z).normalize(); return [stand.clone().addScaledVector(d, 2.4).setY(2.2), stand.clone().setY(2.1)]; } },
    { dur: 3, cap: ['Mr. Reyes', 'My daughter is going to lose her mind. She is your biggest fan.'],
      cam: k => [new V3(D.x - 1.2, 2.2, D.z + 2.6), new V3(D.x, 2, D.z)] },
    { dur: 2, cap: ['You', '...Is she now.'],
      cam: k => { const d = new V3(D.x - stand.x, 0, D.z - stand.z).normalize(); return [stand.clone().addScaledVector(d, 2.2 - k * 0.3).setY(2.2), stand.clone().setY(2.1)]; } }
  ], () => {
    score += 600; P.cash += 30;
    const props = story.props; story.props = []; setTimeout(() => { for (const m of props) scene.remove(m); }, 6000);
    storySet('apology');
    textFrom('maya', "Dad's safe!! The spider saved him! ...Where did YOU go??", [{ label: "I'm so sorry. Can I explain in person?", reply: "Fine. I'll be at the park.", fn: () => love(1) }, { label: 'Long story...', reply: 'It always is with you. Park. Tomorrow. You owe me.' }]);
  });
}
function apologyNext() {
  say('Maya', "...Okay. Apology accepted. Look, my dad told me everything. I'm publishing a story on the Baron tonight. Crown Tower, the threats, all of it.", [
    { label: "That's really dangerous, Maya.", fn: () => say('Maya', "That's exactly why it matters. Someone has to say it out loud.", [{ label: 'Just... be careful.' }]) },
    { label: "You're really brave.", fn: () => { love(1); say('Maya', 'Or really dumb. We will find out! Wish me luck.', [{ label: 'Good luck.' }]); } }
  ]);
  dlg.onClose = () => {
    placeMaya(null); storySet('tower');
    setTimeout(() => { sfx('scanner'); textFrom('ned', "Maya's story is LIVE. Everyone is reading it... and she's not answering her phone. Dude. I think the Baron has her."); setTimeout(() => textFrom('ned', 'Crown Tower. It has to be. GO!', [{ label: "I'm on it.", reply: 'Be careful, man.' }]), 1500); }, 2500);
  };
}
// final showdown on the roof of Crown Tower
function spawnTower() {
  const b = CROWN; if (!b) return;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, y = b.h, c = { pos: new V3(cx, y, cz), b, thugs: [], done: false, storyKind: 'tower' };
  const boss = makeThug(new V3(cx, y + R, cz - 2), c, b, false);
  boss.boss = true; boss.hp = boss.maxHp = 32; boss.slamT = 4;
  const inner = new THREE.Group(); while (boss.g.children.length) inner.add(boss.g.children[0]);
  boss.g.add(inner); inner.scale.setScalar(1.55); inner.position.y = 0.7;
  for (const o of inner.children) if (o.isMesh && Math.abs(o.position.y - 1.32) < 0.01) o.visible = false;
  boss.body.color.setHex(0x5a1020); boss.legs.color.setHex(0x2a0a12); boss.L.armR.children[0].material.color.setHex(0x5a1020);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 18), imat(0x111114)); brim.position.y = 1.36; inner.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.45, 18), imat(0x111114)); crown.position.y = 1.6; inner.add(crown);
  const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), imat(0xffcc33)); cane.position.set(0, -0.95, 0.15); boss.L.armR.add(cane);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), imat(0xffcc33)); knob.position.set(0, -0.1, 0.15); boss.L.armR.add(knob);
  for (let k = 0; k < 4; k++) {
    const t = makeThug(new V3(cx + (k % 2 ? 5 : -5), y + R, cz + (k < 2 ? 3 : -4)), c, b, k === 3);
    goonDress(t, false);
  }
  // Maya, tied up near the edge, and a big gold crown on the roof
  placeMaya('tower', new V3(clamp(cx - 6, b.minX + 2, b.maxX - 2), y + R, cz + 2), Math.PI / 2);
  maya.L.armL.rotation.x = maya.L.armR.rotation.x = 0.3;
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 6, 18), imat(0xc9b48a)); rope.rotation.x = Math.PI / 2; rope.position.y = 0.3; maya.g.add(rope);
  const crownSign = new THREE.Group();
  for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 4), imat(0xffcc33, true)); p.position.set(-4 + i * 2, 4.4, 0); crownSign.add(p); }
  const band = new THREE.Mesh(new THREE.BoxGeometry(10, 1.6, 0.6), imat(0xffcc33, true)); band.position.y = 2.6; crownSign.add(band);
  crownSign.scale.setScalar(0.55); crownSign.position.set(cx, y, b.maxZ - 1); scene.add(crownSign);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.visible = false; scene.add(ring);
  const deco = crownDecor(b);
  for (let f = 0; f < GT_FLOORS.length; f++) gtLock(f, true);
  story = { props: [crownSign, ring, ...deco.props], rope, c, boss, b, cx, cz, y, ring, started: false, gang: { door: deco.door, net: deco.net, beams: deco.beams, f: 0, spawned: -1, cleared: false, c: null } };
}
function towerIntro() {
  const { boss, b, cx, cz, y, c } = story, Bp = boss.g.position, M = maya.g.position;
  const L = new V3(cx + 4, y + R, clamp(cz + 7, b.minZ + 2, b.maxZ - 2));
  story.started = true;
  const land = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true; const d = new V3(Bp.x - L.x, 0, Bp.z - L.z).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.copy(d); };
  const head = () => new V3(Bp.x, Bp.y + 2.6, Bp.z);
  startShots([
    { dur: 3.4, cap: ['', "Crown Tower. The top of the Baron's empire."],
      cam: k => { const a = 0.8 + k * 0.6; return [new V3(cx + Math.sin(a) * 45, y + 22 - k * 8, cz + Math.cos(a) * 45), new V3(cx, y + 2, cz)]; } },
    { dur: 3.4, cap: ['The Baron', 'Your little reporter friend wrote some very rude things about me.'],
      enter: () => { boss.yaw = Math.atan2(M.x - Bp.x, M.z - Bp.z); boss.g.rotation.y = boss.yaw; },
      cam: k => [new V3(Bp.x + 2.6, y + 2.2, Bp.z + 5 - k * 0.5), head()] },
    { dur: 2.6, cap: ['Maya', 'Every single word was TRUE!'],
      cam: k => [M.clone().add(new V3(2.4 - k * 0.2, 0.8, 0.8)), M.clone().add(new V3(0, 0.75, 0))] },
    { dur: 2.6, cap: ['You', 'Let her go, Baron.'],
      enter: () => { land(); shake = 0.7; burst(L, 26, 10, 0x9aa3d6); sfx('kick'); for (const t of c.thugs) { t.yaw = Math.atan2(L.x - t.pos.x, L.z - t.pos.z); t.g.rotation.y = t.yaw; } },
      cam: k => { const d = new V3(Bp.x - L.x, 0, Bp.z - L.z).normalize(); return [L.clone().addScaledVector(d, 2.6 - k * 0.3).setY(L.y + 1), L.clone().setY(L.y + 0.9)]; } },
    { dur: 3.2, cap: ['The Baron', 'Come and take her, bug. This time, I am not running.'],
      tick: k => { boss.L.armR.rotation.x = k < 0.5 ? -2.4 * k / 0.5 : 0; if (k > 0.55 && !story.slam0) { story.slam0 = true; shake = 0.9; sfx('kick'); burst(new V3(Bp.x, y + 0.4, Bp.z + 1), 18, 7, 0xffcc33); } },
      cam: k => [new V3(Bp.x - 1.5, y + 1.4, Bp.z + 4.2 - k * 0.4), head()] }
  ], () => {
    land(); for (const t of c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); }
    story.fight = true; $('bossName').textContent = 'THE BARON'; $('bossBar').hidden = false;
    banner('BOSS FIGHT: THE BARON. Jump when he raises his cane!');
  });
}
function bossSummon(n) {
  const { c, b, cx, cz, y } = story;
  for (let k = 0; k < n; k++) {
    const t = makeThug(new V3(clamp(cx + rnd(-6, 6), b.minX + 2, b.maxX - 2), y + R, clamp(cz + rnd(-6, 6), b.minZ + 2, b.maxZ - 2)), c, b, k === 1);
    if (story.minion) dressGoon(t, story.minion, false); else goonDress(t, false); t.state = 'chase'; burst(t.pos, 12, 6, 0x9aa3d6);
  }
  banner('The Baron calls for backup!'); sfx('scanner');
}
function updateStory(dt) {
  const s = storyStep;
  if (s === 'photo' && suitOn && mayaAt === 'city' && !cut && !P.inside && !dlg.open && Math.hypot(P.pos.x - PARK.x, P.pos.z - PARK.z) < 20 && P.pos.y < PARK.y + 12) photoScene();
  if (s === 'ambush' && story.c && !story.started && !cut && !P.inside && Math.hypot(P.pos.x - story.S.x, P.pos.z - story.S.z) < 45 && P.pos.y < 120) ambushIntro();
  if (s === 'tower' && story.c && story.climbed && !story.started && !cut && !P.inside && Math.hypot(P.pos.x - story.cx, P.pos.z - story.cz) < 60) towerIntro();
  updateAct2(dt);
  if (story.fight && story.boss && !cut) {
    const list = story.bosses || [story.boss];
    let hp = 0, max = 0; for (const b of list) { hp += Math.max(0, b.down ? 0 : b.hp); max += b.maxHp; }
    $('bossFill').style.width = Math.max(0, hp / max * 100) + '%';
    for (const b of list) {
      if (b.down) continue;
      const d = Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z), atk = b.atk || story.atk || [];
      b.vel.x *= 0.6; b.vel.z *= 0.6;
      if (!b.sum1 && b.hp <= b.maxHp * 0.66) { b.sum1 = true; bossSummon(list.length > 1 ? 1 : 2); }
      if (!b.sum2 && b.hp <= b.maxHp * 0.33) { b.sum2 = true; bossSummon(list.length > 1 ? 1 : 3); }
      if (b.slamW > 0) {
        b.slamW -= dt; b.L.armR.rotation.x = -2.9; b.body.emissive.setHex(0x664400);
        if (b.slamW <= 0) {
          shake = 1; sfx('kick'); burst(new V3(b.pos.x, b.pos.y - 0.8, b.pos.z), 30, 12, 0xffcc33);
          story.ring.visible = true; story.ring.position.set(b.pos.x, b.pos.y - 1, b.pos.z); story.ringT = 0;
          if (P.onGround && d < 9 && Math.abs(P.pos.y - b.pos.y) < 2.5) hurtPlayer(22, b.pos);
          b.slamT = rnd(4.5, 6.5) * (list.length > 1 ? 1.4 : 1);
        }
      } else if ((b.slamT -= dt) <= 0 && d < 14 && b.stun <= 0 && b.webbed <= 0) { b.slamW = 0.9; pop('!! JUMP !!'); sfx('trick'); }
      if (atk.includes('bolt') && !(b.slamW > 0)) {
        if (b.boltW > 0) {
          b.boltW -= dt; b.L.armL.rotation.x = -1.6; b.body.emissive.setHex(0x113366);
          if (b.boltW <= 0) {
            sfx('shot');
            for (const sp of [-0.25, 0, 0.25]) {
              const m = new THREE.Mesh(bulletGeo, bulletMat), o = b.pos.clone(); o.y += 1.2; m.position.copy(o); scene.add(m);
              const aim = P.pos.clone().sub(o).normalize().applyAxisAngle(new V3(0, 1, 0), sp);
              bullets.push({ m, v: aim.multiplyScalar(30), life: 2 });
            }
            b.boltT = rnd(3, 4.5) * (list.length > 1 ? 1.5 : 1);
          }
        } else if ((b.boltT -= dt) <= 0 && d < 30 && b.stun <= 0) { b.boltW = 0.6; pop('Bolts incoming!'); }
      }
    }
    if (story.ring.visible) { story.ringT += dt; const r = 1 + story.ringT * 22; story.ring.scale.set(r, r, 1); story.ring.material.opacity = Math.max(0, 0.8 - story.ringT * 2); if (story.ringT > 0.4) story.ring.visible = false; }
  }
}
function storyKO(t, c) {
  if (c.storyKind === 'site') {
    if (!c.done && c.thugs.every(x => x.down)) { c.done = true; spawnPolice(c); const st = story.site, step = storyStep; setTimeout(() => { if (state === 'play' && storyStep === step && st && st.onClear) st.onClear(); }, 900); }
    return;
  }
  if (c.storyKind === 'ambush') {
    if (!c.done && c.thugs.every(x => x.down)) { c.done = true; spawnPolice(c); setTimeout(() => { if (state === 'play' && storyStep === 'ambush') ambushOutro(); }, 900); }
    return;
  }
  if (t.boss && !c.done && (!story.bosses || story.bosses.every(x => x.down))) {
    c.done = true; $('bossBar').hidden = true;
    for (const x of c.thugs) if (!x.down) knockOut(x);
    const step = storyStep; bossDown(step); setTimeout(() => { if (state === 'play' && storyStep === step) (storyStep === 'final' ? finalOutro : story.onBossDown || towerOutro)(); }, 1200);
  }
}
function towerOutro() {
  const { boss, y } = story, Bp = boss.g.position.clone(), M = maya.g.position.clone();
  const stand = M.clone().add(new V3(2, 0, 0.5));
  startShots([
    { dur: 3.4, cap: ['The Baron', 'You think this is over? I answer to someone far worse than me, bug...'],
      cam: k => [new V3(Bp.x + 2.4, y + 1.6, Bp.z + 3.6 - k * 0.3), new V3(Bp.x, y + 1, Bp.z)] },
    { dur: 3, cap: ['Maya', 'You came. You actually came.'],
      enter: () => { P.web = null; P.wall = null; P.pos.copy(stand); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(M.x - stand.x, 0, M.z - stand.z).normalize(); story.rope.visible = false; maya.g.rotation.y = Math.atan2(stand.x - M.x, stand.z - M.z); maya.L.armL.rotation.x = maya.L.armR.rotation.x = 0; },
      cam: k => [M.clone().add(new V3(-1.6, 0.8, 2.6 - k * 0.3)), new V3((M.x + stand.x) / 2, M.y + 0.6, (M.z + stand.z) / 2)] },
    { dur: 2.6, cap: ['You', 'Friendly neighborhood hero. It is kind of my whole thing.'],
      cam: k => [stand.clone().add(new V3(-2.2, 0.9, -0.6 + k * 0.2)), stand.clone().setY(stand.y + 0.7)] },
    { dur: 3.2, cap: ['Maya', '...You know, you remind me of someone I know.'],
      cam: k => [M.clone().add(new V3(1.2, 0.85, 2.2 - k * 0.2)), M.clone().setY(M.y + 0.75)] },
    { dur: 2.4, cap: ['You', 'Must be someone pretty great.'],
      cam: k => [stand.clone().add(new V3(-2.2, 0.9, -0.6)), stand.clone().setY(stand.y + 0.7)] },
    { dur: 3.8, cap: ['', 'A helicopter swoops in... the Baron escapes into the night. This is not over.'], enter: () => bossEscape(story.boss),
      cam: k => [new V3(stand.x, y + 3 + k * k * 90, stand.z + 6 + k * 60), new V3(stand.x, y, stand.z)] }
  ], () => {
    score += 3000; P.cash += 100; sfx('win');
    storySet('finale');
    banner("BARON DEFEATED! +3000");
    setTimeout(() => { if (storyStep === 'finale') textFrom('maya', "Hey. I'm okay. Thank you for... everything today. Meet me at the park? Just us.", [{ label: "I'll be there.", reply: '❤️', fn: () => love(1) }, { label: 'On my way!', reply: 'See you soon :)' }]); }, 3000);
  });
}
// the park at sunset: tell her, or don't
function finaleScene() {
  const M = maya.g.position.clone(), d = new V3(Math.sin(maya.g.rotation.y), 0, Math.cos(maya.g.rotation.y)), Pp = M.clone().addScaledVector(d, 2.2);
  const side = new V3(d.z, 0, -d.x);
  const place = () => { P.pos.copy(Pp); P.vel.set(0, 0, 0); P.onGround = true; P.face.copy(d).negate(); };
  dayT = 0.72;
  startShots([
    { dur: 3.2, cap: ['Maya', 'Hey. Thanks for coming. The sunset is kind of perfect tonight.'], enter: place,
      cam: k => [M.clone().addScaledVector(side, 6 - k).addScaledVector(d, 1.1).setY(M.y + 1), M.clone().addScaledVector(d, 1.1).setY(M.y + 0.6)] },
    { dur: 2.2, cap: ['You', 'Wouldn’t miss it.'], cam: k => [Pp.clone().addScaledVector(d, -2.2).setY(Pp.y + 0.9), Pp.clone().setY(Pp.y + 0.7)] },
    { dur: 3.6, cap: ['Maya', 'I keep thinking about the spider. The way they talk. The bad jokes. They always say "friendly neighborhood"... and so do you.'],
      cam: k => [M.clone().addScaledVector(d, 2.2 - k * 0.2).setY(M.y + 0.9), M.clone().setY(M.y + 0.75)] }
  ], () => {
    story.reveal = false;
    dlg.onClose = () => finaleEnd(story.reveal);
    say('Maya', 'So... is there anything you want to tell me?', [
      { label: 'Tell her the truth', fn: () => { story.reveal = true; } },
      { label: 'Keep your secret (for now)', fn: () => { story.reveal = false; } }
    ]);
  });
}
function finaleEnd(reveal) {
  const M = maya.g.position.clone(), d = new V3(Math.sin(maya.g.rotation.y), 0, Math.cos(maya.g.rotation.y)), Pp = M.clone().addScaledVector(d, 2.2);
  const close = storyLove >= 6, two = k => [M.clone().addScaledVector(new V3(d.z, 0, -d.x), 5).addScaledVector(d, 1.1).setY(M.y + 0.9 + k * 0.3), M.clone().addScaledVector(d, 1.1).setY(M.y + 0.6)];
  const shots = reveal ? [
    { dur: 2.8, cap: ['You', "Maya... it's me. I'm the spider."], cam: k => [Pp.clone().addScaledVector(d, -2.2).setY(Pp.y + 0.9), Pp.clone().setY(Pp.y + 0.7)] },
    { dur: 3.4, cap: ['Maya', 'I KNEW IT! I knew it! The goofy pose gave it away. And the terrible deep voice.'], enter: () => { maya.L.armR.rotation.x = maya.L.armL.rotation.x = -2.6; }, cam: two },
    { dur: 3.4, cap: ['Maya', close ? "Your secret's safe with me. And so are you. Partner." : "I won't tell anyone. Just... no more disappearing without telling me, okay?"], enter: () => { maya.L.armR.rotation.x = maya.L.armL.rotation.x = 0; }, cam: two }
  ] : [
    { dur: 2.8, cap: ['You', 'Me? Ha. I can barely climb stairs.'], cam: k => [Pp.clone().addScaledVector(d, -2.2).setY(Pp.y + 0.9), Pp.clone().setY(Pp.y + 0.7)] },
    { dur: 3.4, cap: ['Maya', close ? "...Sure you can't. Well, whoever you are, I like you. A lot." : "...Okay. Keep your secrets. For now."], cam: two }
  ];
  shots.push({ dur: 4, cap: ['', close ? 'Maya takes your hand as the sun goes down. THE END... for now.' : 'The sun sets over the city. THE END... for now.'],
    cam: k => [new V3(M.x + 8 + k * 20, M.y + 2 + k * 30, M.z + 12 + k * 25), M.clone().addScaledVector(d, 1.1)] });
  startShots(shots, () => {
    score += 2000; sfx('win');
    storyReveal = reveal; try { localStorage.setItem('thwip-reveal', reveal ? '1' : '0'); } catch (e) {}
    storySet('fair'); banner('CHAPTER 2: LIVE WIRE');
    setTimeout(() => textFrom('ned', 'Dude! Science fair is TOMORROW and we have no project. Meet me in the computer lab at school. Emergency.', [{ label: 'On my way!', reply: 'Hurry. I am panicking. Productively.' }]), 3500);
  });
}

/* ---------- Phone: texting Danny, Maya and Mom (P to open) ---------- */
const CONTACTS = {
  ned: { name: 'Danny', color: '#e0a23a', initial: 'D' },
  maya: { name: 'Maya', color: '#2a9d8f', initial: 'M' },
  mom: { name: 'Mom', color: '#c95a8a', initial: '♥' },
  may: { name: 'Aunt Rose', color: '#8a6fd1', initial: 'A' }
};
let phoneFriendT = 260, phoneOpen = false, phoneView = 'home', phoneThread = null, momT = 200, texting = {};
let threads = { ned: [{ from: 'ned', text: "Dude, text me if you need anything. Guy in the chair, 24/7." }], mom: [{ from: 'mom', text: 'Love you, kiddo! Text me if you will be home late.' }] };
const pending = {}, unread = {};
try { const sv = JSON.parse(localStorage.getItem('thwip-phone') || 'null'); if (sv && sv.threads) { threads = sv.threads; Object.assign(unread, sv.unread || {}); } } catch (e) {}
function savePhone() { try { localStorage.setItem('thwip-phone', JSON.stringify({ threads, unread })); } catch (e) {} }
const phoneMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.55), new THREE.MeshLambertMaterial({ color: 0x15151c }));
phoneMesh.position.set(0, -0.98, 0.12); phoneMesh.visible = false; hero.L.armR.add(phoneMesh);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// someone texts you; replies (optional) show up as buttons in the thread
function textFrom(who, text, replies) {
  (threads[who] = threads[who] || []).push({ from: who, text });
  if (threads[who].length > 60) threads[who].splice(0, threads[who].length - 60);
  if (replies) pending[who] = replies;
  if (!(phoneOpen && phoneView === 'thread' && phoneThread === who)) {
    unread[who] = (unread[who] || 0) + 1;
    toast(`${CONTACTS[who].name}: ${text}`);
  }
  savePhone(); sfx('buzz'); renderPhone(); phoneBadge();
}
function sendText(who, text, reply) {
  (threads[who] = threads[who] || []).push({ from: 'me', text });
  delete pending[who]; savePhone(); renderPhone();
  if (!reply) return;
  texting[who] = true; renderPhone();
  setTimeout(() => {
    texting[who] = false;
    const r = typeof reply === 'function' ? reply() : reply;
    if (r) textFrom(who, r.text || r, r.replies); else renderPhone();
  }, 1200 + Math.random() * 1200);
}
let toastT = null;
function toast(text) {
  const el = $('toast'); $('toastText').textContent = text.length > 80 ? text.slice(0, 78) + '…' : text;
  el.hidden = false; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => { el.classList.remove('on'); setTimeout(() => { el.hidden = true; }, 300); }, 4200);
}
function phoneBadge() {
  const n = Object.values(unread).reduce((a, b) => a + b, 0), b = $('phoneBadge');
  b.textContent = n; b.hidden = !n;
}
const mayaKnown = () => { if (storyStep === 'locked' || storyStep === 'meet') return false; if ((storyStep === 'mission' || storyStep === 'break') && ((mq.next === 'meet' && !mq.done.crew) || (mq.pace && mq.pace.pending === 'meet'))) return false; return true; };
// what you can text each person, based on where you are in the game
function sendOptions(who) {
  const o = [];
  if (who === 'ned') {
    o.push({ label: "Where's the nearest crime?", reply: () => { const c = crimesOn() ? crimeLine() : null; return c ? `Scanner says there's ${c}. Go get 'em.` : crimesOn() ? 'Scanner is quiet. You did it, man!' : 'Crime? You? You can barely open a pickle jar. Wait... can you?'; } });
    o.push({ label: 'What class do we have tomorrow?', reply: () => `${SUBJECTS[SUBJ_ORDER[(dayNum + 1) % SUBJ_ORDER.length]].name}. ${todaysClass() === 'pe' ? 'Today was PE, my arms still hurt.' : 'Save me a seat!'}` });
    if (originStep === 'done' && nedQuest === 'none') o.push({ label: 'You hungry?', reply: () => { nedQuest = 'active'; banner('New quest: get food to go for Danny'); return 'STARVING. Grab me something to go from any restaurant? I will pay you back!'; } });
    if (['date', 'apology', 'finale'].includes(storyStep)) o.push({ label: 'Any advice about Maya?', reply: () => storyStep === 'date' ? 'Okay. Be yourself. But like, a slightly cooler version. And do NOT talk about spiders.' : storyStep === 'apology' ? 'Dude, you left her at dinner. Say sorry. Like, a REAL sorry.' : 'Just tell her how you feel, man. Worst case, I hide you in my closet forever.' });
    o.push({ label: 'Got any tips?', reply: () => pickOf(NED_TIPS) });
    o.push({ label: 'Bored. Entertain me.', reply: () => pickOf(NED_LIFE) });
  } else if (who === 'maya') {
    const first = storyLove >= 0 && (texting.mayaDay !== dayNum);
    const warm = () => { if (texting.mayaDay !== dayNum) { texting.mayaDay = dayNum; love(1); } };
    o.push({ label: 'Hey :)', reply: () => { warm(); return storyStep === 'done' ? 'Hey you :) Miss you already. Is that weird? That is weird. Ignore me.' : storyLove >= 6 ? 'Hey!! I was literally just thinking about texting you.' : 'Hey! What is up?'; } });
    if (storyStep === 'apology' || storyStep === 'tower') o.push({ label: 'How is the article going?', reply: () => storyStep === 'apology' ? 'Almost done! Dad gave me EVERYTHING on the Baron. This is going to be huge.' : '...' });
    if (storyStep === 'date') o.push({ label: 'Still on for pizza?', reply: () => `Obviously! ${SHOPS[DATE_DOOR.k][0]}. Do not be late. And no weird disappearing.` });
    if (storyStep === 'done') o.push({ label: 'Pizza this weekend?', reply: () => { warm(); return "It's a date. Extra cheese. You're paying, hero. 🍕"; } });
    o.push({ label: 'Good night!', reply: () => { warm(); return pickOf(['Night! Do not stay up swinging. I mean, sleeping. Sleep well!', 'Good night :) 🌙']); } });
    void first;
  } else if (FRIENDS[who]) {
    const fr = FRIENDS[who];
    o.push({ label: "Hey! What's up?", reply: () => pickOf(fr.chat) });
    o.push({ label: 'Wanna hang out after school?', reply: () => pickOf(['yes!! meet at school?', 'for sure', 'only if we get pizza']) });
    o.push({ label: fr.hobby[0], reply: () => fr.hobby[1] });
  } else {
    o.push({ label: "I'm fine, Mom.", reply: () => pickOf(['Okay! Love you. Eat a vegetable.', 'Good. Wear a jacket, it is cold out.', 'That is all I need to hear. Love you!']) });
    o.push({ label: "I'll be home late.", reply: () => pickOf(['Again?? Be safe. And TEXT me!', 'Okay, sweetie. There is leftover pasta in the fridge.', 'Late? Are you studying with Danny again?']) });
    o.push({ label: 'Love you too.', reply: () => '❤️❤️❤️' });
  }
  return o;
}
function renderPhone() {
  if (!phoneOpen) return;
  const scr = $('phoneScreen');
  $('phoneTime').textContent = clockText();
  if (phoneView === 'home') {
    const n = Object.values(unread).reduce((a, b) => a + b, 0);
    scr.innerHTML = `<div class="apps">
      <button class="app" data-app="msgs" type="button"><i style="background:#2fd36a">✉</i>Messages${n ? `<b>${n}</b>` : ''}</button>
      <button class="app" data-app="map" type="button"><i style="background:#2a6ac9">⌖</i>Map</button>
      <button class="app" data-app="quests" type="button"><i style="background:#e3262f">★</i>Quests</button>
      <button class="app" data-app="notes" type="button"><i style="background:#c9a05a">✎</i>Notes</button>
      <button class="app" data-app="shorts" type="button"><i style="background:#ff2a55">▶</i>Shorts</button>
      <button class="app" data-app="settings" type="button"><i style="background:#6b6f7a">⚙</i>Settings</button>
    </div><p class="phint">P or Esc to put the phone away</p>`;
  } else if (phoneView === 'list') {
    const ids = Object.keys(CONTACTS).filter(id => (id !== 'maya' || mayaKnown() || (threads.maya && threads.maya.length)) && (id !== 'may' || mayS.met || mayS.momGone) && (id !== 'mom' || !mayS.momGone) && (!FRIENDS[id] || fst(id).number));
    scr.innerHTML = `<div class="ptop"><button class="pback" type="button">‹ Home</button><b>Messages</b></div>` + ids.map(id => {
      const c = CONTACTS[id], th = threads[id] || [], last = th[th.length - 1];
      return `<button class="contact" data-id="${id}" type="button"><i style="background:${c.color}">${c.initial}</i><span><b>${c.name}</b><small>${last ? esc((last.from === 'me' ? 'You: ' : '') + last.text) : 'No messages yet'}</small></span>${unread[id] ? `<em>${unread[id]}</em>` : ''}</button>`;
    }).join('');
  } else if (phoneView === 'settings' || phoneView === 'confirm') {
    scr.innerHTML = `<div class="ptop"><button class="pback" type="button">‹ Home</button><b>Settings</b></div><div class="pset">` + (phoneView === 'confirm'
      ? `<p><b>Restart the whole game?</b></p><p>This erases your story, friends, texts, notes, homework and quests, and starts over from the very beginning. Your sound, graphics and suit settings are kept.</p>
         <button class="pdanger" data-set="wipe" type="button">Yes, restart everything</button><button class="psafe" data-set="cancel" type="button">No, keep my progress</button>`
      : `<p>Story: <b>${storyStep === 'locked' ? (baronStep === 'done' ? 'Act 1' : originStep === 'done' ? 'Rookie' : 'Origin') : storyStep}</b> · Day ${dayNum + 1}</p>
         <button class="pdanger" data-set="ask" type="button">Restart game (erase progress)</button>`) + '</div>';
  } else if (phoneView === 'shorts') {
    scr.innerHTML = shortsHtml();
  } else if (phoneView === 'notes') {
    const ks = Object.keys(SUBJECT_NAMES).filter(k => (notebook[k] || []).length);
    const hwL = homework.map(h => `<li><b>${SUBJECT_NAMES[h.k]} homework: ${esc(h.title)}</b><small>${h.done ? `Done (${h.right}/${h.qs.length + 1}) · turn it in next class` : 'Not done yet · your desk at home or the library'}</small></li>`).join('');
    scr.innerHTML = `<div class="ptop"><button class="pback" type="button">‹ Home</button><b>Notes</b></div><ul class="pq">${hwL}` +
      (ks.length ? ks.map(k => `<li><b>${SUBJECT_NAMES[k]} (${notebook[k].length})</b>${notebook[k].map(n => `<small>✎ <b>${esc(n.k)}</b>: ${esc(n.s)}</small>`).join('')}</li>`).join('') : '<li>No notes yet. Take notes in class!</li>') + '</ul>';
  } else if (phoneView === 'quests') {
    const list = questList();
    scr.innerHTML = `<div class="ptop"><button class="pback" type="button">‹ Home</button><b>Quests</b></div><ul class="pq">` +
      (list.length ? list.map((q, i) => `${q.side && !(list[i - 1] && list[i - 1].side) ? '<li class="qhead">Side quests</li>' : ''}<li><b>${q.side ? '' : '★ '}${esc(q.title)}</b><small>${esc(q.detail)}</small></li>`).join('') : '<li>No quests right now.</li>') + '</ul>';
  } else {
    const who = phoneThread, c = CONTACTS[who], th = threads[who] || [];
    unread[who] = 0; phoneBadge(); savePhone();
    const opts = pending[who] || sendOptions(who);
    const aiOn = sampleFn && !aiOff;
    scr.innerHTML = `<div class="ptop"><button class="pback" type="button">‹ Back</button><b>${c.name}</b><span class="aichip ${aiOn ? 'on' : ''}" title="${aiOn ? 'Replies are written by Claude' : 'Built-in replies (Claude is not available here)'}">${aiOn ? '● AI' : '○ offline'}</span></div>
      <div class="thread" id="thread">${th.map(m => `<p class="msg ${m.from === 'me' ? 'me' : ''}">${esc(m.text)}</p>`).join('')}${texting[who] ? '<p class="msg typing">• • •</p>' : ''}</div>
      <div class="replies">${texting[who] ? '' : opts.map((r, i) => `<button class="reply" data-i="${i}" type="button">${i + 1}. ${esc(r.label)}</button>`).join('')}</div>
      <form class="pform" id="pform"><input id="pinput" type="text" maxlength="200" autocomplete="off" placeholder="Text ${c.name}..." aria-label="Message ${c.name}"${texting[who] ? ' disabled' : ''}><button type="submit"${texting[who] ? ' disabled' : ''}>Send</button></form>`;
    scr._opts = opts;
    const inp = $('pinput'), keep = renderPhone.draft || '';
    if (inp && inp.addEventListener) { inp.value = keep; inp.addEventListener('input', () => { renderPhone.draft = inp.value; }); if (!texting[who]) inp.focus && inp.focus(); }
    const fm = $('pform'); if (fm && fm.addEventListener) fm.addEventListener('submit', e => { e.preventDefault(); const v = inp.value; renderPhone.draft = ''; sendTyped(v); });
    const t = $('thread'); t.scrollTop = t.scrollHeight;
  }
}
function clockText() { const m = Math.floor(((dayT * 24) % 24) * 60), h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'); return `${(h + 11) % 12 + 1}:${mm} ${h < 12 ? 'AM' : 'PM'}`; }
function phoneReply(i) {
  const opts = $('phoneScreen')._opts; if (!opts || !opts[i] || texting[phoneThread]) return;
  const r = opts[i]; if (r.fn) r.fn();
  sendText(phoneThread, r.label, r.reply);
}
// erase saved progress (keeps sound, graphics, view and suit settings) and reload
function wipeProgress() {
  const keep = ['thwip-muted', 'thwip-gfx', 'thwip-view', 'thwip3d-best'];
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('thwip') && !keep.includes(k)) localStorage.removeItem(k); } } catch (e) {}
  $('phoneScreen').innerHTML = '<div class="pset"><p><b>Restarting...</b></p></div>';
  setTimeout(() => { try { location.reload(); } catch (e) {} }, 400);
}
function openPhone() {
  if (state !== 'play' || dlg.open || mapOpen || cut || pe) return;
  phoneOpen = true; for (const k in keys) keys[k] = false;
  phoneView = Object.values(unread).some(n => n) ? 'list' : 'home';
  $('phone').hidden = false; phoneMesh.visible = true; sfx('stick');
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  renderPhone();
}
function closePhone() { phoneOpen = false; $('phone').hidden = true; phoneMesh.visible = false; if (state === 'play') lock(); }
function phoneKey(e) {
  if (phoneView === 'shorts') { if (e.code === 'ArrowDown' || e.code === 'KeyS') { shortGo(1); return; } if (e.code === 'ArrowUp' || e.code === 'KeyW') { shortGo(-1); return; } if (e.code === 'KeyL') { const s = shortsList()[shortI]; shortLiked[s.ch] = !shortLiked[s.ch]; renderPhone(); return; } }
  if (e.code === 'KeyP' || e.code === 'Escape') { if (phoneView === 'thread' && e.code === 'Escape') { phoneView = 'list'; renderPhone(); } else closePhone(); return; }
  if (e.code === 'Backspace') { phoneView = phoneView === 'thread' ? 'list' : 'home'; renderPhone(); return; }
  if (phoneView === 'thread' && /^Digit[1-9]$/.test(e.code)) phoneReply(+e.code.slice(5) - 1);
}
$('labShelf').addEventListener('click', e => { const b = e.target.closest('.labbtn'); if (b) { labAct(b.dataset.r); if (lab && lab.pot && b.dataset.r === 'reset') { lab.pot.stir = 0; lab.pot.zone = 0; lab.pot.wrongWay = 0; lab.pot.pour = null; } } });
$('nbPick').addEventListener('click', e => { const b = e.target.closest('.nbopt'); if (b) pickNote(+b.dataset.i); });
$('phoneScreen').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('pback')) { phoneView = phoneView === 'thread' ? 'list' : 'home'; renderPhone(); }
  else if (b.dataset.app === 'msgs') { phoneView = 'list'; renderPhone(); }
  else if (b.dataset.app === 'quests') { phoneView = 'quests'; renderPhone(); }
  else if (b.dataset.app === 'notes') { phoneView = 'notes'; renderPhone(); }
  else if (b.dataset.app === 'settings') { phoneView = 'settings'; renderPhone(); }
  else if (b.dataset.set === 'ask') { phoneView = 'confirm'; renderPhone(); }
  else if (b.dataset.set === 'cancel') { phoneView = 'settings'; renderPhone(); }
  else if (b.dataset.set === 'wipe') wipeProgress();
  else if (b.dataset.app === 'shorts') { phoneView = 'shorts'; shortT = 0; renderPhone(); }
  else if (b.dataset.s === 'like') { const s = shortsList()[shortI]; shortLiked[s.ch] = !shortLiked[s.ch]; sfx('trick'); renderPhone(); }
  else if (b.dataset.s === 'prev') shortGo(-1);
  else if (b.dataset.s === 'next') shortGo(1);
  else if (b.dataset.app === 'map') { closePhone(); openMap(); }
  else if (b.dataset.id) { phoneThread = b.dataset.id; phoneView = 'thread'; renderPhone(); }
  else if (b.dataset.i != null) phoneReply(+b.dataset.i);
});
$('phoneScreen').addEventListener('wheel', e => { if (phoneView !== 'shorts') return; e.preventDefault(); if (Math.abs(e.deltaY) > 20 && !phoneScreen_wheelLock) { phoneScreen_wheelLock = true; shortGo(e.deltaY > 0 ? 1 : -1); setTimeout(() => { phoneScreen_wheelLock = false; }, 450); } }, { passive: false });
let phoneScreen_wheelLock = false;
$('phoneBtn').addEventListener('click', () => { phoneOpen ? closePhone() : openPhone(); $('phoneBtn').blur(); });
$('toast').addEventListener('click', () => { if (!phoneOpen) openPhone(); });
phoneBadge();
// Mom checks in now and then; Danny pings you about crimes sometimes
function updatePhone(dt) {
  if (cut || state !== 'play') return;
  phoneFriendT = (phoneFriendT || 260) - dt;
  if (phoneFriendT <= 0) { phoneFriendT = rnd(240, 400); const ids = Object.keys(FRIENDS).filter(id => fst(id).number); if (ids.length) { const id = pickOf(ids); textFrom(id, pickOf(FRIENDS[id].texts)); } }
  momT -= dt;
  if (momT <= 0 && !mayS.momGone) {
    momT = rnd(220, 340);
    const late = dayT > 0.8 || dayT < 0.2;
    const momLines = ['Did you eat breakfast? Real breakfast. Not a granola bar.', 'Do not forget your homework!', 'Saw that spider person on the news again. Stay away from all that, okay?',
      'On my break. A patient asked if I had kids. I showed him 47 photos of you. He fell asleep. Rude.', "Reminder: Sundays are ours. Star waffles. Don't make plans. 🧇", 'I found your baby shoes in the closet. They are SO small. I am fine. I am not crying in the supply closet.',
      'Mr. Abernathy says hi. He wants to know if you think the Mets will ever win again. I told him not to get his hopes up.', 'Your dad would have turned 45 today. Get home safe tonight, okay? I want to hug you extra long. ♥',
      'I left a plate in the fridge. It has a sticky note on it. The sticky note says EAT ME. Please obey the sticky note.'];
    if (mq.done.momnight) momLines.push('Thank you for being home more. I notice. I really, really notice.', 'Movie night Friday? I already bought the popcorn. The good kind.');
    textFrom('mom', late ? pickOf(['It is late! Where are you?', 'Are you coming home soon? Text me back!', "I can't sleep until you're home. You know that. 🌙"]) : pickOf(momLines), [
      { label: late ? 'On my way home!' : 'Yes Mom.', reply: () => pickOf(['Good. Love you!', 'Okay! Be safe.', '👍']) },
      { label: "Don't worry about me!", reply: () => pickOf(['I am your mother. Worrying is my job.', 'Easier said than done, kiddo.']) }
    ]);
  }
}

/* ---------- Real classes: a lecture where you take notes, then a different activity each day ---------- */
const LESSONS = {
  physics: [
    { title: 'Forces & Motion', lines: [
      ['A push or a pull on an object is called a force.', 'force', 'color', 'weight'],
      ['Objects keep doing what they are doing unless a force acts on them. That is inertia.', 'inertia', 'gravity', 'friction'],
      ['Force equals mass times acceleration.', 'acceleration', 'temperature', 'volume'],
      ['Friction is the force that slows things down when surfaces rub together.', 'Friction', 'Magnetism', 'Inertia'],
      ['For every action there is an equal and opposite reaction.', 'reaction', 'attraction', 'solution']] },
    { title: 'Energy', lines: [
      ['Energy of motion is called kinetic energy.', 'kinetic', 'potential', 'thermal'],
      ['Energy stored by being up high is called potential energy.', 'potential', 'kinetic', 'electric'],
      ['Energy is never created or destroyed, only changed. That is conservation of energy.', 'conservation', 'creation', 'erosion'],
      ['A swinging pendulum turns potential energy into kinetic energy at the bottom.', 'pendulum', 'piston', 'prism'],
      ['Power is how fast energy is used, and we measure it in watts.', 'watts', 'meters', 'grams']] },
    { title: 'Waves & Light', lines: [
      ['Light is the fastest thing in the universe.', 'Light', 'Sound', 'Wind'],
      ['The distance between two wave peaks is called the wavelength.', 'wavelength', 'amplitude', 'frequency'],
      ['How many waves pass a point each second is the frequency.', 'frequency', 'wavelength', 'density'],
      ['Sound needs air or water to travel, so it cannot travel through a vacuum.', 'vacuum', 'ocean', 'forest'],
      ['A prism splits white light into a rainbow of colors.', 'prism', 'magnet', 'lever']] }
  ],
  history: [
    { title: 'Founding the City', lines: [
      ['Our city began as a small trading port on the harbor.', 'harbor', 'desert', 'mountain'],
      ['Ships brought goods and people from all over the world, so the city grew through trade.', 'trade', 'farming', 'mining'],
      ['Waves of immigrants made the city one of the most diverse places on Earth.', 'immigrants', 'astronauts', 'robots'],
      ['The great suspension bridge opened in 1883 and connected two boroughs.', '1883', '1983', '1683'],
      ['Neighborhoods grew around shared languages, food and community.', 'community', 'volcanoes', 'glaciers']] },
    { title: 'The Age of Skyscrapers', lines: [
      ['Steel frames let builders stack floors higher than ever before.', 'Steel', 'Paper', 'Glass'],
      ['The safety elevator made tall buildings practical.', 'elevator', 'escalator', 'bicycle'],
      ['In the 1930s, towers raced to become the tallest in the world.', 'tallest', 'widest', 'oldest'],
      ['Thousands of workers built the skyline, walking on beams high above the street.', 'workers', 'robots', 'horses'],
      ['Building codes were written to keep people safe.', 'codes', 'songs', 'menus']] },
    { title: 'Voices of Change', lines: [
      ['Newspapers gave ordinary people a way to expose corruption.', 'Newspapers', 'Billboards', 'Postcards'],
      ['Workers formed unions to fight for fair pay and safer jobs.', 'unions', 'orchestras', 'bands'],
      ['Citizens voted to elect leaders and change unfair laws.', 'voted', 'sang', 'danced'],
      ['Peaceful protest has changed laws many times in history.', 'protest', 'silence', 'luck'],
      ['History is shaped by everyday people who decide to act.', 'everyday', 'famous', 'fictional']] }
  ],
  chemistry: [
    { title: 'Atoms', lines: [
      ['Everything around us is made of tiny particles called atoms.', 'atoms', 'cells', 'pixels'],
      ['Protons and neutrons sit in the center of the atom, called the nucleus.', 'nucleus', 'shell', 'crust'],
      ['Electrons zip around the nucleus and have a negative charge.', 'negative', 'positive', 'neutral'],
      ['An element is made of only one kind of atom, like gold or oxygen.', 'element', 'mixture', 'compound'],
      ['The periodic table organizes every known element.', 'periodic', 'dinner', 'coffee']] },
    { title: 'Chemical Reactions', lines: [
      ['In a chemical reaction, atoms rearrange to make new substances.', 'rearrange', 'disappear', 'multiply'],
      ['Baking soda and vinegar react to make carbon dioxide gas.', 'carbon dioxide', 'oxygen', 'helium'],
      ['A catalyst speeds up a reaction without getting used up.', 'catalyst', 'solvent', 'crystal'],
      ['Rust forms when iron reacts with oxygen and water.', 'Rust', 'Salt', 'Sugar'],
      ['Reactions that give off heat are called exothermic.', 'exothermic', 'endothermic', 'magnetic']] },
    { title: 'Acids & Bases', lines: [
      ['The pH scale measures how acidic or basic something is.', 'pH', 'IQ', 'GPS'],
      ['Lemon juice is an acid, so its pH is below 7.', 'below', 'above', 'exactly'],
      ['Soap is a base, with a pH above 7.', 'base', 'acid', 'metal'],
      ['When an acid and a base mix, they neutralize each other.', 'neutralize', 'explode', 'freeze'],
      ['Always wear goggles in the lab to protect your eyes.', 'goggles', 'sunglasses', 'earmuffs']] }
  ],
  english: [
    { title: "The Hero's Journey", lines: [
      ["Many stories follow the hero's journey: leave home, face trials, return changed.", 'journey', 'recipe', 'invoice'],
      ["The call to adventure is the moment the hero's ordinary life is interrupted.", 'adventure', 'dinner', 'silence'],
      ['A mentor guides the hero with advice or a gift.', 'mentor', 'villain', 'rival'],
      ["The hero's main opponent is called the antagonist.", 'antagonist', 'protagonist', 'narrator'],
      ['By the end the hero has changed. That change is the character arc.', 'arc', 'plot hole', 'footnote']] },
    { title: 'Poetry', lines: [
      ['Words that end with the same sound rhyme.', 'rhyme', 'rhythm', 'rest'],
      ['A metaphor compares two things without using like or as.', 'metaphor', 'simile', 'pronoun'],
      ['A simile compares two things using like or as.', 'simile', 'metaphor', 'haiku'],
      ['A haiku has three lines of five, seven and five syllables.', 'haiku', 'sonnet', 'limerick'],
      ["Imagery uses words to paint a picture in the reader's mind.", 'Imagery', 'Grammar', 'Spelling']] },
    { title: 'Writing a Story', lines: [
      ['Every story needs a conflict, a problem the character must face.', 'conflict', 'font', 'cover'],
      ['The setting is where and when a story takes place.', 'setting', 'ending', 'author'],
      ['The climax is the most intense moment of the story.', 'climax', 'prologue', 'index'],
      ['Foreshadowing gives hints about what will happen later.', 'Foreshadowing', 'Shadowboxing', 'Highlighting'],
      ["A theme is the story's big message, like courage or friendship.", 'theme', 'title', 'typo']] }
  ]
};
const DISCUSS = {
  physics: ['If you jumped off a building, how could a rope or line stop you without hurting you?', [
    ['A stretchy line spreads the stopping force over more time', 3, 'Excellent! More stopping time means less force. Very Newtonian.'],
    ['It just has to be really, really strong', 1, 'Strong helps, but the real trick is time. Good start.'],
    ["Don't jump off buildings?", 2, '...Honestly, that is the best answer I have heard all year.']]],
  history: ['Why do you think newspapers mattered so much to this city?', [
    ['They let people find out the truth and hold the powerful accountable', 3, 'Beautifully put. A free press keeps a city honest.'],
    ['Because there was no internet yet', 1, 'True! But WHY did people want to read them? Think bigger.'],
    ['For the comics section', 2, 'Ha! The comics did sell a lot of papers, actually.']]],
  chemistry: ['Why do we wear goggles even when we are "just mixing water"?', [
    ['Because you never know what might splash, and eyes cannot be replaced', 3, 'Exactly. Safety is a habit, not a mood.'],
    ['Because they look cool', 2, 'They DO look cool. That is also correct.'],
    ['We don\'t need them for water', 0, 'That is how accidents start. Goggles. Always.']]],
  english: ['Who is the mentor in your favorite story, and why?', [
    ['My best friend. He helps me with everything, even when it is scary.', 3, 'What a lovely answer. Mentors are not always older or wiser. Sometimes they are just loyal.'],
    ['The wise old wizard, obviously', 2, 'A classic! The wizard mentor goes back thousands of years.'],
    ['I don\'t really read', 0, 'Then this class is your call to adventure. Accept it.']]]
};
const GROUP = {
  physics: 'We have to build a tiny catapult and predict where the ball lands.', history: 'We have to make a poster about the bridge of 1883.',
  chemistry: 'We have to figure out which mystery liquid is an acid.', english: 'We have to write a short story with a hero, a mentor and a twist.'
};
let lecture = null, classVisits = {}, notebook = {};
try { classVisits = JSON.parse(localStorage.getItem('thwip-visits') || '{}'); notebook = JSON.parse(localStorage.getItem('thwip-notes') || '{}'); } catch (e) {}
function saveNotes() { try { localStorage.setItem('thwip-notes', JSON.stringify(notebook)); localStorage.setItem('thwip-visits', JSON.stringify(classVisits)); } catch (e) {} }
const noteCount = k => (notebook[k] || []).length;
function startLecture(late) {
  const k = todaysClass(), list = LESSONS[k], visit = classVisits[k] || 0, lesson = list[visit % list.length];
  classVisits[k] = visit + 1; saveNotes();
  drawBoardFor(CR, `${SUBJECT_NAMES[k]}: ${lesson.title}`, lesson.lines.slice(0, 3).map(l => '• ' + l[1]));
  lecture = { late, k, lesson, i: -1, got: [], t: 0, visit, act: (ACTS[k] || ['discussion'])[visit % (ACTS[k] || [1]).length] };
  P.sit = true; for (const kk in keys) keys[kk] = false;
  $('notebook').hidden = false; $('nbTitle').textContent = `${SUBJECT_NAMES[k]} · ${lesson.title}`; $('nbLines').innerHTML = '';
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  banner('Take notes! Write down the highlighted word');
  nextLecLine();
}
function nextLecLine() {
  const L = lecture; L.i++; L.t = 0; L.done = false;
  if (L.i >= L.lesson.lines.length) { endLecture(); return; }
  const [sent, key, d1, d2] = L.lesson.lines[L.i];
  L.opts = [key, d1, d2].sort(() => Math.random() - 0.5);
  $('nbSay').innerHTML = `<b>${esc(CR.tname)}:</b> "${esc(sent).replace(new RegExp('\\b' + key + '\\b'), `<u class="keyw">${esc(key)}</u>`)}"`;
  $('nbPick').innerHTML = `<form id="nbForm" class="nbform"><input id="nbInput" type="text" maxlength="40" autocomplete="off" spellcheck="false" placeholder="Write the highlighted word..." aria-label="Write the highlighted word in your notebook"><button type="submit">Write ✎</button></form>`;
  const inp = $('nbInput'); if (inp && inp.focus) inp.focus();
  const fm = $('nbForm'); if (fm && fm.addEventListener) fm.addEventListener('submit', e => { e.preventDefault(); writeNote(inp.value); });
}
// how close is what you wrote? one slip is fine for longer words
function typoOk(a, b) {
  a = a.trim().toLowerCase(); b = b.toLowerCase(); if (a === b) return true; if (b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length] <= 1;
}
function writeNote(text) {
  const L = lecture; if (!L || L.done || !text || !text.trim()) return;
  const key = L.lesson.lines[L.i][1];
  if (typoOk(text, key)) { pickNote(L.opts.indexOf(key)); }
  else { const wrong = L.opts.findIndex(o => o !== key); L.opts[wrong] = text.trim(); pickNote(wrong); }
}
function pickNote(i) {
  const L = lecture; if (!L || L.done || !L.opts || !L.opts[i]) return;
  L.done = true; L.doneT = L.t;
  const [sent, key] = L.lesson.lines[L.i], ok = L.opts[i] === key;
  const li = document.createElement('li'); li.className = ok ? 'ok' : 'bad';
  li.textContent = ok ? `✎ ${key}: ${sent}` : `✗ ...scribbled "${L.opts[i]}" (it was "${key}")`;
  $('nbLines').appendChild(li); $('nbPick').innerHTML = '';
  if (ok) {
    L.got.push(L.i); sfx('trick');
    const arr = notebook[L.k] = notebook[L.k] || [];
    if (!arr.some(n => n.k === key)) { arr.push({ t: L.lesson.title, k: key, s: sent }); saveNotes(); }
  } else sfx('miss');
}
function updateLecture(dt) {
  const L = lecture; L.t += dt;
  const X = CR.x, Y = CR.y, z0 = CR.z - CR.d / 2, th = CR.teacher.g.position;
  CR.teacher.g.rotation.y = L.i % 2 ? Math.PI : 0;
  CR.teacher.L.armR.rotation.x = L.i % 2 ? -2.2 + Math.sin(time * 9) * 0.15 : -1.2 + Math.sin(time * 4) * 0.4;
  const shot = L.i % 3, seat = seatPos();
  if (shot === 0) { camera.position.set(X + 3.4, Y + 2.4, z0 + 7.5); camera.lookAt(th.x, Y + 2.2, th.z); }
  else if (shot === 1) { camera.position.set(X - 2, Y + 2.7, z0 + 9); camera.lookAt(X - 2, Y + 3.1, z0); }
  else { camera.position.set(seat.x + 1.2, Y + 2.9, seat.z + 1.6); camera.lookAt(seat.x - 0.4, Y + 1.1, seat.z - 1.6); }
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  const limit = 13;
  $('nbFill').style.width = L.done ? '0%' : Math.max(0, 100 - L.t / limit * 100) + '%';
  if (!L.done && L.t > limit) {
    L.done = true; L.doneT = L.t;
    const li = document.createElement('li'); li.className = 'bad'; li.textContent = `... (missed it: "${L.lesson.lines[L.i][1]}")`; $('nbLines').appendChild(li); $('nbPick').innerHTML = '';
  }
  if (L.done && L.t > L.doneT + 1.1) nextLecLine();
}
function endLecture() {
  const L = lecture; lecture = null;
  $('notebook').hidden = true; setCaption(null);
  const notes = L.got.length, finish = actPts => classFinish(L, notes, actPts);
  let ended = false; const once = f => (...a) => { if (!ended) { ended = true; f(...a); } };
  if (L.k === 'chemistry') {
    const rec = LAB_RECIPES[['atoms', 'reactions', 'acids'][Math.max(0, LESSONS.chemistry.indexOf(L.lesson))]] || LAB_RECIPES.reactions;
    say(CR.tname, `Lab time! Goggles on. Today: ${rec.title.toLowerCase()}. Follow the lab sheet exactly.`, [{ label: 'Goggles on!', fn: () => openLab(rec, sc => finish(sc + (notes >= 3 ? 1 : 0)), () => finish(0)) }]);
    return;
  }
  if (L.act === 'match') { actMatch(L, pts => finish(pts)); return; }
  if (L.act === 'order') { actOrder(L.k, L.visit || 0, pts => finish(pts)); return; }
  if (L.act === 'launch') { actLaunch(pts => finish(pts)); return; }
  if (L.act === 'write') { actWrite(L.k, pts => finish(pts)); return; }
  if (L.act === 'notes-quiz') {
    const qs = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 2);
    let right = 0;
    const ask = n => {
      if (n >= qs.length) { finish(right * 2); return; }
      const idx = qs[n], [sent, key, d1, d2] = L.lesson.lines[idx], noted = L.got.includes(idx);
      const blank = sent.replace(key, '_____'), opts = [key, d1, d2].sort(() => Math.random() - 0.5);
      say(CR.tname, `Quiz ${n + 1} of 2. Fill in the blank: "${blank}"${noted ? '  (Your notes have this one!)' : ''}`, opts.map(o => ({ label: o + (noted && o === key ? ' ✎' : ''), fn: () => { if (o === key) { right++; sfx('trick'); } else sfx('miss'); ask(n + 1); } })));
    };
    dlg.onClose = once(() => { if (!cut && !dlg.open) finish(right * 2); });
    ask(0);
  } else if (L.act === 'discussion') {
    const [q, ans] = DISCUSS[L.k];
    say(CR.tname, `Class discussion! ${q}`, ans.map(([a, pts, reply]) => ({ label: a, fn: () => say(CR.tname, reply, [{ label: 'Okay!', fn: once(() => finish(pts + (notes >= 3 ? 1 : 0))) }]) })));
    dlg.onClose = once(() => finish(1));
  } else {
    const partner = nedAt.startsWith('class') ? 'Danny' : 'Classmate';
    say(partner, `Group work! ${GROUP[L.k]} How do we split it?`, [
      { label: 'You research, I write it up.', fn: () => say(partner, notes >= 3 ? 'Deal! And your notes are SO good. Did you write all that?' : 'Deal. Uh, did you take notes? ...Nope? Okay, we will wing it.', [{ label: 'Let\'s go.', fn: once(() => finish(notes >= 3 ? 3 : 1)) }]) },
      { label: "Let's do every part together.", fn: () => say(partner, 'Teamwork! I love it. Okay, you read your notes out loud and I type.', [{ label: 'Perfect.', fn: once(() => finish(2 + (notes >= 4 ? 1 : 0))) }]) },
      { label: "I'll take the hard part.", fn: () => say(partner, notes >= 4 ? 'Hero move. And you actually nailed it!' : 'Bold! ...It is a little wrong, but bold.', [{ label: 'Ha.', fn: once(() => finish(notes >= 4 ? 4 : 1)) }]) }
    ]);
    dlg.onClose = once(() => finish(1));
  }
}
function classFinish(L, notes, actPts) {
  const total = notes + actPts - (L.late ? 1 : 0);
  const grade = total >= 8 ? 'A+' : total >= 6 ? 'A' : total >= 4 ? 'B' : total >= 2 ? 'C' : 'D', ok = total >= 4;
  const pts = 40 + notes * 30 + actPts * 20;
  classDay = dayNum; score += pts; if (ok) P.cash += 5;
  assignHomework(L);
  const X = CR.x, Y = CR.y, z0 = CR.z - CR.d / 2, teacher = CR.teacher, tHead = () => teacher.g.position.clone().setY(Y + 2.3);
  teacher.g.rotation.y = 0;
  startShots([
    { dur: 2.8, cap: [CR.tname, ok ? pickOf(['Great work today, everyone. Especially you!', 'Now THAT is how you take notes.', 'Excellent effort. I am impressed.']) : pickOf(['Hmm. Let us review that again next time.', 'Try to keep up with the notes, okay?'])],
      enter: () => { teacher.L.armR.rotation.x = ok ? -2.6 : -0.6; }, cam: k => [new V3(X + 3.4, Y + 2.4, z0 + 7.5 - k * 0.4), tHead()] },
    { dur: 2.2, cap: ['', '*BRRRIIIIING!*'], enter: () => { sfx('bell'); teacher.L.armR.rotation.x = 0; }, cam: k => [new V3(X - 10, Y + 6 + k, z0 + 19), new V3(X, Y + 1.5, z0 + 9)] },
    { dur: 2.4, cap: [CR.tname, `Class dismissed! And don't forget: ${SUBJECT_NAMES[L.k]} worksheet due next class!`], cam: k => [new V3(X - 10 + k, Y + 6.5, z0 + 19), new V3(X, Y + 1.5, z0 + 9)] }
  ], () => { P.sit = false; P.pos.set(X, Y + 1.25, seatPos().z + 1.8); endClass(ok, pts, `${grade} (${notes}/5 notes)`); });
}
// library: review your notes for a hint on the next quiz
function studyLibrary() {
  if (studyTip) { say('Librarian', 'You already studied. Go rest that big brain.', [{ label: 'Okay.' }]); return; }
  fading = true; $('fade').style.opacity = 1;
  setTimeout(() => {
    studyTip = true; score += 25; dayT = Math.min(0.95, dayT + 1 / 24);
    const n = Object.values(notebook).reduce((a, b) => a + b.length, 0);
    banner(`Studied for an hour (${n} notes reviewed) · +25`); $('fade').style.opacity = 0; fading = false;
  }, 600);
}
function newsTerminal() {
  const left = crimes.filter(c => !c.done).length;
  say('City News', pickOf([`Crime watch: ${left} active incidents. The masked hero has stopped ${crimesDone} so far.`, `Weather: clear skies. Perfect for swinging, if you are into that.`, `School paper: "${storyStep === 'locked' || storyStep === 'meet' ? 'New semester, new faces!' : 'Who is the masked hero? An investigation by Maya Reyes.'}"`]), [{ label: 'Close' }]);
}

/* ---------- Type your own texts: replies come from Claude when the viewer allows it, otherwise from canned lines ---------- */
let sampleFn = null, aiOff = false;
try { if (window.claude && window.claude.use) window.claude.use('sample').then(f => { sampleFn = f; }).catch(() => {}); } catch (e) {}
const PERSONA = {
  ned: () => "You are Danny, the player's best friend: an enthusiastic, nerdy, funny teenager who loves video games, building giant models and computers. You know the player's secret: they have spider powers and fight crime in a mask. You call yourself 'the guy in the chair' and say 'dude' a lot. You are loyal, supportive and a little dramatic.",
  maya: () => `You are Maya Reyes, a smart, brave, playful student reporter for the school paper. You have a crush on the player. ${storyReveal ? 'You KNOW the player is the masked spider hero and you keep the secret.' : 'You do NOT know the player is the masked spider hero, though you sometimes suspect it.'}`,
  may: () => `You are Aunt Rose, the player's aunt (their mom's sister): kind, wise, funny, a little old-fashioned, bakes too much and texts in full sentences with punctuation. You do NOT know about any superpowers. ${mayS.momGone ? "Your sister, the player's mom, died recently, and you moved in to take care of the player. You are grieving together; be gentle, loving and steady." : ''}`,
  mom: () => "You are the player's mom: warm, funny, a little overprotective, and you text with lots of questions. You do NOT know about any superpowers and the player's secret must stay safe."
};
function storySummary() {
  const S = { locked: 'Just starting out as a hero.', meet: 'Just met a new student, Maya.', photo: 'Maya wants a photo of the spider hero.', date: 'Has a pizza date with Maya.',
    ambush: "Maya's dad is being attacked by the Baron's goons.", apology: 'Ran out on Maya during their date and owes her an apology.', tower: 'The crime boss called the Baron has kidnapped Maya at Crown Tower!',
    finale: 'Just defeated the Baron; meeting Maya at the park.', fair: 'The school science fair is coming up.', blackout: 'A city-wide blackout! Someone is robbing the power substations.',
    coils: 'Searching rooftops for stolen power coils.', livewire: 'Hunting a villain called Live Wire who causes blackouts.', dance: 'Homecoming dance is coming; needs an outfit.',
    dance2: 'Going to the homecoming dance with Maya.', chase: "Chasing the Collector's armored van.", reyes: "Needs to talk to Maya's dad about the Collector.",
    nedrescue: "The Collector's goons found Danny!", collector: 'Showdown with the Collector at Crown Tower.', break: 'Between main missions; the player is doing side quests while Danny looks for the next lead.', mission: 'On a main mission for the city (see the current goal).', loss: 'The Collector found out where the player lives and attacked their building.', may: "The player's mom was killed by the Collector. Aunt Rose has moved in to take care of them. Be gentle.", final: 'The Baron, Live Wire and the Collector escaped and teamed up for a final battle on Crown Tower!', graduation: 'The city is safe. Graduation day!', end: 'The story is complete. Living happily as a hero.' };
  return S[storyStep] || '';
}
async function aiReply(who, text, hist) {
  if (!sampleFn || aiOff) return null;
  const th = (hist || threads[who] || []).slice(-12).map(m => `${m.from === 'me' ? 'Player' : CONTACTS[who].name}: ${m.text}`).join('\n');
  const c = crimesOn() ? crimeLine() : null, q = activeQuest(questList());
  const ctx = [`Time in game: ${clockText()}, day ${dayNum + 1}.`, `Today's class: ${subj().name}.`, storySummary() && `Story so far: ${storySummary()}`,
    q && `Player's current goal: ${q.title}.`, who === 'ned' && c && `Police scanner: there is ${c}.`, `Player has $${P.cash} and ${crimesDone} crimes stopped.`].filter(Boolean).join(' ');
  const prompt = `${PERSONA[who]()}\n${hist ? 'You are talking face to face with the player' : 'This is a texting conversation'} inside a lighthearted, PG superhero video game set in a big city.\nGame context: ${ctx}\n\nRecent texts:\n${th}\n\nWrite ${CONTACTS[who].name}'s reply to the player's last ${hist ? 'line' : 'text'} as ONE short, casual ${hist ? 'spoken line' : 'text message'} (1 or 2 sentences, under 200 characters). Stay in character. No quotation marks, no name prefix, no markdown, at most one emoji.`;
  try {
    const r = await sampleFn(prompt, { modelTier: 'quick', cache: false });
    const out = (r.text || '').trim().replace(/^["“]|["”]$/g, '').replace(new RegExp('^' + CONTACTS[who].name + ':\\s*', 'i'), '').slice(0, 280);
    return out || null;
  } catch (e) {
    if (e && (e.code === 'not_granted' || e.code === 'unavailable')) aiOff = true;
    return null;
  }
}
function cannedReply(who, text) {
  if (FRIENDS[who]) return friendCanned(who, text);
  const t = text.toLowerCase(), has = (...w) => w.some(x => t.includes(x));
  if (who === 'may') {
    if (has('miss', 'sad', 'mom', 'cry')) return pickOf(['I miss her too, sweetheart. Every day. Come home and we will look at old photos together.', 'It is okay to be sad. It means you loved her. I am right here.']);
    if (has('hungry', 'food', 'eat', 'dinner')) return 'There is cake on the counter. And real food in the fridge. Eat the real food first. Then cake.';
    if (has('late', 'home')) return 'Thank you for telling me. Be safe, and text me when you are on your way.';
    if (has('love')) return 'I love you too, sweetheart. More than all the cake in this city.';
    return pickOf(['That is wonderful, dear. Did you eat today?', 'Oh, sweetheart. You always make me smile.', 'Mm-hmm. And how is school going?', 'Be careful out there. This city is so busy these days.']);
  }
  if (who === 'ned') {
    if (has('crime', 'scanner', 'where', 'bad guy', 'thug')) { const c = crimesOn() ? crimeLine() : null; return c ? `Scanner says there's ${c}. Go get 'em!` : 'Scanner is quiet right now. Enjoy it, dude.'; }
    if (has('maya', 'date', 'crush', 'girlfriend')) return pickOf(["Dude. You and Maya? I've been saying it for WEEKS.", 'Just be yourself around her. Like, the non-sticky version.', 'Do NOT tell her about the... you know. Unless you do. I support you either way.']);
    if (has('class', 'school', 'homework', 'quiz', 'test', 'notes')) return pickOf([`We have ${subj().name}. Bring your notebook, I am NOT sharing mine again.`, 'Take good notes! The teachers quiz us on them.', 'Homework? We had homework??']);
    if (has('baron', 'collector', 'live wire', 'villain')) return pickOf(['Villains, man. Why is it always a guy with a dramatic name?', "I'm on it. Running a search on my laptop right now. Very hacker. Very cool."]);
    if (has('game', 'play', 'kart')) return 'Mega Kart rematch? You are going DOWN. Come over after patrol.';
    if (has('hi', 'hey', 'yo', 'sup', 'hello')) return pickOf(['Yo! Guy in the chair, reporting for duty.', 'Heyyy. What are we doing? Crime? Pizza? Both?']);
    if (has('food', 'hungry', 'pizza', 'eat')) return 'Dude, I could eat. Bring me something if you pass a restaurant?';
    if (has('thank', 'thx', 'ty')) return "Anytime. That's what best friends are for.";
    if (has('lol', 'haha', 'lmao')) return 'LOL. I am hilarious, I know.';
    return pickOf(["Dude. Same.", "Wait, what? Explain. In detail.", "Ha! Okay. Anyway, did you see the news today? You're trending again.", "Honestly? Valid.", "I'm building a 5,000-piece model and I lost a piece. My life is chaos."]);
  }
  if (who === 'maya') {
    if (has('love', 'like you', 'cute', 'pretty', 'miss')) return pickOf(['Stop, you are making me blush 🙈', 'Okay that was really sweet.', 'Ha. I like you too, you weirdo.']);
    if (has('article', 'story', 'paper', 'news')) return 'The article is coming along! Investigative journalism is 90% snacks and 10% typing.';
    if (has('spider', 'hero', 'mask')) return storyReveal ? 'Shh! Not over text, hero 😉' : "Have you SEEN the spider hero lately? I'm going to find out who it is. Mark my words.";
    if (has('pizza', 'food', 'date', 'hang')) return 'Yes. Pizza. Always pizza. Name a time.';
    if (has('hi', 'hey', 'hello')) return pickOf(['Hey you :)', 'Hiii! What is up?']);
    return pickOf(['Ha! You are so random. I like it.', 'Okay, tell me everything.', 'Wait, really?', 'You always make me laugh.']);
  }
  if (has('late', 'out', 'patrol')) return 'Late?? Be safe. And text me when you get home!';
  if (has('love')) return '❤️ Love you more!';
  if (has('food', 'hungry', 'eat', 'dinner')) return 'There is leftover pasta in the fridge. Eat a vegetable too!';
  return pickOf(['Okay sweetie! Love you.', 'Did you eat? Be honest.', 'Who is this Danny boy I keep hearing about? Kidding. I love Danny.', 'Wear a jacket!']);
}
// face to face with Danny: type anything
const nedTalk = [];
function typeToNed() {
  say('Danny', nedTalk.length ? 'What else?' : 'Yeah? What is up?', [{ label: 'Never mind.' }]);
  const box = $('dlgChoices'), aiOn = sampleFn && !aiOff;
  const form = document.createElement('form'); form.className = 'dlgform';
  form.innerHTML = `<input id="dlgInput" type="text" maxlength="200" autocomplete="off" placeholder="Say something to Danny..." aria-label="Say something to Danny"><button type="submit">Say</button><small>${aiOn ? '● Danny answers with Claude' : '○ Built-in replies'}</small>`;
  box.insertBefore ? box.insertBefore(form, box.firstChild) : box.appendChild(form);
  const inp = $('dlgInput'); inp && inp.focus && inp.focus();
  form.addEventListener('submit', e => {
    e.preventDefault(); const text = (inp.value || '').trim().slice(0, 200); if (!text) return;
    nedTalk.push({ from: 'me', text }); if (nedTalk.length > 16) nedTalk.splice(0, 2);
    say('Danny', '...', []); $('dlgText').textContent = 'Danny is thinking...';
    if (/hungry|food|starv/i.test(text) && originStep === 'done' && nedQuest === 'none') { nedQuest = 'active'; banner('New quest: get food to go for Danny'); }
    aiReply('ned', text, nedTalk).then(r => {
      const line = r || cannedReply('ned', text);
      nedTalk.push({ from: 'ned', text: line });
      say('Danny', line, [{ label: 'Say something else...', fn: typeToNed }, { label: 'See you later.' }]);
    });
  });
}
function sendTyped(text) {
  const who = phoneThread; text = text.trim().slice(0, 200);
  if (!who || !text || texting[who]) return;
  (threads[who] = threads[who] || []).push({ from: 'me', text }); delete pending[who]; savePhone();
  if (who === 'ned' && /hungry|food|starv/i.test(text) && originStep === 'done' && nedQuest === 'none') { nedQuest = 'active'; banner('New quest: get food to go for Danny'); }
  if (who === 'maya' && texting.mayaDay !== dayNum && mayaKnown()) { texting.mayaDay = dayNum; love(1); }
  texting[who] = true; renderPhone();
  const started = performance.now();
  aiReply(who, text).then(r => {
    const wait = Math.max(0, 900 - (performance.now() - started));
    setTimeout(() => { texting[who] = false; textFrom(who, r || cannedReply(who, text)); }, wait);
  });
}

/* ---------- Story, Acts 2 and 3: Live Wire and the Collector ---------- */
let storyReveal = false, blackout = false, dance = null, storyOutfit = '';
try { storyReveal = localStorage.getItem('thwip-reveal') === '1'; storyOutfit = localStorage.getItem('thwip-outfit') || ''; } catch (e) {}
const ACT2 = ['fair', 'blackout', 'coils', 'livewire', 'dance', 'dance2', 'chase', 'reyes', 'nedrescue', 'collector', 'loss', 'may', 'final', 'graduation', 'end'];
function pickSite(from, dmin, dmax) {
  const cand = [];
  for (let i = 2; i < N - 1; i++) for (let j = 2; j < N - 1; j++) {
    const x = -HALF + i * PITCH, z = -HALF + j * PITCH, d = Math.hypot(x - from.x, z - from.z);
    if (d > dmin && d < dmax) cand.push(new V3(x, 0, z));
  }
  return cand.length ? pickOf(cand) : new V3(0, 0, 0);
}
function dressGoon(t, suit, brute) {
  t.body.color.setHex(suit); t.L.armR.children[0].material.color.setHex(suit);
  if (brute) { t.hp = 10; t.g.scale.setScalar(1.25); t.brute = true; } else if (!t.gunner) t.hp = 5;
}
// a crew standing around a spot; walking up plays a short intro, then they fight
function spawnSite(S, n, suit, intro, onClear, extra) {
  const c = { pos: S, b: null, thugs: [], done: false, storyKind: 'site' };
  for (let k = 0; k < n; k++) {
    const a = 0.4 + (Math.PI - 0.8) * k / Math.max(1, n - 1);
    const t = makeThug(new V3(S.x + Math.cos(a) * 5, R, S.z - 2 + Math.sin(a) * 5), c, null, k % 3 === 1);
    dressGoon(t, suit, k === 2); if (k === 3 || k === 5) giveShield(t);
    t.yaw = Math.atan2(S.x - t.pos.x, S.z - 2 - t.pos.z); t.g.rotation.y = t.yaw;
  }
  story.site = { S, c, started: false, intro, onClear, lair: Object.values(LAIRS).find(l => Math.hypot(l.S.x - S.x, l.S.z - S.z) < 1) }; story.c = c; story.S = S;
  Object.assign(story, extra || {});
  return c;
}
function siteIntro() {
  const st = story.site, S = st.S, c = st.c, L = new V3(S.x, R, S.z + 9), goon = c.thugs[Math.min(2, c.thugs.length - 1)];
  st.started = true;
  const land = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true; const d = new V3(S.x - L.x, 0, S.z - L.z).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.copy(d); };
  const [a, b, you] = st.intro, Lr = st.lair;
  startShots([
    ...(Lr ? [{ dur: 3.4, cap: ['', `${Lr.name}. ${Lr.desc}`], cam: k => { const ang = 2.4 + k * 0.7; return [new V3(Lr.cx + Math.sin(ang) * 34, 20 - k * 6, Lr.cz + Math.cos(ang) * 34), new V3(Lr.cx, 2, Lr.cz - 2)]; } }] : []),
    { dur: 3, cap: a, cam: k => [new V3(S.x + 6 - k, 2.3, S.z + 7), new V3(S.x, 1.6, S.z - 1)] },
    { dur: 2.8, cap: b, cam: k => [new V3(goon.pos.x + 2.4, 2.2, goon.pos.z + 2.6 - k * 0.3), new V3(goon.pos.x, 1.9, goon.pos.z)] },
    { dur: 2.6, cap: ['You', you], enter: () => { land(); shake = 0.6; burst(L, 22, 10, 0x9aa3d6); sfx('kick'); for (const t of c.thugs) { t.yaw = Math.atan2(L.x - t.pos.x, L.z - t.pos.z); t.g.rotation.y = t.yaw; } },
      cam: k => { const d = new V3(goon.pos.x - L.x, 0, goon.pos.z - L.z).normalize(); return [L.clone().addScaledVector(d, 2.6 - k * 0.3).setY(2.2), L.clone().setY(2.1)]; } }
  ], () => { land(); for (const t of c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); } banner('Fight!'); });
}
// bosses on rooftops: Live Wire and the Collector reuse the Baron's fight
function spawnBoss(b, L) {
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, y = b.h, c = { pos: new V3(cx, y, cz), b, thugs: [], done: false, storyKind: 'tower' };
  const boss = makeThug(new V3(cx, y + R, cz - 2), c, b, false);
  boss.boss = true; boss.hp = boss.maxHp = L.hp; boss.slamT = 4; boss.boltT = 3;
  const inner = new THREE.Group(); while (boss.g.children.length) inner.add(boss.g.children[0]);
  boss.g.add(inner); inner.scale.setScalar(L.scale); inner.position.y = (L.scale - 1) * 1.25;
  for (const o of inner.children) if (o.isMesh && Math.abs(o.position.y - 1.32) < 0.01) o.visible = false;
  boss.body.color.setHex(L.body); boss.legs.color.setHex(L.legs); boss.L.armR.children[0].material.color.setHex(L.arms || L.body); boss.head.color.setHex(L.head);
  L.dress(inner, boss);
  for (let k = 0; k < 3; k++) {
    const t = makeThug(new V3(cx + (k % 2 ? 5 : -5), y + R, cz + (k < 2 ? 3 : -4)), c, b, k === 2);
    dressGoon(t, L.minion, false);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 32), new THREE.MeshBasicMaterial({ color: L.ring, transparent: true, opacity: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.visible = false; scene.add(ring);
  story = { props: [ring], c, boss, b, cx, cz, y, ring, started: false, minion: L.minion, atk: L.atk, bossName: L.name };
}
const LOOKS = {
  livewire: { name: 'LIVE WIRE', hp: 38, scale: 1.25, body: 0x1b2a5a, legs: 0x111a3a, head: 0xc89a7a, minion: 0xd9a21b, ring: 0x5fd3ff, atk: ['slam', 'bolt'],
    dress: (g) => {
      const glow = imat(0xffe24d, true);
      for (const [x, y, rz] of [[0.12, 0.55, 0.5], [-0.05, 0.3, -0.5], [0.1, 0.05, 0.5]]) { const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.06), glow); s2.position.set(x, y, 0.27); s2.rotation.z = rz; g.add(s2); }
      for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 5), glow); const a = i / 6 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.22, 1.42, Math.sin(a) * 0.22 - 0.05); sp.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); g.add(sp); }
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.05), imat(0x5fd3ff, true)); visor.position.set(0, 1.13, 0.31); g.add(visor);
    } },
  collector: { name: 'THE COLLECTOR', hp: 48, scale: 1.6, body: 0x4a4a52, legs: 0x3a3a40, arms: 0xb8962a, head: 0xd8c0a8, minion: 0x3a3a40, ring: 0xffcc33, atk: ['slam', 'bolt'],
    dress: (g, boss) => {
      const coat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 0.52), imat(0x3a3a40)); coat.position.set(0, -0.55, 0); g.add(coat);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), imat(0xeeeeee)); hair.position.y = 1.14; g.add(hair);
      const mono = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 12), imat(0xffcc33, true)); mono.position.set(0.11, 1.12, 0.32); g.add(mono);
      for (const a of [-0.5, 0, 0.5]) { const claw = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.4, 5), imat(0xffcc33)); claw.position.set(Math.sin(a) * 0.12, -1.15, 0.05 + Math.cos(a) * 0.05); claw.rotation.x = Math.PI; boss.L.armR.add(claw); }
    } }
};
function bossIntro(lines) {
  const { boss, b, cx, cz, y, c } = story, Bp = boss.g.position;
  const L = new V3(cx + 4, y + R, clamp(cz + 7, b.minZ + 2, b.maxZ - 2));
  story.started = true;
  const land = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true; const d = new V3(Bp.x - L.x, 0, Bp.z - L.z).normalize(); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.copy(d); };
  const head = () => new V3(Bp.x, Bp.y + 1.5 + LOOKS[storyStep].scale, Bp.z);
  startShots([
    { dur: 3.2, cap: ['', lines[0]], cam: k => { const a = 0.8 + k * 0.6; return [new V3(cx + Math.sin(a) * 45, y + 22 - k * 8, cz + Math.cos(a) * 45), new V3(cx, y + 2, cz)]; } },
    { dur: 3.4, cap: [lines[1][0], lines[1][1]], cam: k => [new V3(Bp.x + 2.6, y + 2.2, Bp.z + 5 - k * 0.5), head()] },
    { dur: 2.6, cap: ['You', lines[2]], enter: () => { land(); shake = 0.7; burst(L, 26, 10, 0x9aa3d6); sfx('kick'); for (const t of c.thugs) { t.yaw = Math.atan2(L.x - t.pos.x, L.z - t.pos.z); t.g.rotation.y = t.yaw; } },
      cam: k => { const d = new V3(Bp.x - L.x, 0, Bp.z - L.z).normalize(); return [L.clone().addScaledVector(d, 2.6 - k * 0.3).setY(L.y + 1), L.clone().setY(L.y + 0.9)]; } },
    { dur: 3, cap: [lines[3][0], lines[3][1]], tick: k => { boss.L.armR.rotation.x = k < 0.5 ? -2.4 * k / 0.5 : 0; }, cam: k => [new V3(Bp.x - 1.5, y + 1.4, Bp.z + 4.2 - k * 0.4), head()] }
  ], () => {
    land(); for (const t of c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); }
    story.fight = true; $('bossName').textContent = story.bossName; $('bossBar').hidden = false;
    banner(`BOSS FIGHT: ${story.bossName}. Jump the shockwaves, dodge the bolts!`);
  });
}
function bossOutro(lines, next) {
  const { boss, y } = story, Bp = boss.g.position.clone(), stand = Bp.clone().add(new V3(3, 0, 3)).setY(y + R);
  startShots([
    { dur: 3, cap: lines[0], enter: () => { P.web = null; P.wall = null; P.pos.copy(stand); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(Bp.x - stand.x, 0, Bp.z - stand.z).normalize(); },
      cam: k => [new V3(Bp.x + 2.4, y + 1.6, Bp.z + 3.6 - k * 0.3), new V3(Bp.x, y + 1, Bp.z)] },
    { dur: 2.8, cap: lines[1], cam: k => [stand.clone().add(new V3(-2.2, 0.9, -0.6 + k * 0.2)), stand.clone().setY(stand.y + 0.7)] },
    { dur: 3.6, cap: ['', lines[2]], enter: () => bossEscape(story.boss), cam: k => [new V3(stand.x, y + 3 + k * k * 90, stand.z + 6 + k * 60), new V3(stand.x, y, stand.z)] }
  ], next);
}
function secondTallest() { let best = null; for (const b of buildings) if (b !== CROWN && !b.apt && b.y0 < 1 && b.maxX - b.minX >= 14 && b.maxZ - b.minZ >= 14 && (!best || b.h > best.h)) best = b; return best; }
// a little stage helper: someone standing in the city you can talk to
function storyNpcSpot() {
  const n = story.npc; if (!n || cut || P.inside) return null;
  if (Math.hypot(P.pos.x - n.f.g.position.x, P.pos.z - n.f.g.position.z) < 3.2 && P.pos.y < 6) return { talk: 'storynpc' };
  return null;
}
function enterAct2(s) {
  if (s === 'fair' || s === 'dance' || s === 'chase' || s === 'reyes' || s === 'nedrescue' || s === 'end' || s === 'blackout' || s === 'coils') placeMaya('school', new V3(SCH.x + 10, SCH.y + 1.25, SCH.z - 2.2), Math.PI);
  blackout = s === 'blackout' || s === 'coils' || s === 'livewire';
  if (s === 'blackout') {
    spawnSite(LAIRS.substation.S.clone(), 5, 0xd9a21b, [['Crew', 'Rip out the transformer! Live Wire wants the whole grid dark.'], ['Crew', 'Hurry up! The cops can not see a thing in this blackout.'], 'I can see just fine. Spider-sense, baby.'], () => {
      textFrom('ned', "Those were Live Wire's guys! And dude, they dropped stolen power coils all over the rooftops. Find them before she does!");
      storySet('coils'); banner('New quest: Find the stolen power coils');
    });
  } else if (s === 'coils') {
    const roofs = buildings.filter(b => !b.apt && b.y0 < 1 && b.h > 18 && b.h < 90 && b.maxX - b.minX >= 10 && b.maxZ - b.minZ >= 10), pts = [];
    for (let tries = 0; pts.length < 5 && tries < 500; tries++) {
      const b = pickOf(roofs); if (!b) break;
      const p = new V3((b.minX + b.maxX) / 2, b.h + 1.6, (b.minZ + b.maxZ) / 2);
      if (pts.every(q => q.distanceTo(p) > 90) && Math.hypot(p.x - APT.spawn.x, p.z - APT.spawn.z) > 40 && roofOpen(p)) pts.push(p);
    }
    story.coils = pts.map(p => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 12), imat(0x5fd3ff, true)); g.add(core);
      for (const yy of [-0.35, 0, 0.35]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 16), imat(0xb8962a)); r.rotation.x = Math.PI / 2; r.position.y = yy; g.add(r); }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x5fd3ff, transparent: true, opacity: 0.25, depthWrite: false })); beam.position.y = 30; g.add(beam);
      g.position.copy(p); scene.add(g); story.props.push(g); return { g, p, got: false };
    });
  } else if (s === 'livewire') {
    spawnBoss(LAIRS.substation.b, LOOKS.livewire);
  } else if (s === 'dance2') {
    placeMaya('school', new V3(SCH.x + 16, SCH.y + 1.25, SCH.z + 15), -Math.PI / 2);
  } else if (s === 'chase') spawnChase();
  else if (s === 'reyes') {
    const door = DOORS.find(d => SHOPS[d.k][0] === 'COFFEE') || DATE_DOOR;
    const f = makeFigure({ body: 0x6b6b74, legs: 0x2a2e36, head: 0xb98263, boots: 0x111111, hair: 0x6b6b6b, hairStyle: 'short' });
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.06), new THREE.MeshBasicMaterial({ color: 0x111111 })); gl.position.set(0, 1.12, 0.31); f.g.add(gl);
    f.g.position.copy(freeSpot(new V3(door.x + door.nx * 2.5, R, door.z + door.nz * 2.5))); f.g.rotation.y = Math.atan2(door.nx, door.nz); scene.add(f.g);
    story.props.push(f.g); story.npc = { f, name: 'Mr. Reyes', talk: talkReyes };
  } else if (s === 'nedrescue') {
    const S = new V3(APT.doorOut.x - 30, 0, APT.doorOut.z);
    story.nedPos = new V3(S.x, R, S.z - 2);
    spawnSite(S, 5, 0x3a3a40, [['Goon', "Hand over the laptop, kid. The Collector wants it back."], ['Danny', "Laptop? What laptop? I'm a... pastry chef."], 'Hey! Nobody messes with my guy in the chair.'], nedRescueOutro);
  } else if (s === 'collector') spawnBoss(CROWN, LOOKS.collector);
  else if (s === 'final') spawnFinal();
  else if (s === 'loss') spawnLoss();
  else if (s === 'graduation') placeMaya(null);
}
function talkReyes() {
  say('Mr. Reyes', "Oh! It's you, the spider. Maya said you might come by. I've been digging through the city records.", [
    { label: 'What did you find?', fn: () => say('Mr. Reyes', "The Collector has been buying up the city through fake companies. Buildings, museums... even Crown Tower, right after the Baron went to jail.", [
      { label: 'Crown Tower. Of course.', fn: () => say('Mr. Reyes', "His people intercept anyone who looks into him. Be careful who you trust. And... thank you for looking out for my daughter.", [{ label: 'Always.', fn: () => love(1) }]) }
    ]) }
  ]);
  dlg.onClose = () => {
    if (storyStep !== 'reyes') return;
    story.npc = null;
    setTimeout(() => {
      textFrom('ned', 'Okay so I hacked the Collector\'s network to help...');
      setTimeout(() => textFrom('ned', "...and they traced me. THERE IS A VAN OUTSIDE YOUR BUILDING. HELP.", [{ label: 'Hang on, Danny!', reply: 'HANGING. PLEASE HURRY.' }]), 1600);
      storySet('nedrescue'); banner('New quest: Rescue Danny!');
    }, 1200);
  };
}
function nedRescueOutro() {
  const N0 = ned.g.position.clone(), stand = N0.clone().add(new V3(1.8, 0, 2));
  startShots([
    { dur: 3.2, cap: ['Danny', "That was TERRIFYING. Also awesome. Mostly terrifying."], enter: () => { P.web = null; P.wall = null; P.pos.copy(stand); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(N0.x - stand.x, 0, N0.z - stand.z).normalize(); ned.g.rotation.y = Math.atan2(stand.x - N0.x, stand.z - N0.z); },
      cam: k => [N0.clone().add(new V3(-1.4, 0.9, 2.4 - k * 0.3)), N0.clone().setY(N0.y + 0.7)] },
    { dur: 3.4, cap: ['Danny', "But I got it before they cut me off. The Collector's base is Crown Tower. He's planning something big. Tonight."], cam: k => [N0.clone().add(new V3(-1.4, 0.9, 2.4)), N0.clone().setY(N0.y + 0.7)] },
    { dur: 2.6, cap: ['You', 'Then tonight it ends. Go home, Danny. Lock the door.'], cam: k => [stand.clone().add(new V3(1.2, 0.9, 2)), stand.clone().setY(stand.y + 0.7)] }
  ], () => {
    score += 500; storySet('collector'); banner('New quest: Stop the Collector at Crown Tower');
    setTimeout(() => textFrom('mom', 'There were POLICE outside our building?? Are you okay?? Call me!!', [{ label: "I'm okay, Mom. Promise.", reply: 'Okay. I love you. Come home safe.' }]), 2000);
  });
}
function fairNed() {
  say('Danny', "Science fair is tomorrow and we have NOTHING. Okay, okay. Three ideas. Pick one.", [
    { label: 'Super-strong web fluid (risky!)', fn: () => fairScene('web') },
    { label: 'A tiny solar-powered robot', fn: () => fairScene('robot') },
    { label: 'Baking soda volcano. Classic.', fn: () => fairScene('volcano') }
  ]);
}
function fairScene(proj) {
  const G = new V3(SCH.x + 16, SCH.y + 1.25, SCH.z + 14), Y = SCH.y;
  const table = new THREE.Mesh(new THREE.BoxGeometry(3, 1.1, 1.4), imat(0xf4f1ea)); table.position.set(G.x, Y + 0.55, G.z - 1.5); scene.add(table);
  const show = proj === 'web' ? new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.7, 10), imat(0xeef1ff, true)) : proj === 'robot' ? new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), imat(0x9aa0a8)) : new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.8, 10), imat(0x7a5a3a));
  show.position.set(G.x, Y + 1.5, G.z - 1.5); scene.add(show);
  const pts = (proj === 'web' ? 3 + Math.min(3, noteCount('chemistry')) : proj === 'robot' ? 2 + Math.min(3, noteCount('physics')) : 1 + Math.min(2, noteCount('chemistry')));
  const place = pts >= 5 ? '1st' : pts >= 3 ? '2nd' : '3rd';
  fading = true; $('fade').style.opacity = 1;
  setTimeout(() => {
    P.inside = SCHOOL_DOOR; restyleSchool(); P.pos.copy(G); P.vel.set(0, 0, 0); P.face.set(0, 0, -1); dayT = 0.5; nedAt = 'fair'; ned.g.position.set(G.x + 2, Y + 1.25, G.z); ned.g.rotation.y = Math.PI; ned.L.legL.rotation.x = ned.L.legR.rotation.x = 0;
    $('fade').style.opacity = 0; fading = false;
    startShots([
      { dur: 3, cap: ['', 'The next day: the science fair.'], cam: k => [new V3(G.x + 9 - k, Y + 5, G.z + 8), G.clone().add(new V3(0, 0.5, -1.5))] },
      { dur: 3.4, cap: ['Dr. Vasquez', proj === 'web' ? 'A synthetic fiber stronger than steel? Where did you two get this formula?!' : proj === 'robot' ? 'A robot that follows the sun! Clever engineering.' : 'A volcano. How... traditional.'], cam: k => [G.clone().add(new V3(2.4, 1, 1.6 - k * 0.2)), show.position] },
      { dur: 2.8, cap: ['Danny', proj === 'web' ? 'We, uh, read a lot of books. Spider books.' : proj === 'robot' ? 'His name is Bolt. He is our son now.' : 'Sometimes the classics are classic for a reason!'], cam: k => [ned.g.position.clone().add(new V3(1.2, 0.9, 2.4)), ned.g.position.clone().setY(Y + 2)] },
      { dur: 3, cap: ['Principal', `And the ${place} place ribbon goes to... Danny and you!`], enter: () => sfx(place === '1st' ? 'win' : 'trick'), cam: k => [new V3(G.x - 6, Y + 3, G.z + 6), G.clone().setY(Y + 1.5)] },
      { dur: 3, cap: ['Maya', "Congrats! Can I quote you for the school paper? 'Local nerds win big.'"], enter: () => { placeMaya('fair', G.clone().add(new V3(-2, 0, 0.6)), Math.PI / 2); }, cam: k => [G.clone().add(new V3(-4, 1, 2.4)), G.clone().add(new V3(-2, 0.7, 0.6))] },
      { dur: 3.4, cap: ['', '*bzzt*... The lights flicker. Then the whole city goes dark.'], enter: () => { blackout = true; dayT = 0.86; sfx('scanner'); shake = 0.4; }, cam: k => [new V3(G.x + 4, Y + 4, G.z + 10), G.clone().setY(Y + 2)] }
    ], () => {
      scene.remove(table); scene.remove(show); nedAt = '';
      score += place === '1st' ? 600 : place === '2nd' ? 400 : 250; love(1);
      storySet('blackout'); banner(`${place} place! ...and a BLACKOUT`);
      setTimeout(() => textFrom('ned', "DUDE. The whole city is dark. Scanner says someone's robbing a power substation. Guys in yellow jackets!", [{ label: 'On my way.', reply: 'Go! I will keep the scanner on. Battery power, baby.' }]), 2500);
    });
  }, 500);
}
function outfitShop() {
  const buy = (name, cost) => () => {
    const free = P.cash < cost; if (!free) P.cash -= cost;
    storyOutfit = name; try { localStorage.setItem('thwip-outfit', name); } catch (e) {}
    say('Clerk', free ? `You're short on cash? Student discount. It's on the house. Go get 'em.` : `Great choice! The ${name.toLowerCase()} is SO you.`, [{ label: 'Thanks!' }]);
    dlg.onClose = () => { storySet('dance2'); banner('New quest: Homecoming dance in the gym'); setTimeout(() => textFrom('maya', `Meet you in the gym for the dance? 😊 Wear something nice!`, [{ label: "Can't wait.", reply: 'Me neither :)', fn: () => love(1) }]), 1500); };
  };
  say('Clerk', 'Homecoming, huh? I have just the thing. What is your style?', [
    { label: 'Sharp blazer ($15)', fn: buy('Blazer', 15) },
    { label: 'Cozy sweater vest ($10)', fn: buy('Sweater vest', 10) },
    { label: 'Tie with tiny spiders on it ($5)', fn: buy('Spider tie', 5) }
  ]);
}
// homecoming: arrows to the beat
const DANCE_KEYS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', KeyW: '↑', KeyS: '↓', KeyA: '←', KeyD: '→' };
function danceScene() {
  const M = maya.g.position.clone(), Y = SCH.y, Pp = M.clone().add(new V3(-2, 0, 0));
  dayT = 0.83;
  const place = () => { P.pos.copy(Pp); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(1, 0, 0); maya.g.rotation.y = -Math.PI / 2; };
  startShots([
    { dur: 3.2, cap: ['Maya', storyOutfit === 'Spider tie' ? "Is that tie covered in tiny spiders? ...I love it. So on brand." : storyOutfit ? `Look at you in a ${storyOutfit.toLowerCase()}. You clean up nice.` : 'You came! You clean up nice.'], enter: place,
      cam: k => [M.clone().add(new V3(-1, 1.2, 5 - k * 0.5)), M.clone().add(new V3(-1, 0.6, 0))] },
    { dur: 2.6, cap: ['You', 'Fair warning: I dance like a malfunctioning robot.'], cam: k => [Pp.clone().add(new V3(2.3, 0.9, 0.6)), Pp.clone().setY(Pp.y + 0.7)] }
  ], () => {
    place();
    dance = { i: 0, seq: Array.from({ length: 8 }, () => pickOf(['↑', '↓', '←', '→'])), t: 0, hits: 0, M, Pp };
    $('danceBar').hidden = false; banner('Press the arrow keys to the beat!'); danceShow();
  });
}
function danceShow() { $('danceArrow').textContent = dance.seq[dance.i]; $('danceCount').textContent = `${dance.i + 1}/8 · ${dance.hits} hits`; $('danceArrow').className = ''; }
function danceKey(code) {
  const a = DANCE_KEYS[code]; if (!a || !dance || dance.hit != null) return;
  dance.hit = a === dance.seq[dance.i]; if (dance.hit) { dance.hits++; sfx('trick'); } else sfx('miss');
  $('danceArrow').className = dance.hit ? 'hit' : 'miss';
}
function updateDance(dt) {
  const d = dance; d.t += dt;
  const a = time * 1.2, c = d.M.clone().add(new V3(-1, 0, 0));
  camera.position.set(c.x + Math.sin(a) * 6, SCH.y + 3, c.z + Math.cos(a) * 6); camera.lookAt(c.x, SCH.y + 1.6, c.z);
  const beat = Math.sin(time * 6);
  hero.L.armL.rotation.x = -1.5 + beat * 0.8; hero.L.armR.rotation.x = -1.5 - beat * 0.8;
  maya.L.armL.rotation.x = -2.2 + beat * 0.5; maya.L.armR.rotation.x = -2.2 - beat * 0.5; maya.g.position.y = SCH.y + 1.25 + Math.abs(beat) * 0.15;
  $('danceFill').style.width = Math.max(0, 100 - d.t / 1.3 * 100) + '%';
  if (d.t > 1.3) {
    d.i++; d.t = 0; d.hit = null;
    if (d.i >= 8) { danceEnd(); return; }
    danceShow();
  }
}
function danceEnd() {
  const hits = dance.hits, M = dance.M; dance = null; $('danceBar').hidden = true;
  maya.L.armL.rotation.x = maya.L.armR.rotation.x = 0; maya.g.position.y = SCH.y + 1.25;
  love(hits >= 6 ? 2 : 1); score += hits * 40;
  startShots([
    { dur: 3, cap: ['Maya', hits >= 6 ? 'Okay. You can DANCE. Who knew?' : hits >= 3 ? 'That was... enthusiastic. I loved it.' : 'You really were not kidding about the robot thing. Ha!'], cam: k => [M.clone().add(new V3(-1, 1.2, 4.5)), M.clone().add(new V3(-1, 0.6, 0))] },
    { dur: 2.4, cap: ['', '*BZZT* *BZZT*'], enter: () => textFrom('ned', 'The Collector is robbing the city bank RIGHT NOW. Armored van heading downtown. GO GO GO!'), cam: k => [M.clone().add(new V3(-3.5, 1, 1.5)), M.clone().add(new V3(-2, 0.7, 0))] },
    { dur: 3.4, cap: ['Maya', storyReveal ? 'Go. Save the city. Then come back and finish this dance, hero.' : "...You have to go, don't you? It's okay. Go. Just come back."], cam: k => [M.clone().add(new V3(-0.8, 0.9, 2.4 - k * 0.2)), M.clone().setY(M.y + 0.75)] }
  ], () => {
    if (!suitOn) { setSuitOn(true); burst(P.pos, 24, 6, 0xe3262f); }
    gear.shooters = true; saveGear();
    storySet('chase'); banner("New quest: Catch the Collector's van!");
  });
}
// the armored van drives a route through the streets; stay close to web it up
function spawnChase() {
  const path = [], start = pickSite(APT.spawn, 120, 260);
  let i = Math.round((start.x + HALF) / PITCH), j = Math.round((start.z + HALF) / PITCH), pi = -1, pj = -1;
  path.push(new V3(-HALF + i * PITCH, 0, -HALF + j * PITCH));
  for (let n = 0; n < 18; n++) {
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 1 && a <= N - 1 && b >= 1 && b <= N - 1 && !(a === pi && b === pj));
    const [ni, nj] = pickOf(opts); pi = i; pj = j; i = ni; j = nj; path.push(new V3(-HALF + i * PITCH, 0, -HALF + j * PITCH));
  }
  const mesh = new THREE.Mesh(carGeo('van', 0x23262c).g, new THREE.MeshLambertMaterial({ vertexColors: true })); mesh.castShadow = true;
  mesh.position.copy(path[0]); scene.add(mesh); story.props.push(mesh);
  story.chase = { path, seg: 0, u: 0, mesh, k: 0, started: false };
}
function updateChase(dt) {
  const ch = story.chase, m = ch.mesh;
  const d = Math.hypot(P.pos.x - m.position.x, P.pos.z - m.position.z);
  if (!ch.started) { if (d < 90 && !P.inside) { ch.started = true; sfx('scanner'); banner('Catch the van! Stay close to web it up'); } return; }
  const a = ch.path[ch.seg], b = ch.path[ch.seg + 1], len = a.distanceTo(b);
  ch.u += 16 * dt / len;
  if (ch.u >= 1) { ch.u = 0; ch.seg++; if (ch.seg >= ch.path.length - 1) { ch.seg = 0; ch.started = false; ch.k = 0; m.position.copy(ch.path[0]); banner('They got away! The van is circling back...'); $('sneakHud').hidden = true; return; } }
  const a2 = ch.path[ch.seg], b2 = ch.path[ch.seg + 1];
  m.position.lerpVectors(a2, b2, ch.u); m.rotation.y = Math.atan2(b2.x - a2.x, b2.z - a2.z);
  const close = d < 11 && P.pos.y < 22;
  ch.k = clamp(ch.k + (close ? dt / 3 : -dt / 6), 0, 1);
  sneakHud(close ? 'go' : 'warn', `Web the van: ${Math.round(ch.k * 100)}%`, close ? 'Stay close!' : 'Get closer to the van!');
  if (ch.k >= 1) {
    $('sneakHud').hidden = true;
    const S = m.position.clone(); ch.done = true;
    for (let k = 0; k < 6; k++) burst(S.clone().add(new V3(rnd(-2, 2), 2, rnd(-3, 3))), 6, 4, 0xeef1ff);
    startShots([
      { dur: 2.6, cap: ['You', 'End of the line! Everybody out.'], enter: () => { shake = 0.8; sfx('splat'); }, cam: k => [S.clone().add(new V3(6 - k, 3, 6)), S.clone().setY(1.5)] }
    ], () => {
      story.chase = null;
      spawnSite(S, 4, 0x3a3a40, ['', '', ''], () => {
        textFrom('maya', 'Dad says he found something about the Collector. He wants to talk to the spider. Coffee shop on the corner. 😬', [{ label: 'On my way.', reply: 'Be careful!' }]);
        storySet('reyes'); banner("New quest: Talk to Maya's dad");
      });
      story.site.started = true;
      for (const t of story.site.c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); }
      banner('The Collector\'s goons jump out!');
    });
  }
}
function graduationScene() {
  const Y = SCH.y, G = new V3(SCH.x + 16, Y + 1.25, SCH.z + 12), crowd = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    const f = makeFigure({ body: pickOf(SHIRTS2), legs: pickOf(PANTS2), head: pickOf(SKINS), boots: 0x111111 });
    f.g.position.set(SCH.x + 7 + c * 3.2, Y + 1.25, SCH.z + 17 + r * 2.4); f.g.rotation.y = Math.PI; scene.add(f.g); crowd.push(f.g);
  }
  const mom = mayS.momGone ? makeFigure({ body: 0x8a6fd1, legs: 0x5a5a66, head: 0xe8c4a6, boots: 0x4a3a2a, hair: 0xd6d6dc, hairStyle: 'bun' }) : makeFigure({ body: 0xc95a8a, legs: 0x2a2e36, head: 0xe0b08a, boots: 0x111111, hair: 0x5a3a22, hairStyle: 'long' });
  mom.g.position.set(SCH.x + 26, Y + 1.25, SCH.z + 19); mom.g.rotation.y = Math.PI; scene.add(mom.g); crowd.push(mom.g);
  const pr = SCH.principal.g.position.clone(), prRy = SCH.principal.g.rotation.y;
  SCH.principal.g.position.set(G.x, Y + 1.25, SCH.z + 7); SCH.principal.g.rotation.y = 0;
  P.pos.set(SCH.x + 13, Y + 1.25, SCH.z + 14.6); P.face.set(0, 0, -1); P.vel.set(0, 0, 0);
  placeMaya('grad', new V3(SCH.x + 16.2, Y + 1.25, SCH.z + 14.6), Math.PI);
  ned.g.position.set(SCH.x + 19.4, Y + 1.25, SCH.z + 14.6); ned.g.rotation.y = Math.PI; ned.L.legL.rotation.x = ned.L.legR.rotation.x = 0; nedAt = 'grad';
  const notes = Object.values(notebook).reduce((a, b) => a + b.length, 0);
  startShots([
    { dur: 3.4, cap: ['Principal', 'Welcome, everyone, to our end-of-year ceremony. What a year it has been for this city.'], cam: k => [new V3(G.x + 2, Y + 2.6, SCH.z + 11 - k * 0.5), SCH.principal.g.position.clone().setY(Y + 2.2)] },
    { dur: 3.6, cap: ['Principal', 'This year\'s Spirit Award goes to two students who never gave up. Even during a blackout. Danny... and you!'], enter: () => sfx('win'), cam: k => [new V3(G.x - 6, Y + 4, SCH.z + 20), new V3(G.x, Y + 1.5, SCH.z + 12)] },
    { dur: 3.6, cap: ['Danny', 'I just want to thank my best friend. For being my best friend. That is it. That is the speech. ...Also, hi Mom!'], cam: k => [ned.g.position.clone().add(new V3(0.8, 0.9, -2.4 + k * 0.2)), ned.g.position.clone().setY(Y + 2)] },
    { dur: 2.8, cap: mayS.momGone ? ['Aunt Rose', "That's my kiddo! WOOO! ...Your mom would be SO proud. I know I am."] : ['Mom', "That's my kid! WOOO! ...Sorry. I'm so proud."], cam: k => [mom.g.position.clone().add(new V3(-1.2, 0.9, -2.4)), mom.g.position.clone().setY(Y + 2)] },
    { dur: 3.6, cap: ['Maya', storyReveal ? "Hero of the city AND Spirit Award? Don't let it go to your head... partner." : "Spirit Award, huh? You're full of surprises. I'm going to figure you out one day."], cam: k => [maya.g.position.clone().add(new V3(0.8, 0.9, -2.4 + k * 0.2)), maya.g.position.clone().setY(Y + 2)] },
    { dur: 3.4, cap: ['You', storyLove >= 10 ? "Thanks, Maya. ...Wanna get pizza after this? Like, forever?" : 'Thanks, everyone. Seriously.'], cam: k => [P.pos.clone().add(new V3(0.8, 0.9, -2.4 + k * 0.2)), P.pos.clone().setY(Y + 2)] },
    { dur: 5, cap: ['', `THE END. Crimes stopped: ${crimesDone} · Notes taken: ${notes} · Maya ♥ ${storyLove}. Thanks for playing! (The city still needs you...)`], cam: k => [new V3(G.x + 10 + k * 6, Y + 5 + k * 2, SCH.z + 24), new V3(G.x, Y + 1.5, SCH.z + 13)] }
  ], () => {
    for (const g of crowd) scene.remove(g);
    SCH.principal.g.position.copy(pr); SCH.principal.g.rotation.y = prRy; nedAt = '';
    score += 2500; sfx('win'); storySet('end'); banner('STORY COMPLETE! Free roam unlocked forever');
  });
}
function act2Quest(list, inSch, schoolPos) {
  const s = storyStep, add = (title, detail, pos, lift, extra) => list.push(Object.assign({ id: 'story', title, detail, pos, lift: lift || 5 }, extra || {}));
  if (s === 'fair') add('Science fair project', 'Meet Danny in the school computer lab', schoolPos(SCH.nedLab), inSch ? 2.6 : 5, { inner: inSch });
  if ((s === 'blackout' || s === 'nedrescue') && story.c) add(s === 'blackout' ? 'Stop the substation robbery' : 'Rescue Danny!', `${story.c.thugs.filter(t => !t.down).length} goons`, story.S, 6);
  if (s === 'coils' && story.coils) {
    const left = story.coils.filter(c => !c.got); let best = left[0];
    for (const c of left) if (c.p.distanceTo(P.pos) < best.p.distanceTo(P.pos)) best = c;
    if (best) add(`Find the stolen power coils (${5 - left.length}/5)`, 'Glowing blue on the rooftops', best.p, 3);
  }
  if ((s === 'livewire' || s === 'collector') && story.boss) add(s === 'livewire' ? 'Stop Live Wire' : 'Stop the Collector at Crown Tower', story.fight ? `Beat ${story.bossName}!` : 'Get to the roof', new V3(story.cx, story.y, story.cz), 8, { noMarker: !!story.fight });
  if (s === 'dance') { const d = DOORS.find(dd => SHOPS[dd.k][3] === 'clothes'); if (d) add('Get a homecoming outfit', `${SHOPS[d.k][0]} · ${hearts()}`, new V3(d.x, 0, d.z)); }
  if (s === 'dance2') add('Homecoming dance', suitOn ? 'No masks at homecoming! Change first' : `Maya is waiting in the school gym · ${hearts()}`, schoolPos(maya.g.position), inSch ? 2.6 : 5, { inner: inSch });
  if (s === 'chase' && story.chase) add("Catch the Collector's van", story.chase.started ? 'Stay close to web it up!' : 'Somewhere in the city', story.chase.mesh.position, 4);
  if (s === 'chase' && !story.chase && story.c) add("Beat the Collector's goons", `${story.c.thugs.filter(t => !t.down).length} left`, story.S, 6);
  if (s === 'reyes' && story.npc) add("Talk to Maya's dad", 'Outside the coffee shop', story.npc.f.g.position, 3);
  if (s === 'final' && story.bosses) add('FINAL BATTLE: Crown Tower', story.fight ? `${story.bosses.filter(b => !b.down).length} villains left` : 'All three villains are waiting on the roof', new V3(story.cx, story.y, story.cz), 8, { noMarker: !!story.fight });
  if (s === 'graduation') add('End-of-year ceremony', 'Head to the school', schoolPos(new V3(SCH.x + 16, SCH.y, SCH.z + 12)), inSch ? 2.6 : 5, { inner: inSch });
}
function updateAct2(dt) {
  const s = storyStep;
  if (story.site && !story.site.started && !cut && !P.inside && Math.hypot(P.pos.x - story.site.S.x, P.pos.z - story.site.S.z) < 45 && P.pos.y < 120) siteIntro();
  if (s === 'coils' && story.coils) for (const c of story.coils) {
    if (c.got) continue;
    c.g.rotation.y += dt * 2; c.g.children[0].position.y = Math.sin(time * 3) * 0.2;
    if (c.p.distanceTo(P.pos) < 4) {
      c.got = true; scene.remove(c.g); sfx('win'); burst(c.p, 20, 6, 0x5fd3ff);
      const n = story.coils.filter(x => x.got).length;
      if (n < 5) textFrom('ned', pickOf([`Coil ${n} of 5! You're a natural.`, `${n} down! They're still warm. Is that bad? That sounds bad.`, `Got it! ${5 - n} to go.`]));
      else {
        textFrom('ned', 'ALL FIVE! I traced where they were headed. Live Wire is on the roof of the second-tallest building. Go get her!');
        storySet('livewire'); banner('New quest: Stop Live Wire');
      }
    }
  }
  if ((s === 'livewire' || s === 'collector') && story.boss && !story.started && !cut && !P.inside && Math.hypot(P.pos.x - story.cx, P.pos.z - story.cz) < 60) {
    if (s === 'livewire') bossIntro(['The Eastside Power Station. Every transformer is screaming. She has been charging up all night.', ['Live Wire', 'The Baron paid me to keep the lights off. Now? I do it for FUN.'], 'Hey, sparky. Turn the city back on.', ['Live Wire', 'Let me show you a shocking good time!']]);
    else bossIntro(['Crown Tower. Again. This time it belongs to the Collector.', ['The Collector', 'Welcome, spider. The Baron worked for me. Live Wire worked for me. I collect rare things... including cities.'], 'Do you collect jail cells? Because you are about to get one.', ['The Collector', 'Such a rare specimen. You will look lovely behind glass.']]);
    story.onBossDown = s === 'livewire'
      ? () => bossOutro([['Live Wire', "Ugh... you think the Baron was the top? You haven't met the Collector..."], ['You', 'Lights back on, everybody.'], 'The power comes back on... but Live Wire zaps into the power lines and escapes!'], () => {
          blackout = false; score += 2000; storySet('dance'); banner('LIVE WIRE DEFEATED! +2000');
          setTimeout(() => textFrom('maya', "Lights are back on! So... homecoming dance is Saturday. Are you going to ask me or what? 😄", [{ label: 'Maya, will you go to homecoming with me?', reply: 'YES. Obviously. Get something nice to wear!', fn: () => love(2) }, { label: 'Only if you save me a dance.', reply: 'Deal. Now go get an outfit, hero.', fn: () => love(1) }]), 2500);
        })
      : () => bossOutro([['The Collector', 'My... collection...'], ['You', 'You can collect your thoughts in a cell.'], 'A smoke bomb! The Collector vanishes... and he is not alone.'], () => {
          score += 4000; storySet('loss'); banner('THE COLLECTOR ESCAPED!');
          setTimeout(() => textFrom('ned', 'DUDE. The Collector got into my laptop before we stopped his goons. He knows where you LIVE. He is heading to your building. Your MOM is home!! GO!!!'), 2500);
          return;
          setTimeout(() => { textFrom('ned', 'DUDE. YOU DID IT. Also: end-of-year ceremony at school. You are getting an award. Do NOT be late!'); setTimeout(() => textFrom('maya', "I watched the whole thing from the news chopper feed. You were amazing. See you at the ceremony? ❤️", [{ label: 'Wouldn\'t miss it.', reply: '❤️', fn: () => love(1) }]), 1800); }, 2500);
        });
  }
  if (s === 'chase' && story.chase && !story.chase.done && !cut) updateChase(dt);
  if (s === 'final' && story.bosses && !story.started) { const fd = Math.hypot(P.pos.x - story.cx, P.pos.z - story.cz); if (fd > 110 || P.inside) story.away = true; if (story.away && !cut && !P.inside && fd < 60) finalIntro(); }
}

/* ---------- Early chapters (before the Baron): training, a stuck cat, a purse snatcher, the first crew ---------- */
let preStep = 'locked', pre = { props: [] };
try { preStep = localStorage.getItem('thwip-pre') || 'locked'; } catch (e) {}
function preSet(s) { preStep = s; try { localStorage.setItem('thwip-pre', s); } catch (e) {} preEnter(); }
function preClear() {
  for (const m of pre.props) scene.remove(m);
  if (pre.cat && pre.cat.parent) pre.cat.parent.remove(pre.cat);
  pre = { props: [] };
}
// optional side quest: Danny's ring course
let ringsState = 'todo';
try { const rs = localStorage.getItem('thwip-rings'), ps = localStorage.getItem('thwip-pre'); ringsState = rs || (ps && ps !== 'locked' && ps !== 'train' ? 'done' : 'todo'); } catch (e) {}
const ringObjs = [];
function ringsSet(v) { ringsState = v; try { localStorage.setItem('thwip-rings', v); } catch (e) {} ringsEnter(); }
function ringsEnter() {
  for (const r of ringObjs) scene.remove(r.m);
  ringObjs.length = 0;
  if (ringsState !== 'todo' || originStep !== 'done') return;
  {
    // rings hang over street intersections, leading from home toward the park
    let i = Math.round((APT.spawn.x + HALF) / PITCH), j = Math.round((APT.spawn.z + HALF) / PITCH);
    const ti = 13, tj = 4;
    ringObjs.length = 0;
    for (let n = 0; n < 6; n++) {
      const pi = i, pj = j;
      if ((n % 2 === 0 && i !== ti) || j === tj) i += Math.sign(ti - i) || 1; else j += Math.sign(tj - j) || 1;
      i = clamp(i, 1, N - 1); j = clamp(j, 1, N - 1);
      const p = new V3(-HALF + i * PITCH, 20 + (n % 3) * 6, -HALF + j * PITCH);
      const m = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.35, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffc24d }));
      m.position.copy(p); m.rotation.y = Math.atan2(i - pi, j - pj); scene.add(m);
      ringObjs.push({ m, p, done: false });
    }
  }
}
function preReset() {
  if (preStep === 'locked' && originStep === 'done') preStep = baronStep !== 'none' || baronDone ? 'done' : 'cat';
  if (preStep === 'train') preStep = 'cat';
  preEnter(); ringsEnter();
}
// push a spot out of any building it landed in (people spawned near blocks)
function freeSpot(p) {
  const q = p.clone(), v = new V3();
  for (let i = 0; i < 6; i++) collide(q, v, R);
  q.y = Math.max(R, Math.min(q.y, p.y)); return q;
}
function preFigure(look, pos, ry) {
  const f = makeFigure(look); f.g.position.copy(pos.y < 5 ? freeSpot(pos) : pos); f.g.rotation.y = ry || 0; scene.add(f.g); pre.props.push(f.g); return f;
}
function preEnter() {
  preClear();
  const s = preStep;
  if (s === 'train') {
    // (old saves) training is optional now: go straight to the cat
  } else if (s === 'cat') {
    const roofs = buildings.filter(b => !b.apt && b.y0 < 1 && b.h > 12 && b.h < 40 && b.maxX - b.minX >= 10 && Math.hypot((b.minX + b.maxX) / 2 - APT.spawn.x, (b.minZ + b.maxZ) / 2 - APT.spawn.z) > 50);
    let b = roofs[0], bd = Infinity;
    for (const r of roofs) { const dd = Math.hypot((r.minX + r.maxX) / 2 - APT.spawn.x, (r.minZ + r.maxZ) / 2 - APT.spawn.z); if (dd < bd) { bd = dd; b = r; } }
    const cz = (b.minZ + b.maxZ) / 2;
    const cat = new THREE.Group();
    const fur = imat(0xe08a3a), dark = imat(0x2a1a10);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), fur); body.scale.set(1, 0.8, 1.5); cat.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), fur); head.position.set(0, 0.35, 0.55); cat.add(head);
    for (const sx of [-0.13, 0.13]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4), fur); ear.position.set(sx, 0.62, 0.55); cat.add(ear); const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), dark); eye.position.set(sx * 0.8, 0.4, 0.8); cat.add(eye); }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.8, 6), fur); tail.position.set(0, 0.35, -0.65); tail.rotation.x = -0.8; cat.add(tail);
    cat.position.set(b.minX + 1.2, b.h + 0.45, cz); scene.add(cat); pre.cat = cat; pre.catHome = cat.position.clone();
    // stand on the sidewalk of the street west of the building, like the pedestrians do
    const sx = -HALF + Math.round((b.minX + HALF) / PITCH) * PITCH, walkX = b.minX > sx ? sx + STREET / 2 - 1.6 : sx - STREET / 2 + 1.6;
    const owner = preFigure({ body: 0x9a5fd0, legs: 0x3a3a44, head: 0xe0b08a, boots: 0x333333, hair: 0xcccccc, hairStyle: 'bun' }, new V3(walkX, R, clamp(cz, b.minZ + 1, b.maxZ - 1)), b.minX > sx ? Math.PI / 2 : -Math.PI / 2);
    pre.npc = { f: owner, name: 'Mrs. Chen', talk: talkCatOwner };
  } else if (s === 'thief') {
    const start = pickSite(APT.spawn, 60, 160);
    let i = Math.round((start.x + HALF) / PITCH), j = Math.round((start.z + HALF) / PITCH), pi = -1, pj = -1;
    const path = [new V3(-HALF + i * PITCH + 7, 0, -HALF + j * PITCH + 7)];
    for (let n = 0; n < 12; n++) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 1 && a <= N - 1 && b >= 1 && b <= N - 1 && !(a === pi && b === pj));
      const [ni, nj] = pickOf(opts); pi = i; pj = j; i = ni; j = nj; path.push(new V3(-HALF + i * PITCH + 7, 0, -HALF + j * PITCH + 7));
    }
    const f = preFigure({ body: 0x2a2e36, legs: 0x1e2030, head: 0xc89a7a, boots: 0x111111, hairStyle: 'bald' }, path[0].clone().setY(R), 0);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), imat(0x2a2e36)); hood.position.y = 1.1; f.g.add(hood);
    const purse = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.15), imat(0xc9302c)); purse.position.set(0, -0.95, 0.1); f.L.armL.add(purse);
    pre.thief = { f, path, seg: 0, u: 0, started: false };
    const victim = preFigure({ body: 0x2a9d8f, legs: 0x26324a, head: 0x8d5e3c, boots: 0xf2f2f2, hairStyle: 'long' }, path[0].clone().add(new V3(-3, R, 2)), 0);
    victim.L.armL.rotation.x = victim.L.armR.rotation.x = Math.PI - 0.3;
  } else if (s === 'crew') {
    const shop = DOORS.find(d => SHOPS[d.k][0] === 'ELECTRONICS');
    const S = shop ? pickSite(new V3(shop.x, 0, shop.z), 0, 40) : pickSite(APT.spawn, 80, 180);
    spawnSite(S, 5, 0x1c1c24, [['Thug', 'Grab the laptops! The boss wants them by midnight.'], ['Thug', 'Hey, is that the web guy from the news?'], 'In the flesh. Well, in the spandex.'], crewOutro);
  }
}
function talkCatOwner() {
  if (pre.carrying) {
    say('Mrs. Chen', 'BISCUIT! My baby! Oh, thank you, thank you! Here, take this, I insist.', [{ label: 'Happy to help!', fn: () => {} }]);
    dlg.onClose = () => {
      if (preStep !== 'cat') return;
      P.cash += 20; score += 300; sfx('win'); banner('Cat rescued! +$20 · +300');
      preSet('thief');
      setTimeout(() => textFrom('ned', 'A CAT RESCUE? Dude, you are officially a hero. Also, scanner says a purse snatcher is running loose near you. Go!', [{ label: 'On it.', reply: 'Run, run, swing!' }]), 1500);
    };
    return;
  }
  say('Mrs. Chen', "Oh! Are you the hero from the news? My cat Biscuit chased a pigeon up onto that roof and now he won't come down!", [{ label: "I'll get him.", fn: () => {} }]);
}
function crewOutro() {
  const S = story.site.S, L = P.pos.clone(), c = story.site.c, t = c.thugs[0], T = t.pos.clone();
  startShots([
    { dur: 3, cap: ['Thug', "You don't know who you're messing with, bug. The Baron is gonna squash you flat."], cam: k => [T.clone().add(new V3(2, 0.6, 2.2 - k * 0.2)), T.clone().setY(0.8)] },
    { dur: 3, cap: ['You', "The Baron? ...What's this? A gold card with a little crown on it."], enter: () => { P.vel.set(0, 0, 0); }, cam: k => [L.clone().add(new V3(1.6, 0.8, 2 - k * 0.2)), L.clone().setY(L.y + 0.6)] },
    { dur: 2.4, cap: ['', 'Someone is running every crime in this city.'], cam: k => [new V3(S.x, 3 + k * 40, S.z + 8 + k * 20), S.clone()] }
  ], () => {
    score += 500; preSet('done');
    baronTip();
  });
}
function updatePre(dt) {
  if (cut || state !== 'play') return;
  if (ringsState === 'todo' && ringObjs.length) {
    for (const r of ringObjs) {
      if (r.done) { r.m.material.opacity = Math.max(0, (r.m.material.opacity || 1) - dt); continue; }
      r.m.rotation.z += dt * 0.6;
      if (r.p.distanceTo(P.pos) < 4.4) {
        r.done = true; r.m.material = new THREE.MeshBasicMaterial({ color: 0x39ff88, transparent: true, opacity: 1 }); sfx('trick'); burst(r.p, 16, 8, 0x39ff88);
        const n = ringObjs.filter(x => x.done).length;
        if (n < ringObjs.length) pop(`Ring ${n} of ${ringObjs.length}!`);
        else {
          score += 400; P.cash += 10; banner('Training complete! +400 · +$10'); sfx('win');
          setTimeout(() => { ringsSet('done'); sideDone('rings'); textFrom('ned', 'ALL SIX RINGS. That was SICK. You are officially trained. By me. You are welcome.'); }, 1200);
        }
      }
    }
  }
  if (preStep === 'cat' && pre.cat && !pre.carrying) {
    pre.cat.rotation.y = Math.sin(time * 1.5) * 0.6;
    if (pre.cat.position.distanceTo(P.pos) < 3.2) {
      pre.carrying = true; scene.remove(pre.cat); hero.L.armL.add(pre.cat); pre.cat.position.set(0, -1, 0.35); pre.cat.rotation.set(0, 0, 0); pre.cat.scale.setScalar(0.8);
      sfx('trick'); banner('Got Biscuit! Bring him back to Mrs. Chen');
    }
  }
  if (preStep === 'thief' && pre.thief) {
    const th = pre.thief, g = th.f.g, d = Math.hypot(P.pos.x - g.position.x, P.pos.z - g.position.z);
    if (!th.started) { if (d < 50 && !P.inside) { th.started = true; banner('Catch the purse snatcher!'); sfx('scanner'); } return; }
    const a = th.path[th.seg], b = th.path[th.seg + 1];
    th.u += 11.5 * dt / a.distanceTo(b);
    if (th.u >= 1) { th.u = 0; th.seg++; if (th.seg >= th.path.length - 1) { th.seg = 0; th.started = false; g.position.copy(th.path[0]).setY(R); banner('He got away! He doubled back to the start...'); return; } }
    const a2 = th.path[th.seg], b2 = th.path[th.seg + 1];
    g.position.lerpVectors(a2, b2, th.u).setY(R); g.rotation.y = Math.atan2(b2.x - a2.x, b2.z - a2.z);
    th.f.L.legL.rotation.x = Math.sin(time * 14) * 0.8; th.f.L.legR.rotation.x = -th.f.L.legL.rotation.x; th.f.L.armR.rotation.x = -th.f.L.legL.rotation.x;
    if (d < 3.2 && P.pos.y < 6) {
      pre.thief = null; const T = g.position.clone();
      const blob = new THREE.Mesh(webBlobGeo, webBlobMat); blob.scale.set(0.85, 1.35, 0.6); blob.position.y = 0.2; th.f.g.add(blob);
      th.f.L.legL.rotation.x = th.f.L.legR.rotation.x = 0;
      startShots([
        { dur: 2.6, cap: ['You', "I'll take that. Purses are not a cardio workout."], enter: () => { shake = 0.4; sfx('splat'); }, cam: k => [T.clone().add(new V3(3 - k, 1.2, 3)), T.clone().setY(1)] },
        { dur: 2.4, cap: ['Thief', "Aw, man. Stuck to the sidewalk. Again."], cam: k => [T.clone().add(new V3(1.2, 0.6, 2)), T.clone().setY(1.6)] }
      ], () => {
        score += 400; P.cash += 15; sfx('win'); banner('Thief caught! +$15 · +400');
        preSet('crew');
        setTimeout(() => textFrom('ned', 'Okay, this one is serious. A whole crew is robbing the electronics store. They look organized. Like, matching-jackets organized.', [{ label: "I'm going.", reply: 'Be careful, man!' }]), 1500);
      });
    }
  }
}
function preQuest(list) {
  const add = (title, detail, pos, lift) => list.push({ id: 'pre', title, detail, pos, lift: lift || 5 });
  if (preStep === 'cat' && pre.npc) add(pre.carrying ? 'Bring Biscuit back to Mrs. Chen' : 'Rescue the cat from the roof', pre.carrying ? 'She is waiting on the sidewalk' : 'Biscuit is on the edge of the roof', pre.carrying ? pre.npc.f.g.position : pre.cat.position, 3);
  if (preStep === 'thief' && pre.thief) add('Catch the purse snatcher', pre.thief.started ? 'He is fast! Cut him off' : 'Near the red marker', pre.thief.f.g.position, 3);
  if (preStep === 'crew' && story.site && story.c) add('Stop the electronics store robbery', `${story.c.thugs.filter(t => !t.down).length} robbers`, story.S, 6);
}

/* ---------- Homework: assigned after class, done at your desk (or the library), turned in next class ---------- */
let homework = [];
try { homework = JSON.parse(localStorage.getItem('thwip-hw') || '[]'); } catch (e) {}
function saveHw() { try { localStorage.setItem('thwip-hw', JSON.stringify(homework)); } catch (e) {} }
// your own desk against the back wall, between the bed and Danny's computer
const HW_DESK = new V3(APT.spawn.x - 3, APT.bedPos.y, APT.bedPos.z - 2.6 + 2.5);
{
  const d = new THREE.Group(), wood = imat(0x6a4530);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.2), wood); top.position.y = 0; d.add(top);
  for (const [x, z] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), wood); l.position.set(x, -0.55, z); d.add(l); }
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.7, 8), imat(0x2a2e36)); lamp.position.set(0.9, 0.4, -0.3); d.add(lamp);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.3, 10), imat(0xffe2a0, true)); shade.position.set(0.9, 0.8, -0.3); d.add(shade);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.45), imat(pickOf(PRODUCT))); b.position.set(-0.6, 0.12 + i * 0.12, -0.2); d.add(b); }
  d.position.set(HW_DESK.x, HW_DESK.y - 0.1, HW_DESK.z - 1.5); scene.add(d);
  addSolid(HW_DESK.x - 1.2, HW_DESK.z - 2.1, 2.4, 1.2, HW_DESK.y - 1.25, HW_DESK.y - 0.05, null);
}
function assignHomework(L) {
  if (homework.filter(h => !h.turned).length >= 3) return;
  const qs = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 3).map(i => L.lesson.lines[i]);
  homework.push({ k: L.k, title: L.lesson.title, qs, day: dayNum, done: false, right: 0 });
  saveHw();
  setTimeout(() => banner(`Homework: ${SUBJECT_NAMES[L.k]} worksheet. Do it at your desk or the library`), 2600);
}
const hwTodo = () => homework.find(h => !h.done);
function doHomework() {
  const h = hwTodo();
  if (!h) { say('You', homework.length ? 'All my homework is done. Look at me, being responsible.' : 'No homework right now. Nice.', [{ label: 'Okay' }]); return; }
  let right = 0, finished = false;
  const name = `${SUBJECT_NAMES[h.k]} homework`;
  const ask = n => {
    if (n >= h.qs.length) {
      say(name, 'Last question: In one sentence, what was the most important thing you learned?', [
        { label: `"${h.qs[0][0]}"`, fn: () => finish(1) },
        { label: '"Stuff. I learned stuff."', fn: () => finish(0) },
        { label: '"That I should take better notes."', fn: () => finish(0) }
      ]);
      return;
    }
    const [sent, key, d1, d2] = h.qs[n], noted = (notebook[h.k] || []).some(x => x.k === key);
    say(name, `Question ${n + 1} of ${h.qs.length}. Fill in the blank: "${sent.replace(key, '_____')}"${noted ? '  (It is in your notes!)' : ''}`,
      [key, d1, d2].sort(() => Math.random() - 0.5).map(o => ({ label: o + (noted && o === key ? ' ✎' : ''), fn: () => { if (o === key) right++; ask(n + 1); } })));
  };
  const finish = bonus => {
    finished = true; h.done = true; h.right = right + bonus; saveHw(); sideDone('homework');
    fading = true; $('fade').style.opacity = 1;
    setTimeout(() => { dayT = Math.min(0.97, dayT + 1 / 24); $('fade').style.opacity = 0; fading = false; banner(`Homework done! ${h.right}/${h.qs.length + 1} · Turn it in next class`); sfx('trick'); }, 600);
  };
  dlg.onClose = () => { if (!finished && !dlg.open) banner('Homework saved for later'); };
  ask(0);
}
// collected at the start of the next class
function turnInHomework() {
  const due = homework.filter(h => h.day < dayNum && !h.turned);
  if (!due.length) return null;
  let pts = 0, missing = 0, good = 0;
  for (const h of due) { h.turned = true; if (h.done) { pts += 30 + h.right * 25; good++; } else { missing++; pts -= 40; } }
  homework = homework.filter(h => !h.turned); saveHw();
  score = Math.max(0, score + pts);
  return { pts, missing, good };
}
/* ---------- Shorts: little vertical videos to scroll through on the phone ---------- */
const stickFig = (g, x, y, s, pose, col) => {
  g.strokeStyle = col || '#1a1a1a'; g.lineWidth = 3 * s; g.lineCap = 'round';
  g.beginPath(); g.arc(x, y - 34 * s, 8 * s, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(x, y - 26 * s); g.lineTo(x, y - 6 * s);
  g.moveTo(x, y - 20 * s); g.lineTo(x + pose[0] * s, y + pose[1] * s); g.moveTo(x, y - 20 * s); g.lineTo(x + pose[2] * s, y + pose[3] * s);
  g.moveTo(x, y - 6 * s); g.lineTo(x + pose[4] * s, y + 12 * s); g.moveTo(x, y - 6 * s); g.lineTo(x + pose[5] * s, y + 12 * s); g.stroke();
};
const skyline = (g, W, H, base, col) => { g.fillStyle = col; for (let i = 0; i < 9; i++) { const w = W / 9, h = 60 + ((i * 53) % 90); g.fillRect(i * w, base - h, w - 3, h); } };
const SHORTS = [
  { ch: '@cityhero_fan', cap: 'HE SWUNG RIGHT OVER MY BUS 😱😱', likes: 48200, draw: (g, t, W, H) => {
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#6fb6ff'); sky.addColorStop(1, '#d8ecff'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    skyline(g, W, H, H - 90, '#7b8aa6'); g.fillStyle = '#555'; g.fillRect(0, H - 90, W, 90);
    const bx = ((t * 40) % (W + 120)) - 120; g.fillStyle = '#f5c518'; g.fillRect(bx, H - 140, 120, 50); g.fillStyle = '#2a3a5a'; for (let i = 0; i < 4; i++) g.fillRect(bx + 8 + i * 28, H - 132, 20, 16);
    const a = Math.sin(t * 1.6) * 1.1, ax = W / 2, ay = 40, L = 170, hx = ax + Math.sin(a) * L, hy = ay + Math.cos(a) * L;
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = '#d8202a'; g.beginPath(); g.arc(hx, hy + 8, 9, 0, Math.PI * 2); g.fill(); g.fillRect(hx - 7, hy + 14, 14, 18); g.fillStyle = '#2350c8'; g.fillRect(hx - 7, hy + 30, 14, 14);
    g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText('POV: you are on the bus', W / 2, H - 20);
  } },
  { ch: '@cats_daily', cap: 'cat vs cucumber (he did NOT see it coming)', likes: 912000, draw: (g, t, W, H) => {
    g.fillStyle = '#f2e6d0'; g.fillRect(0, 0, W, H); g.fillStyle = '#c9a26a'; g.fillRect(0, H * 0.65, W, H);
    const jump = t > 3 && t < 4.4 ? Math.sin((t - 3) / 1.4 * Math.PI) * 120 : 0, cx = W / 2 - 20, cy = H * 0.65 - 30 - jump;
    g.fillStyle = '#e08a3a'; g.beginPath(); g.ellipse(cx, cy, 40, 28, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + 36, cy - 22, 20, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(cx + 24, cy - 36); g.lineTo(cx + 28, cy - 56); g.lineTo(cx + 36, cy - 40); g.moveTo(cx + 40, cy - 40); g.lineTo(cx + 48, cy - 56); g.lineTo(cx + 52, cy - 36); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(cx + 32, cy - 24, jump ? 5 : 3, 0, 7); g.arc(cx + 44, cy - 24, jump ? 5 : 3, 0, 7); g.fill();
    if (t > 2) { const kx = Math.max(cx - 40, W + 40 - (t - 2) * 260); g.fillStyle = '#3c8a3a'; g.beginPath(); g.ellipse(kx, H * 0.65 - 10, 34, 9, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#1a1a1a'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(jump ? 'AAAAAAAA' : 'just vibing...', W / 2, 60);
  } },
  { ch: '@nedcodes', cap: 'I built a robot that opens doors (almost) #robotics', likes: 312, draw: (g, t, W, H) => {
    g.fillStyle = '#2a2e3a'; g.fillRect(0, 0, W, H); g.fillStyle = '#6a4530'; const open = t > 6 ? Math.min(1, (t - 6) * 2) : 0; g.fillRect(W - 110, 120, 90 * (1 - open * 0.6), 230);
    g.fillStyle = '#ffcc33'; g.beginPath(); g.arc(W - 40 - open * 50, 240, 6, 0, 7); g.fill();
    const rx = 60 + Math.min(t, 4) * 15, wob = Math.sin(t * 9) * 8; g.fillStyle = '#9aa0a8'; g.fillRect(rx, 260, 70, 70); g.fillRect(rx + 15, 220, 40, 40);
    g.fillStyle = '#2ad1ff'; g.fillRect(rx + 22, 232, 8, 8); g.fillRect(rx + 40, 232, 8, 8);
    g.strokeStyle = '#9aa0a8'; g.lineWidth = 8; g.beginPath(); g.moveTo(rx + 70, 280); g.lineTo(rx + 120, 250 + wob); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText(t > 6 ? 'IT WORKED!!! (kind of)' : 'come on buddy...', W / 2, 60);
  } },
  { ch: '@pizzalab', cap: '60 second pizza 🍕 (do not try at home)', likes: 77100, draw: (g, t, W, H) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, W, H); const cx = W / 2, cy = H / 2;
    g.fillStyle = '#e8c88a'; g.beginPath(); g.arc(cx, cy, Math.min(1, t / 1.2) * 100, 0, 7); g.fill();
    if (t > 1.5) { g.fillStyle = '#c9302c'; g.beginPath(); g.arc(cx, cy, Math.min(1, (t - 1.5)) * 88, 0, 7); g.fill(); }
    if (t > 3) { g.fillStyle = '#ffe9a0'; for (let i = 0; i < Math.min(40, (t - 3) * 20); i++) { const a = i * 2.4, r = (i * 37) % 80; g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 10, 6); } }
    if (t > 5) { g.fillStyle = '#8a1a1a'; for (let i = 0; i < Math.min(9, (t - 5) * 5); i++) { const a = i * 0.7, r = 25 + (i % 3) * 22; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 10, 0, 7); g.fill(); } }
    g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(t < 1.5 ? 'dough' : t < 3 ? 'sauce' : t < 5 ? 'cheese' : 'pepperoni!!', cx, 60);
  } },
  { ch: '@mayareports', cap: 'WHO is the masked hero? Part 3 🕵️ #schoolpaper', likes: 2400, draw: (g, t, W, H) => {
    g.fillStyle = '#10142e'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#222a55'; g.beginPath(); g.arc(W / 2, 170, 45, 0, 7); g.fill(); g.fillRect(W / 2 - 50, 215, 100, 140);
    g.fillStyle = Math.sin(t * 5) > 0 ? '#ffc24d' : '#e3262f'; g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.fillText('?', W / 2, 192);
    const lines = ['Swings like a pro.', 'Bad jokes. Like, BAD.', 'Always near our school...', 'Coincidence?? 🤔'];
    g.fillStyle = '#eef1ff'; g.font = 'bold 17px sans-serif';
    lines.forEach((l, i) => { const show = Math.max(0, Math.min(l.length, Math.floor((t - i * 1.6) * 14))); g.fillText(l.slice(0, show), W / 2, 390 + i * 0); if (show && i === Math.min(3, Math.floor(t / 1.6))) g.fillText(l.slice(0, show), W / 2, 395); });
  } },
  { ch: '@skatefails', cap: 'kickflip attempt #47 (he will land it one day)', likes: 1300000, draw: (g, t, W, H) => {
    g.fillStyle = '#bfe6ff'; g.fillRect(0, 0, W, H); g.fillStyle = '#888'; g.fillRect(0, H - 100, W, 100);
    g.fillStyle = '#6a5a4a'; g.beginPath(); g.moveTo(W - 120, H - 100); g.lineTo(W, H - 100); g.lineTo(W, H - 170); g.fill();
    const k = (t % 4) / 4, x = 30 + k * 200, up = k > 0.6 ? Math.sin((k - 0.6) / 0.4 * Math.PI) * 120 : 0, fall = k > 0.85;
    g.fillStyle = '#c9302c'; g.save(); g.translate(x, H - 104 - up); g.rotate(k > 0.6 ? (k - 0.6) * 30 : 0); g.fillRect(-25, 0, 50, 6); g.restore();
    stickFig(g, x + (fall ? 30 : 0), H - 116 - up * (fall ? 0.2 : 1), 1, fall ? [20, -10, 24, -4, 30, 34] : [-14, -14, 14, -14, -8, 8]);
    g.fillStyle = '#1a1a1a'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText(fall ? 'NOOOOO' : 'here we go...', W / 2, 60);
  } },
  { ch: '@pigeonlife', cap: 'a day in the life of a city pigeon 🐦', likes: 56800, draw: (g, t, W, H) => {
    g.fillStyle = '#aab4c4'; g.fillRect(0, 0, W, H); g.fillStyle = '#8a8f98'; g.fillRect(0, H * 0.6, W, H);
    const x = 40 + (t * 25) % (W - 60), bob = Math.abs(Math.sin(t * 8)) * 10;
    g.fillStyle = '#6b6f7a'; g.beginPath(); g.ellipse(x, H * 0.6 - 20, 26, 18, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(x + 22 + bob, H * 0.6 - 40, 11, 0, 7); g.fill(); g.fillStyle = '#ffb000'; g.fillRect(x + 31 + bob, H * 0.6 - 41, 8, 4);
    g.fillStyle = '#e8c88a'; for (let i = 0; i < 6; i++) g.fillRect(70 + i * 30, H * 0.6 + 6, 5, 4);
    g.fillStyle = '#1a1a1a'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText(['7am: crumbs', '9am: more crumbs', '12pm: stare at a man', '3pm: crumbs again'][Math.floor(t / 2) % 4], W / 2, 60);
  } },
  { ch: '@dancetrend', cap: 'the web-sling dance challenge 🕸️ #fyp', likes: 640000, draw: (g, t, W, H) => {
    g.fillStyle = '#1a0a2a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) { g.fillStyle = ['rgba(255,106,213,.35)', 'rgba(42,209,255,.35)', 'rgba(255,211,107,.35)'][i]; g.beginPath(); g.moveTo(W * (i + 0.5) / 3, 0); g.lineTo(W * (i + 0.5) / 3 - 70 + Math.sin(t * 2 + i) * 40, H); g.lineTo(W * (i + 0.5) / 3 + 70 + Math.sin(t * 2 + i) * 40, H); g.fill(); }
    const beat = Math.floor(t * 2) % 4, P4 = [[-22, -30, 22, -30, -10, 10], [24, -40, -6, 4, -14, 6], [-24, -40, 6, 4, 6, 14], [-20, 0, 20, 0, -16, 16]];
    stickFig(g, W / 2, H * 0.65, 2, P4[beat], '#eef1ff');
    g.fillStyle = '#ff6ad5'; g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.fillText(['THWIP', 'THWIP', 'SWING', 'POSE!'][beat], W / 2, 70);
  } },
  { ch: '@coachsays', cap: '3 drills for better free throws 🏀', likes: 9100, draw: (g, t, W, H) => {
    g.fillStyle = '#c9965a'; g.fillRect(0, 0, W, H); g.fillStyle = '#f4f4f4'; g.fillRect(W - 70, 100, 8, 60); g.fillRect(W - 100, 90, 60, 40);
    g.strokeStyle = '#ff7a1a'; g.lineWidth = 4; g.beginPath(); g.ellipse(W - 95, 140, 18, 5, 0, 0, 7); g.stroke();
    const k = (t % 2) / 2, bx = 50 + k * (W - 145), by = H - 120 - Math.sin(k * Math.PI) * 220 + k * (140 - (H - 120));
    g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(bx, by, 13, 0, 7); g.fill();
    stickFig(g, 50, H - 90, 1.6, [10, -40, -10, -36, -8, 8]);
    g.fillStyle = '#1a1a1a'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(`Drill ${1 + Math.floor(t / 2.7) % 3}: elbow IN`, W / 2, 50);
  } },
  { ch: '@skylinetimelapse', cap: 'sunset over the city 🌇 (4K... in my heart)', likes: 23300, draw: (g, t, W, H) => {
    const k = t / 8, sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `rgb(${40 + 180 * (1 - k)},${60 + 80 * (1 - k)},${120 - 40 * k})`); sky.addColorStop(1, `rgb(255,${150 - 100 * k},${80 - 40 * k})`);
    g.fillStyle = sky; g.fillRect(0, 0, W, H); g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(W / 2, 200 + k * 220, 40, 0, 7); g.fill();
    skyline(g, W, H, H - 60, '#1a1a2a'); g.fillStyle = '#ffe2a0';
    for (let i = 0; i < 60 * k; i++) g.fillRect((i * 47) % W, H - 70 - ((i * 31) % 110), 4, 5);
    g.fillStyle = '#1a1a2a'; g.fillRect(0, H - 60, W, 60);
  } }
];
let shortI = 0, shortT = 0, shortLiked = {};
function fmtLikes(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n); }
/* ---------- 100 more Shorts, built from a handful of video styles ---------- */
const MORE_SHORTS = (() => {
  const out = [], R2 = (a, b, k) => a + (b - a) * (((Math.sin(k * 127.1) * 43758.5) % 1 + 1) % 1);
  const add = (ch, cap, draw, k) => out.push({ ch, cap, likes: Math.round(R2(80, 2400000, k + out.length)), draw });
  const txt = (g, s, x, y, size, col) => { g.fillStyle = col || '#fff'; g.font = `bold ${size}px sans-serif`; g.textAlign = 'center'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.strokeText(s, x, y); g.fillText(s, x, y); };
  const bg = (g, W, H, a, b) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  // animals
  const ANIMALS = { cat: ['#e08a3a', 'pointy'], dog: ['#b98a5a', 'floppy'], pigeon: ['#6b6f7a', 'none'], duck: ['#f5d040', 'none'], frog: ['#4fae6a', 'none'], hamster: ['#e8c08a', 'round'] };
  const animal = (g, x, y, s, kind, t) => {
    const [col, ears] = ANIMALS[kind];
    g.fillStyle = col; g.beginPath(); g.ellipse(x, y, 40 * s, 28 * s, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(x + 34 * s, y - 24 * s, 22 * s, 0, 7); g.fill();
    if (ears === 'pointy') { g.beginPath(); g.moveTo(x + 20 * s, y - 38 * s); g.lineTo(x + 24 * s, y - 62 * s); g.lineTo(x + 34 * s, y - 42 * s); g.moveTo(x + 38 * s, y - 42 * s); g.lineTo(x + 48 * s, y - 62 * s); g.lineTo(x + 52 * s, y - 38 * s); g.fill(); }
    if (ears === 'floppy') { g.fillStyle = '#7a5a3a'; g.beginPath(); g.ellipse(x + 16 * s, y - 20 * s, 8 * s, 18 * s, 0.3, 0, 7); g.ellipse(x + 52 * s, y - 20 * s, 8 * s, 18 * s, -0.3, 0, 7); g.fill(); }
    if (ears === 'round') { g.beginPath(); g.arc(x + 22 * s, y - 44 * s, 8 * s, 0, 7); g.arc(x + 46 * s, y - 44 * s, 8 * s, 0, 7); g.fill(); }
    if (kind === 'duck' || kind === 'pigeon') { g.fillStyle = '#ff9a1a'; g.fillRect(x + 52 * s, y - 26 * s, 16 * s, 7 * s); }
    g.fillStyle = '#111'; g.beginPath(); g.arc(x + 28 * s, y - 28 * s, 3.5 * s, 0, 7); g.arc(x + 42 * s, y - 28 * s, 3.5 * s, 0, 7); g.fill();
  };
  const ACTS = [['jump', 'jumps at absolutely nothing', (t) => ({ dy: -Math.abs(Math.sin(t * 2.2)) * 110, r: 0 })], ['spin', 'does the zoomies', (t) => ({ dy: 0, r: t * 3 })], ['sleep', 'falls asleep mid-sentence', (t) => ({ dy: Math.sin(t * 1.5) * 4, r: 0, z: true })]];
  let k = 0;
  for (const kind of Object.keys(ANIMALS)) for (const [act, cap, f] of ACTS) {
    const hue = ['#f2e6d0', '#d8ecff', '#e8f5d8', '#fde2e2', '#efe2fd', '#fff3c4'][k % 6];
    add(`@${kind}s_of_the_city`, `my ${kind} ${cap} 😂`, (g, t, W, H) => {
      bg(g, W, H, hue, '#c9a26a'); const m = f(t);
      g.save(); g.translate(W / 2 - 20, H * 0.68 + m.dy); g.rotate(m.r); animal(g, 0, 0, 1.3, kind, t); g.restore();
      if (m.z) txt(g, 'z z z', W / 2 + 60, H * 0.45 - (t * 10) % 40, 22, '#2a3a8a');
      txt(g, act === 'jump' ? 'WHY 😭' : act === 'spin' ? 'ZOOMIES' : 'shhh...', W / 2, 60, 24);
    }, k++);
  }
  // cooking
  const DISHES = [['pizza', '#e8c88a', ['#c9302c', '#ffe9a0', '#8a1a1a']], ['burger', '#c98a3a', ['#3a2a1a', '#ffd34d', '#2f9e44']], ['pancakes', '#e8b86a', ['#e8b86a', '#e8b86a', '#ffe24d']], ['tacos', '#f0d080', ['#7a4a2a', '#2f9e44', '#e3262f']],
    ['sushi', '#f4f4f4', ['#ff7a5a', '#2a4a3a', '#ff7a5a']], ['cake', '#f6a5c0', ['#fff3f6', '#e3262f', '#fff3f6']], ['ramen', '#e8d8a8', ['#e8c070', '#2f9e44', '#ffd34d']], ['cookies', '#c98a3a', ['#3a2a1a', '#3a2a1a', '#3a2a1a']]];
  for (const [dish, base, tops] of DISHES) add('@60secondchef', `${dish} in 60 seconds (not really) 🍳`, (g, t, W, H) => {
    bg(g, W, H, '#3a2a1a', '#1a120a'); const cx = W / 2, cy = H / 2 + 20;
    g.fillStyle = '#d8d8dc'; g.beginPath(); g.ellipse(cx, cy + 30, 120, 40, 0, 0, 7); g.fill();
    g.fillStyle = base; g.beginPath(); g.ellipse(cx, cy, Math.min(1, t / 1.2) * 90, Math.min(1, t / 1.2) * 36, 0, 0, 7); g.fill();
    tops.forEach((c, i) => { if (t > 1.6 + i * 1.6) { g.fillStyle = c; for (let j = 0; j < 7; j++) { g.beginPath(); g.arc(cx - 60 + j * 20, cy - 8 - i * 8 + Math.sin(j) * 6, 8, 0, 7); g.fill(); } } });
    txt(g, ['step 1', 'step 2', 'step 3', 'step 4', 'DONE 😋'][Math.min(4, Math.floor(t / 1.6))], cx, 70, 24);
  }, k++);
  // sports tricks
  const SPORTS = ['kickflip', 'backflip', 'bike wheelie', 'soccer juggle', 'parkour vault', 'trampoline flip'];
  for (const sp of SPORTS) for (const win of [false, true]) add(win ? '@stuntkid' : '@failarmy_jr', win ? `${sp} FIRST TRY?!` : `${sp} attempt #${30 + (k * 7) % 70}`, (g, t, W, H) => {
    bg(g, W, H, '#bfe6ff', '#e8f4ff'); g.fillStyle = '#7a8a5a'; g.fillRect(0, H - 90, W, 90);
    const q = (t % 4) / 4, x = 40 + q * 190, up = Math.sin(Math.min(1, q * 1.4) * Math.PI) * 130, fall = !win && q > 0.72;
    g.save(); g.translate(x, H - 100 - up * (fall ? 0.1 : 1)); g.rotate(q * Math.PI * (sp.includes('flip') ? 2 : 0.3) * (fall ? 1.4 : 1));
    stickFig(g, 0, 0, 1.3, fall ? [24, -10, 20, 4, 26, 30] : [-18, -30, 18, -30, -10, 10]); g.restore();
    if (sp.includes('soccer')) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 20, H - 140 - Math.abs(Math.sin(t * 6)) * 60, 10, 0, 7); g.fill(); }
    txt(g, q > 0.75 ? (win ? 'LANDED IT 🔥' : 'NOOOO') : 'watch this...', W / 2, 60, 24);
  }, k++);
  // dance trends
  const DANCES = [['the web-sling', '#ff6ad5'], ['the robot', '#2ad1ff'], ['the moonwalk-ish', '#ffd36b'], ['the floss (2026 edition)', '#39ff88'], ['the sprinkler', '#ff7a1a'], ['the cafeteria shuffle', '#9a5fd0'], ['the homework stomp', '#e3262f'], ['the elevator', '#eef1ff']];
  DANCES.forEach(([name, col], i) => add('@dancetrend', `${name} challenge 🕺 #fyp`, (g, t, W, H) => {
    bg(g, W, H, '#10061a', '#2a0a3a');
    for (let j = 0; j < 3; j++) { g.fillStyle = col + '44'; g.beginPath(); g.moveTo(W * (j + 0.5) / 3, 0); g.lineTo(W * (j + 0.5) / 3 - 60 + Math.sin(t * 2 + j) * 50, H); g.lineTo(W * (j + 0.5) / 3 + 60 + Math.sin(t * 2 + j) * 50, H); g.fill(); }
    const b = Math.floor(t * (2 + i * 0.2)) % 4, P4 = [[-22, -34, 22, -34, -10, 10], [26, -44, -4, 4, -14, 8], [-26, -44, 4, 4, 8, 14], [-24, 0, 24, 0, -18, 18]];
    stickFig(g, W / 2 + (i % 2 ? Math.sin(t * 3) * 30 : 0), H * 0.66, 2, P4[b], col);
    txt(g, ['5', '6', '7', '8'][b], W / 2, 70, 30, col);
  }, k++));
  // city timelapses
  const SKIES = [['sunrise', '#ffb36b', '#6fb6ff'], ['sunset', '#ff7a5a', '#2a2a6a'], ['rainy night', '#1a1f3a', '#0a0c1a'], ['first snow', '#c9d6e8', '#eef3fa'], ['foggy morning', '#b8c0c8', '#dfe3e8'], ['thunderstorm', '#2a2a3a', '#4a4a5a']];
  SKIES.forEach(([name, a, b], i) => add('@skylinetimelapse', `${name} over the city 🌆`, (g, t, W, H) => {
    bg(g, W, H, a, b);
    if (name.includes('rain') || name.includes('thunder')) { g.strokeStyle = 'rgba(200,220,255,.5)'; g.lineWidth = 1; for (let j = 0; j < 60; j++) { const x = (j * 37 + t * 40) % W, y = (j * 61 + t * 300) % H; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 12); g.stroke(); } }
    if (name.includes('snow')) { g.fillStyle = '#fff'; for (let j = 0; j < 50; j++) { g.beginPath(); g.arc((j * 37 + Math.sin(t + j) * 10) % W, (j * 53 + t * 40) % H, 2.5, 0, 7); g.fill(); } }
    if (name.includes('thunder') && Math.sin(t * 7) > 0.97) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(0, 0, W, H); }
    g.fillStyle = name.includes('fog') || name.includes('snow') ? '#6a7484' : '#12121e';
    for (let j = 0; j < 10; j++) { const w = W / 10, h = 60 + ((j * 53 + i * 11) % 120); g.fillRect(j * w, H - 60 - h, w - 3, h); }
    g.fillRect(0, H - 60, W, 60); g.fillStyle = '#ffe2a0'; for (let j = 0; j < 40 * Math.min(1, t / 6); j++) g.fillRect((j * 47) % W, H - 70 - ((j * 31) % 110), 4, 5);
  }, k++));
  // fun facts
  const FACTS = ['Octopuses have three hearts.', 'Honey never spoils.', 'Bananas are berries. Strawberries are not.', 'A day on Venus is longer than its year.', 'Sharks existed before trees.',
    'Wombat poop is cube-shaped.', 'There are more stars than grains of sand on Earth.', 'A group of flamingos is a "flamboyance".', 'Sloths can hold their breath for 40 minutes.', 'The Eiffel Tower grows in summer heat.',
    'Spider silk is stronger than steel by weight.', 'Cows have best friends.', 'Your nose remembers 50,000 smells.', 'Butterflies taste with their feet.', 'Hot water can freeze faster than cold water.',
    'A bolt of lightning is hotter than the sun\'s surface.', 'Sea otters hold hands while they sleep.', 'Some cats are allergic to people.', 'The moon has moonquakes.', 'Pineapples take two years to grow.'];
  FACTS.forEach((f, i) => add('@funfactsdaily', `fun fact #${i + 1} 🤯 follow for more`, (g, t, W, H) => {
    bg(g, W, H, ['#2a3a8a', '#8a2b2b', '#2f7d4f', '#6b3fa0', '#a05a1a'][i % 5], '#0a0c1a');
    txt(g, `FUN FACT #${i + 1}`, W / 2, 90, 26, '#ffd36b');
    const words = f.split(' '), lines = []; let cur = '';
    for (const w of words) { if ((cur + ' ' + w).length > 18) { lines.push(cur); cur = w; } else cur = (cur ? cur + ' ' : '') + w; }
    lines.push(cur);
    const shown = Math.floor(t * 18);
    let n = 0; lines.forEach((l, j) => { const vis = l.slice(0, Math.max(0, shown - n)); n += l.length; txt(g, vis, W / 2, 180 + j * 34, 24); });
    if (t > 5) txt(g, '🤯', W / 2, H - 80, 56);
  }, k++));
  // hero sightings
  const SIGHT = ['over the bridge', 'past my window', 'through the park', 'above the school', 'over a taxi', 'past the pizza place'];
  SIGHT.forEach((where, i) => add('@spottedthehero', `the spider hero just swung ${where} 😱`, (g, t, W, H) => {
    bg(g, W, H, '#6fb6ff', '#d8ecff');
    for (let j = 0; j < 8; j++) { g.fillStyle = '#7b8aa6'; const h = 80 + ((j * 47 + i * 13) % 120); g.fillRect(j * W / 8, H - 80 - h, W / 8 - 3, h); }
    g.fillStyle = '#555'; g.fillRect(0, H - 80, W, 80);
    const a = Math.sin(t * 1.4 + i) * 1.1, ax = W / 2 + (i - 3) * 10, L = 150 + i * 6, hx = ax + Math.sin(a) * L, hy = 30 + Math.cos(a) * L;
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, 30); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = '#d8202a'; g.beginPath(); g.arc(hx, hy + 8, 8, 0, 7); g.fill(); g.fillRect(hx - 6, hy + 14, 12, 16); g.fillStyle = '#2350c8'; g.fillRect(hx - 6, hy + 28, 12, 12);
    if (Math.sin(t * 9) > 0) { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12); }
    txt(g, 'REC ●', 50, 30, 14, '#ff3a3a'); txt(g, 'NO WAY', W / 2, H - 30, 26);
  }, k++));
  // satisfying
  const SAT = ['bouncing balls', 'color sorting', 'domino run', 'perfect circles', 'slime squish', 'marble race', 'stacking blocks', 'rainbow spiral'];
  SAT.forEach((name, i) => add('@oddlysatisfying', `${name} (so satisfying) ✨`, (g, t, W, H) => {
    bg(g, W, H, '#f4f1ea', '#e8e2d6'); const cols = ['#e3262f', '#ffb000', '#ffd34d', '#2f9e44', '#2a6ac9', '#9a5fd0'];
    if (i === 0 || i === 5) for (let j = 0; j < 6; j++) { g.fillStyle = cols[j]; g.beginPath(); g.arc(40 + j * 38, H - 60 - Math.abs(Math.sin(t * (2 + j * 0.3))) * (200 - j * 15), 14, 0, 7); g.fill(); }
    else if (i === 1 || i === 6) for (let j = 0; j < 6; j++) { const sorted = Math.min(1, t / 6); g.fillStyle = cols[(j * (sorted > 0.5 ? 1 : 3)) % 6]; g.fillRect(30 + j * 36, H - 80 - (i === 6 ? j * 30 * sorted : 0) - 60, 30, 60); }
    else if (i === 2) for (let j = 0; j < 12; j++) { const fallen = t * 2 > j; g.save(); g.translate(20 + j * 20, H - 80); g.rotate(fallen ? 1.2 : 0); g.fillStyle = cols[j % 6]; g.fillRect(-4, -60, 8, 60); g.restore(); }
    else for (let j = 0; j < 30; j++) { const a = j * 0.5 + t, r = j * 4 + (i === 4 ? Math.sin(t * 3) * 10 : 0); g.fillStyle = cols[j % 6]; g.beginPath(); g.arc(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, i === 3 ? 6 : 9, 0, 7); g.fill(); }
    txt(g, '✨', W / 2, 60, 30);
  }, k++));
  // retro game clips
  const GAMES = ['Pixel Jumper speedrun', 'Mega Kart Turbo drift', 'Block Stacker tetro-ish', 'Space Dodger level 99', 'Danny vs Marcus final race', 'Retro Ninja no-hit run'];
  GAMES.forEach((name, i) => add(i === 4 ? '@marcusgames' : '@retroclips', `${name} 🎮`, (g, t, W, H) => {
    g.fillStyle = '#0a0a1a'; g.fillRect(0, 0, W, H); g.fillStyle = '#1a1a3a'; for (let j = 0; j < 12; j++) g.fillRect(0, j * 36, W, 2);
    if (i === 1 || i === 4) { for (let j = 0; j < 3; j++) { g.fillStyle = '#444'; g.fillRect(40 + j * 70, 0, 6, H); } g.fillStyle = '#e3262f'; g.fillRect(60 + Math.round(Math.sin(t * 2) + 1) * 70, H - 100, 30, 50); g.fillStyle = '#2ad1ff'; g.fillRect(60 + Math.round(Math.cos(t * 1.7) + 1) * 70, H - 180 + (t * 40) % 60, 30, 50); }
    else if (i === 2) for (let j = 0; j < 10; j++) { g.fillStyle = ['#e3262f', '#ffd34d', '#2a6ac9', '#2f9e44'][j % 4]; g.fillRect(40 + (j % 5) * 38, H - 40 - Math.floor(j / 5) * 38 - (j === 9 ? Math.max(0, 200 - t * 40) : 0), 36, 36); }
    else { const px = 40 + (t * 50) % (W - 80), py = H - 120 - Math.abs(Math.sin(t * 3)) * 80; g.fillStyle = '#39ff88'; g.fillRect(px, py, 20, 20); g.fillStyle = '#ffd34d'; for (let j = 0; j < 5; j++) g.fillRect((j * 60 + 30 - t * 30 % 60 + W) % W, H - 60, 40, 10); for (let j = 0; j < 8; j++) if (i === 3) { g.fillStyle = '#ff6ad5'; g.fillRect((j * 37) % W, (j * 61 + t * 120) % H, 8, 8); } }
    txt(g, `SCORE ${Math.floor(t * 1234 + i * 777)}`, W / 2, 40, 18, '#39ff88');
  }, k++));
  // school news
  const NEWS = ['Cafeteria debuts NEW square pizza', 'Robotics club robot learns to wave', 'Track team breaks school record', 'Drama club announces spring musical', 'Science fair winners announced', 'Homecoming tickets on sale now', 'Library adds 300 new comics', 'Art room mural unveiled'];
  NEWS.forEach((n, i) => add('@hawksnews', `HAWKS NEWS: ${n} 📰`, (g, t, W, H) => {
    bg(g, W, H, '#0a1a3a', '#10142e'); g.fillStyle = '#8a2b2b'; g.fillRect(0, 40, W, 50); txt(g, 'HAWKS NEWS', W / 2, 74, 26, '#ffd34d');
    g.fillStyle = '#e3262f'; g.fillRect(0, H - 110, W, 36); g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.textAlign = 'left';
    g.fillText(`${n.toUpperCase()} · `.repeat(3), W - (t * 70) % (W * 4), H - 86);
    g.fillStyle = '#2a3a6a'; g.fillRect(W / 2 - 70, 140, 140, 150); txt(g, ['🍕', '🤖', '🏃', '🎭', '🔬', '🎟️', '📚', '🎨'][i], W / 2, 240, 70);
  }, k++));
  return out;
})();

function shortsList() {
  const list = SHORTS.concat(MORE_SHORTS);
  if (baronDone) list.splice(2, 0, { ch: '@citynews', cap: "BREAKING: crime boss's crew busted by masked hero", likes: 120400, draw: (g, t, W, H) => {
    g.fillStyle = '#0a1a3a'; g.fillRect(0, 0, W, H); g.fillStyle = '#e3262f'; g.fillRect(0, H - 120, W, 40); g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif'; g.textAlign = 'left';
    g.fillText('BREAKING NEWS · ' + 'THE BARON\'S CREW BUSTED · '.repeat(2), W - (t * 60) % (W * 3), H - 94);
    g.fillStyle = '#d8202a'; g.beginPath(); g.arc(W / 2, 170, 40, 0, 7); g.fill(); g.fillStyle = '#eef1ff'; g.beginPath(); g.ellipse(W / 2 - 14, 168, 10, 14, -0.4, 0, 7); g.ellipse(W / 2 + 14, 168, 10, 14, 0.4, 0, 7); g.fill();
  } });
  return list;
}
function drawShort(dt) {
  const cv = $('shortCv'); if (!cv || !cv.getContext) return;
  const g = cv.getContext('2d'), list = shortsList(), s = list[shortI % list.length];
  shortT += dt; const t = shortT % 8;
  g.save(); s.draw(g, t, cv.width, cv.height); g.restore();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, cv.height - 4, cv.width * t / 8, 4);
}
function shortGo(d) {
  const n = shortsList().length; shortI = (shortI + d + n) % n; shortT = 0; renderPhone();
}
function shortsHtml() {
  const list = shortsList(), s = list[shortI % list.length], liked = shortLiked[s.ch];
  return `<div class="ptop"><button class="pback" type="button">‹ Home</button><b>Shorts</b></div>
    <div class="short"><canvas id="shortCv" width="270" height="420"></canvas>
      <div class="sinfo"><b>${esc(s.ch)}</b><span>${esc(s.cap)}</span></div>
      <div class="sbtns"><button type="button" data-s="like" aria-pressed="${!!liked}">♥<small>${fmtLikes(s.likes + (liked ? 1 : 0))}</small></button><button type="button" data-s="prev" aria-label="Previous short">▲</button><button type="button" data-s="next" aria-label="Next short">▼</button></div>
    </div><p class="phint">↑ ↓ or scroll to swipe · L to like</p>`;
}

/* ---------- School floors, stairs, the roof, and students walking between classes ---------- */
const schoolFloor = p => p.y > SCH.y + 30 ? 3 : p.y > SCH.y + 10 ? 2 : 1;
const SCHOOL_B = (() => {
  let best = null, bd = Infinity;
  for (const b of buildings) {
    if (b.apt || b.y0 > 1) continue;
    const dx = Math.max(b.minX - SCHOOL_DOOR.x, 0, SCHOOL_DOOR.x - b.maxX), dz = Math.max(b.minZ - SCHOOL_DOOR.z, 0, SCHOOL_DOOR.z - b.maxZ), d = Math.hypot(dx, dz);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
})();
const ROOF_DOOR = SCHOOL_B ? new V3((SCHOOL_B.minX + SCHOOL_B.maxX) / 2, SCHOOL_B.h + R, (SCHOOL_B.minZ + SCHOOL_B.maxZ) / 2) : null;
if (ROOF_DOOR) {
  const hut = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 3), imat(0x5a6470)); hut.position.set(ROOF_DOOR.x + 2.6, SCHOOL_B.h + 1.6, ROOF_DOOR.z); scene.add(hut);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 1.4), imat(0x3a2618)); door.position.set(ROOF_DOOR.x + 1.05, SCHOOL_B.h + 1.2, ROOF_DOOR.z); scene.add(door);
}
function useStairs() {
  const here = schoolFloor(P.pos), opts = [1, 2, 3].filter(n => n !== here).map(n => ({ label: `Floor ${n}${n === 1 ? ' (classrooms, cafeteria, gym)' : n === 2 ? ' (art, music, science)' : ' (clubs, drama, detention)'}`, fn: () => goFloor(n) }));
  opts.push({ label: 'The roof', fn: goRoof }, { label: 'Never mind.' });
  say('Stairwell', `You're on floor ${here}. Where to?`, opts);
}
function goFloor(n) {
  fading = true; $('fade').style.opacity = 1; sfx('stick');
  setTimeout(() => {
    if (!P.inside) P.inside = SCHOOL_DOOR;
    const f = SCH.floors[n]; P.pos.copy(f.stairs).add(n === 1 ? new V3(-2.5, 0, 0) : new V3(0, 0, 2.5)); P.vel.set(0, 0, 0);
    yaw = n === 1 ? Math.PI / 2 : Math.PI; pitch = 0.15; camDist = 4;
    $('fade').style.opacity = 0; fading = false; banner(`Floor ${n}`);
  }, 300);
}
function goRoof() {
  if (!ROOF_DOOR) return;
  fading = true; $('fade').style.opacity = 1; sfx('stick');
  setTimeout(() => { P.inside = null; P.pos.copy(ROOF_DOOR); P.vel.set(0, 0, 0); yaw = 0; pitch = 0.2; $('fade').style.opacity = 0; fading = false; banner('School roof'); }, 300);
}
// students walking: out of class when it ends, and up and down the halls during the day
const walkers = [];
function studentsLeave(R) {
  if (!R || !R.students) return;
  const Y = R.y, z0 = R.z - R.d / 2;
  for (const f of R.students) {
    if (!f.g.visible) continue;
    const p0 = f.g.position.clone(), tx = SCH.x + rnd(XW + 10, 26);
    const path = [new V3(p0.x + 2.5, Y + 1.25, p0.z), new V3(R.x + rnd(-1, 1), Y + 1.25, z0 + 19.5), new V3(R.x + rnd(-0.6, 0.6), Y + 1.25, z0 + 23), new V3(R.x + rnd(-2, 2), Y + 1.25, SCH.z + rnd(-1.5, 1.5)), new V3(tx, Y + 1.25, SCH.z + rnd(-1.8, 1.8))];
    walkers.push({ f, path, i: 0, sp: rnd(2.4, 3.4), delay: rnd(0.4, 3), home: p0, homeRy: f.g.rotation.y, leave: true });
  }
}
function hallWalker(n) {
  const f = SCH.hallFolk[n], fl = f.floor, y = SCH.floors[fl].y + 1.25;
  const pts = fl === 1 ? [[XW + 8, 26]] : [[-56, 56]];
  const x0 = fl === 1 ? SCH.x : SCH.FX, [a, b] = pts[0];
  const path = []; for (let k = 0; k < 4; k++) path.push(new V3(x0 + rnd(a, b), y, SCH.z + rnd(-1.8, 1.8)));
  return { f, path, i: 0, sp: rnd(1.8, 3), delay: rnd(0, 2), loop: n };
}
function updateWalkers(dt) {
  const inSch = P.inside && SHOPS[P.inside.k][3] === 'school';
  if (!SCH.hallFolk) {
    SCH.hallFolk = [];
    for (let k = 0; k < 10; k++) {
      const f = makeFigure({ body: pickOf(SHIRTS2), legs: pickOf(PANTS2), head: pickOf(SKINS), boots: 0x222222 });
      f.floor = k < 6 ? 1 : k < 8 ? 2 : 3; f.g.visible = false; scene.add(f.g); SCH.hallFolk.push(f);
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.3), imat(pickOf(PRODUCT))); bag.position.set(0, 0.35, -0.38); f.g.add(bag);
      walkers.push(hallWalker(k));
    }
  }
  const day = schoolHours() || !!sneak;
  for (const f of SCH.hallFolk) f.g.visible = inSch && day;
  for (let i = walkers.length - 1; i >= 0; i--) {
    const w = walkers[i];
    if (w.loop != null && !(inSch && day)) continue;
    if (w.delay > 0) { w.delay -= dt; if (w.leave && w.delay <= 0) { w.f.L.legL.rotation.x = w.f.L.legR.rotation.x = 0; w.f.L.armL.rotation.x = w.f.L.armR.rotation.x = 0; } continue; }
    const g = w.f.g, tgt = w.path[w.i], dx = tgt.x - g.position.x, dz = tgt.z - g.position.z, d = Math.hypot(dx, dz);
    if (d < 0.3) {
      w.i++;
      if (w.i >= w.path.length) {
        if (w.loop != null) { walkers[i] = hallWalker(w.loop); continue; }
        g.visible = false; g.position.copy(w.home); g.rotation.y = w.homeRy;
        w.f.L.legL.rotation.x = w.f.L.legR.rotation.x = -1.45; w.f.L.armL.rotation.x = w.f.L.armR.rotation.x = -0.9;
        walkers.splice(i, 1);
      }
      continue;
    }
    const st = Math.min(d, w.sp * dt); g.position.x += dx / d * st; g.position.z += dz / d * st; g.position.y = tgt.y;
    g.rotation.y = Math.atan2(dx, dz);
    const sw = Math.sin(time * 8 + i) * 0.5; w.f.L.legL.rotation.x = sw; w.f.L.legR.rotation.x = -sw; w.f.L.armL.rotation.x = -sw * 0.6; w.f.L.armR.rotation.x = sw * 0.6;
  }
}

/* ---------- Classmates you can befriend: talk to them, then ask for their number ---------- */
const FRIENDS = {
  jordan: { name: 'Jordan', color: '#2f9e44', look: { body: 0x2f9e44, legs: 0x223355, head: 0x8d5e3c, boots: 0xf2f2f2, hair: 0x111111, hairStyle: 'short' }, floor: 1, at: [-40, -2.2], ry: 0, where: 'by the lockers on floor 1',
    persona: 'Jordan, a laid-back skateboarder who films skate clips, says "bro" a lot and is trying to land a kickflip.',
    intro: "Yo. You're the one who always sits next to Danny, right? I'm Jordan.",
    topics: [['Do you skate?', 'Every day, bro. Working on a kickflip. Attempt forty-seven.'], ['Nice board.', 'Thanks! I painted the flames myself. Obviously.']],
    chat: ['Bro, I almost landed it yesterday. Almost.', 'You ever just... look at the skyline? Wild.', 'Danny says you are secretly super athletic. Is that true?'],
    hobby: ['How is the kickflip going?', 'Bro. Bro. I LANDED IT. Okay, no, I fell. But I was close.'],
    texts: ['bro check the skatepark later', 'did u see that spider guy swing over the bridge?? insane', 'attempt #52. still no kickflip lol'] },
  priya: { name: 'Priya', color: '#9a5fd0', look: { body: 0x9a5fd0, legs: 0x2a2e36, head: 0xa0704a, boots: 0x333333, hair: 0x111111, hairStyle: 'long' }, floor: 2, at: [-46 - 45, 12], ry: Math.PI, where: 'in Science Lab 2 on floor 2',
    persona: 'Priya, a brilliant, fast-talking science nerd who loves chemistry, robots and fun facts.',
    intro: 'Oh, hi! Careful, that beaker is... fine. It is fine. I am Priya.',
    topics: [['What are you working on?', 'A battery made of potatoes! Okay, a potato battery. Science fair prep.'], ['That looks dangerous.', 'Only slightly! Fun fact: honey never spoils.']],
    chat: ['Fun fact: octopuses have three hearts.', 'Did you see Dr. Vasquez\'s new periodic table? It is laminated. I am so jealous.', 'I wonder how the spider hero\'s webs work. The tensile strength must be incredible.'],
    hobby: ['Tell me another fun fact.', 'Bananas are berries. Strawberries are not. Nature is chaos.'],
    texts: ['FUN FACT: a day on Venus is longer than its year', 'can you send me your chem notes? 🙏', 'the potato battery WORKED'] },
  marcus: { name: 'Marcus', color: '#e3262f', look: { body: 0xe3262f, legs: 0x1e1e24, head: 0x5e3b25, boots: 0x111111, hair: 0x111111, hairStyle: 'short' }, floor: 1, at: [XW + 18, 15], ry: Math.PI, where: 'in the computer lab',
    persona: 'Marcus, a competitive gamer and Danny\'s friendly rival, confident and funny, always talking about high scores.',
    intro: "Hey. Tell Danny I beat his high score. Again. I'm Marcus.",
    topics: [['What game?', 'Mega Kart Turbo. I am number one on the school leaderboard. Danny is number two. Forever.'], ['Danny says he is better.', 'Danny says a lot of things. Danny lies.']],
    chat: ['GG. Wait, we did not play. Still, GG.', 'I am building a gaming PC. It glows. It has to glow.', 'Rematch Danny for me. I dare him.'],
    hobby: ['Wanna race sometime?', 'Name the time. Bring tissues for when you lose.'],
    texts: ['tell danny i want a rematch', 'new high score 😎', 'yo you on tonight?'] },
  sofia: { name: 'Sofia', color: '#ff6ad5', look: { body: 0xff6ad5, legs: 0x26324a, head: 0xe0b08a, boots: 0xf2f2f2, hair: 0x8a5a2a, hairStyle: 'bun' }, floor: 2, at: [-46 - 45, -12], ry: 0, where: 'in the Art Room on floor 2',
    persona: 'Sofia, a dreamy, kind artist who paints murals and sees beauty everywhere.',
    intro: "Oh! Hi. Sorry, I was in my own world. I'm Sofia. Do you like it?",
    topics: [['It is beautiful.', 'Really? Thank you. It is the city at sunset. From up high.'], ['What is it?', 'It is the city at night, with a little red figure swinging. You see him?']],
    chat: ['The light on the river this morning was perfect.', 'I want to paint a mural on the gym wall someday.', 'Everyone has a color. Yours is... red. Interesting.'],
    hobby: ['Can you teach me to paint?', 'Of course! Rule one: there are no mistakes. Only happy little explosions.'],
    texts: ['painted the skyline today 🎨', 'thanks for listening to me ramble about art', 'come see the mural when its done!'] },
  leo: { name: 'Leo', color: '#ffb000', look: { body: 0xffb000, legs: 0x3a3a44, head: 0xf1c9a5, boots: 0x222222, hair: 0xc9a05a, hairStyle: 'short' }, floor: 1, at: [-10, 20], ry: Math.PI, where: 'in the cafeteria',
    persona: 'Leo, the class clown who tells terrible puns and wants to be a stand-up comedian.',
    intro: "Hey! Why did the student eat his homework? The teacher said it was a piece of cake. ...I'm Leo.",
    topics: [['Ha! Good one.', 'Finally, an audience! I have a hundred more.'], ['That was terrible.', 'Terrible is my brand. Thank you for noticing.']],
    chat: ['Why don\'t skeletons fight? They don\'t have the guts.', 'I\'m reading a book about anti-gravity. I can\'t put it down.', 'The cafeteria pizza is square. Like my jokes. Wait.'],
    hobby: ['Tell me another joke.', 'What do you call a spider that loves pizza? A web-perroni. I will see myself out.'],
    texts: ['why did the scarecrow win an award? he was outstanding in his field', 'lunch tomorrow? i have NEW material', 'ok that one was bad even for me'] },
  aiyana: { name: 'Aiyana', color: '#2ad1ff', look: { body: 0x2ad1ff, legs: 0x1e1e24, head: 0x8d5e3c, boots: 0xf2f2f2, hair: 0x111111, hairStyle: 'long' }, floor: 1, at: [24, 9], ry: -Math.PI / 2, where: 'in the gym',
    persona: 'Aiyana, the fastest runner on the track team, energetic, competitive and encouraging.',
    intro: "You're fast. I saw you in PE. I'm Aiyana, track team. Want to race?",
    topics: [['Sure, let\'s race sometime!', 'Ha! Bring it. Nobody beats me in the 400.'], ['I am not that fast.', 'Please. You move like you have springs in your shoes.']],
    chat: ['Coach says I can break the school record this year.', 'Ran five miles before school. Feels great.', 'You should join track. Seriously.'],
    hobby: ['How is training going?', 'Shaved two seconds off my time! I am unstoppable.'],
    texts: ['5 mile run done 🏃‍♀️', 'track meet saturday, come cheer!', 'you should totally join track'] },
  sam: { name: 'Sam', color: '#39ff88', look: { body: 0x2a2e3a, legs: 0x223355, head: 0xc89a7a, boots: 0x39ff88, hair: 0x39ff88, hairStyle: 'short' }, floor: 3, at: [-46 - 45, -14], ry: 0, where: 'in the Robotics Club on floor 3',
    persona: 'Sam, a calm, dry-humored robotics club captain (uses they/them pronouns) who builds robots and loves sci-fi.',
    intro: 'Hey. Welcome to Robotics Club. Do not touch Unit 7. It bites. I\'m Sam.',
    topics: [['Your robot bites?', 'Only people it does not like. It likes you. Probably.'], ['That is so cool.', 'Thanks. Unit 7 can also make toast. Badly.']],
    chat: ['Unit 7 learned to wave today. Progress.', 'If I build a robot that does homework, is that cheating?', 'I read that the spider hero might be a teenager. Wild theory.'],
    hobby: ['Can I help with Unit 7?', 'Sure. Hold this wire. Do not let go. Or do. We will find out.'],
    texts: ['unit 7 says hi 🤖', 'robotics club tomorrow?', 'built a toaster that throws the toast. success?'] }
};
let friendState = {};
try { friendState = JSON.parse(localStorage.getItem('thwip-friends') || '{}'); } catch (e) {}
const saveFriends = () => { try { localStorage.setItem('thwip-friends', JSON.stringify(friendState)); } catch (e) {} };
const fst = id => friendState[id] || (friendState[id] = { lvl: 0, number: false });
for (const [id, fr] of Object.entries(FRIENDS)) {
  CONTACTS[id] = { name: fr.name, color: fr.color, initial: fr.name[0] };
  PERSONA[id] = () => `You are ${fr.persona} You are a classmate at the player's high school and their new friend. You do NOT know the player has superpowers.`;
  const f = makeFigure(fr.look);
  const fy = SCH.floors[fr.floor].y;
  f.g.position.set(SCH.x + fr.at[0], fy + 1.25, SCH.z + fr.at[1]); f.g.rotation.y = fr.ry; scene.add(f.g);
  fr.f = f;
}
function friendSpot() {
  for (const [id, fr] of Object.entries(FRIENDS)) {
    const g = fr.f.g.position;
    if (Math.abs(g.y - P.pos.y) < 3 && Math.hypot(P.pos.x - g.x, P.pos.z - g.z) < 3) return { talk: 'friend', id };
  }
  return null;
}
function friendUp(id, n) { const s2 = fst(id); s2.lvl = Math.min(5, s2.lvl + n); saveFriends(); if (n) pop(`${FRIENDS[id].name} likes you more`); }
function talkFriend(id) {
  const fr = FRIENDS[id], st = fst(id), g = fr.f.g;
  g.rotation.y = Math.atan2(P.pos.x - g.position.x, P.pos.z - g.position.z);
  dlg.onClose = () => { g.rotation.y = fr.ry; };
  if (st.lvl === 0) {
    say(fr.name, fr.intro, [
      ...fr.topics.map(([q, a]) => ({ label: q, fn: () => { friendUp(id, 1); say(fr.name, a, [{ label: 'Nice to meet you!' }]); } })),
      { label: 'Cool. See you around.' }
    ]);
    return;
  }
  const ch = [];
  if (st.lvl >= 2 && !st.number) ch.push({ label: 'Can I get your number?', fn: () => {
    st.number = true; saveFriends(); sfx('win'); sideDone('friend');
    say(fr.name, pickOf(['Yeah, for sure! Text me anytime.', 'Ha, of course. Here, put it in your phone.', 'Sure! Don\'t send me memes at 3 AM. Okay, do.']), [{ label: 'Awesome!' }]);
    banner(`${fr.name} added to your phone!`);
    setTimeout(() => textFrom(id, `hey it's ${fr.name.toLowerCase()}! 👋`), 2500);
  } });
  ch.push({ label: fr.hobby[0], fn: () => { friendUp(id, 1); say(fr.name, fr.hobby[1], [{ label: 'Ha!' }]); } });
  ch.push({ label: 'Say something (type)...', fn: () => typeTo(id) });
  ch.push({ label: 'See you later!' });
  say(fr.name, st.lvl >= 2 && !st.number ? pickOf(fr.chat) + ' ...We should hang out more.' : pickOf(fr.chat), ch);
}
// face to face with anyone (Danny or a friend): type what you want to say
const talkHist = {};
function typeTo(who) {
  const name = CONTACTS[who].name, hist = talkHist[who] = talkHist[who] || [];
  say(name, hist.length ? 'What else?' : 'Yeah? What is up?', [{ label: 'Never mind.' }]);
  const box = $('dlgChoices'), aiOn = sampleFn && !aiOff;
  const form = document.createElement('form'); form.className = 'dlgform';
  form.innerHTML = `<input id="dlgInput" type="text" maxlength="200" autocomplete="off" placeholder="Say something to ${name}..." aria-label="Say something to ${name}"><button type="submit">Say</button><small>${aiOn ? `● ${name} answers with Claude` : '○ Built-in replies'}</small>`;
  box.insertBefore ? box.insertBefore(form, box.firstChild) : box.appendChild(form);
  const inp = $('dlgInput'); inp && inp.focus && inp.focus();
  form.addEventListener('submit', e => {
    e.preventDefault(); const text = (inp.value || '').trim().slice(0, 200); if (!text) return;
    hist.push({ from: 'me', text }); if (hist.length > 16) hist.splice(0, 2);
    say(name, '...', []); $('dlgText').textContent = `${name} is thinking...`;
    if (who === 'ned' && /hungry|food|starv/i.test(text) && originStep === 'done' && nedQuest === 'none') { nedQuest = 'active'; banner('New quest: get food to go for Danny'); }
    if (FRIENDS[who] && hist.filter(m => m.from === 'me').length % 3 === 1) friendUp(who, 1);
    aiReply(who, text, hist).then(r => {
      const line = r || cannedReply(who, text);
      hist.push({ from: who, text: line });
      say(name, line, [{ label: 'Say something else...', fn: () => typeTo(who) }, { label: 'See you later.' }]);
    });
  });
}
function friendCanned(who, text) {
  const fr = FRIENDS[who], t = text.toLowerCase();
  if (/hang|meet|later|tomorrow/.test(t)) return pickOf(['for sure! after school?', 'yes!! name the time', 'definitely. i\'ll be around school']);
  if (/hi|hey|yo|sup|hello/.test(t)) return pickOf([`hey!! ${pickOf(fr.chat)}`, 'heyyy whats up', 'yo!']);
  return pickOf(fr.chat.concat(fr.texts));
}

/* ---------- Bosses get away; the finale is all three at once ---------- */
LOOKS.baron = { name: 'THE BARON', hp: 34, scale: 1.55, body: 0x5a1020, legs: 0x2a0a12, head: 0xc89a7a, minion: 0x1c1c24, ring: 0xffcc33, atk: ['slam'],
  dress: (g, boss) => {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 18), imat(0x111114)); brim.position.y = 1.36; g.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.45, 18), imat(0x111114)); crown.position.y = 1.6; g.add(crown);
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), imat(0xffcc33)); cane.position.set(0, -0.95, 0.15); boss.L.armR.add(cane);
  } };
// a boss vanishes in a puff of smoke at the end of their fight
function bossEscape(b, line) {
  if (!b) return;
  const p = b.g.position.clone();
  for (let i = 0; i < 4; i++) burst(p.clone().add(new V3(rnd(-1, 1), rnd(0, 2), rnd(-1, 1))), 18, 6, 0x9aa0a8);
  b.g.visible = false; sfx('whoosh'); if (line) banner(line);
}
function addBoss(c, b, L, x, z) {
  const boss = makeThug(new V3(x, b.h + R, z), c, b, false);
  boss.boss = true; boss.hp = boss.maxHp = L.hp; boss.slamT = rnd(3, 6); boss.boltT = rnd(2, 4); boss.atk = L.atk;
  const inner = new THREE.Group(); while (boss.g.children.length) inner.add(boss.g.children[0]);
  boss.g.add(inner); inner.scale.setScalar(L.scale); inner.position.y = (L.scale - 1) * 1.25;
  for (const o of inner.children) if (o.isMesh && Math.abs(o.position.y - 1.32) < 0.01) o.visible = false;
  boss.body.color.setHex(L.body); boss.legs.color.setHex(L.legs); boss.L.armR.children[0].material.color.setHex(L.arms || L.body); boss.head.color.setHex(L.head);
  L.dress(inner, boss);
  return boss;
}
function spawnFinal() {
  const b = CROWN; if (!b) return;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, y = b.h, c = { pos: new V3(cx, y, cz), b, thugs: [], done: false, storyKind: 'tower' };
  const bosses = [addBoss(c, b, LOOKS.collector, cx, cz - 3), addBoss(c, b, LOOKS.baron, clamp(cx - 6, b.minX + 2, b.maxX - 2), cz), addBoss(c, b, LOOKS.livewire, clamp(cx + 6, b.minX + 2, b.maxX - 2), cz)];
  for (const bb of bosses) bb.hp = bb.maxHp = Math.round(bb.maxHp * 0.8);
  for (let k = 0; k < 3; k++) dressGoon(makeThug(new V3(cx + (k - 1) * 4, y + R, cz + 5), c, b, k === 1), 0x3a3a40, false);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0.8 }));
  ring.rotation.x = Math.PI / 2; ring.visible = false; scene.add(ring);
  story = { props: [ring], c, boss: bosses[0], bosses, b, cx, cz, y, ring, started: false, minion: 0x3a3a40, atk: null, bossName: 'THE SINISTER THREE' };
}
function finalIntro() {
  const { b, cx, cz, y, c, bosses } = story, L = new V3(cx, y + R, clamp(cz + 9, b.minZ + 2, b.maxZ - 2));
  story.started = true;
  const land = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true; yaw = 0; pitch = 0.15; P.face.set(0, 0, -1); };
  const close = (bb, k) => { const p = bb.g.position; return [new V3(p.x + 2.4, y + 2.4, p.z + 4.6 - k * 0.4), new V3(p.x, p.y + 2, p.z)]; };
  startShots([
    { dur: 3.4, cap: ['', 'Crown Tower, midnight. Every villain you ever fought is waiting.'], cam: k => { const a = 0.5 + k * 0.8; return [new V3(cx + Math.sin(a) * 46, y + 24 - k * 8, cz + Math.cos(a) * 46), new V3(cx, y + 2, cz)]; } },
    { dur: 3, cap: ['The Baron', 'Miss me, bug? I brought friends.'], cam: k => close(bosses[1], k) },
    { dur: 3, cap: ['Live Wire', 'Round two. And this time, the lights stay OFF.'], cam: k => close(bosses[2], k) },
    { dur: 3.6, cap: ['The Collector', 'Three of us. One of you. I do love a complete set.'], cam: k => close(bosses[0], k) },
    { dur: 2.8, cap: ['You', mayS.momGone ? "You took my mom. ...This ends tonight." : "Three villains, one spider. ...Honestly? I like those odds."], enter: () => { land(); shake = 0.8; burst(L, 30, 12, 0x9aa3d6); sfx('kick'); }, cam: k => [L.clone().add(new V3(0, 1, -2.6 + k * 0.3)), L.clone().setY(L.y + 0.9)] }
  ], () => {
    land(); for (const t of c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); }
    story.fight = true; $('bossName').textContent = 'FINAL BATTLE: THE SINISTER THREE'; $('bossBar').hidden = false;
    banner('FINAL BATTLE! Beat all three villains!');
  });
}
function finalOutro() {
  const { cx, cz, y } = story, C = new V3(cx, y + R, cz);
  startShots([
    { dur: 3.2, cap: ['The Collector', 'Impossible... beaten by a teenager in pajamas...'], cam: k => [C.clone().add(new V3(4, 1.6, 5 - k * 0.4)), C.clone().setY(y + 1)] },
    { dur: 3, cap: ['Police', 'Freeze! All three of you are coming with us. For good this time.'], enter: () => sfx('scanner'), cam: k => [C.clone().add(new V3(-8, 4, 10)), C.clone().setY(y + 1)] },
    { dur: 3, cap: ['You', "It's a SUIT. ...You know what, never mind. Goodnight, everybody."], cam: k => [P.pos.clone().add(new V3(1.6, 0.9, 2.2)), P.pos.clone().setY(P.pos.y + 0.7)] },
    { dur: 4, cap: ['', 'The Baron. Live Wire. The Collector. All behind bars. The city is finally safe.'], cam: k => [new V3(cx, y + 3 + k * k * 120, cz + 8 + k * 70), C.clone()] }
  ], () => {
    score += 6000; P.cash += 150; sfx('win'); storySet('graduation'); banner('FINAL BOSS DEFEATED! +6000');
    setTimeout(() => { textFrom('ned', 'DUDE. ALL THREE. You are a LEGEND. Also: end-of-year ceremony at school. You are getting an award. Do NOT be late!'); setTimeout(() => textFrom('maya', "I watched the whole thing from the news chopper feed. You were amazing. See you at the ceremony? ❤️", [{ label: "Wouldn't miss it.", reply: '❤️', fn: () => love(1) }]), 1800); }, 2500);
  });
}

/* ---------- Web-shooters (worn or left on your desk) and web fluid you brew yourself ---------- */
const gear = { shooters: true, fluid: 100, warned: false };
try { const g0 = JSON.parse(localStorage.getItem('thwip-gear') || 'null'); if (g0) Object.assign(gear, g0); } catch (e) {}
if (!originDone) gear.shooters = false; // you build your first pair with Danny
let saveGear = () => { try { localStorage.setItem('thwip-gear', JSON.stringify({ shooters: gear.shooters, fluid: gear.fluid })); } catch (e) {} };
// silver bands on your wrists when you wear them; a pair sitting on the desk when you don't
const shooterMat = new THREE.MeshLambertMaterial({ color: 0xb8c0cc, emissive: 0x111418 });
const wristBands = [];
for (const side of ['armL', 'armR']) {
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 12), shooterMat); b.position.y = -0.74; hero.L[side].add(b); wristBands.push(b);
  const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.08), imat(0xd8202a)); nozzle.position.set(0, -0.74, 0.14); hero.L[side].add(nozzle); wristBands.push(nozzle);
}
const deskShooters = new THREE.Group();
for (const dx of [-0.25, 0.25]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 12), shooterMat); b.rotation.z = Math.PI / 2; b.position.set(dx, 0.13, 0); deskShooters.add(b); }
const cart = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 8), imat(0xeef1ff, true)); cart.rotation.z = Math.PI / 2; cart.position.set(0, 0.06, 0.25); deskShooters.add(cart);
deskShooters.position.set(HW_DESK.x + 0.5, HW_DESK.y - 0.03, HW_DESK.z - 1.5); scene.add(deskShooters);
function syncGear() {
  const show = gear.shooters && hasPowers();
  for (const m of wristBands) m.visible = show;
  deskShooters.visible = !gear.shooters && hasPowers() && originStep !== 'ned' && originStep !== 'build';
  const el = $('fluidFill'); if (el) el.style.width = Math.max(0, gear.fluid) + '%';
  const bar = $('fluidBar'); if (bar) bar.hidden = !hasPowers();
  const lbl = $('fluidLbl'); if (lbl) lbl.textContent = 'WEB FLUID' + (gear.upg && gear.upg.belt ? ' ' + '■'.repeat(gear.carts || 0) + '□'.repeat(Math.max(0, CART_MAX - (gear.carts || 0))) : '');
}
const CART_MAX = 2;
// every web move checks for shooters and uses up a little fluid
function webReady(cost) {
  if (!hasPowers() || originStep === 'suit' || (originStep === 'build' && !gear.shooters) || originStep === 'ned') { needSuit(); return false; }
  if (!gear.shooters) { banner('Your web-shooters are on your desk at home!'); sfx('miss'); return false; }
  if (gear.fluid <= 0 && gear.carts > 0) {
    gear.carts--; gear.fluid = 100; gear.warned = false; sfx('stick');
    banner(`Spare cartridge snapped in! (${gear.carts} spare${gear.carts === 1 ? '' : 's'} left)`);
  }
  if (gear.fluid <= 0) { banner(gear.upg && gear.upg.belt ? 'Out of web fluid and spares! Brew more at your desk' : 'Out of web fluid! Brew more at your desk'); sfx('miss'); return false; }
  gear.fluid = Math.max(0, gear.fluid - cost * (gear.upg && gear.upg.tank ? 0.6 : 1));
  if (gear.fluid < 20 && !gear.warned && gear.carts > 0) { gear.warned = true; pop(`Tank low. ${gear.carts} spare cartridge${gear.carts === 1 ? '' : 's'} on your belt`); }
  if (gear.fluid < 20 && !gear.warned) { gear.warned = true; banner('Web fluid low! Brew more at your desk'); textFrom('ned', 'Dude, your web fluid is running low. Mix a new batch at your desk before you fall off a building. Please.'); }
  if (gear.fluid <= 0) banner(gear.carts > 0 ? 'Tank empty. Next web uses a spare cartridge' : 'Out of web fluid!');
  saveGear(); syncGear(); return true;
}
function deskMenu() {
  if (originStep === 'ned') { say('Your desk', 'Your desk. You should tell Danny what happened first.', [{ label: 'Okay.' }]); return; }
  if (originStep === 'build') { originBuildNext(); return; }
  const ch = [];
  if (hasPowers()) ch.push(gear.shooters
    ? { label: 'Take off web-shooters', fn: () => { gear.shooters = false; saveGear(); syncGear(); sfx('stick'); banner('Web-shooters left on your desk'); } }
    : { label: 'Put on web-shooters', fn: () => { gear.shooters = true; saveGear(); syncGear(); sfx('trick'); banner('Web-shooters on! ' + (suitOn ? '' : '(Careful, no mask...)')); } });
  if (hasPowers()) ch.push({ label: `Brew web fluid (tank: ${Math.round(gear.fluid)}%${gear.upg && gear.upg.belt ? `, spares ${gear.carts || 0}/${CART_MAX}` : ''})`, fn: () => openLab(LAB_RECIPES.webfluid, r => {
    gear.fluid = r >= 3 ? 100 : r >= 2 ? 80 : 55; gear.warned = false; if (gear.upg && gear.upg.belt) gear.carts = CART_MAX; saveGear(); syncGear(); score += 50 * r;
    banner(`Web fluid brewed! Tank ${gear.fluid}%`); sfx('win'); sideDone('fluid');
  }) });
  if (hasPowers() && originStep === 'done') ch.push({ label: 'Redesign web-shooters', fn: () => openShooterDesigner() });
  if (hwTodo()) ch.push({ label: 'Do my homework', fn: doHomework });
  ch.push({ label: 'Never mind.' });
  say('Your desk', gear.shooters ? 'Your desk. Chemistry set, homework, a lamp.' : 'Your desk. Your web-shooters are sitting right here.', ch);
}
/* ---------- Mixing station: add reagents, stir and heat in the right order ---------- */
const REAGENTS = {
  water: ['Water', '#9fd8ff'], polymer: ['Polymer base', '#eef1ff'], silk: ['Silk protein', '#f4e6c0'], catalyst: ['Catalyst', '#ffd34d'], stabilizer: ['Stabilizer', '#2ad1ff'],
  glitter: ['Glitter', '#ff6ad5'], soda: ['Baking soda', '#f4f4f4'], vinegar: ['Vinegar', '#f0e8c8'], indicator: ['pH indicator', '#9a5fd0'], acid: ['Lemon acid', '#ffe24d'],
  base: ['Soap base', '#39ff88'], salt: ['Salt', '#ffffff'], glow: ['Glow powder', '#39ff88']
};
const LAB_RECIPES = {
  webfluid: { title: 'Web fluid', goal: 'Brew a new tank of web fluid.', steps: ['polymer', 'silk', 'catalyst', 'heat', 'stir', 'stabilizer'], shelf: ['polymer', 'silk', 'catalyst', 'stabilizer', 'water', 'glitter'], color: '#eef1ff',
    card: "Danny's recipe card: Polymer base, then silk protein, then catalyst. HEAT it (keep it in the green). STIR until the ring is full. Finish with stabilizer." },
  atoms: { title: 'Glow solution', goal: 'Make a solution that glows.', steps: ['water', 'glow', 'stir'], shelf: ['water', 'glow', 'salt', 'vinegar'], color: '#39ff88',
    card: 'Lab sheet: Water first, add glow powder, then stir.' },
  reactions: { title: 'Fizz reaction', goal: 'Make carbon dioxide fizz!', steps: ['soda', 'water', 'vinegar'], shelf: ['soda', 'vinegar', 'water', 'salt', 'acid'], color: '#f0e8c8',
    card: 'Lab sheet: Baking soda, a little water, then vinegar. Stand back!' },
  acids: { title: 'Neutralize an acid', goal: 'Turn the acid neutral (green).', steps: ['acid', 'indicator', 'base', 'stir'], shelf: ['acid', 'indicator', 'base', 'water', 'glitter'], color: '#2f9e44',
    card: 'Lab sheet: Lemon acid, add pH indicator (it turns red), add soap base, stir until green.' }
};
let lab = null;
function openLab(recipe, done, onCancel) {
  lab = { r: recipe, i: 0, mistakes: 0, done, onCancel, col: [], heat: 0, fizz: 0 };
  for (const k in keys) keys[k] = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  $('lab').hidden = false; $('beaker').classList.toggle('bench', !!recipe.actions); $('labTitle').textContent = recipe.title; $('labGoal').textContent = recipe.goal; $('labCard').textContent = recipe.card;
  const potion = !recipe.actions;
  $('beaker').hidden = potion; $('lab').classList.toggle('pot3d', potion); if (potion) { potStart(); rigJars(recipe.shelf); rigPlace(); } else rigOff();
  $('labShelf').innerHTML = (potion ? '' : recipe.shelf.map((k, n) => `<button class="labbtn" data-r="${k}" type="button"><i style="background:${REAGENTS[k][1]}"></i>${n + 1}. ${REAGENTS[k][0]}</button>`).join('')
    + recipe.actions.map(([k, , lab2]) => `<button class="labbtn" data-r="${k}" type="button">${lab2}</button>`).join('')) + `<button class="labbtn" data-r="reset" type="button">R. ${recipe.actions ? 'Start over' : 'Pour it out'}</button>`;
  $('labHelp').textContent = potion ? 'Drag jars into the beaker · hold the mouse and swirl to stir (or hold S) · hold the flame to heat (or H) · R pour out · Esc to leave' : 'Number keys add parts · follow the build sheet · R start over · Esc to leave';
  labDraw('Follow the recipe card. Click ingredients or press their numbers.');
}
function labDraw(msg) {
  const L2 = lab, fill = Math.min(100, 12 + L2.col.length * 14);
  const mix = L2.col.length ? L2.col[L2.col.length - 1] : 'transparent';
  $('labLiquid').style.height = (L2.col.length ? fill : 0) + '%';
  $('labLiquid').style.background = L2.mistakes ? '#6b5a3a' : mix;
  $('beaker').className = (L2.r.actions ? 'bench ' : '') + (L2.heat > 0 ? 'hot ' : '') + (L2.fizz > 0 ? 'fizz' : '');
  $('labMsg').textContent = msg; $('labSteps').textContent = `Step ${Math.min(L2.i + 1, L2.r.steps.length)} of ${L2.r.steps.length}${L2.mistakes ? ' · something went wrong (pour out and retry)' : ''}`;
}
function labAct(k) {
  const L2 = lab; if (!L2) return;
  if (k === 'reset') { L2.i = 0; L2.col = []; L2.heat = 0; L2.fizz = 0; if (L2.mistakes) L2.retries = (L2.retries || 0) + 1; L2.mistakes = 0; sfx('splat'); labDraw('Poured out. Start over.'); return; }
  const want = L2.r.steps[L2.i];
  if (L2.mistakes) { sfx('miss'); labDraw('The mixture is ruined. Pour it out first (R).'); return; }
  if (k === want) {
    L2.i++;
    if (k === 'heat') { L2.heat = 1; sfx('whoosh'); } else if (k === 'stir') sfx('splat'); else if (!REAGENTS[k]) { sfx(k === 'test' ? 'win' : 'punch'); L2.col.push('#2ad1ff'); } else { L2.col.push(REAGENTS[k][1]); sfx('trick'); }
    if (k === 'vinegar' || k === 'base') { L2.fizz = 1; sfx('splat'); }
    if (L2.i >= L2.r.steps.length) {
      L2.col.push(L2.r.color); labDraw('Perfect! It worked!'); sfx('win');
      const score = Math.max(1, 3 - (L2.retries || 0)), cb = L2.done;
      setTimeout(() => { closeLab(); cb && cb(score); }, 1100);
      return;
    }
    labDraw(k === 'heat' ? 'Bubbling nicely...' : k === 'stir' ? 'Stirred.' : k === 'solder' ? 'Soldered. Smells like science.' : k === 'tighten' ? 'Tightened.' : k === 'cut' ? 'Cut along the pattern.' : k === 'sew' ? 'Sewn. Danny pinned it.' : k === 'fit' ? 'It fits!' : `Added ${REAGENTS[k] ? REAGENTS[k][0] : k}.`);
  } else {
    L2.mistakes++; if (REAGENTS[k]) L2.col.push(REAGENTS[k][1]); sfx('hurt'); L2.fizz = k === 'glitter' ? 1 : 0;
    labDraw(k === 'glitter' ? 'Glitter. Why. Why would you add glitter.' : `Wrong step! The card says ${REAGENTS[want] ? REAGENTS[want][0] : want.toUpperCase()} next.`);
  }
}
function closeLab() { lab = null; $('lab').hidden = true; rigOff(); if (state === 'play' && !dlg.open && !cut) lock(); }
function labKey(e) {
  if (e.code === 'Escape') { const c = lab.onCancel; closeLab(); banner('Left the mixing station'); c && c(); return; }
  if (/^Digit[1-9]$/.test(e.code)) { const k = lab.r.shelf[+e.code.slice(5) - 1]; if (k) { if (lab.pot) potPour(k); else labAct(k); } return; }
  if (lab.pot) { if (e.code === 'KeyS') lab.pot.stirHold = true; else if (e.code === 'KeyH') lab.pot.heatHold = true; else if (e.code === 'KeyR') { labAct('reset'); lab.pot.stir = 0; lab.pot.zone = 0; lab.pot.wrongWay = 0; lab.pot.pour = null; lab.pot.queue = null; } return; }
  const act = (lab.r.actions || [['stir', 'KeyS'], ['heat', 'KeyH']]).find(a => a[1] === e.code);
  if (act) labAct(act[0]); else if (e.code === 'KeyR') labAct('reset');
}

/* ---------- Original hero soundtrack (procedural) and a wind rush while swinging ---------- */
let musicOn = true, mus = null;
try { musicOn = localStorage.getItem('thwip-music') !== '0'; } catch (e) {}
const N2F = n => 440 * Math.pow(2, (n - 69) / 12);
// D minor heroic progression: Dm  Bb  F  C, with a soaring motif on top
const PROG = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]];
const MOTIF = [74, null, 77, 81, null, 79, 77, 76, 74, null, 72, 74, 77, null, 76, null, 74, null, 77, 81, 84, null, 81, 79, 77, null, 76, 77, 79, null, 76, null];
function musicStart() {
  if (mus || !AC) return;
  const master = AC.createGain(); master.gain.value = 0; master.connect(AC.destination);
  const comp = AC.createDynamicsCompressor(); comp.connect(master);
  mus = { master, out: comp, step: 0, next: AC.currentTime + 0.1, level: 0, target: 0 };
  mus.timer = setInterval(musicTick, 25);
}
function mNote(t, f, dur, type, vol, cutoff) {
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  let node = o;
  if (cutoff) { const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; o.connect(lp); node = lp; }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g).connect(mus.out); o.start(t); o.stop(t + dur + 0.05);
}
function mDrum(t, kind, vol) {
  if (kind === 'kick') { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.18); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g).connect(mus.out); o.start(t); o.stop(t + 0.25); return; }
  const n = Math.floor(AC.sampleRate * (kind === 'snare' ? 0.18 : 0.05)), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = AC.createBufferSource(); s.buffer = buf; const f = AC.createBiquadFilter(); f.type = kind === 'snare' ? 'bandpass' : 'highpass'; f.frequency.value = kind === 'snare' ? 1800 : 7000;
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'snare' ? 0.18 : 0.05));
  s.connect(f).connect(g).connect(mus.out); s.start(t);
}
function musicTick() {
  if (!mus || !AC) return;
  const want = muted || !musicOn ? 0 : 0.32;
  mus.master.gain.setTargetAtTime(want, AC.currentTime, 0.4);
  const spb = 60 / 132 / 4; // sixteenth notes at 132 bpm
  while (mus.next < AC.currentTime + 0.12) {
    const t = mus.next, st = mus.step, bar = Math.floor(st / 16) % 4, s16 = st % 16, lvl = mus.level, chord = PROG[bar];
    if (want > 0) {
      // pads every bar
      if (s16 === 0) for (const n of chord) mNote(t, N2F(n + 12), spb * 16, 'triangle', 0.05, 1600);
      // arpeggio (always), quieter when calm
      mNote(t, N2F(chord[st % 3] + 24 + (s16 % 8 === 7 ? 12 : 0)), spb * 0.9, 'square', lvl >= 1 ? 0.035 : 0.02, 2600);
      if (lvl >= 1) {
        if (s16 % 4 === 0) mNote(t, N2F(chord[0] - 12), spb * 3.5, 'sawtooth', 0.09, 500);
        if (s16 % 4 === 0) mDrum(t, 'kick', 0.5);
        if (s16 % 2 === 1) mDrum(t, 'hat', 0.12);
      }
      if (lvl >= 2) {
        if (s16 === 4 || s16 === 12) mDrum(t, 'snare', 0.32);
        const m = MOTIF[(st >> 1) % MOTIF.length];
        if (st % 2 === 0 && m) mNote(t, N2F(m), spb * 2.6, 'sawtooth', 0.05, 3200);
      }
    }
    mus.step++; mus.next += spb;
  }
}
// how intense should the music be right now?
function updateMusic(dt) {
  if (!AC) return;
  if (!mus) musicStart();
  let lvl = 1;
  if (state !== 'play' || (P && P.inside) || cut || lecture || pe || dance || lab) lvl = 0;
  else if (P && (P.vel.length() > 22 || thugs.some(t => !t.down && t.state !== 'idle' && t.pos.distanceTo(P.pos) < 30) || (story.fight && !story.c.done))) lvl = 2;
  mus.level = lvl;
  // wind rushing past when you swing fast
  if (!mus.wind) {
    const n = AC.sampleRate * 2, buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.value = 600;
    const g = AC.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(AC.destination); src.start();
    mus.wind = { g, f };
  }
  const sp = P && state === 'play' && !P.inside ? P.vel.length() : 0;
  mus.wind.g.gain.setTargetAtTime(muted ? 0 : clamp((sp - 12) / 40, 0, 1) * 0.16, AC.currentTime, 0.15);
  mus.wind.f.frequency.setTargetAtTime(400 + sp * 20, AC.currentTime, 0.2);
}

/* ---------- Gadgets: collect parts, build blueprints with Danny, use them on number keys ---------- */
const PARTS = { scrap: ['Scrap metal', 'beat up goons'], circuit: ['Circuits', 'beat up goons (bosses drop lots)'], fabric: ['Fabric', 'beat up goons (bosses drop lots)'], capacitor: ['Capacitors', 'beat bosses'] };
gear.parts = Object.assign({ scrap: 0, circuit: 0, fabric: 0, capacitor: 0 }, gear.parts || {});
gear.gadgets = gear.gadgets || {}; gear.upg = gear.upg || {}; gear.bp = gear.bp || {}; gear.kos = gear.kos || 0; gear.carts = gear.carts || 0;
saveGear = () => { try { localStorage.setItem('thwip-gear', JSON.stringify({ shooters: gear.shooters, fluid: gear.fluid, look: gear.look, parts: gear.parts, gadgets: gear.gadgets, upg: gear.upg, bp: gear.bp, kos: gear.kos, carts: gear.carts })); } catch (e) {} };
const pastStep = k => { const order = ['fair', 'blackout', 'coils', 'livewire', 'dance', 'dance2', 'chase', 'reyes', 'nedrescue', 'collector', 'loss', 'may', 'final', 'graduation', 'end']; return order.indexOf(storyStep) > order.indexOf(k); };
// blueprints are found on goons (as you beat more of them) and taken from bosses
const BP_FROM_GOONS = [[5, 'impact'], [8, 'belt'], [12, 'tank'], [20, 'bomb'], [30, 'armor'], [45, 'wings']];
const BP_FROM_BOSS = { tower: ['drone', 'sense'], livewire: ['electric'], collector: ['wings'], blackout: [], final: [] };
function unlockBp(id, why) {
  if (gear.bp[id]) return; gear.bp[id] = true; saveGear();
  const bp = BLUEPRINTS.find(b => b.id === id); banner(`Blueprint found: ${bp.name}!`); sfx('win');
  setTimeout(() => textFrom('ned', `${why} You found the ${bp.name} blueprint! Bring parts to my desk and we can build it.`), 1500);
}
function goonDown(t) {
  if (!hasPowers()) return;
  gear.kos++;
  if (Math.random() < 0.6) addPart('scrap', 1 + (Math.random() < 0.3 ? 1 : 0));
  if (Math.random() < 0.25) addPart('circuit', 1);
  if (Math.random() < 0.25) addPart('fabric', 1);
  for (const [n, id] of BP_FROM_GOONS) if (gear.kos >= n) unlockBp(id, 'Dude! That goon dropped something.');
  saveGear();
}
function bossDown(step) {
  addPart('scrap', 4); addPart('circuit', 3); addPart('fabric', 3); addPart('capacitor', 2);
  for (const id of BP_FROM_BOSS[step] || []) unlockBp(id, 'Whoa, the boss dropped a data chip.');
}
// old saves: unlock what you'd have earned already
{ for (const [n, id] of BP_FROM_GOONS) if (gear.kos >= n) gear.bp[id] = true; if (pastStep('tower') || storyStep === 'finale' || ACT2.includes(storyStep)) { gear.bp.drone = gear.bp.sense = true; } if (pastStep('livewire')) gear.bp.electric = true; if (pastStep('collector')) gear.bp.wings = true; }
function addPart(k, n) { gear.parts[k] = (gear.parts[k] || 0) + n; saveGear(); pop(`+${n} ${PARTS[k][0].toLowerCase()}`); renderGadgets(); }
Object.assign(REAGENTS, { frame: ['Shooter frame', '#9aa0a8'], spring: ['Spring', '#d8d8dc'], cart: ['Web cartridge', '#eef1ff'], chip: ['Circuit chip', '#2f9e44'], wire: ['Copper wire', '#c97a3a'],
  motor: ['Tiny motor', '#5a6470'], cap: ['Capacitor', '#2ad1ff'], cloth: ['Web fabric', '#e3262f'], battery: ['Battery', '#ffd34d'], plate: ['Armor plate', '#3a3f4a'] });
const BUILD_ACTIONS = [['solder', 'KeyS', 'S. Solder'], ['tighten', 'KeyT', 'T. Tighten'], ['test', 'KeyE', 'E. Test it']];
const BLUEPRINTS = [
  { id: 'impact', key: 1, name: 'Impact webs', kind: 'gadget', need: { scrap: 3, circuit: 1 }, desc: 'Pins a thug in place for a long time.', steps: ['frame', 'spring', 'cart', 'tighten', 'test'], shelf: ['frame', 'spring', 'cart', 'wire', 'motor'] },
  { id: 'bomb', key: 2, name: 'Web bomb', kind: 'gadget', need: { scrap: 4, fabric: 2 }, desc: 'Webs up a whole group at once.', steps: ['cloth', 'cart', 'cart', 'tighten', 'test'], shelf: ['cloth', 'cart', 'spring', 'battery', 'frame'] },
  { id: 'drone', key: 3, name: 'Spider-drone', kind: 'gadget', need: { circuit: 3, scrap: 2 }, desc: 'A little helper that zaps nearby enemies.', steps: ['frame', 'motor', 'chip', 'solder', 'battery', 'test'], shelf: ['frame', 'motor', 'chip', 'battery', 'spring', 'cloth'] },
  { id: 'electric', key: 4, name: 'Electric webs', kind: 'gadget', need: { capacitor: 1, circuit: 2 }, desc: "Stuns even bosses. Built from Live Wire's parts.", steps: ['cart', 'cap', 'wire', 'solder', 'test'], shelf: ['cart', 'cap', 'wire', 'chip', 'battery'] },
  { id: 'wings', key: 5, name: 'Web wings', kind: 'gadget', need: { fabric: 3, scrap: 2 }, desc: 'Press 5 in the air to glide between buildings.', steps: ['cloth', 'cloth', 'frame', 'tighten', 'test'], shelf: ['cloth', 'frame', 'spring', 'wire', 'cart'] },
  { id: 'armor', name: 'Suit upgrade: armor', kind: 'upg', need: { scrap: 4, fabric: 2 }, desc: 'Take 25% less damage.', steps: ['plate', 'cloth', 'plate', 'tighten', 'test'], shelf: ['plate', 'cloth', 'frame', 'spring'] },
  { id: 'tank', name: 'Suit upgrade: bigger web tank', kind: 'upg', need: { circuit: 2, scrap: 2 }, desc: 'Webs use 40% less fluid.', steps: ['cart', 'cart', 'wire', 'solder', 'test'], shelf: ['cart', 'wire', 'chip', 'frame'] },
  { id: 'belt', name: 'Suit upgrade: cartridge belt', kind: 'upg', need: { scrap: 3, fabric: 2 }, desc: 'Carry 2 spare web cartridges. When your tank runs dry, a full one snaps in. Brewing at your desk refills them.', steps: ['cloth', 'cart', 'cart', 'frame', 'tighten', 'test'], shelf: ['cloth', 'cart', 'frame', 'spring', 'wire'] },
  { id: 'sense', name: 'Suit upgrade: spider-sense+', kind: 'upg', need: { circuit: 3 }, desc: 'Earlier, wider warnings and an easier perfect dodge.', steps: ['chip', 'wire', 'chip', 'solder', 'test'], shelf: ['chip', 'wire', 'battery', 'cap'] }
];
const hasG = id => !!gear.gadgets[id], hasU = id => !!gear.upg[id];
const needText = need => Object.entries(need).map(([k, n]) => `${n} ${PARTS[k][0].toLowerCase()} (${gear.parts[k] || 0})`).join(', ');
const canBuild = bp => Object.entries(bp.need).every(([k, n]) => (gear.parts[k] || 0) >= n);
function workshop() {
  const parts = Object.entries(gear.parts).map(([k, n]) => `${PARTS[k][0]}: ${n}`).join(' · ');
  const open = BLUEPRINTS.filter(bp => gear.bp[bp.id] && !(bp.kind === 'gadget' ? hasG(bp.id) : hasU(bp.id)));
  const ch = open.map(bp => ({ label: `${bp.name}${bp.key ? ` [${bp.key}]` : ''}: ${needText(bp.need)}${canBuild(bp) ? ' ✓' : ''}`, fn: () => blueprint(bp) }));
  const locked = BLUEPRINTS.filter(bp => !gear.bp[bp.id]).length;
  if (!ch.length && locked) { say('Danny', `No blueprints to build yet. Goons and bosses drop them, so go beat some bad guys! (${locked} blueprint${locked === 1 ? '' : 's'} still out there.) Your parts: ${parts}.`, [{ label: 'On it.' }]); return; }
  if (!ch.length) { say('Danny', "Dude. We built EVERYTHING. You are basically a walking hardware store.", [{ label: 'Heck yeah.' }]); return; }
  ch.push({ label: 'Maybe later.' });
  say('Danny', `Welcome to the workshop! Pick a blueprint. Your parts: ${parts}.${locked ? ` (${locked} more blueprint${locked === 1 ? '' : 's'} to find.)` : ''}`, ch);
}
function buildNow(bp, done) {
  openBench({ steps: bp.steps, shelf: bp.shelf, onDone: done, onCancel: () => say('Danny', "Taking a break? The parts will be right here.", [{ label: 'Okay.' }]) });
}
function blueprint(bp) {
  if (!canBuild(bp)) {
    const miss = Object.entries(bp.need).filter(([k, n]) => (gear.parts[k] || 0) < n).map(([k, n]) => `${n - (gear.parts[k] || 0)} more ${PARTS[k][0].toLowerCase()} (${PARTS[k][1]})`);
    say('Danny', `${bp.name}: ${bp.desc} We still need ${miss.join(' and ')}.`, [{ label: 'On it.' }, { label: 'Other blueprints...', fn: workshop }]);
    return;
  }
  say('Danny', `${bp.name}! ${bp.desc} I'll hold the flashlight. You do the cool part.`, [{ label: "Let's build it!", fn: () => buildNow(bp, () => {
    for (const [k, n] of Object.entries(bp.need)) gear.parts[k] -= n;
    if (bp.kind === 'gadget') gear.gadgets[bp.id] = true; else gear.upg[bp.id] = true; sideDone('gadget');
    if (bp.id === 'belt') { gear.carts = CART_MAX; syncGear(); }
    saveGear(); renderGadgets(); sfx('win'); score += 300;
    banner(bp.key ? `New gadget: ${bp.name}! Press ${bp.key}` : `${bp.name} installed!`);
    setTimeout(() => say('Danny', pickOf(['WE ARE GENIUSES.', 'It works! I am so proud of us. Mostly me. Kidding. Mostly.', 'That is the coolest thing I have ever held. Okay, second coolest.']), [{ label: 'Nice work, Danny.' }]), 1300);
  }) }, { label: 'Not yet.' }]);
}
// using gadgets
const gcd = {};
let drone = null;
function useGadget(n) {
  const bp = BLUEPRINTS.find(b => b.key === n); if (!bp || !hasG(bp.id) || state !== 'play') return;
  if ((gcd[bp.id] || 0) > runTime) { pop(`${bp.name} recharging...`); return; }
  if (bp.id === 'wings') {
    if (P.onGround) { pop('Jump or fall first, then press 5 to glide'); return; }
    P.glide = !P.glide; wingMesh.visible = P.glide; sfx('whoosh'); return;
  }
  if (!webReady(bp.id === 'bomb' ? 8 : bp.id === 'drone' ? 0 : 5)) return;
  if (bp.id === 'impact' || bp.id === 'electric') {
    const t = pickTarget(45); if (!t) { sfx('miss'); pop('No target'); return; }
    const d = t.pos.clone().sub(P.pos).setY(0).normalize();
    if (bp.id === 'impact') {
      t.webbed = t.boss ? 2 : 9; t.stun = t.boss ? 0.8 : 7; t.vel.set(0, 0, 0); hitThug(t, 1, d, 0);
      burst(t.pos, 26, 6, 0xeef1ff); sfx('splat'); pop(t.boss ? 'Webbed (bosses break free fast)' : 'PINNED!'); gcd.impact = runTime + 3;
    } else {
      if (t.boss) { t.stun = 3.5; t.slamW = 0; t.boltW = 0; t.hp -= 3; t.flash = 0.4; if (t.hp <= 0) knockOut(t); }
      else { t.webbed = 6; t.stun = 4; hitThug(t, 2, d, 4); }
      burst(t.pos, 30, 9, 0x5fd3ff); sfx('shot'); sfx('splat'); pop('ZAP!'); gcd.electric = runTime + 6;
    }
  } else if (bp.id === 'bomb') {
    const c = P.pos.clone().addScaledVector(camFwd().setY(0).normalize(), 7); let n2 = 0;
    for (const t of thugs) if (!t.down && t.pos.distanceTo(c) < 10) { t.webbed = t.boss ? 2 : 7; t.stun = t.boss ? 0.6 : 4; t.vel.set(0, 0, 0); n2++; }
    for (let i = 0; i < 4; i++) burst(c.clone().add(new V3(rnd(-3, 3), 1, rnd(-3, 3))), 22, 10, 0xeef1ff);
    sfx('kick'); sfx('splat'); shake = 0.5; pop(n2 ? `WEB BOMB! ${n2} webbed` : 'Web bomb!'); gcd.bomb = runTime + 12;
  } else if (bp.id === 'drone') {
    drone.visible = true; drone.position.copy(P.pos).add(new V3(1.5, 2, 0)); drone.life = 25; drone.zap = 1; sfx('trick'); pop('Spider-drone launched!'); gcd.drone = runTime + 35;
  }
  renderGadgets();
}
// the drone, the glider wings
drone = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), imat(0xd8202a)); body.scale.set(1, 0.6, 1.2); drone.add(body);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), imat(0xeef1ff, true)); eye.position.set(0, 0, 0.33); drone.add(eye);
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 10), imat(0x222222)); r.position.set(x, 0.12, z); drone.add(r); }
  drone.visible = false; scene.add(drone);
}
const zapLine = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 5), new THREE.MeshBasicMaterial({ color: 0x5fd3ff })); zapLine.visible = false; scene.add(zapLine);
const wingMesh = new THREE.Group();
for (const s of [-1, 1]) {
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(s * 1.4, -0.2); sh.lineTo(s * 0.2, -1.1); sh.lineTo(0, -0.9);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshLambertMaterial({ color: 0xd8202a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  m.position.set(s * 0.35, 0.55, -0.1); wingMesh.add(m);
}
wingMesh.visible = false; hero.g.add(wingMesh);
function updateGadgets(dt) {
  if (P.glide) {
    if (P.onGround || P.web || P.wall || !hasG('wings')) { P.glide = false; wingMesh.visible = false; }
    else {
      P.vel.y = Math.max(P.vel.y, -4.5);
      const f = camFwd().setY(0).normalize(), hs = Math.hypot(P.vel.x, P.vel.z);
      if (hs < 30) { P.vel.x += f.x * 16 * dt; P.vel.z += f.z * 16 * dt; }
    }
  }
  if (drone.visible) {
    drone.life -= dt;
    const want = P.pos.clone().add(new V3(Math.sin(time * 1.5) * 2, 2.4 + Math.sin(time * 3) * 0.3, Math.cos(time * 1.5) * 2));
    drone.position.lerp(want, Math.min(1, dt * 3)); drone.rotation.y += dt * 4;
    drone.zap -= dt;
    if (drone.zap <= 0) {
      drone.zap = 1.4;
      let best = null, bd = 25; for (const t of thugs) if (!t.down) { const d = t.pos.distanceTo(drone.position); if (d < bd) { bd = d; best = t; } }
      if (best) {
        const a = drone.position, b = best.pos.clone().add(new V3(0, 0.6, 0)), mid = a.clone().add(b).multiplyScalar(0.5);
        zapLine.position.copy(mid); zapLine.scale.set(1, a.distanceTo(b), 1); zapLine.lookAt(b); zapLine.rotateX(Math.PI / 2); zapLine.visible = true; setTimeout(() => { zapLine.visible = false; }, 120);
        if (best.boss) { best.hp -= 1; best.flash = 0.2; if (best.hp <= 0) knockOut(best); } else hitThug(best, 1, b.clone().sub(a).setY(0).normalize(), 3);
        sfx('shot');
      }
    }
    if (drone.life <= 0) { drone.visible = false; burst(drone.position, 10, 4, 0xd8202a); }
  }
}
function renderGadgets() {
  const el = $('gadgets'); if (!el) return;
  const own = BLUEPRINTS.filter(b => b.key && hasG(b.id));
  el.hidden = !own.length || !hasPowers();
  el.innerHTML = own.map(b => { const cd = Math.max(0, (gcd[b.id] || 0) - runTime); return `<span class="${cd > 0 ? 'cd' : ''}${b.id === 'wings' && P && P.glide ? ' on' : ''}"><b>${b.key}</b>${b.name}${cd > 0 ? ` ${Math.ceil(cd)}s` : ''}</span>`; }).join('');
}

/* ---------- Origin: you and Danny build the web fluid, web-shooters and suit together ---------- */
Object.assign(REAGENTS, { redcloth: ['Red fabric', '#d8202a'], bluecloth: ['Blue fabric', '#2350c8'], lenses: ['Goggle lenses', '#eef1ff'], tape: ['Duct tape', '#9aa0a8'], watch: ['Old watch band', '#3a3a40'] });
const SEW_ACTIONS = [['cut', 'KeyC', 'C. Cut pattern'], ['sew', 'KeyS', 'S. Sew'], ['fit', 'KeyE', 'E. Try it on']];
let originBuilt = 0; // 0 nothing, 1 fluid, 2 shooters, 3 suit
const ORIGIN_BUILDS = [
  { intro: "Step one: web fluid. Spiders make silk, right? So we need something like it. I'm useless at chemistry, but you're the one acing it. I'll write down whatever works.",
    go: "Let's invent it.",
    recipe: { title: 'Invent web fluid', goal: "Work out a formula with Danny. He'll write it on a card.", steps: ['polymer', 'silk', 'catalyst', 'heat', 'stir', 'stabilizer'], shelf: ['polymer', 'silk', 'catalyst', 'stabilizer', 'water', 'glitter'], color: '#eef1ff',
      card: "Your scribbles from chem class: Polymer base, then silk protein, then catalyst. HEAT it. STIR it. Stabilizer last so it doesn't dissolve." },
    done: () => { gear.fluid = 100; gear.warned = false; saveGear(); },
    after: "It's... it's STICKY. Dude, it's SO sticky! Okay, I'm writing this on a recipe card. You'll need to brew more at your desk when you run low." },
  { intro: "Step two: something to shoot it with. I took apart my old RC car and my calculator. You design them, I'll do the wiring. Fair warning: I've never built a weapon. Wait, it's not a weapon. It's a... web gun.",
    go: "Let's design them.",
    designShooters: true,
    recipe: { title: 'Build web-shooters', goal: 'Assemble the web-shooters with Danny.', steps: ['watch', 'frame', 'spring', 'cart', 'wire', 'solder', 'tighten', 'test'], shelf: ['watch', 'frame', 'spring', 'cart', 'wire', 'chip'], color: '#2ad1ff', actions: BUILD_ACTIONS,
      card: "Danny's sketch: Old watch band, shooter frame, spring, web cartridge, copper wire. SOLDER the trigger, TIGHTEN it, TEST it (not on Danny)." },
    done: () => { gear.shooters = true; saveGear(); syncGear(); },
    after: "THWIP! It hit the ceiling! It's still up there! Okay okay okay. Keep them on. Taking them off just means they sit on your desk." },
  { intro: "Last thing: a suit. You can't swing around in a hoodie, people will know it's you. I've got my cosplay leftovers and a sewing kit. You design it and sew it, I'll pin. Make it YOURS.",
    go: "Let's sew.", design: true,
    recipe: { title: 'Sew the suit', goal: 'Make a suit with Danny. No mask, no secret identity.', steps: ['redcloth', 'bluecloth', 'cut', 'sew', 'lenses', 'tape', 'sew', 'fit'], shelf: ['redcloth', 'bluecloth', 'lenses', 'tape', 'glitter'], color: '#d8202a', actions: SEW_ACTIONS,
      card: "Danny's pattern: Red fabric, blue fabric, CUT the pattern, SEW it, add goggle lenses for eyes, duct tape the seams, SEW again, then TRY IT ON." },
    done: () => {},
    after: "It actually looks good. Like, really good. Okay, final question. What does it look like?" }
];
function originBuildNext() {
  if (originStep === 'ned') originStep = 'build';
  const b = ORIGIN_BUILDS[originBuilt];
  if (!b) return;
  say('Danny', b.intro, [
    b.design ? { label: b.go, fn: () => openDesigner({ origin: true }) } :
    b.designShooters ? { label: b.go, fn: () => openShooterDesigner({ origin: true, onDone: () => setTimeout(() => openBench({ steps: b.recipe.steps, shelf: b.recipe.shelf, look: gear.look, doneLine: "THWIP! It hit the ceiling! It's still up there!",
      onCancel: () => say('Danny', "Taking a break? Your design is saved. Come back to the desk to finish building them.", [{ label: 'Okay.' }]), onDone: () => {
      b.done(); originBuilt++; score += 100; banner(`Web-shooters built: ${gear.look.name}!`);
      say('Danny', `"${gear.look.name}." ` + b.after, [{ label: 'Next!', fn: originBuildNext }, { label: 'Give me a minute.', fn: () => banner('Talk to Danny when you want to keep building') }]);
    } }), 400) }) } :
    { label: b.go, fn: () => openLab(b.recipe, () => {
      b.done(); originBuilt++; sfx('win'); score += 100;
      if (originBuilt < ORIGIN_BUILDS.length) {
        banner(originBuilt === 1 ? 'You invented web fluid!' : 'Web-shooters built!');
        say('Danny', b.after, [{ label: 'Next!', fn: originBuildNext }, { label: 'Give me a minute.', fn: () => banner('Talk to Danny when you want to keep building') }]);
      } else originSuitDone(b.after);
    }, () => say('Danny', "Taking a break? Cool. Come back to the desk when you're ready.", [{ label: 'Okay.' }])) },
    { label: 'In a minute.' }
  ]);
}
// your very first suit: designed and sewn in the suit designer, with Danny
function originSewn(s) {
  originBuilt = ORIGIN_BUILDS.length; sfx('win'); score += 100; banner('Suit finished!');
  applySuit(s.id); originStep = 'suit'; setSuitOn(false);
  setTimeout(() => say('Danny', `"${s.name}." Dude. It actually looks good. Like, REALLY good. We made this. US. It's on the rack in your closet!`, [
    { label: 'Suit up right now!', fn: () => { setSuitOn(true); finishOrigin(); say('You', "With great... uh. Okay, let's go.", [{ label: 'Go!' }]); } },
    { label: 'In a sec.' }
  ]), 500);
}
function originSuitDone(line) {
  banner('Suit finished!');
  const finish = s => {
    applySuit(s.id); originStep = 'suit'; setSuitOn(false);
    say('Danny', `${s.name}. Love it. We made this. US. Go put it on, it's on the rack in your closet!`, [
      { label: 'Suit up right now!', fn: () => { setSuitOn(true); finishOrigin(); say('You', "With great... uh. Okay, let's go.", [{ label: 'Go!' }]); } },
      { label: 'In a sec.' }
    ]);
  };
  say('Danny', line, SUITS.filter(s => ['classic', 'scarlet', 'black', 'stealth'].includes(s.id)).map(s => ({ label: s.name, fn: () => finish(s) })));
}
/* ---------- Baron, part 1: stay hidden. Tail a van, eavesdrop, then watch the Baron's meeting ---------- */
let spy = null;
const SPY_HIGH = () => P.pos.y > 8 || !!P.wall;
function spyClear() {
  if (spy) for (const m of spy.props) scene.remove(m);
  spy = null; $('spyHud').hidden = true;
}
function spyHud(title, a, aLab, sus, line) {
  const el = $('spyHud'); el.hidden = false;
  el.innerHTML = `<b>${title}</b><div class="sb"><i style="width:${Math.round(a * 100)}%"></i><span>${aLab}</span></div><div class="sb sus"><i style="width:${Math.round(sus * 100)}%"></i><span>Suspicion</span></div>${line ? `<p>${line}</p>` : ''}`;
}
function spyGoon(pos, yaw) {
  const f = makeFigure({ hairStyle: 'bald', body: GOON_SUIT, legs: 0x15151c, head: 0xc89a7a, arms: GOON_SUIT, boots: 0x111111 });
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.06), imat(0xffcc33)); tie.position.set(0, 0.35, 0.27); f.g.add(tie);
  f.g.position.set(pos.x, R, pos.z); f.g.rotation.y = yaw; scene.add(f.g); return f;
}
const ix = (i, j) => new V3(-HALF + i * PITCH, 0, -HALF + j * PITCH);
// Step 1: tail a goon van from a distance
function startTail() {
  spyClear();
  let i = 3 + ((Math.random() * (N - 6)) | 0), j = 3 + ((Math.random() * (N - 6)) | 0), axis = Math.random() < 0.5 ? 0 : 1, last = null;
  const path = [ix(i, j)];
  for (let k = 0; k < 6; k++) {
    let dir = Math.random() < 0.5 ? -1 : 1, steps = 2;
    for (let tries = 0; tries < 4; tries++) {
      const ni = axis === 0 ? i + dir * steps : i, nj = axis === 1 ? j + dir * steps : j;
      if (ni >= 2 && ni <= N - 2 && nj >= 2 && nj <= N - 2 && (axis + ',' + dir) !== last) break;
      dir = -dir; if (tries === 2) steps = 1;
    }
    i = axis === 0 ? clamp(i + dir * steps, 2, N - 2) : i; j = axis === 1 ? clamp(j + dir * steps, 2, N - 2) : j;
    last = axis + ',' + -dir; path.push(ix(i, j)); axis = 1 - axis;
  }
  const van = sedan(path[0].x, path[0].z, 0); van.scale.set(1.15, 1.25, 1.15);
  spy = { kind: 'tail', path, seg: 0, k: 0, van, sus: 0, lost: 0, started: false, props: [van], S: path[0].clone() };
}
function tailReset(why) {
  banner(why); sfx('miss');
  const s = spy; s.seg = 0; s.k = 0; s.sus = 0; s.lost = 0; s.started = false; s.van.position.set(s.path[0].x, 0, s.path[0].z); s.S.copy(s.path[0]);
  textFrom('ned', why.includes('saw') ? 'Too close, dude! Stay up high and keep your distance. The van went back to where it started. Try again.' : 'You lost them! The van circled back to the start. Try again.');
}
function updateTail(dt) {
  const s = spy, v = s.van.position, d = Math.hypot(P.pos.x - v.x, P.pos.z - v.z), d3 = Math.hypot(d, P.pos.y);
  if (!s.started) {
    spyHud('Tail the van', 0, 'Get close (stay hidden)', 0, d < 70 ? '' : 'The van is parked. Get within 70m.');
    if (d < 70) { s.started = true; banner("It's moving! Follow it. Don't get too close."); sfx('buzz'); }
    return;
  }
  const a = s.path[s.seg], b = s.path[s.seg + 1], len = a.distanceTo(b);
  s.k += dt * 9 / len;
  if (s.k >= 1) { s.k = 0; s.seg++; if (s.seg >= s.path.length - 1) { tailDone(); return; } }
  const A = s.path[s.seg], B = s.path[s.seg + 1];
  v.set(A.x + (B.x - A.x) * s.k, 0, A.z + (B.z - A.z) * s.k); s.van.rotation.y = Math.atan2(-(B.z - A.z), B.x - A.x) + Math.PI; s.S.copy(v);
  const close = d3 < 6 || (d < 14 && !SPY_HIGH());
  s.sus = clamp(s.sus + (close ? dt * (d3 < 6 ? 1.2 : 0.55) : -dt * 0.2), 0, 1);
  s.lost = d > 95 ? s.lost + dt : 0;
  const prog = (s.seg + s.k) / (s.path.length - 1);
  spyHud('Tail the van', prog, 'Route', s.sus, s.lost > 0 ? `Losing them... ${Math.ceil(6 - s.lost)}` : close ? 'Too close! Back off!' : '');
  if (s.sus >= 1) tailReset('The driver saw you!');
  else if (s.lost > 6) tailReset('You lost the van!');
}
function tailDone() {
  const S = spy.path[spy.path.length - 1].clone(), cb = spy.onDone; spyClear();
  if (cb) { banner('You followed them all the way!'); sfx('win'); cb(S); return; }
  banner("They're unloading at the Baron's warehouse!"); sfx('win'); score += 300;
  baronStep = 'listen'; startListen(LAIRS.warehouse.S.clone(), LISTEN_WAREHOUSE, () => {
    baronStep = 'spy'; spawnBaronMeet(); tracked = 'baron'; score += 400;
    textFrom('ned', "The Baron himself is going to be at that meeting?? Okay. It's on your map. Get up on a roof and just WATCH. Don't fight. We need to know what he's planning.");
    banner('New quest: Spy on the Baron');
  });
}
// Eavesdropping: stay up high, close enough to hear, far enough not to be seen
const LISTEN_WAREHOUSE = [
  ['Goon', "Boxes go in the back. Careful, that's the Baron's stuff."],
  ['Goon 2', 'What even is in these?'],
  ['Goon', "Don't ask. Last guy who asked is now a fish."],
  ['Goon 2', 'You hear the spider took down Rico\'s whole crew?'],
  ['Goon', "Yeah. The Baron's NOT happy. *phone buzzes* ...It's him. Speaker."],
  ['The Baron (phone)', 'Is my shipment safe?'],
  ['Goon', 'Yes, Mr. Baron. No spider anywhere.'],
  ['The Baron (phone)', 'Good. Friday night. The waterfront. I want every man there. We discuss the spider... and our partner.'],
  ['Goon 2', '...Partner? He hung up.']
];
function startListen(S, lines, done) {
  spyClear();
  const g1 = spyGoon(new V3(S.x + 3, 0, S.z + 3), -Math.PI / 2), g2 = spyGoon(new V3(S.x + 1.2, 0, S.z + 3), Math.PI / 2), van = sedan(S.x - 2, S.z - 3.5, 0);
  spy = { kind: 'listen', S: new V3(S.x + 2, 0, S.z + 3), lines, done, prog: 0, sus: 0, shown: -1, line: '', props: [g1.g, g2.g, van], g1, g2, t: 0 };
  tracked = 'baron';
}
function updateListen(dt) {
  const s = spy, d = Math.hypot(P.pos.x - s.S.x, P.pos.z - s.S.z), high = SPY_HIGH();
  s.t += dt; s.g1.L.armR.rotation.x = Math.sin(s.t * 3) * 0.4 - 0.3; s.g2.L.armL.rotation.x = Math.sin(s.t * 2.3 + 1) * 0.3;
  if (d > 60) { spyHud('Eavesdrop', s.prog, 'Listening', s.sus, 'Get closer (up high) to hear them.'); return; }
  const hearing = d < 34, seen = (d < 16 && !high) || Math.hypot(d, P.pos.y) < 7;
  s.sus = clamp(s.sus + (seen ? dt * 0.6 : -dt * 0.15), 0, 1);
  if (hearing && !seen) s.prog = Math.min(1, s.prog + dt / (s.lines.length * 3.4));
  const n = Math.min(s.lines.length - 1, Math.floor(s.prog * s.lines.length));
  if (hearing && s.prog > 0 && n !== s.shown) { s.shown = n; s.line = `<b>${s.lines[n][0]}:</b> ${s.lines[n][1]}`; sfx('buzz'); }
  spyHud('Eavesdrop', s.prog, 'Listening', s.sus, seen ? "They might see you! Get up high!" : !hearing ? 'Too far. Move a little closer.' : s.line);
  if (s.sus >= 1) {
    banner('Spotted! They clammed up.'); sfx('miss'); s.prog = 0; s.shown = -1; s.sus = 0; s.line = '';
    textFrom('ned', "Dude, they saw you. Get on a roof or a wall and wait for them to calm down. They'll start over.");
  } else if (s.prog >= 1 && n === s.lines.length - 1) { s.t2 = (s.t2 || 0) + dt; if (s.t2 > 3) { const f = s.done; spyClear(); banner('Got it!'); sfx('win'); f(); } }
}
function updateSpy(dt) {
  if (!spy) return;
  if (spy.kind === 'tail') updateTail(dt); else updateListen(dt);
}
// Step 4 (after the meeting): now you finally hit the Baron's crew
function startRaid() {
  if (baron) for (const m of baron.props) scene.remove(m);
  baron = null; spawnBaronMeet(); baronStep = 'raid'; tracked = 'baron';
}
function raidIntro() {
  const { S, B, carA, c } = baron, Bp = B.g.position, head = new V3(Bp.x, 3.7, Bp.z), L = new V3(S.x, R, S.z + 9);
  const land = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(L); P.vel.set(0, 0, 0); P.onGround = true; const d = new V3(S.x - L.x, 0, S.z - L.z); yaw = Math.atan2(-d.x, -d.z); pitch = 0.15; P.face.copy(d.normalize()); };
  baronStep = 'fight';
  startShots([
    { dur: 2.6, cap: ['', 'The shipment. This time you crash the party.'], enter: land, cam: k => [new V3(S.x + 12 - k * 3, 6, S.z + 16), new V3(S.x, 1.5, S.z - 1)] },
    { dur: 3, cap: ['You', "Hey, Baron! Your 'minor pest' is here."], cam: k => [L.clone().add(new V3(1.5, 1.2, 2.4 - k * 0.3)), L.clone().setY(1.4)] },
    { dur: 3.2, cap: ['The Baron', "So THIS is the spider. Smaller than I imagined. Boys? Squash the bug."],
      enter: () => { B.g.rotation.y = Math.atan2(L.x - Bp.x, L.z - Bp.z); B.L.armR.rotation.x = -2.4; faceGoons(L); },
      cam: k => [new V3(Bp.x + 2.5, 1.3, Bp.z + 5 - k * 0.5), head] },
    { dur: 2.6, cap: ['', 'The Baron drives off. His goons close in...'],
      enter: () => { B.g.visible = false; baron.carX = carA.position.x; sfx('kick'); }, tick: k => { carA.position.x = baron.carX - k * k * 70; },
      cam: () => [new V3(S.x + 3.5, 4.5, S.z + 19), new V3(S.x, 1, S.z - 3)] }
  ], () => { land(); faceGoons(L); carA.visible = false; for (const t of c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); } banner("Fight the Baron's goons!"); });
}
/* ---------- Tall buildings have lobbies: climb real stairs to shops on the upper floors ---------- */
const TW = { x: 300, z: 300, y: 900, W: 30, D: 22, FH: 8, floors: 4 }, TW_DOORS = [];
{
  const X = TW.x, Z = TW.z, Y = TW.y, hw = TW.W / 2, hd = TW.D / 2, top = Y + TW.FH * TW.floors;
  const walls = [], slabs = [], steps = [], rails = [];
  addSolidAll(X - hw, Z - hd, TW.W, TW.D, Y - 1, Y, slabs);                       // ground floor
  addSolidAll(X - hw - 0.5, Z - hd - 0.5, TW.W + 1, 0.5, Y, top, walls);          // north wall
  addSolidAll(X - hw - 0.5, Z + hd, TW.W + 1, 0.5, Y, top, walls);                // south wall (shop doors)
  addSolidAll(X - hw - 0.5, Z - hd, 0.5, TW.D, Y, top, walls);                    // west
  addSolidAll(X + hw, Z - hd, 0.5, TW.D, Y, top, walls);                          // east
  addSolidAll(X - hw, Z - hd, TW.W, TW.D, top, top + 0.5, slabs);                 // roof
  // stairwell along the north wall: two lanes, flights switch back and forth between floors
  const sx0 = X - 9.5, run = 15.6, n = 24, tread = run / n, rise = TW.FH / n, LW = 3.4, laneA = Z - hd, laneB = Z - hd + LW;
  for (let f = 1; f < TW.floors; f++) {
    const y = Y + f * TW.FH;
    addSolidAll(X - hw, Z - hd, sx0 - (X - hw), TW.D, y - 0.4, y, slabs);          // west landing
    addSolidAll(sx0 + run, Z - hd, X + hw - sx0 - run, TW.D, y - 0.4, y, slabs);    // east side
    addSolidAll(sx0, laneB + LW, run, Z + hd - laneB - LW, y - 0.4, y, slabs);     // middle, south of the stairs
    addSolidAll(sx0, laneB + LW, run, 0.15, y, y + 1.1, rails);                     // railing at the stair opening
  }
  for (let f = 0; f < TW.floors - 1; f++) {
    const base = Y + f * TW.FH, even = f % 2 === 0, lz = even ? laneA : laneB;
    for (let i = 0; i < n; i++) {
      const x = even ? sx0 + i * tread : sx0 + run - (i + 1) * tread;
      addSolidAll(x, lz, tread + 0.02, LW, base, base + (i + 1) * rise, steps);
    }
    addSolidAll(sx0, laneB - 0.05, run, 0.1, base, base + TW.FH - 0.4, rails);      // divider between the two flights
  }
  const mat = (c, e) => new THREE.MeshLambertMaterial({ color: c, emissive: e || 0 });
  scene.add(new THREE.Mesh(merge(walls), mat(0x8a6f5a, 0x0c0806)));
  scene.add(new THREE.Mesh(merge(slabs), mat(0x4a4640, 0x050505)));
  scene.add(new THREE.Mesh(merge(steps), mat(0x6e6960, 0x060606)));
  scene.add(new THREE.Mesh(merge(rails), mat(0x2a3140)));
  // doors on the south wall: two per floor (the ground floor has the street exit instead of a second shop)
  const doorMat = mat(0x3a2618, 0x0a0604);
  for (let f = 0; f < TW.floors; f++) {
    const y = Y + f * TW.FH;
    for (const [s, dx] of [[0, -6], [1, 8]]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(2, 2.8, 0.12), doorMat); door.position.set(X + dx, y + 1.4, Z + hd - 0.07); scene.add(door);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), signMats[0]); sign.position.set(X + dx, y + 3.4, Z + hd - 0.08); sign.rotation.y = Math.PI; scene.add(sign);
      TW_DOORS.push({ f, s, x: X + dx, y: y + R, z: Z + hd - 2.2, sign, exit: f === 0 && s === 1 });
    }
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.2), new THREE.MeshBasicMaterial({ map: canvasTex(128, 48, g => { g.fillStyle = '#1a1e45'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#ffd34d'; g.font = 'bold 30px Impact, sans-serif'; g.textAlign = 'center'; g.fillText(f ? `FLOOR ${f + 1}` : 'LOBBY', 64, 36); }) }));
    lbl.position.set(X + 1, y + 3.4, Z + hd - 0.08); lbl.rotation.y = Math.PI; scene.add(lbl);
  }
  const exitSign = TW_DOORS.find(d => d.exit).sign;
  exitSign.material = new THREE.MeshBasicMaterial({ map: canvasTex(128, 32, g => { g.fillStyle = '#2f9e44'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#fff'; g.font = 'bold 22px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('EXIT', 64, 24); }) });
  for (let f = 0; f < TW.floors; f++) { const l = new THREE.PointLight(0xffd9a8, 0.5, 22, 2); l.position.set(X, Y + f * TW.FH + 6.5, Z + 2); scene.add(l); }
  TW.top = top;
}

/* ---------- Crown Tower: the Baron's gang tower. Five floors of goons between you and the roof ---------- */
const GT = { x: -300, z: 300, y: 1200, W: 40, D: 28, H: 7, FS: 7.5, S0: 6.5, RUN: 10.5, LW: 3.6, n: 22 };
const GT_FLOORS = [
  { name: 'The Lobby', sign: 'CROWN HOLDINGS', floor: 0xd8d2c4, wall: 0x3a2618,
    intro: [['The Baron', '(over the speakers) Well, well. The bug came in through the FRONT door. Boys? Show our guest out.'], ['Goon', 'Nobody gets past the lobby. Nobody.']],
    goons: [[-6, -3, 'm'], [0, -1, 'm'], [6, -3, 'm'], [-12, -9, 'g'], [12, -9, 'g']] },
  { name: 'The Crown Room', sign: 'THE CROWN ROOM · CASINO', floor: 0x5a1020, wall: 0x1a1018,
    intro: [['The Baron', 'My casino. Every chip on these tables was paid for by this city. Deal him in, boys.'], ['Goon', 'House always wins, bug.']],
    goons: [[-3, 1, 'm'], [3, 1, 'm'], [0, -7, 's'], [-4, 9, 'm'], [4, 9, 's'], [14, -10, 'g']] },
  { name: 'The Vault', sign: 'VAULT · AUTHORIZED ONLY', floor: 0x55575c, wall: 0x3a3d44,
    intro: [['The Baron', "You're standing on forty million dollars, bug. I'd hate for you to bleed on it."], ['Goon', "Big Tony! He's all yours!"]],
    goons: [[0, -4, 'b'], [-7, -2, 's'], [7, -2, 'm'], [-12, -9, 'g'], [12, -9, 'g'], [-4, 4, 'm'], [4, 4, 'm']] },
  { name: 'Security', sign: 'SECURITY · CAMERAS', floor: 0x23262e, wall: 0x1c2230,
    intro: [['Knuckles', "I've watched you on the cameras all night, bug. Floor by floor. Now it's my turn."], ['The Baron', 'Knuckles has never lost a fight. Not once.']],
    goons: [[0, -5, 'K'], [-8, -2, 'm'], [8, -2, 's'], [-14, -9, 'g'], [14, -9, 'g'], [0, 3, 'm']] },
  { name: 'The Penthouse', sign: 'THE BARON', floor: 0x15151a, wall: 0x2a0a12,
    intro: [['The Baron', "My penthouse. My Crown Guard. Get through them and I'll be waiting on the roof. With her."], ['Crown Guard', 'For the Baron!']],
    goons: [[0, -5, 'b'], [-6, -3, 's'], [6, -3, 's'], [-12, -8, 'g'], [12, -8, 'g'], [-4, 2, 'm'], [4, 2, 'm']] }
];
const GT_NED = [
  "I hacked their elevator. ...It's broken. Like, actually broken. Stairs it is! Maya's on the roof, man. Keep going.",
  'A CASINO? In a tower full of gangsters? Okay, that tracks. Three more floors.',
  "I can see you on their cameras! You look awesome. Also there's a giant guy with a lot of keys on the next floor. Be careful.",
  "Knuckles is DOWN?! The guy has never lost! Penthouse, then the roof. Go get her.",
  "That's it, that's the last floor. The roof stairs are open. Maya's up there. Go!"
];
const gtY = f => GT.y + f * GT.FS;
const gtStart = f => new V3(GT.x - 15, gtY(f) + R, GT.z + 10);
// the stairwell sits in the north-east corner: flights switch back and forth, each one locked by a laser gate until its floor is clear
const gtStair = f => f >= GT_FLOORS.length - 1 ? new V3(GT.x + 5.2, gtY(f) + R, GT.z - GT.D / 2 + 2)
  : f % 2 === 0 ? new V3(GT.x + GT.S0 - 1.3, gtY(f) + R, GT.z - GT.D / 2 + GT.LW / 2) : new V3(GT.x + GT.S0 + GT.RUN + 1.3, gtY(f) + R, GT.z - GT.D / 2 + GT.LW * 1.5);
const GT_GATES = [], GT_LIDS = [];
function gtLock(f, locked) {
  const g = GT_GATES[f], l = GT_LIDS[f + 1];
  if (g) { g.b.off = !locked; g.m.visible = false; }
  if (l) { l.b.off = !locked; l.m.visible = false; }
  if (GT_LIGHTS[f]) GT_LIGHTS[f].material.color.setHex(locked ? 0xff2a2a : 0x39ff88);
}
const gtExit = () => new V3(GT.x - 15, gtY(0) + R, GT.z + GT.D / 2 - 1.6);
const GT_LIGHTS = [];
const gtLight = new THREE.PointLight(0xffe2b0, 1.1, 70, 1.4); gtLight.position.set(GT.x, gtY(0) + 6, GT.z); scene.add(gtLight);
{
  const X = GT.x, Z = GT.z, hw = GT.W / 2, hd = GT.D / 2;
  for (let f = 0; f < GT_FLOORS.length; f++) {
    const F = GT_FLOORS[f], Y = gtY(f), geos = {};
    const put = (col, g) => (geos[col] = geos[col] || []).push(g);
    const box = (w, h, d, u, y, v, col, solid = true) => { put(col, boxGeo(w, h, d, X + u, Z + v).translate(0, Y + y, 0)); if (solid) addSolidAll(X + u - w / 2, Z + v - d / 2, w, d, Y + y, Y + y + h); };
    const glow = (w, h, d, u, y, v, col) => box(w, h, d, u, y, v, 'b' + col, false);
    const cyl = (r, h, u, y, v, col, solid = true) => { put(col, nonIdx(new THREE.CylinderGeometry(r, r, h, 14), X + u, Y + y + h / 2, Z + v)); if (solid) addSolidAll(X + u - r, Z + v - r, 2 * r, 2 * r, Y + y, Y + y + h); };
    const sign = (text, w, h, u, y, v, ry, bg, fg) => lairSign(text, w, h, X + u, Y + y, Z + v, ry, bg, fg);
    // shell: floor (with the stairwell hole above the ground floor), walls, gold trim, and a ceiling on the top floor
    const { S0, RUN, LW, FS } = GT, hole = -hd + 2 * LW, last = f === GT_FLOORS.length - 1;
    if (f === 0) box(GT.W + 1, 0.5, GT.D + 1, 0, -0.5, 0, F.floor);
    else {
      box(S0 + hw + 0.5, 0.5, GT.D + 1, (S0 - hw - 0.5) / 2, -0.5, 0, F.floor); box(hw + 0.5 - S0 - RUN, 0.5, GT.D + 1, (S0 + RUN + hw + 0.5) / 2, -0.5, 0, F.floor);
      box(RUN, 0.5, hd + 0.5 - hole, S0 + RUN / 2, -0.5, (hole + hd + 0.5) / 2, F.floor);
      box(RUN, 1.1, 0.15, S0 + RUN / 2, 0, hole + 0.08, 0x2a3140);
      // laser lid over the hole: solid until the floor below is clear
      const lb = addSolidAll(X + S0, Z - hd, RUN, 2 * LW, Y - 0.5, Y);
      const lm = new THREE.Mesh(new THREE.BoxGeometry(RUN, 0.08, 2 * LW, 12, 1, 6), new THREE.MeshBasicMaterial({ color: 0xff2a3a, wireframe: true })); lm.position.set(X + S0 + RUN / 2, Y - 0.1, Z - hd + LW); scene.add(lm);
      GT_LIDS[f] = { b: lb, m: lm };
    }
    if (last) box(GT.W + 1, 0.5, GT.D + 1, 0, FS - 0.5, 0, 0x2a2a2e);
    box(GT.W + 1, FS, 0.5, 0, 0, -hd - 0.25, F.wall); box(GT.W + 1, FS, 0.5, 0, 0, hd + 0.25, F.wall);
    box(0.5, FS, GT.D, -hw - 0.25, 0, 0, F.wall); box(0.5, FS, GT.D, hw + 0.25, 0, 0, F.wall);
    glow(GT.W, 0.2, 0.1, 0, GT.H - 0.6, -hd + 0.02, 0xffcc33); glow(GT.W, 0.2, 0.1, 0, GT.H - 0.6, hd - 0.02, 0xffcc33);
    sign(F.sign, 14, 1.8, -6, 4.9, -hd + 0.08, 0, '#1a0a10', '#ffcc33');
    const lampAt = (u, v) => { const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xff2a2a })); lamp.position.set(X + u, Y + 4.2, Z + v); scene.add(lamp); GT_LIGHTS.push(lamp); };
    if (!last) {
      // this floor's flight of stairs up, with a divider and a laser gate at the bottom
      const even = f % 2 === 0, lz = even ? -hd : -hd + LW, tread = RUN / GT.n, rise = FS / GT.n;
      for (let i = 0; i < GT.n; i++) { const x = even ? S0 + i * tread : S0 + RUN - (i + 1) * tread; box(tread + 0.02, (i + 1) * rise, LW, x + tread / 2, 0, lz + LW / 2, 0x6e6960); }
      box(RUN, FS - 0.4, 0.12, S0 + RUN / 2, 0, -hd + LW, 0x2a3140);
      const gu = even ? S0 - 0.25 : S0 + RUN + 0.25, gv = lz + LW / 2;
      const gb = addSolidAll(X + gu - 0.15, Z + gv - LW / 2, 0.3, LW, Y, Y + 3.6), gm = new THREE.Group();
      for (let k = 0; k < 6; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, LW), imat(0xff2a3a, true)); bar.position.y = 0.4 + k * 0.6; gm.add(bar); }
      gm.position.set(X + gu, Y, Z + gv); scene.add(gm); GT_GATES[f] = { b: gb, m: gm };
      box(0.25, 3.6, 0.25, gu, 0, lz + 0.12, 0x2a2a30); box(0.25, 3.6, 0.25, gu, 0, lz + LW - 0.12, 0x2a2a30);
      lampAt(gu, lz + LW + 0.3);
      sign('STAIRS ↑', 3.2, 0.9, S0 + RUN / 2, 5.9, -hd + 0.08, 0, '#2a0a12', '#ffffff');
    } else {
      box(2.6, 3.4, 0.3, 5.2, 0, -hd + 0.15, 0x2a2a30, false); glow(2.9, 0.15, 0.35, 5.2, 3.4, -hd + 0.15, 0xffcc33);
      sign('ROOF ↑', 3.2, 0.9, 5.2, 4.9, -hd + 0.08, 0, '#2a0a12', '#ffffff'); lampAt(7, -hd + 0.4);
    }
    if (f === 0) {
      box(2.8, 3.6, 0.3, -15, 0, hd - 0.15, 0x15151c, false); sign('EXIT', 2.4, 0.7, -15, 4, hd - 0.08, Math.PI, '#2f9e44', '#ffffff');
      box(8, 1.2, 1.6, -5, 0, -8, 0x5a3b26); glow(8.2, 0.1, 1.8, -5, 1.2, -8, 0xffcc33);
      for (const [u, v] of [[-9, -3], [9, -3], [-9, 5], [9, 5]]) { cyl(0.7, GT.H, u, 0, v, 0xe8e0d0); glow(1.6, 0.3, 1.6, u, GT.H - 0.3, v, 0xffcc33); }
      box(3, 0.04, GT.D - 2, -15, 0, 0, 0x8a1a2a, false);
      box(0.2, 3.4, 3, -hw + 0.1, 0, -6, 0x9aa0a8, false); sign('OUT OF ORDER', 3, 0.7, -hw + 0.12, 3.9, -6, Math.PI / 2, '#ffffff', '#c0161e');
      for (const [u, v] of [[-18, 11], [18, 11], [-12, -12], [2, -12]]) { cyl(0.55, 0.9, u, 0, v, 0x3a2618); box(0.9, 1.4, 0.9, u, 0.9, v, 0x2f6a3a, false); }
      for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 4), imat(0xffcc33, true)); p.position.set(X - 7 + k, Y + 2.1, Z - 9.6); scene.add(p); }
    } else if (f === 1) {
      for (const [u, v] of [[-9, -3], [9, -3], [-9, 5], [9, 5]]) { box(4.3, 0.85, 2.7, u, 0, v, 0x3a2618); box(4, 0.06, 2.4, u, 0.86, v, 0x1f6a3a, false); for (let k = 0; k < 4; k++) glow(0.3, 0.12, 0.3, u - 1.2 + k * 0.8, 0.92, v + 0.6, [0xe3262f, 0x2a6aff, 0xffcc33, 0xffffff][k]); }
      for (let k = 0; k < 9; k++) { const v = -11 + k * 2.6; box(1.4, 2.2, 1.6, -hw + 0.9, 0, v, 0x2a2a30); glow(0.06, 0.8, 1, -hw + 1.62, 1.2, v, [0xff3fa4, 0x39ff88, 0xffcc33][k % 3]); glow(0.06, 0.25, 1.2, -hw + 1.62, 2.05, v, 0xffe9a8); }
      box(1.4, 1.2, 10, hw - 1.4, 0, 5, 0x3a2618); glow(1.6, 0.08, 10.2, hw - 1.4, 1.2, 5, 0xffcc33);
      for (let k = 0; k < 8; k++) glow(0.25, 0.6, 0.25, hw - 0.4, 2, 1 + k, [0x3fa45a, 0x8a4a1a, 0xd8d8f0][k % 3]);
      for (const u of [-9, 9]) glow(2.4, 0.5, 2.4, u, GT.H - 0.9, 1, 0xffe9a8);
    } else if (f === 2) {
      { const g = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.5, 28), imat(0x8a9099)); g.rotation.x = Math.PI / 2; g.position.set(X - 10, Y + 3.1, Z - hd + 0.5); scene.add(g);
        const h = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 6, 18), imat(0xffcc33, true)); h.position.set(X - 10, Y + 3.1, Z - hd + 0.8); scene.add(h); }
      for (const [u, v, n] of [[-17, -9, 3], [-15.3, -9, 2], [17, 9, 2], [-17, 9, 1], [12, -3.5, 2], [-6, 9, 1]]) for (let k = 0; k < n; k++) box(1.6, 1.6, 1.6, u, k * 1.6, v, 0x8a6a3a);
      for (const [u, v] of [[-4, -8], [0, 7], [-8, 3], [8, 3]]) { box(2.2, 0.3, 1.6, u, 0, v, 0x6a5a3a); box(2, 0.9, 1.4, u, 0.3, v, 0x3f8a4a); glow(2.05, 0.12, 0.3, u, 0.7, v, 0xf2f2e0); glow(0.6, 0.25, 0.3, u + 0.5, 1.22, v, 0xffcc33); }
      glow(22, 0.1, 0.4, -8, 0.02, -hd + 3, 0xffcc33);
    } else if (f === 3) {
      for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) glow(2, 1.2, 0.06, -9 + k * 2.4 - 5, 1.6 + r * 1.45, -hd + 0.1, [0x2a6aff, 0x2fbf71, 0x7ad0ff, 0x3a3a8a][(r + k) % 4]);
      for (const u of [-6, -12]) { box(5, 1, 1.6, u, 0, -6, 0x2a2d34); for (const s of [-1.2, 1.2]) glow(1.1, 0.7, 0.06, u + s, 1.4, -6.3, 0x7ad0ff); }
      for (let k = 0; k < 6; k++) { const v = -4.5 + k * 2.4; box(1.2, 3.2, 1.2, hw - 0.9, 0, v, 0x15151c); glow(0.05, 2.4, 0.6, hw - 1.52, 0.4, v, k % 2 ? 0x39ff88 : 0xff3030); }
      box(0.2, 3.6, 6, -hw + 0.1, 0, 4, 0x555a66, false); for (let k = 0; k < 8; k++) box(0.12, 3.6, 0.12, -hw + 1.6, 0, 1.4 + k * 0.75, 0x9aa0a8, false);
    } else {
      box(2.6, 1, 2.2, 0, 0, -11, 0x5a1020); glow(2.8, 3.6, 0.4, 0, 1, -12.4, 0xffcc33);
      for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 4), imat(0xffcc33, true)); p.position.set(X - 1.1 + k * 0.55, Y + 4.9, Z - 12.4); scene.add(p); }
      for (const u of [-10, 10]) { box(5, 0.9, 1.8, u, 0, 5, 0x5a1020); box(5, 1.6, 0.5, u, 0.9, 5.9, 0x5a1020); }
      box(3, 1.2, 2, 13, 0, -4, 0x111114); glow(3.1, 0.05, 0.4, 13, 1.2, -4.9, 0xf2f2f2);
      const sky = canvasTex(512, 128, g => { g.fillStyle = '#0a0e28'; g.fillRect(0, 0, 512, 128); for (let k = 0; k < 26; k++) { const w = 12 + Math.random() * 26, h = 30 + Math.random() * 90; g.fillStyle = '#141a3a'; g.fillRect(k * 20, 128 - h, w, h); g.fillStyle = '#ffd98a'; for (let j = 0; j < 10; j++) if (Math.random() < 0.5) g.fillRect(k * 20 + 3 + Math.random() * (w - 6), 128 - Math.random() * h, 2, 3); } });
      for (const [u, v, ry, w] of [[0, hd - 0.05, Math.PI, 30], [hw - 0.05, 4, -Math.PI / 2, 16]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 4), new THREE.MeshBasicMaterial({ map: sky })); m.position.set(X + u, Y + 3.4, Z + v); m.rotation.y = ry; scene.add(m); }
      for (const [u, v] of [[-14, -6], [14, 8], [-14, 8]]) { cyl(0.45, GT.H, u, 0, v, 0xffcc33); }
      glow(1.6, 0.5, 1.6, 0, GT.H - 0.8, 0, 0xffe9a8);
    }
    for (const col in geos) {
      const basic = col[0] === 'b', c = +(basic ? col.slice(1) : col);
      const m = basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.28) });
      scene.add(new THREE.Mesh(merge(geos[col]), m));
    }
  }
}
// outside: banners, red window bands, searchlights and an electric net over the roof
function crownDecor(b) {
  const props = [], cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, H = b.h;
  const banTex = canvasTex(128, 512, g => {
    g.fillStyle = '#5a1020'; g.fillRect(0, 0, 128, 512); g.strokeStyle = '#ffcc33'; g.lineWidth = 8; g.strokeRect(6, 6, 116, 500);
    g.fillStyle = '#ffcc33'; g.beginPath(); g.moveTo(24, 130); g.lineTo(24, 70); g.lineTo(44, 100); g.lineTo(64, 56); g.lineTo(84, 100); g.lineTo(104, 70); g.lineTo(104, 130); g.closePath(); g.fill();
    g.font = 'bold 56px Impact, sans-serif'; g.textAlign = 'center'; 'CROWN'.split('').forEach((ch, i) => g.fillText(ch, 64, 210 + i * 62));
  });
  const banMat = new THREE.MeshBasicMaterial({ map: banTex, side: THREE.DoubleSide }), bands = [];
  const faces = [[b.maxZ, 'z', 1, b.maxX - b.minX], [b.minZ, 'z', -1, b.maxX - b.minX], [b.maxX, 'x', 1, b.maxZ - b.minZ], [b.minX, 'x', -1, b.maxZ - b.minZ]];
  for (const [c, ax, s, len] of faces) {
    const ry = ax === 'z' ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2), bh = Math.min(H * 0.45, 34), bw = bh / 4;
    for (const o of [-0.3, 0.3]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), banMat); m.rotation.y = ry;
      if (ax === 'z') m.position.set(cx + o * len, H * 0.58, c + s * 0.2); else m.position.set(c + s * 0.2, H * 0.58, cz + o * len);
      scene.add(m); props.push(m);
    }
    for (let y = 10; y < H - 4; y += 13) {
      const g = new THREE.PlaneGeometry(len - 1, 0.7); g.rotateY(ry);
      bands.push(ax === 'z' ? nonIdx(g, cx, y, c + s * 0.15) : nonIdx(g, c + s * 0.15, y, cz));
    }
  }
  if (bands.length) { const m = new THREE.Mesh(merge(bands), new THREE.MeshBasicMaterial({ color: 0xb0182a, side: THREE.DoubleSide })); scene.add(m); props.push(m); }
  const net = new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX + 3, 8, b.maxZ - b.minZ + 3, 10, 3, 10), new THREE.MeshBasicMaterial({ color: 0xff3344, wireframe: true, transparent: true, opacity: 0.6 }));
  net.position.set(cx, H + 4, cz); net.visible = false; scene.add(net); props.push(net);
  const beams = [];
  for (const [u, v] of [[-1, -1], [1, 1]]) {
    const g = new THREE.ConeGeometry(5, 60, 18, 1, true); g.translate(0, 30, 0);
    const cone = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    const piv = new THREE.Group(); piv.position.set(cx + u * ((b.maxX - b.minX) / 2 - 2), H, cz + v * ((b.maxZ - b.minZ) / 2 - 2)); piv.add(cone); cone.rotation.z = 0.5;
    scene.add(piv); props.push(piv); beams.push(piv);
  }
  // the front door faces whichever side is closest to a street
  const off = v => { const m = ((v + HALF) % PITCH + PITCH) % PITCH; return Math.min(m, PITCH - m); };
  const best = faces.map(([c, ax, s]) => ({ c, ax, s, d: off(c) })).sort((p, q) => p.d - q.d)[0];
  const nx = best.ax === 'x' ? best.s : 0, nz = best.ax === 'z' ? best.s : 0;
  // slide along the face to stay clear of the shop doors already on this building
  const shops = DOORS.filter(d => d.b === b), lenF = best.ax === 'x' ? b.maxZ - b.minZ : b.maxX - b.minX;
  let along = 0, far = -1;
  for (let k = -0.38; k <= 0.381; k += 0.04) {
    const px = best.ax === 'x' ? best.c : cx + k * lenF, pz = best.ax === 'z' ? best.c : cz + k * lenF;
    const dmin = shops.reduce((m, d) => Math.min(m, Math.hypot(d.x - px, d.z - pz)), Infinity);
    if (dmin > far + 0.5) { far = dmin; along = k; }
  }
  const door = { x: best.ax === 'x' ? best.c : cx + along * lenF, z: best.ax === 'z' ? best.c : cz + along * lenF, nx, nz }, ry = Math.atan2(nx, nz);
  const dm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.6, 0.3), imat(0x15151c)); dm.position.set(door.x + nx * 0.15, 2.3, door.z + nz * 0.15); dm.rotation.y = ry; scene.add(dm); props.push(dm);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.2, 0.2), imat(0xffcc33, true)); fr.position.set(door.x + nx * 0.05, 2.6, door.z + nz * 0.05); fr.rotation.y = ry; scene.add(fr); props.push(fr);
  props.push(lairSign('CROWN TOWER', 9, 1.6, door.x + nx * 0.2, 6.2, door.z + nz * 0.2, ry, '#1a0a10', '#ffcc33'));
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(nx ? 6 : 3, 0.05, nx ? 3 : 6), imat(0x8a1a2a)); carpet.position.set(door.x + nx * 3, 0.1, door.z + nz * 3); scene.add(carpet); props.push(carpet);
  return { props, net, beams, door };
}
function gtPurge() {
  for (let i = thugs.length - 1; i >= 0; i--) if (thugs[i].crime && thugs[i].crime.gang) { scene.remove(thugs[i].g); thugs.splice(i, 1); }
}
function gtSpawn(f) {
  const G = story.gang, F = GT_FLOORS[f], Y = gtY(f);
  gtPurge();
  const c = { pos: new V3(GT.x, Y, GT.z), b: null, thugs: [], done: false, gang: true };
  const arena = { minX: GT.x - GT.W / 2 + 1, maxX: GT.x + GT.W / 2 - 1, minZ: GT.z - GT.D / 2 + 1, maxZ: GT.z + GT.D / 2 - 1, h: Y };
  for (const [u, v0, k] of F.goons) {
    const v = u > 3 && v0 < -5.5 ? -4.5 : v0;
    const t = makeThug(new V3(GT.x + u, Y + R, GT.z + v), c, arena, k === 'g');
    goonDress(t, k === 'b' || k === 'K');
    if (f === 4) { t.body.color.setHex(0x5a1020); t.L.armR.children[0].material.color.setHex(0x5a1020); }
    if (k === 's') giveShield(t);
    if (k === 'K') { t.hp = 22; t.g.scale.setScalar(1.5); t.body.color.setHex(0x3a2a10); t.L.armR.children[0].material.color.setHex(0x3a2a10); t.knuckles = true; }
    if (k === 'm' && !t.gunner) t.hp = 5;
    t.yaw = Math.atan2(-15 - u, 10 - v); t.g.rotation.y = t.yaw;
  }
  G.c = c; G.spawned = f; G.cleared = false; gtLock(f, true);
}
function gtPlace(f) {
  P.pos.copy(gtStart(f)); P.vel.set(0, 0, 0); P.web = null; webMesh.visible = false; P.wall = null; P.onGround = true;
  yaw = Math.atan2(-1, 1); pitch = 0.15; P.face.set(1, 0, -1).normalize();
  gtLight.position.set(GT.x, gtY(f) + 6, GT.z);
}
function gtFade(fn) {
  fading = true; const fd = $('fade'); fd.style.transition = 'opacity .45s'; fd.style.opacity = 1;
  setTimeout(() => { fn(); fd.style.opacity = 0; setTimeout(() => { fd.style.transition = ''; }, 450); fading = false; }, 480);
}
function gtFloor(f, walked) {
  const G = story.gang; G.f = f;
  if (walked) { gtLight.position.set(GT.x, gtY(f) + 6, GT.z); P.hp = Math.min(100, P.hp + 30); pop('You catch your breath on the stairs (+30 HP)'); } else gtPlace(f);
  const alive = G.c && G.spawned === f && G.c.thugs.some(t => thugs.includes(t));
  if (G.cleared && G.spawned === f) { banner(`${GT_FLOORS[f].name} · cleared`); return; }
  if (!alive) gtSpawn(f);
  const F = GT_FLOORS[f], Y = gtY(f), c = G.c, goon = c.thugs.find(t => t.knuckles) || c.thugs[1] || c.thugs[0];
  if (f === 0 && !G.carded) { G.carded = true; chapterCard('Crown Tower', 'Five floors. One way up.'); }
  startShots([
    { dur: 3.4, cap: F.intro[0], cam: k => [new V3(GT.x - 18 + k * 2, Y + 5.6, GT.z + 12.5), new V3(GT.x + 2, Y + 1.5, GT.z - 3)] },
    { dur: 2.8, cap: F.intro[1], cam: k => [goon.pos.clone().add(new V3(-2.2, 1.1 * goon.g.scale.y, 2.8 - k * 0.3)), goon.pos.clone().add(new V3(0, 0.9 * goon.g.scale.y, 0))] }
  ], () => {
    if (!walked) gtPlace(f); for (const t of c.thugs) { t.state = 'chase'; t.cool = rnd(0.6, 1.4); }
    banner(`Floor ${f + 1}/${GT_FLOORS.length}: ${F.name}. Clear it!`);
  });
}
function gangEnter() {
  const G = story.gang;
  gtFade(() => { P.inside = { k: SHOP_KS[0], gang: true, x: G.door.x + G.door.nx * 2.5, z: G.door.z + G.door.nz * 2.5, nx: G.door.nx, nz: G.door.nz }; gtFloor(G.f || 0); });
}
function gangLeave() {
  const G = story.gang, d = P.inside;
  gtFade(() => { P.inside = null; P.pos.set(d.x, R, d.z); P.vel.set(0, 0, 0); yaw = Math.atan2(-d.nx, -d.nz); banner('Back outside. Crown Tower is still waiting.'); });
}
function gangUp() {
  const G = story.gang;
  if (!G.cleared) { const left = G.c ? G.c.thugs.filter(t => !t.down).length : 0; banner(`The stairwell is guarded. Beat the ${left} goon${left === 1 ? '' : 's'} on this floor first!`); return; }
  if (G.f >= GT_FLOORS.length - 1) { gangRoof(); return; }
  banner('The laser gate is down. Head up the stairs!');
}
function gangRoof() {
  const G = story.gang;
  gtFade(() => {
    gtPurge(); P.inside = null; story.climbed = true; G.net.visible = false;
    const { b, cx, cz, y } = story; P.pos.set(cx + 4, y + R, clamp(cz + 7, b.minZ + 2, b.maxZ - 2)); P.vel.set(0, 0, 0);
    towerIntro();
  });
}
function gangSpot() {
  const G = story.gang; if (!G || !P.inside || !P.inside.gang) return null;
  const s = gtStair(G.f);
  if (Math.abs(P.pos.y - s.y) < 2.5 && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 3) return 'gangUp';
  if (G.f === 0) { const e = gtExit(); if (Math.abs(P.pos.y - e.y) < 2.5 && Math.hypot(P.pos.x - e.x, P.pos.z - e.z) < 2.6) return 'gangOut'; }
  return null;
}
function gangDoorSpot() {
  const G = story.gang; if (storyStep !== 'tower' || !G || story.climbed || P.inside || P.pos.y > 6) return null;
  return Math.hypot(P.pos.x - (G.door.x + G.door.nx * 1.6), P.pos.z - (G.door.z + G.door.nz * 1.6)) < 3 ? 'gangIn' : null;
}
function gangPrompt(t) {
  const G = story.gang;
  if (t === 'gangIn') return 'Press X to break into Crown Tower';
  if (t === 'gangOut') return 'Press X to leave Crown Tower';
  if (t === 'gangUp') { if (!G.cleared) return `Laser gate locked: ${G.c ? G.c.thugs.filter(x => !x.down).length : 0} goons left`; return G.f >= GT_FLOORS.length - 1 ? 'Press X to go up to the roof' : 'Gate open: head up the stairs!'; }
  return '';
}
function updateGang(dt) {
  const G = story.gang; if (storyStep !== 'tower' || !G) return;
  for (const [i, p] of G.beams.entries()) p.rotation.y = time * 0.5 + i * Math.PI;
  G.net.material.opacity = 0.45 + Math.sin(time * 6) * 0.15;
  if (P.inside && P.inside.gang && G.c && !G.cleared && !cut && G.c.thugs.length && G.c.thugs.every(t => t.down)) {
    G.cleared = true; gtLock(G.f, false); sfx('win');
    banner(G.f >= GT_FLOORS.length - 1 ? 'Floor clear! The roof door is open' : 'Floor clear! The laser gate is down. Take the stairs up');
    const line = GT_NED[G.f]; setTimeout(() => textFrom('ned', line), 1200);
  }
  // goons stay on their own floor: any that wander into the stairwell or fall through it get pulled back into the room
  if (P.inside && P.inside.gang && G.c && !G.cleared && !cut) {
    const Y = gtY(G.f), sx = GT.x + GT.S0 - 1.2, ex = GT.x + GT.S0 + GT.RUN + 1.2, sz = GT.z - GT.D / 2 + 2 * GT.LW + 0.8;
    for (const t of G.c.thugs) {
      if (t.down || (swung && swung.th === t)) continue;
      if (Math.abs(t.pos.y - (Y + R)) > 2.5 || (t.pos.x > sx && t.pos.x < ex && t.pos.z < sz)) {
        t.pos.set(GT.x + rnd(-12, 0), Y + R, GT.z + rnd(-1, 7)); t.vel.set(0, 0, 0); t.state = 'chase'; burst(t.pos.clone(), 10, 5, 0x9aa3d6);
      }
    }
  }
  // walking up the stairs onto the next floor starts it
  if (P.inside && P.inside.gang && G.cleared && !cut && G.f < GT_FLOORS.length - 1 && P.onGround && P.pos.y > gtY(G.f + 1) + R - 0.45) gtFloor(G.f + 1, true);
  // the roof is wrapped in an electric net until you've fought your way up
  const b = story.b;
  if (!story.climbed && !P.inside && b && !cut && P.pos.y > b.h - 14 && P.pos.x > b.minX - 4 && P.pos.x < b.maxX + 4 && P.pos.z > b.minZ - 4 && P.pos.z < b.maxZ + 4) {
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, d = new V3(P.pos.x - cx, 0, P.pos.z - cz); if (d.lengthSq() < 0.01) d.set(1, 0, 0); d.normalize();
    P.web = null; webMesh.visible = false; P.wall = null; P.wallCd = 0.8;
    P.pos.x = clamp(P.pos.x, b.minX - 5, b.maxX + 5); if (P.pos.x > b.minX - 5 && P.pos.x < b.maxX + 5 && P.pos.z > b.minZ - 5 && P.pos.z < b.maxZ + 5) P.pos.addScaledVector(d, 2);
    P.vel.set(d.x * 22, -6, d.z * 22); shake = 0.4; sfx('hurt'); burst(P.pos.clone(), 14, 8, 0xff3344);
    if (!G.warnT || time - G.warnT > 4) { G.warnT = time; banner('The roof is sealed off! Go in through the front doors and fight your way up.'); }
  }
}

const SHOP_KS = SHOPS.map((s, k) => k).filter(k => SHOPS[k][3] !== 'lab' && SHOPS[k][3] !== 'school');
const isLobby = d => !!(d && d.b && d.b.h > 40 && d.lobbyRoll && d !== DATE_DOOR && SHOP_KS.includes(d.k));
let towerFloor = -1;
function enterTower(d) {
  if (!d.floors) { const pool = SHOP_KS.filter(k => k !== d.k).sort(() => Math.random() - 0.5); d.floors = [d.k, ...pool.slice(0, 2 * (TW.floors - 1))]; }
  let i = 0;
  for (const td of TW_DOORS) { if (td.exit) continue; td.k = d.floors[i++]; td.sign.material = signMats[td.k]; }
  P.inside = { k: d.k, tower: d, x: d.x, z: d.z, nx: d.nx, nz: d.nz };
  P.pos.set(TW.x + 8, TW.y + R, TW.z + TW.D / 2 - 3); yaw = 0; towerFloor = -1;
  banner(`Lobby · ${SHOPS[d.k][0]} and ${TW.floors - 1} more floors. Take the stairs!`);
}
function towerSpot() {
  const f = Math.max(0, Math.min(TW.floors - 1, Math.floor((P.pos.y - TW.y + 1) / TW.FH)));
  if (f !== towerFloor) { if (towerFloor >= 0) pop(f ? `Floor ${f + 1}` : 'Lobby'); towerFloor = f; }
  for (const td of TW_DOORS) if (Math.abs(P.pos.y - td.y) < 2.5 && Math.hypot(P.pos.x - td.x, P.pos.z - td.z) < 2.6) return td.exit ? 'exit' : { k: td.k, x: td.x, y: td.y, z: td.z, nx: 0, nz: -1, fromTower: P.inside };
  return null;
}
/* ---------- Aunt Rose, and the night the Collector came for your family ---------- */
let mayS = { met: false, momGone: false };
try { Object.assign(mayS, JSON.parse(localStorage.getItem('thwip-may') || '{}')); } catch (e) {}
const saveMay = () => { try { localStorage.setItem('thwip-may', JSON.stringify(mayS)); } catch (e) {} };
let mayMetDay = -1;
const mayFig = makeFigure({ body: 0x8a6fd1, legs: 0x5a5a66, head: 0xe8c4a6, boots: 0x4a3a2a, hair: 0xd6d6dc, hairStyle: 'bun' });
mayFig.g.position.copy(APT.spawn).add(new V3(-2, 0, 2.2)); mayFig.g.rotation.y = Math.PI; mayFig.g.visible = false; scene.add(mayFig.g);
// she visits once Act 1 is done, and moves in for good after your mom is gone
const mayVisiting = () => !mayS.momGone && baronStep === 'done' && (!mayS.met || mayMetDay === dayNum);
const mayHome = () => mayS.momGone || mayVisiting();
let mayToldVisit = false;
function updateMay() {
  mayFig.g.visible = mayHome() && storyStep !== 'loss';
  momFig.g.visible = momHome();
  if (!mayToldVisit && !mayS.met && mayVisiting() && state === 'play' && !cut) {
    mayToldVisit = true;
    setTimeout(() => textFrom('mom', 'Guess who is in town?? Your Aunt Rose! She is at our apartment right now. Go say hi!! She brought cake. A LOT of cake.', [{ label: 'On my way!', reply: 'She is so excited to see you ♥' }]), 6000);
  }
}
/* ---------- Mom: home in the evenings, leaning in your doorway. The heart of the first half of the story ---------- */
const momFig = makeFigure({ body: 0xc95a8a, legs: 0x2a2e36, head: 0xe0b08a, boots: 0x111111, hair: 0x5a3a22, hairStyle: 'long' });
momFig.g.position.set(APT.room.cx + 3.2, APT.doorIn.y, APT.room.cz + 3.4); momFig.g.rotation.y = Math.atan2(-3.2, -3.4); momFig.g.visible = false; scene.add(momFig.g);
let momS = { talks: 0, dad: 0, fedDay: -1, honest: 0 };
try { Object.assign(momS, JSON.parse(localStorage.getItem('thwip-mom') || '{}')); } catch (e) {}
const saveMom = () => { try { localStorage.setItem('thwip-mom', JSON.stringify(momS)); } catch (e) {} };
const momHome = () => !mayS.momGone && !mayVisiting() && originStep === 'done' && dayT > 0.7 && dayT < 0.97 && !['loss', 'may'].includes(storyStep);
const DAD_STORIES = [
  "Your dad proposed to me on a fire escape. He'd climbed up four floors because the elevator was broken. He was so out of breath he couldn't get the words out. I said yes anyway.",
  "When you were two, you had an ear infection and screamed for three nights straight. Your dad walked you up and down this hallway singing the same terrible song. Every. Single. Night.",
  "He once gave his winter coat to a man at the bus stop. In January. Came home blue. I yelled at him for an hour. Then I married him. Wait, no, I'd already married him. I yelled anyway.",
  "He used to say: 'You don't get to pick what happens to you. You get to pick what you do next.' I think about that a lot. Especially lately.",
  "The first waffle he ever made me was shaped like a star by accident. He pretended it was on purpose. That's why we have the star waffle iron. Twenty years of pretending.",
  "He'd be so proud of you, you know. Not for grades. For the way you look out for people. Danny. Me. Strangers. You got that from him."
];
function momGreet() {
  if (mq.done.family) return pickOf(["There's my birthday florist. Still can't believe you found four rooftop gardens.", "Hi, kiddo. You know you can tell me anything, right? Anything at all."]);
  if (mq.done.momnight) return pickOf(["You're home before ten. I'm noticing. I'm proud of you.", "Hey, you. Robot Kings 3 comes out next month. You're not getting out of it this time."]);
  if (mq.done.momdays) return pickOf(["Mr. Abernathy asked about you today. I told him you're the best kid in the city. He said 'prove it'. So bring him a sports page sometime.", "Hi, sweetheart. Long shift. Come here, I need a hug that's at least ten seconds long."]);
  return pickOf(["There you are! How was school? And don't say 'fine'.", "Hi, kiddo. Twelve-hour shift and I still beat you home. What's your excuse?"]);
}
function talkMom() {
  momS.talks++; saveMom();
  const fed = momS.fedDay === dayNum;
  say('Mom', momGreet(), [
    { label: fed ? 'How was your shift?' : 'Is there dinner?', fn: () => {
      if (fed) { say('Mom', pickOf(["Long. A little boy swallowed a LEGO. He's fine. The LEGO is... on its way out.", "Good, actually. A lady I've been looking after for two weeks went home today. She hugged me so hard my badge broke.", "Hard. We lost someone. ...Come here. I just want to hug my kid for a minute."]), [{ label: '(Hug her)' }]); return; }
      momS.fedDay = dayNum; saveMom(); P.hp = 100; sfx('win'); banner('Real dinner with Mom · Full health');
      say('Mom', pickOf(["Real dinner. Not a granola bar, not cereal, REAL dinner. Rice, beans, and your dad's chicken. Sit. Eat. Tell me one good thing about today.", "I made the soup. The 'you look tired' soup. You look tired, so... soup."]), [
        { label: 'Honestly? Today was hard.', fn: () => { momS.honest++; saveMom(); say('Mom', "Thank you for telling me. Really. You don't have to explain. Just... don't carry it alone, okay? I'm right here.", [{ label: 'Okay. Thanks, Mom.' }]); } },
        { label: 'Totally normal day. Very normal.', fn: () => say('Mom', "Mm-hm. You know you have your dad's terrible poker face, right? ...Eat your chicken.", [{ label: '(Eat your chicken)' }]) }
      ]);
    } },
    { label: 'Tell me about Dad.', fn: () => { const t = DAD_STORIES[momS.dad % DAD_STORIES.length]; momS.dad++; saveMom(); say('Mom', t, [{ label: 'I wish I remembered him better.', fn: () => say('Mom', "Then I'll remember him for both of us. Ask me anytime. I'll never run out of stories.", [{ label: 'Love you, Mom.' }]) }, { label: '(Smile)' }]); } },
    { label: 'Say something (type)...', fn: () => typeTo('mom') },
    { label: 'Goodnight, Mom.', fn: () => say('Mom', 'Goodnight, kiddo. Love you to the moon.', [{ label: 'And back.' }]) }
  ]);
}
const MAY_WISDOM = [
  "Being strong isn't about how hard you can hit, sweetheart. It's about who you choose to protect.",
  'When you mess up, and you will, you say sorry, you fix what you can, and you keep going. That is the whole secret.',
  'Eat something. Nobody ever saved the world on an empty stomach. Probably.',
  "You don't have to carry everything by yourself. That's what family is for.",
  "Your mom used to say you had the biggest heart of anybody she knew. She was right."
];
function talkMay() {
  if (storyStep === 'may') {
    say('Aunt Rose', "Hi, sweetheart. Come here. ...I'm so sorry.", [
      { label: "I couldn't save her.", fn: () => say('Aunt Rose', "Listen to me. This is not your fault. Not one bit of it. Your mom loved you more than anything in this world.", [
        { label: 'What happens now?', fn: () => say('Aunt Rose', "Years ago your mom made me promise: if anything ever happened, I'd take care of you. So I'm moving in. I make a terrible lasagna. You'll get used to it.", [
          { label: 'I know who did this.', fn: () => say('Aunt Rose', "...I don't know what you're planning, and I have a feeling I shouldn't ask. Just promise me you'll come home. Every single night.", [
            { label: 'I promise, Aunt Rose.', fn: mayDone }
          ]) },
          { label: 'Thank you, Aunt Rose.', fn: () => say('Aunt Rose', "Don't thank me. We're family. Now, I made cake. Grief cake. It's the same as regular cake, just more of it.", [{ label: '(Hug her)', fn: mayDone }]) }
        ]) }
      ]) },
      { label: '(Hug her)', fn: () => say('Aunt Rose', "There you go. Let it out. I've got you. I'm not going anywhere.", [{ label: 'Thanks, Aunt Rose.', fn: mayDone }]) }
    ]);
    return;
  }
  if (!mayS.met) {
    say('Aunt Rose', "THERE you are! Look at you, you got so TALL! Come here, give your old aunt a hug.", [
      { label: "Hi, Aunt Rose! Mom said you brought cake?", fn: () => {
        mayS.met = true; mayMetDay = dayNum; saveMay(); sideDone('may'); P.hp = 100; P.cash += 20; sfx('win');
        banner('Met Aunt Rose! +$20 · Full health from her cake');
        say('Aunt Rose', "Walnut cake, my specialty. And here's twenty dollars. Don't tell your mother. ...You look tired, kiddo. Are they working you too hard at school?", [
          { label: 'Something like that.', fn: () => say('Aunt Rose', pickOf(MAY_WISDOM), [{ label: 'Thanks, Aunt Rose.' }]) },
          { label: 'Can I text you sometimes?', fn: () => say('Aunt Rose', "You'd better! I'm in your phone now. I text in full sentences. With punctuation.", [{ label: 'Deal.' }]) }
        ]);
      } }
    ]);
    return;
  }
  say('Aunt Rose', mayS.momGone ? pickOf(["Hi, sweetheart. How are you holding up?", "There's my favorite. Hungry?", "Home safe. Good. That's all I ask."]) : "Hi, sweetheart! I'm heading home soon. Did you eat?", [
    { label: 'Can I ask you for advice?', fn: () => say('Aunt Rose', pickOf(MAY_WISDOM), [{ label: 'Thanks, Aunt Rose.' }]) },
    { label: 'Say something (type)...', fn: () => typeTo('may') },
    { label: mayS.momGone ? 'I miss Mom.' : 'Love you, Aunt Rose.', fn: () => say('Aunt Rose', mayS.momGone ? "Me too, every day. She'd be so proud of the person you're becoming. I see it, you know." : 'Love you more. Now go, before I make you take leftovers.', [{ label: '...' }]) },
    { label: 'See you later.' }
  ]);
}
function mayDone() {
  if (storyStep !== 'may') return;
  score += 500; storySet('final'); banner('New quest: Final battle');
  setTimeout(() => { textFrom('ned', "I'm so sorry, man. I'm here. Whatever you need. ...And I found them. The Baron, Live Wire AND the Collector teamed up. Crown Tower. Tonight."); setTimeout(() => textFrom('ned', 'This is it. The final battle. For your mom.', [{ label: "Let's end this.", reply: "I'll be in the chair. Go get 'em." }]), 2600); }, 2500);
}
// the attack on your building
function spawnLoss() {
  const D = APT.doorOut, props = [];
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.85 }), smoke = new THREE.MeshLambertMaterial({ color: 0x2a2a30, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(rnd(0.6, 1.2), rnd(2, 4), 8), fireMat); f.position.set(D.x + rnd(-7, 7), 1.2, D.z - rnd(0.5, 3)); scene.add(f); props.push(f); }
  for (let i = 0; i < 8; i++) { const s2 = new THREE.Mesh(new THREE.SphereGeometry(rnd(2, 4), 10, 8), smoke); s2.position.set(D.x + rnd(-8, 8), rnd(4, 18), D.z - rnd(1, 4)); scene.add(s2); props.push(s2); }
  for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(rnd(0.8, 2), rnd(0.4, 1), rnd(0.8, 2)), imat(0x6b5a4a)); r.position.set(D.x + rnd(-5, 5), 0.4, D.z + rnd(0, 4)); r.rotation.y = rnd(0, 3); scene.add(r); props.push(r); }
  const mom = makeFigure({ body: 0xc95a8a, legs: 0x2a2e36, head: 0xe0b08a, boots: 0x111111, hair: 0x5a3a22, hairStyle: 'long' });
  mom.g.position.set(D.x + 1.5, 0.45, D.z + 3); mom.g.rotation.set(-Math.PI / 2, 0, 0.3); scene.add(mom.g); props.push(mom.g);
  const L = LOOKS.collector, col = makeFigure({ body: L.body, legs: L.legs, head: L.head, arms: L.arms, boots: 0x111111 });
  L.dress(col.g, col); col.g.scale.setScalar(1.6); col.g.position.set(D.x - 2, R + 0.75, D.z + 7); col.g.rotation.y = Math.PI; scene.add(col.g); props.push(col.g);
  story = { props, lossAt: D, mom, col, started: false };
}
function lossScene() {
  const { lossAt: D, mom, col } = story, M = mom.g.position, C = col.g.position, kneel = new V3(M.x + 1.4, R, M.z + 0.4);
  story.started = true;
  const land = () => { P.web = null; webMesh.visible = false; P.wall = null; P.pos.copy(kneel); P.vel.set(0, 0, 0); P.onGround = true; P.face.set(-1, 0, 0); };
  startShots([
    { dur: 3.4, cap: ['', 'Your building. Smoke is pouring out of the lobby.'], enter: () => sfx('scanner'), cam: k => [new V3(D.x + 18 - k * 4, 12 - k * 4, D.z + 24), new V3(D.x, 3, D.z)] },
    { dur: 3.6, cap: ['The Collector', "Ah. The spider. Your friend's laptop was VERY informative. You took my collection... so I came to take something of yours."], cam: k => [C.clone().add(new V3(2.2, 2.6, -4 + k * 0.4)), C.clone().setY(C.y + 1.6)] },
    { dur: 2.6, cap: ['Mom', '...Kiddo?'], cam: k => [M.clone().add(new V3(0.8, 1.6, 1.8)), M.clone().setY(0.7)] },
    { dur: 3.4, cap: ['The Collector', 'Every collection needs a centerpiece. Goodbye, little bug.'],
      enter: () => { col.L.armR.rotation.x = -2.6; },
      tick: k => { if (k > 0.6 && !story.boom) { story.boom = true; shake = 1; sfx('kick'); burst(new V3(D.x, 6, D.z - 1), 40, 14, 0x9aa0a8); col.L.armR.rotation.x = 0; } },
      cam: k => [new V3(D.x + 10, 4 + k, D.z + 14), new V3(D.x, 4, D.z)] },
    { dur: 2.6, cap: ['', 'A smoke bomb. The Collector is gone.'], enter: () => { col.g.visible = false; burst(C.clone(), 30, 8, 0x6a6a70); sfx('whoosh'); land(); }, cam: k => [C.clone().add(new V3(3, 3, 4)), C.clone().setY(1.5)] },
    { dur: 3, cap: ['You', 'Mom! MOM. Stay with me. I\'m here. I\'m right here.'], enter: land, cam: k => [kneel.clone().add(new V3(1.6, 1.2, 1.8 - k * 0.3)), M.clone().setY(0.8)] },
    { dur: 4, cap: ['Mom', "I know it's you under there. I've always known. Torn sleeves... webs on the ceiling... you're a terrible liar, kiddo."], cam: k => [M.clone().add(new V3(-0.6, 1.2 + k * 0.1, 1.4)), M.clone().setY(0.6)] },
    { dur: 4.2, cap: ['Mom', "I am so proud of you. Promise me... don't let them make you hate. Stay you. Stay good."], cam: k => [M.clone().add(new V3(0.4, 1.0, 1.2 - k * 0.1)), M.clone().setY(0.6)] },
    { dur: 3, cap: ['You', 'I promise. Mom... please. Please don\'t go.'], cam: k => [kneel.clone().add(new V3(-1.4, 1.3, 1.6)), kneel.clone().setY(1.4)] },
    { dur: 4.4, cap: ['Mom', 'Sundays, kiddo... burn the first waffle. For luck. ...Love you to the moon.'], cam: k => [M.clone().add(new V3(0.2, 0.8 + k * 0.1, 1.0)), M.clone().setY(0.55)] },
    { dur: 3.4, cap: ['You', '...And back. Mom? ...Mom.'], cam: k => [kneel.clone().add(new V3(1.2, 1.1 + k * 0.4, -1.4)), kneel.clone().setY(1.2)] },
    { dur: 4.6, cap: ['', 'Sirens. Paramedics. Neighbors in the street. But it is too late.'], enter: () => sfx('scanner'), cam: k => [new V3(D.x, 3 + k * k * 60, D.z + 10 + k * 30), new V3(D.x, 0.5, D.z + 2)] }
  ], () => {
    mayS.momGone = true; saveMay();
    textFrom('may', "Sweetheart, it's Aunt Rose. I'm on my way. I'm coming to stay with you. Go home. I'll be there. I love you.");
    storySet('may'); banner('Aunt Rose is waiting at home');
  });
}
/* ---------- Class activities: matching, putting things in order, a launch lab and short writing ---------- */
const ACTS = { physics: ['launch', 'match', 'order', 'write', 'discussion'], history: ['order', 'write', 'match', 'groupwork', 'discussion'], english: ['write', 'order', 'match', 'discussion', 'groupwork'] };
const ORDERS = {
  history: [['Put the city\'s history in order', ['A trading port opens on the harbor', 'Immigrants arrive by ship from all over the world', 'The great suspension bridge opens (1883)', 'The first subway line opens (1904)', 'Skyscrapers fill Midtown (1930s)']],
    ['How a bill becomes a law', ['Someone writes the bill', 'It is introduced in Congress', 'A committee studies and votes on it', 'Both houses pass it', 'The President signs it']]],
  physics: [['A roller coaster ride, step by step', ['The chain lift pulls the car up', 'The car sits at the top (most potential energy)', 'The car drops: potential turns into kinetic', 'Bottom of the hill (most kinetic energy)', 'Friction slows the car and makes heat']],
    ['Rainbow colors, longest wavelength first', ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Violet']]],
  english: [['The parts of a story', ['Exposition: meet the hero', 'Rising action: trouble starts', 'Climax: the big showdown', 'Falling action: picking up the pieces', 'Resolution: a new normal']],
    ['Unscramble the sentence', ['The', 'masked', 'hero', 'swung', 'over', 'the', 'quiet', 'city.']]],
  chemistry: [['The scientific method', ['Ask a question', 'Make a hypothesis', 'Run an experiment', 'Analyze the data', 'Draw a conclusion']]]
};
const WRITES = {
  english: ["In 1 or 2 sentences: describe a hero's mentor, and one thing they teach the hero.", ['mentor', 'teach', 'learn', 'lesson', 'help', 'wise', 'advice', 'brave', 'responsib']],
  history: ['In 1 or 2 sentences: why did immigrants come to the city, and how did they change it?', ['work', 'job', 'free', 'family', 'food', 'culture', 'language', 'neighborhood', 'opportunit', 'better life']],
  physics: ['In 1 or 2 sentences: why are you fastest at the bottom of a web swing?', ['potential', 'kinetic', 'energy', 'gravity', 'height', 'speed', 'lowest']],
  chemistry: ['In 1 or 2 sentences: how can you tell a chemical reaction happened?', ['bubble', 'gas', 'color', 'heat', 'temperature', 'smell', 'new substance', 'light', 'fizz']]
};
let act = null;
function openAct(kind, title, goal, onDone) {
  act = { kind, onDone, partial: 0 };
  for (const k in keys) keys[k] = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  $('act').hidden = false; $('actTitle').textContent = title; $('actGoal').textContent = goal; $('actMsg').textContent = ''; $('actBody').innerHTML = '';
}
function closeAct(pts) {
  if (!act) return; const f = act.onDone; act = null; $('act').hidden = true;
  if (state === 'play' && !dlg.open && !cut) lock();
  f && f(pts);
}
function actKey(e) {
  if (e.code === 'Escape') { closeAct(act.partial || 0); return; }
  if (act.key) act.key(e);
}
$('actBody').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && act && act.click) act.click(b.dataset.a); });
// matching: pair each key word with what it means
function actMatch(L, done) {
  const lines = L.lesson.lines.map((l, i) => i).sort(() => Math.random() - 0.5).slice(0, 4);
  openAct('match', 'Match it up!', 'Click a word, then click what it means.', done);
  const A = act; A.terms = lines; A.defs = lines.slice().sort(() => Math.random() - 0.5); A.sel = -1; A.ok = []; A.miss = 0;
  const def = i => { const [sent, key] = L.lesson.lines[i]; return sent.replace(new RegExp(key, 'i'), '_____'); };
  A.draw = () => {
    $('actBody').innerHTML = `<div class="mcols"><div>${A.terms.map(i => `<button class="labbtn ${A.ok.includes(i) ? 'done' : A.sel === i ? 'sel' : ''}" data-a="t${i}" type="button">${L.lesson.lines[i][1]}</button>`).join('')}</div>`
      + `<div>${A.defs.map(i => `<button class="labbtn def ${A.ok.includes(i) ? 'done' : ''}" data-a="d${i}" type="button">${def(i)}</button>`).join('')}</div></div>`;
  };
  A.click = a => {
    const i = +a.slice(1);
    if (A.ok.includes(i)) return;
    if (a[0] === 't') { A.sel = i; A.draw(); return; }
    if (A.sel < 0) { $('actMsg').textContent = 'Pick a word on the left first.'; return; }
    if (A.sel === i) { A.ok.push(i); A.sel = -1; sfx('trick'); $('actMsg').textContent = pickOf(['Match!', 'Correct!', 'Nice.']); }
    else { A.miss++; A.sel = -1; sfx('miss'); $('actMsg').textContent = `Not a match. (${A.miss} mistake${A.miss === 1 ? '' : 's'})`; }
    A.partial = Math.max(0, A.ok.length - A.miss);
    A.draw();
    if (A.ok.length === A.terms.length) setTimeout(() => closeAct(Math.max(1, 4 - A.miss)), 700);
  };
  A.draw();
}
// ordering: click the steps in the right order
function actOrder(k, visit, done) {
  const sets = ORDERS[k] || ORDERS.history, [title, items] = sets[visit % sets.length];
  openAct('order', title, 'Click them in the right order, first to last.', done);
  const A = act; A.items = items; A.shuffled = items.map((t, i) => i).sort(() => Math.random() - 0.5); A.next = 0; A.miss = 0;
  A.draw = () => {
    $('actBody').innerHTML = `<ol class="ordlist">${items.slice(0, A.next).map(t => `<li>${t}</li>`).join('')}</ol><div class="ordbtns">${A.shuffled.filter(i => i >= A.next).map(i => `<button class="labbtn" data-a="${i}" type="button">${items[i]}</button>`).join('')}</div>`;
  };
  A.click = a => {
    const i = +a;
    if (i === A.next || items[i] === items[A.next]) { if (i !== A.next) { const j = A.shuffled.indexOf(A.next), m = A.shuffled.indexOf(i); A.shuffled[j] = i; A.shuffled[m] = A.next; } A.next++; sfx('trick'); $('actMsg').textContent = A.next < items.length ? 'Yes! What comes next?' : 'Perfect order!'; }
    else { A.miss++; sfx('miss'); $('actMsg').textContent = `Not yet. That one comes later. (${A.miss} mistake${A.miss === 1 ? '' : 's'})`; }
    A.partial = Math.max(0, Math.round(A.next / items.length * 4) - A.miss);
    A.draw();
    if (A.next >= items.length) setTimeout(() => closeAct(Math.max(1, 4 - A.miss)), 800);
  };
  A.draw();
}
// physics launch lab: aim and power a launcher to land in the bucket
function actLaunch(done) {
  openAct('launch', 'Launch lab: hit the bucket!', 'Set the angle and power, then launch. 3 tries. ↑↓ angle · ←→ power · Space to launch', done);
  const A = act; A.ang = 45; A.pow = 50; A.tries = 0; A.target = rnd(14, 30); A.shots = [];
  $('actBody').innerHTML = `<canvas id="actCv" width="420" height="200"></canvas><div class="ordbtns"><button class="labbtn" data-a="a-" type="button">Angle −</button><button class="labbtn" data-a="a+" type="button">Angle +</button><button class="labbtn" data-a="p-" type="button">Power −</button><button class="labbtn" data-a="p+" type="button">Power +</button><button class="labbtn fire" data-a="go" type="button">Launch!</button></div>`;
  const G = 9.8, SC = 12;
  const landX = (ang, pow) => { const v = pow * 0.36, a = ang * Math.PI / 180; return v * v * Math.sin(2 * a) / G; };
  A.draw = () => {
    const g = $('actCv').getContext('2d'); if (!g || !g.fillRect) return;
    g.fillStyle = '#0d1230'; g.fillRect(0, 0, 420, 200); g.fillStyle = '#2a3260'; g.fillRect(0, 180, 420, 20);
    g.fillStyle = '#ffd34d'; g.fillRect(10 + A.target * SC - 14, 166, 28, 14);
    g.strokeStyle = '#eef1ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 180); g.lineTo(14 + Math.cos(A.ang * Math.PI / 180) * 26, 180 - Math.sin(A.ang * Math.PI / 180) * 26); g.stroke();
    for (const s of A.shots) {
      g.strokeStyle = s.hit ? '#39ff88' : '#ff6a5a'; g.lineWidth = 2; g.beginPath();
      const v = s.pow * 0.36, a = s.ang * Math.PI / 180, T = 2 * v * Math.sin(a) / G;
      for (let k = 0; k <= 30; k++) { const t = T * k / 30, x = v * Math.cos(a) * t, y = v * Math.sin(a) * t - G * t * t / 2; k ? g.lineTo(14 + x * SC, 180 - y * SC) : g.moveTo(14 + x * SC, 180 - y * SC); } g.stroke();
    }
    g.fillStyle = '#eef1ff'; g.font = '13px sans-serif'; g.fillText(`Angle ${A.ang}°   Power ${A.pow}   Tries left ${3 - A.tries}`, 12, 18);
  };
  A.fire = () => {
    if (A.tries >= 3) return;
    const x = landX(A.ang, A.pow), hit = Math.abs(x - A.target) < 1.3; A.tries++; A.shots.push({ ang: A.ang, pow: A.pow, hit });
    sfx(hit ? 'win' : 'whoosh');
    $('actMsg').textContent = hit ? 'IN THE BUCKET!' : x < A.target ? `Too short by ${(A.target - x).toFixed(1)} m.` : `Too far by ${(x - A.target).toFixed(1)} m.`;
    A.draw();
    if (hit) setTimeout(() => closeAct(5 - A.tries), 900);
    else if (A.tries >= 3) setTimeout(() => closeAct(Math.abs(x - A.target) < 4 ? 1 : 0), 900);
  };
  A.click = a => { if (a === 'go') A.fire(); else { if (a[0] === 'a') A.ang = clamp(A.ang + (a[1] === '+' ? 5 : -5), 10, 80); else A.pow = clamp(A.pow + (a[1] === '+' ? 5 : -5), 20, 100); A.draw(); } };
  A.key = e => { const m = { ArrowUp: 'a+', ArrowDown: 'a-', ArrowRight: 'p+', ArrowLeft: 'p-', Space: 'go', Enter: 'go' }[e.code]; if (m) A.click(m); };
  A.draw();
}
// short writing: the teacher reads it (Claude grades it when allowed, otherwise a simple rubric)
function actWrite(k, done) {
  const [q, words] = WRITES[k] || WRITES.english;
  openAct('write', 'Quick write', q, done);
  $('actBody').innerHTML = `<form id="actForm" class="nbform"><input id="actInput" type="text" maxlength="240" autocomplete="off" placeholder="Write your answer..." aria-label="Your answer"><button type="submit">Turn in</button></form>`;
  const inp = $('actInput'); if (inp && inp.focus) inp.focus();
  const fm = $('actForm'); if (fm && fm.addEventListener) fm.addEventListener('submit', e => { e.preventDefault(); actGrade(k, q, words, (inp.value || '').trim()); });
}
async function actGrade(k, q, words, text) {
  if (!act || act.grading) return;
  if (text.split(/\s+/).filter(Boolean).length < 3) { $('actMsg').textContent = 'Write a little more than that!'; return; }
  act.grading = true; $('actMsg').textContent = `${CR.tname} is reading it...`;
  const t = text.toLowerCase(), hits = words.filter(w => t.includes(w)).length, n = text.split(/\s+/).length;
  let score = Math.min(4, (n >= 8 ? 2 : 1) + Math.min(2, hits)), comment = score >= 3 ? 'Clear and thoughtful. Nice work.' : score === 2 ? 'Good start. Add a specific detail next time.' : 'Try to answer the whole question with an example.';
  if (sampleFn && !aiOff) {
    try {
      const r = await sampleFn(`You are ${CR.tname}, a friendly high school ${SUBJECT_NAMES[k]} teacher in a lighthearted video game. Grade a student's short answer from 0 to 4 (4 = clear, correct and specific). Question: "${q}"\nStudent answer: "${text.replace(/"/g, "'")}"\nReply with ONLY JSON like {"score":3,"comment":"one short encouraging sentence"}.`, { modelTier: 'quick', cache: false });
      const m = (r.text || '').match(/\{[\s\S]*\}/); if (m) { const j = JSON.parse(m[0]); if (j.score >= 0 && j.score <= 4) { score = Math.round(j.score); comment = String(j.comment || comment).slice(0, 160); } }
    } catch (e) {}
  }
  if (!act) return;
  sfx(score >= 3 ? 'win' : 'trick');
  $('actMsg').textContent = `${CR.tname}: "${comment}" (${score}/4)`;
  setTimeout(() => closeAct(score), 2200);
}
/* ---------- Hands-on mixing: drag ingredients to pour, circle the beaker to stir, keep the heat in the green ---------- */
const POT = { STIR_TURNS: 2, HEAT_HOLD: 1.3 };
function potStart() {
  lab.pot = { pour: null, stir: 0, wrongWay: 0, temp: 0, zone: 0, heatHold: false, stirHold: false, ptr: { x: 0, y: 0, down: false, sx: 0, sy: 0 }, drag: null, lastA: null, swirl: 0, spoon: 0, t: 0 };
}
function potWant() { return lab ? lab.r.steps[lab.i] : null; }
function potPour(k) {
  const p = lab && lab.pot; if (!p || !REAGENTS[k]) return;
  if (p.pour) { p.queue = k; return; }
  p.pour = { k, t: 0 }; sfx('splat');
}
addEventListener('keyup', e => { if (lab && lab.pot) { if (e.code === 'KeyS') lab.pot.stirHold = false; if (e.code === 'KeyH') lab.pot.heatHold = false; } });
function potFail(msg) { lab.mistakes++; lab.pot.stir = 0; lab.pot.zone = 0; sfx('hurt'); labDraw(msg); }
function updatePotion(dt) {
  const L2 = lab, p = L2.pot; p.t += dt;
  if (p.lastI !== L2.i) { p.lastI = L2.i; p.stir = 0; p.zone = 0; p.wrongWay = 0; }
  // pouring
  if (p.pour) { p.pour.t += dt; if (p.pour.t > 0.65) { const k = p.pour.k; p.pour = null; labAct(k); if (!lab) return; if (p.queue) { const q = p.queue; p.queue = null; potPour(q); } } }
  // stirring: circle the beaker with the mouse held down, or hold S
  let dA = 0;
  const bs = RIG.on ? rigScreen(RIG.center) : { x: 0, y: 0 };
  if (p.ptr.down && !p.drag && !p.heatHold) {
    const a = Math.atan2(p.ptr.y - bs.y, p.ptr.x - bs.x), moved = p.lastP ? Math.hypot(p.ptr.x - p.lastP.x, p.ptr.y - p.lastP.y) : 0;
    let turn = 0; if (p.lastA !== null) { turn = a - p.lastA; if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI; }
    dA = Math.max(Math.abs(turn), moved * 0.012); if (dA > 0.6) dA = 0.6;
    p.lastA = a; p.lastP = { x: p.ptr.x, y: p.ptr.y }; p.spoon += dA;
  } else { p.lastP = null; if (p.stirHold) { dA = 9 * dt; p.spoon += dA; } }
  if (dA) {
    p.swirl += dA;
    if (potWant() !== 'stir' && !L2.mistakes) { p.stir += dA; if (p.stir > Math.PI * 5) { p.stir = 0; labAct('stir'); } }
    else p.stir += dA;
    if (potWant() === 'stir' && p.stir >= POT.STIR_TURNS * Math.PI * 2) { p.stir = 0; p.wrongWay = 0; p.stirHold = false; labAct('stir'); }
  }
  if (!lab) return;
  // heat: hold the flame (or H) and keep the thermometer in the green zone
  p.temp = clamp(p.temp + (p.heatHold ? 0.42 : -0.22) * dt, 0, 1);
  const inZone = p.temp >= 0.55 && p.temp <= 0.8;
  if (p.heatHold && potWant() !== 'heat' && p.temp > 0.3 && !L2.mistakes) { p.heatHold = false; labAct('heat'); }
  if (potWant() === 'heat' && inZone) { p.zone += dt; if (p.zone >= POT.HEAT_HOLD) { p.zone = 0; labAct('heat'); } }
  if (!lab) return;
  if (p.temp > 0.95) { p.temp = 0.5; p.heatHold = false; potFail('It boiled over! Too hot. Pour it out (R) and try again.'); }
  potDraw();
}
/* ---------- The mixing table: a real 3D bench in front of you (jars, beaker, burner, thermometer) ---------- */
const RIG = { g: new THREE.Group(), jars: [], on: false, T: 1.5 };
{
  const G = RIG.g, T = RIG.T, M = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); G.add(m); return m; };
  add(new THREE.BoxGeometry(4.6, 0.14, 2.2), M(0x3a2a1e), 0, T, 0);                                   // bench top
  for (const [x, z] of [[-2.1, -0.9], [2.1, -0.9], [-2.1, 0.9], [2.1, 0.9]]) add(new THREE.BoxGeometry(0.14, T, 0.14), M(0x2a1e14), x, T / 2, z);
  add(new THREE.BoxGeometry(4.4, 0.08, 0.5), M(0x4a3424), 0, T + 0.62, -0.85);                         // shelf for the jars
  RIG.glass = new THREE.MeshLambertMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  const bx = 0, bz = 0.1, by = T + 0.07;
  RIG.beaker = add(new THREE.CylinderGeometry(0.42, 0.36, 0.9, 24, 1, true), RIG.glass, bx, by + 0.45 + 0.28, bz);
  add(new THREE.TorusGeometry(0.42, 0.025, 6, 24), M(0xdff4ff), bx, by + 1.18, bz).rotation.x = Math.PI / 2;
  RIG.liqMat = M(0x9fd8ff, { emissive: 0x111111 });
  RIG.liquid = add(new THREE.CylinderGeometry(0.39, 0.35, 1, 24), RIG.liqMat, bx, by + 0.3, bz); RIG.liquid.visible = false;
  RIG.surf = add(new THREE.TorusGeometry(0.22, 0.03, 6, 20, Math.PI * 1.3), M(0xffffff, { transparent: true, opacity: 0.5 }), bx, by + 0.5, bz); RIG.surf.rotation.x = Math.PI / 2; RIG.surf.visible = false;
  add(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 20), M(0x555555), bx, by + 0.3, bz);                    // tripod plate
  for (const a of [0, 2.1, 4.2]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), M(0x555555), bx + Math.cos(a) * 0.42, by + 0.15, bz + Math.sin(a) * 0.42);
  add(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 12), M(0x2a6ac9), bx, by + 0.09, bz);                   // burner
  RIG.flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85 });
  RIG.flame = add(new THREE.ConeGeometry(0.1, 0.3, 10), RIG.flameMat, bx, by + 0.3, bz); RIG.flame.visible = false;
  RIG.knob = add(new THREE.BoxGeometry(0.5, 0.22, 0.3), M(0x8a2a14, { emissive: 0x220500 }), 1.2, T + 0.18, 0.75);   // the gas knob you hold
  RIG.knobLbl = add(new THREE.PlaneGeometry(0.9, 0.24), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(256, 64, g => { g.fillStyle = '#ffd9a8'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText('🔥 HOLD: HEAT', 128, 44); }) }), 1.2, T + 0.08, 1.05); RIG.knobLbl.rotation.x = -Math.PI / 2;
  // thermometer with the green zone
  add(new THREE.BoxGeometry(0.14, 1.2, 0.08), M(0x20263f), -0.95, T + 0.68, 0.15);
  add(new THREE.BoxGeometry(0.2, 1.2 * 0.25, 0.06), M(0x39ff88, { emissive: 0x0a5a2a, transparent: true, opacity: 0.55 }), -0.95, T + 0.08 + 1.2 * 0.675, 0.17);
  RIG.mercMat = M(0xff9a3a, { emissive: 0x401800 });
  RIG.merc = add(new THREE.BoxGeometry(0.07, 1, 0.1), RIG.mercMat, -0.95, T + 0.08, 0.2);
  RIG.zoneBar = add(new THREE.BoxGeometry(0.06, 1, 0.06), M(0x39ff88, { emissive: 0x1a8a3a }), -0.78, T + 0.08, 0.2);
  // spoon, a ring of lights that fills as you stir, bubbles and the pour stream
  RIG.spoon = add(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), M(0xc9a26a), bx, by + 0.9, bz);
  RIG.ring = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2 - Math.PI / 2; RIG.ring.push(add(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: 0x334033 }), bx + Math.cos(a) * 0.7, T + 0.09, bz + Math.sin(a) * 0.7)); }
  RIG.bubbles = []; for (let i = 0; i < 7; i++) RIG.bubbles.push(add(new THREE.SphereGeometry(0.04, 6, 4), M(0xffffff, { transparent: true, opacity: 0.7 }), bx, by, bz));
  RIG.stream = add(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), M(0xffffff), bx, by + 1.3, bz); RIG.stream.visible = false;
  const lt = new THREE.PointLight(0xfff1d6, 0.9, 8, 1.5); lt.position.set(0, T + 2.4, 0.8); G.add(lt);
  RIG.center = new V3(bx, by + 0.75, bz);
  G.visible = false; scene.add(G);
}
function rigJars(shelf) {
  for (const j of RIG.jars) RIG.g.remove(j.g);
  RIG.jars = shelf.map((k, i) => {
    const g = new THREE.Group(), x = -1.85 + i * 0.74, home = new V3(x, RIG.T + 0.66, -0.85);
    const glassM = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 14, 1, true), RIG.glass); glassM.position.y = 0.21; g.add(glassM);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.28, 14), new THREE.MeshLambertMaterial({ color: new THREE.Color(REAGENTS[k][1]), emissive: 0x000000 })); fill.position.y = 0.15; g.add(fill);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), new THREE.MeshLambertMaterial({ color: 0x7a5a3a })); cap.position.y = 0.46; g.add(cap);
    const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 64, c => { c.fillStyle = 'rgba(10,12,30,.75)'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#eef1ff'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.fillText(`${i + 1}. ${REAGENTS[k][0].split(' ')[0]}`, 128, 43); }), depthTest: false }));
    lbl.scale.set(0.7, 0.18, 1); lbl.position.y = 0.72; g.add(lbl);
    g.position.copy(home); RIG.g.add(g);
    return { k, g, home, fill };
  });
}
function rigPlace() {
  const f = new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
  RIG.g.position.set(P.pos.x + f.x * 2.4, P.pos.y - R, P.pos.z + f.z * 2.4); RIG.g.rotation.y = yaw;
  RIG.g.visible = true; RIG.on = true; hero.g.visible = false; RIG.g.updateMatrixWorld(true);
}
function rigOff() { RIG.on = false; RIG.g.visible = false; hero.g.visible = true; if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); } }
const rigW = v => RIG.g.localToWorld(v.clone());
function potCam() {
  hero.g.visible = false; camera.position.copy(rigW(new V3(0, RIG.T + 3.6, 4.0))); camera.lookAt(rigW(new V3(0, RIG.T - 0.05, 0.1)));
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
}
// screen positions (in canvas pixels) of things on the bench
const _sv = new V3();
function rigScreen(local) {
  const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  _sv.copy(rigW(local)).project(camera);
  return { x: (_sv.x + 1) / 2 * (r.width || 1), y: (1 - _sv.y) / 2 * (r.height || 1) };
}
function potXY(e) { const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0 }; return { x: e.clientX - r.left, y: e.clientY - r.top }; }
const _ray = new THREE.Raycaster(), _plane = new THREE.Plane();
function potDragTo(q, jar) {
  const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
  _ray.setFromCamera({ x: q.x / (r.width || 1) * 2 - 1, y: -(q.y / (r.height || 1)) * 2 + 1 }, camera);
  const n = new V3(0, 1, 0), o = rigW(new V3(0, RIG.T + 0.9, 0)); _plane.setFromNormalAndCoplanarPoint(n, o);
  const hit = new V3(); if (_ray.ray.intersectPlane(_plane, hit)) jar.g.position.copy(RIG.g.worldToLocal(hit)).setY(RIG.T + 0.75);
}
cv.addEventListener('pointerdown', e => {
  const p = lab && lab.pot; if (!p || !RIG.on) return; const q = potXY(e);
  p.ptr = { x: q.x, y: q.y, down: true, sx: q.x, sy: q.y }; p.lastA = null;
  let best = null, bd = 60;
  for (const j of RIG.jars) { const s2 = rigScreen(j.home.clone().add(new V3(0, 0.25, 0))), d = Math.hypot(s2.x - q.x, s2.y - q.y); if (d < bd) { bd = d; best = j; } }
  if (best && !(p.pour && p.pour.k === best.k)) p.drag = { k: best.k, jar: best };
  const ks = rigScreen(RIG.knob.position); if (!p.drag && Math.hypot(ks.x - q.x, ks.y - q.y) < 70) p.heatHold = true;
  try { cv.setPointerCapture(e.pointerId); } catch (er) {}
});
cv.addEventListener('pointermove', e => { const p = lab && lab.pot; if (!p || !RIG.on) return; const q = potXY(e); p.ptr.x = q.x; p.ptr.y = q.y; if (p.drag) potDragTo(q, p.drag.jar); });
const potUp = () => {
  const p = lab && lab.pot; if (!p || !p.ptr.down) return; p.ptr.down = false; p.heatHold = false; p.lastA = null;
  if (p.drag) {
    const j = p.drag.jar, js = rigScreen(j.g.position), bs = rigScreen(RIG.center), moved = Math.hypot(p.ptr.x - p.ptr.sx, p.ptr.y - p.ptr.sy);
    if (Math.hypot(js.x - bs.x, js.y - bs.y) < 110 || moved < 8) potPour(p.drag.k); else j.g.position.copy(j.home);
    p.drag = null;
  }
};
cv.addEventListener('pointerup', potUp); cv.addEventListener('pointercancel', potUp);
function potDraw() {
  if (!lab || !lab.pot || !RIG.on) return;
  const L2 = lab, p = L2.pot, want = potWant();
  // liquid
  const n = L2.col.length, fill = Math.min(1, n / 6);
  RIG.liquid.visible = RIG.surf.visible = n > 0;
  if (n) {
    RIG.liquid.scale.y = 0.08 + fill * 0.78; RIG.liquid.position.y = RIG.T + 0.07 + 0.28 + RIG.liquid.scale.y / 2;
    RIG.liqMat.color.set(L2.mistakes ? '#6b5a3a' : L2.col[n - 1]);
    RIG.surf.position.y = RIG.liquid.position.y + RIG.liquid.scale.y / 2 + 0.01; RIG.surf.rotation.z = p.swirl * 0.7;
  }
  // spoon circles the beaker as you stir
  RIG.spoon.position.set(RIG.center.x + Math.cos(p.spoon) * 0.18, RIG.T + 0.95, RIG.center.z + Math.sin(p.spoon) * 0.18); RIG.spoon.rotation.set(Math.sin(p.spoon) * 0.25, 0, -Math.cos(p.spoon) * 0.25);
  const stirK = want === 'stir' && !L2.mistakes ? Math.min(1, p.stir / (POT.STIR_TURNS * Math.PI * 2)) : 0;
  RIG.ring.forEach((d, i) => { d.visible = want === 'stir' && !L2.mistakes; d.material.color.setHex(i / 24 < stirK ? 0x39ff88 : 0x334033); });
  // heat
  RIG.flame.visible = p.temp > 0.02; RIG.flame.scale.set(1 + p.temp, 0.6 + p.temp * 2.2 + Math.sin(p.t * 30) * 0.1, 1 + p.temp);
  RIG.merc.scale.y = Math.max(0.02, p.temp * 1.2); RIG.merc.position.y = RIG.T + 0.08 + RIG.merc.scale.y / 2;
  RIG.mercMat.color.setHex(p.temp > 0.8 ? 0xff4d3a : p.temp >= 0.55 ? 0x39ff88 : 0xff9a3a);
  const zk = want === 'heat' ? Math.min(1, p.zone / POT.HEAT_HOLD) : 0; RIG.zoneBar.visible = zk > 0; RIG.zoneBar.scale.y = Math.max(0.01, zk * 1.2); RIG.zoneBar.position.y = RIG.T + 0.08 + RIG.zoneBar.scale.y / 2;
  RIG.knob.material.emissive.setHex(p.heatHold ? 0xaa3300 : want === 'heat' ? (Math.sin(p.t * 6) > 0 ? 0x552200 : 0x220500) : 0x220500);
  RIG.bubbles.forEach((b, i) => { b.visible = n > 0 && p.temp > 0.45; const top = RIG.surf.position.y, k = ((p.t * (0.6 + (i % 3) * 0.3) + i * 0.37) % 1); b.position.set(RIG.center.x + Math.cos(i * 2.3) * 0.22, RIG.T + 0.4 + k * (top - RIG.T - 0.4), RIG.center.z + Math.sin(i * 2.3) * 0.22); });
  // jars: the one you need bobs; the one pouring tips over the beaker
  for (const j of RIG.jars) {
    if (p.drag && p.drag.jar === j) continue;
    if (p.pour && p.pour.k === j.k) {
      const k = Math.min(1, p.pour.t / 0.2); j.g.position.set(RIG.center.x + 0.55, RIG.T + 1.45, RIG.center.z); j.g.rotation.z = 2.0 * k;
      RIG.stream.visible = k >= 1; RIG.stream.material.color.set(REAGENTS[j.k][1]); RIG.stream.position.set(RIG.center.x + 0.12, (RIG.T + 1.4 + RIG.surf.position.y) / 2, RIG.center.z); RIG.stream.scale.y = Math.max(0.1, RIG.T + 1.4 - RIG.surf.position.y);
      continue;
    }
    j.g.rotation.z = 0; j.g.position.copy(j.home); if (want === j.k && !L2.mistakes) j.g.position.y += 0.06 + Math.sin(p.t * 5) * 0.05;
    j.fill.material.emissive.setHex(want === j.k && !L2.mistakes ? 0x333300 : 0);
  }
  if (!p.pour) RIG.stream.visible = false;
  const tip = L2.mistakes ? 'Ruined! Press R to pour it out.' : want === 'stir' ? 'STIR: hold the mouse button and swirl it around until the ring is green (or hold S)'
    : want === 'heat' ? 'HEAT: hold the red gas knob (or H). Keep the thermometer in the green until the green bar fills!' : want ? `ADD: drag the ${REAGENTS[want] ? REAGENTS[want][0] : want} into the beaker (or press its number)` : '';
  const el = $('labTip'); if (el.textContent !== tip) el.textContent = tip;
}
/* ---------- Suit designer: pick colors and details, see it on you, then sew it ---------- */
const SM_PALETTE = [0xd8202a, 0xa0121c, 0x2350c8, 0x14235a, 0x121216, 0x3a3f4a, 0xf2f2f2, 0xbfc6d4, 0xffd34d, 0xd9a21b, 0xff6a2a, 0x39ff88, 0x2f7d4f, 0x7a2bd1, 0xf6a5c0, 0x5fd3ff];
const SM_PARTS = [['body', 'Body'], ['legs', 'Legs'], ['head', 'Mask'], ['boots', 'Boots'], ['side', 'Stripes'], ['emblem', 'Spider logo'], ['eyes', 'Eyes']];
const SM_WEBS = [['dark', 'Dark'], ['light', 'Light'], ['red', 'Red'], ['glow', 'Glow'], ['none', 'None']];
let designer = null;
function openDesigner(opts) {
  const origin = !!(opts && opts.origin), base = origin ? SUITS[0] : SUITS.find(x => x.id === suitId) || SUITS[0], st = SUIT_STYLE[base.id] || SUIT_STYLE.classic;
  const head = document.querySelector && document.querySelector('#suitMaker .smL b'); if (head) head.textContent = origin ? 'Sew your first suit (with Danny)' : 'Suit designer';
  const tip = document.querySelector && document.querySelector('#suitMaker .smL p'); if (tip) tip.textContent = 'Pick a part, then a color. Your suit updates live.';
  designer = { prevId: suitId, prevOn: suitOn, part: 'body', origin,
    s: { id: '__preview', name: '', body: base.body, legs: base.legs, head: base.head, boots: base.boots, side: base.side, emblem: base.emblem, eyes: base.eyes },
    st: { web: st.web === 'plates' ? 'dark' : st.web, emblem: st.emblem || 'small', panels: !!st.panels, belt: !!st.belt, shorts: !!st.shorts, spray: !!st.spray,
      webParts: Object.assign({ body: true, arms: true, legs: true, head: true, boots: true }, st.webParts || {}), pattern: st.pattern || (st.web === 'none' ? 'none' : 'classic') } };
  for (const k in keys) keys[k] = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  SMV.spin = 0; $('suitMaker').hidden = false; smPreview(); smDraw();
}
function smPreview() {
  const d = designer, i = SUITS.findIndex(x => x.id === '__preview');
  if (i >= 0) SUITS[i] = d.s; else SUITS.push(d.s);
  SUIT_STYLE.__preview = Object.assign({}, d.st, { webParts: Object.assign({}, d.st.webParts) }); delete suitTexCache.__preview;
  suitId = '__preview'; if (!suitOn) suitOn = true; applySuit('__preview'); smFigure();
  try { localStorage.setItem('thwip-suit', d.prevId); } catch (e) {}
}
const SMV = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(30, 360 / 420, 0.1, 50), fig: null, spin: 0, drag: null };
{
  SMV.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x302a40, 1.0));
  const key = new THREE.DirectionalLight(0xffffff, 0.9); key.position.set(2, 4, 5); SMV.scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb0ff, 0.5); rim.position.set(-3, 2, -4); SMV.scene.add(rim);
  try { SMV.r = new THREE.WebGLRenderer({ canvas: $('smCv'), antialias: true, alpha: true }); SMV.r.setSize(360, 420, false); if (renderer.outputEncoding !== undefined) SMV.r.outputEncoding = renderer.outputEncoding; } catch (e) { SMV.r = null; }
  const cvP = $('smCv');
  cvP.addEventListener('pointerdown', e => { SMV.drag = e.clientX; try { cvP.setPointerCapture(e.pointerId); } catch (er) {} });
  cvP.addEventListener('pointermove', e => { if (SMV.drag !== null) { SMV.spin += (e.clientX - SMV.drag) * 0.02; SMV.drag = e.clientX; } });
  const up = () => { SMV.drag = null; }; cvP.addEventListener('pointerup', up); cvP.addEventListener('pointercancel', up);
}
function smFigure() {
  if (SMV.fig) SMV.scene.remove(SMV.fig);
  const saved = hero.g.visible; hero.g.visible = true;
  const f = hero.g.clone(true); hero.g.visible = saved;
  f.position.set(0, 0, 0); f.rotation.set(0, 0, 0); f.visible = true;
  f.traverse(o => { o.castShadow = false; });
  SMV.scene.add(f); SMV.fig = f;
  const box = new THREE.Box3().setFromObject(f), c = box.getCenter(new V3()), h = box.max.y - box.min.y;
  SMV.cam.position.set(c.x, c.y + h * 0.06, c.z + h * 2.1); SMV.cam.lookAt(c.x, c.y, c.z);
}
function smRender(dt) {
  if (!SMV.r || !SMV.fig) return;
  if (SMV.drag === null) SMV.spin += dt * 0.6;
  SMV.fig.rotation.y = SMV.spin;
  SMV.r.render(SMV.scene, SMV.cam);
}
function smDraw() {
  const d = designer, sw = c => `#${c.toString(16).padStart(6, '0')}`;
  const tog = (k, label) => `<button class="labbtn ${d.st[k] ? 'sel' : ''}" data-s="t:${k}" type="button">${d.st[k] ? '✓ ' : ''}${label}</button>`;
  $('smBody').innerHTML =
    `<div class="smrow">${SM_PARTS.map(([k, label]) => `<button class="labbtn ${d.part === k ? 'sel' : ''}" data-s="p:${k}" type="button"><i style="background:${sw(d.s[k])}"></i>${label}</button>`).join('')}</div>`
    + `<div class="smpal">${SM_PALETTE.map(c => `<button class="smsw ${d.s[d.part] === c ? 'on' : ''}" data-s="c:${c}" type="button" style="background:${sw(c)}" aria-label="color"></button>`).join('')}</div>`
    + `<div class="smrow"><b>Pattern:</b> ${PATTERNS.map(([k, l]) => `<button class="labbtn ${d.st.pattern === k ? 'sel' : ''}" data-s="pt:${k}" type="button">${l}</button>`).join('')}</div>`
    + `<div class="smrow"><b>Pattern color:</b> ${SM_WEBS.filter(w => w[0] !== 'none').map(([k, l]) => `<button class="labbtn ${d.st.web === k ? 'sel' : ''}" data-s="w:${k}" type="button">${l}</button>`).join('')}</div>`
    + `<div class="smrow"><b>Pattern on:</b> ${[['body', 'Chest'], ['arms', 'Arms'], ['legs', 'Legs'], ['head', 'Mask'], ['boots', 'Boots']].map(([k, l]) => `<button class="labbtn ${d.st.webParts[k] ? 'sel' : ''}" data-s="wp:${k}" type="button">${d.st.webParts[k] ? '✓ ' : ''}${l}</button>`).join('')}</div>`
    + `<div class="smrow"><b>Logo:</b> <button class="labbtn ${d.st.emblem === 'small' ? 'sel' : ''}" data-s="e:small" type="button">Small</button><button class="labbtn ${d.st.emblem === 'big' ? 'sel' : ''}" data-s="e:big" type="button">Big</button> ${tog('panels', 'Side stripes')}${tog('belt', 'Belt')}${tog('shorts', 'Trunks')}${tog('spray', 'Spray paint')}</div>`
    + `<form id="smForm" class="nbform"><input id="smName" type="text" maxlength="24" autocomplete="off" placeholder="Name your suit..." aria-label="Suit name" value="${esc(d.s.name || '')}"><button type="submit">Sew it! ✂</button></form>`;
  const fm = $('smForm'); if (fm && fm.addEventListener) fm.addEventListener('submit', e => { e.preventDefault(); smSave(($('smName').value || '').trim()); });
  const nm = $('smName'); if (nm && nm.addEventListener) nm.addEventListener('input', () => { d.s.name = nm.value; });
}
$('smBody').addEventListener('click', e => {
  const b = e.target.closest('[data-s]'); if (!b || !designer) return;
  if (designer.kind === 'shooter') { sdClick(b.dataset.s); return; }
  const [kind, v] = b.dataset.s.split(':'), d = designer;
  if (kind === 'p') d.part = v;
  else if (kind === 'c') d.s[d.part] = +v;
  else if (kind === 'w') d.st.web = v;
  else if (kind === 'e') d.st.emblem = v;
  else if (kind === 't') d.st[v] = !d.st[v];
  else if (kind === 'wp') d.st.webParts[v] = !d.st.webParts[v];
  else if (kind === 'pt') { d.st.pattern = v; if (v !== 'none' && d.st.web === 'none') d.st.web = 'dark'; }
  if (kind !== 'p') { smPreview(); sfx('trick'); }
  smDraw();
});
function smClose(keep) {
  const d = designer; if (!d) return;
  if (d.kind === 'shooter') { sdClose(false); return; } designer = null; $('suitMaker').hidden = true;
  const i = SUITS.findIndex(x => x.id === '__preview'); if (i >= 0) SUITS.splice(i, 1);
  if (!keep) { applySuit(d.prevId); setSuitOn(d.prevOn); if (d.origin) setTimeout(() => say('Danny', "Taking a break from sewing? Cool. Come back to the desk when you're ready. The fabric's not going anywhere.", [{ label: 'Okay.' }]), 300); }
  if (state === 'play' && !dlg.open && !cut) lock();
}
function smSave(name) {
  const d = designer; if (!d) return;
  const id = 'my' + Date.now().toString(36), s = Object.assign({}, d.s, { id, name: name || `My Suit ${mySuits.length + 1}` });
  const st2 = Object.assign({}, d.st, { webParts: Object.assign({}, d.st.webParts) });
  mySuits.push({ s, st: st2 }); saveMySuits();
  SUITS.push(s); SUIT_STYLE[id] = st2; renderSuitList();
  if (d.origin) { smClose(true); originSewn(s); return; }
  smClose(true); applySuit(id); setSuitOn(true); sfx('win'); banner(`You sewed a new suit: ${s.name}!`);
  if (nedAt === 'home') setTimeout(() => say('Danny', pickOf(['Okay that is SICK. You have to let me make one next.', 'Fashion AND crime fighting? Iconic.', 'The city is not ready for this drip.']), [{ label: 'Ha. Thanks.' }]), 600);
}
/* ---------- Web-shooter designer: build (and later restyle) your shooters like you design suits ---------- */
const SH_STYLES = [['classic', 'Classic'], ['sleek', 'Sleek'], ['heavy', 'Heavy-duty'], ['gauntlet', 'Gauntlet']];
const SH_PARTS = [['band', 'Wrist band'], ['casing', 'Casing'], ['nozzle', 'Nozzle'], ['cart', 'Cartridge'], ['light', 'Light']];
const SH_DEFAULT = { style: 'classic', band: 0xbfc6d4, casing: 0x3a3f4a, nozzle: 0xd8202a, cart: 0xf2f2f2, light: 0x5fd3ff, name: '' };
gear.look = Object.assign({}, SH_DEFAULT, gear.look || {});
// one shooter, modeled in the arm's local space (the arm hangs down -y, the back of the hand is +z)
function makeShooter(L) {
  const g = new THREE.Group(), st = L.style;
  const add = (geo, col, x, y, z, basic) => { const m = new THREE.Mesh(geo, imat(col, basic)); m.position.set(x, y, z); g.add(m); return m; };
  const r = st === 'heavy' ? 0.15 : st === 'sleek' ? 0.115 : st === 'gauntlet' ? 0.145 : 0.13, h = st === 'heavy' ? 0.3 : st === 'gauntlet' ? 0.42 : st === 'sleek' ? 0.2 : 0.22;
  add(new THREE.CylinderGeometry(r, r, h, 14), L.band, 0, 0, 0);
  if (st === 'gauntlet') for (const y of [-0.14, 0.14]) add(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.035, 14), L.casing, 0, y, 0);
  const cw = st === 'sleek' ? 0.12 : st === 'heavy' ? 0.2 : 0.15, ch = st === 'sleek' ? 0.05 : st === 'heavy' ? 0.11 : 0.08, cd = st === 'gauntlet' ? 0.3 : st === 'heavy' ? 0.24 : 0.18;
  add(new THREE.BoxGeometry(cw, cd, ch), L.casing, 0, -0.02, r + ch / 2 - 0.01);
  add(new THREE.BoxGeometry(0.06, st === 'sleek' ? 0.12 : 0.08, 0.06), L.nozzle, 0, -cd / 2 - 0.05, r + ch / 2 - 0.01);
  add(new THREE.CylinderGeometry(0.035, 0.035, cd * 0.7, 8), L.cart, cw / 2 + 0.03, -0.02, r + 0.02);
  if (st === 'heavy') add(new THREE.CylinderGeometry(0.035, 0.035, cd * 0.7, 8), L.cart, -cw / 2 - 0.03, -0.02, r + 0.02);
  add(new THREE.BoxGeometry(0.04, 0.04, 0.02), L.light, 0, 0.03, r + ch - 0.005, true);
  return g;
}
const shooterGroups = [];
function applyShooterLook() {
  for (const g of shooterGroups) g.parent && g.parent.remove(g); shooterGroups.length = 0;
  for (const m of wristBands) m.visible = false; wristBands.length = 0;
  for (const side of ['armL', 'armR']) { const g = makeShooter(gear.look); g.position.y = -0.74; hero.L[side].add(g); shooterGroups.push(g); wristBands.push(g); }
  while (deskShooters.children.length) deskShooters.remove(deskShooters.children[0]);
  for (const dx of [-0.28, 0.28]) { const g = makeShooter(gear.look); g.rotation.z = Math.PI / 2; g.position.set(dx, 0.15, 0); deskShooters.add(g); }
  syncGear();
}
applyShooterLook();
let shd = null;
function openShooterDesigner(opts) {
  const origin = !!(opts && opts.origin);
  shd = { origin, part: 'band', look: Object.assign({}, gear.look), prev: Object.assign({}, gear.look), onDone: opts && opts.onDone };
  designer = { kind: 'shooter' };
  const head = document.querySelector && document.querySelector('#suitMaker .smL b'); if (head) head.textContent = origin ? 'Build your web-shooters (with Danny)' : 'Web-shooter designer';
  for (const k in keys) keys[k] = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  SMV.spin = 0; $('suitMaker').hidden = false; sdFigure(); sdDraw();
  const tip = document.querySelector && document.querySelector('#suitMaker .smL p'); if (tip) tip.textContent = 'Pick a style and a part, then a color. Your web-shooters update live.';
}
function sdFigure() {
  if (SMV.fig) SMV.scene.remove(SMV.fig);
  const f = new THREE.Group(), s = makeShooter(shd.look); s.rotation.set(0.45, 0, Math.PI / 2); f.add(s);
  SMV.scene.add(f); SMV.fig = f;
  const box = new THREE.Box3().setFromObject(f), c = box.getCenter(new V3()), sz = box.getSize(new V3()).length();
  SMV.cam.position.set(c.x, c.y + sz * 0.4, c.z + sz * 1.8); SMV.cam.lookAt(c);
}
function sdDraw() {
  const L = shd.look, sw = c => `#${c.toString(16).padStart(6, '0')}`;
  $('smBody').innerHTML =
    `<div class="smrow"><b>Style:</b> ${SH_STYLES.map(([k, l]) => `<button class="labbtn ${L.style === k ? 'sel' : ''}" data-s="ss:${k}" type="button">${l}</button>`).join('')}</div>`
    + `<div class="smrow">${SH_PARTS.map(([k, l]) => `<button class="labbtn ${shd.part === k ? 'sel' : ''}" data-s="sp:${k}" type="button"><i style="background:${sw(L[k])}"></i>${l}</button>`).join('')}</div>`
    + `<div class="smpal">${SM_PALETTE.map(c => `<button class="smsw ${L[shd.part] === c ? 'on' : ''}" data-s="sc:${c}" type="button" style="background:${sw(c)}" aria-label="color"></button>`).join('')}</div>`
    + `<form id="sdForm" class="nbform"><input id="sdName" type="text" maxlength="24" autocomplete="off" placeholder="Name your web-shooters..." aria-label="Web-shooter name" value="${esc(L.name || '')}"><button type="submit">Build it! 🔧</button></form>`;
  const fm = $('sdForm'); if (fm && fm.addEventListener) fm.addEventListener('submit', e => { e.preventDefault(); sdSave(($('sdName').value || '').trim()); });
  const nm = $('sdName'); if (nm && nm.addEventListener) nm.addEventListener('input', () => { shd.look.name = nm.value; });
}
function sdClick(v) {
  const [kind, x] = v.split(':');
  if (kind === 'ss') shd.look.style = x; else if (kind === 'sp') shd.part = x; else if (kind === 'sc') shd.look[shd.part] = +x;
  if (kind !== 'sp') { sdFigure(); sfx('trick'); }
  sdDraw();
}
function sdClose(built) {
  const d = shd; shd = null; designer = null; $('suitMaker').hidden = true;
  if (!built && d && d.origin) setTimeout(() => say('Danny', "Taking a break? Cool. The parts will be right here on the desk.", [{ label: 'Okay.' }]), 300);
  if (state === 'play' && !dlg.open && !cut) lock();
}
function sdSave(name) {
  const d = shd; if (!d) return;
  gear.look = Object.assign({}, d.look, { name: name || d.look.name || 'Web-Shooters Mk 1' }); saveGear(); applyShooterLook(); sfx('win');
  sdClose(true);
  if (d.onDone) d.onDone();
  else setTimeout(() => openBench({ steps: ['frame', 'cart', 'tighten', 'test'], shelf: ['frame', 'cart', 'spring', 'wire'], look: gear.look, onDone: () => { banner(`Web-shooters rebuilt: ${gear.look.name}!`); if (nedAt === 'home') setTimeout(() => say('Danny', pickOf(['Upgraded drip. Wrist drip.', 'Those look like they cost a million dollars. They cost eleven.', 'Okay those are cooler than mine. I do not have any. Still.']), [{ label: 'Ha.' }]), 500); } }), 400);
}
function designerCam() {
  smRender(1 / 60);
  const f = P.face.clone().setY(0).normalize(), c = P.pos.clone().addScaledVector(f, 4.4).add(new V3(0, 1.1, 0));
  camera.position.copy(c); camera.lookAt(P.pos.clone().add(new V3(-f.z * 1.7, 0.35, f.x * 1.7)));
  hero.g.rotation.y = Math.atan2(f.x, f.z) + Math.sin(time * 0.6) * 0.5;
}
/* ---------- Main missions between the big story beats: 7 chapters, 28 missions ---------- */
const DIAZ = { body: 0x1e3a6a, legs: 0x1a2440, head: 0xb98263, boots: 0x111111, hair: 0x1a1410, hairStyle: 'short' };
const OKAFOR = { body: 0xf2f2f2, legs: 0x3a3f4a, head: 0x6b4a32, boots: 0x222222, hair: 0x111111, hairStyle: 'short' };
const CURATOR = { body: 0x5a3a6a, legs: 0x2a2030, head: 0xe0b08a, boots: 0x222222, hair: 0xcccccc, hairStyle: 'bun' };
const CHAINS = {
  crew: { name: "Chapter: The Baron's Rackets", missions: [
    { type: 'talk', title: 'Meet Captain Diaz', detail: 'A cop wants to talk to the spider. On the sidewalk', near: 'home', who: 'Captain Diaz', look: DIAZ, text: ['ned', "Dude. A police captain left a note on a rooftop for 'the spider'. She wants to meet. On your map."],
      lines: [["So you're the masked kid everyone's talking about. Captain Diaz. Relax, I'm not here to arrest you."], ["The Baron's out of sight, but his lieutenants still run three rackets in this city. Shakedowns, smuggling, and a money ledger I'd kill to see."], ["I can't touch them without proof. You... don't need a warrant. Help me out?"]] },
    { type: 'fight', title: 'Stop the shakedown', detail: "The Baron's goons are squeezing a corner store", n: 5, suit: 0x1c1c24, text: ['ned', 'Diaz says the Baron\'s guys are shaking down a bodega right now. Marked it!'],
      lines: [['Goon', "Protection money, pal. Pay up or this nice little store has an accident."], ['Shop owner', 'Please! I already paid this month!'], "How about I protect him from YOU?"] },
    { type: 'collect', title: "Find the Baron's ledger pages", detail: 'Blown across the rooftops', n: 4, color: 0xf4e6c0, item: 'ledger page', text: ['ned', "That goon dropped a briefcase and the wind took the ledger. Pages are on rooftops all over. Grab them before the Baron's guys do!"] },
    { type: 'listen', title: "Eavesdrop on the Baron's lieutenant", detail: 'From a rooftop, close enough to hear', text: ['ned', "Diaz traced the ledger to a lieutenant called Knuckles. He's meeting someone. Go listen!"],
      lines: [['Knuckles', "Somebody took the ledger. The boss is gonna flip."], ['Goon', 'Is it the spider?'], ['Knuckles', 'Who else? Kid is everywhere.'], ['Knuckles', 'Doesn\'t matter. The Baron is buying Crown Tower. The tallest building in the city. His new throne.'], ['Goon', 'And the reporter who keeps writing about him?'], ['Knuckles', '...The boss has plans for reporters.']] }
  ] },
  hood: { name: 'Chapter: Friendly Neighborhood', missions: [
    { type: 'rescue', title: 'Crane collapse: save the workers', detail: 'Stranded on rooftops', n: 4, time: 150, text: ['ned', 'DUDE. A construction crane just fell. Workers are stranded on the roofs around it. GO GO GO!'] },
    { type: 'deliver', title: 'Rush the medicine', detail: 'Pick it up at the pharmacy counter, then run it to Mrs. Chen', time: 120, from: 'GROCERY', fromSign: 'PHARMACY', dest: { door: 'any', who: 'Mrs. Chen', look: { body: 0x9a5fd0, legs: 0x3a3a44, head: 0xe0b08a, boots: 0x333333, hair: 0xcccccc, hairStyle: 'bun' }, line: "My heart pills! Oh, you dear thing. Biscuit, look, it's the spider again! ...Biscuit is unimpressed. I am VERY impressed.", reply: 'Take care, Mrs. Chen!' }, text: ['ned', "Mrs. Chen (the cat lady!) called the scanner tip line. Her heart meds are stuck at the store and the ambulances are all at the crane. You're faster."] },
    { type: 'fight', title: 'Car thieves', detail: 'Stealing cars in broad daylight', n: 4, suit: 0x5a4a3a, text: ['ned', 'Car thieves, two blocks from school. Bold. Dumb, but bold.'],
      lines: [['Thief', 'Grab the red one! Nobody\'s watching!'], ['Thief', 'Uh... the guy on the wall is watching.'], "Hi. Neighborhood watch. Very literal neighborhood watch."] }
  ] },
  quiet: { name: 'Chapter: Power Vacuum', missions: [
    { type: 'talk', title: 'Captain Diaz has news', detail: 'She is waiting on the sidewalk', near: 'any', who: 'Captain Diaz', look: DIAZ, text: ['ned', "Diaz again. She says it's bad. Like, 'there's no Baron anymore so everyone wants his crown' bad."],
      lines: [["With the Baron gone, every gang in the city wants his turf. Two crews are about to go to war in the street."], ["Stop the fight, then find where they're hiding the guns. Be careful."]] },
    { type: 'fight', title: 'Turf war', detail: 'Two gangs fighting in the street', n: 7, suit: 0x6a1f2b, text: ['ned', 'It started. Turf war, big one. Go break it up!'],
      lines: [['Gang', 'This is OUR street now!'], ['Gang', 'Not if we take it first!'], "Wow. Nobody's taking this street. It's a street."] },
    { type: 'tail', title: 'Follow the getaway van', detail: "Don't let them see you", text: ['ned', 'A van just ran from the fight. Follow it from up high. It\'ll lead us to the hideout.'] },
    { type: 'fight', title: 'Raid the hideout', detail: 'Clear out the gang hideout', n: 6, suit: 0x6a1f2b, text: ['ned', 'Hideout found. This is it. Clean them out and the war is over.'],
      lines: [['Boss', 'The spider found us?! Everybody up!'], ['Gang', 'Boss, he took down the Baron...'], "And now I'm taking down you. Small step down, honestly."] }
  ] },
  grid: { name: 'Chapter: Live Wire Rising', missions: [
    { type: 'talk', title: 'Meet the power engineer', detail: 'Dr. Okafor, outside the substation', near: 'any', who: 'Dr. Okafor', look: OKAFOR, text: ['ned', "Wait wait. Before you go after Live Wire: a power engineer says she knows how Live Wire's suit works. Talk to her first."],
      lines: [["Live Wire's suit drinks electricity. Every coil she steals makes her stronger."], ["If we put surge dampeners on the rooftop lines, her suit will short out when she draws power."], ["But first... people are trapped in elevators all over the city from the blackout. Please help them."]] },
    { type: 'rescue', title: 'Stuck in the blackout', detail: 'People trapped on rooftops', n: 5, time: 170, text: ['ned', 'People are stuck on roofs from the blackout elevators. Get them all down!'] },
    { type: 'collect', title: 'Install surge dampeners', detail: 'On rooftop power lines', n: 4, color: 0x39ff88, item: 'dampener spot', text: ['ned', 'Dr. Okafor marked where the dampeners go. Touch each spot and they install themselves. Science!'] },
    { type: 'listen', title: "Overhear Live Wire's crew", detail: 'From a rooftop, close enough to hear', text: ['ned', "Live Wire's crew is resting before the big job. Listen in."],
      lines: [['Crew', 'She\'s on the roof of the second-tallest building. Charging up.'], ['Crew', 'With all those coils she\'ll black out the whole east side.'], ['Crew', 'And the spider?'], ['Crew', 'She says she\'ll fry him. Personally.']] }
  ] },
  museum: { name: 'Chapter: The Collection', missions: [
    { type: 'talk', title: 'The worried curator', detail: 'Outside the city museum', near: 'any', who: 'Curator Vance', look: CURATOR, text: ['ned', "The museum curator is freaking out. Someone's stealing priceless stuff. Sounds like the Collector Live Wire mentioned!"],
      lines: [["Three robberies in one week. Always the rarest pieces. A gold crown, a meteorite, a jeweled spider brooch..."], ["They are hitting the museum again tonight. Please. Some of these things can never be replaced."]] },
    { type: 'fight', title: 'Museum heist', detail: "The Collector's crew is robbing the museum", n: 6, suit: 0x3a3a40, text: ['ned', 'They\'re hitting the museum NOW. Gray suits. Very fancy for robbers.'],
      lines: [['Thief', 'Careful with the crate. The Collector wants it perfect.'], ['Thief', 'The spider! Protect the merchandise!'], "That's not merchandise. That's history."] },
    { type: 'tail', title: 'Follow the art truck', detail: 'From a distance', text: ['ned', 'One truck got away with a crate. Tail it, maybe it goes to the Collector.'] },
    { type: 'collect', title: 'Recover the stolen artifacts', detail: 'Stashed on rooftops', n: 4, color: 0xffcc33, item: 'artifact', text: ['ned', 'The truck was a decoy, but they stashed the artifacts on rooftops for a pickup. Get them back to the museum!'] }
  ] },
  vault: { name: "Chapter: The Collector's Vault", missions: [
    { type: 'listen', title: "Listen to the Collector's guards", detail: 'From a rooftop, close enough to hear', text: ['ned', "Okay, I'm fine, I'm ALIVE, thanks for the rescue. Now: his guards talk too much. Go listen."],
      lines: [['Guard', 'The boss wants the vault moved to Crown Tower.'], ['Guard', 'All of it? The crown, the meteorite...'], ['Guard', 'And the laptop from the nerd. He says it has the spider\'s friends on it.'], ['Guard', 'Shh! Did you hear something?']] },
    { type: 'fight', title: "Hit the Collector's armored convoy", detail: 'Elite guards', n: 7, suit: 0x3a3a40, text: ['ned', 'Convoy heading to Crown Tower. Stop it before the vault gets there!'],
      lines: [['Guard', 'Convoy, hold formation!'], ['Guard', 'Web on the windshield! Web on the windshield!'], 'Your formation needs work.'] },
    { type: 'deliver', title: "Get Danny's drive to Mr. Reyes", detail: "Pick up Danny's drive, then run it to Maya's dad at the coffee shop", time: 140, dest: { door: 'COFFEE', who: 'Mr. Reyes', look: { body: 0x6b6b74, legs: 0x2a2e36, head: 0xb98263, boots: 0x111111, hair: 0x6b6b6b, hairStyle: 'short' }, line: "Danny's drive? Good. I'll get this to Captain Diaz myself. Nobody touches it. Not even Maya. ...Okay, maybe Maya.", reply: 'Thanks, Mr. Reyes.' }, text: ['ned', "I copied the Collector's files to a drive. It's at the store counter where I hid it. Get it to Maya's dad before the Collector's people find it!"] }
  ] },
  storm: { name: 'Chapter: Breakout', missions: [
    { type: 'talk', title: 'Captain Diaz needs you', detail: 'On the sidewalk', near: 'home', who: 'Captain Diaz', look: DIAZ, text: ['ned', "I'm so sorry about your mom, man. ...Diaz is asking for you. Something about the prison."],
      lines: [["I heard about your mother. I'm sorry. Truly."], ["Somebody blew the walls of the city jail. The Baron and Live Wire are loose, and the Collector broke them out."], ["Their crews are tearing up the city to cover it. I need you out there."]] },
    { type: 'rescue', title: 'Breakout chaos', detail: 'Civilians trapped by the explosions', n: 5, time: 160, text: ['ned', "Explosions all over downtown. People are trapped up high. Save them first. Villains second."] },
    { type: 'fight', title: "The Baron's old crew", detail: 'Back in their gold ties', n: 6, suit: 0x1c1c24, text: ['ned', "The Baron's goons are back. Same ties. Same bad attitude."],
      lines: [['Goon', 'The boss is back, and he remembers YOU.'], ['Goon', 'Get him!'], "Tell your boss I remember him too."] },
    { type: 'fight', title: "Live Wire's crew", detail: 'Draining a power station', n: 6, suit: 0xd9a21b, text: ['ned', "Live Wire's crew is draining a power station to recharge her. Shut it down!"],
      lines: [['Crew', 'Keep the cables hooked up! She needs every volt!'], ['Crew', 'Spider incoming!'], "Unplug. Now."] },
    { type: 'collect', title: "Destroy the Collector's beacons", detail: 'Signal beacons on rooftops', n: 4, color: 0xff4d5e, item: 'beacon', text: ['ned', "The Collector placed signal beacons to coordinate all three crews. Smash them and they can't team up as easily!"] }
  ] }
};
const EDITOR = { body: 0x7a2a2a, legs: 0x222230, head: 0x5a3a26, boots: 0x111111, hair: 0x222222, hairStyle: 'short' };
const DELGADO = { body: 0x3e6a3a, legs: 0x3a3226, head: 0xc89a7a, boots: 0x2a1a10, hair: 0xdddddd, hairStyle: 'bald' };
const PARK_COP = { body: 0x1e3a6a, legs: 0x1a2440, head: 0xe8c4a0, boots: 0x111111, hair: 0x2a1a10, hairStyle: 'short' };
const ROSA = { body: 0xd98a2a, legs: 0x2a3a5a, head: 0x8d5e3c, boots: 0x332211, hair: 0x111111, hairStyle: 'long' };
Object.assign(CHAINS, {
  firstweek: { name: 'Chapter: Learning the Ropes', missions: [
    { type: 'talk', title: 'Mr. Delgado wants a word', detail: 'The bodega owner on your corner', near: 'home', who: 'Mr. Delgado', look: DELGADO, text: ['ned', "Okay don't freak out, but Mr. Delgado from the bodega put a sign in his window that says 'SPIDER: COME BY. I HAVE SNACKS.' I think he's a fan?"],
      lines: [["Ha! The famous spider. You know I've run this store thirty-one years? I've seen this street at its best and its worst."], 'It\'s a nice street. I want to keep it that way.', ["Then you start small, mijo. Big heroes forget the small stuff. Bikes. Cats. Old ladies' groceries."], ["You take care of the little things, the neighborhood takes care of you. Here, take a sandwich. On the house."], 'Deal. Thanks, Mr. D.'] },
    { type: 'fight', title: 'Bike thieves', detail: 'Cutting locks outside the library', n: 3, suit: 0x2f4a2a, text: ['ned', 'Bike thieves at the library! Small stuff, like Mr. Delgado said. Go!'],
      lines: [['Thief', 'Cut the lock, grab the blue one.'], ['Thief', 'Wait, why is the bike covered in web?'], 'Because it\'s not your bike.'] },
    { type: 'rescue', title: 'Billboard painters', detail: 'Their scaffold snapped', n: 3, time: 140, text: ['ned', 'Billboard painters stuck up high, their scaffold broke. Three of them!'] },
    { type: 'collect', title: "Danny's runaway drone parts", detail: 'Scattered across rooftops', n: 4, color: 0x9ad0ff, item: 'drone part', text: ['ned', "So I MAY have tested my drone in a wind storm. It MAY have exploded over four rooftops. Help?"] },
    { type: 'deliver', title: "Mr. Delgado's deliveries", detail: 'Groceries from the bodega to Mrs. Alvarez', time: 130, from: 'BODEGA', dest: { door: 'any', who: 'Mrs. Alvarez', look: { body: 0x4a7a5a, legs: 0x2a2a34, head: 0xc89a7a, boots: 0x222222, hair: 0x9a9aa0, hairStyle: 'bun' }, line: "Ay, the spider delivers now? Delgado is moving up in the world. Wait, wait, take a pastelito. You're too skinny.", reply: 'Thanks, Mrs. Alvarez!' }, text: ['ned', "Mr. Delgado says his delivery kid quit and Mrs. Alvarez is waiting on groceries. You're the delivery kid now."] }
  ] },
  docks: { name: 'Chapter: Trouble at the Docks', missions: [
    { type: 'listen', title: 'Smugglers at the pier', detail: 'From a rooftop, close enough to hear', text: ['ned', "Diaz says the Baron's money is moving through the docks. Some smugglers are meeting tonight. Listen in."],
      lines: [['Smuggler', "The Baron wants the crates moved before the cops look."], ['Smuggler', "What's in 'em anyway?"], ['Smuggler', "Don't ask. Some buyer pays triple for 'rare things'. Statues, old coins, weird rocks."], ['Smuggler', 'Who buys rocks?'], ['Smuggler', "Somebody who calls himself a collector. Creepy guy. Never shows his face."]] },
    { type: 'tail', title: 'Follow the smuggling truck', detail: 'Stay high and out of sight', text: ['ned', "A truck just left the pier. Follow it! Don't let them spot you."] },
    { type: 'fight', title: 'Warehouse ambush', detail: 'It was a trap!', n: 6, suit: 0x2a3a4a, text: ['ned', 'Dude, the truck stopped at a warehouse and... uh oh. They knew you were coming!'],
      lines: [['Smuggler', "Told you the spider would follow. Boys, light him up!"], ['Smuggler', 'Shields up front, big guy in the back!'], "Oh, you guys have a whole plan. That's cute."] },
    { type: 'rescue', title: 'Dockworkers on the cranes', detail: 'The smugglers left them hanging', n: 4, time: 150, text: ['ned', 'The smugglers ran and left dockworkers stuck up on the cranes and rooftops. Get them down!'] },
    { type: 'talk', title: 'Report to Captain Diaz', detail: 'She is waiting near the docks', near: 'any', who: 'Captain Diaz', look: DIAZ, text: ['ned', 'Diaz wants a debrief. She said "debrief". Very cop.'],
      lines: [["Those crates were full of stolen museum pieces. Somebody is shopping the Baron's smuggling routes."], "Someone called 'the Collector'. The smugglers talked about him.", ["Never heard of him. That worries me more than anything."], ["Good work, kid. Get some sleep. You look like you swung here."], 'I did swing here.'] }
  ] },
  press: { name: 'Chapter: Front Page', missions: [
    { type: 'talk', title: 'Meet the Daily Web editor', detail: 'Editor Okoye, outside the paper', near: 'any', who: 'Editor Okoye', look: EDITOR, text: ['ned', "Maya's editor wants to meet 'the spider'. Maya says she's terrifying. In a good way?"],
      lines: [["So you're the one my best student reporter won't shut up about."], ["Someone is threatening my paper. Notes under the door. A brick through the window. All since Maya started digging into who's buying up the city."], 'Who would do that?', ["That's what I need you to find out. Quietly. And keep Maya out of it if you can. She won't let you, but try."]] },
    { type: 'collect', title: 'Find the threatening notes', detail: 'Someone left them on rooftops around the paper', n: 4, color: 0xfff2a8, item: 'note', text: ['ned', 'Okoye says the notes came from rooftops near the paper. Find them, maybe there are clues.'] },
    { type: 'listen', title: 'Who sent the notes?', detail: 'The hired thugs meet on a roof', text: ['ned', 'Every note had the same address scribbled on the back. Guys are meeting there now. Listen!'],
      lines: [['Thug', "The reporter girl won't quit. The boss wants her scared."], ['Thug', 'Which boss? The Baron or the other one?'], ['Thug', "The other one. The one who pays in gold coins. Says she's getting close to his collection."], ['Thug', "Tonight we wreck the printing press. No paper, no story."]] },
    { type: 'fight', title: 'Defend the printing press', detail: "Thugs are wrecking the Daily Web's press", n: 6, suit: 0x3a2a2a, text: ['ned', "They're at the printing press RIGHT NOW. Maya is inside! GO!"],
      lines: [['Thug', 'Smash the press! No more stories!'], ['Maya', 'Hey! This is a newspaper, you goons!'], "Stop the presses. Wait. Don't. Keep printing."] },
    { type: 'deliver', title: "Rush Maya's story to the printer", detail: "Grab Maya's drive at the wrecked press, then run it to the backup print shop", time: 120, from: 'printshop', src: { who: 'Maya', look: 'maya', line: 'The drive! Backup press is on your map. GO GO GO!' }, dest: { key: 'printer', sign: ['BACKUP PRESS', '#151515', '#ffd36b'], prop: 'printer', who: 'Mr. Ortiz', look: { body: 0x3a5a8a, legs: 0x2a2a30, head: 0x8d5e3c, boots: 0x111111, hair: 0x222222, hairStyle: 'short' }, line: "Is that Maya's story? Hand it over! ...Plates are in. Rollers are going. FRONT PAGE, with ninety seconds to spare. Tell that girl Ortiz says she owes him a coffee.", reply: "Stop the presses! ...Don't, actually." }, text: ['maya', 'The press is wrecked but my story is on this drive. The backup printer is across town and the deadline is in 2 minutes. Can the spider run? 🕷️📰'] }
  ] },
  sparks: { name: 'Chapter: Sparks Fly', missions: [
    { type: 'talk', title: "Who is Live Wire?", detail: 'Dr. Okafor found something', near: 'any', who: 'Dr. Okafor', look: OKAFOR, text: ['ned', "Dr. Okafor found out who Live Wire really is. She says it's sad."],
      lines: [["Her name was Dana Cole. She designed half the power grid in this city. Then the company fired her and stole her patents."], ["She lost her home. Her lab. Everything. Now she wants the city to feel powerless, like she did."], "That doesn't make it okay.", ["No. But remember there's a person in that suit. If you can stop her without hurting her..."], 'I always try.'] },
    { type: 'fight', title: 'Copper thieves', detail: "Live Wire's crew is stripping power lines", n: 5, suit: 0xd9a21b, text: ['ned', "Live Wire's crew is ripping copper out of the streets. That's how she builds coils!"],
      lines: [['Crew', 'More wire! She needs more wire!'], ['Crew', "It's the spider! Grab the shields!"], 'Wire you doing this? ...Sorry. I had to.'] },
    { type: 'rescue', title: 'Subway blackout', detail: 'Riders climbed out onto rooftops', n: 4, time: 150, text: ['ned', 'Subway lost power and people climbed out the emergency exits onto rooftops. Get them!'] },
    { type: 'listen', title: "Live Wire's message", detail: 'She is talking to her crew from a roof', text: ['ned', 'She hijacked a roof speaker to talk to her crew. Get close and hear what she says.'],
      lines: [['Live Wire', 'They took everything from me. Tomorrow I take the lights from them.'], ['Crew', 'And the spider?'], ['Live Wire', "The spider is a kid playing hero. Kids learn about electricity the hard way."], ['Live Wire', 'Charge the coils. We go at dark.']] }
  ] },
  forger: { name: 'Chapter: The Forger', missions: [
    { type: 'talk', title: 'The curator has a hunch', detail: 'Outside the museum', near: 'any', who: 'Curator Vance', look: CURATOR, text: ['ned', 'Curator Vance says some of the paintings you saved are... fake? Plot twist!'],
      lines: [["Three of the recovered paintings are forgeries. Excellent ones. Someone swapped them before the robbery."], "So the Collector has a forger working for him.", ["A forger who had access to our vault. Which means someone on the inside."], ["Please. Find out who. I trusted everyone here."]] },
    { type: 'collect', title: 'Find the forged paintings', detail: 'Hidden on rooftops for a pickup', n: 4, color: 0xd98a2a, item: 'painting', text: ['ned', 'The fakes have to be stored somewhere. Rooftop drop points again. These guys love rooftops.'] },
    { type: 'tail', title: 'Follow the courier', detail: 'He is carrying a real painting', text: ['ned', "A courier just picked up a REAL painting from the museum loading dock. Follow him and don't get spotted."] },
    { type: 'fight', title: "Raid the forger's loft", detail: 'Paint, canvas, and a lot of goons', n: 6, suit: 0x3a3a40, text: ['ned', "The courier went into a loft. That's the forger's workshop. Time to crash the art class."],
      lines: [['Forger', "I'm an ARTIST, not a fighter! Somebody stop him!"], ['Guard', 'The Collector said protect the forger!'], 'I give your security a one out of ten. Very derivative.'] },
    { type: 'talk', title: 'The forger talks', detail: 'Rosa wants to make a deal', near: 'any', who: 'Rosa', look: ROSA, text: ['ned', 'The forger, Rosa, wants to talk. Diaz says she can get a deal if she helps.'],
      lines: [["I only painted. I never stole anything. He found me when I was broke and said art should belong to people who appreciate it."], "Who is he?", ["Nobody knows his face. But he keeps everything in a vault. And he talks about the spider. A lot. He wants you in his collection."], "That's... super creepy.", ["Be careful. He doesn't steal things. He keeps them. Forever."]] }
  ] },
  mole: { name: 'Chapter: The Mole', missions: [
    { type: 'talk', title: 'Diaz suspects a mole', detail: 'She wants to meet away from the station', near: 'any', who: 'Captain Diaz', look: DIAZ, text: ['ned', "Diaz says don't come to the station. She thinks someone there is working for the Collector."],
      lines: [["Every time we plan a raid, the Collector's people are gone before we arrive. Someone is tipping them off."], ["I can't trust my own officers. I need someone outside the force."], "I'll find them."] },
    { type: 'listen', title: 'Overhear the phone call', detail: 'A cop is making a secret call on a roof', text: ['ned', 'Officer Park just went up to a roof to make a call. Weird, right? Listen!'],
      lines: [['Officer Park', "Diaz is planning something. She won't tell anyone what."], ['Voice', 'Find out. You owe me, Officer.'], ['Officer Park', "I know. I know. My family is safe, right? You promised."], ['Voice', 'As long as you keep being useful.']] },
    { type: 'tail', title: 'Follow Officer Park', detail: 'Where is he going?', text: ['ned', "Park is driving somewhere in a hurry. Follow him! Maybe he's going to the Collector."] },
    { type: 'fight', title: 'Save Park\'s family', detail: "The Collector's goons are holding them", n: 6, suit: 0x3a3a40, text: ['ned', "Dude. The Collector is holding Park's family so he'll spy. That's why he did it! Save them!"],
      lines: [['Guard', 'The cop is getting nervous. Remind him why he works for us.'], ['Guard', 'Spider! How did he find this place?'], "Let them go. Now."] },
    { type: 'talk', title: 'Officer Park comes clean', detail: 'His family is safe', near: 'any', who: 'Officer Park', look: PARK_COP, text: ['ned', 'Park wants to talk. His family is safe because of you.'],
      lines: [["He took my kids. What was I supposed to do?"], 'Tell the truth. Tell Diaz everything.', ["...You're right. I'll tell her. And I'll tell you this: the Collector is moving everything to Crown Tower. All of it. And he's coming for the people you love."]] }
  ] },
  allies: { name: 'Chapter: The Whole City', missions: [
    { type: 'talk', title: 'Mr. Delgado rallies the block', detail: 'The neighborhood wants to help', near: 'home', who: 'Mr. Delgado', look: DELGADO, text: ['ned', "Mr. Delgado got the whole block together. He says the neighborhood has your back."],
      lines: [["Mijo. I heard about your mother. I'm so sorry."], ["You took care of this street. Now this street takes care of you. Tell us what you need."], "Just... keep people safe. Stay inside when it starts.", ["We'll keep the shelters open, the coffee hot, and the lights on. Go finish this."]] },
    { type: 'rescue', title: 'Evacuate Crown Tower block', detail: 'Get people out before the fight', n: 5, time: 170, text: ['ned', "Before you hit Crown Tower, people up high around it need to get out. Five rooftops!"] },
    { type: 'deliver', title: 'Medical supplies to the shelter', detail: "Pick up at Mr. Delgado's bodega, run them to the shelter at the school", time: 130, from: 'BODEGA', dest: { door: 'school', who: 'Shelter nurse', look: { body: 0x7fb5d9, legs: 0x7fb5d9, head: 0xc89a7a, boots: 0xf2f2f2, hair: 0x222222, hairStyle: 'bun' }, line: "Bandages, gauze, insulin... this is everything. You just helped a lot of people sleep easier tonight.", reply: 'Stay safe in there.' }, text: ['ned', 'The shelter at the school needs medical supplies. Mr. Delgado packed a box. Run it over!'] },
    { type: 'fight', title: 'Clear the path', detail: 'All three crews guard the streets to Crown Tower', n: 8, suit: 0x2a2a30, text: ['ned', "Every crew in the city is guarding the streets to Crown Tower. This is it. Clear a path."],
      lines: [['Goon', 'Nobody gets to the tower!'], ['Goon', "It's just one kid!"], "It's never just one kid. It's a whole city."] },
    { type: 'talk', title: 'One last talk with Diaz', detail: 'At the foot of Crown Tower', near: 'any', who: 'Captain Diaz', look: DIAZ, text: ['ned', "Diaz is at the tower. She wants to see you before you go up. ...I'll be on comms the whole time. I'm not going anywhere."],
      lines: [["When I first met you, I thought you were a kid in pajamas who'd get himself hurt."], "And now?", ["Now I think you're the bravest person in this city. Go bring them in. All three."]] }
  ] }
});
const GATES = { photo: ['firstweek', 'hood'], meet: ['crew', 'docks'], fair: ['quiet', 'press'], livewire: ['sparks', 'grid'], chase: ['museum', 'forger'], collector: ['mole', 'vault'], final: ['storm', 'allies'] };
const MOM_LOOK = { body: 0xc95a8a, legs: 0x2a2e36, head: 0xe0b08a, boots: 0x111111, hair: 0x5a3a22, hairStyle: 'long' };
const NED_LOOK = { hair: 0x1a1410, hairStyle: 'short', body: 0xe0a23a, legs: 0x3a4a6a, head: 0xb9875f, boots: 0x222222 };
const MAYA_LOOK = { body: 0x2a9d8f, legs: 0x26324a, head: 0xb98263, arms: 0x2a9d8f, boots: 0xf2f2f2, hair: 0x2a1a12, hairStyle: 'long' };
const MAY_LOOK = { body: 0x8a6fd1, legs: 0x5a5a66, head: 0xe8c4a6, boots: 0x4a3a2a, hair: 0xd6d6dc, hairStyle: 'bun' };
Object.assign(CHAINS, {
  momdays: { name: 'Chapter: Just Us Two', missions: [
    { type: 'talk', title: 'Star waffles', detail: 'Sunday breakfast. Mom is outside your building', near: 'home', who: 'Mom', look: MOM_LOOK, text: ['mom', "Sunday rule! Star waffles, 10 minutes. I'm out front getting the paper. Don't make me come up there. ⭐🧇"],
      lines: [["Morning, sleepyhead. Star waffles. Sunday rule: no phones at the table. Yes, that means you."], "Mom, it's literally seven in the morning.", ["Your dad made these every Sunday. He burned the first one every single time. On purpose, he said. 'For luck.'"], 'You still burn the first one.', ["For luck. ...It's been just us two for a long time, kiddo. Some days I'm not sure I'm doing it right."], "You're doing it right, Mom. You're doing great.", ["Then eat. And remember: Sundays are ours. No matter what happens the rest of the week."], 'Sundays are ours. Deal.'] },
    { type: 'deliver', title: "Mom's spare scrubs", detail: 'Grab them from home, run them to the hospital', time: 130, from: 'home', dest: { key: 'hospital', who: 'Mom', look: 'mom', line: "You RAN here? You're not even out of breath. ...Are you eating okay? You look skinny. Here, take my apple. No arguing.", reply: 'Thanks, Mom.' }, text: ['mom', "Code brown. Coffee. All over my scrubs. My spare set is on the dryer. Any chance my favorite kid is nearby? 🙏"] },
    { type: 'talk', at: 'hospital', title: "Mom's night shift", detail: 'She wants to show you something at the hospital', near: 'any', who: 'Mom', look: MOM_LOOK, text: ['mom', "Since you're already near the hospital... come find me out front on my break. I want you to meet someone."],
      lines: [["Mr. Abernathy in room 4 is ninety-one. No family left. I read him the sports page every night, even though his team always loses."], 'You never told me that.', ["Nurses don't do it for the thank-yous. Somebody has to hold the hand of the person nobody else is holding. That's the job."], "...That sounds like something Dad would say.", ["Where do you think he learned it? From me, obviously."], ["Go home. Do your homework. Eat something green. Love you to the moon, kiddo."], 'And back.'] }
  ] },
  momnight: { name: "Chapter: Mom's Night Off", missions: [
    { type: 'talk', title: 'A promise', detail: 'Mom is on the front steps', near: 'home', who: 'Mom', look: MOM_LOOK, text: ['mom', 'Come downstairs a sec! I have NEWS. Good news. 🎉'],
      lines: [["I traded three shifts to get Friday night off. Me, you, the couch, and that ridiculous robot movie you love."], "Robot Kings 2? You hate Robot Kings.", ["I hate Robot Kings. I love watching you watch Robot Kings. It's different."], "I'll be there. Seven o'clock. Promise.", ["Pinky promise. Don't make me watch the robots alone."]] },
    { type: 'fight', title: 'Armored truck at 6:55', detail: "Robbers hit an armored truck right before movie night", n: 5, suit: 0x2f2f38, text: ['ned', "Dude. Armored truck robbery, right now. I know, I KNOW it's movie night. People could get hurt. Fast, and you can still make it!"],
      lines: [['Robber', 'Load the bags! Thirty seconds!'], ['Robber', "It's the spider! Shoot the webs!"], "Guys, I have a movie at seven. Can we make this quick?"] },
    { type: 'talk', title: 'Late again', detail: 'Mom is waiting on the stoop', near: 'home', who: 'Mom', look: MOM_LOOK, text: ['mom', "It's 10:30. The popcorn's cold. I'm on the stoop."],
      lines: [["Hey. I watched the robots alone. The big one died. I cried. Alone."], "Mom, I'm so sorry. Something came up, I couldn't just...", ["I'm not mad. I'm... scared. Every time I hear a siren on shift, I think: where is my kid right now?"], ["I don't need you to be perfect. I just need you to be HERE sometimes. Can you do that for me?"], "I'll do better. I mean it this time.", ["...Okay. You owe me a movie, mister. And a hug. Now. Come here."]] },
    { type: 'deliver', title: 'Make it up to her', detail: 'Her favorite dumplings, from the noodle shop to the hospital', time: 140, from: 'NOODLES', dest: { key: 'hospital', who: 'Mom', look: 'mom', line: "Pork dumplings? From Lucky Noodle? You remembered. ...Okay. You're forgiven. Mostly. Sit with me for five minutes. Just five. I miss you, you know. Even when you're right here.", reply: "I miss you too, Mom." }, text: ['ned', "Okay, idea. Your mom is on a double shift. Lucky Noodle. Pork dumplings. Hospital. Apology in food form. Trust me."] }
  ] },
  family: { name: 'Chapter: Home', missions: [
    { type: 'talk', title: 'Midnight pancakes', detail: 'Mom is waiting up for you', near: 'home', who: 'Mom', look: MOM_LOOK, text: ['mom', "Kiddo, it's almost 1 AM. I'm downstairs by the front door. Come find me. I'm not mad. ...I'm a little mad."],
      lines: [["There you are. Do you know what time it is? Come here. I made pancakes. The emergency kind, with chocolate chips."], "Sorry, Mom. I was studying. At Danny's.", ["Mm-hm. You know, your dad used to sneak out too. He'd come home with scraped knuckles and say he 'tripped'."], 'What was he really doing?', ["Helping people. Always. Even when it cost him. You have his hands, you know. And his terrible excuses."], ["Whatever you're carrying, kiddo, you don't have to carry it alone. Okay?"], "...Okay. I love you, Mom.", ["Love you more. Now come eat. And maybe trip a little less."]] },
    { type: 'deliver', title: "Mom's forgotten lunch", detail: 'Grab it from home, run it to her at the hospital before her break ends', time: 130, from: 'home', dest: { key: 'hospital', who: 'Mom', look: 'mom', line: "My hero! ...With the sandwich, I mean. You came all the way here on a school night? Go, before the head nurse sees you and puts you to work. Love you, kiddo.", reply: 'Love you too, Mom.' }, text: ['mom', "Don't laugh. I left my lunch on the counter AGAIN. Twelve-hour shift and no sandwich. If my favorite son happened to be nearby... 🥺"] },
    { type: 'collect', title: "Flowers for Mom's birthday", detail: 'From rooftop gardens around the city', n: 4, color: 0xff8ad8, item: 'flowers', text: ['ned', "Dude. Your mom's birthday is TOMORROW. Did you forget? You forgot. There are rooftop gardens all over the city. Go!"] },
    { type: 'talk', title: 'Birthday on the roof', detail: 'Mom is outside your building', near: 'home', who: 'Mom', look: MOM_LOOK, text: ['mom', "I'm outside. Somebody left a trail of flowers to the door. I wonder who. 💐"],
      lines: [["Flowers from four different rooftop gardens? Where did you even... no. Don't tell me. They're beautiful."], 'Happy birthday, Mom.', ["You want to know what I wished for? Not money. Not a vacation. I wished you'd always stay you. Kind. Stubborn. A terrible liar."], "Mom... there's something I need to tell you.", ["Shh. Not tonight. Whatever it is, tell me when you're ready."], ["I'll still be here. I'm not going anywhere."]] }
  ] },
  grief: { name: 'Chapter: After', missions: [
    { type: 'talk', alone: true, title: 'The bench by the pond', detail: 'Where Mom used to take you on Sundays', near: 'park', who: 'Mom', text: ['may', "Sweetheart, you've been quiet for days. Your mom always took you to the bench by the pond in the park. Maybe go sit for a while. I love you."],
      lines: [['', 'The bench by the pond. Every Sunday when you were little, Mom brought you here with a bag of bread for the ducks.'], 'She said all the ducks were named Gerald. Every single one.', ['', 'Your phone buzzes in your pocket. One saved voicemail. From the morning before.'], ['Mom (voicemail)', "Hi kiddo, it's me. No reason. I just... I'm proud of you. That's all. Eat something green today. Love you. Bye."], "I'm trying, Mom. I'm trying so hard.", ['', 'You play it again. And again. You stay until the streetlights come on.']] },
    { type: 'talk', title: 'Danny blames himself', detail: 'He has been waiting for you', near: 'any', who: 'Danny', look: NED_LOOK, text: ['ned', "Can we talk? In person? I'm outside. Please."],
      lines: [["Dude, I have to say this or I'm gonna explode. It was MY laptop. The Collector found your address because of ME."], 'Danny...', ["If I'd been more careful, your mom would still be..."], "Stop. It wasn't you. It was him. You're my best friend. You're the guy in the chair. I can't do this without you.", ["...Okay. Okay."], ["Guy in the chair, reporting for duty. I'm not going anywhere. Ever. You're stuck with me."]] },
    { type: 'talk', title: 'Maya finds you', detail: 'She brought hot chocolate', near: 'any', who: 'Maya', look: MAYA_LOOK, text: ['maya', "I'm not going to ask if you're okay. I'm just going to show up. Look for the girl with two hot chocolates."],
      lines: [["Hey. I brought two hot chocolates and zero questions."], "Thanks. I don't really know what to say.", ["You don't have to say anything. When my grandma died, everyone kept talking at me. I just wanted someone to sit with me."], ["So I'll sit."], 'Maya? Thank you. For real.', ["Anytime. I mean that. Any time at all."]] },
    { type: 'talk', title: "Aunt Rose's kitchen", detail: 'She is waiting by your building', near: 'home', who: 'Aunt Rose', look: MAY_LOOK, text: ['may', "I'm making your mother's lasagna. I will probably ruin it. Come keep me company?"],
      lines: [["Your mother called me every Sunday. Do you know what she talked about? You. Always you."], ["She said you were becoming a remarkable young man. She said it like she knew a secret."], 'She did know. She told me at the end. She knew the whole time.', ["Then she knew exactly who you are. And she was proud of all of it."], ["Grief is just love with nowhere to go, sweetheart. So let's give it somewhere to go."], "The city. Helping people. That's what she'd want.", ["Then go. Be careful. And come home for dinner. Every night. That's the deal."]] },
    { type: 'rescue', title: 'For Mom', detail: 'A fire in the Village. People are trapped up high', n: 4, time: 150, text: ['ned', "Fire in the Village. People trapped on the roofs around it. ...You ready? Do it for her."] }
  ] }
});
GATES.collector = ['family', 'mole', 'vault'];
GATES.photo = ['firstweek', 'momdays', 'hood'];
GATES.fair = ['quiet', 'momnight', 'press'];
GATES.final = ['grief', 'storm', 'allies'];
function missionAlone(m) {
  const B = story.npc.f.g.position.clone(), seat = new V3(B.x, B.y + R + 0.2, B.z + 0.15), fwd = new V3(0, 0, -1);
  P.web = null; P.wall = null; P.pos.copy(seat); P.vel.set(0, 0, 0); P.face.copy(fwd); P.onGround = true; P.sit = true;
  const shots = m.lines.map((ln, i) => {
    const hero = typeof ln === 'string', who = hero ? 'You' : ln[0], text = hero ? ln : ln[1];
    let cam;
    if (i === 0) cam = k => [new V3(seat.x + 9 - k * 3, seat.y + 7 - k * 4, seat.z - 16 + k * 6), seat.clone().setY(seat.y + 0.4)];
    else if (i === m.lines.length - 1) cam = k => [new V3(seat.x - 3 - k * 6, seat.y + 2 + k * 14, seat.z - 5 - k * 12), seat.clone()];
    else { const a = ((i % 3) - 1) * 0.55; cam = k => { const b = a + k * 0.12, r = 3.6 - k * 0.5; return [new V3(seat.x + Math.sin(b) * r, seat.y + 0.9, seat.z - Math.cos(b) * r), seat.clone().setY(seat.y + 0.6)]; }; }
    return { dur: 3, cap: [who, text], cam };
  });
  startShots(shots, () => { P.sit = false; missionNext(); });
}
const gateNext = step => [].concat(GATES[step] || []).find(c => !mq.done[c] && CHAINS[c]);
const NEXT_LINE = { meet: 'New quest: The new student', photo: 'New quest: Front page photo', fair: 'CHAPTER 2: LIVE WIRE', livewire: 'New quest: Stop Live Wire', chase: "New quest: Catch the Collector's van!", collector: 'New quest: Stop the Collector at Crown Tower', final: 'New quest: Final battle' };
let mq = { chain: null, i: 0, next: null, done: {} };
try { Object.assign(mq, JSON.parse(localStorage.getItem('thwip-mq') || '{}')); } catch (e) {}
const saveMq = () => { try { localStorage.setItem('thwip-mq', JSON.stringify(mq)); } catch (e) {} };
const storySetRaw = storySet;
storySet = function (step) {
  const ch = gateNext(step);
  if (ch) { mq.chain = ch; mq.i = 0; mq.next = step; saveMq(); startBreak('@mission'); return; }
  storySetRaw(step);
};
const curMission = () => mq.chain && CHAINS[mq.chain] ? CHAINS[mq.chain].missions[mq.i] : null;
function roofOpen(p) {
  for (const b of nearby(p.x - 2, p.x + 2, p.z - 2, p.z + 2)) if (b.h > p.y - 1 && b.y0 < p.y + 3 && p.x > b.minX - 1.5 && p.x < b.maxX + 1.5 && p.z > b.minZ - 1.5 && p.z < b.maxZ + 1.5) return false;
  return true;
}
function missionRoofs(n, from) {
  const roofs = buildings.filter(b => !b.apt && b.y0 < 1 && b.h > 18 && b.h < 90 && b.maxX - b.minX >= 10 && b.maxZ - b.minZ >= 10), pts = [];
  for (let tries = 0; pts.length < n && tries < 600; tries++) {
    const b = pickOf(roofs); if (!b) break;
    const p = new V3((b.minX + b.maxX) / 2, b.h + 1.6, (b.minZ + b.maxZ) / 2);
    if (Math.hypot(p.x - from.x, p.z - from.z) < 320 && pts.every(q => q.distanceTo(p) > 70) && Math.hypot(p.x - APT.spawn.x, p.z - APT.spawn.z) > 40 && roofOpen(p)) pts.push(p);
  }
  return pts;
}
function missionBeacon(p, color, kind, props) {
  const g = new THREE.Group();
  if (kind === 'person') { const f = makeFigure({ body: pickOf([0xd94f4f, 0x4f7fd9, 0xe0b84a, 0x4fae6a]), legs: 0x333333, head: pickOf([0xf1c9a5, 0xc89a7a, 0x8d5e3c]), boots: 0x111111 }); f.g.position.y = -0.4; f.L.armR.rotation.x = Math.PI - 0.3; g.add(f.g); g.fig = f; }
  else { const core = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), imat(color, true)); g.add(core); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false })); beam.position.y = 30; g.add(beam);
  g.position.copy(p); scene.add(g); (props || story.props).push(g); return g;
}
function chapterCard(name, sub) {
  const c = $('chapCard'); if (!c || !c.classList) return;
  $('chapName').textContent = name; $('chapSub').textContent = sub || '';
  c.classList.add('on'); sfx('scanner'); setTimeout(() => c.classList.remove('on'), 3400);
}
/* ---------- Delivery places: a real door, a sign, and a person waiting for you ---------- */
const DEST_SPOTS = { hospital: [150, -90], printer: [-170, 120] }, destMemo = {};
const lookOf = l => l === 'mom' ? MOM_LOOK : l === 'maya' ? MAYA_LOOK : l;
const DEST_SIGNS = { hospital: ['CITY HOSPITAL', '#f4f6fa', '#c8102e'] };
const okDoor = d => SHOPS[d.k][3] !== 'school' && SHOPS[d.k][3] !== 'lab' && d.b !== CROWN;
function deliverFrom(m, anchor) {
  if (m.from === 'home') return { p: APT.doorOut.clone().setY(0) };
  if (m.from && LAIRS[m.from]) return { p: LAIRS[m.from].S.clone() };
  const list = DOORS.filter(d => okDoor(d) && (m.from ? SHOPS[d.k][0] === m.from : SHOPS[d.k][3] === 'store'));
  let best = null, bd = Infinity; for (const d of list) { const dd = Math.hypot(d.x - anchor.x, d.z - anchor.z); if (dd < bd) { bd = dd; best = d; } }
  best = best || DOORS[0]; return { p: new V3(best.x, 0, best.z), door: best };
}
function destDoor(dest, from) {
  if (!dest) return null;
  if (dest.door === 'school') return SCHOOL_DOOR;
  if (dest.key && destMemo[dest.key]) return destMemo[dest.key];
  let list = DOORS.filter(okDoor), aim;
  if (dest.door && dest.door !== 'any') list = list.filter(d => SHOPS[d.k][0] === dest.door);
  if (dest.key) { const base = dest.key === 'printer' && LAIRS.printshop ? LAIRS.printshop.S : APT.doorOut, o = DEST_SPOTS[dest.key] || [120, 120]; aim = new V3(base.x + o[0], 0, base.z + o[1]); }
  else { const far = list.filter(d => { const k = Math.hypot(d.x - from.x, d.z - from.z); return k > 140 && k < 320; }); if (far.length) return pickOf(far); aim = from; }
  let best = null, bd = Infinity; for (const d of list) { const k = Math.hypot(d.x - aim.x, d.z - aim.z); if (k < bd) { bd = k; best = d; } }
  if (dest.key && best) destMemo[dest.key] = best;
  return best;
}
function placeSign(door, [text, bg, fg]) {
  const tex = canvasTex(512, 128, g => { g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, 492, 108); g.fillStyle = fg; g.font = 'bold 72px Bangers, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68); });
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.85), new THREE.MeshBasicMaterial({ map: tex }));
  sg.position.set(door.x - door.nx * 1.9, 4.45, door.z - door.nz * 1.9); sg.rotation.y = Math.atan2(door.nx, door.nz); scene.add(sg); story.props.push(sg);
  return sg;
}
function placeAtDoor(door, look, out, at) {
  const f = makeFigure(lookOf(look)), p = door ? new V3(door.x + door.nx * out, R, door.z + door.nz * out) : new V3(at.x + 1.5, R, at.z + 1.5);
  f.g.position.copy(freeSpot(p)); f.g.rotation.y = door ? Math.atan2(door.nx, door.nz) : 0; scene.add(f.g); story.props.push(f.g);
  return f;
}
function destDress(door, dest) {
  const sign = dest.sign || DEST_SIGNS[dest.key], ry = Math.atan2(door.nx, door.nz), wall = new V3(door.x - door.nx * 2.2, 0, door.z - door.nz * 2.2);
  if (sign) placeSign(door, sign);
  if (dest.key === 'hospital') {
    const cross = new THREE.Group(), red = new THREE.MeshBasicMaterial({ color: 0xd61a2a });
    for (const [w, h] of [[0.7, 2.2], [2.2, 0.7]]) cross.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.2), red));
    cross.position.set(wall.x + door.nx * 0.3, 7.6, wall.z + door.nz * 0.3); cross.rotation.y = ry; scene.add(cross); story.props.push(cross);
    const amb = new THREE.Group(), white = imat(0xf2f2f2);
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 4.6), white); box.position.y = 1.4; amb.add(box);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.35, 4.64), red); stripe.position.y = 1.3; amb.add(stripe);
    const lt = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: 0xff3344 })); lt.position.set(0, 2.6, 1.6); amb.add(lt);
    const side = new V3(-door.nz, 0, door.nx);
    amb.position.set(door.x + door.nx * 3.6 + side.x * 6, 0, door.z + door.nz * 3.6 + side.z * 6); amb.rotation.y = Math.atan2(side.x, side.z); scene.add(amb); story.props.push(amb);
  }
  if (dest.prop === 'printer') {
    const pr = new THREE.Group(), steel = imat(0x4a4f5a), dark = imat(0x1c1e24), paper = imat(0xf6f2e6);
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 1.6), steel); body.position.y = 0.8; pr.add(body);
    for (const y of [1.75, 2.15]) { const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.0, 12), dark); roll.rotation.z = Math.PI / 2; roll.position.set(0, y, 0); pr.add(roll); }
    const big = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.6, 14), paper); big.rotation.z = Math.PI / 2; big.position.set(0, 0.6, -1.4); pr.add(big);
    for (let i = 0; i < 6; i++) { const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.8), paper); sheet.position.set(1.0 + (i % 2) * 0.05, 0.05 + i * 0.05, 1.3); pr.add(sheet); }
    pr.position.set(door.x + door.nx * 0.6 + door.nz * 3.2, 0, door.z + door.nz * 0.6 - door.nx * 3.2); pr.rotation.y = ry; scene.add(pr); story.props.push(pr);
  }
  return dest.who ? placeAtDoor(door, dest.look, 1.0) : null;
}
function missionEnter() {
  const m = curMission();
  if (m && mq.i === 0 && mq.card !== mq.chain) { mq.card = mq.chain; saveMq(); const ch = CHAINS[mq.chain]; chapterCard(ch.name.replace('Chapter: ', ''), `${ch.missions.length} missions`); } if (!m) { if (mq.next) { const n = mq.next; mq.chain = null; saveMq(); storySetRaw(n); } return; }
  const anchor = m.near === 'home' ? APT.doorOut : SCHOOL_DOOR ? new V3(SCHOOL_DOOR.x, 0, SCHOOL_DOOR.z) : new V3(0, 0, 0);
  story.mission = { m, t: 0, started: false };
  if (m.type === 'fight') { const Lr = m.lair && LAIRS[m.lair]; spawnSite(Lr ? Lr.S.clone() : pickSite(anchor, 90, 300), m.n, m.suit, m.lines, missionNext); }
  else if (m.type === 'talk' && m.alone) {
    const g = new THREE.Group(), wood = imat(0x8a5a32), iron = imat(0x2a2a2a);
    for (const [w, h, d, x, y, z] of [[2.6, 0.12, 0.7, 0, 0.55, 0], [2.6, 0.6, 0.1, 0, 0.95, 0.33], [0.1, 0.55, 0.6, -1.2, 0.27, 0], [0.1, 0.55, 0.6, 1.2, 0.27, 0]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), x === 0 ? wood : iron); b.position.set(x, y, z); g.add(b); }
    const at = m.near === 'park' ? PARK.clone().add(new V3(6, 0, 4)) : APT.doorOut.clone();
    g.position.set(at.x, surfaceY(at.x, 20, at.z), at.z); scene.add(g); story.props.push(g);
    story.npc = { f: { g }, name: 'the bench', prompt: 'Press X to sit on the bench', talk: () => missionAlone(m) };
  } else if (m.type === 'talk') {
    const S = pickSite(anchor, 60, 220), f = makeFigure(m.look);
    f.g.position.copy(freeSpot(new V3(S.x + 4.6, R, S.z + 4.6))); f.g.rotation.y = Math.PI * 0.75; scene.add(f.g); story.props.push(f.g);
    if (m.at) { const d = destDoor({ key: m.at }); if (d) { destDress(d, { key: m.at }); f.g.position.copy(freeSpot(new V3(d.x + d.nx * 2.6, R, d.z + d.nz * 2.6))); f.g.rotation.y = Math.atan2(d.nx, d.nz); } }
    if (m.look === DIAZ) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.22, 12), imat(0x14203a)); cap.position.y = 1.36; f.g.add(cap); }
    story.npc = { f, name: m.who, talk: () => missionTalk(m, 0) };
  } else if (m.type === 'collect' || m.type === 'rescue') {
    story.mission.items = missionRoofs(m.n, anchor).map(p => ({ p, g: missionBeacon(p, m.type === 'rescue' ? 0x2ad1ff : m.color, m.type === 'rescue' ? 'person' : 'item'), got: false }));
    if (m.time) story.mission.left = m.time;
  } else if (m.type === 'deliver') {
    const M = story.mission, src = deliverFrom(m, anchor), door = destDoor(m.dest, src.p);
    M.from = src.p; M.left = m.time; M.carrying = false;
    if (src.door && m.fromSign) placeSign(src.door, [m.fromSign, '#f4f6fa', '#2f7d4f']);
    if (m.src) M.srcNpc = placeAtDoor(src.door, m.src.look, src.door ? 2.6 : 0, src.p);
    if (door) { M.to = new V3(door.x + door.nx * 1.4, 0, door.z + door.nz * 1.4); M.npc = destDress(door, m.dest); }
    else { const to = pickSite(src.p, 160, 320); M.to = new V3(to.x + 4.6, 0, to.z + 4.6); }
    M.g1 = missionBeacon(new V3(M.from.x, 1.2, M.from.z), 0xffd34d, 'item');
  } else if (m.type === 'listen') {
    const Lr = m.lair && LAIRS[m.lair], S = Lr ? Lr.S.clone() : pickSite(anchor, 100, 260); startListen(S, m.lines, missionNext);
  } else if (m.type === 'tail') {
    startTail(); spy.onDone = () => missionNext();
  }
  if (m.text && !story.mission.texted) { story.mission.texted = true; setTimeout(() => { if (curMission() === m) textFrom(m.text[0], m.text[1]); }, 1500); }
}
// talk missions play as a cutscene: a wide two-shot, then over-the-shoulder close-ups for each line
function missionTalk(m) {
  if (!story.npc) return;
  const f = story.npc.f, A = f.g.position.clone(), d = A.clone().sub(P.pos).setY(0);
  if (d.length() < 2.6 || d.length() > 4) { const back = d.lengthSq() > 0.01 ? d.clone().normalize() : new V3(0, 0, -1); P.pos.set(A.x - back.x * 3.2, P.pos.y, A.z - back.z * 3.2); }
  const H = P.pos.clone(), dir = A.clone().sub(H).setY(0).normalize(), side = new V3(-dir.z, 0, dir.x), mid = A.clone().add(H).multiplyScalar(0.5);
  P.vel.set(0, 0, 0); P.face.copy(dir); f.g.rotation.y = Math.atan2(-dir.x, -dir.z);
  const gest = (on, k) => { f.L.armR.rotation.x = on ? -0.6 + Math.sin(k * 40) * 0.35 : f.L.armR.rotation.x * 0.9; f.L.armL.rotation.x = on ? -0.3 + Math.cos(k * 31) * 0.2 : f.L.armL.rotation.x * 0.9; };
  const shots = m.lines.map((ln, i) => {
    const hero = typeof ln === 'string', who = hero ? 'You' : ln.length > 1 ? ln[0] : m.who, text = hero ? ln : ln[ln.length - 1];
    const subj = hero ? H : A, other = hero ? A : H, toSubj = hero ? dir.clone().negate() : dir, sgn = hero ? -1 : 1;
    let cam;
    if (i === 0) cam = k => [mid.clone().addScaledVector(side, 7.5 - k * 1.5).setY(mid.y + 1.6 - k * 0.3), mid.clone().setY(mid.y + 0.8)];
    else if (i === m.lines.length - 1 && !hero) cam = k => [subj.clone().addScaledVector(toSubj, -(2.6 - k * 0.9)).addScaledVector(side, 0.6 * sgn).setY(subj.y + 1.05), subj.clone().setY(subj.y + 0.95)];
    else cam = k => [other.clone().addScaledVector(toSubj, -(2 - k * 0.35)).addScaledVector(side, 1.1 * sgn).setY(other.y + 1.35), subj.clone().setY(subj.y + 0.9)];
    return { dur: 2.4, cap: [who, text], cam, tick: k => gest(!hero, k) };
  });
  startShots(shots, () => { gest(false, 0); missionNext(); });
}
function missionFail(why) {
  banner(why); sfx('miss'); textFrom('ned', "Too slow, dude. It's okay, try again. Marked it on your map.");
  storyClear(); missionEnter();
}
function missionNext() {
  const m = curMission(); if (!m) return;
  if (spy) spyClear();
  score += 400; P.cash += 25; sfx('win');
  mq.i++; saveMq();
  const chain = CHAINS[mq.chain];
  if (mq.i >= chain.missions.length) {
    mq.done[mq.chain] = true; const next = mq.next; mq.chain = null; saveMq();
    banner(`${chain.name.replace('Chapter: ', '')}: complete! +400`);
    const more = gateNext(next);
    if (more) { mq.chain = more; mq.i = 0; saveMq(); setTimeout(() => startBreak('@mission'), 2200); }
    else setTimeout(() => startBreak(next), 2200);
  } else {
    // missions inside a chapter flow straight into each other; side-quest breaks only come between chapters
    banner(`Mission complete! +400 · Up next: ${chain.missions[mq.i].title}`);
    story.mission = null; story.npc = null; mqFlow = 2.6;
  }
}
function missionUpdate(dt) {
  const M = story.mission; if (!M) return; const m = M.m;
  if ((m.type === 'collect' || m.type === 'rescue') && M.items) {
    if (M.left !== undefined) { M.left -= dt; if (M.left <= 0) { missionFail('Out of time!'); return; } }
    for (const it of M.items) {
      if (it.got) continue;
      it.g.rotation.y += dt * (m.type === 'rescue' ? 0.5 : 2);
      if (it.g.fig) it.g.fig.L.armR.rotation.x = Math.PI - 0.3 + Math.sin(time * 6) * 0.4;
      if (it.p.distanceTo(P.pos) < 4.5) {
        it.got = true; scene.remove(it.g); burst(it.p, 20, 6, m.type === 'rescue' ? 0x2ad1ff : m.color); sfx('trick');
        const n = M.items.filter(x => x.got).length;
        pop(m.type === 'rescue' ? `Saved! ${n}/${M.items.length}` : `Got the ${m.item}! ${n}/${M.items.length}`);
        if (n >= M.items.length) { missionNext(); return; }
      }
    }
  } else if (m.type === 'deliver') {
    M.left -= dt; if (M.left <= 0) { missionFail('Too late!'); return; }
    if (!M.carrying && Math.hypot(P.pos.x - M.from.x, P.pos.z - M.from.z) < 4 && P.pos.y < 6) { M.carrying = true; scene.remove(M.g1); M.g2 = missionBeacon(new V3(M.to.x, 1.2, M.to.z), 0x39ff88, 'item'); sfx('trick'); banner(m.src ? `${m.src.who}: ${m.src.line}` : m.dest && m.dest.who ? `Got it! Now run it to ${m.dest.who}, fast!` : 'Got it! Now run it over, fast!'); }
    if (M.npc) M.npc.L.armR.rotation.x = M.carrying ? Math.PI - 0.3 + Math.sin(time * 6) * 0.4 : 0;
    if (M.carrying && Math.hypot(P.pos.x - M.to.x, P.pos.z - M.to.z) < 5 && P.pos.y < 8) {
      sfx('win'); banner('Delivered just in time!');
      const d = m.dest; if (d && d.line) { if (M.npc) M.npc.L.armR.rotation.x = -0.6; P.vel.set(0, 0, 0); say(d.who, d.line, [{ label: d.reply || 'Anytime!', fn: () => {} }]); }
      missionNext();
    }
  }
}
function missionQuest(list) {
  const M = story.mission, m = M && M.m; if (!m) return;
  const tm = M.left !== undefined ? ` · ${fmtT(M.left)} left` : '', chain = CHAINS[mq.chain], tag = `${mq.i + 1}/${chain.missions.length}`;
  let pos = null, detail = m.detail;
  if (m.type === 'fight' && story.S) { pos = story.S; detail = (story.c ? `${story.c.thugs.filter(t => !t.down).length} left · ${m.detail}` : m.detail) + (m.lair ? ` · ${LAIRS[m.lair].name}` : ''); }
  else if (m.type === 'listen' && m.lair && spy) { pos = spy.S; detail = `${m.detail} · ${LAIRS[m.lair].name}`; }
  else if (m.type === 'talk' && story.npc) pos = story.npc.f.g.position;
  else if ((m.type === 'collect' || m.type === 'rescue') && M.items) { const left = M.items.filter(x => !x.got); let best = left[0]; for (const x of left) if (x.p.distanceTo(P.pos) < best.p.distanceTo(P.pos)) best = x; pos = best && best.p; detail = `${M.items.length - left.length}/${M.items.length} · ${m.detail}${tm}`; }
  else if (m.type === 'deliver') { const d = m.dest, place = d && (d.sign || DEST_SIGNS[d.key]), whereTo = d ? `${d.who}${place ? ' at ' + place[0].toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : d.door === 'school' ? ' at the school' : d.door && d.door !== 'any' ? ' at the ' + d.door.toLowerCase() + ' shop' : ''}` : 'the green marker';
    pos = M.carrying ? M.to : M.from; detail = (M.carrying ? `Run it to ${whereTo}` : m.src ? `Grab it from ${m.src.who} at the yellow marker` : m.from === 'home' ? 'Grab it at home (front door of your building)' : 'Grab it at the yellow marker') + tm; }
  else if ((m.type === 'listen' || m.type === 'tail') && spy) pos = spy.S;
  if (pos) list.push({ id: 'story', title: `${m.title} (${tag})`, detail, pos, lift: 3 });
}
/* ---------- Pacing: after a main chapter, the next lead comes in only after some side quests (or a few minutes) ---------- */
const BREAK_NEED = 2, BREAK_TIME = 180;
let mqFlow = 0, breakDue = 0;
function startBreak(pending) {
  const banked = Math.min(BREAK_NEED, mq.bank || 0); mq.bank = 0;
  mq.pace = { pending, got: banked, t: 0 }; saveMq(); storySetRaw('break');
  if (banked >= BREAK_NEED) { setTimeout(() => { pop(`You already did ${banked} side quests!`); endBreak(); }, 3500); return; }
  if (banked) setTimeout(() => pop(`${banked} side quest${banked === 1 ? '' : 's'} already done count!`), 3800);
  sideEnsure(true);
  setTimeout(() => textFrom('ned', pickOf(["Nice work. Take a breather, help around the city. I'll text you when the next lead comes in.", "Okay, nothing new on the big case yet. Go do some side stuff, I'm digging.", "I'm still working on the next lead. Stop some crimes, do your homework, help people. I'll ping you."])), 2600);
  setTimeout(() => banner(`Free time! ${BREAK_NEED} side quests unlock the next main quest`), 2400);
  setTimeout(() => pop('Side quests: crimes, side jobs, class, homework, friends, gadgets...'), 5200);
}
function endBreak() {
  const p = mq.pace && mq.pace.pending; if (!p) return;
  mq.pace = null; mq.bank = 0; saveMq(); sfx('scanner'); tracked = 'auto';
  textFrom('ned', pickOf(['NEW LEAD! Check your map, the next main quest is up.', "Dude, I found something. Main quest is on your map!", 'Break is over, hero. New mission!']));
  banner('★ New main quest!');
  if (p === '@mission') storySetRaw('mission'); else storySetRaw(p);
}
function sideDone(what) {
  if (storyStep !== 'break' || !mq.pace) { if (originStep === 'done') { mq.bank = Math.min(BREAK_NEED, (mq.bank || 0) + 1); saveMq(); }
    // before the Baron story there is no break yet: any side quests (not just crimes) bring in Danny's lead
    if (originStep === 'done' && preStep === 'done' && baronStep === 'none' && mq.bank >= BREAK_NEED) setTimeout(() => { if (baronStep === 'none' && state === 'play') baronTip(); }, 2500);
    return;
  }
  mq.pace.got++; saveMq();
  if (mq.pace.got >= BREAK_NEED) setTimeout(endBreak, 1500);
  else { pop(`Side quest done (${mq.pace.got}/${BREAK_NEED}) · one more to go!`); if (!sj) sjCd = Math.min(sjCd, 3); setTimeout(() => { if (storyStep === 'break') banner(`Side quest ${mq.pace ? mq.pace.got + 1 : 2}/${BREAK_NEED}: check your map`); }, 4500); }
}
function updateBreak(dt) {
  // a saved break that lost track of what comes next: work it out from the chapter
  if (storyStep === 'break' && !(mq.pace && mq.pace.pending) && (mq.chain || mq.next)) { mq.pace = { pending: mq.chain ? '@mission' : mq.next, got: BREAK_NEED, t: 0 }; saveMq(); }
  if (storyStep === 'break' && mq.pace && !cut) {
    mq.pace.t += dt;
    // enough side quests: normally a timer ends the break, but that timer is lost if the page is reloaded
    if (mq.pace.got >= BREAK_NEED) breakDue += dt; else breakDue = 0;
    if (mq.pace.t >= BREAK_TIME || breakDue >= 4) { breakDue = 0; endBreak(); }
  }
  // the next mission in the same chapter starts on its own, once any cutscene is over
  if (mqFlow > 0 && !cut && !dlg.open) { mqFlow -= dt; if (mqFlow <= 0) { if (storyStep === 'mission' && mq.chain && CHAINS[mq.chain].missions[mq.i]) { storyClear(); tracked = 'auto'; missionEnter(); } } }
}
function breakQuest(list) {
  if (storyStep !== 'break' || !mq.pace) return;
  const left = Math.max(0, BREAK_TIME - mq.pace.t);
  list.push({ id: 'break', side: true, title: `Free time: side quests ${mq.pace.got}/${BREAK_NEED}`, detail: `${sj ? 'Try: ' + sj.J.title + ' · ' : 'New side job coming in... · '}${BREAK_NEED - mq.pace.got} more to go, or wait ${fmtT(left)}`, pos: sj && sj.pos ? sj.pos : APT.doorOut, lift: 3 });
}
/* ---------- Side jobs: always one small request from someone in the city ---------- */
const SIDE_JOBS = [
  { kind: 'collect', title: 'Lost balloons', who: 'ned', text: 'A little kid let go of 4 balloons and they got stuck on rooftops. She is crying. Help!', n: 4, color: 0xff6ad5, item: 'balloon', pay: 15 },
  { kind: 'rescue', title: 'Window washers', who: 'ned', text: 'Window-washer platforms snapped! Three workers are stuck on rooftops. 2 minutes!', n: 3, time: 120, pay: 30 },
  { kind: 'deliver', title: 'Pizza rush', who: 'ned', text: "Pizza guy sprained his ankle and has an order going cold. Deliver it for him? He'll split the tip.", time: 100, door: 'restaurant', pay: 20 },
  { kind: 'collect', title: 'Daily Web photo hunt', who: 'maya', text: 'The paper needs skyline photos from 3 rooftops for tomorrow. Can the spider snap them? 📸', n: 3, color: 0x5fd3ff, item: 'photo spot', pay: 25 },
  { kind: 'deliver', title: 'Forgotten lunch', who: 'may', text: 'Sweetheart, Mr. Patel at the corner store forgot his lunch at the bakery. Could you run it over? He gets grumpy when hungry.', time: 120, door: 'restaurant', pay: 10, needMay: true },
  { kind: 'rescue', title: 'Stuck pigeons... and a guy', who: 'ned', text: 'Someone climbed a roof to save a pigeon and now HE is stuck. Then two more people tried. Three to save!', n: 3, time: 130, pay: 20 },
  { kind: 'collect', title: 'Lost packages', who: 'ned', text: 'A delivery drone glitched and dropped 4 packages on rooftops. Return them to the warehouse... I mean, just grab them.', n: 4, color: 0xc9a26a, item: 'package', pay: 20 }
];
let sj = null, sjCd = 40;
function sideClear() { if (sj) for (const g of sj.props) scene.remove(g); sj = null; }
function sideEnsure(now) { if (!sj && originStep === 'done' && (now || sjCd <= 0)) sideStart(); }
function sideStart() {
  const pool = SIDE_JOBS.filter(j => !j.needMay || mayS.met || mayS.momGone), J = pickOf(pool), from = P.inside ? APT.doorOut : P.pos.clone();
  sj = { J, props: [], items: null, left: J.time, carrying: false };
  const beacon = (p, color, kind) => { const g = missionBeacon(p, color, kind, sj.props); return g; };
  if (J.kind === 'collect' || J.kind === 'rescue') sj.items = missionRoofs(J.n, from).map(p => ({ p, g: beacon(p, J.kind === 'rescue' ? 0x2ad1ff : J.color, J.kind === 'rescue' ? 'person' : 'item'), got: false }));
  else {
    const d0 = pickOf(DOORS.filter(d => SHOPS[d.k][3] === J.door && Math.hypot(d.x - from.x, d.z - from.z) < 260)) || DOORS[0], to = pickSite(new V3(d0.x, 0, d0.z), 140, 280);
    sj.from = new V3(d0.x, 0, d0.z); sj.to = new V3(to.x + 4.6, 0, to.z + 4.6); sj.g1 = beacon(new V3(d0.x, 1.2, d0.z), 0xffd34d, 'item');
  }
  sj.pos = sj.items ? sj.items[0].p : sj.from;
  textFrom(J.who === 'may' && CONTACTS.may ? 'may' : J.who === 'maya' && (mayaKnown && mayaKnown()) ? 'maya' : 'ned', J.text);
}
function sideFinish(ok) {
  const J = sj.J; sideClear(); sjCd = storyStep === 'break' ? 3 : ok ? 25 : 8;
  if (!ok) { banner(`${J.title}: out of time. Another job will come in.`); sfx('miss'); return; }
  P.cash += J.pay; score += 250; sfx('win'); banner(`Side job done: ${J.title}! +$${J.pay}`); sideDone(J.title);
}
function sideUpdate(dt) {
  if (!sj) { sjCd -= dt; sideEnsure(false); return; }
  const J = sj.J;
  if (sj.left !== undefined) { sj.left -= dt; if (sj.left <= 0) { sideFinish(false); return; } }
  if (sj.items) {
    for (const it of sj.items) {
      if (it.got) continue;
      it.g.rotation.y += dt * (J.kind === 'rescue' ? 0.5 : 2);
      if (it.g.fig) it.g.fig.L.armR.rotation.x = Math.PI - 0.3 + Math.sin(time * 6) * 0.4;
      if (it.p.distanceTo(P.pos) < 4.5) {
        it.got = true; scene.remove(it.g); burst(it.p, 18, 6, J.kind === 'rescue' ? 0x2ad1ff : J.color); sfx('trick');
        const n = sj.items.filter(x => x.got).length; pop(`${J.title}: ${n}/${sj.items.length}`);
        if (n >= sj.items.length) { sideFinish(true); return; }
      }
    }
    const left = sj.items.filter(x => !x.got); let best = left[0]; for (const x of left) if (x.p.distanceTo(P.pos) < best.p.distanceTo(P.pos)) best = x; if (best) sj.pos = best.p;
  } else {
    if (!sj.carrying && Math.hypot(P.pos.x - sj.from.x, P.pos.z - sj.from.z) < 4 && P.pos.y < 6) { sj.carrying = true; scene.remove(sj.g1); sj.g2 = missionBeacon(new V3(sj.to.x, 1.2, sj.to.z), 0x39ff88, 'item', sj.props); sj.pos = sj.to; sfx('trick'); banner('Picked it up! Now deliver it!'); }
    if (sj.carrying && Math.hypot(P.pos.x - sj.to.x, P.pos.z - sj.to.z) < 5 && P.pos.y < 8) { sideFinish(true); return; }
  }
}
function sideQuest(list) {
  if (!sj) return; const J = sj.J, tm = sj.left !== undefined ? ` · ${fmtT(sj.left)} left` : '';
  const detail = sj.items ? `${sj.items.filter(x => x.got).length}/${sj.items.length}${tm}` : (sj.carrying ? 'Deliver it to the green marker' : 'Pick it up at the yellow marker') + tm;
  list.push({ id: 'sidejob', side: true, title: `Side job: ${J.title}`, detail, pos: sj.pos, lift: 3 });
}
/* ---------- Villain hideouts: real places for the bad guys, not random rooftops ---------- */
const LAIRS = {};
const LAIR_INFO = {
  warehouse: ['Baron Imports Warehouse', "The Baron's warehouse on the east river. Crates, containers and a lot of muscle."],
  docks: ['Pier 9', 'The docks. Cranes, cargo containers and a ship nobody is supposed to know about.'],
  trainyard: ['West Side Rail Yard', 'An old rail yard. Boxcars, rusty tracks and nowhere to hide.'],
  substation: ['Eastside Power Station', 'The power station. Transformers hum and the air smells like lightning.'],
  junkyard: ["Al's Salvage", 'A junkyard full of crushed cars and scrap. Perfect for a chop shop.'],
  construction: ['Tower 2 Construction Site', 'A skyscraper skeleton. Steel beams, a tower crane and a long way down.'],
  museum: ['City Museum Loading Dock', 'The back of the museum, where the priceless stuff comes and goes.'],
  printshop: ['The Daily Web Press', "Maya's newspaper. Paper rolls, delivery vans and a giant printing press."],
  garage: ['The Old Roxy Theater', 'A boarded-up movie palace that a gang turned into a hideout.']
};
function lairSolid(x0, z0, w, d, y0, y1) {
  const b = { minX: x0, maxX: x0 + w, minZ: z0, maxZ: z0 + d, h: y1, y0, apt: true, lair: true };
  buildings.push(b);
  const c = v => clamp(cellIdx(v), 0, N - 1);
  for (let i = c(x0); i <= c(x0 + w); i++) for (let j = c(z0); j <= c(z0 + d); j++) cells[i * N + j].push(b);
  return b;
}
function lairSign(text, w, h, x, y, z, ry, bg, fg) {
  const tex = canvasTex(512, Math.round(512 * h / w), g => {
    const H = Math.round(512 * h / w); g.fillStyle = bg; g.fillRect(0, 0, 512, H); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, H - 16);
    g.fillStyle = fg; g.font = `bold ${Math.round(H * 0.5)}px "Barlow Condensed", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, H / 2 + 2, 470);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(x, y, z); m.rotation.y = ry || 0; scene.add(m); return m;
}
function buildLairs() {
  for (const id in LAIR_BLOCKS) {
    const [bx, bz] = LAIR_BLOCKS[id], x0 = -HALF + bx * PITCH + STREET / 2, z0 = -HALF + bz * PITCH + STREET / 2, cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2;
    const geos = {};
    const put = (col, g) => (geos[col] = geos[col] || []).push(g);
    // box: width, height, depth, local u (x), base y, local v (z)
    const box = (w, h, d, u, y, v, col, solid = true, ry = 0) => {
      const g = boxGeo(w, h, d, 0, 0); if (ry) g.rotateY(ry); g.translate(cx + u, y, cz + v); put(col, g);
      if (solid) lairSolid(cx + u - w / 2, cz + v - d / 2, w, d, y, y + h);
    };
    const cyl = (r, h, u, y, v, col, solid = true, lie) => {
      const g = new THREE.CylinderGeometry(r, r, h, 12); if (lie) g.rotateZ(Math.PI / 2); put(col, nonIdx(g, cx + u, y + (lie ? r : h / 2), cz + v));
      if (solid) lie ? lairSolid(cx + u - h / 2, cz + v - r, h, 2 * r, y, y + 2 * r) : lairSolid(cx + u - r, cz + v - r, 2 * r, 2 * r, y, y + h);
    };
    const glow = (w, h, d, u, y, v, col) => box(w, h, d, u, y, v, 'b' + col, false);
    const sign = (text, w, h, u, y, v, ry, bg, fg) => lairSign(text, w, h, cx + u, y, cz + v, ry, bg, fg);
    const fence = (skip = '') => {
      const F = 0x8a9099, half = BLOCK / 2 - 0.3, gap = 4;
      for (const s of [-1, 1]) {
        if (!skip.includes(s < 0 ? 'n' : 's')) { box(half - gap, 2.6, 0.15, -(half + gap) / 2, 0, s * half, F); box(half - gap, 2.6, 0.15, (half + gap) / 2, 0, s * half, F); }
        if (!skip.includes(s < 0 ? 'w' : 'e')) { box(0.15, 2.6, half - gap, s * half, 0, -(half + gap) / 2, F); box(0.15, 2.6, half - gap, s * half, 0, (half + gap) / 2, F); }
      }
    };
    const pole = (u, v, h = 8) => { box(0.3, h, 0.3, u, 0, v, 0x2a2d34); glow(1.4, 0.5, 0.7, u, h, v, 0xfff2c0); };
    const crate = (u, v, n = 1, col = 0x8a6a3a) => { for (let k = 0; k < n; k++) box(1.5, 1.5, 1.5, u + (k % 2) * 0.1, k * 1.5, v, col); };
    const container = (u, y, v, col, rot) => rot ? box(6, 2.6, 2.6, u, y, v, col) : box(2.6, 2.6, 6, u, y, v, col);
    const ground = (col) => { const g = new THREE.PlaneGeometry(BLOCK, BLOCK); g.rotateX(-Math.PI / 2); put(col, nonIdx(g, cx, 0.08, cz)); };
    const L = LAIRS[id] = { id, cx, cz, name: LAIR_INFO[id][0], desc: LAIR_INFO[id][1], S: new V3(cx, 0, cz - 4),
      b: { minX: x0 + 1.5, maxX: x0 + BLOCK - 1.5, minZ: z0 + 1.5, maxZ: z0 + BLOCK - 1.5, h: 0, y0: 0 } };
    if (id === 'warehouse') {
      ground(0x3a3d44); fence();
      box(26, 11, 5, 0, 0, -11.5, 0x6a5a4a); box(26.6, 0.6, 5.6, 0, 11, -11.5, 0x4a3e34);
      box(9, 6.5, 0.2, 0, 0, -8.95, 0x2a2a30, false); sign('BARON IMPORTS', 12, 2, 0, 8.4, -8.88, 0, '#2a0a12', '#ffcc33');
      container(-11.8, 0, -1, 0x8a2b2b); container(-11.8, 2.6, -1, 0x2a5a8a); container(11.8, 0, 2, 0x2f6a3a); container(-11.8, 0, 7, 0xc98a2a);
      crate(10.5, -6.5, 2); crate(-9.5, 10.5, 3); crate(10.5, 10.5); crate(8.8, 11, 2, 0x6a4a2a);
      box(1.4, 1.2, 2.2, 11.5, 0, 7.5, 0xe0b020); box(0.2, 3, 0.2, 11, 0, 6.2, 0x222222); box(0.2, 3, 0.2, 12, 0, 6.2, 0x222222);
      for (const u of [-9, -8.2]) cyl(0.45, 1.3, u, 0, -7, 0x2a4a8a);
      pole(-13, -13); pole(13, 13); pole(13, -7);
    } else if (id === 'docks') {
      ground(0x44464c); fence('e');
      box(44, 0.4, 22, 14 + 22, 0, 0, 0x6b5a46); for (let k = -3; k <= 3; k++) cyl(0.35, 0.9, 14 + 42, 0.4, k * 3, 0x222222);
      for (const [u, v, h] of [[-11.8, -11, 3], [-8.8, -11, 2], [-5.8, -11, 1], [-11.8, 11, 2], [-8.8, 11, 1]]) for (let k = 0; k < h; k++) container(u, k * 2.6, v, [0x8a2b2b, 0x2a5a8a, 0x2f6a3a, 0xc98a2a, 0x6a2a8a][(k + Math.abs(u | 0)) % 5]);
      for (const [u, v] of [[18, -8], [30, -8], [18, 8], [30, 8]]) box(1, 20, 1, u, 0.4, v, 0xd9a21b);
      box(14, 1.4, 18, 24, 20.4, 0, 0xd9a21b); box(3, 2.4, 3, 24, 21.8, 0, 0x2a3a4a); box(0.2, 12, 0.2, 24, 8.4, 0, 0x222222, false);
      box(18, 7, 40, 14 + 52, 0, 0, 0x3a2626); box(19, 0.5, 41, 14 + 52, 7, 0, 0xb03030); box(9, 6, 9, 14 + 52, 7.5, 12, 0xf2f2f2); box(2.2, 6, 2.2, 14 + 52, 13.5, 12, 0x2a2a30);
      sign('PIER 9', 8, 2.2, -2, 5, 13.9, 0, '#1a2a3a', '#ffffff'); box(0.3, 5, 0.3, -6.3, 0, 13.9, 0x2a2d34); box(0.3, 5, 0.3, 2.3, 0, 13.9, 0x2a2d34);
      crate(-11, -4, 2); crate(-12, 4, 1); pole(12.5, -13); pole(12.5, 13);
    } else if (id === 'trainyard') {
      ground(0x4a4038); fence('w');
      for (const u of [-11.5, -6.5, 6.5, 11.5]) for (const s of [-0.75, 0.75]) box(0.2, 0.18, BLOCK, u + s, 0.08, 0, 0x5a5a60, false);
      box(3, 3.6, 11, -11.5, 0.3, -3, 0x7a3a22); box(3, 3.6, 11, 11.5, 0.3, 4, 0x2a4a7a); box(3, 3.6, 9, -11.5, 0.3, 9.5, 0x3a5a3a);
      cyl(1.5, 10, 11.5, 0.3, -9, 0x2a2a2a, true); box(0.8, 3, 0.8, 11.5, 0, -9, 0x2a2a2a, false);
      box(0.5, 8, 0.5, -14, 0, -12, 0x2a2d34); box(0.5, 8, 0.5, -9, 0, -12, 0x2a2d34); box(5.6, 0.6, 1.4, -11.5, 8, -12, 0x2a2d34);
      glow(0.5, 0.5, 0.3, -12.5, 8.6, -11.4, 0xff3030); glow(0.5, 0.5, 0.3, -10.5, 8.6, -11.4, 0x39ff88);
      sign('WEST SIDE RAIL YARD', 10, 1.6, 0, 3.5, 13.85, Math.PI, '#2a2a2a', '#f2c14e'); box(0.3, 3.6, 0.3, -5, 0, 13.85, 0x2a2d34); box(0.3, 3.6, 0.3, 5, 0, 13.85, 0x2a2d34);
      crate(9, 11, 2); pole(-13, 13); pole(13, -13);
    } else if (id === 'substation') {
      ground(0x3c4048); fence();
      for (const [u, v] of [[-11, -10], [-11, 0], [-11, 9], [11, -10], [11, 9]]) {
        box(3.2, 3.2, 2.6, u, 0, v, 0x7a8088); for (let k = -1; k <= 1; k++) box(0.15, 2.6, 3, u + (u < 0 ? 1.75 : -1.75), 0.2, v + k * 0.6, 0x5a6068, false);
        cyl(0.25, 1.6, u - 0.8, 3.2, v, 0xc9c2b0, false); cyl(0.25, 1.6, u + 0.8, 3.2, v, 0xc9c2b0, false); glow(0.7, 0.7, 0.7, u, 3.4, v, 0x5fd3ff);
      }
      for (const [u, v] of [[-12, -13], [12, -13]]) { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.3, 16, 0.3, u + a * 1.2, 0, v + b * 0.6, 0x9aa0a8); box(3, 0.4, 1.8, u, 16, v, 0x9aa0a8); box(5, 0.25, 0.25, u, 13, v, 0x9aa0a8, false); }
      box(24, 0.08, 0.08, 0, 15.5, -13, 0x111111, false); box(24, 0.08, 0.08, 0, 14.5, -13, 0x111111, false);
      sign('EASTSIDE POWER · DANGER HIGH VOLTAGE', 13, 1.6, 0, 2, 13.85, Math.PI, '#f2c14e', '#111111');
      pole(13, 13); pole(-13, 13);
    } else if (id === 'junkyard') {
      ground(0x4a4236); fence();
      for (const [u, v] of [[-11, -10], [11, -9], [-11, 9]]) { box(5, 2.4, 4.5, u, 0, v, 0x5a4a3a); for (let k = 0; k < 7; k++) box(rnd(0.8, 2.2), rnd(0.4, 1), rnd(0.8, 2), u + rnd(-2, 2), 2.2 + rnd(0, 1.2), v + rnd(-1.8, 1.8), pickOf([0x8a3a2a, 0x5a6a7a, 0x3a4a3a, 0x9a8a6a]), false, rnd(0, 3)); }
      for (let k = 0; k < 4; k++) box(4.2, 1.1, 2, 11.5, k * 1.1, 6 + (k % 2) * 0.3, [0xb03030, 0x3060b0, 0xd0c040, 0x30a060][k]);
      for (const [u, v] of [[8, 12], [9.4, 12], [8.7, 11]]) for (let k = 0; k < 3; k++) cyl(0.55, 0.35, u, k * 0.35, v, 0x161616, k === 0);
      box(1.2, 12, 1.2, -12, 0, 12, 0xd9a21b); box(3, 1, 3, -12, 12, 12, 0xd9a21b); box(10, 0.6, 0.6, -7.5, 11.2, 12, 0xd9a21b, false); cyl(1.2, 0.5, -3, 8, 12, 0x2a2a2a, false);
      sign("AL'S SALVAGE · WE BUY JUNK", 10, 1.8, 0, 3.6, 13.85, Math.PI, '#5a1a10', '#f2e6d0'); box(0.3, 3.6, 0.3, -5, 0, 13.85, 0x2a2d34); box(0.3, 3.6, 0.3, 5, 0, 13.85, 0x2a2d34);
      pole(13, -13);
    } else if (id === 'construction') {
      ground(0x6a5a46); fence();
      for (const u of [-12, -6, 0, 6, 12]) for (const v of [-13, -9]) box(0.5, 24, 0.5, u, 0, v, 0xb03a22);
      for (const y of [6, 12, 18, 24]) { box(25, 0.35, 5, 0, y, -11, y === 24 ? 0xb03a22 : 0x8a8a8a); box(25, 0.5, 0.4, 0, y - 0.5, -8.8, 0xb03a22, false); }
      box(1.4, 36, 1.4, 12, 0, 11, 0xe0b020); box(3, 2.4, 3, 12, 36, 11, 0x2a3a4a); box(30, 0.9, 1.2, -1, 38.4, 11, 0xe0b020, false); box(4, 2, 1.4, 15.5, 37, 11, 0x5a5a5a, false);
      box(0.15, 14, 0.15, -6, 24.4, 11, 0x222222, false); box(2.2, 1.2, 2.2, -6, 23, 11, 0x8a6a3a, false);
      cyl(1.2, 2.6, -11, 0, 8, 0xd0d0d0, true); box(2.6, 1, 4, -11, 0, 10.5, 0xe0b020);
      for (const u of [-6, -3, 3, 6]) box(2.4, 1, 0.4, u, 0, 9.5, 0xff7a1a);
      box(1.3, 2.4, 1.3, 11, 0, -6, 0x2a6ad1);
      sign('TOWER 2 · COMING SOON', 10, 2, 0, 4, 13.85, Math.PI, '#e0b020', '#1a1a1a'); box(0.3, 4, 0.3, -5, 0, 13.85, 0x2a2d34); box(0.3, 4, 0.3, 5, 0, 13.85, 0x2a2d34);
      pole(-13, 13);
    } else if (id === 'museum') {
      ground(0x8a8478);
      box(27, 14, 5, 0, 0, -11.5, 0xd8cfbf); box(28, 1, 6, 0, 14, -11.5, 0xc0b6a4);
      for (let u = -10; u <= 10; u += 4) cyl(0.6, 12, u, 0, -8.3, 0xe8e0d0);
      box(27, 0.5, 2.4, 0, 0, -7.8, 0xc0b6a4); sign('CITY MUSEUM', 10, 1.6, 0, 12.6, -8.82, 0, '#d8cfbf', '#3a2a1a');
      box(2, 1.2, 2, 11, 0, -4, 0x9a927e); box(0.8, 2.4, 0.8, 11, 1.2, -4, 0xffcc33, false); glow(0.9, 0.9, 0.9, 11, 3.6, -4, 0xffcc33);
      box(3, 2.8, 6.5, -11.5, 0, 3, 0x5a6068); glow(2.4, 0.4, 0.2, -11.5, 2, 6.3, 0xff3030);
      crate(10.5, 5, 2, 0x9a7a4a); crate(-10, -5, 1, 0x9a7a4a); crate(11, 10.5, 1, 0x9a7a4a);
      for (const s of [-1, 1]) box(9, 1, 1, s * 9, 0, 13.3, 0x2f5a2f);
      pole(13, 13);
    } else if (id === 'printshop') {
      ground(0x44464c); fence('s');
      box(27, 10, 5, 0, 0, -11.5, 0x3a4a5a); box(27.6, 0.6, 5.6, 0, 10, -11.5, 0x2a3440);
      box(20, 1.2, 2.6, 0, 0, -7.7, 0x6a6a6a); sign('THE DAILY WEB', 13, 2.4, 0, 7.6, -8.88, 0, '#f2f2f2', '#c0262f');
      for (const u of [-6, 0, 6]) box(4, 4.4, 0.2, u, 1.2, -8.92, 0x2a2a30, false);
      for (const [u, v] of [[-11.5, -2], [-11.5, 6]]) { box(3.2, 3.4, 7, u, 0, v, 0xf2f2f2); box(3.25, 0.6, 7.05, u, 1.6, v, 0x2a6ad1, false); }
      for (const [u, v] of [[10.5, -4], [12, -1.5], [10.5, 1]]) cyl(1, 1.6, u, 0, v, 0xf4f0e6, true, true);
      for (const [u, v] of [[9.5, 9], [11, 10.5], [12.5, 9]]) box(1.2, 0.8, 0.8, u, 0, v, 0xd8d0b8);
      pole(-13, 13); pole(13, 13);
    } else if (id === 'garage') {
      ground(0x3a3436); fence();
      box(27, 12, 5, 0, 0, -11.5, 0x5a2a2a); box(18, 2.4, 2.6, 0, 6.5, -7.6, 0x2a1a1a);
      glow(18.2, 0.25, 0.25, 0, 8.9, -6.3, 0xffd36b); glow(18.2, 0.25, 0.25, 0, 6.5, -6.3, 0xffd36b);
      sign('ROXY · CLOSED', 14, 1.8, 0, 7.7, -6.28, 0, '#1a0a0a', '#ffd36b');
      for (const u of [-9, 9]) { const tex = canvasTex(256, 128, g => { g.fillStyle = '#5a2a2a'; g.fillRect(0, 0, 256, 128); for (let k = 0; k < 3; k++) { g.fillStyle = pickOf(['#ff4d5e', '#39ff88', '#5fd3ff', '#ffcc33', '#c77dff']); g.font = `bold ${rnd(30, 48) | 0}px Impact, sans-serif`; g.fillText(pickOf(['NO SPIDERS', 'ROXY 4 LIFE', 'CREW', 'BOOM', 'KINGS', 'WEB = WEAK']), rnd(4, 60), 40 + k * 38); } }); const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(cx + u, 2.5, cz - 8.92); scene.add(m); }
      for (const [u, v] of [[-10, -3], [10.5, 5], [-11, 10]]) { cyl(0.5, 1.2, u, 0, v, 0x3a3a3a); box(0.6, 0.8, 0.6, u, 1.2, v, 'b' + 0xff7a1a, false); }
      box(3.4, 1, 1.4, 11, 0, -4, 0x6a2a8a); box(3.4, 1.2, 0.4, 11, 1, -4.7, 0x6a2a8a);
      box(4.4, 1.4, 2.2, -11, 0.5, 4, 0x3a5a7a); for (const s of [-1.5, 1.5]) box(0.6, 0.5, 0.6, -11 + s, 0, 4, 0x8a8a8a);
      pole(13, 13);
    }
    for (const col in geos) {
      const basic = String(col)[0] === 'b', m = new THREE.Mesh(merge(geos[col]), imat(basic ? +String(col).slice(1) : +col, basic));
      m.receiveShadow = !basic; m.castShadow = !basic; scene.add(m);
    }
  }
}
buildLairs();
// which missions happen at which hideout
const MISSION_LAIRS = {
  "Eavesdrop on the Baron's lieutenant": 'warehouse', 'Car thieves': 'junkyard', 'Raid the hideout': 'trainyard', "Overhear Live Wire's crew": 'substation',
  'Museum heist': 'museum', "Listen to the Collector's guards": 'docks', "Hit the Collector's armored convoy": 'trainyard', "The Baron's old crew": 'warehouse',
  "Live Wire's crew": 'substation', 'Smugglers at the pier': 'docks', 'Warehouse ambush': 'docks', 'Who sent the notes?': 'junkyard', 'Defend the printing press': 'printshop',
  'Copper thieves': 'construction', "Live Wire's message": 'substation', "Raid the forger's loft": 'garage', "Save Park's family": 'docks', 'Clear the path': 'construction'
};
for (const ch of Object.values(CHAINS)) for (const m of ch.missions) if (MISSION_LAIRS[m.title]) m.lair = MISSION_LAIRS[m.title];
/* ---------- Hanging out with Danny: a real keyboard, a couch, a TV, a kart game and videos ---------- */
const HANG = (() => {
  const r = APT.room, F = r.F, H = {};
  const tex = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); return { c, g: c.getContext && c.getContext('2d'), t }; };
  // Danny's keyboard and mouse (with real keys) and a screen that shows his code
  const kb = canvasTex(256, 96, g => {
    g.fillStyle = '#1e2026'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#41464f';
    for (let row = 0; row < 4; row++) for (let k = 0; k < 14; k++) g.fillRect(6 + k * 17.7, 6 + row * 17, 15, 14);
    g.fillRect(6 + 4 * 17.7, 6 + 4 * 17, 6 * 17.7 - 3, 13); for (const k of [0, 1, 2, 11, 12, 13]) g.fillRect(6 + k * 17.7, 6 + 4 * 17, 15, 13);
  });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1e2026 });
  const kbm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.46), [dark, dark, new THREE.MeshLambertMaterial({ map: kb }), dark, dark, dark]);
  kbm.position.set(r.dx - 0.1, F + 1.54, r.dz + 0.5); scene.add(kbm);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.26), dark); mouse.position.set(r.dx + 0.85, F + 1.54, r.dz + 0.5); scene.add(mouse);
  H.mon = tex(256, 150);
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.92), new THREE.MeshBasicMaterial({ map: H.mon.t })); mon.position.set(r.dx, F + 2.1, r.dz - 0.33); scene.add(mon);
  // a wall TV and a couch
  H.tvX = r.cx - 2.4; H.tvZ = r.rz0 + r.T + 0.12; H.tvY = F + 2.3;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 0.12), new THREE.MeshLambertMaterial({ color: 0x0c0c10 })); frame.position.set(H.tvX, H.tvY, H.tvZ); scene.add(frame);
  H.tv = tex(512, 288);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.02), new THREE.MeshBasicMaterial({ map: H.tv.t })); scr.position.set(H.tvX, H.tvY, H.tvZ + 0.07); scene.add(scr);
  const couch = new THREE.MeshLambertMaterial({ color: 0x3a5a7a }), cz = r.cz + 1.4;
  for (const [w, h, d, x, y, z] of [[3.4, 0.55, 1.2, H.tvX, F + 0.28, cz], [3.4, 1.1, 0.3, H.tvX, F + 0.85, cz + 0.6], [0.3, 0.8, 1.2, H.tvX - 1.75, F + 0.55, cz], [0.3, 0.8, 1.2, H.tvX + 1.75, F + 0.55, cz]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), couch); m.position.set(x, y, z); scene.add(m);
  }
  addSolid(H.tvX - 1.9, cz - 0.6, 3.8, 1.35, F, F + 0.55, null);
  H.seatMe = new V3(H.tvX + 0.8, F + 1.6, cz + 0.05); H.seatNed = new V3(H.tvX - 0.8, F + 1.6, cz + 0.05);
  H.drawOff = () => { const g = H.tv.g; if (!g) return; g.fillStyle = '#05060a'; g.fillRect(0, 0, 512, 288); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(40, 20, 140, 248); H.tv.t.needsUpdate = true; };
  H.drawOff();
  return H;
})();
let monT = 0, monLine = 0;
const CODE = ['function swing(hero) {', '  hero.web = shoot(anchor);', '  if (!fluid) panic();', '}', 'const suit = new Suit("v7");', 'suit.armor += 10; // lol', 'while (crime) {', '  scanner.ping(); ', '}', '// TODO: sleep', 'drone.fly({ cam: true });', 'git commit -m "it works??"', 'npm run save-the-city', 'if (danny.hungry) order(pizza);'];
function updateMonitor(dt) {
  const M = HANG.mon; if (!M.g || nedAt !== 'home') return;
  monT -= dt; if (monT > 0) return; monT = 0.25;
  const g = M.g; g.fillStyle = '#0c1020'; g.fillRect(0, 0, 256, 150); g.font = '11px monospace';
  if (!cut || cut.kind !== 'hang') monLine++;
  for (let k = 0; k < 11; k++) { const ln = CODE[(monLine + k) % CODE.length]; g.fillStyle = k === 10 ? '#39ff88' : ['#7ad0ff', '#c9a6ff', '#ffd36b', '#cfd6e6'][(monLine + k) % 4]; g.fillText((k === 10 ? '> ' : '  ') + ln.slice(0, k === 10 ? (time * 8 % 20) | 0 : 40), 6, 14 + k * 12.5); }
  M.t.needsUpdate = true;
}
/* the hangout itself runs like a cutscene: kind 'hang' */
let hang = null;
function startHang(kind, video) {
  if (cut) return;
  hang = { kind, t: 0, video, beat: 0, bt: 0, done: false, end: 0 };
  P.web = null; P.wall = null; P.vel.set(0, 0, 0); P.pos.copy(HANG.seatMe); P.face.set(0, 0, -1); P.sit = true; P.onGround = true;
  ned.g.position.copy(HANG.seatNed); ned.g.rotation.y = Math.PI; nedRy = Math.PI;
  cut = { kind: 'hang' }; for (const k in keys) keys[k] = false;
  $('stage').classList.add('cine'); $('cineSkip').hidden = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  if (kind === 'kart') kartInit(); else setCaption([0, 0, 'Danny', `Okay okay okay. "${video.title}". Hit it.`]);
}
function endHang() {
  if (!hang) return;
  const h = hang; hang = null; cut = null; setCaption(null);
  $('stage').classList.remove('cine'); $('cineSkip').hidden = true;
  P.sit = false; P.pos.copy(HANG.seatMe).add(new V3(0, 0, 1.4)); P.vel.set(0, 0, 0);
  ned.g.position.copy(APT.nedPos); ned.g.position.y = APT.nedPos.y;
  HANG.drawOff(); nedGameCd = runTime + 45;
  if (h.done) { sideDone('hangout'); }
  if (state === 'play') lock();
}
const camTV = () => [new V3(HANG.tvX, HANG.tvY + 0.05, HANG.tvZ + 2.55), new V3(HANG.tvX, HANG.tvY, HANG.tvZ)];
const camCouch = k => [new V3(HANG.tvX + 0.4 - k * 0.3, HANG.tvY - 0.3, HANG.tvZ + 1.7), new V3(HANG.tvX, HANG.seatMe.y - 0.1, HANG.seatMe.z)];
const camBack = k => [new V3(HANG.tvX + 0.9 - k * 0.5, HANG.tvY + 1.5 - k * 0.3, HANG.seatMe.z + 2.75), new V3(HANG.tvX, HANG.tvY - 0.3, HANG.tvZ)];
function updateHang(dt) {
  const h = hang; if (!h) { cut = null; return; } h.t += dt;
  let cam;
  if (h.kind === 'kart') cam = kartUpdate(dt);
  else cam = videoUpdate(dt);
  camera.position.copy(cam[0]); camera.lookAt(cam[1]);
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  // Danny on the couch: thumbs on the controller, or laughing at the video
  const laugh = h.laugh > 0; h.laugh = Math.max(0, (h.laugh || 0) - dt);
  ned.g.position.y = HANG.seatNed.y + (laugh ? Math.abs(Math.sin(time * 14)) * 0.12 : 0);
  ned.g.rotation.z = h.kind === 'kart' && h.k ? clamp(h.k.lean || 0, -0.25, 0.25) : 0;
  hero.g.rotation.z = 0;
  HANG.tv.t.needsUpdate = true;
}
function hangKey(e) {
  if (e.code === 'Escape' || e.code === 'KeyX') { endHang(); return; }
  if (hang && hang.kind === 'kart') kartKey(e.code);
  else if (hang && (e.code === 'Space' || e.code === 'Enter')) { hang.bt = 99; }
}
function hangTap(x) { if (!hang) return; if (hang.kind === 'kart') kartKey(x < innerWidth / 2 ? 'ArrowLeft' : 'ArrowRight'); else hang.bt = 99; }
/* --- Mega Kart Turbo: dodge bananas and cones, grab stars for boost, beat Danny to the finish --- */
const KART_LEN = 5200, LANES = [176, 256, 336];
function kartInit() {
  const obs = [];
  for (let d = 500; d < KART_LEN - 150; d += rnd(150, 260)) { const lane = (Math.random() * 3) | 0; obs.push({ d, lane, kind: Math.random() < 0.22 ? 'star' : Math.random() < 0.55 ? 'banana' : 'cone', hit: false }); if (Math.random() < 0.3) obs.push({ d: d + 20, lane: (lane + 1 + ((Math.random() * 2) | 0)) % 3, kind: 'cone', hit: false }); }
  hang.k = { phase: 'count', t: 0, lane: 1, x: LANES[1], dist: 0, spin: 0, boost: 0, stars: 0, obs, ned: { dist: 0, lane: 0, x: LANES[0], spin: 0, laneT: 1 }, lead: null, said: {} };
  setCaption([0, 0, 'Danny', 'MEGA KART TURBO. Loser buys pizza. A/D or arrows to steer, W to boost. Ready?']);
}
function kartKey(code) {
  const k = hang.k; if (!k || k.phase !== 'race' || k.spin > 0) return;
  if (code === 'ArrowLeft' || code === 'KeyA') k.lane = Math.max(0, k.lane - 1);
  if (code === 'ArrowRight' || code === 'KeyD') k.lane = Math.min(2, k.lane + 1);
  if ((code === 'ArrowUp' || code === 'KeyW' || code === 'Space') && k.stars > 0 && k.boost <= 0) { k.stars--; k.boost = 1.3; sfx('whoosh'); }
}
function kartSay(k, key, who, text) { if (k.said[key] && time - k.said[key] < 4) return; k.said[key] = time; setCaption([0, 0, who, text]); }
function kartUpdate(dt) {
  const h = hang, k = h.k; k.t += dt;
  if (k.phase === 'count') { if (k.t > 3.2) { k.phase = 'race'; k.t = 0; sfx('scanner'); setCaption([0, 0, 'Danny', 'GO GO GO!']); } }
  else if (k.phase === 'race') {
    k.spin = Math.max(0, k.spin - dt); k.boost = Math.max(0, k.boost - dt);
    const sp = k.spin > 0 ? 90 : k.boost > 0 ? 560 : 330; k.dist += sp * dt;
    const n = k.ned, gap = n.dist - k.dist; n.spin = Math.max(0, n.spin - dt);
    n.dist += (n.spin > 0 ? 90 : 322 * (gap > 220 ? 0.9 : gap < -220 ? 1.12 : 1) + Math.sin(k.t * 1.7) * 25) * dt;
    n.laneT -= dt; if (n.laneT <= 0) { n.laneT = rnd(0.8, 1.8); n.lane = clamp(n.lane + (Math.random() < 0.5 ? -1 : 1), 0, 2); }
    k.x += (LANES[k.lane] - k.x) * Math.min(1, dt * 12); n.x += (LANES[n.lane] - n.x) * Math.min(1, dt * 6); k.lean = (LANES[k.lane] - k.x) / -300;
    for (const o of k.obs) {
      if (!o.hit && o.lane === k.lane && Math.abs(o.d - k.dist) < 16) {
        o.hit = true;
        if (o.kind === 'star') { k.stars = Math.min(3, k.stars + 1); sfx('trick'); kartSay(k, 'star', 'Danny', pickOf(['No fair, you got a star!', 'Boost star! Press W!'])); }
        else if (k.boost <= 0) { k.spin = 0.9; sfx('miss'); kartSay(k, 'spin', 'Danny', pickOf(["HA! Banana'd!", 'Spider-sense does NOT work on bananas!', 'Enjoy the cone, loser!'])); h.laugh = 1.2; }
      }
      if (!o.ned && o.kind !== 'star' && Math.abs(o.d - n.dist) < 16 && o.lane === n.lane) { o.ned = true; if (Math.random() < 0.45) { n.spin = 0.9; kartSay(k, 'nspin', 'Danny', pickOf(['NOOO my kart!', 'Who PUT that there?!', 'I meant to do that.'])); } }
    }
    const lead = k.dist > n.dist ? 'me' : 'ned';
    if (k.lead && lead !== k.lead) kartSay(k, 'pass', lead === 'me' ? 'Danny' : 'You', lead === 'me' ? pickOf(['No no no no no!', 'Get OFF my bumper!', 'How are you this good?!']) : pickOf(['Come on, come on...', 'Not today, Danny!']));
    k.lead = lead;
    if (k.dist >= KART_LEN || n.dist >= KART_LEN) {
      k.phase = 'end'; k.t = 0; k.win = k.dist >= n.dist; h.done = true;
      if (k.win) { score += 100; P.cash += 0; sfx('win'); setCaption([0, 0, 'Danny', pickOf(['NOOOO! Rematch! Best of seven! Best of SEVENTY!', 'You cheated. With your spider reflexes. That is cheating.'])]); }
      else { score += 25; sfx('snap'); h.laugh = 2; setCaption([0, 0, 'Danny', pickOf(['FIRST PLACE! Bow before the king of karts!', 'Pizza. Is. On. YOU. Pepperoni, please.'])]); }
    }
  } else if (k.phase === 'end' && k.t > 4) { endHang(); return camTV(); }
  kartDraw(k);
  return k.phase === 'end' && k.t > 1.5 ? camCouch(Math.min(1, (k.t - 1.5) / 2.5)) : k.phase === 'count' && k.t < 1.4 ? camBack(k.t / 1.4) : camTV();
}
function kartDraw(k) {
  const g = HANG.tv.g; if (!g) return;
  g.fillStyle = '#3aa04a'; g.fillRect(0, 0, 512, 288);
  g.fillStyle = '#555a66'; g.fillRect(130, 0, 252, 288); g.fillStyle = '#f2f2f2'; g.fillRect(130, 0, 6, 288); g.fillRect(376, 0, 6, 288);
  g.fillStyle = '#e0e0e0'; for (const x of [216, 296]) for (let y = -40; y < 300; y += 40) g.fillRect(x - 2, ((y + k.dist * 0.6) % 320) - 20, 4, 20);
  for (let y = -60; y < 320; y += 60) { const yy = ((y + k.dist * 0.6) % 360) - 40; g.fillStyle = '#2f8a3c'; g.beginPath(); g.arc(70, yy, 22, 0, 7); g.arc(450, yy + 30, 18, 0, 7); g.fill(); }
  const fy = 230 - (KART_LEN - k.dist) * 0.6; if (fy > -20) { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#fff' : '#111'; g.fillRect(136 + i * 20, fy, 20, 10); } }
  for (const o of k.obs) {
    const y = 230 - (o.d - k.dist) * 0.6; if (y < -20 || y > 300 || (o.hit && o.kind === 'star')) continue; const x = LANES[o.lane];
    if (o.kind === 'banana') { g.strokeStyle = '#ffd400'; g.lineWidth = 7; g.beginPath(); g.arc(x, y - 6, 13, 0.3, Math.PI - 0.3); g.stroke(); }
    else if (o.kind === 'cone') { g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(x, y - 16); g.lineTo(x - 11, y + 8); g.lineTo(x + 11, y + 8); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 7, y - 2, 14, 4); }
    else { g.fillStyle = '#ffe14d'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? 6 : 14; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
  }
  const kart = (x, y, col, spin, name) => {
    g.save(); g.translate(x, y); if (spin > 0) g.rotate(spin * 14);
    g.fillStyle = '#111'; for (const [a, b] of [[-16, -14], [10, -14], [-16, 8], [10, 8]]) g.fillRect(a, b, 6, 10);
    g.fillStyle = col; g.fillRect(-12, -18, 24, 34); g.fillStyle = '#222'; g.fillRect(-8, -4, 16, 10);
    g.fillStyle = name === 'DANNY' ? '#b9875f' : '#e3262f'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); g.restore();
    g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.fillText(name, x, y + 30);
  };
  const ny = 230 - (k.ned.dist - k.dist) * 0.6;
  if (ny > -30 && ny < 320) kart(k.ned.x, ny, '#f2c14e', k.ned.spin, 'DANNY');
  kart(k.x, 230, '#e3262f', k.spin, 'YOU');
  if (k.boost > 0) { g.fillStyle = 'rgba(255,200,60,0.7)'; for (let i = 0; i < 4; i++) g.fillRect(k.x - 10 + Math.random() * 20, 250 + i * 8, 3, 8); }
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(8, 8, 110, 56); g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.textAlign = 'left';
  g.fillText(`YOU ${Math.min(100, (k.dist / KART_LEN * 100) | 0)}%`, 14, 26); g.fillText(`DANNY ${Math.min(100, (k.ned.dist / KART_LEN * 100) | 0)}%`, 14, 44);
  g.fillStyle = '#ffe14d'; g.fillText('★'.repeat(k.stars) + (k.stars ? ' W: boost' : ''), 14, 60);
  g.textAlign = 'center'; g.font = 'bold 54px Impact, sans-serif'; g.strokeStyle = '#000'; g.lineWidth = 6;
  const big = t => { g.strokeText(t, 256, 150); g.fillStyle = '#fff'; g.fillText(t, 256, 150); };
  if (k.phase === 'count') big(k.t < 1.4 ? 'MEGA KART' : k.t < 2.1 ? '3' : k.t < 2.7 ? '2' : '1');
  if (k.phase === 'race' && k.t < 0.6) big('GO!');
  if (k.phase === 'end') big(k.win ? 'YOU WIN!' : 'DANNY WINS!');
}
/* --- Videos on the TV, watched like little cutscenes --- */
const VIDEOS = [
  { title: 'Daily Web News: Spider Sighting!', beats: [
    ['anchor', 'News anchor', 'Good evening. Tonight: the masked web-slinger strikes again. Hero or menace? You decide.'],
    ['swing', 'News anchor', 'Eyewitness video shows the so-called spider catching a falling window washer forty floors up.'],
    ['react', 'Danny', 'DUDE. That is YOU. You are on the NEWS.', 1],
    ['react', 'You', 'Ugh, my landing was so sloppy. Look at my legs.'],
    ['swing', 'Witness', 'He was like, thwip! And then, thwip! And then he did a little wave!'],
    ['react', 'Danny', "'A little wave.' I'm putting that on a T-shirt.", 1],
    ['anchor', 'News anchor', 'Whoever you are, spider... this city is watching.'],
    ['react', 'You', '...No pressure or anything.'] ] },
  { title: 'Captain Comet, episode 12', beats: [
    ['comet', 'Captain Comet', 'Fear not, citizens of Galaxy City! Captain Comet is here!'],
    ['meteor', 'Dr. Meteor', 'Mwahaha! My Moon Magnet will pull your planet into my space museum!'],
    ['react', 'Danny', 'Okay, Dr. Meteor is literally just the Collector. In space.', 1],
    ['kapow', 'Captain Comet', 'Comet... CRUSH!'],
    ['react', 'You', 'I watched this every Saturday when I was six. Mom made us waffles shaped like stars.'],
    ['react', 'Danny', () => mayS.momGone ? "...She'd love that you still watch it, man. She really would." : "Your mom's star waffles are elite. Tell her I said that."],
    ['comet', 'Captain Comet', 'Remember, kids: the bravest thing you can do is be kind!'],
    ['react', 'Danny', "...I'm not crying. You're crying.", 1] ] },
  { title: 'Cats vs. Cucumbers (compilation)', beats: [
    ['cat0', 'Narrator', 'Cat number one. A peaceful afternoon...'],
    ['jump0', '', '*a cucumber appears*'],
    ['react', 'Danny', 'HAHAHA! WHY are they so scared of vegetables?!', 1],
    ['jump1', 'Narrator', 'Cat number two thinks it is safe. It is not.'],
    ['react', 'You', 'That jump was higher than mine. And I have spider powers.', 1],
    ['jump2', 'Narrator', 'And our champion... Mr. Whiskers.'],
    ['react', 'Danny', 'Mr. Whiskers is my hero. I need a moment.', 1] ] }
];
function videoUpdate(dt) {
  const h = hang, v = h.video; h.bt += dt;
  if (h.beat < 0) h.beat = 0;
  const b = v.beats[h.beat];
  if (!b) { h.done = true; if ((h.end += dt) > 1.2) { endHang(); } return camBack(1); }
  const text = typeof b[2] === 'function' ? b[2]() : b[2], len = Math.max(3, 1.2 + text.split(' ').length * 0.3) + (window.__fastCuts ? -2.5 : 0.8);
  if (!h.shown || h.shown !== h.beat + 1) { h.shown = h.beat + 1; setCaption([0, 0, b[1], text]); if (b[3]) h.laugh = 2; if (b[0] === 'react') sfx('buzz'); }
  if (b[0] !== 'react') h.scene = b[0], h.st = (h.st || 0) + dt;
  videoDraw(h.scene || 'anchor', h.st || 0);
  if (h.bt >= len) { h.beat++; h.bt = 0; if (v.beats[h.beat] && v.beats[h.beat][0] !== h.scene && v.beats[h.beat][0] !== 'react') h.st = 0; }
  return b[0] === 'react' ? camCouch(Math.min(1, h.bt / len)) : h.beat === 0 && h.bt < 1.6 ? camBack(h.bt / 1.6) : camTV();
}
function videoDraw(s, t) {
  const g = HANG.tv.g; if (!g) return;
  g.textAlign = 'center';
  if (s === 'anchor' || s === 'swing') {
    if (s === 'anchor') {
      g.fillStyle = '#1a2a5a'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#26407a'; for (let i = 0; i < 8; i++) g.fillRect(i * 70 - 20, 40 + (i % 3) * 20, 50, 200);
      g.fillStyle = '#5a3a2a'; g.fillRect(150, 190, 212, 70); g.fillStyle = '#c89a7a'; g.beginPath(); g.arc(256, 120, 26, 0, 7); g.fill(); g.fillStyle = '#2a3a6a'; g.fillRect(222, 146, 68, 50);
      g.fillStyle = '#c89a7a'; g.fillRect(250, 128 + Math.abs(Math.sin(t * 10)) * 4, 12, 3);
    } else {
      g.fillStyle = '#7ab0e0'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#3a4a6a'; for (let i = 0; i < 9; i++) g.fillRect(i * 60 - ((t * 40) % 60), 90 + (i * 37 % 60), 50, 200);
      const a = Math.sin(t * 2) * 0.9, ax = 256, x = ax + Math.sin(a) * 140, y = 20 + Math.cos(a) * 140;
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, 0); g.lineTo(x, y); g.stroke();
      g.fillStyle = '#e3262f'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillRect(x - 6, y + 6, 12, 18); g.fillStyle = '#2350c8'; g.fillRect(x - 6, y + 20, 5, 14); g.fillRect(x + 1, y + 20, 5, 14);
      g.fillStyle = '#e3262f'; g.font = 'bold 12px sans-serif'; g.fillText('● REC  EYEWITNESS VIDEO', 90, 22);
    }
    g.fillStyle = '#c0262f'; g.fillRect(0, 232, 512, 26); g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.fillText('BREAKING: SPIDER SIGHTING IN MIDTOWN', 256, 251);
    g.fillStyle = '#111'; g.fillRect(0, 258, 512, 30); g.fillStyle = '#ffd36b'; g.textAlign = 'left'; g.font = '13px sans-serif';
    g.fillText('DAILY WEB NEWS · Crime down 30% since the spider showed up · Mayor "has questions" · Bodega owner: "nice kid" · ', 512 - (t * 70 % 1100), 278);
  } else if (s === 'comet' || s === 'meteor' || s === 'kapow') {
    g.fillStyle = '#0a0a2a'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) g.fillRect((i * 97 - t * 60 * (1 + i % 3)) % 512 + 512 * (((i * 97 - t * 60 * (1 + i % 3)) % 512) < 0), (i * 53) % 288, 2, 2);
    if (s !== 'meteor') { const x = 160 + Math.sin(t * 2) * 40, y = 140 + Math.sin(t * 3) * 30; g.fillStyle = '#ffd400'; g.beginPath(); g.moveTo(x - 60, y - 20); g.lineTo(x, y); g.lineTo(x - 60, y + 20); g.fill(); g.fillStyle = '#2a7ad1'; g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 6, y - 5, 6, 0, 7); g.fill(); }
    if (s !== 'comet') { const x = 360, y = 140 + Math.sin(t * 5) * 6; g.fillStyle = '#7a3ac0'; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.fillStyle = '#ff4d5e'; g.beginPath(); g.arc(x - 10, y - 8, 7, 0, 7); g.arc(x + 12, y - 8, 7, 0, 7); g.fill(); g.fillStyle = '#9a9aa8'; g.fillRect(x + 30, y - 40 + Math.sin(t * 8) * 8, 18, 18); }
    if (s === 'kapow') { g.font = 'bold 70px Impact, sans-serif'; g.fillStyle = '#ffe14d'; g.strokeStyle = '#e3262f'; g.lineWidth = 8; const sc = 1 + Math.sin(t * 12) * 0.08; g.save(); g.translate(300, 150); g.scale(sc, sc); g.rotate(-0.15); g.strokeText('KA-POW!', 0, 0); g.fillText('KA-POW!', 0, 0); g.restore(); }
    g.fillStyle = '#ffd36b'; g.font = 'bold 16px sans-serif'; g.fillText('CAPTAIN COMET', 256, 278);
  } else {
    const n = +s.slice(-1) || 0, jump = s.startsWith('jump') && t > 0.8;
    g.fillStyle = ['#e8d6b8', '#c8dce8', '#e0c8d8'][n]; g.fillRect(0, 0, 512, 288); g.fillStyle = '#9a7a5a'; g.fillRect(0, 220, 512, 68);
    const up = jump ? Math.max(0, Math.sin(Math.min(Math.PI, (t - 0.8) * 3.2))) * (110 + n * 30) : 0, cx = 220, cy = 200 - up;
    g.fillStyle = ['#e09a3a', '#3a3a3a', '#f2f2f2'][n]; g.beginPath(); g.ellipse(cx, cy, 46, 26, 0, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 44, cy - 22, 20, 0, 7); g.fill();
    g.beginPath(); g.moveTo(cx + 30, cy - 34); g.lineTo(cx + 36, cy - 54); g.lineTo(cx + 46, cy - 38); g.moveTo(cx + 46, cy - 38); g.lineTo(cx + 58, cy - 54); g.lineTo(cx + 62, cy - 34); g.fill();
    g.strokeStyle = g.fillStyle; g.lineWidth = 8; g.beginPath(); g.moveTo(cx - 44, cy); g.quadraticCurveTo(cx - 80, cy - 40 - (jump ? 20 : Math.sin(t * 3) * 8), cx - 70, cy - 60); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.arc(cx + 50, cy - 26, jump ? 5 : 3, 0, 7); g.fill();
    if (s.startsWith('jump') && t > 0.4) { g.fillStyle = '#3a8a3a'; g.beginPath(); g.ellipse(cx - 70, 215, 34, 9, 0, 0, 7); g.fill(); }
    if (jump && up > 30) { g.fillStyle = '#e3262f'; g.font = 'bold 40px Impact, sans-serif'; g.fillText('!!', cx + 70, cy - 60); }
    g.fillStyle = '#333'; g.font = 'bold 14px sans-serif'; g.fillText('CATS vs. CUCUMBERS · ' + ['Mittens', 'Shadow', 'Mr. Whiskers'][n], 256, 22);
  }
}
/* ---------- The workbench: build gadgets and web-shooters with your own hands, in 3D ---------- */
const BPARTS = { watch: ['Watch band', 0x3a3f4a], frame: ['Frame', 0xbfc6d4], spring: ['Spring', 0xd0d4da], cart: ['Web cartridge', 0xf2f2f2], wire: ['Copper wire', 0xd9862a],
  motor: ['Tiny motor', 0x2a2d34], cloth: ['Fabric', 0xd8202a], battery: ['Battery', 0xffd34d], chip: ['Circuit chip', 0x2f7d4f], cap: ['Capacitor', 0x2a6ad1], plate: ['Armor plate', 0x5a6068] };
const BENCH = { g: new THREE.Group(), T: 1.5, dyn: [] };
{
  const G = BENCH.g, T = BENCH.T, M = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  const add = (geo, mat, x, y, z, par) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (par || G).add(m); return m; };
  add(new THREE.BoxGeometry(4.6, 0.14, 2.2), M(0x6a4a2e), 0, T, 0);
  for (const [x, z] of [[-2.1, -0.9], [2.1, -0.9], [-2.1, 0.9], [2.1, 0.9]]) add(new THREE.BoxGeometry(0.14, T, 0.14), M(0x4a3420), x, T / 2, z);
  const peg = canvasTex(512, 180, g => { g.fillStyle = '#c9b48a'; g.fillRect(0, 0, 512, 180); g.fillStyle = '#8a7650'; for (let x = 12; x < 512; x += 24) for (let y = 12; y < 180; y += 24) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } });
  add(new THREE.BoxGeometry(4.6, 1.6, 0.06), new THREE.MeshLambertMaterial({ map: peg }), 0, T + 0.88, -1.1);
  add(new THREE.BoxGeometry(0.1, 0.7, 0.04), M(0x9aa0a8), -1.6, T + 1.1, -1.05); add(new THREE.BoxGeometry(0.3, 0.12, 0.05), M(0x9aa0a8), -1.6, T + 1.45, -1.05);
  add(new THREE.BoxGeometry(0.08, 0.6, 0.05), M(0x7a4a2a), 1.5, T + 1.05, -1.05); add(new THREE.BoxGeometry(0.35, 0.16, 0.08), M(0x5a5a66), 1.5, T + 1.35, -1.05);
  add(new THREE.BoxGeometry(4.2, 0.06, 0.4), M(0x4a3420), 0, T + 0.1, -0.6);
  const grid = canvasTex(256, 192, g => { g.fillStyle = '#2f7d4f'; g.fillRect(0, 0, 256, 192); g.strokeStyle = 'rgba(255,255,255,.25)'; for (let x = 0; x < 256; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 192); g.stroke(); } for (let y = 0; y < 192; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } });
  add(new THREE.BoxGeometry(1.6, 0.02, 1.2), new THREE.MeshLambertMaterial({ map: grid }), 0, T + 0.08, 0.2);
  BENCH.center = new V3(0, T + 0.2, 0.2);
  // soldering iron, screwdriver, the test button and a soda can to shoot
  BENCH.iron = new THREE.Group(); add(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 10), M(0x2a6ad1), 0, 0.42, 0, BENCH.iron); add(new THREE.CylinderGeometry(0.015, 0.03, 0.22, 8), M(0xbfc6d4), 0, 0.1, 0, BENCH.iron);
  BENCH.ironTip = add(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff6a2a }), 0, 0, 0, BENCH.iron);
  BENCH.ironHome = new V3(1.25, T + 0.1, 0.65); G.add(BENCH.iron);
  BENCH.driver = new THREE.Group(); add(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 10), M(0xffd34d), 0, 0.45, 0, BENCH.driver); add(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 6), M(0xbfc6d4), 0, 0.15, 0, BENCH.driver);
  BENCH.driverHome = new V3(-1.25, T + 0.1, 0.65); G.add(BENCH.driver);
  add(new THREE.BoxGeometry(0.5, 0.1, 0.5), M(0x2a2d34), 1.85, T + 0.12, 0.8);
  BENCH.btnMat = M(0xd8202a, { emissive: 0x220000 }); BENCH.btn = add(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 16), BENCH.btnMat, 1.85, T + 0.22, 0.8);
  BENCH.can = add(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 12), M(0x2a9d8f), -1.85, T + 0.22, 0.2);
  BENCH.web = add(new THREE.CylinderGeometry(0.02, 0.02, 1, 6), new THREE.MeshBasicMaterial({ color: 0xeef1ff }), 0, 0, 0); BENCH.web.visible = false;
  const tag = (txt, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 64, c => { c.fillStyle = 'rgba(10,12,30,.75)'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#ffd36b'; c.font = 'bold 28px sans-serif'; c.textAlign = 'center'; c.fillText(txt, 128, 42); }), depthTest: false })); s.scale.set(0.7, 0.18, 1); s.position.set(x, y, z); G.add(s); };
  tag('S: SOLDER', 1.25, T + 0.75, 0.65); tag('T: SCREWDRIVER', -1.25, T + 0.75, 0.65); tag('E: TEST', 1.85, T + 0.55, 0.8);
  const lt = new THREE.PointLight(0xfff1d6, 1, 8, 1.5); lt.position.set(0, T + 2.4, 0.8); G.add(lt);
  G.visible = false; scene.add(G);
}
function makePart(id) {
  const g = new THREE.Group(), col = (BPARTS[id] || ['', 0x888888])[1], M = c => imat(c), add = (geo, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, M(c)); m.position.set(x, y, z); g.add(m); return m; };
  if (id === 'watch') { add(new THREE.TorusGeometry(0.13, 0.035, 6, 16), col, 0, 0.13).rotation.y = 0; add(new THREE.BoxGeometry(0.12, 0.12, 0.05), 0xbfc6d4, 0, 0.13, 0.13); }
  else if (id === 'frame') { for (const [w, d, x, z] of [[0.36, 0.05, 0, -0.12], [0.36, 0.05, 0, 0.12], [0.05, 0.28, -0.16, 0], [0.05, 0.28, 0.16, 0]]) add(new THREE.BoxGeometry(w, 0.05, d), col, x, 0.03, z); }
  else if (id === 'spring') { for (let k = 0; k < 5; k++) add(new THREE.TorusGeometry(0.07, 0.012, 4, 12), col, 0, 0.04 + k * 0.045).rotation.x = Math.PI / 2; }
  else if (id === 'cart') { add(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 10), col, 0, 0.13); add(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 10), 0xd8202a, 0, 0.27); }
  else if (id === 'wire') { const t = add(new THREE.TorusGeometry(0.1, 0.025, 6, 18), col, 0, 0.03); t.rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(0.07, 0.025, 6, 18), col, 0, 0.07).rotation.x = Math.PI / 2; }
  else if (id === 'motor') { add(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 12), col, 0, 0.09); add(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), 0xbfc6d4, 0, 0.22); }
  else if (id === 'cloth') { add(new THREE.BoxGeometry(0.34, 0.05, 0.26), col, 0, 0.025); add(new THREE.BoxGeometry(0.3, 0.04, 0.22), 0x2350c8, 0, 0.07); }
  else if (id === 'battery') { add(new THREE.BoxGeometry(0.16, 0.1, 0.26), 0x1a1a1a, 0, 0.05); add(new THREE.BoxGeometry(0.165, 0.1, 0.1), col, 0, 0.05, 0.08); }
  else if (id === 'chip') { add(new THREE.BoxGeometry(0.26, 0.03, 0.2), col, 0, 0.015); add(new THREE.BoxGeometry(0.1, 0.04, 0.1), 0x111111, 0, 0.04); }
  else if (id === 'cap') { add(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), col, 0, 0.08); add(new THREE.BoxGeometry(0.01, 0.06, 0.01), 0xbfc6d4, 0.02, -0.01); }
  else if (id === 'plate') { add(new THREE.BoxGeometry(0.34, 0.04, 0.26), col, 0, 0.02); add(new THREE.BoxGeometry(0.3, 0.02, 0.04), 0x9aa0a8, 0, 0.05); }
  else add(new THREE.BoxGeometry(0.2, 0.1, 0.2), col, 0, 0.05);
  return g;
}
var bench = null;
const BACT = { solder: 'Solder the joints', tighten: 'Tighten the screw', test: 'Test it' };
const benchW = v => BENCH.g.localToWorld(v.clone());
function benchScreen(local) {
  const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
  _sv.copy(benchW(local)).project(camera); return { x: (_sv.x + 1) / 2 * (r.width || 1), y: (1 - _sv.y) / 2 * (r.height || 1) };
}
function benchPlane(q, y) {
  const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
  _ray.setFromCamera({ x: q.x / (r.width || 1) * 2 - 1, y: -(q.y / (r.height || 1)) * 2 + 1 }, camera);
  _plane.setFromNormalAndCoplanarPoint(benchW(new V3(0, 1, 0)).sub(benchW(new V3(0, 0, 0))).normalize(), benchW(new V3(0, y, 0)));
  const hit = new V3(); return _ray.ray.intersectPlane(_plane, hit) ? BENCH.g.worldToLocal(hit) : null;
}
function openBench(o) {
  if (cut) return;
  const f = new V3(-Math.sin(yaw), 0, -Math.cos(yaw)), T = BENCH.T;
  BENCH.g.position.set(P.pos.x + f.x * 2.4, P.pos.y - R, P.pos.z + f.z * 2.4); BENCH.g.rotation.y = yaw; BENCH.g.visible = true; BENCH.g.updateMatrixWorld(true);
  for (const m of BENCH.dyn) BENCH.g.remove(m); BENCH.dyn = [];
  const dyn = m => { BENCH.g.add(m); BENCH.dyn.push(m); return m; };
  const n = o.shelf.length, tray = o.shelf.map((id, i) => {
    const g = dyn(makePart(id)), home = new V3(n > 1 ? -1.75 + i * 3.5 / (n - 1) : 0, T + 0.13, -0.6); g.position.copy(home);
    const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 64, c => { c.fillStyle = 'rgba(10,12,30,.8)'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#eef1ff'; c.font = 'bold 28px sans-serif'; c.textAlign = 'center'; c.fillText(`${i + 1}. ${BPARTS[id] ? BPARTS[id][0] : id}`, 128, 42); }), depthTest: false }));
    lbl.scale.set(0.72, 0.18, 1); lbl.position.set(home.x, T + 0.55, -0.6); dyn(lbl);
    return { id, g, home };
  });
  let ghost = null;
  if (o.look) { ghost = dyn(makeShooter(o.look)); ghost.scale.setScalar(2.6); ghost.rotation.set(0, 0, Math.PI / 2); ghost.position.copy(BENCH.center).add(new V3(0, 0.25, 0));
    ghost.traverse(m => { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.18; m.material.depthWrite = false; } }); }
  BENCH.iron.position.copy(BENCH.ironHome); BENCH.iron.rotation.set(0, 0, -1.2); BENCH.driver.position.copy(BENCH.driverHome); BENCH.driver.rotation.set(0, 0, 1.2);
  BENCH.can.position.set(-1.85, T + 0.22, 0.2); BENCH.can.rotation.set(0, 0, 0); BENCH.can.visible = true; BENCH.web.visible = false;
  bench = { o, steps: o.steps, i: 0, tray, ghost, placed: 0, t: 0, st: 0, ptr: { x: 0, y: 0, down: false }, drag: null, hold: {}, joints: null, screw: null, turn: 0, lastA: null, testT: 0, fired: 0, done: 0, said: -1, dyn };
  cut = { kind: 'build' }; for (const k in keys) keys[k] = false;
  $('stage').classList.add('cine'); $('cineSkip').hidden = false; const ch = $('cineHint'); if (ch && ch.style) ch.style.visibility = 'hidden';
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  benchEnter();
}
function benchEnter() {
  const b = bench, want = b.steps[b.i], T = BENCH.T; b.st = 0; b.lastA = null;
  if (want === 'solder') b.joints = [[-0.18, 0.02], [0.05, -0.12], [0.2, 0.1]].map(([x, z]) => { const m = b.dyn(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 }))); m.position.set(BENCH.center.x + x, T + 0.3, BENCH.center.z + z); return { m, t: 0, done: false }; });
  if (want === 'tighten') { const s = b.dyn(new THREE.Group()); s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12), imat(0xbfc6d4))); const x1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.015), imat(0x222222)); s.add(x1); const x2 = x1.clone(); x2.rotation.y = Math.PI / 2; s.add(x2); s.position.set(BENCH.center.x, T + 0.48, BENCH.center.z); b.screw = s; b.turn = 0; }
  const n = b.steps.length, who = `Step ${b.i + 1} of ${n}`;
  const msg = BPARTS[want] ? `Drag the ${BPARTS[want][0].toLowerCase()} onto the green mat (or press ${b.tray.findIndex(p => p.id === want) + 1})`
    : want === 'solder' ? 'Grab the soldering iron and hold its tip on each red joint until it turns silver (or hold S)'
    : want === 'tighten' ? 'Click the screw and circle your mouse to twist the screwdriver (or hold T)'
    : 'Hold the red TEST button (or hold E). Aim: that soda can!';
  setCaption([0, 0, who, msg]);
}
function benchNext() {
  const b = bench; b.i++; sfx('trick');
  if (b.i >= b.steps.length) { b.done = 0.001; return; }
  benchEnter();
}
function benchPlace(p) {
  const b = bench, want = b.steps[b.i];
  if (!BPARTS[want]) return;
  if (p.id !== want) { p.g.position.copy(p.home); sfx('miss'); setCaption([0, 0, 'Danny', `Not that one! We need the ${BPARTS[want][0].toLowerCase()}.`]); setTimeout(() => { if (bench === b && b.steps[b.i] === want) benchEnter(); }, 1600); return; }
  const k = b.placed++, m = b.dyn(makePart(p.id)), slots = [[0, 0, 0], [0.24, 0.06, 0.06], [-0.24, 0.06, -0.04], [0.02, 0.14, 0.16], [0.12, 0.22, -0.12], [-0.12, 0.28, 0.06], [0, 0.34, 0]];
  const sl = slots[k % slots.length]; m.position.set(BENCH.center.x + sl[0], BENCH.T + 0.1 + sl[1], BENCH.center.z + sl[2]); m.rotation.y = k * 0.7;
  if (b.ghost) { m.scale.setScalar(0.8); b.ghost.traverse(o => { if (o.material) o.material.opacity = Math.min(0.85, 0.18 + b.placed * 0.13); }); }
  p.g.position.copy(p.home); burst(benchW(m.position), 6, 3, 0xffd36b); sfx('stick');
  benchNext();
}
function benchClose(ok) {
  const b = bench; if (!b) return; bench = null; cut = null; setCaption(null); const ch = $('cineHint'); if (ch && ch.style) ch.style.visibility = '';
  $('stage').classList.remove('cine'); $('cineSkip').hidden = true;
  BENCH.g.visible = false; for (const m of BENCH.dyn) BENCH.g.remove(m); BENCH.dyn = [];
  if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
  if (ok) { if (b.o.onDone) b.o.onDone(); } else if (b.o.onCancel) b.o.onCancel();
  if (state === 'play' && !dlg.open && !cut) lock();
}
function updateBench(dt) {
  const b = bench; if (!b) { cut = null; return; }
  b.t += dt; b.st += dt; const T = BENCH.T, want = b.steps[b.i];
  camera.position.copy(benchW(new V3(0, T + 2.5, 2.5))); camera.lookAt(benchW(new V3(0, T + 0.3, -0.15)));
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  for (const p of b.tray) { if (b.drag && b.drag.p === p) continue; p.g.position.copy(p.home); if (p.id === want && !b.done) p.g.position.y += 0.05 + Math.sin(b.t * 5) * 0.04; p.g.rotation.y += dt * (p.id === want ? 1.5 : 0.2); }
  if (b.done) {
    b.done += dt;
    if (b.done < 0.05 + dt) { sfx('win'); burst(benchW(BENCH.center.clone().add(new V3(0, 0.3, 0))), 30, 7, 0x39ff88); if (b.ghost) b.ghost.traverse(o => { if (o.material) { o.material.opacity = 1; o.material.depthWrite = true; } }); setCaption([0, 0, 'Danny', b.o.doneLine || pickOf(['IT WORKS! We are geniuses!', 'Okay, THAT is the coolest thing we have ever built.', 'Danny and you: unstoppable.'])]); }
    if (b.ghost) b.ghost.rotation.y += dt * 1.2;
    if (b.done > 2.6) benchClose(true);
    return;
  }
  // soldering
  if (want === 'solder' && b.joints) {
    const auto = b.hold.KeyS, target = b.joints.find(j => !j.done);
    if (auto && target) BENCH.iron.position.lerp(target.m.position.clone().add(new V3(0, 0.02, 0)), Math.min(1, dt * 8));
    else if (b.ptr.down) { const h = benchPlane(b.ptr, T + 0.32); if (h) BENCH.iron.position.lerp(h, Math.min(1, dt * 18)); }
    else BENCH.iron.position.lerp(BENCH.ironHome, Math.min(1, dt * 6));
    const lifted = auto || b.ptr.down; BENCH.iron.rotation.z += ((lifted ? -0.35 : -1.2) - BENCH.iron.rotation.z) * Math.min(1, dt * 10);
    for (const j of b.joints) if (!j.done) {
      const d = Math.hypot(BENCH.iron.position.x - j.m.position.x, BENCH.iron.position.z - j.m.position.z);
      if (d < 0.14 && lifted) { j.t += dt; j.m.material.color.setHex(Math.sin(b.t * 30) > 0 ? 0xffd36b : 0xff3030); if (Math.random() < 0.3) burst(benchW(j.m.position), 1, 1.5, 0xdddddd); }
      if (j.t > 0.45) { j.done = true; j.m.material.color.setHex(0xd0d4da); sfx('stick'); }
    }
    if (b.joints.every(j => j.done)) { b.joints = null; BENCH.iron.position.copy(BENCH.ironHome); benchNext(); }
  } else BENCH.iron.position.lerp(BENCH.ironHome, Math.min(1, dt * 6));
  // screwdriver
  if (want === 'tighten' && b.screw) {
    const on = b.hold.KeyT || b.driverOn;
    BENCH.driver.position.lerp(on ? b.screw.position.clone().add(new V3(0, 0.02, 0)) : BENCH.driverHome, Math.min(1, dt * 10));
    BENCH.driver.rotation.z += ((on ? 0 : 1.2) - BENCH.driver.rotation.z) * Math.min(1, dt * 10);
    if (b.hold.KeyT) b.turn += dt * 7;
    else if (b.driverOn && b.ptr.down) {
      const s = benchScreen(b.screw.position), a = Math.atan2(b.ptr.y - s.y, b.ptr.x - s.x);
      if (b.lastA !== null) { let da = a - b.lastA; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2; b.turn += Math.abs(da); }
      b.lastA = a;
    }
    const k = Math.min(1, b.turn / (Math.PI * 3)); BENCH.driver.rotation.y = b.turn; b.screw.rotation.y = b.turn; b.screw.position.y = T + 0.48 - k * 0.12;
    if (k >= 1) { b.screw = null; b.driverOn = false; sfx('stick'); benchNext(); }
  } else { BENCH.driver.position.lerp(BENCH.driverHome, Math.min(1, dt * 6)); BENCH.driver.rotation.z += (1.2 - BENCH.driver.rotation.z) * Math.min(1, dt * 6); }
  // test fire
  if (want === 'test') {
    BENCH.btnMat.emissive.setHex(b.pressing || b.hold.KeyE ? 0xaa0000 : Math.sin(b.t * 6) > 0 ? 0x550000 : 0x220000);
    BENCH.btn.scale.y = b.pressing || b.hold.KeyE ? 0.5 : 1;
    if ((b.pressing || b.hold.KeyE) && !b.fired) { b.testT += dt; if (b.testT > 0.5) { b.fired = 0.001; sfx('thwip'); } }
    if (b.fired) {
      b.fired += dt; const from = BENCH.center.clone().add(new V3(0, 0.35, 0)), to = BENCH.can.position.clone();
      const d = to.clone().sub(from), len = d.length(); BENCH.web.visible = b.fired < 0.6;
      BENCH.web.position.copy(from).addScaledVector(d, 0.5); BENCH.web.scale.y = len; BENCH.web.quaternion.setFromUnitVectors(UP, d.normalize());
      if (b.fired > 0.15) { BENCH.can.position.x -= dt * 2; BENCH.can.position.y += dt * (2 - b.fired * 4); BENCH.can.rotation.z += dt * 12; }
      if (b.fired > 0.9) { BENCH.web.visible = false; BENCH.can.visible = false; benchNext(); }
    }
  }
  if (b.drag) { const h = benchPlane(b.ptr, T + 0.4); if (h) b.drag.p.g.position.copy(h); }
}
function benchDown(q) {
  const b = bench; if (!b || b.done) return; const want = b.steps[b.i];
  b.ptr = { x: q.x, y: q.y, down: true, sx: q.x, sy: q.y }; b.lastA = null;
  if (BPARTS[want]) { let best = null, bd = 70; for (const p of b.tray) { const s = benchScreen(p.home), d = Math.hypot(s.x - q.x, s.y - q.y); if (d < bd) { bd = d; best = p; } } if (best) b.drag = { p: best }; }
  else if (want === 'tighten') { b.driverOn = true; }
  else if (want === 'test') { const s = benchScreen(BENCH.btn.position); if (Math.hypot(s.x - q.x, s.y - q.y) < 90) b.pressing = true; }
}
function benchUp() {
  const b = bench; if (!b) return; b.ptr.down = false; b.pressing = false; b.lastA = null;
  if (b.drag) {
    const p = b.drag.p; b.drag = null;
    const c = benchScreen(BENCH.center), s = benchScreen(p.g.position), moved = Math.hypot(b.ptr.x - b.ptr.sx, b.ptr.y - b.ptr.sy);
    if (Math.hypot(s.x - c.x, s.y - c.y) < 120 || moved < 8) benchPlace(p); else p.g.position.copy(p.home);
  }
}
cv.addEventListener('pointerdown', e => { if (!bench) return; const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0 }; benchDown({ x: e.clientX - r.left, y: e.clientY - r.top }); try { cv.setPointerCapture(e.pointerId); } catch (er) {} });
cv.addEventListener('pointermove', e => { if (!bench) return; const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0 }; bench.ptr.x = e.clientX - r.left; bench.ptr.y = e.clientY - r.top; });
cv.addEventListener('pointerup', () => benchUp()); cv.addEventListener('pointercancel', () => benchUp());
function benchKey(e, down) {
  const b = bench; if (!b) return;
  if (down && e.code === 'Escape') { benchClose(false); return; }
  if (['KeyS', 'KeyT', 'KeyE'].includes(e.code)) b.hold[e.code] = down;
  if (down && /^Digit[1-9]$/.test(e.code) && !b.done) { const p = b.tray[+e.code.slice(5) - 1]; if (p) benchPlace(p); }
}
function questList() {
  const list = [];
  if (originStep === 'lab' && LAB_DOOR) list.push(P.inside && SHOPS[P.inside.k][3] === 'lab'
    ? { id: 'origin', title: 'Field trip: check out the spider exhibit', detail: 'At the back of the lab', pos: INT.labCase, lift: 2, inner: true }
    : { id: 'origin', title: 'Field trip: visit the science lab', detail: 'Your class is touring the lab today', pos: new V3(LAB_DOOR.x, 0, LAB_DOOR.z), lift: 5 });
  if (originStep === 'rest') list.push({ id: 'origin', title: 'Go home and sleep it off', detail: 'Your bed is in your apartment', pos: APT.bedPos, lift: 2.4 });
  if (originStep === 'ned') list.push({ id: 'origin', title: 'Tell Danny what happened', detail: "He's at the desk in your apartment", pos: ned.g.position, lift: 2.6 });
  if (originStep === 'build') list.push({ id: 'origin', title: ['Invent web fluid with Danny', 'Build web-shooters with Danny', 'Sew your suit with Danny'][originBuilt] || 'Build your gear with Danny', detail: `Step ${originBuilt + 1} of 3 at your desk`, pos: ned.g.position, lift: 2.6 });
  if (originStep === 'suit') list.push({ id: 'origin', title: 'Put on your new suit', detail: 'The one you and Danny made, in your closet', pos: APT.rackPos, lift: 2.6 });
  if (sneak && sneak.stage !== 'escape') {
    const inSchool = P.inside && SHOPS[P.inside.k][3] === 'school';
    if (sneak.stage === 'fight') list.push({ id: 'sneak', title: sneak.missed ? 'Stop the robbery' : `Stop the robbery (${fmtT(sneak.t)})`, detail: `${sneak.c.thugs.filter(t => !t.down).length} robbers left. Then back to class`, pos: sneak.c.pos, lift: 6 });
    else list.push({ id: 'sneak', title: `Sneak back into class (${fmtT(sneak.t)})`, detail: 'Before the bell rings', pos: inSchool ? CR.seat : new V3(SCHOOL_DOOR.x, 0, SCHOOL_DOOR.z), lift: inSchool ? 2 : 5, inner: inSchool });
  } else if (sneak) {
    const room = P.inside && SHOPS[P.inside.k][3] === 'school' ? schoolRoom(P.pos) : 'class';
    list.push({ id: 'sneak', title: 'Sneak out the bathroom window', detail: 'The front doors are guarded', pos: room === 'class' ? CR.door : room === 'bath' ? SCH.window : SCH.bathDoor, lift: 2, inner: true });
  }
  if (SCHOOL_DOOR && classDay !== dayNum && schoolHours() && !sneak) {
    const inSchool = P.inside && SHOPS[P.inside.k][3] === 'school';
    const isPe = todaysClass() === 'pe';
    list.push({ id: 'school', title: dayT < 0.375 ? `Get to ${subj().name} by 9:00 AM` : `You're late for ${subj().name}!`, detail: isPe ? `${PE_NAMES[peAct()]} in the school gym` : `Room ${CR.num} with ${CR.tname}. Bring your notebook`,
      pos: inSchool ? (isPe ? SCH.coach.g.position : CR.seat) : new V3(SCHOOL_DOOR.x, 0, SCHOOL_DOOR.z), lift: inSchool ? 2.6 : 5, inner: inSchool });
  }
  preQuest(list);
  { const h = hwTodo(); if (h) list.push({ id: 'hw', title: `Do your ${SUBJECT_NAMES[h.k]} homework`, detail: 'At your desk at home, or the school library', pos: HW_DESK, lift: 2.4 });
    else if (homework.some(x => x.done && !x.turned)) list.push({ id: 'hw', title: 'Turn in your homework', detail: 'Next class at school', pos: P.inside && SHOPS[P.inside.k][3] === 'school' ? CR.seat : new V3(SCHOOL_DOOR.x, 0, SCHOOL_DOOR.z), lift: 4, inner: !!(P.inside && SHOPS[P.inside.k][3] === 'school') }); }
  if (baronStep === 'ned') list.push({ id: 'baron', title: 'Danny found something', ...nedWhere() });
  if (spy && baronStep === 'tail') list.push({ id: 'baron', title: 'Tail the van', detail: "Stay high and don't get too close", pos: spy.S, lift: 4 });
  if (spy && baronStep === 'listen') list.push({ id: 'baron', title: 'Eavesdrop at the warehouse', detail: 'From a roof, close enough to hear', pos: spy.S, lift: 4 });
  if (baron && baronStep === 'spy') list.push({ id: 'baron', title: "Spy on the Baron's meeting", detail: 'From a rooftop. Do NOT fight', pos: baron.S, lift: 6 });
  if (baron && baronStep === 'raid') list.push({ id: 'baron', title: "Stop the Baron's shipment", detail: 'At the docks', pos: baron.S, lift: 6 });
  if (baron && baronStep === 'fight') list.push({ id: 'baron', title: "Beat the Baron's goons", detail: `${baron.c.thugs.filter(t => !t.down).length} left`, pos: baron.S, lift: 6 });
  const inSch = !!(P.inside && SHOPS[P.inside.k][3] === 'school'), schoolPos = p => inSch ? p : new V3(SCHOOL_DOOR.x, 0, SCHOOL_DOOR.z);
  if (storyStep === 'meet') list.push({ id: 'story', title: 'The new student', detail: 'Someone new at the lockers in the school hallway', pos: schoolPos(maya.g.position), lift: inSch ? 2.6 : 5, inner: inSch });
  if (storyStep === 'photo') list.push({ id: 'story', title: 'Front page photo', detail: suitOn ? `Maya is waiting at the park · ${hearts()}` : 'Maya wants the spider, not you. Suit up first', pos: PARK, lift: 3 });
  if (storyStep === 'date') list.push({ id: 'story', title: 'Pizza with Maya', detail: suitOn ? 'Change out of your suit first! (closet or school stall)' : `${SHOPS[DATE_DOOR.k][0]} · ${hearts()}`, pos: new V3(DATE_DOOR.x, 0, DATE_DOOR.z), lift: 5 });
  if (storyStep === 'ambush' && story.c) list.push({ id: 'story', title: "Save Maya's dad", detail: `${story.c.thugs.filter(t => !t.down).length} of the Baron's goons`, pos: story.S, lift: 6 });
  if (storyStep === 'apology') list.push({ id: 'story', title: 'Make it up to Maya', detail: suitOn ? 'Go as yourself, no suit. She is at the park' : `She is at the park · ${hearts()}`, pos: PARK, lift: 3 });
  if (storyStep === 'tower' && story.c) {
    const G = story.gang, inG = !!(P.inside && P.inside.gang);
    if (story.climbed || !G) list.push({ id: 'story', title: 'Rescue Maya from Crown Tower', detail: story.fight ? 'Beat the Baron!' : 'Get to the roof', pos: new V3(story.cx, story.y, story.cz), lift: 8, noMarker: !!story.fight });
    else if (inG) { const left = G.c ? G.c.thugs.filter(t => !t.down).length : 0, last = G.f >= GT_FLOORS.length - 1;
      const near = G.cleared || !G.c ? null : G.c.thugs.filter(t => !t.down).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0];
      list.push({ id: 'story', title: `Crown Tower · Floor ${G.f + 1}/${GT_FLOORS.length}`, detail: G.cleared ? (last ? 'Floor clear! The roof door is open' : 'Floor clear! Take the stairs up') : `${GT_FLOORS[G.f].name}: ${left} goon${left === 1 ? '' : 's'} left (the marker shows the nearest)`, pos: near ? near.pos : gtStair(G.f), lift: near ? 2.6 : 3, inner: true }); }
    else list.push({ id: 'story', title: 'Rescue Maya from Crown Tower', detail: `The Baron's gang tower. The roof is netted off: break in the front doors and fight up ${GT_FLOORS.length} floors`, pos: new V3(G.door.x + G.door.nx * 2, 0, G.door.z + G.door.nz * 2), lift: 5 });
  }
  act2Quest(list, inSch, schoolPos);
  if (storyStep === 'mission') missionQuest(list);
  breakQuest(list); sideQuest(list);
  if (storyStep === 'loss') list.push({ id: 'story', title: 'Get home. NOW.', detail: 'The Collector is at your building. Your mom is home!', pos: APT.doorOut, lift: 3 });
  if (storyStep === 'may') list.push({ id: 'story', title: 'Go home', detail: 'Aunt Rose is waiting for you in your apartment', pos: mayFig.g.position, lift: 2.6 });
  if (storyStep !== 'may' && !mayS.met && mayVisiting()) list.push({ id: 'may', title: 'Say hi to Aunt Rose', detail: 'She is visiting your apartment', pos: mayFig.g.position, lift: 2.6 });
  if (storyStep === 'finale') list.push({ id: 'story', title: 'Meet Maya at the park', detail: suitOn ? 'Lose the suit. Just the two of you' : `Just the two of you · ${hearts()}`, pos: PARK, lift: 3 });
  if (originStep === 'fight' && fight) list.push({ id: 'origin', title: 'First patrol: stop the mugging', detail: 'Danny heard it on the scanner. Close to home', pos: fight.S, lift: 6 });
  if (customWP) list.push({ id: 'wp', title: 'Reach your waypoint', detail: 'Set on the map', pos: customWP, lift: 5 });
  if (P.nedFood) list.push({ id: 'ned', title: 'Bring the food to Danny', ...nedWhere() });
  else if (nedQuest === 'active') {
    const r = nearestRestaurant();
    if (r) list.push({ id: 'ned', title: 'Get food to go for Danny', detail: `Nearest: ${SHOPS[r.k][0]}. Ask for something to go`, pos: new V3(r.x, 0, r.z), lift: 5 });
  }
  const c = crimesOn() ? nearestCrime() : null;
  if (c) {
    const left = c.thugs.filter(t => !t.down).length;
    list.push({ id: 'crime', title: `${baronStep === 'done' ? "Take down the Baron's crew" : 'Stop the crimes'} (${crimesDone}/${crimes.length})`, detail: `Nearest one: ${left} thug${left === 1 ? '' : 's'}`, pos: c.pos, lift: 7, crime: c });
  }
  if (ringsState === 'todo' && ringObjs.length) { const r = ringObjs.find(x => !x.done); if (r) list.push({ id: 'rings', title: `(Optional) Hero training: rings ${ringObjs.filter(x => x.done).length}/6`, detail: 'Danny set up a course over the city. Totally optional', pos: r.p, lift: 0 }); }
  // story quests come first; class, homework and errands are side quests underneath
  const SIDE = ['school', 'hw', 'may', 'ned', 'crime', 'rings', 'break', 'sidejob'];
  for (const q of list) q.side = SIDE.includes(q.id);
  return list.filter(q => !q.side).concat(list.filter(q => q.side));
}
function activeQuest(list) { return (tracked !== 'auto' && list.find(q => q.id === tracked)) || list[0] || null; }

// 3D marker: a spinning gem and a light beam over the target
const wpMarker = new THREE.Group();
const wpGem = new THREE.Mesh(new THREE.OctahedronGeometry(1.3), new THREE.MeshBasicMaterial({ color: 0x2ad1ff }));
const wpBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 500, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x2ad1ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
wpBeam.position.y = 250; wpMarker.add(wpGem); wpMarker.add(wpBeam); wpMarker.visible = false; scene.add(wpMarker);

// static map picture of the city, 1 px per metre
const MAP_W = N * PITCH, MAP_PAD = 40;
const mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = MAP_W;
{
  const g = mapImg.getContext('2d');
  g.fillStyle = '#3a3f4c'; g.fillRect(0, 0, MAP_W, MAP_W);
  for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
    g.fillStyle = '#596073'; g.fillRect(bx * PITCH + STREET / 2 - 2.2, bz * PITCH + STREET / 2 - 2.2, BLOCK + 4.4, BLOCK + 4.4);
  }
  for (const [x0, z0, pondHere] of parkBlocks) {
    g.fillStyle = '#4f8a3c'; g.fillRect(x0 + HALF - 1, z0 + HALF - 1, BLOCK + 2, BLOCK + 2);
    if (pondHere) { g.fillStyle = '#2f6f9a'; g.beginPath(); g.arc(x0 + HALF + BLOCK / 2, z0 + HALF + BLOCK / 2, 8, 0, Math.PI * 2); g.fill(); }
  }
  for (const b of buildings) {
    if (b.y0 > 50) continue;
    const t = clamp(b.h / 180, 0, 1);
    g.fillStyle = `rgb(${110 + t * 110 | 0},${118 + t * 106 | 0},${140 + t * 96 | 0})`;
    g.fillRect(b.minX + HALF, b.minZ + HALF, b.maxX - b.minX, b.maxZ - b.minZ);
  }
}
const mini = $('mini'), miniCtx = mini.getContext('2d');
function drawHouse(g, x, y, s) {
  g.fillStyle = '#ffc24d'; g.strokeStyle = '#05071a'; g.lineWidth = Math.max(1, s * 0.18);
  g.beginPath(); g.moveTo(x - s, y); g.lineTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x + s * 0.7, y); g.lineTo(x + s * 0.7, y + s * 0.8);
  g.lineTo(x - s * 0.7, y + s * 0.8); g.lineTo(x - s * 0.7, y); g.closePath(); g.fill(); g.stroke();
}
function drawGem(g, x, y, s, color = '#2ad1ff') {
  g.fillStyle = color; g.strokeStyle = '#05071a'; g.lineWidth = Math.max(1, s * 0.25);
  g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.75, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.75, y); g.closePath(); g.fill(); g.stroke();
}
function drawArrow(g, x, y, s, rot) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = '#e3262f'; g.strokeStyle = '#eef1ff'; g.lineWidth = Math.max(1, s * 0.2);
  g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.7, s * 0.8); g.lineTo(0, s * 0.4); g.lineTo(-s * 0.7, s * 0.8); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function drawMini(q) {
  const S = mini.width, R = S / 2, u = S / 160, z = 0.75 * u, g = miniCtx;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S);
  g.save(); g.beginPath(); g.arc(R, R, R - 1, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#1d3a55'; g.fillRect(0, 0, S, S);
  g.translate(R, R); g.rotate(yaw); g.scale(z, z); g.translate(-(P.pos.x + HALF), -(P.pos.z + HALF));
  g.drawImage(mapImg, 0, 0);
  for (const c of crimes) if (!c.done && crimesOn()) { g.fillStyle = '#e3262f'; g.beginPath(); g.arc(c.pos.x + HALF, c.pos.z + HALF, 5 * u / z, 0, Math.PI * 2); g.fill(); }
  g.restore();
  // markers that stay upright and stick to the rim when far away
  const toMini = (x, zz) => {
    const dx = (x - P.pos.x) * z, dz = (zz - P.pos.z) * z, c = Math.cos(yaw), s = Math.sin(yaw);
    let mx = dx * c - dz * s, my = dx * s + dz * c; const L = Math.hypot(mx, my), lim = R - 10 * u;
    if (L > lim) { mx *= lim / L; my *= lim / L; }
    return [R + mx, R + my];
  };
  const [hx, hy] = toMini(APT.rackPos.x, APT.rackPos.z); drawHouse(g, hx, hy, 7 * u);
  if (q) { const [qx, qy] = toMini(q.pos.x, q.pos.z); drawGem(g, qx, qy, 8 * u); }
  drawArrow(g, R, R, 8 * u, 0);
  g.strokeStyle = 'rgba(238,241,255,.6)'; g.lineWidth = 2 * u; g.beginPath(); g.arc(R, R, R - 1, 0, Math.PI * 2); g.stroke();
}
let mapFit = null;
function drawMap() {
  const c = $('mapCanvas'), g = c.getContext('2d'), S = c.width, E = MAP_W + MAP_PAD * 2, sc = S / E;
  const at = (x, z) => [(x + HALF + MAP_PAD) * sc, (z + HALF + MAP_PAD) * sc];
  mapFit = { sc, E };
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#1d3a55'; g.fillRect(0, 0, S, S);
  g.drawImage(mapImg, MAP_PAD * sc, MAP_PAD * sc, MAP_W * sc, MAP_W * sc);
  const u = S / 600;
  for (const cr of crimes) if (!cr.done && crimesOn()) {
    const [x, y] = at(cr.pos.x, cr.pos.z);
    g.fillStyle = '#e3262f'; g.strokeStyle = '#eef1ff'; g.lineWidth = 2 * u;
    g.beginPath(); g.arc(x, y, 7 * u, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  const q = activeQuest(questList());
  if (customWP) { const [x, y] = at(customWP.x, customWP.z); drawGem(g, x, y, 10 * u, '#9ff0ff'); }
  if (q) { const [x, y] = at(q.pos.x, q.pos.z); g.strokeStyle = '#2ad1ff'; g.lineWidth = 3 * u; g.beginPath(); g.arc(x, y, 14 * u, 0, Math.PI * 2); g.stroke(); drawGem(g, x, y, 9 * u); }
  { const [x, y] = at(APT.rackPos.x, APT.rackPos.z); drawHouse(g, x, y, 10 * u); }
  { const [x, y] = at(P.pos.x, P.pos.z); drawArrow(g, x, y, 11 * u, -yaw); }
  g.fillStyle = 'rgba(238,241,255,.85)'; g.font = `600 ${13 * u}px "Barlow Condensed", sans-serif`; g.textAlign = 'center';
  if (parkBlocks.length) {
    const xs = parkBlocks.map(p => p[0]), zs = parkBlocks.map(p => p[1]);
    const [x, y] = at((Math.min(...xs) + Math.max(...xs) + BLOCK) / 2, (Math.min(...zs) + Math.max(...zs) + BLOCK) / 2);
    g.fillText('PARK', x, y);
  }
}
function renderQuestList() {
  const list = questList(), q = activeQuest(list);
  $('questList').innerHTML = list.length ? list.map(it => {
    const d = Math.round(Math.hypot(it.pos.x - P.pos.x, it.pos.z - P.pos.z));
    return `${it.side && !list[list.indexOf(it) - 1]?.side ? '<li class="qhead">Side quests</li>' : ''}<li><button type="button" class="qbtn ${it.side ? 'side' : ''}" data-id="${it.id}" aria-pressed="${q && q.id === it.id}"><span>${it.side ? '' : '★ '}${it.title}</span><small>${it.detail} · ${d} m</small></button></li>`;
  }).join('') : '<li class="qnone">No quests right now. The city is safe!</li>';
}
function openMap() {
  if (state !== 'play' || dlg.open) return;
  mapOpen = true; for (const k in keys) keys[k] = false;
  $('mapView').hidden = false;
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {}
  const c = $('mapCanvas'), css = c.getBoundingClientRect().width || 600, dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(css * dpr);
  drawMap(); renderQuestList();
}
function closeMap() { mapOpen = false; $('mapView').hidden = true; lock(); }
$('mapCanvas').addEventListener('click', e => {
  if (!mapFit) return;
  const r = $('mapCanvas').getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * mapFit.E - MAP_PAD - HALF, z = (e.clientY - r.top) / r.height * mapFit.E - MAP_PAD - HALF;
  if (customWP && Math.hypot(customWP.x - x, customWP.z - z) < 18) { customWP = null; if (tracked === 'wp') tracked = 'auto'; }
  else if (Math.abs(x) < HALF && Math.abs(z) < HALF) { customWP = new V3(x, surfaceY(x, 400, z), z); tracked = 'wp'; }
  drawMap(); renderQuestList();
});
$('questList').addEventListener('click', e => {
  const b = e.target.closest('.qbtn'); if (!b) return;
  tracked = tracked === b.dataset.id ? 'auto' : b.dataset.id;
  drawMap(); renderQuestList();
});
$('mapClose').addEventListener('click', closeMap);
mini.addEventListener('click', () => openMap());

const projV = new V3();
let lastObj = '';
function updateQuests() {
  const list = questList(), q = activeQuest(list);
  if (customWP && Math.hypot(customWP.x - P.pos.x, customWP.z - P.pos.z) < 8 && Math.abs(customWP.y - P.pos.y) < 12) {
    customWP = null; if (tracked === 'wp') tracked = 'auto'; banner('Waypoint reached'); sfx('trick');
  }
  drawMini(q);
  const objEl = $('obj'), wpEl = $('wp');
  if (!q) { objEl.hidden = true; wpEl.hidden = true; wpMarker.visible = false; return; }
  objEl.hidden = false;
  const dx = q.pos.x - P.pos.x, dz = q.pos.z - P.pos.z, dist = Math.hypot(dx, dz);
  const camA = Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
  let rel = Math.atan2(dx, dz) - camA; while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
  $('arrow').style.transform = `rotate(${-rel * 180 / Math.PI}deg)`;
  const text = P.inside && !q.inner ? `${q.title} · head outside`
    : q.crime && dist < 30 ? `${q.detail.replace('Nearest one: ', '')} left here` : `${q.title} · ${Math.round(dist)} m`;
  if (text !== lastObj) { lastObj = text; $('objText').textContent = text; }
  // world marker
  wpMarker.visible = !P.inside && !cut && !q.noMarker;
  wpMarker.position.set(q.pos.x, q.pos.y, q.pos.z);
  wpGem.position.y = q.lift + Math.sin(time * 2.5) * 0.5; wpGem.rotation.y += 0.04;
  wpBeam.visible = !q.crime;
  // on-screen marker, pinned to the screen edge when the target is off-screen
  if (P.inside || dist < 6) { wpEl.hidden = true; return; }
  projV.set(q.pos.x, q.pos.y + q.lift, q.pos.z).project(camera);
  const W = cv.clientWidth, H = cv.clientHeight, cx = W / 2, cy = H / 2, m = 46;
  let x = (projV.x + 1) / 2 * W, y = (1 - projV.y) / 2 * H;
  const behind = projV.z > 1;
  if (behind) { x = W - x; y = H - y; }
  const ex = x - cx, ey = y - cy;
  const k = Math.min((W / 2 - m) / Math.max(Math.abs(ex), 1e-3), (H / 2 - m) / Math.max(Math.abs(ey), 1e-3));
  if (behind || k < 1) { x = cx + ex * k; y = cy + ey * k; }
  wpEl.style.transform = `translate(${x}px, ${y}px)`; wpEl.hidden = false;
  $('wpDist').textContent = Math.round(dist) + ' m';
}

/* ---------- Input ---------- */
const isTouch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
if (isTouch) $('touch').hidden = false;
const locked = () => document.pointerLockElement === cv;
function lock() {
  if (isTouch || locked() || !cv.requestPointerLock) return;
  try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
document.addEventListener('pointerlockchange', () => { $('hint').hidden = locked() || state !== 'play' || isTouch; });
let lastLook = -9;
const look = (dx, dy, s) => { yaw -= dx * s; pitch = clamp(pitch + dy * s, fp ? -1.35 : -0.35, fp ? 1.4 : 1.25); if (Math.abs(dx) + Math.abs(dy) > 1) lastLook = time; };
let lookId = null, lookX = 0, lookY = 0;
const webDown = () => { if (!P) return; P.webHeld = true; fireWeb(); };
const webUp = () => { if (!P) return; P.webHeld = false; releaseWeb(false); };
cv.addEventListener('pointerdown', e => {
  if (lab && RIG.on) return;
  if (cut && cut.kind === 'shots' && state === 'play') { advanceShot(); return; }
  if (cut && cut.kind === 'hang') { hangTap(e.clientX); return; }
  if (cut && cut.kind === 'build') return;
  if (e.pointerType === 'touch') {
    if (lookId === null) { lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (er) {} }
    return;
  }
  if (state !== 'play') return;
  if (dlg.open || mapOpen || cut || phoneOpen || lecture || lab) return;
  if (pe) { pePress('Click'); return; }
  if (!locked()) lock();
  if (e.button === 0) webDown();
  else if (e.button === 2) attackDown();
});
cv.addEventListener('pointermove', e => {
  if (lab && RIG.on) return;
  if (e.pointerType === 'touch') {
    if (e.pointerId === lookId) { look(e.clientX - lookX, e.clientY - lookY, 0.006); lookX = e.clientX; lookY = e.clientY; }
    return;
  }
  if (locked() || e.buttons) look(e.movementX || 0, e.movementY || 0, 0.0024);
});
cv.addEventListener('pointerup', e => {
  if (e.pointerId === lookId) lookId = null;
  if (e.pointerType !== 'touch' && e.button === 0 && !keys.e) webUp();
  if (e.pointerType !== 'touch' && e.button === 2) attackUp();
});
cv.addEventListener('pointercancel', e => { if (e.pointerId === lookId) lookId = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());

const KEYMAP = { KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', ArrowLeft: 'a', KeyD: 'd', ArrowRight: 'd', ShiftLeft: 'shift', ShiftRight: 'shift', KeyC: 'c', KeyT: 't' };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') { if (e.code === 'Escape') e.target.blur(); return; }
  // Esc (or N, for browsers that keep Esc for themselves) frees the mouse without leaving full screen
  if ((e.code === 'Escape' || e.code === 'KeyN') && locked()) document.exitPointerLock();
  if (e.code === 'KeyO' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { toggleFullscreen(); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (state !== 'play') {
    if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && (state === 'title' || !$('over').hidden)) start();
    return;
  }
  if (cut && cut.kind === 'hang') { if (!e.repeat) hangKey(e); e.preventDefault && e.preventDefault(); return; }
  if (cut && cut.kind === 'build') { if (!e.repeat) benchKey(e, true); e.preventDefault && e.preventDefault(); return; }
  if (cut) { if (['Escape', 'KeyX'].includes(e.code)) endCutscene(); else if (['Space', 'Enter'].includes(e.code) && !e.repeat) { if (cut.kind === 'shots') advanceShot(); else endCutscene(); } return; }
  if (pe) { if (!e.repeat) pePress(e.code); e.preventDefault && e.preventDefault(); return; }
  if (mapOpen) { if (e.code === 'KeyM' || e.code === 'Escape') closeMap(); return; }
  if (designer) { if (e.code === 'Escape') smClose(false); return; }
  if (act) { actKey(e); return; }
  if (lab) { labKey(e); return; }
  if (phoneOpen) { phoneKey(e); return; }
  if (lecture) return;
  if (dance) { if (!e.repeat) danceKey(e.code); e.preventDefault && e.preventDefault(); return; }
  if (e.code === 'KeyP' && !dlg.open && !pe) { openPhone(); return; }
  if (!dlg.open && /^Digit[1-5]$/.test(e.code) && !e.repeat) { useGadget(+e.code.slice(5)); return; }
  if (e.code === 'KeyM' && !dlg.open) { openMap(); return; }
  if (dlg.open) {
    if (/^Digit[1-9]$/.test(e.code)) pick(+e.code.slice(5) - 1);
    else if (e.code === 'Escape') closeDlg();
    return;
  }
  if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = true;
  if (e.repeat) return;
  if (e.code === 'Space') jump();
  if (e.code === 'KeyE') { keys.e = true; webDown(); }
  if (e.code === 'KeyF') attackDown();
  if (e.code === 'KeyB') focusHeal();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { P.rollBuf = 0.35; if (inCombat()) dodge(); }
  if (e.code === 'KeyR') webShot();
  if (e.code === 'KeyQ') zip();
  if (e.code === 'KeyC') stick();
  if (e.code === 'KeyV') setView(!fp);
  if (e.code === 'KeyZ') startSling();
  if (e.code === 'KeyH') webYank();
  if (e.code === 'KeyY') webSwingThrow();
  if (e.code === 'KeyK') finisher();
  if (e.code === 'KeyX') { if (nearDoor) useDoor(); else dive(); }
  if (e.code === 'KeyU') { toggleMask(); return; }
  if (e.code === 'KeyG' && !suitOn) banner(originStep === 'done' ? 'Your suit is hanging in your closet.' : "You don't have a suit yet.");
  else if (e.code === 'KeyG') { const i = SUITS.findIndex(s => s.id === suitId); banner('Suit: ' + applySuit(SUITS[(i + 1) % SUITS.length].id).name); }
});
addEventListener('keyup', e => {
  if (pe) peRelease(e.code);
  if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
  if (e.code === 'KeyE') { keys.e = false; webUp(); }
  if (e.code === 'KeyZ') releaseSling();
  if (e.code === 'KeyF') attackUp();
  if (bench) benchKey(e, false);
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (P) P.chargeAt = -1; });
// stick only on purpose: press C near a wall (buffered briefly), press again to let go
function stick() {
  if (P.wall) { P.wall = null; P.wallCd = 0.4; sfx('whoosh'); }
  else P.stickT = 0.4;
}
function jump() {
  if (pe) { pePress('Space'); return; }
  if (senseNow && state === 'play' && !cut) {
    senseNow = false; hitstop = 0.3; P.counter = 2; P.invul = Math.max(P.invul, 0.6); addFocus(0.5);
    pop('PERFECT DODGE!'); sfx('trick');
  }
  if (P.wall) {
    const n = P.wall.n;
    const w = P.wall; P.vel.set(n.x * 15, 14, n.z * 15); sfx('whoosh');
    if (w.run === 'side') P.vel.addScaledVector(w.rd, w.speed * 0.8);
    else if (w.run === 'up') P.vel.y += 8;
    P.wall = null; P.wallCd = 0.35;
  } else if (P.web) { releaseWeb(false); P.vel.y += 6; P.webHeld = false; }
  else if (P.onGround) { P.vel.y = hasPowers() ? 17 : 10; P.onGround = false; }
  else doTrick();
}
// air tricks: Space in mid-air, direction picks the trick
const TRICKS = {
  front: { name: 'Front flip', dur: 0.55, pts: 150 },
  back: { name: 'Backflip', dur: 0.55, pts: 150 },
  side: { name: 'Side flip', dur: 0.6, pts: 200 },
  spin: { name: 'Corkscrew', dur: 0.75, pts: 250 }
};
function dive() {
  if (state !== 'play' || P.onGround || P.web || P.wall) return;
  if (P.dive) { P.dive = false; return; }
  if (P.vel.y > 4) return;
  P.dive = true; P.trick = null;
}
// catapult: hold Z on the ground or a wall, two webs pull you back, let go to launch
const slingMeshes = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), webMat); m.visible = false; scene.add(m); return m; });
function startSling() {
  if (state !== 'play' || P.sling || cut || dlg.open) return;
  if (!webReady(3)) return;
  if (!(P.onGround || P.wall)) { banner('Catapult from the ground or a wall'); return; }
  const back = camFwd().negate(), side = new V3(back.z, 0, -back.x), base = P.pos.clone().addScaledVector(back, 7);
  P.sling = { t: 0, a: [base.clone().addScaledVector(side, 3.2).setY(P.pos.y + 2.4), base.clone().addScaledVector(side, -3.2).setY(P.pos.y + 2.4)] };
  if (P.web) { P.web = null; webMesh.visible = false; }
  sfx('thwip');
}
function releaseSling() {
  if (!P.sling) return;
  const k = clamp(P.sling.t / 1.1, 0.2, 1); P.sling = null;
  for (const m of slingMeshes) m.visible = false;
  camera.getWorldDirection(camDir);
  const d = camDir.clone(); d.y = Math.max(d.y + 0.25, 0.3); d.normalize();
  if (P.wall) { d.addScaledVector(P.wall.n, 0.6).normalize(); P.wall = null; P.wallCd = 0.4; }
  P.vel.copy(d).multiplyScalar(38 + 42 * k); P.onGround = false;
  shake = 0.35 * k; burst(P.pos, 14, 8, 0xeef1ff); sfx('whoosh'); sfx('thwip');
  if (k > 0.95) banner('Full power catapult!');
}
function doTrick() {
  if (P.trick || P.onGround || P.wall || P.web || !hasPowers()) return;
  P.dive = false;
  const { f, r } = inputAxes();
  const type = f > 0.3 ? 'front' : f < -0.3 ? 'back' : Math.abs(r) > 0.3 ? 'side' : 'spin';
  P.trick = { type, t: 0, dir: r < 0 ? -1 : 1, ...TRICKS[type] };
  P.vel.y = Math.max(P.vel.y, 0) + 6;
  sfx('whoosh');
}
$('start').addEventListener('click', start);
// the save picker on the title screen
const profLabel = p => !p.name ? 'My game' : `${p.name}${/s$/i.test(p.name) ? "'" : "'s"} game`;
const profRead = (p, k) => { try { return realLS.getItem(profPrefixOf(p.id) + k); } catch (e) { return null; } };
const ACT_OF = { locked: 'Rookie days', meet: 'Act 1: The Baron', photo: 'Act 1: The Baron', reyes: 'Act 1: The Baron', ambush: 'Act 1: The Baron', tower: 'Act 1: The Baron', apology: 'Act 1: The Baron', date: 'Act 1: The Baron', dance: 'Act 1: The Baron',
  fair: 'Act 2: Live Wire', blackout: 'Act 2: Live Wire', coils: 'Act 2: Live Wire', livewire: 'Act 2: Live Wire', chase: 'Act 3: The Collector', nedrescue: 'Act 3: The Collector', collector: 'Act 3: The Collector', loss: 'Act 3: The Collector', may: 'Act 3: The Collector', final: 'Act 3: The Collector', finale: 'Act 3: The Collector', graduation: 'Act 3: The Collector', end: 'Story complete!' };
function profSummary(p) {
  if (profRead(p, 'thwip-origin') !== 'done') return { act: 'Origin story', pct: 2 };
  let st = profRead(p, 'thwip-story') || 'locked', mqS = {}; try { mqS = JSON.parse(profRead(p, 'thwip-mq') || '{}'); } catch (e) {}
  if ((st === 'mission' || st === 'break') && mqS.next) st = mqS.next;
  const order = Object.keys(ACT_OF), i = Math.max(0, order.indexOf(st));
  return { act: ACT_OF[st] || 'Rookie days', pct: Math.round(8 + 92 * i / (order.length - 1)), chapters: Object.values(mqS.done || {}).filter(Boolean).length };
}
const fmtPlay = s => s < 60 ? 'just started' : s < 3600 ? `${Math.round(s / 60)} min played` : `${(s / 3600).toFixed(1)} hr played`;
const fmtAgo = t => { const m = (Date.now() - t) / 60000; return m < 2 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`; };
let profConfirm = null, profEditing = null;
function renderProfiles() {
  const box = $('profList'); if (!box || !box.appendChild) return;
  const esc2 = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cards = [...profMeta.list].sort((a, b) => b.last - a.last).map(p => {
    const S = profSummary(p), on = p.id === profMeta.active, edit = profEditing === p.id;
    return `<div class="pcard${on ? ' on' : ''}">
      ${edit ? `<form class="pform" data-rename="${p.id}"><input class="pname" maxlength="16" value="${esc2(p.name)}" aria-label="Name" required><button class="psmall" type="submit">Save</button></form>` : `<h3>${esc2(profLabel(p))}</h3>`}
      <div class="pact">${S.act}${S.chapters ? ` · ${S.chapters} chapter${S.chapters === 1 ? '' : 's'}` : ''}</div>
      <div class="pbar2"><i style="width:${S.pct}%"></i></div>
      <div class="pmeta">${fmtPlay(p.play || 0)} · last played ${fmtAgo(p.last || p.made)}${on ? ' · <b>loaded</b>' : ''}</div>
      <div class="prow"><button class="go pplay" type="button" data-play="${p.id}">Play</button>
        <button class="psmall" type="button" data-edit="${p.id}">Rename</button>
        <button class="psmall pdel" type="button" data-del="${p.id}">${profConfirm === p.id ? 'Sure? Delete it' : 'Delete'}</button></div></div>`;
  }).join('');
  const add = profMeta.list.length >= 6 ? '' : `<form class="pcard pnew" data-new="1"><h3>+ New game</h3><label class="pmeta" for="pNewName">Who's playing?</label>
    <div class="prow"><input class="pname" id="pNewName" maxlength="16" placeholder="Your name" required><button class="go pplay" type="submit">Start</button></div></form>`;
  box.innerHTML = cards + add;
}
function profPlay(id) {
  const p = profMeta.list.find(x => x.id === id); if (!p) return;
  p.last = Date.now();
  if (id === profMeta.active) { saveProfMeta(); $('profiles').hidden = true; $('profNow').textContent = profLabel(p); return; }
  profMeta.active = id; profMeta.skipOnce = true; saveProfMeta(); location.reload();
}
function profNew(name) {
  name = name.trim().slice(0, 16); if (!name) return;
  const id = 'p' + (++profMeta.n), pre = profPrefixOf(id);
  try { for (const k of profKeysOf(pre)) realLS.removeItem(k); } catch (e) {}
  profMeta.list.push({ id, name, made: Date.now(), last: Date.now(), play: 0 }); profMeta.active = id; profMeta.skipOnce = true; saveProfMeta(); location.reload();
}
function profDelete(id) {
  try { for (const k of profKeysOf(profPrefixOf(id))) realLS.removeItem(k); } catch (e) {}
  profMeta.list = profMeta.list.filter(p => p.id !== id); profConfirm = null;
  if (id === profMeta.active) { profMeta.active = profMeta.list[0] ? profMeta.list[0].id : null; saveProfMeta(); location.reload(); return; }
  saveProfMeta(); renderProfiles();
}
{
  const box = $('profList');
  if (box && box.addEventListener) {
    box.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('button'); if (!b) return;
      if (b.dataset.play) profPlay(b.dataset.play);
      else if (b.dataset.edit) { profEditing = b.dataset.edit; profConfirm = null; renderProfiles(); const i = box.querySelector('[data-rename] input'); if (i) { i.focus(); i.select(); } }
      else if (b.dataset.del) { if (profConfirm === b.dataset.del) profDelete(b.dataset.del); else { profConfirm = b.dataset.del; renderProfiles(); } }
    });
    box.addEventListener('submit', e => {
      e.preventDefault(); const f = e.target, inp = f.querySelector('input');
      if (f.dataset.new) profNew(inp.value);
      else if (f.dataset.rename) { const p = profMeta.list.find(x => x.id === f.dataset.rename), v = inp.value.trim().slice(0, 16); if (p && v) p.name = v; profEditing = null; saveProfMeta(); renderProfiles(); const a = profMeta.list.find(x => x.id === profMeta.active); if (a) $('profNow').textContent = profLabel(a); }
    });
    box.addEventListener('keydown', e => e.stopPropagation());
  }
  $('profSwitch').addEventListener('click', () => { profConfirm = profEditing = null; renderProfiles(); $('profiles').hidden = false; });
  const cur = profMeta.list.find(p => p.id === profMeta.active);
  $('profNow').textContent = cur ? profLabel(cur) : 'No save yet';
  if (profMeta.skipOnce) { profMeta.skipOnce = false; saveProfMeta(); $('profiles').hidden = true; }
  else { renderProfiles(); $('profiles').hidden = false; }
}
let profPlayT = 0;
function profTick(dt) {
  const p = profMeta.list.find(x => x.id === profMeta.active); if (!p) return;
  p.play = (p.play || 0) + dt; profPlayT += dt;
  if (profPlayT > 15) { profPlayT = 0; p.last = Date.now(); saveProfMeta(); }
}
$('cineSkip').addEventListener('click', () => endCutscene());
const syncOriginBtn = () => { $('originBtn').textContent = originDone ? 'Replay the origin story' : 'Skip the origin story'; };
$('originBtn').addEventListener('click', () => {
  originDone = !originDone;
  try { if (originDone) localStorage.setItem('thwip-origin', 'done'); else localStorage.removeItem('thwip-origin'); } catch (e) {}
  if (!originDone) forgetCustomGear();
  syncOriginBtn(); reset(); if (originDone) setSuitOn(true);
});
// starting over: forget suits and web-shooters you made in an earlier game
function forgetCustomGear() {
  for (let i = SUITS.length - 1; i >= 0; i--) if (SUITS[i].id.startsWith('my')) { delete SUIT_STYLE[SUITS[i].id]; SUITS.splice(i, 1); }
  mySuits.length = 0; saveMySuits(); try { localStorage.removeItem('thwip-suit'); } catch (e) {}
  suitId = 'classic'; applySuit('classic'); if (typeof renderSuitList === 'function') renderSuitList();
  gear.look = Object.assign({}, SH_DEFAULT); saveGear(); applyShooterLook();
}
syncOriginBtn();
$('prompt').addEventListener('click', () => useDoor());
$('again').addEventListener('click', start);

{
  const stick = $('stick'), knob = $('knob'); let sid = null;
  const move = e => {
    const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    joy.x = dx; joy.y = -dy; knob.style.transform = `translate(${dx * 36}px,${dy * 36}px)`;
  };
  stick.addEventListener('pointerdown', e => { sid = e.pointerId; try { stick.setPointerCapture(sid); } catch (er) {} move(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); });
  const end = e => { if (e.pointerId === sid) { sid = null; joy.x = joy.y = 0; knob.style.transform = ''; } };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const btn = (id, down, up) => {
    const el = $(id);
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); if (state === 'play') down(); });
    const u = () => { if (!el.classList.contains('on')) return; el.classList.remove('on'); if (up && state === 'play') up(); };
    el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('pointerleave', u);
  };
  btn('tWeb', webDown, webUp);
  btn('tJump', jump);
  btn('tHit', attackDown, attackUp);
  btn('tDodge', () => { P.rollBuf = 0.35; dodge(); });
  btn('tHeal', focusHeal);
  btn('tZip', zip);
  btn('tStick', stick);
  btn('tSling', startSling, releaseSling);
  btn('tYank', webYank);
  btn('tFin', finisher);
}

/* ---------- Sound ---------- */
let AC = null, muted = false;
try { muted = localStorage.getItem('thwip-muted') === '1'; } catch (e) {}
const muteBtn = $('mute');
const syncMute = () => { muteBtn.textContent = muted ? 'Sound off' : 'Sound on'; muteBtn.setAttribute('aria-pressed', String(muted)); };
syncMute();
const syncMusic = () => { $('musicBtn').textContent = musicOn ? 'Music on' : 'Music off'; };
syncMusic();
$('musicBtn').addEventListener('click', () => { musicOn = !musicOn; syncMusic(); audio(); try { localStorage.setItem('thwip-music', musicOn ? '1' : '0'); } catch (e) {} $('musicBtn').blur(); });
muteBtn.addEventListener('click', () => { muted = !muted; syncMute(); audio(); try { localStorage.setItem('thwip-muted', muted ? '1' : '0'); } catch (e) {} muteBtn.blur(); });
/* ---------- Voice lines: recorded audio files that play at story moments ---------- */
const VOICES = { spiderbite: 'voices/spiderbite.mp4', wakingup: 'voices/wakingup.mp4', talkingwithned: 'voices/talkingwithned.mp4' };
let voiceNow = null;
function playVoice(id) {
  if (muted || !VOICES[id] || typeof Audio === 'undefined') return;
  try { if (voiceNow) voiceNow.pause(); voiceNow = new Audio(VOICES[id]); voiceNow.volume = 1; const pr = voiceNow.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
}
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
  if (AC.state === 'suspended') AC.resume();
}
function noise(dur, f0, f1, q, vol) {
  const t = AC.currentTime, n = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = AC.createBufferSource(); s.buffer = buf;
  const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
  bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(bp).connect(g).connect(AC.destination); s.start(t);
}
function tone(f0, f1, dur, type, vol) {
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
}
function sfx(k) {
  if (muted || !AC) return;
  if (k === 'thwip') { noise(0.16, 5200, 900, 3, 0.55); tone(1500, 380, 0.09, 'triangle', 0.08); }
  else if (k === 'miss') noise(0.1, 1500, 400, 2, 0.25);
  else if (k === 'punch') { noise(0.08, 1400, 300, 1.2, 0.9); tone(160, 50, 0.14, 'sine', 0.6); noise(0.03, 4000, 3000, 2, 0.4); }
  else if (k === 'kick') { noise(0.2, 900, 80, 1, 1); tone(120, 35, 0.25, 'sine', 0.7); noise(0.04, 3500, 2500, 2, 0.45); }
  else if (k === 'whoosh') noise(0.22, 500, 2600, 0.8, 0.22);
  else if (k === 'hurt') tone(300, 90, 0.25, 'sawtooth', 0.18);
  else if (k === 'shot') { noise(0.08, 2500, 600, 1, 0.5); }
  else if (k === 'splat') noise(0.15, 1800, 500, 2, 0.4);
  else if (k === 'trick') { tone(660, 990, 0.1, 'square', 0.07); setTimeout(() => AC && tone(990, 1320, 0.1, 'square', 0.07), 90); }
  else if (k === 'stick') noise(0.06, 1200, 800, 3, 0.2);
  else if (k === 'bell') { for (let i = 0; i < 6; i++) setTimeout(() => AC && tone(1250, 1250, 0.09, 'square', 0.05), i * 110); }
  else if (k === 'scanner') { noise(0.5, 2600, 1800, 0.6, 0.25); for (let i = 0; i < 3; i++) setTimeout(() => AC && tone(880, 880, 0.07, 'square', 0.05), 520 + i * 140); }
  else if (k === 'buzz') { tone(180, 180, 0.12, 'square', 0.06); setTimeout(() => AC && tone(180, 180, 0.12, 'square', 0.06), 180); }
  else if (k === 'caught') { tone(520, 260, 0.35, 'sawtooth', 0.12); }
  else if (k === 'munch') noise(0.09, 500 + Math.random() * 300, 200, 2, 0.5);
  else if (k === 'land') { tone(90, 40, 0.18, 'sine', 0.5); noise(0.12, 400, 120, 1, 0.4); }
  else if (k === 'win') { tone(520, 520, 0.12, 'square', 0.08); setTimeout(() => AC && tone(780, 780, 0.2, 'square', 0.08), 120); }
}

/* ---------- Loop ---------- */
reset();
const cross = $('cross'), spdEl = $('spd');
let last = performance.now();
let hiQ = !isTouch;
try { const q = localStorage.getItem('thwip-gfx'); if (q) hiQ = q === 'high'; } catch (e) {}
function applyQuality() {
  moonLight.castShadow = hiQ;
  renderer.setPixelRatio(Math.min(hiQ ? 2 : 1.25, window.devicePixelRatio || 1)); resize();
  $('gfx').textContent = hiQ ? 'High graphics' : 'Fast graphics';
}
$('gfx').addEventListener('click', () => {
  hiQ = !hiQ; applyQuality();
  try { localStorage.setItem('thwip-gfx', hiQ ? 'high' : 'fast'); } catch (e) {}
  $('gfx').blur();
});
applyQuality();
$('view').addEventListener('click', () => { setView(!fp); $('view').blur(); });
/* ---------- Full screen ---------- */
const fsRoot = document.documentElement;
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsOK = !!(fsRoot.requestFullscreen || fsRoot.webkitRequestFullscreen);
const fsBtns = [...document.querySelectorAll('.fsToggle')];
const fsLabel = t => fsBtns.forEach(b => { b.textContent = t; });
// Some embedded previews refuse full screen: say so instead of doing nothing
function fsFail() {
  fsLabel('Full screen blocked here');
  if (state === 'play') banner('Full screen is blocked here. Open the game in its own browser tab.');
  setTimeout(fsSync, 3000);
}
function toggleFullscreen() {
  if (!fsOK) { fsFail(); return; }
  try {
    if (fsEl()) { const r = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (r && r.catch) r.catch(() => {}); }
    else {
      const r = (fsRoot.requestFullscreen || fsRoot.webkitRequestFullscreen).call(fsRoot, { navigationUI: 'hide' });
      if (r && r.then) r.then(() => { if (state === 'play' && !isTouch && !dlg.open && !mapOpen && !cut && !phoneOpen && !lab) lock(); }, fsFail).catch(() => {});
    }
  } catch (e) { fsFail(); }
}
// In full screen, ask the browser to send Esc to the game (Chrome and Edge; holding Esc still leaves full screen)
function fsKeepEsc() {
  const kb = navigator.keyboard;
  if (!kb || !kb.lock) return;
  try { if (fsEl()) kb.lock(['Escape']).catch(() => {}); else kb.unlock(); } catch (e) {}
}
const fsSync = () => { fsKeepEsc(); fsLabel(fsEl() ? 'Exit full screen (O)' : 'Full screen (O)'); setTimeout(resize, 50); };
document.addEventListener('fullscreenchange', fsSync);
document.addEventListener('webkitfullscreenchange', fsSync);
fsBtns.forEach(b => {
  if (!fsOK) b.hidden = true;
  b.addEventListener('click', () => { toggleFullscreen(); b.blur(); });
});
setView(fp);
function frame(now) {
  let dt = Math.min(0.033, (now - last) / 1000); last = now;
  time += dt;
  if (hitstop > 0) { hitstop -= dt; dt *= 0.08; }
  if (state === 'play') { for (let i = 0; i < 3 && state === 'play' && !dlg.open && !mapOpen && !cut && !phoneOpen && !lecture && !dance && !lab; i++) update(dt / 3); hud(); updateDoors(); }
  else if (!$('prompt').hidden) { $('prompt').hidden = true; lastPrompt = ''; }
  else { if (state === 'title') yaw += dt * 0.08; updateThugs(dt); }
  updateWorld(dt); updateNed(dt);
  poseHero(dt); if (phoneOpen) { hero.L.armR.rotation.set(-1.35, 0, -0.45); hero.L.armL.rotation.set(-0.4, 0, 0); } if (cut) updateCutscene(dt); else if (lecture) updateLecture(dt); else if (dance) updateDance(dt); else if (lab && RIG.on) potCam(); else if (designer) designerCam(); else updateCamera(dt);
  if (state === 'play' && originStep === 'fight' && fight && !fight.started && !cut && !P.inside && !fading && Math.hypot(P.pos.x - fight.S.x, P.pos.z - fight.S.z) < 38 && P.pos.y < 60) fightIntro();
  if (state === 'play' && originStep === 'lab' && !cut && !labTrip && !P.inside && !fading && P.onGround && P.pos.y < 3) { labTrip = true; startTravel('toLab'); }
  if (state === 'play') updateSchool(dt);
  if (state === 'play') updateStory(dt);
  if (state === 'play') updateGang(dt);
  if (state === 'play') updatePre(dt);
  if (state === 'play') updatePhone(dt);
  updateMusic(dt);
  if (state === 'play' && ((time * 4) | 0) !== (((time - dt) * 4) | 0)) { syncGear(); renderGadgets(); }
  if (state === 'play' && !cut && !dlg.open && !lab && !phoneOpen) updateGadgets(dt);
  if (lab && lab.pot) updatePotion(dt);
  if (phoneOpen && ((time * 2) | 0) !== ((time - dt) * 2 | 0)) $('phoneTime').textContent = clockText();
  if (phoneOpen && phoneView === 'shorts') drawShort(dt);
  if (state === 'play' && pe && !cut && !dlg.open) updatePE(dt);
  if (state === 'play' && P.inside && SHOPS[P.inside.k][3] === 'school' && CR.board && CR.boardDay !== dayNum) { CR.boardDay = dayNum; drawBoard(); }
  if (state === 'play' && baronStep === 'spy' && baron && !cut && !P.inside && !fading && !dlg.open && Math.hypot(P.pos.x - baron.S.x, P.pos.z - baron.S.z) < 48 && P.pos.y < 150) {
    if (SPY_HIGH()) baronIntro(); else if (!baron.warned) { baron.warned = true; banner('Get up on a roof so they cannot see you!'); }
  }
  if (state === 'play' && baronStep === 'raid' && baron && !cut && !P.inside && !fading && !dlg.open && Math.hypot(P.pos.x - baron.S.x, P.pos.z - baron.S.z) < 40 && P.pos.y < 150) raidIntro();
  if (state === 'play') { updateDistrict(dt); updateMay(); profTick(dt); }
  if (P) updateMask(dt);
  if (state === 'play' && storyStep === 'mission' && !cut && !P.inside) missionUpdate(dt);
  if (state === 'play' && !cut) { updateBreak(dt); if (!P.inside) sideUpdate(dt); else if (!sj) { sjCd -= dt; sideEnsure(false); } }
  if (state === 'play' && storyStep === 'loss' && story.lossAt && !story.started && !cut && !P.inside && !fading && !dlg.open && Math.hypot(P.pos.x - story.lossAt.x, P.pos.z - story.lossAt.z) < 45 && P.pos.y < 80) lossScene();
  if (state === 'play' && spy && !cut && !dlg.open && !P.inside && !fading && !phoneOpen) updateSpy(dt);
  if (state === 'play' && sneak && !cut && !dlg.open && !mapOpen && !fading) updateSneak(dt);
  if (state === 'play') updateQuests(); else { $('wp').hidden = true; wpMarker.visible = false; }
  $('slingBar').hidden = !(P && P.sling);
  if (P && P.sling) $('slingFill').style.width = Math.min(100, P.sling.t / 1.1 * 100) + '%';
  if (state === 'play') {
    const a = aimHit();
    cross.classList.toggle('ok', !!P.web || !!(a && a.p.distanceTo(P.pos) < 140));
    spdEl.textContent = Math.round(P.vel.length() * 1.6);
  }
  sky.position.copy(camera.position);
  if (composer && hiQ) composer.render(); else renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
