import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus,
  Image as ImageIcon,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EntityFileListItem,
  ModSummary,
  ModifierData,
  ValidationIssue,
} from '@shared/types';
import { DdsIconPicker, DdsThumb } from '../components/DdsIconPicker';
import { ScriptPreviewPanel } from '../components/ScriptPreviewPanel';
import { useToast } from '../components/ToastContext';
import {
  COMMON_MODIFIER_STATS,
  STAT_LABEL_MAP,
  normalizeError,
  previewModifierScript,
} from '../utils/ck3Constants';
import { extractFileSlug, loadLocMap, upsertLocEntries } from '../utils/locSync';

interface ModifierEditorProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

function createBlankModifier(id: string): ModifierData {
  return {
    id,
    icon: 'gfx/interface/icons/modifiers/martial_positive.dds',
    stacking: false,
    hideEffects: false,
    stats: {
      martial: 2,
      monthly_prestige: 0.5,
    },
  };
}

export const ModifierEditor: React.FC<ModifierEditorProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [files, setFiles] = useState<EntityFileListItem[]>([]);
  const [selectedFile, setSelectedFile] = useState('');
  const [modifiers, setModifiers] = useState<ModifierData[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [locZh, setLocZh] = useState<Record<string, string>>({});
  const [locEn, setLocEn] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [vanillaModKeys, setVanillaModKeys] = useState<string[]>([]);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('1');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newFileModal, setNewFileModal] = useState(false);
  const [newFileName, setNewFileName] = useState('01_custom_modifiers.txt');

  const markDirty = useCallback((v: boolean) => onDirtyChange(v), [onDirtyChange]);

  const loadFile = useCallback(
    async (modPath: string, relativePath: string) => {
      try {
        const res = await window.ck3Api.readModifiers(modPath, relativePath);
        setSelectedFile(relativePath);
        setModifiers(res.entries);
        setSelectedIdx(0);
        setIssues(res.issues ?? []);
        markDirty(false);
      } catch (err) {
        toast.error('读取修正文件失败', normalizeError(err));
      }
    },
    [markDirty, toast]
  );

  const loadAll = useCallback(async () => {
    if (!activeMod) return;
    try {
      const [list, zh, en] = await Promise.all([
        window.ck3Api.listEntityFiles(activeMod.directoryPath, 'modifiers'),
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
        setModifiers([]);
        markDirty(false);
      }
    } catch (err) {
      toast.error('加载修正列表失败', normalizeError(err));
    }
  }, [activeMod, loadFile, markDirty, selectedFile, toast]);

  useEffect(() => {
    loadAll();
    window.ck3Api
      .getVanillaIndex()
      .then((idx) => setVanillaModKeys(idx.modifierIds ?? []))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  const current = modifiers[selectedIdx] ?? null;

  const fullPreview = useMemo(
    () => modifiers.map((m) => previewModifierScript(m)).join('\n\n'),
    [modifiers]
  );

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
      const res = await window.ck3Api.saveModifiers({
        modPath: activeMod.directoryPath,
        relativePath: selectedFile,
        entries: modifiers,
        backup: true,
      });
      setIssues(res.issues ?? []);

      const slug = extractFileSlug(selectedFile);
      const zhUpdates: Record<string, string> = {};
      const enUpdates: Record<string, string> = {};
      for (const m of modifiers) {
        const nameKey = m.name || m.id;
        const descKey = m.desc || `${m.id}_desc`;
        if (locZh[nameKey] !== undefined) zhUpdates[nameKey] = locZh[nameKey];
        if (locZh[descKey] !== undefined) zhUpdates[descKey] = locZh[descKey];
        if (locEn[nameKey] !== undefined) enUpdates[nameKey] = locEn[nameKey];
        if (locEn[descKey] !== undefined) enUpdates[descKey] = locEn[descKey];
      }
      await Promise.all([
        upsertLocEntries(activeMod.directoryPath, 'simp_chinese', slug, zhUpdates),
        upsertLocEntries(activeMod.directoryPath, 'english', slug, enUpdates),
      ]);

      markDirty(false);
      onModChanged();
      toast.success(`已保存 ${res.entryCount} 个修正`, selectedFile);
    } catch (err) {
      toast.error('保存修正失败', normalizeError(err));
    }
  }, [activeMod, selectedFile, modifiers, locZh, locEn, markDirty, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(activeMod && selectedFile ? handleSave : null);
    return () => onRegisterSave(null);
  }, [activeMod, selectedFile, handleSave, onRegisterSave]);

  const updateCurrent = (patch: Partial<ModifierData>) => {
    setModifiers((prev) => prev.map((m, i) => (i === selectedIdx ? { ...m, ...patch } : m)));
    markDirty(true);
  };

  const statSuggestions = useMemo(() => {
    const preset = COMMON_MODIFIER_STATS.map((s) => s.key);
    return Array.from(new Set([...preset, ...vanillaModKeys]));
  }, [vanillaModKeys]);

  const handleCreateFile = async () => {
    if (!activeMod || !newFileName.trim()) return;
    const clean = newFileName.trim().endsWith('.txt')
      ? newFileName.trim()
      : `${newFileName.trim()}.txt`;
    const rel = `common/modifiers/${clean}`;
    try {
      await window.ck3Api.saveModifiers({
        modPath: activeMod.directoryPath,
        relativePath: rel,
        entries: [createBlankModifier('my_custom_modifier')],
      });
      setNewFileModal(false);
      await loadAll();
      await loadFile(activeMod.directoryPath, rel);
      onModChanged();
      toast.success('已创建修正文件', rel);
    } catch (err) {
      toast.error('创建修正文件失败', normalizeError(err));
    }
  };

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  const nameKey = current ? current.name || current.id : '';
  const descKey = current ? current.desc || `${current.id}_desc` : '';

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left list */}
      <aside className="w-64 shrink-0 h-full bg-[#141821] border-r border-[#2a3142] flex flex-col">
        <div className="p-3 border-b border-[#2a3142] space-y-2">
          <div className="flex items-center justify-between">
            <span className="ck3-section-title">
              <SlidersHorizontal className="w-3.5 h-3.5" /> 修正文件
            </span>
            <button
              type="button"
              onClick={() => setNewFileModal(true)}
              className="ck3-btn-ghost p-1 text-[#d4af37]"
              title="新建修正文件"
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
          <button
            type="button"
            disabled={!selectedFile}
            onClick={() => {
              const next = createBlankModifier(`new_modifier_${modifiers.length + 1}`);
              setModifiers((prev) => [...prev, next]);
              setSelectedIdx(modifiers.length);
              markDirty(true);
            }}
            className="ck3-btn-gold text-[11px] py-1 w-full"
          >
            <Plus className="w-3 h-3" /> 新建修正
          </button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-7 py-1 text-xs"
              placeholder="筛选修正..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {!selectedFile ? (
            <div className="p-4 text-center space-y-2">
              <div className="text-xs text-[#7c879c]">暂无修正文件</div>
              <button
                type="button"
                onClick={() => setNewFileModal(true)}
                className="ck3-btn-gold text-xs"
              >
                创建第一个修正文件
              </button>
            </div>
          ) : (
            modifiers.map((m, idx) => {
              const zh = locZh[m.name || m.id] || '';
              const q = search.trim().toLowerCase();
              if (q && !m.id.toLowerCase().includes(q) && !zh.toLowerCase().includes(q)) return null;
              const active = idx === selectedIdx;
              return (
                <button
                  key={`${m.id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full flex items-center gap-2 p-2 rounded-lg border text-left transition-all ${
                    active
                      ? 'bg-[#d4af37]/15 border-[#d4af37]/50'
                      : 'border-transparent hover:bg-[#1c2230]'
                  }`}
                >
                  <DdsThumb filePath={m.icon} modPath={activeMod.directoryPath} size={30} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-[#e8e2d5] truncate">{zh || m.id}</div>
                    <div className="text-[10px] font-mono text-[#7c879c] truncate">{m.id}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Middle form */}
      <section className="flex-1 min-w-0 h-full overflow-y-auto p-5 bg-[#0f1117]">
        {!current ? (
          <div className="h-full flex items-center justify-center text-xs text-[#7c879c]">
            请在左侧选择或新建一个修正
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5 pb-10">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#2a3142]">
              <div className="flex items-center gap-3 min-w-0">
                <DdsThumb
                  filePath={current.icon}
                  modPath={activeMod.directoryPath}
                  size={48}
                  lazy={false}
                />
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#e8e2d5] truncate">
                    {locZh[nameKey] || current.id}
                  </div>
                  <div className="text-xs font-mono text-[#d4af37] truncate">{current.id}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const copy: ModifierData = {
                      ...JSON.parse(JSON.stringify(current)),
                      id: `${current.id}_copy`,
                    };
                    setModifiers((prev) => [...prev, copy]);
                    setSelectedIdx(modifiers.length);
                    markDirty(true);
                  }}
                  className="ck3-btn-secondary text-xs py-1"
                >
                  <Copy className="w-3.5 h-3.5" /> 复制
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModifiers((prev) => prev.filter((_, i) => i !== selectedIdx));
                    setSelectedIdx((prev) => Math.max(0, prev - 1));
                    markDirty(true);
                  }}
                  className="ck3-btn-danger text-xs py-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> 删除
                </button>
              </div>
            </div>

            {/* Basic */}
            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">基础信息</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="ck3-label">修正 ID (Key)</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    value={current.id}
                    onChange={(e) => updateCurrent({ id: e.target.value })}
                  />
                </div>
                <div>
                  <label className="ck3-label">缩放因子 (scale，可选)</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    placeholder="如 my_script_value"
                    value={current.scale ?? ''}
                    onChange={(e) => updateCurrent({ scale: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="ck3-label">图标路径 (.dds)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs flex-1"
                    value={current.icon ?? ''}
                    onChange={(e) => updateCurrent({ icon: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen(true)}
                    className="ck3-btn-secondary text-xs shrink-0"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" /> 选择图标
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs bg-[#11151e] border border-[#2a3142] rounded-md px-3 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-[#d4af37]"
                    checked={!!current.stacking}
                    onChange={(e) => updateCurrent({ stacking: e.target.checked })}
                  />
                  允许叠加 (stacking = yes)
                </label>
                <label className="inline-flex items-center gap-2 text-xs bg-[#11151e] border border-[#2a3142] rounded-md px-3 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-[#d4af37]"
                    checked={!!current.hideEffects}
                    onChange={(e) => updateCurrent({ hideEffects: e.target.checked })}
                  />
                  隐藏效果提示 (hide_effects = yes)
                </label>
              </div>
            </div>

            {/* Key-Value Stat Rows with autocomplete */}
            <div className="ck3-panel p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="ck3-section-title">修正属性键值对</h3>
                <span className="text-[10px] text-[#7c879c]">
                  支持原版自动补全 ({statSuggestions.length} 个词条)
                </span>
              </div>

              <datalist id="ck3-modifier-stat-list">
                {statSuggestions.map((k) => (
                  <option key={k} value={k}>
                    {STAT_LABEL_MAP[k] ?? k}
                  </option>
                ))}
              </datalist>

              <div className="space-y-2">
                {Object.entries(current.stats).map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center gap-2 bg-[#11151e] border border-[#252c3d] rounded-md px-2.5 py-1.5"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-mono text-[#e8c962] truncate">{k}</div>
                      {STAT_LABEL_MAP[k] && (
                        <div className="text-[10px] text-[#7c879c]">{STAT_LABEL_MAP[k]}</div>
                      )}
                    </div>
                    <input
                      type="text"
                      className="ck3-input font-mono text-xs py-1 w-32 text-right"
                      value={String(v)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const next = { ...current.stats };
                        const num = Number(raw);
                        next[k] = raw !== '' && !Number.isNaN(num) ? num : raw;
                        updateCurrent({ stats: next });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...current.stats };
                        delete next[k];
                        updateCurrent({ stats: next });
                      }}
                      className="ck3-btn-ghost p-1 hover:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[#252c3d]">
                <input
                  type="text"
                  list="ck3-modifier-stat-list"
                  className="ck3-input font-mono text-xs flex-1"
                  placeholder="输入或选择修正键 (如 domain_limit, monthly_income_mult)..."
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                />
                <input
                  type="text"
                  className="ck3-input font-mono text-xs w-28"
                  placeholder="数值"
                  value={newVal}
                  onChange={(e) => setNewVal(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newKey.trim()) return;
                    const raw = newVal.trim() || '1';
                    const num = Number(raw);
                    updateCurrent({
                      stats: {
                        ...current.stats,
                        [newKey.trim()]: !Number.isNaN(num) ? num : raw,
                      },
                    });
                    setNewKey('');
                  }}
                  className="ck3-btn-gold text-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> 添加
                </button>
              </div>
            </div>

            {/* Inline Localization */}
            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">内联本地化</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="ck3-label">简体中文名称</label>
                  <input
                    type="text"
                    className="ck3-input text-xs"
                    value={locZh[nameKey] ?? ''}
                    onChange={(e) => {
                      setLocZh((p) => ({ ...p, [nameKey]: e.target.value }));
                      markDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="ck3-label">English Name</label>
                  <input
                    type="text"
                    className="ck3-input text-xs"
                    value={locEn[nameKey] ?? ''}
                    onChange={(e) => {
                      setLocEn((p) => ({ ...p, [nameKey]: e.target.value }));
                      markDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="ck3-label">简体中文描述</label>
                  <textarea
                    rows={2}
                    className="ck3-textarea font-sans text-xs"
                    value={locZh[descKey] ?? ''}
                    onChange={(e) => {
                      setLocZh((p) => ({ ...p, [descKey]: e.target.value }));
                      markDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="ck3-label">English Description</label>
                  <textarea
                    rows={2}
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

            {/* Raw extra */}
            <div className="ck3-panel overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#b4bccb] hover:bg-[#1c2230]"
              >
                <span>高级保留块 (rawExtra)</span>
                {showAdvanced ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
              {showAdvanced && (
                <div className="p-4 border-t border-[#2a3142]">
                  <textarea
                    rows={4}
                    className="ck3-textarea"
                    value={current.rawExtra ?? ''}
                    onChange={(e) => updateCurrent({ rawExtra: e.target.value })}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Right preview */}
      <div className="w-80 xl:w-96 shrink-0 h-full">
        <ScriptPreviewPanel
          title="实时修正脚本预览"
          script={current ? previewModifierScript(current) : ''}
          issues={issues}
          onCopy={() => toast.info('已复制修正脚本')}
        />
      </div>

      <DdsIconPicker
        open={iconPickerOpen}
        onClose={() => setIconPickerOpen(false)}
        onSelect={(path) => updateCurrent({ icon: path })}
        modPath={activeMod.directoryPath}
        initialPreset="modifiers"
        currentValue={current?.icon}
        title="选择修正图标 (.dds)"
      />

      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">新建修正文件</h3>
            <div>
              <label className="ck3-label">文件名 (位于 common/modifiers/)</label>
              <input
                type="text"
                className="ck3-input font-mono text-xs"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                autoFocus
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
