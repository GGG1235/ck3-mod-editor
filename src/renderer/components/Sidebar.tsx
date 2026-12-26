import React from 'react';
import {
  Crown,
  LayoutDashboard,
  Award,
  ScrollText,
  Sparkles,
  SlidersHorizontal,
  Languages,
  Code2,
  Settings,
  Shield,
  Network,
  BookOpenText,
  Map as MapIcon,
  Box,
  Users,
  ShieldAlert,
} from 'lucide-react';
import type { ModSummary } from '@shared/types';

export type NavTabId =
  | 'dashboard'
  | 'traits'
  | 'decisions'
  | 'events'
  | 'modifiers'
  | 'localization'
  | 'code'
  | 'appearance'
  | 'landed_titles'
  | 'bookmarks_history'
  | 'map_editor'
  | 'model_studio'
  | 'conflicts'
  | 'settings';

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  activeMod: ModSummary | null;
  dirtyTabs: Partial<Record<NavTabId, boolean>>;
  ck3Version?: string;
}

interface NavItem {
  id: NavTabId;
  label: string;
  sublabel: string;
  icon: React.FC<{ className?: string }>;
  requiresMod?: boolean;
  countKey?: keyof ModSummary['entityCounts'];
  badge?: string;
}

const BASIC_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Mod 总览',
    sublabel: '工程与描述符管理',
    icon: LayoutDashboard,
  },
  {
    id: 'traits',
    label: '特质编辑器',
    sublabel: 'common/traits',
    icon: Award,
    requiresMod: true,
    countKey: 'traits',
  },
  {
    id: 'decisions',
    label: '决议编辑器',
    sublabel: 'common/decisions',
    icon: ScrollText,
    requiresMod: true,
    countKey: 'decisions',
  },
  {
    id: 'events',
    label: '事件编辑器',
    sublabel: 'events + 流向图',
    icon: Sparkles,
    requiresMod: true,
    countKey: 'events',
  },
  {
    id: 'modifiers',
    label: '修正编辑器',
    sublabel: 'common/modifiers',
    icon: SlidersHorizontal,
    requiresMod: true,
    countKey: 'modifiers',
  },
  {
    id: 'localization',
    label: '本地化编辑器',
    sublabel: '中英双语 UTF-8 BOM',
    icon: Languages,
    requiresMod: true,
    countKey: 'localizationFiles',
  },
  {
    id: 'code',
    label: '源码与原版',
    sublabel: '语法检查 / 克隆',
    icon: Code2,
  },
];

const TC_ITEMS: NavItem[] = [
  {
    id: 'appearance',
    label: '族群与文化',
    sublabel: '外观分布 / 基因权重',
    icon: Users,
  },
  {
    id: 'landed_titles',
    label: '头衔树',
    sublabel: 'h / e / k / d / c / b',
    icon: Network,
    requiresMod: true,
  },
  {
    id: 'bookmarks_history',
    label: '剧本与历史',
    sublabel: 'bookmarks / history',
    icon: BookOpenText,
    requiresMod: true,
  },
  {
    id: 'map_editor',
    label: '交互地图',
    sublabel: 'provinces / definition',
    icon: MapIcon,
    requiresMod: true,
    badge: 'TC',
  },
  {
    id: 'model_studio',
    label: '3D 模型与 DNA',
    sublabel: '.mesh / .asset / 基因',
    icon: Box,
    badge: '3D',
  },
  {
    id: 'conflicts',
    label: '冲突与断链检测',
    sublabel: '工坊 / 本地 / 断链',
    icon: ShieldAlert,
    requiresMod: true,
  },
];

const SYSTEM_ITEMS: NavItem[] = [
  {
    id: 'settings',
    label: '设置',
    sublabel: '路径与隔离环境',
    icon: Settings,
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  activeMod,
  dirtyTabs,
  ck3Version,
}) => {
  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const isDirty = !!dirtyTabs[item.id];
    const count =
      item.countKey && activeMod ? activeMod.entityCounts[item.countKey] : undefined;
    const disabled = item.requiresMod && !activeMod;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-all border ${
          active
            ? 'bg-[#d4af37]/15 border-[#d4af37]/45 text-[#f0dca0] shadow-sm'
            : 'border-transparent text-[#a8b0bf] hover:bg-[#1b212e] hover:text-[#e8e2d5]'
        } ${disabled ? 'opacity-65' : ''}`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${active ? 'text-[#d4af37]' : 'text-[#7c879c]'}`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold truncate">{item.label}</span>
            {isDirty && (
              <span
                className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                title="有未保存更改"
              />
            )}
          </div>
          <div className="text-[10px] text-[#6d778a] font-mono truncate">{item.sublabel}</div>
        </div>
        {count !== undefined && (
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
              active ? 'bg-[#d4af37]/20 text-[#e8c962]' : 'bg-[#1f2635] text-[#8a94a6]'
            }`}
          >
            {count}
          </span>
        )}
        {count === undefined && item.badge && (
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#d4af37]/15 text-[#e8c962] border border-[#d4af37]/30">
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="w-60 shrink-0 h-full bg-[#131720] border-r border-[#2a3142] flex flex-col">
      {/* Brand Crest */}
      <div className="px-4 py-3.5 border-b border-[#2a3142] ck3-ambient-header">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#d4af37]/30 to-[#785f19]/20 border border-[#d4af37]/50 flex items-center justify-center shadow-inner">
            <Crown className="w-5 h-5 text-[#e8c962]" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-wide text-[#e8e2d5] truncate">
              CK3 编辑器
            </div>
            <div className="text-[10px] font-mono text-[#d4af37]/90">
              v0.2 Studio {ck3Version ? `· ${ck3Version}` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-3">
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6d778a]">
            基础编辑
          </div>
          {BASIC_ITEMS.map(renderItem)}
        </div>

        <div className="space-y-0.5 pt-2 border-t border-[#202636]">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#d4af37]/85">
            超大型总转换工坊
          </div>
          {TC_ITEMS.map(renderItem)}
        </div>

        <div className="space-y-0.5 pt-2 border-t border-[#202636]">
          {SYSTEM_ITEMS.map(renderItem)}
        </div>
      </nav>

      {/* Active Mod Summary Card */}
      <div className="p-3 border-t border-[#2a3142] bg-[#0f121a]">
        {activeMod ? (
          <div className="rounded-lg border border-[#2a3142] bg-[#171b24] p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] text-[#d4af37] font-medium uppercase tracking-wider mb-1">
              <Shield className="w-3 h-3" />
              当前工作 Mod
            </div>
            <div className="text-xs font-semibold text-[#e8e2d5] truncate" title={activeMod.name}>
              {activeMod.name}
            </div>
            <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono text-[#7c879c]">
              <span className="truncate">{activeMod.id}</span>
              <span className="text-emerald-400 shrink-0 ml-1">
                v{activeMod.descriptor.version || '1.0'}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#2a3142] p-2.5 text-center">
            <div className="text-[11px] text-[#7c879c]">未选择 Mod</div>
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="mt-1 text-[11px] text-[#d4af37] hover:underline"
            >
              前往总览选择或新建
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
