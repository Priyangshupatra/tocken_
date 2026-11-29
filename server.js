const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');
const queueStore = require('./data/queue-store');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Broadcast state helper
function broadcastUpdate(reason = 'update', extraData = null) {
  const liveState = queueStore.getLiveState();
  io.emit('queue:update', {
    reason,
    timestamp: new Date().toISOString(),
    state: liveState,
    extra: extraData
  });
}

// Auth helper
function getAuthSession(req) {
  const authHeader = req.headers.authorization;
  let token = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.query && req.query.token) {
    token = req.query.token;
  } else if (req.body && req.body.token) {
    token = req.body.token;
  }
  return token ? queueStore.verifySession(token) : null;
}

// Strict Admin-Only Access Guard Middleware
function requireAdminRole(req, res, next) {
  const session = getAuthSession(req);
  if (!session || session.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Access Denied: The Admin section is restricted exclusively to District Administrator accounts.'
    });
  }
  req.adminSession = session;
  next();
}

// REST API Endpoints

// ==========================================
// AUTHENTICATION & USER MANAGEMENT ENDPOINTS
// ==========================================

// Login for Admin, Staff/Officer, or Citizen
app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body || {};
    const result = queueStore.authenticateUser(username, password);
    res.json(result);
  } catch (err) {
    res.status(401).json({ success: false, message: err.message });
  }
});

// Citizen registration
app.post('/api/auth/register', (req, res) => {
  try {
    const { username, password, name, phone } = req.body || {};
    const result = queueStore.registerCitizen({ username, password, name, phone });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Current user profile
app.get('/api/auth/me', (req, res) => {
  try {
    const session = getAuthSession(req);
    if (!session) {
      return res.status(401).json({ success: false, message: 'Not authenticated or session expired' });
    }
    const user = queueStore.getUserById(session.userId);
    res.json({ success: true, user: queueStore.getSafeUser(user) || session });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    let token = req.body?.token;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }
    queueStore.logoutUser(token);
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// List users (Admin only)
app.get('/api/auth/users', requireAdminRole, (req, res) => {
  try {
    const users = queueStore.getUsers();
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Create staff or admin user (Admin only)
app.post('/api/auth/users', requireAdminRole, (req, res) => {
  try {
    const adminName = req.adminSession ? req.adminSession.name : 'Administrator';
    const user = queueStore.createStaffUser(req.body, adminName);
    res.status(201).json({ success: true, data: user, message: 'User account created successfully' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Delete user account (Admin only)
app.delete('/api/auth/users/:id', requireAdminRole, (req, res) => {
  try {
    const adminName = req.adminSession ? req.adminSession.name : 'Administrator';
    queueStore.deleteUser(req.params.id, adminName);
    res.json({ success: true, message: 'User account deleted successfully' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});


// 1. Get Live State for displays & dashboards
app.get('/api/state', (req, res) => {
  try {
    const state = queueStore.getLiveState();
    res.json({ success: true, data: state });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 2. Get Departments
app.get('/api/departments', (req, res) => {
  try {
    const departments = queueStore.getDepartments();
    res.json({ success: true, data: departments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 3. Get Counters
app.get('/api/counters', (req, res) => {
  try {
    const counters = queueStore.getCounters();
    res.json({ success: true, data: counters });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4. Issue new citizen token (Kiosk or API)
app.post(['/api/tokens', '/api/tokens/issue'], (req, res) => {
  try {
    const { deptId, citizenName, phone, category } = req.body;
    if (!deptId) {
      return res.status(400).json({ success: false, message: 'Department is required' });
    }

    const result = queueStore.createToken({
      deptId,
      citizenName,
      phone,
      category
    });

    // Notify connected clients
    broadcastUpdate('token_issued', { token: result.token });

    res.status(201).json({
      success: true,
      data: result
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4b. Citizen Token Tracker Lookup (Website Portal)
app.get('/api/tokens/search', (req, res) => {
  try {
    const q = req.query.q || '';
    const results = queueStore.searchTokens(q);
    res.json({ success: true, data: results, count: results.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/tokens/:tokenNumber', (req, res) => {
  try {
    const result = queueStore.getTokenByNumber(req.params.tokenNumber);
    if (!result) {
      return res.status(404).json({ success: false, message: 'Token number not found in today\'s records' });
    }
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 5. Counter waiting queue
app.get('/api/counters/:id/queue', (req, res) => {
  try {
    const counter = queueStore.getCounterById(req.params.id);
    if (!counter) {
      return res.status(404).json({ success: false, message: 'Counter not found' });
    }
    const waitingTokens = queueStore.getWaitingTokens(counter.deptIds);
    res.json({
      success: true,
      data: {
        counter,
        waitingTokens,
        count: waitingTokens.length
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 6. Call Next Token (or specifically selected token)
app.post('/api/counters/:id/call-next', (req, res) => {
  try {
    const { tokenId } = req.body || {};
    const token = queueStore.callNextToken(req.params.id, tokenId);
    const counter = queueStore.getCounterById(req.params.id);

    if (token) {
      // Trigger chime and voice announcement specifically for display screens
      io.emit('token:called', {
        tokenNumber: token.tokenNumber,
        counterName: counter.name,
        deptName: token.deptName,
        citizenName: token.citizenName,
        category: token.category,
        isPriority: token.isPriority,
        callCount: token.callCount
      });
      broadcastUpdate('token_called', { token, counter });
    }

    res.json({
      success: true,
      data: {
        token,
        counter,
        hasMore: !!token
      }
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 7. Re-call Token (Re-announce & chime)
app.post('/api/counters/:id/recall', (req, res) => {
  try {
    const token = queueStore.recallToken(req.params.id);
    const counter = queueStore.getCounterById(req.params.id);

    io.emit('token:called', {
      tokenNumber: token.tokenNumber,
      counterName: counter.name,
      deptName: token.deptName,
      citizenName: token.citizenName,
      category: token.category,
      isPriority: token.isPriority,
      callCount: token.callCount,
      isRecall: true
    });
    broadcastUpdate('token_recalled', { token, counter });

    res.json({ success: true, data: { token, counter } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 8. Start Serving Token
app.post('/api/counters/:id/start-service', (req, res) => {
  try {
    const token = queueStore.startServingToken(req.params.id);
    const counter = queueStore.getCounterById(req.params.id);
    broadcastUpdate('token_serving', { token, counter });
    res.json({ success: true, data: { token, counter } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 9. Complete Service
app.post('/api/counters/:id/complete', (req, res) => {
  try {
    const { notes } = req.body;
    const token = queueStore.completeToken(req.params.id, notes);
    const counter = queueStore.getCounterById(req.params.id);
    broadcastUpdate('token_completed', { token, counter });
    res.json({ success: true, data: { token, counter } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 10. Skip Token (No Show)
app.post('/api/counters/:id/skip', (req, res) => {
  try {
    const { reason } = req.body;
    const token = queueStore.skipToken(req.params.id, reason);
    const counter = queueStore.getCounterById(req.params.id);
    broadcastUpdate('token_skipped', { token, counter });
    res.json({ success: true, data: { token, counter } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 11. Transfer Token
app.post('/api/counters/:id/transfer', (req, res) => {
  try {
    const { targetDeptId, notes } = req.body;
    if (!targetDeptId) {
      return res.status(400).json({ success: false, message: 'Target department required' });
    }
    const token = queueStore.transferToken(req.params.id, targetDeptId, notes);
    const counter = queueStore.getCounterById(req.params.id);
    broadcastUpdate('token_transferred', { token, counter });
    res.json({ success: true, data: { token, counter } });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 12. Counter status update
app.post('/api/counters/:id/status', (req, res) => {
  try {
    const { status, officerName } = req.body;
    const counter = queueStore.updateCounterStatus(req.params.id, status, officerName);
    broadcastUpdate('counter_updated', { counter });
    res.json({ success: true, data: counter });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Protect all /api/admin endpoints strictly for Administrator
app.use('/api/admin', requireAdminRole);

// 13. Admin: Get all tokens
app.get('/api/admin/tokens', (req, res) => {
  try {
    const tokens = queueStore.getAllTokens();
    res.json({ success: true, data: tokens });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 13a. Admin Authority: Complete & Confirm any active or pending token
app.post('/api/admin/tokens/:id/complete', (req, res) => {
  try {
    const { notes, adminName } = req.body;
    const token = queueStore.adminCompleteToken(
      req.params.id,
      notes,
      adminName || 'District Administrator'
    );
    broadcastUpdate('admin_token_completed', { token });
    res.json({ success: true, data: token, message: `Token ${token.tokenNumber} completed and confirmed by Admin.` });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 13b. Admin Authority: Confirm & Approve a completed token
app.post('/api/admin/tokens/:id/confirm', (req, res) => {
  try {
    const { adminName, notes } = req.body;
    const token = queueStore.adminConfirmToken(
      req.params.id,
      adminName || 'District Administrator',
      notes
    );
    broadcastUpdate('admin_token_confirmed', { token });
    res.json({ success: true, data: token, message: `Token ${token.tokenNumber} confirmed by Admin.` });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 13c. Admin Authority: Batch confirm all completed tokens
app.post('/api/admin/tokens/batch-confirm', (req, res) => {
  try {
    const { adminName } = req.body;
    const result = queueStore.adminBatchConfirmTokens(adminName || 'District Administrator');
    broadcastUpdate('admin_batch_confirmed', result);
    res.json({ success: true, data: result, message: `${result.confirmedCount} token(s) officially confirmed.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 13d. Admin Authority: Reopen token back to queue
app.post('/api/admin/tokens/:id/reopen', (req, res) => {
  try {
    const { adminName } = req.body;
    const token = queueStore.adminReopenToken(req.params.id, adminName || 'District Administrator');
    broadcastUpdate('admin_token_reopened', { token });
    res.json({ success: true, data: token, message: `Token ${token.tokenNumber} re-opened into queue.` });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// 13e. Admin Authority: Issue token directly from Admin center
app.post('/api/admin/tokens/issue', (req, res) => {
  try {
    const { deptId, citizenName, phone, category } = req.body;
    if (!deptId) {
      return res.status(400).json({ success: false, message: 'Department is required' });
    }
    const result = queueStore.createToken({
      deptId,
      citizenName,
      phone,
      category
    });
    broadcastUpdate('token_issued', { token: result.token });
    res.status(201).json({ success: true, data: result, message: `Token ${result.token.tokenNumber} issued under Admin authority.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 14. Admin: Get audit logs
app.get('/api/admin/audit-logs', (req, res) => {
  try {
    const logs = queueStore.getAuditLogs();
    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 14b. Admin: Force save all data to disk
app.post('/api/admin/save-data', (req, res) => {
  try {
    queueStore.save();
    res.json({ success: true, message: 'All queue data successfully saved to disk' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 15. Admin: Reset queue
app.post('/api/admin/reset', (req, res) => {
  try {
    queueStore.resetQueue();
    broadcastUpdate('queue_reset');
    res.json({ success: true, message: 'Queue reset successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 16. Admin: Export official CSV report
app.get('/api/admin/export-csv', (req, res) => {
  try {
    const tokens = queueStore.getAllTokens();
    const rows = [
      ['Token Number', 'Department', 'Citizen Name', 'Category', 'Priority', 'Status', 'Admin Confirmed', 'Confirmed By', 'Counter', 'Officer', 'Issued Time', 'Called Time', 'Completed Time', 'Notes']
    ];

    for (const t of tokens) {
      rows.push([
        t.tokenNumber,
        `"${t.deptName}"`,
        `"${t.citizenName}"`,
        t.category,
        t.isPriority ? 'YES' : 'NO',
        t.status,
        t.adminConfirmed ? 'CONFIRMED' : 'PENDING',
        t.confirmedBy ? `"${t.confirmedBy}"` : 'N/A',
        t.counterName || 'N/A',
        t.officerName ? `"${t.officerName}"` : 'N/A',
        t.createdAt ? new Date(t.createdAt).toLocaleTimeString() : '',
        t.calledAt ? new Date(t.calledAt).toLocaleTimeString() : '',
        t.completedAt ? new Date(t.completedAt).toLocaleTimeString() : '',
        `"${(t.notes || '').replace(/"/g, '""')}"`
      ]);
    }

    const csvContent = rows.map(r => r.join(',')).join('\r\n');
    const dateStr = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="government_queue_report_${dateStr}.csv"`);
    res.send(csvContent);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Seed sample data for quick demonstration
app.post('/api/admin/seed-demo', (req, res) => {
  try {
    const sampleCitizens = [
      { name: 'Rameshwar Lal Verma', deptId: 'dept-rev', category: 'senior', phone: '9876543210' },
      { name: 'Sunita Devi', deptId: 'dept-id', category: 'general', phone: '9812345678' },
      { name: 'Mohammad Farooq', deptId: 'dept-trn', category: 'general', phone: '9765432109' },
      { name: 'Kamala Bai', deptId: 'dept-wel', category: 'disability', phone: '9901234567' },
      { name: 'Anand Kumar Joshi', deptId: 'dept-pgr', category: 'general', phone: '9845123456' },
      { name: 'Pooja Sharma', deptId: 'dept-id', category: 'pregnant', phone: '9833445566' },
      { name: 'Harpreet Singh', deptId: 'dept-rev', category: 'general', phone: '9877001122' },
      { name: 'Govind Narayan', deptId: 'dept-trn', category: 'senior', phone: '9822334455' }
    ];

    for (const item of sampleCitizens) {
      queueStore.createToken(item);
    }

    // Call first two to counters
    try {
      queueStore.callNextToken('counter-1');
      queueStore.callNextToken('counter-2');
    } catch (e) {
      // Counter might not have match or already serving
    }

    broadcastUpdate('seed_demo');
    res.json({ success: true, message: 'Demo tokens seeded successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Real-time socket connection handling
io.on('connection', (socket) => {
  // Send current state immediately on connect
  socket.emit('queue:init', queueStore.getLiveState());
});

// Fallback for HTML5 navigation
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.includes('.')) {
    return next();
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ success: false, message: 'Internal server error', error: err.message });
});

// Robust server startup with automatic port clearing on Windows
function startServer(port, retryCount = 0) {
  server.removeAllListeners('error');

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && retryCount < 3) {
      console.log(`\n⚠️  Port ${port} is in use. Auto-clearing previous process (attempt ${retryCount + 1}/3)...`);
      try {
        const { execSync } = require('child_process');
        if (process.platform === 'win32') {
          const out = execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, { encoding: 'utf8' });
          const pids = new Set();
          out.trim().split('\n').forEach(line => {
            const parts = line.trim().split(/\s+/);
            const pid = parts[parts.length - 1];
            if (pid && pid !== '0' && pid !== String(process.pid)) {
              pids.add(pid);
            }
          });
          pids.forEach(pid => {
            try {
              execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
              console.log(`🛑 Cleared previous process PID ${pid}`);
            } catch (e) { }
          });
        }
      } catch (e) { }

      setTimeout(() => {
        startServer(port, retryCount + 1);
      }, 1000);
      return;
    }

    console.error(`\n❌ Failed to bind to port ${port}: ${err.message}`);
    process.exit(1);
  });

  server.listen(port, () => {
    console.log(`=======================================================`);
    console.log(`🏛️  Digital Queue Management System for Government Offices`);
    console.log(`🌐  Unified Single Localhost: http://localhost:${port}`);
    console.log(`=======================================================`);
  });
}

startServer(PORT);

// Graceful shutdown hooks saving all data
process.on('SIGINT', () => {
  console.log('\n🛑 Gracefully shutting down server and saving all data...');
  queueStore.save();
  process.exit(0);
});
process.on('SIGTERM', () => {
  queueStore.save();
  process.exit(0);
});
