import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const source = readFileSync(new URL('../launcher.js', import.meta.url), 'utf8');
const tool = { id: 'a'.repeat(32), enabled: true, name: 'Table Export', type: 'extension' };

function fixture({ apps = [tool], denied = false, active = 1, focused = true } = {}) {
  const calls = [], messages = new Set(), disconnected = new Set();
  const event = set => ({addListener: f => set.add(f), removeListener: f => set.delete(f)});
  let listener, finish, error;
  const done = new Promise(resolve => { finish = resolve; });
  const port = {
    onMessage: event(messages), onDisconnect: event(disconnected),
    disconnect: () => finish(),
    postMessage(request) {
      calls.push(request);
      const response = denied ? {status: 'error', message: 'Accessibility denied'} :
        {status: request.action === 'prepare' ? 'ready' : 'pressed'};
      queueMicrotask(() => [...messages].forEach(f => f(response)));
    }
  };
  const sender = {id: 'b'.repeat(32), url: 'chrome-extension://' + 'b'.repeat(32) + '/popup.html'};
  const request = { type: 'launch', id: tool.id, tabId: 1, windowId: 2, name: 'Ignore untrusted name' };
  const chrome = {
    runtime: {
      id: sender.id, getURL: () => sender.url, onMessage: {addListener: fn => {listener = fn;}},
      connectNative: () => port, getContexts: async () => []
    },
    management: {getAll: async () => apps},
    windows: {getLastFocused: async () => ({id: 2, focused})},
    tabs: {query: async () => [{id: active}]},
    action: { setBadgeText: async () => {}, openPopup: async () => {} },
    storage: { session: {set: async data => { error = data.launchError; }} }
  };
  runInNewContext(source, { chrome, clearTimeout, setTimeout });
  return {
    calls, done, error: () => error,
    invoke: (from = sender) => new Promise(resolve => {
      if (!listener(request, from, resolve)) resolve(null);
    })
  };
}

test('sends the installed name to the helper once, after the popup closes', async () => {
  const f = fixture();
  assert.equal((await f.invoke()).ready, true);
  await f.done;
  assert.deepEqual(f.calls.map(c => c.action), ['prepare', 'launch']);
  assert.equal(f.calls[1].name, tool.name);
});

test('wrong sender cannot launch a tool', async () => {
  const f = fixture();
  assert.equal(await f.invoke({id: tool.id, url: 'https://example.com/'}), null);
  assert.equal(f.calls.length, 0);
});

test('disabled, removed and ambiguous targets are rejected before connecting', async () => {
  for (const apps of [[], [{...tool,enabled:false}], [tool,{...tool,id:'c'.repeat(32)}]]) {
    const f = fixture({apps});
    assert.ok((await f.invoke()).error);
    assert.equal(f.calls.length,0);
  }
});

test('permission denial stays visible in the original popup', async () => {
  const f = fixture({denied:true});
  assert.equal((await f.invoke()).error,'Accessibility denied');
  await f.done;
  assert.deepEqual(f.calls.map(c => c.action),['prepare']);
});

test('a tab switch or loss of window focus cancels the click', async () => {
  for (const options of [{active: 3}, {focused: false}]) {
    const f = fixture(options);
    await f.invoke();
    await f.done;
    assert.match(f.error(), /active tab changed/);
    assert.deepEqual(f.calls.map(c => c.action), ['prepare']);
  }
});
