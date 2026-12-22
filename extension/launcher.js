// Keep the native connection in the worker. Chrome destroys the popup as soon
// as control moves to its own Extensions menu.
const helper = 'org.extensiongroups.launcher';
const missing = 'Chrome could not reach Extension Groups Helper. Open the helper in Applications to check setup.';
let pending = false;

function nativeRequest(port, message) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(null, 'The Mac helper did not respond.'), 5000);
    function finish(value, reason) {
      clearTimeout(timeout);
      port.onDisconnect.removeListener(disconnected);
      port.onMessage.removeListener(received);
      if (reason) reject(new Error(reason));
      else resolve(value);
    }
    function disconnected() {
      // Access lastError in the callback so Chrome can release it.
      const detail = chrome.runtime.lastError?.message;
      // Chrome forbids the connection when the helper is set up for another copy of this extension.
      finish(null, /not found|forbidden/.test(detail) ? missing : 'The helper disconnected. Check its Accessibility permission.');
    }
    function received(data) { finish(data.status, data.message); }
    port.onMessage.addListener(received);
    port.onDisconnect.addListener(disconnected);
    port.postMessage(message);
  });
}

// 'prepare' presses nothing. Any other answer, such as a missing Accessibility
// permission, still means the helper is there.
async function checkHelper() {
  const port = chrome.runtime.connectNative(helper);
  let hasHelper = true;
  try {
    await nativeRequest(port, { action: 'prepare' });
  } catch (error) {
    hasHelper = error.message !== missing;
  } finally {
    port.disconnect();
  }
  await chrome.storage.local.set({ hasHelper });
}

async function launch(request, respond) {
  let port;
  let closing = false;
  try {
    const extensions = await chrome.management.getAll();
    const target = extensions.find(item => item.id === request.id);
    if (!target?.enabled || target.type !== 'extension' || target.id === chrome.runtime.id) {
      throw new Error('This extension is unavailable. Check its Chrome details.');
    }
    if (extensions.filter(e => e.enabled && e.type === 'extension' && e.name === target.name).length !== 1) {
      throw new Error('Two extensions have that name. Choose one in Chrome’s Extensions menu.');
    }
    port = chrome.runtime.connectNative(helper);
    if (await nativeRequest(port, { action: 'prepare' }) !== 'ready') throw new Error(missing);
    closing = true;
    respond({ ready: true });

    // Wait for the organizer to close before asking Chrome for the other popup.
    for (let step = 0; step < 30; step++) {
      const views = await chrome.runtime.getContexts({contextTypes: ['POPUP']});
      if (!views.length) break;
      if (step === 29) throw new Error('Close Extension Groups and try again.');
      await new Promise(done => setTimeout(done, 20));
    }
    const current = await chrome.windows.getLastFocused();
    const [tab] = await chrome.tabs.query({active: true, windowId: current.id});
    if (!current.focused || current.id !== request.windowId || tab?.id !== request.tabId) {
      throw new Error('The active tab changed. Try again on the tab you want.');
    }
    const status = await nativeRequest(port, {action: 'launch', name: target.name});
    if (status !== 'pressed') throw new Error('Chrome could not run the selected extension.');
  } catch (error) {
    if (error.message === missing) chrome.storage.local.set({hasHelper: false});
    if (!closing) respond({error: error.message});
    else {
      await chrome.storage.session.set({launchError: error.message});
      await chrome.action.setBadgeText({text: '!'});
      const window = await chrome.windows.getLastFocused();
      if (window.focused && window.id === request.windowId) {
        await chrome.action.openPopup({windowId: request.windowId}).catch(() => {});
      }
    }
  } finally {
    port?.disconnect();
    pending = false;
  }
}

chrome.runtime.onInstalled.addListener(checkHelper);

chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('popup.html')) return;
  if (request?.type === 'checkHelper') {
    checkHelper();
    return;
  }
  if (request?.type !== 'launch' || !/^[a-p]{32}$/.test(request.id)) return;
  if (pending) {
    respond({error: 'A launch is already in progress.'});
    return;
  }
  pending = true;
  launch(request, respond);
  return true;
});
