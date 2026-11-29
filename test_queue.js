// End-to-end test script to verify all queue management logic and API endpoints
const assert = require('assert');
const queueStore = require('./data/queue-store');

console.log('🧪 Starting Verification of Digital Queue Management System...');

// Test 1: Initialize and check default departments
const depts = queueStore.getDepartments();
assert.ok(depts.length >= 5, 'Should have at least 5 default government departments');
console.log(`✅ Default departments verified (${depts.length} departments)`);

// Test 2: Check default counters
const counters = queueStore.getCounters();
assert.ok(counters.length >= 6, 'Should have 6 service counters');
console.log(`✅ Default counters verified (${counters.length} counters)`);

// Test 3: Reset queue clean state
queueStore.resetQueue();
const cleanState = queueStore.getLiveState();
assert.strictEqual(cleanState.metrics.totalIssued, 0, 'Total tokens should be 0 after reset');
console.log('✅ Queue reset verified');

// Test 4: Issue standard citizen token
const citizen1 = queueStore.createToken({
  deptId: 'dept-rev',
  citizenName: 'Ramesh Kumar',
  phone: '9876543210',
  category: 'general'
});
assert.strictEqual(citizen1.token.tokenNumber, 'REV-101');
assert.strictEqual(citizen1.token.isPriority, false);
assert.strictEqual(citizen1.token.status, 'WAITING');
console.log('✅ Standard token issued: REV-101');

// Test 5: Issue priority senior citizen token
const citizen2 = queueStore.createToken({
  deptId: 'dept-rev',
  citizenName: 'Shri Ram Prasad',
  phone: '9812345678',
  category: 'senior'
});
assert.strictEqual(citizen2.token.tokenNumber, 'REV-102');
assert.strictEqual(citizen2.token.isPriority, true);
assert.strictEqual(citizen2.token.priorityTier, 1);
console.log('✅ Priority senior citizen token issued: REV-102');

// Test 6: Verify priority queue ordering (Senior citizen REV-102 must be called ahead of standard REV-101)
const waitingTokens = queueStore.getWaitingTokens(['dept-rev']);
assert.strictEqual(waitingTokens[0].tokenNumber, 'REV-102', 'Senior citizen must jump ahead in queue');
assert.strictEqual(waitingTokens[1].tokenNumber, 'REV-101', 'General token must follow');
console.log('✅ Priority Queueing Algorithm verified (REV-102 priority over REV-101)');

// Test 7: Counter Officer calls next token
const calledToken = queueStore.callNextToken('counter-1');
assert.strictEqual(calledToken.tokenNumber, 'REV-102');
assert.strictEqual(calledToken.status, 'CALLED');
assert.strictEqual(calledToken.counterId, 'counter-1');
console.log('✅ Officer called next token: REV-102 at Counter 01');

// Test 8: Re-call token
const recalled = queueStore.recallToken('counter-1');
assert.strictEqual(recalled.callCount, 2);
console.log('✅ Re-call chime and announcement count incremented');

// Test 9: Start serving token
const servingToken = queueStore.startServingToken('counter-1');
assert.strictEqual(servingToken.status, 'SERVING');
assert.ok(servingToken.servedAt !== null);
console.log('✅ Token transitioned to SERVING');

// Test 10: Complete token service
const completedToken = queueStore.completeToken('counter-1', 'Land deeds verified and updated');
assert.strictEqual(completedToken.status, 'COMPLETED');
assert.strictEqual(completedToken.notes, 'Land deeds verified and updated');
assert.strictEqual(completedToken.adminConfirmed, false, 'Counter officer cannot confirm token; admin confirmation remains false');
console.log('✅ Service completed at desk (officer does not confirm token; confirmed=false)');

// Test 11: Call second token (REV-101) and test Transfer
const nextCalled = queueStore.callNextToken('counter-1');
assert.strictEqual(nextCalled.tokenNumber, 'REV-101');
// Transfer from Revenue to Fee Cashier (dept-pgr)
const transferred = queueStore.transferToken('counter-1', 'dept-pgr', 'Sent to Cashier for fee payment');
assert.strictEqual(transferred.deptId, 'dept-pgr');
assert.strictEqual(transferred.status, 'WAITING');
assert.strictEqual(transferred.priorityTier, 2, 'Transferred token gets high priority in target department');
console.log('✅ Token transfer across departments verified');

// Test 12: Verify live state metrics
const liveState = queueStore.getLiveState();
assert.strictEqual(liveState.metrics.totalIssued, 2);
assert.strictEqual(liveState.metrics.completedCount, 1);
assert.strictEqual(liveState.metrics.waitingCount, 1);
console.log('✅ Live metrics & aggregation verified');

// Test 13: Verify Citizen Portal Token Lookup
const lookup = queueStore.getTokenByNumber('REV-101');
assert.ok(lookup !== null, 'Lookup should find REV-101');
assert.strictEqual(lookup.token.tokenNumber, 'REV-101');
assert.strictEqual(lookup.token.deptId, 'dept-pgr'); // Transferred to PGR
console.log('✅ Citizen Portal token status tracker verified (REV-101 lookup successful)');

// Test 14: Verify Live Search Method
const searchMatches = queueStore.searchTokens('REV');
assert.ok(searchMatches.length >= 2, 'Should match tokens containing REV');
console.log(`✅ Live search verified (${searchMatches.length} matching tokens found)`);

// Test 15: Admin Authority - Complete and Confirm Token directly
const adminCompleted = queueStore.adminCompleteToken('REV-101', 'Approved directly by District Administrator', 'District Magistrate');
assert.strictEqual(adminCompleted.status, 'COMPLETED');
assert.strictEqual(adminCompleted.adminConfirmed, true);
assert.strictEqual(adminCompleted.confirmedBy, 'District Magistrate');
console.log('✅ Admin Authority: Direct token completion & confirmation verified');

// Test 16: Admin Authority - Confirm an officer-completed token
assert.strictEqual(completedToken.adminConfirmed, false, 'Officer-completed token initially lacks admin confirmation');
const adminConfirmed = queueStore.adminConfirmToken(completedToken.id, 'Chief Administrative Officer');
assert.strictEqual(adminConfirmed.adminConfirmed, true);
assert.strictEqual(adminConfirmed.confirmedBy, 'Chief Administrative Officer');
console.log('✅ Admin Authority: Official confirmation of completed token verified');

// Test 17: Admin Authority - Reopen token back to queue with priority
const reopened = queueStore.adminReopenToken('REV-101', 'District Administrator');
assert.strictEqual(reopened.status, 'WAITING');
assert.strictEqual(reopened.isPriority, true);
assert.strictEqual(reopened.adminConfirmed, false);
console.log('✅ Admin Authority: Token re-opening to queue verified');

// Test 18: Admin Authority - Batch confirm all completed tokens
const batchResult = queueStore.adminBatchConfirmTokens('District Administrator');
assert.ok(typeof batchResult.confirmedCount === 'number');
console.log(`✅ Admin Authority: Batch confirmation verified (${batchResult.confirmedCount} tokens processed)`);

// Test 19: Counter Officer calls a specifically selected token
const specificCalled = queueStore.callNextToken('counter-1', 'REV-101');
assert.strictEqual(specificCalled.tokenNumber, 'REV-101');
assert.strictEqual(specificCalled.counterId, 'counter-1');
assert.strictEqual(specificCalled.status, 'CALLED');
console.log('✅ Counter Officer: Specific token selection and call verified (REV-101)');

console.log('🎉 ALL TESTS PASSED SUCCESSFULLY! The Digital Queue Management System core is robust and verified.');
