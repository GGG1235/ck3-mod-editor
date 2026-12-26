import {
  parseClausewitz,
  type ClausewitzAssignment,
  type ClausewitzBlock,
  type ClausewitzScalar,
  type ClausewitzStatement,
} from '../../core/clausewitz/parser';

type BlockField = ClausewitzAssignment & { value: ClausewitzBlock };
type ScalarField = ClausewitzAssignment & { value: ClausewitzScalar };
export type TextSpan = { startOffset: number; endOffset: number };
export type WeightedRow = {
  field: ClausewitzAssignment;
  target?: ClausewitzScalar;
  values: ClausewitzScalar[];
};

export function appearanceKind(path: string) {
  if (/^common\/ethnicities\/.*\.txt$/i.test(path)) return 'ethnicity';
  if (/^common\/culture\/cultures\/.*\.txt$/i.test(path)) return 'culture';
  return null;
}

const block = (s: ClausewitzStatement): s is BlockField =>
  s.kind === 'assignment' && s.value.kind === 'block';
const scalar = (s: ClausewitzStatement): s is ScalarField =>
  s.kind === 'assignment' && s.value.kind === 'scalar';
const values = (field: BlockField) => field.value.statements.flatMap(s =>
  s.kind === 'item' && s.value.kind === 'scalar' ? [s.value] : []);

function weightedRows(field: BlockField, culture: boolean): WeightedRow[] {
  const rows: WeightedRow[] = [];
  for (const item of field.value.statements) {
    if (item.kind !== 'assignment' || !/^(@[\w.]+|[-+]?(?:\d+(?:\.\d*)?|\.\d+))$/.test(item.key)) continue;
    if (culture && scalar(item)) {
      rows.push({ field: item, target: item.value, values: [] });
    } else if (!culture && block(item)) {
      const name = item.value.statements.filter(scalar).find(s => s.key === 'name');
      const range = item.value.statements.filter(block).find(s => s.key === 'range');
      const bounds = values(range ?? item);
      if (name || bounds.length) rows.push({ field: item, target: name?.value, values: bounds });
    }
  }
  return rows;
}

export function readAppearance(text: string, culture: boolean) {
  const { ast, errors } = parseClausewitz(text);
  const definitions = ast.statements.filter(block).filter(s => !s.key.startsWith('@')).map(def => {
    const groups = def.value.statements.filter(block)
      .filter(field => !culture || field.key === 'ethnicities')
      .map(field => ({ field, rows: weightedRows(field, culture) }))
      .filter(group => group.rows.length || culture);
    const meta = def.value.statements.filter(scalar).filter(s => ['template', 'using'].includes(s.key));
    return { def, groups, meta };
  });
  return { ast, errors, definitions };
}

// Patch only the token being edited. Rebuilding weighted tables as objects would
// collapse repeated weights and discard comments, variables and unsupported fields.
export function patchText(source: string, span: TextSpan, replacement: string) {
  return source.slice(0, span.startOffset) + replacement + source.slice(span.endOffset);
}

export function keySpan(field: ClausewitzAssignment): TextSpan {
  const startOffset = field.startOffset + (field.keyQuoted ? 1 : 0);
  return { startOffset, endOffset: startOffset + field.key.length };
}

export function cloneEthnicity(text: string, definitionIndex: number, newId: string) {
  const { ast, errors, definitions } = readAppearance(text, false);
  const def = definitions[definitionIndex]?.def;
  if (!def || errors.length) throw new Error('请先检查族群文件的语法。');
  if (!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(newId) || definitions.some(d => d.def.key === newId)) {
    throw new Error('请使用新的族群 ID，仅限字母、数字和下划线，不能以数字开头。');
  }
  const variables = ast.statements.filter(s => s.kind === 'assignment' && s.key.startsWith('@'))
    .map(s => ast.source.slice(s.startOffset, s.endOffset));
  const body = ast.source.slice(keySpan(def).endOffset, def.endOffset);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return [...variables, '', (def.keyQuoted ? '"' : '') + newId + body, ''].join(eol);
}
