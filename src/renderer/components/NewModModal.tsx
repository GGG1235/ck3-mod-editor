import React, { useEffect, useState } from 'react';
import { Crown, FolderPlus, Plus, X, Layers, Link2 } from 'lucide-react';
import type { CreateModInput, SupportedLanguage } from '@shared/types';
import { CK3_MOD_TAGS, slugifyId } from '../utils/ck3Constants';

export const TOTAL_CONVERSION_REPLACE_PATHS: Array<{ path: string; label: string }> = [
  { path: 'common/landed_titles', label: '头衔树' },
  { path: 'history/characters', label: '历史人物' },
  { path: 'history/titles', label: '头衔历史' },
  { path: 'history/provinces', label: '省份历史' },
  { path: 'common/bookmarks', label: '剧本' },
  { path: 'map_data', label: '地图数据' },
  { path: 'common/religion', label: '宗教' },
  { path: 'common/culture', label: '文化' },
  { path: 'common/dynasties', label: '宗族' },
];

interface NewModModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (input: CreateModInput) => Promise<void>;
  defaultModsDir: string;
  detectedCk3Version: string;
  defaultLanguage: SupportedLanguage;
}

export const NewModModal: React.FC<NewModModalProps> = ({
  open,
  onClose,
  onCreate,
  defaultModsDir,
  detectedCk3Version,
  defaultLanguage,
}) => {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [idEdited, setIdEdited] = useState(false);
  const [version, setVersion] = useState('1.0.0');
  const [supportedVersion, setSupportedVersion] = useState(detectedCk3Version || '1.21.2');
  const [tags, setTags] = useState<string[]>(['Gameplay']);
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<SupportedLanguage>(defaultLanguage);
  const [createSampleStructure, setCreateSampleStructure] = useState(true);
  const [replacePaths, setReplacePaths] = useState<string[]>([]);
  const [customReplacePath, setCustomReplacePath] = useState('');
  const [dependencies, setDependencies] = useState<string[]>([]);
  const [newDep, setNewDep] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setId('');
      setIdEdited(false);
      setVersion('1.0.0');
      setSupportedVersion(detectedCk3Version || '1.21.2');
      setTags(['Gameplay']);
      setDescription('');
      setLanguage(defaultLanguage);
      setCreateSampleStructure(true);
      setReplacePaths([]);
      setCustomReplacePath('');
      setDependencies([]);
      setNewDep('');
      setError(null);
    }
  }, [open, detectedCk3Version, defaultLanguage]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!idEdited) {
      setId(slugifyId(val, ''));
    }
  };

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const toggleReplacePath = (p: string) => {
    setReplacePaths((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const addCustomReplacePath = () => {
    const clean = customReplacePath.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!clean) return;
    if (!replacePaths.includes(clean)) {
      setReplacePaths((prev) => [...prev, clean]);
    }
    setCustomReplacePath('');
  };

  const addDependency = () => {
    const clean = newDep.trim();
    if (!clean) return;
    if (!dependencies.includes(clean)) {
      setDependencies((prev) => [...prev, clean]);
    }
    setNewDep('');
  };

  const validId = /^[a-zA-Z0-9_-]+$/.test(id.trim());
  const normalizedBase = defaultModsDir.replace(/[/\\]+$/, '');
  const folderPreview = `${normalizedBase}\\${id.trim() || '<mod_id>'}`;
  const descriptorPreview = `${normalizedBase}\\${id.trim() || '<mod_id>'}.mod`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('请输入 Mod 名称');
      return;
    }
    if (!validId) {
      setError('文件夹 ID 仅允许使用英文字母、数字、下划线 _ 和短横线 -');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        id: id.trim(),
        name: name.trim(),
        version: version.trim() || '1.0.0',
        supportedVersion: supportedVersion.trim() || '1.21.2',
        tags: tags.length > 0 ? tags : ['Gameplay'],
        parentDir: defaultModsDir,
        description: description.trim() || undefined,
        createSampleStructure,
        defaultLanguage: language,
        replacePaths: replacePaths.length > 0 ? replacePaths : undefined,
        dependencies: dependencies.length > 0 ? dependencies : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="ck3-panel w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a3142] bg-[#13161e]">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#d4af37]" />
            <h2 className="text-sm font-bold text-[#e8e2d5]">新建 CK3 Mod 向导</h2>
          </div>
          <button type="button" onClick={onClose} className="ck3-btn-ghost p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-md border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="ck3-label">
                Mod 显示名称 <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                className="ck3-input"
                placeholder="例如：大明王朝扩展 / My Royal Mod"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label className="ck3-label">
                文件夹 ID (ASCII) <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                className={`ck3-input font-mono ${id && !validId ? 'border-rose-500' : ''}`}
                placeholder="例如：my_royal_mod"
                value={id}
                onChange={(e) => {
                  setIdEdited(true);
                  setId(e.target.value);
                }}
              />
              {id && !validId && (
                <p className="text-[11px] text-rose-400 mt-1">仅允许英文字母、数字、_、-</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="ck3-label">Mod 版本号</label>
              <input
                type="text"
                className="ck3-input font-mono"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
              />
            </div>
            <div>
              <label className="ck3-label">
                支持游戏版本 <span className="text-[#d4af37] font-mono">(自动检测)</span>
              </label>
              <input
                type="text"
                className="ck3-input font-mono"
                value={supportedVersion}
                onChange={(e) => setSupportedVersion(e.target.value)}
              />
            </div>
            <div>
              <label className="ck3-label">默认本地化语言</label>
              <select
                className="ck3-select w-full"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              >
                <option value="simp_chinese">简体中文 (l_simp_chinese)</option>
                <option value="english">English (l_english)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="ck3-label">简介说明（可选）</label>
            <textarea
              rows={2}
              className="ck3-textarea font-sans text-xs"
              placeholder="简短描述这个 Mod 的功能..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div>
            <label className="ck3-label">Mod 标签 (Tags)</label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {CK3_MOD_TAGS.map((t) => {
                const selected = tags.includes(t.value);
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => toggleTag(t.value)}
                    className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors ${
                      selected
                        ? 'bg-[#d4af37]/20 text-[#e8c962] border-[#d4af37]/50'
                        : 'bg-[#10131a] text-[#9aa3b2] border-[#2a3142] hover:border-[#414c66]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Total Conversion replace_path presets */}
          <div className="rounded-lg border border-[#2a3142] bg-[#12161f] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[#d4af37] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                总转换路径替换 (replace_path，可选)
              </div>
              <span className="text-[10px] text-[#7c879c]">用于全面改造 Mod 屏蔽原版对应目录</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {TOTAL_CONVERSION_REPLACE_PATHS.map((rp) => {
                const checked = replacePaths.includes(rp.path);
                return (
                  <label
                    key={rp.path}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-[11px] cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#d4af37]/15 border-[#d4af37]/50 text-[#f0dca0]'
                        : 'bg-[#0f1219] border-[#2a3142] text-[#a8b0bf] hover:border-[#3c4762]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={checked}
                      onChange={() => toggleReplacePath(rp.path)}
                    />
                    <span className="truncate">
                      {rp.label} <span className="font-mono text-[10px] opacity-70">{rp.path}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                className="ck3-input font-mono text-xs py-1 flex-1"
                placeholder="添加自定义 replace_path，例如 gfx/portraits"
                value={customReplacePath}
                onChange={(e) => setCustomReplacePath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomReplacePath();
                  }
                }}
              />
              <button
                type="button"
                onClick={addCustomReplacePath}
                className="ck3-btn-secondary text-xs py-1"
              >
                <Plus className="w-3.5 h-3.5" /> 添加
              </button>
            </div>
            {replacePaths.some(
              (p) => !TOTAL_CONVERSION_REPLACE_PATHS.some((preset) => preset.path === p)
            ) && (
              <div className="flex flex-wrap gap-1.5">
                {replacePaths
                  .filter((p) => !TOTAL_CONVERSION_REPLACE_PATHS.some((x) => x.path === p))
                  .map((p) => (
                    <span key={p} className="ck3-badge-gold font-mono">
                      {p}
                      <button type="button" onClick={() => toggleReplacePath(p)}>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
              </div>
            )}
          </div>

          {/* Dependencies */}
          <div className="rounded-lg border border-[#2a3142] bg-[#12161f] p-3.5 space-y-2">
            <div className="text-xs font-semibold text-[#d4af37] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              前置依赖 Mod (dependencies，可选)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dependencies.map((dep) => (
                <span key={dep} className="ck3-badge-slate">
                  {dep}
                  <button
                    type="button"
                    onClick={() => setDependencies((prev) => prev.filter((x) => x !== dep))}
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
                placeholder='输入依赖 Mod 的精确名称，如 "Community Flavor Pack"'
                value={newDep}
                onChange={(e) => setNewDep(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDependency();
                  }
                }}
              />
              <button type="button" onClick={addDependency} className="ck3-btn-secondary text-xs py-1">
                <Plus className="w-3.5 h-3.5" /> 添加
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#c5ccd8] cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-[#2a3142] bg-[#10131a] accent-[#d4af37]"
              checked={createSampleStructure}
              onChange={(e) => setCreateSampleStructure(e.target.checked)}
            />
            同时创建标准 CK3 目录结构与示例文件 (common/traits, decisions, modifiers, events, localization)
          </label>

          {/* Path Preview */}
          <div className="rounded-lg border border-[#2a3142] bg-[#0f1219] p-3 space-y-1.5">
            <div className="text-[11px] font-semibold text-[#d4af37] flex items-center gap-1.5">
              <FolderPlus className="w-3.5 h-3.5" />
              将要创建的精确路径预览
            </div>
            <div className="text-[11px] font-mono text-[#c5ccd8] break-all">
              <span className="text-[#6d778a]">Mod 目录：</span>
              {folderPreview}
            </div>
            <div className="text-[11px] font-mono text-[#c5ccd8] break-all">
              <span className="text-[#6d778a]">外部索引：</span>
              {descriptorPreview}
            </div>
            <div className="text-[11px] font-mono text-[#8a94a6] break-all">
              <span className="text-[#6d778a]">path 字段：</span>
              path=&quot;mod/{id.trim() || '<mod_id>'}&quot;
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#2a3142] bg-[#13161e]">
          <button type="button" onClick={onClose} className="ck3-btn-secondary">
            取消
          </button>
          <button type="submit" disabled={submitting} className="ck3-btn-gold">
            {submitting ? '正在创建...' : '创建 Mod'}
          </button>
        </div>
      </form>
    </div>
  );
};
