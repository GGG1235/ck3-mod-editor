import type {
  AppSettings,
  AssetFileData,
  BookmarksFileResult,
  Ck3InstallInfo,
  Ck3LaunchMode,
  ConflictAnalysisReport,
  CopyVanillaToModInput,
  CopyVanillaToModResult,
  CreateFileInput,
  CreateModInput,
  DdsPreviewInput,
  DdsPreviewResult,
  DecisionData,
  DeleteFileResult,
  DeleteModInput,
  DeleteModResult,
  DnaFileData,
  EntityFileListItem,
  EntityFileResult,
  EntityKind,
  EventData,
  ExportObjInput,
  ExportObjResult,
  FileReadResult,
  FileTreeNode,
  FileWriteInput,
  FileWriteResult,
  HistoryCharactersFileResult,
  HistoryProvincesFileResult,
  HistoryTitlesFileResult,
  LandedTitlesFileResult,
  LaunchCk3Result,
  ListModelFilesInput,
  ListVanillaFilesInput,
  ListVanillaFilesResult,
  LocalizationFile,
  LocalizationFileListItem,
  MapDataBundle,
  ModSummary,
  ModelFileEntry,
  ModifierData,
  PdxMeshData,
  SaveAssetInput,
  SaveBookmarksInput,
  SaveDnaInput,
  SaveEntitiesInput,
  SaveEntitiesResult,
  SaveHistoryCharactersInput,
  SaveHistoryProvincesInput,
  SaveHistoryTitlesInput,
  SaveLandedTitlesInput,
  SaveLocalizationInput,
  SaveLocalizationResult,
  SaveMapProvincesInput,
  SaveMapProvincesResult,
  SelectDirectoryOptions,
  SupportedLanguage,
  TraitData,
  UpdateModDescriptorInput,
  UpdateProvinceHistoryInput,
  UpdateSettingsInput,
  ValidateContentInput,
  ValidationIssue,
  VanillaIndex,
} from './types';

export const IPC_CHANNELS = {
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
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface Ck3EditorApi {
  // Settings & dialogs
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: UpdateSettingsInput): Promise<AppSettings>;
  validateCk3Path(installPath: string): Promise<Ck3InstallInfo>;
  selectDirectory(options?: SelectDirectoryOptions): Promise<string | null>;

  // Mod management & launcher
  listMods(modsDirectory?: string): Promise<ModSummary[]>;
  createMod(input: CreateModInput): Promise<ModSummary>;
  deleteMod(input: DeleteModInput): Promise<DeleteModResult>;
  getModFileTree(modPath: string): Promise<FileTreeNode[]>;
  openInExplorer(targetPath: string): Promise<boolean>;
  launchCk3(mode: Ck3LaunchMode): Promise<LaunchCk3Result>;

  // Raw files & validation
  readFile(modPath: string, relativePath: string): Promise<FileReadResult>;
  writeFile(input: FileWriteInput): Promise<FileWriteResult>;
  deleteFile(modPath: string, relativePath: string): Promise<DeleteFileResult>;
  createFile(input: CreateFileInput): Promise<FileWriteResult>;
  validateContent(input: ValidateContentInput): Promise<ValidationIssue[]>;

  // Structured entities
  listEntityFiles(modPath: string, kind: EntityKind): Promise<EntityFileListItem[]>;
  readTraits(modPath: string, relativePath: string): Promise<EntityFileResult<TraitData>>;
  saveTraits(input: SaveEntitiesInput<TraitData>): Promise<SaveEntitiesResult>;
  readDecisions(modPath: string, relativePath: string): Promise<EntityFileResult<DecisionData>>;
  saveDecisions(input: SaveEntitiesInput<DecisionData>): Promise<SaveEntitiesResult>;
  readEvents(modPath: string, relativePath: string): Promise<EntityFileResult<EventData>>;
  saveEvents(input: SaveEntitiesInput<EventData>): Promise<SaveEntitiesResult>;
  readModifiers(modPath: string, relativePath: string): Promise<EntityFileResult<ModifierData>>;
  saveModifiers(input: SaveEntitiesInput<ModifierData>): Promise<SaveEntitiesResult>;

  // Localization
  listLocalizationFiles(
    modPath: string,
    language?: SupportedLanguage
  ): Promise<LocalizationFileListItem[]>;
  readLocalization(modPath: string, relativePath: string): Promise<LocalizationFile>;
  saveLocalization(input: SaveLocalizationInput): Promise<SaveLocalizationResult>;

  // Vanilla CK3 browser & DDS preview
  getVanillaIndex(forceRefresh?: boolean): Promise<VanillaIndex>;
  listVanillaFiles(input?: ListVanillaFilesInput): Promise<ListVanillaFilesResult>;
  readVanillaFile(relativePath: string): Promise<FileReadResult>;
  copyVanillaToMod(input: CopyVanillaToModInput): Promise<CopyVanillaToModResult>;
  getDdsPreview(input: DdsPreviewInput): Promise<DdsPreviewResult>;

  // Total Conversion v0.2: descriptor, landed titles, bookmarks, history
  updateModDescriptor(input: UpdateModDescriptorInput): Promise<ModSummary>;
  readLandedTitles(modPath: string, relativePath: string): Promise<LandedTitlesFileResult>;
  saveLandedTitles(input: SaveLandedTitlesInput): Promise<SaveEntitiesResult>;
  readBookmarks(modPath: string, relativePath: string): Promise<BookmarksFileResult>;
  saveBookmarks(input: SaveBookmarksInput): Promise<SaveEntitiesResult>;
  readHistoryCharacters(
    modPath: string,
    relativePath: string,
    options?: { search?: string; offset?: number; limit?: number }
  ): Promise<HistoryCharactersFileResult>;
  saveHistoryCharacters(input: SaveHistoryCharactersInput): Promise<SaveEntitiesResult>;
  readHistoryTitles(modPath: string, relativePath: string): Promise<HistoryTitlesFileResult>;
  saveHistoryTitles(input: SaveHistoryTitlesInput): Promise<SaveEntitiesResult>;
  readHistoryProvinces(modPath: string, relativePath: string): Promise<HistoryProvincesFileResult>;
  saveHistoryProvinces(input: SaveHistoryProvincesInput): Promise<SaveEntitiesResult>;

  // Total Conversion v0.2: Map Studio
  loadMapBundle(modPath: string): Promise<MapDataBundle>;
  saveMapProvinces(input: SaveMapProvincesInput): Promise<SaveMapProvincesResult>;
  updateProvinceHistory(input: UpdateProvinceHistoryInput): Promise<SaveEntitiesResult>;

  // Total Conversion v0.2: 3D Models (.mesh), .asset & DNA
  listModelFiles(input?: ListModelFilesInput): Promise<ModelFileEntry[]>;
  parsePdxMesh(
    filePath: string,
    source: 'mod' | 'vanilla',
    modPath?: string
  ): Promise<PdxMeshData>;
  exportMeshToObj(input: ExportObjInput): Promise<ExportObjResult>;
  readAssetFile(
    filePath: string,
    source: 'mod' | 'vanilla',
    modPath?: string
  ): Promise<AssetFileData>;
  saveAssetFile(input: SaveAssetInput): Promise<SaveEntitiesResult>;
  readDnaFile(
    filePath: string,
    source: 'mod' | 'vanilla',
    modPath?: string
  ): Promise<DnaFileData>;
  saveDnaFile(input: SaveDnaInput): Promise<SaveEntitiesResult>;

  // Total Conversion v0.2: Cross-Mod Conflict & Broken-Link Analyzer
  analyzeModConflicts(modPath: string): Promise<ConflictAnalysisReport>;
}

declare global {
  interface Window {
    ck3Api: Ck3EditorApi;
  }
}
