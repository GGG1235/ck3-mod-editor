import assert from 'node:assert/strict';
import { it } from 'node:test';
import React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import App from '../src/renderer/App';
import { ToastProvider } from '../src/renderer/components/ToastContext';
import { ModelStudioView } from '../src/renderer/views/ModelStudioView';
import { TopBar } from '../src/renderer/components/TopBar';

function label(node: ReactTestInstance): string {
  return node.children.map(c => typeof c === 'string' ? c : label(c)).join('');
}

it('keeps the editor open, guards unsaved changes and clears studio data when switching mods', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const mods = ['A', 'B'].map(id => ({ id, name: id, directoryPath: 'mod/' + id, entityCounts: {}, descriptor: { tags: [] } }));
  const settings = { modsDirectory: 'mod', recentModIds: [] };
  let confirmed = false;
  let saves = 0;
  const api = {
    getSettings: async () => settings,
    updateSettings: async () => settings,
    listMods: async () => mods,
    validateCk3Path: async () => null,
    getModFileTree: async () => [{ name: 'test.txt', relativePath: 'test.txt', isDirectory: false }],
    readFile: async () => ({ content: 'test = { }', hasBom: true }),
    validateContent: async () => [],
    listModelFiles: async ({ modPath, kind, offset = 0, limit }: { modPath: string; kind: string; offset?: number; limit: number }) => {
      if (kind !== 'dna' || modPath !== 'mod/A') return [];
      return Array.from({ length: 151 }, (_, i) => {
        const name = i === 150 ? 'dataA.txt' : 'file-' + i + '.txt';
        return { name, relativePath: 'common/dna_data/' + name, source: 'mod', kind, size: 50 };
      }).slice(offset, offset + limit);
    },
    readDnaFile: async () => ({ relativePath: 'common/dna_data/dataA.txt', source: 'mod',
      entries: [{ id: 'person_A', genes: [] }], issues: [], header: {} }),
    saveDnaFile: async () => { saves++; },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    ck3Api: api, setTimeout, clearTimeout, confirm: () => confirmed,
    addEventListener() {}, removeEventListener() {},
  } });
  let editor: ReactTestRenderer;
  t.after(() => {
    act(() => editor?.unmount());
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  await act(async () => {
    editor = create(React.createElement(ToastProvider, { children: React.createElement(App) }));
  });
  const buttons = (match: string) => editor.root.findAllByType('button').filter(b => label(b).includes(match));
  const click = async (match: string) => act(async () => { await buttons(match)[0].props.onClick(); });
  const select = async (mod: string) => act(async () => { await editor.root.findByType(TopBar).props.onSelectMod(mod); });
  await click('源码与原版');
  await act(async () => { editor.root.findByProps({ title: 'test.txt' }).props.onClick(); });
  const text = () => editor.root.findByType('textarea');
  assert.equal(text().props.value, 'test = { }');
  await act(async () => { text().props.onChange({ target: { value: 'test = { abc = yes }' } }); });
  await select('B');
  await click('3D 模型与 DNA');
  assert.equal(text().props.value, 'test = { abc = yes }');
  assert.equal(editor!.root.findByType(TopBar).props.activeMod.id, 'A');
  confirmed = true;
  await click('3D 模型与 DNA');
  await click('人物基因 DNA');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 230)); });
  assert.equal(buttons('dataA.txt').length, 0);
  await click('下一页');
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 230)); });
  await click('dataA.txt');
  assert.equal(buttons('保存 DNA').length, 1);
  assert.equal(editor!.root.findByType(TopBar).props.canSave, false);
  await act(async () => {
    editor.root.findByProps({ value: 'person_A' }).props.onChange({ target: { value: 'new_id' } });
  });
  assert.equal(editor!.root.findByType(TopBar).props.canSave, true);
  confirmed = false;
  await select('B');
  assert.equal(editor!.root.findByType(ModelStudioView).props.modPath, 'mod/A');
  confirmed = true;
  await select('B');
  assert.equal(editor!.root.findByType(ModelStudioView).props.modPath, 'mod/B');
  assert.equal(buttons('保存 DNA').length, 0);
  assert.equal(editor!.root.findByType(TopBar).props.canSave, false);
  assert.equal(saves, 0);
});
