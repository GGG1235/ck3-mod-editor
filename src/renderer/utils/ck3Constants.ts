import type {
  Ck3StatKey,
  DecisionData,
  EventData,
  EventPortraitSlot,
  ModifierData,
  TraitData,
} from '@shared/types';

// ---------------------------------------------------------------------------
// CK3 Official Mod Tags
// ---------------------------------------------------------------------------
export const CK3_MOD_TAGS: Array<{ value: string; label: string }> = [
  { value: 'Gameplay', label: '游戏玩法 (Gameplay)' },
  { value: 'Character Focuses', label: '角色重心 (Character Focuses)' },
  { value: 'Character Interactions', label: '角色互动 (Character Interactions)' },
  { value: 'Decisions', label: '决议 (Decisions)' },
  { value: 'Events', label: '事件 (Events)' },
  { value: 'Graphics', label: '画面图形 (Graphics)' },
  { value: 'Portraits', label: '肖像 (Portraits)' },
  { value: 'Historical', label: '历史 (Historical)' },
  { value: 'Map', label: '地图 (Map)' },
  { value: 'Culture', label: '文化 (Culture)' },
  { value: 'Religion', label: '宗教 (Religion)' },
  { value: 'Balance', label: '平衡性 (Balance)' },
  { value: 'Translation', label: '汉化/翻译 (Translation)' },
  { value: 'Utilities', label: '实用工具 (Utilities)' },
  { value: 'Total Conversion', label: '全面改造 (Total Conversion)' },
  { value: 'Sound', label: '音效音乐 (Sound)' },
  { value: 'Fixes', label: 'Bug 修复 (Fixes)' },
];

// ---------------------------------------------------------------------------
// Trait Categories & Stat Metadata
// ---------------------------------------------------------------------------
export const TRAIT_CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'personality', label: '性格 (personality)' },
  { value: 'education', label: '教育 (education)' },
  { value: 'congenital', label: '先天/遗传 (congenital)' },
  { value: 'physical', label: '身体 (physical)' },
  { value: 'lifestyle', label: '生活方式 (lifestyle)' },
  { value: 'commander', label: '指挥官 (commander)' },
  { value: 'fame', label: '名望 (fame)' },
  { value: 'health', label: '健康 (health)' },
  { value: 'winter_commander', label: '冬季指挥 (winter_commander)' },
  { value: 'court_type', label: '宫廷类型 (court_type)' },
  { value: 'other', label: '其他 (other)' },
];

export interface StatMeta {
  key: Ck3StatKey | string;
  label: string;
  group: 'core' | 'life' | 'resource' | 'opinion' | 'realm' | 'military' | 'scheme';
  step?: number;
  placeholder?: string;
}

export const CORE_SIX_STATS: StatMeta[] = [
  { key: 'diplomacy', label: '外交', group: 'core', step: 1 },
  { key: 'martial', label: '军事', group: 'core', step: 1 },
  { key: 'stewardship', label: '管理', group: 'core', step: 1 },
  { key: 'intrigue', label: '谋略', group: 'core', step: 1 },
  { key: 'learning', label: '学识', group: 'core', step: 1 },
  { key: 'prowess', label: '勇武', group: 'core', step: 1 },
];

export const TRAIT_EXTRA_STATS: StatMeta[] = [
  { key: 'health', label: '健康值', group: 'life', step: 0.1 },
  { key: 'fertility', label: '生育力 (小数)', group: 'life', step: 0.05 },
  { key: 'stress_gain_mult', label: '压力获取倍率', group: 'life', step: 0.05 },
  { key: 'stress_loss_mult', label: '压力减少倍率', group: 'life', step: 0.05 },
  { key: 'dread_baseline_add', label: '基础恐怖值', group: 'resource', step: 5 },
  { key: 'dread_gain_mult', label: '恐怖获取倍率', group: 'resource', step: 0.05 },
  { key: 'monthly_prestige', label: '月威望', group: 'resource', step: 0.1 },
  { key: 'monthly_prestige_gain_mult', label: '月威望倍率', group: 'resource', step: 0.05 },
  { key: 'monthly_piety', label: '月虔诚', group: 'resource', step: 0.1 },
  { key: 'monthly_piety_gain_mult', label: '月虔诚倍率', group: 'resource', step: 0.05 },
  { key: 'monthly_income', label: '月收入', group: 'resource', step: 0.1 },
  { key: 'monthly_income_mult', label: '月收入倍率', group: 'resource', step: 0.05 },
  { key: 'general_opinion', label: '通用好感', group: 'opinion', step: 5 },
  { key: 'same_trait_opinion', label: '同特质好感', group: 'opinion', step: 5 },
  { key: 'opposite_opinion', label: '相反特质好感', group: 'opinion', step: 5 },
  { key: 'vassal_opinion', label: '封臣好感', group: 'opinion', step: 5 },
  { key: 'liege_opinion', label: '领主好感', group: 'opinion', step: 5 },
  { key: 'attraction_opinion', label: '魅力好感', group: 'opinion', step: 5 },
];

export const COMMON_MODIFIER_STATS: StatMeta[] = [
  ...CORE_SIX_STATS,
  ...TRAIT_EXTRA_STATS,
  { key: 'monthly_dynasty_prestige', label: '月宗族威望', group: 'resource', step: 0.1 },
  { key: 'monthly_lifestyle_xp_gain_mult', label: '生活方式经验倍率', group: 'life', step: 0.05 },
  { key: 'direct_vassal_opinion', label: '直属封臣好感', group: 'opinion', step: 5 },
  { key: 'domain_limit', label: '直辖上限', group: 'realm', step: 1 },
  { key: 'knight_limit', label: '骑士上限', group: 'military', step: 1 },
  { key: 'knight_effectiveness_mult', label: '骑士效率倍率', group: 'military', step: 0.1 },
  { key: 'levy_size', label: '征召兵规模倍率', group: 'military', step: 0.05 },
  { key: 'levy_reinforcement_rate', label: '征召兵补充速率', group: 'military', step: 0.05 },
  { key: 'army_maintenance_mult', label: '军队维持费倍率', group: 'military', step: 0.05 },
  { key: 'advantage', label: '战场优势', group: 'military', step: 1 },
  { key: 'dread_decay_mult', label: '恐怖衰减倍率', group: 'resource', step: 0.05 },
  { key: 'tyranny_gain_mult', label: '暴政获取倍率', group: 'realm', step: 0.05 },
  { key: 'short_reign_duration_mult', label: '短统治惩罚时长', group: 'realm', step: 0.1 },
  { key: 'development_growth_factor', label: '发展度增长系数', group: 'realm', step: 0.05 },
  { key: 'build_gold_cost', label: '建造金币花费倍率', group: 'realm', step: 0.05 },
  { key: 'owned_scheme_secrecy_add', label: '自身计谋保密性', group: 'scheme', step: 5 },
  { key: 'enemy_hostile_scheme_success_chance_add', label: '敌对计谋成功率', group: 'scheme', step: 5 },
  { key: 'years_of_fertility', label: '生育年限加成', group: 'life', step: 1 },
  { key: 'life_expectancy', label: '预期寿命加成', group: 'life', step: 1 },
  { key: 'negate_health_penalty_add', label: '抵消健康惩罚', group: 'life', step: 0.1 },
];

export const STAT_LABEL_MAP: Record<string, string> = Object.fromEntries(
  COMMON_MODIFIER_STATS.map((s) => [s.key, s.label])
);

// ---------------------------------------------------------------------------
// Events Constants
// ---------------------------------------------------------------------------
export const EVENT_TYPES = [
  { value: 'character_event', label: '角色事件 (character_event)' },
  { value: 'letter_event', label: '书信事件 (letter_event)' },
  { value: 'activity_event', label: '活动事件 (activity_event)' },
  { value: 'feast_event', label: '宴会事件 (feast_event)' },
  { value: 'court_event', label: '宫廷事件 (court_event)' },
  { value: 'story_cycle_event', label: '故事循环 (story_cycle_event)' },
  { value: 'duel_event', label: '决斗事件 (duel_event)' },
  { value: 'empty', label: '空/隐藏 (empty)' },
];

export const EVENT_THEMES = [
  'crown',
  'realm',
  'diplomacy',
  'martial',
  'stewardship',
  'intrigue',
  'learning',
  'faith',
  'battle',
  'feast',
  'hunt_activity',
  'romance',
  'seduction',
  'family',
  'friendly',
  'healthcare',
  'death',
  'skull',
  'prison',
  'dungeon',
  'war',
  'travel',
  'court',
  'money',
  'coronation',
];

export const PORTRAIT_SLOTS: Array<{ value: EventPortraitSlot; label: string }> = [
  { value: 'left_portrait', label: '左肖像 (left_portrait)' },
  { value: 'right_portrait', label: '右肖像 (right_portrait)' },
  { value: 'center_portrait', label: '居中肖像 (center_portrait)' },
  { value: 'lower_left_portrait', label: '左下肖像 (lower_left_portrait)' },
  { value: 'lower_center_portrait', label: '中下肖像 (lower_center_portrait)' },
  { value: 'lower_right_portrait', label: '右下肖像 (lower_right_portrait)' },
];

export const PORTRAIT_ANIMATIONS = [
  'idle',
  'personality_honorable',
  'personality_dishonorable',
  'personality_bold',
  'personality_coward',
  'personality_compassionate',
  'personality_callous',
  'personality_rational',
  'personality_irrational',
  'personality_zealous',
  'personality_cynical',
  'happiness',
  'ecstasy',
  'sadness',
  'grief',
  'anger',
  'rage',
  'fear',
  'paranoia',
  'disapproval',
  'scheme',
  'thinking',
  'admiration',
  'flirtation',
  'reading',
  'war_over_win',
  'war_defender',
  'marshal',
  'steward',
  'chancellor',
  'spymaster',
  'sick',
  'severelywounded',
  'prayer',
];

// ---------------------------------------------------------------------------
// Clausewitz Script Snippets
// ---------------------------------------------------------------------------
export interface ScriptSnippet {
  label: string;
  code: string;
}

export const DECISION_CONDITION_SNIPPETS: ScriptSnippet[] = [
  { label: '必须是成年人', code: 'is_adult = yes' },
  { label: '必须是统治者', code: 'is_ruler = yes' },
  { label: '必须拥有领地', code: 'is_landed = yes' },
  { label: '非囚禁状态', code: 'is_imprisoned = no' },
  { label: '不在战争中', code: 'is_at_war = no' },
  { label: '金币 >= 100', code: 'gold >= 100' },
  { label: '威望 >= 250', code: 'prestige >= 250' },
  { label: '虔诚 >= 250', code: 'piety >= 250' },
  { label: '拥有特质', code: 'has_trait = brave' },
  { label: '无某修正', code: 'NOT = { has_character_modifier = my_modifier }' },
];

export const EFFECT_SNIPPETS: ScriptSnippet[] = [
  { label: '增加金币', code: 'add_gold = 100' },
  { label: '增加威望', code: 'add_prestige = 200' },
  { label: '增加虔诚', code: 'add_piety = 150' },
  { label: '添加压力', code: 'add_stress = 20' },
  { label: '添加特质', code: 'add_trait = brave' },
  { label: '移除特质', code: 'remove_trait = craven' },
  {
    label: '添加修正(5年)',
    code: 'add_character_modifier = {\n\tmodifier = my_modifier\n\tyears = 5\n}',
  },
  {
    label: '触发事件',
    code: 'trigger_event = {\n\tid = my_mod.0001\n\tdays = 3\n}',
  },
  { label: '触发立即事件', code: 'trigger_event = my_mod.0001' },
  {
    label: '随机结果',
    code: 'random_list = {\n\t50 = {\n\t\tadd_prestige = 100\n\t}\n\t50 = {\n\t\tadd_stress = 15\n\t}\n}',
  },
];

export const AI_WILL_DO_SNIPPETS: ScriptSnippet[] = [
  { label: '默认 100', code: 'base = 100' },
  { label: '低概率 10', code: 'base = 10' },
  {
    label: 'AI 权重示例',
    code: 'base = 50\nmodifier = {\n\tadd = 50\n\thas_trait = ambitious\n}',
  },
];

// ---------------------------------------------------------------------------
// Localization Quick-Insert Tags
// ---------------------------------------------------------------------------
export const LOC_QUICK_TAGS: Array<{ label: string; insert: string; desc: string }> = [
  { label: '#P 正面', insert: '#P 文字#!', desc: '绿色正面高亮' },
  { label: '#N 负面', insert: '#N 文字#!', desc: '红色负面高亮' },
  { label: '#high 高亮', insert: '#high 文字#!', desc: '金色高亮' },
  { label: '#low 弱化', insert: '#low 文字#!', desc: '灰色弱化' },
  { label: '#EMP 强调', insert: '#EMP 文字#!', desc: '斜体强调' },
  { label: '#V 数值', insert: '#V 10#!', desc: '白色数值高亮' },
  { label: '#bold 加粗', insert: '#bold 文字#!', desc: '加粗显示' },
  { label: '角色名', insert: '[ROOT.Char.GetFirstName]', desc: '触发角色名' },
  { label: '角色称谓', insert: '[ROOT.Char.GetShortUIName]', desc: '带头衔短名' },
  { label: '领地名', insert: '[ROOT.Char.GetPrimaryTitle.GetName]', desc: '主头衔名称' },
  { label: '换行', insert: '\\n', desc: 'CK3 换行符' },
  { label: '金币图标', insert: '@gold_icon!', desc: '金币小图标' },
  { label: '威望图标', insert: '@prestige_icon!', desc: '威望小图标' },
  { label: '虔诚图标', insert: '@piety_icon!', desc: '虔诚小图标' },
];

// ---------------------------------------------------------------------------
// Event Flow Graph Parser (SVG Event Flow Preview)
// ---------------------------------------------------------------------------
export interface EventFlowEdge {
  fromId: string;
  toId: string;
  label: string;
  kind: 'immediate' | 'option' | 'after';
  delay?: string;
}

export function extractTriggerEventTargets(
  script: string | undefined
): Array<{ id: string; delay?: string }> {
  if (!script) return [];
  const results: Array<{ id: string; delay?: string }> = [];
  const seen = new Set<string>();

  // Match block form: trigger_event = { id = foo.0001 days = 5 }
  const blockRegex = /trigger_event\s*=\s*\{([^}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(script)) !== null) {
    const body = match[1];
    const idMatch = body.match(/\bid\s*=\s*([A-Za-z0-9_.-]+)/);
    if (idMatch) {
      const targetId = idMatch[1];
      const daysMatch = body.match(/\bdays\s*=\s*([0-9{}a-zA-Z_.\s-]+?)(?:\n|$)/);
      const monthsMatch = body.match(/\bmonths\s*=\s*([0-9]+)/);
      const yearsMatch = body.match(/\byears\s*=\s*([0-9]+)/);
      const delay = yearsMatch
        ? `${yearsMatch[1]}年`
        : monthsMatch
        ? `${monthsMatch[1]}月`
        : daysMatch
        ? `${daysMatch[1].trim()}天`
        : undefined;
      const key = `${targetId}|${delay ?? ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ id: targetId, delay });
      }
    }
  }

  // Match inline form: trigger_event = foo.0001
  const inlineRegex = /trigger_event\s*=\s*([A-Za-z0-9_.-]+)/g;
  while ((match = inlineRegex.exec(script)) !== null) {
    const targetId = match[1];
    if (targetId === '{') continue;
    const key = `${targetId}|`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push({ id: targetId });
    }
  }

  return results;
}

export function buildEventFlowEdges(events: EventData[]): EventFlowEdge[] {
  const edges: EventFlowEdge[] = [];
  for (const ev of events) {
    for (const t of extractTriggerEventTargets(ev.immediate)) {
      edges.push({
        fromId: ev.id,
        toId: t.id,
        label: t.delay ? `立即 (${t.delay})` : '立即触发',
        kind: 'immediate',
        delay: t.delay,
      });
    }
    ev.options.forEach((opt, idx) => {
      const letter = String.fromCharCode(65 + idx);
      for (const t of extractTriggerEventTargets(opt.effect)) {
        edges.push({
          fromId: ev.id,
          toId: t.id,
          label: t.delay ? `选项 ${letter} (${t.delay})` : `选项 ${letter}`,
          kind: 'option',
          delay: t.delay,
        });
      }
    });
    for (const t of extractTriggerEventTargets(ev.after)) {
      edges.push({
        fromId: ev.id,
        toId: t.id,
        label: t.delay ? `结束后 (${t.delay})` : '结束后',
        kind: 'after',
        delay: t.delay,
      });
    }
  }
  return edges;
}

// ---------------------------------------------------------------------------
// Live Clausewitz Script Preview Helpers (client-side preview only)
// ---------------------------------------------------------------------------
function indentLines(text: string, tabs = 1): string {
  const pad = '\t'.repeat(tabs);
  return text
    .split(/\r?\n/)
    .map((line) => (line.trim().length > 0 ? pad + line : ''))
    .join('\n');
}

function formatStatVal(val: number | string | boolean): string {
  if (typeof val === 'boolean') return val ? 'yes' : 'no';
  return String(val);
}

export function previewTraitScript(trait: TraitData): string {
  const lines: string[] = [`${trait.id || 'unnamed_trait'} = {`];
  if (trait.category) lines.push(`\tcategory = ${trait.category}`);
  if (trait.icon) lines.push(`\ticon = "${trait.icon}"`);
  if (trait.index !== undefined) lines.push(`\tindex = ${trait.index}`);
  if (trait.group) lines.push(`\tgroup = ${trait.group}`);
  if (trait.level !== undefined) lines.push(`\tlevel = ${trait.level}`);
  if (trait.minimumAge !== undefined) lines.push(`\tminimum_age = ${trait.minimumAge}`);
  if (trait.maximumAge !== undefined) lines.push(`\tmaximum_age = ${trait.maximumAge}`);
  if (trait.birth !== undefined) lines.push(`\tbirth = ${trait.birth}`);
  if (trait.randomCreation !== undefined) lines.push(`\trandom_creation = ${trait.randomCreation}`);
  if (trait.rulerDesignerCost !== undefined)
    lines.push(`\truler_designer_cost = ${trait.rulerDesignerCost}`);
  if (trait.inheritanceChance !== undefined)
    lines.push(`\tinheritance_chance = ${trait.inheritanceChance}`);
  if (trait.bothParentHasTraitInheritanceChance !== undefined)
    lines.push(
      `\tboth_parent_has_trait_inheritance_chance = ${trait.bothParentHasTraitInheritanceChance}`
    );

  const bools: Array<[keyof TraitData, string]> = [
    ['genetic', 'genetic'],
    ['physical', 'physical'],
    ['good', 'good'],
    ['immortal', 'immortal'],
    ['incapacitating', 'incapacitating'],
    ['shownInRulerDesigner', 'shown_in_ruler_designer'],
    ['shownInEncyclopedia', 'shown_in_encyclopedia'],
  ];
  for (const [prop, key] of bools) {
    if (trait[prop] !== undefined) {
      lines.push(`\t${key} = ${trait[prop] ? 'yes' : 'no'}`);
    }
  }

  const statEntries = Object.entries(trait.stats || {}).filter(
    ([, v]) => v !== '' && v !== undefined && v !== null
  );
  if (statEntries.length > 0) {
    lines.push('');
    for (const [k, v] of statEntries) {
      lines.push(`\t${k} = ${formatStatVal(v)}`);
    }
  }

  if (trait.opposites && trait.opposites.length > 0) {
    lines.push('');
    lines.push('\topposites = {');
    for (const opp of trait.opposites) {
      lines.push(`\t\t${opp}`);
    }
    lines.push('\t}');
  }

  if (trait.flags && trait.flags.length > 0) {
    lines.push('');
    for (const fl of trait.flags) {
      lines.push(`\tflag = ${fl}`);
    }
  }

  if (trait.aiValues && Object.keys(trait.aiValues).length > 0) {
    lines.push('');
    for (const [k, v] of Object.entries(trait.aiValues)) {
      lines.push(`\t${k} = ${v}`);
    }
  }

  if (trait.rawExtra?.trim()) {
    lines.push('');
    lines.push(indentLines(trait.rawExtra.trim(), 1));
  }

  lines.push('}');
  return lines.join('\n');
}

export function previewDecisionScript(d: DecisionData): string {
  const lines: string[] = [`${d.id || 'unnamed_decision'} = {`];
  if (d.picture) {
    lines.push('\tpicture = {');
    lines.push(`\t\treference = "${d.picture}"`);
    lines.push('\t}');
  }
  if (d.decisionGroupType) lines.push(`\tdecision_group_type = ${d.decisionGroupType}`);
  if (d.sortOrder !== undefined) lines.push(`\tsort_order = ${d.sortOrder}`);
  if (d.major !== undefined) lines.push(`\tmajor = ${d.major ? 'yes' : 'no'}`);
  if (d.aiCheckInterval !== undefined) lines.push(`\tai_check_interval = ${d.aiCheckInterval}`);

  if (d.cooldown && (d.cooldown.years || d.cooldown.months || d.cooldown.days || d.cooldown.raw)) {
    const parts: string[] = [];
    if (d.cooldown.years) parts.push(`years = ${d.cooldown.years}`);
    if (d.cooldown.months) parts.push(`months = ${d.cooldown.months}`);
    if (d.cooldown.days) parts.push(`days = ${d.cooldown.days}`);
    if (d.cooldown.raw?.trim()) parts.push(d.cooldown.raw.trim());
    lines.push(`\tcooldown = { ${parts.join(' ')} }`);
  }

  if (d.cost) {
    const costLines: string[] = [];
    if (d.cost.gold !== undefined && d.cost.gold !== '') costLines.push(`\t\tgold = ${d.cost.gold}`);
    if (d.cost.prestige !== undefined && d.cost.prestige !== '')
      costLines.push(`\t\tprestige = ${d.cost.prestige}`);
    if (d.cost.piety !== undefined && d.cost.piety !== '')
      costLines.push(`\t\tpiety = ${d.cost.piety}`);
    if (d.cost.renown !== undefined && d.cost.renown !== '')
      costLines.push(`\t\trenown = ${d.cost.renown}`);
    if (d.cost.influence !== undefined && d.cost.influence !== '')
      costLines.push(`\t\tinfluence = ${d.cost.influence}`);
    if (d.cost.herd !== undefined && d.cost.herd !== '') costLines.push(`\t\therd = ${d.cost.herd}`);
    if (d.cost.raw?.trim()) costLines.push(indentLines(d.cost.raw.trim(), 2));
    if (costLines.length > 0) {
      lines.push('');
      lines.push('\tcost = {');
      lines.push(...costLines);
      lines.push('\t}');
    }
  }

  const blocks: Array<[string, string | undefined]> = [
    ['is_shown', d.isShown],
    ['is_valid', d.isValid],
    ['is_valid_showing_failures_only', d.isValidShowingFailuresOnly],
    ['effect', d.effect],
    ['ai_potential', d.aiPotential],
    ['ai_will_do', d.aiWillDo],
    ['widget', d.widget],
  ];
  for (const [label, body] of blocks) {
    if (body?.trim()) {
      lines.push('');
      lines.push(`\t${label} = {`);
      lines.push(indentLines(body.trim(), 2));
      lines.push('\t}');
    }
  }

  if (d.rawExtra?.trim()) {
    lines.push('');
    lines.push(indentLines(d.rawExtra.trim(), 1));
  }

  lines.push('}');
  return lines.join('\n');
}

export function previewEventScript(ev: EventData): string {
  const lines: string[] = [`${ev.id || 'namespace.0001'} = {`];
  lines.push(`\ttype = ${ev.type || 'character_event'}`);
  if (ev.title) lines.push(`\ttitle = ${ev.title}`);
  if (ev.desc) lines.push(`\tdesc = ${ev.desc}`);
  if (ev.theme) lines.push(`\ttheme = ${ev.theme}`);
  if (ev.overrideBackground?.trim()) {
    lines.push(`\toverride_background = { reference = ${ev.overrideBackground.trim()} }`);
  }
  if (ev.hidden !== undefined) lines.push(`\thidden = ${ev.hidden ? 'yes' : 'no'}`);
  if (ev.orphan !== undefined) lines.push(`\torphan = ${ev.orphan ? 'yes' : 'no'}`);

  if (ev.portraits?.length > 0) {
    lines.push('');
    for (const p of ev.portraits) {
      lines.push(`\t${p.slot} = {`);
      lines.push(`\t\tcharacter = ${p.character || 'root'}`);
      if (p.animation) lines.push(`\t\tanimation = ${p.animation}`);
      if (p.rawExtra?.trim()) lines.push(indentLines(p.rawExtra.trim(), 2));
      lines.push('\t}');
    }
  }

  if (ev.trigger?.trim()) {
    lines.push('');
    lines.push('\ttrigger = {');
    lines.push(indentLines(ev.trigger.trim(), 2));
    lines.push('\t}');
  }

  if (ev.immediate?.trim()) {
    lines.push('');
    lines.push('\timmediate = {');
    lines.push(indentLines(ev.immediate.trim(), 2));
    lines.push('\t}');
  }

  if (ev.options?.length > 0) {
    for (const opt of ev.options) {
      lines.push('');
      lines.push('\toption = {');
      lines.push(`\t\tname = ${opt.name || `${ev.id}.a`}`);
      if (opt.flavor) lines.push(`\t\tflavor = ${opt.flavor}`);
      if (opt.skill) lines.push(`\t\tskill = ${opt.skill}`);
      if (opt.trait) lines.push(`\t\ttrait = ${opt.trait}`);
      if (opt.exclusive) lines.push('\t\texclusive = yes');
      if (opt.fallback) lines.push('\t\tfallback = yes');
      if (opt.trigger?.trim()) {
        lines.push('\t\ttrigger = {');
        lines.push(indentLines(opt.trigger.trim(), 3));
        lines.push('\t\t}');
      }
      if (opt.effect?.trim()) {
        lines.push(indentLines(opt.effect.trim(), 2));
      }
      if (opt.aiChance?.trim()) {
        lines.push('\t\tai_chance = {');
        lines.push(indentLines(opt.aiChance.trim(), 3));
        lines.push('\t\t}');
      }
      lines.push('\t}');
    }
  }

  if (ev.after?.trim()) {
    lines.push('');
    lines.push('\tafter = {');
    lines.push(indentLines(ev.after.trim(), 2));
    lines.push('\t}');
  }

  if (ev.rawExtra?.trim()) {
    lines.push('');
    lines.push(indentLines(ev.rawExtra.trim(), 1));
  }

  lines.push('}');
  return lines.join('\n');
}

export function previewModifierScript(mod: ModifierData): string {
  const lines: string[] = [`${mod.id || 'unnamed_modifier'} = {`];
  if (mod.icon) lines.push(`\ticon = "${mod.icon}"`);
  if (mod.stacking !== undefined) lines.push(`\tstacking = ${mod.stacking ? 'yes' : 'no'}`);
  if (mod.hideEffects !== undefined)
    lines.push(`\thide_effects = ${mod.hideEffects ? 'yes' : 'no'}`);
  if (mod.scale?.trim()) lines.push(`\tscale = ${mod.scale.trim()}`);

  const statEntries = Object.entries(mod.stats || {}).filter(
    ([, v]) => v !== '' && v !== undefined && v !== null
  );
  if (statEntries.length > 0) {
    lines.push('');
    for (const [k, v] of statEntries) {
      lines.push(`\t${k} = ${formatStatVal(v)}`);
    }
  }

  if (mod.rawExtra?.trim()) {
    lines.push('');
    lines.push(indentLines(mod.rawExtra.trim(), 1));
  }

  lines.push('}');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// General Formatters
// ---------------------------------------------------------------------------
export function slugifyId(input: string, fallback = 'my_ck3_mod'): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  return cleaned || fallback;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || Number.isNaN(bytes)) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(ts?: number): string {
  if (!ts) return '-';
  const d = new Date(ts);
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function normalizeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
