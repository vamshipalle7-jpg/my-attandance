'use strict';

var assert = require('assert');
var Utils = require('./utils.js');
var Storage = require('./storage.js');

function createMemoryStorage() {
  var store = {};
  return {
    getItem: function (k) {
      return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
    },
    setItem: function (k, v) {
      store[k] = String(v);
    },
    removeItem: function (k) {
      delete store[k];
    }
  };
}

// 1. Attendance calculation & 0% fallback
(function testZeroWorkingDays() {
  var sem = {
    id: 's1',
    name: '3-2',
    startDate: '2026-12-01',
    attendance: {
      '2026-12-05': 'holiday'
    }
  };
  var stats = Utils.calculateAttendanceStats(sem);
  assert.strictEqual(stats.totalWorkingDays, 0);
  assert.strictEqual(stats.holidays, 1);
  assert.strictEqual(stats.formattedPercentage, '0%');
  assert.strictEqual(stats.status.code, 'empty');
})();

// 2. Sunday & Holiday exclusion + exact 2-decimal formatting
(function testSundayAndHolidayExclusion() {
  // 2026-12-13 is a Sunday; 2026-12-14 is Monday; 2026-12-15 is Tuesday; 2026-12-16 is Wednesday
  assert.strictEqual(Utils.isSunday('2026-12-13'), true);
  assert.strictEqual(Utils.isSunday('2026-12-14'), false);

  var sem = {
    id: 's1',
    name: '3-2',
    startDate: '2026-12-01',
    attendance: {
      '2026-11-30': 'present', // before startDate -> ignored
      '2026-12-13': 'present', // Sunday -> ignored
      '2026-12-14': 'present', // Mon -> counted
      '2026-12-15': 'present', // Tue -> counted
      '2026-12-16': 'absent',  // Wed -> counted
      '2026-12-17': 'holiday'  // Thu -> holiday only
    }
  };

  var stats = Utils.calculateAttendanceStats(sem);
  assert.strictEqual(stats.presentDays, 2);
  assert.strictEqual(stats.absentDays, 1);
  assert.strictEqual(stats.holidays, 1);
  assert.strictEqual(stats.totalWorkingDays, 3);
  assert.strictEqual(stats.formattedPercentage, '66.67%');
  assert.strictEqual(stats.status.label, 'Attendance shortage');

  // Verify canEditDate locks Sundays, pre-start dates, and future dates
  assert.strictEqual(Utils.canEditDate(sem, '2026-12-13', '2026-12-18').editable, false);
  assert.strictEqual(Utils.canEditDate(sem, '2026-11-30', '2026-12-18').editable, false);
  assert.strictEqual(Utils.canEditDate(sem, '2026-12-19', '2026-12-18').editable, false);
  assert.strictEqual(Utils.canEditDate(sem, '2026-12-14', '2026-12-18').editable, true);
})();

// 3. Exact 75% vs Safe vs Shortage & Target Calculator math
(function testTargetCalculatorAndStatuses() {
  // Exactly 75%: 3 present / 4 total
  var exactStatus = Utils.getAttendanceStatus(3, 4);
  assert.strictEqual(exactStatus.label, 'Target achieved');
  var exactGuidance = Utils.calculateTargetGuidance(3, 4);
  assert.strictEqual(exactGuidance.mode, 'exact');
  assert.strictEqual(exactGuidance.maxAdditionalAbsences, 0);
  assert.strictEqual(exactGuidance.requiredConsecutiveDays, 0);

  // Above 75% at 100% (1/1): buffer=0, mode should be 'buffer', message should NOT claim 75%
  var fullOne = Utils.calculateTargetGuidance(1, 1);
  assert.strictEqual(fullOne.mode, 'buffer');
  assert.strictEqual(fullOne.maxAdditionalAbsences, 0);
  assert.ok(fullOne.message.indexOf('above 75%') !== -1);

  // Above 75%: 16 present / 20 total (80%) -> floor(16 / 0.75 - 20) = floor(1.333) = 1
  var safeStatus = Utils.getAttendanceStatus(16, 20);
  assert.strictEqual(safeStatus.label, 'Safe');
  var safeGuidance = Utils.calculateTargetGuidance(16, 20);
  assert.strictEqual(safeGuidance.mode, 'buffer');
  assert.strictEqual(safeGuidance.maxAdditionalAbsences, 1);

  // Below 75%: 7 present / 11 total (63.64%) -> ceil((0.75*11 - 7)/0.25) = 5 -> (7+5)/(11+5) = 12/16 = 75%
  var needGuidance = Utils.calculateTargetGuidance(7, 11);
  assert.strictEqual(needGuidance.mode, 'need');
  assert.strictEqual(needGuidance.requiredConsecutiveDays, 5);

  // Exhaustive property check across 1..200 working days
  for (var total = 1; total <= 200; total++) {
    for (var present = 0; present <= total; present++) {
      var g = Utils.calculateTargetGuidance(present, total);
      if (present * 4 < total * 3) {
        var r = g.requiredConsecutiveDays;
        assert.ok((present + r) * 4 >= (total + r) * 3, 'r should reach >=75%');
        if (r > 0) {
          assert.ok((present + r - 1) * 4 < (total + r - 1) * 3, 'r must be minimal');
        }
      } else {
        var m = g.maxAdditionalAbsences;
        assert.ok(present * 4 >= (total + m) * 3, 'm absences must stay >=75%');
        assert.ok(present * 4 < (total + m + 1) * 3, 'm+1 absences must drop <75%');
      }
    }
  }
})();

// 4. Editing attendance & Semester separation
(function testEditingAndSemesterIsolation() {
  var sem1 = {
    id: 'sem_1',
    name: '3-1',
    startDate: '2026-07-01',
    attendance: {
      '2026-07-02': 'present',
      '2026-07-03': 'absent'
    }
  };
  var sem2 = {
    id: 'sem_2',
    name: '3-2',
    startDate: '2026-12-01',
    attendance: {
      '2026-12-01': 'present',
      '2026-12-02': 'present'
    }
  };

  assert.strictEqual(Utils.calculateAttendanceStats(sem1).formattedPercentage, '50%');
  assert.strictEqual(Utils.calculateAttendanceStats(sem2).formattedPercentage, '100%');

  // Edit sem1 2026-07-03 from absent -> present (no duplicate entry)
  sem1.attendance['2026-07-03'] = 'present';
  assert.strictEqual(Utils.calculateAttendanceStats(sem1).formattedPercentage, '100%');
  assert.strictEqual(Utils.calculateAttendanceStats(sem2).totalWorkingDays, 2);

  // Monthly filtering
  var decStats = Utils.calculateAttendanceStats(sem2, '2026-12');
  assert.strictEqual(decStats.presentDays, 2);
  var novStats = Utils.calculateAttendanceStats(sem2, '2026-11');
  assert.strictEqual(novStats.totalWorkingDays, 0);
})();

// 5. Local Storage Persistence + JSON Export & Import
(function testStorageExportImport() {
  var memStorage = createMemoryStorage();
  var initialState = {
    version: 1,
    activeSemesterId: 's1',
    semesters: [
      {
        id: 's1',
        name: '3-2',
        startDate: '2026-12-01',
        attendance: { '2026-12-14': 'present' },
        createdAt: '2026-12-14T00:00:00.000Z'
      }
    ]
  };

  assert.strictEqual(Storage.saveState(initialState, memStorage), true);
  var reloaded = Storage.loadState(memStorage);
  assert.strictEqual(reloaded.semesters.length, 1);
  assert.strictEqual(reloaded.semesters[0].attendance['2026-12-14'], 'present');

  var exportedJson = Storage.createExportPayload(reloaded);
  var imported = Storage.parseImportPayload(exportedJson);
  assert.strictEqual(imported.ok, true);
  assert.strictEqual(imported.state.semesters[0].name, '3-2');

  // Invalid JSON rejection
  var badJson = Storage.parseImportPayload('{invalid');
  assert.strictEqual(badJson.ok, false);

  var badSchema = Storage.parseImportPayload('{"semesters":[{"name":"","startDate":"bad"}]}');
  assert.strictEqual(badSchema.ok, false);
})();

console.log('All MyAttend unit & property tests passed!');
