import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Hand,
  Loader2,
  Maximize2,
  Paintbrush,
  Plus,
  RefreshCw,
  Save,
  Search,
  Undo2,
  AlertTriangle,
  Map as MapIcon,
  Info,
} from 'lucide-react';
import type {
  HistoryProvinceEntry,
  MapDataBundle,
  MapProvinceDef,
} from '../../shared/types';

export interface MapEditorViewProps {
  modPath: string;
  onDirtyChange?: (dirty: boolean) => void;
  onNotify?: (type: 'success' | 'error' | 'info' | 'warning', message: string) => void;
}

type MapTool = 'inspect' | 'pan' | 'paint';

interface UndoPatch {
  x: number;
  y: number;
  width: number;
  height: number;
  imageData: ImageData;
}

interface HoverInfo {
  screenX: number;
  screenY: number;
  mapX: number;
  mapY: number;
  r: number;
  g: number;
  b: number;
  def?: MapProvinceDef;
  titleId?: string;
  history?: HistoryProvinceEntry;
}

const MAX_UNDO_STEPS = 15;

function rgbKey(r: number, g: number, b: number): number {
  return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
}

function rgbCss(r: number, g: number, b: number): string {
  return `rgb(${r}, ${g}, ${b})`;
}

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function allocateUniqueRgb(existing: MapProvinceDef[]): [number, number, number] {
  const used = new Set<number>();
  used.add(rgbKey(0, 0, 0));
  used.add(rgbKey(255, 255, 255));
  for (const d of existing) {
    used.add(rgbKey(d.r, d.g, d.b));
  }
  for (let i = 0; i < 4000; i++) {
    const r = 12 + Math.floor(Math.random() * 232);
    const g = 12 + Math.floor(Math.random() * 232);
    const b = 12 + Math.floor(Math.random() * 232);
    if (!used.has(rgbKey(r, g, b))) return [r, g, b];
  }
  for (let r = 1; r < 255; r += 3) {
    for (let g = 1; g < 255; g += 3) {
      for (let b = 1; b < 255; b += 3) {
        if (!used.has(rgbKey(r, g, b))) return [r, g, b];
      }
    }
  }
  return [123, 45, 210];
}

export const MapEditorView: React.FC<MapEditorViewProps> = ({ modPath, onNotify, onDirtyChange }) => {
  const notify = useCallback(
    (type: 'success' | 'error' | 'info' | 'warning', message: string) => {
      onNotify?.(type, message);
    },
    [onNotify]
  );

  const [bundle, setBundle] = useState<MapDataBundle | null>(null);
  const [definitions, setDefinitions] = useState<MapProvinceDef[]>([]);
  const [provinceHistory, setProvinceHistory] = useState<Record<number, HistoryProvinceEntry>>({});
  const [provinceToTitle, setProvinceToTitle] = useState<Record<number, string>>({});

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingMap, setSavingMap] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [dirtyMap, setDirtyMap] = useState(false);
  useEffect(() => onDirtyChange?.(dirtyMap), [dirtyMap, onDirtyChange]);

  const [tool, setTool] = useState<MapTool>('inspect');
  const [brushRadius, setBrushRadius] = useState<number>(6);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const [zoomDisplay, setZoomDisplay] = useState(100);
  const [highlightCenter, setHighlightCenter] = useState<{ x: number; y: number } | null>(null);

  // Editable definition fields for selected province
  const [defDraft, setDefDraft] = useState<{ name: string; r: number; g: number; b: number }>({
    name: '',
    r: 0,
    g: 0,
    b: 0,
  });

  // Editable history fields for selected province
  const [histDraft, setHistDraft] = useState<{
    name: string;
    culture: string;
    religion: string;
    holding: string;
    buildingsText: string;
  }>({
    name: '',
    culture: '',
    religion: '',
    holding: '',
    buildingsText: '',
  });

  // Canvas & camera refs
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backingImageReadyRef = useRef(false);
  const mapSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const cameraRef = useRef<{ x: number; y: number; zoom: number }>({ x: 0, y: 0, zoom: 1 });
  const rafDrawRef = useRef<number | null>(null);

  // Pointer & brush stroke state
  const pointerStateRef = useRef<{
    active: boolean;
    mode: 'none' | 'pan' | 'paint';
    lastX: number;
    lastY: number;
  }>({
    active: false,
    mode: 'none',
    lastX: 0,
    lastY: 0,
  });

  const cursorMapPosRef = useRef<{ x: number; y: number } | null>(null);
  const highlightRef = useRef<{ x: number; y: number } | null>(null);

  // Fast O(1) lookup maps
  const rgbToDef = useMemo(() => {
    const map = new Map<number, MapProvinceDef>();
    for (const d of definitions) {
      map.set(rgbKey(d.r, d.g, d.b), d);
    }
    return map;
  }, [definitions]);

  const idToDef = useMemo(() => {
    const map = new Map<number, MapProvinceDef>();
    for (const d of definitions) {
      map.set(d.id, d);
    }
    return map;
  }, [definitions]);

  const selectedDef = selectedId !== null ? idToDef.get(selectedId) ?? null : null;

  // Sync inspector drafts when selected province changes
  useEffect(() => {
    if (selectedId === null) return;
    const def = idToDef.get(selectedId);
    if (def) {
      setDefDraft({ name: def.name, r: def.r, g: def.g, b: def.b });
    }
    const hist = provinceHistory[selectedId];
    setHistDraft({
      name: hist?.name ?? def?.name ?? '',
      culture: hist?.culture ?? '',
      religion: hist?.religion ?? '',
      holding: hist?.holding ?? '',
      buildingsText: hist?.buildings?.join(', ') ?? '',
    });
  }, [selectedId, idToDef, provinceHistory]);

  const drawDisplayCanvas = useCallback(() => {
    rafDrawRef.current = null;
    const canvas = displayCanvasRef.current;
    const backing = backingCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, w, h);

    if (!backing || !backingImageReadyRef.current) return;

    const cam = cameraRef.current;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(cam.zoom, 0, 0, cam.zoom, cam.x, cam.y);
    ctx.drawImage(backing, 0, 0);

    // Subtle border around map bounds
    ctx.lineWidth = Math.max(1 / cam.zoom, 0.5);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.strokeRect(0, 0, backing.width, backing.height);

    // Highlight ring on located province center
    const hl = highlightRef.current;
    if (hl) {
      const r = Math.max(10 / cam.zoom, 4);
      ctx.beginPath();
      ctx.arc(hl.x + 0.5, hl.y + 0.5, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#e8c962';
      ctx.lineWidth = Math.max(2.5 / cam.zoom, 1);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hl.x + 0.5, hl.y + 0.5, r * 1.9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(232, 201, 98, 0.45)';
      ctx.lineWidth = Math.max(1.2 / cam.zoom, 0.5);
      ctx.stroke();
    }

    // Brush preview circle when painting
    const cur = cursorMapPosRef.current;
    if (tool === 'paint' && cur && selectedDef) {
      ctx.beginPath();
      ctx.arc(cur.x + 0.5, cur.y + 0.5, brushRadius, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5 / cam.zoom, 0.5);
      ctx.stroke();
      ctx.strokeStyle = '#0f1117';
      ctx.lineWidth = Math.max(0.75 / cam.zoom, 0.25);
      ctx.stroke();
    }
  }, [tool, brushRadius, selectedDef]);

  const scheduleDraw = useCallback(() => {
    if (rafDrawRef.current !== null) return;
    rafDrawRef.current = window.requestAnimationFrame(drawDisplayCanvas);
  }, [drawDisplayCanvas]);

  useEffect(() => {
    highlightRef.current = highlightCenter;
    scheduleDraw();
  }, [highlightCenter, scheduleDraw]);

  const fitMapToViewport = useCallback(() => {
    const vp = viewportRef.current;
    const { width, height } = mapSizeRef.current;
    if (!vp || width === 0 || height === 0) return;
    const rect = vp.getBoundingClientRect();
    const zoom = Math.min((rect.width * 0.94) / width, (rect.height * 0.94) / height);
    const safeZoom = Math.max(0.05, Math.min(32, zoom));
    cameraRef.current = {
      zoom: safeZoom,
      x: (rect.width - width * safeZoom) / 2,
      y: (rect.height - height * safeZoom) / 2,
    };
    setZoomDisplay(Math.round(safeZoom * 100));
    scheduleDraw();
  }, [scheduleDraw]);

  const loadBundle = useCallback(async () => {
    if (!modPath) return;
    setLoading(true);
    setLoadError(null);
    backingImageReadyRef.current = false;
    strokeUndoStackRef.current = [];
    setUndoCount(0);
    setDirtyMap(false);
    setHighlightCenter(null);
    try {
      const data = await window.ck3Api.loadMapBundle(modPath);
      setBundle(data);
      setDefinitions(data.definitions || []);
      setProvinceHistory(data.provinceHistory || {});
      setProvinceToTitle(data.provinceToTitle || {});
      if (data.definitions && data.definitions.length > 0) {
        setSelectedId((prev) => (prev === null ? data.definitions[0].id : prev));
      }

      // Decode PNG onto backing offscreen canvas
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('无法解码 provinces.png 图像数据'));
        img.src = data.provincesPngDataUrl;
      });

      const w = img.naturalWidth || data.width;
      const h = img.naturalHeight || data.height;
      const backing = document.createElement('canvas');
      backing.width = w;
      backing.height = h;
      const bctx = backing.getContext('2d', { willReadFrequently: true });
      if (!bctx) throw new Error('无法创建离屏 2D 画布上下文');
      bctx.imageSmoothingEnabled = false;
      bctx.drawImage(img, 0, 0);

      backingCanvasRef.current = backing;
      mapSizeRef.current = { width: w, height: h };
      backingImageReadyRef.current = true;
      fitMapToViewport();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLoadError(msg);
      notify('error', `加载地图失败: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [modPath, fitMapToViewport, notify]);

  useEffect(() => {
    loadBundle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modPath]);

  // Keep display canvas sized to viewport container
  useEffect(() => {
    const vp = viewportRef.current;
    const canvas = displayCanvasRef.current;
    if (!vp || !canvas) return;

    const ro = new ResizeObserver(() => {
      const rect = vp.getBoundingClientRect();
      const w = Math.max(Math.floor(rect.width), 1);
      const h = Math.max(Math.floor(rect.height), 1);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        scheduleDraw();
      }
    });
    ro.observe(vp);
    return () => {
      ro.disconnect();
      if (rafDrawRef.current !== null) {
        window.cancelAnimationFrame(rafDrawRef.current);
        rafDrawRef.current = null;
      }
    };
  }, [scheduleDraw]);

  useEffect(() => {
    scheduleDraw();
  }, [tool, brushRadius, selectedDef, scheduleDraw]);

  const screenToMap = (clientX: number, clientY: number) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    const mx = Math.floor((sx - cam.x) / cam.zoom);
    const my = Math.floor((sy - cam.y) / cam.zoom);
    return { sx, sy, mx, my };
  };

  const sampleBackingPixel = (mx: number, my: number): [number, number, number] | null => {
    const backing = backingCanvasRef.current;
    if (!backing || !backingImageReadyRef.current) return null;
    if (mx < 0 || my < 0 || mx >= backing.width || my >= backing.height) return null;
    const bctx = backing.getContext('2d', { willReadFrequently: true });
    if (!bctx) return null;
    const p = bctx.getImageData(mx, my, 1, 1).data;
    return [p[0], p[1], p[2]];
  };

  // Non-antialiased hard circular brush stamp directly into ImageData pixels
  const paintCircle = (mx: number, my: number, r: number, g: number, b: number) => {
    const backing = backingCanvasRef.current;
    if (!backing || !backingImageReadyRef.current) return;
    const bctx = backing.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;

    const rad = Math.max(1, Math.round(brushRadius));
    const x0 = Math.max(0, mx - rad);
    const y0 = Math.max(0, my - rad);
    const x1 = Math.min(backing.width - 1, mx + rad);
    const y1 = Math.min(backing.height - 1, my + rad);
    const pw = x1 - x0 + 1;
    const ph = y1 - y0 + 1;
    if (pw <= 0 || ph <= 0) return;

    const imgData = bctx.getImageData(x0, y0, pw, ph);
    const data = imgData.data;
    const rSq = rad * rad;

    for (let dy = 0; dy < ph; dy++) {
      const py = y0 + dy - my;
      for (let dx = 0; dx < pw; dx++) {
        const px = x0 + dx - mx;
        if (px * px + py * py <= rSq) {
          const idx = (dy * pw + dx) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
    }
    bctx.putImageData(imgData, x0, y0);
    setDirtyMap(true);
    scheduleDraw();
  };

  // Capture a compact undo patch using only the dirty rectangle from a full-map pre-stroke clone?
  // Even better: for maps <= 4M pixels (~16MB) we clone cleanly; for huge 8K maps we record per-stamp before-images and restore in reverse!
  const strokeRestoreListRef = useRef<UndoPatch[]>([]);

  const recordStampUndo = (mx: number, my: number) => {
    const backing = backingCanvasRef.current;
    if (!backing) return;
    const bctx = backing.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;
    const rad = Math.max(1, Math.round(brushRadius));
    const x0 = Math.max(0, mx - rad);
    const y0 = Math.max(0, my - rad);
    const x1 = Math.min(backing.width - 1, mx + rad);
    const y1 = Math.min(backing.height - 1, my + rad);
    const pw = x1 - x0 + 1;
    const ph = y1 - y0 + 1;
    if (pw <= 0 || ph <= 0) return;
    strokeRestoreListRef.current.push({
      x: x0,
      y: y0,
      width: pw,
      height: ph,
      imageData: bctx.getImageData(x0, y0, pw, ph),
    });
  };

  const commitStrokeUndo = () => {
    const list = strokeRestoreListRef.current;
    strokeRestoreListRef.current = [];
    if (list.length === 0) return;

    // Group the stroke under a single composite Undo step by storing sentinel arrays
    strokeUndoStackRef.current.push(list);
    if (strokeUndoStackRef.current.length > MAX_UNDO_STEPS) {
      strokeUndoStackRef.current.shift();
    }
    setUndoCount(strokeUndoStackRef.current.length);
  };

  const strokeUndoStackRef = useRef<UndoPatch[][]>([]);

  const handleUndo = useCallback(() => {
    const backing = backingCanvasRef.current;
    if (!backing || strokeUndoStackRef.current.length === 0) return;
    const bctx = backing.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;
    const strokePatches = strokeUndoStackRef.current.pop();
    if (!strokePatches) return;
    for (let i = strokePatches.length - 1; i >= 0; i--) {
      const p = strokePatches[i];
      bctx.putImageData(p.imageData, p.x, p.y);
    }
    setUndoCount(strokeUndoStackRef.current.length);
    setDirtyMap(true);
    scheduleDraw();
  }, [scheduleDraw]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !backingImageReadyRef.current) return;
    const coords = screenToMap(e.clientX, e.clientY);
    if (!coords) return;

    // Middle or right click always pans
    if (e.button === 1 || e.button === 2 || tool === 'pan') {
      pointerStateRef.current = {
        active: true,
        mode: 'pan',
        lastX: e.clientX,
        lastY: e.clientY,
      };
      canvas.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'inspect' && e.button === 0) {
      const px = sampleBackingPixel(coords.mx, coords.my);
      if (px) {
        const hit = rgbToDef.get(rgbKey(px[0], px[1], px[2]));
        if (hit) {
          setSelectedId(hit.id);
          setHighlightCenter({ x: coords.mx, y: coords.my });
        } else {
          notify('info', `吸取像素 RGB(${px[0]}, ${px[1]}, ${px[2]}) — 未在 definition.csv 中找到匹配省份`);
        }
      }
      return;
    }

    if (tool === 'paint' && e.button === 0) {
      if (!selectedDef) {
        notify('warning', '请先在右侧选择或新建一个省份，再使用画笔涂色');
        return;
      }
      strokeRestoreListRef.current = [];
      pointerStateRef.current = {
        active: true,
        mode: 'paint',
        lastX: coords.mx,
        lastY: coords.my,
      };
      canvas.setPointerCapture(e.pointerId);
      recordStampUndo(coords.mx, coords.my);
      paintCircle(coords.mx, coords.my, selectedDef.r, selectedDef.g, selectedDef.b);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = screenToMap(e.clientX, e.clientY);
    if (!coords) return;

    const st = pointerStateRef.current;
    if (st.active && st.mode === 'pan') {
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      cameraRef.current.x += dx;
      cameraRef.current.y += dy;
      scheduleDraw();
      setHoverInfo(null);
      return;
    }

    if (st.active && st.mode === 'paint' && selectedDef) {
      // Interpolate along stroke for continuous lines
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(coords.mx - st.lastX, coords.my - st.lastY) / Math.max(1, brushRadius * 0.4))
      );
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const ix = Math.round(st.lastX + (coords.mx - st.lastX) * t);
        const iy = Math.round(st.lastY + (coords.my - st.lastY) * t);
        recordStampUndo(ix, iy);
        paintCircle(ix, iy, selectedDef.r, selectedDef.g, selectedDef.b);
      }
      st.lastX = coords.mx;
      st.lastY = coords.my;
    }

    cursorMapPosRef.current = { x: coords.mx, y: coords.my };
    if (tool === 'paint') scheduleDraw();

    const px = sampleBackingPixel(coords.mx, coords.my);
    if (px) {
      const def = rgbToDef.get(rgbKey(px[0], px[1], px[2]));
      const vp = viewportRef.current;
      const rect = vp?.getBoundingClientRect();
      setHoverInfo({
        screenX: rect ? e.clientX - rect.left : coords.sx,
        screenY: rect ? e.clientY - rect.top : coords.sy,
        mapX: coords.mx,
        mapY: coords.my,
        r: px[0],
        g: px[1],
        b: px[2],
        def,
        titleId: def ? provinceToTitle[def.id] : undefined,
        history: def ? provinceHistory[def.id] : undefined,
      });
    } else {
      setHoverInfo(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = pointerStateRef.current;
    if (st.active && st.mode === 'paint') {
      commitStrokeUndo();
    }
    st.active = false;
    st.mode = 'none';
    const canvas = displayCanvasRef.current;
    if (canvas) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const cam = cameraRef.current;
    const worldX = (sx - cam.x) / cam.zoom;
    const worldY = (sy - cam.y) / cam.zoom;

    const factor = e.deltaY > 0 ? 0.84 : 1.19;
    const nextZoom = Math.max(0.05, Math.min(32, cam.zoom * factor));
    cam.zoom = nextZoom;
    cam.x = sx - worldX * nextZoom;
    cam.y = sy - worldY * nextZoom;
    setZoomDisplay(Math.round(nextZoom * 100));
    scheduleDraw();
  };

  // Search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return definitions
      .filter((d) => {
        if (String(d.id).includes(q)) return true;
        if (d.name.toLowerCase().includes(q)) return true;
        const title = provinceToTitle[d.id];
        if (title && title.toLowerCase().includes(q)) return true;
        return false;
      })
      .slice(0, 30);
  }, [searchQuery, definitions, provinceToTitle]);

  const jumpToProvince = (def: MapProvinceDef) => {
    setSelectedId(def.id);
    setSearchQuery('');

    // Scan backing canvas for centroid of this province's RGB (adaptive stride for speed on 8K maps)
    const backing = backingCanvasRef.current;
    const vp = viewportRef.current;
    if (!backing || !vp || !backingImageReadyRef.current) return;
    const bctx = backing.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;

    const w = backing.width;
    const h = backing.height;
    const data = bctx.getImageData(0, 0, w, h).data;
    const stride = w * h > 4_000_000 ? 4 : w * h > 1_000_000 ? 2 : 1;

    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (let y = 0; y < h; y += stride) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x += stride) {
        const idx = rowOffset + x * 4;
        if (data[idx] === def.r && data[idx + 1] === def.g && data[idx + 2] === def.b) {
          sumX += x;
          sumY += y;
          count++;
        }
      }
    }

    if (count > 0) {
      const cx = sumX / count;
      const cy = sumY / count;
      const rect = vp.getBoundingClientRect();
      const targetZoom = Math.max(cameraRef.current.zoom, 2.2);
      cameraRef.current = {
        zoom: targetZoom,
        x: rect.width / 2 - cx * targetZoom,
        y: rect.height / 2 - cy * targetZoom,
      };
      setZoomDisplay(Math.round(targetZoom * 100));
      setHighlightCenter({ x: cx, y: cy });
      scheduleDraw();
    } else {
      notify('info', `省份 #${def.id} (${def.name}) 当前未在 provinces.png 上绘制像素`);
    }
  };

  const handleCreateProvince = () => {
    const maxId = definitions.reduce((acc, d) => Math.max(acc, d.id), 0);
    const nextId = maxId + 1;
    const [r, g, b] = allocateUniqueRgb(definitions);
    const newDef: MapProvinceDef = {
      id: nextId,
      r,
      g,
      b,
      name: `PROVINCE_${nextId}`,
    };
    setDefinitions((prev) => [...prev, newDef]);
    setSelectedId(nextId);
    setTool('paint');
    setDirtyMap(true);
    notify('success', `已新建省份 #${nextId}，唯一颜色 RGB(${r}, ${g}, ${b})，已切换至画笔工具`);
  };

  const handleApplyDefinitionEdit = () => {
    if (selectedId === null) return;
    const nr = clampByte(defDraft.r);
    const ng = clampByte(defDraft.g);
    const nb = clampByte(defDraft.b);
    const clash = definitions.find(
      (d) => d.id !== selectedId && d.r === nr && d.g === ng && d.b === nb
    );
    if (clash) {
      notify('warning', `RGB(${nr}, ${ng}, ${nb}) 与省份 #${clash.id} (${clash.name}) 冲突`);
    }
    setDefinitions((prev) =>
      prev.map((d) =>
        d.id === selectedId
          ? { ...d, name: defDraft.name.trim() || d.name, r: nr, g: ng, b: nb }
          : d
      )
    );
    setDirtyMap(true);
    notify('info', `已更新省份 #${selectedId} 定义（点击“保存到 Mod”写入磁盘）`);
  };

  const handleSaveMap = async () => {
    const backing = backingCanvasRef.current;
    if (!backing || !backingImageReadyRef.current) return;
    setSavingMap(true);
    try {
      const dataUrl = backing.toDataURL('image/png');
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      const res = await window.ck3Api.saveMapProvinces({
        modPath,
        provincesPngBase64: base64,
        definitions,
        backup: true,
      });
      if (res.success) {
        setDirtyMap(false);
        setBundle((prev) =>
          prev ? { ...prev, source: 'mod', definitionSource: 'mod' } : prev
        );
        notify('success', `已保存地图与 ${res.definitionCount ?? definitions.length} 条省份定义到 Mod`);
      } else {
        notify('error', '保存地图失败');
      }
    } catch (err) {
      notify('error', `保存地图失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingMap(false);
    }
  };

  const handleSaveProvinceHistory = async () => {
    if (selectedId === null) return;
    setSavingHistory(true);
    try {
      const existing = provinceHistory[selectedId];
      const buildings = histDraft.buildingsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const entry: HistoryProvinceEntry = {
        provinceId: selectedId,
        name: histDraft.name.trim() || undefined,
        culture: histDraft.culture.trim() || undefined,
        religion: histDraft.religion.trim() || undefined,
        holding: histDraft.holding.trim() || undefined,
        buildings: buildings.length > 0 ? buildings : undefined,
        dateEvents: existing?.dateEvents ?? [],
        extraRaw: existing?.extraRaw,
      };
      const res = await window.ck3Api.updateProvinceHistory({
        modPath,
        provinceId: selectedId,
        entry,
        backup: true,
      });
      if (res.success) {
        setProvinceHistory((prev) => ({ ...prev, [selectedId]: entry }));
        notify('success', `已保存省份 #${selectedId} 历史到 ${res.relativePath}`);
      } else {
        notify('error', '保存省份历史失败');
      }
    } catch (err) {
      notify('error', `保存省份历史失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingHistory(false);
    }
  };

  const handleLaunchMapEditor = async () => {
    try {
      const res = await window.ck3Api.launchCk3('mapeditor');
      if (res.launched) {
        notify('success', '已启动 CK3 官方地图编辑器 (-mapeditor)');
      } else {
        notify('warning', res.message || '未能启动 CK3 地图编辑器');
      }
    } catch (err) {
      notify('error', `启动失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const tooltipStyle: React.CSSProperties | undefined = hoverInfo
    ? {
        left: Math.min(hoverInfo.screenX + 16, (viewportRef.current?.clientWidth ?? 800) - 240),
        top: Math.max(8, Math.min(hoverInfo.screenY + 16, (viewportRef.current?.clientHeight ?? 600) - 135)),
      }
    : undefined;

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0f1117] text-[#e8e2d5]">
      {/* Top Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#2a3142] bg-[#171b24]">
        <div className="flex items-center gap-2.5 min-w-0">
          <MapIcon className="w-4 h-4 text-[#d4af37] shrink-0" />
          <h2 className="text-sm font-semibold text-[#e8e2d5] whitespace-nowrap">交互地图编辑器</h2>
          {bundle && (
            <span
              className={
                bundle.source === 'mod' ? 'ck3-badge-emerald' : 'ck3-badge-amber'
              }
            >
              {bundle.source === 'mod' ? 'Mod 覆盖' : 'CK3 原版基准'}
            </span>
          )}
          {dirtyMap && <span className="ck3-badge-crimson">未保存修改</span>}
          {bundle && (
            <span className="hidden lg:inline text-[11px] font-mono text-[#7d889e]">
              {bundle.width}×{bundle.height} · {definitions.length.toLocaleString()} 省份
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tool toggle */}
          <div className="inline-flex items-center gap-0.5 rounded-md border border-[#2a3142] bg-[#10131a] p-0.5">
            <button
              type="button"
              onClick={() => setTool('inspect')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs transition-colors ${
                tool === 'inspect'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
              title="点击选取/吸取省份 RGB"
            >
              <Crosshair className="w-3.5 h-3.5" />
              查看/吸管
            </button>
            <button
              type="button"
              onClick={() => setTool('pan')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs transition-colors ${
                tool === 'pan'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
              title="拖动平移地图"
            >
              <Hand className="w-3.5 h-3.5" />
              移动平移
            </button>
            <button
              type="button"
              onClick={() => setTool('paint')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs transition-colors ${
                tool === 'paint'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
              title="用当前选中省份颜色在 provinces.png 上硬边涂色"
            >
              <Paintbrush className="w-3.5 h-3.5" />
              画笔涂色
            </button>
          </div>

          {tool === 'paint' && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-[#2a3142] bg-[#10131a] text-xs">
              <span className="text-[#9aa3b2]">半径</span>
              <input
                type="range"
                min={1}
                max={24}
                value={brushRadius}
                onChange={(e) => setBrushRadius(Number(e.target.value))}
                className="w-20 accent-[#d4af37]"
              />
              <span className="font-mono text-[#e8c962] w-8 text-right">{brushRadius}px</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoCount === 0}
            className="ck3-btn-secondary text-xs py-1 px-2.5"
            title="撤销上一笔涂色（最多保留 15 步）"
          >
            <Undo2 className="w-3.5 h-3.5" />
            撤销 {undoCount > 0 ? `(${undoCount})` : ''}
          </button>

          <button
            type="button"
            onClick={handleCreateProvince}
            disabled={!bundle}
            className="ck3-btn-secondary text-xs py-1 px-2.5"
          >
            <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
            新建省份并分配唯一 RGB
          </button>

          <button
            type="button"
            onClick={handleLaunchMapEditor}
            className="ck3-btn-secondary text-xs py-1 px-2.5"
            title="启动 CK3 官方地图编辑器 (-mapeditor)"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            启动 CK3 官方地图编辑器
          </button>

          <button
            type="button"
            onClick={handleSaveMap}
            disabled={savingMap || !bundle}
            className="ck3-btn-gold text-xs py-1 px-3"
          >
            {savingMap ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            保存到 Mod
          </button>
        </div>
      </div>

      {/* Vanilla Fallback Notice Banner */}
      {bundle && bundle.source === 'vanilla' && (
        <div className="shrink-0 flex items-center gap-2 px-4 py-1.5 border-b border-amber-500/30 bg-amber-500/10 text-xs text-amber-200">
          <Info className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span>
            当前 Mod 尚未包含 <span className="font-mono">map_data/provinces.png</span>，正在以 CK3 原版地图作为只读底图预览。点击“保存到 Mod”时将自动写入 <span className="font-mono">{modPath}\map_data\</span>，不会修改原版文件。
          </span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Canvas Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {/* Floating Search Bar */}
          <div className="absolute top-3 left-3 z-20 w-72">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7d889e] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索省份 ID / 名称 / 头衔..."
                className="ck3-input pl-8 pr-2.5 py-1.5 text-xs bg-[#171b24]/95 backdrop-blur shadow-lg"
              />
            </div>
            {searchResults.length > 0 && (
              <div className="mt-1 max-h-64 overflow-y-auto rounded-md border border-[#2a3142] bg-[#171b24]/98 backdrop-blur shadow-2xl divide-y divide-[#232a3a]">
                {searchResults.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => jumpToProvince(d)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-[#232a3a] transition-colors"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0"
                      style={{ backgroundColor: rgbCss(d.r, d.g, d.b) }}
                    />
                    <span className="font-mono text-[#e8c962] shrink-0">#{d.id}</span>
                    <span className="truncate text-[#e8e2d5]">{d.name}</span>
                    {provinceToTitle[d.id] && (
                      <span className="ml-auto font-mono text-[10px] text-[#7d889e] shrink-0">
                        {provinceToTitle[d.id]}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Floating Zoom Controls */}
          <div className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1 rounded-md border border-[#2a3142] bg-[#171b24]/90 backdrop-blur px-2 py-1 text-[11px] shadow-lg">
            <span className="font-mono text-[#e8c962] min-w-[44px] text-center">{zoomDisplay}%</span>
            <button
              type="button"
              onClick={fitMapToViewport}
              className="p-1 text-[#9aa3b2] hover:text-[#e8e2d5]"
              title="适应窗口"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={loadBundle}
              className="p-1 text-[#9aa3b2] hover:text-[#e8e2d5]"
              title="重新加载地图"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Viewport Container */}
          <div ref={viewportRef} className="relative flex-1 min-h-0 overflow-hidden bg-[#090b10]">
            <canvas
              ref={displayCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => {
                setHoverInfo(null);
                cursorMapPosRef.current = null;
                if (tool === 'paint') scheduleDraw();
              }}
              onWheel={handleWheel}
              onContextMenu={(e) => e.preventDefault()}
              className={`block w-full h-full ${
                tool === 'pan'
                  ? 'cursor-grab active:cursor-grabbing'
                  : tool === 'paint'
                    ? 'cursor-none'
                    : 'cursor-crosshair'
              }`}
            />

            {/* Loading Overlay */}
            {loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f1117]/85 backdrop-blur-sm z-30">
                <Loader2 className="w-8 h-8 text-[#d4af37] animate-spin mb-2" />
                <p className="text-sm text-[#e8e2d5]">正在解析 provinces.png 与 definition.csv...</p>
                <p className="text-xs text-[#7d889e] mt-1">大型地图首次解码可能需要数秒</p>
              </div>
            )}

            {/* Error Overlay */}
            {!loading && loadError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f1117]/95 p-6 text-center z-30">
                <AlertTriangle className="w-8 h-8 text-rose-400 mb-2" />
                <p className="text-sm font-medium text-rose-200">地图加载失败</p>
                <p className="text-xs text-[#9aa3b2] mt-1 font-mono max-w-md break-all">{loadError}</p>
                <button type="button" onClick={loadBundle} className="ck3-btn-secondary text-xs mt-4">
                  <RefreshCw className="w-3.5 h-3.5" /> 重试
                </button>
              </div>
            )}

            {/* Hover Tooltip */}
            {hoverInfo && !loading && (
              <div
                style={tooltipStyle}
                className="pointer-events-none absolute z-20 w-56 rounded-md border border-[#3a4358] bg-[#141821]/95 backdrop-blur px-2.5 py-2 shadow-2xl text-[11px]"
              >
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0"
                    style={{ backgroundColor: rgbCss(hoverInfo.r, hoverInfo.g, hoverInfo.b) }}
                  />
                  {hoverInfo.def ? (
                    <span className="font-semibold text-[#e8e2d5] truncate">
                      <span className="font-mono text-[#e8c962] mr-1">#{hoverInfo.def.id}</span>
                      {hoverInfo.def.name}
                    </span>
                  ) : (
                    <span className="text-[#9aa3b2]">未定义像素 / 海洋</span>
                  )}
                </div>
                <div className="space-y-0.5 text-[#b4bccb] font-mono text-[10px]">
                  <div>RGB: ({hoverInfo.r}, {hoverInfo.g}, {hoverInfo.b}) · XY: ({hoverInfo.mapX}, {hoverInfo.mapY})</div>
                  {hoverInfo.titleId && (
                    <div className="text-emerald-300">头衔: {hoverInfo.titleId}</div>
                  )}
                  {hoverInfo.history && (hoverInfo.history.culture || hoverInfo.history.religion || hoverInfo.history.holding) && (
                    <div className="text-[#d4c49a] pt-0.5 border-t border-[#262d3d] mt-1 font-sans">
                      {hoverInfo.history.culture || '-'} / {hoverInfo.history.religion || '-'} / {hoverInfo.history.holding || '-'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="w-80 shrink-0 border-l border-[#2a3142] bg-[#171b24] flex flex-col min-h-0 overflow-hidden">
          <div className="shrink-0 px-3.5 py-2.5 border-b border-[#2a3142]">
            <h3 className="ck3-section-title">省份属性检查器</h3>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {!selectedDef ? (
              <div className="text-center py-10 text-xs text-[#7d889e]">
                <Crosshair className="w-7 h-7 mx-auto mb-2 opacity-40" />
                点击地图上的省份，或使用搜索框定位。
              </div>
            ) : (
              <>
                {/* Selected Province Header */}
                <div className="ck3-card p-3 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-9 h-9 rounded-md border border-white/20 shadow-inner shrink-0"
                      style={{ backgroundColor: rgbCss(selectedDef.r, selectedDef.g, selectedDef.b) }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#e8e2d5] truncate">
                        {selectedDef.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#e8c962]">
                        Province #{selectedDef.id} · RGB({selectedDef.r},{selectedDef.g},{selectedDef.b})
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {provinceToTitle[selectedDef.id] ? (
                      <span className="ck3-badge-emerald font-mono">
                        {provinceToTitle[selectedDef.id]}
                      </span>
                    ) : (
                      <span className="ck3-badge-slate">未绑定头衔</span>
                    )}
                    <button
                      type="button"
                      onClick={() => setTool('paint')}
                      className="ml-auto text-[11px] text-[#e8c962] hover:underline"
                    >
                      用此色涂画 →
                    </button>
                  </div>
                </div>

                {/* definition.csv Editor */}
                <section className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#d4af37] uppercase tracking-wider">
                    definition.csv 定义
                  </h4>
                  <div>
                    <label className="ck3-label">省份名称</label>
                    <input
                      type="text"
                      value={defDraft.name}
                      onChange={(e) => setDefDraft((d) => ({ ...d, name: e.target.value }))}
                      className="ck3-input font-mono text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="ck3-label">R</label>
                      <input
                        type="number"
                        min={0}
                        max={255}
                        value={defDraft.r}
                        onChange={(e) => setDefDraft((d) => ({ ...d, r: Number(e.target.value) }))}
                        className="ck3-input font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="ck3-label">G</label>
                      <input
                        type="number"
                        min={0}
                        max={255}
                        value={defDraft.g}
                        onChange={(e) => setDefDraft((d) => ({ ...d, g: Number(e.target.value) }))}
                        className="ck3-input font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="ck3-label">B</label>
                      <input
                        type="number"
                        min={0}
                        max={255}
                        value={defDraft.b}
                        onChange={(e) => setDefDraft((d) => ({ ...d, b: Number(e.target.value) }))}
                        className="ck3-input font-mono text-xs"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyDefinitionEdit}
                    className="ck3-btn-secondary w-full text-xs py-1.5"
                  >
                    应用定义更改
                  </button>
                </section>

                {/* history/provinces Editor */}
                <section className="space-y-2.5 pt-3 border-t border-[#2a3142]">
                  <h4 className="text-xs font-semibold text-[#d4af37] uppercase tracking-wider">
                    history/provinces 历史
                  </h4>
                  <div>
                    <label className="ck3-label">注释名称 (可选)</label>
                    <input
                      type="text"
                      value={histDraft.name}
                      onChange={(e) => setHistDraft((h) => ({ ...h, name: e.target.value }))}
                      className="ck3-input font-mono text-xs"
                      placeholder="例如: b_london"
                    />
                  </div>
                  <div>
                    <label className="ck3-label">文化 (culture)</label>
                    <input
                      type="text"
                      value={histDraft.culture}
                      onChange={(e) => setHistDraft((h) => ({ ...h, culture: e.target.value }))}
                      className="ck3-input font-mono text-xs"
                      placeholder="例如: anglo_saxon / han"
                    />
                  </div>
                  <div>
                    <label className="ck3-label">宗教 / 信仰 (religion / faith)</label>
                    <input
                      type="text"
                      value={histDraft.religion}
                      onChange={(e) => setHistDraft((h) => ({ ...h, religion: e.target.value }))}
                      className="ck3-input font-mono text-xs"
                      placeholder="例如: catholic / confucian"
                    />
                  </div>
                  <div>
                    <label className="ck3-label">地产类型 (holding)</label>
                    <select
                      value={histDraft.holding}
                      onChange={(e) => setHistDraft((h) => ({ ...h, holding: e.target.value }))}
                      className="ck3-select w-full font-mono text-xs"
                    >
                      <option value="">(未设置)</option>
                      <option value="castle_holding">castle_holding (城堡)</option>
                      <option value="city_holding">city_holding (城市)</option>
                      <option value="church_holding">church_holding (神殿)</option>
                      <option value="tribal_holding">tribal_holding (部落)</option>
                      <option value="nomad_holding">nomad_holding (游牧)</option>
                      <option value="herder_holding">herder_holding (牧民)</option>
                      <option value="none">none (荒地)</option>
                    </select>
                  </div>
                  <div>
                    <label className="ck3-label">建筑 (buildings，逗号分隔)</label>
                    <input
                      type="text"
                      value={histDraft.buildingsText}
                      onChange={(e) => setHistDraft((h) => ({ ...h, buildingsText: e.target.value }))}
                      className="ck3-input font-mono text-xs"
                      placeholder="curtain_walls_01, farm_estates_01"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveProvinceHistory}
                    disabled={savingHistory}
                    className="ck3-btn-gold w-full text-xs py-1.5"
                  >
                    {savingHistory ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    保存省份历史
                  </button>
                </section>

                {/* Warnings from bundle */}
                {bundle?.warnings && bundle.warnings.length > 0 && (
                  <section className="pt-3 border-t border-[#2a3142] space-y-1">
                    <h4 className="text-[11px] font-semibold text-amber-300">加载提示</h4>
                    {bundle.warnings.slice(0, 5).map((w, i) => (
                      <p key={i} className="text-[11px] text-amber-200/80 break-words">
                        • {w}
                      </p>
                    ))}
                  </section>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default MapEditorView;
