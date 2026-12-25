import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus,
  Image as ImageIcon,
  Plus,
  ScrollText,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  DecisionData,
  EntityFileListItem,
  ModSummary,
  ValidationIssue,
} from '@shared/types';
import { DdsIconPicker, DdsThumb } from '../components/DdsIconPicker';
import { ScriptPreviewPanel } from '../components/ScriptPreviewPanel';
import { SnippetButton } from '../components/SnippetButton';
import { useToast } from '../components/ToastContext';
import {
  AI_WILL_DO_SNIPPETS,
  DECISION_CONDITION_SNIPPETS,
  EFFECT_SNIPPETS,
  normalizeError,
  previewDecisionScript,
} from '../utils/ck3Constants';
import { extractFileSlug, loadLocMap, upsertLocEntries } from '../utils/locSync';

interface DecisionEditorProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

function createBlankDecision(id: string): DecisionData {
  return {
    id,
    picture: 'gfx/interface/illustrations/decisions/decision_misc.dds',
    sortOrder: 80,
    major: false,
    aiCheckInterval: 0,
    cooldown: { years: 5 },
    cost: { gold: 100 },
    isShown: 'is_ruler = yes\nis_adult = yes',
    isValid: 'is_imprisoned = no',
    effect: 'add_prestige = 200',
    aiWillDo: 'base = 0',
  };
}

export const DecisionEditor: React.FC<DecisionEditorProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [files, setFiles] = useState<EntityFileListItem[]>([]);
  const [selectedFile, setSelectedFile] = useState('');
  const [decisions, setDecisions] = useState<DecisionData[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [locZh, setLocZh] = useState<Record<string, string>>({});
  const [locEn, setLocEn] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newFileModal, setNewFileModal] = useState(false);
  const [newFileName, setNewFileName] = useState('01_custom_decisions.txt');

  const markDirty = useCallback((v: boolean) => onDirtyChange(v), [onDirtyChange]);

  const loadFile = useCallback(
    async (modPath: string, relativePath: string) => {
      try {
        const res = await window.ck3Api.readDecisions(modPath, relativePath);
        setSelectedFile(relativePath);
        setDecisions(res.entries);
        setSelectedIdx(0);
        setIssues(res.issues ?? []);
        markDirty(false);
      } catch (err) {
        toast.error('读取决议文件失败', normalizeError(err));
      }
    },
    [markDirty, toast]
  );

  const loadAll = useCallback(async () => {
    if (!activeMod) return;
    try {
      const [list, zh, en] = await Promise.all([
        window.ck3Api.listEntityFiles(activeMod.directoryPath, 'decisions'),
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
        setDecisions([]);
        markDirty(false);
      }
    } catch (err) {
      toast.error('加载决议列表失败', normalizeError(err));
    }
  }, [activeMod, loadFile, markDirty, selectedFile, toast]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  const current = decisions[selectedIdx] ?? null;

  const fullPreview = useMemo(
    () => decisions.map((d) => previewDecisionScript(d)).join('\n\n'),
    [decisions]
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
      const res = await window.ck3Api.saveDecisions({
        modPath: activeMod.directoryPath,
        relativePath: selectedFile,
        entries: decisions,
        backup: true,
      });
      setIssues(res.issues ?? []);

      const slug = extractFileSlug(selectedFile);
      const zhUpdates: Record<string, string> = {};
      const enUpdates: Record<string, string> = {};
      for (const d of decisions) {
        const keys = [
          d.title || d.id,
          d.desc || `${d.id}_desc`,
          d.selectionTooltip || `${d.id}_tooltip`,
          d.confirmText || `${d.id}_confirm`,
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
      toast.success(`已保存 ${res.entryCount} 条决议`, selectedFile);
    } catch (err) {
      toast.error('保存决议失败', normalizeError(err));
    }
  }, [activeMod, selectedFile, decisions, locZh, locEn, markDirty, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(activeMod && selectedFile ? handleSave : null);
    return () => onRegisterSave(null);
  }, [activeMod, selectedFile, handleSave, onRegisterSave]);

  const updateCurrent = (patch: Partial<DecisionData>) => {
    setDecisions((prev) => prev.map((d, i) => (i === selectedIdx ? { ...d, ...patch } : d)));
    markDirty(true);
  };

  const appendBlock = (
    field: 'isShown' | 'isValid' | 'isValidShowingFailuresOnly' | 'effect' | 'aiWillDo' | 'aiPotential',
    snippet: string
  ) => {
    if (!current) return;
    const prev = (current[field] ?? '').trim();
    updateCurrent({ [field]: prev ? `${prev}\n${snippet}` : snippet });
  };

  const handleCreateFile = async () => {
    if (!activeMod || !newFileName.trim()) return;
    const clean = newFileName.trim().endsWith('.txt')
      ? newFileName.trim()
      : `${newFileName.trim()}.txt`;
    const rel = `common/decisions/${clean}`;
    try {
      await window.ck3Api.saveDecisions({
        modPath: activeMod.directoryPath,
        relativePath: rel,
        entries: [createBlankDecision('my_custom_decision')],
      });
      setNewFileModal(false);
      await loadAll();
      await loadFile(activeMod.directoryPath, rel);
      onModChanged();
      toast.success('已创建决议文件', rel);
    } catch (err) {
      toast.error('创建决议文件失败', normalizeError(err));
    }
  };

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  const titleKey = current ? current.title || current.id : '';
  const descKey = current ? current.desc || `${current.id}_desc` : '';
  const tooltipKey = current ? current.selectionTooltip || `${current.id}_tooltip` : '';
  const confirmKey = current ? current.confirmText || `${current.id}_confirm` : '';

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left list */}
      <aside className="w-64 shrink-0 h-full bg-[#141821] border-r border-[#2a3142] flex flex-col">
        <div className="p-3 border-b border-[#2a3142] space-y-2">
          <div className="flex items-center justify-between">
            <span className="ck3-section-title">
              <ScrollText className="w-3.5 h-3.5" /> 决议文件
            </span>
            <button
              type="button"
              onClick={() => setNewFileModal(true)}
              className="ck3-btn-ghost p-1 text-[#d4af37]"
              title="新建决议文件"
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
              const next = createBlankDecision(`new_decision_${decisions.length + 1}`);
              setDecisions((prev) => [...prev, next]);
              setSelectedIdx(decisions.length);
              markDirty(true);
            }}
            className="ck3-btn-gold text-[11px] py-1 w-full"
          >
            <Plus className="w-3 h-3" /> 新建决议
          </button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-7 py-1 text-xs"
              placeholder="筛选决议..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {!selectedFile ? (
            <div className="p-4 text-center space-y-2">
              <div className="text-xs text-[#7c879c]">暂无决议文件</div>
              <button
                type="button"
                onClick={() => setNewFileModal(true)}
                className="ck3-btn-gold text-xs"
              >
                创建第一个决议文件
              </button>
            </div>
          ) : (
            decisions.map((d, idx) => {
              const zh = locZh[d.title || d.id] || '';
              const q = search.trim().toLowerCase();
              if (q && !d.id.toLowerCase().includes(q) && !zh.toLowerCase().includes(q)) return null;
              const active = idx === selectedIdx;
              return (
                <button
                  key={`${d.id}-${idx}`}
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
                      {zh || d.id}
                    </span>
                    {d.major && <span className="ck3-badge-gold text-[9px] px-1">重大</span>}
                  </div>
                  <div className="text-[10px] font-mono text-[#7c879c] truncate">{d.id}</div>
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
            请在左侧选择或新建一条决议
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5 pb-10">
            {/* Illustration banner header */}
            <div className="ck3-panel overflow-hidden">
              <div className="relative h-28 bg-[#0e1118] flex items-center justify-between px-4 overflow-hidden">
                {current.picture && (
                  <div className="absolute inset-0 opacity-45">
                    <DdsThumb
                      filePath={current.picture}
                      modPath={activeMod.directoryPath}
                      size={256}
                      lazy={false}
                      className="w-full h-full border-0"
                    />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-r from-[#0f1117]/95 via-[#0f1117]/70 to-transparent" />
                <div className="relative z-10 min-w-0">
                  <div className="text-base font-bold text-[#e8e2d5] truncate">
                    {locZh[titleKey] || current.id}
                  </div>
                  <div className="text-xs font-mono text-[#d4af37] truncate">{current.id}</div>
                </div>
                <div className="relative z-10 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen(true)}
                    className="ck3-btn-secondary text-xs py-1"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#d4af37]" /> 更换插图
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const copy: DecisionData = {
                        ...JSON.parse(JSON.stringify(current)),
                        id: `${current.id}_copy`,
                      };
                      setDecisions((prev) => [...prev, copy]);
                      setSelectedIdx(decisions.length);
                      markDirty(true);
                    }}
                    className="ck3-btn-secondary text-xs py-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDecisions((prev) => prev.filter((_, i) => i !== selectedIdx));
                      setSelectedIdx((prev) => Math.max(0, prev - 1));
                      markDirty(true);
                    }}
                    className="ck3-btn-danger text-xs py-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Basic Settings */}
            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">基础属性与冷却</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="ck3-label">决议脚本 ID</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    value={current.id}
                    onChange={(e) => updateCurrent({ id: e.target.value })}
                  />
                </div>
                <div>
                  <label className="ck3-label">插图路径 (.dds)</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    value={current.picture ?? ''}
                    onChange={(e) => updateCurrent({ picture: e.target.value })}
                  />
                </div>
                <div>
                  <label className="ck3-label">排序权重 (sort_order)</label>
                  <input
                    type="number"
                    className="ck3-input font-mono text-xs"
                    value={current.sortOrder ?? ''}
                    onChange={(e) =>
                      updateCurrent({
                        sortOrder: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="ck3-label">分组 (decision_group_type)</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    placeholder="如 major / realm / faith"
                    value={current.decisionGroupType ?? ''}
                    onChange={(e) => updateCurrent({ decisionGroupType: e.target.value })}
                  />
                </div>
                <div>
                  <label className="ck3-label">AI 检查间隔 (月, 0=不检查)</label>
                  <input
                    type="number"
                    className="ck3-input font-mono text-xs"
                    value={current.aiCheckInterval ?? ''}
                    onChange={(e) =>
                      updateCurrent({
                        aiCheckInterval: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs bg-[#11151e] border border-[#2a3142] rounded-md px-3 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={!!current.major}
                      onChange={(e) => updateCurrent({ major: e.target.checked })}
                    />
                    重大决议 (major = yes)
                  </label>
                </div>
              </div>

              {/* Cooldown */}
              <div className="pt-2 border-t border-[#252c3d]">
                <label className="ck3-label">冷却时间 (cooldown)</label>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <input
                      type="number"
                      className="ck3-input font-mono text-xs"
                      placeholder="年 (years)"
                      value={current.cooldown?.years ?? ''}
                      onChange={(e) =>
                        updateCurrent({
                          cooldown: {
                            ...current.cooldown,
                            years: e.target.value === '' ? undefined : Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      className="ck3-input font-mono text-xs"
                      placeholder="月 (months)"
                      value={current.cooldown?.months ?? ''}
                      onChange={(e) =>
                        updateCurrent({
                          cooldown: {
                            ...current.cooldown,
                            months: e.target.value === '' ? undefined : Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      className="ck3-input font-mono text-xs"
                      placeholder="天 (days)"
                      value={current.cooldown?.days ?? ''}
                      onChange={(e) =>
                        updateCurrent({
                          cooldown: {
                            ...current.cooldown,
                            days: e.target.value === '' ? undefined : Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Cost */}
              <div className="pt-2 border-t border-[#252c3d]">
                <label className="ck3-label">资源花费 (cost)</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['gold', '金币 (gold)'],
                      ['prestige', '威望 (prestige)'],
                      ['piety', '虔诚 (piety)'],
                      ['renown', '宗族名望 (renown)'],
                      ['influence', '影响力 (influence)'],
                      ['herd', '畜群 (herd)'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <div className="text-[10px] text-[#7c879c] mb-0.5">{label}</div>
                      <input
                        type="text"
                        className="ck3-input font-mono text-xs py-1"
                        placeholder="0"
                        value={current.cost?.[key] === undefined ? '' : String(current.cost[key])}
                        onChange={(e) =>
                          updateCurrent({
                            cost: {
                              ...current.cost,
                              [key]: e.target.value === '' ? undefined : e.target.value,
                            },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Inline Localization */}
            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">内联本地化 (简体中文 / English)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="ck3-label">决议标题 (中文)</label>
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
                  <label className="ck3-label">描述 (中文)</label>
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
                  <label className="ck3-label">Description (English)</label>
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
                <div>
                  <label className="ck3-label">悬浮提示 (selection_tooltip 中文)</label>
                  <input
                    type="text"
                    className="ck3-input text-xs"
                    value={locZh[tooltipKey] ?? ''}
                    onChange={(e) => {
                      setLocZh((p) => ({ ...p, [tooltipKey]: e.target.value }));
                      markDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="ck3-label">确认按钮文字 (confirm_text 中文)</label>
                  <input
                    type="text"
                    className="ck3-input text-xs"
                    value={locZh[confirmKey] ?? ''}
                    onChange={(e) => {
                      setLocZh((p) => ({ ...p, [confirmKey]: e.target.value }));
                      markDirty(true);
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Snippet-assisted script blocks */}
            <div className="ck3-panel p-4 space-y-4">
              <h3 className="ck3-section-title">条件与效果脚本块</h3>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="ck3-label mb-0">
                    可见条件 <span className="font-mono text-[#7c879c]">is_shown</span>
                  </label>
                  <SnippetButton
                    snippets={DECISION_CONDITION_SNIPPETS}
                    onInsert={(code) => appendBlock('isShown', code)}
                  />
                </div>
                <textarea
                  rows={4}
                  className="ck3-textarea"
                  value={current.isShown ?? ''}
                  onChange={(e) => updateCurrent({ isShown: e.target.value })}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="ck3-label mb-0">
                    执行条件 <span className="font-mono text-[#7c879c]">is_valid</span>
                  </label>
                  <SnippetButton
                    snippets={DECISION_CONDITION_SNIPPETS}
                    onInsert={(code) => appendBlock('isValid', code)}
                  />
                </div>
                <textarea
                  rows={4}
                  className="ck3-textarea"
                  value={current.isValid ?? ''}
                  onChange={(e) => updateCurrent({ isValid: e.target.value })}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="ck3-label mb-0">
                    执行效果 <span className="font-mono text-[#7c879c]">effect</span>
                  </label>
                  <SnippetButton
                    snippets={EFFECT_SNIPPETS}
                    onInsert={(code) => appendBlock('effect', code)}
                  />
                </div>
                <textarea
                  rows={6}
                  className="ck3-textarea"
                  value={current.effect ?? ''}
                  onChange={(e) => updateCurrent({ effect: e.target.value })}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="ck3-label mb-0">
                    AI 倾向权重 <span className="font-mono text-[#7c879c]">ai_will_do</span>
                  </label>
                  <SnippetButton
                    snippets={AI_WILL_DO_SNIPPETS}
                    onInsert={(code) => appendBlock('aiWillDo', code)}
                  />
                </div>
                <textarea
                  rows={3}
                  className="ck3-textarea"
                  value={current.aiWillDo ?? ''}
                  onChange={(e) => updateCurrent({ aiWillDo: e.target.value })}
                />
              </div>
            </div>

            {/* Advanced raw extra */}
            <div className="ck3-panel overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium text-[#b4bccb] hover:bg-[#1c2230]"
              >
                <span>高级保留块 (rawExtra / widget / ai_potential)</span>
                {showAdvanced ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
              {showAdvanced && (
                <div className="p-4 border-t border-[#2a3142] space-y-3">
                  <div>
                    <label className="ck3-label">ai_potential</label>
                    <textarea
                      rows={3}
                      className="ck3-textarea"
                      value={current.aiPotential ?? ''}
                      onChange={(e) => updateCurrent({ aiPotential: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="ck3-label">rawExtra</label>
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

      {/* Right preview */}
      <div className="w-80 xl:w-96 shrink-0 h-full">
        <ScriptPreviewPanel
          title="实时决议脚本预览"
          script={current ? previewDecisionScript(current) : ''}
          issues={issues}
          onCopy={() => toast.info('已复制决议脚本')}
        />
      </div>

      <DdsIconPicker
        open={iconPickerOpen}
        onClose={() => setIconPickerOpen(false)}
        onSelect={(path) => updateCurrent({ picture: path })}
        modPath={activeMod.directoryPath}
        initialPreset="decisions"
        currentValue={current?.picture}
        title="选择决议插图 (.dds)"
      />

      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">新建决议文件</h3>
            <div>
              <label className="ck3-label">文件名 (位于 common/decisions/)</label>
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
