import React from 'react';
import {
  Bug,
  FolderOpen,
  Map as MapIcon,
  Play,
  Plus,
  Save,
  RefreshCw,
} from 'lucide-react';
import type { Ck3LaunchMode, ModSummary } from '@shared/types';

interface TopBarProps {
  mods: ModSummary[];
  activeMod: ModSummary | null;
  onSelectMod: (modId: string) => void;
  onOpenNewMod: () => void;
  onOpenFolder: () => void;
  onLaunchCk3: (mode: Ck3LaunchMode) => void;
  onSave: () => void;
  onRefreshMods: () => void;
  canSave: boolean;
  isDirty: boolean;
  saving?: boolean;
  launching?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  mods,
  activeMod,
  onSelectMod,
  onOpenNewMod,
  onOpenFolder,
  onLaunchCk3,
  onSave,
  onRefreshMods,
  canSave,
  isDirty,
  saving = false,
  launching = false,
}) => {
  return (
    <header className="h-14 shrink-0 bg-[#141821] border-b border-[#2a3142] px-4 flex items-center justify-between gap-3">
      {/* Left: Active Mod Selector */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs text-[#8a94a6] shrink-0">当前 Mod:</span>
        <select
          className="ck3-select text-xs font-medium min-w-[190px] max-w-[260px]"
          value={activeMod?.id ?? ''}
          onChange={(e) => onSelectMod(e.target.value)}
        >
          {mods.length === 0 && <option value="">（暂无 Mod，点击新建）</option>}
          {mods.length > 0 && !activeMod && <option value="">请选择一个 Mod...</option>}
          {mods.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.id})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onRefreshMods}
          className="ck3-btn-ghost p-1.5"
          title="刷新 Mod 列表"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenNewMod}
          className="ck3-btn-secondary text-xs py-1.5 px-2.5 shrink-0"
          title="新建 Mod"
        >
          <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
          新建 Mod
        </button>
        {isDirty && (
          <span className="ck3-badge-amber shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            未保存
          </span>
        )}
      </div>

      {/* Right: Quick Action Buttons */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenFolder}
          disabled={!activeMod}
          className="ck3-btn-secondary text-xs py-1.5 px-2.5"
          title="在资源管理器中打开当前 Mod 目录"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#d4af37]" />
          打开目录
        </button>
        <button
          type="button"
          onClick={() => onLaunchCk3('normal')}
          disabled={launching}
          className="ck3-btn-secondary text-xs py-1.5 px-2.5"
          title="启动 Crusader Kings III"
        >
          <Play className="w-3.5 h-3.5 text-emerald-400" />
          启动 CK3
        </button>
        <button
          type="button"
          onClick={() => onLaunchCk3('debug')}
          disabled={launching}
          className="ck3-btn-secondary text-xs py-1.5 px-2.5"
          title="以 -debug_mode 启动 Crusader Kings III"
        >
          <Bug className="w-3.5 h-3.5 text-amber-400" />
          Debug
        </button>
        <button
          type="button"
          onClick={() => onLaunchCk3('mapeditor')}
          disabled={launching}
          className="ck3-btn-secondary text-xs py-1.5 px-2.5"
          title="以 -mapeditor 启动 CK3 官方地图编辑器"
        >
          <MapIcon className="w-3.5 h-3.5 text-sky-400" />
          地图编辑器
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!canSave || saving}
          className="ck3-btn-gold text-xs py-1.5"
          title="保存当前视图更改 (Ctrl+S)"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? '保存中...' : '保存'}
          <span className="text-[10px] opacity-70 font-mono ml-0.5">Ctrl+S</span>
        </button>
      </div>
    </header>
  );
};
