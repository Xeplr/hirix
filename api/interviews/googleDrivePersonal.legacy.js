// GOOGLE DRIVE, SIGNED IN AS A PERSON — a saved connection type (Settings →
// Connections → Add connection → "Google Drive (sign in with Google)").
//
// Why it exists (2026-12-14): the other Google Drive type (googleDrive.js)
// uploads as a SERVICE ACCOUNT, which needs a JSON key (often blocked by a
// company's Google policy) and a Workspace SHARED drive (a service account has
// no storage of its own). This one uploads AS THE PERSON who pressed "Sign in
// with Google" once — a personal Gmail works, and the files use that
// person's own Drive storage.
//
// How a person sets it up:
//   1. Google Cloud → APIs & Services: turn on the Google Drive API; OAuth
//      consent screen (External, then Publish); Credentials → Create
//      credentials → OAuth client ID → Web application, with the redirect
//      address this connection's form shows.
//   2. Here: add this connection with the client's ID and secret, then press
//      "Sign in with Google" on the Connections page (routes/googleDrive.js).
//
// SCOPE: drive.file only — the app sees ONLY the files and folder it made
// itself, never the rest of the person's Drive. So it makes its own folder
// (the connection's "Folder name", "Hirix Recordings" when empty) in the
// person's My Drive and puts every recording there.
//
// Saved login (sealed by @xeplr/connections): { clientId, clientSecret,
// folderName, refreshToken, account } — the last two written by the sign-in
// callback through connections.save, never typed.

var fs = require('fs');
var { dataDir } = require('@xeplr/db');

var TYPE = 'google_drive_personal';
var SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/drive.file'];
var AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
var TOKEN_URL = 'https://oauth2.googleapis.com/token';
var API = 'https://www.googleapis.com';
var DEFAULT_FOLDER = 'Hirix Recordings';
/** Upload piece: a multiple of 256 KiB, as Google requires. */
var PIECE = 8 * 1024 * 1024;

function refuse(message, code, status) {
  var err = new Error(message);
  err.code = code || 'CONNECTION_INVALID';
  err.status = status || 400;
  return err;
}

/** Where Google sends the person back after "Allow" — the app's own address. */
function redirectUri() {
  var base = String(process.env.INTERVIEW_LINK_URL || '');
  var origin;
  try { origin = new URL(base).origin; } catch (_) { origin = ''; }
  return origin + '/api/google-drive-callback';
}

function folderNameOf(login) {
  return String((login && login.folderName) || '').trim() || DEFAULT_FOLDER;
}

// ── signing in ───────────────────────────────────────────────────────────

/** The Google page that asks the person to allow this app. */
function authUrl(login, state) {
  var q = new URLSearchParams({
    client_id: login.clientId,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',     // a refresh token, so uploads work later with nobody there
    prompt: 'consent',          // always give one, even on a second sign-in
    include_granted_scopes: 'true',
    state: state
  });
  return AUTH_URL + '?' + q.toString();
}

async function tokenCall(params) {
  var res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString()
  });
  var body = {};
  try { body = await res.json(); } catch (_) { /* not JSON */ }
  if (!res.ok) {
    var why = body.error_description || body.error || ('status ' + res.status);
    if (body.error === 'invalid_grant') throw refuse('Google no longer accepts this sign-in (' + why + '). Press "Sign in with Google" again.', 'SIGN_IN_EXPIRED', 401);
    if (body.error === 'invalid_client') throw refuse('Google does not know this client ID and secret. Check them in Google Cloud → Credentials.', 'CLIENT_INVALID', 400);
    throw refuse('Google refused the sign-in: ' + why, 'GOOGLE_REFUSED', 502);
  }
  return body;
}

/** "Allow" → the code Google sent back → { refreshToken, account }. */
async function exchangeCode(login, code) {
  var t = await tokenCall({
    code: code, client_id: login.clientId, client_secret: login.clientSecret,
    redirect_uri: redirectUri(), grant_type: 'authorization_code'
  });
  if (!t.refresh_token) throw refuse('Google gave no lasting sign-in. Remove Hirix from your Google account\'s third-party access, then sign in again.', 'NO_REFRESH_TOKEN', 502);
  var account = '';
  try { account = JSON.parse(Buffer.from(String(t.id_token).split('.')[1], 'base64url').toString('utf8')).email || ''; } catch (_) { /* no email */ }
  return { refreshToken: t.refresh_token, account: account };
}

/** An access token, kept until a minute before it runs out. */
var _tokens = new Map();
async function accessToken(login) {
  if (!login || !login.refreshToken) throw refuse('Not signed in yet — press "Sign in with Google" on the Connections page.', 'NOT_SIGNED_IN', 409);
  var kept = _tokens.get(login.refreshToken);
  if (kept && kept.until > Date.now()) return kept.token;
  var t = await tokenCall({
    client_id: login.clientId, client_secret: login.clientSecret,
    refresh_token: login.refreshToken, grant_type: 'refresh_token'
  });
  _tokens.set(login.refreshToken, { token: t.access_token, until: Date.now() + (Number(t.expires_in || 3600) - 60) * 1000 });
  return t.access_token;
}

async function driveError(res, what) {
  var e = {};
  try { e = ((await res.json()) || {}).error || {}; } catch (_) { /* not JSON */ }
  var msg = e.message ? ': ' + e.message : '';
  if (res.status === 403 && /storageQuotaExceeded|quota/i.test(JSON.stringify(e))) return refuse('Google Drive is full' + msg, 'DRIVE_FULL', 507);
  if (res.status === 403) return refuse('Google Drive refused ' + what + msg + '. Is the Google Drive API turned on for this client\'s project?', 'DRIVE_REFUSED', 403);
  if (res.status === 401) return refuse('Google no longer accepts this sign-in. Press "Sign in with Google" again.', 'SIGN_IN_EXPIRED', 401);
  return refuse('Google Drive refused ' + what + ' (' + res.status + msg + ').', 'DRIVE_REFUSED', res.status);
}

// ── the folder ───────────────────────────────────────────────────────────

/** This app's folder in the person's My Drive — found, or made the first time. */
var _folders = new Map();
async function folderId(login, token) {
  var name = folderNameOf(login);
  var cacheKey = login.refreshToken + '|' + name;
  if (_folders.has(cacheKey)) return _folders.get(cacheKey);
  var q = "name = '" + name.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
  var found = await fetch(API + '/drive/v3/files?spaces=drive&fields=files(id,name)&q=' + encodeURIComponent(q), {
    headers: { authorization: 'Bearer ' + token }
  });
  if (!found.ok) throw await driveError(found, 'the folder search');
  var files = ((await found.json()) || {}).files || [];
  var id = files.length ? files[0].id : null;
  if (!id) {
    var made = await fetch(API + '/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ name: name, mimeType: 'application/vnd.google-apps.folder' })
    });
    if (!made.ok) throw await driveError(made, 'making the folder');
    id = (await made.json()).id;
  }
  _folders.set(cacheKey, id);
  return id;
}

// ── uploading and playing ────────────────────────────────────────────────

/**
 * One file from this company's data folder into the app's Drive folder —
 * Google's resumable upload, in pieces. → { id, name, webViewLink }
 */
async function upload(login, opts) {
  var file = dataDir.resolve(opts.filePath, 'The file to upload');
  var size = fs.statSync(file).size;
  var token = await accessToken(login);
  var parent = await folderId(login, token);
  var start = await fetch(API + '/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': 'application/json; charset=UTF-8',
      'x-upload-content-type': opts.contentType || 'application/octet-stream',
      'x-upload-content-length': String(size)
    },
    body: JSON.stringify({ name: opts.name, parents: [parent] })
  });
  if (!start.ok) throw await driveError(start, 'the upload');
  var session = start.headers.get('location');
  if (!session) throw refuse('Google Drive gave no upload address.', 'DRIVE_REFUSED', 502);

  var fd = fs.openSync(file, 'r');
  try {
    var sent = 0;
    while (true) {
      var len = Math.min(PIECE, size - sent);
      var buf = Buffer.alloc(len);
      if (len) fs.readSync(fd, buf, 0, len, sent);
      var res = await fetch(session, {
        method: 'PUT',
        headers: { 'content-length': String(len), 'content-range': len ? 'bytes ' + sent + '-' + (sent + len - 1) + '/' + size : 'bytes */' + size },
        body: buf
      });
      if (res.status === 200 || res.status === 201) return await res.json();
      if (res.status !== 308) throw await driveError(res, 'the upload');
      var got = res.headers.get('range');   // "bytes=0-N": what Google has
      sent = got ? Number(got.split('-')[1]) + 1 : sent + len;
    }
  } finally { fs.closeSync(fd); }
}

/** A stored file's bytes, as Google answers them (Range passed through). → fetch Response */
async function download(login, fileId, range) {
  var token = await accessToken(login);
  var headers = { authorization: 'Bearer ' + token };
  if (range && /^bytes=\d*-\d*$/.test(range)) headers.range = range;
  var res = await fetch(API + '/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media', { headers: headers });
  if (!res.ok && res.status !== 206) throw await driveError(res, 'the recording');
  return res;
}

// ── the connection type ──────────────────────────────────────────────────

var type = {
  name: TYPE,
  label: 'Google Drive (sign in with Google)',
  description: 'Save recordings in your own Google Drive — a personal Gmail works. Paste an OAuth client\'s ID and secret, save, then press "Sign in with Google" on this page.',
  fields: [
    { name: 'clientId', label: 'OAuth client ID', required: true, placeholder: '….apps.googleusercontent.com',
      help: 'Google Cloud → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application. Add this redirect address to it: ' + redirectUri() },
    { name: 'clientSecret', label: 'OAuth client secret', kind: 'secret', required: true,
      help: 'Shown next to the client ID in Google Cloud.' },
    { name: 'folderName', label: 'Folder name', placeholder: DEFAULT_FOLDER,
      help: 'The app makes this folder in your My Drive and saves every recording there. Empty means "' + DEFAULT_FOLDER + '".' },
    { name: 'refreshToken', label: 'Google sign-in', kind: 'secret',
      help: 'Filled in by "Sign in with Google" on this page — leave it empty.' },
    { name: 'account', label: 'Signed in as',
      help: 'Filled in by "Sign in with Google" — leave it empty.' }
  ],

  check: function(login) {
    login.clientId = String(login.clientId || '').trim();
    if (!/\.apps\.googleusercontent\.com$/.test(login.clientId)) throw refuse('That is not an OAuth client ID — it ends in .apps.googleusercontent.com.', 'CLIENT_INVALID');
    login.folderName = String(login.folderName || '').trim();
    return login;
  },

  summary: function(login) {
    return (login.refreshToken ? 'Signed in as ' + (login.account || 'a Google account') : 'Not signed in yet') + ' · folder "' + folderNameOf(login) + '"';
  },
  hint: function(login) { return login.refreshToken ? '' : 'Press "Sign in with Google" for this connection.'; },

  toConnection: function(login) { return login; },

  // Signs in, then finds (or makes) the folder: says where files will go.
  test: async function(login) {
    var token = await accessToken(login);
    await folderId(login, token);
    return 'Signed in as ' + (login.account || 'your Google account') + ' — recordings go to "' + folderNameOf(login) + '" in My Drive.';
  }
};

module.exports = {
  TYPE: TYPE,
  type: type,
  redirectUri: redirectUri,
  authUrl: authUrl,
  exchangeCode: exchangeCode,
  upload: upload,
  download: download
};
