import { nameError } from './groups.mjs';

const format = 'extension-groups';
const damaged = 'This file is damaged. Your groups have not changed.';
const isExtension = id => typeof id === 'string' && /^[a-p]{32}$/.test(id);

export function backup(items, groups, pinnedIds) {
  const used = new Set([...pinnedIds, ...groups.flatMap(group => group.members)]);
  const extensions = items.filter(item => used.has(item.id)).map(({ id, name }) => ({ id, name }));
  return JSON.stringify({
    format, version: 1, extensions,
    groups: groups.map(({ id, name, members }) => ({ id, name, members })), pins: pinnedIds
  }, null, 2);
}

function idList(list) {
  if (!Array.isArray(list) || !list.every(isExtension)) throw new Error(damaged);
  return [...new Set(list)];
}

// Everything is checked before the caller stores any of it.
export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch {}
  if (data?.format !== format || !Number.isInteger(data.version) || data.version < 1) {
    throw new Error('This is not an Extension Groups file. Your groups have not changed.');
  }
  if (data.version > 1) {
    throw new Error('This file is from a newer version of Extension Groups. Update the extension and try again.');
  }
  if (!Array.isArray(data.groups) || !Array.isArray(data.extensions) ||
      !data.extensions.every(item => isExtension(item?.id) && typeof item.name === 'string')) throw new Error(damaged);
  const groups = [];
  for (const group of data.groups) {
    const { id, name } = group ?? {};
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || ['all', 'pinned', 'ungrouped'].includes(id) ||
        groups.some(other => other.id === id) ||
        typeof name !== 'string' || name.length > 48 || nameError(name, groups)) throw new Error(damaged);
    groups.push({ id, name: name.trim(), members: idList(group.members) });
  }
  return { groups, pinnedIds: idList(data.pins), names: new Map(data.extensions.map(({ id, name }) => [id, name])) };
}

const count = n => n + (n === 1 ? ' extension' : ' extensions');

function difference(before, after) {
  const added = after.filter(id => !before.includes(id)).length;
  const removed = before.filter(id => !after.includes(id)).length;
  if (!added) return removed ? 'Removes ' + count(removed) : '';
  return 'Adds ' + count(added) + (removed ? ', removes ' + removed : '');
}

function reordered(before, after) {
  const shared = after.filter(value => before.includes(value));
  return before.filter(value => after.includes(value)).some((value, i) => value !== shared[i]);
}

export function changes(current, next) {
  const lines = [];
  for (const { name, members } of next.groups) {
    const existing = current.groups.find(group => group.name === name);
    const text = existing ? difference(existing.members, members) : 'New group with ' + count(members.length);
    if (text) lines.push([name, text]);
  }
  const names = next.groups.map(group => group.name);
  const currentNames = current.groups.map(group => group.name);
  for (const name of currentNames) if (!names.includes(name)) lines.push([name, 'Group removed']);
  const pins = difference(current.pinnedIds, next.pinnedIds);
  if (pins) lines.push(['Pinned', pins]);
  if (reordered(currentNames, names) || reordered(current.pinnedIds, next.pinnedIds)) {
    lines.push(['Order', 'Groups and pins follow the order in the file']);
  }
  return lines;
}
