import React, { useState } from 'react';
import { Code, ChevronDown } from 'lucide-react';
import type { ScriptSnippet } from '../utils/ck3Constants';

interface SnippetButtonProps {
  snippets: ScriptSnippet[];
  onInsert: (code: string) => void;
  label?: string;
}

export const SnippetButton: React.FC<SnippetButtonProps> = ({
  snippets,
  onInsert,
  label = '插入模板',
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-[#1e2433] border border-[#2a3142] text-[#d4af37] hover:bg-[#272f42] transition-colors"
      >
        <Code className="w-3 h-3" />
        {label}
        <ChevronDown className="w-3 h-3" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1 z-40 w-56 rounded-lg border border-[#2a3142] bg-[#171b24] shadow-2xl py-1 max-h-64 overflow-y-auto">
            {snippets.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  onInsert(s.code);
                  setOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#232b3d] transition-colors"
              >
                <div className="text-xs text-[#e8e2d5]">{s.label}</div>
                <div className="text-[10px] font-mono text-[#7c879c] truncate">
                  {s.code.replace(/\n/g, ' ')}
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
