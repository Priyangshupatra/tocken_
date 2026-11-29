const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_FILE = path.join(__dirname, 'queue_db.json');

function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password || '').trim()).digest('hex');
}

// Default system users (Admin, Officers/Staff, Citizen)
const DEFAULT_USERS = [
  {
    id: 'user-admin',
    username: 'admin',
    passwordHash: hashPassword('admin123'),
    name: 'District Administrator',
    role: 'admin',
    designation: 'Head District Collector / Magistrate',
    department: 'General Administration',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'user-officer-1',
    username: 'user',
    passwordHash: hashPassword('user123'),
    name: 'A. Sharma (Revenue Officer)',
    role: 'officer',
    counterId: 'counter-1',
    designation: 'Revenue Officer',
    department: 'dept-rev',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'user-officer-2',
    username: 'officer',
    passwordHash: hashPassword('officer123'),
    name: 'V. Patel (Identity Registrar)',
    role: 'officer',
    counterId: 'counter-2',
    designation: 'Identity Registrar',
    department: 'dept-id',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'user-citizen',
    username: 'citizen',
    passwordHash: hashPassword('citizen123'),
    name: 'Citizen User',
    role: 'citizen',
    phone: '9876543210',
    designation: 'Citizen / Public',
    createdAt: '2026-01-01T00:00:00.000Z'
  }
];

// Default government departments and counters
const DEFAULT_DEPARTMENTS = [
  {
    id: 'dept-rev',
    code: 'REV',
    name: 'Revenue & Land Records',
    description: 'Land mutation, property tax, encumbrance certificates & title deeds',
    estimatedMinutes: 10,
    counterIds: ['counter-1', 'counter-5']
  },
  {
    id: 'dept-id',
    code: 'ID',
    name: 'Civil Registry & Identity',
    description: 'Aadhaar / National ID, birth/death & domicile/caste certificates',
    estimatedMinutes: 8,
    counterIds: ['counter-2', 'counter-5']
  },
  {
    id: 'dept-trn',
    code: 'TRN',
    name: 'Transport & Driving Licenses',
    description: 'Learner & permanent licenses, vehicle registration & permits',
    estimatedMinutes: 12,
    counterIds: ['counter-3']
  },
  {
    id: 'dept-wel',
    code: 'WEL',
    name: 'Social Welfare & Pensions',
    description: 'Senior citizen pensions, disability assistance & ration food security',
    estimatedMinutes: 10,
    counterIds: ['counter-4', 'counter-5']
  },
  {
    id: 'dept-pgr',
    code: 'PGR',
    name: 'Public Grievance & Fee Counter',
    description: 'Official complaints, RTI submissions & government fee collection',
    estimatedMinutes: 6,
    counterIds: ['counter-6']
  }
];

const DEFAULT_COUNTERS = [
  { id: 'counter-1', name: 'Counter 01', deptIds: ['dept-rev'], officerName: 'A. Sharma (Revenue Officer)', status: 'OPEN', currentTokenId: null },
  { id: 'counter-2', name: 'Counter 02', deptIds: ['dept-id'], officerName: 'V. Patel (Identity Registrar)', status: 'OPEN', currentTokenId: null },
  { id: 'counter-3', name: 'Counter 03', deptIds: ['dept-trn'], officerName: 'R. Singh (Transport Inspector)', status: 'OPEN', currentTokenId: null },
  { id: 'counter-4', name: 'Counter 04', deptIds: ['dept-wel'], officerName: 'M. Rao (Welfare Officer)', status: 'OPEN', currentTokenId: null },
  { id: 'counter-5', name: 'Counter 05 (Priority & Multi-Service)', deptIds: ['dept-rev', 'dept-id', 'dept-wel'], officerName: 'S. Banerjee (Senior Officer)', status: 'OPEN', currentTokenId: null },
  { id: 'counter-6', name: 'Counter 06 (Grievance & Cashier)', deptIds: ['dept-pgr'], officerName: 'K. Deshmukh (Cashier & Admin)', status: 'OPEN', currentTokenId: null }
];

class QueueStore {
  constructor() {
    this.sessions = {};
    this.data = {
      date: new Date().toISOString().slice(0, 10),
      departments: DEFAULT_DEPARTMENTS,
      counters: DEFAULT_COUNTERS,
      tokens: [],
      lastTokenSequence: {
        REV: 100,
        ID: 200,
        TRN: 300,
        WEL: 400,
        PGR: 500
      },
      auditLogs: [],
      users: DEFAULT_USERS
    };
    this.init();
  }

  init() {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        // If it's a new calendar date, archive and reset daily token sequences
        const todayStr = new Date().toISOString().slice(0, 10);
        if (parsed.date === todayStr) {
          this.data = parsed;
          if (!this.data.users || this.data.users.length === 0) {
            this.data.users = [...DEFAULT_USERS];
          } else {
            // Ensure default admin exists
            const hasAdmin = this.data.users.some(u => u.username.toLowerCase() === 'admin');
            if (!hasAdmin) {
              this.data.users.unshift(DEFAULT_USERS[0]);
            }
          }
        } else {
          // Keep configuration but start new day
          this.data.date = todayStr;
          this.data.departments = parsed.departments || DEFAULT_DEPARTMENTS;
          this.data.counters = (parsed.counters || DEFAULT_COUNTERS).map(c => ({ ...c, currentTokenId: null, status: 'OPEN' }));
          this.data.tokens = [];
          this.data.lastTokenSequence = { REV: 100, ID: 200, TRN: 300, WEL: 400, PGR: 500 };
          this.data.auditLogs = [];
          this.data.users = parsed.users && parsed.users.length > 0 ? parsed.users : [...DEFAULT_USERS];
          this.save();
        }
      } else {
        this.save();
      }
    } catch (err) {
      console.error('Error loading data file, using defaults:', err);
      this.save();
    }
  }

  save() {
    try {
      if (!fs.existsSync(path.dirname(DATA_FILE))) {
        fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to save queue store:', err);
    }
  }

  logAudit(action, details) {
    const entry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      action,
      details
    };
    this.data.auditLogs.unshift(entry);
    if (this.data.auditLogs.length > 300) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 300);
    }
  }

  getDepartments() {
    return this.data.departments;
  }

  getCounters() {
    return this.data.counters.map(counter => {
      const currentToken = counter.currentTokenId
        ? this.data.tokens.find(t => t.id === counter.currentTokenId) || null
        : null;
      return {
        ...counter,
        currentToken
      };
    });
  }

  getCounterById(counterId) {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter) return null;
    const currentToken = counter.currentTokenId
      ? this.data.tokens.find(t => t.id === counter.currentTokenId) || null
      : null;
    return { ...counter, currentToken };
  }

  updateCounterStatus(counterId, status, officerName) {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter) throw new Error('Counter not found');
    if (status) counter.status = status;
    if (officerName) counter.officerName = officerName;
    this.logAudit('COUNTER_UPDATE', { counterId, status: counter.status, officerName: counter.officerName });
    this.save();
    return this.getCounterById(counterId);
  }

  // Issue a new citizen token
  createToken({ deptId, citizenName, phone, category = 'general' }) {
    const dept = this.data.departments.find(d => d.id === deptId);
    if (!dept) throw new Error('Department not found');

    const code = dept.code;
    if (!this.data.lastTokenSequence[code]) {
      this.data.lastTokenSequence[code] = 100;
    }
    this.data.lastTokenSequence[code] += 1;
    const seqNum = this.data.lastTokenSequence[code];
    const tokenNumber = `${code}-${seqNum}`;

    // Priority flag: senior citizen or disabled/pwd get priority: 1, general: 0
    const isPriority = category === 'senior' || category === 'disability' || category === 'pregnant';
    const priorityTier = isPriority ? 1 : 0;

    // Calculate how many people ahead in this department
    const waitingAhead = this.data.tokens.filter(
      t => t.deptId === deptId && t.status === 'WAITING'
    ).length;

    const estWaitMinutes = (waitingAhead + 1) * (dept.estimatedMinutes || 10);

    const token = {
      id: crypto.randomUUID(),
      tokenNumber,
      sequence: seqNum,
      deptId: dept.id,
      deptCode: dept.code,
      deptName: dept.name,
      citizenName: citizenName?.trim() || 'Citizen',
      phone: phone?.trim() || '',
      category, // 'general' | 'senior' | 'disability' | 'pregnant'
      isPriority,
      priorityTier, // higher is served first
      status: 'WAITING', // 'WAITING' | 'CALLED' | 'SERVING' | 'COMPLETED' | 'NO_SHOW' | 'TRANSFERRED'
      counterId: null,
      counterName: null,
      officerName: null,
      createdAt: new Date().toISOString(),
      calledAt: null,
      servedAt: null,
      completedAt: null,
      callCount: 0,
      adminConfirmed: false,
      confirmedAt: null,
      confirmedBy: null,
      notes: '',
      history: [
        {
          timestamp: new Date().toISOString(),
          status: 'ISSUED',
          message: `Token issued for ${dept.name} (${category} category)`
        }
      ]
    };

    this.data.tokens.push(token);
    this.logAudit('TOKEN_ISSUED', { tokenNumber, deptId, category, citizenName: token.citizenName });
    this.save();

    return {
      token,
      waitingAhead,
      estWaitMinutes
    };
  }

  // Get waiting queue for a department or counter
  getWaitingTokens(deptIds = null) {
    let filtered = this.data.tokens.filter(t => t.status === 'WAITING');
    if (deptIds && Array.isArray(deptIds) && deptIds.length > 0) {
      filtered = filtered.filter(t => deptIds.includes(t.deptId));
    }
    // Sort: highest priorityTier first, then by creation timestamp (FIFO)
    return filtered.sort((a, b) => {
      if (b.priorityTier !== a.priorityTier) {
        return b.priorityTier - a.priorityTier;
      }
      return new Date(a.createdAt) - new Date(b.createdAt);
    });
  }

  // Officer calls the next token (or a specifically selected token)
  callNextToken(counterId, specificTokenIdOrNumber = null) {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter) throw new Error('Counter not found');

    if (counter.status !== 'OPEN') {
      throw new Error(`Counter is currently ${counter.status}. Open counter to call tokens.`);
    }

    // If counter is already serving/calling a token, automatically complete it so calling next is seamless!
    if (counter.currentTokenId) {
      const active = this.data.tokens.find(t => t.id === counter.currentTokenId);
      if (active && (active.status === 'CALLED' || active.status === 'SERVING')) {
        active.status = 'COMPLETED';
        active.completedAt = new Date().toISOString();
        active.notes = active.notes || 'Auto-completed upon calling next citizen';
        active.history.push({
          timestamp: new Date().toISOString(),
          status: 'COMPLETED',
          message: 'Completed when next citizen was called'
        });
        counter.currentTokenId = null;
      }
    }

    // Find next token in queue eligible for this counter
    const eligibleTokens = this.getWaitingTokens(counter.deptIds);
    if (eligibleTokens.length === 0 && !specificTokenIdOrNumber) {
      return null; // Queue is empty
    }

    let nextToken = null;
    if (specificTokenIdOrNumber) {
      // Find the specific token requested
      nextToken = this.data.tokens.find(
        t => (t.id === specificTokenIdOrNumber || t.tokenNumber === specificTokenIdOrNumber) && t.status === 'WAITING'
      );
    }

    // If no specific token was requested or not found, pick the highest priority eligible token
    if (!nextToken && eligibleTokens.length > 0) {
      nextToken = eligibleTokens[0];
    }

    if (!nextToken) {
      return null;
    }

    nextToken.status = 'CALLED';
    nextToken.counterId = counter.id;
    nextToken.counterName = counter.name;
    nextToken.officerName = counter.officerName;
    nextToken.calledAt = new Date().toISOString();
    nextToken.callCount = (nextToken.callCount || 0) + 1;
    nextToken.history.push({
      timestamp: new Date().toISOString(),
      status: 'CALLED',
      message: `Called to ${counter.name} by ${counter.officerName}${specificTokenIdOrNumber ? ' (Selected by Officer)' : ''}`
    });

    counter.currentTokenId = nextToken.id;

    this.logAudit('TOKEN_CALLED', {
      tokenNumber: nextToken.tokenNumber,
      counterId,
      officerName: counter.officerName,
      wasManuallySelected: !!specificTokenIdOrNumber
    });
    this.save();

    return nextToken;
  }

  // Officer recalls the current token (re-announces on display and chimes)
  recallToken(counterId) {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter || !counter.currentTokenId) {
      throw new Error('No active token at this counter to recall');
    }

    const token = this.data.tokens.find(t => t.id === counter.currentTokenId);
    if (!token) throw new Error('Active token record not found');

    token.callCount = (token.callCount || 0) + 1;
    token.calledAt = new Date().toISOString();
    token.history.push({
      timestamp: new Date().toISOString(),
      status: 'RECALLED',
      message: `Recalled to ${counter.name} (Call #${token.callCount})`
    });

    this.logAudit('TOKEN_RECALLED', { tokenNumber: token.tokenNumber, counterId, callCount: token.callCount });
    this.save();
    return token;
  }

  // Mark token as SERVING (citizen arrived at counter)
  startServingToken(counterId) {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter || !counter.currentTokenId) {
      throw new Error('No active token at this counter');
    }

    const token = this.data.tokens.find(t => t.id === counter.currentTokenId);
    if (!token) throw new Error('Token not found');

    token.status = 'SERVING';
    token.servedAt = new Date().toISOString();
    token.history.push({
      timestamp: new Date().toISOString(),
      status: 'SERVING',
      message: `Citizen reached counter; service started by ${counter.officerName}`
    });

    this.logAudit('TOKEN_SERVING', { tokenNumber: token.tokenNumber, counterId });
    this.save();
    return token;
  }

  // Complete service for current token
  completeToken(counterId, notes = '') {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter || !counter.currentTokenId) {
      throw new Error('No active token to complete');
    }

    const token = this.data.tokens.find(t => t.id === counter.currentTokenId);
    if (!token) throw new Error('Token not found');

    token.status = 'COMPLETED';
    token.completedAt = new Date().toISOString();
    token.notes = notes;
    token.adminConfirmed = false;
    token.history.push({
      timestamp: new Date().toISOString(),
      status: 'COMPLETED_AT_DESK',
      message: `Desk service completed by ${counter.officerName || 'Counter Officer'}. Pending Administrator Confirmation. Notes: ${notes || 'None'}`
    });

    counter.currentTokenId = null;

    this.logAudit('DESK_SERVICE_COMPLETED', {
      tokenNumber: token.tokenNumber,
      counterId,
      officerName: counter.officerName,
      adminConfirmed: false,
      notes
    });
    this.save();
    return token;
  }

  // Admin Authority: Complete & Confirm any active or pending token
  adminCompleteToken(tokenIdOrNumber, notes = '', adminName = 'District Administrator') {
    const token = this.data.tokens.find(t => t.id === tokenIdOrNumber || t.tokenNumber === tokenIdOrNumber);
    if (!token) throw new Error('Token record not found');

    // Free counter if assigned
    if (token.counterId) {
      const counter = this.data.counters.find(c => c.id === token.counterId);
      if (counter && counter.currentTokenId === token.id) {
        counter.currentTokenId = null;
      }
    }

    const now = new Date().toISOString();
    token.status = 'COMPLETED';
    token.completedAt = token.completedAt || now;
    token.adminConfirmed = true;
    token.confirmedAt = now;
    token.confirmedBy = adminName;
    token.notes = notes ? (token.notes ? `${token.notes} | Admin: ${notes}` : notes) : (token.notes || `Completed & Confirmed under Admin Authority (${adminName})`);

    token.history.push({
      timestamp: now,
      status: 'COMPLETED',
      message: `Officially completed & confirmed under Administrator Authority by ${adminName}. Notes: ${token.notes}`
    });

    this.logAudit('ADMIN_COMPLETED_AND_CONFIRMED', {
      tokenNumber: token.tokenNumber,
      adminName,
      notes: token.notes
    });
    this.save();
    return token;
  }

  // Admin Authority: Confirm & Sign-off on an already completed token
  adminConfirmToken(tokenIdOrNumber, adminName = 'District Administrator', notes = '') {
    const token = this.data.tokens.find(t => t.id === tokenIdOrNumber || t.tokenNumber === tokenIdOrNumber);
    if (!token) throw new Error('Token record not found');

    const now = new Date().toISOString();
    token.adminConfirmed = true;
    token.confirmedAt = now;
    token.confirmedBy = adminName;
    if (notes) {
      token.notes = token.notes ? `${token.notes} | Confirmed: ${notes}` : notes;
    }

    token.history.push({
      timestamp: now,
      status: 'ADMIN_CONFIRMED',
      message: `Officially verified & confirmed by ${adminName}`
    });

    this.logAudit('ADMIN_TOKEN_CONFIRMED', {
      tokenNumber: token.tokenNumber,
      adminName,
      notes
    });
    this.save();
    return token;
  }

  // Admin Authority: Batch confirm all unconfirmed completed tokens
  adminBatchConfirmTokens(adminName = 'District Administrator') {
    const unconfirmed = this.data.tokens.filter(t => t.status === 'COMPLETED' && !t.adminConfirmed);
    const now = new Date().toISOString();

    unconfirmed.forEach(token => {
      token.adminConfirmed = true;
      token.confirmedAt = now;
      token.confirmedBy = adminName;
      token.history.push({
        timestamp: now,
        status: 'ADMIN_CONFIRMED',
        message: `Batch confirmed by ${adminName}`
      });
    });

    if (unconfirmed.length > 0) {
      this.logAudit('ADMIN_BATCH_CONFIRMED', {
        count: unconfirmed.length,
        adminName
      });
      this.save();
    }
    return { confirmedCount: unconfirmed.length };
  }

  // Admin Authority: Re-open a token back to WAITING queue
  adminReopenToken(tokenIdOrNumber, adminName = 'District Administrator') {
    const token = this.data.tokens.find(t => t.id === tokenIdOrNumber || t.tokenNumber === tokenIdOrNumber);
    if (!token) throw new Error('Token record not found');

    if (token.counterId) {
      const counter = this.data.counters.find(c => c.id === token.counterId);
      if (counter && counter.currentTokenId === token.id) {
        counter.currentTokenId = null;
      }
    }

    token.status = 'WAITING';
    token.counterId = null;
    token.counterName = null;
    token.adminConfirmed = false;
    token.confirmedAt = null;
    token.confirmedBy = null;
    token.priorityTier = Math.max(token.priorityTier, 2); // elevated priority upon admin re-open
    token.isPriority = true;

    token.history.push({
      timestamp: new Date().toISOString(),
      status: 'REOPENED',
      message: `Re-opened into waiting line by ${adminName} with elevated priority`
    });

    this.logAudit('ADMIN_TOKEN_REOPENED', { tokenNumber: token.tokenNumber, adminName });
    this.save();
    return token;
  }

  // Citizen did not show up
  skipToken(counterId, reason = 'No show after multiple calls') {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter || !counter.currentTokenId) {
      throw new Error('No active token to skip');
    }

    const token = this.data.tokens.find(t => t.id === counter.currentTokenId);
    if (!token) throw new Error('Token not found');

    token.status = 'NO_SHOW';
    token.notes = reason;
    token.history.push({
      timestamp: new Date().toISOString(),
      status: 'NO_SHOW',
      message: `Citizen did not respond: ${reason}`
    });

    counter.currentTokenId = null;

    this.logAudit('TOKEN_NO_SHOW', { tokenNumber: token.tokenNumber, counterId, reason });
    this.save();
    return token;
  }

  // Transfer token to another department (e.g. Document Verification -> Fee Cashier)
  transferToken(counterId, targetDeptId, transferNotes = '') {
    const counter = this.data.counters.find(c => c.id === counterId);
    if (!counter || !counter.currentTokenId) {
      throw new Error('No active token to transfer');
    }

    const token = this.data.tokens.find(t => t.id === counter.currentTokenId);
    if (!token) throw new Error('Token not found');

    const targetDept = this.data.departments.find(d => d.id === targetDeptId);
    if (!targetDept) throw new Error('Target department not found');

    // Keep token number, but update department and set back to WAITING with elevated priority (priorityTier 2)
    const oldDept = token.deptName;
    token.deptId = targetDept.id;
    token.deptCode = targetDept.code;
    token.deptName = targetDept.name;
    token.status = 'WAITING';
    token.priorityTier = 2; // Transferred tokens get top priority in target counter!
    token.isPriority = true;
    token.counterId = null;
    token.counterName = null;
    token.notes = `Transferred from ${oldDept}: ${transferNotes}`;
    token.history.push({
      timestamp: new Date().toISOString(),
      status: 'TRANSFERRED',
      message: `Transferred from ${oldDept} (${counter.name}) to ${targetDept.name}. Reason: ${transferNotes}`
    });

    counter.currentTokenId = null;

    this.logAudit('TOKEN_TRANSFERRED', { tokenNumber: token.tokenNumber, fromCounter: counter.name, targetDept: targetDept.name });
    this.save();
    return token;
  }

  // Full snapshot for Display Screen and Dashboards
  getLiveState() {
    const counters = this.getCounters();

    // Recent called or serving tokens for the public screen (most recently called first)
    const nowServing = counters
      .filter(c => c.currentToken && (c.currentToken.status === 'CALLED' || c.currentToken.status === 'SERVING'))
      .map(c => ({
        counterId: c.id,
        counterName: c.name,
        officerName: c.officerName,
        tokenNumber: c.currentToken.tokenNumber,
        deptName: c.currentToken.deptName,
        citizenName: c.currentToken.citizenName,
        category: c.currentToken.category,
        isPriority: c.currentToken.isPriority,
        status: c.currentToken.status,
        calledAt: c.currentToken.calledAt,
        callCount: c.currentToken.callCount
      }))
      .sort((a, b) => new Date(b.calledAt || 0) - new Date(a.calledAt || 0));

    // Next 10 tokens in waiting queue across all departments
    const upcomingQueue = this.getWaitingTokens().slice(0, 10).map(t => ({
      tokenNumber: t.tokenNumber,
      deptName: t.deptName,
      deptCode: t.deptCode,
      category: t.category,
      isPriority: t.isPriority,
      createdAt: t.createdAt
    }));

    // Aggregates
    const totalIssued = this.data.tokens.length;
    const waitingCount = this.data.tokens.filter(t => t.status === 'WAITING').length;
    const servingCount = this.data.tokens.filter(t => t.status === 'CALLED' || t.status === 'SERVING').length;
    const completedCount = this.data.tokens.filter(t => t.status === 'COMPLETED').length;
    const noShowCount = this.data.tokens.filter(t => t.status === 'NO_SHOW').length;
    const adminConfirmedCount = this.data.tokens.filter(t => t.adminConfirmed).length;
    const pendingAdminConfirmationCount = this.data.tokens.filter(t => t.status === 'COMPLETED' && !t.adminConfirmed).length;

    // Calculate average wait time for completed tokens
    let totalWaitSeconds = 0;
    let completedTokensWithTimes = 0;
    let totalServiceSeconds = 0;
    let servedTokensWithTimes = 0;

    for (const t of this.data.tokens) {
      if (t.calledAt && t.createdAt) {
        const waitSec = (new Date(t.calledAt) - new Date(t.createdAt)) / 1000;
        if (waitSec > 0) {
          totalWaitSeconds += waitSec;
          completedTokensWithTimes++;
        }
      }
      if (t.completedAt && t.servedAt) {
        const servSec = (new Date(t.completedAt) - new Date(t.servedAt)) / 1000;
        if (servSec > 0) {
          totalServiceSeconds += servSec;
          servedTokensWithTimes++;
        }
      }
    }

    const avgWaitMinutes = completedTokensWithTimes > 0
      ? Math.round(totalWaitSeconds / completedTokensWithTimes / 60)
      : 0;

    const avgServiceMinutes = servedTokensWithTimes > 0
      ? Math.round(totalServiceSeconds / servedTokensWithTimes / 60)
      : 0;

    // Calculate waiting counts per department for kiosk display
    const deptStats = {};
    for (const d of this.data.departments) {
      deptStats[d.id] = this.data.tokens.filter(
        t => t.deptId === d.id && t.status === 'WAITING'
      ).length;
    }

    return {
      date: this.data.date,
      counters,
      nowServing,
      upcomingQueue,
      metrics: {
        totalIssued,
        waitingCount,
        servingCount,
        completedCount,
        noShowCount,
        adminConfirmedCount,
        pendingAdminConfirmationCount,
        avgWaitMinutes,
        avgServiceMinutes
      },
      departments: this.data.departments,
      deptStats
    };
  }

  getAllTokens() {
    return [...this.data.tokens].reverse();
  }

  // Find token by token number (e.g. REV-101) for citizen web inquiry
  getTokenByNumber(tokenNumber) {
    if (!tokenNumber) return null;
    const cleanNum = tokenNumber.trim().toUpperCase();
    const token = this.data.tokens.find(t => t.tokenNumber.toUpperCase() === cleanNum);
    if (!token) return null;

    // Calculate waiting position if currently waiting
    let positionAhead = 0;
    if (token.status === 'WAITING') {
      const waitingList = this.getWaitingTokens([token.deptId]);
      const idx = waitingList.findIndex(t => t.id === token.id);
      positionAhead = idx >= 0 ? idx : 0;
    }

    const dept = this.data.departments.find(d => d.id === token.deptId);
    const estWaitMinutes = token.status === 'WAITING'
      ? (positionAhead + 1) * (dept?.estimatedMinutes || 10)
      : 0;

    return {
      token,
      positionAhead,
      estWaitMinutes
    };
  }

  // Live search across token number, citizen name, phone, department, counter
  searchTokens(query) {
    if (!query) return [];
    const q = query.trim().toLowerCase();
    return this.data.tokens.filter(t => {
      const matchNum = (t.tokenNumber || '').toLowerCase().includes(q);
      const matchName = (t.citizenName || '').toLowerCase().includes(q);
      const matchPhone = (t.phone || '').includes(q);
      const matchDept = (t.deptName || '').toLowerCase().includes(q);
      const matchCounter = (t.counterName || '').toLowerCase().includes(q);
      const matchStatus = (t.status || '').toLowerCase().includes(q);
      return matchNum || matchName || matchPhone || matchDept || matchCounter || matchStatus;
    }).slice(0, 15).map(t => {
      let positionAhead = 0;
      if (t.status === 'WAITING') {
        const waitingList = this.getWaitingTokens([t.deptId]);
        const idx = waitingList.findIndex(x => x.id === t.id);
        positionAhead = idx >= 0 ? idx : 0;
      }
      return {
        ...t,
        positionAhead
      };
    });
  }

  getAuditLogs() {
    return this.data.auditLogs;
  }

  // Reset queue for demo or new day
  resetQueue() {
    this.data.tokens = [];
    this.data.lastTokenSequence = { REV: 100, ID: 200, TRN: 300, WEL: 400, PGR: 500 };
    this.data.counters.forEach(c => {
      c.currentTokenId = null;
    });
    this.logAudit('QUEUE_RESET', { message: 'Queue reset by Administrator' });
    this.save();
    return true;
  }

  // ==========================================
  // AUTHENTICATION & USER MANAGEMENT
  // ==========================================

  getSafeUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role, // 'admin', 'officer', 'citizen'
      counterId: user.counterId || null,
      designation: user.designation || '',
      department: user.department || '',
      phone: user.phone || '',
      createdAt: user.createdAt || new Date().toISOString()
    };
  }

  getUsers() {
    return (this.data.users || []).map(u => this.getSafeUser(u));
  }

  getUserById(id) {
    const user = (this.data.users || []).find(u => u.id === id);
    return user || null;
  }

  getUserByUsername(username) {
    if (!username) return null;
    const clean = username.trim().toLowerCase();
    const user = (this.data.users || []).find(u => u.username.toLowerCase() === clean);
    return user || null;
  }

  // Authenticate user by username and password
  authenticateUser(username, password) {
    if (!username || !password) {
      throw new Error('Username and password are required');
    }
    const user = this.getUserByUsername(username);
    if (!user) {
      throw new Error('Invalid username or password');
    }

    const hashed = hashPassword(password);
    const isPasswordValid = (user.passwordHash && user.passwordHash === hashed) ||
      (user.password && user.password === password); // fallback for plain config

    if (!isPasswordValid) {
      throw new Error('Invalid username or password');
    }

    // Generate session token
    const token = crypto.randomBytes(24).toString('hex');
    const session = {
      token,
      userId: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      counterId: user.counterId || null,
      designation: user.designation || '',
      department: user.department || '',
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000) // 24 hours
    };

    this.sessions[token] = session;
    this.logAudit('USER_LOGIN', {
      username: user.username,
      role: user.role,
      name: user.name
    });

    return {
      success: true,
      token,
      user: this.getSafeUser(user)
    };
  }

  // Verify session token
  verifySession(token) {
    if (!token) return null;
    const session = this.sessions[token];
    if (!session) return null;
    if (session.expiresAt && session.expiresAt < Date.now()) {
      delete this.sessions[token];
      return null;
    }
    return session;
  }

  // End session
  logoutUser(token) {
    if (token && this.sessions[token]) {
      const session = this.sessions[token];
      this.logAudit('USER_LOGOUT', { username: session.username, role: session.role });
      delete this.sessions[token];
    }
    return true;
  }

  // Citizen self-registration
  registerCitizen({ username, password, name, phone }) {
    if (!username || !password || !name) {
      throw new Error('Username, password, and citizen name are required');
    }
    const cleanUsername = username.trim().toLowerCase();
    if (this.getUserByUsername(cleanUsername)) {
      throw new Error(`Username "${username}" is already taken`);
    }

    const newUser = {
      id: `user-citizen-${Date.now()}`,
      username: cleanUsername,
      passwordHash: hashPassword(password),
      name: name.trim(),
      role: 'citizen',
      phone: (phone || '').trim(),
      designation: 'Citizen / Public',
      department: 'Public',
      createdAt: new Date().toISOString()
    };

    if (!this.data.users) this.data.users = [];
    this.data.users.push(newUser);
    this.logAudit('CITIZEN_REGISTERED', { username: cleanUsername, name: newUser.name });
    this.save();

    // Auto-login citizen
    return this.authenticateUser(cleanUsername, password);
  }

  // Admin creates staff/officer or admin user
  createStaffUser({ username, password, name, role = 'officer', counterId = null, designation = '', department = '' }, adminName = 'Administrator') {
    if (!username || !password || !name) {
      throw new Error('Username, password, and staff name are required');
    }
    const cleanUsername = username.trim().toLowerCase();
    if (this.getUserByUsername(cleanUsername)) {
      throw new Error(`Username "${username}" already exists`);
    }

    const validRoles = ['admin', 'officer', 'citizen'];
    const assignedRole = validRoles.includes(role) ? role : 'officer';

    const newUser = {
      id: `user-${Date.now()}`,
      username: cleanUsername,
      passwordHash: hashPassword(password),
      name: name.trim(),
      role: assignedRole,
      counterId: counterId || null,
      designation: designation.trim(),
      department: department.trim(),
      createdAt: new Date().toISOString()
    };

    if (!this.data.users) this.data.users = [];
    this.data.users.push(newUser);
    this.logAudit('USER_CREATED', {
      createdUsername: cleanUsername,
      role: assignedRole,
      createdBy: adminName
    });
    this.save();

    return this.getSafeUser(newUser);
  }

  // Admin deletes user
  deleteUser(userId, adminName = 'Administrator') {
    const user = this.getUserById(userId);
    if (!user) {
      throw new Error('User not found');
    }
    if (user.username === 'admin') {
      throw new Error('The primary system administrator account cannot be deleted');
    }

    // Invalidate any active sessions for this user
    for (const [token, sess] of Object.entries(this.sessions)) {
      if (sess.userId === userId) {
        delete this.sessions[token];
      }
    }

    this.data.users = this.data.users.filter(u => u.id !== userId);
    this.logAudit('USER_DELETED', {
      deletedUsername: user.username,
      deletedRole: user.role,
      deletedBy: adminName
    });
    this.save();

    return true;
  }
}

module.exports = new QueueStore();
