// Summarize each extension's own description locally.
export function descriptionFor(item) {
  const description = (item.description || '').replace(/\s+/g, ' ').trim();
  if (!description) return 'No description provided.';
  const first = description.split(/(?<=[.!?。])\s/, 1)[0];
  if (first.length <= 90) return first;
  const snippet = first.slice(0, 89).replace(/\s+\S*$/, '');
  return snippet.trimEnd() + '…';
}
