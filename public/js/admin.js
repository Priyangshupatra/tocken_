document.addEventListener('DOMContentLoaded', () => {
  const socket = io();

  let allTokens = [];
  let currentMetrics = {};
  let currentCounters = [];
  let currentDepartments = [];
  let tokenToComplete = null;

  const dateLabel = document.getElementById('dateLabel');
  const kpiIssued = document.getElementById('kpiIssued');
  const kpiWaiting = document.getElementById('kpiWaiting');
  const kpiServing = document.getElementById('kpiServing');
  const kpiCompleted = document.getElementById('kpiCompleted');
  const kpiAdminConfirmed = document.getElementById('kpiAdminConfirmed');
  const kpiPendingConfirm = document.getElementById('kpiPendingConfirm');
  const kpiNoShow = document.getElementById('kpiNoShow');
  const kpiAvgWait = document.getElementById('kpiAvgWait');

  const countersMatrix = document.getElementById('countersMatrix');
  const tokensTableBody = document.getElementById('tokensTableBody');

  const tableSearch = document.getElementById('tableSearch');
  const filterStatus = document.getElementById('filterStatus');
  const filterCategory = document.getElementById('filterCategory');

  const btnSeedDemo = document.getElementById('btnSeedDemo');
  const btnResetQueue = document.getElementById('btnResetQueue');
  const btnRefreshTokens = document.getElementById('btnRefreshTokens');
  const btnAdminIssue = document.getElementById('btnAdminIssue');
  const btnBatchConfirm = document.getElementById('btnBatchConfirm');

  // Admin Complete Modal elements
  const adminCompleteModal = document.getElementById('adminCompleteModal');
  const btnCloseAdminCompleteModal = document.getElementById('btnCloseAdminCompleteModal');
  const btnCancelAdminComplete = document.getElementById('btnCancelAdminComplete');
  const btnConfirmAdminComplete = document.getElementById('btnConfirmAdminComplete');
  const adminModalTokenNum = document.getElementById('adminModalTokenNum');
  const adminModalCitizenName = document.getElementById('adminModalCitizenName');
  const adminModalDeptName = document.getElementById('adminModalDeptName');
  const adminModalCurrentStatus = document.getElementById('adminModalCurrentStatus');
  const adminOfficerName = document.getElementById('adminOfficerName');
  const adminCompleteNotes = document.getElementById('adminCompleteNotes');

  // Admin Issue Modal elements
  const adminIssueModal = document.getElementById('adminIssueModal');
  const btnCloseAdminIssueModal = document.getElementById('btnCloseAdminIssueModal');
  const btnCancelAdminIssue = document.getElementById('btnCancelAdminIssue');
  const btnConfirmAdminIssue = document.getElementById('btnConfirmAdminIssue');
  const adminIssueDept = document.getElementById('adminIssueDept');
  const adminIssueCitizenName = document.getElementById('adminIssueCitizenName');
  const adminIssuePhone = document.getElementById('adminIssuePhone');
  const adminIssueCategory = document.getElementById('adminIssueCategory');

  // Admin Auth & User Management elements
  const adminAuthBarrier = document.getElementById('adminAuthBarrier');
  const adminBarrierError = document.getElementById('adminBarrierError');
  const adminSessionName = document.getElementById('adminSessionName');
  const usersTableBody = document.getElementById('usersTableBody');
  const createUserModal = document.getElementById('createUserModal');
  const btnOpenCreateUserModal = document.getElementById('btnOpenCreateUserModal');
  const btnCloseCreateUserModal = document.getElementById('btnCloseCreateUserModal');
  const btnCancelCreateUser = document.getElementById('btnCancelCreateUser');
  const createUserError = document.getElementById('createUserError');
  const newCounterId = document.getElementById('newCounterId');

  function getStoredToken() {
    return localStorage.getItem('gov_auth_token') || '';
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem('gov_auth_user');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function checkAdminAuth() {
    const user = getStoredUser();
    const nonAdminWarning = document.getElementById('adminNonAdminWarning');
    const currentNonAdminRole = document.getElementById('currentNonAdminRole');

    if (!user || user.role !== 'admin') {
      if (adminAuthBarrier) {
        adminAuthBarrier.style.display = 'flex';
        if (user && user.role !== 'admin') {
          if (nonAdminWarning) nonAdminWarning.style.display = 'block';
          if (currentNonAdminRole) currentNonAdminRole.textContent = `"${user.name || user.username}" (${user.role.toUpperCase()})`;
        } else {
          if (nonAdminWarning) nonAdminWarning.style.display = 'none';
        }
      }
      return false;
    }

    if (adminAuthBarrier) adminAuthBarrier.style.display = 'none';
    if (adminSessionName) {
      adminSessionName.textContent = user.name || 'District Administrator';
    }

    // Configure CSV export download link with auth token
    const btnExportCsv = document.getElementById('btnExportCsv');
    if (btnExportCsv) {
      btnExportCsv.href = `/api/admin/export-csv?token=${encodeURIComponent(getStoredToken())}`;
    }

    return true;
  }

  // Centralized authenticated fetch helper for Admin-exclusive endpoints
  async function adminFetch(url, options = {}) {
    const token = getStoredToken();
    const headers = {
      ...(options.headers || {}),
      'Authorization': `Bearer ${token}`
    };
    if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, { ...options, headers });
    if (res.status === 401 || res.status === 403) {
      checkAdminAuth();
      throw new Error('Access Denied: The Admin section is restricted exclusively to District Administrators.');
    }
    return res;
  }

  window.handleAdminBarrierLogin = async function (e) {
    if (e) e.preventDefault();
    const username = document.getElementById('barrierAdminUser').value.trim();
    const password = document.getElementById('barrierAdminPass').value;

    try {
      if (adminBarrierError) adminBarrierError.style.display = 'none';
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'Login failed');
      }
      if (data.user.role !== 'admin') {
        throw new Error('District Administrator credentials required for this portal');
      }

      localStorage.setItem('gov_auth_token', data.token);
      localStorage.setItem('gov_auth_user', JSON.stringify(data.user));

      if (window.parent && window.parent.updateAuthNavUI) {
        window.parent.updateAuthNavUI();
      }

      checkAdminAuth();
      loadData();
      loadUsers();
    } catch (err) {
      if (adminBarrierError) {
        adminBarrierError.textContent = err.message || 'Authentication failed';
        adminBarrierError.style.display = 'block';
      }
    }
  };

  window.handleAdminLogout = function () {
    localStorage.removeItem('gov_auth_token');
    localStorage.removeItem('gov_auth_user');
    if (window.parent && window.parent.updateAuthNavUI) {
      window.parent.updateAuthNavUI();
    }
    checkAdminAuth();
  };

  // Load User Accounts
  async function loadUsers() {
    if (!usersTableBody) return;
    try {
      const res = await adminFetch('/api/auth/users');
      const json = await res.json();
      if (json.success && json.data) {
        renderUsersTable(json.data);
      }
    } catch (e) {
      console.error('Failed to load users:', e);
    }
  }

  function renderUsersTable(users) {
    if (!usersTableBody) return;
    usersTableBody.innerHTML = '';

    if (users.length === 0) {
      usersTableBody.innerHTML = `
        <tr><td colspan="7" style="text-align: center; padding: 20px; color: var(--text-muted);">No users found.</td></tr>
      `;
      return;
    }

    users.forEach(u => {
      const tr = document.createElement('tr');
      let roleBadge = '<span class="badge" style="background:#e0f2fe; color:#0369a1;">OFFICER</span>';
      if (u.role === 'admin') {
        roleBadge = '<span class="badge" style="background:#fef3c7; color:#92400e;">ADMIN</span>';
      } else if (u.role === 'citizen') {
        roleBadge = '<span class="badge" style="background:#dcfce7; color:#15803d;">CITIZEN</span>';
      }

      const isPrimaryAdmin = u.username === 'admin';
      const deleteAction = isPrimaryAdmin
        ? '<span style="font-size: 0.75rem; color: #94a3b8; font-style: italic;">Primary System Admin</span>'
        : `<button onclick="handleDeleteUser('${u.id}', '${u.username}')" class="btn btn-danger" style="padding: 2px 8px; font-size: 0.75rem;">Delete</button>`;

      tr.innerHTML = `
        <td><strong>${escapeHtml(u.username)}</strong></td>
        <td>
          <div style="font-weight: 600;">${escapeHtml(u.name || '-')}</div>
          <div style="font-size: 0.75rem; color: #64748b;">${escapeHtml(u.designation || '')}</div>
        </td>
        <td>${roleBadge}</td>
        <td>${u.counterId ? `<strong>${u.counterId}</strong>` : '<span style="color:#94a3b8;">None</span>'}</td>
        <td>${escapeHtml(u.department || 'General')}</td>
        <td style="font-size: 0.78rem; color: #64748b;">${u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '-'}</td>
        <td style="text-align: right;">${deleteAction}</td>
      `;
      usersTableBody.appendChild(tr);
    });
  }

  window.handleDeleteUser = async function (userId, username) {
    const ok = confirm(`Are you sure you want to delete user account "${username}"?`);
    if (!ok) return;

    try {
      const res = await adminFetch(`/api/auth/users/${userId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        loadUsers();
      } else {
        alert(data.message || 'Failed to delete user');
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Add User Modal Handlers
  if (btnOpenCreateUserModal) {
    btnOpenCreateUserModal.addEventListener('click', () => {
      // Populate counter choices
      if (newCounterId && currentCounters.length > 0) {
        newCounterId.innerHTML = '<option value="">-- No Specific Counter Assigned --</option>';
        currentCounters.forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.name} (${c.officerName || 'Desk'})`;
          newCounterId.appendChild(opt);
        });
      }
      if (createUserError) createUserError.style.display = 'none';
      if (createUserModal) createUserModal.classList.add('active');
    });
  }

  function closeCreateUserModal() {
    if (createUserModal) createUserModal.classList.remove('active');
  }
  if (btnCloseCreateUserModal) btnCloseCreateUserModal.addEventListener('click', closeCreateUserModal);
  if (btnCancelCreateUser) btnCancelCreateUser.addEventListener('click', closeCreateUserModal);

  window.handleCreateUserSubmit = async function (e) {
    if (e) e.preventDefault();
    const username = document.getElementById('newUsername').value.trim();
    const password = document.getElementById('newPassword').value;
    const name = document.getElementById('newName').value.trim();
    const role = document.getElementById('newRole').value;
    const counterId = document.getElementById('newCounterId').value || null;
    const designation = document.getElementById('newDesignation').value.trim();

    try {
      if (createUserError) createUserError.style.display = 'none';
      const res = await adminFetch('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify({ username, password, name, role, counterId, designation })
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || 'Failed to create user');
      }

      closeCreateUserModal();
      document.getElementById('createUserForm').reset();
      loadUsers();
      alert(`User account "${username}" created successfully.`);
    } catch (err) {
      if (createUserError) {
        createUserError.textContent = err.message || 'Creation failed';
        createUserError.style.display = 'block';
      }
    }
  };

  // Load state and token data
  async function loadData() {
    if (!checkAdminAuth()) return;
    try {
      const [stateRes, tokensRes] = await Promise.all([
        fetch('/api/state').then(r => r.json()),
        adminFetch('/api/admin/tokens').then(r => r.json())
      ]);

      if (stateRes.success && stateRes.data) {
        applyState(stateRes.data);
      }

      if (tokensRes.success && tokensRes.data) {
        allTokens = tokensRes.data;
        renderTokensTable();
      }
    } catch (err) {
      console.error('Failed to load admin data:', err);
    }
  }

  function applyState(state) {
    if (state.date) {
      dateLabel.textContent = `Official Log Date: ${state.date}`;
    }

    if (state.departments) {
      currentDepartments = state.departments;
      populateDepartmentSelect(state.departments);
    }

    if (state.metrics) {
      currentMetrics = state.metrics;
      kpiIssued.textContent = currentMetrics.totalIssued || 0;
      kpiWaiting.textContent = currentMetrics.waitingCount || 0;
      kpiServing.textContent = currentMetrics.servingCount || 0;
      kpiCompleted.textContent = currentMetrics.completedCount || 0;
      if (kpiAdminConfirmed) kpiAdminConfirmed.textContent = currentMetrics.adminConfirmedCount || 0;
      if (kpiPendingConfirm) kpiPendingConfirm.textContent = currentMetrics.pendingAdminConfirmationCount || 0;
      kpiNoShow.textContent = currentMetrics.noShowCount || 0;
      kpiAvgWait.textContent = `${currentMetrics.avgWaitMinutes || 0}m`;
    }

    if (state.counters) {
      currentCounters = state.counters;
      renderCountersMatrix(state.counters);
    }
  }

  function populateDepartmentSelect(depts) {
    if (!adminIssueDept) return;
    adminIssueDept.innerHTML = '';
    depts.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = `${d.code} - ${d.name}`;
      adminIssueDept.appendChild(opt);
    });
  }

  function renderCountersMatrix(counters) {
    countersMatrix.innerHTML = '';
    counters.forEach(c => {
      const card = document.createElement('div');
      const statusClass = (c.status || 'OPEN').toLowerCase();
      card.className = `counter-matrix-card ${statusClass}`;

      let currentTokenHtml = '<span style="color: #64748b;">Idle / No active token</span>';
      let adminActionHtml = '';

      if (c.currentToken) {
        const t = c.currentToken;
        currentTokenHtml = `
          <div style="margin-top: 6px;">
            <strong style="font-size: 1.25rem; color: var(--gov-navy-900);">${t.tokenNumber}</strong>
            <span class="badge ${t.status === 'SERVING' ? 'badge-serving' : 'badge-called'}" style="font-size: 0.65rem; margin-left: 6px;">
              ${t.status}
            </span>
            <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 2px;">
              ${t.citizenName || 'Citizen'} ${t.isPriority ? '(★ Priority)' : ''}
            </div>
          </div>
        `;

        adminActionHtml = `
          <button class="btn btn-sm btn-success" style="margin-top: 10px; width: 100%; font-size: 0.8rem; padding: 6px;" onclick="window.openAdminCompleteModal('${t.id}')">
            ✔ Complete & Confirm Token
          </button>
        `;
      }

      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
          <div>
            <strong style="font-size: 1.05rem; color: var(--gov-navy-800);">${c.name}</strong>
            <div style="font-size: 0.78rem; color: var(--text-muted);">${c.officerName || 'Staff Desk'}</div>
          </div>
          <span class="badge ${c.status === 'OPEN' ? 'badge-serving' : (c.status === 'PAUSED' ? 'badge-waiting' : 'badge-noshow')}">
            ${c.status}
          </span>
        </div>
        <div style="background: #f8fafc; border-radius: 6px; padding: 10px; margin-top: 8px; border: 1px solid #e2e8f0;">
          <div style="font-size: 0.72rem; color: var(--text-light); text-transform: uppercase; font-weight: 700;">Active Token</div>
          ${currentTokenHtml}
        </div>
        ${adminActionHtml}
      `;

      countersMatrix.appendChild(card);
    });
  }

  function renderTokensTable() {
    const query = tableSearch.value.trim().toLowerCase();
    const statusVal = filterStatus.value;
    const catVal = filterCategory.value;

    const filtered = allTokens.filter(t => {
      // Search
      if (query) {
        const matchesToken = (t.tokenNumber || '').toLowerCase().includes(query);
        const matchesName = (t.citizenName || '').toLowerCase().includes(query);
        const matchesDept = (t.deptName || '').toLowerCase().includes(query);
        if (!matchesToken && !matchesName && !matchesDept) return false;
      }
      // Status filter
      if (statusVal === 'PENDING_CONFIRMATION') {
        if (t.status !== 'COMPLETED' || t.adminConfirmed) return false;
      } else if (statusVal === 'ADMIN_CONFIRMED') {
        if (!t.adminConfirmed) return false;
      } else if (statusVal !== 'ALL' && t.status !== statusVal) {
        return false;
      }
      // Category filter
      if (catVal !== 'ALL' && t.category !== catVal) {
        return false;
      }
      return true;
    });

    tokensTableBody.innerHTML = '';

    if (filtered.length === 0) {
      tokensTableBody.innerHTML = `
        <tr>
          <td colspan="11" style="text-align: center; padding: 32px; color: var(--text-muted);">
            No token records matching current filter.
          </td>
        </tr>
      `;
      return;
    }

    filtered.forEach(t => {
      const tr = document.createElement('tr');

      let statusBadge = `<span class="badge badge-waiting">WAITING</span>`;
      if (t.status === 'CALLED') statusBadge = `<span class="badge badge-called">CALLED</span>`;
      else if (t.status === 'SERVING') statusBadge = `<span class="badge badge-serving">SERVING</span>`;
      else if (t.status === 'COMPLETED') statusBadge = `<span class="badge badge-completed">COMPLETED</span>`;
      else if (t.status === 'NO_SHOW') statusBadge = `<span class="badge badge-noshow">NO SHOW</span>`;
      else if (t.status === 'TRANSFERRED') statusBadge = `<span class="badge badge-priority">TRANSFERRED</span>`;

      // Admin Confirmation badge
      let adminConfirmHtml = '';
      if (t.adminConfirmed) {
        adminConfirmHtml = `
          <div>
            <span class="badge" style="background: #dcfce7; color: #15803d; border: 1px solid #86efac; font-weight: 700; font-size: 0.72rem;">
              ✓ Admin Confirmed
            </span>
            <div style="font-size: 0.72rem; color: #166534; margin-top: 2px;">
              By ${escapeHtml(t.confirmedBy || 'Administrator')}
            </div>
          </div>
        `;
      } else if (t.status === 'COMPLETED') {
        adminConfirmHtml = `
          <div>
            <span class="badge" style="background: #fef3c7; color: #b45309; border: 1px solid #fde68a; font-weight: 700; font-size: 0.72rem;">
              ⚠️ Pending Confirmation
            </span>
          </div>
        `;
      } else {
        adminConfirmHtml = `<span style="color: #94a3b8; font-size: 0.78rem;">In Progress</span>`;
      }

      // Priority Category tag
      let catHtml = t.category || 'general';
      if (t.isPriority) {
        catHtml = `<strong>${t.category}</strong> <span style="color: #7c3aed;">★</span>`;
      }

      const issuedTime = t.createdAt ? new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-';

      // Admin Authority Actions button
      let actionBtnHtml = '';
      if (t.status === 'WAITING' || t.status === 'CALLED' || t.status === 'SERVING') {
        actionBtnHtml = `
          <button class="btn btn-sm btn-success" style="font-size: 0.78rem; padding: 4px 8px;" onclick="window.openAdminCompleteModal('${t.id}')">
            ✔ Complete & Confirm
          </button>
        `;
      } else if (t.status === 'COMPLETED' && !t.adminConfirmed) {
        actionBtnHtml = `
          <button class="btn btn-sm btn-primary" style="font-size: 0.78rem; padding: 4px 8px;" onclick="window.confirmTokenDirectly('${t.id}')">
            ✔ Confirm Token
          </button>
        `;
      } else if (t.status === 'NO_SHOW') {
        actionBtnHtml = `
          <button class="btn btn-sm btn-secondary" style="font-size: 0.78rem; padding: 4px 8px;" onclick="window.reopenTokenDirectly('${t.id}')">
            🔄 Re-open to Line
          </button>
        `;
      } else {
        actionBtnHtml = `<span style="color: #16a34a; font-weight: 700; font-size: 0.8rem;">✓ Authorized</span>`;
      }

      tr.innerHTML = `
        <td><strong style="color: var(--gov-navy-900);">${t.tokenNumber}</strong></td>
        <td>${t.deptName}</td>
        <td>${escapeHtml(t.citizenName || 'Citizen')}</td>
        <td>${catHtml}</td>
        <td>${statusBadge}</td>
        <td>${adminConfirmHtml}</td>
        <td>${t.counterName || '-'}</td>
        <td style="font-size: 0.82rem;">${t.officerName || '-'}</td>
        <td style="font-size: 0.82rem;">${issuedTime}</td>
        <td style="font-size: 0.8rem; color: #475569; max-width: 180px;">${escapeHtml(t.notes || '-')}</td>
        <td style="text-align: right;">${actionBtnHtml}</td>
      `;

      tokensTableBody.appendChild(tr);
    });
  }

  function escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  // ================= ADMIN COMPLETE MODAL HANDLERS =================
  window.openAdminCompleteModal = function (tokenId) {
    const t = allTokens.find(tok => tok.id === tokenId);
    if (!t) return;

    tokenToComplete = t;
    adminModalTokenNum.textContent = t.tokenNumber;
    adminModalCitizenName.textContent = t.citizenName || 'Citizen';
    adminModalDeptName.textContent = t.deptName;
    adminModalCurrentStatus.textContent = t.status;
    adminModalCurrentStatus.className = `badge ${t.status === 'SERVING' ? 'badge-serving' : (t.status === 'CALLED' ? 'badge-called' : 'badge-waiting')}`;
    adminCompleteNotes.value = '';

    adminCompleteModal.style.display = 'flex';
    adminCompleteNotes.focus();
  };

  function closeAdminCompleteModal() {
    adminCompleteModal.style.display = 'none';
    tokenToComplete = null;
  }

  btnCloseAdminCompleteModal.addEventListener('click', closeAdminCompleteModal);
  btnCancelAdminComplete.addEventListener('click', closeAdminCompleteModal);

  btnConfirmAdminComplete.addEventListener('click', async () => {
    if (!tokenToComplete) return;

    btnConfirmAdminComplete.disabled = true;
    btnConfirmAdminComplete.textContent = 'Confirming...';

    const notes = adminCompleteNotes.value.trim();
    const adminName = adminOfficerName.value.trim() || 'District Administrator';

    try {
      const res = await adminFetch(`/api/admin/tokens/${tokenToComplete.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ notes, adminName })
      });
      const data = await res.json();
      if (data.success) {
        closeAdminCompleteModal();
        loadData();
      } else {
        alert(data.message || 'Failed to complete token');
      }
    } catch (e) {
      console.error(e);
      alert('Error while completing token: ' + (e.message || 'Network error'));
    } finally {
      btnConfirmAdminComplete.disabled = false;
      btnConfirmAdminComplete.textContent = '✔ Authorize, Complete & Confirm';
    }
  });

  // Direct confirm for completed tokens
  window.confirmTokenDirectly = async function (tokenId) {
    const adminName = prompt('Enter Administrator Name / Title for official sign-off:', 'District Administrator');
    if (adminName === null) return;

    try {
      const res = await adminFetch(`/api/admin/tokens/${tokenId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ adminName: adminName.trim() || 'District Administrator' })
      });
      const data = await res.json();
      if (data.success) {
        loadData();
      } else {
        alert(data.message || 'Confirmation failed');
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Re-open token back to queue
  window.reopenTokenDirectly = async function (tokenId) {
    const ok = confirm('Re-open this token back into the active waiting queue with priority?');
    if (!ok) return;

    try {
      const res = await adminFetch(`/api/admin/tokens/${tokenId}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ adminName: 'District Administrator' })
      });
      const data = await res.json();
      if (data.success) {
        loadData();
      } else {
        alert(data.message || 'Re-open failed');
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Batch confirm completed tokens
  btnBatchConfirm.addEventListener('click', async () => {
    const ok = confirm('Officially confirm all completed tokens currently pending Administrator authorization?');
    if (!ok) return;

    btnBatchConfirm.disabled = true;
    btnBatchConfirm.textContent = 'Confirming all...';

    try {
      const res = await adminFetch('/api/admin/tokens/batch-confirm', {
        method: 'POST',
        body: JSON.stringify({ adminName: 'District Administrator' })
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message || 'Tokens confirmed successfully');
        loadData();
      } else {
        alert(data.message || 'Batch confirmation failed');
      }
    } catch (e) {
      console.error(e);
    } finally {
      btnBatchConfirm.disabled = false;
      btnBatchConfirm.textContent = '✔ Batch Confirm Completed';
    }
  });

  // ================= ADMIN ISSUE TOKEN MODAL HANDLERS =================
  btnAdminIssue.addEventListener('click', () => {
    adminIssueCitizenName.value = '';
    adminIssuePhone.value = '';
    adminIssueCategory.value = 'general';
    adminIssueModal.style.display = 'flex';
    adminIssueCitizenName.focus();
  });

  function closeAdminIssueModal() {
    adminIssueModal.style.display = 'none';
  }

  btnCloseAdminIssueModal.addEventListener('click', closeAdminIssueModal);
  btnCancelAdminIssue.addEventListener('click', closeAdminIssueModal);

  btnConfirmAdminIssue.addEventListener('click', async () => {
    const deptId = adminIssueDept.value;
    const citizenName = adminIssueCitizenName.value.trim() || 'Citizen';
    const phone = adminIssuePhone.value.trim();
    const category = adminIssueCategory.value;

    if (!deptId) {
      alert('Please select a department');
      return;
    }

    btnConfirmAdminIssue.disabled = true;
    btnConfirmAdminIssue.textContent = 'Issuing...';

    try {
      const res = await adminFetch('/api/admin/tokens/issue', {
        method: 'POST',
        body: JSON.stringify({ deptId, citizenName, phone, category })
      });
      const data = await res.json();
      if (data.success) {
        closeAdminIssueModal();
        alert(`Token ${data.data.token.tokenNumber} issued successfully under Admin authority.`);
        loadData();
      } else {
        alert(data.message || 'Failed to issue token');
      }
    } catch (e) {
      console.error(e);
      alert('Error while issuing token: ' + (e.message || 'Network error'));
    } finally {
      btnConfirmAdminIssue.disabled = false;
      btnConfirmAdminIssue.textContent = 'Issue Official Token';
    }
  });

  // Filter events
  tableSearch.addEventListener('input', renderTokensTable);
  filterStatus.addEventListener('change', renderTokensTable);
  filterCategory.addEventListener('change', renderTokensTable);
  btnRefreshTokens.addEventListener('click', loadData);

  // Seed Demo
  btnSeedDemo.addEventListener('click', async () => {
    btnSeedDemo.disabled = true;
    btnSeedDemo.textContent = 'Seeding demo...';
    try {
      const res = await adminFetch('/api/admin/seed-demo', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        loadData();
      } else {
        alert(data.message || 'Seed failed');
      }
    } catch (e) {
      console.error(e);
    } finally {
      btnSeedDemo.disabled = false;
      btnSeedDemo.textContent = '🧪 Seed Demo Queue';
    }
  });

  // Reset Queue
  btnResetQueue.addEventListener('click', async () => {
    const ok = confirm('⚠️ Are you sure you want to reset today’s queue? All tokens will be cleared for the new calendar day.');
    if (!ok) return;

    try {
      const res = await adminFetch('/api/admin/reset', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert('Queue has been successfully reset.');
        loadData();
      }
    } catch (e) {
      console.error('Reset error:', e);
    }
  });

  // Socket updates
  socket.on('queue:update', () => {
    if (checkAdminAuth()) {
      loadData();
    }
  });

  if (checkAdminAuth()) {
    loadData();
    loadUsers();
  }
});
