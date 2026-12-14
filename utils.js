/**
 * MyAttend — Pure Utility & Calculation Functions
 * No DOM dependencies. Works in both browser (global MyAttendUtils) and Node.js tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MyAttendUtils = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TARGET_PERCENTAGE = 0.75;
  var VALID_STATUSES = { present: true, absent: true, holiday: true };

  /**
   * Formats a Date object as local YYYY-MM-DD without UTC timezone shifts.
   * @param {Date} date
   * @returns {string}
   */
  function formatLocalDate(date) {
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, '0');
    var day = String(date.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  /**
   * Returns today's date string in local YYYY-MM-DD format.
   * @param {Date} [now]
   * @returns {string}
   */
  function getTodayString(now) {
    return formatLocalDate(now instanceof Date ? now : new Date());
  }

  /**
   * Parses a YYYY-MM-DD string into a local midnight Date object.
   * Returns null if invalid.
   * @param {string} dateStr
   * @returns {Date|null}
   */
  function parseLocalDate(dateStr) {
    if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return null;
    }
    var parts = dateStr.split('-');
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  /**
   * Checks whether a YYYY-MM-DD string is valid.
   * @param {string} dateStr
   * @returns {boolean}
   */
  function isValidDateString(dateStr) {
    return parseLocalDate(dateStr) !== null;
  }

  /**
   * Returns true if the given YYYY-MM-DD date is a Sunday.
   * @param {string} dateStr
   * @returns {boolean}
   */
  function isSunday(dateStr) {
    var date = parseLocalDate(dateStr);
    return date !== null && date.getDay() === 0;
  }

  /**
   * Formats YYYY-MM-DD into a readable label, e.g. "Mon, Dec 14, 2026".
   * @param {string} dateStr
   * @returns {string}
   */
  function formatDisplayDate(dateStr) {
    var date = parseLocalDate(dateStr);
    if (!date) return dateStr;
    return date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  /**
   * Formats year and 0-based month into a readable month title, e.g. "December 2026".
   * @param {number} year
   * @param {number} monthIndex 0-11
   * @returns {string}
   */
  function formatMonthYear(year, monthIndex) {
    var date = new Date(year, monthIndex, 1);
    return date.toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric'
    });
  }

  /**
   * Formats a percentage up to two decimal places, returning "0%" when no working days exist.
   * @param {number} percentage
   * @param {number} workingDays
   * @returns {string}
   */
  function formatPercentage(percentage, workingDays) {
    if (!workingDays || workingDays <= 0) {
      return '0%';
    }
    var rounded = Number(percentage.toFixed(2));
    return rounded + '%';
  }

  /**
   * Determines attendance status badge metadata using exact integer math for 75%.
   * @param {number} presentDays
   * @param {number} totalWorkingDays
   * @returns {{ code: string, label: string, tone: string }}
   */
  function getAttendanceStatus(presentDays, totalWorkingDays) {
    if (totalWorkingDays <= 0) {
      return {
        code: 'empty',
        label: 'No working days yet',
        tone: 'neutral'
      };
    }
    var lhs = presentDays * 4;
    var rhs = totalWorkingDays * 3;
    if (lhs > rhs) {
      return {
        code: 'safe',
        label: 'Safe',
        tone: 'green'
      };
    }
    if (lhs === rhs) {
      return {
        code: 'target',
        label: 'Target achieved',
        tone: 'teal'
      };
    }
    return {
      code: 'shortage',
      label: 'Attendance shortage',
      tone: 'red'
    };
  }

  /**
   * Calculates attendance statistics for a semester (optionally filtered by YYYY-MM prefix).
   * Automatically excludes Sundays, invalid dates, and dates before semester.startDate.
   * Holidays are counted separately and never added to totalWorkingDays.
   * @param {Object} semester
   * @param {string} [monthPrefix] Optional "YYYY-MM"
   * @returns {{ presentDays: number, absentDays: number, holidays: number, totalWorkingDays: number, percentage: number, formattedPercentage: string, status: Object }}
   */
  function calculateAttendanceStats(semester, monthPrefix) {
    var presentDays = 0;
    var absentDays = 0;
    var holidays = 0;

    if (semester && semester.attendance && typeof semester.attendance === 'object') {
      var startDate = isValidDateString(semester.startDate) ? semester.startDate : null;
      var dates = Object.keys(semester.attendance);

      for (var i = 0; i < dates.length; i++) {
        var dateStr = dates[i];
        var entry = semester.attendance[dateStr];

        if (!VALID_STATUSES[entry]) continue;
        if (!isValidDateString(dateStr)) continue;
        if (startDate && dateStr < startDate) continue;
        if (monthPrefix && dateStr.slice(0, 7) !== monthPrefix) continue;
        if (isSunday(dateStr)) continue;

        if (entry === 'present') {
          presentDays += 1;
        } else if (entry === 'absent') {
          absentDays += 1;
        } else if (entry === 'holiday') {
          holidays += 1;
        }
      }
    }

    var totalWorkingDays = presentDays + absentDays;
    var percentage = totalWorkingDays > 0 ? (presentDays / totalWorkingDays) * 100 : 0;
    var status = getAttendanceStatus(presentDays, totalWorkingDays);

    return {
      presentDays: presentDays,
      absentDays: absentDays,
      holidays: holidays,
      totalWorkingDays: totalWorkingDays,
      percentage: percentage,
      formattedPercentage: formatPercentage(percentage, totalWorkingDays),
      status: status
    };
  }

  /**
   * Calculates target guidance for P = 0.75 (75%).
   * Required consecutive present days = ceil((P * T - present) / (1 - P))
   * Maximum additional absences = floor(present / P - T)
   * @param {number} presentDays
   * @param {number} totalWorkingDays
   * @param {number} [target]
   * @returns {{ mode: string, requiredConsecutiveDays: number, maxAdditionalAbsences: number, message: string }}
   */
  function calculateTargetGuidance(presentDays, totalWorkingDays, target) {
    var P = typeof target === 'number' ? target : TARGET_PERCENTAGE;

    if (totalWorkingDays <= 0) {
      return {
        mode: 'empty',
        requiredConsecutiveDays: 0,
        maxAdditionalAbsences: 0,
        message: 'Mark your first working day to start calculating your 75% attendance target.'
      };
    }

    var isBelow = presentDays / totalWorkingDays < P;

    if (isBelow) {
      var rawRequired = (P * totalWorkingDays - presentDays) / (1 - P);
      var requiredConsecutiveDays = Math.max(0, Math.ceil(rawRequired - 1e-12));
      return {
        mode: 'need',
        requiredConsecutiveDays: requiredConsecutiveDays,
        maxAdditionalAbsences: 0,
        message:
          'Attend ' +
          requiredConsecutiveDays +
          ' consecutive working ' +
          (requiredConsecutiveDays === 1 ? 'day' : 'days') +
          ' without missing any to reach 75%.'
      };
    }

    var rawMaxAbsences = presentDays / P - totalWorkingDays;
    var maxAdditionalAbsences = Math.max(0, Math.floor(rawMaxAbsences + 1e-12));
    var isExact75 = Math.abs(presentDays / totalWorkingDays - P) < 1e-12;

    if (maxAdditionalAbsences === 0) {
      if (isExact75) {
        return {
          mode: 'exact',
          requiredConsecutiveDays: 0,
          maxAdditionalAbsences: 0,
          message:
            'You are right on target at 75%. Missing even 1 working day will drop you below 75%.'
        };
      }
      return {
        mode: 'buffer',
        requiredConsecutiveDays: 0,
        maxAdditionalAbsences: 0,
        message:
          'You are above 75%, but missing the next working day would drop your attendance below 75%.'
      };
    }

    return {
      mode: 'buffer',
      requiredConsecutiveDays: 0,
      maxAdditionalAbsences: maxAdditionalAbsences,
      message:
        'You can miss up to ' +
        maxAdditionalAbsences +
        ' future working ' +
        (maxAdditionalAbsences === 1 ? 'day' : 'days') +
        ' while keeping at least 75% attendance.'
    };
  }

  /**
   * Checks whether a date can be marked/edited for a given semester.
   * @param {Object} semester
   * @param {string} dateStr
   * @param {string} [todayStr]
   * @returns {{ editable: boolean, reason: string }}
   */
  function canEditDate(semester, dateStr, todayStr) {
    var today = todayStr || getTodayString();
    if (!semester || !isValidDateString(dateStr)) {
      return { editable: false, reason: 'Invalid date.' };
    }
    if (isValidDateString(semester.startDate) && dateStr < semester.startDate) {
      return {
        editable: false,
        reason: 'Dates before the semester start date (' + semester.startDate + ') cannot be edited.'
      };
    }
    if (dateStr > today) {
      return {
        editable: false,
        reason: 'Future dates cannot be marked in advance.'
      };
    }
    if (isSunday(dateStr)) {
      return {
        editable: false,
        reason: 'Sundays are automatically excluded from working days.'
      };
    }
    return { editable: true, reason: '' };
  }

  /**
   * Builds calendar cells (leading nulls + days of month) for a Sun-Sat grid.
   * @param {number} year
   * @param {number} monthIndex 0-11
   * @returns {Array<{ dateStr: string, dayNumber: number, isSunday: boolean }|null>}
   */
  function buildMonthCalendarCells(year, monthIndex) {
    var firstDay = new Date(year, monthIndex, 1);
    var startWeekday = firstDay.getDay(); // 0 = Sun
    var daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    var cells = [];

    for (var i = 0; i < startWeekday; i++) {
      cells.push(null);
    }

    for (var day = 1; day <= daysInMonth; day++) {
      var date = new Date(year, monthIndex, day);
      var dateStr = formatLocalDate(date);
      cells.push({
        dateStr: dateStr,
        dayNumber: day,
        isSunday: date.getDay() === 0
      });
    }

    return cells;
  }

  /**
   * Escapes HTML special characters to prevent XSS in rendered strings.
   * @param {string} str
   * @returns {string}
   */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Generates a unique ID for semesters.
   * @returns {string}
   */
  function generateId() {
    return 'sem_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  return {
    TARGET_PERCENTAGE: TARGET_PERCENTAGE,
    VALID_STATUSES: VALID_STATUSES,
    formatLocalDate: formatLocalDate,
    getTodayString: getTodayString,
    parseLocalDate: parseLocalDate,
    isValidDateString: isValidDateString,
    isSunday: isSunday,
    formatDisplayDate: formatDisplayDate,
    formatMonthYear: formatMonthYear,
    formatPercentage: formatPercentage,
    getAttendanceStatus: getAttendanceStatus,
    calculateAttendanceStats: calculateAttendanceStats,
    calculateTargetGuidance: calculateTargetGuidance,
    canEditDate: canEditDate,
    buildMonthCalendarCells: buildMonthCalendarCells,
    escapeHtml: escapeHtml,
    generateId: generateId
  };
}));
