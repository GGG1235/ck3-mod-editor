import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Check, AlertTriangle } from 'lucide-react';
import type { ValidationIssue } from '@shared/types';

interface ScriptPreviewPanelProps {
  title?: string;
  script: string;
  issues?: ValidationIssue[];
  onCopy?: () => void;
}

export const ScriptPreviewPanel: React.FC<ScriptPreviewPanelProps> = ({
  title = 'Clausewitz 脚本预览',
  script,
  issues = [],
  onCopy,
}) => {
  const [copied, setCopied] = useState(false);

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warning').length;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
      onCopy?.();
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#12161f] border-l border-[#2a3142]">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#2a3142] bg-[#161a24] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-[#d4af37] truncate">{title}</span>
          {errorCount > 0 ? (
            <span className="ck3-badge-crimson">
              <AlertCircle className="w-3 h-3" /> {errorCount} 错误
            </span>
          ) : warnCount > 0 ? (
            <span className="ck3-badge-amber">
              <AlertTriangle className="w-3 h-3" /> {warnCount} 警告
            </span>
          ) : (
            <span className="ck3-badge-emerald">
              <CheckCircle2 className="w-3 h-3" /> 语法正常
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="ck3-btn-ghost text-[11px] py-1 px-2"
          title="复制脚本"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" /> 已复制
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" /> 复制
            </>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3 font-mono text-[12px] leading-relaxed text-[#d7e0ef] whitespace-pre select-text bg-[#0e1118]">
        {script || '// 暂无内容'}
      </div>

      {issues.length > 0 && (
        <div className="max-h-40 overflow-y-auto border-t border-[#2a3142] bg-[#141720] p-2 space-y-1 shrink-0">
          {issues.map((issue, idx) => (
            <div
              key={`${issue.code}-${idx}`}
              className={`text-[11px] px-2 py-1 rounded border flex items-start gap-1.5 ${
                issue.severity === 'error'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  : issue.severity === 'warning'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
              }`}
            >
              <span className="font-mono shrink-0 opacity-75">
                {issue.line ? `L${issue.line}` : issue.severity}
              </span>
              <span className="break-words">{issue.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
