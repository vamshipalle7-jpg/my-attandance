/**
 * MyAttend — Application Controller & UI Renderer
 */
(function () {
  'use strict';

  var Utils = window.MyAttendUtils;
  var Storage = window.MyAttendStorage;

  var state = Storage.loadState();
  var activeView = 'dashboard';
  var selectedDailyDate = Utils.getTodayString();
  var nowDate = new Date();
  var calendarCursor = { year: nowDate.getFullYear(), monthIndex: nowDate.getMonth() };
  var reportCursor = { year: nowDate.getFullYear(), monthIndex: nowDate.getMonth() };
  var modalEditingDate = null;
  var pendingConfirmAction = null;
  var toastTimer = null;

  // DOM References
  var welcomeScreen = document.getElementById('welcome-screen');
  var appShell = document.getElementById('app-shell');
  var welcomeForm = document.getElementById('welcome-form');
  var welcomeNameInput = document.getElementById('welcome-sem-name');
  var welcomeStartInput = document.getElementById('welcome-sem-start');
  var welcomeError = document.getElementById('welcome-error');
  var welcomeImportInput = document.getElementById('welcome-import-input');

  var desktopSemSelect = document.getElementById('desktop-semester-select');
  var mobileSemSelect = document.getElementById('mobile-semester-select');

  var dailyDateInput = document.getElementById('daily-date-input');
  var dailyTodayBtn = document.getElementById('daily-today-btn');
  var btnClearDaily = document.getElementById('btn-clear-daily');

  var semesterModal = document.getElementById('semester-modal');
  var semesterForm = document.getElementById('semester-form');
  var semModalTitle = document.getElementById('sem-modal-title');
  var semFormId = document.getElementById('sem-form-id');
  var semFormName = document.getElementById('sem-form-name');
  var semFormStart = document.getElementById('sem-form-start');
  var semFormError = document.getElementById('sem-form-error');

  var dateModal = document.getElementById('date-modal');
  var dateModalTitle = document.getElementById('date-modal-title');
  var dateModalStatusText = document.getElementById('date-modal-status-text');
  var dateModalClearBtn = document.getElementById('date-modal-clear');

  var confirmModal = document.getElementById('confirm-modal');
  var confirmModalTitle = document.getElementById('confirm-modal-title');
  var confirmModalMessage = document.getElementById('confirm-modal-message');
  var confirmModalOkBtn = document.getElementById('confirm-modal-ok');

  var toastEl = document.getElementById('toast');

  function getActiveSemester() {
    if (!state.semesters || state.semesters.length === 0) return null;
    for (var i = 0; i < state.semesters.length; i++) {
      if (state.semesters[i].id === state.activeSemesterId) {
        return state.semesters[i];
      }
    }
    state.activeSemesterId = state.semesters[0].id;
    return state.semesters[0];
  }

  function persistAndRender() {
    Storage.saveState(state);
    renderApp();
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.add('hidden');
    }, 3000);
  }

  function openModal(modalEl) {
    modalEl.classList.remove('hidden');
  }

  function closeModal(modalEl) {
    modalEl.classList.add('hidden');
  }

  function showConfirm(title, message, okLabel, onConfirm) {
    confirmModalTitle.textContent = title;
    confirmModalMessage.textContent = message;
    confirmModalOkBtn.textContent = okLabel || 'Confirm';
    pendingConfirmAction = onConfirm;
    openModal(confirmModal);
  }

  function formatStatusLabel(status) {
    if (status === 'present') return 'Present';
    if (status === 'absent') return 'Absent';
    if (status === 'holiday') return 'Holiday';
    return 'Unmarked';
  }

  function statusTone(status) {
    if (status === 'present') return 'green';
    if (status === 'absent') return 'red';
    if (status === 'holiday') return 'yellow';
    return 'neutral';
  }

  function switchView(viewName) {
    activeView = viewName;
    var views = document.querySelectorAll('.view');
    for (var i = 0; i < views.length; i++) {
      views[i].classList.toggle('active', views[i].id === 'view-' + viewName);
    }

    var navBtns = document.querySelectorAll('[data-view]');
    for (var j = 0; j < navBtns.length; j++) {
      navBtns[j].classList.toggle('active', navBtns[j].getAttribute('data-view') === viewName);
    }
  }

  function renderSemesterSelectors() {
    var optionsHtml = state.semesters
      .map(function (sem) {
        var selected = sem.id === state.activeSemesterId ? ' selected' : '';
        return (
          '<option value="' +
          Utils.escapeHtml(sem.id) +
          '"' +
          selected +
          '>' +
          Utils.escapeHtml(sem.name) +
          '</option>'
        );
      })
      .join('');

    desktopSemSelect.innerHTML = optionsHtml;
    mobileSemSelect.innerHTML = optionsHtml;
  }

  function renderDashboard(semester) {
    var todayStr = Utils.getTodayString();
    var stats = Utils.calculateAttendanceStats(semester);
    var guidance = Utils.calculateTargetGuidance(stats.presentDays, stats.totalWorkingDays);

    document.getElementById('dash-sem-name').textContent = semester.name;
    document.getElementById('dash-sem-meta').textContent =
      'Started ' + Utils.formatDisplayDate(semester.startDate);

    // Progress Ring
    var ringRadius = 56;
    var circumference = 2 * Math.PI * ringRadius;
    var pctClamped = Math.max(0, Math.min(100, stats.percentage));
    var offset = circumference - (pctClamped / 100) * circumference;

    var ringFill = document.getElementById('dash-ring-fill');
    ringFill.style.strokeDasharray = circumference.toFixed(3);
    ringFill.style.strokeDashoffset = (stats.totalWorkingDays === 0 ? circumference : offset).toFixed(3);
    ringFill.setAttribute('class', 'progress-ring-fill ' + stats.status.tone);

    document.getElementById('dash-percentage').textContent = stats.formattedPercentage;

    var statusBadge = document.getElementById('dash-status-badge');
    statusBadge.textContent = stats.status.label;
    statusBadge.className = 'status-badge ' + stats.status.tone;

    document.getElementById('stat-working').textContent = String(stats.totalWorkingDays);
    document.getElementById('stat-present').textContent = String(stats.presentDays);
    document.getElementById('stat-absent').textContent = String(stats.absentDays);
    document.getElementById('stat-holiday').textContent = String(stats.holidays);

    // Daily Attendance Card
    if (!Utils.isValidDateString(selectedDailyDate)) {
      selectedDailyDate = todayStr;
    }
    dailyDateInput.value = selectedDailyDate;
    dailyDateInput.min = semester.startDate;
    if (todayStr >= semester.startDate) {
      dailyDateInput.max = todayStr;
    } else {
      dailyDateInput.removeAttribute('max');
    }

    var isToday = selectedDailyDate === todayStr;
    document.getElementById('daily-selected-label').textContent =
      (isToday ? 'Today • ' : '') + Utils.formatDisplayDate(selectedDailyDate);

    var editCheck = Utils.canEditDate(semester, selectedDailyDate, todayStr);
    var currentStatus = semester.attendance[selectedDailyDate] || null;
    var isSun = Utils.isSunday(selectedDailyDate);

    var currentPill = document.getElementById('daily-current-pill');
    if (isSun) {
      currentPill.textContent = 'Sunday (Excluded)';
      currentPill.className = 'status-badge neutral';
    } else {
      currentPill.textContent = formatStatusLabel(currentStatus);
      currentPill.className = 'status-badge ' + statusTone(currentStatus);
    }

    var lockBanner = document.getElementById('daily-lock-notice');
    if (!editCheck.editable) {
      lockBanner.textContent = editCheck.reason;
      lockBanner.classList.remove('hidden');
    } else {
      lockBanner.classList.add('hidden');
    }

    var attButtons = document.querySelectorAll('.daily-card .att-btn');
    for (var i = 0; i < attButtons.length; i++) {
      var btn = attButtons[i];
      var btnStatus = btn.getAttribute('data-status');
      btn.disabled = !editCheck.editable;
      btn.classList.toggle('selected', editCheck.editable && currentStatus === btnStatus);
    }

    btnClearDaily.classList.toggle('hidden', !(editCheck.editable && currentStatus));

    // Target Calculator
    var needBox = document.getElementById('target-need-box');
    var bufferBox = document.getElementById('target-buffer-box');
    needBox.classList.toggle('highlight-need', guidance.mode === 'need');
    bufferBox.classList.toggle('highlight-safe', guidance.mode === 'buffer');

    document.getElementById('target-need-value').textContent = String(guidance.requiredConsecutiveDays);
    document.getElementById('target-buffer-value').textContent = String(guidance.maxAdditionalAbsences);
    document.getElementById('target-guidance-text').textContent = guidance.message;
  }

  function renderCalendar(semester) {
    var todayStr = Utils.getTodayString();
    var year = calendarCursor.year;
    var monthIndex = calendarCursor.monthIndex;

    document.getElementById('cal-sem-meta').textContent =
      'Semester ' + semester.name + ' • Started ' + Utils.formatDisplayDate(semester.startDate);
    document.getElementById('cal-month-label').textContent = Utils.formatMonthYear(year, monthIndex);

    var cells = Utils.buildMonthCalendarCells(year, monthIndex);
    var grid = document.getElementById('calendar-grid');
    grid.innerHTML = '';

    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      if (!cell) {
        var emptyDiv = document.createElement('div');
        emptyDiv.className = 'cal-cell-empty';
        grid.appendChild(emptyDiv);
        continue;
      }

      var editCheck = Utils.canEditDate(semester, cell.dateStr, todayStr);
      var entry = semester.attendance[cell.dateStr] || null;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day';
      btn.setAttribute('data-date', cell.dateStr);

      var tagText = '';
      if (cell.isSunday) {
        btn.classList.add('sunday', 'locked');
        tagText = 'Sun';
      } else if (!editCheck.editable) {
        btn.classList.add('locked');
        if (cell.dateStr < semester.startDate) {
          tagText = 'Locked';
        }
      } else if (entry) {
        btn.classList.add('status-' + entry);
        tagText = entry === 'present' ? 'Present' : entry === 'absent' ? 'Absent' : 'Holiday';
      }

      if (cell.dateStr === todayStr) {
        btn.classList.add('today');
      }

      btn.setAttribute(
        'aria-label',
        Utils.formatDisplayDate(cell.dateStr) +
          ': ' +
          (cell.isSunday ? 'Sunday excluded' : !editCheck.editable ? editCheck.reason : formatStatusLabel(entry))
      );

      btn.innerHTML =
        '<span class="cal-day-num">' +
        cell.dayNumber +
        '</span>' +
        (tagText ? '<span class="cal-day-tag">' + tagText + '</span>' : '');

      grid.appendChild(btn);
    }
  }

  function renderReports(semester) {
    var todayStr = Utils.getTodayString();
    var year = reportCursor.year;
    var monthIndex = reportCursor.monthIndex;
    var monthPrefix = year + '-' + String(monthIndex + 1).padStart(2, '0');

    document.getElementById('rep-sem-meta').textContent = 'Semester ' + semester.name;
    document.getElementById('rep-month-label').textContent = Utils.formatMonthYear(year, monthIndex);

    var stats = Utils.calculateAttendanceStats(semester, monthPrefix);
    document.getElementById('rep-percentage').textContent = stats.formattedPercentage;

    var badge = document.getElementById('rep-status-badge');
    badge.textContent = stats.status.label;
    badge.className = 'status-badge ' + stats.status.tone;

    var barFill = document.getElementById('rep-bar-fill');
    barFill.style.width = (stats.totalWorkingDays === 0 ? 0 : Math.min(100, stats.percentage)).toFixed(2) + '%';
    barFill.className = 'report-bar-fill ' + stats.status.tone;

    document.getElementById('rep-working').textContent = String(stats.totalWorkingDays);
    document.getElementById('rep-present').textContent = String(stats.presentDays);
    document.getElementById('rep-absent').textContent = String(stats.absentDays);
    document.getElementById('rep-holiday').textContent = String(stats.holidays);

    // Build month entries list (valid dates in this month >= startDate, excluding Sundays)
    var entries = Object.keys(semester.attendance)
      .filter(function (dateStr) {
        return (
          dateStr.slice(0, 7) === monthPrefix &&
          dateStr >= semester.startDate &&
          !Utils.isSunday(dateStr) &&
          Utils.VALID_STATUSES[semester.attendance[dateStr]]
        );
      })
      .sort()
      .reverse();

    document.getElementById('rep-entries-count').textContent =
      entries.length + (entries.length === 1 ? ' entry' : ' entries');

    var listEl = document.getElementById('rep-entries-list');
    if (entries.length === 0) {
      listEl.innerHTML = '<div class="empty-state">No attendance entries logged for this month yet.</div>';
      return;
    }

    listEl.innerHTML = entries
      .map(function (dateStr) {
        var status = semester.attendance[dateStr];
        var editable = Utils.canEditDate(semester, dateStr, todayStr).editable;
        return (
          '<div class="entry-row">' +
          '<span class="entry-date">' +
          Utils.escapeHtml(Utils.formatDisplayDate(dateStr)) +
          '</span>' +
          '<div class="entry-actions">' +
          '<span class="status-badge ' +
          statusTone(status) +
          '">' +
          formatStatusLabel(status) +
          '</span>' +
          (editable
            ? '<button type="button" class="link-btn" data-edit-date="' + dateStr + '">Edit</button>'
            : '') +
          '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function renderSemesters() {
    var container = document.getElementById('semesters-list');
    container.innerHTML = state.semesters
      .map(function (sem) {
        var isActive = sem.id === state.activeSemesterId;
        var stats = Utils.calculateAttendanceStats(sem);

        return (
          '<article class="card semester-card' +
          (isActive ? ' active-semester' : '') +
          '">' +
          '<div class="semester-card-head">' +
          '<div>' +
          '<h2 class="semester-card-title">' +
          Utils.escapeHtml(sem.name) +
          '</h2>' +
          '<p class="semester-card-date">Started ' +
          Utils.escapeHtml(Utils.formatDisplayDate(sem.startDate)) +
          '</p>' +
          '</div>' +
          '<span class="status-badge ' +
          (isActive ? 'teal' : stats.status.tone) +
          '">' +
          (isActive ? 'Active' : stats.status.label) +
          '</span>' +
          '</div>' +
          '<div class="semester-mini-stats">' +
          '<div class="mini-stat"><span class="mini-stat-label">Attendance</span><span class="mini-stat-val">' +
          stats.formattedPercentage +
          '</span></div>' +
          '<div class="mini-stat"><span class="mini-stat-label">Working</span><span class="mini-stat-val">' +
          stats.totalWorkingDays +
          '</span></div>' +
          '<div class="mini-stat"><span class="mini-stat-label">Present</span><span class="mini-stat-val">' +
          stats.presentDays +
          '</span></div>' +
          '<div class="mini-stat"><span class="mini-stat-label">Absent</span><span class="mini-stat-val">' +
          stats.absentDays +
          '</span></div>' +
          '</div>' +
          '<div class="semester-card-actions">' +
          (!isActive
            ? '<button type="button" class="btn btn-primary btn-sm" data-switch-sem="' +
              Utils.escapeHtml(sem.id) +
              '">Switch &amp; View</button>'
            : '<button type="button" class="btn btn-outline btn-sm" data-open-dash="' +
              Utils.escapeHtml(sem.id) +
              '">Open Dashboard</button>') +
          '<button type="button" class="btn btn-outline btn-sm" data-edit-sem="' +
          Utils.escapeHtml(sem.id) +
          '">Edit</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger-text" data-delete-sem="' +
          Utils.escapeHtml(sem.id) +
          '">Delete</button>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  function renderSettings() {
    var totalEntries = 0;
    for (var i = 0; i < state.semesters.length; i++) {
      totalEntries += Object.keys(state.semesters[i].attendance || {}).length;
    }
    document.getElementById('set-sem-count').textContent = String(state.semesters.length);
    document.getElementById('set-entry-count').textContent = String(totalEntries);
  }

  function renderApp() {
    if (!state.semesters || state.semesters.length === 0) {
      welcomeScreen.classList.remove('hidden');
      appShell.classList.add('hidden');
      if (!welcomeStartInput.value) {
        welcomeStartInput.value = Utils.getTodayString();
      }
      return;
    }

    welcomeScreen.classList.add('hidden');
    appShell.classList.remove('hidden');

    var semester = getActiveSemester();
    renderSemesterSelectors();
    renderDashboard(semester);
    renderCalendar(semester);
    renderReports(semester);
    renderSemesters();
    renderSettings();
  }

  // Attendance Mutations
  function setAttendance(dateStr, status) {
    var semester = getActiveSemester();
    if (!semester) return;

    var check = Utils.canEditDate(semester, dateStr, Utils.getTodayString());
    if (!check.editable) {
      showToast(check.reason);
      return;
    }

    if (status === null) {
      delete semester.attendance[dateStr];
      showToast('Cleared entry for ' + Utils.formatDisplayDate(dateStr));
    } else {
      semester.attendance[dateStr] = status;
      showToast('Marked ' + formatStatusLabel(status) + ' for ' + Utils.formatDisplayDate(dateStr));
    }

    persistAndRender();
  }

  function openDateModal(dateStr) {
    var semester = getActiveSemester();
    if (!semester) return;

    var check = Utils.canEditDate(semester, dateStr, Utils.getTodayString());
    if (!check.editable) {
      showToast(check.reason);
      return;
    }

    modalEditingDate = dateStr;
    refreshDateModal();
    openModal(dateModal);
  }

  function refreshDateModal() {
    var semester = getActiveSemester();
    if (!semester || !modalEditingDate) return;

    var current = semester.attendance[modalEditingDate] || null;
    dateModalTitle.textContent = Utils.formatDisplayDate(modalEditingDate);
    dateModalStatusText.textContent =
      'Semester ' + semester.name + ' • Current status: ' + formatStatusLabel(current);

    var modalBtns = dateModal.querySelectorAll('[data-modal-status]');
    for (var i = 0; i < modalBtns.length; i++) {
      var btn = modalBtns[i];
      btn.classList.toggle('selected', btn.getAttribute('data-modal-status') === current);
    }

    dateModalClearBtn.classList.toggle('hidden', !current);
  }

  // Semester CRUD
  function openSemesterModal(existingSemester) {
    semFormError.classList.add('hidden');
    if (existingSemester) {
      semModalTitle.textContent = 'Edit Semester';
      semFormId.value = existingSemester.id;
      semFormName.value = existingSemester.name;
      semFormStart.value = existingSemester.startDate;
    } else {
      semModalTitle.textContent = 'Create New Semester';
      semFormId.value = '';
      semFormName.value = '';
      semFormStart.value = Utils.getTodayString();
    }
    openModal(semesterModal);
    semFormName.focus();
  }

  function createSemester(name, startDate) {
    var newSem = {
      id: Utils.generateId(),
      name: name.trim(),
      startDate: startDate,
      attendance: {},
      createdAt: new Date().toISOString()
    };
    state.semesters.unshift(newSem);
    state.activeSemesterId = newSem.id;
    selectedDailyDate = Utils.getTodayString();
    persistAndRender();
    return newSem;
  }

  function updateSemester(id, name, startDate) {
    for (var i = 0; i < state.semesters.length; i++) {
      if (state.semesters[i].id === id) {
        state.semesters[i].name = name.trim();
        state.semesters[i].startDate = startDate;
        break;
      }
    }
    persistAndRender();
  }

  function deleteSemester(id) {
    state.semesters = state.semesters.filter(function (s) {
      return s.id !== id;
    });
    if (state.activeSemesterId === id) {
      state.activeSemesterId = state.semesters.length > 0 ? state.semesters[0].id : null;
    }
    persistAndRender();
  }

  function shiftMonth(cursor, delta) {
    var d = new Date(cursor.year, cursor.monthIndex + delta, 1);
    cursor.year = d.getFullYear();
    cursor.monthIndex = d.getMonth();
  }

  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var result = Storage.parseImportPayload(String(reader.result || ''));
      if (!result.ok) {
        showToast(result.error);
        return;
      }

      var importedState = result.state;
      var applyImport = function () {
        state = importedState;
        selectedDailyDate = Utils.getTodayString();
        persistAndRender();
        switchView('dashboard');
        showToast('Imported ' + state.semesters.length + ' semester(s) successfully.');
      };

      if (state.semesters.length > 0) {
        showConfirm(
          'Restore Backup',
          'Importing this file will replace your current ' +
            state.semesters.length +
            ' semester(s) with ' +
            importedState.semesters.length +
            ' semester(s) from the backup. Continue?',
          'Replace & Import',
          applyImport
        );
      } else {
        applyImport();
      }
    };
    reader.onerror = function () {
      showToast('Unable to read the selected file.');
    };
    reader.readAsText(file);
  }

  // Event Bindings
  welcomeForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = welcomeNameInput.value.trim();
    var startDate = welcomeStartInput.value;

    if (!name) {
      welcomeError.textContent = 'Please enter a semester name (e.g. 3-2).';
      welcomeError.classList.remove('hidden');
      return;
    }
    if (!Utils.isValidDateString(startDate)) {
      welcomeError.textContent = 'Please select a valid starting date.';
      welcomeError.classList.remove('hidden');
      return;
    }

    welcomeError.classList.add('hidden');
    createSemester(name, startDate);
    switchView('dashboard');
    showToast('Semester "' + name + '" created!');
  });

  welcomeImportInput.addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    handleImportFile(file);
  });

  // Navigation
  document.addEventListener('click', function (e) {
    var navBtn = e.target.closest('[data-view]');
    if (navBtn) {
      switchView(navBtn.getAttribute('data-view'));
      return;
    }

    var closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      var targetId = closeBtn.getAttribute('data-close-modal');
      closeModal(document.getElementById(targetId));
      return;
    }
  });

  // Close modal when clicking backdrop
  [dateModal, semesterModal, confirmModal].forEach(function (modalEl) {
    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) {
        closeModal(modalEl);
      }
    });
  });

  // Semester Switchers
  function onSemesterSelectChange(e) {
    state.activeSemesterId = e.target.value;
    selectedDailyDate = Utils.getTodayString();
    persistAndRender();
    var active = getActiveSemester();
    if (active) {
      showToast('Switched to semester ' + active.name);
    }
  }
  desktopSemSelect.addEventListener('change', onSemesterSelectChange);
  mobileSemSelect.addEventListener('change', onSemesterSelectChange);

  // Dashboard Daily Controls
  dailyDateInput.addEventListener('change', function () {
    if (Utils.isValidDateString(dailyDateInput.value)) {
      selectedDailyDate = dailyDateInput.value;
      renderDashboard(getActiveSemester());
    }
  });

  dailyTodayBtn.addEventListener('click', function () {
    selectedDailyDate = Utils.getTodayString();
    renderDashboard(getActiveSemester());
  });

  document.querySelector('.daily-card .attendance-actions').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-status]');
    if (!btn || btn.disabled) return;
    setAttendance(selectedDailyDate, btn.getAttribute('data-status'));
  });

  btnClearDaily.addEventListener('click', function () {
    setAttendance(selectedDailyDate, null);
  });

  document.getElementById('dash-new-sem-btn').addEventListener('click', function () {
    openSemesterModal(null);
  });

  // Calendar Controls
  document.getElementById('cal-prev-btn').addEventListener('click', function () {
    shiftMonth(calendarCursor, -1);
    renderCalendar(getActiveSemester());
  });

  document.getElementById('cal-next-btn').addEventListener('click', function () {
    shiftMonth(calendarCursor, 1);
    renderCalendar(getActiveSemester());
  });

  document.getElementById('cal-today-btn').addEventListener('click', function () {
    var now = new Date();
    calendarCursor.year = now.getFullYear();
    calendarCursor.monthIndex = now.getMonth();
    renderCalendar(getActiveSemester());
  });

  document.getElementById('calendar-grid').addEventListener('click', function (e) {
    var dayBtn = e.target.closest('.cal-day[data-date]');
    if (!dayBtn) return;
    openDateModal(dayBtn.getAttribute('data-date'));
  });

  // Date Modal Actions
  dateModal.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-modal-status]');
    if (!btn || !modalEditingDate) return;
    setAttendance(modalEditingDate, btn.getAttribute('data-modal-status'));
    refreshDateModal();
  });

  dateModalClearBtn.addEventListener('click', function () {
    if (!modalEditingDate) return;
    setAttendance(modalEditingDate, null);
    refreshDateModal();
  });

  // Reports Controls
  document.getElementById('rep-prev-btn').addEventListener('click', function () {
    shiftMonth(reportCursor, -1);
    renderReports(getActiveSemester());
  });

  document.getElementById('rep-next-btn').addEventListener('click', function () {
    shiftMonth(reportCursor, 1);
    renderReports(getActiveSemester());
  });

  document.getElementById('rep-entries-list').addEventListener('click', function (e) {
    var editBtn = e.target.closest('[data-edit-date]');
    if (!editBtn) return;
    openDateModal(editBtn.getAttribute('data-edit-date'));
  });

  // Semesters Page Controls
  document.getElementById('sem-add-btn').addEventListener('click', function () {
    openSemesterModal(null);
  });

  document.getElementById('semesters-list').addEventListener('click', function (e) {
    var switchBtn = e.target.closest('[data-switch-sem]');
    if (switchBtn) {
      state.activeSemesterId = switchBtn.getAttribute('data-switch-sem');
      selectedDailyDate = Utils.getTodayString();
      persistAndRender();
      switchView('dashboard');
      var switched = getActiveSemester();
      if (switched) showToast('Switched to semester ' + switched.name);
      return;
    }

    var openDashBtn = e.target.closest('[data-open-dash]');
    if (openDashBtn) {
      switchView('dashboard');
      return;
    }

    var editBtn = e.target.closest('[data-edit-sem]');
    if (editBtn) {
      var editId = editBtn.getAttribute('data-edit-sem');
      var targetSem = state.semesters.find(function (s) {
        return s.id === editId;
      });
      if (targetSem) openSemesterModal(targetSem);
      return;
    }

    var delBtn = e.target.closest('[data-delete-sem]');
    if (delBtn) {
      var delId = delBtn.getAttribute('data-delete-sem');
      var delSem = state.semesters.find(function (s) {
        return s.id === delId;
      });
      if (!delSem) return;

      showConfirm(
        'Delete Semester',
        'Are you sure you want to delete semester "' +
          delSem.name +
          '" and all of its attendance records? This cannot be undone.',
        'Delete Semester',
        function () {
          deleteSemester(delId);
          showToast('Semester "' + delSem.name + '" deleted.');
        }
      );
    }
  });

  semesterForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var id = semFormId.value.trim();
    var name = semFormName.value.trim();
    var startDate = semFormStart.value;

    if (!name) {
      semFormError.textContent = 'Please enter a semester name.';
      semFormError.classList.remove('hidden');
      return;
    }
    if (!Utils.isValidDateString(startDate)) {
      semFormError.textContent = 'Please select a valid starting date.';
      semFormError.classList.remove('hidden');
      return;
    }

    semFormError.classList.add('hidden');
    if (id) {
      updateSemester(id, name, startDate);
      showToast('Semester "' + name + '" updated.');
    } else {
      createSemester(name, startDate);
      switchView('dashboard');
      showToast('Semester "' + name + '" created.');
    }
    closeModal(semesterModal);
  });

  // Confirmation Modal OK
  confirmModalOkBtn.addEventListener('click', function () {
    var action = pendingConfirmAction;
    pendingConfirmAction = null;
    closeModal(confirmModal);
    if (typeof action === 'function') {
      action();
    }
  });

  // Settings Export / Import / Reset
  document.getElementById('export-data-btn').addEventListener('click', function () {
    var jsonText = Storage.createExportPayload(state);
    var blob = new Blob([jsonText], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'myattend-backup-' + Utils.getTodayString() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Backup JSON downloaded.');
  });

  document.getElementById('import-data-input').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    handleImportFile(file);
  });

  document.getElementById('reset-all-btn').addEventListener('click', function () {
    showConfirm(
      'Delete All Data',
      'This will permanently erase all semesters and attendance entries stored in this browser. Continue?',
      'Delete Everything',
      function () {
        state = Storage.createEmptyState();
        persistAndRender();
        showToast('All data cleared.');
      }
    );
  });

  // Initial Render
  renderApp();
})();
