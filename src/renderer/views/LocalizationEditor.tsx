import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FilePlus,
  Languages,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  LocalizationEntry,
  LocalizationFileListItem,
  ModSummary,
  ValidationIssue,
} from '@shared/types';
import { useToast } from '../components/ToastContext';
import { LOC_QUICK_TAGS, normalizeError, slugifyId } from '../utils/ck3Constants';

interface LocalizationEditorProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

type FilterMode = 'all' | 'missing_zh' | 'missing_en' | 'complete';

export const LocalizationEditor: React.FC<LocalizationEditorProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [zhFiles, setZhFiles] = useState<LocalizationFileListItem[]>([]);
  const [enFiles, setEnFiles] = useState<LocalizationFileListItem[]>([]);
  const [selectedZhFile, setSelectedZhFile] = useState('');
  const [selectedEnFile, setSelectedEnFile] = useState('');
  const [zhBom, setZhBom] = useState(true);
  const [enBom, setEnBom] = useState(true);
  const [zhEntries, setZhEntries] = useState<LocalizationEntry[]>([]);
  const [enEntries, setEnEntries] = useState<LocalizationEntry[]>([]);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [newKey, setNewKey] = useState('');
  const [newFileModal, setNewFileModal] = useState(false);
  const [newFileSlug, setNewFileSlug] = useState('my_mod');

  // Track last focused input for quick tag insertion
  const activeInputRef = useRef<{
    lang: 'zh' | 'en';
    key: string;
    el: HTMLInputElement | HTMLTextAreaElement;
  } | null>(null);

  const markDirty = useCallback((v: boolean) => onDirtyChange(v), [onDirtyChange]);

  const loadFiles = useCallback(async () => {
    if (!activeMod) return;
    try {
      const [zh, en] = await Promise.all([
        window.ck3Api.listLocalizationFiles(activeMod.directoryPath, 'simp_chinese'),
        window.ck3Api.listLocalizationFiles(activeMod.directoryPath, 'english'),
      ]);
      setZhFiles(zh);
      setEnFiles(en);
      if (zh.length > 0 && !zh.some((f) => f.relativePath === selectedZhFile)) {
        setSelectedZhFile(zh[0].relativePath);
      } else if (zh.length === 0) {
        setSelectedZhFile('');
        setZhEntries([]);
      }
      if (en.length > 0 && !en.some((f) => f.relativePath === selectedEnFile)) {
        setSelectedEnFile(en[0].relativePath);
      } else if (en.length === 0) {
        setSelectedEnFile('');
        setEnEntries([]);
      }
      markDirty(false);
    } catch (err) {
      toast.error('加载本地化文件列表失败', normalizeError(err));
    }
  }, [activeMod, markDirty, selectedEnFile, selectedZhFile, toast]);

  useEffect(() => {
    loadFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  useEffect(() => {
    if (!activeMod || !selectedZhFile) return;
    window.ck3Api
      .readLocalization(activeMod.directoryPath, selectedZhFile)
      .then((doc) => {
        setZhEntries(doc.entries);
        setZhBom(doc.hasBom);
        setIssues((prev) => [
          ...prev.filter((i) => !i.filePath?.includes('simp_chinese')),
          ...(doc.issues ?? []),
        ]);
      })
      .catch((err) => toast.error('读取中文本地化失败', normalizeError(err)));
  }, [activeMod, selectedZhFile, toast]);

  useEffect(() => {
    if (!activeMod || !selectedEnFile) return;
    window.ck3Api
      .readLocalization(activeMod.directoryPath, selectedEnFile)
      .then((doc) => {
        setEnEntries(doc.entries);
        setEnBom(doc.hasBom);
      })
      .catch((err) => toast.error('读取英文本地化失败', normalizeError(err)));
  }, [activeMod, selectedEnFile, toast]);

  const mergedRows = useMemo(() => {
    const order: string[] = [];
    const seen = new Set<string>();
    const zhMap = new Map<string, LocalizationEntry>();
    const enMap = new Map<string, LocalizationEntry>();

    for (const e of zhEntries) {
      zhMap.set(e.key, e);
      if (!seen.has(e.key)) {
        seen.add(e.key);
        order.push(e.key);
      }
    }
    for (const e of enEntries) {
      enMap.set(e.key, e);
      if (!seen.has(e.key)) {
        seen.add(e.key);
        order.push(e.key);
      }
    }

    return order.map((key) => ({
      key,
      version: zhMap.get(key)?.version ?? enMap.get(key)?.version ?? 0,
      zh: zhMap.get(key)?.value ?? '',
      en: enMap.get(key)?.value ?? '',
    }));
  }, [zhEntries, enEntries]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedRows.filter((r) => {
      if (filterMode === 'missing_zh' && r.zh.trim() !== '') return false;
      if (filterMode === 'missing_en' && r.en.trim() !== '') return false;
      if (filterMode === 'complete' && (r.zh.trim() === '' || r.en.trim() === '')) return false;
      if (
        q &&
        !r.key.toLowerCase().includes(q) &&
        !r.zh.toLowerCase().includes(q) &&
        !r.en.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [mergedRows, search, filterMode]);

  const setCellValue = (lang: 'zh' | 'en', key: string, value: string) => {
    const setter = lang === 'zh' ? setZhEntries : setEnEntries;
    setter((prev) => {
      const idx = prev.findIndex((e) => e.key === key);
      if (idx >= 0) {
        return prev.map((e, i) => (i === idx ? { ...e, value } : e));
      }
      return [...prev, { key, version: 0, value }];
    });
    markDirty(true);
  };

  const setCellVersion = (key: string, version: number) => {
    setZhEntries((prev) => prev.map((e) => (e.key === key ? { ...e, version } : e)));
    setEnEntries((prev) => prev.map((e) => (e.key === key ? { ...e, version } : e)));
    markDirty(true);
  };

  const handleDeleteRow = (key: string) => {
    setZhEntries((prev) => prev.filter((e) => e.key !== key));
    setEnEntries((prev) => prev.filter((e) => e.key !== key));
    markDirty(true);
  };

  const handleAddRow = () => {
    const k = newKey.trim();
    if (!k) return;
    if (mergedRows.some((r) => r.key === k)) {
      toast.warning('该 Key 已存在', k);
      return;
    }
    setZhEntries((prev) => [...prev, { key: k, version: 0, value: '' }]);
    setEnEntries((prev) => [...prev, { key: k, version: 0, value: '' }]);
    setNewKey('');
    markDirty(true);
  };

  const handleInsertTag = (tag: string) => {
    const active = activeInputRef.current;
    if (!active) {
      toast.info('请先点击一个中文或英文翻译输入框');
      return;
    }
    const { el, lang, key } = active;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const updated = el.value.slice(0, start) + tag + el.value.slice(end);
    setCellValue(lang, key, updated);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + tag.length, start + tag.length);
    });
  };

  const handleSave = useCallback(async () => {
    if (!activeMod) return;
    try {
      const slug = slugifyId(activeMod.id, 'mod');
      const targetZh = selectedZhFile || `localization/simp_chinese/${slug}_l_simp_chinese.yml`;
      const targetEn = selectedEnFile || `localization/english/${slug}_l_english.yml`;

      const [resZh, resEn] = await Promise.all([
        window.ck3Api.saveLocalization({
          modPath: activeMod.directoryPath,
          relativePath: targetZh,
          language: 'simp_chinese',
          entries: zhEntries,
          headerKey: 'l_simp_chinese',
          backup: true,
        }),
        window.ck3Api.saveLocalization({
          modPath: activeMod.directoryPath,
          relativePath: targetEn,
          language: 'english',
          entries: enEntries,
          headerKey: 'l_english',
          backup: true,
        }),
      ]);
      setZhBom(resZh.hasBom);
      setEnBom(resEn.hasBom);
      setIssues([...(resZh.issues ?? []), ...(resEn.issues ?? [])]);
      if (!selectedZhFile) setSelectedZhFile(targetZh);
      if (!selectedEnFile) setSelectedEnFile(targetEn);
      markDirty(false);
      onModChanged();
      toast.success(
        '已以 UTF-8 BOM 保存双语本地化',
        `中文 ${resZh.entryCount} 条 · 英文 ${resEn.entryCount} 条`
      );
    } catch (err) {
      toast.error('保存本地化失败', normalizeError(err));
    }
  }, [activeMod, selectedZhFile, selectedEnFile, zhEntries, enEntries, markDirty, onModChanged, toast]);

  useEffect(() => {
    onRegisterSave(activeMod ? handleSave : null);
    return () => onRegisterSave(null);
  }, [activeMod, handleSave, onRegisterSave]);

  const handleCreatePair = async () => {
    if (!activeMod || !newFileSlug.trim()) return;
    const slug = slugifyId(newFileSlug, 'mod');
    const relZh = `localization/simp_chinese/${slug}_l_simp_chinese.yml`;
    const relEn = `localization/english/${slug}_l_english.yml`;
    try {
      await Promise.all([
        window.ck3Api.saveLocalization({
          modPath: activeMod.directoryPath,
          relativePath: relZh,
          language: 'simp_chinese',
          entries: [{ key: `${slug}_example`, version: 0, value: '示例词条' }],
          headerKey: 'l_simp_chinese',
        }),
        window.ck3Api.saveLocalization({
          modPath: activeMod.directoryPath,
          relativePath: relEn,
          language: 'english',
          entries: [{ key: `${slug}_example`, version: 0, value: 'Example Entry' }],
          headerKey: 'l_english',
        }),
      ]);
      setNewFileModal(false);
      await loadFiles();
      setSelectedZhFile(relZh);
      setSelectedEnFile(relEn);
      onModChanged();
      toast.success('已创建中英双语本地化文件', slug);
    } catch (err) {
      toast.error('创建本地化文件失败', normalizeError(err));
    }
  };

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  const missingZhCount = mergedRows.filter((r) => r.zh.trim() === '').length;
  const missingEnCount = mergedRows.filter((r) => r.en.trim() === '').length;

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#0f1117]">
      {/* File & BOM Status Header */}
      <div className="p-3 border-b border-[#2a3142] bg-[#141821] space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Languages className="w-4 h-4 text-[#d4af37]" />
            <span className="text-xs font-semibold text-[#e8e2d5]">简体中文:</span>
            <select
              className="ck3-select text-xs font-mono py-1"
              value={selectedZhFile}
              onChange={(e) => setSelectedZhFile(e.target.value)}
            >
              {zhFiles.length === 0 && <option value="">（将自动新建）</option>}
              {zhFiles.map((f) => (
                <option key={f.relativePath} value={f.relativePath}>
                  {f.fileName}
                </option>
              ))}
            </select>
            <span className={zhBom ? 'ck3-badge-emerald' : 'ck3-badge-amber'}>
              {zhBom ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
              {zhBom ? 'UTF-8 BOM' : '保存时将自动补 BOM'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-[#e8e2d5]">English:</span>
            <select
              className="ck3-select text-xs font-mono py-1"
              value={selectedEnFile}
              onChange={(e) => setSelectedEnFile(e.target.value)}
            >
              {enFiles.length === 0 && <option value="">（将自动新建）</option>}
              {enFiles.map((f) => (
                <option key={f.relativePath} value={f.relativePath}>
                  {f.fileName}
                </option>
              ))}
            </select>
            <span className={enBom ? 'ck3-badge-emerald' : 'ck3-badge-amber'}>
              {enBom ? 'UTF-8 BOM' : '待补 BOM'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setNewFileSlug(slugifyId(activeMod.id, 'my_mod'));
              setNewFileModal(true);
            }}
            className="ck3-btn-secondary text-xs py-1 ml-auto"
          >
            <FilePlus className="w-3.5 h-3.5 text-[#d4af37]" /> 新建双语文件
          </button>
        </div>

        {/* Search, Filter Pills & Add Key */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-8 py-1 text-xs"
              placeholder="搜索 Key / 中文 / English..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-1 bg-[#0f1117] p-0.5 rounded-md border border-[#2a3142]">
            {(
              [
                ['all', `全部 (${mergedRows.length})`],
                ['missing_zh', `缺中文 (${missingZhCount})`],
                ['missing_en', `缺英文 (${missingEnCount})`],
                ['complete', '已完整'],
              ] as Array<[FilterMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                  filterMode === mode
                    ? 'bg-[#d4af37]/20 text-[#e8c962]'
                    : 'text-[#8a94a6] hover:text-[#e8e2d5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <input
              type="text"
              className="ck3-input font-mono text-xs py-1 w-48"
              placeholder="新词条 Key..."
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddRow()}
            />
            <button type="button" onClick={handleAddRow} className="ck3-btn-gold text-xs py-1">
              <Plus className="w-3.5 h-3.5" /> 新增词条
            </button>
          </div>
        </div>

        {/* Quick-insert CK3 tags */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <span className="text-[10px] text-[#7c879c] mr-1">快捷插入 CK3 标签:</span>
          {LOC_QUICK_TAGS.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => handleInsertTag(t.insert)}
              title={`${t.desc} — ${t.insert}`}
              className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#1c2230] border border-[#2a3142] text-[#d4af37] hover:bg-[#272f42] transition-colors"
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {issues.length > 0 && (
        <div className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/30 text-[11px] text-amber-200 flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>检测到 {issues.length} 个本地化提醒：{issues[0].message}</span>
        </div>
      )}

      {/* Side-by-side Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-[#171b24] border-b border-[#2a3142]">
            <tr className="text-left text-[#d4af37]">
              <th className="py-2 px-3 w-[22%] font-semibold">Key (脚本键)</th>
              <th className="py-2 px-2 w-14 text-center font-semibold">版本</th>
              <th className="py-2 px-3 w-[36%] font-semibold">简体中文 (l_simp_chinese)</th>
              <th className="py-2 px-3 w-[36%] font-semibold">English (l_english)</th>
              <th className="py-2 px-2 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-[#6d778a]">
                  暂无匹配的词条，可使用上方「新增词条」添加。
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => {
                const missZh = row.zh.trim() === '';
                const missEn = row.en.trim() === '';
                return (
                  <tr
                    key={row.key}
                    className="border-b border-[#1f2533] hover:bg-[#151a24] transition-colors align-top"
                  >
                    <td className="py-1.5 px-3 font-mono text-[11px] text-[#e8c962] break-all">
                      {row.key}
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="number"
                        className="ck3-input font-mono text-[11px] py-1 px-1 text-center"
                        value={row.version}
                        onChange={(e) => setCellVersion(row.key, Number(e.target.value) || 0)}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <textarea
                        rows={row.zh.length > 60 ? 2 : 1}
                        className={`ck3-textarea font-sans text-xs py-1 ${
                          missZh ? 'border-amber-500/40 bg-amber-500/5' : ''
                        }`}
                        placeholder="缺失简体中文翻译..."
                        value={row.zh}
                        onFocus={(e) => {
                          activeInputRef.current = { lang: 'zh', key: row.key, el: e.target };
                        }}
                        onChange={(e) => setCellValue('zh', row.key, e.target.value)}
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <textarea
                        rows={row.en.length > 60 ? 2 : 1}
                        className={`ck3-textarea font-sans text-xs py-1 ${
                          missEn ? 'border-amber-500/40 bg-amber-500/5' : ''
                        }`}
                        placeholder="Missing English translation..."
                        value={row.en}
                        onFocus={(e) => {
                          activeInputRef.current = { lang: 'en', key: row.key, el: e.target };
                        }}
                        onChange={(e) => setCellValue('en', row.key, e.target.value)}
                      />
                    </td>
                    <td className="py-1.5 px-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.key)}
                        className="ck3-btn-ghost p-1 hover:text-rose-400"
                        title="删除词条"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">新建中英双语本地化文件</h3>
            <div>
              <label className="ck3-label">文件前缀名 (将生成 _l_simp_chinese.yml 和 _l_english.yml)</label>
              <input
                type="text"
                className="ck3-input font-mono text-xs"
                value={newFileSlug}
                onChange={(e) => setNewFileSlug(e.target.value)}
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
              <button type="button" onClick={handleCreatePair} className="ck3-btn-gold text-xs">
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
