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

/** DNA coordinates are stored as bytes, including 1, never normalized floats. */
export function toByteSlider(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(255, Math.round(value))) : 0;
}

function appendRaw(lines: string[], raw: string | undefined, indent: string): void {
  if (!raw?.trim()) return;
  for (const line of raw.replace(/\r\n/g, '\n').split('\n')) {
    lines.push(line.trim() === '' ? '' : indent + line);
  }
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
          // Animation blocks with additional settings must survive intact.
          if (id && type && f.value.statements.length === 2) {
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
      const locators: NonNullable<AssetEntityEntry['locators']> = [];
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
          let locName: string | undefined;
          const fields: string[] = [];
          for (const lf of f.value.statements) {
            if (locName === undefined && lf.kind === 'assignment' && lf.key === 'name' && lf.value.kind === 'scalar') {
              locName = lf.value.value;
            } else {
              fields.push(dedentSlice(ast.source, lf.startOffset, lf.endOffset));
            }
          }
          if (locName !== undefined) {
            locators.push({ name: locName, extraRaw: fields.join('\n') });
            continue;
          }
        }
        entExtras.push(dedentSlice(ast.source, f.startOffset, f.endOffset));
      }

      if (locators.length > 0) entry.locators = locators;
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
    appendRaw(lines, m.extraRaw, '\t');
    lines.push('}');
  }

  for (const e of data.entities ?? []) {
    if (lines.length > 0) lines.push('');
    lines.push('entity = {');
    lines.push(`\tname = ${quote(e.name)}`);
    if (e.pdxmesh) lines.push(`\tpdxmesh = ${quote(e.pdxmesh)}`);
    if (e.scale !== undefined) lines.push(`\tscale = ${e.scale}`);
    for (const loc of e.locators ?? []) {
      lines.push('\tlocator = {', `\t\tname = ${quote(loc.name)}`);
      appendRaw(lines, loc.extraRaw, '\t\t');
      lines.push('\t}');
    }
    appendRaw(lines, e.extraRaw, '\t');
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

  // Leave unknown shapes, references and non-byte values in the original block.
  if (block.tag || items.length !== 4 || block.statements.length !== 4 ||
      !/^\d+$/.test(items[1].value) || !/^\d+$/.test(items[3].value) ||
      Number(items[1].value) > 255 || Number(items[3].value) > 255) return null;

  // Color gene: 4 unquoted numbers e.g. `hair_color = { 137 167 111 140 }`
  if (!items[0].quoted && /^\d+$/.test(items[0].value)) {
    if (!/^\d+$/.test(items[2].value) || Number(items[0].value) > 255 || Number(items[2].value) > 255) return null;
    return {
      gene: geneName,
      template: String(Number(items[0].value)),
      value: Number(items[1].value) || 0,
      secondaryTemplate: String(Number(items[2].value)),
      secondaryValue: Number(items[3].value) || 0,
    };
  }

  // Morph gene: `{ "template_a" 98 "template_b" 134 }`
  if (COLOR_GENES.has(geneName) || /^\d+$/.test(items[0].value)) return null;

  return {
    gene: geneName,
    template: items[0].value,
    value: Number(items[1].value),
    secondaryTemplate: items[2].value,
    secondaryValue: Number(items[3].value),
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
  const fileExtras: string[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind === 'assignment' && stmt.key.startsWith('@') && stmt.value.kind === 'scalar' && !(stmt.key in header)) {
      header[stmt.key] = ast.source.slice(stmt.value.startOffset, stmt.value.endOffset);
      continue;
    }
    if (stmt.kind !== 'assignment' || stmt.value.kind !== 'block' || stmt.key.startsWith('@')) {
      fileExtras.push(dedentSlice(ast.source, stmt.startOffset, stmt.endOffset));
      continue;
    }

    const entry: DnaEntry = {
      id: stmt.key,
      genes: [],
      hasGenesBlock: false,
    };
    const extraParts: string[] = [];

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(dedentSlice(ast.source, field.startOffset, field.endOffset));
        continue;
      }

      if (!entry.hasGenesBlock && field.key === 'portrait_info' && field.value.kind === 'block') {
        const genesBlock = field.value.statements.find(
          (s) => s.kind === 'assignment' && s.key === 'genes' && s.value.kind === 'block'
        );
        if (genesBlock && genesBlock.kind === 'assignment' && genesBlock.value.kind === 'block') {
          entry.hasGenesBlock = true;
          entry.portraitExtraRaw = field.value.statements
            .filter((s) => s !== genesBlock)
            .map((s) => dedentSlice(ast.source, s.startOffset, s.endOffset)).join('\n');
          const geneExtras: string[] = [];
          for (const g of genesBlock.value.statements) {
            if (g.kind === 'assignment' && g.value.kind === 'block') {
              const parsed = parseGeneBlock(g.key, g.value);
              if (parsed) {
                entry.genes.push(parsed);
                continue;
              }
            }
            geneExtras.push(dedentSlice(ast.source, g.startOffset, g.endOffset));
          }
          entry.genesExtraRaw = geneExtras.join('\n');
          continue;
        }
      }

      if (field.value.kind === 'scalar') {
        if (field.key === 'enabled' && ['yes', 'no'].includes(field.value.value)) {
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
    extraRaw: fileExtras.join('\n'),
    rawContent: content,
    issues: errors,
  };
}

const COLOR_GENES = new Set(['hair_color', 'skin_color', 'eye_color']);

export function serializeDnaFile(
  entries: DnaEntry[],
  header?: Record<string, string>,
  extraRaw?: string
): string {
  const lines: string[] = [];

  if (header) {
    const vars = Object.entries(header).filter(([k]) => k.startsWith('@'));
    for (const [k, v] of vars) lines.push(`${k} = ${v}`);
    if (vars.length > 0) lines.push('');
  }

  appendRaw(lines, extraRaw, '');
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (i > 0) lines.push('');
    lines.push(`${e.id} = {`);
    if (e.hasGenesBlock !== false || e.genes.length > 0) {
      lines.push('\tportrait_info = {');
      appendRaw(lines, e.portraitExtraRaw, '\t\t');
      lines.push('\t\tgenes = {');
      appendRaw(lines, e.genesExtraRaw, '\t\t\t');
    }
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
    if (e.hasGenesBlock !== false || e.genes.length > 0) {
      lines.push('\t\t}');
      lines.push('\t}');
    }
    if (e.enabled !== undefined) lines.push(`\tenabled = ${e.enabled ? 'yes' : 'no'}`);
    if (e.type) lines.push(`\ttype = ${e.type}`);
    appendRaw(lines, e.extraRaw, '\t');
    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}
