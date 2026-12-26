import React, { useEffect, useMemo, useRef, useState } from 'react';
import { diffLines } from 'diff';
import { normalizeError } from '../utils/ck3Constants';

export function VanillaDiff({ path, content }: { path: string; content: string }) {
  const [original, setOriginal] = useState<string>();
  const [error, setError] = useState('');
  const [current, setCurrent] = useState(0);
  const preview = useRef<HTMLPreElement>(null);
  useEffect(() => {
    let cancelled = false;
    window.ck3Api.readVanillaFile(path).then(file => {
      if (!cancelled) setOriginal(file.content);
    }).catch(err => {
      if (cancelled) return;
      const message = normalizeError(err);
      setError(message.includes('未找到原版文件') ? '原版没有同路径文件。' : message);
    });
    return () => { cancelled = true; };
  }, [path]);
  const changes = useMemo(() => original === undefined ? null : diffLines(
    original.replace(/\r\n/g, '\n'), content.replace(/\r\n/g, '\n'), { timeout: 300 }
  ), [original, content]);
  // A deletion immediately followed by an insertion is a single replacement.
  const starts = useMemo(() => changes?.flatMap((part, index) => {
    const before = changes[index - 1];
    return (part.removed || part.added) && !before?.added && !before?.removed ? [index] : [];
  }) ?? [], [changes]);
  useEffect(() => { setCurrent(0); }, [changes]);
  useEffect(() => {
    const pane = preview.current;
    const target = pane?.children[starts[current]] as HTMLElement | undefined;
    if (pane && target) pane.scrollTop = Math.max(0, target.offsetTop - 80);
  }, [starts, current]);
  return (
    <div className="flex-1 min-h-0 flex flex-col text-xs">
      <div className="px-4 py-2 flex items-center flex-wrap gap-3 border-b border-[#2a3142]">
        <span className="text-rose-300">− 原版</span><span className="text-emerald-300">+ 当前 Mod（含未保存修改）</span>
        <span className="text-[#9ca8bb]">
          {error || (changes === null ? '读取中…' : !changes ? '差异过大，请缩小文件后重试。'
            : starts.length ? '忽略 BOM 和换行格式' : '文本一致（忽略 BOM 和换行格式）')}
        </span>
        {starts.length > 0 && <div className="ml-auto flex items-center gap-2">
          <button className="ck3-btn-ghost py-0.5 text-xs" disabled={current === 0}
            onClick={() => setCurrent(current - 1)}>上一处</button>
          <span>{current + 1} / {starts.length}</span>
          <button className="ck3-btn-ghost py-0.5 text-xs" disabled={current === starts.length - 1}
            onClick={() => setCurrent(current + 1)}>下一处</button>
        </div>}
      </div>
      <pre ref={preview} className="relative overflow-auto flex-1 font-mono leading-5 select-text">
        {changes?.map((c, i) => (
          <span key={i} className={'block w-max min-w-full pl-3 ' +
            (c.added ? 'bg-emerald-950 text-emerald-200' : c.removed ? 'bg-rose-950 text-rose-200' : 'text-[#9ca8bb]')}>
            {c.value.replace(/\n$/, '').replace(/^/gm, c.added ? '+ ' : c.removed ? '- ' : '  ')}
          </span>
        ))}
      </pre>
    </div>
  );
}
