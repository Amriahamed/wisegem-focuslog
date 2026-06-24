function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDomain(urlString) {
  if (!urlString) return null;
  try {
    const url = new URL(urlString);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      let hostname = url.hostname;
      if (hostname.startsWith('www.')) {
        hostname = hostname.substring(4);
      }
      return hostname;
    }
  } catch (e) {}
  return null;
}

let transitionQueue = Promise.resolve();

function handleTransition(newDomain) {
  transitionQueue = transitionQueue.then(async () => {
    try {
      const data = await chrome.storage.local.get(['activeTracking', 'dailyLogs']);
      let activeTracking = data.activeTracking || { domain: null, startTime: null };
      let dailyLogs = data.dailyLogs || {};

      const now = Date.now();
      const today = getTodayString();

      if (activeTracking.domain && activeTracking.startTime) {
        const elapsed = now - activeTracking.startTime;
        if (elapsed > 0 && elapsed < 43200000) {
          if (!dailyLogs[today]) {
            dailyLogs[today] = {};
          }
          if (!dailyLogs[today][activeTracking.domain]) {
            dailyLogs[today][activeTracking.domain] = 0;
          }
          dailyLogs[today][activeTracking.domain] += elapsed;
        }
      }

      if (newDomain) {
        activeTracking = {
          domain: newDomain,
          startTime: now
        };
      } else {
        activeTracking = {
          domain: null,
          startTime: null
        };
      }

      await chrome.storage.local.set({ activeTracking, dailyLogs });
    } catch (err) {
      console.error(err);
    }
  });
}

function handleTabTransition(tab) {
  if (!tab || !tab.windowId) return;
  chrome.windows.get(tab.windowId, (win) => {
    if (chrome.runtime.lastError || !win) return;
    if (win.focused) {
      const domain = getDomain(tab.url);
      handleTransition(domain);
    }
  });
}

chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    if (chrome.runtime.lastError || !tab) return;
    handleTabTransition(tab);
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tab.active && changeInfo.url) {
    handleTabTransition(tab);
  }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    handleTransition(null);
  } else {
    chrome.tabs.query({ active: true, windowId: windowId }, (tabs) => {
      if (tabs && tabs[0]) {
        handleTabTransition(tabs[0]);
      } else {
        handleTransition(null);
      }
    });
  }
});

chrome.runtime.onStartup.addListener(() => {
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
    if (tabs && tabs[0]) {
      handleTabTransition(tabs[0]);
    }
  });
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    activeTracking: { domain: null, startTime: null },
    dailyLogs: {}
  });
});
