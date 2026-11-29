document.addEventListener('DOMContentLoaded', () => {
  const socket = io();

  let counters = [];
  let departments = [];
  let currentCounterId = null;
  let activeToken = null;
  let currentWaitingTokens = [];
  let timerInterval = null;

  const counterSelect = document.getElementById('counterSelect');
  const officerNameInput = document.getElementById('officerNameInput');
  const counterStatusSelect = document.getElementById('counterStatusSelect');
  const activeTokenContainer = document.getElementById('activeTokenContainer');
  const waitingQueueList = document.getElementById('waitingQueueList');
  const waitingBadge = document.getElementById('waitingBadge');
  const counterConfigInfo = document.getElementById('counterConfigInfo');
  const btnRefreshQueue = document.getElementById('btnRefreshQueue');

  // Modals
  const completeModal = document.getElementById('completeModal');
  const btnCloseCompleteModal = document.getElementById('btnCloseCompleteModal');
  const btnCancelComplete = document.getElementById('btnCancelComplete');
  const btnConfirmComplete = document.getElementById('btnConfirmComplete');
  const completionNotes = document.getElementById('completionNotes');
  const completeTokenNum = document.getElementById('completeTokenNum');

  const transferModal = document.getElementById('transferModal');
  const btnCloseTransferModal = document.getElementById('btnCloseTransferModal');
  const btnCancelTransfer = document.getElementById('btnCancelTransfer');
  const btnConfirmTransfer = document.getElementById('btnConfirmTransfer');
  const targetDeptSelect = document.getElementById('targetDeptSelect');
  const transferNotes = document.getElementById('transferNotes');
  const transferTokenNum = document.getElementById('transferTokenNum');

  // Auth elements
  const counterAuthBarrier = document.getElementById('counterAuthBarrier');
  const counterLoginError = document.getElementById('counterLoginError');
  const officerSessionBadge = document.getElementById('officerSessionBadge');

  function getStoredUser() {
    try {
      const raw = localStorage.getItem('gov_auth_user');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function checkCounterAuth() {
    const user = getStoredUser();
    if (!user || (user.role !== 'officer' && user.role !== 'admin')) {
      if (counterAuthBarrier) counterAuthBarrier.style.display = 'flex';
      return false;
    }
    if (counterAuthBarrier) counterAuthBarrier.style.display = 'none';
    if (officerSessionBadge) {
      officerSessionBadge.textContent = `${user.name} (${user.role.toUpperCase()})`;
    }
    return true;
  }

  window.handleCounterLoginSubmit = async function(e) {
    if (e) e.preventDefault();
    const username = document.getElementById('barrierUsername').value.trim();
    const password = document.getElementById('barrierPassword').value;

    try {
      if (counterLoginError) counterLoginError.style.display = 'none';
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'Login failed');
      }
      if (data.user.role !== 'officer' && data.user.role !== 'admin') {
        throw new Error('Staff or Officer credentials required for Counter Desk');
      }

      localStorage.setItem('gov_auth_token', data.token);
      localStorage.setItem('gov_auth_user', JSON.stringify(data.user));

      if (window.parent && window.parent.updateAuthNavUI) {
        window.parent.updateAuthNavUI();
      }

      checkCounterAuth();
      init();
    } catch (err) {
      if (counterLoginError) {
        counterLoginError.textContent = err.message || 'Authentication failed';
        counterLoginError.style.display = 'block';
      }
    }
  };

  window.handleCounterLogout = function() {
    localStorage.removeItem('gov_auth_token');
    localStorage.removeItem('gov_auth_user');
    if (window.parent && window.parent.updateAuthNavUI) {
      window.parent.updateAuthNavUI();
    }
    checkCounterAuth();
  };

  // Load Initial Metadata
  async function init() {
    if (!checkCounterAuth()) return;

    try {
      const currentUser = getStoredUser();
      const [countersRes, deptsRes] = await Promise.all([
        fetch('/api/counters').then(r => r.json()),
        fetch('/api/departments').then(r => r.json())
      ]);

      if (countersRes.success) {
        counters = countersRes.data;
        populateCountersDropdown();
      }

      if (deptsRes.success) {
        departments = deptsRes.data;
        populateTargetDeptsDropdown();
      }

      // Check saved counter in localStorage, or assigned counter for this officer, or default to first
      const savedCounterId = localStorage.getItem('gov_selected_counter_id');
      const assignedCounterId = currentUser?.counterId;

      if (assignedCounterId && counters.some(c => c.id === assignedCounterId)) {
        counterSelect.value = assignedCounterId;
        onCounterChanged(assignedCounterId);
      } else if (savedCounterId && counters.some(c => c.id === savedCounterId)) {
        counterSelect.value = savedCounterId;
        onCounterChanged(savedCounterId);
      } else if (counters.length > 0) {
        counterSelect.value = counters[0].id;
        onCounterChanged(counters[0].id);
      }
    } catch (e) {
      console.error('Init failed:', e);
    }
  }

  function populateCountersDropdown() {
    counterSelect.innerHTML = '<option value="">-- Choose Counter --</option>';
    counters.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.name} (${c.officerName || 'Unassigned'})`;
      counterSelect.appendChild(opt);
    });
  }

  function populateTargetDeptsDropdown() {
    targetDeptSelect.innerHTML = '';
    departments.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = `${d.code} - ${d.name}`;
      targetDeptSelect.appendChild(opt);
    });
  }

  function onCounterChanged(counterId) {
    currentCounterId = counterId;
    localStorage.setItem('gov_selected_counter_id', counterId);

    const counter = counters.find(c => c.id === counterId);
    if (!counter) return;

    officerNameInput.value = counter.officerName || '';
    counterStatusSelect.value = counter.status || 'OPEN';

    // Update config description
    const assignedDepts = departments
      .filter(d => counter.deptIds && counter.deptIds.includes(d.id))
      .map(d => `<strong>${d.name} (${d.code})</strong>`)
      .join(', ');

    counterConfigInfo.innerHTML = `
      Serving Departments: ${assignedDepts || 'All general departments'} &bull;
      Current Operational Mode: <span class="badge ${counter.status === 'OPEN' ? 'badge-serving' : 'badge-noshow'}">${counter.status}</span>
    `;

    loadCounterQueue();
  }

  counterSelect.addEventListener('change', (e) => {
    onCounterChanged(e.target.value);
  });

  // Update officer name or status
  async function updateCounterSettings() {
    if (!currentCounterId) return;
    try {
      await fetch(`/api/counters/${currentCounterId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: counterStatusSelect.value,
          officerName: officerNameInput.value.trim()
        })
      });
    } catch (err) {
      console.error('Error updating counter settings:', err);
    }
  }

  officerNameInput.addEventListener('change', updateCounterSettings);
  counterStatusSelect.addEventListener('change', updateCounterSettings);

  // Fetch queue and active token for current counter
  async function loadCounterQueue() {
    if (!currentCounterId) return;

    try {
      const res = await fetch(`/api/counters/${currentCounterId}/queue`);
      const data = await res.json();
      if (data.success) {
        const { counter, waitingTokens, count } = data.data;
        activeToken = counter.currentToken;
        currentWaitingTokens = waitingTokens || [];
        renderActiveToken(counter.currentToken);
        renderWaitingList(waitingTokens);
        waitingBadge.textContent = `${count} waiting`;
      }
    } catch (err) {
      console.error('Failed to load queue:', err);
    }
  }

  btnRefreshQueue.addEventListener('click', loadCounterQueue);

  // Format stopwatch duration mm:ss
  function formatDuration(startTimeIso) {
    if (!startTimeIso) return '00:00';
    const elapsedSec = Math.max(0, Math.floor((Date.now() - new Date(startTimeIso).getTime()) / 1000));
    const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const secs = String(elapsedSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function startLiveTimer(startTimeIso) {
    if (timerInterval) clearInterval(timerInterval);
    const timerEl = document.getElementById('tokenTimerDisplay');
    if (!timerEl) return;

    timerEl.textContent = formatDuration(startTimeIso);
    timerInterval = setInterval(() => {
      const el = document.getElementById('tokenTimerDisplay');
      if (el) {
        el.textContent = formatDuration(startTimeIso);
      } else {
        clearInterval(timerInterval);
      }
    }, 1000);
  }

  // Render active token box or empty prompt
  function renderActiveToken(token) {
    if (timerInterval) clearInterval(timerInterval);

    if (!token) {
      let optionsHtml = '<option value="">✨ Auto-Call Next in Priority Line (Recommended)</option>';
      if (currentWaitingTokens && currentWaitingTokens.length > 0) {
        currentWaitingTokens.forEach(t => {
          optionsHtml += `<option value="${t.id}">🎯 Call ${t.tokenNumber} &bull; ${escapeHtml(t.citizenName || 'Citizen')} (${t.deptName})${t.isPriority ? ' ★ Priority' : ''}</option>`;
        });
      }

      activeTokenContainer.innerHTML = `
        <div class="no-active-token" style="background:#ffffff; border:2px dashed #cbd5e1; border-radius:12px; padding:28px 24px; text-align:left; max-width:540px; margin:0 auto; box-shadow: var(--shadow-sm);">
          <div style="text-align: center; margin-bottom: 18px;">
            <div style="font-size: 2.6rem; margin-bottom: 6px;">📢</div>
            <h3 style="color: var(--gov-navy-900); font-size: 1.35rem; margin-bottom: 4px;">Desk Available &bull; Select Citizen to Call</h3>
            <p style="color: var(--text-muted); font-size: 0.88rem;">Select a specific waiting citizen or auto-call the next in line:</p>
          </div>

          <div class="form-group" style="margin-bottom: 18px;">
            <label class="form-label" for="selectWaitingTokenDirect" style="font-weight: 700; color: var(--gov-navy-900);">
              🎯 Choose Waiting Token to Call:
            </label>
            <select id="selectWaitingTokenDirect" class="form-control" style="font-size: 0.95rem; font-weight: 600; padding: 10px;">
              ${optionsHtml}
            </select>
          </div>

          <button id="btnCallNext" class="btn btn-primary btn-lg" style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px;">
            📢 Call Selected Citizen to Desk
          </button>
        </div>
      `;

      const btnCallNext = document.getElementById('btnCallNext');
      const selectWaitingTokenDirect = document.getElementById('selectWaitingTokenDirect');
      if (btnCallNext) {
        btnCallNext.addEventListener('click', () => {
          const selectedId = selectWaitingTokenDirect ? selectWaitingTokenDirect.value : null;
          callNext(selectedId || null);
        });
      }
      return;
    }

    const isServing = token.status === 'SERVING';
    let catBadge = '<span class="badge" style="background:#e2e8f0;">General Public</span>';
    if (token.category === 'senior') {
      catBadge = '<span class="badge badge-priority">👴 Senior Citizen (60+) Priority</span>';
    } else if (token.category === 'disability') {
      catBadge = '<span class="badge badge-priority">♿ Differently Abled (PwD) Priority</span>';
    } else if (token.category === 'pregnant') {
      catBadge = '<span class="badge badge-priority">🤱 Special Pass Priority</span>';
    }

    const calledTimeStr = token.calledAt ? new Date(token.calledAt).toLocaleTimeString() : 'Just now';

    activeTokenContainer.innerHTML = `
      <div class="active-token-card ${isServing ? 'serving' : ''}">
        <div class="token-headline">
          <div>
            <span class="badge ${isServing ? 'badge-serving' : 'badge-called'}" style="margin-bottom: 6px;">
              ${isServing ? '🟢 IN SERVICE' : '🟡 CALLED (AWAITING ARRIVAL)'}
            </span>
            <div class="token-display-box">${token.tokenNumber}</div>
            <div style="font-size: 0.95rem; color: var(--text-muted); font-weight: 600;">${token.deptName}</div>
          </div>
          <div class="token-timer-box">
            <div style="font-size: 0.78rem; color: var(--text-muted); text-transform: uppercase;">
              ${isServing ? 'Service Duration' : 'Called Elapsed'}
            </div>
            <div class="token-timer" id="tokenTimerDisplay">00:00</div>
            <div style="font-size: 0.75rem; color: var(--text-light);">Called at ${calledTimeStr}</div>
          </div>
        </div>

        <table class="citizen-info-table">
          <tr>
            <td>Citizen Name:</td>
            <td><strong>${token.citizenName || 'Citizen'}</strong></td>
          </tr>
          <tr>
            <td>Category & Priority:</td>
            <td>${catBadge}</td>
          </tr>
          <tr>
            <td>Mobile / Contact:</td>
            <td>${token.phone || 'Not provided'}</td>
          </tr>
          <tr>
            <td>Public Call Count:</td>
            <td><strong>${token.callCount || 1}</strong> announcement(s)</td>
          </tr>
        </table>

        <!-- Action Toolbar -->
        <div class="action-toolbar">
          ${!isServing ? `
            <button class="btn btn-warning" id="btnRecall">
              🔁 Recall Chime
            </button>
            <button class="btn btn-success" id="btnStartServing">
              ▶️ Start Service
            </button>
          ` : `
            <button class="btn btn-success" id="btnComplete">
              ✅ Complete Desk Service
            </button>
          `}
          <button class="btn btn-secondary" id="btnTransfer">
            🔀 Transfer
          </button>
          <button class="btn btn-danger" id="btnSkip">
            ⏭️ No-Show / Skip
          </button>
          ${isServing ? `
            <button class="btn btn-warning" id="btnRecall" title="Re-chime if needed">
              🔁 Re-announce
            </button>
          ` : ''}
        </div>
      </div>
    `;

    // Wire actions
    const btnRecall = document.getElementById('btnRecall');
    if (btnRecall) btnRecall.addEventListener('click', recall);

    const btnStartServing = document.getElementById('btnStartServing');
    if (btnStartServing) btnStartServing.addEventListener('click', startServing);

    const btnComplete = document.getElementById('btnComplete');
    if (btnComplete) btnComplete.addEventListener('click', openCompleteModal);

    const btnSkip = document.getElementById('btnSkip');
    if (btnSkip) btnSkip.addEventListener('click', skipToken);

    const btnTransfer = document.getElementById('btnTransfer');
    if (btnTransfer) btnTransfer.addEventListener('click', openTransferModal);

    // Start stopwatch
    startLiveTimer(isServing ? token.servedAt : token.calledAt);
  }

  // Render Waiting Queue List
  function renderWaitingList(tokens) {
    waitingQueueList.innerHTML = '';
    if (!tokens || tokens.length === 0) {
      waitingQueueList.innerHTML = `
        <div style="text-align: center; padding: 40px 16px; color: var(--text-muted);">
          <div style="font-size: 1.8rem; margin-bottom: 6px;">☕</div>
          <div>No citizens waiting in line for this counter.</div>
        </div>
      `;
      return;
    }

    tokens.forEach((t, idx) => {
      const row = document.createElement('div');
      row.className = `queue-item-row ${t.isPriority ? 'is-priority' : ''}`;

      const waitMins = Math.max(1, Math.round((Date.now() - new Date(t.createdAt).getTime()) / 60000));

      row.innerHTML = `
        <div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 0.8rem; color: #94a3b8; font-weight: 700;">#${idx + 1}</span>
            <span class="token-badge-sm">${t.tokenNumber}</span>
            ${t.isPriority ? '<span class="badge badge-priority" style="font-size: 0.65rem;">Priority</span>' : ''}
          </div>
          <div class="token-sub">${escapeHtml(t.citizenName || 'Citizen')} &bull; ${t.deptName}</div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 0.82rem; font-weight: 600; color: var(--text-main);">~${waitMins}m wait</div>
          <button class="btn btn-sm btn-secondary" style="margin-top: 4px; font-size: 0.74rem; padding: 2px 8px;" onclick="window.callSpecificToken('${t.id}')">
            📢 Call
          </button>
        </div>
      `;

      waitingQueueList.appendChild(row);
    });
  }

  // Action: Call Next Token (or specifically selected token)
  async function callNext(specificTokenId = null) {
    if (!currentCounterId) return;
    try {
      const body = specificTokenId ? JSON.stringify({ tokenId: specificTokenId }) : undefined;
      const res = await fetch(`/api/counters/${currentCounterId}/call-next`, {
        method: 'POST',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body
      });
      const data = await res.json();
      if (data.success) {
        if (!data.data.token) {
          alert('Queue is empty! No citizens waiting for this counter at the moment.');
        }
        loadCounterQueue();
      } else {
        alert(data.message || 'Could not call token');
      }
    } catch (err) {
      console.error('Call next failed:', err);
    }
  }

  window.callSpecificToken = async function (tokenId) {
    if (!currentCounterId) return;
    await callNext(tokenId);
  };

  // Action: Recall Token
  async function recall() {
    if (!currentCounterId) return;
    try {
      const res = await fetch(`/api/counters/${currentCounterId}/recall`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        loadCounterQueue();
      } else {
        alert(data.message || 'Recall failed');
      }
    } catch (err) {
      console.error('Recall error:', err);
    }
  }

  // Action: Start Serving
  async function startServing() {
    if (!currentCounterId) return;
    try {
      const res = await fetch(`/api/counters/${currentCounterId}/start-service`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        loadCounterQueue();
      } else {
        alert(data.message || 'Failed to start service');
      }
    } catch (err) {
      console.error('Start service error:', err);
    }
  }

  // Action: Complete Service Modal
  function openCompleteModal() {
    if (!activeToken) return;
    completeTokenNum.textContent = activeToken.tokenNumber;
    completionNotes.value = '';

    const sel = document.getElementById('selectNextAfterComplete');
    if (sel) {
      sel.innerHTML = `
        <option value="auto">✨ Complete & Auto-Call Next in Priority Line</option>
        <option value="none">⏹️ Complete Only (Stay Available at Desk)</option>
      `;
      if (currentWaitingTokens && currentWaitingTokens.length > 0) {
        currentWaitingTokens.forEach(t => {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = `🎯 Complete & Call ${t.tokenNumber} (${t.citizenName || 'Citizen'} - ${t.deptName})${t.isPriority ? ' ★ Priority' : ''}`;
          sel.appendChild(opt);
        });
      }
    }

    completeModal.classList.add('active');
  }

  function closeCompleteModal() {
    completeModal.classList.remove('active');
  }

  btnCloseCompleteModal.addEventListener('click', closeCompleteModal);
  btnCancelComplete.addEventListener('click', closeCompleteModal);

  btnConfirmComplete.addEventListener('click', async () => {
    if (!currentCounterId) return;

    btnConfirmComplete.disabled = true;
    btnConfirmComplete.textContent = 'Completing...';

    const sel = document.getElementById('selectNextAfterComplete');
    const nextChoice = sel ? sel.value : 'none';

    try {
      const res = await fetch(`/api/counters/${currentCounterId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: completionNotes.value.trim() })
      });
      const data = await res.json();
      closeCompleteModal();

      if (data.success) {
        if (nextChoice === 'auto') {
          await callNext(null);
        } else if (nextChoice !== 'none') {
          await callNext(nextChoice);
        } else {
          loadCounterQueue();
        }
      } else {
        alert(data.message || 'Failed to complete token');
        loadCounterQueue();
      }
    } catch (err) {
      console.error('Complete error:', err);
    } finally {
      btnConfirmComplete.disabled = false;
      btnConfirmComplete.textContent = 'Complete Desk Service';
    }
  });

  // Action: Skip / No-Show
  async function skipToken() {
    if (!activeToken || !currentCounterId) return;
    const confirmSkip = confirm(`Mark Token ${activeToken.tokenNumber} (${activeToken.citizenName}) as No-Show / Absent?`);
    if (!confirmSkip) return;

    try {
      const res = await fetch(`/api/counters/${currentCounterId}/skip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Citizen absent after public announcements' })
      });
      const data = await res.json();
      if (data.success) {
        loadCounterQueue();
      } else {
        alert(data.message || 'Failed to skip token');
      }
    } catch (err) {
      console.error('Skip error:', err);
    }
  }

  // Action: Transfer Modal
  function openTransferModal() {
    if (!activeToken) return;
    transferTokenNum.textContent = activeToken.tokenNumber;
    transferNotes.value = '';
    transferModal.classList.add('active');
  }

  function closeTransferModal() {
    transferModal.classList.remove('active');
  }

  btnCloseTransferModal.addEventListener('click', closeTransferModal);
  btnCancelTransfer.addEventListener('click', closeTransferModal);

  btnConfirmTransfer.addEventListener('click', async () => {
    if (!currentCounterId) return;
    try {
      const res = await fetch(`/api/counters/${currentCounterId}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetDeptId: targetDeptSelect.value,
          notes: transferNotes.value.trim()
        })
      });
      const data = await res.json();
      closeTransferModal();
      if (data.success) {
        loadCounterQueue();
      } else {
        alert(data.message || 'Transfer failed');
      }
    } catch (err) {
      console.error('Transfer error:', err);
    }
  });

  // Socket updates
  socket.on('queue:update', () => {
    loadCounterQueue();
  });

  function escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  init();
});
