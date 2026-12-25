import type { LocalizationEntry, SupportedLanguage } from '@shared/types';

export interface BilingualLocPair {
  zh: string;
  en: string;
}

/**
 * Load a map of localization key -> value for a given language across all localization files in a mod.
 */
export async function loadLocMap(
  modPath: string,
  language: SupportedLanguage
): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  try {
    const files = await window.ck3Api.listLocalizationFiles(modPath, language);
    for (const f of files) {
      try {
        const doc = await window.ck3Api.readLocalization(modPath, f.relativePath);
        for (const entry of doc.entries) {
          map[entry.key] = entry.value;
        }
      } catch {
        // Skip unreadable individual files
      }
    }
  } catch {
    // No localization files yet
  }
  return map;
}

/**
 * Upsert key-value localization pairs into a target mod localization file
 * (preserving all existing keys in that file).
 */
export async function upsertLocEntries(
  modPath: string,
  language: SupportedLanguage,
  fileSlug: string,
  updates: Record<string, string>
): Promise<void> {
  const nonEmptyEntries = Object.entries(updates).filter(([, v]) => v !== undefined);
  if (nonEmptyEntries.length === 0) return;

  const existingFiles = await window.ck3Api.listLocalizationFiles(modPath, language);
  const expectedRel = `localization/${language}/${fileSlug}_l_${language}.yml`;
  const targetFile = existingFiles.find((f) => f.relativePath.endsWith(`${fileSlug}_l_${language}.yml`))
    ?? existingFiles[0];
  const relativePath = targetFile?.relativePath ?? expectedRel;

  let entries: LocalizationEntry[] = [];
  if (targetFile) {
    try {
      const doc = await window.ck3Api.readLocalization(modPath, relativePath);
      entries = [...doc.entries];
    } catch {
      entries = [];
    }
  }

  for (const [key, value] of nonEmptyEntries) {
    const idx = entries.findIndex((e) => e.key === key);
    if (idx >= 0) {
      entries[idx] = { ...entries[idx], value };
    } else if (value.trim() !== '') {
      entries.push({ key, version: 0, value });
    }
  }

  if (entries.length === 0) return;

  await window.ck3Api.saveLocalization({
    modPath,
    relativePath,
    language,
    entries,
    headerKey: language === 'simp_chinese' ? 'l_simp_chinese' : 'l_english',
    backup: false,
  });
}

export function extractFileSlug(relativePath: string): string {
  const fileName = relativePath.split(/[/\\]/).pop() ?? 'mod';
  return fileName.replace(/\.txt$/i, '').replace(/^[0-9]+_/, '') || 'mod';
}
