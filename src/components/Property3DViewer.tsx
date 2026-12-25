import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Layers,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Sunrise,
} from 'lucide-react';
import {
  buildArchitecturalModel,
  detectSoftwareWebGL,
  disposeObject3D,
  prefersReducedMotion,
  type Estate3DKind,
} from '../lib/estate3dModels';

type LightingPreset = 'day' | 'golden' | 'night';

interface Property3DViewerProps {
  kind: Estate3DKind;
  title: string;
  subtitle?: string;
  heightClass?: string;
  initialPreset?: LightingPreset;
}

const LIGHTING_CONFIGS: Record<
  LightingPreset,
  {
    bg: number;
    fog: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    keyColor: number;
    keyInt: number;
    keyPos: [number, number, number];
    rimColor: number;
    rimInt: number;
    windowEmissive: number;
    exposure: number;
    accentInt: number;
  }
> = {
  day: {
    bg: 0xdbeafe,
    fog: 0xdbeafe,
    hemiSky: 0xffffff,
    hemiGround: 0x7a8a9e,
    hemiInt: 1.15,
    keyColor: 0xfff8ed,
    keyInt: 2.35,
    keyPos: [14, 18, 12],
    rimColor: 0x93c5fd,
    rimInt: 0.7,
    windowEmissive: 0.14,
    exposure: 1.05,
    accentInt: 0.5,
  },
  golden: {
    bg: 0x1c2742,
    fog: 0x1c2742,
    hemiSky: 0xf9b27a,
    hemiGround: 0x18243b,
    hemiInt: 0.78,
    keyColor: 0xffb36c,
    keyInt: 2.45,
    keyPos: [18, 9, 10],
    rimColor: 0x60a5fa,
    rimInt: 1.1,
    windowEmissive: 0.95,
    exposure: 1.12,
    accentInt: 4.5,
  },
  night: {
    bg: 0x071326,
    fog: 0x071326,
    hemiSky: 0x3b82f6,
    hemiGround: 0x09111f,
    hemiInt: 0.45,
    keyColor: 0x93c5fd,
    keyInt: 0.85,
    keyPos: [-12, 16, -10],
    rimColor: 0x2563eb,
    rimInt: 1.35,
    windowEmissive: 1.65,
    exposure: 1.18,
    accentInt: 6.5,
  },
};

export function Property3DViewer({
  kind,
  title,
  subtitle,
  heightClass = 'h-[420px] sm:h-[460px]',
  initialPreset = 'golden',
}: Property3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<LightingPreset>(initialPreset);
  const [exploded, setExploded] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [webglError, setWebglError] = useState(false);

  // Refs synced to live Three.js loop without remounting the WebGL context
  const presetRef = useRef<LightingPreset>(initialPreset);
  const explodedRef = useRef(false);
  const autoRotateRef = useRef(true);
  const resetTriggerRef = useRef<(() => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    presetRef.current = preset;
    requestRenderRef.current?.();
  }, [preset]);

  useEffect(() => {
    explodedRef.current = exploded;
    requestRenderRef.current?.();
  }, [exploded]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    requestRenderRef.current?.();
  }, [autoRotate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { supported, isSoftware } = detectSoftwareWebGL();
    if (!supported) {
      setWebglError(true);
      return;
    }

    const reducedMotion = prefersReducedMotion();
    let disposed = false;
    let contextLost = false;
    let rafId = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftware,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = !isSoftware;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const model = buildArchitecturalModel(kind);
    scene.add(model.group);

    // Subtle ground studio disc receiving crisp shadows
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.92,
      metalness: 0.04,
    });
    const floorDisc = new THREE.Mesh(new THREE.CircleGeometry(30, 48), floorMat);
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -0.02;
    floorDisc.receiveShadow = true;
    scene.add(floorDisc);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.4, 140);
    camera.position.set(...model.recommendedCamera.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...model.recommendedCamera.target);
    controls.enableDamping = !isSoftware;
    controls.dampingFactor = 0.06;
    controls.minDistance = 6.5;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.autoRotate = !isSoftware && !reducedMotion && autoRotateRef.current;
    controls.autoRotateSpeed = 0.85;
    controls.update();

    // Lighting rig
    const hemi = new THREE.HemisphereLight(0xffffff, 0x18243b, 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffb36c, 2.2);
    key.position.set(14, 16, 12);
    key.castShadow = !isSoftware;
    if (!isSoftware) {
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -12;
      key.shadow.camera.right = 12;
      key.shadow.camera.top = 12;
      key.shadow.camera.bottom = -12;
      key.shadow.bias = -0.0005;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x60a5fa, 1.0);
    rim.position.set(-14, 10, -12);
    scene.add(rim);

    const applyLightingPreset = (name: LightingPreset) => {
      const cfg = LIGHTING_CONFIGS[name];
      scene.background = new THREE.Color(cfg.bg);
      scene.fog = new THREE.FogExp2(cfg.fog, 0.02);
      floorMat.color.setHex(name === 'day' ? 0xcbd5e1 : name === 'golden' ? 0x172034 : 0x0a1426);
      hemi.color.setHex(cfg.hemiSky);
      hemi.groundColor.setHex(cfg.hemiGround);
      hemi.intensity = cfg.hemiInt;
      key.color.setHex(cfg.keyColor);
      key.intensity = cfg.keyInt;
      key.position.set(...cfg.keyPos);
      rim.color.setHex(cfg.rimColor);
      rim.intensity = cfg.rimInt;
      model.windowsMat.emissiveIntensity = cfg.windowEmissive;
      model.accentLights.forEach((l) => {
        l.intensity = cfg.accentInt;
      });
      renderer.toneMappingExposure = cfg.exposure;
    };

    applyLightingPreset(presetRef.current);

    let lastAppliedPreset = presetRef.current;
    let explodeFactor = 0;

    const resetCamera = () => {
      camera.position.set(...model.recommendedCamera.position);
      controls.target.set(...model.recommendedCamera.target);
      controls.update();
      scheduleRender();
    };
    resetTriggerRef.current = resetCamera;

    const renderOnce = () => {
      if (disposed || contextLost) return;

      if (lastAppliedPreset !== presetRef.current) {
        applyLightingPreset(presetRef.current);
        lastAppliedPreset = presetRef.current;
      }

      const targetExplode = explodedRef.current ? 1 : 0;
      const step = isSoftware || reducedMotion ? 1 : 0.1;
      explodeFactor += (targetExplode - explodeFactor) * step;
      if (Math.abs(targetExplode - explodeFactor) < 0.002) {
        explodeFactor = targetExplode;
      }

      model.explodeParts.forEach((part) => {
        part.object.position.y = part.baseY + part.liftY * explodeFactor;
      });

      controls.autoRotate = !isSoftware && !reducedMotion && autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);
    };

    let softwareQueued = false;
    const scheduleRender = () => {
      if (disposed || contextLost || softwareQueued) return;
      softwareQueued = true;
      rafId = requestAnimationFrame(() => {
        softwareQueued = false;
        renderOnce();
      });
    };
    requestRenderRef.current = scheduleRender;

    controls.addEventListener('change', () => {
      if (isSoftware) scheduleRender();
    });

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderOnce();
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      cancelAnimationFrame(rafId);
      setWebglError(true);
    };

    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    window.addEventListener('resize', handleResize);

    // Initial frame
    renderOnce();

    // Smooth hardware GPU animation loop
    const animate = () => {
      if (disposed || contextLost) return;
      renderOnce();
      rafId = requestAnimationFrame(animate);
    };
    if (!isSoftware) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resetTriggerRef.current = null;
      requestRenderRef.current = null;
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('resize', handleResize);
      disposeObject3D(model.group);
      floorDisc.geometry.dispose();
      floorMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [kind]);

  const isLightPreset = preset === 'day';

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-blue-200/80 shadow-xl dark:border-slate-700 ${heightClass} ${
        isLightPreset ? 'bg-blue-100' : 'bg-[#071326]'
      }`}
    >
      {webglError ? (
        <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900">
          <p className="font-display text-lg font-bold">3D Architectural Preview</p>
          <p className="mt-2 max-w-sm text-xs text-blue-200">
            Interactive 3D view requires WebGL acceleration on this browser. Switch back to Photos or Satellite View to inspect {title}.
          </p>
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Subtle Top Identity Overlay */}
      <div className="pointer-events-none absolute left-4 top-4 right-4 flex items-start justify-between gap-2">
        <div
          className={`rounded-xl border px-3 py-1.5 backdrop-blur-md ${
            isLightPreset
              ? 'border-slate-900/10 bg-white/80 text-slate-900'
              : 'border-white/15 bg-slate-950/60 text-white'
          }`}
        >
          <p className="text-[11px] font-bold tracking-wide">{title}</p>
          {subtitle && (
            <p className={`text-[10px] ${isLightPreset ? 'text-slate-600' : 'text-blue-200'}`}>
              {subtitle}
            </p>
          )}
        </div>
        <span
          className={`hidden sm:inline-flex items-center rounded-lg border px-2.5 py-1 text-[10px] font-medium backdrop-blur-md ${
            isLightPreset
              ? 'border-slate-900/10 bg-white/75 text-slate-700'
              : 'border-white/15 bg-slate-950/60 text-blue-100'
          }`}
        >
          Drag to orbit &middot; Scroll to zoom
        </span>
      </div>

      {/* Bottom Interactive Controls Bar */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        {/* Lighting Mode Selector */}
        <div
          className={`inline-flex items-center gap-1 rounded-xl border p-1 backdrop-blur-md ${
            isLightPreset
              ? 'border-slate-900/10 bg-white/85 text-slate-700'
              : 'border-white/15 bg-slate-950/70 text-slate-200'
          }`}
          role="group"
          aria-label="3D lighting mood"
        >
          <button
            type="button"
            onClick={() => setPreset('day')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              preset === 'day'
                ? 'bg-blue-600 text-white'
                : isLightPreset
                  ? 'hover:bg-slate-200/70'
                  : 'hover:bg-white/10'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Day</span>
          </button>
          <button
            type="button"
            onClick={() => setPreset('golden')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              preset === 'golden'
                ? 'bg-amber-500 text-slate-950'
                : isLightPreset
                  ? 'hover:bg-slate-200/70'
                  : 'hover:bg-white/10'
            }`}
          >
            <Sunrise className="w-3.5 h-3.5" />
            <span>Golden</span>
          </button>
          <button
            type="button"
            onClick={() => setPreset('night')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              preset === 'night'
                ? 'bg-blue-600 text-white'
                : isLightPreset
                  ? 'hover:bg-slate-200/70'
                  : 'hover:bg-white/10'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Night</span>
          </button>
        </div>

        {/* Inspection Tools */}
        <div
          className={`inline-flex items-center gap-1 rounded-xl border p-1 backdrop-blur-md ${
            isLightPreset
              ? 'border-slate-900/10 bg-white/85 text-slate-700'
              : 'border-white/15 bg-slate-950/70 text-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => setExploded((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              exploded
                ? 'bg-blue-600 text-white'
                : isLightPreset
                  ? 'hover:bg-slate-200/70'
                  : 'hover:bg-white/10'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{exploded ? 'Assemble' : 'Explode Floors'}</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            aria-label={autoRotate ? 'Pause rotation' : 'Auto rotate'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              isLightPreset ? 'hover:bg-slate-200/70' : 'hover:bg-white/10'
            }`}
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => resetTriggerRef.current?.()}
            aria-label="Reset camera view"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              isLightPreset ? 'hover:bg-slate-200/70' : 'hover:bg-white/10'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
