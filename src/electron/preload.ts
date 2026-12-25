import { contextBridge, ipcRenderer } from 'electron';
import type { Ck3EditorApi, IPC_CHANNELS as SharedIpcChannels } from '../shared/ipc';

// Inline IPC channel strings so the compiled preload script ONLY requires 'electron'
// and stays compatible with BrowserWindow webPreferences.sandbox = true.
// Typed against `typeof SharedIpcChannels` so any drift from src/shared/ipc.ts is a compile error.
const IPC_CHANNELS: typeof SharedIpcChannels = {
  // Settings & dialogs
  GET_SETTINGS: 'settings:get',
  UPDATE_SETTINGS: 'settings:update',
  VALIDATE_CK3_PATH: 'settings:validateCk3Path',
  SELECT_DIRECTORY: 'dialog:selectDirectory',

  // Mod management & launcher
  LIST_MODS: 'mod:list',
  CREATE_MOD: 'mod:create',
  DELETE_MOD: 'mod:delete',
  GET_MOD_FILE_TREE: 'mod:getFileTree',
  OPEN_IN_EXPLORER: 'shell:openInExplorer',
  LAUNCH_CK3: 'ck3:launch',

  // Raw files & validation
  READ_FILE: 'file:read',
  WRITE_FILE: 'file:write',
  DELETE_FILE: 'file:delete',
  CREATE_FILE: 'file:create',
  VALIDATE_CONTENT: 'file:validate',

  // Structured entities
  LIST_ENTITY_FILES: 'entity:listFiles',
  READ_TRAITS: 'entity:readTraits',
  SAVE_TRAITS: 'entity:saveTraits',
  READ_DECISIONS: 'entity:readDecisions',
  SAVE_DECISIONS: 'entity:saveDecisions',
  READ_EVENTS: 'entity:readEvents',
  SAVE_EVENTS: 'entity:saveEvents',
  READ_MODIFIERS: 'entity:readModifiers',
  SAVE_MODIFIERS: 'entity:saveModifiers',

  // Localization
  LIST_LOCALIZATION_FILES: 'loc:listFiles',
  READ_LOCALIZATION: 'loc:read',
  SAVE_LOCALIZATION: 'loc:save',

  // Vanilla CK3 browser & DDS preview
  GET_VANILLA_INDEX: 'vanilla:getIndex',
  LIST_VANILLA_FILES: 'vanilla:listFiles',
  READ_VANILLA_FILE: 'vanilla:readFile',
  COPY_VANILLA_TO_MOD: 'vanilla:copyToMod',
  GET_DDS_PREVIEW: 'dds:getPreview',

  // Total Conversion v0.2: descriptor, landed titles, bookmarks, history
  UPDATE_MOD_DESCRIPTOR: 'mod:updateDescriptor',
  READ_LANDED_TITLES: 'tc:readLandedTitles',
  SAVE_LANDED_TITLES: 'tc:saveLandedTitles',
  READ_BOOKMARKS: 'tc:readBookmarks',
  SAVE_BOOKMARKS: 'tc:saveBookmarks',
  READ_HISTORY_CHARACTERS: 'tc:readHistoryCharacters',
  SAVE_HISTORY_CHARACTERS: 'tc:saveHistoryCharacters',
  READ_HISTORY_TITLES: 'tc:readHistoryTitles',
  SAVE_HISTORY_TITLES: 'tc:saveHistoryTitles',
  READ_HISTORY_PROVINCES: 'tc:readHistoryProvinces',
  SAVE_HISTORY_PROVINCES: 'tc:saveHistoryProvinces',

  // Total Conversion v0.2: Map Studio
  LOAD_MAP_BUNDLE: 'map:loadBundle',
  SAVE_MAP_PROVINCES: 'map:saveProvinces',
  UPDATE_PROVINCE_HISTORY: 'map:updateProvinceHistory',

  // Total Conversion v0.2: 3D Models (.mesh), .asset & DNA
  LIST_MODEL_FILES: 'model:listFiles',
  PARSE_PDX_MESH: 'model:parseMesh',
  EXPORT_MESH_TO_OBJ: 'model:exportObj',
  READ_ASSET_FILE: 'model:readAsset',
  SAVE_ASSET_FILE: 'model:saveAsset',
  READ_DNA_FILE: 'model:readDna',
  SAVE_DNA_FILE: 'model:saveDna',

  // Total Conversion v0.2: Cross-Mod Conflict & Broken-Link Analyzer
  ANALYZE_MOD_CONFLICTS: 'mod:analyzeConflicts',
};

const api: Ck3EditorApi = {
  // Settings & dialogs
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SETTINGS),
  updateSettings: (patch) => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SETTINGS, patch),
  validateCk3Path: (installPath) => ipcRenderer.invoke(IPC_CHANNELS.VALIDATE_CK3_PATH, installPath),
  selectDirectory: (options) => ipcRenderer.invoke(IPC_CHANNELS.SELECT_DIRECTORY, options),

  // Mod management & launcher
  listMods: (modsDirectory) => ipcRenderer.invoke(IPC_CHANNELS.LIST_MODS, modsDirectory),
  createMod: (input) => ipcRenderer.invoke(IPC_CHANNELS.CREATE_MOD, input),
  deleteMod: (input) => ipcRenderer.invoke(IPC_CHANNELS.DELETE_MOD, input),
  getModFileTree: (modPath) => ipcRenderer.invoke(IPC_CHANNELS.GET_MOD_FILE_TREE, modPath),
  openInExplorer: (targetPath) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_IN_EXPLORER, targetPath),
  launchCk3: (mode) => ipcRenderer.invoke(IPC_CHANNELS.LAUNCH_CK3, mode),

  // Raw files & validation
  readFile: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_FILE, modPath, relativePath),
  writeFile: (input) => ipcRenderer.invoke(IPC_CHANNELS.WRITE_FILE, input),
  deleteFile: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.DELETE_FILE, modPath, relativePath),
  createFile: (input) => ipcRenderer.invoke(IPC_CHANNELS.CREATE_FILE, input),
  validateContent: (input) => ipcRenderer.invoke(IPC_CHANNELS.VALIDATE_CONTENT, input),

  // Structured entities
  listEntityFiles: (modPath, kind) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIST_ENTITY_FILES, modPath, kind),
  readTraits: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_TRAITS, modPath, relativePath),
  saveTraits: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_TRAITS, input),
  readDecisions: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_DECISIONS, modPath, relativePath),
  saveDecisions: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_DECISIONS, input),
  readEvents: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_EVENTS, modPath, relativePath),
  saveEvents: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_EVENTS, input),
  readModifiers: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_MODIFIERS, modPath, relativePath),
  saveModifiers: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_MODIFIERS, input),

  // Localization
  listLocalizationFiles: (modPath, language) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIST_LOCALIZATION_FILES, modPath, language),
  readLocalization: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_LOCALIZATION, modPath, relativePath),
  saveLocalization: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_LOCALIZATION, input),

  // Vanilla CK3 browser & DDS preview
  getVanillaIndex: (forceRefresh) =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_VANILLA_INDEX, forceRefresh),
  listVanillaFiles: (input) => ipcRenderer.invoke(IPC_CHANNELS.LIST_VANILLA_FILES, input),
  readVanillaFile: (relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_VANILLA_FILE, relativePath),
  copyVanillaToMod: (input) => ipcRenderer.invoke(IPC_CHANNELS.COPY_VANILLA_TO_MOD, input),
  getDdsPreview: (input) => ipcRenderer.invoke(IPC_CHANNELS.GET_DDS_PREVIEW, input),

  // Total Conversion v0.2: descriptor, landed titles, bookmarks, history
  updateModDescriptor: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_MOD_DESCRIPTOR, input),
  readLandedTitles: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_LANDED_TITLES, modPath, relativePath),
  saveLandedTitles: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_LANDED_TITLES, input),
  readBookmarks: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_BOOKMARKS, modPath, relativePath),
  saveBookmarks: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_BOOKMARKS, input),
  readHistoryCharacters: (modPath, relativePath, options) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_HISTORY_CHARACTERS, modPath, relativePath, options),
  saveHistoryCharacters: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_HISTORY_CHARACTERS, input),
  readHistoryTitles: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_HISTORY_TITLES, modPath, relativePath),
  saveHistoryTitles: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_HISTORY_TITLES, input),
  readHistoryProvinces: (modPath, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_HISTORY_PROVINCES, modPath, relativePath),
  saveHistoryProvinces: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_HISTORY_PROVINCES, input),

  // Total Conversion v0.2: Map Studio
  loadMapBundle: (modPath) => ipcRenderer.invoke(IPC_CHANNELS.LOAD_MAP_BUNDLE, modPath),
  saveMapProvinces: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_MAP_PROVINCES, input),
  updateProvinceHistory: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_PROVINCE_HISTORY, input),

  // Total Conversion v0.2: 3D Models (.mesh), .asset & DNA
  listModelFiles: (input) => ipcRenderer.invoke(IPC_CHANNELS.LIST_MODEL_FILES, input),
  parsePdxMesh: (filePath, source, modPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.PARSE_PDX_MESH, filePath, source, modPath),
  exportMeshToObj: (input) => ipcRenderer.invoke(IPC_CHANNELS.EXPORT_MESH_TO_OBJ, input),
  readAssetFile: (filePath, source, modPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_ASSET_FILE, filePath, source, modPath),
  saveAssetFile: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_ASSET_FILE, input),
  readDnaFile: (filePath, source, modPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_DNA_FILE, filePath, source, modPath),
  saveDnaFile: (input) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_DNA_FILE, input),

  // Total Conversion v0.2: Cross-Mod Conflict & Broken-Link Analyzer
  analyzeModConflicts: (modPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.ANALYZE_MOD_CONFLICTS, modPath),
};

contextBridge.exposeInMainWorld('ck3Api', api);
