import type { ValidateFileType, ValidationIssue } from '../../shared/types';
import { parseClausewitz, stripBom } from './parser';

function attachFilePath(issues: ValidationIssue[], filePath?: string): ValidationIssue[] {
  if (!filePath) return issues;
  return issues.map((issue) => (issue.filePath ? issue : { ...issue, filePath }));
}

export function validateClausewitzSyntax(
  content: string,
  relativePath?: string
): ValidationIssue[] {
  const { errors } = parseClausewitz(content);
  return attachFilePath(errors, relativePath);
}

export function validateEventsSyntax(
  content: string,
  relativePath?: string
): ValidationIssue[] {
  const { ast, errors } = parseClausewitz(content);
  const issues: ValidationIssue[] = [...errors];

  const hasNamespace = ast.statements.some(
    (s) => s.kind === 'assignment' && s.key === 'namespace' && s.value.kind === 'scalar' && s.value.value.trim() !== ''
  );
  const hasEvents = ast.statements.some(
    (s) => s.kind === 'assignment' && s.key !== 'namespace' && !s.key.startsWith('@') && s.value.kind === 'block'
  );

  if (hasEvents && !hasNamespace) {
    issues.push({
      severity: 'error',
      code: 'MISSING_NAMESPACE',
      message: "Event file defines events without a top-level 'namespace = <name>' declaration",
      line: 1,
      column: 1,
    });
  }

  return attachFilePath(issues, relativePath);
}

export function validateModDescriptor(
  content: string,
  relativePath?: string
): ValidationIssue[] {
  const { ast, errors } = parseClausewitz(content);
  const issues: ValidationIssue[] = [...errors];

  const hasName = ast.statements.some(
    (s) => s.kind === 'assignment' && s.key === 'name' && s.value.kind === 'scalar' && s.value.value.trim() !== ''
  );
  if (!hasName) {
    issues.push({
      severity: 'error',
      code: 'MISSING_MOD_NAME',
      message: "Descriptor is missing a required 'name=\"...\"' field",
      line: 1,
      column: 1,
    });
  }

  const hasSupportedVersion = ast.statements.some(
    (s) => s.kind === 'assignment' && s.key === 'supported_version'
  );
  if (!hasSupportedVersion) {
    issues.push({
      severity: 'warning',
      code: 'MISSING_SUPPORTED_VERSION',
      message: "Descriptor is missing 'supported_version=\"...\"'",
      line: 1,
      column: 1,
    });
  }

  for (const s of ast.statements) {
    if (s.kind === 'assignment' && s.key === 'path' && s.value.kind === 'scalar') {
      if (s.value.value.includes('\\')) {
        issues.push({
          severity: 'warning',
          code: 'BACKSLASH_IN_PATH',
          message: "Descriptor 'path' should use forward slashes (e.g. path=\"mod/my_mod\")",
          line: s.line,
          column: s.column,
        });
      }
    }
  }

  return attachFilePath(issues, relativePath);
}

export function validateLocalizationSyntax(
  content: string,
  relativePath?: string,
  explicitHasBom?: boolean
): ValidationIssue[] {
  const { text, hasBom: detectedBom } = stripBom(content);
  const hasBom = explicitHasBom ?? detectedBom;
  const issues: ValidationIssue[] = [];

  if (!hasBom) {
    issues.push({
      severity: 'error',
      code: 'MISSING_UTF8_BOM',
      message: 'CK3 localization .yml files must be encoded as UTF-8 with BOM',
      line: 1,
      column: 1,
    });
  }

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let foundHeader = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const line = lines[idx];
    const trimmed = line.trim();

    if (trimmed === '' || trimmed.startsWith('#')) continue;

    if (!foundHeader) {
      if (/^l_[a-z_]+:$/.test(trimmed)) {
        foundHeader = true;
        continue;
      }
      issues.push({
        severity: 'error',
        code: 'MISSING_LOC_HEADER',
        message: "Expected language header such as 'l_simp_chinese:' or 'l_english:'",
        line: lineNum,
        column: 1,
      });
      foundHeader = true;
      continue;
    }

    // Match ` key:0 "value" # optional comment` or ` key: "value"`
    const match = trimmed.match(/^([^\s:#]+):(\d*)\s+"((?:\\.|[^"\\])*)"(?:\s*#.*)?$/);
    if (!match) {
      // Check specifically for unclosed quote
      const keyValPrefix = trimmed.match(/^([^\s:#]+):(\d*)\s+"/);
      if (keyValPrefix) {
        issues.push({
          severity: 'error',
          code: 'UNCLOSED_STRING',
          message: `Unclosed quoted value for localization key '${keyValPrefix[1]}'`,
          line: lineNum,
          column: line.indexOf('"') + 1,
        });
      } else {
        issues.push({
          severity: 'error',
          code: 'INVALID_LOC_ENTRY',
          message: `Malformed localization entry: ${trimmed}`,
          line: lineNum,
          column: 1,
        });
      }
    }
  }

  if (!foundHeader) {
    issues.push({
      severity: 'error',
      code: 'MISSING_LOC_HEADER',
      message: "Localization file is missing a language header (e.g. 'l_simp_chinese:')",
      line: 1,
      column: 1,
    });
  }

  return attachFilePath(issues, relativePath);
}

export function validateContent(
  content: string,
  fileType: ValidateFileType = 'auto',
  relativePath?: string,
  explicitHasBom?: boolean
): ValidationIssue[] {
  let effectiveType = fileType;
  if (effectiveType === 'auto') {
    const norm = (relativePath ?? '').replace(/\\/g, '/').toLowerCase();
    if (norm.endsWith('.yml') || norm.endsWith('.yaml')) {
      effectiveType = 'localization';
    } else if (norm.endsWith('.mod')) {
      effectiveType = 'descriptor';
    } else {
      effectiveType = 'clausewitz';
    }
  }

  if (effectiveType === 'localization') {
    return validateLocalizationSyntax(content, relativePath, explicitHasBom);
  }
  if (effectiveType === 'descriptor') {
    return validateModDescriptor(content, relativePath);
  }

  const norm = (relativePath ?? '').replace(/\\/g, '/').toLowerCase();
  if (norm.startsWith('events/') || norm.includes('/events/')) {
    return validateEventsSyntax(content, relativePath);
  }
  return validateClausewitzSyntax(content, relativePath);
}
