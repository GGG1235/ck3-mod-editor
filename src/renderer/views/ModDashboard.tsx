import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FolderOpen,
  Languages,
  Layers,
  Link2,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  ShieldCheck,
  ExternalLink,
  FileCog,
  X,
} from 'lucide-react';
import type { Ck3InstallInfo, ModDescriptor, ModSummary } from '@shared/types';
import { ConfirmModal } from '../components/ConfirmModal';
import { TOTAL_CONVERSION_REPLACE_PATHS } from '../components/NewModModal';
import { CK3_MOD_TAGS, formatDateTime, normalizeError } from '../utils/ck3Constants';
import { useToast } from '../components/ToastContext';

interface ModDashboardProps {
  mods: ModSummary[];
  activeMod: ModSummary | null;
  ck3Info: Ck3InstallInfo | null;
  modsDirectory: string;
  loading: boolean;
  onSelectMod: (modId: string) => void;
  onOpenEditor: (
    tab:
      | 'traits'
      | 'decisions'
      | 'events'
      | 'modifiers'
      | 'localization'
      | 'code'
      | 'landed_titles'
      | 'bookmarks_history'
      | 'map_editor'
      | 'model_studio'
      | 'conflicts'
  ) => void;
  onOpenNewMod: () => void;
  onRefresh: () => void;
  onOpenFolder: (targetPath: string) => void;
  onDeleteMod: (mod: ModSummary, deleteDescriptor: boolean) => Promise<void>;
  onUpdateDescriptor: (mod: ModSummary, descriptor: ModDescriptor) => Promise<void>;
}

export const ModDashboard: React.FC<ModDashboardProps> = ({
  mods,
  activeMod,
  ck3Info,
  modsDirectory,
  loading,
  onSelectMod,
  onOpenEditor,
  onOpenNewMod,
  onRefresh,
  onOpenFolder,
  onDeleteMod,
  onUpdateDescriptor,
}) => {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ModSummary | null>(null);
  const [deleteDescriptor, setDeleteDescriptor] = useState(true);

  // Descriptor editor modal state
  const [editTarget, setEditTarget] = useState<ModSummary | null>(null);
  const [draft, setDraft] = useState<ModDescriptor | null>(null);
  const [customReplacePath, setCustomReplacePath] = useState('');
  const [newDep, setNewDep] = useState('');
  const [savingDesc, setSavingDesc] = useState(false);

  const openDescriptorEditor = (mod: ModSummary) => {
    setEditTarget(mod);
    setDraft({
      ...mod.descriptor,
      tags: [...(mod.descriptor.tags ?? [])],
      replacePaths: [...(mod.descriptor.replacePaths ?? [])],
      dependencies: [...(mod.descriptor.dependencies ?? [])],
    });
    setCustomReplacePath('');
    setNewDep('');
  };

  const handleSaveDescriptor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !draft) return;
    setSavingDesc(true);
    try {
      await onUpdateDescriptor(editTarget, draft);
      setEditTarget(null);
      setDraft(null);
    } catch (err) {
      toast.error('保存描述符失败', normalizeError(err));
    } finally {
      setSavingDesc(false);
    }
  };

  const filteredMods = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mods;
    return mods.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.descriptor.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [mods, search]);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {/* Hero Banner */}
      <div className="ck3-panel p-5 ck3-ambient-header flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-[#e8e2d5] tracking-wide">
            欢迎使用 Crusader Kings III 可视化 Mod 编辑器 <span className="text-xs font-mono text-[#d4af37]">v0.2</span>
          </h1>
          <p className="text-xs text-[#9aa3b2] max-w-2xl leading-relaxed">
            支持特质、决议、事件流向图、修正、中英双语本地化，以及总转换级头衔树、剧本历史、交互式地图、3D 模型/.asset/DNA 与跨 Mod 冲突检测。
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {ck3Info?.valid ? (
              <span className="ck3-badge-emerald">
                <CheckCircle2 className="w-3 h-3" />
                已检测到 CK3 {ck3Info.version || '未知版本'}
              </span>
            ) : (
              <span className="ck3-badge-crimson">
                <AlertTriangle className="w-3 h-3" />
                未检测到有效 CK3 安装路径，请前往设置
              </span>
            )}
            <span className="ck3-badge-slate font-mono">
              <ShieldCheck className="w-3 h-3 text-[#d4af37]" />
              {mods.length} 个本地 Mod
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenFolder(modsDirectory)}
            className="ck3-btn-secondary text-xs"
            title={modsDirectory}
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#d4af37]" />
            打开 Mod 根目录
          </button>
          <button type="button" onClick={onRefresh} className="ck3-btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
          <button type="button" onClick={onOpenNewMod} className="ck3-btn-gold text-xs">
            <Plus className="w-3.5 h-3.5" />
            新建 Mod
          </button>
        </div>
      </div>

      {/* Quick jump cards for active mod */}
      {activeMod && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="ck3-section-title">
              当前工作区：{activeMod.name}
              <span className="font-mono text-[11px] text-[#8a94a6] font-normal normal-case">
                ({activeMod.id})
              </span>
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-[#7c879c]">
                兼容版本: {activeMod.descriptor.supportedVersion || '-'}
              </span>
              <button
                type="button"
                onClick={() => openDescriptorEditor(activeMod)}
                className="ck3-btn-secondary text-[11px] py-1"
              >
                <FileCog className="w-3 h-3 text-[#d4af37]" />
                编辑 descriptor.mod
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              {
                tab: 'traits' as const,
                label: '特质',
                count: activeMod.entityCounts.traits,
                icon: Award,
                color: 'text-[#d4af37]',
              },
              {
                tab: 'decisions' as const,
                label: '决议',
                count: activeMod.entityCounts.decisions,
                icon: ScrollText,
                color: 'text-sky-400',
              },
              {
                tab: 'events' as const,
                label: '事件',
                count: activeMod.entityCounts.events,
                icon: Sparkles,
                color: 'text-purple-400',
              },
              {
                tab: 'modifiers' as const,
                label: '修正',
                count: activeMod.entityCounts.modifiers,
                icon: SlidersHorizontal,
                color: 'text-emerald-400',
              },
              {
                tab: 'localization' as const,
                label: '本地化文件',
                count: activeMod.entityCounts.localizationFiles,
                icon: Languages,
                color: 'text-amber-400',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => onOpenEditor(item.tab)}
                  className="ck3-card p-3.5 text-left hover:border-[#d4af37]/50 hover:bg-[#1e2433] group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon className={`w-4 h-4 ${item.color}`} />
                    <ExternalLink className="w-3 h-3 text-[#5e687a] group-hover:text-[#d4af37]" />
                  </div>
                  <div className="text-xl font-bold font-mono text-[#e8e2d5]">{item.count}</div>
                  <div className="text-xs text-[#9aa3b2] mt-0.5">{item.label}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mod List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="ck3-section-title">本地 Mod 列表</h2>
          <div className="relative w-72">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-8 py-1.5 text-xs"
              placeholder="搜索 Mod 名称、ID 或标签..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="text-[11px] font-mono text-[#6d778a] truncate" title={modsDirectory}>
          扫描目录：{modsDirectory}
        </div>

        {filteredMods.length === 0 ? (
          <div className="ck3-panel border-dashed p-10 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-[#d4af37]/60 mx-auto" />
            <div className="text-sm font-medium text-[#e8e2d5]">
              {mods.length === 0 ? '该目录下还没有任何 Mod' : '没有匹配的 Mod'}
            </div>
            <p className="text-xs text-[#8a94a6]">
              点击「新建 Mod」快速创建一个带有标准目录结构与 UTF-8 BOM 本地化的 CK3 Mod。
            </p>
            <button type="button" onClick={onOpenNewMod} className="ck3-btn-gold text-xs">
              <Plus className="w-3.5 h-3.5" />
              立即新建 Mod
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredMods.map((mod) => {
              const isActive = activeMod?.id === mod.id;
              const rpCount = mod.descriptor.replacePaths?.length ?? 0;
              const depCount = mod.descriptor.dependencies?.length ?? 0;
              return (
                <div
                  key={mod.id}
                  className={`ck3-card p-4 flex flex-col gap-3 transition-all ${
                    isActive
                      ? 'border-[#d4af37] ring-1 ring-[#d4af37]/30 bg-[#1c212e]'
                      : 'hover:border-[#3e4861]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#e8e2d5] truncate" title={mod.name}>
                          {mod.name}
                        </h3>
                        {isActive && <span className="ck3-badge-gold shrink-0">当前</span>}
                      </div>
                      <div className="text-[11px] font-mono text-[#7c879c] truncate mt-0.5">
                        {mod.id}
                      </div>
                    </div>
                    <span className="ck3-badge-slate font-mono shrink-0">
                      v{mod.descriptor.version || '1.0'}
                    </span>
                  </div>

                  {mod.hasWarning && (
                    <div className="flex items-start gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="break-words">{mod.warningMessage || '描述符存在警告'}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    <span className="ck3-badge-emerald font-mono">
                      CK3 {mod.descriptor.supportedVersion || '?'}
                    </span>
                    {rpCount > 0 && (
                      <span className="ck3-badge-gold font-mono" title={mod.descriptor.replacePaths?.join('\n')}>
                        replace_path ×{rpCount}
                      </span>
                    )}
                    {depCount > 0 && (
                      <span className="ck3-badge-slate font-mono" title={mod.descriptor.dependencies?.join('\n')}>
                        依赖 ×{depCount}
                      </span>
                    )}
                    {mod.descriptor.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="ck3-badge-slate">
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 text-center bg-[#11151e] border border-[#252c3d] rounded-md p-2">
                    <div>
                      <div className="text-xs font-mono font-bold text-[#e8e2d5]">
                        {mod.entityCounts.traits}
                      </div>
                      <div className="text-[10px] text-[#7c879c]">特质</div>
                    </div>
                    <div>
                      <div className="text-xs font-mono font-bold text-[#e8e2d5]">
                        {mod.entityCounts.decisions}
                      </div>
                      <div className="text-[10px] text-[#7c879c]">决议</div>
                    </div>
                    <div>
                      <div className="text-xs font-mono font-bold text-[#e8e2d5]">
                        {mod.entityCounts.events}
                      </div>
                      <div className="text-[10px] text-[#7c879c]">事件</div>
                    </div>
                    <div>
                      <div className="text-xs font-mono font-bold text-[#e8e2d5]">
                        {mod.entityCounts.modifiers}
                      </div>
                      <div className="text-[10px] text-[#7c879c]">修正</div>
                    </div>
                    <div>
                      <div className="text-xs font-mono font-bold text-[#e8e2d5]">
                        {mod.entityCounts.localizationFiles}
                      </div>
                      <div className="text-[10px] text-[#7c879c]">本地化</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 mt-auto text-[11px] text-[#6d778a]">
                    <span>
                      {mod.fileCount} 文件 · {formatDateTime(mod.lastModified)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-[#252c3d]">
                    <button
                      type="button"
                      onClick={() => onSelectMod(mod.id)}
                      className={
                        isActive ? 'ck3-btn-secondary text-xs flex-1' : 'ck3-btn-gold text-xs flex-1'
                      }
                    >
                      {isActive ? '继续编辑' : '设为当前 Mod'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openDescriptorEditor(mod)}
                      className="ck3-btn-secondary p-1.5"
                      title="编辑 descriptor.mod (replace_path / 依赖)"
                    >
                      <FileCog className="w-3.5 h-3.5 text-[#d4af37]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenFolder(mod.directoryPath)}
                      className="ck3-btn-secondary p-1.5"
                      title="打开目录"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteDescriptor(true);
                        setDeleteTarget(mod);
                      }}
                      className="ck3-btn-ghost p-1.5 hover:text-rose-400 hover:bg-rose-500/10"
                      title="删除 Mod"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Descriptor Modal */}
      {editTarget && draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveDescriptor}
            className="ck3-panel w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a3142] bg-[#13161e]">
              <div className="flex items-center gap-2">
                <FileCog className="w-4 h-4 text-[#d4af37]" />
                <h2 className="text-sm font-bold text-[#e8e2d5]">
                  编辑描述符 — <span className="font-mono text-[#d4af37]">{editTarget.id}</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setDraft(null);
                }}
                className="ck3-btn-ghost p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="ck3-label">显示名称</label>
                  <input
                    type="text"
                    className="ck3-input text-xs"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="ck3-label">版本号</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    value={draft.version}
                    onChange={(e) => setDraft({ ...draft, version: e.target.value })}
                  />
                </div>
                <div>
                  <label className="ck3-label">支持 CK3 版本</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    value={draft.supportedVersion}
                    onChange={(e) => setDraft({ ...draft, supportedVersion: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="ck3-label">标签 (Tags)</label>
                <div className="flex flex-wrap gap-1.5">
                  {CK3_MOD_TAGS.map((t) => {
                    const selected = draft.tags.includes(t.value);
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            tags: selected
                              ? draft.tags.filter((x) => x !== t.value)
                              : [...draft.tags, t.value],
                          })
                        }
                        className={`px-2 py-0.5 rounded text-[11px] border ${
                          selected
                            ? 'bg-[#d4af37]/20 text-[#e8c962] border-[#d4af37]/50'
                            : 'bg-[#10131a] text-[#9aa3b2] border-[#2a3142]'
                        }`}
                      >
                        {t.value}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-[#2a3142] bg-[#12161f] p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-[#d4af37] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" /> replace_path 路径替换
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {TOTAL_CONVERSION_REPLACE_PATHS.map((rp) => {
                    const checked = (draft.replacePaths ?? []).includes(rp.path);
                    return (
                      <label
                        key={rp.path}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded border text-[11px] cursor-pointer ${
                          checked
                            ? 'bg-[#d4af37]/15 border-[#d4af37]/50 text-[#f0dca0]'
                            : 'bg-[#0f1219] border-[#2a3142] text-[#a8b0bf]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="accent-[#d4af37]"
                          checked={checked}
                          onChange={() => {
                            const cur = draft.replacePaths ?? [];
                            setDraft({
                              ...draft,
                              replacePaths: checked
                                ? cur.filter((x) => x !== rp.path)
                                : [...cur, rp.path],
                            });
                          }}
                        />
                        <span className="truncate">{rp.label}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs py-1 flex-1"
                    placeholder="添加自定义 replace_path..."
                    value={customReplacePath}
                    onChange={(e) => setCustomReplacePath(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = customReplacePath.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
                      if (!clean) return;
                      const cur = draft.replacePaths ?? [];
                      if (!cur.includes(clean)) {
                        setDraft({ ...draft, replacePaths: [...cur, clean] });
                      }
                      setCustomReplacePath('');
                    }}
                    className="ck3-btn-secondary text-xs py-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> 添加
                  </button>
                </div>
                {(draft.replacePaths ?? []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(draft.replacePaths ?? []).map((p) => (
                      <span key={p} className="ck3-badge-gold font-mono">
                        {p}
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              replacePaths: (draft.replacePaths ?? []).filter((x) => x !== p),
                            })
                          }
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[#2a3142] bg-[#12161f] p-3.5 space-y-2">
                <div className="text-xs font-semibold text-[#d4af37] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" /> 前置依赖 (dependencies)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(draft.dependencies ?? []).map((dep) => (
                    <span key={dep} className="ck3-badge-slate">
                      {dep}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            dependencies: (draft.dependencies ?? []).filter((x) => x !== dep),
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
                    className="ck3-input text-xs py-1 flex-1"
                    placeholder="添加依赖 Mod 名称..."
                    value={newDep}
                    onChange={(e) => setNewDep(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newDep.trim();
                      if (!clean) return;
                      const cur = draft.dependencies ?? [];
                      if (!cur.includes(clean)) {
                        setDraft({ ...draft, dependencies: [...cur, clean] });
                      }
                      setNewDep('');
                    }}
                    className="ck3-btn-secondary text-xs py-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> 添加
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#2a3142] bg-[#13161e]">
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setDraft(null);
                }}
                className="ck3-btn-secondary"
              >
                取消
              </button>
              <button type="submit" disabled={savingDesc} className="ck3-btn-gold">
                {savingDesc ? '保存中...' : '保存描述符'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        danger
        title="确认删除 Mod"
        description={`确定要永久删除 Mod「${deleteTarget?.name ?? ''}」(${deleteTarget?.id ?? ''}) 吗？此操作无法撤销。`}
        confirmLabel="永久删除"
        extra={
          <label className="flex items-center gap-2 text-xs text-[#c5ccd8] cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#d4af37]"
              checked={deleteDescriptor}
              onChange={(e) => setDeleteDescriptor(e.target.checked)}
            />
            同时删除外部索引文件 {deleteTarget?.id}.mod
          </label>
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          await onDeleteMod(target, deleteDescriptor);
        }}
      />
    </div>
  );
};
