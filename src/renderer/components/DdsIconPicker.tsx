import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Search, X, FolderOpen, Sparkles } from 'lucide-react';
import type { VanillaFileEntry } from '@shared/types';
import { normalizeError } from '../utils/ck3Constants';

// Module-level cache to avoid re-decoding the same DDS repeatedly across views
const ddsCache = new Map<string, string | null>();
const ddsInflight = new Map<string, Promise<string | null>>();

export function fetchDdsDataUrl(
  filePath: string,
  modPath?: string,
  maxSize = 128
): Promise<string | null> {
  if (!filePath) return Promise.resolve(null);
  const cacheKey = `${modPath ?? ''}|${filePath}|${maxSize}`;
  if (ddsCache.has(cacheKey)) {
    return Promise.resolve(ddsCache.get(cacheKey) ?? null);
  }
  const existing = ddsInflight.get(cacheKey);
  if (existing) return existing;

  const promise = window.ck3Api
    .getDdsPreview({ filePath, modPath, maxSize })
    .then((res) => {
      const url = res.success && res.dataUrl ? res.dataUrl : null;
      ddsCache.set(cacheKey, url);
      ddsInflight.delete(cacheKey);
      return url;
    })
    .catch(() => {
      ddsCache.set(cacheKey, null);
      ddsInflight.delete(cacheKey);
      return null;
    });

  ddsInflight.set(cacheKey, promise);
  return promise;
}

interface DdsThumbProps {
  filePath?: string;
  modPath?: string;
  size?: number;
  className?: string;
  lazy?: boolean;
  alt?: string;
}

export const DdsThumb: React.FC<DdsThumbProps> = ({
  filePath,
  modPath,
  size = 36,
  className = '',
  lazy = true,
  alt = 'DDS 图标',
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [inView, setInView] = useState(!lazy);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!lazy) {
      setInView(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [lazy]);

  useEffect(() => {
    if (!inView || !filePath) {
      setSrc(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchDdsDataUrl(filePath, modPath, Math.max(64, Math.min(256, size * 2))).then((url) => {
      if (!cancelled) {
        setSrc(url);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [inView, filePath, modPath, size]);

  return (
    <div
      ref={containerRef}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded border border-[#2a3142] bg-[#0e1118] flex items-center justify-center overflow-hidden ${className}`}
    >
      {src ? (
        <img src={src} alt={alt} className="w-full h-full object-contain" />
      ) : loading ? (
        <Loader2 className="w-3.5 h-3.5 text-[#5e687a] animate-spin" />
      ) : (
        <ImageIcon className="w-4 h-4 text-[#414a5c]" />
      )}
    </div>
  );
};

export type DdsPickerPreset = 'all' | 'traits' | 'decisions' | 'modifiers' | 'events';

interface DdsIconPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (relativePath: string) => void;
  modPath?: string;
  initialPreset?: DdsPickerPreset;
  currentValue?: string;
  title?: string;
}

const PRESET_TABS: Array<{ id: DdsPickerPreset; label: string; subPath?: string }> = [
  { id: 'traits', label: '特质图标', subPath: 'gfx/interface/icons/traits' },
  { id: 'modifiers', label: '修正图标', subPath: 'gfx/interface/icons/modifiers' },
  { id: 'decisions', label: '决议插图', subPath: 'gfx/interface/illustrations/decisions' },
  { id: 'events', label: '事件插图', subPath: 'gfx/interface/illustrations/event_scenes' },
  { id: 'all', label: '全部图标', subPath: undefined },
];

export const DdsIconPicker: React.FC<DdsIconPickerProps> = ({
  open,
  onClose,
  onSelect,
  modPath,
  initialPreset = 'traits',
  currentValue = '',
  title = '选择 DDS 图标 / 插图',
}) => {
  const [preset, setPreset] = useState<DdsPickerPreset>(initialPreset);
  const [search, setSearch] = useState('');
  const [customPath, setCustomPath] = useState(currentValue);
  const [items, setItems] = useState<VanillaFileEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(120);

  useEffect(() => {
    if (open) {
      setPreset(initialPreset);
      setCustomPath(currentValue);
      setSearch('');
      setLimit(120);
    }
  }, [open, initialPreset, currentValue]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const activeTab = PRESET_TABS.find((t) => t.id === preset);
    const timer = window.setTimeout(() => {
      window.ck3Api
        .listVanillaFiles({
          category:
            preset === 'traits' || preset === 'modifiers'
              ? 'icons'
              : preset === 'all'
                ? 'all'
                : 'gfx',
          subPath: activeTab?.subPath,
          search: search.trim() || undefined,
          extension: '.dds',
          limit,
          offset: 0,
        })
        .then((res) => {
          if (cancelled) return;
          setItems(res.files);
          setTotal(res.total);
          if (res.files.length === 0 && preset !== 'all' && !search.trim()) {
            // Fallback search across all .dds files only if subPath itself is empty
            return window.ck3Api
              .listVanillaFiles({
                category: 'all',
                extension: '.dds',
                limit,
                offset: 0,
              })
              .then((fallback) => {
                if (cancelled) return;
                setItems(fallback.files);
                setTotal(fallback.total);
              });
          }
        })
        .catch((err) => {
          if (!cancelled) setError(normalizeError(err));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, preset, search, limit]);

  const isWide = preset === 'decisions' || preset === 'events';

  const normalizedSelection = useMemo(() => customPath.replace(/\\/g, '/'), [customPath]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="ck3-panel w-full max-w-5xl h-[82vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a3142] bg-[#13161e]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#d4af37]" />
            <h3 className="text-sm font-semibold text-[#e8e2d5]">{title}</h3>
            <span className="ck3-badge-slate font-mono">{total} 个文件</span>
          </div>
          <button type="button" onClick={onClose} className="ck3-btn-ghost p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category & Search */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-[#2a3142] bg-[#151923]">
          <div className="flex items-center gap-1 bg-[#0f1117] p-1 rounded-md border border-[#2a3142]">
            {PRESET_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setPreset(t.id);
                  setLimit(120);
                }}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  preset === t.id
                    ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                    : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-8 py-1 text-xs"
              placeholder="按文件名或路径搜索 (如 brave, feast, education)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#0f1117]">
          {error && (
            <div className="mb-3 px-3 py-2 rounded border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200">
              读取原版图标索引失败：{error}
            </div>
          )}
          {loading && items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[#8a94a6]">
              <Loader2 className="w-6 h-6 animate-spin text-[#d4af37]" />
              <span className="text-xs">正在加载原版 DDS 图标预览...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[#6b7588]">
              <FolderOpen className="w-8 h-8 opacity-50" />
              <span className="text-xs">未找到匹配的 .dds 文件，可尝试切换分类或清空搜索词</span>
            </div>
          ) : (
            <>
              <div
                className={`grid gap-2.5 ${
                  isWide
                    ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
                    : 'grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8'
                }`}
              >
                {items.map((item) => {
                  const rel = item.relativePath.replace(/\\/g, '/');
                  const selected =
                    normalizedSelection === rel || normalizedSelection === item.fileName;
                  return (
                    <button
                      key={item.relativePath}
                      type="button"
                      onClick={() => {
                        setCustomPath(rel);
                        onSelect(rel);
                        onClose();
                      }}
                      title={rel}
                      className={`group flex flex-col items-center gap-1.5 p-2 rounded-lg border text-left transition-all ${
                        selected
                          ? 'bg-[#d4af37]/15 border-[#d4af37] ring-1 ring-[#d4af37]/40'
                          : 'bg-[#171b24] border-[#2a3142] hover:border-[#d4af37]/60 hover:bg-[#1e2433]'
                      }`}
                    >
                      {isWide ? (
                        <div className="w-full h-24 flex items-center justify-center overflow-hidden rounded border border-[#2a3142] bg-[#0e1118]">
                          <DdsThumb
                            filePath={rel}
                            modPath={modPath}
                            size={160}
                            className="w-full h-full border-0"
                            alt={item.fileName}
                          />
                        </div>
                      ) : (
                        <DdsThumb filePath={rel} modPath={modPath} size={56} alt={item.fileName} />
                      )}
                      <span className="w-full text-[11px] font-mono text-[#c5ccd8] group-hover:text-[#e8c962] truncate text-center">
                        {item.fileName.replace(/\.dds$/i, '')}
                      </span>
                    </button>
                  );
                })}
              </div>
              {items.length < total && (
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setLimit((prev) => prev + 120)}
                    className="ck3-btn-secondary text-xs"
                  >
                    加载更多 ({items.length} / {total})
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Custom path footer */}
        <div className="flex items-center gap-2 px-4 py-3 border-t border-[#2a3142] bg-[#13161e]">
          <span className="text-xs text-[#9aa3b2] shrink-0">自定义路径:</span>
          <input
            type="text"
            className="ck3-input font-mono text-xs flex-1"
            placeholder="例如 gfx/interface/icons/traits/my_trait.dds 或 brave.dds"
            value={customPath}
            onChange={(e) => setCustomPath(e.target.value)}
          />
          <button type="button" onClick={onClose} className="ck3-btn-secondary text-xs">
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              if (customPath.trim()) {
                onSelect(customPath.trim().replace(/\\/g, '/'));
              }
              onClose();
            }}
            className="ck3-btn-gold text-xs"
          >
            使用此路径
          </button>
        </div>
      </div>
    </div>
  );
};
