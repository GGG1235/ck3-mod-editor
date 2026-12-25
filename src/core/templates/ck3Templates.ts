import type {
  CreateModInput,
  DecisionData,
  EventData,
  LocalizationEntry,
  ModDescriptor,
  ModifierData,
  SupportedLanguage,
  TraitData,
} from '../../shared/types';
import {
  serializeDecisionsFile,
  serializeEventsFile,
  serializeModDescriptor,
  serializeModifiersFile,
  serializeTraitsFile,
} from '../clausewitz/serializer';
import { serializeLocalizationYml } from '../localization/yml';

export const STANDARD_MOD_FOLDERS = [
  'common/traits',
  'common/decisions',
  'common/modifiers',
  'events',
  'localization/simp_chinese',
  'localization/english',
  'gfx/interface/icons/traits',
] as const;

export const TOTAL_CONVERSION_FOLDERS = [
  'map_data',
  'common/landed_titles',
  'common/bookmarks/bookmarks',
  'history/characters',
  'history/titles',
  'history/provinces',
  'common/dna_data',
  'gfx/models',
] as const;

export const COMMON_REPLACE_PATH_PRESETS = [
  'common/landed_titles',
  'history/characters',
  'history/titles',
  'history/provinces',
  'common/bookmarks',
  'map_data',
  'common/religion',
  'common/culture',
  'common/dynasties',
] as const;

export const DEFAULT_CK3_SUPPORTED_VERSION = '1.21.*';

export function createDefaultDescriptor(input: {
  name: string;
  version?: string;
  supportedVersion?: string;
  tags?: string[];
  picture?: string;
  replacePaths?: string[];
  dependencies?: string[];
}): ModDescriptor {
  return {
    name: input.name,
    version: input.version?.trim() || '1.0.0',
    supportedVersion: input.supportedVersion?.trim() || DEFAULT_CK3_SUPPORTED_VERSION,
    tags: input.tags && input.tags.length > 0 ? [...input.tags] : ['Gameplay'],
    ...(input.picture ? { picture: input.picture } : {}),
    ...(input.replacePaths && input.replacePaths.length > 0
      ? { replacePaths: [...input.replacePaths] }
      : {}),
    ...(input.dependencies && input.dependencies.length > 0
      ? { dependencies: [...input.dependencies] }
      : {}),
  };
}

export function createStarterTrait(id = 'custom_example_trait'): TraitData {
  return {
    id,
    category: 'personality',
    good: true,
    rulerDesignerCost: 20,
    opposites: [],
    stats: {
      diplomacy: 2,
      stewardship: 1,
      general_opinion: 5,
    },
    aiValues: {
      ai_honor: 15,
    },
    flags: [],
  };
}

export function createStarterDecision(id = 'custom_example_decision'): DecisionData {
  return {
    id,
    title: `${id}`,
    desc: `${id}_desc`,
    selectionTooltip: `${id}_tooltip`,
    confirmText: `${id}_confirm`,
    picture: 'gfx/interface/illustrations/decisions/decision_dynasty_house.dds',
    decisionGroupType: 'major',
    major: true,
    aiCheckInterval: 0,
    isShown: 'is_ruler = yes',
    isValid: 'is_adult = yes',
    cost: {
      gold: 50,
    },
    effect: 'add_prestige = 100',
    aiPotential: 'always = no',
    aiWillDo: 'base = 0',
  };
}

export function createStarterEvent(namespace = 'custom_mod', number = '0001'): EventData {
  const id = `${namespace}.${number}`;
  return {
    id,
    namespace,
    type: 'character_event',
    title: `${id}.t`,
    desc: `${id}.desc`,
    theme: 'diplomacy',
    portraits: [
      {
        slot: 'left_portrait',
        character: 'root',
        animation: 'personality_honorable',
      },
    ],
    immediate: 'add_prestige = 10',
    options: [
      {
        name: `${id}.a`,
        effect: 'add_gold = 50',
        aiChance: 'base = 100',
      },
    ],
  };
}

export function createStarterModifier(id = 'custom_example_modifier'): ModifierData {
  return {
    id,
    icon: 'martial_positive',
    stats: {
      diplomacy: 1,
      monthly_prestige: 0.5,
    },
  };
}

export function createStarterLocalization(
  modId: string,
  language: SupportedLanguage = 'simp_chinese'
): LocalizationEntry[] {
  const traitId = `${modId}_example_trait`;
  const decisionId = `${modId}_example_decision`;
  const eventId = `${modId}.0001`;
  const modifierId = `${modId}_example_modifier`;

  if (language === 'english') {
    return [
      { key: `trait_${traitId}`, version: 0, value: 'Example Trait' },
      { key: `trait_${traitId}_desc`, version: 0, value: 'A starter trait created by CK3 Visual Mod Editor.' },
      { key: decisionId, version: 0, value: 'Example Decision' },
      { key: `${decisionId}_desc`, version: 0, value: 'A starter decision created by CK3 Visual Mod Editor.' },
      { key: `${decisionId}_tooltip`, version: 0, value: 'Take the example decision.' },
      { key: `${decisionId}_confirm`, version: 0, value: 'So be it!' },
      { key: `${eventId}.t`, version: 0, value: 'An Example Event' },
      { key: `${eventId}.desc`, version: 0, value: 'This is a starter event generated for your mod.' },
      { key: `${eventId}.a`, version: 0, value: 'Wonderful!' },
      { key: modifierId, version: 0, value: 'Example Modifier' },
      { key: `${modifierId}_desc`, version: 0, value: 'A starter modifier created by CK3 Visual Mod Editor.' },
    ];
  }

  return [
    { key: `trait_${traitId}`, version: 0, value: '示例特质' },
    { key: `trait_${traitId}_desc`, version: 0, value: '由 CK3 可视化 Mod 编辑器生成的示例特质。' },
    { key: decisionId, version: 0, value: '示例决议' },
    { key: `${decisionId}_desc`, version: 0, value: '由 CK3 可视化 Mod 编辑器生成的示例决议。' },
    { key: `${decisionId}_tooltip`, version: 0, value: '执行这项示例决议。' },
    { key: `${decisionId}_confirm`, version: 0, value: '就这么定了！' },
    { key: `${eventId}.t`, version: 0, value: '示例事件' },
    { key: `${eventId}.desc`, version: 0, value: '这是为你的 Mod 生成的示例事件。' },
    { key: `${eventId}.a`, version: 0, value: '太好了！' },
    { key: modifierId, version: 0, value: '示例修正' },
    { key: `${modifierId}_desc`, version: 0, value: '由 CK3 可视化 Mod 编辑器生成的示例修正。' },
  ];
}

export interface StarterModFile {
  relativePath: string;
  content: string;
  bom: boolean;
}

export function buildStarterModFiles(input: CreateModInput): StarterModFile[] {
  const slug = input.id.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase() || 'custom_mod';
  const lang: SupportedLanguage = input.defaultLanguage ?? 'simp_chinese';
  const descriptor = createDefaultDescriptor({
    name: input.name,
    version: input.version,
    supportedVersion: input.supportedVersion,
    tags: input.tags,
    picture: input.picture,
  });

  const files: StarterModFile[] = [
    {
      relativePath: 'descriptor.mod',
      content: serializeModDescriptor(descriptor, { includePath: false }),
      bom: false,
    },
  ];

  if (input.createSampleStructure !== false) {
    files.push(
      {
        relativePath: `common/traits/00_${slug}_traits.txt`,
        content: serializeTraitsFile([createStarterTrait(`${slug}_example_trait`)]),
        bom: true,
      },
      {
        relativePath: `common/decisions/00_${slug}_decisions.txt`,
        content: serializeDecisionsFile([createStarterDecision(`${slug}_example_decision`)]),
        bom: true,
      },
      {
        relativePath: `common/modifiers/00_${slug}_modifiers.txt`,
        content: serializeModifiersFile([createStarterModifier(`${slug}_example_modifier`)]),
        bom: true,
      },
      {
        relativePath: `events/${slug}_events.txt`,
        content: serializeEventsFile(slug, [createStarterEvent(slug, '0001')]),
        bom: true,
      },
      {
        relativePath: `localization/${lang}/${slug}_l_${lang}.yml`,
        content: serializeLocalizationYml(createStarterLocalization(slug, lang), lang),
        bom: true,
      }
    );
  }

  return files;
}
