import type {
  HistoryCharacter,
  HistoryDateBlock,
  HistoryProvinceEntry,
  HistoryTitleChange,
  HistoryTitleEntry,
  ValidationIssue,
} from '../../shared/types';
import {
  parseClausewitz,
  type ClausewitzBlock,
} from '../clausewitz/parser';

const DATE_KEY_RE = /^\d+\.\d+\.\d+$/;

function dedentInner(source: string, block: ClausewitzBlock): string {
  const open = source.indexOf('{', block.startOffset);
  if (open === -1 || block.endOffset <= open) return '';
  const close = source[block.endOffset - 1] === '}' ? block.endOffset - 1 : block.endOffset;
  return dedentText(source.slice(open + 1, close));
}

function dedentSlice(source: string, start: number, end: number): string {
  return dedentText(source.slice(start, end));
}

function dedentText(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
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

function pushIndentedBlock(lines: string[], key: string, raw: string, tabs: number): void {
  const p = '\t'.repeat(tabs);
  const inn = '\t'.repeat(tabs + 1);
  lines.push(`${p}${key} = {`);
  for (const line of raw.replace(/\r\n/g, '\n').split('\n')) {
    lines.push(line.trim() === '' ? '' : `${inn}${line}`);
  }
  lines.push(`${p}}`);
}

function pushHeader(lines: string[], header?: Record<string, string>): void {
  if (!header) return;
  const vars = Object.entries(header).filter(([k]) => k.startsWith('@'));
  for (const [k, v] of vars) lines.push(`${k} = ${v}`);
  if (vars.length > 0) lines.push('');
}

function extractHeader(statements: ReturnType<typeof parseClausewitz>['ast']['statements']): Record<string, string> {
  const header: Record<string, string> = {};
  for (const stmt of statements) {
    if (stmt.kind === 'assignment' && stmt.key.startsWith('@') && stmt.value.kind === 'scalar') {
      header[stmt.key] = stmt.value.value;
    }
  }
  return header;
}

function quoteIfNeeded(s: string): string {
  if (/\s/.test(s)) {
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return s;
}

// ---------------------------------------------------------------------------
// History Characters (history/characters/*.txt)
// ---------------------------------------------------------------------------

export function parseHistoryCharactersFile(content: string): {
  characters: HistoryCharacter[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header = extractHeader(ast.statements);
  const characters: HistoryCharacter[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment' || stmt.key.startsWith('@') || stmt.value.kind !== 'block') {
      continue;
    }

    const traits: string[] = [];
    const dateEvents: HistoryDateBlock[] = [];
    const extraParts: string[] = [];
    const char: HistoryCharacter = {
      id: stmt.key,
      traits,
      dateEvents,
    };

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      const { key, value } = field;
      if (value.kind === 'block') {
        if (DATE_KEY_RE.test(key)) {
          dateEvents.push({
            date: key,
            rawContent: dedentInner(ast.source, value),
          });
          continue;
        }
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      const scalar = value.value;
      const num = /^-?\d+$/.test(scalar) ? Number(scalar) : undefined;
      switch (key) {
        case 'name':
          char.name = scalar;
          continue;
        case 'female':
          char.female = scalar === 'yes';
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
        case 'dna':
          char.dna = scalar;
          continue;
        case 'father':
          char.father = scalar;
          continue;
        case 'mother':
          char.mother = scalar;
          continue;
        case 'martial':
          if (num !== undefined) { char.martial = num; continue; }
          break;
        case 'diplomacy':
          if (num !== undefined) { char.diplomacy = num; continue; }
          break;
        case 'stewardship':
          if (num !== undefined) { char.stewardship = num; continue; }
          break;
        case 'intrigue':
          if (num !== undefined) { char.intrigue = num; continue; }
          break;
        case 'learning':
          if (num !== undefined) { char.learning = num; continue; }
          break;
        case 'prowess':
          if (num !== undefined) { char.prowess = num; continue; }
          break;
        case 'trait':
          traits.push(scalar);
          continue;
      }
      extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
    }

    if (extraParts.length > 0) {
      char.extraRaw = extraParts.join('\n');
    }
    characters.push(char);
  }

  return { characters, header, issues: errors };
}

export function serializeHistoryCharactersFile(
  characters: HistoryCharacter[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];
  pushHeader(lines, header);

  for (let i = 0; i < characters.length; i++) {
    const c = characters[i];
    if (i > 0) lines.push('');
    lines.push(`${c.id} = {`);
    if (c.name !== undefined && c.name !== '') {
      lines.push(`\tname = "${c.name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
    }
    if (c.female !== undefined) lines.push(`\tfemale = ${c.female ? 'yes' : 'no'}`);
    if (c.dynasty) lines.push(`\tdynasty = ${c.dynasty}`);
    if (c.dynastyHouse) lines.push(`\tdynasty_house = ${c.dynastyHouse}`);
    if (c.dna) lines.push(`\tdna = ${c.dna}`);
    if (c.religion) lines.push(`\trite = ${quoteIfNeeded(c.religion)}`);
    if (c.culture) lines.push(`\tculture = ${quoteIfNeeded(c.culture)}`);
    if (c.father) lines.push(`\tfather = ${c.father}`);
    if (c.mother) lines.push(`\tmother = ${c.mother}`);
    if (c.diplomacy !== undefined) lines.push(`\tdiplomacy = ${c.diplomacy}`);
    if (c.martial !== undefined) lines.push(`\tmartial = ${c.martial}`);
    if (c.stewardship !== undefined) lines.push(`\tstewardship = ${c.stewardship}`);
    if (c.intrigue !== undefined) lines.push(`\tintrigue = ${c.intrigue}`);
    if (c.learning !== undefined) lines.push(`\tlearning = ${c.learning}`);
    if (c.prowess !== undefined) lines.push(`\tprowess = ${c.prowess}`);
    for (const tr of c.traits ?? []) {
      lines.push(`\ttrait = ${tr}`);
    }
    if (c.extraRaw?.trim()) {
      for (const line of c.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t${line}`);
      }
    }
    for (const ev of c.dateEvents ?? []) {
      pushIndentedBlock(lines, ev.date, ev.rawContent ?? '', 1);
    }
    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

// ---------------------------------------------------------------------------
// History Titles (history/titles/*.txt)
// ---------------------------------------------------------------------------

export function parseHistoryTitlesFile(content: string): {
  entries: HistoryTitleEntry[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header = extractHeader(ast.statements);
  const entries: HistoryTitleEntry[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment' || stmt.key.startsWith('@') || stmt.value.kind !== 'block') {
      continue;
    }

    const changes: HistoryTitleChange[] = [];
    const extraParts: string[] = [];

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      if (field.value.kind === 'block' && DATE_KEY_RE.test(field.key)) {
        const change: HistoryTitleChange = { date: field.key };
        const changeExtras: string[] = [];

        for (const sub of field.value.statements) {
          if (sub.kind === 'assignment' && sub.value.kind === 'scalar') {
            switch (sub.key) {
              case 'holder':
                change.holder = sub.value.value;
                continue;
              case 'liege':
                change.liege = sub.value.value;
                continue;
              case 'government':
                change.government = sub.value.value;
                continue;
              case 'change_development_level': {
                const n = Number(sub.value.value);
                if (Number.isFinite(n)) {
                  change.changeDevelopmentLevel = n;
                  continue;
                }
                break;
              }
            }
          }
          changeExtras.push(dedentSlice(ast.source, sub.startOffset, sub.endOffset));
        }

        if (changeExtras.length > 0) {
          change.extraRaw = changeExtras.join('\n');
        }
        changes.push(change);
        continue;
      }

      extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
    }

    const entry: HistoryTitleEntry = { titleId: stmt.key, changes };
    if (extraParts.length > 0) entry.extraRaw = extraParts.join('\n');
    entries.push(entry);
  }

  return { entries, header, issues: errors };
}

export function serializeHistoryTitlesFile(
  entries: HistoryTitleEntry[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];
  pushHeader(lines, header);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (i > 0) lines.push('');
    lines.push(`${entry.titleId} = {`);
    if (entry.extraRaw?.trim()) {
      for (const line of entry.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t${line}`);
      }
    }
    for (const ch of entry.changes ?? []) {
      lines.push(`\t${ch.date} = {`);
      if (ch.holder !== undefined && ch.holder !== '') lines.push(`\t\tholder = ${ch.holder}`);
      if (ch.liege !== undefined && ch.liege !== '') lines.push(`\t\tliege = ${quoteIfNeeded(ch.liege)}`);
      if (ch.government !== undefined && ch.government !== '') lines.push(`\t\tgovernment = ${ch.government}`);
      if (ch.changeDevelopmentLevel !== undefined) {
        lines.push(`\t\tchange_development_level = ${ch.changeDevelopmentLevel}`);
      }
      if (ch.extraRaw?.trim()) {
        for (const line of ch.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
          lines.push(line.trim() === '' ? '' : `\t\t${line}`);
        }
      }
      lines.push('\t}');
    }
    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

// ---------------------------------------------------------------------------
// History Provinces (history/provinces/*.txt)
// ---------------------------------------------------------------------------

export function parseHistoryProvincesFile(content: string): {
  entries: HistoryProvinceEntry[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header = extractHeader(ast.statements);
  const entries: HistoryProvinceEntry[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment' || stmt.value.kind !== 'block') continue;
    if (!/^\d+$/.test(stmt.key)) continue;

    const provinceId = parseInt(stmt.key, 10);
    const buildings: string[] = [];
    const dateEvents: HistoryDateBlock[] = [];
    const extraParts: string[] = [];
    const entry: HistoryProvinceEntry = {
      provinceId,
      dateEvents,
    };

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      const { key, value } = field;
      if (value.kind === 'block') {
        if (DATE_KEY_RE.test(key)) {
          dateEvents.push({
            date: key,
            rawContent: dedentInner(ast.source, value),
          });
          continue;
        }
        if (key === 'buildings') {
          for (const item of value.statements) {
            if (item.kind === 'item' && item.value.kind === 'scalar') {
              buildings.push(item.value.value);
            }
          }
          continue;
        }
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      const scalar = value.value;
      switch (key) {
        case 'name':
          entry.name = scalar;
          continue;
        case 'culture':
          entry.culture = scalar;
          continue;
        case 'religion':
        case 'faith':
        case 'rite':
          entry.religion = scalar;
          continue;
        case 'holding':
          entry.holding = scalar;
          continue;
        default:
          extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
          continue;
      }
    }

    if (buildings.length > 0) entry.buildings = buildings;
    if (extraParts.length > 0) entry.extraRaw = extraParts.join('\n');
    entries.push(entry);
  }

  return { entries, header, issues: errors };
}

export function serializeHistoryProvincesFile(
  entries: HistoryProvinceEntry[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];
  pushHeader(lines, header);

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (i > 0) lines.push('');
    lines.push(`${e.provinceId} = {`);
    if (e.name) lines.push(`\tname = ${quoteIfNeeded(e.name)}`);
    if (e.culture) lines.push(`\tculture = ${e.culture}`);
    if (e.religion) lines.push(`\trite = ${e.religion}`);
    if (e.holding) lines.push(`\tholding = ${e.holding}`);
    if (e.buildings && e.buildings.length > 0) {
      lines.push('\tbuildings = {');
      for (const b of e.buildings) lines.push(`\t\t${b}`);
      lines.push('\t}');
    }
    if (e.extraRaw?.trim()) {
      for (const line of e.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t${line}`);
      }
    }
    for (const ev of e.dateEvents ?? []) {
      pushIndentedBlock(lines, ev.date, ev.rawContent ?? '', 1);
    }
    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}
