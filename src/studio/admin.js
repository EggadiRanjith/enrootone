(() => {
  const PASSCODE_HASH = '4dd53ff274e6dcc3fe6a19e6ffd679a68584ca250aee1e710c4fb8aa9ad4ecb1';
  const SESSION_KEY = 'enrootone_admin_unlocked_v1';
  const SESSION_TS_KEY = 'enrootone_admin_unlocked_at';
  const SESSION_TTL_MS = 30 * 60 * 1000;
  const TOKEN_KEY = 'enrootone_gh_actions_pat';
  const REPO_OWNER = 'EggadiRanjith';
  const REPO_NAME = 'enrootone';
  const WORKFLOW_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/actions/workflows/autopost.yml`;
  const WORKFLOW_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/actions/workflows/autopost.yml`;
  const VIDEO_WORKFLOW_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/actions/workflows/autopost-video.yml`;
  const VIDEO_WORKFLOW_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/actions/workflows/autopost-video.yml`;
  const ROOT_PREFIX = (document.querySelector('script[src*="src/studio/"]')?.getAttribute('src') || '').startsWith('../') ? '../' : '';

  const CHANNEL_PAGES = {
    'ts-ap': { title: 'Telugu (TS & AP)', page: 'card.html' },
    'india': { title: 'India News (English)', page: 'card.html' }
  };

  const lockSection = document.getElementById('admin-lock');
  const appSection = document.getElementById('admin-app');
  const lockForm = document.getElementById('admin-lock-form');
  const passcodeInput = document.getElementById('admin-passcode-input');
  const lockError = document.getElementById('admin-lock-error');
  const unlockBtn = document.getElementById('admin-unlock-btn');
  const lockBtn = document.getElementById('admin-lock-btn');

  const globalToggle = document.getElementById('global-wf-toggle');
  const globalLabel = document.getElementById('global-wf-label');
  const globalBadge = document.getElementById('global-wf-badge');
  const patBadge = document.getElementById('pat-status-badge');
  const refreshBtn = document.getElementById('admin-refresh-btn');
  const tokenBox = document.getElementById('admin-token-box');
  const globalDesc = document.getElementById('global-wf-desc');
  const globalMsg = document.getElementById('admin-global-msg');
  const tokenInput = document.getElementById('gh-token-input');
  const tokenSaveBtn = document.getElementById('gh-token-save');
  const tokenClearBtn = document.getElementById('gh-token-clear');
  const hubEl = document.getElementById('admin-channels-hub');

  const channelConfigs = {};
  const channelPending = {};
  const channelStates = {};
  const channelShas = {};
  const pendingShas = {};

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function sha256Hex(text) {
    if (window.crypto?.subtle) {
      const buf = new TextEncoder().encode(String(text || ''));
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return '';
  }

  function getToken() {
    try {
      return (localStorage.getItem(TOKEN_KEY) || '').trim();
    } catch (_) {
      return '';
    }
  }

  function setGlobalMsg(msg, isWarn = false) {
    if (!globalMsg) return;
    globalMsg.textContent = msg;
    globalMsg.className = `admin-action-msg ${isWarn ? 'warn' : ''}`;
  }

  function setButtonBusy(button, label) {
    if (!button) return;
    if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
    button.disabled = true;
    button.classList.add('is-loading');
    button.setAttribute('aria-busy', 'true');
    if (label) button.textContent = label;
  }

  function clearButtonBusy(button, label, keepDisabled = false) {
    if (!button) return;
    button.textContent = label ?? button.dataset.idleLabel ?? button.textContent;
    delete button.dataset.idleLabel;
    button.classList.remove('is-loading');
    button.removeAttribute('aria-busy');
    button.disabled = keepDisabled;
  }

  function syncPatBadge() {
    if (!patBadge) return;
    const hasPat = Boolean(getToken());
    patBadge.textContent = hasPat ? 'PAT CONNECTED' : 'PAT NEEDED FOR SAVES';
    patBadge.className = `desk-pill ${hasPat ? 'ok-pill' : 'warn-pill'}`;
  }

  function promptTokenConnection(reasonMsg) {
    if (tokenBox) {
      tokenBox.open = true;
      tokenBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setGlobalMsg(reasonMsg || 'Paste your fine-grained GitHub PAT below to enable saving changes from this browser.', true);
    tokenInput?.focus();
  }

  function buildPendingCaption(item) {
    if (item?.socialCaption) return String(item.socialCaption).trim();
    const card = item?.cardData || {};
    const parts = [card.headline || item?.story?.title || '', card.summary || ''].filter(Boolean);
    const link = item?.story?.link || '';
    if (link) parts.push(`Read more: ${link}`);
    return parts.join('\n\n').trim();
  }

  function formatRelativeTime(ts) {
    const ms = Date.now() - Number(ts || 0);
    if (!ts || Number.isNaN(ms) || ms < 0) return '';
    const mins = Math.round(ms / 60000);
    if (mins < 60) return `${Math.max(1, mins)}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 48) return `${hrs}h ago`;
    return `${Math.round(hrs / 24)}d ago`;
  }

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }

  function decodeBase64Utf8(b64) {
    const bin = atob(String(b64 || '').replace(/\n/g, ''));
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function touchSession() {
    try {
      if (sessionStorage.getItem(SESSION_KEY) === '1') {
        sessionStorage.setItem(SESSION_TS_KEY, String(Date.now()));
      }
    } catch (_) {}
  }

  function showUnlockedState(unlocked) {
    if (lockSection) lockSection.hidden = unlocked;
    if (appSection) appSection.hidden = !unlocked;
    if (lockBtn) lockBtn.hidden = !unlocked;
    if (unlocked) {
      touchSession();
      loadHub();
    }
  }

  async function loadMasterWorkflow() {
    const token = getToken();
    syncPatBadge();
    if (tokenInput && token) tokenInput.value = '••••••••••••';
    try {
      const headers = { Accept: 'application/vnd.github+json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const [wfImgRes, wfVidRes, runsRes] = await Promise.all([
        fetch(WORKFLOW_API, { headers }),
        fetch(VIDEO_WORKFLOW_API, { headers }),
        fetch(`${WORKFLOW_API}/runs?per_page=1`, { headers })
      ]);
      if (!wfImgRes.ok) throw new Error(`HTTP ${wfImgRes.status}`);
      const wfImg = await wfImgRes.json();
      const wfVid = wfVidRes.ok ? await wfVidRes.json() : { state: wfImg.state };
      const runsData = runsRes.ok ? await runsRes.json() : null;
      const lastRun = runsData?.workflow_runs?.[0];
      const active = wfImg.state === 'active' || wfVid.state === 'active';
      const bothActive = wfImg.state === 'active' && wfVid.state === 'active';
      if (globalToggle) globalToggle.checked = active;
      if (globalLabel) globalLabel.textContent = active ? 'ON' : 'OFF';
      if (globalBadge) {
        globalBadge.textContent = bothActive ? 'BOTH RUNNERS ACTIVE' : (active ? 'PARTIAL ACTIVE' : 'RUNNERS PAUSED');
        globalBadge.className = `desk-pill ${active ? '' : 'subtle'}`;
      }
      if (globalDesc) {
        const runNote = lastRun
          ? ` Last image run: ${lastRun.conclusion || lastRun.status} (${new Date(lastRun.updated_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}).`
          : '';
        globalDesc.textContent = (active
          ? `Carousel (${wfImg.state}) & Video (${wfVid.state}) runners ready. Individual toggles below stop disabled formats at initial check.`
          : 'Both Carousel and Video cron runners are PAUSED cleanly on GitHub.') + runNote;
      }
    } catch (_) {
      if (globalBadge) globalBadge.textContent = 'GITHUB STATUS UNAVAILABLE';
    }
  }

  async function fetchRepoJson(relPath, shaStore, id, fallbackValue, required = false) {
    const token = getToken();
    if (token) {
      try {
        const res = await fetch(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${relPath}`, {
          headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const payload = await res.json();
          if (shaStore) shaStore[id] = payload.sha;
          return JSON.parse(decodeBase64Utf8(payload.content));
        }
      } catch (_) {}
    }
    try {
      const localRes = await fetch(`${ROOT_PREFIX}${relPath}?t=${Date.now()}`);
      if (localRes.ok) return await localRes.json();
    } catch (_) {}
    if (required) throw new Error(`Failed loading ${id}`);
    return fallbackValue;
  }

  async function putRepoJson(relPath, shaStore, id, data, commitMsg, token) {
    const apiPath = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${relPath}`;
    const sendPut = async () => {
      if (!shaStore[id]) {
        const cur = await fetch(apiPath, { headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` } });
        if (cur.ok) shaStore[id] = (await cur.json()).sha;
      }
      return fetch(apiPath, {
        method: 'PUT',
        headers: {
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          message: commitMsg,
          content: encodeBase64Utf8(JSON.stringify(data, null, 2) + '\n'),
          sha: shaStore[id]
        })
      });
    };
    let putRes = await sendPut();
    if (putRes.status === 409) {
      delete shaStore[id];
      putRes = await sendPut();
    }
    if (!putRes.ok) throw new Error(`GitHub API ${putRes.status}`);
    const saved = await putRes.json();
    shaStore[id] = saved.content?.sha || shaStore[id];
    return saved;
  }

  const fetchChannelConfig = id => fetchRepoJson(`config/channels/${id}.json`, channelShas, id, null, true);
  const fetchChannelPending = id => fetchRepoJson(`data/pending/${id}.json`, pendingShas, id, []);
  const fetchChannelState = id => fetchRepoJson(`data/state/${id}.json`, null, id, { published: [], blocked: [], seen: {} });

  function renderChannelCards(ids) {
    if (!hubEl) return;
    hubEl.innerHTML = ids.map(id => {
      const cfg = channelConfigs[id];
      const pendingList = Array.isArray(channelPending[id]) ? channelPending[id] : [];
      const st = channelStates[id] || {};
      const pubCount = Array.isArray(st.published) ? st.published.length : 0;
      const blockedCount = Array.isArray(st.blocked) ? st.blocked.length : 0;
      const failedList = Array.isArray(st.failed) ? st.failed : [];
      const failedBanner = failedList.length
        ? `<p class="admin-action-msg warn" role="status">${failedList.length} recent failure(s): ${escHtml(failedList[0]?.errors?.[0] || failedList[0]?.title || 'Check Actions log')}</p>`
        : '';
      const meta = CHANNEL_PAGES[id] || { title: id.toUpperCase(), page: 'card.html' };
      const sheetHref = cfg.sheetId ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cfg.sheetId)}/edit` : '';
      const c = cfg.constraints || {};
      const autoOn = cfg.automationEnabled === true;
      const postOn = cfg.autoPostEnabled === true;
      const carouselOn = cfg.carouselEnabled !== false;
      const staticVideoOn = cfg.staticVideoEnabled !== false;
      const incidentVideoOn = cfg.incidentVideoEnabled !== false;
      const cinemaModeOn = String(cfg.videoLayoutStyle || 'cinema-9x16').toLowerCase() !== 'legacy-boxed';

      const pendingHtml = pendingList.length
        ? `<div class="admin-pending-box">
            <div class="admin-pending-head">
              <strong>Waiting for Admin Approval (${pendingList.length})</strong>
              <button type="button" class="mini-btn danger ch-discard-all-btn">Discard All</button>
            </div>
            <div class="admin-pending-list">
            ${pendingList.map(item => `
              <div class="admin-pending-row" data-item-id="${escHtml(item.id)}">
                <div class="admin-pending-info">
                  <b>${escHtml(item.preset?.number || '')} · ${escHtml(item.cardData?.headline || item.story?.title || item.id)}</b>
                  ${item.cardData?.summary ? `<p class="admin-pending-summary">${escHtml(item.cardData.summary)}</p>` : ''}
                  <small>${escHtml(item.holdReason || 'Queued by Admin gate')} · ${(item.cardData?.slides || []).length + 1} slides${item.queuedAt ? ` · ${escHtml(formatRelativeTime(item.queuedAt))}` : ''}</small>
                </div>
                <div class="admin-pending-actions">
                  ${item.story?.link ? `<a class="mini-btn" href="${escHtml(item.story.link)}" target="_blank" rel="noopener noreferrer">Story ↗</a>` : ''}
                  <button type="button" class="mini-btn ch-copy-cap-btn" data-cap-id="${escHtml(item.id)}">Copy Caption</button>
                  <button type="button" class="mini-btn ch-approve-btn" data-approve-id="${escHtml(item.id)}">Approve &amp; Post</button>
                  <button type="button" class="mini-btn danger ch-discard-btn" data-discard-id="${escHtml(item.id)}">Discard</button>
                </div>
              </div>`).join('')}
            </div>
          </div>`
        : '';

      return `
        <article class="admin-channel-card" data-channel="${escHtml(id)}">
          <div class="admin-ch-top">
            <div>
              <span class="admin-dot" style="background:${escHtml(cfg.accentHex || '#ad342b')}"></span>
              <div>
                <strong>${escHtml(meta.title)}</strong>
                <div class="admin-brand-sub">${escHtml(cfg.postingBrand || id)} · Google Sheet Curator</div>
              </div>
            </div>
            ${sheetHref ? `<a class="ghost-button admin-open-test" href="${escHtml(sheetHref)}" target="_blank" rel="noopener noreferrer">Open Sheet ↗</a>` : `<a class="ghost-button admin-open-test" href="${escHtml(meta.page)}">Preview ↗</a>`}
          </div>

          <div class="admin-kpis admin-kpis-3" aria-label="${escHtml(meta.title)} queue metrics">
            <div><b>${pubCount}</b><span>Published</span></div>
            <div><b>${pendingList.length}</b><span>Pending</span></div>
            <div><b>${blockedCount}</b><span>Skipped</span></div>
          </div>

          <div class="admin-switches-pair">
            <div class="admin-toggle-row compact">
              <div>
                <b class="admin-toggle-title">Automation Pipeline</b>
                <p class="admin-toggle-sub">Read Google Sheet READY rows, render slides &amp; audit</p>
              </div>
              <label class="admin-switch">
                <input type="checkbox" class="ch-auto-toggle" ${autoOn ? 'checked' : ''}>
                <span class="admin-switch-slider"></span>
                <span class="admin-switch-text">${autoOn ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div class="admin-toggle-row compact">
              <div>
                <b class="admin-toggle-title">Auto-Post IG &amp; FB</b>
                <p class="admin-toggle-sub">${postOn ? 'Publishes directly when checks pass' : 'Safe Hold Mode (does not publish yet)'}</p>
              </div>
              <label class="admin-switch">
                <input type="checkbox" class="ch-post-toggle" ${postOn ? 'checked' : ''}>
                <span class="admin-switch-slider"></span>
                <span class="admin-switch-text">${postOn ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div class="admin-toggle-row compact">
              <div>
                <b class="admin-toggle-title">Carousel Posts</b>
                <p class="admin-toggle-sub">${carouselOn ? 'Slide carousels active (status=READY)' : 'Stopped cleanly at initial check'}</p>
              </div>
              <label class="admin-switch">
                <input type="checkbox" class="ch-carousel-toggle" ${carouselOn ? 'checked' : ''}>
                <span class="admin-switch-slider"></span>
                <span class="admin-switch-text">${carouselOn ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div class="admin-toggle-row compact">
              <div>
                <b class="admin-toggle-title">3.1s News Video Reels</b>
                <p class="admin-toggle-sub">${staticVideoOn ? 'Auto 3.1s news videos active' : 'Stopped cleanly at initial check'}</p>
              </div>
              <label class="admin-switch">
                <input type="checkbox" class="ch-static-video-toggle" ${staticVideoOn ? 'checked' : ''}>
                <span class="admin-switch-slider"></span>
                <span class="admin-switch-text">${staticVideoOn ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div class="admin-toggle-row compact">
              <div>
                <b class="admin-toggle-title">Incident Video Reels</b>
                <p class="admin-toggle-sub">${incidentVideoOn ? 'Cloudinary video_url Reels active' : 'Stopped cleanly at initial check'}</p>
              </div>
              <label class="admin-switch">
                <input type="checkbox" class="ch-incident-video-toggle" ${incidentVideoOn ? 'checked' : ''}>
                <span class="admin-switch-slider"></span>
                <span class="admin-switch-text">${incidentVideoOn ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div class="admin-toggle-row compact">
              <div>
                <b class="admin-toggle-title">9:16 Cinema Reels Style</b>
                <p class="admin-toggle-sub">${cinemaModeOn ? 'Full-screen 9:16 center-focus cinema layout' : 'Old Boxed Editorial Card fallback layout'}</p>
              </div>
              <label class="admin-switch">
                <input type="checkbox" class="ch-cinema-toggle" ${cinemaModeOn ? 'checked' : ''}>
                <span class="admin-switch-slider"></span>
                <span class="admin-switch-text">${cinemaModeOn ? '9:16' : 'OLD'}</span>
              </label>
            </div>
          </div>

          <div class="admin-constraints-grid">
            <label>Min Slide Chars
              <input type="number" class="ch-c-minchars" min="150" max="600" value="${Number(c.minSlideChars) || 300}">
            </label>
            <label>Max Story Age (hrs)
              <input type="number" class="ch-c-maxage" min="4" max="168" value="${Number(c.maxStoryAgeHours) || 72}">
            </label>
            <label>Max Posts / Run
              <input type="number" class="ch-c-maxposts" min="1" max="20" value="${Number(c.maxPostsPerRun) || 10}">
            </label>
          </div>

          <div class="admin-checks-row">
            <label class="retention-label"><input type="checkbox" class="ch-c-white" ${c.rejectWhitePoster !== false ? 'checked' : ''}><span>Reject White Posters</span></label>
            <label class="retention-label"><input type="checkbox" class="ch-c-sensitive" ${c.holdSensitive === true ? 'checked' : ''}><span>Hold Sensitive Beats</span></label>
          </div>

          ${pendingHtml}
          ${failedBanner}

          <p class="admin-action-msg ch-status-msg" role="status"></p>

          <div class="admin-action-bar">
            <button type="button" class="download-button ch-save-btn">Save ${escHtml(meta.title)} Settings</button>
            <button type="button" class="secondary-btn ch-run-btn">Run Images Now</button>
            <button type="button" class="secondary-btn ch-run-video-btn">Run Video Reel Now</button>
          </div>
        </article>`;
    }).join('');

    hubEl.querySelectorAll('.admin-channel-card').forEach(wireCardEvents);
  }

  function wireCardEvents(card) {
    const id = card.dataset.channel;
    const autoChk = card.querySelector('.ch-auto-toggle');
    const postChk = card.querySelector('.ch-post-toggle');
    const carouselChk = card.querySelector('.ch-carousel-toggle');
    const staticVideoChk = card.querySelector('.ch-static-video-toggle');
    const incidentVideoChk = card.querySelector('.ch-incident-video-toggle');
    const cinemaChk = card.querySelector('.ch-cinema-toggle');
    const saveBtn = card.querySelector('.ch-save-btn');
    const runBtn = card.querySelector('.ch-run-btn');
    const runVideoBtn = card.querySelector('.ch-run-video-btn');
    const msgEl = card.querySelector('.ch-status-msg');

    const showCardMsg = (txt, isWarn = false) => {
      if (!msgEl) return;
      msgEl.textContent = txt;
      msgEl.className = `admin-action-msg ch-status-msg ${isWarn ? 'warn' : ''}`;
    };

    const markDirty = () => {
      card.classList.add('is-dirty');
      if (saveBtn) saveBtn.textContent = `Save Changes (${metaTitle(id)})`;
      showCardMsg('Unsaved edits — click Save to apply on GitHub.');
    };

    const metaTitle = chId => CHANNEL_PAGES[chId]?.title || chId.toUpperCase();

    autoChk?.addEventListener('change', () => {
      autoChk.parentElement.querySelector('.admin-switch-text').textContent = autoChk.checked ? 'ON' : 'OFF';
      markDirty();
    });
    postChk?.addEventListener('change', () => {
      postChk.parentElement.querySelector('.admin-switch-text').textContent = postChk.checked ? 'ON' : 'OFF';
      const sub = postChk.closest('.admin-toggle-row')?.querySelector('.admin-toggle-sub');
      if (sub) sub.textContent = postChk.checked ? 'Publishes directly when checks pass' : 'Safe Hold Mode (does not publish yet)';
      markDirty();
    });
    [
      [carouselChk, 'Slide carousels active (status=READY)'],
      [staticVideoChk, 'Auto 3.1s news videos active'],
      [incidentVideoChk, 'Cloudinary video_url Reels active']
    ].forEach(([chk, onText]) => {
      chk?.addEventListener('change', () => {
        chk.parentElement.querySelector('.admin-switch-text').textContent = chk.checked ? 'ON' : 'OFF';
        const sub = chk.closest('.admin-toggle-row')?.querySelector('.admin-toggle-sub');
        if (sub) sub.textContent = chk.checked ? onText : 'Stopped cleanly at initial check';
        markDirty();
      });
    });
    cinemaChk?.addEventListener('change', () => {
      cinemaChk.parentElement.querySelector('.admin-switch-text').textContent = cinemaChk.checked ? '9:16' : 'OLD';
      const sub = cinemaChk.closest('.admin-toggle-row')?.querySelector('.admin-toggle-sub');
      if (sub) sub.textContent = cinemaChk.checked ? 'Full-screen 9:16 center-focus cinema layout' : 'Old Boxed Editorial Card fallback layout';
      markDirty();
    });
    card.querySelectorAll('.admin-constraints-grid input, .admin-checks-row input').forEach(inp => {
      inp.addEventListener('change', markDirty);
    });

    saveBtn?.addEventListener('click', async () => {
      const minSlide = Math.max(200, Math.min(600, Number(card.querySelector('.ch-c-minchars')?.value) || 300));
      const maxAge = Math.max(4, Math.min(168, Number(card.querySelector('.ch-c-maxage')?.value) || 72));
      const maxPosts = Math.max(1, Math.min(20, Number(card.querySelector('.ch-c-maxposts')?.value) || 10));

      const cfg = { ...channelConfigs[id] };
      cfg.automationEnabled = Boolean(autoChk?.checked);
      cfg.autoPostEnabled = Boolean(postChk?.checked);
      cfg.carouselEnabled = Boolean(carouselChk?.checked);
      cfg.staticVideoEnabled = Boolean(staticVideoChk?.checked);
      cfg.incidentVideoEnabled = Boolean(incidentVideoChk?.checked);
      cfg.videoLayoutStyle = cinemaChk?.checked === false ? 'legacy-boxed' : 'cinema-9x16';
      cfg.constraints = {
        ...cfg.constraints,
        minSlideChars: minSlide,
        minTotalChars: Math.max(360, minSlide + 120),
        maxStoryAgeHours: maxAge,
        maxPostsPerRun: maxPosts,
        rejectWhitePoster: Boolean(card.querySelector('.ch-c-white')?.checked),
        holdSensitive: Boolean(card.querySelector('.ch-c-sensitive')?.checked)
      };

      const token = getToken();
      if (!token) {
        promptTokenConnection(`Connect your GitHub Token above to push updates to config/channels/${id}.json on GitHub.`);
        showCardMsg(`GitHub Token required — paste PAT in the open box above to save ${id}.json.`, true);
        return;
      }

      setButtonBusy(saveBtn, `Saving ${metaTitle(id)}…`);
      showCardMsg(`Saving ${id}.json to GitHub…`);
      try {
        await putRepoJson(
          `config/channels/${id}.json`,
          channelShas,
          id,
          cfg,
          `chore(admin): update ${id} automation=${cfg.automationEnabled} autoPost=${cfg.autoPostEnabled}`,
          token
        );
        channelConfigs[id] = cfg;
        card.classList.remove('is-dirty');
        clearButtonBusy(saveBtn, `Save ${metaTitle(id)} Settings`);
        showCardMsg(`Saved ${id} settings cleanly to GitHub!`);
      } catch (err) {
        showCardMsg(`Save failed (${err.message}). Verify PAT has Contents: write permission.`, true);
        clearButtonBusy(saveBtn, `Save ${metaTitle(id)} Settings`);
      } finally {
        if (saveBtn?.classList.contains('is-loading')) clearButtonBusy(saveBtn, `Save ${metaTitle(id)} Settings`);
      }
    });

    const wireDispatchButton = (btn, apiUrl, webUrl, label, idleLabel) => {
      btn?.addEventListener('click', async () => {
        const token = getToken();
        if (!token) {
          window.open(webUrl, '_blank', 'noopener,noreferrer');
          showCardMsg(`Opened GitHub Actions—choose "${id}" under Run workflow, or connect PAT above for 1-click runs.`);
          return;
        }
        setButtonBusy(btn, `Starting ${label}…`);
        showCardMsg(`Dispatching ${id} ${label} run on GitHub Actions…`);
        try {
          const res = await fetch(`${apiUrl}/dispatches`, {
            method: 'POST',
            headers: {
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ ref: 'main', inputs: { channel: id, dry_run: 'false', force_run: 'true' } })
          });
          if (!res.ok) throw new Error(`GitHub API ${res.status}`);
          showCardMsg(`Started ${id} ${label} run on GitHub Actions!`);
        } catch (err) {
          showCardMsg(`Run dispatch failed (${err.message}).`, true);
        } finally {
          clearButtonBusy(btn, idleLabel);
        }
      });
    };

    wireDispatchButton(runBtn, WORKFLOW_API, WORKFLOW_URL, 'images', 'Run Images Now');
    wireDispatchButton(runVideoBtn, VIDEO_WORKFLOW_API, VIDEO_WORKFLOW_URL, 'video reel', 'Run Video Reel Now');

    card.querySelectorAll('.ch-copy-cap-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const capId = btn.dataset.capId;
        const found = (channelPending[id] || []).find(it => it.id === capId);
        const txt = buildPendingCaption(found);
        if (!txt) return;
        try {
          await navigator.clipboard.writeText(txt);
          const prev = btn.textContent;
          btn.textContent = 'Copied ✓';
          setTimeout(() => { btn.textContent = prev; }, 1600);
        } catch (_) {
          showCardMsg('Clipboard permission denied in this browser.', true);
        }
      });
    });

    card.querySelectorAll('.ch-approve-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const approveId = btn.dataset.approveId;
        const token = getToken();
        if (!token) {
          promptTokenConnection(`Save your GitHub PAT above for 1-click approve, or open GitHub Actions to run approve_id="${approveId}".`);
          showCardMsg(`GitHub Token needed for 1-click approval — or trigger approve_id="${approveId}" on GitHub Actions.`, true);
          return;
        }
        setButtonBusy(btn, 'Publishing…');
        showCardMsg(`Approving & publishing [${approveId}] via GitHub Actions…`);
        try {
          const res = await fetch(`${WORKFLOW_API}/dispatches`, {
            method: 'POST',
            headers: {
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ ref: 'main', inputs: { channel: id, dry_run: 'false', approve_id: approveId } })
          });
          if (!res.ok) throw new Error(`GitHub API ${res.status}`);
          clearButtonBusy(btn, 'Dispatched ✓', true);
          showCardMsg(`Approved [${approveId}] — publishing job started! Refresh in ~30s to confirm removal.`);
        } catch (err) {
          showCardMsg(`Approve failed (${err.message}).`, true);
          clearButtonBusy(btn);
        }
      });
    });

    async function updatePendingList(nextList, commitMsg) {
      const token = getToken();
      if (!token) {
        promptTokenConnection(`Connect your GitHub Token above to update data/pending/${id}.json on GitHub.`);
        showCardMsg(`Connect your GitHub Token above to update data/pending/${id}.json.`, true);
        return false;
      }
      await putRepoJson(`data/pending/${id}.json`, pendingShas, id, nextList, commitMsg, token);
      channelPending[id] = nextList;
      renderChannelCards(['ts-ap', 'india']);
      return true;
    }

    card.querySelector('.ch-discard-all-btn')?.addEventListener('click', async btnEvt => {
      const btn = btnEvt.currentTarget;
      setButtonBusy(btn, 'Clearing…');
      try {
        const ok = await updatePendingList([], `chore(admin): clear pending queue for ${id}`);
        if (!ok) clearButtonBusy(btn);
      } catch (err) {
        showCardMsg(`Clear queue failed (${err.message}).`, true);
        clearButtonBusy(btn);
      }
    });

    card.querySelectorAll('.ch-discard-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const discardId = btn.dataset.discardId;
        setButtonBusy(btn, 'Removing…');
        const nextList = (channelPending[id] || []).filter(item => item.id !== discardId);
        try {
          const ok = await updatePendingList(nextList, `chore(admin): discard pending story ${discardId} from ${id}`);
          if (!ok) clearButtonBusy(btn);
        } catch (err) {
          showCardMsg(`Discard failed (${err.message}).`, true);
          clearButtonBusy(btn);
        }
      });
    });
  }

  async function loadHub() {
    const ids = ['ts-ap', 'india'];
    await Promise.all([
      loadMasterWorkflow(),
      Promise.all(ids.map(async id => {
        const [cfg, pending, st] = await Promise.all([
          fetchChannelConfig(id),
          fetchChannelPending(id),
          fetchChannelState(id)
        ]);
        channelConfigs[id] = cfg;
        channelPending[id] = pending;
        channelStates[id] = st;
      })).then(() => renderChannelCards(ids)).catch(err => {
        if (hubEl) hubEl.innerHTML = `<div class="empty-desk">Unable to load channel configurations: ${escHtml(err.message)}</div>`;
      })
    ]);
  }

  refreshBtn?.addEventListener('click', async () => {
    setButtonBusy(refreshBtn, 'Refreshing…');
    try {
      await loadHub();
      setGlobalMsg('Reloaded live channel configurations, pending queue, and run status.');
    } finally {
      clearButtonBusy(refreshBtn);
    }
  });

  globalToggle?.addEventListener('change', async () => {
    const wantOn = Boolean(globalToggle.checked);
    const token = getToken();
    if (!token) {
      globalToggle.checked = !wantOn;
      promptTokenConnection('Save your GitHub Token below (Actions: write) to switch the master workflow ON/OFF from here.');
      return;
    }
    globalToggle.disabled = true;
    globalToggle.setAttribute('aria-busy', 'true');
    if (globalBadge) {
      globalBadge.textContent = 'UPDATING…';
      globalBadge.className = 'desk-pill subtle is-loading';
    }
    setGlobalMsg(`${wantOn ? 'Enabling' : 'Pausing'} Carousel & Video workflows on GitHub…`);
    try {
      const action = wantOn ? 'enable' : 'disable';
      const [imgRes, vidRes] = await Promise.all([
        fetch(`${WORKFLOW_API}/${action}`, {
          method: 'PUT',
          headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` }
        }),
        fetch(`${VIDEO_WORKFLOW_API}/${action}`, {
          method: 'PUT',
          headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` }
        })
      ]);
      if (!imgRes.ok) throw new Error(`Carousel workflow GitHub API ${imgRes.status}`);
      if (!vidRes.ok) throw new Error(`Video workflow GitHub API ${vidRes.status}`);
      if (globalLabel) globalLabel.textContent = wantOn ? 'ON' : 'OFF';
      if (globalBadge) {
        globalBadge.textContent = wantOn ? 'BOTH RUNNERS ACTIVE' : 'RUNNERS PAUSED';
        globalBadge.className = `desk-pill ${wantOn ? '' : 'subtle'}`;
      }
      setGlobalMsg(`Both Carousel and Video workflows are now ${wantOn ? 'ON' : 'OFF'} on GitHub.`);
    } catch (err) {
      globalToggle.checked = !wantOn;
      setGlobalMsg(`Failed updating workflow (${err.message}).`, true);
      if (globalBadge) {
        globalBadge.textContent = 'UPDATE FAILED';
        globalBadge.className = 'desk-pill warn-pill';
      }
    } finally {
      globalToggle.disabled = false;
      globalToggle.removeAttribute('aria-busy');
    }
  });

  lockForm?.addEventListener('submit', async e => {
    e.preventDefault();
    setButtonBusy(unlockBtn, 'Checking…');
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
    clearButtonBusy(unlockBtn, 'Unlock');
  });

  lockBtn?.addEventListener('click', () => {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
    showUnlockedState(false);
  });

  tokenSaveBtn?.addEventListener('click', async () => {
    const val = String(tokenInput?.value || '').trim();
    if (!val || val.startsWith('••••')) return;
    setButtonBusy(tokenSaveBtn, 'Saving…');
    try {
      localStorage.setItem(TOKEN_KEY, val);
      syncPatBadge();
      setGlobalMsg('Saved GitHub token in this browser.');
      await loadHub();
    } catch (err) {
      setGlobalMsg(`Token save failed (${err.message}).`, true);
    } finally {
      clearButtonBusy(tokenSaveBtn, 'Save Token');
    }
  });

  tokenClearBtn?.addEventListener('click', async () => {
    setButtonBusy(tokenClearBtn, 'Clearing…');
    try { localStorage.removeItem(TOKEN_KEY); } catch (_) {}
    if (tokenInput) tokenInput.value = '';
    syncPatBadge();
    setGlobalMsg('Cleared stored GitHub token.');
    try {
      await loadHub();
    } catch (err) {
      setGlobalMsg(`Token clear refresh failed (${err.message}).`, true);
    } finally {
      clearButtonBusy(tokenClearBtn, 'Clear');
    }
  });

  const alreadyUnlocked = (() => {
    try {
      const ok = sessionStorage.getItem(SESSION_KEY) === '1';
      const ts = Number(sessionStorage.getItem(SESSION_TS_KEY) || 0);
      if (ok && (!ts || Date.now() - ts < SESSION_TTL_MS)) return true;
      sessionStorage.removeItem(SESSION_KEY);
      return false;
    } catch (_) {
      return false;
    }
  })();
  ['click', 'keydown'].forEach(evt => document.addEventListener(evt, touchSession, { passive: true }));
  setInterval(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY) === '1') {
        const ts = Number(sessionStorage.getItem(SESSION_TS_KEY) || 0);
        if (ts && Date.now() - ts >= SESSION_TTL_MS) {
          sessionStorage.removeItem(SESSION_KEY);
          showUnlockedState(false);
        }
      }
    } catch (_) {}
  }, 60 * 1000);
  showUnlockedState(alreadyUnlocked);
})();
