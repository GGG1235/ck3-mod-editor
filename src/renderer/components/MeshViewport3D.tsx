import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Box,
  Grid,
  Image as ImageIcon,
  MapPin,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  Layers,
} from 'lucide-react';
import type { PdxMeshData } from '../../shared/types';

export type MeshDisplayMode = 'textured' | 'solid' | 'wireframe';

export interface MeshViewport3DProps {
  mesh: PdxMeshData | null;
  displayMode?: MeshDisplayMode;
  onDisplayModeChange?: (mode: MeshDisplayMode) => void;
  showGrid?: boolean;
  showLocators?: boolean;
  className?: string;
}

interface OrbitState {
  theta: number;
  phi: number;
  radius: number;
  target: THREE.Vector3;
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const anyChild = child as THREE.Mesh;
    if (anyChild.geometry && typeof anyChild.geometry.dispose === 'function') {
      anyChild.geometry.dispose();
    }
    const mat = anyChild.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => disposeMaterial(m));
    } else if (mat) {
      disposeMaterial(mat);
    }
  });
}

function disposeMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (std.map) {
    std.map.dispose();
    std.map = null;
  }
  if (std.normalMap) {
    std.normalMap.dispose();
    std.normalMap = null;
  }
  mat.dispose();
}

export const MeshViewport3D: React.FC<MeshViewport3DProps> = ({
  mesh,
  displayMode: controlledMode,
  onDisplayModeChange,
  showGrid: initialShowGrid = true,
  showLocators: initialShowLocators = true,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [internalMode, setInternalMode] = useState<MeshDisplayMode>('textured');
  const [showGrid, setShowGrid] = useState(initialShowGrid);
  const [showLocators, setShowLocators] = useState(initialShowLocators);
  const [flipUvY, setFlipUvY] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const activeMode = controlledMode ?? internalMode;

  const setMode = (next: MeshDisplayMode) => {
    if (controlledMode === undefined) {
      setInternalMode(next);
    }
    onDisplayModeChange?.(next);
  };

  // Persistent refs for Three.js objects across reactive updates
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const locatorGroupRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const loadedTextureRef = useRef<THREE.Texture | null>(null);

  const orbitRef = useRef<OrbitState>({
    theta: 0.72,
    phi: 1.12,
    radius: 6,
    target: new THREE.Vector3(0, 0, 0),
  });
  const defaultOrbitRef = useRef<OrbitState>({
    theta: 0.72,
    phi: 1.12,
    radius: 6,
    target: new THREE.Vector3(0, 0, 0),
  });

  const applyOrbit = () => {
    const cam = cameraRef.current;
    if (!cam) return;
    const { theta, phi, radius, target } = orbitRef.current;
    const clampedPhi = Math.max(0.06, Math.min(Math.PI - 0.06, phi));
    const sinPhi = Math.sin(clampedPhi);
    cam.position.set(
      target.x + radius * sinPhi * Math.sin(theta),
      target.y + radius * Math.cos(clampedPhi),
      target.z + radius * sinPhi * Math.cos(theta)
    );
    cam.lookAt(target);
  };

  const resetCamera = () => {
    const def = defaultOrbitRef.current;
    orbitRef.current = {
      theta: def.theta,
      phi: def.phi,
      radius: def.radius,
      target: def.target.clone(),
    };
    applyOrbit();
  };

  // Initialize Three.js WebGL renderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : '无法初始化 WebGL 渲染上下文');
      return;
    }

    setWebglError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0f16');

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 5000);

    // Royal studio 3-point lighting
    const ambient = new THREE.AmbientLight('#cfd8e8', 0.55);
    const hemi = new THREE.HemisphereLight('#f0eadc', '#202636', 0.75);
    const keyLight = new THREE.DirectionalLight('#fff2d6', 2.0);
    keyLight.position.set(8, 12, 10);
    const rimLight = new THREE.DirectionalLight('#6d8fd1', 0.85);
    rimLight.position.set(-10, 5, -8);
    scene.add(ambient, hemi, keyLight, rimLight);

    // Grid floor
    const grid = new THREE.GridHelper(10, 20, 0x5c4b1c, 0x222938);
    grid.visible = showGrid;
    scene.add(grid);

    const modelGroup = new THREE.Group();
    const locatorGroup = new THREE.Group();
    locatorGroup.visible = showLocators;
    scene.add(modelGroup, locatorGroup);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    modelGroupRef.current = modelGroup;
    locatorGroupRef.current = locatorGroup;
    gridRef.current = grid;

    applyOrbit();

    // Pointer orbit/pan/zoom controls
    let isDragging = false;
    let dragButton = 0;
    let shiftPressed = false;
    let lastX = 0;
    let lastY = 0;

    const dom = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragButton = e.button;
      shiftPressed = e.shiftKey;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      const isPan = dragButton === 1 || dragButton === 2 || (dragButton === 0 && (e.shiftKey || shiftPressed));
      if (isPan) {
        const panScale = orbitRef.current.radius * 0.0018;
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
        const up = new THREE.Vector3().crossVectors(right, forward).normalize();
        orbitRef.current.target.addScaledVector(right, -dx * panScale);
        orbitRef.current.target.addScaledVector(up, dy * panScale);
      } else {
        orbitRef.current.theta -= dx * 0.0075;
        orbitRef.current.phi = Math.max(
          0.06,
          Math.min(Math.PI - 0.06, orbitRef.current.phi - dy * 0.0075)
        );
      }
      applyOrbit();
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      orbitRef.current.radius = Math.max(0.05, Math.min(2000, orbitRef.current.radius * factor));
      applyOrbit();
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', onContextMenu);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const renderLoop = () => {
      rafId = window.requestAnimationFrame(renderLoop);
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);

      if (loadedTextureRef.current) {
        loadedTextureRef.current.dispose();
        loadedTextureRef.current = null;
      }
      disposeObject3D(modelGroup);
      disposeObject3D(locatorGroup);
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) {
        grid.material.forEach((m) => m.dispose());
      } else {
        grid.material.dispose();
      }
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      modelGroupRef.current = null;
      locatorGroupRef.current = null;
      gridRef.current = null;
    };
  }, []);

  // Toggle grid visibility
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // Toggle locator visibility
  useEffect(() => {
    if (locatorGroupRef.current) {
      locatorGroupRef.current.visible = showLocators;
    }
  }, [showLocators]);

  // Rebuild geometry & load diffuse texture whenever mesh/mode/flipUvY changes
  useEffect(() => {
    const modelGroup = modelGroupRef.current;
    const locatorGroup = locatorGroupRef.current;
    const grid = gridRef.current;
    const camera = cameraRef.current;
    if (!modelGroup || !locatorGroup || !grid || !camera) return;

    let cancelled = false;

    // Clear previous objects
    while (modelGroup.children.length > 0) {
      const child = modelGroup.children[0];
      modelGroup.remove(child);
      disposeObject3D(child);
    }
    while (locatorGroup.children.length > 0) {
      const child = locatorGroup.children[0];
      locatorGroup.remove(child);
      disposeObject3D(child);
    }
    if (loadedTextureRef.current) {
      loadedTextureRef.current.dispose();
      loadedTextureRef.current = null;
    }

    if (!mesh || mesh.subMeshes.length === 0) {
      grid.position.set(0, 0, 0);
      grid.scale.set(1, 1, 1);
      return;
    }

    const buildSceneMeshes = (texture: THREE.Texture | null) => {
      if (cancelled || !modelGroupRef.current || !locatorGroupRef.current) {
        if (texture) texture.dispose();
        return;
      }

      const rawBox = new THREE.Box3();
      const subMeshEntries: Array<{ geo: THREE.BufferGeometry; name: string }> = [];

      for (const sm of mesh.subMeshes) {
        if (!sm.positions || sm.positions.length < 3) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(sm.positions, 3));

        if (sm.normals && sm.normals.length === sm.positions.length) {
          geo.setAttribute('normal', new THREE.Float32BufferAttribute(sm.normals, 3));
        }

        if (sm.uvs && sm.uvs.length >= (sm.positions.length / 3) * 2) {
          geo.setAttribute(
            'uv',
            new THREE.Float32BufferAttribute(sm.uvs.slice(0, (sm.positions.length / 3) * 2), 2)
          );
        }

        if (sm.indices && sm.indices.length >= 3) {
          geo.setIndex(sm.indices);
        }

        if (!geo.getAttribute('normal')) {
          geo.computeVertexNormals();
        }
        geo.computeBoundingBox();
        if (geo.boundingBox) {
          rawBox.union(geo.boundingBox);
        }

        const useTextured = activeMode === 'textured' && texture !== null;
        const mat = new THREE.MeshStandardMaterial({
          color: useTextured
            ? 0xffffff
            : activeMode === 'wireframe'
              ? 0xd4af37
              : 0xb9b09c,
          map: useTextured ? texture : null,
          metalness: activeMode === 'solid' ? 0.35 : 0.15,
          roughness: activeMode === 'solid' ? 0.52 : 0.65,
          wireframe: activeMode === 'wireframe',
          side: THREE.DoubleSide,
        });

        const threeMesh = new THREE.Mesh(geo, mat);
        threeMesh.name = sm.name || 'submesh';
        modelGroup.add(threeMesh);
        subMeshEntries.push({ geo, name: sm.name });
      }

      if (subMeshEntries.length === 0) return;

      // Center bounding box on X/Z and place bottom on Y=0
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      rawBox.getCenter(center);
      rawBox.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.05);

      const offsetX = -center.x;
      const offsetY = -rawBox.min.y;
      const offsetZ = -center.z;
      modelGroup.position.set(offsetX, offsetY, offsetZ);

      // Fit grid beneath model
      const gridSize = Math.max(maxDim * 2.4, 1);
      grid.position.set(0, 0, 0);
      grid.scale.set(gridSize / 10, 1, gridSize / 10);

      // Render locator markers
      const markerRadius = Math.max(maxDim * 0.022, 0.008);
      for (const loc of mesh.locators || []) {
        if (!loc.position || loc.position.length < 3) continue;
        const sphereGeo = new THREE.SphereGeometry(markerRadius, 12, 12);
        const sphereMat = new THREE.MeshBasicMaterial({ color: 0xe8c962 });
        const marker = new THREE.Mesh(sphereGeo, sphereMat);
        marker.position.set(
          loc.position[0] + offsetX,
          loc.position[1] + offsetY,
          loc.position[2] + offsetZ
        );
        marker.name = loc.name;
        locatorGroup.add(marker);
      }

      // Auto-fit camera distance
      const target = new THREE.Vector3(0, size.y * 0.5, 0);
      const fovRad = (camera.fov * Math.PI) / 180;
      const fitDist = Math.max((maxDim / (2 * Math.tan(fovRad / 2))) * 1.65, 0.15);
      camera.near = Math.max(fitDist * 0.005, 0.001);
      camera.far = Math.max(fitDist * 60, 100);
      camera.updateProjectionMatrix();

      defaultOrbitRef.current = {
        theta: 0.72,
        phi: 1.12,
        radius: fitDist,
        target: target.clone(),
      };
      orbitRef.current = {
        theta: 0.72,
        phi: 1.12,
        radius: fitDist,
        target: target.clone(),
      };
      applyOrbit();
    };

    if (activeMode === 'textured' && mesh.diffuseDataUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(
        mesh.diffuseDataUrl,
        (tex) => {
          if (cancelled) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.flipY = flipUvY;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.needsUpdate = true;
          loadedTextureRef.current = tex;
          buildSceneMeshes(tex);
        },
        undefined,
        () => {
          buildSceneMeshes(null);
        }
      );
    } else {
      buildSceneMeshes(null);
    }

    return () => {
      cancelled = true;
    };
  }, [mesh, activeMode, flipUvY]);

  const hasTexture = Boolean(mesh?.diffuseDataUrl);

  return (
    <div
      className={`relative w-full h-full min-h-[320px] rounded-lg border border-[#2a3142] bg-[#0c0f16] overflow-hidden select-none ${className}`}
    >
      {/* WebGL Canvas Host */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Fallback when WebGL unavailable */}
      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f1117]/95 text-center p-6">
          <AlertTriangle className="w-8 h-8 text-amber-400 mb-2" />
          <p className="text-sm font-medium text-[#e8e2d5]">WebGL 视口初始化失败</p>
          <p className="text-xs text-[#9aa3b2] mt-1 font-mono">{webglError}</p>
        </div>
      )}

      {/* Empty state overlay */}
      {!webglError && !mesh && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center p-6">
          <Box className="w-10 h-10 text-[#3c4660] mb-3" />
          <p className="text-sm text-[#b4bccb]">从左侧选择一个 <span className="font-mono text-[#e8c962]">.mesh</span> 模型文件以预览 3D 几何体</p>
          <p className="text-xs text-[#6f7a8f] mt-1">支持左键旋转、右键/Shift+左键平移、滚轮缩放</p>
        </div>
      )}

      {/* Floating Top Toolbar */}
      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-0.5 rounded-md border border-[#2a3142] bg-[#171b24]/90 backdrop-blur px-1 py-1 shadow-lg">
          <button
            type="button"
            onClick={() => setMode('textured')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
              activeMode === 'textured'
                ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
            }`}
            title={hasTexture ? '贴图材质模式' : '无可用漫反射贴图，将回退显示实体材质'}
          >
            <ImageIcon className="w-3 h-3" />
            贴图
          </button>
          <button
            type="button"
            onClick={() => setMode('solid')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
              activeMode === 'solid'
                ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
            }`}
          >
            <Layers className="w-3 h-3" />
            实体
          </button>
          <button
            type="button"
            onClick={() => setMode('wireframe')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
              activeMode === 'wireframe'
                ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
            }`}
          >
            <Box className="w-3 h-3" />
            线框
          </button>
        </div>

        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-md border border-[#2a3142] bg-[#171b24]/90 backdrop-blur px-1.5 py-1 shadow-lg">
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors ${
              showGrid ? 'text-[#e8c962] bg-[#d4af37]/15' : 'text-[#9aa3b2] hover:text-[#e8e2d5]'
            }`}
            title="显示/隐藏网格地面"
          >
            <Grid className="w-3 h-3" />
            网格
          </button>
          <button
            type="button"
            onClick={() => setShowLocators((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors ${
              showLocators ? 'text-[#e8c962] bg-[#d4af37]/15' : 'text-[#9aa3b2] hover:text-[#e8e2d5]'
            }`}
            title="显示/隐藏挂点 (Locators)"
          >
            <MapPin className="w-3 h-3" />
            挂点
          </button>
          {hasTexture && (
            <button
              type="button"
              onClick={() => setFlipUvY((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors ${
                flipUvY ? 'text-emerald-300 bg-emerald-500/15' : 'text-[#9aa3b2] hover:text-[#e8e2d5]'
              }`}
              title="翻转贴图 UV V 坐标 (flipY)"
            >
              <RefreshCw className="w-3 h-3" />
              翻转UV
            </button>
          )}
          <button
            type="button"
            onClick={resetCamera}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#9aa3b2] hover:text-[#e8e2d5] transition-colors"
            title="重置视角"
          >
            <RotateCcw className="w-3 h-3" />
            重置
          </button>
        </div>
      </div>

      {/* Bottom HUD Stats */}
      {mesh && (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px]">
          <div className="inline-flex items-center gap-2 rounded-md border border-[#2a3142] bg-[#171b24]/85 backdrop-blur px-2.5 py-1 text-[#b4bccb] font-mono">
            <span>顶点 <strong className="text-[#e8e2d5]">{mesh.vertexCount.toLocaleString()}</strong></span>
            <span className="text-[#3c4660]">|</span>
            <span>三角面 <strong className="text-[#e8e2d5]">{mesh.triangleCount.toLocaleString()}</strong></span>
            <span className="text-[#3c4660]">|</span>
            <span>子网格 <strong className="text-[#e8e2d5]">{mesh.subMeshes.length}</strong></span>
            {activeMode === 'textured' && !hasTexture && (
              <>
                <span className="text-[#3c4660]">|</span>
                <span className="text-amber-300 font-sans">无漫反射贴图</span>
              </>
            )}
          </div>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-md border border-[#2a3142]/70 bg-[#171b24]/75 backdrop-blur px-2 py-1 text-[#7d889e]">
            <span>左键旋转</span>
            <span>右键/Shift平移</span>
            <span>滚轮缩放</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeshViewport3D;
