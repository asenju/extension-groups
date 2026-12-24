import { descriptionFor } from './descriptions.mjs';

// Only used the first time the popup opens. Removing a match must be permanent.
const starters = [
  ['ai', 'AI', /\b(ai|chat\s?gpt|openai|claude|copilot|gemini|perplexity|codex|deepseek|grok|sider|chatbot|llm|aiprm|notebooklm)\b|人工知能/i],
  ['web', 'Web Development', /\b(web dev(elopment|eloper)?|dev\s?tools?|developer tools|redux|lighthouse|wappalyzer|json|postman|graphql|css|html|colorzilla|whatfont|axe|inspector|webhint|web vitals|github)\b|開発者ツール/i],
  ['ja', 'Japanese', /\b(japanese|kanji|hiragana|katakana|yomitan|yomichan|rikaikun|rikaichamp|10ten|furigana|jisho|wanikani|jpdb|migaku)\b|日本語|漢字|ふりがな|ひらがな|カタカナ/i]
];

export function extensions(items, selfId) {
  return items.filter(item => item.type === 'extension' && item.id !== selfId)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

export function initialGroups(items) {
  return starters.map(([id, name, pattern]) => ({
    id, name,
    members: items.filter(item => pattern.test(item.name.normalize('NFKC'))).map(item => item.id)
  })).filter(group => group.members.length);
}

export function normalize(text) {
  return text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function nameError(name, groups, currentId) {
  const key = normalize(name);
  if (!key) return 'Enter a group name.';
  if (['all extensions', 'ungrouped', 'pinned'].includes(key) ||
      groups.some(group => group.id !== currentId && normalize(group.name) === key)) {
    return 'A group with this name already exists.';
  }
  return '';
}

export function catalog(items, groups, pinned = []) {
  const entries = new Map(items.map(item => [item.id, { item, groups: [] }]));
  for (const group of groups) {
    for (const id of group.members) entries.get(id)?.groups.push(group);
  }
  const order = new Map(pinned.map((id, index) => [id, index]));
  for (const entry of entries.values()) {
    entry.pinned = order.has(entry.item.id);
    entry.description = descriptionFor(entry.item);
  }
  // Preserve alphabetical order among the remaining tools.
  return [...entries.values()].sort((a, b) =>
    (order.get(a.item.id) ?? order.size) - (order.get(b.item.id) ?? order.size));
}

export function findEntries(entries, scope, query) {
  const key = normalize(query);
  const words = key.split(' ');
  const direct = [], matches = [], byDescription = [];
  for (const entry of entries) {
    const { item, groups, pinned, description } = entry;
    if (scope === 'pinned' && !pinned) continue;
    if (scope === 'ungrouped' && groups.length) continue;
    if (!['all', 'pinned', 'ungrouped'].includes(scope) && !groups.some(g => g.id === scope)) continue;
    if (!key || normalize(item.name) === key) {
      direct.push(entry);
      continue;
    }
    const text = normalize([item.name, item.shortName || '', ...groups.map(g => g.name)].join(' '));
    if (words.every(word => text.includes(word))) matches.push(entry);
    else if (item.description?.trim() && words.every(word => text.includes(word) || normalize(description).includes(word))) {
      byDescription.push(entry);
    }
  }
  // Enter should run an exact name before a pinned tool mentioning it.
  return [...direct, ...matches, ...byDescription];
}

export function setMembership(groups, itemId, selected) {
  return groups.map(group => {
    if (selected.has(group.id) === group.members.includes(itemId)) return group;
    const members = selected.has(group.id)
      ? [...group.members, itemId] : group.members.filter(id => id !== itemId);
    return { ...group, members };
  });
}
