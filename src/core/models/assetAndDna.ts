import type {
  AssetEntityEntry,
  AssetFileData,
  AssetPdxMeshEntry,
  DnaEntry,
  DnaFileData,
  DnaGeneValue,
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

function quote(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

// ---------------------------------------------------------------------------
// .asset Parser & Serializer (pdxmesh & entity)
// ---------------------------------------------------------------------------

export function parseAssetFile(
  content: string,
  relativePath: string,
  source: 'mod' | 'vanilla'
): AssetFileData {
  const { ast, errors } = parseClausewitz(content);
  const meshes: AssetPdxMeshEntry[] = [];
  const entities: AssetEntityEntry[] = [];
  const extraParts: string[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind === 'assignment' && stmt.value.kind === 'block' && stmt.key === 'pdxmesh') {
      const entry: AssetPdxMeshEntry = { name: '', file: '' };
      const animations: Array<{ id: string; type: string }> = [];
      const meshExtras: string[] = [];

      for (const f of stmt.value.statements) {
        if (f.kind === 'assignment' && f.value.kind === 'scalar') {
          if (f.key === 'name') { entry.name = f.value.value; continue; }
          if (f.key === 'file') { entry.file = f.value.value; continue; }
          if (f.key === 'scale') {
            const n = Number(f.value.value);
            if (Number.isFinite(n)) { entry.scale = n; continue; }
          }
        } else if (f.kind === 'assignment' && f.value.kind === 'block' && f.key === 'animation') {
          let id = '';
          let type = '';
          for (const af of f.value.statements) {
            if (af.kind === 'assignment' && af.value.kind === 'scalar') {
              if (af.key === 'id') id = af.value.value;
              else if (af.key === 'type') type = af.value.value;
            }
          }
          if (id || type) {
            animations.push({ id, type });
            continue;
          }
        }
        meshExtras.push(dedentSlice(ast.source, f.startOffset, f.endOffset));
      }

      if (animations.length > 0) entry.animations = animations;
      if (meshExtras.length > 0) entry.extraRaw = meshExtras.join('\n');
      meshes.push(entry);
      continue;
    }

    if (stmt.kind === 'assignment' && stmt.value.kind === 'block' && stmt.key === 'entity') {
      const entry: AssetEntityEntry = { name: '' };
      const locators: Record<string, string> = {};
      const entExtras: string[] = [];

      for (const f of stmt.value.statements) {
        if (f.kind === 'assignment' && f.value.kind === 'scalar') {
          if (f.key === 'name') { entry.name = f.value.value; continue; }
          if (f.key === 'pdxmesh') { entry.pdxmesh = f.value.value; continue; }
          if (f.key === 'scale') {
            const n = Number(f.value.value);
            if (Number.isFinite(n)) { entry.scale = n; continue; }
          }
        } else if (f.kind === 'assignment' && f.value.kind === 'block' && f.key === 'locator') {
          let locName = '';
          for (const lf of f.value.statements) {
            if (lf.kind === 'assignment' && lf.key === 'name' && lf.value.kind === 'scalar') {
              locName = lf.value.value;
            }
          }
          if (locName) {
            locators[locName] = dedentSlice(ast.source, f.startOffset, f.endOffset);
            continue;
          }
        }
        entExtras.push(dedentSlice(ast.source, f.startOffset, f.endOffset));
      }

      if (Object.keys(locators).length > 0) entry.locators = locators;
      if (entExtras.length > 0) entry.extraRaw = entExtras.join('\n');
      entities.push(entry);
      continue;
    }

    extraParts.push(dedentSlice(ast.source, stmt.startOffset, stmt.endOffset));
  }

  return {
    relativePath,
    source,
    meshes,
    entities,
    ...(extraParts.length > 0 ? { extraRaw: extraParts.join('\n') } : {}),
    rawContent: content,
    issues: errors,
  };
}

export function serializeAssetFile(data: AssetFileData): string {
  const lines: string[] = [];

  for (const m of data.meshes ?? []) {
    if (lines.length > 0) lines.push('');
    lines.push('pdxmesh = {');
    lines.push(`\tname = ${quote(m.name)}`);
    lines.push(`\tfile = ${quote(m.file.replace(/\\/g, '/'))}`);
    if (m.scale !== undefined) lines.push(`\tscale = ${m.scale}`);
    for (const anim of m.animations ?? []) {
      lines.push(`\tanimation = { id = ${quote(anim.id)} type = ${quote(anim.type)} }`);
    }
    if (m.extraRaw?.trim()) {
      for (const line of m.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t${line}`);
      }
    }
    lines.push('}');
  }

  for (const e of data.entities ?? []) {
    if (lines.length > 0) lines.push('');
    lines.push('entity = {');
    lines.push(`\tname = ${quote(e.name)}`);
    if (e.pdxmesh) lines.push(`\tpdxmesh = ${quote(e.pdxmesh)}`);
    if (e.scale !== undefined) lines.push(`\tscale = ${e.scale}`);
    if (e.locators) {
      for (const [locName, locRaw] of Object.entries(e.locators)) {
        const trimmed = locRaw.trim();
        if (trimmed.startsWith('locator')) {
          for (const line of trimmed.replace(/\r\n/g, '\n').split('\n')) {
            lines.push(line.trim() === '' ? '' : `\t${line}`);
          }
        } else {
          lines.push(`\tlocator = { name = ${quote(locName)} }`);
        }
      }
    }
    if (e.extraRaw?.trim()) {
      for (const line of e.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t${line}`);
      }
    }
    lines.push('}');
  }

  if (data.extraRaw?.trim()) {
    if (lines.length > 0) lines.push('');
    lines.push(data.extraRaw.trim());
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

// ---------------------------------------------------------------------------
// DNA Data Parser & Serializer (common/dna_data/*.txt)
// ---------------------------------------------------------------------------

function parseGeneBlock(geneName: string, block: ClausewitzBlock): DnaGeneValue | null {
  const items = block.statements
    .filter((s) => s.kind === 'item' && s.value.kind === 'scalar')
    .map((s) => (s.kind === 'item' && s.value.kind === 'scalar' ? s.value : null))
    .filter((v): v is NonNullable<typeof v> => v !== null);

  if (items.length === 0) return null;

  // Color gene: 4 unquoted numbers e.g. `hair_color = { 137 167 111 140 }`
  if (items.length >= 4 && !items[0].quoted && /^\d+$/.test(items[0].value)) {
    return {
      gene: geneName,
      template: String(Number(items[0].value)),
      value: Number(items[1].value) || 0,
      secondaryTemplate: String(Number(items[2].value)),
      secondaryValue: Number(items[3].value) || 0,
    };
  }

  // Morph gene: `{ "template_a" 98 "template_b" 134 }`
  const template = items[0].value;
  const value = items[1] ? Number(items[1].value) || 0 : 0;
  const secondaryTemplate = items[2]?.value;
  const secondaryValue = items[3] ? Number(items[3].value) || 0 : undefined;

  return {
    gene: geneName,
    template,
    value,
    ...(secondaryTemplate !== undefined ? { secondaryTemplate } : {}),
    ...(secondaryValue !== undefined ? { secondaryValue } : {}),
  };
}

export function parseDnaFile(
  content: string,
  relativePath: string,
  source: 'mod' | 'vanilla'
): DnaFileData {
  const { ast, errors } = parseClausewitz(content);
  const header: Record<string, string> = {};
  const entries: DnaEntry[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind === 'assignment' && stmt.key.startsWith('@') && stmt.value.kind === 'scalar') {
      header[stmt.key] = stmt.value.value;
      continue;
    }
    if (stmt.kind !== 'assignment' || stmt.value.kind !== 'block') continue;

    const entry: DnaEntry = {
      id: stmt.key,
      genes: [],
    };
    const extraParts: string[] = [];

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      if (field.key === 'portrait_info' && field.value.kind === 'block') {
        const genesBlock = field.value.statements.find(
          (s) => s.kind === 'assignment' && s.key === 'genes' && s.value.kind === 'block'
        );
        if (genesBlock && genesBlock.kind === 'assignment' && genesBlock.value.kind === 'block') {
          for (const g of genesBlock.value.statements) {
            if (g.kind === 'assignment' && g.value.kind === 'block') {
              const parsed = parseGeneBlock(g.key, g.value);
              if (parsed) entry.genes.push(parsed);
            }
          }
          continue;
        }
      }

      if (field.value.kind === 'scalar') {
        if (field.key === 'enabled') {
          entry.enabled = field.value.value === 'yes';
          continue;
        }
        if (field.key === 'type') {
          entry.type = field.value.value;
          continue;
        }
      }

      extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
    }

    if (extraParts.length > 0) {
      entry.extraRaw = extraParts.join('\n');
    }
    entries.push(entry);
  }

  return {
    relativePath,
    source,
    entries,
    header,
    rawContent: content,
    issues: errors,
  };
}

const COLOR_GENES = new Set(['hair_color', 'skin_color', 'eye_color']);

export function serializeDnaFile(
  entries: DnaEntry[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];

  if (header) {
    const vars = Object.entries(header).filter(([k]) => k.startsWith('@'));
    for (const [k, v] of vars) lines.push(`${k} = ${v}`);
    if (vars.length > 0) lines.push('');
  }

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (i > 0) lines.push('');
    lines.push(`${e.id} = {`);
    lines.push('\tportrait_info = {');
    lines.push('\t\tgenes = {');
    for (const g of e.genes ?? []) {
      const isColor = COLOR_GENES.has(g.gene) || /^\d+$/.test(g.template);
      if (isColor) {
        const v0 = Number(g.template) || 0;
        const v1 = Math.round(g.value);
        const v2 = g.secondaryTemplate !== undefined ? Number(g.secondaryTemplate) || 0 : v0;
        const v3 = g.secondaryValue !== undefined ? Math.round(g.secondaryValue) : v1;
        lines.push(`\t\t\t${g.gene} = { ${v0} ${v1} ${v2} ${v3} }`);
      } else {
        const t2 = g.secondaryTemplate ?? g.template;
        const v2 = g.secondaryValue !== undefined ? Math.round(g.secondaryValue) : Math.round(g.value);
        lines.push(
          `\t\t\t${g.gene} = { ${quote(g.template)} ${Math.round(g.value)} ${quote(t2)} ${v2} }`
        );
      }
    }
    lines.push('\t\t}');
    lines.push('\t}');
    if (e.enabled !== undefined) lines.push(`\tenabled = ${e.enabled ? 'yes' : 'no'}`);
    if (e.type) lines.push(`\ttype = ${e.type}`);
    if (e.extraRaw?.trim()) {
      for (const line of e.extraRaw.replace(/\r\n/g, '\n').split('\n')) {
        lines.push(line.trim() === '' ? '' : `\t${line}`);
      }
    }
    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}
