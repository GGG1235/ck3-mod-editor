import type {
  LandedTitleNode,
  TitleTier,
  ValidationIssue,
} from '../../shared/types';
import {
  parseClausewitz,
  type ClausewitzBlock,
  type ClausewitzStatement,
} from '../clausewitz/parser';

const TITLE_TIERS = new Set<string>(['h', 'e', 'k', 'd', 'c', 'b']);

function detectTitleTier(id: string): TitleTier | null {
  const m = id.match(/^([hekdcb])_/);
  if (m && TITLE_TIERS.has(m[1])) {
    return m[1] as TitleTier;
  }
  return null;
}

function isTitleBlock(stmt: ClausewitzStatement): boolean {
  return (
    stmt.kind === 'assignment' &&
    stmt.value.kind === 'block' &&
    detectTitleTier(stmt.key) !== null
  );
}

function sliceTrimmed(source: string, start: number, end: number): string {
  const raw = source.slice(start, end).replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  while (lines.length > 0 && lines[0].trim() === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length === 0) return '';

  let minTabs = Infinity;
  let minSpaces = Infinity;
  for (const line of lines) {
    if (line.trim() === '') continue;
    const t = line.match(/^\t+/);
    const s = line.match(/^ +/);
    if (t) {
      minTabs = Math.min(minTabs, t[0].length);
      minSpaces = 0;
    } else if (s) {
      minSpaces = Math.min(minSpaces, s[0].length);
      minTabs = 0;
    } else {
      minTabs = 0;
      minSpaces = 0;
    }
  }
  return lines
    .map((line) => {
      if (line.trim() === '') return '';
      if (minTabs > 0 && minTabs !== Infinity) return line.slice(minTabs);
      if (minSpaces > 0 && minSpaces !== Infinity) return line.slice(minSpaces);
      return line;
    })
    .join('\n');
}

function parseColor(block: ClausewitzBlock): [number, number, number] | undefined {
  const nums: number[] = [];
  for (const stmt of block.statements) {
    if (stmt.kind === 'item' && stmt.value.kind === 'scalar') {
      const n = Number(stmt.value.value);
      if (Number.isFinite(n)) nums.push(n);
    }
  }
  if (nums.length >= 3) {
    return [nums[0], nums[1], nums[2]];
  }
  return undefined;
}

function parseBool(val: string): boolean | undefined {
  if (val === 'yes') return true;
  if (val === 'no') return false;
  return undefined;
}

function parseTitleNode(
  id: string,
  tier: TitleTier,
  block: ClausewitzBlock,
  source: string
): LandedTitleNode {
  const node: LandedTitleNode = {
    id,
    tier,
    children: [],
  };
  const extraParts: string[] = [];

  for (const stmt of block.statements) {
    if (isTitleBlock(stmt) && stmt.kind === 'assignment' && stmt.value.kind === 'block') {
      const childTier = detectTitleTier(stmt.key)!;
      node.children.push(parseTitleNode(stmt.key, childTier, stmt.value, source));
      continue;
    }

    if (stmt.kind !== 'assignment') {
      extraParts.push(sliceTrimmed(source, stmt.startOffset, stmt.endOffset));
      continue;
    }

    const { key, value } = stmt;
    if (value.kind === 'block') {
      if (key === 'color' && !value.tag) {
        const rgb = parseColor(value);
        if (rgb) {
          node.color = rgb;
          continue;
        }
      }
      extraParts.push(sliceTrimmed(source, stmt.startOffset, stmt.endOffset));
      continue;
    }

    const scalar = value.value;
    switch (key) {
      case 'capital':
        node.capital = scalar;
        continue;
      case 'province': {
        const n = parseInt(scalar, 10);
        if (Number.isFinite(n)) {
          node.province = n;
          continue;
        }
        break;
      }
      case 'definite_form': {
        const b = parseBool(scalar);
        if (b !== undefined) {
          node.definiteForm = b;
          continue;
        }
        break;
      }
      case 'can_be_named_after_dynasty': {
        const b = parseBool(scalar);
        if (b !== undefined) {
          node.canBeNamedAfterDynasty = b;
          continue;
        }
        break;
      }
      case 'landless': {
        const b = parseBool(scalar);
        if (b !== undefined) {
          node.landless = b;
          continue;
        }
        break;
      }
    }

    extraParts.push(sliceTrimmed(source, stmt.startOffset, stmt.endOffset));
  }

  if (extraParts.length > 0) {
    node.extraRaw = extraParts.join('\n');
  }
  return node;
}

export function parseLandedTitlesFile(content: string): {
  titles: LandedTitleNode[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header: Record<string, string> = {};
  const titles: LandedTitleNode[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind === 'assignment' && stmt.key.startsWith('@') && stmt.value.kind === 'scalar') {
      header[stmt.key] = stmt.value.value;
      continue;
    }
    if (isTitleBlock(stmt) && stmt.kind === 'assignment' && stmt.value.kind === 'block') {
      const tier = detectTitleTier(stmt.key)!;
      titles.push(parseTitleNode(stmt.key, tier, stmt.value, ast.source));
    }
  }

  return { titles, header, issues: errors };
}

function serializeTitleNode(lines: string[], node: LandedTitleNode, tabs: number): void {
  const prefix = '\t'.repeat(tabs);
  const inner = '\t'.repeat(tabs + 1);

  lines.push(`${prefix}${node.id} = {`);

  if (node.color) {
    lines.push(`${inner}color = { ${node.color[0]} ${node.color[1]} ${node.color[2]} }`);
  }
  if (node.capital) {
    lines.push(`${inner}capital = ${node.capital}`);
  }
  if (node.province !== undefined) {
    lines.push(`${inner}province = ${node.province}`);
  }
  if (node.definiteForm !== undefined) {
    lines.push(`${inner}definite_form = ${node.definiteForm ? 'yes' : 'no'}`);
  }
  if (node.canBeNamedAfterDynasty !== undefined) {
    lines.push(`${inner}can_be_named_after_dynasty = ${node.canBeNamedAfterDynasty ? 'yes' : 'no'}`);
  }
  if (node.landless !== undefined) {
    lines.push(`${inner}landless = ${node.landless ? 'yes' : 'no'}`);
  }

  if (node.extraRaw?.trim()) {
    for (const line of node.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
      lines.push(line.trim() === '' ? '' : `${inner}${line}`);
    }
  }

  for (const child of node.children ?? []) {
    serializeTitleNode(lines, child, tabs + 1);
  }

  lines.push(`${prefix}}`);
}

export function serializeLandedTitlesFile(
  titles: LandedTitleNode[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];

  if (header) {
    const vars = Object.entries(header).filter(([k]) => k.startsWith('@'));
    for (const [k, v] of vars) {
      lines.push(`${k} = ${v}`);
    }
    if (vars.length > 0) lines.push('');
  }

  for (let i = 0; i < titles.length; i++) {
    if (i > 0) lines.push('');
    serializeTitleNode(lines, titles[i], 0);
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}
