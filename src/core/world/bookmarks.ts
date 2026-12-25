import type {
  BookmarkCharacter,
  BookmarkData,
  ValidationIssue,
} from '../../shared/types';
import {
  parseClausewitz,
  type ClausewitzBlock,
} from '../clausewitz/parser';

function dedentSlice(source: string, start: number, end: number): string {
  const lines = source.slice(start, end).replace(/\r\n/g, '\n').split('\n');
  while (lines.length > 0 && lines[0].trim() === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length === 0) return '';
  let minTabs = Infinity;
  for (const line of lines) {
    if (line.trim() === '') continue;
    const t = line.match(/^\t+/);
    if (t) minTabs = Math.min(minTabs, t[0].length);
    else {
      minTabs = 0;
      break;
    }
  }
  return lines
    .map((line) => (minTabs > 0 && minTabs !== Infinity && line.trim() !== '' ? line.slice(minTabs) : line))
    .join('\n');
}

function parseBool(val: string): boolean | undefined {
  if (val === 'yes') return true;
  if (val === 'no') return false;
  return undefined;
}

function parseBookmarkCharacter(
  block: ClausewitzBlock,
  source: string,
  index: number
): BookmarkCharacter {
  const char: BookmarkCharacter = {
    id: `char_${index}`,
    name: '',
  };
  const extraParts: string[] = [];

  for (const stmt of block.statements) {
    if (stmt.kind !== 'assignment') {
      extraParts.push(dedentSlice(source, stmt.startOffset, stmt.endOffset));
      continue;
    }

    const { key, value } = stmt;
    if (value.kind === 'block') {
      if (key === 'position') {
        const coords: number[] = [];
        for (const item of value.statements) {
          if (item.kind === 'item' && item.value.kind === 'scalar') {
            const n = Number(item.value.value);
            if (Number.isFinite(n)) coords.push(n);
          }
        }
        if (coords.length >= 2) {
          char.position = [coords[0], coords[1]];
          continue;
        }
      }
      // Preserve nested alternate `character = { ... }` and other sub-blocks verbatim
      extraParts.push(dedentSlice(source, stmt.startOffset, stmt.endOffset));
      continue;
    }

    const scalar = value.value;
    switch (key) {
      case 'name':
        char.name = scalar;
        char.id = scalar || char.id;
        continue;
      case 'dynasty':
        char.dynasty = scalar;
        continue;
      case 'dynasty_house':
        char.dynastyHouse = scalar;
        continue;
      case 'religion':
      case 'faith':
      case 'rite':
        char.religion = scalar;
        continue;
      case 'culture':
        char.culture = scalar;
        continue;
      case 'government':
        char.government = scalar;
        continue;
      case 'fallback_government':
        char.fallbackGovernment = scalar;
        continue;
      case 'difficulty':
        char.difficulty = scalar;
        continue;
      case 'history_id': {
        const num = /^\d+$/.test(scalar) ? Number(scalar) : undefined;
        char.historyId = num !== undefined ? num : scalar;
        continue;
      }
      case 'birth':
        char.birth = scalar;
        continue;
      case 'title':
        char.title = scalar;
        continue;
      case 'animation':
        char.animation = scalar;
        continue;
      default:
        extraParts.push(dedentSlice(source, stmt.startOffset, stmt.endOffset));
        continue;
    }
  }

  if (extraParts.length > 0) {
    char.extraRaw = extraParts.join('\n');
  }
  return char;
}

export function parseBookmarksFile(content: string): {
  bookmarks: BookmarkData[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header: Record<string, string> = {};
  const bookmarks: BookmarkData[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind === 'assignment' && stmt.key.startsWith('@') && stmt.value.kind === 'scalar') {
      header[stmt.key] = stmt.value.value;
      continue;
    }
    if (stmt.kind !== 'assignment' || stmt.value.kind !== 'block') continue;

    const bm: BookmarkData = {
      id: stmt.key,
      startDate: '',
      characters: [],
    };
    const extraParts: string[] = [];
    let charIdx = 0;

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      const { key, value } = field;
      if (value.kind === 'block') {
        if (key === 'character') {
          bm.characters.push(parseBookmarkCharacter(value, ast.source, charIdx++));
          continue;
        }
        if (key === 'weight') {
          const open = ast.source.indexOf('{', value.startOffset);
          bm.weight =
            open !== -1 ? dedentSlice(ast.source, open + 1, value.endOffset - 1) : '';
          continue;
        }
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      const scalar = value.value;
      switch (key) {
        case 'start_date':
          bm.startDate = scalar;
          continue;
        case 'is_playable': {
          const b = parseBool(scalar);
          if (b !== undefined) bm.isPlayable = b;
          else extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
          continue;
        }
        case 'group':
          bm.group = scalar;
          continue;
        case 'recommended': {
          const b = parseBool(scalar);
          if (b !== undefined) bm.recommended = b;
          else extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
          continue;
        }
        default:
          extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
          continue;
      }
    }

    if (extraParts.length > 0) {
      bm.extraRaw = extraParts.join('\n');
    }
    bookmarks.push(bm);
  }

  return { bookmarks, header, issues: errors };
}

function quote(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function serializeBookmarkCharacter(lines: string[], c: BookmarkCharacter, tabs: number): void {
  const p = '\t'.repeat(tabs);
  const inn = '\t'.repeat(tabs + 1);
  lines.push(`${p}character = {`);
  if (c.name) lines.push(`${inn}name = ${quote(c.name)}`);
  if (c.dynasty) lines.push(`${inn}dynasty = ${c.dynasty}`);
  if (c.dynastyHouse) lines.push(`${inn}dynasty_house = ${c.dynastyHouse}`);
  if (c.birth) lines.push(`${inn}birth = ${c.birth}`);
  if (c.title) lines.push(`${inn}title = ${c.title}`);
  if (c.government) lines.push(`${inn}government = ${c.government}`);
  if (c.fallbackGovernment) lines.push(`${inn}fallback_government = ${c.fallbackGovernment}`);
  if (c.culture) lines.push(`${inn}culture = ${c.culture}`);
  if (c.religion) lines.push(`${inn}religion = ${c.religion}`);
  if (c.difficulty) lines.push(`${inn}difficulty = ${quote(c.difficulty)}`);
  if (c.historyId !== undefined && c.historyId !== '') lines.push(`${inn}history_id = ${c.historyId}`);
  if (c.position) lines.push(`${inn}position = { ${c.position[0]} ${c.position[1]} }`);
  if (c.animation) lines.push(`${inn}animation = ${c.animation}`);
  if (c.extraRaw?.trim()) {
    for (const line of c.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
      lines.push(line.trim() === '' ? '' : `${inn}${line}`);
    }
  }
  lines.push(`${p}}`);
}

export function serializeBookmarksFile(
  bookmarks: BookmarkData[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];

  if (header) {
    const vars = Object.entries(header).filter(([k]) => k.startsWith('@'));
    for (const [k, v] of vars) lines.push(`${k} = ${v}`);
    if (vars.length > 0) lines.push('');
  }

  for (let i = 0; i < bookmarks.length; i++) {
    const bm = bookmarks[i];
    if (i > 0) lines.push('');
    lines.push(`${bm.id} = {`);
    if (bm.startDate) lines.push(`\tstart_date = ${bm.startDate}`);
    if (bm.isPlayable !== undefined) lines.push(`\tis_playable = ${bm.isPlayable ? 'yes' : 'no'}`);
    if (bm.group) lines.push(`\tgroup = ${bm.group}`);
    if (bm.recommended !== undefined) lines.push(`\trecommended = ${bm.recommended ? 'yes' : 'no'}`);
    if (bm.weight?.trim()) {
      lines.push('\tweight = {');
      for (const line of bm.weight.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t\t${line}`);
      }
      lines.push('\t}');
    }
    if (bm.extraRaw?.trim()) {
      for (const line of bm.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t${line}`);
      }
    }
    for (const c of bm.characters ?? []) {
      serializeBookmarkCharacter(lines, c, 1);
    }
    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}
