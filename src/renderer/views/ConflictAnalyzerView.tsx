import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Info,
  Loader2,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type { ConflictAnalysisReport, ModSummary } from '@shared/types';
import { isTextFile } from '../../shared/fileKinds';
import { useToast } from '../components/ToastContext';
import { normalizeError } from '../utils/ck3Constants';

interface ConflictAnalyzerViewProps {
  activeMod: ModSummary | null;
  onJumpToCode: (relativePath: string) => void;
}

type FilterTab = 'all' | 'workshop' | 'local' | 'vanilla' | 'broken';

export const ConflictAnalyzerView: React.FC<ConflictAnalyzerViewProps> = (props) => (
  <ScanPanel key={props.activeMod?.directoryPath} {...props} />
);

const ScanPanel: React.FC<ConflictAnalyzerViewProps> = ({
  activeMod,
  onJumpToCode,
}) => {
  const toast = useToast();
  const [report, setReport] = useState<ConflictAnalysisReport | null>(null);
  const [scanning, setScanning] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleScan = async () => {
    if (!activeMod) return;
    setScanning(true);
    setReport(null);
    try {
      const res = await window.ck3Api.analyzeModConflicts(activeMod.directoryPath);
      if (!mounted.current) return;
      setReport(res);
      toast.success(
        '冲突与断链检测完成',
        `发现 ${res.conflicts.length} 条覆盖或重复定义，${res.brokenLinks.length} 条待核对引用`
      );
    } catch (err) {
      if (mounted.current) toast.error('扫描失败', normalizeError(err));
    } finally {
      setScanning(false);
    }
  };

  const q = search.trim().toLowerCase();

  const filteredConflicts = useMemo(() => {
    if (!report) return [];
    return report.conflicts.filter((c) => {
      if (filter === 'workshop' && c.otherSource !== 'workshop') return false;
      if (filter === 'local' && c.otherSource !== 'local') return false;
      if (filter === 'vanilla' && c.otherSource !== 'vanilla') return false;
      if (filter === 'broken') return false;
      if (
        q &&
        !c.relativePath.toLowerCase().includes(q) &&
        !c.detail.toLowerCase().includes(q) &&
        !c.otherModName.toLowerCase().includes(q) &&
        !c.otherModId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [report, filter, q]);

  const filteredBroken = useMemo(() => {
    if (!report) return [];
    if (filter !== 'all' && filter !== 'broken') return [];
    return report.brokenLinks.filter((b) => {
      if (
        q &&
        !b.file.toLowerCase().includes(q) &&
        !b.reference.toLowerCase().includes(q) &&
        !b.message.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [report, filter, q]);

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#0f1117]">
      {/* Header */}
      <div className="p-5 border-b border-[#2a3142] bg-[#141821] flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-base font-bold text-[#e8e2d5] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#d4af37]" />
            跨 Mod 冲突与断链检测
          </h1>
          <p className="text-xs text-[#8a94a6] mt-0.5">
            检查「{activeMod.name}」的同路径覆盖、replace_path、文化与族群的重复 ID 和引用，以及事件、头衔和剧本引用。
          </p>
        </div>
        <button
          type="button"
          disabled={scanning}
          onClick={handleScan}
          className="ck3-btn-gold text-xs py-2 px-4"
        >
          {scanning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> 正在全面扫描...
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" /> 开始全面扫描
            </>
          )}
        </button>
      </div>

      {report && (
        <div className="px-5 py-2 text-xs text-[#c5ccd8] bg-[#141821] border-b border-[#2a3142] shrink-0">
          {report.scope === 'installed' ? (
            <span className="text-amber-300">未读取到有效的 dlc_load.json。已比较全部已安装目录，启用状态和顺序未知。引用仅核对原版及当前 Mod。</span>
          ) : report.scope === 'preview' ? (
            <span className="text-amber-300">当前 Mod 未列入 dlc_load.json，按追加至启用列表末尾的顺序预览。未修改启动器设置。</span>
          ) : (
            <span>按 dlc_load.json 记录的启用顺序扫描。当前 Mod 排第 {report.currentOrder}，其他已安装但未启用的 Mod 已排除。</span>
          )}
          {report.notes.length > 0 && (
            <details className="mt-1 text-amber-300">
              <summary className="cursor-pointer">扫描不完整，{report.notes.length} 条提示</summary>
              <div className="max-h-24 overflow-auto">{report.notes.join('。')}</div>
            </details>
          )}
        </div>
      )}

      {/* KPI cards */}
      {report && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 px-5 py-3 border-b border-[#2a3142] bg-[#12161f] shrink-0">
          <div className="ck3-card p-3">
            <div className="text-[11px] text-[#8a94a6]">Mod 文件数</div>
            <div className="text-lg font-bold font-mono text-[#e8e2d5] mt-0.5">
              {report.scannedModFiles}
            </div>
          </div>
          <div className="ck3-card p-3">
            <div className="text-[11px] text-[#8a94a6]">其他本地 / 创意工坊</div>
            <div className="text-lg font-bold font-mono text-[#d4af37] mt-0.5">
              {report.scannedLocalMods} / {report.scannedWorkshopMods}
            </div>
          </div>
          <div className="ck3-card p-3">
            <div className="text-[11px] text-[#8a94a6]">覆盖或重复定义</div>
            <div className="text-lg font-bold font-mono text-amber-400 mt-0.5">
              {report.conflicts.length}
            </div>
          </div>
          <div className="ck3-card p-3">
            <div className="text-[11px] text-[#8a94a6]">待核对引用</div>
            <div className="text-lg font-bold font-mono text-rose-400 mt-0.5">
              {report.brokenLinks.length}
            </div>
          </div>
          <div className="ck3-card p-3">
            <div className="text-[11px] text-[#8a94a6]">扫描耗时</div>
            <div className="text-lg font-bold font-mono text-emerald-400 mt-0.5">
              {report.durationMs} ms
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      {report && (
        <div className="px-5 py-2.5 border-b border-[#2a3142] flex flex-wrap items-center gap-3 shrink-0 bg-[#141821]">
          <div className="flex items-center gap-1 bg-[#0f1117] p-0.5 rounded-md border border-[#2a3142]">
            {(
              [
                ['all', `全部 (${report.conflicts.length + report.brokenLinks.length})`],
                [
                  'workshop',
                  `创意工坊 (${report.conflicts.filter((c) => c.otherSource === 'workshop').length})`,
                ],
                [
                  'local',
                  `本地 Mod (${report.conflicts.filter((c) => c.otherSource === 'local').length})`,
                ],
                [
                  'vanilla',
                  `原版覆盖 (${report.conflicts.filter((c) => c.otherSource === 'vanilla').length})`,
                ],
                ['broken', `疑似断链 (${report.brokenLinks.length})`],
              ] as Array<[FilterTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  filter === id
                    ? 'bg-[#d4af37]/20 text-[#e8c962]'
                    : 'text-[#8a94a6] hover:text-[#e8e2d5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[200px] max-w-sm ml-auto">
            <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="ck3-input pl-8 py-1 text-xs"
              placeholder="搜索路径、Mod 名称或引用..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Results list */}
      <div className="flex-1 overflow-y-auto p-5 space-y-2">
        {!report ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center">
            <ShieldAlert className="w-10 h-10 text-[#d4af37]/50" />
            <div className="text-sm font-medium text-[#e8e2d5]">{scanning ? '正在扫描…' : '尚未执行扫描'}</div>
            <p className="text-xs text-[#8a94a6] max-w-md">
              点击右上角「开始全面扫描」检查当前 Mod 与 Steam 创意工坊、本地 Mod、原版 CK3 的文件覆盖冲突及引用断链。
            </p>
          </div>
        ) : filteredConflicts.length === 0 && filteredBroken.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-emerald-300">
            <CheckCircle2 className="w-8 h-8" />
            <div className="text-sm font-medium">当前筛选条件下未发现冲突或断链！</div>
          </div>
        ) : (
          <>
            {filteredConflicts.map((c, idx) => (
              <div
                key={`c-${idx}`}
                className="ck3-card px-4 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {c.severity === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  ) : c.severity === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-[#e8e2d5] truncate">
                      {c.relativePath}
                    </div>
                    <div className="text-[11px] text-[#9aa3b2] mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={
                          c.otherSource === 'workshop'
                            ? 'ck3-badge-amber'
                            : c.otherSource === 'local'
                            ? 'ck3-badge-crimson'
                            : 'ck3-badge-slate'
                        }
                      >
                        {c.otherSource === 'workshop'
                          ? '创意工坊'
                          : c.otherSource === 'local'
                          ? '本地 Mod'
                          : '原版覆盖'}
                      </span>
                      <span>
                        <strong className="text-[#e8e2d5]">{c.otherModName}</strong>{' '}
                        <span className="font-mono text-[#7c879c]">({c.otherModId})</span>
                        {!!c.otherOrder && <span> · 第 {c.otherOrder} 位</span>}
                      </span>
                    </div>
                    <div className="mt-1 text-xs break-all text-[#c5ccd8]">{c.detail}</div>
                  </div>
                </div>
                {isTextFile(c.relativePath) && <button
                  type="button"
                  onClick={() => onJumpToCode(c.relativePath)}
                  className="ck3-btn-secondary text-[11px] py-1 shrink-0"
                >
                  <Code2 className="w-3 h-3 text-[#d4af37]" /> 源码查看
                </button>}
              </div>
            ))}

            {filteredBroken.map((b, idx) => (
              <div
                key={`b-${idx}`}
                className="ck3-card px-4 py-2.5 flex items-center justify-between gap-3 border-rose-500/25"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {b.severity === 'error'
                    ? <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    : <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="ck3-badge-crimson">{b.category}</span>
                      <span className="text-xs font-mono text-[#e8c962] truncate">
                        {b.reference}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#cfd6e3] mt-0.5">{b.message}</div>
                    <div className="text-[10px] font-mono text-[#7c879c] mt-0.5 truncate">
                      {b.file}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToCode(b.file)}
                  className="ck3-btn-secondary text-[11px] py-1 shrink-0"
                >
                  <Code2 className="w-3 h-3 text-[#d4af37]" /> 定位
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
};
