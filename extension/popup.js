import { catalog, extensions, findEntries, initialGroups, nameError, setMembership } from './groups.mjs';

const $ = id => document.getElementById(id);
let items, groups, entries;
let scope = 'all';
let pinnedIds = [];
let editing;
let busy = false;
let hasHelper; // Undefined until the first check finishes.
let onMac = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#' + name);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}

function groupIcon(group) {
  const starter = { ai: 'AI', web: 'Web Development', ja: 'Japanese' };
  return icon(starter[group.id] === group.name ? group.id : 'folder');
}

function extensionIcon(item) {
  const box = el('span', 'logo');
  box.setAttribute('aria-hidden', 'true');
  const source = item.icons?.filter(i => i.url.startsWith('chrome://extension-icon/') ||
    i.url.startsWith('chrome-extension://' + item.id + '/')).sort((a, b) => a.size - b.size);
  const best = source?.find(i => i.size >= 48) || source?.at(-1);
  const fallback = () => box.replaceChildren(el('span', 'initial', [...item.name.trim()][0]));
  if (best) {
    const image = new Image(24, 24);
    image.alt = '';
    image.onerror = fallback;
    image.src = best.url;
    box.append(image);
  } else fallback();
  return box;
}

function labelFor({ item, groups, description }, showGroups = true) {
  const label = el('span', 'copy');
  const name = el('span', 'name', item.name);
  if (/[ぁ-ヿ一-龯]/.test(item.name)) name.lang = 'ja';
  label.append(name, el('span', 'description', description));
  const meta = [];
  if (!item.enabled) meta.push('Disabled');
  if (showGroups) meta.push(groups.map(group => group.name).join(' · ') || 'Ungrouped');
  if (meta.length) label.append(el('span', 'meta', meta.join(' · ')));
  label.title = [item.name, description, ...meta].join(' · ');
  return label;
}

function error(message = '') {
  $('error').textContent = message;
  $('error').hidden = !message;
}

async function openChrome(path) {
  try {
    await chrome.tabs.create({ url: 'chrome://extensions/' + path });
  } catch {
    error('Chrome could not open this page. Try chrome://extensions instead.');
  }
}

async function runExtension(item) {
  if (busy) return;
  error();
  busy = true;
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    if (!tab) throw new Error('Open a tab to use this extension.');
    const result = await chrome.runtime.sendMessage({
      type: 'launch', id: item.id, tabId: tab.id, windowId: tab.windowId
    });
    if (result?.ready) window.close();
    else error(result?.error || 'Could not launch this extension.');
  } catch (err) {
    error(err.message);
  } finally {
    busy = false;
  }
}

// Without the Mac helper, a name opens the closest page Chrome allows.
function openItem(item) {
  if (hasHelper === false) openChrome((item.optionsUrl ? '?options=' : '?id=') + item.id);
  else runExtension(item);
}

function itemTitle(item) {
  if (!item.enabled) return 'Disabled in Chrome';
  if (hasHelper !== false) return 'Launch ' + item.name;
  return (item.optionsUrl ? 'Open options for ' : 'Open Chrome details for ') + item.name;
}

function showHelper(value) {
  hasHelper = value;
  $('tipText').textContent = value === undefined ? '' :
    value ? 'Select a name to launch.' : 'Select a name for its options or details.';
  $('setup').hidden = value !== false || !onMac;
  for (const run of $('results').querySelectorAll('.item')) {
    run.title = itemTitle(items.find(item => item.id === run.dataset.id));
  }
}

function updatePins(next) {
  if (next.length === pinnedIds.length && next.every((id, i) => id === pinnedIds[i])) return;
  pinnedIds = next;
  entries = catalog(items, groups, pinnedIds);
  $('groups').querySelector('[data-id="pinned"] .number').textContent = entries.filter(e => e.pinned).length;
  const results = $('results');
  const oldScroll = results.scrollTop;
  const active = document.activeElement;
  const row = active.closest('.row');
  const index = row && [...results.children].indexOf(row);
  const keyboard = row && active.matches(':focus-visible');
  const itemId = row?.querySelector('.item').dataset.id;
  showResults();
  results.scrollTop = oldScroll;
  if (keyboard) {
    const replacement = results.querySelector('[data-id="' + itemId + '"]')?.closest('.row') ||
      results.children[Math.min(index, results.children.length - 1)];
    const control = active.matches('.pin') ? '.pin' : active.matches('.item') ? '.item' : '.link';
    (replacement?.querySelector(control) || $('query')).focus();
  }
}

async function togglePin(item) {
  if (busy) return;
  busy = true;
  error();
  const unpin = pinnedIds.includes(item.id);
  const next = unpin ? pinnedIds.filter(id => id !== item.id) : [...pinnedIds, item.id];
  try {
    await chrome.storage.local.set({ pinnedIds: next });
    updatePins(next);
    $('notice').textContent = item.name + (unpin ? ' unpinned.' : ' pinned.');
  } catch {
    error('Could not save your pins. Try again.');
  } finally {
    busy = false;
  }
}

function showHome() {
  $('editor').hidden = true;
  $('home').hidden = false;
  entries = catalog(items, groups, pinnedIds);
  const nav = $('groups');
  nav.replaceChildren();
  function add(id, name, count, symbol) {
    const button = el('button', 'category');
    button.dataset.id = id;
    button.setAttribute('aria-pressed', String(scope === id));
    button.append(symbol, el('span', 'groupName', name), el('span', 'number', count));
    button.onclick = () => {
      scope = id;
      $('query').value = '';
      for (const other of nav.querySelectorAll('button')) {
        other.setAttribute('aria-pressed', String(other === button));
      }
      showResults();
      $('query').focus();
    };
    nav.append(button);
  }
  add('all', 'All extensions', entries.length, icon('all'));
  add('pinned', 'Pinned', entries.filter(e => e.pinned).length, icon('pin'));
  add('ungrouped', 'Ungrouped', entries.filter(e => !e.groups.length).length, icon('ungrouped'));
  if (groups.length) nav.append(el('hr'));
  for (const group of groups) {
    add(group.id, group.name, entries.filter(e => e.groups.includes(group)).length, groupIcon(group));
  }
  nav.querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest' });
  showResults();
  $('query').focus();
}

function showResults() {
  const query = $('query').value;
  const group = groups.find(g => g.id === scope);
  const results = $('results');
  const matches = findEntries(entries, scope, query);
  $('scope').hidden = !group;
  $('scope').textContent = group?.name ?? '';
  $('tip').hidden = $('detailLabel').hidden = !!group;
  $('editGroup').hidden = !group;
  $('query').placeholder = scope === 'all' ? 'Search names, descriptions and groups' :
    scope === 'pinned' ? 'Search pinned extensions' : 'Search in this group';
  $('query').setAttribute('aria-label', $('query').placeholder);
  results.replaceChildren();
  results.scrollTop = 0;

  if (!matches.length) {
    let prompt = 'No other extensions are installed in this profile.';
    if (query.trim()) prompt = 'No matches. Try a different name.';
    else if (scope === 'pinned') prompt = 'Select the pin beside an extension to keep it here and at the top of its group.';
    else if (group) prompt = 'Choose which extensions belong in this group.';
    else if (scope === 'ungrouped' && items.length) prompt = 'Every extension has a group.';
    const empty = el('div', 'empty', prompt);
    if (scope === 'pinned' && !query.trim()) {
      const browse = el('button', '', 'Browse all extensions');
      browse.onclick = () => { scope = 'all'; showHome(); };
      empty.append(browse);
    } else if (query.trim() && scope !== 'all') {
      const all = el('button', '', 'Search all extensions');
      all.onclick = () => { scope = 'all'; showHome(); };
      empty.append(all);
    } else if (group && !query.trim()) {
      const add = el('button', '', 'Add extensions');
      add.onclick = () => editGroup(group);
      empty.append(add);
    }
    results.append(empty);
    return;
  }
  for (const entry of matches) {
    const { item } = entry;
    const row = el('div', 'row');
    const run = el('button', 'item');
    run.dataset.id = item.id;
    run.title = itemTitle(item);
    run.disabled = !item.enabled;
    run.append(extensionIcon(item), labelFor(entry, scope === 'all' || scope === 'pinned'));
    run.onclick = () => openItem(item);
    const pin = el('button', 'link pin');
    pin.title = (entry.pinned ? 'Unpin ' : 'Pin ') + item.name + (entry.pinned ? ' from' : ' in') + ' Extension Groups';
    pin.setAttribute('aria-label', (entry.pinned ? 'Unpin ' : 'Pin ') + item.name);
    pin.setAttribute('aria-pressed', String(entry.pinned));
    pin.append(icon('pin'));
    pin.onclick = () => togglePin(item);
    const edit = el('button', 'link membership');
    edit.title = 'Edit groups for ' + item.name;
    edit.setAttribute('aria-label', edit.title);
    edit.append(icon('folder'));
    edit.onclick = () => editItem(entry);
    const details = el('button', 'link');
    details.title = 'Open Chrome details for ' + item.name;
    details.setAttribute('aria-label', details.title);
    details.append(icon('external'));
    details.onclick = () => openChrome('?id=' + item.id);
    row.append(run, pin, edit, details);
    results.append(row);
  }
}

function startEdit(state) {
  error();
  editing = { ...state, focus: document.activeElement, selected: new Set(state.selected) };
  $('home').hidden = true;
  $('editor').hidden = false;
  $('groupFields').hidden = !!state.item;
  $('details').hidden = !state.item;
  $('remove').hidden = !state.group;
  $('filter').value = '';
  $('choose').textContent = state.item ? 'Groups' : 'Extensions';
  $('save').textContent = state.item || state.group ? 'Save' : 'Create group';
  showChoices();
}

function editGroup(group) {
  $('editorTitle').textContent = group ? 'Edit group' : 'New group';
  $('name').value = group?.name || '';
  const members = new Set(group?.members);
  startEdit({ group, selected: items.filter(item => members.has(item.id)).map(item => item.id) });
  $('name').focus();
}

function editItem({ item, groups }) {
  $('editorTitle').textContent = 'Edit groups';
  $('extensionInfo').replaceChildren(extensionIcon(item), labelFor(entries.find(e => e.item.id === item.id), false));
  $('chromeDetails').onclick = () => openChrome('?id=' + item.id);
  $('options').hidden = !item.enabled || !item.optionsUrl;
  $('options').onclick = () => openChrome('?options=' + item.id);
  startEdit({ item, selected: groups.map(group => group.id) });
  $('choices').querySelector('input,button')?.focus();
}

function updateCount() {
  $('total').textContent = editing.selected.size + ' selected';
}

function showChoices() {
  const choices = $('choices');
  choices.replaceChildren();
  choices.scrollTop = 0;
  const { item, selected } = editing;
  const list = item ? groups : findEntries(entries, 'all', $('filter').value);
  updateCount();
  if (!list.length) {
    choices.append(el('p', 'empty', item ? 'Create a group with New group first.' :
      items.length ? 'No matching extensions.' : 'No other extensions installed.'));
  }
  for (const entry of list) {
    const id = item ? entry.id : entry.item.id;
    const label = el('label', 'choice');
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    if (!item) checkbox.setAttribute('aria-label', entry.item.name);
    checkbox.checked = selected.has(id);
    checkbox.onchange = () => {
      if (checkbox.checked) selected.add(id);
      else selected.delete(id);
      updateCount();
    };
    label.append(checkbox);
    if (item) label.append(groupIcon(entry), el('span', 'groupName', entry.name));
    else label.append(extensionIcon(entry.item), labelFor(entry, false));
    choices.append(label);
  }
}

function cancelEdit() {
  if (busy) return;
  error();
  $('editor').hidden = true;
  $('home').hidden = false;
  editing.focus?.focus();
  editing = null;
}

async function save(next, nextScope) {
  if (busy) return;
  busy = true;
  $('editor').inert = true;
  error();
  try {
    await chrome.storage.local.set({ groups: next });
  } catch {
    error('Could not save your groups. Please try again.');
    return;
  } finally {
    busy = false;
    $('editor').inert = false;
  }
  groups = next;
  scope = nextScope;
  const itemId = editing.item?.id;
  const previousScroll = $('results').scrollTop;
  if (!itemId) $('query').value = '';
  editing = null;
  showHome();
  if (itemId) {
    $('results').scrollTop = previousScroll;
    $('results').querySelector('[data-id="' + itemId + '"]')?.focus({ preventScroll: true });
  }
}

$('editor').onsubmit = event => {
  event.preventDefault();
  const { selected, group, item } = editing;
  if (item) return save(setMembership(groups, item.id, selected), scope);
  const name = $('name').value.trim();
  const problem = nameError(name, groups, group?.id);
  if (problem) {
    error(problem);
    $('name').focus();
    return;
  }
  // The list only shows installed extensions. Keep the others for when they come back.
  const absent = (group?.members ?? []).filter(id => !items.some(item => item.id === id));
  const updated = { id: group?.id ?? crypto.randomUUID(), name, members: [...selected, ...absent] };
  return save(group ? groups.map(g => g.id === group.id ? updated : g) : [...groups, updated], updated.id);
};

$('remove').onclick = () => {
  $('question').textContent = 'Delete “' + editing.group.name + '”?';
  $('confirm').showModal();
};
$('keep').onclick = () => $('confirm').close();
$('delete').onclick = () => {
  $('confirm').close();
  save(groups.filter(group => group.id !== editing.group.id), 'all');
};
$('back').onclick = $('cancel').onclick = cancelEdit;
$('newGroup').onclick = () => editGroup();
$('editGroup').onclick = () => editGroup(groups.find(group => group.id === scope));
$('setup').onclick = () => chrome.tabs.create({ url: 'https://github.com/asenju/extension-groups/blob/main/mac/README.md#install-the-mac-bundle' });
$('backup').onclick = () => chrome.tabs.create({ url: 'backup.html' });
$('shortcuts').onclick = () => openChrome('shortcuts');
$('manage').onclick = () => openChrome('');
$('query').oninput = showResults;
$('filter').oninput = showChoices;
$('name').oninput = () => error();

document.addEventListener('keydown', event => {
  if (event.isComposing || $('confirm').open || busy) return;
  const target = event.target;
  if (event.key === 'Escape') {
    if (target.type === 'search' && target.value) return;
    if (editing) {
      event.preventDefault();
      cancelEdit();
    }
    return;
  }
  if (editing || !entries) return;
  if ((event.key === '/' && target !== $('query')) ||
      ((event.metaKey || event.ctrlKey) && event.key === 'f')) {
    event.preventDefault();
    $('query').select();
  }
  const rows = [...$('results').querySelectorAll('.item:enabled')];
  if (target === $('query') && event.key === 'Enter') {
    // The newly focused checkbox would otherwise submit the editor on this same key.
    event.preventDefault();
    rows[0]?.click();
    return;
  }
  if (target !== $('query') && !target.matches('.item')) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const index = rows.indexOf(target) + (event.key === 'ArrowDown' ? 1 : -1);
    if (index < 0) $('query').focus();
    else rows[index]?.focus();
  }
});

async function init() {
  const [installed, saved, platform] = await Promise.all([
    chrome.management.getAll(), chrome.storage.local.get(['groups', 'pinnedIds', 'hasHelper']), chrome.runtime.getPlatformInfo()
  ]);
  items = extensions(installed, chrome.runtime.id);
  groups = saved.groups ?? initialGroups(items);
  pinnedIds = saved.pinnedIds ?? [];
  if (saved.groups === undefined) await chrome.storage.local.set({ groups });
  onMac = platform.os === 'mac';
  showHelper(saved.hasHelper);
  showHome();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.pinnedIds) updatePins(changes.pinnedIds.newValue ?? []);
    if (area === 'local' && changes.hasHelper) showHelper(changes.hasHelper.newValue);
  });
  // It may have been installed since. A failed launch reports the opposite.
  if (!saved.hasHelper) chrome.runtime.sendMessage({ type: 'checkHelper' });
  const { launchError } = await chrome.storage.session.get('launchError');
  if (launchError) {
    error(launchError);
    await chrome.storage.session.remove('launchError');
    await chrome.action.setBadgeText({text: ''});
  }
}

init().catch(() => error('Could not load extensions. Reopen Extension Groups to try again.'));
