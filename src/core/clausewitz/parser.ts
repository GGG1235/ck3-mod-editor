import type {
  DecisionCost,
  DecisionData,
  DurationValue,
  EventData,
  EventOption,
  EventPortrait,
  EventPortraitSlot,
  ModDescriptor,
  ModifierData,
  StatMap,
  TraitData,
  ValidationIssue,
} from '../../shared/types';

// ---------------------------------------------------------------------------
// AST Types
// ---------------------------------------------------------------------------

export type ClausewitzOperator = '=' | '?=' | '!=' | '>=' | '<=' | '>' | '<' | '==';

export type ClausewitzTokenType =
  | 'ident'
  | 'string'
  | 'operator'
  | 'lbrace'
  | 'rbrace'
  | 'comment'
  | 'eof';

export interface ClausewitzToken {
  type: ClausewitzTokenType;
  value: string;
  /** Raw token text including quotes for strings. */
  raw: string;
  line: number;
  column: number;
  startOffset: number;
  endOffset: number;
}

export interface ClausewitzScalar {
  kind: 'scalar';
  value: string;
  quoted: boolean;
  line: number;
  column: number;
  startOffset: number;
  endOffset: number;
}

export interface ClausewitzBlock {
  kind: 'block';
  /** Optional color/type tag preceding `{` (e.g. `rgb`, `hsv`, `hsv360`). */
  tag?: string;
  statements: ClausewitzStatement[];
  line: number;
  column: number;
  startOffset: number;
  endOffset: number;
}

export type ClausewitzValue = ClausewitzScalar | ClausewitzBlock;

export interface ClausewitzAssignment {
  kind: 'assignment';
  key: string;
  keyQuoted: boolean;
  operator: ClausewitzOperator;
  value: ClausewitzValue;
  line: number;
  column: number;
  startOffset: number;
  endOffset: number;
}

export interface ClausewitzListItem {
  kind: 'item';
  value: ClausewitzValue;
  line: number;
  column: number;
  startOffset: number;
  endOffset: number;
}

export type ClausewitzStatement = ClausewitzAssignment | ClausewitzListItem;

export interface ClausewitzDocument {
  statements: ClausewitzStatement[];
  variables: Record<string, string>;
  hasBom: boolean;
  source: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function stripBom(input: string): { text: string; hasBom: boolean } {
  if (input.charCodeAt(0) === 0xfeff) {
    return { text: input.slice(1), hasBom: true };
  }
  return { text: input, hasBom: false };
}

function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f' || ch === '\v';
}

function isOperatorStart(ch: string): boolean {
  return ch === '=' || ch === '?' || ch === '!' || ch === '>' || ch === '<';
}

function isDelimiter(ch: string): boolean {
  return isWhitespace(ch) || ch === '{' || ch === '}' || ch === '#' || ch === '"' || isOperatorStart(ch);
}

// ---------------------------------------------------------------------------
// Lexer
// ---------------------------------------------------------------------------

export function tokenizeClausewitz(
  rawInput: string,
  options?: { includeComments?: boolean }
): { tokens: ClausewitzToken[]; hasBom: boolean; text: string; errors: ValidationIssue[] } {
  const { text, hasBom } = stripBom(rawInput);
  const includeComments = options?.includeComments ?? false;
  const tokens: ClausewitzToken[] = [];
  const errors: ValidationIssue[] = [];

  let i = 0;
  let line = 1;
  let col = 1;
  const len = text.length;

  const advance = (): string => {
    const ch = text[i++];
    if (ch === '\n') {
      line++;
      col = 1;
    } else {
      col++;
    }
    return ch;
  };

  while (i < len) {
    const ch = text[i];

    // Whitespace
    if (isWhitespace(ch)) {
      advance();
      continue;
    }

    // Line comment
    if (ch === '#') {
      const startOffset = i;
      const startLine = line;
      const startCol = col;
      let raw = '';
      while (i < len && text[i] !== '\n') {
        raw += advance();
      }
      if (includeComments) {
        tokens.push({
          type: 'comment',
          value: raw.slice(1),
          raw,
          line: startLine,
          column: startCol,
          startOffset,
          endOffset: i,
        });
      }
      continue;
    }

    // Braces
    if (ch === '{' || ch === '}') {
      const startOffset = i;
      const startLine = line;
      const startCol = col;
      advance();
      tokens.push({
        type: ch === '{' ? 'lbrace' : 'rbrace',
        value: ch,
        raw: ch,
        line: startLine,
        column: startCol,
        startOffset,
        endOffset: i,
      });
      continue;
    }

    // Quoted string
    if (ch === '"') {
      const startOffset = i;
      const startLine = line;
      const startCol = col;
      let raw = advance(); // opening "
      let value = '';
      let closed = false;

      while (i < len) {
        const c = advance();
        raw += c;
        if (c === '\\' && i < len) {
          const next = advance();
          raw += next;
          if (next === 'n') value += '\n';
          else if (next === 't') value += '\t';
          else if (next === 'r') value += '\r';
          else if (next === '"' || next === '\\') value += next;
          else value += '\\' + next;
          continue;
        }
        if (c === '"') {
          closed = true;
          break;
        }
        value += c;
      }

      if (!closed) {
        errors.push({
          severity: 'error',
          code: 'UNCLOSED_STRING',
          message: 'Unclosed quoted string literal',
          line: startLine,
          column: startCol,
        });
      }

      tokens.push({
        type: 'string',
        value,
        raw,
        line: startLine,
        column: startCol,
        startOffset,
        endOffset: i,
      });
      continue;
    }

    // Operators: ?=, !=, >=, <=, ==, =, >, <
    if (isOperatorStart(ch)) {
      const startOffset = i;
      const startLine = line;
      const startCol = col;
      const next = text[i + 1];

      if (
        (ch === '?' && next === '=') ||
        (ch === '!' && next === '=') ||
        (ch === '>' && next === '=') ||
        (ch === '<' && next === '=') ||
        (ch === '=' && next === '=')
      ) {
        const op = advance() + advance();
        tokens.push({
          type: 'operator',
          value: op,
          raw: op,
          line: startLine,
          column: startCol,
          startOffset,
          endOffset: i,
        });
        continue;
      }

      if (ch === '=' || ch === '>' || ch === '<') {
        const op = advance();
        tokens.push({
          type: 'operator',
          value: op,
          raw: op,
          line: startLine,
          column: startCol,
          startOffset,
          endOffset: i,
        });
        continue;
      }

      // Bare `?` or `!` not followed by `=`
      const bad = advance();
      errors.push({
        severity: 'error',
        code: 'INVALID_OPERATOR',
        message: `Invalid operator '${bad}' (expected '${bad}=')`,
        line: startLine,
        column: startCol,
      });
      tokens.push({
        type: 'operator',
        value: bad,
        raw: bad,
        line: startLine,
        column: startCol,
        startOffset,
        endOffset: i,
      });
      continue;
    }

    // Bare identifier / number / date / variable / path
    const startOffset = i;
    const startLine = line;
    const startCol = col;
    let raw = '';
    while (i < len && !isDelimiter(text[i])) {
      raw += advance();
    }
    tokens.push({
      type: 'ident',
      value: raw,
      raw,
      line: startLine,
      column: startCol,
      startOffset,
      endOffset: i,
    });
  }

  tokens.push({
    type: 'eof',
    value: '',
    raw: '',
    line,
    column: col,
    startOffset: i,
    endOffset: i,
  });

  return { tokens, hasBom, text, errors };
}

// ---------------------------------------------------------------------------
// Recursive-descent AST Parser
// ---------------------------------------------------------------------------

const VALID_OPERATORS = new Set<string>(['=', '?=', '!=', '>=', '<=', '>', '<', '==']);

export function parseClausewitz(rawInput: string): {
  ast: ClausewitzDocument;
  errors: ValidationIssue[];
} {
  const { tokens, hasBom, text, errors } = tokenizeClausewitz(rawInput);
  const variables: Record<string, string> = {};
  let pos = 0;

  const peek = (offset = 0): ClausewitzToken => {
    const idx = pos + offset;
    return idx < tokens.length ? tokens[idx] : tokens[tokens.length - 1];
  };

  const next = (): ClausewitzToken => {
    const tok = peek();
    if (pos < tokens.length - 1) pos++;
    return tok;
  };

  const parseBlock = (tag?: string, tagTok?: ClausewitzToken): ClausewitzBlock => {
    const lbrace = next(); // consume '{'
    const startLine = tagTok ? tagTok.line : lbrace.line;
    const startCol = tagTok ? tagTok.column : lbrace.column;
    const startOffset = tagTok ? tagTok.startOffset : lbrace.startOffset;
    const statements: ClausewitzStatement[] = [];

    while (peek().type !== 'eof' && peek().type !== 'rbrace') {
      const stmt = parseStatement();
      if (stmt) statements.push(stmt);
    }

    let endOffset = peek().endOffset;
    if (peek().type === 'rbrace') {
      const rbrace = next();
      endOffset = rbrace.endOffset;
    } else {
      errors.push({
        severity: 'error',
        code: 'UNMATCHED_OPEN_BRACE',
        message: "Unclosed '{' block (expected matching '}')",
        line: lbrace.line,
        column: lbrace.column,
      });
    }

    return {
      kind: 'block',
      tag,
      statements,
      line: startLine,
      column: startCol,
      startOffset,
      endOffset,
    };
  };

  const parseValue = (): ClausewitzValue | null => {
    const tok = peek();
    if (tok.type === 'lbrace') {
      return parseBlock();
    }
    if (tok.type === 'ident' && peek(1).type === 'lbrace') {
      // Tagged block such as `rgb { 255 128 0 }` or `hsv { 0.1 0.2 0.3 }` or `list { ... }`
      const tagTok = next();
      return parseBlock(tagTok.value, tagTok);
    }
    if (tok.type === 'ident' || tok.type === 'string') {
      const valTok = next();
      return {
        kind: 'scalar',
        value: valTok.value,
        quoted: valTok.type === 'string',
        line: valTok.line,
        column: valTok.column,
        startOffset: valTok.startOffset,
        endOffset: valTok.endOffset,
      };
    }
    return null;
  };

  const parseStatement = (): ClausewitzStatement | null => {
    const tok = peek();

    if (tok.type === 'eof') return null;

    if (tok.type === 'rbrace') {
      errors.push({
        severity: 'error',
        code: 'UNMATCHED_CLOSE_BRACE',
        message: "Unexpected '}' with no matching '{'",
        line: tok.line,
        column: tok.column,
      });
      next();
      return null;
    }

    if (tok.type === 'operator') {
      errors.push({
        severity: 'error',
        code: 'DANGLING_OPERATOR',
        message: `Unexpected operator '${tok.value}' with no left-hand key`,
        line: tok.line,
        column: tok.column,
      });
      next();
      return null;
    }

    // Key = Value assignment
    if ((tok.type === 'ident' || tok.type === 'string') && peek(1).type === 'operator') {
      const keyTok = next();
      const opTok = next();
      const op = VALID_OPERATORS.has(opTok.value) ? (opTok.value as ClausewitzOperator) : '=';

      const valueStart = peek();
      if (valueStart.type === 'eof' || valueStart.type === 'rbrace' || valueStart.type === 'operator') {
        errors.push({
          severity: 'error',
          code: 'DANGLING_OPERATOR',
          message: `Operator '${opTok.value}' after '${keyTok.value}' is missing a value`,
          line: opTok.line,
          column: opTok.column,
        });
        return null;
      }

      const value = parseValue();
      if (!value) {
        errors.push({
          severity: 'error',
          code: 'MISSING_VALUE',
          message: `Expected value after '${keyTok.value} ${opTok.value}'`,
          line: opTok.line,
          column: opTok.column,
        });
        return null;
      }

      return {
        kind: 'assignment',
        key: keyTok.value,
        keyQuoted: keyTok.type === 'string',
        operator: op,
        value,
        line: keyTok.line,
        column: keyTok.column,
        startOffset: keyTok.startOffset,
        endOffset: value.endOffset,
      };
    }

    // Standalone value or block inside a list
    const value = parseValue();
    if (!value) {
      next();
      return null;
    }
    return {
      kind: 'item',
      value,
      line: value.line,
      column: value.column,
      startOffset: value.startOffset,
      endOffset: value.endOffset,
    };
  };

  const statements: ClausewitzStatement[] = [];
  while (peek().type !== 'eof') {
    const stmt = parseStatement();
    if (!stmt) continue;
    statements.push(stmt);
    if (stmt.kind === 'assignment' && stmt.key.startsWith('@') && stmt.value.kind === 'scalar') {
      variables[stmt.key] = stmt.value.value;
    }
  }

  return {
    ast: {
      statements,
      variables,
      hasBom,
      source: text,
    },
    errors,
  };
}

// ---------------------------------------------------------------------------
// Extraction Utilities
// ---------------------------------------------------------------------------

function extractInnerContent(source: string, block: ClausewitzBlock): string {
  const openIdx = source.indexOf('{', block.startOffset);
  if (openIdx === -1 || block.endOffset <= openIdx) return '';
  const closeChar = source[block.endOffset - 1];
  const closeIdx = closeChar === '}' ? block.endOffset - 1 : block.endOffset;
  const inner = source.slice(openIdx + 1, closeIdx);
  return dedentBlock(inner);
}

function dedentBlock(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  while (lines.length > 0 && lines[0].trim() === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length === 0) return '';

  let minTabs = Infinity;
  let minSpaces = Infinity;
  for (const line of lines) {
    if (line.trim() === '') continue;
    const tabMatch = line.match(/^\t+/);
    const spaceMatch = line.match(/^ +/);
    if (tabMatch) {
      minTabs = Math.min(minTabs, tabMatch[0].length);
      minSpaces = 0;
    } else if (spaceMatch) {
      minSpaces = Math.min(minSpaces, spaceMatch[0].length);
      minTabs = 0;
    } else {
      minTabs = 0;
      minSpaces = 0;
    }
  }

  return lines
    .map((line) => {
      if (line.trim() === '') return '';
      if (minTabs > 0 && minTabs !== Infinity) {
        return line.slice(minTabs);
      }
      if (minSpaces > 0 && minSpaces !== Infinity) {
        return line.slice(minSpaces);
      }
      return line;
    })
    .join('\n');
}

function sliceStatementRaw(source: string, stmt: ClausewitzStatement): string {
  return dedentBlock(source.slice(stmt.startOffset, stmt.endOffset));
}

function parseBool(val: string): boolean | undefined {
  if (val === 'yes') return true;
  if (val === 'no') return false;
  return undefined;
}

function parseNumber(val: string): number | undefined {
  if (val === '' || !/^-?\d+(?:\.\d+)?$/.test(val)) return undefined;
  const num = Number(val);
  return Number.isFinite(num) ? num : undefined;
}

function resolveScalarValue(
  val: string,
  variables: Record<string, string>
): string {
  if (val.startsWith('@') && Object.prototype.hasOwnProperty.call(variables, val)) {
    return variables[val];
  }
  return val;
}

function parseTypedStatValue(
  raw: string,
  variables: Record<string, string>
): number | string | boolean {
  const resolved = resolveScalarValue(raw, variables);
  const bool = parseBool(resolved);
  if (bool !== undefined) return bool;
  const num = parseNumber(resolved);
  if (num !== undefined && !raw.startsWith('@')) return num;
  return raw;
}

function extractHeaderVariables(doc: ClausewitzDocument): Record<string, string> {
  const header: Record<string, string> = {};
  for (const stmt of doc.statements) {
    if (stmt.kind === 'assignment' && stmt.key.startsWith('@') && stmt.value.kind === 'scalar') {
      header[stmt.key] = stmt.value.value;
    }
  }
  return header;
}

function appendExtra(existing: string | undefined, addition: string): string {
  const trimmed = addition.trim();
  if (!trimmed) return existing ?? '';
  return existing && existing.trim() ? `${existing.trim()}\n${trimmed}` : trimmed;
}

function parseDurationBlock(block: ClausewitzBlock, source: string): DurationValue {
  const duration: DurationValue = {};
  const extraParts: string[] = [];

  for (const stmt of block.statements) {
    if (stmt.kind === 'assignment' && stmt.value.kind === 'scalar') {
      const n = parseNumber(stmt.value.value);
      if (stmt.key === 'years' && n !== undefined) {
        duration.years = n;
        continue;
      }
      if (stmt.key === 'months' && n !== undefined) {
        duration.months = n;
        continue;
      }
      if (stmt.key === 'days' && n !== undefined) {
        duration.days = n;
        continue;
      }
    }
    extraParts.push(sliceStatementRaw(source, stmt));
  }

  if (extraParts.length > 0) {
    duration.raw = extraParts.join('\n');
  }
  return duration;
}

function parseCostBlock(block: ClausewitzBlock, source: string): DecisionCost {
  const cost: DecisionCost = {};
  const extraParts: string[] = [];

  for (const stmt of block.statements) {
    if (stmt.kind === 'assignment' && stmt.value.kind === 'scalar') {
      const rawVal = stmt.value.value;
      const numVal = parseNumber(rawVal);
      const val = numVal !== undefined ? numVal : rawVal;
      switch (stmt.key) {
        case 'gold':
          cost.gold = val;
          continue;
        case 'prestige':
          cost.prestige = val;
          continue;
        case 'piety':
          cost.piety = val;
          continue;
        case 'renown':
          cost.renown = val;
          continue;
        case 'influence':
          cost.influence = val;
          continue;
        case 'herd':
          cost.herd = val;
          continue;
      }
    }
    extraParts.push(sliceStatementRaw(source, stmt));
  }

  if (extraParts.length > 0) {
    cost.raw = extraParts.join('\n');
  }
  return cost;
}

// ---------------------------------------------------------------------------
// Typed Extractor: ModDescriptor (.mod / descriptor.mod)
// ---------------------------------------------------------------------------

export function parseModDescriptor(content: string): ModDescriptor {
  const { ast } = parseClausewitz(content);
  const descriptor: ModDescriptor = {
    name: '',
    version: '1.0.0',
    supportedVersion: '1.21.*',
    tags: [],
  };
  const replacePaths: string[] = [];
  const dependencies: string[] = [];
  const extra: string[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment') {
      extra.push(sliceStatementRaw(ast.source, stmt));
      continue;
    }

    switch (stmt.key) {
      case 'name':
        if (stmt.value.kind === 'scalar') {
          descriptor.name = stmt.value.value;
          continue;
        }
        break;
      case 'version':
        if (stmt.value.kind === 'scalar') {
          descriptor.version = stmt.value.value;
          continue;
        }
        break;
      case 'supported_version':
        if (stmt.value.kind === 'scalar') {
          descriptor.supportedVersion = stmt.value.value;
          continue;
        }
        break;
      case 'path':
        if (stmt.value.kind === 'scalar') {
          descriptor.path = stmt.value.value.replace(/\\/g, '/');
          continue;
        }
        break;
      case 'picture':
        if (stmt.value.kind === 'scalar') {
          descriptor.picture = stmt.value.value;
          continue;
        }
        break;
      case 'remote_file_id':
        if (stmt.value.kind === 'scalar') {
          descriptor.remoteFileId = stmt.value.value;
          continue;
        }
        break;
      case 'replace_path':
        if (stmt.value.kind === 'scalar') {
          replacePaths.push(stmt.value.value);
          continue;
        }
        break;
      case 'tags':
        if (stmt.value.kind === 'block') {
          for (const item of stmt.value.statements) {
            if (item.kind === 'item' && item.value.kind === 'scalar') {
              descriptor.tags.push(item.value.value);
            }
          }
          continue;
        }
        break;
      case 'dependencies':
        if (stmt.value.kind === 'block') {
          for (const item of stmt.value.statements) {
            if (item.kind === 'item' && item.value.kind === 'scalar') {
              dependencies.push(item.value.value);
            }
          }
          continue;
        }
        break;
    }

    extra.push(sliceStatementRaw(ast.source, stmt));
  }

  if (replacePaths.length > 0) {
    descriptor.replacePaths = replacePaths;
  }
  if (dependencies.length > 0) {
    descriptor.dependencies = dependencies;
  }
  if (extra.length > 0) {
    descriptor.rawExtra = extra.join('\n');
  }

  return descriptor;
}

// ---------------------------------------------------------------------------
// Typed Extractor: Traits (common/traits/*.txt)
// ---------------------------------------------------------------------------

const TRAIT_AI_KEYS = new Set([
  'ai_boldness',
  'ai_compassion',
  'ai_energy',
  'ai_greed',
  'ai_honor',
  'ai_rationality',
  'ai_sociability',
  'ai_vengefulness',
  'ai_zeal',
]);

const TRAIT_NON_STAT_KEYS = new Set([
  'name',
  'desc',
  'category',
  'icon',
  'index',
  'minimum_age',
  'maximum_age',
  'birth',
  'random_creation',
  'group',
  'level',
  'genetic',
  'physical',
  'good',
  'immortal',
  'incapacitating',
  'shown_in_ruler_designer',
  'shown_in_encyclopedia',
  'ruler_designer_cost',
  'inheritance_chance',
  'both_parent_has_trait_inheritance_chance',
  'opposites',
  'compatibility',
  'flag',
  ...TRAIT_AI_KEYS,
]);

export function parseTraitsFile(content: string): {
  entries: TraitData[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header = extractHeaderVariables(ast);
  const entries: TraitData[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment' || stmt.key.startsWith('@') || stmt.value.kind !== 'block') {
      continue;
    }

    const trait: TraitData = {
      id: stmt.key,
      opposites: [],
      stats: {},
    };
    const flags: string[] = [];
    const aiValues: Record<string, number> = {};
    const extraParts: string[] = [];

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(sliceStatementRaw(ast.source, field));
        continue;
      }

      const { key, value } = field;

      if (value.kind === 'block') {
        if (key === 'opposites') {
          for (const item of value.statements) {
            if (item.kind === 'item' && item.value.kind === 'scalar') {
              trait.opposites.push(item.value.value);
            }
          }
          continue;
        }
        if (key === 'compatibility') {
          const compat: Record<string, number> = trait.compatibility ?? {};
          let allNumeric = true;
          for (const item of value.statements) {
            if (item.kind === 'assignment' && item.value.kind === 'scalar') {
              const resolved = resolveScalarValue(item.value.value, ast.variables);
              const n = parseNumber(resolved);
              if (n !== undefined) {
                compat[item.key] = n;
              } else {
                allNumeric = false;
              }
            } else {
              allNumeric = false;
            }
          }
          if (allNumeric && Object.keys(compat).length > 0) {
            trait.compatibility = compat;
          } else {
            extraParts.push(sliceStatementRaw(ast.source, field));
          }
          continue;
        }
        if (key === 'desc') {
          const rawDesc = sliceStatementRaw(ast.source, field);
          trait.triggeredDesc = appendExtra(trait.triggeredDesc, rawDesc);
          continue;
        }
        // Preserve unknown nested blocks verbatim (culture_modifier, tracks, potential, etc.)
        extraParts.push(sliceStatementRaw(ast.source, field));
        continue;
      }

      // Scalar assignment
      const rawVal = value.value;
      const resolved = resolveScalarValue(rawVal, ast.variables);
      const numVal = parseNumber(resolved);
      const boolVal = parseBool(resolved);

      switch (key) {
        case 'name':
          trait.name = rawVal;
          continue;
        case 'desc':
          trait.desc = rawVal;
          continue;
        case 'category':
          trait.category = rawVal;
          continue;
        case 'icon':
          trait.icon = rawVal;
          continue;
        case 'index':
          if (numVal !== undefined) trait.index = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'minimum_age':
          if (numVal !== undefined) trait.minimumAge = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'maximum_age':
          if (numVal !== undefined) trait.maximumAge = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'birth':
          if (numVal !== undefined) trait.birth = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'random_creation':
          if (numVal !== undefined) trait.randomCreation = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'group':
          trait.group = rawVal;
          continue;
        case 'level':
          if (numVal !== undefined) trait.level = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'genetic':
          if (boolVal !== undefined) trait.genetic = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'physical':
          if (boolVal !== undefined) trait.physical = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'good':
          if (boolVal !== undefined) trait.good = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'immortal':
          if (boolVal !== undefined) trait.immortal = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'incapacitating':
          if (boolVal !== undefined) trait.incapacitating = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'shown_in_ruler_designer':
          if (boolVal !== undefined) trait.shownInRulerDesigner = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'shown_in_encyclopedia':
          if (boolVal !== undefined) trait.shownInEncyclopedia = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'ruler_designer_cost':
          if (numVal !== undefined) trait.rulerDesignerCost = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'inheritance_chance':
          if (numVal !== undefined) trait.inheritanceChance = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'both_parent_has_trait_inheritance_chance':
          if (numVal !== undefined) trait.bothParentHasTraitInheritanceChance = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'flag':
          flags.push(rawVal);
          continue;
      }

      if (TRAIT_AI_KEYS.has(key) && numVal !== undefined) {
        aiValues[key] = numVal;
        continue;
      }

      if (!TRAIT_NON_STAT_KEYS.has(key)) {
        if (Object.prototype.hasOwnProperty.call(trait.stats, key)) {
          // Duplicate scalar key (rare) -> preserve verbatim to avoid silent overwrite
          extraParts.push(sliceStatementRaw(ast.source, field));
        } else {
          trait.stats[key] = parseTypedStatValue(rawVal, ast.variables);
        }
        continue;
      }

      extraParts.push(sliceStatementRaw(ast.source, field));
    }

    if (flags.length > 0) trait.flags = flags;
    if (Object.keys(aiValues).length > 0) trait.aiValues = aiValues;
    if (extraParts.length > 0) trait.rawExtra = extraParts.join('\n');

    entries.push(trait);
  }

  return { entries, header, issues: errors };
}

// ---------------------------------------------------------------------------
// Typed Extractor: Decisions (common/decisions/*.txt)
// ---------------------------------------------------------------------------

export function parseDecisionsFile(content: string): {
  entries: DecisionData[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header = extractHeaderVariables(ast);
  const entries: DecisionData[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment' || stmt.key.startsWith('@') || stmt.value.kind !== 'block') {
      continue;
    }

    const decision: DecisionData = { id: stmt.key };
    const extraParts: string[] = [];
    const pictureBlocks: ClausewitzAssignment[] = [];

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(sliceStatementRaw(ast.source, field));
        continue;
      }

      const { key, value } = field;

      if (value.kind === 'block') {
        switch (key) {
          case 'picture':
            pictureBlocks.push(field);
            continue;
          case 'cooldown':
            decision.cooldown = parseDurationBlock(value, ast.source);
            continue;
          case 'cost':
            decision.cost = parseCostBlock(value, ast.source);
            continue;
          case 'is_shown':
            decision.isShown = extractInnerContent(ast.source, value);
            continue;
          case 'is_valid':
            decision.isValid = extractInnerContent(ast.source, value);
            continue;
          case 'is_valid_showing_failures_only':
            decision.isValidShowingFailuresOnly = extractInnerContent(ast.source, value);
            continue;
          case 'effect':
            decision.effect = extractInnerContent(ast.source, value);
            continue;
          case 'ai_potential':
            decision.aiPotential = extractInnerContent(ast.source, value);
            continue;
          case 'ai_will_do':
            decision.aiWillDo = extractInnerContent(ast.source, value);
            continue;
          case 'widget':
            decision.widget = extractInnerContent(ast.source, value);
            continue;
          default:
            extraParts.push(sliceStatementRaw(ast.source, field));
            continue;
        }
      }

      const rawVal = value.value;
      const numVal = parseNumber(resolveScalarValue(rawVal, ast.variables));
      const boolVal = parseBool(rawVal);

      switch (key) {
        case 'title':
          decision.title = rawVal;
          continue;
        case 'desc':
          decision.desc = rawVal;
          continue;
        case 'selection_tooltip':
          decision.selectionTooltip = rawVal;
          continue;
        case 'confirm_text':
          decision.confirmText = rawVal;
          continue;
        case 'picture':
          decision.picture = rawVal;
          continue;
        case 'decision_group_type':
          decision.decisionGroupType = rawVal;
          continue;
        case 'sort_order':
          if (numVal !== undefined) decision.sortOrder = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'major':
          if (boolVal !== undefined) decision.major = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'ai_check_interval':
          if (numVal !== undefined) decision.aiCheckInterval = numVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        default:
          extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
      }
    }

    // Handle CK3 1.12+ conditional `picture = { trigger = { ... } reference = "..." }` blocks
    if (pictureBlocks.length > 0) {
      let fallbackRef: string | undefined;
      let hasTriggers = false;
      for (const pb of pictureBlocks) {
        if (pb.value.kind !== 'block') continue;
        const hasTrigger = pb.value.statements.some(
          (s) => s.kind === 'assignment' && s.key === 'trigger'
        );
        if (hasTrigger) hasTriggers = true;
        const refStmt = pb.value.statements.find(
          (s): s is ClausewitzAssignment =>
            s.kind === 'assignment' && s.key === 'reference' && s.value.kind === 'scalar'
        );
        if (refStmt && refStmt.value.kind === 'scalar') {
          if (!hasTrigger || !fallbackRef) {
            fallbackRef = refStmt.value.value;
          }
        }
      }
      if (fallbackRef) {
        decision.picture = fallbackRef;
      }
      if (pictureBlocks.length > 1 || hasTriggers) {
        // Keep exact conditional picture blocks verbatim so round-trip loses nothing
        for (const pb of pictureBlocks) {
          extraParts.push(sliceStatementRaw(ast.source, pb));
        }
      }
    }

    if (extraParts.length > 0) decision.rawExtra = extraParts.join('\n');
    entries.push(decision);
  }

  return { entries, header, issues: errors };
}

// ---------------------------------------------------------------------------
// Typed Extractor: Events (events/*.txt)
// ---------------------------------------------------------------------------

const PORTRAIT_SLOTS = new Set<EventPortraitSlot>([
  'left_portrait',
  'right_portrait',
  'lower_left_portrait',
  'lower_center_portrait',
  'lower_right_portrait',
  'center_portrait',
]);

function parsePortrait(
  slot: EventPortraitSlot,
  value: ClausewitzValue,
  source: string
): EventPortrait {
  if (value.kind === 'scalar') {
    return { slot, character: value.value };
  }

  const portrait: EventPortrait = { slot, character: '' };
  const extraParts: string[] = [];

  for (const field of value.statements) {
    if (field.kind !== 'assignment') {
      extraParts.push(sliceStatementRaw(source, field));
      continue;
    }

    if (field.value.kind === 'scalar') {
      switch (field.key) {
        case 'character':
          portrait.character = field.value.value;
          continue;
        case 'animation':
          portrait.animation = field.value.value;
          continue;
        default:
          extraParts.push(sliceStatementRaw(source, field));
          continue;
      }
    } else {
      switch (field.key) {
        case 'triggered_animation':
          portrait.triggeredAnimation = appendExtra(
            portrait.triggeredAnimation,
            sliceStatementRaw(source, field)
          );
          continue;
        case 'outfit_tags': {
          const tags: string[] = [];
          for (const item of field.value.statements) {
            if (item.kind === 'item' && item.value.kind === 'scalar') {
              tags.push(item.value.value);
            }
          }
          portrait.outfitTags = tags;
          continue;
        }
        default:
          extraParts.push(sliceStatementRaw(source, field));
          continue;
      }
    }
  }

  if (extraParts.length > 0) portrait.rawExtra = extraParts.join('\n');
  return portrait;
}

function parseEventOption(block: ClausewitzBlock, source: string): EventOption {
  const option: EventOption = { name: '' };
  const effectParts: string[] = [];

  for (const field of block.statements) {
    if (field.kind !== 'assignment') {
      effectParts.push(sliceStatementRaw(source, field));
      continue;
    }

    const { key, value } = field;

    if (value.kind === 'block') {
      switch (key) {
        case 'trigger':
          option.trigger = extractInnerContent(source, value);
          continue;
        case 'show_as_unavailable':
          option.showAsUnavailable = extractInnerContent(source, value);
          continue;
        case 'ai_chance':
          option.aiChance = extractInnerContent(source, value);
          continue;
        default:
          // All other blocks inside option are CK3 effect statements
          effectParts.push(sliceStatementRaw(source, field));
          continue;
      }
    }

    const rawVal = value.value;
    const boolVal = parseBool(rawVal);

    switch (key) {
      case 'name':
        option.name = rawVal;
        continue;
      case 'flavor':
        option.flavor = rawVal;
        continue;
      case 'exclusive':
        if (boolVal !== undefined) option.exclusive = boolVal;
        else effectParts.push(sliceStatementRaw(source, field));
        continue;
      case 'fallback':
        if (boolVal !== undefined) option.fallback = boolVal;
        else effectParts.push(sliceStatementRaw(source, field));
        continue;
      case 'skill':
        option.skill = rawVal;
        continue;
      case 'trait':
        option.trait = rawVal;
        continue;
      case 'highlight_portrait':
        option.highlightPortrait = rawVal;
        continue;
      default:
        // All other statements inside option are CK3 effect statements
        effectParts.push(sliceStatementRaw(source, field));
        continue;
    }
  }

  if (effectParts.length > 0) {
    option.effect = effectParts.join('\n');
  }
  return option;
}

export function parseEventsFile(content: string): {
  namespace: string;
  events: EventData[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header = extractHeaderVariables(ast);
  let namespace = '';
  const events: EventData[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment') continue;

    if (stmt.key === 'namespace' && stmt.value.kind === 'scalar') {
      if (!namespace) namespace = stmt.value.value;
      continue;
    }

    if (stmt.key.startsWith('@') || stmt.value.kind !== 'block') continue;

    const eventNs = stmt.key.includes('.') ? stmt.key.split('.')[0] : namespace || undefined;
    const event: EventData = {
      id: stmt.key,
      namespace: eventNs,
      portraits: [],
      options: [],
    };
    const extraParts: string[] = [];

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(sliceStatementRaw(ast.source, field));
        continue;
      }

      const { key, value } = field;

      if (PORTRAIT_SLOTS.has(key as EventPortraitSlot)) {
        event.portraits.push(parsePortrait(key as EventPortraitSlot, value, ast.source));
        continue;
      }

      if (value.kind === 'block') {
        switch (key) {
          case 'option':
            event.options.push(parseEventOption(value, ast.source));
            continue;
          case 'trigger':
            event.trigger = extractInnerContent(ast.source, value);
            continue;
          case 'weight_multiplier':
            event.weightMultiplier = extractInnerContent(ast.source, value);
            continue;
          case 'immediate':
            event.immediate = extractInnerContent(ast.source, value);
            continue;
          case 'after':
            event.after = extractInnerContent(ast.source, value);
            continue;
          case 'cooldown':
            event.cooldown = parseDurationBlock(value, ast.source);
            continue;
          default:
            extraParts.push(sliceStatementRaw(ast.source, field));
            continue;
        }
      }

      const rawVal = value.value;
      const boolVal = parseBool(rawVal);

      switch (key) {
        case 'type':
          event.type = rawVal;
          continue;
        case 'title':
          event.title = rawVal;
          continue;
        case 'desc':
          event.desc = rawVal;
          continue;
        case 'theme':
          event.theme = rawVal;
          continue;
        case 'override_background':
          event.overrideBackground = rawVal;
          continue;
        case 'override_icon':
          event.overrideIcon = rawVal;
          continue;
        case 'hidden':
          if (boolVal !== undefined) event.hidden = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'orphan':
          if (boolVal !== undefined) event.orphan = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'cooldown':
          event.cooldown = rawVal;
          continue;
        default:
          extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
      }
    }

    if (extraParts.length > 0) event.rawExtra = extraParts.join('\n');
    events.push(event);
  }

  return { namespace, events, header, issues: errors };
}

// ---------------------------------------------------------------------------
// Typed Extractor: Modifiers (common/modifiers/*.txt)
// ---------------------------------------------------------------------------

export function parseModifiersFile(content: string): {
  entries: ModifierData[];
  header: Record<string, string>;
  issues: ValidationIssue[];
} {
  const { ast, errors } = parseClausewitz(content);
  const header = extractHeaderVariables(ast);
  const entries: ModifierData[] = [];

  for (const stmt of ast.statements) {
    if (stmt.kind !== 'assignment' || stmt.key.startsWith('@') || stmt.value.kind !== 'block') {
      continue;
    }

    const stats: StatMap = {};
    const modifier: ModifierData = {
      id: stmt.key,
      stats,
    };
    const extraParts: string[] = [];

    for (const field of stmt.value.statements) {
      if (field.kind !== 'assignment') {
        extraParts.push(sliceStatementRaw(ast.source, field));
        continue;
      }

      const { key, value } = field;

      if (value.kind === 'block') {
        extraParts.push(sliceStatementRaw(ast.source, field));
        continue;
      }

      const rawVal = value.value;
      const boolVal = parseBool(rawVal);

      switch (key) {
        case 'name':
          modifier.name = rawVal;
          continue;
        case 'desc':
          modifier.desc = rawVal;
          continue;
        case 'icon':
          modifier.icon = rawVal;
          continue;
        case 'stacking':
          if (boolVal !== undefined) modifier.stacking = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'hide_effects':
          if (boolVal !== undefined) modifier.hideEffects = boolVal;
          else extraParts.push(sliceStatementRaw(ast.source, field));
          continue;
        case 'scale':
          modifier.scale = rawVal;
          continue;
        default:
          if (Object.prototype.hasOwnProperty.call(stats, key)) {
            extraParts.push(sliceStatementRaw(ast.source, field));
          } else {
            stats[key] = parseTypedStatValue(rawVal, ast.variables);
          }
          continue;
      }
    }

    if (extraParts.length > 0) modifier.rawExtra = extraParts.join('\n');
    entries.push(modifier);
  }

  return { entries, header, issues: errors };
}
