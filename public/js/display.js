document.addEventListener('DOMContentLoaded', () => {
  const socket = io();

  const tvCountersGrid = document.getElementById('tvCountersGrid');
  const tvUpcomingQueue = document.getElementById('tvUpcomingQueue');
  const tvTime = document.getElementById('tvTime');
  const tvDate = document.getElementById('tvDate');
  const btnSoundToggle = document.getElementById('btnSoundToggle');
  const soundIcon = document.getElementById('soundIcon');
  const soundText = document.getElementById('soundText');

  let audioInitialized = false;

  // Sound toggle button
  function updateSoundButton(enabled) {
    if (enabled) {
      btnSoundToggle.classList.add('active');
      soundIcon.textContent = '🔊';
      soundText.textContent = 'Sound Enabled';
    } else {
      btnSoundToggle.classList.remove('active');
      soundIcon.textContent = '🔇';
      soundText.textContent = 'Enable Audio';
    }
  }

  btnSoundToggle.addEventListener('click', () => {
    const isEnabled = window.queueAnnouncer.toggleSound();
    audioInitialized = isEnabled;
    updateSoundButton(isEnabled);
  });

  // Automatically try to enable audio on any user interaction with the screen
  document.body.addEventListener('click', () => {
    if (!audioInitialized) {
      window.queueAnnouncer.initAudio();
      audioInitialized = true;
      updateSoundButton(true);
    }
  }, { once: true });

  // Live Clock
  function updateClock() {
    const now = new Date();
    tvTime.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    tvDate.textContent = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  }
  setInterval(updateClock, 1000);
  updateClock();

  // Render Counters
  function renderCounters(counters, recentlyCalledToken = null) {
    tvCountersGrid.innerHTML = '';

    counters.forEach(counter => {
      const card = document.createElement('div');
      const hasToken = counter.currentToken && (counter.currentToken.status === 'CALLED' || counter.currentToken.status === 'SERVING');
      const isJustCalled = recentlyCalledToken && counter.currentToken && counter.currentToken.tokenNumber === recentlyCalledToken;

      card.className = `tv-counter-card ${hasToken ? 'active-serving' : 'idle-counter'} ${isJustCalled ? 'just-called' : ''}`;

      let tokenNumberDisplay = '--';
      let citizenNameDisplay = '';
      let statusBadge = '<span style="color: #64748b;">IDLE</span>';
      let categoryTag = '';

      if (hasToken) {
        tokenNumberDisplay = counter.currentToken.tokenNumber;
        citizenNameDisplay = counter.currentToken.citizenName || 'Citizen';
        
        if (counter.currentToken.isPriority) {
          categoryTag = '<span style="background: #7c3aed; color: #fff; font-size: 0.68rem; padding: 2px 6px; border-radius: 4px; font-weight: 700; margin-left: 6px;">PRIORITY</span>';
        }

        if (counter.currentToken.status === 'CALLED') {
          statusBadge = '<span style="color: #f59e0b; font-weight: 700;">CALLED &bull; PROCEED</span>';
        } else {
          statusBadge = '<span style="color: #34d399; font-weight: 700;">SERVING</span>';
        }
      }

      card.innerHTML = `
        <div class="tv-card-header">
          <div class="tv-counter-num">${counter.name}</div>
          <div class="tv-counter-dept">${counter.officerName || 'Staff Desk'}</div>
        </div>
        <div class="tv-card-body">
          <div class="tv-token-large">${tokenNumberDisplay}</div>
          <div class="tv-citizen-name">
            ${citizenNameDisplay} ${categoryTag}
          </div>
        </div>
        <div class="tv-card-footer">
          <div>Status: ${statusBadge}</div>
          <div>${hasToken ? (counter.currentToken.deptName || '') : 'Available'}</div>
        </div>
      `;

      tvCountersGrid.appendChild(card);
    });
  }

  // Render Upcoming Queue
  function renderUpcomingQueue(upcomingQueue) {
    tvUpcomingQueue.innerHTML = '';

    if (!upcomingQueue || upcomingQueue.length === 0) {
      tvUpcomingQueue.innerHTML = `
        <div style="text-align: center; color: #64748b; padding: 40px 10px;">
          <div style="font-size: 1.8rem; margin-bottom: 8px;">⏳</div>
          <div>No citizens currently in waiting line.</div>
        </div>
      `;
      return;
    }

    upcomingQueue.forEach((item, index) => {
      const el = document.createElement('div');
      el.className = `tv-queue-item ${item.isPriority ? 'priority' : ''}`;
      
      let badgeHtml = '';
      if (item.isPriority) {
        let catText = 'PRIORITY';
        if (item.category === 'senior') catText = 'SENIOR CITIZEN';
        if (item.category === 'disability') catText = 'PwD PRIORITY';
        if (item.category === 'pregnant') catText = 'SPECIAL PASS';
        badgeHtml = `<div class="tv-queue-badge">★ ${catText}</div>`;
      }

      el.innerHTML = `
        <div style="display: flex; align-items: center; gap: 12px;">
          <span style="font-size: 0.85rem; color: #64748b; font-weight: 700;">#${index + 1}</span>
          <div class="tv-queue-token">${item.tokenNumber}</div>
        </div>
        <div class="tv-queue-details">
          <div class="tv-queue-dept">${item.deptName}</div>
          ${badgeHtml}
        </div>
      `;

      tvUpcomingQueue.appendChild(el);
    });
  }

  // Handle Full State Update
  function applyLiveState(state, recentlyCalled = null) {
    if (!state) return;
    if (state.counters) {
      renderCounters(state.counters, recentlyCalled);
    }
    if (state.upcomingQueue) {
      renderUpcomingQueue(state.upcomingQueue);
    }
  }

  // Socket Events
  socket.on('queue:init', (state) => {
    applyLiveState(state);
  });

  socket.on('queue:update', (data) => {
    if (data.state) {
      applyLiveState(data.state, data.extra?.token?.tokenNumber);
    }
  });

  socket.on('token:called', (data) => {
    console.log('Token called on screen:', data);
    // Announce via Web Audio chime and speech synthesis
    window.queueAnnouncer.announceCall(data.tokenNumber, data.counterName);

    // Refresh state to flash card
    fetch('/api/state')
      .then(r => r.json())
      .then(res => {
        if (res.success && res.data) {
          applyLiveState(res.data, data.tokenNumber);
        }
      })
      .catch(console.error);
  });

  // Initial load
  fetch('/api/state')
    .then(r => r.json())
    .then(res => {
      if (res.success && res.data) {
        applyLiveState(res.data);
      }
    })
    .catch(console.error);
});
