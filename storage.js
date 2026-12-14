/**
 * MyAttend — Local Storage & JSON Backup Layer
 * Handles reading, writing, validating, exporting, and importing semester records.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var utils = require('./utils.js');
    module.exports = factory(utils);
  } else {
    root.MyAttendStorage = factory(root.MyAttendUtils);
  }
}(typeof self !== 'undefined' ? self : this, function (Utils) {
  'use strict';

  var STORAGE_KEY = 'myattend_data_v1';
  var SCHEMA_VERSION = 1;

  function createEmptyState() {
    return {
      version: SCHEMA_VERSION,
      activeSemesterId: null,
      semesters: []
    };
  }

  /**
   * Normalizes and validates a single semester object.
   * Returns null if fundamentally invalid.
   * @param {Object} raw
   * @returns {Object|null}
   */
  function normalizeSemester(raw) {
    if (!raw || typeof raw !== 'object') return null;

    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    var startDate = typeof raw.startDate === 'string' ? raw.startDate.trim() : '';

    if (!name || !Utils.isValidDateString(startDate)) {
      return null;
    }

    var id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : Utils.generateId();
    var cleanAttendance = {};

    if (raw.attendance && typeof raw.attendance === 'object' && !Array.isArray(raw.attendance)) {
      var keys = Object.keys(raw.attendance);
      for (var i = 0; i < keys.length; i++) {
        var dateStr = keys[i];
        var val = raw.attendance[dateStr];
        if (Utils.isValidDateString(dateStr) && Utils.VALID_STATUSES[val]) {
          cleanAttendance[dateStr] = val;
        }
      }
    }

    return {
      id: id,
      name: name,
      startDate: startDate,
      attendance: cleanAttendance,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString()
    };
  }

  /**
   * Validates and normalizes an entire application state object.
   * @param {Object} rawState
   * @returns {{ ok: boolean, state?: Object, error?: string }}
   */
  function validateAndNormalizeState(rawState) {
    if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) {
      return { ok: false, error: 'Backup file must contain a JSON object.' };
    }

    if (!Array.isArray(rawState.semesters)) {
      return { ok: false, error: 'Backup file is missing a valid "semesters" list.' };
    }

    var semesters = [];
    var seenIds = {};

    for (var i = 0; i < rawState.semesters.length; i++) {
      var normalized = normalizeSemester(rawState.semesters[i]);
      if (!normalized) {
        return {
          ok: false,
          error: 'Semester at index ' + i + ' has an invalid name or start date.'
        };
      }
      if (seenIds[normalized.id]) {
        normalized.id = Utils.generateId();
      }
      seenIds[normalized.id] = true;
      semesters.push(normalized);
    }

    var activeId =
      typeof rawState.activeSemesterId === 'string' && seenIds[rawState.activeSemesterId]
        ? rawState.activeSemesterId
        : semesters.length > 0
          ? semesters[0].id
          : null;

    return {
      ok: true,
      state: {
        version: SCHEMA_VERSION,
        activeSemesterId: activeId,
        semesters: semesters
      }
    };
  }

  function getDefaultStorage() {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Loads saved state from Local Storage.
   * @param {Storage} [storageOverride]
   * @returns {Object}
   */
  function loadState(storageOverride) {
    var storage = storageOverride || getDefaultStorage();
    if (!storage) return createEmptyState();

    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      var parsed = JSON.parse(raw);
      var result = validateAndNormalizeState(parsed);
      return result.ok ? result.state : createEmptyState();
    } catch (err) {
      return createEmptyState();
    }
  }

  /**
   * Persists state to Local Storage.
   * @param {Object} state
   * @param {Storage} [storageOverride]
   * @returns {boolean}
   */
  function saveState(state, storageOverride) {
    var storage = storageOverride || getDefaultStorage();
    if (!storage) return false;

    try {
      var payload = {
        version: SCHEMA_VERSION,
        activeSemesterId: state.activeSemesterId || null,
        semesters: Array.isArray(state.semesters) ? state.semesters : []
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * Builds a formatted JSON string for backup export.
   * @param {Object} state
   * @returns {string}
   */
  function createExportPayload(state) {
    var exportObj = {
      app: 'MyAttend',
      version: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      activeSemesterId: state.activeSemesterId || null,
      semesters: Array.isArray(state.semesters) ? state.semesters : []
    };
    return JSON.stringify(exportObj, null, 2);
  }

  /**
   * Parses and validates an imported JSON string.
   * @param {string} jsonText
   * @returns {{ ok: boolean, state?: Object, error?: string }}
   */
  function parseImportPayload(jsonText) {
    if (typeof jsonText !== 'string' || !jsonText.trim()) {
      return { ok: false, error: 'Selected file is empty.' };
    }

    var parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      return { ok: false, error: 'Invalid JSON syntax. Please select a valid MyAttend backup.' };
    }

    return validateAndNormalizeState(parsed);
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    createEmptyState: createEmptyState,
    normalizeSemester: normalizeSemester,
    validateAndNormalizeState: validateAndNormalizeState,
    loadState: loadState,
    saveState: saveState,
    createExportPayload: createExportPayload,
    parseImportPayload: parseImportPayload
  };
}));
