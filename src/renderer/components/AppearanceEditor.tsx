import React, { useMemo, useState } from 'react';
import { CopyPlus, Plus, Trash2 } from 'lucide-react';
import { cloneEthnicity, keySpan, patchText, readAppearance } from '../utils/appearance';

export interface EthnicityClone { original: string; id: string }

interface Props {
  text: string;
  culture: boolean;
  onEdit?: (text: string) => void;
  onClone?: (path: string, text: string, clone: EthnicityClone) => Promise<void>;
  binding?: EthnicityClone;
}

const names: Record<string, string> = {
  ethnicities: '族群分布', skin_color: '肤色', hair_color: '发色', eye_color: '瞳色',
  complexion: '肤质', gene_eye_angle: '眼角', gene_bs_cheek_width: '脸颊宽度',
  gene_mouth_width: '嘴宽', gene_hair_type: '发质', gene_jaw_width: '下颌宽度',
};

function Token({ value, label, numeric, onChange, disabled }: {
  value: string; label: string; numeric?: boolean; disabled: boolean; onChange: (value: string) => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  return (
    <input aria-label={label} title={label + ' · ' + value} disabled={disabled}
      className={'ck3-input min-w-0 py-1 px-2 text-[11px] font-mono ' + (pending !== null ? 'border-amber-500' : '')}
      value={pending ?? value}
      onChange={event => {
        const next = event.target.value;
        const valid = numeric ? /^(?:\d+(?:\.\d*)?|\.\d+|@[\w.]+)$/.test(next) : /^@?[\w.-]+$/.test(next);
        if (valid) { setPending(null); onChange(next); }
        else setPending(next);
      }}
      onBlur={() => setPending(null)}
    />
  );
}

export const AppearanceEditor: React.FC<Props> = ({ text, culture, onEdit, onClone, binding }) => {
  const { ast, errors, definitions } = useMemo(() => readAppearance(text, culture), [text, culture]);
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState('');
  const [cloneId, setCloneId] = useState('');
  const [error, setError] = useState('');
  const selected = definitions[index];
  if (errors.length || !selected) {
    return <p className="p-5 text-sm text-amber-300">没有可展示的定义，或脚本有语法错误。请切换到源码查看。</p>;
  }
  const groups = selected.groups.filter(({ field }) =>
    (field.key + (names[field.key] ?? '')).toLowerCase().includes(query.trim().toLowerCase()));
  const edit = (span: { startOffset: number; endOffset: number; quoted?: boolean }, value: string) =>
    onEdit?.(patchText(ast.source, span, span.quoted ? '"' + value + '"' : value));
  const clone = async () => {
    try {
      const id = cloneId.trim();
      await onClone?.('common/ethnicities/zz_' + id + '.txt', cloneEthnicity(text, index, id),
        { original: selected.def.key, id });
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#11151d] text-xs">
      <div className="sticky top-0 z-10 bg-[#171b24] border-b border-[#303848] px-4 py-3 space-y-2">
        <div className="flex gap-3 items-center">
          <label className="text-[#d4af37] shrink-0">{culture ? '文化' : '族群'}</label>
          <select aria-label="选择定义" className="ck3-select min-w-0 flex-1 font-mono text-xs" value={index}
            onChange={e => { setIndex(Number(e.target.value)); setQuery(''); setError(''); }}>
            {definitions.map(({ def }, i) => <option value={i} key={i}>{def.key}</option>)}
          </select>
          {!culture && <input className="ck3-input max-w-56 text-xs" placeholder="筛选基因名或中文标签"
            value={query} onChange={e => setQuery(e.target.value)} />}
          <span className="ck3-badge-slate">{onEdit ? '编辑 Mod' : '原版只读'}</span>
        </div>
        {selected.meta.length > 0 && <div className="flex items-center gap-2">
          {selected.meta.map((f, i) => <label key={i} className="flex items-center gap-2 text-[#9aa3b2] min-w-0">
            {f.key}<Token label={f.key} value={f.value.value} disabled={!onEdit} onChange={v => edit(f.value, v)} />
          </label>)}
        </div>}
        {!culture && onClone && <div className="flex items-center gap-2 flex-wrap">
          <input className="ck3-input text-xs max-w-56" placeholder="独立族群 ID，例如 my_han"
            value={cloneId} onChange={e => { setCloneId(e.target.value); setError(''); }} />
          <button className="ck3-btn-secondary text-xs py-1 shrink-0" disabled={!cloneId.trim()} onClick={clone}>
            <CopyPlus className="w-3.5 h-3.5" />另存为独立族群
          </button>
          <span className={error ? 'text-amber-300' : 'text-[#a1abbb]'}>{error || '只改某一文化时，建议使用独立族群。'}</span>
        </div>}
      </div>
      <div className="p-4 space-y-3">
        <p className="text-[#a2aec0] leading-relaxed">
          {culture ? '每一行关联一个族群。修改当前文化对应的行，其他文化的引用会保持原样。'
            : '数值区间和颜色坐标通常为 0–1。@ 开头的是脚本变量，可直接替换成数值。'}
          {' '}占比按本组权重计算，不含继承模板。
        </p>
        {!groups.length && <p className="text-[#c6a95e]">没有匹配的权重组，请查看源码或继承模板。</p>}
        {groups.map(({ field, rows }, groupIndex) => {
          const weights = rows.map(r => Number(ast.variables[r.field.key] ?? r.field.key));
          const sum = weights.reduce((a, b) => a + b, 0);
          const color = rows.some(row => row.values.length === 4);
          return (
            <section className="ck3-panel px-3 py-3 space-y-2 overflow-x-auto" key={groupIndex}>
              <div className="flex items-center gap-3">
                <strong className="text-[#e8c962]">{names[field.key]}</strong>
                <span className="font-mono text-[#bcc8da]">{field.key}</span>
                <span className="ml-auto text-[#9aa3b2]">总权重 {Number.isFinite(sum) ? +sum.toFixed(4) : '含变量'}</span>
              </div>
              <div className="min-w-[510px] space-y-1.5">
                <div className="flex gap-2 text-[#9ca8bb] text-[11px]">
                  <span className="w-20">权重</span><span className="w-14">占比</span>
                  {color ? ['X 起点', 'Y 起点', 'X 终点', 'Y 终点'].map(t => <span className="flex-1" key={t}>{t}</span>)
                    : <><span className="flex-[2]">{culture ? '族群 ID' : '基因模板'}</span>
                    {!culture && <><span className="flex-1">下限</span><span className="flex-1">上限</span></>}</>}
                  {onEdit && <span className="w-12" />}
                </div>
                {rows.map(({ field: item, target, values }, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-20">
                      <Token numeric label="权重" value={item.key} disabled={!onEdit} onChange={v => edit(keySpan(item), v)} />
                    </div>
                    <span className="w-14 text-[#a4b4c9] tabular-nums">{sum > 0 ? +(weights[i] * 100 / sum).toFixed(1) + '%' : '—'}</span>
                    {target && <div className="flex-[2] min-w-0 flex gap-2">
                      <Token label={culture ? '族群 ID' : '基因模板'} value={target.value} disabled={!onEdit} onChange={v => edit(target, v)} />
                      {culture && onEdit && binding && target.value === binding.original &&
                        <button className="ck3-btn-secondary shrink-0 text-xs py-0.5 text-[#e8c962]"
                          title={'将 ' + selected.def.key + ' 的这一行改为 ' + binding.id}
                          onClick={() => edit(target, binding.id)}>使用新族群</button>}
                    </div>}
                    {values.map((val, j) => (
                      <div key={j} className="flex-1 min-w-0" title={ast.variables[val.value]}>
                        <Token numeric label={color ? '坐标 ' + (j + 1) : j ? '上限' : '下限'}
                          value={val.value} disabled={!onEdit} onChange={v => edit(val, v)} />
                      </div>
                    ))}
                    {onEdit && <div className="flex w-12">
                      <button className="ck3-btn-ghost p-1" title="复制权重行" onClick={() => {
                        const row = ast.source.slice(item.startOffset, item.endOffset);
                        edit(item, row + '\n\t\t' + row);
                      }}><Plus className="w-4 h-4" /></button>
                      <button className="ck3-btn-ghost p-1 text-rose-300" title="删除权重行"
                        disabled={rows.length <= 1} onClick={() => edit(item, '')}><Trash2 className="w-4 h-4" /></button>
                    </div>}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
