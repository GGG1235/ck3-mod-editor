// Shared TypeScript types for CK3 Visual Mod Editor
// Strictly shared between main process, core modules, preload, and renderer.

// ---------------------------------------------------------------------------
// Settings & CK3 Installation
// ---------------------------------------------------------------------------

export type SupportedLanguage = 'simp_chinese' | 'english';

export type Ck3LaunchMode = 'normal' | 'debug' | 'mapeditor';

export interface AppSettings {
  /** Path to Crusader Kings III install root (contains game/ and binaries/). */
  ck3InstallPath: string;
  /** Default directory containing user CK3 mods and .mod descriptor files. */
  modsDirectory: string;
  /** Steam Workshop directory containing CK3 mods (1158310). */
  workshopDirectory: string;
  /** Preferred localization editing language. */
  defaultLanguage: SupportedLanguage;
  /** Last opened mod ID (directory name). */
  lastOpenedModId?: string;
  /** Recently opened mod IDs (most recent first). */
  recentModIds: string[];
  /** Automatically validate Clausewitz / localization syntax on save. */
  autoValidateOnSave: boolean;
  /** Automatically create a .bak backup before overwriting existing files. */
  autoBackupOnSave: boolean;
  /** Preserve unknown/advanced Clausewitz blocks during structured round-trip saves. */
  preserveRawUnknownFields: boolean;
  /** Optional isolated Electron userData path reported by main process. */
  electronUserDataDir?: string;
}

export type UpdateSettingsInput = Partial<AppSettings>;

export interface Ck3InstallInfo {
  valid: boolean;
  installPath: string;
  gamePath: string;
  exePath: string;
  version: string;
  hasLauncher: boolean;
  detectedDlcCount?: number;
  errors: string[];
  warnings: string[];
}

export interface SelectDirectoryOptions {
  title?: string;
  defaultPath?: string;
}

// ---------------------------------------------------------------------------
// Mod Management
// ---------------------------------------------------------------------------

export interface ModDescriptor {
  name: string;
  version: string;
  supportedVersion: string;
  tags: string[];
  path?: string;
  picture?: string;
  remoteFileId?: string;
  replacePaths?: string[];
  /** Dependent mod names (`dependencies = { "..." }`). */
  dependencies?: string[];
  /** Unknown lines/blocks preserved from descriptor.mod. */
  rawExtra?: string;
}

export interface UpdateModDescriptorInput {
  modPath: string;
  descriptor: ModDescriptor;
}

export interface ModEntityCounts {
  traits: number;
  decisions: number;
  events: number;
  modifiers: number;
  localizationFiles: number;
}

export interface ModSummary {
  id: string;
  name: string;
  directoryPath: string;
  descriptorPath: string;
  externalDescriptorPath?: string;
  descriptor: ModDescriptor;
  fileCount: number;
  entityCounts: ModEntityCounts;
  lastModified: number;
  hasWarning: boolean;
  warningMessage?: string;
}

export interface CreateModInput {
  /** Folder slug under modsDirectory (ASCII letters, digits, _, -). */
  id: string;
  /** Human-readable mod name stored in descriptor.mod. */
  name: string;
  version: string;
  supportedVersion: string;
  tags: string[];
  /** Optional custom parent directory (defaults to settings.modsDirectory). */
  parentDir?: string;
  /** Optional description or comment. */
  description?: string;
  /** Create standard CK3 folders (common/traits, decisions, events, modifiers, localization). */
  createSampleStructure?: boolean;
  /** Default localization language for starter files. */
  defaultLanguage?: SupportedLanguage;
  /** Optional thumbnail filename or path. */
  picture?: string;
  /** Optional replace_path entries for total conversion mods. */
  replacePaths?: string[];
  /** Optional dependent mod names. */
  dependencies?: string[];
}

export interface DeleteModInput {
  modPath: string;
  /** Also remove the matching external <id>.mod descriptor next to the folder. */
  deleteDescriptor?: boolean;
}

export interface DeleteModResult {
  success: boolean;
  deletedModPath: string;
  deletedDescriptorPath?: string;
  message?: string;
}

export interface LaunchCk3Result {
  launched: boolean;
  mode: Ck3LaunchMode;
  exePath: string;
  args: string[];
  pid?: number;
  message?: string;
}

// ---------------------------------------------------------------------------
// File Tree, Raw Files & Validation
// ---------------------------------------------------------------------------

export interface FileTreeNode {
  name: string;
  relativePath: string;
  absolutePath: string;
  isDirectory: boolean;
  size?: number;
  modifiedAt?: number;
  extension?: string;
  children?: FileTreeNode[];
}

export type ValidationSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  severity: ValidationSeverity;
  code: string;
  message: string;
  line?: number;
  column?: number;
  filePath?: string;
  context?: string;
}

export interface FileReadResult {
  relativePath: string;
  absolutePath: string;
  content: string;
  encoding: 'utf-8';
  hasBom: boolean;
  lineEnding: 'lf' | 'crlf';
  size: number;
  modifiedAt: number;
  issues?: ValidationIssue[];
}

export interface FileWriteInput {
  modPath: string;
  expectedModifiedAt?: number;
  relativePath: string;
  content: string;
  bom?: boolean;
  lineEnding?: 'lf' | 'crlf';
  validate?: boolean;
  backup?: boolean;
}

export interface FileWriteResult {
  modifiedAt?: number;
  success: boolean;
  relativePath: string;
  absolutePath: string;
  bytesWritten: number;
  issues: ValidationIssue[];
  backupPath?: string;
}

export interface CreateFileInput {
  modPath: string;
  relativePath: string;
  content?: string;
  isDirectory?: boolean;
  bom?: boolean;
}

export interface DeleteFileResult {
  success: boolean;
  relativePath: string;
  absolutePath: string;
}

export type ValidateFileType = 'clausewitz' | 'localization' | 'descriptor' | 'auto';

export interface ValidateContentInput {
  modPath?: string;
  content: string;
  fileType?: ValidateFileType;
  relativePath?: string;
}

// ---------------------------------------------------------------------------
// CK3 Structured Entities (Traits, Decisions, Events, Modifiers)
// ---------------------------------------------------------------------------

export type EntityKind = 'traits' | 'decisions' | 'events' | 'modifiers';

export type Ck3StatKey =
  | 'diplomacy'
  | 'martial'
  | 'stewardship'
  | 'intrigue'
  | 'learning'
  | 'prowess'
  | 'health'
  | 'fertility'
  | 'stress_gain_mult'
  | 'stress_loss_mult'
  | 'monthly_prestige'
  | 'monthly_prestige_gain_mult'
  | 'monthly_piety'
  | 'monthly_piety_gain_mult'
  | 'monthly_income'
  | 'monthly_income_mult'
  | 'monthly_dynasty_prestige'
  | 'monthly_lifestyle_xp_gain_mult'
  | 'general_opinion'
  | 'same_trait_opinion'
  | 'opposite_opinion'
  | 'vassal_opinion'
  | 'liege_opinion'
  | 'direct_vassal_opinion'
  | 'domain_limit'
  | 'knight_limit'
  | 'knight_effectiveness_mult'
  | 'dread_baseline_add'
  | 'dread_gain_mult'
  | 'dread_decay_mult'
  | 'tyranny_gain_mult'
  | 'owned_scheme_secrecy_add'
  | 'enemy_hostile_scheme_success_chance_add'
  | 'years_of_fertility'
  | 'life_expectancy'
  | 'negate_health_penalty_add'
  | 'diplomacy_per_stress_level'
  | 'martial_per_stress_level'
  | 'stewardship_per_stress_level'
  | 'intrigue_per_stress_level'
  | 'learning_per_stress_level'
  | 'attraction_opinion'
  | 'short_reign_duration_mult'
  | 'development_growth_factor'
  | 'build_gold_cost'
  | 'levy_size'
  | 'levy_reinforcement_rate'
  | 'army_maintenance_mult'
  | 'advantage';

export type StatMap = Partial<Record<Ck3StatKey, number | string | boolean>> &
  Record<string, number | string | boolean>;

export type TraitCategory =
  | 'personality'
  | 'education'
  | 'congenital'
  | 'physical'
  | 'lifestyle'
  | 'commander'
  | 'fame'
  | 'health'
  | 'winter_commander'
  | 'court_type'
  | 'other';

export interface TraitData {
  /** Trait script ID (block key in common/traits/*.txt). */
  id: string;
  /** Optional explicit localization key override (e.g. trait_<id>). */
  name?: string;
  /** Resolved localization display text (not written to script file). */
  nameLoc?: string;
  /** Optional explicit description localization key override. */
  desc?: string;
  /** Resolved localization description text. */
  descLoc?: string;
  category?: TraitCategory | string;
  icon?: string;
  index?: number;
  minimumAge?: number;
  maximumAge?: number;
  birth?: number;
  randomCreation?: number;
  group?: string;
  level?: number;
  genetic?: boolean;
  physical?: boolean;
  good?: boolean;
  immortal?: boolean;
  incapacitating?: boolean;
  shownInRulerDesigner?: boolean;
  shownInEncyclopedia?: boolean;
  rulerDesignerCost?: number;
  inheritanceChance?: number;
  bothParentHasTraitInheritanceChance?: number;
  opposites: string[];
  compatibility?: Record<string, number>;
  /** Numeric/boolean/string trait modifiers (diplomacy, health, opinions, etc.). */
  stats: StatMap;
  /** AI personality values (ai_boldness, ai_compassion, ai_greed, etc.). */
  aiValues?: Record<string, number>;
  /** Flag identifiers (`flag = ...`). */
  flags?: string[];
  /** Preserved raw triggered_desc block(s) if present. */
  triggeredDesc?: string;
  /** Preserved unknown/unparsed Clausewitz content inside the trait block. */
  rawExtra?: string;
}

export interface DecisionCost {
  gold?: number | string;
  prestige?: number | string;
  piety?: number | string;
  renown?: number | string;
  influence?: number | string;
  herd?: number | string;
  /** Unparsed cost entries preserved verbatim. */
  raw?: string;
}

export interface DurationValue {
  years?: number;
  months?: number;
  days?: number;
  raw?: string;
}

export interface DecisionData {
  /** Decision script ID (block key in common/decisions/*.txt). */
  id: string;
  title?: string;
  titleLoc?: string;
  desc?: string;
  descLoc?: string;
  selectionTooltip?: string;
  selectionTooltipLoc?: string;
  confirmText?: string;
  confirmTextLoc?: string;
  picture?: string;
  decisionGroupType?: string;
  sortOrder?: number;
  major?: boolean;
  aiCheckInterval?: number;
  aiPotential?: string;
  aiWillDo?: string;
  cooldown?: DurationValue;
  isShown?: string;
  isValid?: string;
  isValidShowingFailuresOnly?: string;
  cost?: DecisionCost;
  effect?: string;
  widget?: string;
  /** Preserved unknown/unparsed Clausewitz content inside the decision block. */
  rawExtra?: string;
}

export type EventType =
  | 'character_event'
  | 'letter_event'
  | 'activity_event'
  | 'feast_event'
  | 'court_event'
  | 'story_cycle_event'
  | 'duel_event'
  | 'empty'
  | string;

export type EventPortraitSlot =
  | 'left_portrait'
  | 'right_portrait'
  | 'lower_left_portrait'
  | 'lower_center_portrait'
  | 'lower_right_portrait'
  | 'center_portrait';

export interface EventPortrait {
  slot: EventPortraitSlot;
  character: string;
  animation?: string;
  triggeredAnimation?: string;
  outfitTags?: string[];
  rawExtra?: string;
}

export interface EventOption {
  /** Option localization key (e.g. my_event.0001.a). */
  name: string;
  nameLoc?: string;
  flavor?: string;
  flavorLoc?: string;
  trigger?: string;
  showAsUnavailable?: string;
  exclusive?: boolean;
  fallback?: boolean;
  skill?: string;
  trait?: string;
  highlightPortrait?: string;
  effect?: string;
  aiChance?: string;
  rawExtra?: string;
}

export interface EventData {
  /** Full event ID including namespace (e.g. my_mod.0001). */
  id: string;
  namespace?: string;
  type?: EventType;
  title?: string;
  titleLoc?: string;
  desc?: string;
  descLoc?: string;
  theme?: string;
  overrideBackground?: string;
  overrideIcon?: string;
  hidden?: boolean;
  orphan?: boolean;
  cooldown?: DurationValue | string;
  portraits: EventPortrait[];
  trigger?: string;
  weightMultiplier?: string;
  immediate?: string;
  options: EventOption[];
  after?: string;
  /** Preserved unknown/unparsed Clausewitz content inside the event block. */
  rawExtra?: string;
}

export interface ModifierData {
  /** Modifier script ID (block key in common/modifiers/*.txt). */
  id: string;
  name?: string;
  nameLoc?: string;
  desc?: string;
  descLoc?: string;
  icon?: string;
  stacking?: boolean;
  hideEffects?: boolean;
  scale?: string;
  /** Numeric/boolean/string modifier values. */
  stats: StatMap;
  /** Preserved unknown/unparsed Clausewitz content inside the modifier block. */
  rawExtra?: string;
}

export interface EntityFileListItem {
  relativePath: string;
  absolutePath: string;
  fileName: string;
  kind: EntityKind;
  size: number;
  modifiedAt: number;
  entryCount?: number;
}

export interface EntityFileResult<T> {
  relativePath: string;
  absolutePath: string;
  kind: EntityKind;
  entries: T[];
  rawContent: string;
  /** Optional file-level namespace (used by events/*.txt). */
  namespace?: string;
  /** Optional file-level header metadata/comments. */
  header?: Record<string, string>;
  issues: ValidationIssue[];
}

export interface SaveEntitiesInput<T> {
  modPath: string;
  relativePath: string;
  entries: T[];
  namespace?: string;
  header?: Record<string, string>;
  language?: SupportedLanguage;
  syncLocalization?: boolean;
  localizationEntries?: LocalizationEntry[];
  backup?: boolean;
}

export interface SaveEntitiesResult {
  success: boolean;
  relativePath: string;
  absolutePath: string;
  entryCount: number;
  writtenContent: string;
  issues: ValidationIssue[];
  backupPath?: string;
  localizationUpdated?: boolean;
}

// ---------------------------------------------------------------------------
// Localization
// ---------------------------------------------------------------------------

export interface LocalizationEntry {
  key: string;
  version: number;
  value: string;
  comment?: string;
}

export interface LocalizationFileListItem {
  relativePath: string;
  absolutePath: string;
  fileName: string;
  language: SupportedLanguage;
  size: number;
  modifiedAt: number;
  entryCount?: number;
}

export interface LocalizationFile {
  relativePath: string;
  absolutePath: string;
  language: SupportedLanguage;
  /** e.g. "l_simp_chinese" or "l_english" */
  headerKey: string;
  entries: LocalizationEntry[];
  hasBom: boolean;
  issues: ValidationIssue[];
}

export interface SaveLocalizationInput {
  modPath: string;
  relativePath: string;
  language: SupportedLanguage;
  entries: LocalizationEntry[];
  headerKey?: string;
  backup?: boolean;
}

export interface SaveLocalizationResult {
  success: boolean;
  relativePath: string;
  absolutePath: string;
  entryCount: number;
  hasBom: boolean;
  issues: ValidationIssue[];
  backupPath?: string;
}

// ---------------------------------------------------------------------------
// Vanilla CK3 Browser & DDS Preview
// ---------------------------------------------------------------------------

export type VanillaCategory =
  | 'ethnicities'
  | 'cultures'
  | 'genes'
  | 'dna'
  | 'portraits'
  | 'assets'
  | 'models'
  | 'history'
  | 'traits'
  | 'decisions'
  | 'events'
  | 'modifiers'
  | 'localization'
  | 'icons'
  | 'gfx'
  | 'other';

export interface VanillaFileEntry {
  relativePath: string;
  absolutePath: string;
  fileName: string;
  category: VanillaCategory;
  extension: string;
  size: number;
  modifiedAt: number;
}

export interface VanillaAssetInfo {
  id: string;
  name: string;
  sourceFile: string;
  category: VanillaCategory;
  icon?: string;
  previewDataUrl?: string;
}

export interface VanillaIndex {
  ck3InstallPath: string;
  version: string;
  indexedAt: number;
  totalFiles: number;
  counts: Record<VanillaCategory, number>;
  traitIds: string[];
  decisionIds: string[];
  modifierIds: string[];
  eventNamespaces: string[];
  iconPaths: string[];
  errors?: string[];
}

export interface ListVanillaFilesInput {
  searchContent?: boolean;
  category?: VanillaCategory | 'all';
  subPath?: string;
  search?: string;
  extension?: string;
  limit?: number;
  offset?: number;
}

export interface ListVanillaFilesResult {
  total: number;
  offset: number;
  limit: number;
  files: VanillaFileEntry[];
}

export interface CopyVanillaToModInput {
  vanillaRelativePath: string;
  modPath: string;
  targetRelativePath?: string;
  overwrite?: boolean;
}

export interface CopyVanillaToModResult {
  backupPath?: string;
  success: boolean;
  sourcePath: string;
  targetPath: string;
  targetRelativePath: string;
  bytesCopied: number;
  message?: string;
}

export interface DdsPreviewInput {
  filePath: string;
  modPath?: string;
  maxSize?: number;
}

export interface DdsPreviewResult {
  success: boolean;
  dataUrl?: string;
  width?: number;
  height?: number;
  format?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Total Conversion v0.2: Landed Titles
// ---------------------------------------------------------------------------

export type TitleTier = 'h' | 'e' | 'k' | 'd' | 'c' | 'b';

export interface LandedTitleNode {
  id: string;
  tier: TitleTier;
  color?: [number, number, number];
  capital?: string;
  province?: number;
  definiteForm?: boolean;
  canBeNamedAfterDynasty?: boolean;
  landless?: boolean;
  extraRaw?: string;
  children: LandedTitleNode[];
}

export interface LandedTitlesFileResult {
  relativePath: string;
  absolutePath?: string;
  header: Record<string, string>;
  titles: LandedTitleNode[];
  issues: ValidationIssue[];
  rawContent: string;
}

export interface SaveLandedTitlesInput {
  modPath: string;
  relativePath: string;
  titles: LandedTitleNode[];
  header?: Record<string, string>;
  backup?: boolean;
}

// ---------------------------------------------------------------------------
// Total Conversion v0.2: Bookmarks & History
// ---------------------------------------------------------------------------

export interface BookmarkCharacter {
  id: string;
  name: string;
  nameLoc?: string;
  dynasty?: string;
  dynastyHouse?: string;
  religion?: string;
  culture?: string;
  government?: string;
  fallbackGovernment?: string;
  difficulty?: string;
  historyId?: string | number;
  birth?: string;
  title?: string;
  animation?: string;
  position?: [number, number];
  extraRaw?: string;
}

export interface BookmarkData {
  id: string;
  startDate: string;
  isPlayable?: boolean;
  group?: string;
  recommended?: boolean;
  weight?: string;
  characters: BookmarkCharacter[];
  extraRaw?: string;
}

export interface BookmarksFileResult {
  relativePath: string;
  absolutePath?: string;
  header: Record<string, string>;
  bookmarks: BookmarkData[];
  issues: ValidationIssue[];
  rawContent: string;
}

export interface SaveBookmarksInput {
  modPath: string;
  relativePath: string;
  bookmarks: BookmarkData[];
  header?: Record<string, string>;
  backup?: boolean;
}

export interface HistoryDateBlock {
  date: string;
  rawContent: string;
}

export interface HistoryCharacter {
  id: string;
  name?: string;
  female?: boolean;
  dynasty?: string;
  dynastyHouse?: string;
  religion?: string;
  culture?: string;
  dna?: string;
  father?: string;
  mother?: string;
  martial?: number;
  diplomacy?: number;
  stewardship?: number;
  intrigue?: number;
  learning?: number;
  prowess?: number;
  traits: string[];
  dateEvents: HistoryDateBlock[];
  extraRaw?: string;
}

export interface HistoryCharactersFileResult {
  relativePath: string;
  absolutePath?: string;
  header: Record<string, string>;
  characters: HistoryCharacter[];
  totalCount: number;
  offset: number;
  limit: number;
  issues: ValidationIssue[];
  rawContent: string;
}

export interface SaveHistoryCharactersInput {
  modPath: string;
  relativePath: string;
  characters: HistoryCharacter[];
  header?: Record<string, string>;
  backup?: boolean;
}

export interface HistoryTitleChange {
  date: string;
  holder?: string;
  liege?: string;
  government?: string;
  changeDevelopmentLevel?: number;
  extraRaw?: string;
}

export interface HistoryTitleEntry {
  titleId: string;
  changes: HistoryTitleChange[];
  extraRaw?: string;
}

export interface HistoryTitlesFileResult {
  relativePath: string;
  absolutePath?: string;
  header: Record<string, string>;
  entries: HistoryTitleEntry[];
  issues: ValidationIssue[];
  rawContent: string;
}

export interface SaveHistoryTitlesInput {
  modPath: string;
  relativePath: string;
  entries: HistoryTitleEntry[];
  header?: Record<string, string>;
  backup?: boolean;
}

export interface HistoryProvinceEntry {
  provinceId: number;
  name?: string;
  culture?: string;
  religion?: string;
  holding?: string;
  buildings?: string[];
  dateEvents: HistoryDateBlock[];
  extraRaw?: string;
}

export interface HistoryProvincesFileResult {
  relativePath: string;
  absolutePath?: string;
  header: Record<string, string>;
  entries: HistoryProvinceEntry[];
  issues: ValidationIssue[];
  rawContent: string;
}

export interface SaveHistoryProvincesInput {
  modPath: string;
  relativePath: string;
  entries: HistoryProvinceEntry[];
  header?: Record<string, string>;
  backup?: boolean;
}

// ---------------------------------------------------------------------------
// Total Conversion v0.2: Map Studio
// ---------------------------------------------------------------------------

export interface MapProvinceDef {
  id: number;
  r: number;
  g: number;
  b: number;
  name: string;
}

export interface MapDataBundle {
  source: 'mod' | 'vanilla';
  provincesPngDataUrl: string;
  width: number;
  height: number;
  definitions: MapProvinceDef[];
  provinceToTitle: Record<number, string>;
  provinceHistory: Record<number, HistoryProvinceEntry>;
  definitionSource: 'mod' | 'vanilla';
  warnings?: string[];
}

export interface SaveMapProvincesInput {
  modPath: string;
  provincesPngBase64?: string;
  definitions?: MapProvinceDef[];
  backup?: boolean;
}

export interface SaveMapProvincesResult {
  success: boolean;
  savedPngPath?: string;
  savedDefinitionPath?: string;
  definitionCount?: number;
  backupPaths?: string[];
  warnings?: string[];
}

export interface UpdateProvinceHistoryInput {
  modPath: string;
  provinceId: number;
  entry: HistoryProvinceEntry;
  relativePath?: string;
  backup?: boolean;
}

// ---------------------------------------------------------------------------
// Total Conversion v0.2: 3D Models (.mesh), .asset & DNA
// ---------------------------------------------------------------------------

export interface PdxSubMesh {
  name: string;
  /** The .asset meshsettings key uses the unsuffixed shape and its local material index. */
  shapeName: string;
  materialIndex: number;
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  materialName?: string;
  diffuseTexture?: string;
  normalTexture?: string;
  specularTexture?: string;
}

export interface PdxMeshLocator {
  name: string;
  position?: number[];
  rotation?: number[];
  parent?: string;
}

export interface PdxMeshData {
  filePath: string;
  source: 'mod' | 'vanilla';
  version: string;
  subMeshes: PdxSubMesh[];
  bones: string[];
  locators: PdxMeshLocator[];
  vertexCount: number;
  triangleCount: number;
  diffuseDataUrl?: string;
  diffusePath?: string;
  /** Additional PNG previews by resolved path. The first preview is kept above for the inspector. */
  additionalDiffuseTextures?: Record<string, string>;
  warnings?: string[];
}

export interface ModelFileEntry {
  relativePath: string;
  name: string;
  source: 'mod' | 'vanilla';
  kind: 'mesh' | 'asset' | 'dna';
  size: number;
}

export interface ListModelFilesInput {
  modPath?: string;
  source?: 'mod' | 'vanilla' | 'all';
  kind?: 'mesh' | 'asset' | 'dna' | 'all';
  search?: string;
  limit?: number;
  offset?: number;
}

export interface AssetPdxMeshEntry {
  name: string;
  file: string;
  scale?: number;
  animations?: Array<{ id: string; type: string }>;
  extraRaw?: string;
}

export interface AssetEntityEntry {
  name: string;
  pdxmesh?: string;
  scale?: number;
  /** Repeated locator names can have different positions. Keep their order. */
  locators?: Array<{ name: string; extraRaw?: string }>;
  extraRaw?: string;
}

export interface AssetFileData {
  relativePath: string;
  source: 'mod' | 'vanilla';
  meshes: AssetPdxMeshEntry[];
  entities: AssetEntityEntry[];
  extraRaw?: string;
  rawContent: string;
  issues: ValidationIssue[];
}

export interface SaveAssetInput {
  modPath: string;
  relativePath: string;
  data: AssetFileData;
  overwrite?: boolean;
  backup?: boolean;
}

export interface DnaGeneValue {
  gene: string;
  template: string;
  value: number;
  secondaryTemplate?: string;
  secondaryValue?: number;
}

export interface DnaEntry {
  id: string;
  enabled?: boolean;
  type?: string;
  genes: DnaGeneValue[];
  portraitExtraRaw?: string;
  genesExtraRaw?: string;
  /** Entries with a DNA string need no synthetic portrait_info block. */
  hasGenesBlock?: boolean;
  extraRaw?: string;
}

export interface DnaFileData {
  relativePath: string;
  source: 'mod' | 'vanilla';
  entries: DnaEntry[];
  header: Record<string, string>;
  extraRaw?: string;
  rawContent: string;
  issues: ValidationIssue[];
}

export interface SaveDnaInput {
  modPath: string;
  relativePath: string;
  entries: DnaEntry[];
  header?: Record<string, string>;
  extraRaw?: string;
  rawContent?: string;
  overwrite?: boolean;
  backup?: boolean;
}

export interface ExportObjInput {
  filePath: string;
  source: 'mod' | 'vanilla';
  modPath?: string;
  targetPath?: string;
}

export interface ExportObjResult {
  success: boolean;
  objContent?: string;
  savedPath?: string;
  vertexCount: number;
  triangleCount: number;
  message?: string;
}

// ---------------------------------------------------------------------------
// Total Conversion v0.2: Cross-Mod Conflict & Broken-Link Analyzer
// ---------------------------------------------------------------------------

export interface ModConflictItem {
  relativePath: string;
  otherModId: string;
  otherModName: string;
  otherSource: 'vanilla' | 'workshop' | 'local';
  otherOrder?: number;
  detail: string;
  severity: ValidationSeverity;
}

export interface BrokenLinkIssue {
  file: string;
  line?: number;
  category: string;
  reference: string;
  message: string;
  severity: ValidationSeverity;
}

export interface ConflictAnalysisReport {
  scope: 'enabled' | 'preview' | 'installed';
  currentOrder?: number;
  notes: string[];
  conflicts: ModConflictItem[];
  brokenLinks: BrokenLinkIssue[];
  scannedModFiles: number;
  scannedWorkshopMods: number;
  scannedLocalMods: number;
  durationMs: number;
}
