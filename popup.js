function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDuration(ms) {
  if (ms <= 0) return '0s';
  const seconds = Math.floor(ms / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  const parts = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);

  return parts.join(' ');
}

let activeTracking = { domain: null, startTime: null };
let dailyLogs = {};
let searchQuery = '';

const dateDisplay = document.getElementById('date-display');
const totalTimeElement = document.getElementById('total-time');
const searchInput = document.getElementById('search-input');
const logsList = document.getElementById('logs-list');
const emptyState = document.getElementById('empty-state');
const resetButton = document.getElementById('reset-button');

const d = new Date();
dateDisplay.textContent = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

async function loadData() {
  try {
    const data = await chrome.storage.local.get(['activeTracking', 'dailyLogs']);
    activeTracking = data.activeTracking || { domain: null, startTime: null };
    dailyLogs = data.dailyLogs || {};
    render();
  } catch (err) {
    console.error(err);
  }
}

function render() {
  const today = getTodayString();
  const todayLogs = dailyLogs[today] || {};
  
  const mergedLogs = { ...todayLogs };
  const now = Date.now();

  if (activeTracking.domain && activeTracking.startTime) {
    const elapsed = now - activeTracking.startTime;
    if (elapsed > 0) {
      if (!mergedLogs[activeTracking.domain]) {
        mergedLogs[activeTracking.domain] = 0;
      }
      mergedLogs[activeTracking.domain] += elapsed;
    }
  }

  let items = Object.keys(mergedLogs).map(domain => ({
    domain,
    duration: mergedLogs[domain]
  }));

  const totalMs = items.reduce((sum, item) => sum + item.duration, 0);
  totalTimeElement.textContent = formatDuration(totalMs);

  if (searchQuery.trim()) {
    items = items.filter(item => 
      item.domain.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }

  items.sort((a, b) => b.duration - a.duration);

  logsList.innerHTML = '';

  if (items.length === 0) {
    emptyState.style.display = 'flex';
    logsList.style.display = 'none';
    return;
  }

  emptyState.style.display = 'none';
  logsList.style.display = 'block';

  const maxDuration = Math.max(...items.map(item => item.duration), 1);

  items.forEach(item => {
    const row = document.createElement('div');
    row.className = 'log-item';
    
    const ratio = (item.duration / maxDuration) * 100;
    const faviconUrl = `https://www.google.com/s2/favicons?sz=32&domain=${item.domain}`;

    row.innerHTML = `
      <div class="ratio-bar" style="width: ${ratio}%"></div>
      <div class="log-domain-info">
        <img class="log-domain-icon" src="${faviconUrl}" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2394a3b8%22 stroke-width=%222%22><circle cx=%2212%22 cy=%2212%22 r=%2210%22></circle></svg>'" width="16" height="16" alt="">
        <span class="log-domain-name" title="${item.domain}">${item.domain}</span>
      </div>
      <div class="log-time-info">
        <span class="log-time-value">${formatDuration(item.duration)}</span>
      </div>
    `;
    logsList.appendChild(row);
  });
}

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  render();
});

let resetState = 0;
let resetTimeout = null;

resetButton.addEventListener('click', async () => {
  if (resetState === 0) {
    resetState = 1;
    resetButton.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
      Confirm Reset?
    `;
    resetButton.classList.add('confirming');

    resetTimeout = setTimeout(() => {
      resetToIdle();
    }, 3000);
  } else {
    clearTimeout(resetTimeout);
    try {
      const now = Date.now();
      let newActive = { domain: null, startTime: null };
      if (activeTracking.domain) {
        newActive = {
          domain: activeTracking.domain,
          startTime: now
        };
      }

      await chrome.storage.local.set({
        activeTracking: newActive,
        dailyLogs: {}
      });

      activeTracking = newActive;
      dailyLogs = {};
      
      resetToIdle();
      render();
    } catch (err) {
      console.error(err);
    }
  }
});

function resetToIdle() {
  resetState = 0;
  resetButton.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6h14z"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>
    Reset Data
  `;
  resetButton.classList.remove('confirming');
}

loadData();

chrome.storage.onChanged.addListener((changes) => {
  if (changes.activeTracking || changes.dailyLogs) {
    if (changes.activeTracking) {
      activeTracking = changes.activeTracking.newValue || { domain: null, startTime: null };
    }
    if (changes.dailyLogs) {
      dailyLogs = changes.dailyLogs.newValue || {};
    }
    render();
  }
});

setInterval(() => {
  if (activeTracking.domain && activeTracking.startTime) {
    render();
  }
}, 1000);
