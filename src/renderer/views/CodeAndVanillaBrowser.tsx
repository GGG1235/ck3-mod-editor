import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  RefreshCw,
  Search,
  Trash2,
  BookOpen,
} from 'lucide-react';
import type {
  FileTreeNode,
  ModSummary,
  ValidationIssue,
  VanillaCategory,
  VanillaFileEntry,
} from '@shared/types';
import { DdsThumb } from '../components/DdsIconPicker';
import { useToast } from '../components/ToastContext';
import { formatBytes, normalizeError } from '../utils/ck3Constants';

interface CodeAndVanillaBrowserProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

const VANILLA_CATEGORIES: Array<{ value: VanillaCategory | 'all'; label: string }> = [
  { value: 'all', label: '全部分类' },
  { value: 'traits', label: '特质' },
  { value: 'decisions', label: '决议' },
  { value: 'events', label: '事件' },
  { value: 'modifiers', label: '修正' },
  { value: 'localization', label: '本地化' },
  { value: 'icons', label: '图标' },
  { value: 'gfx', label: '图像 GFX' },
];

export const CodeAndVanillaBrowser: React.FC<CodeAndVanillaBrowserProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [sourceTab, setSourceTab] = useState<'mod' | 'vanilla'>(activeMod ? 'mod' : 'vanilla');

  // Mod file tree state
  const [tree, setTree] = useState<FileTreeNode[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selectedModPath, setSelectedModPath] = useState('');
  const [modContent, setModContent] = useState('');
  const [modHasBom, setModHasBom] = useState(false);
  const [modIssues, setModIssues] = useState<ValidationIssue[]>([]);
  const [modDirty, setModDirty] = useState(false);
  const [newFileModal, setNewFileModal] = useState(false);
  const [newRelPath, setNewRelPath] = useState('common/script_values/my_values.txt');

  // Vanilla browser state
  const [vCategory, setVCategory] = useState<VanillaCategory | 'all'>('traits');
  const [vSearch, setVSearch] = useState('');
  const [vFiles, setVFiles] = useState<VanillaFileEntry[]>([]);
  const [vTotal, setVTotal] = useState(0);
  const [vLoading, setVLoading] = useState(false);
  const [selectedVanilla, setSelectedVanilla] = useState<VanillaFileEntry | null>(null);
  const [vanillaContent, setVanillaContent] = useState('');

  const editorRef = useRef<HTMLTextAreaElement>(null);

  const loadTree = useCallback(async () => {
    if (!activeMod) {
      setTree([]);
      return;
    }
    try {
      const nodes = await window.ck3Api.getModFileTree(activeMod.directoryPath);
      setTree(nodes);
      // Auto expand top-level folders
      const nextExp: Record<string, boolean> = { ...expanded };
      for (const n of nodes) {
        if (n.isDirectory && nextExp[n.relativePath] === undefined) {
          nextExp[n.relativePath] = true;
        }
      }
      setExpanded(nextExp);
    } catch (err) {
      toast.error('读取 Mod 文件树失败', normalizeError(err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  useEffect(() => {
    loadTree();
    setSelectedModPath('');
    setModContent('');
    setModDirty(false);
    onDirtyChange(false);
  }, [activeMod?.directoryPath, loadTree, onDirtyChange]);

  // Load vanilla file list
  useEffect(() => {
    if (sourceTab !== 'vanilla') return;
    let cancelled = false;
    setVLoading(true);
    const timer = window.setTimeout(() => {
      window.ck3Api
        .listVanillaFiles({
          category: vCategory,
          search: vSearch.trim() || undefined,
          limit: 150,
          offset: 0,
        })
        .then((res) => {
          if (cancelled) return;
          setVFiles(res.files);
          setVTotal(res.total);
        })
        .catch((err) => {
          if (!cancelled) toast.error('浏览原版文件失败', normalizeError(err));
        })
        .finally(() => {
          if (!cancelled) setVLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceTab, vCategory, vSearch, toast]);

  // Live syntax validation for mod raw editor
  useEffect(() => {
    if (sourceTab !== 'mod' || !selectedModPath) {
      setModIssues([]);
      return;
    }
    const timer = window.setTimeout(() => {
      const contentToValidate =
        selectedModPath.endsWith('.yml') && modHasBom && !modContent.startsWith('\uFEFF')
          ? `\uFEFF${modContent}`
          : modContent;
      window.ck3Api
        .validateContent({
          content: contentToValidate,
          fileType: 'auto',
          relativePath: selectedModPath,
        })
        .then(setModIssues)
        .catch(() => {});
    }, 280);
    return () => window.clearTimeout(timer);
  }, [sourceTab, selectedModPath, modContent, modHasBom]);

  const openModFile = async (rel: string) => {
    if (!activeMod) return;
    try {
      const res = await window.ck3Api.readFile(activeMod.directoryPath, rel);
      setSourceTab('mod');
      setSelectedModPath(rel);
      setModContent(res.content);
      setModHasBom(res.hasBom);
      setModIssues(res.issues ?? []);
      setModDirty(false);
      onDirtyChange(false);
    } catch (err) {
      toast.error('读取文件失败', normalizeError(err));
    }
  };

  const openVanillaFile = async (entry: VanillaFileEntry) => {
    setSelectedVanilla(entry);
    if (entry.extension.toLowerCase() === '.dds') {
      setVanillaContent('');
      return;
    }
    try {
      const res = await window.ck3Api.readVanillaFile(entry.relativePath);
      setVanillaContent(res.content);
    } catch (err) {
      setVanillaContent(`// 无法读取该文件内容：${normalizeError(err)}`);
    }
  };

  const handleSave = useCallback(async () => {
    if (!activeMod || !selectedModPath) return;
    try {
      const res = await window.ck3Api.writeFile({
        modPath: activeMod.directoryPath,
        relativePath: selectedModPath,
        content: modContent,
        bom: modHasBom || selectedModPath.toLowerCase().endsWith('.yml'),
        validate: true,
        backup: true,
      });
      setModIssues(res.issues ?? []);
      setModDirty(false);
      onDirtyChange(false);
      onModChanged();
      toast.success(`已保存 ${selectedModPath}`, `${formatBytes(res.bytesWritten)}`);
    } catch (err) {
      toast.error('保存文件失败', normalizeError(err));
    }
  }, [activeMod, selectedModPath, modContent, modHasBom, onDirtyChange, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(sourceTab === 'mod' && activeMod && selectedModPath ? handleSave : null);
    return () => onRegisterSave(null);
  }, [sourceTab, activeMod, selectedModPath, handleSave, onRegisterSave]);

  const handleCopyVanilla = async () => {
    if (!activeMod || !selectedVanilla) return;
    try {
      const res = await window.ck3Api.copyVanillaToMod({
        vanillaRelativePath: selectedVanilla.relativePath,
        modPath: activeMod.directoryPath,
        overwrite: true,
      });
      toast.success('已复制到当前 Mod', res.targetRelativePath);
      await loadTree();
      onModChanged();
    } catch (err) {
      toast.error('复制原版文件失败', normalizeError(err));
    }
  };

  const handleCreateModFile = async () => {
    if (!activeMod || !newRelPath.trim()) return;
    try {
      await window.ck3Api.createFile({
        modPath: activeMod.directoryPath,
        relativePath: newRelPath.trim(),
        content: '',
        bom: newRelPath.trim().toLowerCase().endsWith('.yml'),
      });
      setNewFileModal(false);
      await loadTree();
      await openModFile(newRelPath.trim());
      onModChanged();
      toast.success('已创建文件', newRelPath.trim());
    } catch (err) {
      toast.error('创建文件失败', normalizeError(err));
    }
  };

  const handleDeleteModFile = async (rel: string) => {
    if (!activeMod) return;
    try {
      await window.ck3Api.deleteFile(activeMod.directoryPath, rel);
      if (selectedModPath === rel) {
        setSelectedModPath('');
        setModContent('');
        setModDirty(false);
        onDirtyChange(false);
      }
      await loadTree();
      onModChanged();
      toast.success('已删除文件', rel);
    } catch (err) {
      toast.error('删除文件失败', normalizeError(err));
    }
  };

  const jumpToLine = (line?: number) => {
    if (!line || !editorRef.current) return;
    const lines = modContent.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(line - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    editorRef.current.focus();
    editorRef.current.setSelectionRange(offset, offset + (lines[line - 1]?.length ?? 0));
  };

  const renderTreeNodes = (nodes: FileTreeNode[], depth = 0) =>
    nodes.map((node) => {
      if (node.isDirectory) {
        const isOpen = !!expanded[node.relativePath];
        return (
          <div key={node.relativePath}>
            <button
              type="button"
              onClick={() =>
                setExpanded((p) => ({ ...p, [node.relativePath]: !p[node.relativePath] }))
              }
              style={{ paddingLeft: 8 + depth * 12 }}
              className="w-full flex items-center gap-1.5 py-1 pr-2 text-xs text-[#c5ccd8] hover:bg-[#1c2230] rounded"
            >
              {isOpen ? (
                <ChevronDown className="w-3 h-3 shrink-0 text-[#6d778a]" />
              ) : (
                <ChevronRight className="w-3 h-3 shrink-0 text-[#6d778a]" />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#d4af37]" />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0 text-[#d4af37]/80" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
            {isOpen && node.children && renderTreeNodes(node.children, depth + 1)}
          </div>
        );
      }
      const active = selectedModPath === node.relativePath;
      return (
        <div
          key={node.relativePath}
          style={{ paddingLeft: 20 + depth * 12 }}
          className={`group flex items-center justify-between gap-1 py-1 pr-1.5 rounded text-xs cursor-pointer ${
            active ? 'bg-[#d4af37]/15 text-[#e8c962]' : 'text-[#9aa3b2] hover:bg-[#1c2230]'
          }`}
          onClick={() => openModFile(node.relativePath)}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="font-mono text-[11px] truncate">{node.name}</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteModFile(node.relativePath);
            }}
            className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-rose-400"
            title="删除文件"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      );
    });

  const errorCount = modIssues.filter((i) => i.severity === 'error').length;
  const lineCount = (sourceTab === 'mod' ? modContent : vanillaContent).split('\n').length;

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left sidebar: switch between Mod tree & Vanilla browser */}
      <aside className="w-72 shrink-0 h-full bg-[#141821] border-r border-[#2a3142] flex flex-col">
        <div className="p-2 border-b border-[#2a3142] flex gap-1 bg-[#11151d]">
          <button
            type="button"
            onClick={() => setSourceTab('mod')}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
              sourceTab === 'mod'
                ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                : 'text-[#8a94a6] hover:text-[#e8e2d5] border border-transparent'
            }`}
          >
            当前 Mod 文件
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('vanilla')}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
              sourceTab === 'vanilla'
                ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                : 'text-[#8a94a6] hover:text-[#e8e2d5] border border-transparent'
            }`}
          >
            原版 CK3 文件
          </button>
        </div>

        {sourceTab === 'mod' ? (
          <>
            <div className="flex items-center justify-between px-3 py-2 border-b border-[#2a3142]">
              <span className="text-[11px] font-mono text-[#8a94a6] truncate">
                {activeMod ? activeMod.id : '未选择 Mod'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!activeMod}
                  onClick={() => setNewFileModal(true)}
                  className="ck3-btn-ghost p-1 text-[#d4af37]"
                  title="新建文件"
                >
                  <FilePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={loadTree}
                  className="ck3-btn-ghost p-1"
                  title="刷新文件树"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5">
              {!activeMod ? (
                <div className="p-4 text-center text-xs text-[#6d778a]">请先选择一个 Mod</div>
              ) : tree.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#6d778a]">目录为空</div>
              ) : (
                renderTreeNodes(tree)
              )}
            </div>
          </>
        ) : (
          <>
            <div className="p-2.5 border-b border-[#2a3142] space-y-2">
              <select
                className="ck3-select w-full text-xs"
                value={vCategory}
                onChange={(e) => setVCategory(e.target.value as VanillaCategory | 'all')}
              >
                {VANILLA_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  className="ck3-input pl-7 py-1 text-xs"
                  placeholder="搜索原版文件..."
                  value={vSearch}
                  onChange={(e) => setVSearch(e.target.value)}
                />
              </div>
              <div className="text-[10px] text-[#6d778a] font-mono">
                {vLoading ? '索引加载中...' : `共 ${vTotal} 个匹配文件 (只读)`}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {vFiles.map((f) => {
                const active = selectedVanilla?.relativePath === f.relativePath;
                return (
                  <button
                    key={f.relativePath}
                    type="button"
                    onClick={() => openVanillaFile(f)}
                    className={`w-full text-left px-2 py-1.5 rounded transition-colors ${
                      active
                        ? 'bg-[#d4af37]/15 border border-[#d4af37]/40'
                        : 'border border-transparent hover:bg-[#1c2230]'
                    }`}
                  >
                    <div className="text-[11px] font-mono text-[#e8e2d5] truncate">{f.fileName}</div>
                    <div className="text-[9px] font-mono text-[#6d778a] truncate">
                      {f.relativePath}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </aside>

      {/* Right pane: Editor or Read-only Vanilla Viewer */}
      <section className="flex-1 min-w-0 h-full flex flex-col bg-[#0e1118]">
        {sourceTab === 'mod' ? (
          selectedModPath ? (
            <>
              <div className="flex items-center justify-between px-4 py-2 border-b border-[#2a3142] bg-[#161a24] shrink-0 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-mono text-[#e8c962] truncate">
                    {selectedModPath}
                  </span>
                  {modDirty && <span className="ck3-badge-amber">未保存</span>}
                  {errorCount > 0 ? (
                    <span className="ck3-badge-crimson">
                      <AlertCircle className="w-3 h-3" /> {errorCount} 错误
                    </span>
                  ) : (
                    <span className="ck3-badge-emerald">
                      <CheckCircle2 className="w-3 h-3" /> 语法正常
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="inline-flex items-center gap-1 text-[11px] text-[#9aa3b2] cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={modHasBom}
                      onChange={(e) => {
                        setModHasBom(e.target.checked);
                        setModDirty(true);
                        onDirtyChange(true);
                      }}
                    />
                    UTF-8 BOM
                  </label>
                  <button type="button" onClick={handleSave} className="ck3-btn-gold text-xs py-1">
                    保存文件
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 flex overflow-hidden">
                <div className="w-12 shrink-0 bg-[#10131a] border-r border-[#1f2533] py-2 pr-2 text-right font-mono text-[11px] leading-[21px] text-[#556075] overflow-hidden select-none">
                  {Array.from({ length: Math.min(lineCount, 4000) }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <textarea
                  ref={editorRef}
                  spellCheck={false}
                  className="flex-1 h-full bg-[#0e1118] text-[#e1e6f0] font-mono text-[12px] leading-[21px] p-2 focus:outline-none resize-none overflow-auto"
                  value={modContent}
                  onChange={(e) => {
                    setModContent(e.target.value);
                    setModDirty(true);
                    onDirtyChange(true);
                  }}
                />
              </div>

              {/* Diagnostics panel */}
              <div className="h-36 shrink-0 border-t border-[#2a3142] bg-[#131720] flex flex-col">
                <div className="px-3 py-1.5 border-b border-[#222838] text-[11px] font-semibold text-[#9aa3b2] flex items-center justify-between">
                  <span>实时语法诊断 ({modIssues.length})</span>
                  <span className="font-mono text-[10px]">共 {lineCount} 行</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {modIssues.length === 0 ? (
                    <div className="text-[11px] text-emerald-400/80 px-2 py-1">
                      未发现 Clausewitz / 本地化语法问题。
                    </div>
                  ) : (
                    modIssues.map((issue, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => jumpToLine(issue.line)}
                        className="w-full text-left px-2 py-1 rounded hover:bg-[#1e2433] flex items-center gap-2 text-[11px]"
                      >
                        {issue.severity === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        <span className="font-mono text-[#d4af37] w-12 shrink-0">
                          {issue.line ? `L${issue.line}` : '-'}
                        </span>
                        <span className="text-[#d7dce5] truncate">{issue.message}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#6d778a]">
              <FileCode2 className="w-8 h-8 opacity-40" />
              请从左侧文件树选择一个 Mod 文件进行编辑，或切换到「原版 CK3 文件」浏览参考
            </div>
          )
        ) : selectedVanilla ? (
          <>
            <div className="flex items-center justify-between px-4 py-2 border-b border-[#2a3142] bg-[#161a24] shrink-0 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                <span className="text-xs font-mono text-[#e8e2d5] truncate">
                  {selectedVanilla.relativePath}
                </span>
                <span className="ck3-badge-slate shrink-0">只读原版</span>
              </div>
              <button
                type="button"
                disabled={!activeMod}
                onClick={handleCopyVanilla}
                className="ck3-btn-gold text-xs py-1 shrink-0"
                title={activeMod ? `复制到 ${activeMod.id}` : '请先选择一个目标 Mod'}
              >
                <Copy className="w-3.5 h-3.5" /> 复制到当前 Mod
              </button>
            </div>
            {selectedVanilla.extension.toLowerCase() === '.dds' ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8">
                <DdsThumb
                  filePath={selectedVanilla.relativePath}
                  size={240}
                  lazy={false}
                  className="shadow-2xl"
                />
                <div className="text-xs font-mono text-[#9aa3b2]">
                  {selectedVanilla.relativePath} ({formatBytes(selectedVanilla.size)})
                </div>
              </div>
            ) : (
              <pre className="flex-1 overflow-auto p-4 font-mono text-[12px] leading-relaxed text-[#cfd6e3] whitespace-pre select-text">
                {vanillaContent}
              </pre>
            )}
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#6d778a]">
            <BookOpen className="w-8 h-8 opacity-40" />
            从左侧选择原版 CK3 文件进行只读查看，支持一键复制到当前 Mod
          </div>
        )}
      </section>

      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">新建 Mod 文件</h3>
            <div>
              <label className="ck3-label">相对路径 (如 common/traits/02_extra.txt)</label>
              <input
                type="text"
                className="ck3-input font-mono text-xs"
                value={newRelPath}
                onChange={(e) => setNewRelPath(e.target.value)}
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
              <button type="button" onClick={handleCreateModFile} className="ck3-btn-gold text-xs">
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
