import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { drawLockup, drawTracked, measureTrackedWidth, DISPLAY_FONT } from './logo.js';

const RING_RADIUS = 4.2;
const ORBIT_RADIUS = 1.6;
const PODIUM_TOP = 0.258;
const SERIF_FONT = '"Cormorant Garamond", Georgia, "Times New Roman", serif';

// ---------- small helpers ----------

function hexToRgba(hex, alpha) {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function phys(color, options = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.4,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1,
    ...options,
  });
}

function latheGeometry(profile, segments = 80, samplesPerPoint = 7) {
  const curve = new THREE.CatmullRomCurve3(
    profile.map(([r, y]) => new THREE.Vector3(r, y, 0)),
    false,
    'centripetal'
  );
  const pts = curve.getPoints(profile.length * samplesPerPoint).map((p) => new THREE.Vector2(Math.max(0.0001, p.x), p.y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function makeShadowTexture(innerAlpha = 0.55) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
  grad.addColorStop(0, `rgba(35, 28, 20, ${innerAlpha})`);
  grad.addColorStop(0.42, `rgba(35, 28, 20, ${innerAlpha * 0.48})`);
  grad.addColorStop(0.78, `rgba(35, 28, 20, ${innerAlpha * 0.1})`);
  grad.addColorStop(1, 'rgba(35, 28, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- label textures ----------

function makeLabelTexture(product, radius, height, arc, anisotropy) {
  const W = 2048;
  const aspect = (radius * arc) / height;
  const H = Math.round(W / aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const { theme, label } = product;

  ctx.fillStyle = theme.label;
  ctx.fillRect(0, 0, W, H);

  // Soft paper shading so the label does not look like flat digital colour.
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(255,255,255,0.26)');
  shade.addColorStop(0.5, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(25,18,10,0.06)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // Subtle grain.
  let seed = 11 + product.id.length * 97 + product.price;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  ctx.fillStyle = hexToRgba(theme.labelInk, 0.055);
  for (let i = 0; i < 1900; i += 1) {
    ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.2, 1 + rnd() * 1.1);
  }

  const cx = W / 2;

  // Brand lockup.
  const lockWidth = H * 0.68;
  const lockBottom = drawLockup(ctx, {
    cx,
    top: H * 0.055,
    width: lockWidth,
    ink: theme.labelInk,
    leaf: theme.leaf,
  });

  // Product name.
  const titleSize = H * 0.17;
  const firstBaseline = lockBottom + H * 0.05 + titleSize * 0.68;
  ctx.fillStyle = theme.labelInk;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  label.title.forEach((line, i) => {
    const size = i === 1 ? titleSize * 1.06 : titleSize;
    ctx.font = i === 1 ? `500 italic ${size}px ${SERIF_FONT}` : `600 ${size}px ${SERIF_FONT}`;
    ctx.fillText(line, cx, firstBaseline + i * titleSize * 0.86);
  });

  // Net quantity, framed by two fine rules.
  const sizeText = label.size;
  ctx.font = `500 ${H * 0.048}px ${DISPLAY_FONT}`;
  const tracking = H * 0.048 * 0.24;
  const total = measureTrackedWidth(ctx, sizeText, tracking);
  const sizeBaseline = H * 0.93;
  drawTracked(ctx, sizeText, cx, sizeBaseline, tracking, hexToRgba(theme.labelInk, 0.88));
  ctx.strokeStyle = hexToRgba(theme.labelInk, 0.36);
  ctx.lineWidth = Math.max(2, H * 0.0032);
  const ruleY = sizeBaseline - H * 0.016;
  const gap = H * 0.035;
  const ruleLen = H * 0.085;
  ctx.beginPath();
  ctx.moveTo(cx - total / 2 - gap - ruleLen, ruleY);
  ctx.lineTo(cx - total / 2 - gap, ruleY);
  ctx.moveTo(cx + total / 2 + gap, ruleY);
  ctx.lineTo(cx + total / 2 + gap + ruleLen, ruleY);
  ctx.stroke();

  // Tiny maker's mark on the back of full-wrap labels.
  if (arc > Math.PI * 1.5) {
    ctx.save();
    ctx.translate(W * 0.04, H * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.font = `500 ${H * 0.036}px ${DISPLAY_FONT}`;
    drawTracked(ctx, 'AFFORD SKINCARE · DHAKA', 0, 0, H * 0.036 * 0.34, hexToRgba(theme.labelInk, 0.5));
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function addLabel(parent, product, radius, centerY, height, arc, anisotropy) {
  const tex = makeLabelTexture(product, radius, height, arc, anisotropy);
  const geo = new THREE.CylinderGeometry(radius, radius, height, 96, 1, true, -arc / 2, arc);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.74, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = centerY;
  parent.add(mesh);
  return mesh;
}

// ---------- the six packshots ----------

const GOLD = () =>
  new THREE.MeshStandardMaterial({ color: '#C7A160', metalness: 0.88, roughness: 0.24, envMapIntensity: 1.15 });

function buildBottle(root, product, anisotropy) {
  const gold = GOLD();
  switch (product.id) {
    case 'hair-oil': {
      const glass = phys('#A65E1D', {
        roughness: 0.06,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        transparent: true,
        opacity: 0.94,
        envMapIntensity: 1.2,
      });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0, 0],
            [0.58, 0],
            [0.64, 0.035],
            [0.665, 0.13],
            [0.67, 0.5],
            [0.67, 1.36],
            [0.655, 1.53],
            [0.6, 1.67],
            [0.46, 1.79],
            [0.32, 1.87],
            [0.28, 1.93],
            [0.28, 2.02],
            [0, 2.03],
          ]),
          glass
        )
      );
      addLabel(root, product, 0.678, 0.88, 1.18, Math.PI * 2, anisotropy);

      const collarMat = phys('#2B211A', { roughness: 0.42, clearcoat: 0.35, metalness: 0.15 });
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 48), collarMat);
      collar.position.y = 2.1;
      root.add(collar);
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.332, 0.02, 16, 72), gold);
      ringA.rotation.x = Math.PI / 2;
      ringA.position.y = 2.02;
      root.add(ringA);
      const ringB = ringA.clone();
      ringB.scale.setScalar(0.95);
      ringB.position.y = 2.198;
      root.add(ringB);

      const rubber = phys('#231C18', { roughness: 0.82, clearcoat: 0.1, envMapIntensity: 0.6 });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0.001, 2.185],
            [0.1, 2.185],
            [0.11, 2.24],
            [0.16, 2.29],
            [0.195, 2.4],
            [0.18, 2.5],
            [0.11, 2.58],
            [0.001, 2.605],
          ]),
          rubber
        )
      );
      return { top: 2.61 };
    }

    case 'face-wash': {
      const bottleMat = phys('#7DA087', {
        roughness: 0.2,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0.96,
        envMapIntensity: 1.05,
      });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0, 0],
            [0.49, 0],
            [0.54, 0.03],
            [0.56, 0.1],
            [0.565, 0.65],
            [0.565, 1.74],
            [0.55, 1.9],
            [0.49, 2.01],
            [0.38, 2.09],
            [0.25, 2.14],
            [0.22, 2.19],
            [0.22, 2.28],
            [0, 2.29],
          ]),
          bottleMat
        )
      );
      addLabel(root, product, 0.573, 0.97, 1.35, Math.PI * 2, anisotropy);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.22, 48), gold);
      collar.position.y = 2.38;
      root.add(collar);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.292, 0.018, 16, 72), gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 2.278;
      root.add(ring);

      const pumpMat = phys('#282C26', { roughness: 0.36, clearcoat: 0.45, metalness: 0.2 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 32), pumpMat);
      stem.position.y = 2.63;
      root.add(stem);
      const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 8, 24), pumpMat);
      head.rotation.z = Math.PI / 2;
      head.position.set(0.09, 2.885, 0);
      root.add(head);
      const nozzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.11, 6, 20), pumpMat);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.set(0.3, 2.845, 0);
      root.add(nozzle);
      return { top: 2.99 };
    }

    case 'face-mask': {
      const clay = phys('#BC7462', { roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.3, envMapIntensity: 0.85 });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0, 0],
            [0.72, 0],
            [0.82, 0.04],
            [0.87, 0.14],
            [0.89, 0.4],
            [0.89, 0.78],
            [0.86, 0.95],
            [0.78, 1.045],
            [0.7, 1.07],
            [0.69, 1.1],
            [0.69, 1.16],
            [0, 1.17],
          ]),
          clay
        )
      );
      addLabel(root, product, 0.898, 0.55, 0.8, 2.5, anisotropy);

      const wood = phys('#C69C6B', { roughness: 0.52, clearcoat: 0.2, clearcoatRoughness: 0.5, envMapIntensity: 0.7 });
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.755, 0.785, 0.22, 80), wood);
      lid.position.y = 1.25;
      root.add(lid);

      const grooveMat = new THREE.MeshStandardMaterial({ color: '#95693E', roughness: 0.62, envMapIntensity: 0.5 });
      [0.24, 0.42, 0.6].forEach((radius) => {
        const groove = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.009, 10, 96), grooveMat);
        groove.rotation.x = Math.PI / 2;
        groove.position.y = 1.362;
        root.add(groove);
      });
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.782, 0.016, 14, 96), gold);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = 1.15;
      root.add(lip);
      return { top: 1.37 };
    }

    case 'serum': {
      const glass = phys('#1F6050', {
        roughness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        transparent: true,
        opacity: 0.93,
        envMapIntensity: 1.25,
      });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0, 0],
            [0.38, 0],
            [0.43, 0.03],
            [0.45, 0.1],
            [0.46, 0.6],
            [0.46, 1.55],
            [0.45, 1.72],
            [0.39, 1.86],
            [0.3, 1.97],
            [0.23, 2.03],
            [0.21, 2.08],
            [0.21, 2.16],
            [0, 2.17],
          ]),
          glass
        )
      );
      addLabel(root, product, 0.468, 0.9, 1.22, Math.PI * 2, anisotropy);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.2, 48), gold);
      collar.position.y = 2.26;
      root.add(collar);
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.018, 16, 72), gold);
      ringA.rotation.x = Math.PI / 2;
      ringA.position.y = 2.17;
      root.add(ringA);
      const ringB = ringA.clone();
      ringB.scale.setScalar(0.94);
      ringB.position.y = 2.355;
      root.add(ringB);

      const rubber = phys('#1C2420', { roughness: 0.8, clearcoat: 0.12, envMapIntensity: 0.6 });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0.001, 2.345],
            [0.09, 2.345],
            [0.105, 2.4],
            [0.16, 2.45],
            [0.19, 2.56],
            [0.17, 2.67],
            [0.09, 2.76],
            [0.001, 2.785],
          ]),
          rubber
        )
      );
      return { top: 2.79 };
    }

    case 'moisturizer': {
      const cream = phys('#EFE2CB', { roughness: 0.26, clearcoat: 0.72, clearcoatRoughness: 0.2, envMapIntensity: 0.95 });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0, 0],
            [0.65, 0],
            [0.74, 0.04],
            [0.79, 0.14],
            [0.81, 0.35],
            [0.81, 0.65],
            [0.8, 0.82],
            [0.74, 0.95],
            [0.68, 0.99],
            [0.66, 1.03],
            [0, 1.04],
          ]),
          cream
        )
      );
      addLabel(root, product, 0.818, 0.53, 0.74, 2.55, anisotropy);

      const lidMat = new THREE.MeshStandardMaterial({
        color: '#C9A56C',
        metalness: 0.82,
        roughness: 0.26,
        envMapIntensity: 1.15,
      });
      root.add(
        new THREE.Mesh(
          latheGeometry(
            [
              [0.72, 1.04],
              [0.76, 1.08],
              [0.765, 1.14],
              [0.74, 1.23],
              [0.65, 1.31],
              [0.48, 1.37],
              [0.25, 1.405],
              [0.001, 1.41],
            ],
            80,
            7
          ),
          lidMat
        )
      );
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.768, 0.022, 16, 96), lidMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.065;
      root.add(rim);
      return { top: 1.415 };
    }

    case 'lip-butter':
    default: {
      const bodyMat = phys('#CB8D9C', { roughness: 0.3, clearcoat: 0.65, clearcoatRoughness: 0.25, envMapIntensity: 1 });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0, 0],
            [0.38, 0],
            [0.43, 0.03],
            [0.45, 0.1],
            [0.455, 0.6],
            [0.455, 1.35],
            [0.46, 1.42],
            [0.46, 1.47],
            [0, 1.47],
          ]),
          bodyMat
        )
      );
      addLabel(root, product, 0.463, 0.73, 1.0, Math.PI * 2, anisotropy);

      const capMat = phys('#B57282', { roughness: 0.22, clearcoat: 0.82, clearcoatRoughness: 0.14, envMapIntensity: 1.05 });
      root.add(
        new THREE.Mesh(
          latheGeometry([
            [0.46, 1.42],
            [0.48, 1.46],
            [0.485, 1.56],
            [0.485, 1.95],
            [0.47, 2.04],
            [0.4, 2.11],
            [0.25, 2.16],
            [0.001, 2.175],
          ]),
          capMat
        )
      );
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.484, 0.017, 16, 80), gold);
      band.rotation.x = Math.PI / 2;
      band.position.y = 1.445;
      root.add(band);
      const bandTop = new THREE.Mesh(new THREE.TorusGeometry(0.488, 0.011, 14, 80), gold);
      bandTop.rotation.x = Math.PI / 2;
      bandTop.position.y = 1.955;
      root.add(bandTop);
      return { top: 2.18 };
    }
  }
}

function createDecor(product, centerY) {
  const decor = new THREE.Group();
  const gold = GOLD();

  // A slim orbit resting near the base of the bottle keeps the label clear.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.011, 16, 150), gold);
  ring.rotation.x = Math.PI / 2 + 0.19;
  ring.rotation.z = 0.16;
  ring.position.y = 0.44;
  decor.add(ring);

  const accentMat = phys(product.theme.accent, {
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.15,
  });
  const pearlMat = phys('#FFF9EE', { roughness: 0.18, clearcoat: 0.9, clearcoatRoughness: 0.1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: product.theme.leaf, roughness: 0.62, metalness: 0 });

  const sphereGeo = new THREE.SphereGeometry(1, 32, 24);
  const specs = [
    { p: [1.24, centerY + 0.5, 0.25], r: 0.1, m: accentMat, amp: 0.08 },
    { p: [-1.3, centerY - 0.22, 0.3], r: 0.07, m: pearlMat, amp: 0.1 },
    { p: [0.98, centerY - 0.68, 0.72], r: 0.052, m: gold, amp: 0.06 },
    { p: [-0.94, centerY + 0.72, 0.1], r: 0.042, m: accentMat, amp: 0.09 },
  ];
  const floaters = specs.map((spec, k) => {
    const m = new THREE.Mesh(sphereGeo, spec.m);
    m.position.set(...spec.p);
    m.scale.setScalar(spec.r);
    m.userData = { baseY: spec.p[1], amp: spec.amp, phase: k * 1.7 };
    decor.add(m);
    return m;
  });

  const petalGeo = new THREE.SphereGeometry(1, 24, 16);
  const petalSpecs = [
    { p: [-1.34, centerY + 0.14, 0.62], s: [0.07, 0.2, 0.024], rot: [0.2, 0.3, 0.85], phase: 1.2 },
    { p: [1.16, centerY + 0.08, 0.8], s: [0.06, 0.17, 0.02], rot: [-0.2, -0.4, -0.65], phase: 2.8 },
  ];
  const petals = petalSpecs.map((spec) => {
    const m = new THREE.Mesh(petalGeo, leafMat);
    m.position.set(...spec.p);
    m.scale.set(...spec.s);
    m.rotation.set(...spec.rot);
    m.userData = { baseY: spec.p[1], phase: spec.phase };
    decor.add(m);
    return m;
  });

  decor.userData = { ring, floaters, petals };
  return decor;
}

// ---------- main factory ----------

export function createExperience({ canvas, products, reducedMotion = false, onProductClick }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 12);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.9;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0xfff8ee, 0xcdbba0, 1.15));
  const key = new THREE.DirectionalLight(0xfff1dd, 2.3);
  key.position.set(4, 7, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfeee6, 1.15);
  rim.position.set(-6, 4, -3);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(-4, 1, 6);
  scene.add(fill);

  const carousel = new THREE.Group();
  scene.add(carousel);

  const shadowTex = makeShadowTexture(0.55);
  const contactTex = makeShadowTexture(0.6);

  const podiumMat = phys('#ECE3D4', { roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.5, envMapIntensity: 0.7 });
  const podiumBaseGeo = new THREE.CylinderGeometry(1.46, 1.6, 0.22, 80);
  const podiumRimGeo = new THREE.TorusGeometry(1.47, 0.017, 16, 120);
  const podiumInlayGeo = new THREE.CylinderGeometry(1.38, 1.38, 0.035, 80);
  const podiumInlayRimGeo = new THREE.TorusGeometry(1.385, 0.008, 12, 120);
  const podiumShadowGeo = new THREE.PlaneGeometry(4.7, 4.7);
  const contactGeo = new THREE.PlaneGeometry(2.2, 2.2);

  const groups = products.map((product, index) => {
    const group = new THREE.Group();
    const stage = new THREE.Group();
    group.add(stage);

    // Soft shadow beneath the whole podium.
    const bottomShadow = new THREE.Mesh(
      podiumShadowGeo,
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5, toneMapped: false })
    );
    bottomShadow.rotation.x = -Math.PI / 2;
    bottomShadow.position.y = -0.02;
    group.add(bottomShadow);

    // Podium.
    const gold = GOLD();
    const base = new THREE.Mesh(podiumBaseGeo, podiumMat);
    base.position.y = 0.11;
    stage.add(base);

    const rimMesh = new THREE.Mesh(podiumRimGeo, gold);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.222;
    stage.add(rimMesh);

    const inlay = new THREE.Mesh(
      podiumInlayGeo,
      new THREE.MeshStandardMaterial({ color: product.theme.tint, roughness: 0.56, metalness: 0, envMapIntensity: 0.65 })
    );
    inlay.position.y = 0.238;
    stage.add(inlay);

    const inlayRim = new THREE.Mesh(podiumInlayRimGeo, gold);
    inlayRim.rotation.x = Math.PI / 2;
    inlayRim.position.y = 0.2565;
    stage.add(inlayRim);

    // Contact shadow on the podium.
    const contact = new THREE.Mesh(
      contactGeo,
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.62, toneMapped: false })
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = PODIUM_TOP + 0.004;
    stage.add(contact);

    // The bottle itself spins gently on the podium.
    const bottleRoot = new THREE.Group();
    bottleRoot.position.y = PODIUM_TOP;
    stage.add(bottleRoot);
    const { top } = buildBottle(bottleRoot, product, anisotropy);

    const decor = createDecor(product, top * 0.5);
    group.add(decor);

    const clickable = [];
    bottleRoot.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.productIndex = index;
        clickable.push(obj);
      }
    });

    group.userData = { stage, bottleRoot, decor, bottomShadow, clickable, index };
    carousel.add(group);
    return group;
  });

  // ---------- layout & camera ----------

  let layout = {
    portrait: false,
    offsetX: 1.55,
    offsetY: -0.14,
    lookX: 0.25,
    lookY: 1.32,
    lookZ: RING_RADIUS,
    camY: 2.05,
    dist: 8.0,
    fov: 30,
  };
  let viewW = 1;
  let viewH = 1;

  function computeLayout(w, h) {
    const aspect = w / h;
    if (aspect < 1.05) {
      const widePortrait = w > 620;
      return {
        portrait: true,
        offsetX: 0,
        offsetY: -1.18,
        lookX: 0,
        lookY: 2.05,
        lookZ: RING_RADIUS,
        camY: 2.5,
        dist: widePortrait ? 12.9 : 12.45,
        fov: 32,
      };
    }

    // Short windows zoom out a little so tall bottles never hide under the header.
    const fitZoom = Math.min(Math.max(800 / h, 1), 1.22);
    const offsetY = -0.16 - (fitZoom - 1) * 1.6;

    if (aspect < 1.5) {
      return {
        portrait: false,
        offsetX: 1.12,
        offsetY,
        lookX: 0.1,
        lookY: 1.32,
        lookZ: RING_RADIUS,
        camY: 2.05,
        dist: 8.85 * fitZoom,
        fov: 30,
      };
    }
    return {
      portrait: false,
      offsetX: 1.55,
      offsetY,
      lookX: 0.25,
      lookY: 1.32,
      lookZ: RING_RADIUS,
      camY: 2.05,
      dist: 8.35 * fitZoom,
      fov: 30,
    };
  }

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(viewW, viewH, false);
    layout = computeLayout(viewW, viewH);
    camera.fov = layout.fov;
    camera.aspect = viewW / viewH;
    camera.position.set(0, layout.camY, RING_RADIUS + layout.dist);
    camera.lookAt(layout.lookX, layout.lookY, layout.lookZ);
    camera.updateProjectionMatrix();
    carousel.position.set(layout.offsetX, layout.offsetY, 0);
  }

  // ---------- state & animation ----------

  const clock = { last: performance.now() / 1000 };
  let currentProgress = 0;
  let targetProgress = 0;
  let activeIndex = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const step = ((Math.PI * 2) / products.length) * 1.5;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let running = true;

  function applyScene(t, dt) {
    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 5.6);
    currentProgress += (targetProgress - currentProgress) * ease;
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4);
    const motion = reducedMotion ? 0 : 1;

    groups.forEach((group, i) => {
      // A rotating spotlight: products orbit a point under the stage and only
      // the current bottle plus the incoming/outgoing one are visible.
      const delta = i - currentProgress;
      const absDelta = Math.abs(delta);
      const falloff = Math.min(Math.max((absDelta - 0.46) / 0.16, 0), 1);
      const scale = 1 - falloff * falloff * (3 - 2 * falloff);

      group.visible = scale > 0.012;
      if (!group.visible) return;

      const angle = delta * step;
      const pushBack = (1 - scale) * 1.1;
      const orbitZ = RING_RADIUS + (Math.cos(angle) - 1) * ORBIT_RADIUS - pushBack;
      group.position.set(
        Math.sin(angle) * ORBIT_RADIUS,
        Math.sin(t * 0.85 + i * 1.2) * 0.018 * motion * scale,
        orbitZ
      );
      group.rotation.y = angle;
      group.scale.setScalar(scale);

      const { bottleRoot, decor } = group.userData;
      // Keep the turn gentle so the logo lockup on the label stays readable.
      bottleRoot.rotation.y = Math.sin(t * 0.48 + i * 1.7) * 0.3 * motion + pointer.x * 0.26 * motion;
      bottleRoot.rotation.x = Math.sin(t * 0.36 + i) * 0.012 * motion;

      const d = decor.userData;
      d.ring.rotation.z = 0.16 + t * 0.06 * motion;
      d.floaters.forEach((f) => {
        f.position.y = f.userData.baseY + Math.sin(t * 0.9 + f.userData.phase) * f.userData.amp * motion;
      });
      d.petals.forEach((p) => {
        p.position.y = p.userData.baseY + Math.sin(t * 0.75 + p.userData.phase) * 0.06 * motion;
        p.rotation.y = Math.sin(t * 0.4 + p.userData.phase) * 0.5 * motion;
      });
    });

    camera.position.x = pointer.x * 0.3 * motion;
    camera.position.y = layout.camY - pointer.y * 0.12 * motion;
    camera.lookAt(layout.lookX, layout.lookY, layout.lookZ);
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (!running) return;
    const t = nowMs / 1000;
    const dt = Math.min(Math.max(t - clock.last, 0), 0.05);
    clock.last = t;
    applyScene(t, dt);
    renderer.render(scene, camera);
  }

  // ---------- thumbnails (packshots for the collection grid & modal) ----------

  function makeThumbnails() {
    const previousSize = renderer.getSize(new THREE.Vector2());
    const previousRatio = renderer.getPixelRatio();
    const W = 900;
    const H = 1000;

    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    camera.fov = 27;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();

    const thumbs = [];
    const decorStates = groups.map((g) => ({ decor: g.userData.decor.visible, shadow: g.userData.bottomShadow.visible }));

    groups.forEach((group, i) => {
      groups.forEach((other) => {
        other.visible = other === group;
      });
      group.visible = true;
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
      group.userData.decor.visible = false;
      group.userData.bottomShadow.visible = false;
      group.userData.bottleRoot.position.set(0, PODIUM_TOP, 0);
      group.userData.bottleRoot.rotation.set(0, -0.24, 0);

      // Refresh the whole hierarchy first: the carousel offset must be included
      // in the measured bounds, otherwise the first packshot is off-center.
      scene.updateMatrixWorld(true);
      const stage = group.userData.stage;
      const box = new THREE.Box3().setFromObject(stage);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const distH = (size.y * 0.5) / (Math.tan(halfFov) * 0.8);
      const distW = (size.x * 0.5) / (Math.tan(halfFov) * camera.aspect * 0.84);
      const dist = Math.max(distH, distW);
      camera.position.set(center.x, center.y + dist * 0.14, center.z + dist);
      camera.lookAt(center.x, center.y, center.z);
      camera.updateMatrixWorld(true);

      renderer.render(scene, camera);
      thumbs[i] = canvas.toDataURL('image/png');
    });

    groups.forEach((group, i) => {
      group.visible = true;
      group.position.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
      group.userData.decor.visible = decorStates[i].decor;
      group.userData.bottomShadow.visible = decorStates[i].shadow;
      group.userData.bottleRoot.rotation.set(0, 0, 0);
    });

    renderer.setPixelRatio(previousRatio);
    renderer.setSize(previousSize.x, previousSize.y, false);
    resize();
    clock.last = performance.now() / 1000;
    return thumbs;
  }

  // ---------- pointer picking ----------

  function pickProduct(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
    const group = groups[activeIndex];
    if (!group || !group.visible) return null;
    const hits = raycaster.intersectObjects(group.userData.clickable, false);
    return hits.length ? activeIndex : null;
  }

  let downPoint = null;

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const hit = pickProduct(event.clientX, event.clientY);
    canvas.classList.toggle('is-hovering', hit !== null);
  });

  canvas.addEventListener('pointerleave', () => {
    canvas.classList.remove('is-hovering');
  });

  canvas.addEventListener('pointerdown', (event) => {
    downPoint = { x: event.clientX, y: event.clientY, time: performance.now() };
  });

  canvas.addEventListener('pointerup', (event) => {
    if (!downPoint) return;
    const moved = Math.hypot(event.clientX - downPoint.x, event.clientY - downPoint.y);
    const elapsed = performance.now() - downPoint.time;
    downPoint = null;
    if (moved > 9 || elapsed > 900) return;
    const hit = pickProduct(event.clientX, event.clientY);
    if (hit !== null && typeof onProductClick === 'function') onProductClick(hit);
  });

  canvas.addEventListener('pointercancel', () => {
    downPoint = null;
  });

  // ---------- public API ----------

  resize();
  applyScene(0, 0.016);
  requestAnimationFrame(frame);

  return {
    setProgress(value) {
      targetProgress = value;
    },
    setActive(index) {
      activeIndex = index;
      canvas.classList.remove('is-hovering');
    },
    setPointer(x, y) {
      pointer.tx = x;
      pointer.ty = y;
    },
    resize,
    makeThumbnails,
    pickProduct,
    setRunning(value) {
      running = value;
      if (value) clock.last = performance.now() / 1000;
      canvas.style.visibility = value ? 'visible' : 'hidden';
    },
  };
}

// ---------- 3D product viewer for the details modal ----------

function disposeObject(object) {
  object.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.geometry) obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat) return;
      if (mat.map) mat.map.dispose();
      mat.dispose();
    });
  });
}

/**
 * A small, self-contained 3D stage for the product details modal. The bottle
 * pops toward the viewer, sways, follows the pointer and can be dragged to spin.
 */
export function createProductViewer({ canvas, products, index = 0, reducedMotion = false }) {
  const product = products[index];
  if (!product) throw new Error('Unknown product.');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 12);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 1.02;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0xfff8ee, 0xcdbba0, 1.2));
  const key = new THREE.DirectionalLight(0xfff1dd, 2.4);
  key.position.set(4, 7, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfeee6, 1.25);
  rim.position.set(-6, 4, -3);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.set(-4, 1, 6);
  scene.add(fill);

  const root = new THREE.Group();
  scene.add(root);

  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(0.55),
      transparent: true,
      depthWrite: false,
      opacity: 0.4,
      toneMapped: false,
    })
  );
  groundShadow.rotation.x = -Math.PI / 2;
  groundShadow.position.y = 0.002;
  root.add(groundShadow);

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(0.6),
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      toneMapped: false,
    })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.006;
  root.add(contact);

  const spin = new THREE.Group();
  spin.position.y = 0.03;
  root.add(spin);
  const { top } = buildBottle(spin, product, anisotropy);

  const decor = createDecor(product, top * 0.52);
  decor.scale.setScalar(0.72);
  decor.position.y = 0.06;
  root.add(decor);

  const frame = { halfW: 1.16, minY: -0.08, maxY: top + 0.14 };
  const center = new THREE.Vector3(0, (frame.minY + frame.maxY) / 2, 0);
  let camDist = 8;
  let viewW = 0;
  let viewH = 0;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (w === viewW && h === viewH)) return;
    viewW = w;
    viewH = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfH = (frame.maxY - frame.minY) / 2;
    const distH = halfH / (Math.tan(halfFov) * 0.78);
    const distW = frame.halfW / (Math.tan(halfFov) * camera.aspect * 0.8);
    camDist = Math.max(distH, distW);
  }

  const motion = reducedMotion ? 0 : 1;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let dragAngle = 0;
  let dragVel = 0;
  let dragging = false;
  let lastX = 0;
  let raf = 0;
  let destroyed = false;
  let ready = false;
  let last = performance.now() / 1000;
  const startedAt = performance.now();
  const POP_MS = 900;

  function easeOutBack(x) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function easeOutCubic(x) {
    return 1 - Math.pow(1 - x, 3);
  }

  function frameLoop(nowMs) {
    if (destroyed) return;
    raf = requestAnimationFrame(frameLoop);
    resize();
    if (!viewW || !viewH) return;

    const t = nowMs / 1000;
    const dt = Math.min(Math.max(t - last, 0), 0.05);
    last = t;

    // Entrance: the bottle pops toward the viewer with a small overshoot.
    const popRaw = reducedMotion ? 1 : Math.min(Math.max((nowMs - startedAt) / POP_MS, 0), 1);
    const pop = easeOutCubic(popRaw);
    const popScale = reducedMotion ? 1 : 0.5 + 0.5 * easeOutBack(popRaw);
    root.scale.setScalar(popScale);
    root.position.y = (1 - pop) * -0.12;

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 6);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 6);

    if (!dragging) {
      dragAngle += dragVel;
      dragVel *= Math.exp(-dt * 3.2);
      if (Math.abs(dragVel) < 0.0002) dragVel = 0;
    }

    const enterTurn = (1 - pop) * -1.15;
    spin.rotation.y = dragAngle + enterTurn + Math.sin(t * 0.5) * 0.34 * motion + pointer.x * 0.5 * motion;
    spin.rotation.x = pointer.y * 0.07 * motion + Math.sin(t * 0.8) * 0.018 * motion;
    spin.position.y = 0.03 + Math.sin(t * 1.05) * 0.035 * motion;

    const d = decor.userData;
    d.ring.rotation.z = 0.16 + t * 0.22 * motion;
    d.floaters.forEach((f) => {
      f.position.y = f.userData.baseY + Math.sin(t * 0.9 + f.userData.phase) * f.userData.amp * 1.2 * motion;
    });
    d.petals.forEach((p) => {
      p.position.y = p.userData.baseY + Math.sin(t * 0.75 + p.userData.phase) * 0.06 * motion;
      p.rotation.y = Math.sin(t * 0.4 + p.userData.phase) * 0.5 * motion;
    });

    camera.position.set(pointer.x * 0.26 * motion, center.y + camDist * 0.1 - pointer.y * 0.12 * motion, camDist);
    camera.lookAt(center.x, center.y, center.z);

    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      canvas.classList.add('is-ready');
    }
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    pointer.tx = Math.max(-1, Math.min(1, nx));
    pointer.ty = Math.max(-1, Math.min(1, ny));
    if (dragging) {
      const dx = event.clientX - lastX;
      lastX = event.clientX;
      const turn = dx * 0.011;
      dragAngle += turn;
      dragVel = turn;
    }
  }

  function onPointerDown(event) {
    dragging = true;
    lastX = event.clientX;
    dragVel = 0;
    canvas.classList.add('is-grabbing');
    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        // Capture is optional; dragging still works without it.
      }
    }
  }

  function onPointerUp(event) {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove('is-grabbing');
    if (canvas.releasePointerCapture) {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch (error) {
        // Ignore if capture was never set.
      }
    }
  }

  function onPointerLeave() {
    pointer.tx = 0;
    pointer.ty = 0;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('resize', resize);

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (observer) observer.observe(canvas);

  resize();
  raf = requestAnimationFrame(frameLoop);

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(raf);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      disposeObject(root);
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.forceContextLoss) renderer.forceContextLoss();
    },
  };
}
