import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus,
  Network,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  FileTreeNode,
  LandedTitleNode,
  ModSummary,
  TitleTier,
  ValidationIssue,
} from '@shared/types';
import { ScriptPreviewPanel } from '../components/ScriptPreviewPanel';
import { useToast } from '../components/ToastContext';
import { normalizeError } from '../utils/ck3Constants';

interface LandedTitlesEditorProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

const TIER_META: Record<TitleTier, { label: string; next?: TitleTier; cls: string }> = {
  h: { label: '霸权 h_', next: 'e', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  e: { label: '帝国 e_', next: 'k', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
  k: { label: '王国 k_', next: 'd', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  d: { label: '公国 d_', next: 'c', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  c: { label: '伯爵领 c_', next: 'b', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  b: { label: '男爵领 b_', cls: 'bg-slate-500/20 text-slate-300 border-slate-500/40' },
};

function flattenFiles(nodes: FileTreeNode[], prefix: string): string[] {
  const out: string[] = [];
  for (const n of nodes) {
    const rel = n.relativePath.replace(/\\/g, '/');
    if (n.isDirectory && n.children) {
      out.push(...flattenFiles(n.children, prefix));
    } else if (!n.isDirectory && rel.startsWith(prefix) && rel.endsWith('.txt')) {
      out.push(rel);
    }
  }
  return out.sort();
}

function findNode(nodes: LandedTitleNode[], id: string): LandedTitleNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = findNode(n.children, id);
    if (hit) return hit;
  }
  return null;
}

function updateNodeById(
  nodes: LandedTitleNode[],
  targetId: string,
  updater: (node: LandedTitleNode) => LandedTitleNode
): LandedTitleNode[] {
  return nodes.map((n) => {
    if (n.id === targetId) return updater(n);
    if (n.children.length > 0) {
      return { ...n, children: updateNodeById(n.children, targetId, updater) };
    }
    return n;
  });
}

function deleteNodeById(nodes: LandedTitleNode[], targetId: string): LandedTitleNode[] {
  return nodes
    .filter((n) => n.id !== targetId)
    .map((n) => ({ ...n, children: deleteNodeById(n.children, targetId) }));
}

function addChildById(
  nodes: LandedTitleNode[],
  parentId: string,
  child: LandedTitleNode
): LandedTitleNode[] {
  return nodes.map((n) => {
    if (n.id === parentId) {
      return { ...n, children: [...n.children, child] };
    }
    return { ...n, children: addChildById(n.children, parentId, child) };
  });
}

function countAllNodes(nodes: LandedTitleNode[]): number {
  let c = 0;
  for (const n of nodes) {
    c += 1 + countAllNodes(n.children);
  }
  return c;
}

function nodeMatchesSearch(node: LandedTitleNode, q: string): boolean {
  if (!q) return true;
  if (node.id.toLowerCase().includes(q)) return true;
  if (node.province !== undefined && String(node.province).includes(q)) return true;
  if (node.capital?.toLowerCase().includes(q)) return true;
  return node.children.some((c) => nodeMatchesSearch(c, q));
}

function previewTitleNode(node: LandedTitleNode, depth = 0): string {
  const pad = '\t'.repeat(depth);
  const lines: string[] = [`${pad}${node.id} = {`];
  if (node.color) lines.push(`${pad}\tcolor = { ${node.color[0]} ${node.color[1]} ${node.color[2]} }`);
  if (node.capital) lines.push(`${pad}\tcapital = ${node.capital}`);
  if (node.province !== undefined) lines.push(`${pad}\tprovince = ${node.province}`);
  if (node.definiteForm !== undefined)
    lines.push(`${pad}\tdefinite_form = ${node.definiteForm ? 'yes' : 'no'}`);
  if (node.canBeNamedAfterDynasty !== undefined)
    lines.push(
      `${pad}\tcan_be_named_after_dynasty = ${node.canBeNamedAfterDynasty ? 'yes' : 'no'}`
    );
  if (node.landless !== undefined) lines.push(`${pad}\tlandless = ${node.landless ? 'yes' : 'no'}`);
  if (node.extraRaw?.trim()) {
    for (const ln of node.extraRaw.trim().split(/\r?\n/)) {
      lines.push(`${pad}\t${ln}`);
    }
  }
  for (const ch of node.children) {
    lines.push(previewTitleNode(ch, depth + 1));
  }
  lines.push(`${pad}}`);
  return lines.join('\n');
}

function rgbToHex(rgb?: [number, number, number]): string {
  if (!rgb) return '#d4af37';
  return (
    '#' +
    rgb
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '');
  return [
    parseInt(m.slice(0, 2), 16) || 0,
    parseInt(m.slice(2, 4), 16) || 0,
    parseInt(m.slice(4, 6), 16) || 0,
  ];
}

export const LandedTitlesEditor: React.FC<LandedTitlesEditorProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState('');
  const [titles, setTitles] = useState<LandedTitleNode[]>([]);
  const [header, setHeader] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [newFileModal, setNewFileModal] = useState(false);
  const [newFileName, setNewFileName] = useState('01_custom_titles.txt');

  const markDirty = useCallback((v: boolean) => onDirtyChange(v), [onDirtyChange]);

  const loadFile = useCallback(
    async (modPath: string, rel: string) => {
      try {
        const res = await window.ck3Api.readLandedTitles(modPath, rel);
        setSelectedFile(rel);
        setTitles(res.titles);
        setHeader(res.header ?? {});
        setIssues(res.issues ?? []);
        setSelectedId(res.titles[0]?.id ?? '');
        const autoExp: Record<string, boolean> = {};
        for (const t of res.titles) autoExp[t.id] = true;
        setExpanded(autoExp);
        markDirty(false);
      } catch (err) {
        toast.error('读取头衔文件失败', normalizeError(err));
      }
    },
    [markDirty, toast]
  );

  const loadFileList = useCallback(async () => {
    if (!activeMod) return;
    try {
      const tree = await window.ck3Api.getModFileTree(activeMod.directoryPath);
      const list = flattenFiles(tree, 'common/landed_titles/');
      setFiles(list);
      if (list.length > 0) {
        const target = list.includes(selectedFile) ? selectedFile : list[0];
        await loadFile(activeMod.directoryPath, target);
      } else {
        setSelectedFile('');
        setTitles([]);
        setSelectedId('');
        markDirty(false);
      }
    } catch (err) {
      toast.error('扫描头衔目录失败', normalizeError(err));
    }
  }, [activeMod, loadFile, markDirty, selectedFile, toast]);

  useEffect(() => {
    loadFileList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  const handleSave = useCallback(async () => {
    if (!activeMod || !selectedFile) return;
    try {
      const res = await window.ck3Api.saveLandedTitles({
        modPath: activeMod.directoryPath,
        relativePath: selectedFile,
        titles,
        header,
        backup: true,
      });
      setIssues(res.issues ?? []);
      markDirty(false);
      onModChanged();
      toast.success('已保存头衔树', `${selectedFile} (${res.entryCount} 个顶层头衔)`);
    } catch (err) {
      toast.error('保存头衔树失败', normalizeError(err));
    }
  }, [activeMod, selectedFile, titles, header, markDirty, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(activeMod && selectedFile ? handleSave : null);
    return () => onRegisterSave(null);
  }, [activeMod, selectedFile, handleSave, onRegisterSave]);

  const selectedNode = useMemo(() => findNode(titles, selectedId), [titles, selectedId]);

  const totalNodes = useMemo(() => countAllNodes(titles), [titles]);

  const handleCreateFile = async () => {
    if (!activeMod || !newFileName.trim()) return;
    const clean = newFileName.trim().endsWith('.txt')
      ? newFileName.trim()
      : `${newFileName.trim()}.txt`;
    const rel = `common/landed_titles/${clean}`;
    const starter: LandedTitleNode = {
      id: 'e_custom_empire',
      tier: 'e',
      color: [212, 175, 55],
      capital: 'c_custom_capital',
      children: [
        {
          id: 'k_custom_kingdom',
          tier: 'k',
          color: [180, 70, 70],
          children: [
            {
              id: 'd_custom_duchy',
              tier: 'd',
              color: [70, 120, 180],
              children: [
                {
                  id: 'c_custom_capital',
                  tier: 'c',
                  color: [80, 160, 100],
                  children: [
                    {
                      id: 'b_custom_barony',
                      tier: 'b',
                      province: 1,
                      children: [],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    try {
      await window.ck3Api.saveLandedTitles({
        modPath: activeMod.directoryPath,
        relativePath: rel,
        titles: [starter],
      });
      setNewFileModal(false);
      await loadFileList();
      await loadFile(activeMod.directoryPath, rel);
      onModChanged();
      toast.success('已创建头衔文件', rel);
    } catch (err) {
      toast.error('创建头衔文件失败', normalizeError(err));
    }
  };

  const renderTree = (nodes: LandedTitleNode[], depth = 0) => {
    const q = search.trim().toLowerCase();
    return nodes.map((node) => {
      if (!nodeMatchesSearch(node, q)) return null;
      const isOpen = q ? true : !!expanded[node.id];
      const active = node.id === selectedId;
      const meta = TIER_META[node.tier] ?? TIER_META.b;
      return (
        <div key={node.id}>
          <div
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={() => setSelectedId(node.id)}
            className={`group flex items-center gap-1.5 py-1.5 pr-2 rounded-md cursor-pointer text-xs border transition-colors ${
              active
                ? 'bg-[#d4af37]/15 border-[#d4af37]/45 text-[#f0dca0]'
                : 'border-transparent hover:bg-[#1c2230] text-[#d3d9e4]'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((p) => ({ ...p, [node.id]: !p[node.id] }));
              }}
              className="w-4 h-4 flex items-center justify-center shrink-0 text-[#6d778a]"
            >
              {node.children.length > 0 ? (
                isOpen ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )
              ) : null}
            </button>
            <span
              className="w-2.5 h-2.5 rounded-sm border border-white/20 shrink-0"
              style={{ backgroundColor: rgbToHex(node.color) }}
            />
            <span className={`px-1 py-0.5 text-[9px] font-mono rounded border ${meta.cls}`}>
              {node.tier.toUpperCase()}
            </span>
            <span className="font-mono text-[11px] truncate flex-1">{node.id}</span>
            {node.province !== undefined && (
              <span className="text-[10px] font-mono text-[#7c879c]">#{node.province}</span>
            )}
          </div>
          {isOpen && node.children.length > 0 && renderTree(node.children, depth + 1)}
        </div>
      );
    });
  };

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left: File selector + 6-tier Tree */}
      <aside className="w-80 shrink-0 h-full bg-[#141821] border-r border-[#2a3142] flex flex-col">
        <div className="p-3 border-b border-[#2a3142] space-y-2">
          <div className="flex items-center justify-between">
            <span className="ck3-section-title">
              <Network className="w-3.5 h-3.5" /> 头衔树 ({totalNodes})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setNewFileModal(true)}
                className="ck3-btn-ghost p-1 text-[#d4af37]"
                title="新建头衔文件"
              >
                <FilePlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={loadFileList}
                className="ck3-btn-ghost p-1"
                title="刷新"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <select
            className="ck3-select w-full text-xs font-mono"
            value={selectedFile}
            onChange={(e) => loadFile(activeMod.directoryPath, e.target.value)}
          >
            {files.length === 0 && <option value="">（暂无头衔文件）</option>}
            {files.map((f) => (
              <option key={f} value={f}>
                {f.replace('common/landed_titles/', '')}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={!selectedFile}
              onClick={() => {
                const newId = `e_new_title_${titles.length + 1}`;
                const node: LandedTitleNode = {
                  id: newId,
                  tier: 'e',
                  color: [212, 175, 55],
                  children: [],
                };
                setTitles((prev) => [...prev, node]);
                setSelectedId(newId);
                markDirty(true);
              }}
              className="ck3-btn-gold text-[11px] py-1 flex-1"
            >
              <Plus className="w-3 h-3" /> 新建顶层头衔
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-7 py-1 text-xs"
              placeholder="搜索头衔 ID / 首都 / 省份 ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-1.5">
          {!selectedFile ? (
            <div className="p-4 text-center space-y-2">
              <div className="text-xs text-[#7c879c]">当前 Mod 暂无 common/landed_titles/*.txt</div>
              <button
                type="button"
                onClick={() => setNewFileModal(true)}
                className="ck3-btn-gold text-xs"
              >
                创建头衔文件
              </button>
            </div>
          ) : (
            renderTree(titles)
          )}
        </div>
      </aside>

      {/* Middle: Node Editor */}
      <section className="flex-1 min-w-0 h-full overflow-y-auto p-5 bg-[#0f1117]">
        {!selectedNode ? (
          <div className="h-full flex items-center justify-center text-xs text-[#7c879c]">
            请在左侧选择或新建一个头衔节点
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#2a3142]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-8 h-8 rounded-md border border-white/20 shrink-0"
                  style={{ backgroundColor: rgbToHex(selectedNode.color) }}
                />
                <div className="min-w-0">
                  <div className="text-base font-bold font-mono text-[#e8e2d5] truncate">
                    {selectedNode.id}
                  </div>
                  <div className="text-[11px] text-[#9aa3b2]">
                    {TIER_META[selectedNode.tier]?.label ?? selectedNode.tier} ·{' '}
                    {selectedNode.children.length} 个下属头衔
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {TIER_META[selectedNode.tier]?.next && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextTier = TIER_META[selectedNode.tier].next!;
                      const childId = `${nextTier}_${selectedNode.id.replace(/^[hekdc]_/, '')}_${
                        selectedNode.children.length + 1
                      }`;
                      const child: LandedTitleNode = {
                        id: childId,
                        tier: nextTier,
                        color: [160, 120, 80],
                        province: nextTier === 'b' ? 1 : undefined,
                        children: [],
                      };
                      setTitles((prev) => addChildById(prev, selectedNode.id, child));
                      setExpanded((p) => ({ ...p, [selectedNode.id]: true }));
                      setSelectedId(childId);
                      markDirty(true);
                    }}
                    className="ck3-btn-secondary text-xs py-1"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#d4af37]" /> 添加下级 (
                    {TIER_META[selectedNode.tier].next!.toUpperCase()})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTitles((prev) => deleteNodeById(prev, selectedNode.id));
                    setSelectedId('');
                    markDirty(true);
                  }}
                  className="ck3-btn-danger text-xs py-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> 删除
                </button>
              </div>
            </div>

            <div className="ck3-panel p-4 space-y-3">
              <h3 className="ck3-section-title">头衔属性</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="ck3-label">头衔 ID (如 e_china, c_beijing)</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    value={selectedNode.id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTitles((prev) =>
                        updateNodeById(prev, selectedNode.id, (n) => ({ ...n, id: nextId }))
                      );
                      setSelectedId(nextId);
                      markDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="ck3-label">层级 (tier)</label>
                  <select
                    className="ck3-select w-full text-xs"
                    value={selectedNode.tier}
                    onChange={(e) => {
                      const tier = e.target.value as TitleTier;
                      setTitles((prev) =>
                        updateNodeById(prev, selectedNode.id, (n) => ({ ...n, tier }))
                      );
                      markDirty(true);
                    }}
                  >
                    {(['h', 'e', 'k', 'd', 'c', 'b'] as TitleTier[]).map((t) => (
                      <option key={t} value={t}>
                        {TIER_META[t].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ck3-label">法理首都 (capital)</label>
                  <input
                    type="text"
                    className="ck3-input font-mono text-xs"
                    placeholder="如 c_byzantion"
                    value={selectedNode.capital ?? ''}
                    onChange={(e) => {
                      const capital = e.target.value || undefined;
                      setTitles((prev) =>
                        updateNodeById(prev, selectedNode.id, (n) => ({ ...n, capital }))
                      );
                      markDirty(true);
                    }}
                  />
                </div>
                <div>
                  <label className="ck3-label">关联省份 ID (province，男爵领 b_)</label>
                  <input
                    type="number"
                    className="ck3-input font-mono text-xs"
                    placeholder="例如 496"
                    value={selectedNode.province ?? ''}
                    onChange={(e) => {
                      const province =
                        e.target.value === '' ? undefined : Number(e.target.value);
                      setTitles((prev) =>
                        updateNodeById(prev, selectedNode.id, (n) => ({ ...n, province }))
                      );
                      markDirty(true);
                    }}
                  />
                </div>
              </div>

              {/* RGB Color */}
              <div>
                <label className="ck3-label">地图色块 RGB (color)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    className="w-10 h-8 rounded border border-[#2a3142] bg-[#10131a] cursor-pointer"
                    value={rgbToHex(selectedNode.color)}
                    onChange={(e) => {
                      const rgb = hexToRgb(e.target.value);
                      setTitles((prev) =>
                        updateNodeById(prev, selectedNode.id, (n) => ({ ...n, color: rgb }))
                      );
                      markDirty(true);
                    }}
                  />
                  {[0, 1, 2].map((ch) => (
                    <input
                      key={ch}
                      type="number"
                      min={0}
                      max={255}
                      className="ck3-input font-mono text-xs w-20 text-center"
                      placeholder={['R', 'G', 'B'][ch]}
                      value={selectedNode.color?.[ch] ?? ''}
                      onChange={(e) => {
                        const base: [number, number, number] = selectedNode.color
                          ? [...selectedNode.color]
                          : [180, 140, 60];
                        base[ch] = Math.max(0, Math.min(255, Number(e.target.value) || 0));
                        setTitles((prev) =>
                          updateNodeById(prev, selectedNode.id, (n) => ({ ...n, color: base }))
                        );
                        markDirty(true);
                      }}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setTitles((prev) =>
                        updateNodeById(prev, selectedNode.id, (n) => ({ ...n, color: undefined }))
                      );
                      markDirty(true);
                    }}
                    className="ck3-btn-ghost text-xs"
                  >
                    清除颜色
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                {(
                  [
                    ['definiteForm', '定冠词 (definite_form)'],
                    ['canBeNamedAfterDynasty', '可用宗族命名'],
                    ['landless', '无地头衔 (landless)'],
                  ] as const
                ).map(([prop, label]) => (
                  <label
                    key={prop}
                    className="inline-flex items-center gap-2 text-xs bg-[#11151e] border border-[#2a3142] rounded-md px-3 py-1.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={!!selectedNode[prop]}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setTitles((prev) =>
                          updateNodeById(prev, selectedNode.id, (n) => ({
                            ...n,
                            [prop]: checked,
                          }))
                        );
                        markDirty(true);
                      }}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            <div className="ck3-panel p-4 space-y-2">
              <label className="ck3-label">
                保留原始扩展块 (extraRaw — 如 cultural_names, can_create, ai_primary_priority)
              </label>
              <textarea
                rows={7}
                className="ck3-textarea"
                value={selectedNode.extraRaw ?? ''}
                onChange={(e) => {
                  const extraRaw = e.target.value;
                  setTitles((prev) =>
                    updateNodeById(prev, selectedNode.id, (n) => ({ ...n, extraRaw }))
                  );
                  markDirty(true);
                }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Right: Live script preview */}
      <div className="w-80 xl:w-96 shrink-0 h-full">
        <ScriptPreviewPanel
          title="头衔块脚本预览"
          script={selectedNode ? previewTitleNode(selectedNode) : ''}
          issues={issues}
          onCopy={() => toast.info('已复制头衔脚本')}
        />
      </div>

      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">新建头衔文件</h3>
            <div>
              <label className="ck3-label">文件名 (位于 common/landed_titles/)</label>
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
