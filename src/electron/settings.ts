import { app } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  AppSettings,
  Ck3InstallInfo,
  SupportedLanguage,
  UpdateSettingsInput,
} from '../shared/types';

export const DEFAULT_CK3_INSTALL_PATH = 'E:\\Steam\\steamapps\\common\\Crusader Kings III';

/**
 * Resolve the project root cleanly whether running compiled from
 * `<root>/dist-electron/electron/*.js` or directly via tsx from `<root>/src/electron/*.ts`.
 */
export function resolveProjectRoot(): string {
  const candidateFromDist = path.resolve(__dirname, '..', '..');
  if (fs.existsSync(path.join(candidateFromDist, 'package.json'))) {
    return candidateFromDist;
  }
  const candidateCwd = process.cwd();
  if (fs.existsSync(path.join(candidateCwd, 'package.json'))) {
    return candidateCwd;
  }
  return candidateFromDist;
}

export function getAppDataDir(): string {
  const dir = path.join(resolveProjectRoot(), '.appdata');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getSettingsFilePath(): string {
  return path.join(getAppDataDir(), 'settings.json');
}

export function getDefaultModsDirectory(): string {
  let docsDir: string;
  try {
    docsDir = app.getPath('documents');
  } catch {
    docsDir = path.join(process.env.USERPROFILE || process.cwd(), 'Documents');
  }
  return path.join(docsDir, 'Paradox Interactive', 'Crusader Kings III', 'mod');
}

export function deriveDefaultWorkshopDirectory(ck3InstallPath: string): string {
  const normalized = path.normalize((ck3InstallPath || DEFAULT_CK3_INSTALL_PATH).trim());
  return path.resolve(normalized, '..', '..', 'workshop', 'content', '1158310');
}

export function createDefaultSettings(): AppSettings {
  return {
    ck3InstallPath: DEFAULT_CK3_INSTALL_PATH,
    modsDirectory: getDefaultModsDirectory(),
    workshopDirectory: deriveDefaultWorkshopDirectory(DEFAULT_CK3_INSTALL_PATH),
    defaultLanguage: 'simp_chinese',
    lastOpenedModId: undefined,
    recentModIds: [],
    autoValidateOnSave: true,
    autoBackupOnSave: false,
    preserveRawUnknownFields: true,
    electronUserDataDir: getAppDataDir(),
  };
}

function normalizeLanguage(value: unknown): SupportedLanguage {
  return value === 'english' ? 'english' : 'simp_chinese';
}

function sanitizeSettings(raw: Partial<AppSettings>, fallback: AppSettings): AppSettings {
  const recentModIds = Array.isArray(raw.recentModIds)
    ? Array.from(new Set(raw.recentModIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0))).slice(0, 20)
    : fallback.recentModIds;

  const ck3InstallPath =
    typeof raw.ck3InstallPath === 'string' && raw.ck3InstallPath.trim().length > 0
      ? path.normalize(raw.ck3InstallPath.trim())
      : fallback.ck3InstallPath;

  return {
    ck3InstallPath,
    modsDirectory:
      typeof raw.modsDirectory === 'string' && raw.modsDirectory.trim().length > 0
        ? path.normalize(raw.modsDirectory.trim())
        : fallback.modsDirectory,
    workshopDirectory:
      typeof raw.workshopDirectory === 'string' && raw.workshopDirectory.trim().length > 0
        ? path.normalize(raw.workshopDirectory.trim())
        : fallback.workshopDirectory || deriveDefaultWorkshopDirectory(ck3InstallPath),
    defaultLanguage:
      raw.defaultLanguage !== undefined
        ? normalizeLanguage(raw.defaultLanguage)
        : fallback.defaultLanguage,
    lastOpenedModId:
      typeof raw.lastOpenedModId === 'string' && raw.lastOpenedModId.trim().length > 0
        ? raw.lastOpenedModId.trim()
        : undefined,
    recentModIds,
    autoValidateOnSave:
      typeof raw.autoValidateOnSave === 'boolean'
        ? raw.autoValidateOnSave
        : fallback.autoValidateOnSave,
    autoBackupOnSave:
      typeof raw.autoBackupOnSave === 'boolean'
        ? raw.autoBackupOnSave
        : fallback.autoBackupOnSave,
    preserveRawUnknownFields:
      typeof raw.preserveRawUnknownFields === 'boolean'
        ? raw.preserveRawUnknownFields
        : fallback.preserveRawUnknownFields,
    electronUserDataDir: getAppDataDir(),
  };
}

let cachedSettings: AppSettings | null = null;

export function loadSettings(): AppSettings {
  if (cachedSettings) {
    return { ...cachedSettings, recentModIds: [...cachedSettings.recentModIds] };
  }
  const defaults = createDefaultSettings();
  const filePath = getSettingsFilePath();

  try {
    if (fs.existsSync(filePath)) {
      const rawText = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
      const parsed = JSON.parse(rawText) as Partial<AppSettings>;
      cachedSettings = sanitizeSettings(parsed, defaults);
      return { ...cachedSettings, recentModIds: [...cachedSettings.recentModIds] };
    }
  } catch (err) {
    console.warn('[settings] Failed to read settings.json, falling back to defaults:', err);
  }

  cachedSettings = defaults;
  saveSettings(cachedSettings);
  return { ...cachedSettings, recentModIds: [...cachedSettings.recentModIds] };
}

export function saveSettings(settings: AppSettings): AppSettings {
  const filePath = getSettingsFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const toPersist: AppSettings = {
    ...settings,
    electronUserDataDir: getAppDataDir(),
  };
  fs.writeFileSync(filePath, JSON.stringify(toPersist, null, 2), 'utf-8');
  cachedSettings = toPersist;
  return { ...cachedSettings, recentModIds: [...cachedSettings.recentModIds] };
}

export function updateSettings(patch: UpdateSettingsInput): AppSettings {
  const current = loadSettings();
  const merged = sanitizeSettings(
    {
      ...current,
      ...patch,
    },
    current
  );
  return saveSettings(merged);
}

export function recordRecentMod(modId: string): AppSettings {
  const current = loadSettings();
  const nextRecent = [modId, ...current.recentModIds.filter((id) => id !== modId)].slice(0, 20);
  return updateSettings({
    lastOpenedModId: modId,
    recentModIds: nextRecent,
  });
}

interface LauncherSettingsJson {
  rawVersion?: string;
  version?: string;
  exePath?: string;
  dlcPath?: string;
  gameId?: string;
}

export function validateCk3Install(installPath: string): Ck3InstallInfo {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalizedInstall = path.normalize((installPath || '').trim());
  const gamePath = path.join(normalizedInstall, 'game');
  let exePath = path.join(normalizedInstall, 'binaries', 'ck3.exe');
  const launcherSettingsPath = path.join(normalizedInstall, 'launcher', 'launcher-settings.json');
  let version = '';
  let hasLauncher = false;
  let detectedDlcCount: number | undefined;

  if (!normalizedInstall) {
    errors.push('CK3 安装路径不能为空。');
    return {
      valid: false,
      installPath: '',
      gamePath: '',
      exePath: '',
      version: '',
      hasLauncher: false,
      errors,
      warnings,
    };
  }

  if (!fs.existsSync(normalizedInstall)) {
    errors.push(`目录不存在: ${normalizedInstall}`);
  } else {
    if (!fs.existsSync(gamePath) || !fs.statSync(gamePath).isDirectory()) {
      errors.push(`未找到 game 目录: ${gamePath}`);
    }

    if (fs.existsSync(launcherSettingsPath)) {
      hasLauncher = true;
      try {
        const text = fs.readFileSync(launcherSettingsPath, 'utf-8').replace(/^\uFEFF/, '');
        const json = JSON.parse(text) as LauncherSettingsJson;
        if (typeof json.rawVersion === 'string' && json.rawVersion.trim()) {
          version = json.rawVersion.trim();
        } else if (typeof json.version === 'string' && json.version.trim()) {
          const match = json.version.match(/\d+(?:\.\d+)+/);
          version = match ? match[0] : json.version.trim();
        }
        if (typeof json.exePath === 'string' && json.exePath.trim()) {
          exePath = path.resolve(path.dirname(launcherSettingsPath), json.exePath);
        }
      } catch (err) {
        warnings.push(`读取 launcher-settings.json 失败: ${(err as Error).message}`);
      }
    } else {
      warnings.push('未找到 launcher/launcher-settings.json，无法自动检测版本号。');
    }

    if (!fs.existsSync(exePath)) {
      warnings.push(`未找到游戏可执行文件: ${exePath}`);
    }

    const dlcDir = path.join(gamePath, 'dlc');
    if (fs.existsSync(dlcDir) && fs.statSync(dlcDir).isDirectory()) {
      try {
        const entries = fs.readdirSync(dlcDir, { withFileTypes: true });
        detectedDlcCount = entries.filter((e) => e.isDirectory()).length;
      } catch {
        // ignore read error for optional DLC count
      }
    }
  }

  return {
    valid: errors.length === 0,
    installPath: normalizedInstall,
    gamePath,
    exePath,
    version: version || '1.21.*',
    hasLauncher,
    detectedDlcCount,
    errors,
    warnings,
  };
}
