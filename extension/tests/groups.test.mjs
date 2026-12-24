import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, extensions, findEntries, initialGroups, nameError, setMembership } from '../groups.mjs';

const items = [
  ['a', 'AI Assistant'],
  ['b', 'React Developer Tools'],
  ['c', 'Japanese Reader'],
  ['d', '日本語 AI Dictionary'],
  ['e', 'Mail Reader'],
  ['f', 'Tab Sets']
].map(([id, name]) => ({ id, name, type: 'extension', enabled: id !== 'c' }));

test('includes disabled tools, excludes itself and non-extensions', () => {
  const list = extensions([...items, { id: 'extra', type: 'theme' }], 'a');
  assert.equal(list.length, 5);
  assert.ok(list.some(item => !item.enabled));
  assert.ok(list.every(i => i.id !== 'a' && i.type === 'extension'));
});

test('starter groups recognize whole names and let a tool match twice', () => {
  assert.deepEqual(initialGroups(items).map(g => g.members), [['a','d'], ['b'], ['c','d']]);
});

test('a starter group is only suggested when something belongs in it', () => {
  assert.deepEqual(initialGroups(items.slice(1, 3)).map(g => g.id), ['web', 'ja']);
  assert.deepEqual(initialGroups(items.slice(4)), []);
});

test('assigning one extension preserves other members and manual removals', () => {
  const groups = initialGroups(items);
  const next = setMembership(groups, 'd', new Set(['web','ja']));
  assert.deepEqual(next.map(g => g.members), [['a'], ['b','d'], ['c','d']]);
  assert.deepEqual(setMembership(next, 'd', new Set(['web','ja'])), next);
  assert.deepEqual(groups[0].members, ['a','d']);
});

test('search filters by scope, name and group, including full-width characters', () => {
  const entries = catalog(items, initialGroups(items));
  const ids = (scope, query) => findEntries(entries, scope, query).map(e => e.item.id);
  assert.deepEqual(ids('all','ｗｅｂ   DEVelop'), ['b']);
  assert.deepEqual(ids('all','Japanese'), ['c','d']);
  assert.deepEqual(ids('ja', '日本語'), ['d']);
  assert.deepEqual(ids('ja', 'react'), []);
  assert.deepEqual(ids('ungrouped', ''), ['e','f']);
});

test('uninstalled extensions disappear, newly installed ones start ungrouped', () => {
  const groups = initialGroups(items.slice(1));
  const visible = catalog(items.filter(i => i.id !== 'b'), groups);
  assert.equal(findEntries(visible, 'web', '').length, 0);
  assert.deepEqual(findEntries(visible, 'ungrouped', '').map(e => e.item.id), ['a','e','f']);
});

test('rejects blank, reserved and duplicate group names but allows self-renaming', () => {
  const groups = initialGroups(items);
  for (const name of ['', ' ', '  Ai ', 'Web  Development','Ｕngrouped','all EXTENSIONS']) {
    assert.ok(nameError(name, groups));
  }
  assert.equal(nameError('ai', groups, 'ai'), '');
  assert.equal(nameError('読書', groups), '');
});

test('pins appear first in pin order without changing groups or duplicating rows', () => {
  const groups = initialGroups(items);
  const before = structuredClone(groups);
  const entries = catalog(items, groups, ['d', 'missing', 'f', 'a']);
  const ids = (scope, query = '') => findEntries(entries, scope, query).map(e => e.item.id);
  assert.deepEqual(ids('all'), ['d', 'f', 'a', 'b', 'c', 'e']);
  assert.deepEqual(ids('pinned'), ['d', 'f', 'a']);
  assert.deepEqual(ids('pinned', 'Japanese'), ['d']);
  assert.deepEqual(ids('ai'), ['d','a']);
  assert.deepEqual(ids('ungrouped'), ['f','e']);
  assert.deepEqual(groups, before);
  assert.ok(nameError('  PinnED ', groups));
  assert.deepEqual(findEntries(catalog(items, groups), 'pinned', ''), []);
});

test('descriptions are searchable while exact names outrank mentions', () => {
  const tools = [
    {id:'1', name:'Table Export',description:'Save tables as CSV or Markdown.'}, {id:'2', name:'CSV'},
    {id:'3', name:'Extra',description:'Export data to CSV. More here.'},
    {id:'4', name:'Japanese Reader',description:'Study Japanese with subtitles.'}
  ];
  const entries = catalog(tools, initialGroups(tools), ['1','3']);
  assert.deepEqual(findEntries(entries, 'all', 'csv').map(e=>e.item.id), ['2','1','3']);
  assert.equal(findEntries(entries,'ja','subtitles')[0].item.id,'4');
  assert.equal(entries[1].description,'Export data to CSV.');
  assert.equal(entries[2].description,'No description provided.');
  assert.deepEqual(findEntries(entries,'all','table markdown').map(e=>e.item.id),['1']);
});

test('search ignores the placeholder for a missing description', () => {
  const entries = catalog([
    { id: '1', name: 'Reader' },
    { id: '2', name: 'Notes', description: '   ' },
    { id: '3', name: 'Privacy', description: 'Protect tabs.' }
  ], [], ['1']);
  assert.deepEqual(findEntries(entries, 'all', 'pro').map(e => e.item.id), ['3']);
  assert.deepEqual(findEntries(entries, 'all', 'reader').map(e => e.item.id), ['1']);
});

test('a new extension gets a compact fallback even with very long description text', () => {
  const [entry] = catalog([{id:'1', name:'Extra', description: 'New feature '.repeat(40)}], []);
  assert.ok(entry.description.length <= 90);
  assert.ok(entry.description.endsWith('…'));
});
