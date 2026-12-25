import type {
  LocalizationEntry,
  SupportedLanguage,
  ValidationIssue,
} from '../../shared/types';
import { stripBom } from '../clausewitz/parser';

export const UTF8_BOM = '\uFEFF';

export function languageToHeaderKey(language: SupportedLanguage): string {
  return language === 'english' ? 'l_english' : 'l_simp_chinese';
}

export function headerKeyToLanguage(headerKey: string): SupportedLanguage {
  return headerKey === 'l_english' ? 'english' : 'simp_chinese';
}

function unescapeYmlValue(raw: string): string {
  // CK3 .yml keeps escape sequences like \n intact; only unescape \"
  return raw.replace(/\\"/g, '"');
}

function escapeYmlValue(value: string): string {
  // Escape literal quotes and actual newline characters without double-escaping CK3's \n
  return value.replace(/(?<!\\)"/g, '\\"').replace(/\r?\n/g, '\\n');
}

export function parseLocalizationYml(
  content: string,
  fallbackLanguage: SupportedLanguage = 'simp_chinese'
): {
  headerKey: string;
  language: SupportedLanguage;
  entries: LocalizationEntry[];
  hasBom: boolean;
  issues: ValidationIssue[];
} {
  const { text, hasBom } = stripBom(content);
  const issues: ValidationIssue[] = [];
  const entries: LocalizationEntry[] = [];

  if (!hasBom) {
    issues.push({
      severity: 'warning',
      code: 'MISSING_UTF8_BOM',
      message: 'Localization file is missing UTF-8 BOM; saving will add it automatically',
      line: 1,
      column: 1,
    });
  }

  let headerKey = languageToHeaderKey(fallbackLanguage);
  let headerFound = false;

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }

    if (!headerFound) {
      const headerMatch = trimmed.match(/^(l_[a-z_]+):$/);
      if (headerMatch) {
        headerKey = headerMatch[1];
        headerFound = true;
        continue;
      }
      issues.push({
        severity: 'error',
        code: 'MISSING_LOC_HEADER',
        message: "Expected localization header such as 'l_simp_chinese:' or 'l_english:'",
        line: lineNum,
        column: 1,
      });
      headerFound = true;
    }

    // Standard CK3 format: ` key:0 "value" # optional comment`
    const entryMatch = trimmed.match(/^([^\s:#]+):(\d*)\s+"((?:\\.|[^"\\])*)"(?:\s*#(.*))?$/);
    if (entryMatch) {
      const key = entryMatch[1];
      const version = entryMatch[2] === '' ? 0 : parseInt(entryMatch[2], 10);
      const value = unescapeYmlValue(entryMatch[3]);
      const comment = entryMatch[4] !== undefined ? entryMatch[4].trim() : undefined;
      entries.push({ key, version, value, ...(comment ? { comment } : {}) });
      continue;
    }

    // Fallback for values containing unescaped quotes between first and last quote on the line
    const looseMatch = trimmed.match(/^([^\s:#]+):(\d*)\s+"(.*)"(?:\s*#([^"]*))?$/);
    if (looseMatch) {
      const key = looseMatch[1];
      const version = looseMatch[2] === '' ? 0 : parseInt(looseMatch[2], 10);
      const value = unescapeYmlValue(looseMatch[3]);
      const comment = looseMatch[4] !== undefined ? looseMatch[4].trim() : undefined;
      entries.push({ key, version, value, ...(comment ? { comment } : {}) });
      continue;
    }

    issues.push({
      severity: 'error',
      code: 'INVALID_LOC_ENTRY',
      message: `Malformed localization entry: ${trimmed}`,
      line: lineNum,
      column: 1,
    });
  }

  if (!headerFound) {
    issues.push({
      severity: 'error',
      code: 'MISSING_LOC_HEADER',
      message: "Localization file is missing a language header (e.g. 'l_simp_chinese:')",
      line: 1,
      column: 1,
    });
  }

  return {
    headerKey,
    language: headerKeyToLanguage(headerKey),
    entries,
    hasBom,
    issues,
  };
}

/**
 * Serialize CK3 localization entries to `.yml` format.
 * ALWAYS prepends UTF-8 BOM (`\uFEFF`) as required by Crusader Kings III.
 */
export function serializeLocalizationYml(
  entries: LocalizationEntry[],
  language: SupportedLanguage = 'simp_chinese',
  headerKey?: string
): string {
  const effectiveHeader = (headerKey?.trim() || languageToHeaderKey(language)).replace(/:$/, '');
  const lines: string[] = [`${effectiveHeader}:`];

  for (const entry of entries) {
    const version = Number.isInteger(entry.version) && entry.version >= 0 ? entry.version : 0;
    const escaped = escapeYmlValue(entry.value ?? '');
    const comment = entry.comment ? ` # ${entry.comment}` : '';
    lines.push(` ${entry.key}:${version} "${escaped}"${comment}`);
  }

  return `${UTF8_BOM}${lines.join('\n')}\n`;
}
