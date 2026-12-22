import { backup, changes, readBackup } from './backup.mjs';
import { extensions } from './groups.mjs';

const $ = id => document.getElementById(id);
const match = 'Your groups and pins match this file.';
let loaded;

async function current() {
  const [installed, saved] = await Promise.all([chrome.management.getAll(), chrome.storage.local.get(['groups', 'pinnedIds'])]);
  return { items: extensions(installed, chrome.runtime.id), groups: saved.groups ?? [], pinnedIds: saved.pinnedIds ?? [] };
}

function show(status, problem = '') {
  $('status').textContent = status;
  $('error').textContent = problem;
  $('error').hidden = !problem;
}

function closeReview() {
  loaded = null;
  $('review').hidden = true;
}

async function review() {
  const now = await current();
  if (!loaded) return;
  const lines = changes(now, loaded);
  if (!lines.length) {
    closeReview();
    show(match);
    return;
  }
  $('reviewTitle').textContent = 'Loading this file will change:';
  $('changes').replaceChildren(...lines.flatMap(([name, text]) => {
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = name;
    detail.textContent = text;
    return [term, detail];
  }));
  const installed = new Set(now.items.map(item => item.id));
  const missing = [...new Set([...loaded.pinnedIds, ...loaded.groups.flatMap(group => group.members)])]
    .filter(id => !installed.has(id)).map(id => loaded.names.get(id) ?? id);
  $('missing').hidden = !missing.length;
  $('missing').textContent = 'Not installed now, kept in case you add them: ' + missing.join(', ') + '.';
  $('review').hidden = false;
}

$('saveFile').onclick = async () => {
  try {
    const { items, groups, pinnedIds } = await current();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([backup(items, groups, pinnedIds)], { type: 'application/json' }));
    link.download = 'extension-groups.json';
    link.click();
    show('Downloading extension-groups.json.');
  } catch {
    show('', 'Could not save the file. Try again.');
  }
};

$('loadFile').onclick = () => $('file').click();
$('file').onchange = async () => {
  const [file] = $('file').files;
  if (!file) return;
  show('');
  closeReview();
  try {
    loaded = readBackup(await file.text());
    await review();
    if (loaded) $('reviewTitle').focus();
  } catch (problem) {
    closeReview();
    show('', problem.message);
  } finally {
    $('file').value = '';
  }
};

$('cancel').onclick = () => {
  closeReview();
  show('Your groups have not changed.');
};

$('replace').onclick = async () => {
  const { groups, pinnedIds } = loaded;
  try {
    // One call, so Chrome stores both or neither.
    await chrome.storage.local.set({ groups, pinnedIds });
    closeReview();
    show(match);
  } catch {
    show('', 'Could not store the groups. Yours have not changed. Try again.');
  }
};

// Keep the list true if the groups change in the popup before Replace is pressed.
chrome.storage.onChanged.addListener((changed, area) => {
  if (loaded && area === 'local' && (changed.groups || changed.pinnedIds)) review();
});
