// VIDEO INTERVIEWS — what the screens cannot say: a candidate's private link,
// the recording arriving in pieces, the timeline, and sending the finished
// video to where the interview keeps its recordings (an S3 bucket or a Google
// Drive folder, picked per interview from Settings → Connections).
//
// The records are ordinary screens' tables — interviews, interview_questions,
// candidates (api/screens/*). This module is used by:
//   - routes/interviewSession.js — the public link a candidate opens;
//   - screens/candidate/candidate.functions.js — the candidate's page;
//   - screens/interview/interview.functions.js — the interview's checks.
//
// THE RECORDING. One continuous video per candidate (the recorder control in
// @xeplr/ui-factory), arriving as numbered pieces. Each piece is written AT
// ITS OFFSET (the bytes received so far), so a piece sent twice — its answer
// lost on the way back — overwrites itself instead of being appended twice.
// It is kept in this app's data folder (XEPLR_DATA_DIR) until the whole video
// is in storage, then the local copy is removed.
//
// SMALLER BEFORE IT IS STORED. A browser records 2–3 Mbit/s (about 1 GB an
// hour); before it goes to S3 or Drive it is re-encoded (@xeplr/actions
// video-compress: H.264 MP4, 720 lines, at most 700 kbit/s) — a person at a
// desk comes out 10–40× smaller and plays in every browser. One at a time
// (compressOne), so interviews ending together do not take the whole server.
// Done once: a retried upload sends the smaller copy already made. If it
// cannot be done (no ffmpeg, an unreadable file), the recording is stored as
// it was recorded, and the timeline says so — a recording is never lost to
// making it smaller.

var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var { generateId } = require('@xeplr/utils');
var { dataDir, getMtContext, getMtConfig, runWithMt } = require('@xeplr/db');
var actions = require('@xeplr/actions');

var TOKEN_RE = /^[a-f0-9]{48}$/;
/** Kinds the recorder logs that a reviewer should look at — counted on the candidate as Flags. */
var FLAG_KINDS = ['left-page', 'left-full-screen', 'second-screen', 'camera-lost', 'pieces-missing'];
/** The most timeline entries one candidate can write — a page stuck in a loop cannot fill the table. */
var MAX_EVENTS = 2000;
/** The largest piece accepted, in bytes. The recorder sends a few seconds at a time — far less. */
var MAX_PIECE = 25 * 1024 * 1024;

var _knex = null;
async function knex() {
  if (!_knex) _knex = await require('../db/setup');
  return _knex;
}

// ── the company the work runs in ─────────────────────────────────────────
//
// Every table here has mtId1… (the company, x-company-id). A query goes
// through scoped(), so it sees only the company the work runs in: the
// request's header for a recruiter, the candidate's own company for the
// candidate's link (the public routes run inside runIn(candidate)). The ONE
// unscoped read is candidateByToken: the token is how the company is found.

var MT = ['mtId1', 'mtId2', 'mtId3', 'mtId4'];

/**
 * A query narrowed to the company of the current work — @xeplr/factory's rule
 * (lib/tenancy.js): a level the app has but the work does not name matches
 * NOTHING, never everything. So a call with no company (a header left out, a
 * signed-in candidate who belongs to none) reads no row.
 */
function scoped(q) {
  var cfg = getMtConfig();
  if (!cfg.enabled) return q;
  var ctx = getMtContext();
  for (var level = 1; level <= cfg.levels; level++) {
    var m = 'mtId' + level;
    if (!ctx[m]) return q.whereRaw('1 = 0');
    q.where(m, ctx[m]);
  }
  return q;
}

/** The current work's company columns, for a row being inserted. */
function stamp(row) {
  var ctx = getMtContext();
  MT.forEach(function(m) { if (ctx[m]) row[m] = ctx[m]; });
  return row;
}

/** A candidate's company, as a tenant context. */
function mtOf(candidate) {
  var ctx = {};
  MT.forEach(function(m) { if (candidate && candidate[m]) ctx[m] = candidate[m]; });
  return ctx;
}

/** Run fn inside the candidate's company — files in its folder, queries on its rows. */
function runIn(candidate, fn) {
  return runWithMt(mtOf(candidate), fn);
}

function newToken() { return crypto.randomBytes(24).toString('hex'); }

function httpError(status, message, code) {
  var err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function extensionFor(mimeType) {
  return /mp4/.test(String(mimeType || '')) ? 'mp4' : 'webm';
}

/** A file or folder name from people's words: "Backend — round 1" → "backend-round-1". */
function slug(text) {
  return String(text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'untitled';
}

function addDays(days) {
  return new Date(Date.now() + Math.max(1, Number(days) || 7) * 86400000);
}

// ── reading ────────────────────────────────────────────────────────────

async function candidateById(id) {
  var k = await knex();
  return scoped(k('candidates')).where({ id: id, isActive: true }).first();
}

async function candidateByToken(token) {
  if (!TOKEN_RE.test(String(token || ''))) return null;
  var k = await knex();
  return k('candidates').where({ token: token, isActive: true }).first();   // unscoped: the token finds the company
}

async function interviewById(id) {
  if (!id) return null;
  var k = await knex();
  return scoped(k('interviews')).where({ id: id, isActive: true }).first();
}

async function questionsOf(interviewId) {
  var k = await knex();
  var rows = await scoped(k('interview_questions')).where({ interviewId: interviewId, isActive: true }).orderBy([{ column: 'position' }, { column: 'recordCreatedDate' }]);
  return rows.map(function(q) {
    return { id: q.id, text: q.question, thinkSeconds: Number(q.thinkSeconds), answerSeconds: Number(q.answerSeconds) };
  });
}

/** What can happen with this link now: 'open' | 'started' | 'done' | 'expired' | 'closed'. */
function linkState(candidate, interview) {
  if (!interview || interview.status !== 'open') return 'closed';
  if (candidate.status === 'completed' || candidate.status === 'ended_early') return 'done';
  if (candidate.status === 'started') return 'started';
  if (candidate.expiresAt && new Date(candidate.expiresAt).getTime() < Date.now()) return 'expired';
  return 'open';
}

// ── the timeline ───────────────────────────────────────────────────────

async function addEvent(candidateId, kind, atMs, detail) {
  var k = await knex();
  var flag = FLAG_KINDS.indexOf(kind) !== -1;
  await k('interview_events').insert(stamp({
    id: generateId(),
    candidateId: candidateId,
    kind: String(kind).slice(0, 40),
    atMs: Number.isFinite(Number(atMs)) ? Math.max(0, Math.round(Number(atMs))) : null,
    detail: detail === undefined || detail === null ? null : JSON.stringify(detail),
    flag: flag
  }));
  if (flag) await scoped(k('candidates')).where({ id: candidateId }).increment('flags', 1);
}

async function eventsOf(candidateId) {
  var k = await knex();
  return scoped(k('interview_events')).where({ candidateId: candidateId }).orderBy('recordCreatedDate', 'desc').limit(MAX_EVENTS);
}

async function eventCount(candidateId) {
  var k = await knex();
  var row = await scoped(k('interview_events')).where({ candidateId: candidateId }).count({ n: '*' }).first();
  return Number(row && row.n) || 0;
}

// ── the recording, arriving ────────────────────────────────────────────

/**
 * The session starts: the link is used up (one attempt), the local file made
 * empty. Atomic — two tabs pressing Start at once: one wins, one is refused.
 */
async function start(candidate, o) {
  var k = await knex();
  var rel = path.join('interviews', candidate.id, 'recording.' + extensionFor(o.mimeType));
  var file = dataDir.resolve(rel, 'The recording');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  var n = await scoped(k('candidates'))
    .where({ id: candidate.id, status: 'invited' })
    .update({
      status: 'started', startedAt: new Date(), finishedAt: null, endedBy: null, durationSeconds: null,
      mimeType: String(o.mimeType || '').slice(0, 80) || null, chunks: 0, bytes: 0, flags: 0,
      recordingPath: rel, storageStatus: 'none', storedAt: null, storageError: null, recordModifiedDate: new Date()
    });
  if (!n) throw httpError(409, 'This interview has already been started.', 'ALREADY_STARTED');
  fs.writeFileSync(file, Buffer.alloc(0));
  await addEvent(candidate.id, 'session-start', 0, { mimeType: o.mimeType || '', browser: String(o.userAgent || '').slice(0, 200) });
}

/**
 * One piece. `seq` must be the next one (chunks so far); one already written
 * is answered as done (it was a retry); one ahead says which is expected.
 * Written at its offset, then counted — in that order, so a crash between the
 * two is mended by the retry writing the same bytes to the same place.
 */
async function writePiece(candidate, seq, body) {
  if (candidate.status !== 'started') throw httpError(409, 'This interview is not recording.', 'NOT_RECORDING');
  var expected = Number(candidate.chunks) || 0;
  if (!Number.isInteger(seq) || seq < 0) throw httpError(400, 'seq must be a whole number from 0.', 'BAD_SEQ');
  if (seq < expected) return { seq: seq, duplicate: true, next: expected };
  if (seq > expected) throw httpError(409, 'Piece ' + seq + ' arrived before piece ' + expected + '.', 'OUT_OF_ORDER');
  if (!Buffer.isBuffer(body) || !body.length) throw httpError(400, 'The piece is empty.', 'EMPTY_PIECE');
  var offset = Number(candidate.bytes) || 0;
  var file = dataDir.resolve(candidate.recordingPath, 'The recording');
  var fd = fs.openSync(file, 'r+');
  try {
    fs.writeSync(fd, body, 0, body.length, offset);
    fs.ftruncateSync(fd, offset + body.length);
  } finally {
    fs.closeSync(fd);
  }
  var k = await knex();
  var n = await scoped(k('candidates')).where({ id: candidate.id, chunks: expected, status: 'started' })
    .update({ chunks: expected + 1, bytes: offset + body.length });
  if (!n) throw httpError(409, 'Another copy of this page is sending pieces.', 'CONCURRENT');
  return { seq: seq, next: expected + 1 };
}

/** The recorder is done: every piece is in. Then the video goes to storage, after the answer. */
async function finish(candidate, o) {
  if (candidate.status !== 'started') throw httpError(409, 'This interview is not recording.', 'NOT_RECORDING');
  var k = await knex();
  var endedBy = String(o.endedBy || 'completed').slice(0, 30);
  var n = await scoped(k('candidates')).where({ id: candidate.id, status: 'started' }).update({
    status: endedBy === 'completed' ? 'completed' : 'ended_early',
    endedBy: endedBy,
    finishedAt: new Date(),
    durationSeconds: Math.round((Number(o.durationMs) || 0) / 1000),
    storageStatus: 'pending',
    recordModifiedDate: new Date()
  });
  if (!n) throw httpError(409, 'This interview is not recording.', 'NOT_RECORDING');
  var got = Number(candidate.chunks) || 0;
  if (Number.isInteger(o.chunks) && o.chunks !== got) await addEvent(candidate.id, 'pieces-missing', o.durationMs, { sent: o.chunks, received: got });
  await addEvent(candidate.id, 'session-end', o.durationMs, { endedBy: endedBy, pieces: got, bytes: Number(candidate.bytes) || 0 });
}

// ── the recording, stored ──────────────────────────────────────────────

/** A copy made smaller: recording.small.mp4 beside the recording. */
var COMPRESSED_RE = /\.small\.mp4$/;

/** One compression at a time in this process, in the order asked. */
var compressing = Promise.resolve();
function compressOne(fn) {
  var turn = compressing.then(fn, fn);
  compressing = turn.catch(function() {});
  return turn;
}

/**
 * The recording made smaller, once. Resolves to the candidate as it now is
 * (recordingPath, mimeType, bytes of the copy) — or as it was, when there is
 * nothing to do or it could not be done (said in the timeline).
 */
async function compressed(candidate) {
  if (COMPRESSED_RE.test(candidate.recordingPath || '')) return candidate;
  var k = await knex();
  var rel = candidate.recordingPath;
  var output = rel.slice(0, rel.length - path.extname(rel).length) + '.small.mp4';
  var mt = getMtContext();
  var res = await compressOne(function() {
    // The queue's turn may come in another request's context: this one's.
    var go = function() {
      return actions.runAction(actions.builtins.videoCompress, { filePath: rel, output: output, quality: 'balanced', format: 'mp4', deleteSource: true });
    };
    return mt ? runWithMt(mt, go) : go();
  });
  if (res.status !== 'success') {
    var reason = String((res.error && res.error.message) || 'it could not be read').replace(/^video-compress:\s*/, '').slice(0, 500);
    await addEvent(candidate.id, 'compress-failed', null, { reason: reason });
    console.warn('[interviews] could not make the recording of candidate ' + candidate.id + ' smaller; storing it as recorded: ' + reason);
    return candidate;
  }
  var out = res.output;
  if (!out.compressed) return candidate;   // already small: stored as it is
  var changes = { recordingPath: out.filePath, mimeType: out.contentType, bytes: out.bytesAfter, recordModifiedDate: new Date() };
  await scoped(k('candidates')).where({ id: candidate.id }).update(changes);
  await addEvent(candidate.id, 'compressed', null, { before: out.bytesBefore, after: out.bytesAfter, seconds: out.seconds });
  return Object.assign({}, candidate, changes);
}

/** Where one candidate's video goes in the interview's storage: <interview>/<candidate>-<id>.<ext>. */
function storedName(candidate, interview) {
  return slug(candidate.name) + '-' + candidate.id + '.' + extensionFor(candidate.mimeType);
}

/** A link a reviewer can open: the S3 console (needs a sign-in to that account), or Drive's own page. */
function s3ConsoleUrl(bucket, region, key) {
  return 'https://s3.console.aws.amazon.com/s3/object/' + encodeURIComponent(bucket) + '?region=' + encodeURIComponent(region || 'us-east-1') + '&prefix=' + encodeURIComponent(key);
}

/**
 * Send a finished recording to its interview's storage. Never throws: the
 * outcome is written on the candidate (storageStatus stored | failed, with
 * the reason) and in the timeline; "Send the recording again" retries.
 */
async function sendRecording(candidateId) {
  var k = await knex();
  var candidate = await candidateById(candidateId);
  if (!candidate || !candidate.recordingPath) return { ok: false, reason: 'No recording.' };
  var claimed = await scoped(k('candidates')).where({ id: candidateId }).whereIn('storageStatus', ['pending', 'failed']).update({ storageStatus: 'sending', storageError: null });
  if (!claimed) return { ok: false, reason: 'Already being sent, or already stored.' };
  try {
    var interview = await interviewById(candidate.interviewId);
    if (!interview || !interview.storageId) throw new Error('The interview says nowhere to store recordings — pick one in the interview\'s "Store recordings in".');
    var row = await scoped(k('connection_info')).where({ id: interview.storageId, isActive: true }).first('connectionType', 'label');
    if (!row) throw new Error('The connection "Store recordings in" names was removed. Pick another in the interview.');
    var login = await require('@xeplr/connections').resolveConnection(interview.storageId);
    if (!login) throw new Error('The connection could not be opened.');
    if (!fs.existsSync(dataDir.resolve(candidate.recordingPath, 'The recording'))) throw new Error('The local copy of the recording is missing.');
    candidate = await compressed(candidate);
    var file = dataDir.resolve(candidate.recordingPath, 'The recording');
    var name = storedName(candidate, interview);
    var contentType = /mp4/.test(candidate.mimeType || '') ? 'video/mp4' : 'video/webm';
    var where;

    if (row.connectionType === 's3') {
      var key = [String(login.prefix || '').replace(/^\/+|\/+$/g, ''), slug(interview.name), name].filter(Boolean).join('/');
      var res = await actions.runAction(actions.builtins.s3Upload, { connection: login, filePath: candidate.recordingPath, key: key, contentType: contentType });
      if (res.status !== 'success') throw new Error((res.error && res.error.message) || 'S3 refused the upload.');
      where = { text: 's3://' + login.bucket + '/' + key, href: s3ConsoleUrl(login.bucket, login.region, key) };
    } else if (row.connectionType === 'google_drive') {
      var sent = await actions.runAction(actions.builtins.driveUpload, { connection: login, filePath: candidate.recordingPath, name: slug(interview.name) + ' — ' + name, contentType: contentType });
      if (sent.status !== 'success') throw new Error((sent.error && sent.error.message) || 'Google Drive refused the upload.');
      var made = sent.output;
      where = { text: 'Google Drive: ' + (made.name || name), href: made.webViewLink || ('https://drive.google.com/file/d/' + made.id + '/view') };
    } else if (row.connectionType === 'google_drive_personal') {
      // Google Drive signed in as a person (googleDrivePersonal.js): into the
      // app's own folder in their My Drive. `gdrive:` + the file id, so the
      // candidate's page can play it (routes/recordings.js).
      // var put = await require('./googleDrivePersonal').upload(login, { filePath: candidate.recordingPath, name: slug(interview.name) + ' — ' + name, contentType: contentType });
      // where = { text: 'Google Drive: ' + (put.name || name), href: put.webViewLink || ('https://drive.google.com/file/d/' + put.id + '/view'), drive: put.id };
      // Now through @xeplr/actions, like s3-upload / drive-upload above: the
      // app's own action `drive-personal-upload` (functions/drive-personal-upload.js).
      // var got = await actions.runAction('drive-personal-upload', { connection: login, filePath: candidate.recordingPath, name: slug(interview.name) + ' — ' + name, contentType: contentType });
      // Now xeplr's own built-in (@xeplr/actions builtins.drivePersonalUpload),
      // like s3Upload / driveUpload above. Its default folder is "Uploads", so
      // the connection's empty folder name keeps meaning "Hirix Recordings".
      var got = await actions.runAction(actions.builtins.drivePersonalUpload, { connection: Object.assign({}, login, { folderName: String(login.folderName || '').trim() || 'Hirix Recordings' }), filePath: candidate.recordingPath, name: slug(interview.name) + ' — ' + name, contentType: contentType });
      if (got.status !== 'success') throw new Error((got.error && got.error.message) || 'Google Drive refused the upload.');
      var put = got.output;
      where = { text: 'Google Drive: ' + (put.name || name), href: put.webViewLink || ('https://drive.google.com/file/d/' + put.id + '/view'), drive: put.id };
    } else {
      throw new Error('"' + row.label + '" is a ' + row.connectionType + ' connection — recordings go to an S3 bucket or a Google Drive folder.');
    }

    await scoped(k('candidates')).where({ id: candidateId }).update({ storageStatus: 'stored', storedAt: JSON.stringify(where), storageError: null, recordModifiedDate: new Date() });
    await addEvent(candidateId, 'stored', null, { where: where.text, connection: row.label });
    // Stored: the local copy has done its job (the data folder is not an archive).
    try { fs.unlinkSync(file); } catch (_) { /* already gone */ }
    return { ok: true, where: where };
  } catch (err) {
    var reason = String((err && err.message) || err).slice(0, 1000);
    await scoped(k('candidates')).where({ id: candidateId }).update({ storageStatus: 'failed', storageError: reason, recordModifiedDate: new Date() });
    await addEvent(candidateId, 'store-failed', null, { reason: reason });
    console.warn('[interviews] could not store the recording of candidate ' + candidateId + ': ' + reason);
    return { ok: false, reason: reason };
  }
}

/** storedAt as saved: { text, href }, or null. */
function storedWhere(candidate) {
  if (!candidate || !candidate.storedAt) return null;
  try { return JSON.parse(candidate.storedAt); } catch (_) { return { text: candidate.storedAt }; }
}

/** The link a candidate opens: INTERVIEW_LINK_URL (https://<domain>/interview, env.required.js) + /<token>. */
function linkFor(candidate) {
  return String(process.env.INTERVIEW_LINK_URL).replace(/\/+$/, '') + '/' + candidate.token;
}

module.exports = {
  TOKEN_RE: TOKEN_RE,
  FLAG_KINDS: FLAG_KINDS,
  MAX_EVENTS: MAX_EVENTS,
  MAX_PIECE: MAX_PIECE,
  newToken: newToken,
  addDays: addDays,
  slug: slug,
  httpError: httpError,
  candidateById: candidateById,
  candidateByToken: candidateByToken,
  interviewById: interviewById,
  questionsOf: questionsOf,
  linkState: linkState,
  addEvent: addEvent,
  eventsOf: eventsOf,
  eventCount: eventCount,
  start: start,
  writePiece: writePiece,
  finish: finish,
  sendRecording: sendRecording,
  scoped: scoped,
  mtOf: mtOf,
  runIn: runIn,
  storedWhere: storedWhere,
  linkFor: linkFor
};
