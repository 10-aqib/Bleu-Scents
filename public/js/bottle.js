import * as THREE from 'three';

/* Bottle shapes: LatheGeometry with low segment counts gives faceted
   (square / hex) bottles, high counts give round ones. */
const SHAPES = {
  square: { segments: 4, rot: Math.PI / 4, w: 0.82, h: 1.45, neck: 0.17, cap: 'block' },
  hex:    { segments: 6, rot: Math.PI / 6, w: 0.8,  h: 1.5,  neck: 0.17, cap: 'facet' },
  round:  { segments: 72, rot: 0,          w: 0.74, h: 1.35, neck: 0.16, cap: 'dome' },
  tall:   { segments: 72, rot: 0,          w: 0.56, h: 1.95, neck: 0.15, cap: 'tall' }
};

function bodyProfile(w, h, neck) {
  const p = [
    [0, 0], [w * 0.9, 0], [w * 0.98, 0.03], [w, 0.1],
    [w, h - 0.22], [w * 0.97, h - 0.1], [w * 0.86, h - 0.02],
    [w * 0.55, h + 0.05], [neck * 1.35, h + 0.1], [neck, h + 0.14],
    [neck, h + 0.3], [0, h + 0.3]
  ];
  return p.map(([x, y]) => new THREE.Vector2(x, y));
}

function liquidProfile(w, h) {
  const r = w * 0.84, base = 0.2, top = h * 0.84;
  return [[0, base], [r * 0.95, base], [r, base + 0.05], [r, top], [0, top]]
    .map(([x, y]) => new THREE.Vector2(x, y));
}

function lathe(points, segments) {
  let g = new THREE.LatheGeometry(points, segments);
  if (segments < 12) { g = g.toNonIndexed(); g.computeVertexNormals(); }
  return g;
}

const labelCache = new Map();
function labelTexture(name, color) {
  const key = name + color;
  if (labelCache.has(key)) return labelCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(8,12,26,0.9)';
  x.fillRect(0, 0, 512, 640);
  x.strokeStyle = color; x.lineWidth = 4;
  x.strokeRect(22, 22, 468, 596);
  x.lineWidth = 1.5; x.strokeRect(36, 36, 440, 568);
  x.fillStyle = color; x.textAlign = 'center';
  x.font = '600 34px "Cormorant Garamond", serif';
  x.fillText('B L E U', 256, 140);
  x.font = '300 18px Inter, sans-serif';
  x.fillText('S C E N T S', 256, 172);
  x.beginPath(); x.moveTo(176, 222); x.lineTo(336, 222); x.stroke();
  const words = name.toUpperCase().split(/\s+/);
  x.font = '600 58px "Cormorant Garamond", serif';
  words.forEach((wd, i) => x.fillText(wd, 256, 320 + i * 64 - (words.length - 1) * 32));
  x.font = '400 18px Inter, sans-serif';
  x.fillText('EAU DE PARFUM', 256, 500);
  x.font = '300 16px Inter, sans-serif';
  x.fillText('MADE IN PAKISTAN', 256, 540);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  labelCache.set(key, t);
  return t;
}

export function createBottle(product) {
  const b = product.bottle;
  const s = SHAPES[b.shape] || SHAPES.square;
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.y = s.rot;
  group.add(body);

  const glass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(b.glass), metalness: 0, roughness: 0.02,
    transmission: 1, thickness: 1.2, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.02,
    envMapIntensity: 1.5, specularIntensity: 1, iridescence: 0.35, iridescenceIOR: 1.3,
    emissive: new THREE.Color(b.glass), emissiveIntensity: 0.05
  });
  body.add(new THREE.Mesh(lathe(bodyProfile(s.w, s.h, s.neck), s.segments), glass));

  const liquid = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(b.liquid), roughness: 0.06, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1,
    emissive: new THREE.Color(b.liquid), emissiveIntensity: 0.08
  });
  body.add(new THREE.Mesh(lathe(liquidProfile(s.w, s.h), s.segments), liquid));

  const gold = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(b.cap), metalness: 1, roughness: 0.16, envMapIntensity: 1.6,
    clearcoat: 0.6, clearcoatRoughness: 0.08
  });
  const capBase = s.h + 0.3;
  // collar ring
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(s.neck * 1.55, s.neck * 1.55, 0.06, 48), gold);
  collar.position.y = s.h + 0.17;
  group.add(collar);

  let cap;
  if (s.cap === 'block') {
    cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.62), gold);
    cap.position.y = capBase + 0.24;
  } else if (s.cap === 'facet') {
    cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.55, 6), gold);
    cap.geometry = cap.geometry.toNonIndexed(); cap.geometry.computeVertexNormals();
    cap.rotation.y = Math.PI / 6;
    cap.position.y = capBase + 0.26;
  } else if (s.cap === 'dome') {
    cap = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 64), gold);
    cyl.position.y = 0.15;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), gold);
    dome.position.y = 0.3;
    cap.add(cyl, dome);
    cap.position.y = capBase - 0.02;
  } else {
    cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.75, 64), gold);
    cap.position.y = capBase + 0.36;
  }
  group.add(cap);

  // label (flat for faceted bottles, curved for round)
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTexture(product.name, b.cap === '#1b1b1f' ? '#e9c46a' : b.cap),
    roughness: 0.45, metalness: 0.25, transparent: true
  });
  const lh = Math.min(s.h * 0.48, 0.78), ly = s.h * 0.46;
  let label;
  if (s.segments < 12) {
    const face = s.w * Math.cos(Math.PI / s.segments);
    const half = s.w * Math.sin(Math.PI / s.segments);
    const lw = half * 2 * 0.72;
    label = new THREE.Mesh(new THREE.PlaneGeometry(lw, lw * 1.25), labelMat);
    label.position.set(0, ly, face + 0.004);
  } else {
    const r = s.w + 0.004, theta = 1.25;
    const lw = r * theta;
    label = new THREE.Mesh(new THREE.CylinderGeometry(r, r, lw * 1.25, 48, 1, true, -theta / 2, theta), labelMat);
    label.position.y = ly;
  }
  group.add(label);

  // normalise height so every bottle frames the same
  const box = new THREE.Box3().setFromObject(group);
  const height = box.max.y - box.min.y;
  const scale = 2.7 / height;
  group.scale.setScalar(scale);
  group.position.y = -(box.min.y + height / 2) * scale;

  const wrap = new THREE.Group();
  wrap.add(group);
  wrap.userData.dispose = () => wrap.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && o.material !== labelMat) o.material.dispose();
  });
  return wrap;
}

function gradientBackground(top, bottom) {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 512;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  x.fillStyle = g; x.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Photo-studio style environment: dark gradient with bright softboxes,
   so metal caps and glass get crisp luxury highlights. */
function studioEnvironment(renderer) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#8a8fa8'); g.addColorStop(0.45, '#3a4060'); g.addColorStop(0.55, '#1a1f35'); g.addColorStop(1, '#07091a');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  const box = (cx, cy, w, h, color, blur = 18) => {
    x.save(); x.filter = `blur(${blur}px)`; x.fillStyle = color; x.fillRect(cx - w / 2, cy - h / 2, w, h); x.restore();
  };
  box(512, 200, 120, 260, '#ffffff');         // front key softbox
  box(256, 220, 80, 300, '#fff4dd');          // left strip
  box(768, 220, 80, 300, '#dfe8ff');          // right strip
  box(0, 230, 70, 280, '#ffe2a8');            // warm back light (wraps seam)
  box(1024, 230, 70, 280, '#ffe2a8');
  box(512, 30, 900, 50, '#ffffff', 30);       // overhead light
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose(); tex.dispose();
  return env;
}

function buildScene(renderer, bg) {
  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);
  scene.background = Array.isArray(bg) ? gradientBackground(bg[0], bg[1]) : new THREE.Color(bg);

  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(3, 5, 4);
  const front = new THREE.DirectionalLight(0xfff1d6, 1.4);
  front.position.set(-1.5, 1, 6);
  scene.add(front);
  const rim = new THREE.DirectionalLight(0x6f8cff, 3);
  rim.position.set(-4, 2, -3);
  const warm = new THREE.PointLight(0xffc773, 6, 12);
  warm.position.set(2.5, -1, 2.5);
  scene.add(key, rim, warm, new THREE.AmbientLight(0xffffff, 0.25));

  // soft glow disc under the bottle
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(120,150,255,0.55)');
  g.addColorStop(0.5, 'rgba(60,90,220,0.15)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const glowTex = new THREE.CanvasTexture(c);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -1.42;
  scene.add(glow);
  scene.userData.glow = glow;
  return scene;
}

function makeRenderer(opts) {
  const r = new THREE.WebGLRenderer({ antialias: true, ...opts });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.1;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

/* Interactive 3D stage: drag to rotate, gentle float, pauses offscreen. */
export class Stage {
  constructor(canvas, { background = '#0a1022', offsetX = 0, liftY = 0, particles = false, cameraZ = 8.2 } = {}) {
    this.canvas = canvas;
    this.offsetX = offsetX;
    this.renderer = makeRenderer({ canvas, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = buildScene(this.renderer, background);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.camera.position.set(0, 0.3, cameraZ);
    this.baseZ = cameraZ;
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.pivot.add(this.scene.userData.glow);
    this.pivot.position.y = liftY;
    this.bottle = null;
    this.rotY = -0.4; this.velY = 0; this.tiltX = 0; this.tiltY = 0;
    this.appear = 1;
    this.visible = true;
    this.clock = new THREE.Clock();
    if (particles) this.addParticles();
    this.bindInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; });
    this.io.observe(canvas);
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  addParticles() {
    const n = 260, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 9;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 5 - 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xe8c77a, size: 0.025, transparent: true, opacity: 0.8, depthWrite: false
    }));
    this.scene.add(this.dust);
  }

  bindInput() {
    let dragging = false, lastX = 0;
    const el = this.canvas;
    el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      this.tiltX = ((e.clientY - r.top) / r.height - 0.5) * 0.25;
      this.tiltY = ((e.clientX - r.left) / r.width - 0.5) * 0.3;
      if (!dragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      this.velY = dx * 0.006;
      this.rotY += dx * 0.01;
    });
    const end = () => { dragging = false; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', () => { this.tiltX = this.tiltY = 0; });
    el.style.cursor = 'grab';
    el.style.touchAction = 'pan-y';
  }

  setProduct(product) {
    if (this.bottle) { this.pivot.remove(this.bottle); this.bottle.userData.dispose(); }
    this.bottle = createBottle(product);
    this.pivot.add(this.bottle);
    this.appear = 0;
    this.velY = 0.12;
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // pull camera back on narrow screens so the bottle always fits
    this.camera.position.z = this.baseZ * Math.max(1, 0.8 / this.camera.aspect);
    this.camera.updateProjectionMatrix();
    const ox = typeof this.offsetX === 'function' ? this.offsetX(w, h, this.camera.position.z) : this.offsetX;
    this.pivot.position.x = ox;
  }

  loop() {
    requestAnimationFrame(this.loop);
    if (!this.visible || document.hidden) { this.clock.getDelta(); return; }
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime;
    this.velY *= 0.95;
    this.rotY += this.velY + dt * 0.25;
    this.appear = Math.min(1, this.appear + dt * 1.8);
    const ease = 1 - Math.pow(1 - this.appear, 3);
    if (this.bottle) {
      this.bottle.rotation.y = this.rotY;
      this.bottle.position.y = Math.sin(t * 1.2) * 0.06 + (1 - ease) * -0.6;
      this.bottle.scale.setScalar(0.85 + ease * 0.15);
    }
    this.pivot.rotation.x += (this.tiltX - this.pivot.rotation.x) * 0.06;
    this.pivot.rotation.z += (-this.tiltY * 0.3 - this.pivot.rotation.z) * 0.06;
    if (this.dust) { this.dust.rotation.y = t * 0.03; this.dust.position.y = Math.sin(t * 0.4) * 0.1; }
    this.renderer.render(this.scene, this.camera);
  }
}

/* Render every product once into still images for the grid
   (one WebGL context instead of one per card). */
export async function renderSnapshots(products, { width = 520, height = 640, background = '#0e1530' } = {}) {
  const canvas = document.createElement('canvas');
  const renderer = makeRenderer({ canvas, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  const scene = buildScene(renderer, background);
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
  camera.position.set(0, 0.35, 7.4);
  camera.lookAt(0, -0.12, 0);
  const out = {};
  for (const p of products) {
    const bottle = createBottle(p);
    bottle.rotation.y = -0.35;
    scene.add(bottle);
    renderer.render(scene, camera);
    out[p.id] = canvas.toDataURL('image/webp', 0.9);
    scene.remove(bottle);
    bottle.userData.dispose();
    await new Promise(r => setTimeout(r, 0));
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
