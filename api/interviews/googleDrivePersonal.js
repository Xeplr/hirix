// GOOGLE DRIVE, SIGNED IN AS A PERSON — "Google Drive (sign in with Google)".
//
// MOVED INTO XEPLR (2026-12-14, the person: "move it completely to the xeplr
// Google action without breaking the legacy"):
//   - the connection type → @xeplr/connections built-in 'google_drive_personal'
//     (lib/types/googleDrivePersonal.js), off by default, switched on here;
//   - signing in, the folder, uploading and playing → @xeplr/actions built-in
//     drivePersonalUpload (lib/builtins/file/drive-personal-upload.js: the
//     action itself, plus authUrl, exchangeCode, download, checkFolder).
// Until those are in released packages they come from
// api/patches/@xeplr+actions+*.patch and @xeplr+connections+*.patch
// (postinstall: patch-package).
//
// What stays HERE is only this app's part: the address Google sends the
// person back to (routes/googleDrive.js), the default folder "Hirix
// Recordings", and the same names the routes already call (TYPE, type,
// redirectUri, authUrl, exchangeCode, upload, download) — so nothing that
// uses this file changes.
//
// The code before the move: googleDrivePersonal.legacy.js (kept aside, not used).

var actions = require('@xeplr/actions');

var TYPE = 'google_drive_personal';
var DEFAULT_FOLDER = 'Hirix Recordings';

/** xeplr's Google Drive (sign in) action: the upload, and its sign-in / download helpers. */
function drive() {
  return actions.builtins.drivePersonalUpload;
}

/** Where Google sends the person back after "Allow" — the app's own address. */
function redirectUri() {
  var base = String(process.env.INTERVIEW_LINK_URL || '');
  var origin;
  try { origin = new URL(base).origin; } catch (_) { origin = ''; }
  return origin + '/api/google-drive-callback';
}

// xeplr's connection type, with this app's address and folder.
var type = require('@xeplr/connections').types.builtIn(TYPE).configure({
  redirectUri: redirectUri,
  defaultFolder: DEFAULT_FOLDER
});

/** The login with its folder name always set (empty → "Hirix Recordings"). */
function withFolder(login) {
  return type.toConnection(login || {});
}

/** The Google page that asks the person to allow this app. */
function authUrl(login, state) {
  return drive().authUrl(login, { redirectUri: redirectUri(), state: state });
}

/** "Allow" → the code Google sent back → { refreshToken, account }. */
function exchangeCode(login, code) {
  return drive().exchangeCode(login, { code: code, redirectUri: redirectUri() });
}

/** One file from this company's data folder into the app's Drive folder. → { id, name, webViewLink } */
async function upload(login, opts) {
  var o = opts || {};
  var got = await actions.runAction(drive(), { connection: withFolder(login), filePath: o.filePath, name: o.name, contentType: o.contentType });
  if (got.status !== 'success') throw got.error || new Error('Google Drive refused the upload.');
  return got.output;
}

/** A stored file's bytes, as Google answers them (Range passed through). → fetch Response */
function download(login, fileId, range) {
  return drive().download(withFolder(login), fileId, { range: range });
}

module.exports = {
  TYPE: TYPE,
  type: type,
  redirectUri: redirectUri,
  authUrl: authUrl,
  exchangeCode: exchangeCode,
  upload: upload,
  download: download
};
