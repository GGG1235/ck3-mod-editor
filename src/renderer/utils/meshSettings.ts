import { parseClausewitz, type ClausewitzAssignment, type ClausewitzBlock, type ClausewitzScalar } from '../../core/clausewitz/parser';

export const textureKeys = ['texture_diffuse', 'texture_normal', 'texture_specular'] as const;
type TextureKey = typeof textureKeys[number];
type Field = ClausewitzAssignment & { value: ClausewitzScalar };

/** Offsets belong to the current extraRaw snapshot. Reparse after every edit. */
export function readMeshSettings(raw = '') {
  const { ast, errors } = parseClausewitz(raw);
  const blocks: ClausewitzBlock[] = [];
  for (const s of ast.statements) {
    if (s.kind === 'assignment' && s.key === 'meshsettings' && s.value.kind === 'block') {
      blocks.push(s.value);
    }
  }
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const groups = (blocks.length ? blocks : [undefined]).map((block) => {
    const statements = (block ?? ast).statements;
    const fields = statements.filter((s): s is Field => s.kind === 'assignment' && s.value.kind === 'scalar');
    const field = (key: string) => fields.find((s) => s.key === key);
    const direct = !block && textureKeys.some((key) => field(key));
    const patch = (start: number, end: number, value: string) =>
      ast.source.slice(0, start) + value + ast.source.slice(end);

    return {
      name: field('name')?.value.value,
      index: field('index')?.value.value,
      direct,
      exists: !!block,
      texture: (key: TextureKey) => field(key)?.value.value ?? '',
      setTexture(key: TextureKey, value: string): string {
        if (errors.length) return raw;
        const current = field(key);
        if (!value.trim()) {
          return current ? patch(current.startOffset, current.endOffset, '') : raw;
        }
        const quoted = JSON.stringify(value);
        if (current) return patch(current.value.startOffset, current.value.endOffset, quoted);
        const assignment = `${key} = ${quoted}`;
        if (!block) {
          const prefix = !raw || raw.endsWith('\n') ? raw : raw + eol;
          return prefix + (direct ? assignment : `meshsettings = {${eol}\t${assignment}${eol}}`);
        }
        const end = block.endOffset - 1;
        const lineStart = ast.source.lastIndexOf('\n', end - 1) + 1;
        const indentation = ast.source.slice(lineStart, end);
        if (/^[ \t]*$/.test(indentation)) {
          return patch(lineStart, lineStart, `${indentation}\t${assignment}${eol}`);
        }
        return patch(end, end, ` ${assignment} `);
      },
    };
  });
  return { groups, errors };
}
