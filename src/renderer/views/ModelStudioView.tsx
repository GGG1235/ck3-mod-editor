import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Copy,
  Download,
  Dna,
  FileCode2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  AlertTriangle,
  Bone,
  MapPin,
  Layers,
  Code2,
  Eye,
  X,
} from 'lucide-react';
import type {
  AssetEntityEntry,
  AssetFileData,
  AssetPdxMeshEntry,
  DnaEntry,
  DnaFileData,
  DnaGeneValue,
  ModelFileEntry,
  PdxMeshData,
  SaveEntitiesResult,
} from '../../shared/types';
import { serializeAssetFile, toByteSlider } from '../../core/models/assetAndDna';
import type { MeshDisplayMode } from '../components/MeshViewport3D';
import { readMeshSettings, textureKeys } from '../utils/meshSettings';

const MeshViewport3D = React.lazy(async () => ({
  default: (await import('../components/MeshViewport3D')).MeshViewport3D,
}));

export interface ModelStudioViewProps {
  modPath: string;
  onDirtyChange?: (dirty: boolean) => void;
  onRegisterSave?: (save: (() => Promise<void>) | null) => void;
  onNotify?: (type: 'success' | 'error' | 'info' | 'warning', message: string) => void;
}

type StudioTab = 'mesh' | 'asset' | 'dna';
type SourceFilter = 'all' | 'mod' | 'vanilla';
const pageSize = 150;

// Helper: extract/replace default_state inside entity extraRaw
function extractQuotedOrBareField(raw: string | undefined, key: string): string {
  if (!raw) return '';
  const re = new RegExp(`\\b${key}\\s*=\\s*"?([^"\\s}\\r\\n]+)"?`);
  const m = raw.match(re);
  return m ? m[1] : '';
}

function upsertFieldInRaw(raw: string | undefined, key: string, value: string, quote = true): string {
  const base = (raw || '').trim();
  const formatted = quote ? `${key} = "${value}"` : `${key} = ${value}`;
  const re = new RegExp(`\\b${key}\\s*=\\s*"?[^"\\s}\\r\\n]+"?`);
  if (!value.trim()) {
    return base
      .replace(new RegExp(`^\\s*${key}\\s*=\\s*"?[^"\\s}\\r\\n]+"?\\s*$`, 'gm'), '')
      .trim();
  }
  if (re.test(base)) {
    return base.replace(re, formatted);
  }
  return base ? `${base}\n${formatted}` : formatted;
}

function MeshSettingsFields({ raw, onChange }: { raw?: string; onChange: (value: string) => void }) {
  const { groups, errors } = useMemo(() => readMeshSettings(raw), [raw]);
  const [selection, setSelection] = useState(0);
  const selected = Math.min(selection, groups.length - 1);
  const group = groups[selected];
  if (errors.length) {
    return <p className="text-xs text-amber-300">请先修复下方高级字段第 {errors[0].line} 行的语法错误，再编辑贴图。</p>;
  }
  return (
    <div className="space-y-2">
      <label className="ck3-label">
        贴图设置
        <select
          className="ck3-select mt-1 font-mono text-xs w-full"
          value={selected}
          disabled={groups.length === 1}
          onChange={(event) => setSelection(Number(event.target.value))}
        >
          {groups.map((item, i) => (
            <option key={i} value={i}>
              {item.exists
                ? `meshsettings #${i + 1} · ${item.name ?? '未命名'} · index = ${item.index ?? '0'}`
                : item.direct ? 'pdxmesh 直属贴图' : '填写贴图后创建 meshsettings'}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {textureKeys.map((key) => (
          <label key={key} className="ck3-label">
            {key}
            <input
              type="text"
              value={group.texture(key)}
              onChange={(event) => onChange(group.setTexture(key, event.target.value))}
              className="ck3-input mt-1 font-mono text-xs"
              placeholder={key === 'texture_specular' ? 'xxx_properties.dds' : `xxx_${key.slice(8)}.dds`}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

function isColorGene(gene: DnaGeneValue): boolean {
  return /^\d+$/.test(gene.template);
}

async function saveWithConfirmation(save: (overwrite: boolean) => Promise<SaveEntitiesResult>) {
  const result = await save(false);
  if (result.issues.some((issue) => issue.code === 'MODEL_FILE_CHANGED')) {
    if (!window.confirm(`Mod 中的 ${result.relativePath} 已有不同内容。是否先备份该文件，再用当前编辑内容覆盖？`)) return;
    return save(true);
  }
  return result;
}

function dnaColorSwatch(gene: DnaGeneValue): string {
  const name = gene.gene.toLowerCase();
  // Core encodes CK3 color genes as 4 bytes: { template(X), value(Y), secondaryTemplate(recX), secondaryValue(recY) }
  const xByte = toByteSlider(Number(gene.template));
  const yByte = toByteSlider(gene.value);
  if (name.includes('skin')) {
    const h = 18 + (xByte / 255) * 18;
    const s = 22 + (yByte / 255) * 42;
    const l = 86 - (yByte / 255) * 60;
    return `hsl(${h.toFixed(0)}, ${s.toFixed(0)}%, ${l.toFixed(0)}%)`;
  }
  if (name.includes('hair')) {
    const h = 16 + (xByte / 255) * 32;
    const s = 15 + (xByte / 255) * 65;
    const l = 12 + (1 - yByte / 255) * 58;
    return `hsl(${h.toFixed(0)}, ${s.toFixed(0)}%, ${l.toFixed(0)}%)`;
  }
  const h = (xByte / 255) * 360;
  const s = 30 + (yByte / 255) * 60;
  return `hsl(${h.toFixed(0)}, ${s.toFixed(0)}%, 48%)`;
}

export const ModelStudioView: React.FC<ModelStudioViewProps> = ({ modPath, onNotify, onDirtyChange, onRegisterSave }) => {
  const notify = useCallback(
    (type: 'success' | 'error' | 'info' | 'warning', message: string) => {
      onNotify?.(type, message);
    },
    [onNotify]
  );

  const [activeTab, setActiveTab] = useState<StudioTab>('mesh');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [fileSearch, setFileSearch] = useState('');
  const [page, setPage] = useState(0);
  const [files, setFiles] = useState<ModelFileEntry[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const listRequest = useRef(0);
  const [listRevision, setListRevision] = useState(0);

  // ---- TAB 1: .mesh ----
  const [selectedMeshEntry, setSelectedMeshEntry] = useState<ModelFileEntry | null>(null);
  const [meshData, setMeshData] = useState<PdxMeshData | null>(null);
  const [loadingMesh, setLoadingMesh] = useState(false);
  const [exportingObj, setExportingObj] = useState(false);
  const [viewportMode, setViewportMode] = useState<MeshDisplayMode>('textured');

  // ---- TAB 2: .asset ----
  const [selectedAssetEntry, setSelectedAssetEntry] = useState<ModelFileEntry | null>(null);
  const [assetData, setAssetData] = useState<AssetFileData | null>(null);
  const [loadingAsset, setLoadingAsset] = useState(false);
  const [savingAsset, setSavingAsset] = useState(false);
  const [showRawAsset, setShowRawAsset] = useState(false);

  // ---- TAB 3: DNA ----
  const [selectedDnaEntry, setSelectedDnaEntry] = useState<ModelFileEntry | null>(null);
  const [dnaData, setDnaData] = useState<DnaFileData | null>(null);
  const [loadingDna, setLoadingDna] = useState(false);
  const [savingDna, setSavingDna] = useState(false);
  const [selectedDnaIndex, setSelectedDnaIndex] = useState<number>(0);
  const [dnaEntrySearch, setDnaEntrySearch] = useState('');
  const [geneSearch, setGeneSearch] = useState('');
  const [savedAsset, setSavedAsset] = useState<AssetFileData | null>(null);
  const [savedDna, setSavedDna] = useState<DnaFileData | null>(null);
  const assetDirty = assetData !== savedAsset;
  const dnaDirty = dnaData !== savedDna;
  const canWrite = Boolean(modPath.trim());
  const busy = loadingAsset || savingAsset || loadingDna || savingDna || loadingMesh;
  const canSaveAsset = canWrite && assetDirty && !busy && !assetData?.issues.some(issue => issue.severity === 'error');
  const canSaveDna = canWrite && dnaDirty && !busy && !dnaData?.issues.some(issue => issue.severity === 'error');
  useEffect(() => {
    onDirtyChange?.(assetDirty || dnaDirty);
  }, [assetDirty, dnaDirty, onDirtyChange]);
  const assetPreview = useMemo(() =>
    showRawAsset && assetData ? (assetDirty ? serializeAssetFile(assetData) : assetData.rawContent) : '',
    [showRawAsset, assetData, assetDirty]);

  // Load file list when tab / filter / search changes
  useEffect(() => { setPage(0); }, [activeTab, sourceFilter, fileSearch]);
  const fetchFiles = useCallback(async () => {
    const request = ++listRequest.current;
    setLoadingFiles(true);
    try {
      const list = await window.ck3Api.listModelFiles({
        modPath,
        source: sourceFilter,
        kind: activeTab,
        search: fileSearch.trim() || undefined,
        offset: page * pageSize,
        limit: pageSize + 1,
      });
      if (request === listRequest.current) setFiles(list);
    } catch (err) {
      notify('error', `列出文件失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (request === listRequest.current) setLoadingFiles(false);
    }
  }, [modPath, sourceFilter, activeTab, fileSearch, page, notify]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchFiles();
    }, 180);
    return () => {
      window.clearTimeout(timer);
      listRequest.current++;
    };
  }, [fetchFiles, listRevision]);

  // Select .mesh
  const handleSelectMesh = async (entry: ModelFileEntry) => {
    setSelectedMeshEntry(entry);
    setLoadingMesh(true);
    setMeshData(null);
    try {
      const parsed = await window.ck3Api.parsePdxMesh(entry.relativePath, entry.source, modPath);
      setMeshData(parsed);
      if (parsed.diffuseDataUrl) {
        setViewportMode('textured');
      } else {
        setViewportMode('solid');
      }
    } catch (err) {
      notify('error', `解析 .mesh 失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingMesh(false);
    }
  };

  const handleExportObj = async () => {
    if (!selectedMeshEntry) return;
    setExportingObj(true);
    try {
      const res = await window.ck3Api.exportMeshToObj({
        filePath: selectedMeshEntry.relativePath,
        source: selectedMeshEntry.source,
        modPath,
      });
      if (res.success) {
        notify(
          'success',
          res.savedPath
            ? `已导出 OBJ (${res.vertexCount} 顶点 / ${res.triangleCount} 三角面): ${res.savedPath}`
            : `导出成功 (${res.vertexCount} 顶点)`
        );
      } else {
        notify('info', res.message || '已取消导出');
      }
    } catch (err) {
      notify('error', `导出 OBJ 失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExportingObj(false);
    }
  };

  const handleCopyVanillaToMod = async (entry: ModelFileEntry) => {
    if (entry.source !== 'vanilla' || !canWrite) return;
    try {
      const res = await window.ck3Api.copyVanillaToMod({
        vanillaRelativePath: entry.relativePath,
        modPath,
        overwrite: false,
      });
      if (res.success) {
        notify('success', `已复制到 Mod: ${res.targetRelativePath}`);
        setListRevision((n) => n + 1);
      } else {
        notify('warning', res.message || '文件可能已存在');
      }
    } catch (err) {
      notify('error', `复制失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Select .asset
  const handleSelectAsset = async (entry: ModelFileEntry) => {
    if (assetDirty && !window.confirm('当前 .asset 有未保存的修改。要放弃修改并打开所选文件吗？')) return;
    setLoadingAsset(true);
    try {
      const parsed = await window.ck3Api.readAssetFile(entry.relativePath, entry.source, modPath);
      setSelectedAssetEntry(entry);
      setSavedAsset(parsed);
      setAssetData(parsed);
      if (parsed.issues.some((issue) => issue.severity === 'error')) {
        notify('warning', '原文件存在语法错误，请先在源码中修复后重新打开。');
      }
    } catch (err) {
      notify('error', `读取 .asset 失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingAsset(false);
    }
  };

  const handleSaveAsset = useCallback(async () => {
    if (!assetData || !selectedAssetEntry || !canSaveAsset) return;
    setSavingAsset(true);
    try {
      const res = await saveWithConfirmation((overwrite) => window.ck3Api.saveAssetFile({
        modPath,
        relativePath: assetData.relativePath,
        data: assetData,
        overwrite,
        backup: true,
      }));
      if (!res) return;
      if (res.success) {
        notify('success', `已保存 .asset 至 ${res.relativePath}`);
        setSelectedAssetEntry({ ...selectedAssetEntry, source: 'mod' });
        const saved = { ...assetData, source: 'mod' as const, rawContent: res.writtenContent, issues: res.issues };
        setAssetData(saved);
        setSavedAsset(saved);
        setListRevision((n) => n + 1);
      } else {
        notify('error', '保存 .asset 失败');
      }
    } catch (err) {
      notify('error', `保存 .asset 失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingAsset(false);
    }
  }, [assetData, selectedAssetEntry, canSaveAsset, modPath, notify]);

  const updateAssetMesh = (idx: number, patch: Partial<AssetPdxMeshEntry>) => {
    setAssetData((prev) => {
      if (!prev) return prev;
      const next = [...prev.meshes];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, meshes: next };
    });
  };

  const updateAssetEntity = (idx: number, patch: Partial<AssetEntityEntry>) => {
    setAssetData((prev) => {
      if (!prev) return prev;
      const next = [...prev.entities];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, entities: next };
    });
  };

  // Select DNA
  const handleSelectDna = async (entry: ModelFileEntry) => {
    if (dnaDirty && !window.confirm('当前 DNA 文件有未保存的修改。要放弃修改并打开所选文件吗？')) return;
    setLoadingDna(true);
    try {
      const parsed = await window.ck3Api.readDnaFile(entry.relativePath, entry.source, modPath);
      setSelectedDnaEntry(entry);
      setSelectedDnaIndex(0);
      setSavedDna(parsed);
      setDnaData(parsed);
      if (parsed.issues.some((issue) => issue.severity === 'error')) {
        notify('warning', '原文件存在语法错误，请先在源码中修复后重新打开。');
      }
    } catch (err) {
      notify('error', `读取 DNA 文件失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingDna(false);
    }
  };

  const handleSaveDna = useCallback(async () => {
    if (!dnaData || !selectedDnaEntry || !canSaveDna) return;
    setSavingDna(true);
    try {
      const res = await saveWithConfirmation((overwrite) => window.ck3Api.saveDnaFile({
        modPath,
        relativePath: dnaData.relativePath,
        entries: dnaData.entries,
        header: dnaData.header,
        extraRaw: dnaData.extraRaw,
        rawContent: dnaData.rawContent,
        overwrite,
        backup: true,
      }));
      if (!res) return;
      if (res.success) {
        notify('success', `已保存 ${res.entryCount} 条 DNA 数据至 ${res.relativePath}`);
        setSelectedDnaEntry({ ...selectedDnaEntry, source: 'mod' });
        const saved = { ...dnaData, source: 'mod' as const, rawContent: res.writtenContent, issues: res.issues };
        setDnaData(saved);
        setSavedDna(saved);
        setListRevision((n) => n + 1);
      } else {
        notify('error', '保存 DNA 文件失败');
      }
    } catch (err) {
      notify('error', `保存 DNA 文件失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSavingDna(false);
    }
  }, [dnaData, selectedDnaEntry, canSaveDna, modPath, notify]);

  useEffect(() => {
    onRegisterSave?.(activeTab === 'asset' && canSaveAsset ? handleSaveAsset
      : activeTab === 'dna' && canSaveDna ? handleSaveDna : null);
    return () => onRegisterSave?.(null);
  }, [activeTab, canSaveAsset, canSaveDna, handleSaveAsset, handleSaveDna, onRegisterSave]);

  const filteredDnaEntries = useMemo(() => {
    if (!dnaData) return [];
    const q = dnaEntrySearch.trim().toLowerCase();
    return dnaData.entries
      .map((entry, originalIndex) => ({ entry, originalIndex }))
      .filter(({ entry }) => !q || entry.id.toLowerCase().includes(q));
  }, [dnaData, dnaEntrySearch]);

  const currentDnaEntry: DnaEntry | null =
    dnaData && dnaData.entries[selectedDnaIndex] ? dnaData.entries[selectedDnaIndex] : null;
  const nextColorGene = ['hair_color', 'skin_color', 'eye_color'].find(
    (name) => !currentDnaEntry?.genes.some((gene) => gene.gene === name)
  );

  const updateCurrentDnaEntry = (updater: (entry: DnaEntry) => DnaEntry) => {
    setDnaData((prev) => {
      if (!prev || !prev.entries[selectedDnaIndex]) return prev;
      const next = [...prev.entries];
      next[selectedDnaIndex] = updater(next[selectedDnaIndex]);
      return { ...prev, entries: next };
    });
  };

  const handleAddDnaEntry = () => {
    if (!dnaData) return;
    const newId = `custom_dna_${dnaData.entries.length + 1}`;
    const entry: DnaEntry = {
      id: newId,
      enabled: true,
      type: 'male',
      genes: [
        { gene: 'hair_color', template: '64', value: 120, secondaryTemplate: '64', secondaryValue: 120 },
        { gene: 'skin_color', template: '96', value: 80, secondaryTemplate: '96', secondaryValue: 80 },
        { gene: 'eye_color', template: '140', value: 110, secondaryTemplate: '140', secondaryValue: 110 },
      ],
    };
    setDnaData((prev) => {
      if (!prev) return prev;
      return { ...prev, entries: [...prev.entries, entry] };
    });
    setSelectedDnaIndex(dnaData.entries.length);
  };

  const handleDuplicateDnaEntry = () => {
    if (!dnaData || !currentDnaEntry) return;
    const copy: DnaEntry = {
      ...currentDnaEntry,
      id: `${currentDnaEntry.id}_copy`,
      genes: currentDnaEntry.genes.map((g) => ({ ...g })),
    };
    setDnaData((prev) => {
      if (!prev) return prev;
      return { ...prev, entries: [...prev.entries, copy] };
    });
    setSelectedDnaIndex(dnaData.entries.length);
  };

  const handleRemoveDnaEntry = () => {
    if (!dnaData || !currentDnaEntry) return;
    setDnaData((prev) => {
      if (!prev) return prev;
      const next = prev.entries.filter((_, idx) => idx !== selectedDnaIndex);
      return { ...prev, entries: next };
    });
    setSelectedDnaIndex((i) => Math.max(0, i - 1));
  };

  const colorGenes = useMemo(() => {
    if (!currentDnaEntry) return [];
    return currentDnaEntry.genes
      .map((gene, idx) => ({ gene, idx }))
      .filter(({ gene }) => isColorGene(gene));
  }, [currentDnaEntry]);

  const morphGenes = useMemo(() => {
    if (!currentDnaEntry) return [];
    const q = geneSearch.trim().toLowerCase();
    return currentDnaEntry.genes
      .map((gene, idx) => ({ gene, idx }))
      .filter(({ gene }) => !isColorGene(gene))
      .filter(
        ({ gene }) =>
          !q ||
          gene.gene.toLowerCase().includes(q) ||
          gene.template.toLowerCase().includes(q)
      );
  }, [currentDnaEntry, geneSearch]);

  const handleSelectFileItem = (entry: ModelFileEntry) => {
    if (busy || entry.kind !== activeTab) return;
    if (activeTab === 'mesh') handleSelectMesh(entry);
    else if (activeTab === 'asset') handleSelectAsset(entry);
    else handleSelectDna(entry);
  };

  const activeEntry =
    activeTab === 'mesh'
      ? selectedMeshEntry
      : activeTab === 'asset'
        ? selectedAssetEntry
        : selectedDnaEntry;

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0f1117] text-[#e8e2d5]">
      {/* Header + 3 Sub-Tabs */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#2a3142] bg-[#171b24]">
        <div className="flex items-center gap-3">
          <Box className="w-4 h-4 text-[#d4af37]" />
          <h2 className="text-sm font-semibold">3D 模型与人物基因工坊</h2>
          <div className="inline-flex items-center gap-1 rounded-md border border-[#2a3142] bg-[#10131a] p-0.5 ml-2">
            <button
              type="button"
              onClick={() => setActiveTab('mesh')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
                activeTab === 'mesh'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D 模型预览 (.mesh)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('asset')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
                activeTab === 'asset'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              实体配置 (.asset){assetDirty && ' *'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dna')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
                activeTab === 'dna'
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
            >
              <Dna className="w-3.5 h-3.5" />
              人物基因 DNA{dnaDirty && ' *'}
            </button>
          </div>
        </div>

        {/* Context Action Buttons */}
        <div className="flex items-center gap-2">
          {!canWrite && <span className="text-xs text-amber-300">请先选择 Mod 才能复制或保存</span>}
          {activeTab === 'mesh' && selectedMeshEntry && (
            <>
              {canWrite && selectedMeshEntry.source === 'vanilla' && (
                <button
                  type="button"
                  onClick={() => handleCopyVanillaToMod(selectedMeshEntry)}
                  className="ck3-btn-secondary text-xs py-1 px-2.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  复制到当前 Mod
                </button>
              )}
              <button
                type="button"
                onClick={handleExportObj}
                disabled={exportingObj || !meshData}
                className="ck3-btn-gold text-xs py-1 px-3"
              >
                {exportingObj ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                导出 .obj (Blender)
              </button>
            </>
          )}
          {activeTab === 'asset' && assetData && (
            <>
              <button
                type="button"
                onClick={() => setShowRawAsset((v) => !v)}
                className="ck3-btn-secondary text-xs py-1 px-2.5"
              >
                <Code2 className="w-3.5 h-3.5" />
                {showRawAsset ? '返回可视化' : '查看源码'}
              </button>
              {canWrite && !assetDirty && selectedAssetEntry?.source === 'vanilla' && (
                <button
                  type="button"
                  onClick={() => handleCopyVanillaToMod(selectedAssetEntry)}
                  className="ck3-btn-secondary text-xs py-1 px-2.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  复制到当前 Mod
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveAsset}
                disabled={!canSaveAsset}
                className="ck3-btn-gold text-xs py-1 px-3"
              >
                {savingAsset ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                保存 .asset
              </button>
            </>
          )}
          {activeTab === 'dna' && dnaData && (
            <>
              {canWrite && !dnaDirty && selectedDnaEntry?.source === 'vanilla' && (
                <button
                  type="button"
                  onClick={() => handleCopyVanillaToMod(selectedDnaEntry)}
                  className="ck3-btn-secondary text-xs py-1 px-2.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  复制到当前 Mod
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveDna}
                disabled={!canSaveDna}
                className="ck3-btn-gold text-xs py-1 px-3"
              >
                {savingDna ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                保存 DNA
              </button>
            </>
          )}
        </div>
      </div>

      {/* Body Split */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left File Browser */}
        <aside className="w-72 shrink-0 border-r border-[#2a3142] bg-[#141821] flex flex-col min-h-0">
          <div className="shrink-0 p-2.5 space-y-2 border-b border-[#2a3142]">
            <div className="flex items-center gap-1">
              {(['all', 'mod', 'vanilla'] as SourceFilter[]).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={`flex-1 py-1 rounded text-[11px] font-medium transition-colors border ${
                    sourceFilter === src
                      ? 'bg-[#d4af37]/20 text-[#e8c962] border-[#d4af37]/40'
                      : 'bg-[#10131a] text-[#9aa3b2] border-[#2a3142] hover:text-[#e8e2d5]'
                  }`}
                >
                  {src === 'all' ? '全部' : src === 'mod' ? 'Mod' : '原版'}
                </button>
              ))}
              <button
                type="button"
                onClick={fetchFiles}
                className="p-1.5 rounded border border-[#2a3142] bg-[#10131a] text-[#9aa3b2] hover:text-[#e8e2d5]"
                title="刷新列表"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7d889e] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={fileSearch}
                onChange={(e) => setFileSearch(e.target.value)}
                placeholder="筛选文件名或路径..."
                className="ck3-input pl-8 py-1 text-xs"
              />
            </div>
          </div>

          {(page > 0 || files.length > pageSize) && <div className="flex items-center justify-between p-2 text-xs text-[#a7b3c7]">
            <button className="ck3-btn-ghost text-xs py-0.5" disabled={loadingFiles || page === 0}
              onClick={() => setPage(page - 1)}>上一页</button>
            第 {page + 1} 页
            <button className="ck3-btn-ghost text-xs py-0.5" disabled={loadingFiles || files.length <= pageSize}
              onClick={() => setPage(page + 1)}>下一页</button>
          </div>}
          <div key={page} className="flex-1 overflow-y-auto divide-y divide-[#1f2533]">
            {loadingFiles && files.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-xs text-[#7d889e] gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#d4af37]" />
                扫描中...
              </div>
            ) : files.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-[#7d889e]">
                未找到匹配的 {activeTab === 'mesh' ? '.mesh' : activeTab === 'asset' ? '.asset' : 'DNA'} 文件
              </div>
            ) : (
              files.slice(0, pageSize).map((entry) => {
                const isSelected = activeEntry?.relativePath === entry.relativePath && activeEntry.source === entry.source;
                return (
                  <button
                    key={`${entry.source}:${entry.relativePath}`}
                    type="button"
                    disabled={busy || entry.kind !== activeTab}
                    onClick={() => handleSelectFileItem(entry)}
                    className={`w-full text-left px-3 py-2 transition-colors ${
                      isSelected
                        ? 'bg-[#d4af37]/15 border-l-2 border-l-[#d4af37]'
                        : 'hover:bg-[#1e2433] border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-medium text-[#e8e2d5] truncate flex-1 font-mono">
                        {entry.name}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded border shrink-0 ${
                          entry.source === 'mod'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-[#232a3a] text-[#9aa3b2] border-[#343d52]'
                        }`}
                      >
                        {entry.source === 'mod' ? 'MOD' : '原版'}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#6f7a8f] truncate font-mono mt-0.5">
                      {entry.relativePath}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Workspace per Sub-Tab */}
        {activeTab === 'mesh' && (
          <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
            {/* 3D Viewport */}
            <div className="flex-1 min-w-0 p-3 relative flex flex-col">
              <div className="flex-1 min-h-0 relative">
                <React.Suspense fallback={<p className="p-3 text-xs">正在加载 3D 视口…</p>}>
                  <MeshViewport3D
                    mesh={meshData}
                    displayMode={viewportMode}
                    onDisplayModeChange={setViewportMode}
                  />
                </React.Suspense>
                {loadingMesh && (
                  <div className="absolute inset-0 rounded-lg bg-[#0f1117]/80 backdrop-blur-sm flex flex-col items-center justify-center z-20">
                    <Loader2 className="w-7 h-7 text-[#d4af37] animate-spin mb-2" />
                    <span className="text-xs text-[#e8e2d5]">正在解析二进制 PDX .mesh...</span>
                  </div>
                )}
              </div>
            </div>

            {/* Mesh Inspector */}
            <aside className="w-80 shrink-0 border-l border-[#2a3142] bg-[#171b24] flex flex-col min-h-0 overflow-hidden">
              <div className="shrink-0 px-3.5 py-2.5 border-b border-[#2a3142]">
                <h3 className="ck3-section-title">模型结构检查器</h3>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
                {!meshData ? (
                  <div className="text-center py-10 text-[#7d889e]">
                    选择左侧 `.mesh` 文件查看子网格、材质贴图、骨骼与挂点信息。
                  </div>
                ) : (
                  <>
                    <div className="ck3-card p-3 space-y-1.5">
                      <div className="font-mono text-[#e8c962] break-all text-[11px]">
                        {meshData.filePath}
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1.5 text-center">
                        <div className="rounded bg-[#10131a] p-1.5 border border-[#232a3a]">
                          <div className="text-[10px] text-[#7d889e]">顶点</div>
                          <div className="font-mono font-semibold text-[#e8e2d5]">
                            {meshData.vertexCount.toLocaleString()}
                          </div>
                        </div>
                        <div className="rounded bg-[#10131a] p-1.5 border border-[#232a3a]">
                          <div className="text-[10px] text-[#7d889e]">三角面</div>
                          <div className="font-mono font-semibold text-[#e8e2d5]">
                            {meshData.triangleCount.toLocaleString()}
                          </div>
                        </div>
                        <div className="rounded bg-[#10131a] p-1.5 border border-[#232a3a]">
                          <div className="text-[10px] text-[#7d889e]">版本</div>
                          <div className="font-mono font-semibold text-[#e8e2d5]">
                            {meshData.version || '-'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Diffuse texture preview */}
                    {meshData.diffuseDataUrl && (
                      <section className="space-y-1.5">
                        <h4 className="text-[11px] font-semibold text-[#d4af37] uppercase">漫反射贴图预览</h4>
                        <div className="rounded-md border border-[#2a3142] bg-[#0c0f16] p-2">
                          <img
                            src={meshData.diffuseDataUrl}
                            alt="diffuse texture"
                            className="w-full max-h-40 object-contain rounded"
                          />
                          {meshData.diffusePath && (
                            <div className="text-[10px] font-mono text-[#7d889e] truncate mt-1.5">
                              {meshData.diffusePath}
                            </div>
                          )}
                        </div>
                      </section>
                    )}

                    {/* Submeshes */}
                    <section className="space-y-2">
                      <h4 className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4af37] uppercase">
                        <Layers className="w-3.5 h-3.5" />
                        子网格 ({meshData.subMeshes.length})
                      </h4>
                      {meshData.subMeshes.map((sm, idx) => (
                        <div key={idx} className="ck3-card p-2.5 space-y-1 font-mono text-[10px]">
                          <div className="flex items-center justify-between text-[#e8e2d5] font-semibold">
                            <span className="truncate">{sm.name || `submesh_${idx}`}</span>
                            <span className="text-[#9aa3b2] shrink-0">
                              {Math.floor(sm.positions.length / 3)}v / {Math.floor(sm.indices.length / 3)}t
                            </span>
                          </div>
                          {sm.materialName && (
                            <div className="text-[#b4bccb]">材质: {sm.materialName}</div>
                          )}
                          {sm.diffuseTexture && (
                            <div className="text-emerald-300 truncate">diff: {sm.diffuseTexture}</div>
                          )}
                          {sm.normalTexture && (
                            <div className="text-sky-300 truncate">norm: {sm.normalTexture}</div>
                          )}
                          {sm.specularTexture && (
                            <div className="text-amber-300 truncate">spec: {sm.specularTexture}</div>
                          )}
                        </div>
                      ))}
                    </section>

                    {/* Bones */}
                    {meshData.bones.length > 0 && (
                      <section className="space-y-1.5">
                        <h4 className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4af37] uppercase">
                          <Bone className="w-3.5 h-3.5" />
                          骨骼 ({meshData.bones.length})
                        </h4>
                        <div className="max-h-36 overflow-y-auto rounded border border-[#2a3142] bg-[#10131a] p-2 flex flex-wrap gap-1">
                          {meshData.bones.map((bone, i) => (
                            <span key={i} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1b202b] text-[#b4bccb] border border-[#2a3142]">
                              {bone}
                            </span>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Locators */}
                    {meshData.locators.length > 0 && (
                      <section className="space-y-1.5">
                        <h4 className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4af37] uppercase">
                          <MapPin className="w-3.5 h-3.5" />
                          挂点 Locators ({meshData.locators.length})
                        </h4>
                        <div className="space-y-1">
                          {meshData.locators.map((loc, i) => (
                            <div key={i} className="rounded border border-[#2a3142] bg-[#10131a] px-2 py-1.5 font-mono text-[10px]">
                              <div className="text-[#e8c962]">{loc.name}</div>
                              {loc.position && (
                                <div className="text-[#7d889e]">
                                  pos: ({loc.position.map((n) => n.toFixed(2)).join(', ')})
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {meshData.warnings && meshData.warnings.length > 0 && (
                      <section className="rounded border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1">
                        <div className="flex items-center gap-1 text-amber-300 font-semibold text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5" /> 解析提示
                        </div>
                        {meshData.warnings.map((w, i) => (
                          <div key={i} className="text-[10px] text-amber-200/80 break-words">
                            • {w}
                          </div>
                        ))}
                      </section>
                    )}
                  </>
                )}
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'asset' && (
          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-4">
            {loadingAsset || savingAsset ? (
              <div className="flex items-center justify-center h-full text-sm text-[#9aa3b2] gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[#d4af37]" /> {savingAsset ? '正在保存…' : '读取 .asset 文件中…'}
              </div>
            ) : !assetData ? (
              <div className="flex flex-col items-center justify-center h-full text-center text-[#7d889e]">
                <FileCode2 className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm">选择左侧 `.asset` 文件编辑 <span className="font-mono text-[#e8c962]">pdxmesh</span> 与 <span className="font-mono text-[#e8c962]">entity</span> 配置</p>
              </div>
            ) : showRawAsset ? (
              <div className="space-y-2 h-full flex flex-col">
                <div className="flex items-center justify-between text-xs text-[#9aa3b2]">
                  <span className="font-mono">{assetData.relativePath}</span>
                  <span>{assetDirty ? '待保存源码预览' : '只读源码'}</span>
                </div>
                <textarea
                  readOnly
                  value={assetPreview}
                  className="ck3-textarea flex-1 min-h-[420px]"
                />
              </div>
            ) : (
              <div className="max-w-5xl mx-auto space-y-6">
                {/* File banner */}
                <div className="flex items-center justify-between ck3-panel px-4 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs text-[#e8c962] truncate">
                      {assetData.relativePath}
                    </span>
                    <span className={assetData.source === 'mod' ? 'ck3-badge-emerald' : 'ck3-badge-amber'}>
                      {assetData.source === 'mod' ? 'Mod' : '原版（保存将写入 Mod）'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9aa3b2]">
                    {assetData.meshes.length} pdxmesh · {assetData.entities.length} entity
                  </div>
                </div>

                {/* pdxmesh Section */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="ck3-section-title">pdxmesh 模型定义 ({assetData.meshes.length})</h3>
                    <button
                      type="button"
                      onClick={() =>
                        setAssetData((prev) =>
                          prev
                            ? {
                                ...prev,
                                meshes: [
                                  ...prev.meshes,
                                  { name: `new_mesh_${prev.meshes.length + 1}`, file: '', scale: 1.0 },
                                ],
                              }
                            : prev
                        )
                      }
                      className="ck3-btn-secondary text-xs py-1 px-2.5"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#d4af37]" /> 添加 pdxmesh
                    </button>
                  </div>
                  {assetData.meshes.map((m, idx) => {
                    return (
                      <div key={idx} className="ck3-card p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-mono text-[#e8c962] font-semibold">
                            pdxmesh #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAssetData((prev) =>
                                prev
                                  ? { ...prev, meshes: prev.meshes.filter((_, i) => i !== idx) }
                                  : prev
                              )
                            }
                            className="ck3-btn-danger py-1 px-2 text-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="ck3-label">name</label>
                            <input
                              type="text"
                              value={m.name}
                              onChange={(e) => updateAssetMesh(idx, { name: e.target.value })}
                              className="ck3-input font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="ck3-label">file (.mesh)</label>
                            <input
                              type="text"
                              value={m.file}
                              onChange={(e) => updateAssetMesh(idx, { file: e.target.value })}
                              className="ck3-input font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="ck3-label">scale</label>
                            <input
                              type="number"
                              step={0.05}
                              value={m.scale ?? ''}
                              onChange={(e) =>
                                updateAssetMesh(idx, {
                                  scale: e.target.value === '' ? undefined : Number(e.target.value),
                                })
                              }
                              className="ck3-input font-mono text-xs"
                              placeholder="1.0"
                            />
                          </div>
                        </div>
                        <MeshSettingsFields
                          key={assetData.relativePath + ':' + idx}
                          raw={m.extraRaw}
                          onChange={(extraRaw) => updateAssetMesh(idx, { extraRaw })}
                        />
                        <div>
                          <label className="ck3-label">高级/保留字段 (extraRaw)</label>
                          <textarea
                            rows={2}
                            value={m.extraRaw ?? ''}
                            onChange={(e) => updateAssetMesh(idx, { extraRaw: e.target.value })}
                            className="ck3-textarea text-[11px]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </section>

                {/* entity Section */}
                <section className="space-y-3 pt-2 border-t border-[#2a3142]">
                  <div className="flex items-center justify-between">
                    <h3 className="ck3-section-title">entity 实体定义 ({assetData.entities.length})</h3>
                    <button
                      type="button"
                      onClick={() =>
                        setAssetData((prev) =>
                          prev
                            ? {
                                ...prev,
                                entities: [
                                  ...prev.entities,
                                  {
                                    name: `new_entity_${prev.entities.length + 1}`,
                                    pdxmesh: prev.meshes[0]?.name || '',
                                    scale: 1.0,
                                    locators: [],
                                  },
                                ],
                              }
                            : prev
                        )
                      }
                      className="ck3-btn-secondary text-xs py-1 px-2.5"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#d4af37]" /> 添加 entity
                    </button>
                  </div>
                  {assetData.entities.map((ent, idx) => {
                    const defaultState = extractQuotedOrBareField(ent.extraRaw, 'default_state');
                    const locatorEntries = ent.locators ?? [];
                    return (
                      <div key={idx} className="ck3-card p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono text-[#e8c962] font-semibold">
                            entity #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAssetData((prev) =>
                                prev
                                  ? { ...prev, entities: prev.entities.filter((_, i) => i !== idx) }
                                  : prev
                              )
                            }
                            className="ck3-btn-danger py-1 px-2 text-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                          <div>
                            <label className="ck3-label">name</label>
                            <input
                              type="text"
                              value={ent.name}
                              onChange={(e) => updateAssetEntity(idx, { name: e.target.value })}
                              className="ck3-input font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="ck3-label">pdxmesh</label>
                            <input
                              type="text"
                              value={ent.pdxmesh ?? ''}
                              onChange={(e) => updateAssetEntity(idx, { pdxmesh: e.target.value })}
                              className="ck3-input font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="ck3-label">default_state</label>
                            <input
                              type="text"
                              value={defaultState}
                              onChange={(e) =>
                                updateAssetEntity(idx, {
                                  extraRaw: upsertFieldInRaw(
                                    ent.extraRaw,
                                    'default_state',
                                    e.target.value,
                                    true
                                  ),
                                })
                              }
                              className="ck3-input font-mono text-xs"
                              placeholder="idle"
                            />
                          </div>
                          <div>
                            <label className="ck3-label">scale</label>
                            <input
                              type="number"
                              step={0.05}
                              value={ent.scale ?? ''}
                              onChange={(e) =>
                                updateAssetEntity(idx, {
                                  scale: e.target.value === '' ? undefined : Number(e.target.value),
                                })
                              }
                              className="ck3-input font-mono text-xs"
                              placeholder="1.0"
                            />
                          </div>
                        </div>

                        {/* Locators key-value */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="ck3-label mb-0">locators ({locatorEntries.length})</label>
                            <button
                              type="button"
                              onClick={() =>
                                updateAssetEntity(idx, {
                                  locators: [...locatorEntries, { name: `locator_${locatorEntries.length + 1}` }],
                                })
                              }
                              className="text-[11px] text-[#e8c962] hover:underline"
                            >
                              + 添加挂点
                            </button>
                          </div>
                          {locatorEntries.map((loc, li) => (
                            <div key={li} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={loc.name}
                                onChange={(e) => {
                                  const next = [...locatorEntries];
                                  next[li] = { ...loc, name: e.target.value };
                                  updateAssetEntity(idx, { locators: next });
                                }}
                                className="ck3-input font-mono text-xs w-44"
                                placeholder="locator key"
                              />
                              <textarea
                                rows={2}
                                value={loc.extraRaw ?? ''}
                                onChange={(e) => {
                                  const next = [...locatorEntries];
                                  next[li] = { ...loc, extraRaw: e.target.value };
                                  updateAssetEntity(idx, { locators: next });
                                }}
                                className="ck3-textarea font-mono text-xs flex-1"
                                placeholder="position = { 0 0 0 }"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  updateAssetEntity(idx, { locators: locatorEntries.filter((_, i) => i !== li) });
                                }}
                                className="p-1 text-[#9aa3b2] hover:text-rose-400"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div>
                          <label className="ck3-label">高级/保留字段 (extraRaw)</label>
                          <textarea
                            rows={2}
                            value={ent.extraRaw ?? ''}
                            onChange={(e) => updateAssetEntity(idx, { extraRaw: e.target.value })}
                            className="ck3-textarea text-[11px]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </section>
              </div>
            )}
          </div>
        )}

        {activeTab === 'dna' && (
          <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
            {loadingDna || savingDna ? (
              <div className="flex-1 flex items-center justify-center text-sm text-[#9aa3b2] gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[#d4af37]" /> {savingDna ? '正在保存…' : '读取 DNA 数据中…'}
              </div>
            ) : !dnaData ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-[#7d889e]">
                <Dna className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm">选择左侧 <span className="font-mono text-[#e8c962]">common/dna_data</span> 文件以可视化编辑人物外貌基因</p>
              </div>
            ) : (
              <>
                {/* Middle DNA Entry List */}
                <div className="w-64 shrink-0 border-r border-[#2a3142] bg-[#171b24] flex flex-col min-h-0">
                  <div className="shrink-0 p-2.5 border-b border-[#2a3142] space-y-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleAddDnaEntry}
                        className="ck3-btn-secondary flex-1 text-[11px] py-1 px-2"
                        title="新建 DNA 条目"
                      >
                        <Plus className="w-3 h-3 text-[#d4af37]" /> 新建
                      </button>
                      <button
                        type="button"
                        onClick={handleDuplicateDnaEntry}
                        disabled={!currentDnaEntry}
                        className="ck3-btn-secondary flex-1 text-[11px] py-1 px-2"
                        title="复制当前 DNA 条目"
                      >
                        <Copy className="w-3 h-3" /> 复制
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveDnaEntry}
                        disabled={!currentDnaEntry}
                        className="ck3-btn-danger text-[11px] py-1 px-2"
                        title="删除当前 DNA 条目"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="relative">
                      <Search className="w-3 h-3 text-[#7d889e] absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={dnaEntrySearch}
                        onChange={(e) => setDnaEntrySearch(e.target.value)}
                        placeholder={`搜索 ${dnaData.entries.length} 条目...`}
                        className="ck3-input pl-7 py-1 text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-[#232a3a]">
                    {filteredDnaEntries.map(({ entry, originalIndex }) => (
                      <button
                        key={originalIndex}
                        type="button"
                        onClick={() => setSelectedDnaIndex(originalIndex)}
                        className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                          selectedDnaIndex === originalIndex
                            ? 'bg-[#d4af37]/15 text-[#e8c962] border-l-2 border-l-[#d4af37]'
                            : 'text-[#e8e2d5] hover:bg-[#232a3a] border-l-2 border-l-transparent'
                        }`}
                      >
                        <div className="font-mono truncate">{entry.id}</div>
                        <div className="text-[10px] text-[#7d889e] flex items-center justify-between mt-0.5">
                          <span>{entry.type || 'default'}</span>
                          <span>{entry.genes.length} 基因</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Right DNA Visual Editor */}
                <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-5">
                  {!currentDnaEntry ? (
                    <div className="text-center py-12 text-xs text-[#7d889e]">
                      请从左侧选择或新建一个 DNA 条目
                    </div>
                  ) : (
                    <>
                      {/* Entry Header */}
                      <div className="ck3-panel p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                        <div className="md:col-span-2">
                          <label className="ck3-label">DNA ID</label>
                          <input
                            type="text"
                            value={currentDnaEntry.id}
                            onChange={(e) =>
                              updateCurrentDnaEntry((ent) => ({ ...ent, id: e.target.value }))
                            }
                            className="ck3-input font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="ck3-label">类型 (type)</label>
                          <select
                            value={currentDnaEntry.type ?? ''}
                            onChange={(e) =>
                              updateCurrentDnaEntry((ent) => ({ ...ent, type: e.target.value || undefined }))
                            }
                            className="ck3-select w-full font-mono text-xs"
                          >
                            <option value="">未指定</option>
                            <option value="male">male (男性)</option>
                            <option value="female">female (女性)</option>
                            <option value="boy">boy</option>
                            <option value="girl">girl</option>
                          </select>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs text-[#e8e2d5] pb-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={currentDnaEntry.enabled !== false}
                            onChange={(e) =>
                              updateCurrentDnaEntry((ent) => ({
                                ...ent,
                                enabled: e.target.checked,
                              }))
                            }
                            className="accent-[#d4af37] w-4 h-4"
                          />
                          启用 (enabled)
                        </label>
                      </div>

                      {/* Color Genes */}
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="ck3-section-title">
                            发色 / 肤色 / 瞳色基因 ({colorGenes.length})
                          </h3>
                          <button
                            type="button"
                            disabled={!nextColorGene}
                            title={nextColorGene ? `添加 ${nextColorGene}` : '已包含全部三种颜色基因'}
                            onClick={() =>
                              nextColorGene && updateCurrentDnaEntry((ent) => ({
                                ...ent,
                                genes: [
                                  ...ent.genes,
                                  {
                                    gene: nextColorGene,
                                    template: '120',
                                    value: 128,
                                    secondaryTemplate: '120',
                                    secondaryValue: 128,
                                  },
                                ],
                              }))
                            }
                            className="text-[11px] text-[#e8c962] hover:underline disabled:opacity-50"
                          >
                            + 添加颜色基因
                          </button>
                        </div>
                        {colorGenes.length === 0 ? (
                          <div className="ck3-card p-3 text-xs text-[#7d889e]">
                            当前条目无独立颜色基因，点击右上角添加 `hair_color` / `skin_color` / `eye_color`。
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                            {colorGenes.map(({ gene, idx }) => {
                              const xDom = toByteSlider(Number(gene.template));
                              const yDom = toByteSlider(gene.value);
                              const xRec = toByteSlider(
                                gene.secondaryTemplate !== undefined
                                  ? Number(gene.secondaryTemplate)
                                  : xDom
                              );
                              const yRec = toByteSlider(gene.secondaryValue ?? yDom);
                              const swatch = dnaColorSwatch(gene);
                              return (
                                <div key={idx} className="ck3-card p-3 space-y-2.5">
                                  <div className="flex items-center gap-2.5">
                                    <div
                                      className="w-10 h-10 rounded-md border border-white/25 shadow-inner shrink-0"
                                      style={{ backgroundColor: swatch }}
                                      title="颜色近似预览"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <input
                                        type="text"
                                        value={gene.gene}
                                        onChange={(e) =>
                                          updateCurrentDnaEntry((ent) => {
                                            const next = [...ent.genes];
                                            next[idx] = { ...next[idx], gene: e.target.value };
                                            return { ...ent, genes: next };
                                          })
                                        }
                                        className="ck3-input py-0.5 text-xs font-mono font-semibold text-[#e8c962]"
                                        placeholder="hair_color / skin_color / eye_color"
                                      />
                                      <div className="text-[10px] font-mono text-[#7d889e] mt-1">
                                        {`{ ${xDom} ${yDom} ${xRec} ${yRec} }`}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCurrentDnaEntry((ent) => ({
                                          ...ent,
                                          genes: ent.genes.filter((_, gi) => gi !== idx),
                                        }))
                                      }
                                      className="p-1 text-[#9aa3b2] hover:text-rose-400"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="space-y-1.5 text-[11px]">
                                    <div className="flex items-center gap-2">
                                      <span className="w-14 text-[#9aa3b2]">主色 X</span>
                                      <input
                                        type="range"
                                        min={0}
                                        max={255}
                                        value={xDom}
                                        onChange={(e) =>
                                          updateCurrentDnaEntry((ent) => {
                                            const next = [...ent.genes];
                                            next[idx] = {
                                              ...next[idx],
                                              template: String(Math.round(Number(e.target.value))),
                                            };
                                            return { ...ent, genes: next };
                                          })
                                        }
                                        className="flex-1 accent-[#d4af37]"
                                      />
                                      <span className="font-mono text-[#e8e2d5] w-8 text-right">
                                        {xDom}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="w-14 text-[#9aa3b2]">主色 Y</span>
                                      <input
                                        type="range"
                                        min={0}
                                        max={255}
                                        value={yDom}
                                        onChange={(e) =>
                                          updateCurrentDnaEntry((ent) => {
                                            const next = [...ent.genes];
                                            next[idx] = {
                                              ...next[idx],
                                              value: Math.round(Number(e.target.value)),
                                            };
                                            return { ...ent, genes: next };
                                          })
                                        }
                                        className="flex-1 accent-[#d4af37]"
                                      />
                                      <span className="font-mono text-[#e8e2d5] w-8 text-right">
                                        {yDom}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="w-14 text-[#7d889e]">隐性 X</span>
                                      <input
                                        type="range"
                                        min={0}
                                        max={255}
                                        value={xRec}
                                        onChange={(e) =>
                                          updateCurrentDnaEntry((ent) => {
                                            const next = [...ent.genes];
                                            next[idx] = {
                                              ...next[idx],
                                              secondaryTemplate: String(
                                                Math.round(Number(e.target.value))
                                              ),
                                            };
                                            return { ...ent, genes: next };
                                          })
                                        }
                                        className="flex-1 accent-[#8c7224]"
                                      />
                                      <span className="font-mono text-[#9aa3b2] w-8 text-right">
                                        {xRec}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="w-14 text-[#7d889e]">隐性 Y</span>
                                      <input
                                        type="range"
                                        min={0}
                                        max={255}
                                        value={yRec}
                                        onChange={(e) =>
                                          updateCurrentDnaEntry((ent) => {
                                            const next = [...ent.genes];
                                            next[idx] = {
                                              ...next[idx],
                                              secondaryValue: Math.round(Number(e.target.value)),
                                            };
                                            return { ...ent, genes: next };
                                          })
                                        }
                                        className="flex-1 accent-[#8c7224]"
                                      />
                                      <span className="font-mono text-[#9aa3b2] w-8 text-right">
                                        {yRec}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>

                      {/* Morph / Facial Genes */}
                      <section className="space-y-2.5 pt-2 border-t border-[#2a3142]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="ck3-section-title">
                            面部与体格基因 ({morphGenes.length})
                          </h3>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={geneSearch}
                              onChange={(e) => setGeneSearch(e.target.value)}
                              placeholder="筛选基因名..."
                              className="ck3-input py-1 text-xs w-44"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentDnaEntry((ent) => ({
                                  ...ent,
                                  genes: [
                                    ...ent.genes,
                                    {
                                      gene: `gene_bs_custom_${ent.genes.length + 1}`,
                                      template: 'default',
                                      value: 128,
                                    },
                                  ],
                                }))
                              }
                              className="ck3-btn-secondary text-xs py-1 px-2.5"
                            >
                              <Plus className="w-3.5 h-3.5 text-[#d4af37]" /> 添加基因
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {morphGenes.map(({ gene, idx }) => {
                            const v = toByteSlider(gene.value);
                            return (
                              <div
                                key={idx}
                                className="ck3-card px-3 py-2 flex flex-wrap md:flex-nowrap items-center gap-2.5 text-xs"
                              >
                                <input
                                  type="text"
                                  value={gene.gene}
                                  onChange={(e) =>
                                    updateCurrentDnaEntry((ent) => {
                                      const next = [...ent.genes];
                                      next[idx] = { ...next[idx], gene: e.target.value };
                                      return { ...ent, genes: next };
                                    })
                                  }
                                  className="ck3-input py-1 font-mono text-[11px] w-48 shrink-0"
                                  placeholder="gene"
                                />
                                <input
                                  type="text"
                                  value={gene.template}
                                  onChange={(e) =>
                                    updateCurrentDnaEntry((ent) => {
                                      const next = [...ent.genes];
                                      next[idx] = { ...next[idx], template: e.target.value };
                                      return { ...ent, genes: next };
                                    })
                                  }
                                  className="ck3-input py-1 font-mono text-[11px] w-44 shrink-0"
                                  placeholder="template"
                                />
                                <input
                                  type="range"
                                  min={0}
                                  max={255}
                                  value={v}
                                  onChange={(e) =>
                                    updateCurrentDnaEntry((ent) => {
                                      const next = [...ent.genes];
                                      next[idx] = {
                                        ...next[idx],
                                        value: toByteSlider(Number(e.target.value)),
                                      };
                                      return { ...ent, genes: next };
                                    })
                                  }
                                  className="flex-1 min-w-[90px] accent-[#d4af37]"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  max={255}
                                  value={v}
                                  onChange={(e) =>
                                    updateCurrentDnaEntry((ent) => {
                                      const next = [...ent.genes];
                                      next[idx] = {
                                        ...next[idx],
                                        value: toByteSlider(Number(e.target.value)),
                                      };
                                      return { ...ent, genes: next };
                                    })
                                  }
                                  className="ck3-input py-1 font-mono text-[11px] w-16 text-right shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCurrentDnaEntry((ent) => ({
                                      ...ent,
                                      genes: ent.genes.filter((_, gi) => gi !== idx),
                                    }))
                                  }
                                  className="p-1 text-[#9aa3b2] hover:text-rose-400 shrink-0"
                                  title="删除基因"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* Raw Extra Block */}
                      <section className="pt-2 border-t border-[#2a3142]">
                        <label className="ck3-label flex items-center gap-1.5">
                          <Eye className="w-3.5 h-3.5 text-[#d4af37]" />
                          保留原始块 (extraRaw)
                        </label>
                        <textarea
                          rows={3}
                          value={currentDnaEntry.extraRaw ?? ''}
                          onChange={(e) =>
                            updateCurrentDnaEntry((ent) => ({ ...ent, extraRaw: e.target.value }))
                          }
                          className="ck3-textarea text-[11px]"
                          placeholder="未结构化字段将原样保留于此"
                        />
                      </section>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ModelStudioView;
