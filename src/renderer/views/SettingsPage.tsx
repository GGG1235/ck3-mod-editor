import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Save,
  ShieldCheck,
  Database,
  Store,
} from 'lucide-react';
import type {
  AppSettings,
  Ck3InstallInfo,
  SupportedLanguage,
  VanillaIndex,
} from '@shared/types';
import { useToast } from '../components/ToastContext';
import { formatDateTime, normalizeError } from '../utils/ck3Constants';

interface SettingsPageProps {
  settings: AppSettings;
  ck3Info: Ck3InstallInfo | null;
  onSettingsUpdated: (next: AppSettings, info: Ck3InstallInfo) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onDirtyChange: (dirty: boolean) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  ck3Info,
  onSettingsUpdated,
  onRegisterSave,
  onDirtyChange,
}) => {
  const toast = useToast();
  const [ck3Path, setCk3Path] = useState(settings.ck3InstallPath);
  const [modsDir, setModsDir] = useState(settings.modsDirectory);
  const [workshopDir, setWorkshopDir] = useState(settings.workshopDirectory ?? '');
  const [defaultLang, setDefaultLang] = useState<SupportedLanguage>(settings.defaultLanguage);
  const [autoValidate, setAutoValidate] = useState(settings.autoValidateOnSave);
  const [autoBackup, setAutoBackup] = useState(settings.autoBackupOnSave);
  const [preserveRaw, setPreserveRaw] = useState(settings.preserveRawUnknownFields);
  const [localInfo, setLocalInfo] = useState<Ck3InstallInfo | null>(ck3Info);
  const [vanillaIndex, setVanillaIndex] = useState<VanillaIndex | null>(null);
  const [workshopCount, setWorkshopCount] = useState<number | null>(null);
  const [validating, setValidating] = useState(false);
  const [reindexing, setReindexing] = useState(false);

  useEffect(() => {
    setCk3Path(settings.ck3InstallPath);
    setModsDir(settings.modsDirectory);
    setWorkshopDir(settings.workshopDirectory ?? '');
    setDefaultLang(settings.defaultLanguage);
    setAutoValidate(settings.autoValidateOnSave);
    setAutoBackup(settings.autoBackupOnSave);
    setPreserveRaw(settings.preserveRawUnknownFields);
    setLocalInfo(ck3Info);
    onDirtyChange(false);
  }, [settings, ck3Info, onDirtyChange]);

  useEffect(() => {
    window.ck3Api
      .getVanillaIndex(false)
      .then(setVanillaIndex)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!workshopDir.trim()) {
      setWorkshopCount(null);
      return;
    }
    window.ck3Api
      .listMods(workshopDir.trim())
      .then((list) => setWorkshopCount(list.length))
      .catch(() => setWorkshopCount(null));
  }, [workshopDir]);

  const handleValidate = async (target?: string) => {
    setValidating(true);
    try {
      const info = await window.ck3Api.validateCk3Path(target ?? ck3Path);
      setLocalInfo(info);
      if (info.valid) {
        toast.success(`路径有效：检测到 CK3 ${info.version}`, info.gamePath);
      } else {
        toast.warning('路径校验未通过', info.errors[0]);
      }
    } catch (err) {
      toast.error('校验失败', normalizeError(err));
    } finally {
      setValidating(false);
    }
  };

  const handleSave = async () => {
    try {
      const next = await window.ck3Api.updateSettings({
        ck3InstallPath: ck3Path.trim(),
        modsDirectory: modsDir.trim(),
        workshopDirectory: workshopDir.trim(),
        defaultLanguage: defaultLang,
        autoValidateOnSave: autoValidate,
        autoBackupOnSave: autoBackup,
        preserveRawUnknownFields: preserveRaw,
      });
      const info = await window.ck3Api.validateCk3Path(next.ck3InstallPath);
      setLocalInfo(info);
      onSettingsUpdated(next, info);
      onDirtyChange(false);
      toast.success('设置已保存');
    } catch (err) {
      toast.error('保存设置失败', normalizeError(err));
    }
  };

  useEffect(() => {
    onRegisterSave(handleSave);
    return () => onRegisterSave(null);
  });

  const handleBrowseCk3 = async () => {
    const picked = await window.ck3Api.selectDirectory({
      title: '选择 Crusader Kings III 安装根目录',
      defaultPath: ck3Path,
    });
    if (picked) {
      setCk3Path(picked);
      onDirtyChange(true);
      await handleValidate(picked);
    }
  };

  const handleBrowseMods = async () => {
    const picked = await window.ck3Api.selectDirectory({
      title: '选择默认 Mod 目录',
      defaultPath: modsDir,
    });
    if (picked) {
      setModsDir(picked);
      onDirtyChange(true);
    }
  };

  const handleBrowseWorkshop = async () => {
    const picked = await window.ck3Api.selectDirectory({
      title: '选择 Steam 创意工坊 CK3 Mod 目录 (1158310)',
      defaultPath: workshopDir,
    });
    if (picked) {
      setWorkshopDir(picked);
      onDirtyChange(true);
    }
  };

  const handleReindex = async () => {
    setReindexing(true);
    try {
      const idx = await window.ck3Api.getVanillaIndex(true);
      setVanillaIndex(idx);
      toast.success('已重建原版索引', `共 ${idx.totalFiles} 个文件`);
    } catch (err) {
      toast.error('重建原版索引失败', normalizeError(err));
    } finally {
      setReindexing(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-3xl mx-auto space-y-5 pb-12">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-[#e8e2d5]">环境与路径设置</h1>
            <p className="text-xs text-[#8a94a6] mt-0.5">
              配置 CK3 游戏安装目录、默认 Mod 存放路径、创意工坊目录及编辑器行为。
            </p>
          </div>
          <button type="button" onClick={handleSave} className="ck3-btn-gold text-xs">
            <Save className="w-3.5 h-3.5" /> 保存设置
          </button>
        </div>

        {/* Paths */}
        <div className="ck3-panel p-5 space-y-4">
          <h2 className="ck3-section-title">
            <HardDrive className="w-4 h-4" /> 游戏、Mod 与创意工坊路径
          </h2>

          <div>
            <label className="ck3-label">CK3 安装根目录 (包含 game/ 与 binaries/)</label>
            <div className="flex gap-2">
              <input
                type="text"
                className="ck3-input font-mono text-xs flex-1"
                value={ck3Path}
                onChange={(e) => {
                  setCk3Path(e.target.value);
                  onDirtyChange(true);
                }}
              />
              <button type="button" onClick={handleBrowseCk3} className="ck3-btn-secondary text-xs">
                <FolderOpen className="w-3.5 h-3.5 text-[#d4af37]" /> 浏览
              </button>
              <button
                type="button"
                onClick={() => handleValidate()}
                disabled={validating}
                className="ck3-btn-secondary text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${validating ? 'animate-spin' : ''}`} />
                检测
              </button>
            </div>
          </div>

          {/* Health Check Status */}
          {localInfo && (
            <div
              className={`rounded-lg border p-3.5 space-y-2 text-xs ${
                localInfo.valid
                  ? 'border-emerald-500/35 bg-emerald-500/5'
                  : 'border-rose-500/35 bg-rose-500/5'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold">
                  {localInfo.valid ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-200">CK3 安装路径健康检查通过</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-rose-400" />
                      <span className="text-rose-200">CK3 安装路径检测异常</span>
                    </>
                  )}
                </div>
                {localInfo.version && (
                  <span className="ck3-badge-gold font-mono">版本 {localInfo.version}</span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono text-[#b4bccb]">
                <div className="truncate">game/: {localInfo.gamePath}</div>
                <div className="truncate">exe: {localInfo.exePath}</div>
                <div>Launcher 配置: {localInfo.hasLauncher ? '已检测' : '缺失'}</div>
                {localInfo.detectedDlcCount !== undefined && (
                  <div>已检测 DLC: {localInfo.detectedDlcCount}</div>
                )}
              </div>
              {localInfo.errors.map((e, i) => (
                <div key={i} className="text-[11px] text-rose-300">
                  • {e}
                </div>
              ))}
              {localInfo.warnings.map((w, i) => (
                <div key={i} className="text-[11px] text-amber-300">
                  • {w}
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="ck3-label">默认 Mod 根目录</label>
            <div className="flex gap-2">
              <input
                type="text"
                className="ck3-input font-mono text-xs flex-1"
                value={modsDir}
                onChange={(e) => {
                  setModsDir(e.target.value);
                  onDirtyChange(true);
                }}
              />
              <button type="button" onClick={handleBrowseMods} className="ck3-btn-secondary text-xs">
                <FolderOpen className="w-3.5 h-3.5 text-[#d4af37]" /> 浏览
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="ck3-label mb-0 flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-[#d4af37]" />
                Steam 创意工坊目录 (AppID: 1158310，用于冲突检测)
              </label>
              {workshopCount !== null ? (
                <span className="ck3-badge-emerald font-mono">
                  检测到 {workshopCount} 个工坊 Mod
                </span>
              ) : workshopDir.trim() ? (
                <span className="ck3-badge-amber">未检测到或路径不可读</span>
              ) : null}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                className="ck3-input font-mono text-xs flex-1"
                placeholder="例如 E:\Steam\steamapps\workshop\content\1158310"
                value={workshopDir}
                onChange={(e) => {
                  setWorkshopDir(e.target.value);
                  onDirtyChange(true);
                }}
              />
              <button
                type="button"
                onClick={handleBrowseWorkshop}
                className="ck3-btn-secondary text-xs"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#d4af37]" /> 浏览
              </button>
            </div>
          </div>
        </div>

        {/* Editor Preferences */}
        <div className="ck3-panel p-5 space-y-3">
          <h2 className="ck3-section-title">编辑器偏好</h2>
          <div>
            <label className="ck3-label">默认本地化语言</label>
            <select
              className="ck3-select text-xs"
              value={defaultLang}
              onChange={(e) => {
                setDefaultLang(e.target.value as SupportedLanguage);
                onDirtyChange(true);
              }}
            >
              <option value="simp_chinese">简体中文 (l_simp_chinese)</option>
              <option value="english">English (l_english)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#c5ccd8] cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#d4af37]"
              checked={autoValidate}
              onChange={(e) => {
                setAutoValidate(e.target.checked);
                onDirtyChange(true);
              }}
            />
            保存时自动进行 Clausewitz / 本地化语法校验
          </label>
          <label className="flex items-center gap-2 text-xs text-[#c5ccd8] cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#d4af37]"
              checked={autoBackup}
              onChange={(e) => {
                setAutoBackup(e.target.checked);
                onDirtyChange(true);
              }}
            />
            覆盖已有文件前自动创建 .bak 备份
          </label>
          <label className="flex items-center gap-2 text-xs text-[#c5ccd8] cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#d4af37]"
              checked={preserveRaw}
              onChange={(e) => {
                setPreserveRaw(e.target.checked);
                onDirtyChange(true);
              }}
            />
            结构化保存时保留未知/高级 Clausewitz 字段 (rawExtra)
          </label>
        </div>

        {/* Vanilla Index Stats */}
        <div className="ck3-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="ck3-section-title">
              <Database className="w-4 h-4" /> 原版资产索引缓存
            </h2>
            <button
              type="button"
              onClick={handleReindex}
              disabled={reindexing}
              className="ck3-btn-secondary text-xs py-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} />
              重建索引
            </button>
          </div>
          {vanillaIndex ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="bg-[#11151e] border border-[#252c3d] rounded-md p-2.5">
                <div className="text-base font-mono font-bold text-[#e8e2d5]">
                  {vanillaIndex.totalFiles}
                </div>
                <div className="text-[10px] text-[#7c879c]">索引文件总数</div>
              </div>
              <div className="bg-[#11151e] border border-[#252c3d] rounded-md p-2.5">
                <div className="text-base font-mono font-bold text-[#d4af37]">
                  {vanillaIndex.traitIds.length}
                </div>
                <div className="text-[10px] text-[#7c879c]">原版特质 ID</div>
              </div>
              <div className="bg-[#11151e] border border-[#252c3d] rounded-md p-2.5">
                <div className="text-base font-mono font-bold text-emerald-400">
                  {vanillaIndex.modifierIds.length}
                </div>
                <div className="text-[10px] text-[#7c879c]">原版修正键</div>
              </div>
              <div className="bg-[#11151e] border border-[#252c3d] rounded-md p-2.5">
                <div className="text-base font-mono font-bold text-sky-400">
                  {vanillaIndex.iconPaths.length}
                </div>
                <div className="text-[10px] text-[#7c879c]">DDS 图标路径</div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#6d778a]">索引将在首次浏览原版文件或选择图标时懒加载。</div>
          )}
          {vanillaIndex && (
            <div className="text-[11px] font-mono text-[#6d778a]">
              上次索引时间：{formatDateTime(vanillaIndex.indexedAt)}
            </div>
          )}
        </div>

        {/* Isolated .appdata status */}
        <div className="ck3-panel p-5 space-y-2 border-emerald-500/25">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="w-4 h-4" />
            环境隔离状态 (Isolated AppData)
          </div>
          <p className="text-[11px] text-[#9aa3b2] leading-relaxed">
            本应用所有配置文件、Electron 运行缓存与 userData 均隔离保存于项目本地目录的{' '}
            <code className="font-mono text-[#e8c962]">.appdata</code> 内，不污染系统全局环境。
          </p>
          <div className="text-[11px] font-mono text-[#c5ccd8] bg-[#0f1219] border border-[#2a3142] rounded px-3 py-2 break-all">
            userData：{settings.electronUserDataDir || '<projectRoot>/.appdata'}
          </div>
        </div>
      </div>
    </div>
  );
};
