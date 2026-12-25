import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildHeroCityscape,
  detectSoftwareWebGL,
  disposeObject3D,
  prefersReducedMotion,
} from '../lib/estate3dModels';

interface Scroll3DShowcaseProps {
  /** Optional className for sizing container */
  className?: string;
}

export function Scroll3DShowcase({ className = '' }: Scroll3DShowcaseProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { supported, isSoftware } = detectSoftwareWebGL();
    if (!supported) {
      setFallback(true);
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
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = false;
    renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x061329, 1);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x081933, 0.024);

    // PMREM procedural studio environment for crisp glass & bronze reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 160);
    camera.position.set(-10.5, 7.6, 20.5);

    // Blue-hour luxury lighting rig
    const hemiLight = new THREE.HemisphereLight(0x8bb8ff, 0x0b1628, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffdfb0, 1.85);
    keyLight.position.set(16, 22, 18);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x3b82f6, 1.25);
    rimLight.position.set(-18, 12, -14);
    scene.add(rimLight);

    const fillPoint = new THREE.PointLight(0x38bdf8, 14, 34, 1.4);
    fillPoint.position.set(4.5, 8.5, 6);
    scene.add(fillPoint);

    const city = buildHeroCityscape();
    scene.add(city.group);

    // Smooth camera state driven by scroll + subtle pointer parallax
    let targetScroll = 0;
    let currentScroll = 0;
    let targetPointerX = 0;
    let targetPointerY = 0;
    let pointerX = 0;
    let pointerY = 0;

    const updateScrollTarget = () => {
      const heroH = Math.max(container.clientHeight, window.innerHeight * 0.75);
      const ratio = Math.min(Math.max(window.scrollY / heroH, 0), 1.4);
      targetScroll = ratio;
      if (isSoftware || reducedMotion) {
        scheduleRender();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      targetPointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      targetPointerY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      if (isSoftware) {
        scheduleRender();
      }
    };

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderFrame(performance.now() * 0.001);
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      cancelAnimationFrame(rafId);
      setFallback(true);
    };

    const handleContextRestored = () => {
      contextLost = false;
      setFallback(false);
      scheduleRender();
    };

    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    window.addEventListener('scroll', updateScrollTarget, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('resize', handleResize);

    const lookTarget = new THREE.Vector3(1.6, 4.1, -1.2);
    const clockStart = performance.now();

    const applyCameraAndMotion = (elapsed: number) => {
      const lerpAmt = isSoftware || reducedMotion ? 1 : 0.07;
      currentScroll += (targetScroll - currentScroll) * lerpAmt;
      pointerX += (targetPointerX - pointerX) * (isSoftware ? 1 : 0.05);
      pointerY += (targetPointerY - pointerY) * (isSoftware ? 1 : 0.05);

      const idleAngle = reducedMotion || isSoftware ? 0 : Math.sin(elapsed * 0.16) * 0.08;
      // Scrolling rotates camera around the illuminated twin towers and glides closer/higher
      const angle = -0.34 + currentScroll * 0.92 + idleAngle + pointerX * 0.09;
      const radius = 23.0 - currentScroll * 5.8;
      const elev = 7.4 + currentScroll * 4.4 - pointerY * 0.7;

      camera.position.set(
        2.0 + Math.sin(angle) * radius,
        Math.max(elev, 3.6),
        -1.2 + Math.cos(angle) * radius
      );

      lookTarget.set(
        0.5 + currentScroll * 2.2,
        4.2 + currentScroll * 0.65,
        -1.6
      );
      camera.lookAt(lookTarget);

      // Gentle motion on atmospheric rings, motes & beacon pulse
      if (!reducedMotion) {
        city.skyRings.rotation.z = elapsed * 0.055 + currentScroll * 0.6;
        city.skyRings.position.y = 7.6 + Math.sin(elapsed * 0.6) * 0.25;
        city.motes.rotation.y = elapsed * 0.02 + currentScroll * 0.25;
        const pulse = 1.0 + Math.sin(elapsed * 2.8) * 0.35;
        city.beaconMeshes.forEach((b) => {
          b.scale.setScalar(pulse * 0.85 + 0.25);
        });
      }
    };

    const renderFrame = (elapsed: number) => {
      if (disposed || contextLost) return;
      applyCameraAndMotion(elapsed);
      renderer.render(scene, camera);
    };

    let softwareRenderQueued = false;
    const scheduleRender = () => {
      if (disposed || contextLost || softwareRenderQueued) return;
      softwareRenderQueued = true;
      rafId = requestAnimationFrame(() => {
        softwareRenderQueued = false;
        renderFrame((performance.now() - clockStart) * 0.001);
      });
    };

    // Initial render
    updateScrollTarget();
    renderFrame(0);

    // Continuous smooth loop only on hardware GPU & when motion is allowed
    const animate = () => {
      if (disposed || contextLost) return;
      const elapsed = (performance.now() - clockStart) * 0.001;
      renderFrame(elapsed);
      rafId = requestAnimationFrame(animate);
    };

    if (!isSoftware && !reducedMotion) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('scroll', updateScrollTarget);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      disposeObject3D(city.group);
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-br from-[#061329] via-[#0c2650] to-[#113670] ${className}`}
      >
        <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_72%_40%,#38bdf8_0%,transparent_48%),radial-gradient(circle_at_24%_75%,#1d4ed8_0%,transparent_45%)]" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#061329] ${className}`}
    />
  );
}
