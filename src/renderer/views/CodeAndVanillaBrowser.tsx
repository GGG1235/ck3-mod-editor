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
  Info,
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
import { AppearanceEditor, type EthnicityClone } from '../components/AppearanceEditor';
import { VanillaDiff } from '../components/VanillaDiff';
import { appearanceKind } from '../utils/appearance';
import { isTextFile, isScriptFile } from '../../shared/fileKinds';
import { DdsThumb } from '../components/DdsIconPicker';
import { useToast } from '../components/ToastContext';
import { formatBytes, normalizeError } from '../utils/ck3Constants';

interface CodeAndVanillaBrowserProps {
  initialFile?: string;
  appearanceMode?: boolean;
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

function containsFile(nodes: FileTreeNode[], rel: string): boolean {
  return nodes.some(node => node.isDirectory
    ? containsFile(node.children ?? [], rel)
    : node.relativePath.toLowerCase() === rel.toLowerCase());
}

const VANILLA_CATEGORIES: Array<{ value: VanillaCategory | 'all'; label: string }> = [
  { value: 'all', label: '全部分类' },
  { value: 'ethnicities', label: '族群 · ethnicities' },
  { value: 'cultures', label: '文化 · cultures' },
  { value: 'genes', label: '基因 · genes' },
  { value: 'dna', label: '人物 DNA' },
  { value: 'portraits', label: '肖像与饰品' },
  { value: 'assets', label: '实体 .asset' },
  { value: 'models', label: '模型 .mesh' },
  { value: 'history', label: '历史' },
  { value: 'other', label: '其他' },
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
  initialFile,
  appearanceMode,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [sourceTab, setSourceTab] = useState<'mod' | 'vanilla'>(activeMod && !appearanceMode ? 'mod' : 'vanilla');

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
  const [vCategory, setVCategory] = useState<VanillaCategory | 'all'>(appearanceMode ? 'ethnicities' : 'all');
  const [vSearch, setVSearch] = useState('');
  const [vFiles, setVFiles] = useState<VanillaFileEntry[]>([]);
  const [vTotal, setVTotal] = useState(0);
  const [vLoading, setVLoading] = useState(false);
  const [selectedVanilla, setSelectedVanilla] = useState<VanillaFileEntry | null>(null);
  const [vanillaContent, setVanillaContent] = useState('');

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'source' | 'form' | 'diff'>('source');
  const [vanillaForm, setVanillaForm] = useState(false);
  const [page, setPage] = useState(0);
  const [searchContent, setSearchContent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [binding, setBinding] = useState<EthnicityClone>();
  const [lineEnding, setLineEnding] = useState<'lf' | 'crlf'>('lf');
  const modifiedAt = useRef<number>();
  const readRequest = useRef(0);
  const vanillaRequest = useRef(0);
  const modPath = activeMod?.directoryPath;
  const pageSize = 150;

  const loadTree = useCallback(async () => {
    if (!modPath) return;
    try {
      const nodes = await window.ck3Api.getModFileTree(modPath);
      setTree(nodes);
      setExpanded(prev => {
        const next = { ...prev };
        for (const n of nodes) if (n.isDirectory) next[n.relativePath] ??= true;
        return next;
      });
    } catch (err) {
      toast.error('读取 Mod 文件树失败', normalizeError(err));
    }
  }, [modPath, toast.error]);

  const openModFile = useCallback(async (rel: string, asForm = false) => {
    if (!modPath || !isTextFile(rel)) return;
    const request = ++readRequest.current;
    try {
      const res = await window.ck3Api.readFile(modPath, rel);
      if (readRequest.current !== request) return;
      setSourceTab('mod');
      setSelectedModPath(rel);
      setModContent(res.content);
      setModHasBom(res.hasBom);
      setLineEnding(res.lineEnding);
      modifiedAt.current = res.modifiedAt;
      setModIssues(res.issues ?? []);
      setMode(asForm && appearanceKind(rel) ? 'form' : 'source');
      setModDirty(false);
      setExpanded(prev => {
        const next = { ...prev };
        const parts = rel.split('/');
        for (let i = 1; i < parts.length; ++i) next[parts.slice(0, i).join('/')] = true;
        return next;
      });
    } catch (err) {
      if (readRequest.current === request) toast.error('读取文件失败', normalizeError(err));
    }
  }, [modPath, toast.error]);

  useEffect(() => { void loadTree(); }, [loadTree]);
  useEffect(() => {
    if (initialFile) void openModFile(initialFile);
    return () => { ++readRequest.current; ++vanillaRequest.current; };
  }, [initialFile, openModFile]);
  useEffect(() => { onDirtyChange(modDirty); }, [modDirty, onDirtyChange]);

  useEffect(() => {
    if (sourceTab !== 'vanilla') return;
    let cancelled = false;
    setVLoading(true);
    const timer = window.setTimeout(() => {
      window.ck3Api.listVanillaFiles({
        category: vCategory, search: vSearch.trim() || undefined, searchContent,
        limit: pageSize, offset: page * pageSize,
      }).then(res => {
        if (cancelled) return;
        setVFiles(res.files);
        setVTotal(res.total);
      }).catch(err => {
        if (cancelled) return;
        setVFiles([]);
        setVTotal(0);
        toast.error('浏览原版文件失败', normalizeError(err));
      }).finally(() => { if (!cancelled) setVLoading(false); });
    }, searchContent && vSearch ? 500 : 160);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [sourceTab, vCategory, vSearch, searchContent, page, toast.error]);

  useEffect(() => {
    if (!selectedModPath || !modDirty) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const content = modHasBom && !modContent.startsWith('\uFEFF') ? '\uFEFF' + modContent : modContent;
      window.ck3Api.validateContent({ content, fileType: 'auto', relativePath: selectedModPath, modPath })
        .then(issues => { if (!cancelled) setModIssues(issues); })
        .catch(err => { if (!cancelled) setModIssues([{ severity: 'warning', code: 'VALIDATION_FAILED', message: normalizeError(err) }]); });
    }, 280);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [selectedModPath, modPath, modContent, modHasBom, modDirty]);

  const canReplaceBuffer = () => !busy && (!modDirty ||
    window.confirm('当前文件还有未保存的修改，确定放弃修改并打开其他文件吗？'));

  const editContent = (content: string) => {
    ++readRequest.current;
    setModContent(content);
    setModDirty(true);
  };

  const openVanillaFile = async (entry: VanillaFileEntry) => {
    const request = ++vanillaRequest.current;
    setSelectedVanilla(entry);
    setVanillaContent('');
    setVanillaForm(!!appearanceKind(entry.relativePath) && !!appearanceMode);
    if (!isTextFile(entry.fileName)) return;
    try {
      const res = await window.ck3Api.readVanillaFile(entry.relativePath);
      if (request === vanillaRequest.current) setVanillaContent(res.content);
    } catch (err) {
      if (request === vanillaRequest.current) toast.error('读取原版失败', normalizeError(err));
    }
  };

  const handleSave = useCallback(async () => {
    if (!modPath || !selectedModPath || !modDirty || busy) return;
    setBusy(true);
    try {
      const bom = modHasBom || /\.ya?ml$/i.test(selectedModPath);
      const res = await window.ck3Api.writeFile({
        modPath, relativePath: selectedModPath, expectedModifiedAt: modifiedAt.current,
        content: modContent, bom, lineEnding, validate: true, backup: true,
      });
      setModIssues(res.issues ?? []);
      if (!res.success) {
        toast.error('未写入文件，请先修复错误', res.issues.find(i => i.severity === 'error')?.message);
        return;
      }
      modifiedAt.current = res.modifiedAt;
      setModHasBom(bom);
      setModDirty(false);
      onModChanged();
      toast.success('已保存 ' + selectedModPath, formatBytes(res.bytesWritten));
    } catch (err) {
      toast.error('保存文件失败', normalizeError(err));
    } finally { setBusy(false); }
  }, [modPath, selectedModPath, modContent, modHasBom, lineEnding, modDirty, busy, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(sourceTab === 'mod' && modPath && selectedModPath && modDirty && !busy ? handleSave : null);
    return () => onRegisterSave(null);
  }, [sourceTab, modPath, selectedModPath, modDirty, handleSave, onRegisterSave, busy]);

  const handleCopyVanilla = async () => {
    if (!modPath || !selectedVanilla || busy) return;
    const rel = selectedVanilla.relativePath;
    if (isTextFile(rel) && !canReplaceBuffer()) return;
    setBusy(true);
    try {
      const input = { vanillaRelativePath: rel, modPath };
      let res = await window.ck3Api.copyVanillaToMod({ ...input, overwrite: false });
      if (!res.success) {
        if (!window.confirm('当前 Mod 中已存在 ' + rel + '。\n是否备份为 .bak 并用原版覆盖？')) return;
        res = await window.ck3Api.copyVanillaToMod({ ...input, overwrite: true });
      }
      if (!res.success) throw new Error(res.message);
      toast.success('已复制到当前 Mod', res.targetRelativePath);
      await loadTree();
      if (isTextFile(rel)) await openModFile(res.targetRelativePath, !!appearanceMode || vanillaForm);
      onModChanged();
    } catch (err) {
      toast.error('复制原版文件失败', normalizeError(err));
    } finally { setBusy(false); }
  };

  const createText = async (rel: string, content: string, clone?: EthnicityClone) => {
    if (!modPath || !rel || !canReplaceBuffer()) return;
    setBusy(true);
    try {
      const created = await window.ck3Api.createFile({
        modPath, relativePath: rel, content, bom: /\.ya?ml$/i.test(rel) || !!appearanceKind(rel),
      });
      if (!created.success) throw new Error(created.issues.find(i => i.severity === 'error')?.message || '创建失败');
      if (clone) setBinding(clone);
      setNewFileModal(false);
      await loadTree();
      await openModFile(created.relativePath, !!appearanceKind(rel) && !!content);
      onModChanged();
      toast.success('已创建文件', created.relativePath);
    } catch (err) {
      toast.error('创建文件失败', normalizeError(err));
    } finally { setBusy(false); }
  };

  const handleDeleteModFile = async (rel: string) => {
    if (!modPath || busy || !window.confirm('确定删除 ' + rel + '？此操作无法撤销。')) return;
    ++readRequest.current;
    try {
      await window.ck3Api.deleteFile(modPath, rel);
      if (selectedModPath === rel) {
        setSelectedModPath('');
        setModContent('');
        setModDirty(false);
      }
      await loadTree();
      onModChanged();
      toast.success('已删除文件', rel);
    } catch (err) {
      toast.error('删除文件失败', normalizeError(err));
    }
  };

  const jumpToLine = (line?: number) => {
    if (!line) return;
    if (mode !== 'source') setMode('source');
    window.requestAnimationFrame(() => {
      const editor = editorRef.current;
      if (!editor) return;
      const lines = editor.value.split('\n');
      let offset = 0;
      for (let i = 0; i < Math.min(line - 1, lines.length); i++) {
        offset += lines[i].length + 1;
      }
      editor.focus();
      editor.setSelectionRange(offset, offset + (lines[line - 1]?.length ?? 0));
      editor.scrollTop = Math.max(0, (line - 4) * 21);
    });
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
          title={node.relativePath}
          onClick={() => {
            if (!isTextFile(node.name)) return toast.info('二进制文件仅支持在对应工坊预览或编辑');
            if (canReplaceBuffer()) void openModFile(node.relativePath, !!appearanceMode);
          }}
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

  const appearance = appearanceKind(selectedModPath);
  const modCopyExists = selectedVanilla && isTextFile(selectedVanilla.fileName) &&
    containsFile(tree, selectedVanilla.relativePath);
  const errorCount = modIssues.filter((i) => i.severity === 'error').length;
  const warningCount = modIssues.filter(i => i.severity === 'warning').length;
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
                onChange={(e) => { setPage(0); setVCategory(e.target.value as VanillaCategory | 'all'); }}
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
                  placeholder={searchContent ? '搜索文本内容…' : '搜索文件名或路径…'}
                  value={vSearch}
                  onChange={(e) => { setPage(0); setVSearch(e.target.value); }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#9aa3b2]">
                <label className="flex items-center gap-1"><input type="checkbox" checked={searchContent}
                  onChange={e => { setPage(0); setSearchContent(e.target.checked); }} />全文搜索</label>
                {vLoading ? '搜索中…' : '共 ' + vTotal + ' 个文件'}
              </div>
              {vTotal > pageSize && <div className="flex items-center justify-between text-[11px]">
                <button className="ck3-btn-ghost text-xs py-0.5" disabled={page === 0 || vLoading} onClick={() => setPage(page - 1)}>上一页</button>
                <span>{page + 1} / {Math.ceil(vTotal / pageSize)}</span>
                <button className="ck3-btn-ghost text-xs py-0.5" disabled={(page + 1) * pageSize >= vTotal || vLoading} onClick={() => setPage(page + 1)}>下一页</button>
              </div>}
            </div>
            <div key={page} className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {!vLoading && !vFiles.length && <p className="p-4 text-xs text-[#9ca8bb]">未找到匹配文件</p>}
              {vFiles.map((f) => {
                const active = selectedVanilla?.relativePath === f.relativePath;
                return (
                  <button
                    key={f.relativePath}
                    title={f.relativePath}
                    disabled={busy}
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
        {binding && (
          <div className="flex items-center gap-2 flex-wrap px-4 py-2 bg-[#202433] border-b border-[#303848] text-xs">
            <span className="flex-1 min-w-52 break-words">
              新族群 <strong className="text-[#e8c962]">{binding.id}</strong> 已创建。
              {appearance === 'culture' && sourceTab === 'mod'
                ? '选中目标文化，点击对应行的「使用新族群」，核对差异后保存。'
                : '保存族群后，可查找引用原族群的文化文件，在 Mod 副本中绑定。'}
            </span>
            <button className="ck3-btn-secondary text-xs py-1" disabled={busy || modDirty}
              onClick={() => {
                setPage(0);
                setVCategory('cultures');
                setSearchContent(true);
                setVSearch(binding.original);
                setSelectedVanilla(null);
                setSourceTab('vanilla');
              }}>查找原版引用</button>
            <button className="ck3-btn-ghost text-xs py-1" onClick={() => setBinding(undefined)}>关闭提示</button>
          </div>
        )}
        {sourceTab === 'mod' ? (
          selectedModPath ? (
            <>
              <div className="flex items-center justify-between px-4 py-2 border-b border-[#2a3142] bg-[#161a24] shrink-0 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span title={selectedModPath} className="text-xs font-mono text-[#e8c962] truncate">
                    {selectedModPath}
                  </span>
                  {modDirty && <span className="ck3-badge-amber">未保存</span>}
                  {errorCount > 0 ? (
                    <span className="ck3-badge-crimson">
                      <AlertCircle className="w-3 h-3" /> {errorCount} 错误
                    </span>
                  ) : warningCount > 0 ? (
                    <span className="ck3-badge-amber shrink-0">
                      <AlertTriangle className="w-3 h-3" /> {warningCount} 警告
                    </span>
                  ) : (
                    <span className="ck3-badge-emerald">
                      <CheckCircle2 className="w-3 h-3" /> {isScriptFile(selectedModPath) ? '语法正常' : '纯文本'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {appearance && <button className="ck3-btn-secondary text-xs py-1"
                    onClick={() => setMode(mode === 'form' ? 'source' : 'form')}>{mode === 'form' ? '源码' : '表单'}</button>}
                  <button className="ck3-btn-secondary text-xs py-1" onClick={() => setMode(mode === 'diff' ? 'source' : 'diff')}>
                    {mode === 'diff' ? '返回源码' : '对比原版'}
                  </button>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[#9aa3b2] cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      disabled={busy}
                      checked={modHasBom}
                      onChange={(e) => {
                        setModHasBom(e.target.checked);
                        setModDirty(true);
                      }}
                    />
                    UTF-8 BOM
                  </label>
                  <button type="button" disabled={busy || !modDirty} onClick={handleSave} className="ck3-btn-gold text-xs py-1">
                    保存文件
                  </button>
                </div>
              </div>

              {mode === 'diff' ? <VanillaDiff key={selectedModPath} path={selectedModPath} content={modContent} />
                : mode === 'form' && appearance ? (
                  <AppearanceEditor key={selectedModPath} culture={appearance === 'culture'} text={modContent}
                    binding={binding} onEdit={busy ? undefined : editContent} onClone={busy || modDirty ? undefined : createText} />
                ) : (
                  <div className="flex-1 min-h-0 flex overflow-hidden">
                    <div ref={linesRef} className="w-14 shrink-0 bg-[#10131a] border-r border-[#1f2533] py-2 pr-2 text-right font-mono text-[11px] leading-[21px] text-[#556075] overflow-hidden select-none whitespace-pre">
                      {Array.from({ length: lineCount }, (_, i) => i + 1).join('\n')}
                    </div>
                    <textarea key={selectedModPath} ref={editorRef} spellCheck={false} wrap="off" readOnly={busy}
                      className="flex-1 min-w-0 h-full bg-[#0e1118] text-[#e1e6f0] font-mono text-[12px] leading-[21px] p-2 focus:outline-none resize-none overflow-auto"
                      value={modContent}
                      onScroll={e => { if (linesRef.current) linesRef.current.scrollTop = e.currentTarget.scrollTop; }}
                      onChange={e => editContent(e.target.value)}
                    />
                  </div>
                )}

              {/* Diagnostics panel */}
              <div className="h-36 shrink-0 border-t border-[#2a3142] bg-[#131720] flex flex-col">
                <div className="px-3 py-1.5 border-b border-[#222838] text-[11px] font-semibold text-[#9aa3b2] flex items-center justify-between">
                  <span>文件诊断 ({modIssues.length})</span>
                  <span className="font-mono text-[10px]">共 {lineCount} 行</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {modIssues.length === 0 ? (
                    <div className="text-[11px] text-emerald-400/80 px-2 py-1">
                      {isScriptFile(selectedModPath) ? '未发现脚本语法问题。' : '当前文件格式不提供脚本诊断。'}
                    </div>
                  ) : (
                    modIssues.map((issue, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => jumpToLine(issue.line)}
                        title={issue.message}
                        className="w-full text-left px-2 py-1 rounded hover:bg-[#1e2433] flex items-center gap-2 text-[11px]"
                      >
                        {issue.severity === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : issue.severity === 'info' ? (
                          <Info className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        <span className="font-mono text-[#d4af37] w-12 shrink-0">
                          {issue.line ? `L${issue.line}` : '-'}
                        </span>
                        <span className="text-[#d7dce5] break-all text-left">{issue.message}</span>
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
              {appearanceKind(selectedVanilla.relativePath) && <button className="ck3-btn-secondary text-xs py-1 shrink-0 mr-2"
                onClick={() => setVanillaForm(!vanillaForm)}>{vanillaForm ? '查看源码' : '查看表单'}</button>}
              {modCopyExists && <button className="ck3-btn-secondary text-xs py-1 shrink-0 mr-2" disabled={busy}
                onClick={() => {
                  if (canReplaceBuffer()) void openModFile(selectedVanilla.relativePath, !!appearanceMode || vanillaForm);
                }}>打开已有副本</button>}
              <button
                type="button"
                disabled={!activeMod || busy}
                onClick={handleCopyVanilla}
                className={(modCopyExists ? 'ck3-btn-danger' : 'ck3-btn-gold') + ' text-xs py-1 shrink-0'}
                title={activeMod ? `复制到 ${activeMod.id}` : '请先选择一个目标 Mod'}
              >
                <Copy className="w-3.5 h-3.5" /> {modCopyExists ? '覆盖副本' : '复制到当前 Mod'}
              </button>
            </div>
            {vanillaForm && vanillaContent ? (
              <AppearanceEditor key={selectedVanilla.relativePath} culture={selectedVanilla.category === 'cultures'}
                text={vanillaContent} onClone={activeMod && !busy ? createText : undefined} />
            ) : selectedVanilla.extension.toLowerCase() === '.dds' ? (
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
                {isTextFile(selectedVanilla.fileName) ? vanillaContent : '二进制资源 · ' + formatBytes(selectedVanilla.size) + ' · 仅按原始字节复制'}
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
              <button type="button" disabled={busy} onClick={() => createText(newRelPath.trim(), '')} className="ck3-btn-gold text-xs">
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
