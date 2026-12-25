import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Copy,
  FilePlus,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
  ChevronDown,
  ChevronRight,
  Download,
} from 'lucide-react';
import type {
  EntityFileListItem,
  ModSummary,
  TraitData,
  ValidationIssue,
} from '@shared/types';
import { DdsIconPicker, DdsThumb } from '../components/DdsIconPicker';
import { ScriptPreviewPanel } from '../components/ScriptPreviewPanel';
import { useToast } from '../components/ToastContext';
import {
  CORE_SIX_STATS,
  TRAIT_CATEGORIES,
  TRAIT_EXTRA_STATS,
  normalizeError,
  previewTraitScript,
  slugifyId,
} from '../utils/ck3Constants';
import { extractFileSlug, loadLocMap, upsertLocEntries } from '../utils/locSync';

interface TraitEditorProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

function createBlankTrait(id: string): TraitData {
  return {
    id,
    category: 'personality',
    icon: 'gfx/interface/icons/traits/brave.dds',
    good: true,
    shownInRulerDesigner: true,
    shownInEncyclopedia: true,
    opposites: [],
    flags: [],
    stats: {
      diplomacy: 0,
      martial: 2,
      stewardship: 0,
      intrigue: 0,
      learning: 0,
      prowess: 2,
    },
  };
}

export const TraitEditor: React.FC<TraitEditorProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [files, setFiles] = useState<EntityFileListItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [traits, setTraits] = useState<TraitData[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [locZh, setLocZh] = useState<Record<string, string>>({});
  const [locEn, setLocEn] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState('');
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [vanillaTraitIds, setVanillaTraitIds] = useState<string[]>([]);
  const [cloneSearch, setCloneSearch] = useState('');
  const [newOpp, setNewOpp] = useState('');
  const [newFlag, setNewFlag] = useState('');
  const [newStatKey, setNewStatKey] = useState('');
  const [newStatVal, setNewStatVal] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newFileModal, setNewFileModal] = useState(false);
  const [newFileName, setNewFileName] = useState('01_custom_traits.txt');

  const markDirty = useCallback(
    (v: boolean) => {
      setDirty(v);
      onDirtyChange(v);
    },
    [onDirtyChange]
  );

  const loadFile = useCallback(
    async (modPath: string, relativePath: string) => {
      try {
        const res = await window.ck3Api.readTraits(modPath, relativePath);
        setSelectedFile(relativePath);
        setTraits(res.entries);
        setSelectedIdx(0);
        setIssues(res.issues ?? []);
        markDirty(false);
      } catch (err) {
        toast.error('读取特质文件失败', normalizeError(err));
      }
    },
    [markDirty, toast]
  );

  const loadFilesAndLoc = useCallback(async () => {
    if (!activeMod) return;
    try {
      const [list, zh, en] = await Promise.all([
        window.ck3Api.listEntityFiles(activeMod.directoryPath, 'traits'),
        loadLocMap(activeMod.directoryPath, 'simp_chinese'),
        loadLocMap(activeMod.directoryPath, 'english'),
      ]);
      setFiles(list);
      setLocZh(zh);
      setLocEn(en);
      if (list.length > 0) {
        const nextFile = list.some((f) => f.relativePath === selectedFile)
          ? selectedFile
          : list[0].relativePath;
        await loadFile(activeMod.directoryPath, nextFile);
      } else {
        setSelectedFile('');
        setTraits([]);
        markDirty(false);
      }
    } catch (err) {
      toast.error('加载特质列表失败', normalizeError(err));
    }
  }, [activeMod, loadFile, markDirty, selectedFile, toast]);

  useEffect(() => {
    loadFilesAndLoc();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  const currentTrait = traits[selectedIdx] ?? null;

  const fullPreview = useMemo(
    () => traits.map((t) => previewTraitScript(t)).join('\n\n'),
    [traits]
  );

  useEffect(() => {
    if (!fullPreview.trim()) {
      setIssues([]);
      return;
    }
    const timer = window.setTimeout(() => {
      window.ck3Api
        .validateContent({ content: fullPreview, fileType: 'clausewitz', relativePath: selectedFile })
        .then(setIssues)
        .catch(() => {});
    }, 260);
    return () => window.clearTimeout(timer);
  }, [fullPreview, selectedFile]);

  const handleSave = useCallback(async () => {
    if (!activeMod || !selectedFile) return;
    try {
      const res = await window.ck3Api.saveTraits({
        modPath: activeMod.directoryPath,
        relativePath: selectedFile,
        entries: traits,
        backup: true,
      });
      setIssues(res.issues ?? []);

      // Sync inline localization for both languages
      const slug = extractFileSlug(selectedFile);
      const zhUpdates: Record<string, string> = {};
      const enUpdates: Record<string, string> = {};
      for (const t of traits) {
        const nameKey = t.name || `trait_${t.id}`;
        const descKey = t.desc || `trait_${t.id}_desc`;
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
      toast.success(`已保存 ${res.entryCount} 个特质`, selectedFile);
    } catch (err) {
      toast.error('保存特质失败', normalizeError(err));
    }
  }, [activeMod, selectedFile, traits, locZh, locEn, markDirty, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(activeMod && selectedFile ? handleSave : null);
    return () => onRegisterSave(null);
  }, [activeMod, selectedFile, handleSave, onRegisterSave]);

  const updateCurrent = (patch: Partial<TraitData>) => {
    setTraits((prev) => prev.map((t, i) => (i === selectedIdx ? { ...t, ...patch } : t)));
    markDirty(true);
  };

  const updateStat = (key: string, rawVal: string) => {
    if (!currentTrait) return;
    const nextStats = { ...currentTrait.stats };
    if (rawVal === '') {
      delete nextStats[key];
    } else {
      const num = Number(rawVal);
      nextStats[key] = Number.isNaN(num) ? rawVal : num;
    }
    updateCurrent({ stats: nextStats });
  };

  const handleCreateFile = async () => {
    if (!activeMod || !newFileName.trim()) return;
    const clean = newFileName.trim().endsWith('.txt')
      ? newFileName.trim()
      : `${newFileName.trim()}.txt`;
    const rel = `common/traits/${clean}`;
    const starter = createBlankTrait(`${slugifyId(activeMod.id, 'mod')}_custom_trait`);
    try {
      await window.ck3Api.saveTraits({
        modPath: activeMod.directoryPath,
        relativePath: rel,
        entries: [starter],
      });
      setNewFileModal(false);
      await loadFilesAndLoc();
      await loadFile(activeMod.directoryPath, rel);
      onModChanged();
      toast.success('已创建特质文件', rel);
    } catch (err) {
      toast.error('创建特质文件失败', normalizeError(err));
    }
  };

  const openVanillaClone = async () => {
    setCloneModalOpen(true);
    if (vanillaTraitIds.length === 0) {
      try {
        const idx = await window.ck3Api.getVanillaIndex();
        setVanillaTraitIds(idx.traitIds ?? []);
      } catch (err) {
        toast.error('加载原版特质索引失败', normalizeError(err));
      }
    }
  };

  const handleCloneVanilla = (vanillaId: string) => {
    const clonedId = `${slugifyId(activeMod?.id ?? 'mod', 'my')}_${vanillaId}`;
    const newTrait: TraitData = {
      ...createBlankTrait(clonedId),
      icon: `gfx/interface/icons/traits/${vanillaId}.dds`,
    };
    setTraits((prev) => [...prev, newTrait]);
    setSelectedIdx(traits.length);
    setLocZh((prev) => ({
      ...prev,
      [`trait_${clonedId}`]: `${vanillaId} (克隆)`,
    }));
    markDirty(true);
    setCloneModalOpen(false);
    toast.info(`已基于原版 ${vanillaId} 创建模板`, `新 ID: ${clonedId}`);
  };

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  const filteredVanilla = vanillaTraitIds
    .filter((id) => id.toLowerCase().includes(cloneSearch.trim().toLowerCase()))
    .slice(0, 120);

  const knownStatKeys = new Set([
    ...CORE_SIX_STATS.map((s) => s.key),
    ...TRAIT_EXTRA_STATS.map((s) => s.key),
  ]);
  const customStatEntries = currentTrait
    ? Object.entries(currentTrait.stats).filter(([k]) => !knownStatKeys.has(k))
    : [];

  const nameKey = currentTrait ? currentTrait.name || `trait_${currentTrait.id}` : '';
  const descKey = currentTrait ? currentTrait.desc || `trait_${currentTrait.id}_desc` : '';

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left column: file selector + trait list */}
      <aside className="w-64 shrink-0 h-full bg-[#141821] border-r border-[#2a3142] flex flex-col">
        <div className="p-3 border-b border-[#2a3142] space-y-2">
          <div className="flex items-center justify-between">
            <span className="ck3-section-title">
              <Award className="w-3.5 h-3.5" /> 特质文件
            </span>
            <button
              type="button"
              onClick={() => setNewFileModal(true)}
              className="ck3-btn-ghost p-1 text-[#d4af37]"
              title="新建特质文件"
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
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={!selectedFile}
              onClick={() => {
                const next = createBlankTrait(`new_trait_${traits.length + 1}`);
                setTraits((prev) => [...prev, next]);
                setSelectedIdx(traits.length);
                markDirty(true);
              }}
              className="ck3-btn-gold text-[11px] py-1 flex-1"
            >
              <Plus className="w-3 h-3" /> 新建特质
            </button>
            <button
              type="button"
              disabled={!selectedFile}
              onClick={openVanillaClone}
              className="ck3-btn-secondary text-[11px] py-1 px-2"
              title="从原版特质克隆"
            >
              <Download className="w-3 h-3 text-[#d4af37]" /> 克隆
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-7 py-1 text-xs"
              placeholder="筛选特质..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {!selectedFile ? (
            <div className="p-4 text-center space-y-2">
              <div className="text-xs text-[#7c879c]">当前 Mod 暂无特质文件</div>
              <button
                type="button"
                onClick={() => setNewFileModal(true)}
                className="ck3-btn-gold text-xs"
              >
                创建第一个特质文件
              </button>
            </div>
          ) : (
            traits.map((t, idx) => {
              const zh = locZh[t.name || `trait_${t.id}`] || '';
              const q = search.trim().toLowerCase();
              if (q && !t.id.toLowerCase().includes(q) && !zh.toLowerCase().includes(q)) return null;
              const active = idx === selectedIdx;
              return (
                <button
                  key={`${t.id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full flex items-center gap-2 p-2 rounded-lg border text-left transition-all ${
                    active
                      ? 'bg-[#d4af37]/15 border-[#d4af37]/50'
                      : 'border-transparent hover:bg-[#1c2230]'
                  }`}
                >
                  <DdsThumb filePath={t.icon} modPath={activeMod.directoryPath} size={32} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-[#e8e2d5] truncate">
                      {zh || t.id}
                    </div>
                    <div className="text-[10px] font-mono text-[#7c879c] truncate">{t.id}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Middle column: visual form */}
      <section className="flex-1 min-w-0 h-full overflow-y-auto p-5 bg-[#0f1117]">
        {!currentTrait ? (
          <div className="h-full flex items-center justify-center text-xs text-[#7c879c]">
            请在左侧选择或新建一个特质
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5 pb-10">
            {/* Header & actions */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#2a3142]">
              <div className="flex items-center gap-3 min-w-0">
                <DdsThumb
                  filePath={currentTrait.icon}
                  modPath={activeMod.directoryPath}
                  size={52}
                  lazy={false}
                />
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#e8e2d5] truncate">
                    {locZh[nameKey] || currentTrait.id}
                  </div>
                  <div className="text-xs font-mono text-[#d4af37] truncate">{currentTrait.id}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const copy: TraitData = {
                      ...JSON.parse(JSON.stringify(currentTrait)),
                      id: `${currentTrait.id}_copy`,
                    };
                    setTraits((prev) => [...prev, copy]);
                    setSelectedIdx(traits.length);
                    markDirty(true);
                  }}
                  className="ck3-btn-secondary text-xs py-1"
                >
                  <Copy className="w-3.5 h-3.5" /> 复制
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTraits((prev) => prev.filter((_, i) => i !== selectedIdx));
                    setSelectedIdx((prev) => Math.max(0, prev - 1));
                    markDirty(true);
                  }}
                  className="ck3-btn-danger text-xs py-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> 删除
                </button>
              </div>
            </div>

            {/* Basic Identity */}
            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">基础信息</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="ck3-label">特质脚本 ID (Key)</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    value={currentTrait.id}
                    onChange={(e) => updateCurrent({ id: e.target.value })}
                  />
                </div>
                <div>
                  <label className="ck3-label">分类 (category)</label>
                  <select
                    className="ck3-select w-full text-xs"
                    value={currentTrait.category ?? 'personality'}
                    onChange={(e) => updateCurrent({ category: e.target.value })}
                  >
                    {TRAIT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="ck3-label">图标路径 (.dds)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs flex-1"
                    value={currentTrait.icon ?? ''}
                    onChange={(e) => updateCurrent({ icon: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen(true)}
                    className="ck3-btn-secondary text-xs shrink-0"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" /> 浏览图标
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="ck3-label">最小年龄</label>
                  <input
                    type="number"
                    className="ck3-input font-mono text-xs"
                    value={currentTrait.minimumAge ?? ''}
                    onChange={(e) =>
                      updateCurrent({
                        minimumAge: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="ck3-label">捏脸花费</label>
                  <input
                    type="number"
                    className="ck3-input font-mono text-xs"
                    value={currentTrait.rulerDesignerCost ?? ''}
                    onChange={(e) =>
                      updateCurrent({
                        rulerDesignerCost: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="ck3-label">出生概率</label>
                  <input
                    type="number"
                    step="0.01"
                    className="ck3-input font-mono text-xs"
                    value={currentTrait.birth ?? ''}
                    onChange={(e) =>
                      updateCurrent({
                        birth: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="ck3-label">遗传概率 (%)</label>
                  <input
                    type="number"
                    className="ck3-input font-mono text-xs"
                    value={currentTrait.inheritanceChance ?? ''}
                    onChange={(e) =>
                      updateCurrent({
                        inheritanceChance: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
            </div>

            {/* Inline Localization */}
            <div className="ck3-panel p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="ck3-section-title">内联本地化 (简体中文 / English)</h3>
                <span className="text-[10px] font-mono text-[#7c879c]">
                  Key: {nameKey} / {descKey}
                </span>
              </div>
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

            {/* Six Core Stats */}
            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">六维核心属性</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {CORE_SIX_STATS.map((s) => (
                  <div key={s.key} className="bg-[#11151e] border border-[#252c3d] rounded-md p-2">
                    <div className="text-[11px] font-medium text-[#e8e2d5]">{s.label}</div>
                    <div className="text-[10px] font-mono text-[#6d778a] mb-1">{s.key}</div>
                    <input
                      type="number"
                      step={s.step ?? 1}
                      className="ck3-input font-mono text-xs py-1 text-center"
                      value={currentTrait.stats[s.key] === undefined ? '' : String(currentTrait.stats[s.key])}
                      placeholder="0"
                      onChange={(e) => updateStat(s.key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Extra Trait Stats */}
            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">健康 / 生育 / 恐怖 / 威望虔诚 / 好感</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {TRAIT_EXTRA_STATS.map((s) => (
                  <div key={s.key}>
                    <label className="ck3-label flex items-center justify-between">
                      <span>{s.label}</span>
                      <span className="font-mono text-[10px] text-[#6d778a]">{s.key}</span>
                    </label>
                    <input
                      type="number"
                      step={s.step ?? 0.1}
                      className="ck3-input font-mono text-xs py-1"
                      placeholder="未设置"
                      value={currentTrait.stats[s.key] === undefined ? '' : String(currentTrait.stats[s.key])}
                      onChange={(e) => updateStat(s.key, e.target.value)}
                    />
                  </div>
                ))}
              </div>

              {/* Custom stat rows */}
              {customStatEntries.length > 0 && (
                <div className="pt-2 border-t border-[#252c3d] space-y-1.5">
                  <div className="text-[11px] text-[#9aa3b2]">自定义属性键值对：</div>
                  {customStatEntries.map(([k, v]) => (
                    <div key={k} className="flex items-center gap-2">
                      <span className="text-xs font-mono text-[#e8c962] w-56 truncate">{k}</span>
                      <input
                        type="text"
                        className="ck3-input font-mono text-xs py-1 flex-1"
                        value={String(v)}
                        onChange={(e) => updateStat(k, e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => updateStat(k, '')}
                        className="ck3-btn-ghost p-1 hover:text-rose-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2 pt-2 border-t border-[#252c3d]">
                <input
                  type="text"
                  className="ck3-input font-mono text-xs flex-1"
                  placeholder="添加自定义修正键 (如 knight_limit)"
                  value={newStatKey}
                  onChange={(e) => setNewStatKey(e.target.value)}
                />
                <input
                  type="text"
                  className="ck3-input font-mono text-xs w-28"
                  placeholder="数值"
                  value={newStatVal}
                  onChange={(e) => setNewStatVal(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newStatKey.trim()) return;
                    updateStat(newStatKey.trim(), newStatVal.trim() || '1');
                    setNewStatKey('');
                    setNewStatVal('');
                  }}
                  className="ck3-btn-secondary text-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> 添加
                </button>
              </div>
            </div>

            {/* Boolean Flags, Opposites, Custom Flags */}
            <div className="ck3-panel p-4 space-y-4">
              <h3 className="ck3-section-title">特性开关与互斥</h3>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    ['good', '正面特质 (good)'],
                    ['genetic', '可遗传 (genetic)'],
                    ['physical', '身体特征 (physical)'],
                    ['immortal', '永生 (immortal)'],
                    ['incapacitating', '失能 (incapacitating)'],
                    ['shownInRulerDesigner', '捏脸可见'],
                    ['shownInEncyclopedia', '百科可见'],
                  ] as Array<[keyof TraitData, string]>
                ).map(([prop, label]) => (
                  <label
                    key={prop}
                    className="inline-flex items-center gap-1.5 text-xs bg-[#11151e] border border-[#2a3142] rounded-md px-2.5 py-1.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={!!currentTrait[prop]}
                      onChange={(e) => updateCurrent({ [prop]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>

              {/* Opposites */}
              <div>
                <label className="ck3-label">互斥特质 (opposites)</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {currentTrait.opposites.map((opp) => (
                    <span key={opp} className="ck3-badge-crimson font-mono">
                      {opp}
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrent({
                            opposites: currentTrait.opposites.filter((x) => x !== opp),
                          })
                        }
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs flex-1"
                    placeholder="输入互斥特质 ID (如 craven)，回车添加"
                    value={newOpp}
                    onChange={(e) => setNewOpp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newOpp.trim()) {
                        e.preventDefault();
                        if (!currentTrait.opposites.includes(newOpp.trim())) {
                          updateCurrent({ opposites: [...currentTrait.opposites, newOpp.trim()] });
                        }
                        setNewOpp('');
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newOpp.trim() && !currentTrait.opposites.includes(newOpp.trim())) {
                        updateCurrent({ opposites: [...currentTrait.opposites, newOpp.trim()] });
                        setNewOpp('');
                      }
                    }}
                    className="ck3-btn-secondary text-xs"
                  >
                    添加
                  </button>
                </div>
              </div>

              {/* Flags */}
              <div>
                <label className="ck3-label">标记 (flag)</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(currentTrait.flags ?? []).map((fl) => (
                    <span key={fl} className="ck3-badge-gold font-mono">
                      {fl}
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrent({
                            flags: (currentTrait.flags ?? []).filter((x) => x !== fl),
                          })
                        }
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs flex-1"
                    placeholder="输入 flag (如 can_not_marry)"
                    value={newFlag}
                    onChange={(e) => setNewFlag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newFlag.trim()) {
                        e.preventDefault();
                        const existing = currentTrait.flags ?? [];
                        if (!existing.includes(newFlag.trim())) {
                          updateCurrent({ flags: [...existing, newFlag.trim()] });
                        }
                        setNewFlag('');
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const existing = currentTrait.flags ?? [];
                      if (newFlag.trim() && !existing.includes(newFlag.trim())) {
                        updateCurrent({ flags: [...existing, newFlag.trim()] });
                        setNewFlag('');
                      }
                    }}
                    className="ck3-btn-secondary text-xs"
                  >
                    添加
                  </button>
                </div>
              </div>
            </div>

            {/* Raw Extra collapsible */}
            <div className="ck3-panel overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#b4bccb] hover:bg-[#1c2230]"
              >
                <span>高级保留块 (rawExtra / 未解析字段)</span>
                {showAdvanced ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
              {showAdvanced && (
                <div className="p-4 border-t border-[#2a3142]">
                  <textarea
                    rows={5}
                    className="ck3-textarea"
                    placeholder="# 原样保留的 Clausewitz 脚本块..."
                    value={currentTrait.rawExtra ?? ''}
                    onChange={(e) => updateCurrent({ rawExtra: e.target.value })}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Right column: live preview */}
      <div className="w-80 xl:w-96 shrink-0 h-full">
        <ScriptPreviewPanel
          title="实时特质脚本预览"
          script={currentTrait ? previewTraitScript(currentTrait) : ''}
          issues={issues}
          onCopy={() => toast.info('已复制特质脚本到剪贴板')}
        />
      </div>

      {/* DDS Icon Picker */}
      <DdsIconPicker
        open={iconPickerOpen}
        onClose={() => setIconPickerOpen(false)}
        onSelect={(path) => updateCurrent({ icon: path })}
        modPath={activeMod.directoryPath}
        initialPreset="traits"
        currentValue={currentTrait?.icon}
        title="选择特质图标 (.dds)"
      />

      {/* Vanilla Clone Picker Modal */}
      {cloneModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-2xl h-[70vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a3142] bg-[#13161e]">
              <span className="text-sm font-semibold text-[#e8e2d5]">从原版特质克隆模板</span>
              <button
                type="button"
                onClick={() => setCloneModalOpen(false)}
                className="ck3-btn-ghost p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[#2a3142]">
              <input
                type="text"
                className="ck3-input text-xs font-mono"
                placeholder="搜索原版特质 ID (如 brave, genius, ambitious)..."
                value={cloneSearch}
                onChange={(e) => setCloneSearch(e.target.value)}
                autoFocus
              />
            </div>
            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredVanilla.length === 0 ? (
                <div className="col-span-full text-center text-xs text-[#7c879c] py-8">
                  未找到匹配的原版特质 ID
                </div>
              ) : (
                filteredVanilla.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleCloneVanilla(id)}
                    className="flex items-center gap-2 p-2 rounded-lg border border-[#2a3142] bg-[#141821] hover:border-[#d4af37]/60 text-left"
                  >
                    <DdsThumb
                      filePath={`gfx/interface/icons/traits/${id}.dds`}
                      size={28}
                    />
                    <span className="text-xs font-mono text-[#e8e2d5] truncate">{id}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* New File Modal */}
      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">新建特质文件</h3>
            <div>
              <label className="ck3-label">文件名 (位于 common/traits/)</label>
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
