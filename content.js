(function () {
  if (window.hasFocusLogBadge) return;
  window.hasFocusLogBadge = true;

  let hostname = window.location.hostname;
  if (hostname.startsWith('www.')) {
    hostname = hostname.substring(4);
  }
  const currentDomain = hostname;

  let isDismissed = false;

  let storedTime = 0;
  let isActive = false;
  let activeStartTime = null;

  function getTodayString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function formatTime(totalMs) {
    const mins = totalMs / 60000;
    if (mins < 0.1) {
      const secs = Math.round(totalMs / 1000);
      return `${secs}s`;
    }
    if (mins % 1 === 0 || mins >= 10) {
      return `${Math.round(mins)} mins`;
    }
    return `${mins.toFixed(1)} mins`;
  }

  const host = document.createElement('div');
  host.id = 'focuslog-badge-root';
  host.style.position = 'fixed';
  host.style.top = '20px';
  host.style.right = '20px';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';
  host.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
  host.style.opacity = '0';
  host.style.transform = 'translateY(-10px)';

  const shadow = host.attachShadow({ mode: 'closed' });

  const badgeWrapper = document.createElement('div');
  badgeWrapper.className = 'focuslog-badge';
  badgeWrapper.innerHTML = `
    <div class="indicator"></div>
    <div class="content">
      <span class="label">FocusLog</span>
      <span class="time-text">Loading...</span>
    </div>
    <button class="close-button" title="Dismiss for this session">&times;</button>
  `;

  const style = document.createElement('style');
  style.textContent = `
    .focuslog-badge {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      background: rgba(23, 23, 33, 0.85);
      backdrop-filter: blur(16px) saturate(180%);
      -webkit-backdrop-filter: blur(16px) saturate(180%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 9999px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25), 0 2px 5px rgba(0, 0, 0, 0.1);
      color: #e2e8f0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
      font-weight: 500;
      pointer-events: auto;
      user-select: none;
      transition: border-color 0.2s, background 0.2s, transform 0.2s;
    }

    .focuslog-badge:hover {
      background: rgba(28, 28, 40, 0.95);
      border-color: rgba(255, 255, 255, 0.2);
      transform: scale(1.02);
    }

    .indicator {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background-color: #94a3b8;
      transition: background-color 0.3s, box-shadow 0.3s;
    }

    .indicator.active {
      background-color: #10b981;
      box-shadow: 0 0 8px #10b981;
      animation: pulse 2s infinite;
    }

    .content {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .label {
      color: #94a3b8;
      font-weight: 600;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-right: 1px solid rgba(255, 255, 255, 0.15);
      padding-right: 6px;
    }

    .time-text {
      color: #f1f5f9;
      font-variant-numeric: tabular-nums;
    }

    .close-button {
      background: none;
      border: none;
      color: #64748b;
      cursor: pointer;
      font-size: 16px;
      padding: 0;
      line-height: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      transition: color 0.2s, background-color 0.2s;
    }

    .close-button:hover {
      color: #f1f5f9;
      background-color: rgba(255, 255, 255, 0.08);
    }

    @keyframes pulse {
      0% {
        box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.4);
      }
      70% {
        box-shadow: 0 0 0 6px rgba(16, 185, 129, 0);
      }
      100% {
        box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
      }
    }
  `;

  shadow.appendChild(style);
  shadow.appendChild(badgeWrapper);

  badgeWrapper.querySelector('.close-button').addEventListener('click', () => {
    isDismissed = true;
    host.style.opacity = '0';
    host.style.transform = 'translateY(-10px)';
    setTimeout(() => {
      if (host.parentNode) {
        host.parentNode.removeChild(host);
      }
    }, 300);
  });

  document.body.appendChild(host);

  function updateBadgeUI(displayTime) {
    if (isDismissed) return;

    const timeTextElement = badgeWrapper.querySelector('.time-text');
    const indicatorElement = badgeWrapper.querySelector('.indicator');

    const formatted = formatTime(displayTime);
    timeTextElement.textContent = `You've been on ${currentDomain} for ${formatted} today`;

    if (isActive) {
      indicatorElement.classList.add('active');
    } else {
      indicatorElement.classList.remove('active');
    }

    if (host.style.opacity === '0') {
      host.style.opacity = '1';
      host.style.transform = 'translateY(0)';
    }
  }

  async function syncFromStorage() {
    try {
      const data = await chrome.storage.local.get(['activeTracking', 'dailyLogs']);
      const activeTracking = data.activeTracking || { domain: null, startTime: null };
      const dailyLogs = data.dailyLogs || {};

      const today = getTodayString();
      const logsToday = dailyLogs[today] || {};
      storedTime = logsToday[currentDomain] || 0;

      if (activeTracking.domain === currentDomain) {
        isActive = true;
        activeStartTime = activeTracking.startTime;
      } else {
        isActive = false;
        activeStartTime = null;
      }

      let immediateTime = storedTime;
      if (isActive && activeStartTime) {
        immediateTime += (Date.now() - activeStartTime);
      }
      updateBadgeUI(immediateTime);
    } catch (err) {
      console.error(err);
    }
  }

  syncFromStorage();

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.activeTracking || changes.dailyLogs) {
      syncFromStorage();
    }
  });

  setInterval(() => {
    if (isDismissed) return;
    if (isActive && activeStartTime) {
      const elapsed = Date.now() - activeStartTime;
      updateBadgeUI(storedTime + elapsed);
    }
  }, 1000);
})();
