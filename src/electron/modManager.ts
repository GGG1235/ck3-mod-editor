import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  STANDARD_MOD_FOLDERS,
  buildStarterModFiles,
  createDefaultDescriptor,
  parseDecisionsFile,
  parseEventsFile,
  parseLocalizationYml,
  parseModDescriptor,
  parseModifiersFile,
  parseTraitsFile,
  serializeDecisionsFile,
  serializeEventsFile,
  serializeLocalizationYml,
  serializeModDescriptor,
  serializeModifiersFile,
  serializeTraitsFile,
  validateContent,
} from '../core';
import type {
  CreateFileInput,
  CreateModInput,
  DecisionData,
  DeleteFileResult,
  DeleteModInput,
  DeleteModResult,
  EntityFileListItem,
  EntityFileResult,
  EntityKind,
  EventData,
  FileReadResult,
  FileTreeNode,
  FileWriteInput,
  FileWriteResult,
  LocalizationEntry,
  LocalizationFile,
  LocalizationFileListItem,
  ModDescriptor,
  ModEntityCounts,
  ModSummary,
  ModifierData,
  SaveEntitiesInput,
  SaveEntitiesResult,
  SaveLocalizationInput,
  SaveLocalizationResult,
  SupportedLanguage,
  TraitData,
  UpdateModDescriptorInput,
  ValidateContentInput,
  ValidationIssue,
} from '../shared/types';
import {
  buildFileTree,
  inferLocalizationLanguage,
  isStrictlyInside,
  isValidModId,
  normalizeRelativePath,
  readUtf8File,
  resolveSafeChildPath,
  resolveModWritePath,
  toPosixPath,
  walkFilesRecursive,
  writeUtf8File,
} from './fsUtils';
import { isScriptFile, isTextFile } from '../shared/fileKinds';
import { validateEthnicityReferences } from './ethnicityValidation';
import { loadSettings, recordRecentMod } from './settings';

function getEntitySubdir(kind: EntityKind): string {
  switch (kind) {
    case 'traits':
      return 'common/traits';
    case 'decisions':
      return 'common/decisions';
    case 'events':
      return 'events';
    case 'modifiers':
      return 'common/modifiers';
  }
}

function countModEntities(modDir: string): { fileCount: number; counts: ModEntityCounts } {
  const allFiles = walkFilesRecursive(
    modDir,
    (_p, entry) => entry.name !== 'Thumbs.db' && entry.name !== '.DS_Store'
  );
  const counts: ModEntityCounts = {
    traits: 0,
    decisions: 0,
    events: 0,
    modifiers: 0,
    localizationFiles: 0,
  };

  for (const fullPath of allFiles) {
    const rel = toPosixPath(path.relative(modDir, fullPath)).toLowerCase();
    const ext = path.extname(rel);
    if (ext === '.yml' && rel.startsWith('localization/')) {
      counts.localizationFiles++;
      continue;
    }
    if (ext !== '.txt') continue;
    try {
      if (rel.startsWith('common/traits/')) {
        counts.traits += parseTraitsFile(readUtf8File(fullPath).content).entries.length;
      } else if (rel.startsWith('common/decisions/')) {
        counts.decisions += parseDecisionsFile(readUtf8File(fullPath).content).entries.length;
      } else if (rel.startsWith('events/')) {
        counts.events += parseEventsFile(readUtf8File(fullPath).content).events.length;
      } else if (rel.startsWith('common/modifiers/')) {
        counts.modifiers += parseModifiersFile(readUtf8File(fullPath).content).entries.length;
      }
    } catch {
      // Keep listing resilient even if a user mod file is malformed
    }
  }

  return { fileCount: allFiles.length, counts };
}

function buildModSummary(modDir: string, modsRoot: string): ModSummary | null {
  if (!fs.existsSync(modDir) || !fs.statSync(modDir).isDirectory()) {
    return null;
  }
  const id = path.basename(modDir);
  const descriptorPath = path.join(modDir, 'descriptor.mod');
  const externalDescriptorPath = path.join(modsRoot, `${id}.mod`);
  const hasInternal = fs.existsSync(descriptorPath);
  const hasExternal = fs.existsSync(externalDescriptorPath);

  if (!hasInternal && !hasExternal) {
    return null;
  }

  let descriptor: ModDescriptor;
  let hasWarning = false;
  let warningMessage: string | undefined;

  try {
    const descText = hasInternal
      ? readUtf8File(descriptorPath).content
      : readUtf8File(externalDescriptorPath).content;
    descriptor = parseModDescriptor(descText);
  } catch (err) {
    descriptor = {
      name: id,
      version: '1.0.0',
      supportedVersion: '1.21.*',
      tags: [],
    };
    hasWarning = true;
    warningMessage = `解析 descriptor.mod 失败: ${(err as Error).message}`;
  }

  if (!hasInternal) {
    hasWarning = true;
    warningMessage = warningMessage || '缺少内部 descriptor.mod 文件';
  } else if (!hasExternal) {
    hasWarning = true;
    warningMessage = warningMessage || `缺少外部启动器索引文件 ${id}.mod`;
  }

  const stat = fs.statSync(modDir);
  const { fileCount, counts } = countModEntities(modDir);

  return {
    id,
    name: descriptor.name || id,
    directoryPath: modDir,
    descriptorPath,
    externalDescriptorPath: hasExternal ? externalDescriptorPath : undefined,
    descriptor,
    fileCount,
    entityCounts: counts,
    lastModified: stat.mtimeMs,
    hasWarning,
    warningMessage,
  };
}

export function listMods(modsDirectory?: string): ModSummary[] {
  const settings = loadSettings();
  const rootDir = path.normalize((modsDirectory || settings.modsDirectory || '').trim());

  // Gracefully tolerate missing Documents/Paradox Interactive/Crusader Kings III/mod
  if (!rootDir || !fs.existsSync(rootDir)) {
    return [];
  }

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const summaries: ModSummary[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const summary = buildModSummary(path.join(rootDir, entry.name), rootDir);
    if (summary) {
      summaries.push(summary);
    }
  }

  summaries.sort((a, b) => b.lastModified - a.lastModified);
  return summaries;
}

export function createMod(input: CreateModInput): ModSummary {
  const id = (input.id || '').trim();
  if (!isValidModId(id)) {
    throw new Error('Mod 文件夹 ID 只能包含英文字母、数字、下划线(_)和连字符(-)，且需以字母或数字开头。');
  }
  const name = (input.name || '').trim();
  if (!name) {
    throw new Error('Mod 显示名称不能为空。');
  }

  const settings = loadSettings();
  const parentDir = path.normalize((input.parentDir || settings.modsDirectory).trim());
  fs.mkdirSync(parentDir, { recursive: true });

  const modDir = resolveSafeChildPath(parentDir, id);
  if (fs.existsSync(modDir)) {
    throw new Error(`Mod 目录已存在: ${modDir}`);
  }

  const externalModPath = resolveSafeChildPath(parentDir, `${id}.mod`);
  if (fs.existsSync(externalModPath)) {
    throw new Error(`外部描述符文件已存在: ${externalModPath}`);
  }

  // Create standard CK3 mod directory skeleton
  for (const folder of STANDARD_MOD_FOLDERS) {
    fs.mkdirSync(path.join(modDir, folder), { recursive: true });
  }

  // Write descriptor.mod + starter files (if requested)
  const starterFiles = buildStarterModFiles({
    ...input,
    id,
    name,
    defaultLanguage: input.defaultLanguage ?? settings.defaultLanguage,
  });

  for (const file of starterFiles) {
    const absTarget = resolveSafeChildPath(modDir, file.relativePath);
    writeUtf8File(absTarget, file.content, { bom: file.bom, lineEnding: 'lf' });
  }

  // Write external launcher descriptor `<modsRoot>/<id>.mod` with forward-slash `path="mod/<id>"`
  const descriptor: ModDescriptor = {
    ...createDefaultDescriptor({
      name,
      version: input.version,
      supportedVersion: input.supportedVersion,
      tags: input.tags,
      picture: input.picture,
    }),
    ...(input.replacePaths && input.replacePaths.length > 0
      ? { replacePaths: [...input.replacePaths] }
      : {}),
    ...(input.dependencies && input.dependencies.length > 0
      ? { dependencies: [...input.dependencies] }
      : {}),
  };

  // Ensure internal descriptor.mod also carries replace_path & dependencies if provided
  if (
    (descriptor.replacePaths && descriptor.replacePaths.length > 0) ||
    (descriptor.dependencies && descriptor.dependencies.length > 0)
  ) {
    const internalContent = serializeModDescriptor(descriptor, { includePath: false });
    writeUtf8File(path.join(modDir, 'descriptor.mod'), internalContent, {
      bom: false,
      lineEnding: 'lf',
    });
  }

  const externalContent = serializeModDescriptor(descriptor, {
    includePath: true,
    externalPathId: id,
  });
  writeUtf8File(externalModPath, externalContent, { bom: false, lineEnding: 'lf' });

  recordRecentMod(id);

  const summary = buildModSummary(modDir, parentDir);
  if (!summary) {
    throw new Error('创建 Mod 后无法读取其元数据。');
  }
  return summary;
}

export function updateModDescriptor(input: UpdateModDescriptorInput): ModSummary {
  const modDir = path.resolve(input.modPath);
  if (!fs.existsSync(modDir) || !fs.statSync(modDir).isDirectory()) {
    throw new Error(`Mod 目录不存在: ${input.modPath}`);
  }
  const parentDir = path.dirname(modDir);
  const id = path.basename(modDir);

  const cleaned: ModDescriptor = {
    ...input.descriptor,
    name: (input.descriptor.name || id).trim(),
    version: (input.descriptor.version || '1.0.0').trim(),
    supportedVersion: (input.descriptor.supportedVersion || '1.21.*').trim(),
    tags: Array.isArray(input.descriptor.tags) ? input.descriptor.tags.filter(Boolean) : [],
    replacePaths: Array.isArray(input.descriptor.replacePaths)
      ? Array.from(
          new Set(
            input.descriptor.replacePaths
              .map((p) => toPosixPath(p.trim()).replace(/^\/+/, ''))
              .filter(Boolean)
          )
        )
      : undefined,
    dependencies: Array.isArray(input.descriptor.dependencies)
      ? Array.from(
          new Set(input.descriptor.dependencies.map((d) => d.trim()).filter(Boolean))
        )
      : undefined,
  };

  // Write internal descriptor.mod (without path=)
  const internalContent = serializeModDescriptor(cleaned, { includePath: false });
  writeUtf8File(path.join(modDir, 'descriptor.mod'), internalContent, {
    bom: false,
    lineEnding: 'lf',
  });

  // Write external `<id>.mod` (with forward-slash `path="mod/<id>"`)
  const externalModPath = path.join(parentDir, `${id}.mod`);
  const externalContent = serializeModDescriptor(cleaned, {
    includePath: true,
    externalPathId: id,
  });
  writeUtf8File(externalModPath, externalContent, {
    bom: false,
    lineEnding: 'lf',
  });

  const summary = buildModSummary(modDir, parentDir);
  if (!summary) {
    throw new Error('更新 descriptor.mod 后无法重新读取 Mod 信息。');
  }
  return summary;
}

export function deleteMod(input: DeleteModInput): DeleteModResult {
  const settings = loadSettings();
  const targetModPath = path.resolve(input.modPath);
  const parentDir = path.dirname(targetModPath);
  const modId = path.basename(targetModPath);

  if (!fs.existsSync(targetModPath) || !fs.statSync(targetModPath).isDirectory()) {
    throw new Error(`未找到要删除的 Mod 目录: ${targetModPath}`);
  }

  // Safety guard: ensure targetModPath is strictly inside configured modsDirectory
  // (or at least looks like a valid CK3 mod folder containing descriptor.mod)
  const configuredRoot = path.resolve(settings.modsDirectory);
  const inConfiguredRoot = isStrictlyInside(configuredRoot, targetModPath);
  const hasDescriptor = fs.existsSync(path.join(targetModPath, 'descriptor.mod'));
  if (!inConfiguredRoot && !hasDescriptor) {
    throw new Error('安全检查未通过：禁止删除不含 descriptor.mod 且不在 Mod 根目录中的目录。');
  }

  fs.rmSync(targetModPath, { recursive: true, force: true });

  let deletedDescriptorPath: string | undefined;
  if (input.deleteDescriptor !== false) {
    const extDescriptor = path.join(parentDir, `${modId}.mod`);
    if (fs.existsSync(extDescriptor)) {
      fs.rmSync(extDescriptor, { force: true });
      deletedDescriptorPath = extDescriptor;
    }
  }

  return {
    success: true,
    deletedModPath: targetModPath,
    deletedDescriptorPath,
  };
}

export function getModFileTree(modPath: string): FileTreeNode[] {
  const resolved = path.resolve(modPath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Mod 目录不存在: ${modPath}`);
  }
  return buildFileTree(resolved);
}

export function readModFile(modPath: string, relativePath: string): FileReadResult {
  const absPath = resolveSafeChildPath(modPath, relativePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`文件不存在: ${relativePath}`);
  }
  if (!isTextFile(relativePath)) throw new Error('该文件不支持文本编辑。');
  const info = readUtf8File(absPath);
  if (info.content.includes('\0') || info.content.includes('\uFFFD')) {
    throw new Error('文件含二进制数据或无效 UTF-8，禁止以文本方式保存。');
  }
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  const issues = validateModContent({ content: info.content, relativePath: relNorm, modPath }, info.hasBom);

  return {
    relativePath: relNorm,
    absolutePath: absPath,
    content: info.content,
    encoding: 'utf-8',
    hasBom: info.hasBom,
    lineEnding: info.lineEnding,
    size: info.size,
    modifiedAt: info.modifiedAt,
    issues,
  };
}

export function writeModFile(input: FileWriteInput): FileWriteResult {
  const settings = loadSettings();
  const absPath = resolveModWritePath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const isYml = relNorm.toLowerCase().endsWith('.yml');
  const bom = input.bom ?? (isYml ? true : undefined);
  const shouldBackup = input.backup ?? settings.autoBackupOnSave;
  const shouldValidate = input.validate ?? settings.autoValidateOnSave;

  if (!isTextFile(relNorm)) throw new Error('该文件不支持文本编辑。');
  if (input.expectedModifiedAt !== undefined &&
      fs.statSync(absPath, { throwIfNoEntry: false })?.mtimeMs !== input.expectedModifiedAt) {
    throw new Error('文件已在外部修改或删除，请先保留当前更改并重新打开文件。');
  }
  const issues = shouldValidate
    ? validateModContent({ content: input.content, relativePath: relNorm, modPath: input.modPath }, bom)
    : [];
  if (issues.some(issue => issue.severity === 'error')) {
    return { success: false, relativePath: relNorm, absolutePath: absPath, bytesWritten: 0, issues };
  }
  const { bytesWritten, backupPath } = writeUtf8File(absPath, input.content, {
    bom,
    lineEnding: input.lineEnding,
    backup: shouldBackup,
  });

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    bytesWritten,
    modifiedAt: fs.statSync(absPath).mtimeMs,
    issues,
    backupPath,
  };
}

export function createModFile(input: CreateFileInput): FileWriteResult {
  const absPath = resolveModWritePath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));

  if (input.isDirectory) {
    fs.mkdirSync(absPath, { recursive: true });
    return {
      success: true,
      relativePath: relNorm,
      absolutePath: absPath,
      bytesWritten: 0,
      issues: [],
    };
  }

  if (fs.existsSync(absPath)) {
    throw new Error(`目标文件已存在: ${relNorm}`);
  }

  const isYml = relNorm.toLowerCase().endsWith('.yml');
  if (!isTextFile(relNorm)) throw new Error('仅允许新建可编辑的文本文件。');
  const bom = input.bom ?? isYml;
  const content = input.content ?? '';
  const issues = content ? validateModContent({ content, relativePath: relNorm, modPath: input.modPath }, bom) : [];
  if (issues.some(issue => issue.severity === 'error')) {
    return { success: false, relativePath: relNorm, absolutePath: absPath, bytesWritten: 0, issues };
  }
  const { bytesWritten } = writeUtf8File(absPath, content, { bom });

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    bytesWritten,
    issues,
  };
}

export function deleteModFile(modPath: string, relativePath: string): DeleteFileResult {
  const absPath = resolveModWritePath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  if (!isStrictlyInside(modPath, absPath)) {
    throw new Error('不能删除 Mod 根目录本身。');
  }
  if (!fs.existsSync(absPath)) {
    throw new Error(`文件不存在: ${relNorm}`);
  }
  if (!fs.statSync(absPath).isFile()) throw new Error('只能删除单个文件。');
  fs.unlinkSync(absPath);
  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
  };
}

export function validateModContent(input: ValidateContentInput, hasBom?: boolean): ValidationIssue[] {
  if (input.relativePath && (!input.fileType || input.fileType === 'auto') && !isScriptFile(input.relativePath)) return [];
  const issues = validateContent(input.content, input.fileType ?? 'auto', input.relativePath, hasBom);
  if (input.modPath && input.relativePath && !issues.some(issue => issue.severity === 'error')) {
    issues.push(...validateEthnicityReferences(input.modPath, input.relativePath, input.content));
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Localization Helpers
// ---------------------------------------------------------------------------

function buildLocalizationMap(modPath: string, language?: SupportedLanguage): Map<string, string> {
  const settings = loadSettings();
  const targetLang = language ?? settings.defaultLanguage;
  const map = new Map<string, string>();
  const locDir = path.join(modPath, 'localization', targetLang);
  if (!fs.existsSync(locDir)) return map;

  const ymlFiles = walkFilesRecursive(locDir, (_p, e) => e.name.toLowerCase().endsWith('.yml'));
  for (const file of ymlFiles) {
    try {
      const parsed = parseLocalizationYml(readUtf8File(file).content, targetLang);
      for (const entry of parsed.entries) {
        map.set(entry.key, entry.value);
      }
    } catch {
      // ignore invalid localization file when enriching display text
    }
  }
  return map;
}

function upsertLocalizationEntries(
  modPath: string,
  language: SupportedLanguage,
  updates: LocalizationEntry[],
  backup?: boolean
): boolean {
  if (updates.length === 0) return false;
  const locDir = path.join(modPath, 'localization', language);
  fs.mkdirSync(locDir, { recursive: true });

  const existingFiles = walkFilesRecursive(locDir, (_p, e) =>
    e.name.toLowerCase().endsWith('.yml')
  ).sort();

  const modSlug = path.basename(path.resolve(modPath)).replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  const targetFile =
    existingFiles[0] || path.join(locDir, `${modSlug}_l_${language}.yml`);

  let existingEntries: LocalizationEntry[] = [];
  if (fs.existsSync(targetFile)) {
    existingEntries = parseLocalizationYml(readUtf8File(targetFile).content, language).entries;
  }

  const byKey = new Map<string, LocalizationEntry>();
  for (const item of existingEntries) {
    byKey.set(item.key, item);
  }
  for (const item of updates) {
    byKey.set(item.key, {
      key: item.key,
      version: item.version ?? 0,
      value: item.value,
      ...(item.comment ? { comment: item.comment } : {}),
    });
  }

  const serialized = serializeLocalizationYml(Array.from(byKey.values()), language);
  writeUtf8File(targetFile, serialized, { bom: true, backup });
  return true;
}

// ---------------------------------------------------------------------------
// Structured Entity CRUD
// ---------------------------------------------------------------------------

export function listEntityFiles(modPath: string, kind: EntityKind): EntityFileListItem[] {
  const subdir = getEntitySubdir(kind);
  const absDir = resolveSafeChildPath(modPath, subdir);
  if (!fs.existsSync(absDir)) {
    return [];
  }

  const files = walkFilesRecursive(absDir, (_p, e) => e.name.toLowerCase().endsWith('.txt'));
  const items: EntityFileListItem[] = [];

  for (const fullPath of files) {
    const stat = fs.statSync(fullPath);
    const rel = normalizeRelativePath(path.relative(modPath, fullPath));
    let entryCount: number | undefined;
    try {
      const content = readUtf8File(fullPath).content;
      if (kind === 'traits') entryCount = parseTraitsFile(content).entries.length;
      else if (kind === 'decisions') entryCount = parseDecisionsFile(content).entries.length;
      else if (kind === 'events') entryCount = parseEventsFile(content).events.length;
      else if (kind === 'modifiers') entryCount = parseModifiersFile(content).entries.length;
    } catch {
      entryCount = undefined;
    }

    items.push({
      relativePath: rel,
      absolutePath: fullPath,
      fileName: path.basename(fullPath),
      kind,
      size: stat.size,
      modifiedAt: stat.mtimeMs,
      entryCount,
    });
  }

  items.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'en'));
  return items;
}

export function readTraits(modPath: string, relativePath: string): EntityFileResult<TraitData> {
  const absPath = resolveSafeChildPath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  const rawContent = readUtf8File(absPath).content;
  const parsed = parseTraitsFile(rawContent);
  const locMap = buildLocalizationMap(modPath);

  const entries = parsed.entries.map((t) => ({
    ...t,
    nameLoc: t.nameLoc ?? locMap.get(t.name || `trait_${t.id}`) ?? locMap.get(t.id),
    descLoc: t.descLoc ?? locMap.get(t.desc || `trait_${t.id}_desc`) ?? locMap.get(`${t.id}_desc`),
  }));

  return {
    relativePath: relNorm,
    absolutePath: absPath,
    kind: 'traits',
    entries,
    rawContent,
    header: parsed.header,
    issues: parsed.issues,
  };
}

export function saveTraits(input: SaveEntitiesInput<TraitData>): SaveEntitiesResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const content = serializeTraitsFile(input.entries, input.header);
  const backup = input.backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

  let localizationUpdated = false;
  if (input.syncLocalization && input.localizationEntries?.length) {
    localizationUpdated = upsertLocalizationEntries(
      input.modPath,
      input.language ?? settings.defaultLanguage,
      input.localizationEntries,
      backup
    );
  }

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: input.entries.length,
    writtenContent: content,
    issues,
    backupPath,
    localizationUpdated,
  };
}

export function readDecisions(
  modPath: string,
  relativePath: string
): EntityFileResult<DecisionData> {
  const absPath = resolveSafeChildPath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  const rawContent = readUtf8File(absPath).content;
  const parsed = parseDecisionsFile(rawContent);
  const locMap = buildLocalizationMap(modPath);

  const entries = parsed.entries.map((d) => ({
    ...d,
    titleLoc: d.titleLoc ?? locMap.get(d.title || d.id),
    descLoc: d.descLoc ?? locMap.get(d.desc || `${d.id}_desc`),
    selectionTooltipLoc:
      d.selectionTooltipLoc ?? locMap.get(d.selectionTooltip || `${d.id}_tooltip`),
    confirmTextLoc: d.confirmTextLoc ?? locMap.get(d.confirmText || `${d.id}_confirm`),
  }));

  return {
    relativePath: relNorm,
    absolutePath: absPath,
    kind: 'decisions',
    entries,
    rawContent,
    header: parsed.header,
    issues: parsed.issues,
  };
}

export function saveDecisions(input: SaveEntitiesInput<DecisionData>): SaveEntitiesResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const content = serializeDecisionsFile(input.entries, input.header);
  const backup = input.backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

  let localizationUpdated = false;
  if (input.syncLocalization && input.localizationEntries?.length) {
    localizationUpdated = upsertLocalizationEntries(
      input.modPath,
      input.language ?? settings.defaultLanguage,
      input.localizationEntries,
      backup
    );
  }

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: input.entries.length,
    writtenContent: content,
    issues,
    backupPath,
    localizationUpdated,
  };
}

export function readEvents(modPath: string, relativePath: string): EntityFileResult<EventData> {
  const absPath = resolveSafeChildPath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  const rawContent = readUtf8File(absPath).content;
  const parsed = parseEventsFile(rawContent);
  const locMap = buildLocalizationMap(modPath);

  const entries = parsed.events.map((ev) => ({
    ...ev,
    titleLoc: ev.titleLoc ?? (ev.title ? locMap.get(ev.title) : locMap.get(`${ev.id}.t`)),
    descLoc: ev.descLoc ?? (ev.desc ? locMap.get(ev.desc) : locMap.get(`${ev.id}.desc`)),
    options: ev.options.map((opt) => ({
      ...opt,
      nameLoc: opt.nameLoc ?? locMap.get(opt.name),
      flavorLoc: opt.flavorLoc ?? (opt.flavor ? locMap.get(opt.flavor) : undefined),
    })),
  }));

  return {
    relativePath: relNorm,
    absolutePath: absPath,
    kind: 'events',
    entries,
    rawContent,
    namespace: parsed.namespace,
    header: parsed.header,
    issues: parsed.issues,
  };
}

export function saveEvents(input: SaveEntitiesInput<EventData>): SaveEntitiesResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const ns =
    input.namespace?.trim() ||
    input.entries[0]?.namespace?.trim() ||
    input.entries[0]?.id.split('.')[0]?.trim() ||
    'custom_mod';
  const content = serializeEventsFile(ns, input.entries, input.header);
  const backup = input.backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

  let localizationUpdated = false;
  if (input.syncLocalization && input.localizationEntries?.length) {
    localizationUpdated = upsertLocalizationEntries(
      input.modPath,
      input.language ?? settings.defaultLanguage,
      input.localizationEntries,
      backup
    );
  }

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: input.entries.length,
    writtenContent: content,
    issues,
    backupPath,
    localizationUpdated,
  };
}

export function readModifiers(
  modPath: string,
  relativePath: string
): EntityFileResult<ModifierData> {
  const absPath = resolveSafeChildPath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  const rawContent = readUtf8File(absPath).content;
  const parsed = parseModifiersFile(rawContent);
  const locMap = buildLocalizationMap(modPath);

  const entries = parsed.entries.map((m) => ({
    ...m,
    nameLoc: m.nameLoc ?? locMap.get(m.name || m.id),
    descLoc: m.descLoc ?? locMap.get(m.desc || `${m.id}_desc`),
  }));

  return {
    relativePath: relNorm,
    absolutePath: absPath,
    kind: 'modifiers',
    entries,
    rawContent,
    header: parsed.header,
    issues: parsed.issues,
  };
}

export function saveModifiers(input: SaveEntitiesInput<ModifierData>): SaveEntitiesResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const content = serializeModifiersFile(input.entries, input.header);
  const backup = input.backup ?? settings.autoBackupOnSave;
  const { backupPath } = writeUtf8File(absPath, content, { bom: true, backup });
  const issues = validateContent(content, 'clausewitz', relNorm, true);

  let localizationUpdated = false;
  if (input.syncLocalization && input.localizationEntries?.length) {
    localizationUpdated = upsertLocalizationEntries(
      input.modPath,
      input.language ?? settings.defaultLanguage,
      input.localizationEntries,
      backup
    );
  }

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: input.entries.length,
    writtenContent: content,
    issues,
    backupPath,
    localizationUpdated,
  };
}

// ---------------------------------------------------------------------------
// Localization File CRUD
// ---------------------------------------------------------------------------

export function listLocalizationFiles(
  modPath: string,
  language?: SupportedLanguage
): LocalizationFileListItem[] {
  const locRoot = resolveSafeChildPath(
    modPath,
    language ? `localization/${language}` : 'localization'
  );
  if (!fs.existsSync(locRoot)) {
    return [];
  }

  const files = walkFilesRecursive(locRoot, (_p, e) => e.name.toLowerCase().endsWith('.yml'));
  const items: LocalizationFileListItem[] = [];

  for (const fullPath of files) {
    const stat = fs.statSync(fullPath);
    const rel = normalizeRelativePath(path.relative(modPath, fullPath));
    const lang = inferLocalizationLanguage(rel);
    let entryCount: number | undefined;
    try {
      entryCount = parseLocalizationYml(readUtf8File(fullPath).content, lang).entries.length;
    } catch {
      entryCount = undefined;
    }
    items.push({
      relativePath: rel,
      absolutePath: fullPath,
      fileName: path.basename(fullPath),
      language: lang,
      size: stat.size,
      modifiedAt: stat.mtimeMs,
      entryCount,
    });
  }

  items.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'en'));
  return items;
}

export function readLocalization(modPath: string, relativePath: string): LocalizationFile {
  const absPath = resolveSafeChildPath(modPath, relativePath);
  const relNorm = normalizeRelativePath(path.relative(modPath, absPath));
  const fileInfo = readUtf8File(absPath);
  const fallbackLang = inferLocalizationLanguage(relNorm);
  // Pass raw content with BOM prefix if present so parser's hasBom detection is accurate
  const rawWithBom = fileInfo.hasBom ? `\uFEFF${fileInfo.content}` : fileInfo.content;
  const parsed = parseLocalizationYml(rawWithBom, fallbackLang);
  const issues = validateContent(rawWithBom, 'localization', relNorm, fileInfo.hasBom);

  return {
    relativePath: relNorm,
    absolutePath: absPath,
    language: parsed.language,
    headerKey: parsed.headerKey,
    entries: parsed.entries,
    hasBom: fileInfo.hasBom,
    issues,
  };
}

export function saveLocalization(input: SaveLocalizationInput): SaveLocalizationResult {
  const settings = loadSettings();
  const absPath = resolveSafeChildPath(input.modPath, input.relativePath);
  const relNorm = normalizeRelativePath(path.relative(input.modPath, absPath));
  const serialized = serializeLocalizationYml(input.entries, input.language, input.headerKey);
  const backup = input.backup ?? settings.autoBackupOnSave;

  // serializeLocalizationYml prepends UTF-8 BOM; writeUtf8File normalizes without double-BOM
  writeUtf8File(absPath, serialized, { bom: true, lineEnding: 'lf', backup });
  const issues = validateContent(serialized, 'localization', relNorm, true);

  return {
    success: true,
    relativePath: relNorm,
    absolutePath: absPath,
    entryCount: input.entries.length,
    hasBom: true,
    issues,
  };
}
