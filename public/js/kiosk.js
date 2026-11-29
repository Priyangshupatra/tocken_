document.addEventListener('DOMContentLoaded', () => {
  let departments = [];
  let selectedDeptId = null;
  let selectedCategory = 'general';

  const socket = io();

  const departmentsContainer = document.getElementById('departmentsContainer');
  const btnGenerateToken = document.getElementById('btnGenerateToken');
  const tokenModal = document.getElementById('tokenModal');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const btnPrintSlip = document.getElementById('btnPrintSlip');
  const btnDone = document.getElementById('btnDone');

  const citizenNameInput = document.getElementById('citizenName');
  const citizenPhoneInput = document.getElementById('citizenPhone');

  // Load departments
  async function loadDepartments() {
    try {
      const res = await fetch('/api/departments');
      const data = await res.json();
      if (data.success) {
        departments = data.data;
        renderDepartments();
        loadQueueCounts();
      }
    } catch (err) {
      console.error('Failed to load departments:', err);
    }
  }

  function renderDepartments(waitingCounts = {}) {
    departmentsContainer.innerHTML = '';
    departments.forEach(dept => {
      const card = document.createElement('div');
      card.className = `dept-card ${selectedDeptId === dept.id ? 'selected' : ''}`;
      card.dataset.deptId = dept.id;

      const waitCount = waitingCounts[dept.id] || 0;

      card.innerHTML = `
        <div class="dept-card-top">
          <span class="dept-code-tag">${dept.code}</span>
          <span class="dept-wait-badge">${waitCount} waiting</span>
        </div>
        <div class="dept-name">${dept.name}</div>
        <div class="dept-desc">${dept.description}</div>
        <div class="dept-counters-assigned">
          Estimated Service Time: ~${dept.estimatedMinutes || 10} mins
        </div>
      `;

      card.addEventListener('click', () => {
        selectDepartment(dept.id);
      });

      departmentsContainer.appendChild(card);
    });
  }

  function selectDepartment(deptId) {
    selectedDeptId = deptId;
    document.querySelectorAll('.dept-card').forEach(c => {
      if (c.dataset.deptId === deptId) {
        c.classList.add('selected');
      } else {
        c.classList.remove('selected');
      }
    });
    btnGenerateToken.disabled = false;
  }

  async function loadQueueCounts() {
    try {
      const res = await fetch('/api/state');
      const data = await res.json();
      if (data.success && data.data) {
        updateCountsFromState(data.data);
      }
    } catch (e) {
      console.warn('Queue counts fetch error:', e);
    }
  }

  function updateCountsFromState(state) {
    if (!state) return;
    const counts = state.deptStats || {};
    renderDepartments(counts);
  }

  // Handle Category selection
  document.querySelectorAll('.category-radio-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.category-radio-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      selectedCategory = card.dataset.category;
    });
  });

  // Issue Token Button Handler
  btnGenerateToken.addEventListener('click', async () => {
    if (!selectedDeptId) {
      alert('Please select a service department first');
      return;
    }

    btnGenerateToken.disabled = true;
    btnGenerateToken.innerHTML = '<span>Issuing Token...</span>';

    try {
      const payload = {
        deptId: selectedDeptId,
        citizenName: citizenNameInput.value.trim(),
        phone: citizenPhoneInput.value.trim(),
        category: selectedCategory
      };

      const res = await fetch('/api/tokens/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (json.success && json.data) {
        showTokenSlipModal(json.data);
      } else {
        alert(json.message || 'Failed to issue token');
      }
    } catch (err) {
      console.error('Error generating token:', err);
      alert('Network error while issuing token');
    } finally {
      btnGenerateToken.disabled = false;
      btnGenerateToken.innerHTML = '<span>🖨️ Issue Token Slip</span>';
    }
  });

  // Display Token Slip in Modal
  function showTokenSlipModal(data) {
    const { token, waitingAhead, estWaitMinutes } = data;

    document.getElementById('modalTokenNumber').textContent = token.tokenNumber;
    document.getElementById('modalTokenDept').textContent = token.deptName;
    document.getElementById('modalCitizenName').textContent = token.citizenName || 'Citizen';

    // Category label
    let catLabel = 'General Public';
    if (token.category === 'senior') catLabel = 'Senior Citizen (60+)';
    else if (token.category === 'disability') catLabel = 'Differently Abled (PwD)';
    else if (token.category === 'pregnant') catLabel = 'Expectant Mother';
    document.getElementById('modalCategory').textContent = catLabel;

    // Priority ribbon
    const priorityBanner = document.getElementById('modalPriorityBanner');
    if (token.isPriority) {
      priorityBanner.style.display = 'block';
    } else {
      priorityBanner.style.display = 'none';
    }

    document.getElementById('modalWaitingAhead').textContent = waitingAhead;
    document.getElementById('modalEstWait').textContent = `~${estWaitMinutes} mins`;
    document.getElementById('modalIssuedTime').textContent = new Date(token.createdAt).toLocaleTimeString([], {
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });

    tokenModal.classList.add('active');
  }

  function resetKioskForm() {
    tokenModal.classList.remove('active');
    citizenNameInput.value = '';
    citizenPhoneInput.value = '';
    selectedDeptId = null;
    document.querySelectorAll('.dept-card').forEach(c => c.classList.remove('selected'));
    btnGenerateToken.disabled = true;

    // Reset category to general
    document.querySelectorAll('.category-radio-card').forEach(c => {
      if (c.dataset.category === 'general') c.classList.add('active');
      else c.classList.remove('active');
    });
    selectedCategory = 'general';
  }

  btnCloseModal.addEventListener('click', resetKioskForm);
  btnDone.addEventListener('click', resetKioskForm);

  btnPrintSlip.addEventListener('click', () => {
    window.print();
  });

  // Socket updates
  socket.on('queue:update', (data) => {
    if (data && data.state) {
      updateCountsFromState(data.state);
    }
  });

  // Initial load
  loadDepartments();
});
