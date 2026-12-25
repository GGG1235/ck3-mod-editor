import type { MapProvinceDef } from '../../shared/types';
import { stripBom } from '../clausewitz/parser';

/**
 * Parse Paradox CK3 `map_data/definition.csv` (`id;r;g;b;NAME;x;`).
 */
export function parseDefinitionCsv(content: string): MapProvinceDef[] {
  const { text } = stripBom(content);
  const defs: MapProvinceDef[] = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const parts = line.split(';');
    if (parts.length < 4) continue;

    const id = parseInt(parts[0].trim(), 10);
    const r = parseInt(parts[1].trim(), 10);
    const g = parseInt(parts[2].trim(), 10);
    const b = parseInt(parts[3].trim(), 10);
    if (!Number.isFinite(id) || !Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
      continue;
    }

    const name = (parts[4] ?? '').trim();
    defs.push({ id, r, g, b, name });
  }

  return defs;
}

/**
 * Serialize `MapProvinceDef[]` to CK3 `map_data/definition.csv` (`id;r;g;b;NAME;x;`).
 */
export function serializeDefinitionCsv(defs: MapProvinceDef[]): string {
  const hasZero = defs.some((d) => d.id === 0);
  const lines: string[] = [];

  if (!hasZero) {
    lines.push('0;0;0;0;x;x;');
  }

  for (const def of defs) {
    const cleanName = (def.name ?? '').replace(/;/g, '_').trim();
    const r = Math.max(0, Math.min(255, Math.round(def.r)));
    const g = Math.max(0, Math.min(255, Math.round(def.g)));
    const b = Math.max(0, Math.min(255, Math.round(def.b)));
    lines.push(`${def.id};${r};${g};${b};${cleanName};x;`);
  }

  return lines.join('\r\n') + '\r\n';
}

/**
 * Allocate a deterministic unused RGB color for a new province.
 */
export function allocateUniqueProvinceRgb(
  existing: MapProvinceDef[]
): [number, number, number] {
  const used = new Set<string>();
  for (const d of existing) {
    used.add(`${d.r},${d.g},${d.b}`);
  }
  used.add('0,0,0');

  // Step through visually distinct non-black RGB triples
  let seed = existing.length + 1;
  for (let attempt = 0; attempt < 16777216; attempt++) {
    const r = (seed * 47 + 31) % 256;
    const g = (seed * 89 + 53) % 256;
    const b = (seed * 131 + 17) % 256;
    seed++;
    if (r === 0 && g === 0 && b === 0) continue;
    const key = `${r},${g},${b}`;
    if (!used.has(key)) {
      return [r, g, b];
    }
  }

  throw new Error('Exhausted all unique RGB province colors');
}
