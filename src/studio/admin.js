(() => {
  // SHA-256 of default passcode ("enroot2026"). Update this hash to customize your admin passcode.
  const PASSCODE_HASH = '4dd53ff274e6dcc3fe6a19e6ffd679a68584ca250aee1e710c4fb8aa9ad4ecb1';
  const SESSION_KEY = 'enrootone_admin_unlocked_v1';
  const TOKEN_KEY = 'enrootone_gh_actions_pat';
  const LOCAL_STATE_KEY = 'enrootone_tsap_auto_pref';
  const WORKFLOW_API = 'https://api.github.com/repos/EggadiRanjith/enrootone/actions/workflows/autopost.yml';
  const WORKFLOW_URL = 'https://github.com/EggadiRanjith/enrootone/actions/workflows/autopost.yml';

  const lockSection = document.getElementById('admin-lock');
  const appSection = document.getElementById('admin-app');
  const lockForm = document.getElementById('admin-lock-form');
  const passcodeInput = document.getElementById('admin-passcode-input');
  const lockError = document.getElementById('admin-lock-error');
  const lockBtn = document.getElementById('admin-lock-btn');

  const statusBadge = document.getElementById('tsap-status-badge');
  const toggleInput = document.getElementById('tsap-auto-toggle');
  const switchLabel = document.getElementById('tsap-switch-label');
  const toggleDesc = document.getElementById('tsap-toggle-desc');
  const actionMsg = document.getElementById('tsap-action-msg');
  const runNowBtn = document.getElementById('tsap-run-now');
  const tokenInput = document.getElementById('gh-token-input');
  const tokenSaveBtn = document.getElementById('gh-token-save');
  const tokenClearBtn = document.getElementById('gh-token-clear');

  async function sha256Hex(text) {
    if (window.crypto?.subtle) {
      const buf = new TextEncoder().encode(String(text || ''));
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return '';
  }

  function showUnlockedState(unlocked) {
    if (lockSection) lockSection.hidden = unlocked;
    if (appSection) appSection.hidden = !unlocked;
    if (unlocked) loadWorkflowState();
  }

  function setMsg(msg, isWarn = false) {
    if (!actionMsg) return;
    actionMsg.textContent = msg;
    actionMsg.className = `admin-action-msg ${isWarn ? 'warn' : ''}`;
  }

  function applyToggleVisual(enabled, badgeText) {
    if (toggleInput) toggleInput.checked = Boolean(enabled);
    if (switchLabel) switchLabel.textContent = enabled ? 'ON' : 'OFF';
    if (statusBadge && badgeText) {
      statusBadge.textContent = badgeText;
      statusBadge.className = `desk-pill ${enabled ? '' : 'subtle'}`;
    }
  }

  function getStoredToken() {
    try {
      return (localStorage.getItem(TOKEN_KEY) || '').trim();
    } catch (_) {
      return '';
    }
  }

  async function loadWorkflowState() {
    const token = getStoredToken();
    if (tokenInput && token) tokenInput.value = '••••••••••••';
    try {
      const headers = { Accept: 'application/vnd.github+json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(WORKFLOW_API, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const wf = await res.json();
      const isActive = wf.state === 'active';
      applyToggleVisual(isActive, isActive ? 'AUTOMATION ON' : 'AUTOMATION OFF');
      if (toggleDesc) {
        toggleDesc.textContent = isActive
          ? 'GitHub Actions workflow is active for TS & AP (runs every 2 hours in safe mode until live posting is enabled).'
          : 'GitHub Actions workflow is currently paused.';
      }
    } catch (_) {
      const savedLocal = localStorage.getItem(LOCAL_STATE_KEY) === 'on';
      applyToggleVisual(savedLocal, token ? 'OFFLINE / RETRY' : 'GITHUB STATUS UNAVAILABLE');
      setMsg('Connect online or add your GitHub PAT below to sync live workflow status.');
    }
  }

  async function handleToggleChange() {
    const wantOn = Boolean(toggleInput?.checked);
    const token = getStoredToken();
    try {
      localStorage.setItem(LOCAL_STATE_KEY, wantOn ? 'on' : 'off');
    } catch (_) {}

    if (!token) {
      applyToggleVisual(wantOn, wantOn ? 'PENDING GITHUB' : 'PENDING GITHUB');
      setMsg(
        `Browser switch set to ${wantOn ? 'ON' : 'OFF'}. Paste a GitHub PAT below (Actions: write) to apply automatically, or toggle directly on GitHub Actions.`,
        true
      );
      return;
    }

    setMsg(`${wantOn ? 'Enabling' : 'Disabling'} TS & AP workflow on GitHub…`);
    try {
      const endpoint = `${WORKFLOW_API}/${wantOn ? 'enable' : 'disable'}`;
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`
        }
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      applyToggleVisual(wantOn, wantOn ? 'AUTOMATION ON' : 'AUTOMATION OFF');
      setMsg(`TS & AP automation is now ${wantOn ? 'ON' : 'OFF'} on GitHub.`);
    } catch (err) {
      applyToggleVisual(!wantOn, !wantOn ? 'AUTOMATION ON' : 'AUTOMATION OFF');
      setMsg(`Could not update GitHub (${err.message}). Verify PAT Actions permission or open GitHub Actions directly.`, true);
    }
  }

  async function handleRunNow() {
    const token = getStoredToken();
    if (!token) {
      window.open(WORKFLOW_URL, '_blank', 'noopener,noreferrer');
      setMsg('Opened GitHub Actions in a new tab—click "Run workflow" for ts-ap, or save a PAT below for 1-click triggering.');
      return;
    }
    setMsg('Triggering TS & AP workflow run on GitHub…');
    try {
      const res = await fetch(`${WORKFLOW_API}/dispatches`, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          ref: 'main',
          inputs: { channel: 'ts-ap', dry_run: 'false' }
        })
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      setMsg('Triggered live TS & AP run on GitHub Actions!');
    } catch (err) {
      setMsg(`Trigger failed (${err.message}). Check token permissions or run directly on GitHub Actions.`, true);
    }
  }

  function wireEvents() {
    lockForm?.addEventListener('submit', async e => {
      e.preventDefault();
      const entered = String(passcodeInput?.value || '').trim();
      const digest = await sha256Hex(entered);
      const ok = digest ? digest === PASSCODE_HASH : entered === 'enroot2026';
      if (ok) {
        if (lockError) lockError.hidden = true;
        if (passcodeInput) passcodeInput.value = '';
        try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (_) {}
        showUnlockedState(true);
      } else {
        if (lockError) {
          lockError.textContent = 'Incorrect passcode. Please try again.';
          lockError.hidden = false;
        }
        passcodeInput?.focus();
      }
    });

    lockBtn?.addEventListener('click', () => {
      try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
      showUnlockedState(false);
    });

    toggleInput?.addEventListener('change', handleToggleChange);
    runNowBtn?.addEventListener('click', handleRunNow);

    tokenSaveBtn?.addEventListener('click', () => {
      const val = String(tokenInput?.value || '').trim();
      if (!val || val.startsWith('••••')) return;
      try {
        localStorage.setItem(TOKEN_KEY, val);
        setMsg('Saved GitHub token in this browser. Syncing workflow state…');
        loadWorkflowState();
      } catch (_) {}
    });

    tokenClearBtn?.addEventListener('click', () => {
      try { localStorage.removeItem(TOKEN_KEY); } catch (_) {}
      if (tokenInput) tokenInput.value = '';
      setMsg('Cleared stored GitHub token.');
      loadWorkflowState();
    });
  }

  wireEvents();
  const alreadyUnlocked = (() => {
    try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch (_) { return false; }
  })();
  showUnlockedState(alreadyUnlocked);
})();
