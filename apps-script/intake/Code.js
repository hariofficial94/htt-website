/**
 * ============================================================
 *  HTT WEBSITE INTAKE — Code.gs
 *  Receives enquiry forms from haritheteacher.com and adds them
 *  to the HTT Enquiry CRM's data sheet.
 *  Owner account: hariofficial94@gmail.com
 * ============================================================
 *  Separate from the CRM project on purpose: the CRM web app runs as
 *  the signed-in user, but parents on the website aren't signed in.
 *  This project runs as its owner and accepts anonymous posts.
 *
 *  It does NOT change the CRM's code, deployment or triggers.
 *  It only adds rows to the CRM sheet's Leads and Activities tabs,
 *  writing by column name (so new CRM columns are safe).
 *
 *  For each enquiry:
 *   - new phone number  → new lead (ID W0001…, Source "Website", Stage "New")
 *   - known phone number → no duplicate lead; the follow-up goes on the existing one
 *   - an open "Call" follow-up due now (shows in the CRM bell and the 7 am digest)
 *   - an email to every active CRM user who gets the digest
 *
 *  Setup: Script property CRM_SPREADSHEET_ID = the CRM's data sheet ID
 *  (same value as in the CRM project's Script properties).
 * ============================================================
 */

const TZ = 'Asia/Kolkata';
const PROP_SS_ID = 'CRM_SPREADSHEET_ID';
const BY = 'Website form';            // shown as "Added by Website form" in the CRM
const LEAD_PREFIX = 'W';              // never clashes with the CRM's own L0001 IDs
const ACT_PREFIX = 'WA';              // never clashes with the CRM's own A0001 IDs

// Must match the CRM's LISTS (Code.js in HTT---CRM). Anything else is stored as blank/Other.
const GRADES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const COUNTRIES = ['India', 'UAE', 'Saudi Arabia', 'Qatar', 'Oman', 'Kuwait', 'Bahrain', 'Other'];
const BOARDS = ['CBSE', 'ICSE', 'Kerala State', 'IB', 'IGCSE', 'Other'];
const INTERESTS = ['Batch', '1:1'];

// Columns the CRM keeps as plain text (so "+91…" isn't turned into a number)
const TEXT_COLUMNS = { Leads: ['Phone', 'Grade'] };


// ============================================================
//  WEB ENTRY POINTS
// ============================================================

/** Health check: opening the web app URL in a browser shows this. */
function doGet() {
  return json_({ ok: true, service: 'HTT website intake' });
}

/** The website form posts here (application/x-www-form-urlencoded). */
function doPost(e) {
  try {
    const p = (e && e.parameter) || {};

    // Spam guards: a hidden field real people never fill, and a minimum time on the page
    if (p.website) return json_({ ok: true });
    if (Number(p.elapsed) > 0 && Number(p.elapsed) < 3000) return json_({ ok: true });

    const f = readForm_(p);
    if (f.error) return json_({ ok: false, error: f.error });

    // Same phone within 10 minutes = a double tap; accept quietly, record once
    const cache = CacheService.getScriptCache();
    const key = 'p' + phoneKey_(f.Phone);
    if (cache.get(key)) return json_({ ok: true });

    const result = withLock_(function () { return saveEnquiry_(f); });
    cache.put(key, '1', 600);

    try { notify_(f, result); } catch (err) { console.error('Email failed: ' + err.message); }
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}


// ============================================================
//  CORE
// ============================================================

/** Validate and map the form fields to CRM values. */
function readForm_(p) {
  const s = function (v, max) { return String(v || '').trim().slice(0, max || 200); };
  const f = {
    Student_Name: s(p.child, 80),
    Parent_Name: s(p.parent, 80),
    Phone: normPhone_(p.phone),
    Email: s(p.email, 120),
    Grade: String(s(p.grade, 10)).replace(/\D/g, ''),
    Board: s(p.board, 40),
    Country: s(p.country, 40),
    Interest: s(p.product, 10),
    Parent_Concern: s(p.concern, 1000),
    Page: s(p.page, 80)
  };
  if (!f.Student_Name) return { error: 'child' };
  if (!f.Parent_Name) return { error: 'parent' };
  if (f.Phone.replace(/\D/g, '').length < 8) return { error: 'phone' };
  if (GRADES.indexOf(f.Grade) < 0) f.Grade = '';
  if (BOARDS.indexOf(f.Board) < 0) f.Board = f.Board ? 'Other' : '';
  if (COUNTRIES.indexOf(f.Country) < 0) f.Country = f.Country ? 'Other' : '';
  if (INTERESTS.indexOf(f.Interest) < 0) f.Interest = 'Unsure';
  return f;
}

/** Add the lead (or reuse it) and an open follow-up. Returns { leadId, isNew }. */
function saveEnquiry_(f) {
  const now = new Date();
  const leads = readSheet_('Leads');
  const k = phoneKey_(f.Phone);
  const existing = leads.find(function (l) { return phoneKey_(l.Phone) === k; });

  let leadId, isNew;
  if (existing) {
    leadId = existing.Lead_ID;
    isNew = false;
    updateObj_('Leads', existing._row, { Last_Updated: now, Updated_By: BY });
  } else {
    leadId = nextId_(leads, 'Lead_ID', LEAD_PREFIX);
    isNew = true;
    appendObj_('Leads', {
      Lead_ID: leadId, Created_On: now, Created_By: BY,
      Student_Name: f.Student_Name, Parent_Name: f.Parent_Name, Phone: f.Phone, Email: f.Email,
      Grade: f.Grade, Board: f.Board, Country: f.Country,
      Source: 'Website', Interest: f.Interest, Parent_Concern: f.Parent_Concern,
      Stage: 'New', Lost_Reason: '', Last_Updated: now, Updated_By: BY
    });
  }

  // Open follow-up due now → appears in the CRM bell and the 7 am digest
  const acts = readSheet_('Activities');
  const title = (isNew ? 'New website enquiry' : 'Website enquiry again') +
    ' (' + f.Interest + (f.Grade ? ', Grade ' + f.Grade : '') + ')';
  const notes = [
    'Parent: ' + f.Parent_Name, 'Child: ' + f.Student_Name, 'Phone: ' + f.Phone,
    f.Country && 'Country: ' + f.Country, f.Board && 'Syllabus: ' + f.Board,
    f.Parent_Concern && 'Concern: ' + f.Parent_Concern, f.Page && 'Page: ' + f.Page
  ].filter(Boolean).join('\n');
  appendObj_('Activities', {
    Activity_ID: nextId_(acts, 'Activity_ID', ACT_PREFIX), Lead_ID: leadId,
    Type: 'Call', Title: title, Due_At: now, Status: 'Open', Outcome: '', Notes: notes,
    Created_On: now, Created_By: BY, Completed_On: '', Completed_By: ''
  });
  return { leadId: leadId, isNew: isNew };
}

/** Email every active CRM user who gets the digest (Users sheet: Active = Y, Gets_Digest = Y). */
function notify_(f, r) {
  const to = readSheet_('Users')
    .filter(function (u) { return yn_(u.Active) === 'Y' && yn_(u.Gets_Digest) === 'Y'; })
    .map(function (u) { return String(u.Email).trim(); })
    .filter(String);
  if (!to.length) return;

  const subject = (r.isNew ? 'New website enquiry: ' : 'Website enquiry again: ') +
    f.Student_Name + (f.Grade ? ', Grade ' + f.Grade : '') + ' (' + f.Interest + ')';
  const rows = [
    ['Child', f.Student_Name], ['Parent', f.Parent_Name], ['Phone', f.Phone],
    ['Grade', f.Grade], ['Syllabus', f.Board], ['Country', f.Country],
    ['Interested in', f.Interest], ['Concern', f.Parent_Concern], ['CRM lead', r.leadId]
  ].filter(function (x) { return x[1]; });
  const wa = 'https://wa.me/' + f.Phone.replace(/\D/g, '');
  const html = '<div style="font-family:Arial,sans-serif;max-width:560px;color:#1f2937">' +
    '<h2 style="margin:0 0 12px">' + esc_(subject) + '</h2><table style="border-collapse:collapse">' +
    rows.map(function (x) {
      return '<tr><td style="padding:4px 12px 4px 0;color:#6b7280;vertical-align:top">' + esc_(x[0]) +
        '</td><td style="padding:4px 0">' + esc_(x[1]).replace(/\n/g, '<br>') + '</td></tr>';
    }).join('') + '</table>' +
    '<p style="margin-top:18px"><a href="' + esc_(wa) + '">WhatsApp the parent</a></p>' +
    '<p style="color:#6b7280;font-size:13px">A call follow-up is waiting in the CRM.</p></div>';
  MailApp.sendEmail({ to: to.join(','), subject: subject, htmlBody: html, name: 'HTT Website' });
}


// ============================================================
//  SHEET HELPERS (same behaviour as the CRM's own helpers)
// ============================================================

let SS_ = null;

function getSs_() {
  if (SS_) return SS_;
  const id = PropertiesService.getScriptProperties().getProperty(PROP_SS_ID);
  if (!id) throw new Error('Set the CRM_SPREADSHEET_ID script property first.');
  SS_ = SpreadsheetApp.openById(id);
  return SS_;
}

function sheet_(name) {
  const sh = getSs_().getSheetByName(name);
  if (!sh) throw new Error('Missing sheet "' + name + '" in the CRM data sheet.');
  return sh;
}

function headers_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

function readSheet_(name) {
  const sh = sheet_(name);
  const values = sh.getDataRange().getValues();
  const head = values[0].map(String);
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (r.every(function (v) { return v === '' || v === null; })) continue;
    const o = { _row: i + 1 };
    head.forEach(function (h, j) { if (h) o[h] = r[j]; });
    out.push(o);
  }
  return out;
}

function appendObj_(name, obj) {
  const sh = sheet_(name);
  const head = headers_(sh);
  const rowNum = sh.getLastRow() + 1;
  (TEXT_COLUMNS[name] || []).forEach(function (h) {
    const c = head.indexOf(h);
    if (c >= 0) sh.getRange(rowNum, c + 1).setNumberFormat('@');
  });
  const row = head.map(function (h) {
    return Object.prototype.hasOwnProperty.call(obj, h) ? clean_(obj[h], h) : '';
  });
  sh.getRange(rowNum, 1, 1, head.length).setValues([row]);
}

function updateObj_(name, rowNum, patch) {
  const sh = sheet_(name);
  const head = headers_(sh);
  const rng = sh.getRange(rowNum, 1, 1, head.length);
  const row = rng.getValues()[0];
  head.forEach(function (h, j) {
    if (Object.prototype.hasOwnProperty.call(patch, h)) row[j] = clean_(patch[h], h);
  });
  rng.setValues([row]);
}

/** Highest number already used with this prefix, plus one (e.g. W0007). */
function nextId_(rows, col, prefix) {
  let max = 0;
  const re = new RegExp('^' + prefix + '(\\d+)$');
  rows.forEach(function (o) {
    const m = String(o[col]).match(re);
    if (m && Number(m[1]) > max) max = Number(m[1]);
  });
  return prefix + ('0000' + (max + 1)).slice(-4);
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}


// ============================================================
//  SMALL UTILITIES
// ============================================================

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function yn_(v) {
  const s = String(v).trim().toUpperCase();
  return (v === true || s === 'Y' || s === 'YES' || s === 'TRUE') ? 'Y' : 'N';
}

function normPhone_(p) { return String(p || '').replace(/[^\d+]/g, '').slice(0, 20); }
function phoneKey_(p) { return String(p || '').replace(/\D/g, '').slice(-10); }

/**
 * Website text is untrusted: stop it being read as a spreadsheet formula.
 * (The Phone column is plain text, so its leading "+" is safe.)
 */
function clean_(v, col) {
  if (typeof v !== 'string') return v;
  v = v.trim();
  if (col !== 'Phone' && /^[=+\-@]/.test(v)) v = "'" + v;
  return v;
}

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}


// ============================================================
//  TEST (run once from the editor after setup, then delete the TEST lead in the CRM)
// ============================================================

function testIntake() {
  const out = doPost({ parameter: {
    child: 'TEST Website Child', parent: 'TEST Parent', phone: '+910000000001',
    grade: '7', board: 'CBSE', country: 'India', product: '1:1', concern: 'Test enquiry, please delete', page: '/enquire'
  } });
  Logger.log(out.getContent());
}
