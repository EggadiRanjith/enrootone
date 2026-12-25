/**
 * EnrootOne Google Sheet API + Status Updater + Auto-Archiver + Telugu Workbook Setup
 * Deploy inside your Google Sheet: Extensions -> Apps Script -> Deploy -> New deployment -> Web app (Anyone).
 *
 * Endpoints:
 *   GET  ?action=sheet&sinceRow=1&statusCol=status -> Bottom-up scan returning READY rows & exact row numbers
 *   GET  ?action=archive                           -> Moves finished rows (>72h / beyond newest 40) to "Archive"
 *   POST { action: "markStatus", ... }             -> Writes status, decision_reason, posted_at, live_links, companionStatus
 *   POST { action: "syncMetrics", items: [...] }   -> Syncs 72h views/engagement/verdict across Sheet1 & Archive
 *   POST { action: "updatePlaybook", rows: [...] } -> Updates Growth_Playbook tab cleanly
 *
 * Menu inside Sheet (after reload): EnrootOne ->
 *   - Setup & Clean Telugu Workbook (setupTeluguWorkbook)
 *   - Archive Completed Rows (archiveOldRows)
 *   - Normalize Queue Columns (normalizeQueuedRows)
 */

var MAX_SCAN_ROWS = 80;
var ARCHIVE_KEEP_LATEST = 40;
var INDIA_SHEET_ID = '1kTh0uLttLMSUSygEcQYDr03LHlBD4YShkjtZDW3WgMs';
var TELUGU_SHEET_ID = '1O_6JzR7f-BkMT80NniZpk7HKFcncES1OgvK_hKVqEBY';

function detectChannelId(ss) {
  var book = ss || SpreadsheetApp.getActiveSpreadsheet();
  var id = '';
  var name = '';
  try { id = String(book.getId() || '').trim(); } catch (e) {}
  try { name = String(book.getName() || '').toLowerCase(); } catch (e) {}
  if (id === INDIA_SHEET_ID || (name.indexOf('india') >= 0 && name.indexOf('telugu') < 0)) {
    return 'india';
  }
  return 'telugu';
}

var CURATOR_HEADERS_32 = [
  'headline',
  'full_article',
  'post_description',
  'hashtags',
  'image_url',
  'video_url',
  'source_name',
  'article_url',
  'status',
  'video_status',
  'first_comment',
  'kicker_title',
  'highlight_words',
  'seo_title',
  'meta_description',
  'slug',
  'web_highlights',
  'location',
  'beat',
  'keywords',
  'virality_angle',
  'format_target',
  'priority',
  'ab_variant',
  'created_at',
  'web_status',
  'decision_reason',
  'posted_at',
  'live_links',
  'total_views',
  'perf_summary',
  'perf_verdict'
];
var TELUGU_HEADERS_28 = CURATOR_HEADERS_32;

function normalizeHeader(h) {
  return String(h || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function formatIstNow() {
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm');
}

function parseIstCellTimestampMs(val) {
  if (!val) return NaN;
  if (val instanceof Date && !isNaN(val.getTime())) return val.getTime();
  var s = String(val).trim();
  if (!s) return NaN;
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    return Date.parse(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + (m[6] || '00') + '+05:30');
  }
  return Date.parse(s);
}

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('EnrootOne')
      .addItem('Setup & Clean Workbook (A-AF)', 'setupEnrootOneWorkbook')
      .addItem('Normalize Queue Rows', 'normalizeQueuedRows')
      .addItem('Archive Completed Rows', 'archiveOldRows')
      .addToUi();
  } catch (err) {}
}

function getHeaderIndexMap(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var headers = rawHeaders.map(normalizeHeader);
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    if (headers[i]) map[headers[i]] = i;
  }
  return { rawHeaders: rawHeaders, headers: headers, map: map };
}

function ensureSheetHeaders(sheet, expectedHeaders) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1 || sheet.getLastRow() < 1) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    return getHeaderIndexMap(sheet);
  }
  var info = getHeaderIndexMap(sheet);
  var appended = [];
  for (var i = 0; i < expectedHeaders.length; i++) {
    var key = normalizeHeader(expectedHeaders[i]);
    if (info.map[key] === undefined) {
      appended.push(expectedHeaders[i]);
    }
  }
  if (appended.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, appended.length).setValues([appended]);
  }
  return getHeaderIndexMap(sheet);
}

function withScriptLock(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw new Error('Sheet is busy with another update; retry shortly.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function removeBlankGapRows(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 3 || lastCol < 1) return 0;
  var vals = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var removed = 0;
  for (var i = vals.length - 1; i >= 0; i--) {
    var rowNum = i + 2;
    if (rowNum >= lastRow) continue;
    var isBlank = vals[i].every(function (cell) { return String(cell || '').trim() === ''; });
    if (isBlank) {
      sheet.deleteRow(rowNum);
      removed += 1;
    }
  }
  return removed;
}

function normalizeQueuedRowsUnlocked() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var gapsRemoved = removeBlankGapRows(sheet);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return { normalized: 0, gapsRemoved: gapsRemoved };

  var info = getHeaderIndexMap(sheet);
  var statusIdx = info.map.status;
  var videoStatusIdx = info.map.video_status;
  var videoUrlIdx = info.map.video_url;
  var formatIdx = info.map.format_target;
  var priorityIdx = info.map.priority;
  var createdIdx = info.map.created_at;
  var reasonIdx = info.map.decision_reason;

  var startRow = Math.max(2, lastRow - MAX_SCAN_ROWS + 1);
  var values = sheet.getRange(startRow, 1, lastRow - startRow + 1, lastCol).getValues();
  var nowMs = Date.now();
  var nowIst = formatIstNow();
  var updated = 0;

  for (var i = 0; i < values.length; i++) {
    var rowNum = startRow + i;
    var r = values[i];
    var st = statusIdx !== undefined ? String(r[statusIdx] || '').trim().toUpperCase() : '';
    var vst = videoStatusIdx !== undefined ? String(r[videoStatusIdx] || '').trim().toUpperCase() : '';
    var vurl = videoUrlIdx !== undefined ? String(r[videoUrlIdx] || '').trim() : '';
    var fmt = formatIdx !== undefined ? String(r[formatIdx] || '').trim().toUpperCase() : '';
    var prio = priorityIdx !== undefined ? String(r[priorityIdx] || '').trim().toUpperCase() : '';
    var hasVideo = Boolean(vurl) && !/^(?:none|no|na|n\/a|null|-+)$/i.test(vurl);
    var createdMs = createdIdx !== undefined ? parseIstCellTimestampMs(r[createdIdx]) : NaN;

    if (createdIdx !== undefined && !String(r[createdIdx] || '').trim() && String(r[0] || '').trim()) {
      sheet.getRange(rowNum, createdIdx + 1).setValue(nowIst);
      createdMs = nowMs;
      updated += 1;
    }

    // Priority shelf-life auto-expiry (never auto-expire HOLD or FAILED rows)
    if (!isNaN(createdMs) && (st === 'READY' || vst === 'READY')) {
      var ttlHours = 48;
      if (prio.indexOf('4') === 0 || prio.indexOf('FILLER') !== -1) ttlHours = 12;
      else if (prio.indexOf('3') === 0 || prio.indexOf('NORMAL') !== -1) ttlHours = 24;
      if (((nowMs - createdMs) / 3600000) > ttlHours) {
        if (st === 'READY' && statusIdx !== undefined) {
          sheet.getRange(rowNum, statusIdx + 1).setValue('SKIPPED');
          st = 'SKIPPED';
          updated += 1;
        }
        if (vst === 'READY' && videoStatusIdx !== undefined) {
          sheet.getRange(rowNum, videoStatusIdx + 1).setValue('SKIPPED');
          vst = 'SKIPPED';
          updated += 1;
        }
        if (reasonIdx !== undefined && !String(r[reasonIdx] || '').trim()) {
          sheet.getRange(rowNum, reasonIdx + 1).setValue('Auto-expired: stale wave item (>' + ttlHours + 'h)');
        }
      }
    }

    if (videoStatusIdx !== undefined && !hasVideo) {
      var imgDone = (st === 'POSTED' || st === 'SKIPPED' || st === 'N/A');
      if (fmt === 'CAROUSEL_ONLY' || (imgDone && (vst === 'READY' || !vst))) {
        sheet.getRange(rowNum, videoStatusIdx + 1).setValue('N/A');
        updated += 1;
      }
    }
  }
  return { normalized: updated, gapsRemoved: gapsRemoved };
}

function normalizeQueuedRows() {
  return withScriptLock(normalizeQueuedRowsUnlocked);
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'sheet';
  if (action === 'archive') {
    return jsonResponse(archiveOldRows());
  }
  var sinceRow = Math.max(1, Number((e && e.parameter && e.parameter.sinceRow) || 1) || 1);
  var statusColName = normalizeHeader((e && e.parameter && e.parameter.statusCol) || 'status') || 'status';
  return readReadyRowsBottomUp(sinceRow, statusColName);
}

function readReadyRowsBottomUp(sinceRow, statusColName) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      return jsonResponse({ rows: [], lastRow: lastRow });
    }

    var info = getHeaderIndexMap(sheet);
    var headers = info.headers;
    var statusIdx = info.map[statusColName || 'status'];
    var startRow = Math.max(2, lastRow - MAX_SCAN_ROWS + 1);
    if (startRow > lastRow) {
      return jsonResponse({ rows: [], lastRow: lastRow });
    }

    var numRows = lastRow - startRow + 1;
    var values = sheet.getRange(startRow, 1, numRows, lastCol).getValues();
    var readyRows = [];

    for (var i = values.length - 1; i >= 0; i--) {
      var st = (statusIdx !== undefined) ? String(values[i][statusIdx] || '').trim().toUpperCase() : 'READY';
      if (st && st !== 'READY') continue;
      var obj = { _rowNumber: startRow + i };
      var hasVal = false;
      for (var c = 0; c < headers.length; c++) {
        if (!headers[c]) continue;
        var rawCell = values[i][c];
        var val = (rawCell instanceof Date && !isNaN(rawCell.getTime()))
          ? Utilities.formatDate(rawCell, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm')
          : String(rawCell || '').trim();
        if (val) hasVal = true;
        obj[headers[c]] = val;
      }
      if (hasVal) readyRows.unshift(obj);
    }

    return jsonResponse({ rows: readyRows, lastRow: lastRow });
  } catch (err) {
    return jsonResponse({ rows: [], error: String(err) });
  }
}

function findMatchingRowIndex(sheet, info, body) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return -1;

  var urlCol = info.map.article_url;
  var headCol = info.map.headline;
  var directRow = Number(body.rowNumber) || 0;
  if (directRow >= 2 && directRow <= lastRow) {
    var rVals = sheet.getRange(directRow, 1, 1, lastCol).getValues()[0];
    var rUrl = urlCol !== undefined ? String(rVals[urlCol] || '').trim() : '';
    var rHead = headCol !== undefined ? String(rVals[headCol] || '').trim() : '';
    if ((body.articleUrl && rUrl === body.articleUrl) || (body.headline && rHead === body.headline)) {
      return directRow;
    }
  }

  var scanStart = Math.max(2, lastRow - MAX_SCAN_ROWS + 1);
  var values = sheet.getRange(scanStart, 1, lastRow - scanStart + 1, lastCol).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    var rowUrl = urlCol !== undefined ? String(values[i][urlCol] || '').trim() : '';
    var rowHead = headCol !== undefined ? String(values[i][headCol] || '').trim() : '';
    if ((body.articleUrl && rowUrl === body.articleUrl) || (body.headline && rowHead === body.headline)) {
      return scanStart + i;
    }
  }
  return -1;
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'markStatus') return withScriptLock(function () { return handleMarkStatus(body); });
    if (body.action === 'syncMetrics') return withScriptLock(function () { return handleSyncMetrics(body); });
    if (body.action === 'updatePlaybook') return withScriptLock(function () { return handleUpdatePlaybook(body); });
    return jsonResponse({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function handleMarkStatus(body) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var info = getHeaderIndexMap(sheet);
  var targetColName = normalizeHeader(body.statusColumn || 'status') || 'status';
  var statusCol = info.map[targetColName];
  if (statusCol === undefined) return jsonResponse({ ok: false, error: 'Missing column: ' + targetColName });

  var targetRow = findMatchingRowIndex(sheet, info, body);
  if (targetRow < 2) return jsonResponse({ ok: false, error: 'Row not found' });

  var nextStatus = String(body.status || 'POSTED').toUpperCase();
  var noteStamp = nextStatus + ' at ' + formatIstNow() + ' IST';
  var statusCell = sheet.getRange(targetRow, statusCol + 1);
  statusCell.setValue(nextStatus);
  statusCell.setNote(noteStamp);

  if (body.companionColumn && body.companionStatus) {
    var compCol = info.map[normalizeHeader(body.companionColumn)];
    if (compCol !== undefined) {
      sheet.getRange(targetRow, compCol + 1).setValue(String(body.companionStatus).toUpperCase());
    }
  }
  if (body.decisionReason !== undefined && info.map.decision_reason !== undefined) {
    sheet.getRange(targetRow, info.map.decision_reason + 1).setValue(String(body.decisionReason || '').slice(0, 240));
  }
  if (body.postedAt !== undefined && info.map.posted_at !== undefined) {
    sheet.getRange(targetRow, info.map.posted_at + 1).setValue(String(body.postedAt || ''));
  }
  if (body.liveLinks !== undefined && info.map.live_links !== undefined) {
    sheet.getRange(targetRow, info.map.live_links + 1).setValue(String(body.liveLinks || '').slice(0, 480));
  }
  return jsonResponse({ ok: true, row: targetRow, status: nextStatus });
}

function handleSyncMetrics(body) {
  var items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return jsonResponse({ ok: true, updated: 0 });
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tabs = [ss.getSheets()[0], ss.getSheetByName('Archive')].filter(Boolean);
  var updated = 0;

  for (var t = 0; t < tabs.length; t++) {
    var sh = tabs[t];
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 1) continue;
    var info = getHeaderIndexMap(sh);
    var urlCol = info.map.article_url;
    var headCol = info.map.headline;
    var viewsCol = info.map.total_views;
    var sumCol = info.map.perf_summary;
    var verdictCol = info.map.perf_verdict;
    if (viewsCol === undefined && sumCol === undefined && verdictCol === undefined) continue;

    var scanStart = Math.max(2, lastRow - 120 + 1);
    var vals = sh.getRange(scanStart, 1, lastRow - scanStart + 1, lastCol).getValues();
    for (var i = 0; i < vals.length; i++) {
      var rUrl = urlCol !== undefined ? String(vals[i][urlCol] || '').trim() : '';
      var rHead = headCol !== undefined ? String(vals[i][headCol] || '').trim() : '';
      for (var j = 0; j < items.length; j++) {
        var it = items[j];
        if ((it.articleUrl && rUrl === it.articleUrl) || (it.headline && rHead === it.headline)) {
          var rNum = scanStart + i;
          if (viewsCol !== undefined && it.totalViews !== undefined && it.totalViews !== '') {
            sh.getRange(rNum, viewsCol + 1).setValue(Number(it.totalViews));
          }
          if (sumCol !== undefined && it.perfSummary) {
            sh.getRange(rNum, sumCol + 1).setValue(String(it.perfSummary));
          }
          if (verdictCol !== undefined && it.perfVerdict) {
            sh.getRange(rNum, verdictCol + 1).setValue(String(it.perfVerdict));
          }
          updated += 1;
          break;
        }
      }
    }
  }
  return jsonResponse({ ok: true, updated: updated });
}

function handleUpdatePlaybook(body) {
  var rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length) return jsonResponse({ ok: false, error: 'Empty playbook rows' });
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tab = ss.getSheetByName('Growth_Playbook') || ss.insertSheet('Growth_Playbook');
  var maxCols = 6;
  var padded = rows.map(function (r) {
    var row = Array.isArray(r) ? r.slice(0, maxCols) : [String(r)];
    while (row.length < maxCols) row.push('');
    return row;
  });
  tab.clearContents();
  tab.getRange(1, 1, padded.length, maxCols).setValues(padded);
  tab.setFrozenRows(1);
  tab.getRange(1, 1, 1, maxCols).setBackground('#111827').setFontColor('#FFFFFF').setFontWeight('bold');
  return jsonResponse({ ok: true, rowsWritten: padded.length });
}

function archiveOldRows(preserveLatestCount) {
  return withScriptLock(function () {
    var keepCount = (preserveLatestCount === undefined || preserveLatestCount === null)
      ? ARCHIVE_KEEP_LATEST
      : Math.max(0, Number(preserveLatestCount) || 0);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var main = ss.getSheets()[0];
    var normRes = normalizeQueuedRowsUnlocked();

    var lastRow = main.getLastRow();
    var lastCol = main.getLastColumn();
    if (lastRow <= keepCount + 1 || lastCol < 1) return { moved: 0, gapsRemoved: normRes.gapsRemoved || 0 };

    var mainInfo = getHeaderIndexMap(main);
    var statusIdx = mainInfo.map.status;
    var videoIdx = mainInfo.map.video_status;
    if (statusIdx === undefined) return { moved: 0, gapsRemoved: normRes.gapsRemoved || 0 };

    var archive = ss.getSheetByName('Archive') || ss.insertSheet('Archive');
    var archInfo = ensureSheetHeaders(archive, mainInfo.rawHeaders);
    var archWidth = Math.max(archive.getLastColumn(), archInfo.headers.length);

    var checkLimit = lastRow - keepCount;
    var values = main.getRange(2, 1, checkLimit - 1, lastCol).getValues();
    var toAppend = [];
    var moved = 0;

    for (var i = values.length - 1; i >= 0; i--) {
      var st = String(values[i][statusIdx] || '').trim().toUpperCase();
      var vst = (videoIdx !== undefined) ? String(values[i][videoIdx] || '').trim().toUpperCase() : 'N/A';
      var imgDone = (st === 'POSTED' || st === 'SKIPPED' || st === 'N/A');
      var vidDone = (vst === 'POSTED' || vst === 'SKIPPED' || vst === 'N/A');
      // FAILED, HOLD, and pending READY social rows stay visible on Sheet1;
      // web_status stays non-blocking until the static website builder goes live.
      if (imgDone && vidDone) {
        var mappedRow = [];
        for (var c = 0; c < archWidth; c++) mappedRow.push('');
        for (var mc = 0; mc < mainInfo.headers.length; mc++) {
          var key = mainInfo.headers[mc];
          if (key && archInfo.map[key] !== undefined && archInfo.map[key] < archWidth) {
            mappedRow[archInfo.map[key]] = values[i][mc];
          }
        }
        toAppend.unshift(mappedRow);
        main.deleteRow(i + 2);
        moved += 1;
      }
    }
    if (toAppend.length > 0) {
      archive.getRange(archive.getLastRow() + 1, 1, toAppend.length, archWidth).setValues(toAppend);
    }
    return { moved: moved, gapsRemoved: normRes.gapsRemoved || 0 };
  });
}

function applyWorkbookSheetFormatting(sheet, channelId) {
  var isIndia = (channelId === 'india');
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(1);
  sheet.getRange(1, 1, 1, TELUGU_HEADERS_28.length)
    .setBackground('#111827')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setWrap(true);

  var maxRows = Math.max(1, sheet.getMaxRows() - 1);
  var beatsList = isIndia
    ? ['Policy & Parliament', 'Jobs & Exams', 'Economy & Markets', 'Infra & Transport', 'Tech & Space', 'Schemes & Welfare', 'Weather & Alert', 'Crime & Courts', 'Health & Science', 'Culture & Devotional', 'Sports', 'Cinema', 'Geopolitics']
    : ['Jobs & Exams', 'Schemes & Welfare', 'Metro & Transport', 'Farmers & Agri', 'Finance & Gold', 'Devotional & Tirumala', 'Weather & Alert', 'Crime & Safety', 'Health & Civic', 'Tech & Industry', 'Sports', 'Cinema', 'Politics'];

  var validations = {
    9: ['READY', 'HOLD', 'POSTED', 'SKIPPED', 'N/A', 'FAILED'],
    10: ['READY', 'HOLD', 'POSTED', 'SKIPPED', 'N/A', 'FAILED'],
    12: ['BREAKING', 'BIG STORY', 'ALERT', 'POLICY', 'TRENDING', 'EXCLUSIVE', 'SPOTLIGHT', 'NO_TITLE'],
    19: beatsList,
    21: ['SAVABLE_GUIDE', 'URGENT_ALERT', 'EMOTIONAL_HUMAN', 'LOCAL_PRIDE', 'DEBATE_POLL', 'STRICT_FACTUAL'],
    22: ['AUTO', 'ALL', 'CAROUSEL_ONLY', 'REEL_ONLY', 'BOTH', 'SOCIAL_ONLY', 'WEB_ONLY', 'HOLD', 'SKIP'],
    23: ['1-URGENT', '2-HIGH', '3-NORMAL', '4-FILLER'],
    26: ['READY', 'PUBLISHED', 'HOLD', 'SKIPPED', 'N/A', 'FAILED'],
    32: ['🔥 WINNER', '✅ SOLID', '⚠️ LOW_REACH', '⏳ MEASURING', '❌ UNAVAILABLE']
  };
  Object.keys(validations).forEach(function (colStr) {
    var colNum = Number(colStr);
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(validations[colStr], true)
      .setAllowInvalid(true)
      .build();
    sheet.getRange(2, colNum, maxRows, 1).setDataValidation(rule);
  });

  var rules = [];
  var stRange = [sheet.getRange(2, 9, maxRows, 2), sheet.getRange(2, 26, maxRows, 1)];
  var addEq = function (rangeList, txt, bg, fg) {
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo(txt)
        .setBackground(bg)
        .setFontColor(fg)
        .setRanges(rangeList)
        .build()
    );
  };
  addEq(stRange, 'READY', '#DBEAFE', '#1E3A8A');
  addEq(stRange, 'POSTED', '#DCFCE7', '#14532D');
  addEq(stRange, 'PUBLISHED', '#DCFCE7', '#14532D');
  addEq(stRange, 'HOLD', '#FEF9C3', '#713F12');
  addEq(stRange, 'SKIPPED', '#F3F4F6', '#4B5563');
  addEq(stRange, 'FAILED', '#FEE2E2', '#991B1B');
  var verdictRange = [sheet.getRange(2, 32, maxRows, 1)];
  addEq(verdictRange, '🔥 WINNER', '#FEF08A', '#854D0E');
  addEq(verdictRange, '⚠️ LOW_REACH', '#FED7AA', '#9A3412');
  addEq(verdictRange, '❌ UNAVAILABLE', '#F3F4F6', '#4B5563');
  sheet.setConditionalFormatRules(rules);
}

function buildCanonicalMap(headers) {
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = normalizeHeader(headers[i]);
    if (key) map[key] = i;
  }
  return map;
}

function alignSheetToCanonicalHeaders(sheet, expectedHeaders) {
  var width = expectedHeaders.length;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    sheet.getRange(1, 1, 1, width).setValues([expectedHeaders]);
    return;
  }
  var info = getHeaderIndexMap(sheet);
  var targetMap = buildCanonicalMap(expectedHeaders);
  var alignedRows = [];
  if (lastRow >= 2) {
    var vals = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (var r = 0; r < vals.length; r++) {
      var outRow = [];
      for (var c = 0; c < width; c++) outRow.push('');
      for (var mc = 0; mc < info.headers.length; mc++) {
        var key = info.headers[mc];
        if (key && targetMap[key] !== undefined) {
          outRow[targetMap[key]] = vals[r][mc];
        }
      }
      if (outRow.some(function (cell) { return String(cell || '').trim() !== ''; })) {
        alignedRows.push(outRow);
      }
    }
  }
  sheet.getRange(1, 1, lastRow, Math.max(lastCol, width)).clearContent();
  sheet.getRange(1, 1, 1, width).setValues([expectedHeaders]);
  if (alignedRows.length > 0) {
    sheet.getRange(2, 1, alignedRows.length, width).setValues(alignedRows);
  }
}

/**
 * Universal one-click clean reset & upgrade for Telugu OR India Workbook:
 * 1) Re-aligns Archive cleanly to exact 32-column schema (A-AF)
 * 2) Moves ALL existing records from Sheet1 safely into Archive (marking stuck READY/empty video_status cleanly)
 * 3) Clears Sheet1 below headers & sets exact 32-column schema (A-AF) with dropdowns & color rules
 * 4) Creates/populates Growth_Playbook and 3-card formula-driven Dashboard tabs
 */
function setupEnrootOneWorkbook() {
  return withScriptLock(function () {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var channelId = detectChannelId(ss);
    var isIndia = (channelId === 'india');
    var main = ss.getSheets()[0];
    var archive = ss.getSheetByName('Archive') || ss.insertSheet('Archive');

    alignSheetToCanonicalHeaders(archive, CURATOR_HEADERS_32);
    var targetMap = buildCanonicalMap(CURATOR_HEADERS_32);
    var archWidth = CURATOR_HEADERS_32.length;

    var lastRow = main.getLastRow();
    var lastCol = main.getLastColumn();
    if (lastRow >= 2 && lastCol >= 1) {
      var mainInfo = getHeaderIndexMap(main);
      var vals = main.getRange(2, 1, lastRow - 1, lastCol).getValues();
      var toAppend = [];
      for (var i = 0; i < vals.length; i++) {
        var outRow = [];
        for (var c = 0; c < archWidth; c++) outRow.push('');
        for (var mc = 0; mc < mainInfo.headers.length; mc++) {
          var key = mainInfo.headers[mc];
          if (key === 'yt_title') key = 'seo_title';
          if (key && targetMap[key] !== undefined) {
            outRow[targetMap[key]] = vals[i][mc];
          }
        }
        var st = String(outRow[8] || '').trim().toUpperCase();
        var vst = String(outRow[9] || '').trim().toUpperCase();
        var wst = String(outRow[25] || '').trim().toUpperCase();
        var vurl = String(outRow[5] || '').trim();
        var hasVid = Boolean(vurl) && !/^(?:none|no|na|n\/a|null|-+)$/i.test(vurl);
        if (st === 'READY') outRow[8] = 'SKIPPED';
        if (!hasVid && (vst === 'READY' || !vst)) outRow[9] = 'N/A';
        else if (vst === 'READY') outRow[9] = 'SKIPPED';
        if (!wst) outRow[25] = 'N/A';
        if (outRow[0]) toAppend.push(outRow);
      }
      if (toAppend.length > 0) {
        archive.getRange(archive.getLastRow() + 1, 1, toAppend.length, archWidth).setValues(toAppend);
      }
      main.getRange(1, 1, lastRow, Math.max(lastCol, archWidth)).clearContent();
      if (lastRow > 2 && main.getMaxRows() > 2) {
        main.deleteRows(3, Math.min(lastRow - 2, main.getMaxRows() - 2));
      }
    } else if (lastCol > 0) {
      main.getRange(1, 1, Math.max(1, lastRow), Math.max(lastCol, archWidth)).clearContent();
    }

    main.getRange(1, 1, 1, CURATOR_HEADERS_32.length).setValues([CURATOR_HEADERS_32]);
    applyWorkbookSheetFormatting(main, channelId);

    archive.setFrozenRows(1);
    archive.getRange(1, 1, 1, CURATOR_HEADERS_32.length)
      .setBackground('#1F2937')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');

    var playbook = ss.getSheetByName('Growth_Playbook') || ss.insertSheet('Growth_Playbook');
    if (playbook.getLastRow() < 2) {
      handleUpdatePlaybook({
        rows: [
          ['Section', 'Topic / Rule', 'Status', 'Evidence / Metrics', 'Gemini Scheduler Action', 'Updated (IST)'],
          ['SETUP', 'Playbook Ready', 'INFO', 'Awaiting first npm run growth:sync', 'Read Sheet1 + Archive last 40 rows for 72h dedup; fill A-Z (leave AA-AF empty).', formatIstNow()],
          ['RULE', 'Kicker Masthead Variety', 'DOUBLE_DOWN', '7 Editorial Mastheads + NO_TITLE', 'Set kicker_title explicitly: BREAKING / ALERT / POLICY / TRENDING / EXCLUSIVE / SPOTLIGHT / BIG STORY / NO_TITLE.', formatIstNow()],
          ['RULE', isIndia ? 'India SEO & City Geo Push' : 'Telugu SEO & Geo Push', 'DOUBLE_DOWN', 'Website SEO + Meta Geo + YT Shorts', isIndia ? 'Always fill seo_title, meta_description, slug, web_highlights, location, and 6-8 search keywords.' : 'Always fill seo_title, meta_description, slug, web_highlights, location (AP/TS city), and 6-8 keywords.', formatIstNow()]
        ]
      });
    }

    var dash = ss.getSheetByName('Dashboard') || ss.insertSheet('Dashboard');
    dash.clearContents();
    var titleText = isIndia ? 'EnrootOne India News — Live Operations Command' : 'EnrootOne Telugu News — Live Operations Command';
    dash.getRange(1, 1, 1, 8).merge()
      .setValue(titleText)
      .setBackground('#111827')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setFontSize(13);
    dash.getRange(3, 1, 8, 2).setValues([
      ['LIVE QUEUE STATUS', 'Count'],
      ['Carousel READY (Sheet1)', '=IFERROR(COUNTIF(Sheet1!I2:I,"READY"),0)'],
      ['Video Reel READY (Sheet1)', '=IFERROR(COUNTIF(Sheet1!J2:J,"READY"),0)'],
      ['Website READY (Sheet1)', '=IFERROR(COUNTIF(Sheet1!Z2:Z,"READY"),0)'],
      ['1-URGENT Waiting (Sheet1)', '=IFERROR(COUNTIF(Sheet1!W2:W,"1-URGENT"),0)'],
      ['2-HIGH Waiting (Sheet1)', '=IFERROR(COUNTIF(Sheet1!W2:W,"2-HIGH"),0)'],
      ['HOLD for Review (Sheet1)', '=IFERROR(COUNTIF(Sheet1!I2:I,"HOLD")+COUNTIF(Sheet1!J2:J,"HOLD"),0)'],
      ['FAILED Needs Attention (Sheet1)', '=IFERROR(COUNTIF(Sheet1!I2:I,"FAILED")+COUNTIF(Sheet1!J2:J,"FAILED"),0)']
    ]);
    dash.getRange(3, 4, 8, 2).setValues([
      ['TODAY & ARCHIVE TELEMETRY', 'Value'],
      ['Added Today (IST)', '=IFERROR(COUNTIFS(Sheet1!Y2:Y,">="&TODAY(),Sheet1!Y2:Y,"<"&(TODAY()+1))+COUNTIF(Sheet1!Y2:Y,TEXT(TODAY(),"yyyy-mm-dd")&"*")+COUNTIFS(Archive!Y2:Y,">="&TODAY(),Archive!Y2:Y,"<"&(TODAY()+1))+COUNTIF(Archive!Y2:Y,TEXT(TODAY(),"yyyy-mm-dd")&"*"),0)'],
      ['Posted Today (IST)', '=IFERROR(COUNTIFS(Sheet1!AB2:AB,">="&TODAY(),Sheet1!AB2:AB,"<"&(TODAY()+1))+COUNTIF(Sheet1!AB2:AB,TEXT(TODAY(),"yyyy-mm-dd")&"*")+COUNTIFS(Archive!AB2:AB,">="&TODAY(),Archive!AB2:AB,"<"&(TODAY()+1))+COUNTIF(Archive!AB2:AB,TEXT(TODAY(),"yyyy-mm-dd")&"*"),0)'],
      ['SKIPPED Rows (Sheet1)', '=IFERROR(COUNTIF(Sheet1!I2:I,"SKIPPED"),0)'],
      ['Archived Historical Records', '=IFERROR(COUNTA(Archive!A2:A),0)'],
      ['Measured Winners (🔥 WINNER)', '=IFERROR(COUNTIF(Sheet1!AF2:AF,"🔥 WINNER")+COUNTIF(Archive!AF2:AF,"🔥 WINNER"),0)'],
      ['Low Reach Posts (⚠️ LOW_REACH)', '=IFERROR(COUNTIF(Sheet1!AF2:AF,"⚠️ LOW_REACH")+COUNTIF(Archive!AF2:AF,"⚠️ LOW_REACH"),0)'],
      ['Combined Measured Views (All Time)', '=IFERROR(SUM(Sheet1!AD2:AD)+SUM(Archive!AD2:AD),0)']
    ]);
    dash.getRange(3, 7, 6, 2).setValues([
      ['FORMAT SPLIT (SHEET1)', 'Count'],
      ['CAROUSEL_ONLY', '=IFERROR(COUNTIF(Sheet1!V2:V,"CAROUSEL_ONLY"),0)'],
      ['REEL_ONLY', '=IFERROR(COUNTIF(Sheet1!V2:V,"REEL_ONLY"),0)'],
      ['ALL / BOTH', '=IFERROR(COUNTIF(Sheet1!V2:V,"ALL")+COUNTIF(Sheet1!V2:V,"BOTH"),0)'],
      ['WEB_ONLY', '=IFERROR(COUNTIF(Sheet1!V2:V,"WEB_ONLY"),0)'],
      ['SOCIAL_ONLY', '=IFERROR(COUNTIF(Sheet1!V2:V,"SOCIAL_ONLY"),0)']
    ]);
    dash.getRange(3, 1, 1, 2).setBackground('#1E3A8A').setFontColor('#FFFFFF').setFontWeight('bold');
    dash.getRange(3, 4, 1, 2).setBackground('#1E3A8A').setFontColor('#FFFFFF').setFontWeight('bold');
    dash.getRange(3, 7, 1, 2).setBackground('#1E3A8A').setFontColor('#FFFFFF').setFontWeight('bold');
    dash.setFrozenRows(2);
    dash.autoResizeColumns(1, 8);

    return { channel: channelId, archivedRowsCleared: Math.max(0, lastRow - 1), headers: CURATOR_HEADERS_32.length };
  });
}

function setupTeluguWorkbook() {
  return setupEnrootOneWorkbook();
}

function triggerAutopost() {
  var pat = PropertiesService.getScriptProperties().getProperty('GITHUB_PAT');
  if (!pat) throw new Error('Set GITHUB_PAT in Script Properties first.');
  var channelId = detectChannelId();
  var res = UrlFetchApp.fetch('https://api.github.com/repos/EggadiRanjith/enrootone/actions/workflows/autopost.yml/dispatches', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + pat,
      'User-Agent': 'EggadiRanjith-AppsScript'
    },
    payload: JSON.stringify({ ref: 'main', inputs: { channel: channelId, dry_run: 'false' } }),
    muteHttpExceptions: true
  });
  return res.getResponseCode();
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
