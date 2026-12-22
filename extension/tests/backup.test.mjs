import test from 'node:test';
import assert from 'node:assert/strict';
import { backup, changes, readBackup } from '../backup.mjs';

const id = letter => letter.repeat(32);
const items = [['a', 'Tide Notes'], ['b', 'Colour Lens'], ['c', 'Mail Reader']]
  .map(([letter, name]) => ({ id: id(letter), name, optionsUrl: '', enabled: true }));
const groups = [
  { id: 'ai', name: 'AI', members: [id('a'), id('d')] },
  { id: 'e2b5', name: '読書', members: [] }
];
const pinnedIds = [id('b')];
const file = change => {
  const data = JSON.parse(backup(items, groups, pinnedIds));
  change?.(data);
  return JSON.stringify(data);
};

test('a saved file loads back exactly, including extensions that are not installed', () => {
  const loaded = readBackup(file());
  assert.deepEqual(loaded.groups, groups);
  assert.deepEqual(loaded.pinnedIds, pinnedIds);
  assert.equal(loaded.names.get(id('a')), 'Tide Notes');
});

test('the file is versioned JSON that names only grouped or pinned extensions', () => {
  const data = JSON.parse(file());
  assert.deepEqual(Object.keys(data), ['format', 'version', 'extensions', 'groups', 'pins']);
  assert.equal(data.version, 1);
  assert.deepEqual(data.extensions, [{ id: id('a'), name: 'Tide Notes' }, { id: id('b'), name: 'Colour Lens' }]);
});

test('files from elsewhere, newer versions and damaged files are refused', () => {
  for (const text of ['', 'not json', 'null', '[]', '{"groups":[]}', file(d => { d.format = 'other'; }),
    file(d => { d.version = '1'; }), file(d => { d.version = 0; })]) {
    assert.throws(() => readBackup(text), /not an Extension Groups file/);
  }
  assert.throws(() => readBackup(file(d => { d.version = 2; })), /newer version/);
  for (const change of [
    d => { delete d.groups; }, d => { d.groups = {}; }, d => { d.groups[0] = null; },
    d => { d.groups[0].id = 'pinned'; }, d => { d.groups[0].id = ''; }, d => { d.groups[1].id = 'ai'; },
    d => { d.groups[0].name = ' '; }, d => { d.groups[0].name = 7; }, d => { d.groups[1].name = 'ai'; },
    d => { d.groups[0].name = 'Pinned'; }, d => { d.groups[0].name = 'x'.repeat(49); },
    d => { delete d.groups[0].members; }, d => { d.groups[0].members = ['<b>']; }, d => { d.groups[0].members = [3]; },
    d => { delete d.pins; }, d => { d.pins = ['short']; },
    d => { delete d.extensions; }, d => { d.extensions = [{ id: id('a') }]; }, d => { d.extensions = [null]; }
  ]) {
    assert.throws(() => readBackup(file(change)), /damaged/, String(change));
  }
});

test('unknown fields are dropped and repeated members are kept once', () => {
  const loaded = readBackup(file(d => {
    d.groups[0].extra = 1;
    d.groups[0].members.push(id('a'));
    d.pins.push(id('b'));
  }));
  assert.deepEqual(loaded.groups, groups);
  assert.deepEqual(loaded.pinnedIds, pinnedIds);
});

test('changes lists what a file adds, removes and leaves alone', () => {
  const now = { groups, pinnedIds };
  assert.deepEqual(changes(now, structuredClone(now)), []);
  assert.deepEqual(changes(now, {
    groups: [{ id: 'ai', name: 'AI', members: [id('a'), id('b'), id('c')] }, { id: 'web', name: 'Web', members: [id('c')] }],
    pinnedIds: []
  }), [
    ['AI', 'Adds 2 extensions, removes 1'],
    ['Web', 'New group with 1 extension'],
    ['読書', 'Group removed'],
    ['Pinned', 'Removes 1 extension']
  ]);
});

test('changes mentions a different order', () => {
  const now = { groups, pinnedIds: [id('a'), id('b')] };
  assert.deepEqual(changes(now, { groups: [...groups].reverse(), pinnedIds: now.pinnedIds }), [['Order', 'Groups and pins follow the order in the file']]);
  assert.deepEqual(changes(now, { groups, pinnedIds: [id('b'), id('a')] }), [['Order', 'Groups and pins follow the order in the file']]);
});
