import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpenText,
  Crown,
  FilePlus,
  Plus,
  Search,
  Trash2,
  Users,
  Calendar,
} from 'lucide-react';
import type {
  BookmarkCharacter,
  BookmarkData,
  FileTreeNode,
  HistoryCharacter,
  HistoryTitleChange,
  HistoryTitleEntry,
  ModSummary,
} from '@shared/types';
import { useToast } from '../components/ToastContext';
import { normalizeError } from '../utils/ck3Constants';

interface BookmarkHistoryEditorProps {
  activeMod: ModSummary | null;
  onDirtyChange: (dirty: boolean) => void;
  onRegisterSave: (fn: (() => Promise<void>) | null) => void;
  onModChanged: () => void;
}

type SubTab = 'bookmarks' | 'characters' | 'titles';

function collectFiles(nodes: FileTreeNode[], prefix: string): string[] {
  const out: string[] = [];
  for (const n of nodes) {
    const rel = n.relativePath.replace(/\\/g, '/');
    if (n.isDirectory && n.children) out.push(...collectFiles(n.children, prefix));
    else if (!n.isDirectory && rel.startsWith(prefix) && rel.endsWith('.txt')) out.push(rel);
  }
  return out.sort();
}

export const BookmarkHistoryEditor: React.FC<BookmarkHistoryEditorProps> = ({
  activeMod,
  onDirtyChange,
  onRegisterSave,
  onModChanged,
}) => {
  const toast = useToast();
  const [subTab, setSubTab] = useState<SubTab>('bookmarks');

  // File lists
  const [bmFiles, setBmFiles] = useState<string[]>([]);
  const [charFiles, setCharFiles] = useState<string[]>([]);
  const [titleFiles, setTitleFiles] = useState<string[]>([]);

  // Bookmarks state
  const [bmFile, setBmFile] = useState('');
  const [bookmarks, setBookmarks] = useState<BookmarkData[]>([]);
  const [bmHeader, setBmHeader] = useState<Record<string, string>>({});
  const [bmIdx, setBmIdx] = useState(0);

  // History characters state (paginated/searchable)
  const [charFile, setCharFile] = useState('');
  const [chars, setChars] = useState<HistoryCharacter[]>([]);
  const [charHeader, setCharHeader] = useState<Record<string, string>>({});
  const [charTotal, setCharTotal] = useState(0);
  const [charOffset, setCharOffset] = useState(0);
  const [charSearch, setCharSearch] = useState('');
  const [charIdx, setCharIdx] = useState(0);
  const CHAR_LIMIT = 80;

  // History titles state
  const [titleFile, setTitleFile] = useState('');
  const [titleEntries, setTitleEntries] = useState<HistoryTitleEntry[]>([]);
  const [titleHeader, setTitleHeader] = useState<Record<string, string>>({});
  const [titleSearch, setTitleSearch] = useState('');
  const [titleIdx, setTitleIdx] = useState(0);

  const [newFileModal, setNewFileModal] = useState<SubTab | null>(null);
  const [newFileName, setNewFileName] = useState('');

  const scanModFiles = useCallback(async () => {
    if (!activeMod) return;
    try {
      const tree = await window.ck3Api.getModFileTree(activeMod.directoryPath);
      const bms = collectFiles(tree, 'common/bookmarks/');
      const chs = collectFiles(tree, 'history/characters/');
      const tls = collectFiles(tree, 'history/titles/');
      setBmFiles(bms);
      setCharFiles(chs);
      setTitleFiles(tls);
      if (bms.length > 0 && !bms.includes(bmFile)) setBmFile(bms[0]);
      if (chs.length > 0 && !chs.includes(charFile)) setCharFile(chs[0]);
      if (tls.length > 0 && !tls.includes(titleFile)) setTitleFile(tls[0]);
    } catch (err) {
      toast.error('扫描剧本/历史文件失败', normalizeError(err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMod?.directoryPath]);

  useEffect(() => {
    scanModFiles();
  }, [scanModFiles]);

  // Load bookmarks file
  useEffect(() => {
    if (!activeMod || !bmFile || subTab !== 'bookmarks') return;
    window.ck3Api
      .readBookmarks(activeMod.directoryPath, bmFile)
      .then((res) => {
        setBookmarks(res.bookmarks);
        setBmHeader(res.header ?? {});
        setBmIdx(0);
        onDirtyChange(false);
      })
      .catch((err) => toast.error('读取剧本失败', normalizeError(err)));
  }, [activeMod, bmFile, subTab, onDirtyChange, toast]);

  // Load history characters (with search & pagination)
  useEffect(() => {
    if (!activeMod || !charFile || subTab !== 'characters') return;
    const timer = window.setTimeout(() => {
      window.ck3Api
        .readHistoryCharacters(activeMod.directoryPath, charFile, {
          search: charSearch.trim() || undefined,
          offset: charOffset,
          limit: CHAR_LIMIT,
        })
        .then((res) => {
          setChars(res.characters);
          setCharHeader(res.header ?? {});
          setCharTotal(res.totalCount);
          setCharIdx(0);
          onDirtyChange(false);
        })
        .catch((err) => toast.error('读取历史人物失败', normalizeError(err)));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [activeMod, charFile, subTab, charSearch, charOffset, onDirtyChange, toast]);

  // Load history titles
  useEffect(() => {
    if (!activeMod || !titleFile || subTab !== 'titles') return;
    window.ck3Api
      .readHistoryTitles(activeMod.directoryPath, titleFile)
      .then((res) => {
        setTitleEntries(res.entries);
        setTitleHeader(res.header ?? {});
        setTitleIdx(0);
        onDirtyChange(false);
      })
      .catch((err) => toast.error('读取头衔历史失败', normalizeError(err)));
  }, [activeMod, titleFile, subTab, onDirtyChange, toast]);

  const handleSave = useCallback(async () => {
    if (!activeMod) return;
    try {
      if (subTab === 'bookmarks' && bmFile) {
        const res = await window.ck3Api.saveBookmarks({
          modPath: activeMod.directoryPath,
          relativePath: bmFile,
          bookmarks,
          header: bmHeader,
          backup: true,
        });
        toast.success(`已保存 ${res.entryCount} 个剧本`, bmFile);
      } else if (subTab === 'characters' && charFile) {
        const res = await window.ck3Api.saveHistoryCharacters({
          modPath: activeMod.directoryPath,
          relativePath: charFile,
          characters: chars,
          header: charHeader,
          backup: true,
        });
        toast.success(`已保存 ${res.entryCount} 位历史人物`, charFile);
      } else if (subTab === 'titles' && titleFile) {
        const res = await window.ck3Api.saveHistoryTitles({
          modPath: activeMod.directoryPath,
          relativePath: titleFile,
          entries: titleEntries,
          header: titleHeader,
          backup: true,
        });
        toast.success(`已保存 ${res.entryCount} 条头衔历史`, titleFile);
      }
      onDirtyChange(false);
      onModChanged();
    } catch (err) {
      toast.error('保存失败', normalizeError(err));
    }
  }, [
    activeMod,
    subTab,
    bmFile,
    bookmarks,
    bmHeader,
    charFile,
    chars,
    charHeader,
    titleFile,
    titleEntries,
    titleHeader,
    onDirtyChange,
    onModChanged,
    toast,
  ]);

  useEffect(() => {
    const canSave =
      !!activeMod &&
      ((subTab === 'bookmarks' && !!bmFile) ||
        (subTab === 'characters' && !!charFile) ||
        (subTab === 'titles' && !!titleFile));
    onRegisterSave(canSave ? handleSave : null);
    return () => onRegisterSave(null);
  }, [activeMod, subTab, bmFile, charFile, titleFile, handleSave, onRegisterSave]);

  const handleCreateFile = async () => {
    if (!activeMod || !newFileModal || !newFileName.trim()) return;
    const clean = newFileName.trim().endsWith('.txt')
      ? newFileName.trim()
      : `${newFileName.trim()}.txt`;
    try {
      if (newFileModal === 'bookmarks') {
        const rel = `common/bookmarks/bookmarks/${clean}`;
        await window.ck3Api.saveBookmarks({
          modPath: activeMod.directoryPath,
          relativePath: rel,
          bookmarks: [
            {
              id: 'bm_custom_867',
              startDate: '867.1.1',
              isPlayable: true,
              group: 'bm_group_867',
              characters: [
                {
                  id: 'bookmark_hero',
                  name: 'bookmark_hero',
                  historyId: 100001,
                  title: 'k_custom_kingdom',
                  culture: 'han',
                  religion: 'confucianism',
                  government: 'feudal_government',
                  difficulty: 'BOOKMARK_CHARACTER_DIFFICULTY_EASY',
                  position: [640, 420],
                },
              ],
            },
          ],
        });
        await scanModFiles();
        setBmFile(rel);
      } else if (newFileModal === 'characters') {
        const rel = `history/characters/${clean}`;
        await window.ck3Api.saveHistoryCharacters({
          modPath: activeMod.directoryPath,
          relativePath: rel,
          characters: [
            {
              id: '100001',
              name: 'CustomRuler',
              culture: 'han',
              religion: 'confucianism',
              traits: ['brave'],
              dateEvents: [{ date: '840.1.1', rawContent: 'birth = yes' }],
            },
          ],
        });
        await scanModFiles();
        setCharFile(rel);
      } else {
        const rel = `history/titles/${clean}`;
        await window.ck3Api.saveHistoryTitles({
          modPath: activeMod.directoryPath,
          relativePath: rel,
          entries: [
            {
              titleId: 'k_custom_kingdom',
              changes: [
                {
                  date: '867.1.1',
                  holder: '100001',
                  government: 'feudal_government',
                },
              ],
            },
          ],
        });
        await scanModFiles();
        setTitleFile(rel);
      }
      setNewFileModal(null);
      onModChanged();
      toast.success('已创建文件', clean);
    } catch (err) {
      toast.error('创建失败', normalizeError(err));
    }
  };

  if (!activeMod) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#8a94a6]">
        请先在「Mod 总览」或顶部栏选择一个 Mod。
      </div>
    );
  }

  const currentBm = bookmarks[bmIdx] ?? null;
  const currentChar = chars[charIdx] ?? null;
  const currentTitle = titleEntries[titleIdx] ?? null;

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#0f1117]">
      {/* Sub-tab header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#2a3142] bg-[#141821] shrink-0">
        <div className="flex items-center gap-1.5 bg-[#0f1117] p-1 rounded-lg border border-[#2a3142]">
          {(
            [
              ['bookmarks', '剧本 (bookmarks)', BookOpenText],
              ['characters', '历史人物 (history/characters)', Users],
              ['titles', '头衔历史 (history/titles)', Crown],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                subTab === id
                  ? 'bg-[#d4af37]/20 text-[#e8c962] border border-[#d4af37]/40'
                  : 'text-[#9aa3b2] hover:text-[#e8e2d5] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setNewFileName(
              subTab === 'bookmarks'
                ? '01_custom_bookmarks.txt'
                : subTab === 'characters'
                ? 'custom_characters.txt'
                : '01_custom_titles.txt'
            );
            setNewFileModal(subTab);
          }}
          className="ck3-btn-secondary text-xs py-1.5"
        >
          <FilePlus className="w-3.5 h-3.5 text-[#d4af37]" /> 新建文件
        </button>
      </div>

      {/* BOOKMARKS SUB-TAB */}
      {subTab === 'bookmarks' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className="w-64 shrink-0 border-r border-[#2a3142] bg-[#141821] flex flex-col">
            <div className="p-3 border-b border-[#2a3142] space-y-2">
              <select
                className="ck3-select w-full text-xs font-mono"
                value={bmFile}
                onChange={(e) => setBmFile(e.target.value)}
              >
                {bmFiles.length === 0 && <option value="">（暂无剧本文件）</option>}
                {bmFiles.map((f) => (
                  <option key={f} value={f}>
                    {f.split('/').pop()}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!bmFile}
                onClick={() => {
                  const next: BookmarkData = {
                    id: `bm_new_${bookmarks.length + 1}`,
                    startDate: '867.1.1',
                    isPlayable: true,
                    characters: [],
                  };
                  setBookmarks((p) => [...p, next]);
                  setBmIdx(bookmarks.length);
                  onDirtyChange(true);
                }}
                className="ck3-btn-gold text-[11px] py-1 w-full"
              >
                <Plus className="w-3 h-3" /> 新建剧本
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {bookmarks.map((bm, i) => (
                <button
                  key={`${bm.id}-${i}`}
                  type="button"
                  onClick={() => setBmIdx(i)}
                  className={`w-full text-left p-2 rounded-lg border ${
                    i === bmIdx
                      ? 'bg-[#d4af37]/15 border-[#d4af37]/45'
                      : 'border-transparent hover:bg-[#1c2230]'
                  }`}
                >
                  <div className="text-xs font-mono text-[#e8e2d5] truncate">{bm.id}</div>
                  <div className="text-[10px] text-[#7c879c]">
                    {bm.startDate} · {bm.characters.length} 角色
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="flex-1 overflow-y-auto p-5">
            {!currentBm ? (
              <div className="h-full flex items-center justify-center text-xs text-[#6d778a]">
                请选择或新建剧本文件
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-4">
                <div className="ck3-panel p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="ck3-section-title">剧本信息</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setBookmarks((p) => p.filter((_, i) => i !== bmIdx));
                        setBmIdx((i) => Math.max(0, i - 1));
                        onDirtyChange(true);
                      }}
                      className="ck3-btn-danger text-xs py-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 删除剧本
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="ck3-label">剧本 ID</label>
                      <input
                        type="text"
                        className="ck3-input font-mono text-xs"
                        value={currentBm.id}
                        onChange={(e) => {
                          setBookmarks((p) =>
                            p.map((b, i) => (i === bmIdx ? { ...b, id: e.target.value } : b))
                          );
                          onDirtyChange(true);
                        }}
                      />
                    </div>
                    <div>
                      <label className="ck3-label">开始日期 (start_date)</label>
                      <input
                        type="text"
                        className="ck3-input font-mono text-xs"
                        value={currentBm.startDate}
                        onChange={(e) => {
                          setBookmarks((p) =>
                            p.map((b, i) =>
                              i === bmIdx ? { ...b, startDate: e.target.value } : b
                            )
                          );
                          onDirtyChange(true);
                        }}
                      />
                    </div>
                    <div>
                      <label className="ck3-label">分组 (group)</label>
                      <input
                        type="text"
                        className="ck3-input font-mono text-xs"
                        value={currentBm.group ?? ''}
                        onChange={(e) => {
                          setBookmarks((p) =>
                            p.map((b, i) => (i === bmIdx ? { ...b, group: e.target.value } : b))
                          );
                          onDirtyChange(true);
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <label className="inline-flex items-center gap-2 text-xs text-[#c5ccd8]">
                      <input
                        type="checkbox"
                        className="accent-[#d4af37]"
                        checked={!!currentBm.isPlayable}
                        onChange={(e) => {
                          setBookmarks((p) =>
                            p.map((b, i) =>
                              i === bmIdx ? { ...b, isPlayable: e.target.checked } : b
                            )
                          );
                          onDirtyChange(true);
                        }}
                      />
                      可游玩 (is_playable = yes)
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-[#c5ccd8]">
                      <input
                        type="checkbox"
                        className="accent-[#d4af37]"
                        checked={!!currentBm.recommended}
                        onChange={(e) => {
                          setBookmarks((p) =>
                            p.map((b, i) =>
                              i === bmIdx ? { ...b, recommended: e.target.checked } : b
                            )
                          );
                          onDirtyChange(true);
                        }}
                      />
                      推荐 (recommended)
                    </label>
                  </div>
                </div>

                {/* Bookmark characters */}
                <div className="ck3-panel p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="ck3-section-title">登场推荐角色 ({currentBm.characters.length})</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const ch: BookmarkCharacter = {
                          id: `bm_char_${currentBm.characters.length + 1}`,
                          name: `bm_char_${currentBm.characters.length + 1}`,
                          historyId: '',
                          title: '',
                          culture: '',
                          religion: '',
                          government: 'feudal_government',
                          difficulty: 'BOOKMARK_CHARACTER_DIFFICULTY_MEDIUM',
                          position: [500, 400],
                        };
                        setBookmarks((p) =>
                          p.map((b, i) =>
                            i === bmIdx ? { ...b, characters: [...b.characters, ch] } : b
                          )
                        );
                        onDirtyChange(true);
                      }}
                      className="ck3-btn-gold text-[11px] py-1"
                    >
                      <Plus className="w-3 h-3" /> 添加角色
                    </button>
                  </div>

                  {currentBm.characters.map((ch, ci) => {
                    const updateCh = (patch: Partial<BookmarkCharacter>) => {
                      setBookmarks((p) =>
                        p.map((b, i) =>
                          i === bmIdx
                            ? {
                                ...b,
                                characters: b.characters.map((c, j) =>
                                  j === ci ? { ...c, ...patch } : c
                                ),
                              }
                            : b
                        )
                      );
                      onDirtyChange(true);
                    };
                    return (
                      <div
                        key={ci}
                        className="rounded-lg border border-[#2a3142] bg-[#11151e] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="ck3-badge-gold font-mono">{ch.name || ch.id}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setBookmarks((p) =>
                                p.map((b, i) =>
                                  i === bmIdx
                                    ? { ...b, characters: b.characters.filter((_, j) => j !== ci) }
                                    : b
                                )
                              );
                              onDirtyChange(true);
                            }}
                            className="ck3-btn-ghost p-1 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] text-[#7c879c]">name</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.name}
                              onChange={(e) => updateCh({ name: e.target.value, id: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">history_id</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.historyId ?? ''}
                              onChange={(e) => updateCh({ historyId: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">title</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.title ?? ''}
                              onChange={(e) => updateCh({ title: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">culture</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.culture ?? ''}
                              onChange={(e) => updateCh({ culture: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">religion</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.religion ?? ''}
                              onChange={(e) => updateCh({ religion: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">government</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.government ?? ''}
                              onChange={(e) => updateCh({ government: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">difficulty</label>
                            <input
                              type="text"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.difficulty ?? ''}
                              onChange={(e) => updateCh({ difficulty: e.target.value })}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">position X</label>
                            <input
                              type="number"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.position?.[0] ?? ''}
                              onChange={(e) =>
                                updateCh({
                                  position: [Number(e.target.value) || 0, ch.position?.[1] ?? 0],
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[#7c879c]">position Y</label>
                            <input
                              type="number"
                              className="ck3-input font-mono text-xs py-1"
                              value={ch.position?.[1] ?? ''}
                              onChange={(e) =>
                                updateCh({
                                  position: [ch.position?.[0] ?? 0, Number(e.target.value) || 0],
                                })
                              }
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* HISTORY CHARACTERS SUB-TAB */}
      {subTab === 'characters' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className="w-72 shrink-0 border-r border-[#2a3142] bg-[#141821] flex flex-col">
            <div className="p-3 border-b border-[#2a3142] space-y-2">
              <select
                className="ck3-select w-full text-xs font-mono"
                value={charFile}
                onChange={(e) => {
                  setCharFile(e.target.value);
                  setCharOffset(0);
                }}
              >
                {charFiles.length === 0 && <option value="">（暂无人物历史文件）</option>}
                {charFiles.map((f) => (
                  <option key={f} value={f}>
                    {f.split('/').pop()}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  className="ck3-input pl-7 py-1 text-xs"
                  placeholder="按 ID / 姓名 / 文化搜索..."
                  value={charSearch}
                  onChange={(e) => {
                    setCharSearch(e.target.value);
                    setCharOffset(0);
                  }}
                />
              </div>
              <button
                type="button"
                disabled={!charFile}
                onClick={() => {
                  const newChar: HistoryCharacter = {
                    id: String(900000 + chars.length + 1),
                    name: 'NewCharacter',
                    traits: [],
                    dateEvents: [{ date: '850.1.1', rawContent: 'birth = yes' }],
                  };
                  setChars((p) => [...p, newChar]);
                  setCharIdx(chars.length);
                  onDirtyChange(true);
                }}
                className="ck3-btn-gold text-[11px] py-1 w-full"
              >
                <Plus className="w-3 h-3" /> 新建人物
              </button>
              <div className="flex items-center justify-between text-[10px] font-mono text-[#7c879c]">
                <span>共 {charTotal} 位</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={charOffset === 0}
                    onClick={() => setCharOffset((o) => Math.max(0, o - CHAR_LIMIT))}
                    className="ck3-btn-ghost px-1.5 py-0.5 text-[10px]"
                  >
                    上一页
                  </button>
                  <button
                    type="button"
                    disabled={charOffset + CHAR_LIMIT >= charTotal}
                    onClick={() => setCharOffset((o) => o + CHAR_LIMIT)}
                    className="ck3-btn-ghost px-1.5 py-0.5 text-[10px]"
                  >
                    下一页
                  </button>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
              {chars.map((c, i) => (
                <button
                  key={`${c.id}-${i}`}
                  type="button"
                  onClick={() => setCharIdx(i)}
                  className={`w-full text-left p-2 rounded border ${
                    i === charIdx
                      ? 'bg-[#d4af37]/15 border-[#d4af37]/45'
                      : 'border-transparent hover:bg-[#1c2230]'
                  }`}
                >
                  <div className="text-xs font-medium text-[#e8e2d5] truncate">
                    {c.name || '(未命名)'}
                  </div>
                  <div className="text-[10px] font-mono text-[#7c879c] truncate">
                    ID: {c.id} · {c.culture || '-'} / {c.religion || '-'}
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="flex-1 overflow-y-auto p-5">
            {!currentChar ? (
              <div className="h-full flex items-center justify-center text-xs text-[#6d778a]">
                请选择或新建历史人物
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-4">
                <div className="ck3-panel p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="ck3-section-title">
                      人物资料 — <span className="font-mono">{currentChar.id}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setChars((p) => p.filter((_, i) => i !== charIdx));
                        setCharIdx((i) => Math.max(0, i - 1));
                        onDirtyChange(true);
                      }}
                      className="ck3-btn-danger text-xs py-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 删除
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {(
                      [
                        ['id', '人物 ID'],
                        ['name', '姓名 (name)'],
                        ['dynasty', '宗族 (dynasty)'],
                        ['dynastyHouse', '家族 (dynasty_house)'],
                        ['culture', '文化 (culture)'],
                        ['religion', '信仰/宗教 (religion)'],
                        ['father', '父亲 ID (father)'],
                        ['mother', '母亲 ID (mother)'],
                        ['dna', 'DNA ID'],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field}>
                        <label className="ck3-label">{label}</label>
                        <input
                          type="text"
                          className="ck3-input font-mono text-xs"
                          value={(currentChar[field] as string) ?? ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            setChars((p) =>
                              p.map((c, i) => (i === charIdx ? { ...c, [field]: v } : c))
                            );
                            onDirtyChange(true);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#c5ccd8]">
                    <input
                      type="checkbox"
                      className="accent-[#d4af37]"
                      checked={!!currentChar.female}
                      onChange={(e) => {
                        setChars((p) =>
                          p.map((c, i) =>
                            i === charIdx ? { ...c, female: e.target.checked } : c
                          )
                        );
                        onDirtyChange(true);
                      }}
                    />
                    女性 (female = yes)
                  </label>
                </div>

                {/* Dated blocks */}
                <div className="ck3-panel p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="ck3-section-title">
                      <Calendar className="w-3.5 h-3.5" /> 历史时间轴事件块
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setChars((p) =>
                          p.map((c, i) =>
                            i === charIdx
                              ? {
                                  ...c,
                                  dateEvents: [
                                    ...c.dateEvents,
                                    { date: '867.1.1', rawContent: 'birth = yes' },
                                  ],
                                }
                              : c
                          )
                        );
                        onDirtyChange(true);
                      }}
                      className="ck3-btn-secondary text-xs py-1"
                    >
                      <Plus className="w-3 h-3" /> 添加日期块
                    </button>
                  </div>
                  {currentChar.dateEvents.map((ev, ei) => (
                    <div
                      key={ei}
                      className="rounded border border-[#2a3142] bg-[#11151e] p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          className="ck3-input font-mono text-xs w-40 py-1"
                          value={ev.date}
                          onChange={(e) => {
                            setChars((p) =>
                              p.map((c, i) =>
                                i === charIdx
                                  ? {
                                      ...c,
                                      dateEvents: c.dateEvents.map((d, j) =>
                                        j === ei ? { ...d, date: e.target.value } : d
                                      ),
                                    }
                                  : c
                              )
                            );
                            onDirtyChange(true);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setChars((p) =>
                              p.map((c, i) =>
                                i === charIdx
                                  ? {
                                      ...c,
                                      dateEvents: c.dateEvents.filter((_, j) => j !== ei),
                                    }
                                  : c
                              )
                            );
                            onDirtyChange(true);
                          }}
                          className="ck3-btn-ghost p-1 ml-auto hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        className="ck3-textarea"
                        value={ev.rawContent}
                        onChange={(e) => {
                          setChars((p) =>
                            p.map((c, i) =>
                              i === charIdx
                                ? {
                                    ...c,
                                    dateEvents: c.dateEvents.map((d, j) =>
                                      j === ei ? { ...d, rawContent: e.target.value } : d
                                    ),
                                  }
                                : c
                            )
                          );
                          onDirtyChange(true);
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* HISTORY TITLES SUB-TAB */}
      {subTab === 'titles' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className="w-72 shrink-0 border-r border-[#2a3142] bg-[#141821] flex flex-col">
            <div className="p-3 border-b border-[#2a3142] space-y-2">
              <select
                className="ck3-select w-full text-xs font-mono"
                value={titleFile}
                onChange={(e) => setTitleFile(e.target.value)}
              >
                {titleFiles.length === 0 && <option value="">（暂无头衔历史文件）</option>}
                {titleFiles.map((f) => (
                  <option key={f} value={f}>
                    {f.split('/').pop()}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6b7588] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  className="ck3-input pl-7 py-1 text-xs"
                  placeholder="筛选头衔 ID..."
                  value={titleSearch}
                  onChange={(e) => setTitleSearch(e.target.value)}
                />
              </div>
              <button
                type="button"
                disabled={!titleFile}
                onClick={() => {
                  const entry: HistoryTitleEntry = {
                    titleId: `k_new_title_${titleEntries.length + 1}`,
                    changes: [{ date: '867.1.1', holder: '100001' }],
                  };
                  setTitleEntries((p) => [...p, entry]);
                  setTitleIdx(titleEntries.length);
                  onDirtyChange(true);
                }}
                className="ck3-btn-gold text-[11px] py-1 w-full"
              >
                <Plus className="w-3 h-3" /> 新建头衔历史
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
              {titleEntries.map((t, i) => {
                if (
                  titleSearch.trim() &&
                  !t.titleId.toLowerCase().includes(titleSearch.trim().toLowerCase())
                ) {
                  return null;
                }
                return (
                  <button
                    key={`${t.titleId}-${i}`}
                    type="button"
                    onClick={() => setTitleIdx(i)}
                    className={`w-full text-left p-2 rounded border ${
                      i === titleIdx
                        ? 'bg-[#d4af37]/15 border-[#d4af37]/45'
                        : 'border-transparent hover:bg-[#1c2230]'
                    }`}
                  >
                    <div className="text-xs font-mono text-[#e8e2d5] truncate">{t.titleId}</div>
                    <div className="text-[10px] text-[#7c879c]">{t.changes.length} 条变更</div>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="flex-1 overflow-y-auto p-5">
            {!currentTitle ? (
              <div className="h-full flex items-center justify-center text-xs text-[#6d778a]">
                请选择或新建头衔历史条目
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-4">
                <div className="ck3-panel p-4 flex items-center justify-between gap-3">
                  <div className="flex-1">
                    <label className="ck3-label">头衔 ID</label>
                    <input
                      type="text"
                      className="ck3-input font-mono text-xs"
                      value={currentTitle.titleId}
                      onChange={(e) => {
                        setTitleEntries((p) =>
                          p.map((t, i) =>
                            i === titleIdx ? { ...t, titleId: e.target.value } : t
                          )
                        );
                        onDirtyChange(true);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTitleEntries((p) => p.filter((_, i) => i !== titleIdx));
                      setTitleIdx((i) => Math.max(0, i - 1));
                      onDirtyChange(true);
                    }}
                    className="ck3-btn-danger text-xs mt-4"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>
                </div>

                <div className="ck3-panel p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="ck3-section-title">持有者与政体时间线</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const ch: HistoryTitleChange = {
                          date: '867.1.1',
                          holder: '',
                          liege: '',
                          government: '',
                        };
                        setTitleEntries((p) =>
                          p.map((t, i) =>
                            i === titleIdx ? { ...t, changes: [...t.changes, ch] } : t
                          )
                        );
                        onDirtyChange(true);
                      }}
                      className="ck3-btn-gold text-[11px] py-1"
                    >
                      <Plus className="w-3 h-3" /> 添加变更
                    </button>
                  </div>
                  {currentTitle.changes.map((ch, ci) => {
                    const updateChange = (patch: Partial<HistoryTitleChange>) => {
                      setTitleEntries((p) =>
                        p.map((t, i) =>
                          i === titleIdx
                            ? {
                                ...t,
                                changes: t.changes.map((x, j) =>
                                  j === ci ? { ...x, ...patch } : x
                                ),
                              }
                            : t
                        )
                      );
                      onDirtyChange(true);
                    };
                    return (
                      <div
                        key={ci}
                        className="rounded border border-[#2a3142] bg-[#11151e] p-3 grid grid-cols-1 md:grid-cols-[130px_1fr_1fr_1fr_auto] gap-2 items-end"
                      >
                        <div>
                          <label className="text-[10px] text-[#7c879c]">日期</label>
                          <input
                            type="text"
                            className="ck3-input font-mono text-xs py-1"
                            value={ch.date}
                            onChange={(e) => updateChange({ date: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-[#7c879c]">holder</label>
                          <input
                            type="text"
                            className="ck3-input font-mono text-xs py-1"
                            value={ch.holder ?? ''}
                            onChange={(e) => updateChange({ holder: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-[#7c879c]">liege</label>
                          <input
                            type="text"
                            className="ck3-input font-mono text-xs py-1"
                            value={ch.liege ?? ''}
                            onChange={(e) => updateChange({ liege: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-[#7c879c]">government</label>
                          <input
                            type="text"
                            className="ck3-input font-mono text-xs py-1"
                            value={ch.government ?? ''}
                            onChange={(e) => updateChange({ government: e.target.value })}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTitleEntries((p) =>
                              p.map((t, i) =>
                                i === titleIdx
                                  ? { ...t, changes: t.changes.filter((_, j) => j !== ci) }
                                  : t
                              )
                            );
                            onDirtyChange(true);
                          }}
                          className="ck3-btn-ghost p-1.5 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {newFileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="ck3-panel w-full max-w-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#e8e2d5]">
              新建
              {newFileModal === 'bookmarks'
                ? '剧本文件 (common/bookmarks/bookmarks/)'
                : newFileModal === 'characters'
                ? '历史人物文件 (history/characters/)'
                : '头衔历史文件 (history/titles/)'}
            </h3>
            <input
              type="text"
              className="ck3-input font-mono text-xs"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFileModal(null)}
                className="ck3-btn-secondary text-xs"
              >
                取消
              </button>
              <button type="button" onClick={handleCreateFile} className="ck3-btn-gold text-xs">
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
