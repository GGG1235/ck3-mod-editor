import type {
  DecisionCost,
  DecisionData,
  DurationValue,
  EventData,
  EventOption,
  EventPortrait,
  ModDescriptor,
  ModifierData,
  TraitData,
} from '../../shared/types';
import type {
  ClausewitzDocument,
  ClausewitzStatement,
  ClausewitzValue,
} from './parser';

// ---------------------------------------------------------------------------
// Formatting Helpers
// ---------------------------------------------------------------------------

function quoteString(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
  return `"${escaped}"`;
}

function formatBool(value: boolean): string {
  return value ? 'yes' : 'no';
}

function formatStatValue(value: number | string | boolean): string {
  if (typeof value === 'boolean') return formatBool(value);
  if (typeof value === 'number') return String(value);
  // Quote strings containing whitespace or special characters
  if (/[\s{}#=<>!?"']/.test(value)) return quoteString(value);
  return value;
}

function indentLines(raw: string, tabs: number): string[] {
  const prefix = '\t'.repeat(tabs);
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => (line.trim() === '' ? '' : `${prefix}${line}`));
}

function pushRawBlock(lines: string[], key: string, raw: string, tabs: number): void {
  const prefix = '\t'.repeat(tabs);
  const trimmed = raw.trim();
  if (!trimmed) return;
  lines.push(`${prefix}${key} = {`);
  lines.push(...indentLines(trimmed, tabs + 1));
  lines.push(`${prefix}}`);
}

function pushHeaderVariables(lines: string[], header?: Record<string, string>): void {
  if (!header) return;
  const entries = Object.entries(header).filter(([k]) => k.startsWith('@'));
  for (const [key, value] of entries) {
    lines.push(`${key} = ${value}`);
  }
  if (entries.length > 0) {
    lines.push('');
  }
}

function formatDurationBlock(lines: string[], duration: DurationValue, tabs: number): void {
  const prefix = '\t'.repeat(tabs);
  const inner: string[] = [];
  if (duration.years !== undefined) inner.push(`${prefix}\tyears = ${duration.years}`);
  if (duration.months !== undefined) inner.push(`${prefix}\tmonths = ${duration.months}`);
  if (duration.days !== undefined) inner.push(`${prefix}\tdays = ${duration.days}`);
  if (duration.raw?.trim()) inner.push(...indentLines(duration.raw.trim(), tabs + 1));
  if (inner.length === 0) return;

  lines.push(`${prefix}cooldown = {`);
  lines.push(...inner);
  lines.push(`${prefix}}`);
}

function formatCostBlock(lines: string[], cost: DecisionCost, tabs: number): void {
  const prefix = '\t'.repeat(tabs);
  const inner: string[] = [];
  if (cost.gold !== undefined) inner.push(`${prefix}\tgold = ${cost.gold}`);
  if (cost.prestige !== undefined) inner.push(`${prefix}\tprestige = ${cost.prestige}`);
  if (cost.piety !== undefined) inner.push(`${prefix}\tpiety = ${cost.piety}`);
  if (cost.renown !== undefined) inner.push(`${prefix}\trenown = ${cost.renown}`);
  if (cost.influence !== undefined) inner.push(`${prefix}\tinfluence = ${cost.influence}`);
  if (cost.herd !== undefined) inner.push(`${prefix}\therd = ${cost.herd}`);
  if (cost.raw?.trim()) inner.push(...indentLines(cost.raw.trim(), tabs + 1));
  if (inner.length === 0) return;

  lines.push(`${prefix}cost = {`);
  lines.push(...inner);
  lines.push(`${prefix}}`);
}

// ---------------------------------------------------------------------------
// AST Serializer
// ---------------------------------------------------------------------------

function serializeValue(val: ClausewitzValue, tabs: number): string {
  if (val.kind === 'scalar') {
    return val.quoted ? quoteString(val.value) : val.value;
  }

  const tagPrefix = val.tag ? `${val.tag} ` : '';
  if (val.statements.length === 0) {
    return `${tagPrefix}{ }`;
  }

  const lines: string[] = [];
  lines.push(`${tagPrefix}{`);
  for (const stmt of val.statements) {
    lines.push(serializeStatement(stmt, tabs + 1));
  }
  lines.push(`${'\t'.repeat(tabs)}}`);
  return lines.join('\n');
}

function serializeStatement(stmt: ClausewitzStatement, tabs: number): string {
  const prefix = '\t'.repeat(tabs);
  if (stmt.kind === 'item') {
    return `${prefix}${serializeValue(stmt.value, tabs)}`;
  }
  const key = stmt.keyQuoted ? quoteString(stmt.key) : stmt.key;
  return `${prefix}${key} ${stmt.operator} ${serializeValue(stmt.value, tabs)}`;
}

export function serializeAst(doc: ClausewitzDocument): string {
  const lines = doc.statements.map((stmt) => serializeStatement(stmt, 0));
  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

// ---------------------------------------------------------------------------
// Typed Serializer: ModDescriptor (.mod / descriptor.mod)
// ---------------------------------------------------------------------------

export function serializeModDescriptor(
  descriptor: ModDescriptor,
  options?: { includePath?: boolean; externalPathId?: string }
): string {
  const lines: string[] = [];

  lines.push(`version=${quoteString(descriptor.version || '1.0.0')}`);

  if (descriptor.tags && descriptor.tags.length > 0) {
    lines.push('tags={');
    for (const tag of descriptor.tags) {
      lines.push(`\t${quoteString(tag)}`);
    }
    lines.push('}');
  }

  lines.push(`name=${quoteString(descriptor.name)}`);
  lines.push(`supported_version=${quoteString(descriptor.supportedVersion || '1.21.*')}`);

  if (descriptor.picture) {
    lines.push(`picture=${quoteString(descriptor.picture.replace(/\\/g, '/'))}`);
  }

  if (descriptor.remoteFileId) {
    lines.push(`remote_file_id=${quoteString(descriptor.remoteFileId)}`);
  }

  if (descriptor.replacePaths && descriptor.replacePaths.length > 0) {
    for (const rp of descriptor.replacePaths) {
      lines.push(`replace_path=${quoteString(rp.replace(/\\/g, '/'))}`);
    }
  }

  if (descriptor.dependencies && descriptor.dependencies.length > 0) {
    lines.push('dependencies={');
    for (const dep of descriptor.dependencies) {
      lines.push(`\t${quoteString(dep)}`);
    }
    lines.push('}');
  }

  if (descriptor.rawExtra?.trim()) {
    lines.push(...indentLines(descriptor.rawExtra.trim(), 0));
  }

  const includePath = options?.includePath ?? (options?.externalPathId !== undefined || !!descriptor.path);
  if (includePath) {
    let rawPath = options?.externalPathId
      ? `mod/${options.externalPathId}`
      : descriptor.path ?? '';
    rawPath = rawPath.replace(/\\/g, '/');
    if (rawPath) {
      lines.push(`path=${quoteString(rawPath)}`);
    }
  }

  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Typed Serializer: Traits (common/traits/*.txt)
// ---------------------------------------------------------------------------

export function serializeTraitsFile(
  traits: TraitData[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];
  pushHeaderVariables(lines, header);

  for (let i = 0; i < traits.length; i++) {
    const t = traits[i];
    if (i > 0) lines.push('');
    lines.push(`${t.id} = {`);

    if (t.index !== undefined) lines.push(`\tindex = ${t.index}`);
    if (t.name) lines.push(`\tname = ${t.name}`);
    if (t.desc) lines.push(`\tdesc = ${t.desc}`);
    if (t.category) lines.push(`\tcategory = ${t.category}`);
    if (t.icon) lines.push(`\ticon = ${t.icon}`);
    if (t.group) lines.push(`\tgroup = ${t.group}`);
    if (t.level !== undefined) lines.push(`\tlevel = ${t.level}`);
    if (t.minimumAge !== undefined) lines.push(`\tminimum_age = ${t.minimumAge}`);
    if (t.maximumAge !== undefined) lines.push(`\tmaximum_age = ${t.maximumAge}`);
    if (t.birth !== undefined) lines.push(`\tbirth = ${t.birth}`);
    if (t.randomCreation !== undefined) lines.push(`\trandom_creation = ${t.randomCreation}`);
    if (t.genetic !== undefined) lines.push(`\tgenetic = ${formatBool(t.genetic)}`);
    if (t.physical !== undefined) lines.push(`\tphysical = ${formatBool(t.physical)}`);
    if (t.good !== undefined) lines.push(`\tgood = ${formatBool(t.good)}`);
    if (t.immortal !== undefined) lines.push(`\timmortal = ${formatBool(t.immortal)}`);
    if (t.incapacitating !== undefined) lines.push(`\tincapacitating = ${formatBool(t.incapacitating)}`);
    if (t.shownInRulerDesigner !== undefined) {
      lines.push(`\tshown_in_ruler_designer = ${formatBool(t.shownInRulerDesigner)}`);
    }
    if (t.shownInEncyclopedia !== undefined) {
      lines.push(`\tshown_in_encyclopedia = ${formatBool(t.shownInEncyclopedia)}`);
    }
    if (t.rulerDesignerCost !== undefined) {
      lines.push(`\truler_designer_cost = ${t.rulerDesignerCost}`);
    }
    if (t.inheritanceChance !== undefined) {
      lines.push(`\tinheritance_chance = ${t.inheritanceChance}`);
    }
    if (t.bothParentHasTraitInheritanceChance !== undefined) {
      lines.push(
        `\tboth_parent_has_trait_inheritance_chance = ${t.bothParentHasTraitInheritanceChance}`
      );
    }

    if (t.opposites && t.opposites.length > 0) {
      lines.push('\topposites = {');
      for (const opp of t.opposites) {
        lines.push(`\t\t${opp}`);
      }
      lines.push('\t}');
    }

    if (t.compatibility && Object.keys(t.compatibility).length > 0) {
      lines.push('\tcompatibility = {');
      for (const [k, v] of Object.entries(t.compatibility)) {
        lines.push(`\t\t${k} = ${v}`);
      }
      lines.push('\t}');
    }

    if (t.stats) {
      for (const [k, v] of Object.entries(t.stats)) {
        if (v === undefined || v === '') continue;
        lines.push(`\t${k} = ${formatStatValue(v)}`);
      }
    }

    if (t.aiValues) {
      for (const [k, v] of Object.entries(t.aiValues)) {
        if (v === undefined) continue;
        lines.push(`\t${k} = ${v}`);
      }
    }

    if (t.flags && t.flags.length > 0) {
      for (const flag of t.flags) {
        lines.push(`\tflag = ${flag}`);
      }
    }

    if (t.triggeredDesc?.trim()) {
      lines.push(...indentLines(t.triggeredDesc.trim(), 1));
    }

    if (t.rawExtra?.trim()) {
      lines.push(...indentLines(t.rawExtra.trim(), 1));
    }

    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

// ---------------------------------------------------------------------------
// Typed Serializer: Decisions (common/decisions/*.txt)
// ---------------------------------------------------------------------------

export function serializeDecisionsFile(
  decisions: DecisionData[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];
  pushHeaderVariables(lines, header);

  for (let i = 0; i < decisions.length; i++) {
    const d = decisions[i];
    if (i > 0) lines.push('');
    lines.push(`${d.id} = {`);

    const rawHasConditionalPicture =
      d.rawExtra !== undefined && /(^|\n)\s*picture\s*=\s*\{/.test(d.rawExtra);
    if (d.picture && !rawHasConditionalPicture) {
      const pic = d.picture.replace(/\\/g, '/');
      lines.push(`\tpicture = {`);
      lines.push(`\t\treference = ${quoteString(pic)}`);
      lines.push(`\t}`);
    }

    if (d.title) lines.push(`\ttitle = ${d.title}`);
    if (d.desc) lines.push(`\tdesc = ${d.desc}`);
    if (d.selectionTooltip) lines.push(`\tselection_tooltip = ${d.selectionTooltip}`);
    if (d.confirmText) lines.push(`\tconfirm_text = ${d.confirmText}`);
    if (d.decisionGroupType) lines.push(`\tdecision_group_type = ${d.decisionGroupType}`);
    if (d.sortOrder !== undefined) lines.push(`\tsort_order = ${d.sortOrder}`);
    if (d.major !== undefined) lines.push(`\tmajor = ${formatBool(d.major)}`);
    if (d.aiCheckInterval !== undefined) lines.push(`\tai_check_interval = ${d.aiCheckInterval}`);

    if (d.cooldown) {
      formatDurationBlock(lines, d.cooldown, 1);
    }

    if (d.isShown !== undefined && d.isShown.trim()) {
      pushRawBlock(lines, 'is_shown', d.isShown, 1);
    }
    if (d.isValid !== undefined && d.isValid.trim()) {
      pushRawBlock(lines, 'is_valid', d.isValid, 1);
    }
    if (d.isValidShowingFailuresOnly !== undefined && d.isValidShowingFailuresOnly.trim()) {
      pushRawBlock(lines, 'is_valid_showing_failures_only', d.isValidShowingFailuresOnly, 1);
    }
    if (d.cost) {
      formatCostBlock(lines, d.cost, 1);
    }
    if (d.effect !== undefined && d.effect.trim()) {
      pushRawBlock(lines, 'effect', d.effect, 1);
    }
    if (d.aiPotential !== undefined && d.aiPotential.trim()) {
      pushRawBlock(lines, 'ai_potential', d.aiPotential, 1);
    }
    if (d.aiWillDo !== undefined && d.aiWillDo.trim()) {
      pushRawBlock(lines, 'ai_will_do', d.aiWillDo, 1);
    }
    if (d.widget !== undefined && d.widget.trim()) {
      pushRawBlock(lines, 'widget', d.widget, 1);
    }
    if (d.rawExtra?.trim()) {
      lines.push(...indentLines(d.rawExtra.trim(), 1));
    }

    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

// ---------------------------------------------------------------------------
// Typed Serializer: Events (events/*.txt)
// ---------------------------------------------------------------------------

function serializePortrait(lines: string[], portrait: EventPortrait): void {
  const hasBlockFields =
    portrait.animation ||
    portrait.triggeredAnimation?.trim() ||
    (portrait.outfitTags && portrait.outfitTags.length > 0) ||
    portrait.rawExtra?.trim();

  if (!hasBlockFields) {
    lines.push(`\t${portrait.slot} = ${portrait.character || 'root'}`);
    return;
  }

  lines.push(`\t${portrait.slot} = {`);
  if (portrait.character) {
    lines.push(`\t\tcharacter = ${portrait.character}`);
  }
  if (portrait.animation) {
    lines.push(`\t\tanimation = ${portrait.animation}`);
  }
  if (portrait.outfitTags && portrait.outfitTags.length > 0) {
    lines.push(`\t\toutfit_tags = { ${portrait.outfitTags.join(' ')} }`);
  }
  if (portrait.triggeredAnimation?.trim()) {
    lines.push(...indentLines(portrait.triggeredAnimation.trim(), 2));
  }
  if (portrait.rawExtra?.trim()) {
    lines.push(...indentLines(portrait.rawExtra.trim(), 2));
  }
  lines.push('\t}');
}

function serializeOption(lines: string[], option: EventOption): void {
  lines.push('\toption = {');
  if (option.name) lines.push(`\t\tname = ${option.name}`);
  if (option.flavor) lines.push(`\t\tflavor = ${option.flavor}`);
  if (option.exclusive !== undefined) lines.push(`\t\texclusive = ${formatBool(option.exclusive)}`);
  if (option.fallback !== undefined) lines.push(`\t\tfallback = ${formatBool(option.fallback)}`);
  if (option.skill) lines.push(`\t\tskill = ${option.skill}`);
  if (option.trait) lines.push(`\t\ttrait = ${option.trait}`);
  if (option.highlightPortrait) lines.push(`\t\thighlight_portrait = ${option.highlightPortrait}`);
  if (option.trigger !== undefined && option.trigger.trim()) {
    pushRawBlock(lines, 'trigger', option.trigger, 2);
  }
  if (option.showAsUnavailable !== undefined && option.showAsUnavailable.trim()) {
    pushRawBlock(lines, 'show_as_unavailable', option.showAsUnavailable, 2);
  }
  if (option.effect !== undefined && option.effect.trim()) {
    lines.push(...indentLines(option.effect.trim(), 2));
  }
  if (option.aiChance !== undefined && option.aiChance.trim()) {
    pushRawBlock(lines, 'ai_chance', option.aiChance, 2);
  }
  if (option.rawExtra?.trim()) {
    lines.push(...indentLines(option.rawExtra.trim(), 2));
  }
  lines.push('\t}');
}

export function serializeEventsFile(
  namespace: string,
  events: EventData[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];
  pushHeaderVariables(lines, header);

  const effectiveNs =
    namespace?.trim() ||
    events.find((e) => e.namespace)?.namespace ||
    events.find((e) => e.id.includes('.'))?.id.split('.')[0] ||
    '';

  if (effectiveNs) {
    lines.push(`namespace = ${effectiveNs}`);
    if (events.length > 0) lines.push('');
  }

  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (i > 0) lines.push('');
    lines.push(`${e.id} = {`);

    if (e.type) lines.push(`\ttype = ${e.type}`);
    if (e.title) lines.push(`\ttitle = ${e.title}`);
    if (e.desc) lines.push(`\tdesc = ${e.desc}`);
    if (e.theme) lines.push(`\ttheme = ${e.theme}`);
    if (e.overrideBackground) lines.push(`\toverride_background = ${e.overrideBackground}`);
    if (e.overrideIcon) lines.push(`\toverride_icon = ${e.overrideIcon}`);
    if (e.hidden !== undefined) lines.push(`\thidden = ${formatBool(e.hidden)}`);
    if (e.orphan !== undefined) lines.push(`\torphan = ${formatBool(e.orphan)}`);

    if (e.cooldown) {
      if (typeof e.cooldown === 'string') {
        lines.push(`\tcooldown = ${e.cooldown}`);
      } else {
        formatDurationBlock(lines, e.cooldown, 1);
      }
    }

    for (const portrait of e.portraits ?? []) {
      serializePortrait(lines, portrait);
    }

    if (e.trigger !== undefined && e.trigger.trim()) {
      pushRawBlock(lines, 'trigger', e.trigger, 1);
    }
    if (e.weightMultiplier !== undefined && e.weightMultiplier.trim()) {
      pushRawBlock(lines, 'weight_multiplier', e.weightMultiplier, 1);
    }
    if (e.immediate !== undefined && e.immediate.trim()) {
      pushRawBlock(lines, 'immediate', e.immediate, 1);
    }
    if (e.after !== undefined && e.after.trim()) {
      pushRawBlock(lines, 'after', e.after, 1);
    }

    for (const option of e.options ?? []) {
      serializeOption(lines, option);
    }

    if (e.rawExtra?.trim()) {
      lines.push(...indentLines(e.rawExtra.trim(), 1));
    }

    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}

// ---------------------------------------------------------------------------
// Typed Serializer: Modifiers (common/modifiers/*.txt)
// ---------------------------------------------------------------------------

export function serializeModifiersFile(
  modifiers: ModifierData[],
  header?: Record<string, string>
): string {
  const lines: string[] = [];
  pushHeaderVariables(lines, header);

  for (let i = 0; i < modifiers.length; i++) {
    const m = modifiers[i];
    if (i > 0) lines.push('');
    lines.push(`${m.id} = {`);

    if (m.name) lines.push(`\tname = ${m.name}`);
    if (m.desc) lines.push(`\tdesc = ${m.desc}`);
    if (m.icon) lines.push(`\ticon = ${m.icon}`);
    if (m.stacking !== undefined) lines.push(`\tstacking = ${formatBool(m.stacking)}`);
    if (m.hideEffects !== undefined) lines.push(`\thide_effects = ${formatBool(m.hideEffects)}`);
    if (m.scale) lines.push(`\tscale = ${m.scale}`);

    if (m.stats) {
      for (const [k, v] of Object.entries(m.stats)) {
        if (v === undefined || v === '') continue;
        lines.push(`\t${k} = ${formatStatValue(v)}`);
      }
    }

    if (m.rawExtra?.trim()) {
      lines.push(...indentLines(m.rawExtra.trim(), 1));
    }

    lines.push('}');
  }

  return lines.join('\n') + (lines.length > 0 ? '\n' : '');
}
