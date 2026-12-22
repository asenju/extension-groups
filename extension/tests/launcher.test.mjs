import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const source = readFileSync(new URL('../launcher.js', import.meta.url), 'utf8');
const tool = { id: 'a'.repeat(32), enabled: true, name: 'Table Export', type: 'extension' };

function fixture({ apps = [tool], denied = false, active = 1, focused = true, failure } = {}) {
  const calls = [], messages = new Set(), disconnected = new Set();
  const event = set => ({addListener: f => set.add(f), removeListener: f => set.delete(f)});
  const local = {};
  let listener, installed, finish, error;
  const done = new Promise(resolve => { finish = resolve; });
  const port = {
    onMessage: event(messages), onDisconnect: event(disconnected),
    disconnect: () => finish(),
    postMessage(request) {
      if (failure) {
        queueMicrotask(() => {
          chrome.runtime.lastError = { message: failure };
          [...disconnected].forEach(f => f());
          delete chrome.runtime.lastError;
        });
        return;
      }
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
      onInstalled: {addListener: fn => {installed = fn;}},
      connectNative: () => port, getContexts: async () => []
    },
    management: {getAll: async () => apps},
    windows: {getLastFocused: async () => ({id: 2, focused})},
    tabs: {query: async () => [{id: active}]},
    action: { setBadgeText: async () => {}, openPopup: async () => {} },
    storage: {
      local: {set: async data => { Object.assign(local, data); }},
      session: {set: async data => { error = data.launchError; }}
    }
  };
  runInNewContext(source, { chrome, clearTimeout, setTimeout });
  return {
    calls, done, local, error: () => error, install: () => installed(),
    invoke: (from = sender, message = request) => new Promise(resolve => {
      if (!listener(message, from, resolve)) resolve(null);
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

test('checking for the helper remembers the answer and never launches', async () => {
  const notFound = 'Specified native messaging host not found.';
  const forbidden = 'Access to the specified native messaging host is forbidden.';
  for (const [options, expected] of [
    [{}, true], [{denied: true}, true], [{failure: 'Native host has exited.'}, true],
    [{failure: notFound}, false], [{failure: forbidden}, false]
  ]) {
    for (const start of ['install', 'invoke']) {
      const f = fixture(options);
      if (start === 'install') f.install();
      else await f.invoke(undefined, {type: 'checkHelper'});
      await f.done;
      await new Promise(setImmediate);
      assert.equal(f.local.hasHelper, expected);
      assert.ok(f.calls.every(c => c.action === 'prepare'));
    }
  }
});

test('only the popup can ask to check for the helper', async () => {
  const f = fixture();
  await f.invoke({id: tool.id, url: 'https://example.com/'}, {type: 'checkHelper'});
  assert.equal(f.calls.length, 0);
});

test('a launch that finds the helper gone is remembered, a denied one is not', async () => {
  const gone = fixture({failure: 'Specified native messaging host not found.'});
  assert.match((await gone.invoke()).error, /could not reach/);
  assert.equal(gone.local.hasHelper, false);
  const denied = fixture({denied: true});
  await denied.invoke();
  assert.equal('hasHelper' in denied.local, false);
});
