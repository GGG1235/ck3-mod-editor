import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { IPC_CHANNELS } from '../shared/ipc';
import type {
  Ck3LaunchMode,
  CopyVanillaToModInput,
  CreateFileInput,
  CreateModInput,
  DdsPreviewInput,
  DecisionData,
  DeleteModInput,
  EntityKind,
  EventData,
  ExportObjInput,
  FileWriteInput,
  LaunchCk3Result,
  ListModelFilesInput,
  ListVanillaFilesInput,
  ModifierData,
  SaveAssetInput,
  SaveBookmarksInput,
  SaveDnaInput,
  SaveEntitiesInput,
  SaveHistoryCharactersInput,
  SaveHistoryProvincesInput,
  SaveHistoryTitlesInput,
  SaveLandedTitlesInput,
  SaveLocalizationInput,
  SaveMapProvincesInput,
  SelectDirectoryOptions,
  SupportedLanguage,
  TraitData,
  UpdateModDescriptorInput,
  UpdateProvinceHistoryInput,
  UpdateSettingsInput,
  ValidateContentInput,
} from '../shared/types';
import {
  clearVanillaCaches,
  copyVanillaToMod,
  getDdsPreview,
  getVanillaIndex,
  listVanillaFiles,
  readVanillaFile,
} from './ck3Indexer';
import { analyzeModConflicts } from './conflictAnalyzer';
import { loadMapBundle, saveMapProvinces, updateProvinceHistory } from './mapService';
import {
  exportMeshToObj,
  listModelFiles,
  parsePdxMesh,
  readAssetFile,
  readDnaFile,
  saveAssetFile,
  saveDnaFile,
} from './modelService';
import {
  createMod,
  createModFile,
  deleteMod,
  deleteModFile,
  getModFileTree,
  listEntityFiles,
  listLocalizationFiles,
  listMods,
  readDecisions,
  readEvents,
  readLocalization,
  readModFile,
  readModifiers,
  readTraits,
  saveDecisions,
  saveEvents,
  saveLocalization,
  saveModifiers,
  saveTraits,
  updateModDescriptor,
  validateModContent,
  writeModFile,
} from './modManager';
import { loadSettings, updateSettings, validateCk3Install } from './settings';
import {
  readBookmarks,
  readHistoryCharacters,
  readHistoryProvinces,
  readHistoryTitles,
  readLandedTitles,
  saveBookmarks,
  saveHistoryCharacters,
  saveHistoryProvinces,
  saveHistoryTitles,
  saveLandedTitles,
} from './worldService';

function launchCk3(mode: Ck3LaunchMode): LaunchCk3Result {
  const settings = loadSettings();
  const info = validateCk3Install(settings.ck3InstallPath);
  const exePath = info.exePath;

  if (!exePath || !fs.existsSync(exePath)) {
    return {
      launched: false,
      mode,
      exePath: exePath || '',
      args: [],
      message: `未找到 CK3 可执行文件: ${exePath}`,
    };
  }

  const args =
    mode === 'debug'
      ? ['-gdpr-compliant', '-debug_mode']
      : mode === 'mapeditor'
        ? ['-gdpr-compliant', '-mapeditor']
        : ['-gdpr-compliant'];
  try {
    const child = spawn(exePath, args, {
      cwd: path.dirname(exePath),
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return {
      launched: true,
      mode,
      exePath,
      args,
      pid: child.pid,
    };
  } catch (err) {
    return {
      launched: false,
      mode,
      exePath,
      args,
      message: `启动失败: ${(err as Error).message}`,
    };
  }
}

let registered = false;

export function registerIpcHandlers(): void {
  if (registered) {
    return;
  }
  registered = true;

  // Settings & dialogs
  ipcMain.handle(IPC_CHANNELS.GET_SETTINGS, () => loadSettings());

  ipcMain.handle(IPC_CHANNELS.UPDATE_SETTINGS, (_event, patch: UpdateSettingsInput) => {
    const prev = loadSettings();
    const next = updateSettings(patch);
    if (prev.ck3InstallPath !== next.ck3InstallPath) {
      clearVanillaCaches();
    }
    return next;
  });

  ipcMain.handle(IPC_CHANNELS.VALIDATE_CK3_PATH, (_event, installPath: string) =>
    validateCk3Install(installPath)
  );

  ipcMain.handle(
    IPC_CHANNELS.SELECT_DIRECTORY,
    async (event, options?: SelectDirectoryOptions): Promise<string | null> => {
      const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;
      const result = owner
        ? await dialog.showOpenDialog(owner, {
            title: options?.title ?? '选择目录',
            defaultPath: options?.defaultPath,
            properties: ['openDirectory', 'createDirectory'],
          })
        : await dialog.showOpenDialog({
            title: options?.title ?? '选择目录',
            defaultPath: options?.defaultPath,
            properties: ['openDirectory', 'createDirectory'],
          });
      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }
      return result.filePaths[0];
    }
  );

  // Mod management & launcher
  ipcMain.handle(IPC_CHANNELS.LIST_MODS, (_event, modsDirectory?: string) =>
    listMods(modsDirectory)
  );

  ipcMain.handle(IPC_CHANNELS.CREATE_MOD, (_event, input: CreateModInput) => createMod(input));

  ipcMain.handle(IPC_CHANNELS.DELETE_MOD, (_event, input: DeleteModInput) => deleteMod(input));

  ipcMain.handle(IPC_CHANNELS.GET_MOD_FILE_TREE, (_event, modPath: string) =>
    getModFileTree(modPath)
  );

  ipcMain.handle(
    IPC_CHANNELS.OPEN_IN_EXPLORER,
    async (_event, targetPath: string): Promise<boolean> => {
      if (!targetPath || !targetPath.trim()) {
        return false;
      }
      const resolved = path.resolve(targetPath);
      if (!fs.existsSync(resolved)) {
        const modsDir = path.resolve(loadSettings().modsDirectory);
        const normResolved = resolved.toLowerCase();
        const normModsDir = modsDir.toLowerCase();
        const isModsDirOrChild =
          normResolved === normModsDir ||
          (normResolved.startsWith(normModsDir + path.sep) && path.extname(resolved) === '');
        if (!isModsDirOrChild) {
          return false;
        }
        try {
          fs.mkdirSync(resolved, { recursive: true });
        } catch {
          return false;
        }
      }
      const stat = fs.statSync(resolved);
      if (stat.isFile()) {
        shell.showItemInFolder(resolved);
        return true;
      }
      const errMsg = await shell.openPath(resolved);
      return errMsg === '';
    }
  );

  ipcMain.handle(IPC_CHANNELS.LAUNCH_CK3, (_event, mode: Ck3LaunchMode) => launchCk3(mode));

  // Raw files & validation
  ipcMain.handle(IPC_CHANNELS.READ_FILE, (_event, modPath: string, relativePath: string) =>
    readModFile(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.WRITE_FILE, (_event, input: FileWriteInput) => writeModFile(input));

  ipcMain.handle(IPC_CHANNELS.DELETE_FILE, (_event, modPath: string, relativePath: string) =>
    deleteModFile(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.CREATE_FILE, (_event, input: CreateFileInput) =>
    createModFile(input)
  );

  ipcMain.handle(IPC_CHANNELS.VALIDATE_CONTENT, (_event, input: ValidateContentInput) =>
    validateModContent(input)
  );

  // Structured entities
  ipcMain.handle(IPC_CHANNELS.LIST_ENTITY_FILES, (_event, modPath: string, kind: EntityKind) =>
    listEntityFiles(modPath, kind)
  );

  ipcMain.handle(IPC_CHANNELS.READ_TRAITS, (_event, modPath: string, relativePath: string) =>
    readTraits(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_TRAITS, (_event, input: SaveEntitiesInput<TraitData>) =>
    saveTraits(input)
  );

  ipcMain.handle(IPC_CHANNELS.READ_DECISIONS, (_event, modPath: string, relativePath: string) =>
    readDecisions(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_DECISIONS, (_event, input: SaveEntitiesInput<DecisionData>) =>
    saveDecisions(input)
  );

  ipcMain.handle(IPC_CHANNELS.READ_EVENTS, (_event, modPath: string, relativePath: string) =>
    readEvents(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_EVENTS, (_event, input: SaveEntitiesInput<EventData>) =>
    saveEvents(input)
  );

  ipcMain.handle(IPC_CHANNELS.READ_MODIFIERS, (_event, modPath: string, relativePath: string) =>
    readModifiers(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_MODIFIERS, (_event, input: SaveEntitiesInput<ModifierData>) =>
    saveModifiers(input)
  );

  // Localization
  ipcMain.handle(
    IPC_CHANNELS.LIST_LOCALIZATION_FILES,
    (_event, modPath: string, language?: SupportedLanguage) =>
      listLocalizationFiles(modPath, language)
  );

  ipcMain.handle(IPC_CHANNELS.READ_LOCALIZATION, (_event, modPath: string, relativePath: string) =>
    readLocalization(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_LOCALIZATION, (_event, input: SaveLocalizationInput) =>
    saveLocalization(input)
  );

  // Vanilla CK3 browser & DDS preview
  ipcMain.handle(IPC_CHANNELS.GET_VANILLA_INDEX, (_event, forceRefresh?: boolean) =>
    getVanillaIndex(Boolean(forceRefresh))
  );

  ipcMain.handle(IPC_CHANNELS.LIST_VANILLA_FILES, (_event, input?: ListVanillaFilesInput) =>
    listVanillaFiles(input)
  );

  ipcMain.handle(IPC_CHANNELS.READ_VANILLA_FILE, (_event, relativePath: string) =>
    readVanillaFile(relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.COPY_VANILLA_TO_MOD, (_event, input: CopyVanillaToModInput) =>
    copyVanillaToMod(input)
  );

  ipcMain.handle(IPC_CHANNELS.GET_DDS_PREVIEW, (_event, input: DdsPreviewInput) =>
    getDdsPreview(input)
  );

  // Total Conversion v0.2: descriptor, landed titles, bookmarks, history
  ipcMain.handle(
    IPC_CHANNELS.UPDATE_MOD_DESCRIPTOR,
    (_event, input: UpdateModDescriptorInput) => updateModDescriptor(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_LANDED_TITLES,
    (_event, modPath: string, relativePath: string) => readLandedTitles(modPath, relativePath)
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_LANDED_TITLES,
    (_event, input: SaveLandedTitlesInput) => saveLandedTitles(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_BOOKMARKS,
    (_event, modPath: string, relativePath: string) => readBookmarks(modPath, relativePath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_BOOKMARKS, (_event, input: SaveBookmarksInput) =>
    saveBookmarks(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_HISTORY_CHARACTERS,
    (
      _event,
      modPath: string,
      relativePath: string,
      options?: { search?: string; offset?: number; limit?: number }
    ) => readHistoryCharacters(modPath, relativePath, options)
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_HISTORY_CHARACTERS,
    (_event, input: SaveHistoryCharactersInput) => saveHistoryCharacters(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_HISTORY_TITLES,
    (_event, modPath: string, relativePath: string) => readHistoryTitles(modPath, relativePath)
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_HISTORY_TITLES,
    (_event, input: SaveHistoryTitlesInput) => saveHistoryTitles(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_HISTORY_PROVINCES,
    (_event, modPath: string, relativePath: string) =>
      readHistoryProvinces(modPath, relativePath)
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_HISTORY_PROVINCES,
    (_event, input: SaveHistoryProvincesInput) => saveHistoryProvinces(input)
  );

  // Total Conversion v0.2: Map Studio
  ipcMain.handle(IPC_CHANNELS.LOAD_MAP_BUNDLE, (_event, modPath: string) =>
    loadMapBundle(modPath)
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_MAP_PROVINCES,
    (_event, input: SaveMapProvincesInput) => saveMapProvinces(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.UPDATE_PROVINCE_HISTORY,
    (_event, input: UpdateProvinceHistoryInput) => updateProvinceHistory(input)
  );

  // Total Conversion v0.2: 3D Models (.mesh), .asset & DNA
  ipcMain.handle(IPC_CHANNELS.LIST_MODEL_FILES, (_event, input?: ListModelFilesInput) =>
    listModelFiles(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.PARSE_PDX_MESH,
    (_event, filePath: string, source: 'mod' | 'vanilla', modPath?: string) =>
      parsePdxMesh(filePath, source, modPath)
  );

  ipcMain.handle(IPC_CHANNELS.EXPORT_MESH_TO_OBJ, (_event, input: ExportObjInput) =>
    exportMeshToObj(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_ASSET_FILE,
    (_event, filePath: string, source: 'mod' | 'vanilla', modPath?: string) =>
      readAssetFile(filePath, source, modPath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_ASSET_FILE, (_event, input: SaveAssetInput) =>
    saveAssetFile(input)
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_DNA_FILE,
    (_event, filePath: string, source: 'mod' | 'vanilla', modPath?: string) =>
      readDnaFile(filePath, source, modPath)
  );

  ipcMain.handle(IPC_CHANNELS.SAVE_DNA_FILE, (_event, input: SaveDnaInput) =>
    saveDnaFile(input)
  );

  // Total Conversion v0.2: Cross-Mod Conflict & Broken-Link Analyzer
  ipcMain.handle(IPC_CHANNELS.ANALYZE_MOD_CONFLICTS, (_event, modPath: string) =>
    analyzeModConflicts(modPath)
  );
}
