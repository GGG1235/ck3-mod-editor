import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FilePlus,
  GitFork,
  Maximize2,
  Minimize2,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  EntityFileListItem,
  EventData,
  EventOption,
  EventPortrait,
  EventPortraitSlot,
  ModSummary,
  ValidationIssue,
} from '@shared/types';
import { EventFlowGraph } from '../components/EventFlowGraph';
import { ScriptPreviewPanel } from '../components/ScriptPreviewPanel';
import { SnippetButton } from '../components/SnippetButton';
import { useToast } from '../components/ToastContext';
import {
  DECISION_CONDITION_SNIPPETS,
  EFFECT_SNIPPETS,
  EVENT_THEMES,
  EVENT_TYPES,
  PORTRAIT_ANIMATIONS,
  PORTRAIT_SLOTS,
  normalizeError,
  previewEventScript,
  slugifyId,
} from '../utils/ck3Constants';
import { extractFileSlug, loadLocMap, upsertLocEntries } from '../utils/locSync';

interface EventEditorProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

function nextEventId(namespace: string, events: EventData[]): string {
  const ns = namespace || 'my_mod';
  let maxNum = 0;
  for (const ev of events) {
    const m = ev.id.match(/\.(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${ns}.${String(maxNum + 1).padStart(4, '0')}`;
}

function createBlankEvent(id: string, namespace: string): EventData {
  return {
    id,
    namespace,
    type: 'character_event',
    title: `${id}.t`,
    desc: `${id}.desc`,
    theme: 'crown',
    portraits: [{ slot: 'left_portrait', character: 'root', animation: 'personality_honorable' }],
    options: [
      {
        name: `${id}.a`,
        effect: 'add_prestige = 50',
      },
    ],
  };
}

export const EventEditor: React.FC<EventEditorProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [files, setFiles] = useState<EntityFileListItem[]>([]);
  const [selectedFile, setSelectedFile] = useState('');
  const [namespace, setNamespace] = useState('my_mod');
  const [events, setEvents] = useState<EventData[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [locZh, setLocZh] = useState<Record<string, string>>({});
  const [locEn, setLocEn] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [rightTab, setRightTab] = useState<'flow' | 'script'>('flow');
  const [flowExpanded, setFlowExpanded] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newFileModal, setNewFileModal] = useState(false);
  const [newFileName, setNewFileName] = useState('my_mod_events.txt');
  const [newFileNamespace, setNewFileNamespace] = useState('my_mod');

  const markDirty = useCallback((v: boolean) => onDirtyChange(v), [onDirtyChange]);

  const loadFile = useCallback(
    async (modPath: string, relativePath: string) => {
      try {
        const res = await window.ck3Api.readEvents(modPath, relativePath);
        setSelectedFile(relativePath);
        setNamespace(res.namespace || res.entries[0]?.namespace || 'my_mod');
        setEvents(res.entries);
        setSelectedIdx(0);
        setIssues(res.issues ?? []);
        markDirty(false);
      } catch (err) {
        toast.error('读取事件文件失败', normalizeError(err));
      }
    },
    [markDirty, toast]
  );

  const loadAll = useCallback(async () => {
    if (!activeMod) return;
    try {
      const [list, zh, en] = await Promise.all([
        window.ck3Api.listEntityFiles(activeMod.directoryPath, 'events'),
        loadLocMap(activeMod.directoryPath, 'simp_chinese'),
        loadLocMap(activeMod.directoryPath, 'english'),
      ]);
      setFiles(list);
      setLocZh(zh);
      setLocEn(en);
      if (list.length > 0) {
        const target = list.some((f) => f.relativePath === selectedFile)
          ? selectedFile
          : list[0].relativePath;
        await loadFile(activeMod.directoryPath, target);
      } else {
        setSelectedFile('');
        setEvents([]);
        markDirty(false);
      }
    } catch (err) {
      toast.error('加载事件列表失败', normalizeError(err));
    }
  }, [activeMod, loadFile, markDirty, selectedFile, toast]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  const current = events[selectedIdx] ?? null;

  const fullPreview = useMemo(() => {
    const header = namespace ? `namespace = ${namespace}\n\n` : '';
    return header + events.map((ev) => previewEventScript(ev)).join('\n\n');
  }, [namespace, events]);

  useEffect(() => {
    if (!fullPreview.trim()) {
      setIssues([]);
      return;
    }
    const timer = window.setTimeout(() => {
      window.ck3Api
        .validateContent({
          content: fullPreview,
          fileType: 'clausewitz',
          relativePath: selectedFile,
        })
        .then(setIssues)
        .catch(() => {});
    }, 260);
    return () => window.clearTimeout(timer);
  }, [fullPreview, selectedFile]);

  const handleSave = useCallback(async () => {
    if (!activeMod || !selectedFile) return;
    try {
      const res = await window.ck3Api.saveEvents({
        modPath: activeMod.directoryPath,
        relativePath: selectedFile,
        namespace: namespace.trim() || undefined,
        entries: events,
        backup: true,
      });
      setIssues(res.issues ?? []);

      const slug = extractFileSlug(selectedFile);
      const zhUpdates: Record<string, string> = {};
      const enUpdates: Record<string, string> = {};
      for (const ev of events) {
        const keys = [
          ev.title || `${ev.id}.t`,
          ev.desc || `${ev.id}.desc`,
          ...ev.options.flatMap((o) => [o.name, ...(o.flavor ? [o.flavor] : [])]),
        ];
        for (const k of keys) {
          if (locZh[k] !== undefined) zhUpdates[k] = locZh[k];
          if (locEn[k] !== undefined) enUpdates[k] = locEn[k];
        }
      }
      await Promise.all([
        upsertLocEntries(activeMod.directoryPath, 'simp_chinese', slug, zhUpdates),
        upsertLocEntries(activeMod.directoryPath, 'english', slug, enUpdates),
      ]);

      markDirty(false);
      onModChanged();
      toast.success(`已保存 ${res.entryCount} 个事件`, selectedFile);
    } catch (err) {
      toast.error('保存事件失败', normalizeError(err));
    }
  }, [activeMod, selectedFile, namespace, events, locZh, locEn, markDirty, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(activeMod && selectedFile ? handleSave : null);
    return () => onRegisterSave(null);
  }, [activeMod, selectedFile, handleSave, onRegisterSave]);

  const updateCurrent = (patch: Partial<EventData>) => {
    setEvents((prev) => prev.map((ev, i) => (i === selectedIdx ? { ...ev, ...patch } : ev)));
    markDirty(true);
  };

  const updateOption = (optIdx: number, patch: Partial<EventOption>) => {
    if (!current) return;
    const next = current.options.map((o, i) => (i === optIdx ? { ...o, ...patch } : o));
    updateCurrent({ options: next });
  };

  const moveOption = (optIdx: number, dir: -1 | 1) => {
    if (!current) return;
    const target = optIdx + dir;
    if (target < 0 || target >= current.options.length) return;
    const next = [...current.options];
    const [item] = next.splice(optIdx, 1);
    next.splice(target, 0, item);
    updateCurrent({ options: next });
  };

  const updatePortrait = (pIdx: number, patch: Partial<EventPortrait>) => {
    if (!current) return;
    const next = current.portraits.map((p, i) => (i === pIdx ? { ...p, ...patch } : p));
    updateCurrent({ portraits: next });
  };

  const handleCreateFile = async () => {
    if (!activeMod || !newFileName.trim()) return;
    const clean = newFileName.trim().endsWith('.txt')
      ? newFileName.trim()
      : `${newFileName.trim()}.txt`;
    const ns = slugifyId(newFileNamespace || 'my_mod', 'my_mod');
    const rel = `events/${clean}`;
    try {
      await window.ck3Api.saveEvents({
        modPath: activeMod.directoryPath,
        relativePath: rel,
        namespace: ns,
        entries: [createBlankEvent(`${ns}.0001`, ns)],
      });
      setNewFileModal(false);
      await loadAll();
      await loadFile(activeMod.directoryPath, rel);
      onModChanged();
      toast.success('已创建事件文件', rel);
    } catch (err) {
      toast.error('创建事件文件失败', normalizeError(err));
    }
  };

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  const titleKey = current ? current.title || `${current.id}.t` : '';
  const descKey = current ? current.desc || `${current.id}.desc` : '';

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left column: namespace + event list */}
      <aside className="w-64 shrink-0 h-full bg-[#141821] border-r border-[#2a3142] flex flex-col">
        <div className="p-3 border-b border-[#2a3142] space-y-2">
          <div className="flex items-center justify-between">
            <span className="ck3-section-title">
              <Sparkles className="w-3.5 h-3.5" /> 事件文件
            </span>
            <button
              type="button"
              onClick={() => {
                setNewFileNamespace(slugifyId(activeMod.id, 'my_mod'));
                setNewFileModal(true);
              }}
              className="ck3-btn-ghost p-1 text-[#d4af37]"
              title="新建事件文件"
            >
              <FilePlus className="w-3.5 h-3.5" />
            </button>
          </div>
          <select
            className="ck3-select w-full text-xs font-mono"
            value={selectedFile}
            onChange={(e) => loadFile(activeMod.directoryPath, e.target.value)}
          >
            {files.length === 0 && <option value="">（无文件）</option>}
            {files.map((f) => (
              <option key={f.relativePath} value={f.relativePath}>
                {f.fileName}
              </option>
            ))}
          </select>

          {selectedFile && (
            <div>
              <label className="text-[10px] text-[#7c879c] block mb-0.5">
                命名空间 (namespace)
              </label>
              <input
                type="text"
                className="ck3-input font-mono text-xs py-1 text-[#e8c962]"
                value={namespace}
                onChange={(e) => {
                  setNamespace(e.target.value);
                  markDirty(true);
                }}
              />
            </div>
          )}

          <button
            type="button"
            disabled={!selectedFile}
            onClick={() => {
              const id = nextEventId(namespace, events);
              const next = createBlankEvent(id, namespace);
              setEvents((prev) => [...prev, next]);
              setSelectedIdx(events.length);
              markDirty(true);
            }}
            className="ck3-btn-gold text-[11px] py-1 w-full"
          >
            <Plus className="w-3 h-3" /> 新建事件
          </button>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-7 py-1 text-xs"
              placeholder="筛选事件..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {!selectedFile ? (
            <div className="p-4 text-center space-y-2">
              <div className="text-xs text-[#7c879c]">暂无事件文件</div>
              <button
                type="button"
                onClick={() => setNewFileModal(true)}
                className="ck3-btn-gold text-xs"
              >
                创建第一个事件文件
              </button>
            </div>
          ) : (
            events.map((ev, idx) => {
              const zh = locZh[ev.title || `${ev.id}.t`] || '';
              const q = search.trim().toLowerCase();
              if (q && !ev.id.toLowerCase().includes(q) && !zh.toLowerCase().includes(q))
                return null;
              const active = idx === selectedIdx;
              return (
                <button
                  key={`${ev.id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full p-2 rounded-lg border text-left transition-all ${
                    active
                      ? 'bg-[#d4af37]/15 border-[#d4af37]/50'
                      : 'border-transparent hover:bg-[#1c2230]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-medium text-[#e8e2d5] truncate">
                      {zh || ev.id}
                    </span>
                    {ev.hidden && (
                      <span className="ck3-badge-slate text-[9px] px-1">隐藏</span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-[#d4af37]/90 truncate">{ev.id}</div>
                  <div className="text-[10px] text-[#6d778a]">
                    {ev.type || 'character_event'} · {ev.options.length} 选项
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Middle form (hidden when flowExpanded) */}
      {!flowExpanded && (
        <section className="flex-1 min-w-0 h-full overflow-y-auto p-5 bg-[#0f1117]">
          {!current ? (
            <div className="h-full flex items-center justify-center text-xs text-[#7c879c]">
              请在左侧选择或新建一个事件
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5 pb-10">
              {/* Header */}
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#2a3142]">
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#e8e2d5] truncate">
                    {locZh[titleKey] || current.id}
                  </div>
                  <div className="text-xs font-mono text-[#d4af37] truncate">{current.id}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const newId = nextEventId(namespace, events);
                      const copy: EventData = {
                        ...JSON.parse(JSON.stringify(current)),
                        id: newId,
                        title: `${newId}.t`,
                        desc: `${newId}.desc`,
                      };
                      setEvents((prev) => [...prev, copy]);
                      setSelectedIdx(events.length);
                      markDirty(true);
                    }}
                    className="ck3-btn-secondary text-xs py-1"
                  >
                    <Copy className="w-3.5 h-3.5" /> 复制
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEvents((prev) => prev.filter((_, i) => i !== selectedIdx));
                      setSelectedIdx((prev) => Math.max(0, prev - 1));
                      markDirty(true);
                    }}
                    className="ck3-btn-danger text-xs py-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>
                </div>
              </div>

              {/* Metadata */}
              <div className="ck3-panel p-4 space-y-3">
                <h3 className="ck3-section-title">事件属性</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="ck3-label">事件 ID</label>
                    <input
                      type="text"
                      className="ck3-input font-mono text-xs"
                      value={current.id}
                      onChange={(e) => updateCurrent({ id: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="ck3-label">类型 (type)</label>
                    <select
                      className="ck3-select w-full text-xs"
                      value={current.type ?? 'character_event'}
                      onChange={(e) => updateCurrent({ type: e.target.value })}
                    >
                      {EVENT_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="ck3-label">主题 (theme)</label>
                    <input
                      type="text"
                      list="ck3-event-themes"
                      className="ck3-input font-mono text-xs"
                      value={current.theme ?? ''}
                      onChange={(e) => updateCurrent({ theme: e.target.value })}
                    />
                    <datalist id="ck3-event-themes">
                      {EVENT_THEMES.map((th) => (
                        <option key={th} value={th} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="ck3-label">标题 Key</label>
                    <input
                      type="text"
                      className="ck3-input font-mono text-xs"
                      value={current.title ?? ''}
                      onChange={(e) => updateCurrent({ title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="ck3-label">覆盖背景 (override_background)</label>
                    <input
                      type="text"
                      className="ck3-input font-mono text-xs"
                      placeholder="如 study / throne_room"
                      value={current.overrideBackground ?? ''}
                      onChange={(e) => updateCurrent({ overrideBackground: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2 text-xs bg-[#11151e] border border-[#2a3142] rounded-md px-3 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={!!current.hidden}
                      onChange={(e) => updateCurrent({ hidden: e.target.checked })}
                    />
                    隐藏事件 (hidden = yes)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs bg-[#11151e] border border-[#2a3142] rounded-md px-3 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={!!current.orphan}
                      onChange={(e) => updateCurrent({ orphan: e.target.checked })}
                    />
                    孤立事件 (orphan = yes)
                  </label>
                </div>
              </div>

              {/* Inline Localization */}
              <div className="ck3-panel p-4 space-y-3">
                <h3 className="ck3-section-title">内联本地化 (标题与正文)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="ck3-label">标题 (简体中文)</label>
                    <input
                      type="text"
                      className="ck3-input text-xs"
                      value={locZh[titleKey] ?? ''}
                      onChange={(e) => {
                        setLocZh((p) => ({ ...p, [titleKey]: e.target.value }));
                        markDirty(true);
                      }}
                    />
                  </div>
                  <div>
                    <label className="ck3-label">Title (English)</label>
                    <input
                      type="text"
                      className="ck3-input text-xs"
                      value={locEn[titleKey] ?? ''}
                      onChange={(e) => {
                        setLocEn((p) => ({ ...p, [titleKey]: e.target.value }));
                        markDirty(true);
                      }}
                    />
                  </div>
                  <div>
                    <label className="ck3-label">正文描述 (简体中文)</label>
                    <textarea
                      rows={3}
                      className="ck3-textarea font-sans text-xs"
                      value={locZh[descKey] ?? ''}
                      onChange={(e) => {
                        setLocZh((p) => ({ ...p, [descKey]: e.target.value }));
                        markDirty(true);
                      }}
                    />
                  </div>
                  <div>
                    <label className="ck3-label">Description (English)</label>
                    <textarea
                      rows={3}
                      className="ck3-textarea font-sans text-xs"
                      value={locEn[descKey] ?? ''}
                      onChange={(e) => {
                        setLocEn((p) => ({ ...p, [descKey]: e.target.value }));
                        markDirty(true);
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Portraits */}
              <div className="ck3-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="ck3-section-title">肖像配置 (Portraits)</h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrent({
                        portraits: [
                          ...current.portraits,
                          {
                            slot:
                              current.portraits.length === 0 ? 'left_portrait' : 'right_portrait',
                            character: 'root',
                            animation: 'idle',
                          },
                        ],
                      })
                    }
                    className="ck3-btn-secondary text-[11px] py-1"
                  >
                    <Plus className="w-3 h-3" /> 添加肖像
                  </button>
                </div>
                <datalist id="ck3-portrait-anims">
                  {PORTRAIT_ANIMATIONS.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
                {current.portraits.length === 0 ? (
                  <div className="text-xs text-[#6d778a]">无肖像</div>
                ) : (
                  <div className="space-y-2">
                    {current.portraits.map((p, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 md:grid-cols-[180px_1fr_1fr_auto] gap-2 items-center bg-[#11151e] border border-[#252c3d] rounded-md p-2"
                      >
                        <select
                          className="ck3-select text-xs py-1"
                          value={p.slot}
                          onChange={(e) =>
                            updatePortrait(idx, { slot: e.target.value as EventPortraitSlot })
                          }
                        >
                          {PORTRAIT_SLOTS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          className="ck3-input font-mono text-xs py-1"
                          placeholder="character (如 root)"
                          value={p.character}
                          onChange={(e) => updatePortrait(idx, { character: e.target.value })}
                        />
                        <input
                          type="text"
                          list="ck3-portrait-anims"
                          className="ck3-input font-mono text-xs py-1"
                          placeholder="animation (如 idle)"
                          value={p.animation ?? ''}
                          onChange={(e) => updatePortrait(idx, { animation: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCurrent({
                              portraits: current.portraits.filter((_, i) => i !== idx),
                            })
                          }
                          className="ck3-btn-ghost p-1 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Trigger & Immediate */}
              <div className="ck3-panel p-4 space-y-4">
                <h3 className="ck3-section-title">触发条件与立即效果</h3>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="ck3-label mb-0 font-mono">trigger</label>
                    <SnippetButton
                      snippets={DECISION_CONDITION_SNIPPETS}
                      onInsert={(code) => {
                        const prev = (current.trigger ?? '').trim();
                        updateCurrent({ trigger: prev ? `${prev}\n${code}` : code });
                      }}
                    />
                  </div>
                  <textarea
                    rows={3}
                    className="ck3-textarea"
                    value={current.trigger ?? ''}
                    onChange={(e) => updateCurrent({ trigger: e.target.value })}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="ck3-label mb-0 font-mono">immediate</label>
                    <SnippetButton
                      snippets={EFFECT_SNIPPETS}
                      onInsert={(code) => {
                        const prev = (current.immediate ?? '').trim();
                        updateCurrent({ immediate: prev ? `${prev}\n${code}` : code });
                      }}
                    />
                  </div>
                  <textarea
                    rows={4}
                    className="ck3-textarea"
                    value={current.immediate ?? ''}
                    onChange={(e) => updateCurrent({ immediate: e.target.value })}
                  />
                </div>
              </div>

              {/* Dynamic Options */}
              <div className="ck3-panel p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="ck3-section-title">事件选项 (Options)</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const letter = String.fromCharCode(97 + current.options.length);
                      updateCurrent({
                        options: [...current.options, { name: `${current.id}.${letter}` }],
                      });
                    }}
                    className="ck3-btn-gold text-[11px] py-1"
                  >
                    <Plus className="w-3 h-3" /> 添加选项
                  </button>
                </div>

                {current.options.length === 0 ? (
                  <div className="text-xs text-[#6d778a]">暂无选项（隐藏事件可不添加）</div>
                ) : (
                  <div className="space-y-3">
                    {current.options.map((opt, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#2a3142] bg-[#11151e] p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="ck3-badge-gold font-mono">
                            选项 {String.fromCharCode(65 + idx)}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveOption(idx, -1)}
                              className="ck3-btn-ghost p-1"
                              title="上移"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === current.options.length - 1}
                              onClick={() => moveOption(idx, 1)}
                              className="ck3-btn-ghost p-1"
                              title="下移"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrent({
                                  options: current.options.filter((_, i) => i !== idx),
                                })
                              }
                              className="ck3-btn-ghost p-1 hover:text-rose-400"
                              title="删除选项"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] text-[#7c879c]">选项 Key (name)</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={opt.name}
                              onChange={(e) => updateOption(idx, { name: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">显示文本 (简体中文)</label>
                            <input
                              type="text"
                              className="ck3-input text-xs py-1"
                              value={locZh[opt.name] ?? ''}
                              onChange={(e) => {
                                setLocZh((p) => ({ ...p, [opt.name]: e.target.value }));
                                markDirty(true);
                              }}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">Text (English)</label>
                            <input
                              type="text"
                              className="ck3-input text-xs py-1"
                              value={locEn[opt.name] ?? ''}
                              onChange={(e) => {
                                setLocEn((p) => ({ ...p, [opt.name]: e.target.value }));
                                markDirty(true);
                              }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
                          <input
                            type="text"
                            className="ck3-input font-mono text-[11px] py-1"
                            placeholder="skill (可选)"
                            value={opt.skill ?? ''}
                            onChange={(e) => updateOption(idx, { skill: e.target.value })}
                          />
                          <input
                            type="text"
                            className="ck3-input font-mono text-[11px] py-1"
                            placeholder="trait (可选)"
                            value={opt.trait ?? ''}
                            onChange={(e) => updateOption(idx, { trait: e.target.value })}
                          />
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#b4bccb]">
                            <input
                              type="checkbox"
                              className="accent-[#d4af37]"
                              checked={!!opt.exclusive}
                              onChange={(e) => updateOption(idx, { exclusive: e.target.checked })}
                            />
                            排他 (exclusive)
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#b4bccb]">
                            <input
                              type="checkbox"
                              className="accent-[#d4af37]"
                              checked={!!opt.fallback}
                              onChange={(e) => updateOption(idx, { fallback: e.target.checked })}
                            />
                            保底 (fallback)
                          </label>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-mono text-[#7c879c]">
                              选项效果 (effect — 可写 trigger_event 自动生成流向图)
                            </span>
                            <SnippetButton
                              snippets={EFFECT_SNIPPETS}
                              onInsert={(code) => {
                                const prev = (opt.effect ?? '').trim();
                                updateOption(idx, { effect: prev ? `${prev}\n${code}` : code });
                              }}
                              label="插入效果"
                            />
                          </div>
                          <textarea
                            rows={3}
                            className="ck3-textarea"
                            value={opt.effect ?? ''}
                            onChange={(e) => updateOption(idx, { effect: e.target.value })}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* After & Advanced */}
              <div className="ck3-panel overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#b4bccb] hover:bg-[#1c2230]"
                >
                  <span>高级块 (after / rawExtra)</span>
                  {showAdvanced ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
                {showAdvanced && (
                  <div className="p-4 border-t border-[#2a3142] space-y-3">
                    <div>
                      <label className="ck3-label font-mono">after</label>
                      <textarea
                        rows={3}
                        className="ck3-textarea"
                        value={current.after ?? ''}
                        onChange={(e) => updateCurrent({ after: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="ck3-label font-mono">rawExtra</label>
                      <textarea
                        rows={4}
                        className="ck3-textarea"
                        value={current.rawExtra ?? ''}
                        onChange={(e) => updateCurrent({ rawExtra: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Right panel: SVG Event Flow Graph OR Live Script Preview */}
      <div
        className={`${
          flowExpanded ? 'flex-1' : 'w-[420px] xl:w-[460px] shrink-0'
        } h-full flex flex-col border-l border-[#2a3142]`}
      >
        <div className="flex items-center justify-between px-2 py-1.5 border-b border-[#2a3142] bg-[#141821] shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRightTab('flow')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                rightTab === 'flow'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" /> 事件流向图
            </button>
            <button
              type="button"
              onClick={() => {
                setRightTab('script');
                setFlowExpanded(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                rightTab === 'script'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" /> 脚本预览
            </button>
          </div>
          {rightTab === 'flow' && (
            <button
              type="button"
              onClick={() => setFlowExpanded((v) => !v)}
              className="ck3-btn-ghost p-1"
              title={flowExpanded ? '还原分栏' : '全屏展开流向图'}
            >
              {flowExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0">
          {rightTab === 'flow' ? (
            <EventFlowGraph
              events={events}
              locZh={locZh}
              selectedEventId={current?.id}
              onSelectEvent={(id) => {
                const idx = events.findIndex((e) => e.id === id);
                if (idx >= 0) setSelectedIdx(idx);
              }}
            />
          ) : (
            <ScriptPreviewPanel
              title="实时事件脚本预览"
              script={current ? `namespace = ${namespace}\n\n${previewEventScript(current)}` : ''}
              issues={issues}
              onCopy={() => toast.info('已复制事件脚本')}
            />
          )}
        </div>
      </div>

      {/* New Event File Modal */}
      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">新建事件文件</h3>
            <div>
              <label className="ck3-label">文件名 (位于 events/)</label>
              <input
                type="text"
                className="ck3-input font-mono text-xs"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label className="ck3-label">命名空间 (namespace)</label>
              <input
                type="text"
                className="ck3-input font-mono text-xs"
                value={newFileNamespace}
                onChange={(e) => setNewFileNamespace(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFileModal(false)}
                className="ck3-btn-secondary text-xs"
              >
                取消
              </button>
              <button type="button" onClick={handleCreateFile} className="ck3-btn-gold text-xs">
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
