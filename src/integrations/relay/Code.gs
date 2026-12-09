/**
 * EnrootOne Google Sheet API + Status Updater + Auto-Archiver
 * Deploy inside your Google Sheet: Extensions -> Apps Script -> Deploy -> New deployment -> Web app (Anyone).
 *
 * Endpoints:
 *   GET  ?action=sheet&sinceRow=1&statusCol=status -> Bottom-up scan returning READY rows & exact row numbers
 *   POST { action: "markStatus", rowNumber, articleUrl, headline, status, statusColumn }
 *
 * Optional Time-Driven Triggers inside Apps Script:
 *   - archiveOldRows()   -> Run daily to move POSTED/SKIPPED rows > 72h old into "Archive" tab
 *   - triggerAutopost()  -> Run hourly after Gemini to fire GitHub workflow_dispatch
 */

var MAX_SCAN_ROWS = 80;
var ARCHIVE_AFTER_HOURS = 72;

function normalizeHeader(h) {
  return String(h || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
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

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader);
    var statusIdx = headers.indexOf(statusColName || 'status');
    // Always scan bottom-up across the recent active window by status === 'READY'
    // so archiveOldRows() row shifts or out-of-order ranking never orphan READY rows.
    var startRow = Math.max(2, lastRow - MAX_SCAN_ROWS + 1);
    if (startRow > lastRow) {
      return jsonResponse({ rows: [], lastRow: lastRow });
    }

    var numRows = lastRow - startRow + 1;
    var values = sheet.getRange(startRow, 1, numRows, lastCol).getValues();
    var readyRows = [];

    // Scan bottom-up so newest active rows are inspected first
    for (var i = values.length - 1; i >= 0; i--) {
      var st = statusIdx >= 0 ? String(values[i][statusIdx] || '').trim().toUpperCase() : 'READY';
      if (st && st !== 'READY') continue;
      var obj = { _rowNumber: startRow + i };
      var hasVal = false;
      for (var c = 0; c < headers.length; c++) {
        if (!headers[c]) continue;
        var val = String(values[i][c] || '').trim();
        if (val) hasVal = true;
        obj[headers[c]] = val;
      }
      if (hasVal) readyRows.unshift(obj); // Keep oldest-READY-first order for FIFO publishing
    }

    return jsonResponse({ rows: readyRows, lastRow: lastRow });
  } catch (err) {
    return jsonResponse({ rows: [], error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action !== 'markStatus') return jsonResponse({ ok: false, error: 'Unsupported action' });
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return jsonResponse({ ok: false });

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader);
    var targetColName = normalizeHeader(body.statusColumn || 'status') || 'status';
    var statusCol = headers.indexOf(targetColName);
    var urlCol = headers.indexOf('article_url');
    var headCol = headers.indexOf('headline');
    if (statusCol < 0) return jsonResponse({ ok: false, error: 'Missing column: ' + targetColName });

    var nextStatus = String(body.status || 'POSTED').toUpperCase();
    var noteStamp = nextStatus + ' at ' + new Date().toISOString();

    // O(1) direct row hit if rowNumber matches
    var directRow = Number(body.rowNumber) || 0;
    if (directRow >= 2 && directRow <= lastRow) {
      var rVals = sheet.getRange(directRow, 1, 1, lastCol).getValues()[0];
      var rUrl = urlCol >= 0 ? String(rVals[urlCol] || '').trim() : '';
      var rHead = headCol >= 0 ? String(rVals[headCol] || '').trim() : '';
      if ((body.articleUrl && rUrl === body.articleUrl) || (body.headline && rHead === body.headline)) {
        var cell = sheet.getRange(directRow, statusCol + 1);
        cell.setValue(nextStatus);
        cell.setNote(noteStamp);
        return jsonResponse({ ok: true, row: directRow, status: nextStatus });
      }
    }

    // Bottom-up fallback scan (never scans old archived/top rows unnecessarily)
    var scanStart = Math.max(2, lastRow - MAX_SCAN_ROWS + 1);
    var values = sheet.getRange(scanStart, 1, lastRow - scanStart + 1, lastCol).getValues();
    for (var i = values.length - 1; i >= 0; i--) {
      var rowUrl = urlCol >= 0 ? String(values[i][urlCol] || '').trim() : '';
      var rowHead = headCol >= 0 ? String(values[i][headCol] || '').trim() : '';
      if ((body.articleUrl && rowUrl === body.articleUrl) || (body.headline && rowHead === body.headline)) {
        var targetRow = scanStart + i;
        var statusCell = sheet.getRange(targetRow, statusCol + 1);
        statusCell.setValue(nextStatus);
        statusCell.setNote(noteStamp);
        return jsonResponse({ ok: true, row: targetRow, status: nextStatus });
      }
    }
    return jsonResponse({ ok: false, error: 'Row not found' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function archiveOldRows() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var main = ss.getSheets()[0];
  var lastRow = main.getLastRow();
  var lastCol = main.getLastColumn();
  if (lastRow <= 42 || lastCol < 1) return { moved: 0 };

  var headers = main.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeHeader);
  var statusIdx = headers.indexOf('status');
  var videoIdx = headers.indexOf('video_status');
  if (statusIdx < 0) return { moved: 0 };

  var archive = ss.getSheetByName('Archive') || ss.insertSheet('Archive');
  if (archive.getLastRow() === 0) {
    archive.appendRow(main.getRange(1, 1, 1, lastCol).getValues()[0]);
  }

  // Keep the newest 40 rows in Main so Gemini's 72h dedup always sees recent context
  // Only archive when BOTH image (status) and video (video_status) are finished
  var checkLimit = lastRow - 40;
  var values = main.getRange(2, 1, checkLimit - 1, lastCol).getValues();
  var moved = 0;

  for (var i = values.length - 1; i >= 0; i--) {
    var st = String(values[i][statusIdx] || '').trim().toUpperCase();
    var vst = videoIdx >= 0 ? String(values[i][videoIdx] || '').trim().toUpperCase() : 'POSTED';
    var imgDone = (st === 'POSTED' || st === 'SKIPPED');
    var vidDone = (vst === 'POSTED' || vst === 'SKIPPED');
    if (imgDone && vidDone) {
      archive.appendRow(values[i]);
      main.deleteRow(i + 2);
      moved += 1;
    }
  }
  return { moved: moved };
}

function triggerAutopost() {
  var pat = PropertiesService.getScriptProperties().getProperty('GITHUB_PAT');
  if (!pat) throw new Error('Set GITHUB_PAT in Script Properties first.');
  var res = UrlFetchApp.fetch('https://api.github.com/repos/EggadiRanjith/enrootone/actions/workflows/autopost.yml/dispatches', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + pat,
      'User-Agent': 'EggadiRanjith-AppsScript'
    },
    payload: JSON.stringify({ ref: 'main', inputs: { channel: 'ts-ap', dry_run: 'false' } }),
    muteHttpExceptions: true
  });
  return res.getResponseCode();
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
