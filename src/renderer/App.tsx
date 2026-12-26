import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import type {
  AppSettings,
  Ck3InstallInfo,
  Ck3LaunchMode,
  CreateModInput,
  ModDescriptor,
  ModSummary,
} from '@shared/types';
import { Sidebar, type NavTabId } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { NewModModal } from './components/NewModModal';
import { useToast } from './components/ToastContext';
import { ModDashboard } from './views/ModDashboard';
import { TraitEditor } from './views/TraitEditor';
import { DecisionEditor } from './views/DecisionEditor';
import { EventEditor } from './views/EventEditor';
import { ModifierEditor } from './views/ModifierEditor';
import { LocalizationEditor } from './views/LocalizationEditor';
import { CodeAndVanillaBrowser } from './views/CodeAndVanillaBrowser';
import { SettingsPage } from './views/SettingsPage';
import { LandedTitlesEditor } from './views/LandedTitlesEditor';
import { BookmarkHistoryEditor } from './views/BookmarkHistoryEditor';
import { ConflictAnalyzerView } from './views/ConflictAnalyzerView';
import { MapEditorView } from './views/MapEditorView';
import { ModelStudioView } from './views/ModelStudioView';
import { normalizeError } from './utils/ck3Constants';

export const App: React.FC = () => {
  const toast = useToast();
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [ck3Info, setCk3Info] = useState<Ck3InstallInfo | null>(null);
  const [mods, setMods] = useState<ModSummary[]>([]);
  const [activeModId, setActiveModId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [codeTarget, setCodeTarget] = useState('');
  const [loadingMods, setLoadingMods] = useState(false);
  const [newModOpen, setNewModOpen] = useState(false);
  const [dirtyTabs, setDirtyTabs] = useState<Partial<Record<NavTabId, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [hasSaveHandler, setHasSaveHandler] = useState(false);

  const saveHandlerRef = useRef<(() => Promise<void>) | null>(null);

  const registerSave = useCallback((fn: (() => Promise<void>) | null) => {
    saveHandlerRef.current = fn;
    setHasSaveHandler(!!fn);
  }, []);

  const refreshMods = useCallback(
    async (overrideDir?: string) => {
      setLoadingMods(true);
      try {
        const list = await window.ck3Api.listMods(overrideDir);
        setMods(list);
        setActiveModId((prev) => {
          if (prev && list.some((m) => m.id === prev)) return prev;
          return list[0]?.id ?? '';
        });
        return list;
      } catch (err) {
        toast.error('扫描 Mod 目录失败', normalizeError(err));
        return [];
      } finally {
        setLoadingMods(false);
      }
    },
    [toast]
  );

  // Initial bootstrap
  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!window.ck3Api) {
        setBootError('未检测到 Electron preload API (window.ck3Api)，请在桌面客户端中运行。');
        setBooting(false);
        return;
      }
      try {
        const loadedSettings = await window.ck3Api.getSettings();
        if (cancelled) return;
        setSettings(loadedSettings);

        const [info, modList] = await Promise.all([
          window.ck3Api.validateCk3Path(loadedSettings.ck3InstallPath).catch(() => null),
          window.ck3Api.listMods(loadedSettings.modsDirectory).catch(() => []),
        ]);
        if (cancelled) return;
        setCk3Info(info);
        setMods(modList);

        const preferredId =
          loadedSettings.lastOpenedModId &&
          modList.some((m) => m.id === loadedSettings.lastOpenedModId)
            ? loadedSettings.lastOpenedModId
            : modList[0]?.id ?? '';
        setActiveModId(preferredId);
      } catch (err) {
        if (!cancelled) setBootError(normalizeError(err));
      } finally {
        if (!cancelled) setBooting(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeMod = mods.find((m) => m.id === activeModId) ?? null;

  // Keep the identity stable while the active editor is mounted. Its own state
  // must not be reset by a parent render (e.g. registering Ctrl+S).
  const markDirty = useCallback((dirty: boolean) => {
    setDirtyTabs(prev => !!prev[activeTab] === dirty ? prev : { ...prev, [activeTab]: dirty });
  }, [activeTab]);
  const dirty = !!dirtyTabs[activeTab];
  const canLeave = useCallback(() => {
    return !saving && (!dirty || window.confirm('当前页面有未保存的更改。确定放弃更改并离开吗？'));
  }, [dirty, saving]);
  const selectTab = (tab: NavTabId) => {
    if (tab === activeTab || !canLeave()) return;
    markDirty(false);
    setCodeTarget('');
    setActiveTab(tab);
  };

  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  const handleSelectMod = useCallback(
    async (modId: string, alreadyConfirmed = false) => {
      if (modId === activeModId || (!alreadyConfirmed && !canLeave())) return;
      markDirty(false);
      setCodeTarget('');
      setActiveModId(modId);
      if (settings && modId) {
        const recent = [modId, ...settings.recentModIds.filter((x) => x !== modId)].slice(0, 10);
        try {
          const next = await window.ck3Api.updateSettings({
            lastOpenedModId: modId,
            recentModIds: recent,
          });
          setSettings(next);
        } catch {
          // Non-blocking
        }
      }
    },
    [activeModId, canLeave, markDirty, settings]
  );

  const handleCreateMod = useCallback(
    async (input: CreateModInput) => {
      if (!canLeave()) return;
      const created = await window.ck3Api.createMod(input);
      await refreshMods(settings?.modsDirectory);
      await handleSelectMod(created.id, true);
      toast.success(`已创建新 Mod：${created.name}`, created.directoryPath);
    },
    [canLeave, handleSelectMod, refreshMods, settings?.modsDirectory, toast]
  );

  const handleUpdateDescriptor = useCallback(
    async (mod: ModSummary, descriptor: ModDescriptor) => {
      await window.ck3Api.updateModDescriptor({
        modPath: mod.directoryPath,
        descriptor,
      });
      await refreshMods(settings?.modsDirectory);
      toast.success(`已更新描述符：${mod.name}`, 'descriptor.mod 与外部 .mod 已同步');
    },
    [refreshMods, settings?.modsDirectory, toast]
  );

  const handleDeleteMod = useCallback(
    async (mod: ModSummary, deleteDescriptor: boolean) => {
      try {
        const res = await window.ck3Api.deleteMod({
          modPath: mod.directoryPath,
          deleteDescriptor,
        });
        if (res.success) {
          toast.success(`已删除 Mod：${mod.name}`);
          if (activeModId === mod.id) setActiveModId('');
          await refreshMods(settings?.modsDirectory);
        } else {
          toast.error('删除 Mod 失败', res.message);
        }
      } catch (err) {
        toast.error('删除 Mod 失败', normalizeError(err));
      }
    },
    [activeModId, refreshMods, settings?.modsDirectory, toast]
  );

  const handleOpenFolder = useCallback(
    async (targetPath: string) => {
      try {
        const ok = await window.ck3Api.openInExplorer(targetPath);
        if (!ok) {
          toast.warning('打开目录失败', `路径不存在或无法打开：${targetPath}`);
        }
      } catch (err) {
        toast.error('打开目录失败', normalizeError(err));
      }
    },
    [toast]
  );

  const handleLaunchCk3 = useCallback(
    async (mode: Ck3LaunchMode) => {
      setLaunching(true);
      try {
        const res = await window.ck3Api.launchCk3(mode);
        if (res.launched) {
          const title =
            mode === 'mapeditor'
              ? '已启动 CK3 官方地图编辑器'
              : mode === 'debug'
              ? '已以 Debug 模式启动 CK3'
              : '已启动 Crusader Kings III';
          toast.success(title, res.args.join(' ') || res.exePath);
        } else {
          toast.error('启动 CK3 失败', res.message);
        }
      } catch (err) {
        toast.error('启动 CK3 失败', normalizeError(err));
      } finally {
        setLaunching(false);
      }
    },
    [toast]
  );

  const triggerSave = useCallback(async () => {
    const fn = saveHandlerRef.current;
    if (!fn || saving) return;
    setSaving(true);
    try {
      await fn();
    } finally {
      setSaving(false);
    }
  }, [saving]);

  // Global Ctrl+S save shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        triggerSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerSave]);

  const handleStudioNotify = useCallback(
    (type: 'success' | 'error' | 'info' | 'warning', message: string) => {
      toast.notify(type, message);
    },
    [toast]
  );

  const handleJumpToCode = (relativePath: string) => {
    setCodeTarget(relativePath);
    setActiveTab('code');
  };

  if (booting) {
    return (
      <div className="h-screen w-screen bg-[#0f1117] flex flex-col items-center justify-center gap-3 text-[#d4af37]">
        <Loader2 className="w-8 h-8 animate-spin" />
        <div className="text-sm font-medium text-[#e8e2d5]">正在初始化 CK3 可视化 Mod 编辑器...</div>
      </div>
    );
  }

  if (bootError || !settings) {
    return (
      <div className="h-screen w-screen bg-[#0f1117] flex flex-col items-center justify-center p-6 text-center gap-3">
        <AlertTriangle className="w-10 h-10 text-rose-400" />
        <h1 className="text-base font-bold text-[#e8e2d5]">启动失败</h1>
        <p className="text-xs text-[#9aa3b2] max-w-md">{bootError || '无法加载应用设置'}</p>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#0f1117] text-[#e8e2d5]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={selectTab}
        activeMod={activeMod}
        dirtyTabs={dirtyTabs}
        ck3Version={ck3Info?.version}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <TopBar
          mods={mods}
          activeMod={activeMod}
          onSelectMod={handleSelectMod}
          onOpenNewMod={() => setNewModOpen(true)}
          onOpenFolder={() => activeMod && handleOpenFolder(activeMod.directoryPath)}
          onLaunchCk3={handleLaunchCk3}
          onSave={triggerSave}
          onRefreshMods={() => {
            if (dirty) toast.warning('请先保存当前更改再刷新 Mod 列表');
            else refreshMods(settings.modsDirectory);
          }}
          canSave={hasSaveHandler}
          isDirty={!!dirtyTabs[activeTab]}
          saving={saving}
          launching={launching}
        />

        <main key={activeMod?.directoryPath ?? ''} className="flex-1 min-h-0 overflow-hidden">
          {activeTab === 'dashboard' && (
            <ModDashboard
              mods={mods}
              activeMod={activeMod}
              ck3Info={ck3Info}
              modsDirectory={settings.modsDirectory}
              loading={loadingMods}
              onSelectMod={(id) => handleSelectMod(id)}
              onOpenEditor={selectTab}
              onOpenNewMod={() => setNewModOpen(true)}
              onRefresh={() => refreshMods(settings.modsDirectory)}
              onOpenFolder={handleOpenFolder}
              onDeleteMod={handleDeleteMod}
              onUpdateDescriptor={handleUpdateDescriptor}
            />
          )}

          {activeTab === 'traits' && (
            <TraitEditor
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {activeTab === 'decisions' && (
            <DecisionEditor
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {activeTab === 'events' && (
            <EventEditor
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {activeTab === 'modifiers' && (
            <ModifierEditor
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {activeTab === 'localization' && (
            <LocalizationEditor
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {(activeTab === 'code' || activeTab === 'appearance') && (
            <CodeAndVanillaBrowser
              key={activeTab}
              appearanceMode={activeTab === 'appearance'}
              initialFile={codeTarget}
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {activeTab === 'landed_titles' && (
            <LandedTitlesEditor
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {activeTab === 'bookmarks_history' && (
            <BookmarkHistoryEditor
              activeMod={activeMod}
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              onModChanged={() => refreshMods(settings.modsDirectory)}
            />
          )}

          {activeTab === 'map_editor' &&
            (activeMod ? (
              <MapEditorView onDirtyChange={markDirty} modPath={activeMod.directoryPath} onNotify={handleStudioNotify} />
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
                请先在「Mod 总览」或顶部栏选择一个 Mod。
              </div>
            ))}

          {activeTab === 'model_studio' && (
            <ModelStudioView
              onDirtyChange={markDirty}
              onRegisterSave={registerSave}
              modPath={activeMod?.directoryPath ?? ''}
              onNotify={handleStudioNotify}
            />
          )}

          {activeTab === 'conflicts' && (
            <ConflictAnalyzerView activeMod={activeMod} onJumpToCode={handleJumpToCode} />
          )}

          {activeTab === 'settings' && (
            <SettingsPage
              settings={settings}
              ck3Info={ck3Info}
              onSettingsUpdated={(next, info) => {
                setSettings(next);
                setCk3Info(info);
                refreshMods(next.modsDirectory);
              }}
              onRegisterSave={registerSave}
              onDirtyChange={markDirty}
            />
          )}
        </main>
      </div>

      <NewModModal
        open={newModOpen}
        onClose={() => setNewModOpen(false)}
        onCreate={handleCreateMod}
        defaultModsDir={settings.modsDirectory}
        detectedCk3Version={ck3Info?.version || '1.21.2'}
        defaultLanguage={settings.defaultLanguage}
      />
    </div>
  );
};

export default App;
