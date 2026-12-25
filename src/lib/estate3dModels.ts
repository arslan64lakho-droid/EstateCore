import * as THREE from 'three';

export type Estate3DKind =
  | 'HOUSE'
  | 'APARTMENT'
  | 'COMMERCIAL'
  | 'RETAIL'
  | 'SHOWROOM'
  | 'PLOT'
  | 'WAREHOUSE';

export interface ExplodePart {
  object: THREE.Object3D;
  baseY: number;
  liftY: number;
}

export interface BuiltArchitecturalModel {
  group: THREE.Group;
  explodeParts: ExplodePart[];
  windowsMat: THREE.MeshStandardMaterial;
  accentLights: THREE.PointLight[];
  recommendedCamera: { position: [number, number, number]; target: [number, number, number] };
}

export interface BuiltHeroCityscape {
  group: THREE.Group;
  motes: THREE.Points;
  skyRings: THREE.Group;
  heroGlowMats: THREE.MeshStandardMaterial[];
  beaconMeshes: THREE.Mesh[];
}

const SOFTWARE_GL_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

export function detectSoftwareWebGL(): { supported: boolean; isSoftware: boolean } {
  try {
    const probe = document.createElement('canvas');
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { supported: false, isSoftware: false };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftware = SOFTWARE_GL_RE.test(renderer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { supported: true, isSoftware };
  } catch {
    return { supported: false, isSoftware: false };
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && mesh.geometry instanceof THREE.BufferGeometry) {
      geometries.add(mesh.geometry);
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => materials.add(m));
    } else if (mat) {
      materials.add(mat);
    }
  });

  materials.forEach((m) => {
    const rec = m as unknown as Record<string, unknown>;
    for (const key of [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'emissiveMap',
      'alphaMap',
      'bumpMap',
    ]) {
      const value = rec[key];
      if (value instanceof THREE.Texture) textures.add(value);
    }
    m.dispose();
  });
  textures.forEach((t) => t.dispose());
  geometries.forEach((g) => g.dispose());
}

function makeMaterialPalette() {
  const stone = new THREE.MeshStandardMaterial({
    color: 0xe6e0d6,
    roughness: 0.86,
    metalness: 0.04,
  });
  const warmConcrete = new THREE.MeshStandardMaterial({
    color: 0xd0cbc2,
    roughness: 0.88,
    metalness: 0.06,
  });
  const darkSlate = new THREE.MeshStandardMaterial({
    color: 0x1b2434,
    roughness: 0.72,
    metalness: 0.16,
  });
  const lawn = new THREE.MeshStandardMaterial({
    color: 0x2f5a3f,
    roughness: 0.94,
    metalness: 0.0,
  });
  const timber = new THREE.MeshStandardMaterial({
    color: 0x7b5232,
    roughness: 0.78,
    metalness: 0.04,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: 0x8f6b47,
    roughness: 0.28,
    metalness: 0.86,
  });
  const darkAluminum = new THREE.MeshStandardMaterial({
    color: 0x162030,
    roughness: 0.3,
    metalness: 0.85,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x6ea8df,
    roughness: 0.08,
    metalness: 0.12,
    transmission: 0.18,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const water = new THREE.MeshPhysicalMaterial({
    color: 0x1f82b8,
    roughness: 0.06,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.88,
  });
  const windowsMat = new THREE.MeshStandardMaterial({
    color: 0xffd39a,
    emissive: 0xffa84d,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.1,
  });
  const solar = new THREE.MeshStandardMaterial({
    color: 0x10213d,
    roughness: 0.22,
    metalness: 0.65,
  });
  const accentBlue = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x2563eb,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.3,
  });

  return {
    stone,
    warmConcrete,
    darkSlate,
    lawn,
    timber,
    bronze,
    darkAluminum,
    glass,
    water,
    windowsMat,
    solar,
    accentBlue,
  };
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addInstancedTrees(
  parent: THREE.Object3D,
  coords: Array<[number, number, number]>,
  trunkHeight = 0.75,
  cypress = true
): void {
  if (coords.length === 0) return;

  const trunkGeo = new THREE.CylinderGeometry(0.08, 0.12, trunkHeight, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e27, roughness: 0.92, metalness: 0 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, coords.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;

  const crownGeo = cypress
    ? new THREE.ConeGeometry(0.46, 2.0, 8)
    : new THREE.DodecahedronGeometry(0.75, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, coords.length);
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color(cypress ? 0x26543d : 0x346b45);
  const tint = new THREE.Color();

  coords.forEach(([x, y, z], i) => {
    const scale = 0.86 + ((i * 37) % 100) / 300;
    const rotY = ((i * 53) % 360) * (Math.PI / 180);

    dummy.position.set(x, y + (trunkHeight * scale) / 2, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const crownCenterY = y + trunkHeight * scale + (cypress ? 0.88 * scale : 0.48 * scale);
    dummy.position.set(x, crownCenterY, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(scale, scale * (cypress ? 1.05 : 0.85), scale);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    tint.copy(baseColor).offsetHSL(((i % 5) - 2) * 0.012, ((i % 3) - 1) * 0.04, ((i % 4) - 1.5) * 0.03);
    crowns.setColorAt(i, tint);
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  parent.add(trunks, crowns);
}

function buildModernVilla(p: ReturnType<typeof makeMaterialPalette>, group: THREE.Group, explodeParts: ExplodePart[]) {
  // Site plinth & landscaped lawn
  addBox(group, 12.6, 0.32, 10.6, p.darkSlate, 0, 0.16, 0, false, true);
  addBox(group, 11.8, 0.12, 9.8, p.lawn, 0, 0.38, 0, false, true);

  // Driveway & stepping stones
  addBox(group, 3.0, 0.14, 4.4, p.warmConcrete, -3.5, 0.4, 2.7, false, true);
  for (let i = 0; i < 4; i++) {
    addBox(group, 1.3, 0.14, 0.48, p.stone, -0.3 + i * 0.12, 0.41, 4.2 - i * 0.8, false, true);
  }

  // Timber deck & infinity reflection pool
  addBox(group, 5.2, 0.2, 3.6, p.timber, 2.3, 0.44, 2.5, true, true);
  addBox(group, 4.2, 0.18, 2.2, p.darkSlate, 2.4, 0.46, 2.55, false, true);
  addBox(group, 3.92, 0.2, 1.92, p.water, 2.4, 0.49, 2.55, false, true);

  // Perimeter low architectural walls
  addBox(group, 11.8, 0.55, 0.22, p.stone, 0, 0.72, -4.8);
  addBox(group, 0.22, 0.55, 9.8, p.stone, -5.8, 0.72, 0);
  addBox(group, 0.22, 0.55, 9.8, p.stone, 5.8, 0.72, 0);

  // Ground floor pavilion
  const ground = new THREE.Group();
  ground.position.y = 0.44;
  addBox(ground, 7.8, 2.15, 4.6, p.stone, -0.7, 1.075, -1.35);
  // Warm recessed interior core visible through floor-to-ceiling glazing
  addBox(ground, 5.4, 1.72, 0.12, p.windowsMat, -0.2, 0.96, 0.96, false, false);
  addBox(ground, 0.12, 1.72, 2.8, p.windowsMat, 3.21, 0.96, -0.8, false, false);
  // Glass curtain panels
  addBox(ground, 5.6, 1.85, 0.08, p.glass, -0.2, 0.98, 1.04, false, false);
  addBox(ground, 0.08, 1.85, 3.0, p.glass, 3.28, 0.98, -0.8, false, false);
  // Vertical aluminum mullions
  for (let i = -2; i <= 2; i++) {
    addBox(ground, 0.09, 1.92, 0.14, p.darkAluminum, -0.2 + i * 1.32, 0.99, 1.04);
  }
  // Entry canopy column
  addBox(ground, 0.24, 2.15, 0.24, p.bronze, 2.75, 1.075, 1.15);
  group.add(ground);
  explodeParts.push({ object: ground, baseY: ground.position.y, liftY: 0.4 });

  // Upper cantilevered volume
  const upper = new THREE.Group();
  upper.position.y = 2.59;
  // Mid floor slab with crisp overhang
  addBox(upper, 9.6, 0.32, 5.8, p.warmConcrete, 0.25, 0.16, -0.85);
  // Main upper suite block
  addBox(upper, 8.2, 2.1, 4.4, p.stone, 0.55, 1.35, -1.2);
  // Feature bronze/timber vertical fins
  for (let i = 0; i < 6; i++) {
    addBox(upper, 0.12, 2.05, 0.42, p.timber, -3.1 + i * 0.48, 1.35, 1.05);
  }
  // Wide panoramic bedroom glazing
  addBox(upper, 4.1, 1.65, 0.1, p.windowsMat, 1.6, 1.3, 0.99, false, false);
  addBox(upper, 4.3, 1.72, 0.08, p.glass, 1.6, 1.3, 1.08, false, false);
  // Upper balcony glass balustrade
  addBox(upper, 9.2, 0.58, 0.06, p.glass, 0.25, 0.61, 1.95, false, false);
  addBox(upper, 9.25, 0.06, 0.1, p.darkAluminum, 0.25, 0.91, 1.95);
  group.add(upper);
  explodeParts.push({ object: upper, baseY: upper.position.y, liftY: 2.35 });

  // Roof terrace & architectural pergola
  const roof = new THREE.Group();
  roof.position.y = 4.99;
  addBox(roof, 9.0, 0.28, 5.2, p.warmConcrete, 0.35, 0.14, -1.05);
  addBox(roof, 4.8, 0.24, 3.2, p.darkSlate, -1.35, 0.35, -1.4);
  // Pergola corner posts & louvers
  const postCoords: Array<[number, number]> = [
    [0.8, 0.6],
    [3.9, 0.6],
    [0.8, -2.5],
    [3.9, -2.5],
  ];
  postCoords.forEach(([px, pz]) => addBox(roof, 0.14, 1.28, 0.14, p.darkAluminum, px, 0.92, pz));
  addBox(roof, 3.3, 0.12, 3.3, p.darkAluminum, 2.35, 1.56, -0.95);
  for (let i = 0; i < 7; i++) {
    addBox(roof, 3.1, 0.07, 0.12, p.bronze, 2.35, 1.56, -2.3 + i * 0.45);
  }
  // Rooftop solar panel cluster
  for (let i = 0; i < 3; i++) {
    const panel = addBox(roof, 1.15, 0.06, 0.85, p.solar, -2.55 + i * 1.28, 0.56, -1.4);
    panel.rotation.x = 0.22;
  }
  group.add(roof);
  explodeParts.push({ object: roof, baseY: roof.position.y, liftY: 4.35 });

  // Trees & courtyard bollards
  addInstancedTrees(group, [
    [-4.9, 0.44, -3.5],
    [-4.8, 0.44, -1.6],
    [4.95, 0.44, -3.5],
    [5.05, 0.44, -0.6],
    [4.95, 0.44, 3.6],
    [-1.4, 0.44, 3.8],
  ]);

  // Accent warm pool & porch lights
  const porchLight = new THREE.PointLight(0xffb86b, 4.5, 9, 1.6);
  porchLight.position.set(1.2, 1.6, 2.0);
  group.add(porchLight);

  return {
    accentLights: [porchLight],
    recommendedCamera: {
      position: [10.5, 6.2, 11.2] as [number, number, number],
      target: [0.1, 2.1, -0.2] as [number, number, number],
    },
  };
}

function buildResidentialTower(p: ReturnType<typeof makeMaterialPalette>, group: THREE.Group, explodeParts: ExplodePart[]) {
  addBox(group, 11.5, 0.34, 10.5, p.darkSlate, 0, 0.17, 0, false, true);
  addBox(group, 10.6, 0.1, 9.6, p.warmConcrete, 0, 0.39, 0, false, true);
  addBox(group, 3.2, 0.14, 1.8, p.water, 0, 0.42, 3.55, false, true);

  // Double-height lobby podium
  const podium = new THREE.Group();
  podium.position.y = 0.44;
  addBox(podium, 7.6, 1.6, 6.0, p.stone, 0, 0.8, -0.4);
  addBox(podium, 6.0, 1.28, 0.12, p.windowsMat, 0, 0.72, 2.61, false, false);
  addBox(podium, 6.3, 1.38, 0.08, p.glass, 0, 0.75, 2.68, false, false);
  addBox(podium, 8.2, 0.22, 6.8, p.darkAluminum, 0, 1.68, -0.35);
  group.add(podium);
  explodeParts.push({ object: podium, baseY: podium.position.y, liftY: 0.25 });

  // 5 terraced apartment storeys
  const floors = 5;
  for (let i = 0; i < floors; i++) {
    const storey = new THREE.Group();
    storey.position.y = 2.24 + i * 1.18;
    const w = 6.2 - (i === 4 ? 0.6 : 0);
    const d = 4.6 - (i === 4 ? 0.4 : 0);
    addBox(storey, w + 0.9, 0.18, d + 0.9, p.stone, 0, 0.09, -0.4);
    addBox(storey, w, 0.92, d, p.darkAluminum, 0, 0.64, -0.4);
    addBox(storey, w - 0.35, 0.72, d + 0.08, p.windowsMat, 0, 0.64, -0.4, false, false);
    addBox(storey, w + 0.12, 0.78, d + 0.16, p.glass, 0, 0.64, -0.4, false, false);
    // Vertical architectural fin spine
    addBox(storey, 0.22, 1.12, d + 0.52, p.bronze, -w / 2 + 0.7, 0.6, -0.4);
    addBox(storey, 0.22, 1.12, d + 0.52, p.bronze, w / 2 - 0.7, 0.6, -0.4);
    // Front balcony balustrade
    addBox(storey, w + 0.85, 0.36, 0.06, p.glass, 0, 0.36, -0.4 + (d + 0.9) / 2, false, false);
    group.add(storey);
    explodeParts.push({ object: storey, baseY: storey.position.y, liftY: 0.6 + i * 0.92 });
  }

  // Penthouse crown & sky pergola
  const crown = new THREE.Group();
  crown.position.y = 2.24 + floors * 1.18;
  addBox(crown, 5.2, 0.26, 4.0, p.darkSlate, 0, 0.13, -0.4);
  addBox(crown, 2.8, 0.95, 2.2, p.stone, -0.6, 0.72, -0.6);
  addBox(crown, 2.2, 0.72, 0.1, p.windowsMat, -0.6, 0.66, 0.52, false, false);
  addBox(crown, 1.9, 0.12, 1.6, p.water, 1.35, 0.28, -0.3, false, true);
  addBox(crown, 5.4, 0.08, 0.08, p.accentBlue, 0, 1.25, 1.6, false, false);
  group.add(crown);
  explodeParts.push({ object: crown, baseY: crown.position.y, liftY: 5.5 });

  addInstancedTrees(group, [
    [-4.3, 0.44, 3.6],
    [-4.4, 0.44, -2.5],
    [4.3, 0.44, 3.6],
    [4.4, 0.44, -2.5],
  ]);

  const lobbyLight = new THREE.PointLight(0xffb86b, 4.2, 9, 1.5);
  lobbyLight.position.set(0, 1.5, 3.2);
  group.add(lobbyLight);

  return {
    accentLights: [lobbyLight],
    recommendedCamera: {
      position: [12.5, 7.2, 12.8] as [number, number, number],
      target: [0, 4.1, -0.2] as [number, number, number],
    },
  };
}

function buildCommercialHQ(p: ReturnType<typeof makeMaterialPalette>, group: THREE.Group, explodeParts: ExplodePart[]) {
  addBox(group, 12.4, 0.36, 11.2, p.darkSlate, 0, 0.18, 0, false, true);
  addBox(group, 11.5, 0.1, 10.2, p.warmConcrete, 0, 0.41, 0, false, true);

  // Monumental podium plaza
  const podium = new THREE.Group();
  podium.position.y = 0.46;
  addBox(podium, 8.6, 1.5, 6.6, p.darkAluminum, 0, 0.75, -0.3);
  addBox(podium, 7.2, 1.15, 6.72, p.windowsMat, 0, 0.65, -0.3, false, false);
  addBox(podium, 8.9, 0.2, 7.0, p.bronze, 0, 1.55, -0.3);
  group.add(podium);
  explodeParts.push({ object: podium, baseY: podium.position.y, liftY: 0.2 });

  // Main stacked glass curtain blocks
  const tiers = [
    { w: 6.8, d: 5.2, h: 2.3, y: 2.1, x: -0.2, lift: 1.0 },
    { w: 6.2, d: 4.8, h: 2.5, y: 4.45, x: 0.25, lift: 2.4 },
    { w: 5.5, d: 4.3, h: 2.4, y: 7.0, x: -0.1, lift: 3.9 },
  ];

  tiers.forEach((t, idx) => {
    const blk = new THREE.Group();
    blk.position.y = t.y;
    addBox(blk, t.w, t.h, t.d, p.glass, t.x, t.h / 2, -0.3, true, true);
    addBox(blk, t.w - 0.5, t.h - 0.45, t.d - 0.5, p.windowsMat, t.x, t.h / 2, -0.3, false, false);
    // Horizontal floor slab bands
    addBox(blk, t.w + 0.22, 0.16, t.d + 0.22, p.darkAluminum, t.x, 0.08, -0.3);
    addBox(blk, t.w + 0.22, 0.16, t.d + 0.22, p.darkAluminum, t.x, t.h - 0.08, -0.3);
    // Crisp bronze vertical fins
    for (let f = -2; f <= 2; f++) {
      addBox(blk, 0.09, t.h, 0.24, p.bronze, t.x + f * (t.w / 5.2), t.h / 2, -0.3 + t.d / 2 + 0.04);
    }
    if (idx === 1) {
      // Sky-deck accent lighting edge
      addBox(blk, t.w + 0.35, 0.08, t.d + 0.35, p.accentBlue, t.x, 0.16, -0.3, false, false);
    }
    group.add(blk);
    explodeParts.push({ object: blk, baseY: blk.position.y, liftY: t.lift });
  });

  // Crown spire & illuminated ring
  const crown = new THREE.Group();
  crown.position.y = 9.4;
  addBox(crown, 4.9, 0.32, 3.8, p.darkSlate, -0.1, 0.16, -0.3);
  addBox(crown, 5.1, 0.1, 4.0, p.accentBlue, -0.1, 0.38, -0.3, false, false);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 2.2, 8), p.bronze);
  spire.position.set(-0.1, 1.4, -0.3);
  crown.add(spire);
  group.add(crown);
  explodeParts.push({ object: crown, baseY: crown.position.y, liftY: 5.5 });

  addInstancedTrees(group, [
    [-4.8, 0.46, 3.6],
    [-4.8, 0.46, -3.1],
    [4.8, 0.46, 3.6],
    [4.8, 0.46, -3.1],
  ]);

  const skyLight = new THREE.PointLight(0x3b82f6, 5.0, 12, 1.5);
  skyLight.position.set(0, 10.4, 0.5);
  group.add(skyLight);

  return {
    accentLights: [skyLight],
    recommendedCamera: {
      position: [13.8, 8.2, 14.0] as [number, number, number],
      target: [0, 4.8, -0.2] as [number, number, number],
    },
  };
}

function buildPlotModel(p: ReturnType<typeof makeMaterialPalette>, group: THREE.Group, explodeParts: ExplodePart[]) {
  addBox(group, 13.0, 0.32, 11.4, p.darkSlate, 0, 0.16, 0, false, true);
  addBox(group, 10.2, 0.18, 8.6, p.lawn, 0, 0.38, -0.3, false, true);

  // Boulevard road strip along front
  addBox(group, 13.0, 0.14, 1.7, p.warmConcrete, 0, 0.36, 4.6, false, true);

  // Boundary low wall with corner beacons
  const frame = new THREE.Group();
  frame.position.y = 0.46;
  addBox(frame, 10.0, 0.35, 0.18, p.stone, 0, 0.175, -4.5);
  addBox(frame, 10.0, 0.35, 0.18, p.stone, 0, 0.175, 3.85);
  addBox(frame, 0.18, 0.35, 8.4, p.stone, -5.0, 0.175, -0.32);
  addBox(frame, 0.18, 0.35, 8.4, p.stone, 5.0, 0.175, -0.32);
  const corners: Array<[number, number]> = [
    [-5.0, -4.5],
    [5.0, -4.5],
    [-5.0, 3.85],
    [5.0, 3.85],
  ];
  corners.forEach(([x, z]) => {
    addBox(frame, 0.34, 0.9, 0.34, p.bronze, x, 0.45, z);
    addBox(frame, 0.24, 0.16, 0.24, p.accentBlue, x, 0.98, z, false, false);
  });
  group.add(frame);

  // Proposed architectural blueprint wireframe ghost (lifts in Exploded View)
  const ghost = new THREE.Group();
  ghost.position.y = 0.56;
  const ghostEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(6.8, 3.6, 5.2)),
    new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.78 })
  );
  ghostEdges.position.set(0, 1.8, -0.3);
  ghost.add(ghostEdges);
  const ghostInner = new THREE.Mesh(
    new THREE.BoxGeometry(6.7, 3.55, 5.1),
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.11,
      roughness: 0.2,
    })
  );
  ghostInner.position.set(0, 1.8, -0.3);
  ghost.add(ghostInner);
  group.add(ghost);
  explodeParts.push({ object: ghost, baseY: ghost.position.y, liftY: 2.2 });

  addInstancedTrees(group, [
    [-5.8, 0.36, 4.4],
    [-2.4, 0.36, 4.4],
    [2.4, 0.36, 4.4],
    [5.8, 0.36, 4.4],
  ]);

  return {
    accentLights: [],
    recommendedCamera: {
      position: [10.8, 7.6, 10.6] as [number, number, number],
      target: [0, 1.4, 0] as [number, number, number],
    },
  };
}

function buildWarehouseOrRetail(
  p: ReturnType<typeof makeMaterialPalette>,
  group: THREE.Group,
  explodeParts: ExplodePart[],
  isRetail: boolean
) {
  addBox(group, 13.0, 0.34, 10.6, p.darkSlate, 0, 0.17, 0, false, true);
  addBox(group, 12.2, 0.1, 9.8, p.warmConcrete, 0, 0.39, 0, false, true);

  const body = new THREE.Group();
  body.position.y = 0.44;
  addBox(body, 9.6, isRetail ? 2.8 : 3.6, 6.0, isRetail ? p.stone : p.warmConcrete, 0, isRetail ? 1.4 : 1.8, -0.7);
  if (isRetail) {
    addBox(body, 8.2, 1.9, 0.12, p.windowsMat, 0, 1.15, 2.31, false, false);
    addBox(body, 8.5, 2.0, 0.08, p.glass, 0, 1.18, 2.38, false, false);
    addBox(body, 10.2, 0.32, 1.4, p.bronze, 0, 2.65, 2.65);
    addBox(body, 9.8, 0.1, 0.12, p.accentBlue, 0, 2.86, 3.3, false, false);
  } else {
    // Loading bays
    for (let i = -1; i <= 1; i++) {
      addBox(body, 2.1, 2.2, 0.12, p.darkAluminum, i * 2.8, 1.1, 2.32);
    }
    // Clerestory daylight band
    addBox(body, 9.0, 0.48, 0.08, p.glass, 0, 3.05, 2.32, false, false);
  }
  group.add(body);
  explodeParts.push({ object: body, baseY: body.position.y, liftY: 0.4 });

  const roof = new THREE.Group();
  roof.position.y = isRetail ? 3.24 : 4.04;
  addBox(roof, 10.0, 0.28, 6.4, p.darkSlate, 0, 0.14, -0.7);
  for (let x = -3; x <= 3; x += 2) {
    for (let z = -2; z <= 0; z += 1.6) {
      const sp = addBox(roof, 1.55, 0.06, 1.1, p.solar, x, 0.44, z - 0.3);
      sp.rotation.x = 0.18;
    }
  }
  group.add(roof);
  explodeParts.push({ object: roof, baseY: roof.position.y, liftY: 3.6 });

  addInstancedTrees(group, [
    [-5.5, 0.44, 3.2],
    [5.5, 0.44, 3.2],
  ]);

  return {
    accentLights: [],
    recommendedCamera: {
      position: [12.0, 6.8, 12.2] as [number, number, number],
      target: [0, 2.2, 0] as [number, number, number],
    },
  };
}

export function buildArchitecturalModel(kind: Estate3DKind): BuiltArchitecturalModel {
  const palette = makeMaterialPalette();
  const group = new THREE.Group();
  const explodeParts: ExplodePart[] = [];

  let result: { accentLights: THREE.PointLight[]; recommendedCamera: { position: [number, number, number]; target: [number, number, number] } };
  switch (kind) {
    case 'APARTMENT':
      result = buildResidentialTower(palette, group, explodeParts);
      break;
    case 'COMMERCIAL':
    case 'SHOWROOM':
      result = buildCommercialHQ(palette, group, explodeParts);
      break;
    case 'PLOT':
      result = buildPlotModel(palette, group, explodeParts);
      break;
    case 'RETAIL':
      result = buildWarehouseOrRetail(palette, group, explodeParts, true);
      break;
    case 'WAREHOUSE':
      result = buildWarehouseOrRetail(palette, group, explodeParts, false);
      break;
    case 'HOUSE':
    default:
      result = buildModernVilla(palette, group, explodeParts);
      break;
  }

  return {
    group,
    explodeParts,
    windowsMat: palette.windowsMat,
    accentLights: result.accentLights,
    recommendedCamera: result.recommendedCamera,
  };
}

export function buildHeroCityscape(): BuiltHeroCityscape {
  const group = new THREE.Group();

  const towerGlass = new THREE.MeshPhysicalMaterial({
    color: 0x2b6cb0,
    roughness: 0.08,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.88,
  });
  const towerFrame = new THREE.MeshStandardMaterial({
    color: 0x0f1f3a,
    roughness: 0.32,
    metalness: 0.82,
  });
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x0a1930,
    roughness: 0.42,
    metalness: 0.35,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x1e3558,
    roughness: 0.72,
    metalness: 0.14,
  });
  const glowWarm = new THREE.MeshStandardMaterial({
    color: 0xffd7a1,
    emissive: 0xffa84c,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const glowBlue = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x2563eb,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    roughness: 0.05,
    metalness: 0.22,
    clearcoat: 1,
    transparent: true,
    opacity: 0.78,
  });

  // Expansive architectural ground plane blending into horizon fog
  const ground = new THREE.Mesh(new THREE.CircleGeometry(65, 64), plazaMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  group.add(ground);

  // Subtle architectural grid lines on plaza
  const gridHelper = new THREE.GridHelper(48, 24, 0x1d4ed8, 0x112a52);
  gridHelper.position.y = 0.03;
  group.add(gridHelper);

  // Raised masterplan island plinth
  addBox(group, 22, 0.38, 18, stoneMat, 2.2, 0.19, 0, false, true);
  // Glowing infinity plaza reflection strip
  addBox(group, 9.2, 0.12, 2.6, waterMat, 2.2, 0.42, 4.6, false, true);
  addBox(group, 9.4, 0.06, 0.08, glowBlue, 2.2, 0.46, 5.95, false, false);

  const beaconMeshes: THREE.Mesh[] = [];

  // Flagship Tower A (Tallest)
  const makeSkyscraper = (
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    hasSpire: boolean,
    warmRatio: number
  ) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, 0.38, z);
    addBox(tGroup, w, h, d, towerGlass, 0, h / 2, 0, false, false);
    // Floor ribbon strips
    const bands = Math.max(4, Math.floor(h / 1.05));
    for (let i = 1; i < bands; i++) {
      const y = i * (h / bands);
      const isLit = ((i * 7 + Math.round(Math.abs(x) * 3)) % 10) < warmRatio * 10;
      addBox(
        tGroup,
        w + 0.08,
        0.16,
        d + 0.08,
        isLit ? glowWarm : towerFrame,
        0,
        y,
        0,
        false,
        false
      );
    }
    // Corner structural fins
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(tGroup, 0.16, h + 0.25, 0.16, towerFrame, sx * (w / 2), h / 2 + 0.1, sz * (d / 2), false, false);
      }
    }
    // Roof crown glow
    addBox(tGroup, w + 0.14, 0.14, d + 0.14, glowBlue, 0, h + 0.08, 0, false, false);

    if (hasSpire) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.14, 3.2, 8), towerFrame);
      spire.position.set(0, h + 1.7, 0);
      tGroup.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), glowBlue);
      beacon.position.set(0, h + 3.32, 0);
      tGroup.add(beacon);
      beaconMeshes.push(beacon);
    }

    group.add(tGroup);
  };

  makeSkyscraper(2.6, -2.0, 3.4, 3.0, 11.4, true, 0.48);
  makeSkyscraper(7.0, -1.3, 2.9, 2.7, 9.2, false, 0.56);
  // Skybridge joining twin towers
  addBox(group, 2.1, 0.65, 1.35, towerGlass, 4.85, 6.2, -1.65, false, false);
  addBox(group, 2.15, 0.1, 1.4, glowBlue, 4.85, 6.56, -1.65, false, false);

  // Mid-rise terraced towers & villas flanking the masterplan
  makeSkyscraper(-1.8, -3.2, 2.7, 2.6, 6.4, false, 0.62);
  makeSkyscraper(9.6, 2.4, 2.4, 2.4, 5.2, false, 0.5);
  makeSkyscraper(-4.6, 0.6, 2.5, 2.8, 3.8, false, 0.65);
  makeSkyscraper(4.2, -6.4, 3.8, 2.5, 7.6, false, 0.42);
  makeSkyscraper(-0.2, -7.2, 3.1, 2.4, 5.8, false, 0.5);
  makeSkyscraper(8.8, -5.8, 2.6, 2.6, 6.8, false, 0.45);

  // Cantilevered luxury villa pavilion on right foreground
  const villa = new THREE.Group();
  villa.position.set(3.2, 0.38, 1.9);
  addBox(villa, 4.6, 1.35, 2.3, stoneMat, 0, 0.675, 0, false, false);
  addBox(villa, 3.6, 0.92, 0.1, glowWarm, 0, 0.65, 1.16, false, false);
  addBox(villa, 5.4, 0.22, 2.9, towerFrame, 0.35, 1.42, 0.15, false, false);
  addBox(villa, 3.4, 1.1, 2.0, stoneMat, 0.95, 2.05, 0.0, false, false);
  addBox(villa, 2.6, 0.72, 0.1, glowWarm, 0.95, 2.05, 1.02, false, false);
  group.add(villa);

  // Background skyline silhouettes for cinematic city depth
  const backCoords: Array<[number, number, number, number, number]> = [
    [-12, -13, 3.2, 3.2, 8.5],
    [-7.5, -14, 2.8, 2.6, 11.2],
    [-2.5, -15, 3.6, 3.0, 9.8],
    [3.2, -14.5, 2.9, 2.9, 13.5],
    [9.4, -13.5, 3.4, 2.8, 10.1],
    [14.5, -11, 3.2, 3.2, 8.0],
    [-14.5, -5.5, 2.8, 2.8, 6.2],
    [15.2, -2.5, 2.9, 2.8, 6.9],
  ];
  backCoords.forEach(([x, z, w, d, h]) => {
    const silhouette = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: 0x0c2142,
        roughness: 0.62,
        metalness: 0.25,
      })
    );
    silhouette.position.set(x, h / 2, z);
    group.add(silhouette);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.12, d + 0.06), glowBlue);
    rim.position.set(x, h + 0.06, z);
    group.add(rim);
  });

  // Landscaped boulevard trees
  addInstancedTrees(
    group,
    [
      [-3.4, 0.38, 4.9],
      [-5.6, 0.38, 4.9],
      [7.4, 0.38, 4.9],
      [9.4, 0.38, 5.2],
      [-1.1, 0.38, 3.4],
      [0.4, 0.38, 3.4],
    ],
    0.55,
    true
  );

  // Subtle holographic orbital rings floating around skyline
  const skyRings = new THREE.Group();
  skyRings.position.set(3.2, 7.6, -1.6);
  const ringMat1 = new THREE.MeshBasicMaterial({
    color: 0x60a5fa,
    transparent: true,
    opacity: 0.22,
  });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(8.8, 0.035, 8, 96), ringMat1);
  ring1.rotation.x = Math.PI / 2.25;
  ring1.rotation.y = 0.22;
  skyRings.add(ring1);

  const ringMat2 = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.14,
  });
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(11.4, 0.025, 8, 96), ringMat2);
  ring2.rotation.x = Math.PI / 2.1;
  ring2.rotation.y = -0.35;
  skyRings.add(ring2);
  group.add(skyRings);

  // Atmospheric floating light motes
  const moteCount = 160;
  const positions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 34;
    positions[i * 3 + 1] = 1.2 + Math.random() * 14;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 26;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0x93c5fd,
    size: 0.11,
    transparent: true,
    opacity: 0.65,
    sizeAttenuation: true,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  return {
    group,
    motes,
    skyRings,
    heroGlowMats: [glowWarm, glowBlue],
    beaconMeshes,
  };
}
