// SUPERSEDED (2026-12-14): moved into xeplr as @xeplr/actions
// builtins.drivePersonalUpload (lib/builtins/file/drive-personal-upload.js).
// No longer registered (functions/index.js); kept aside, not deleted.
//
// drive-personal-upload action: one file from this company's data folder into
// the app's own folder in a PERSON'S My Drive ("Google Drive (sign in with
// Google)" connection, api/interviews/googleDrivePersonal.js).
//
// A @xeplr/actions action, shaped like the built-in `drive-upload`
// (node_modules/@xeplr/actions/lib/builtins/file/drive-upload.js), registered
// in functions/index.js and run with actions.runAction — the same way the
// recordings use `s3-upload` and `drive-upload` (interviews/index.js).
// `drive-upload` signs in with a service account key and writes to a SHARED
// drive; this one signs in as the person (OAuth, drive.file scope: the app
// sees only the files it made) and writes to their own My Drive. Files stay
// PRIVATE — no "anyone with the link" permission is ever added.
//
// The connection: { clientId, clientSecret, refreshToken, folderName? } — a
// saved connection (connectionInfoId), resolved by the host; never typed in.

var fs = require('fs');
var path = require('path');
var { dataDir } = require('@xeplr/db');
var drive = require('../interviews/googleDrivePersonal');

module.exports = {
  name: 'drive-personal-upload',
  // It writes, so it is never previewed.
  example: { id: '1AbCdEfGhIjKlMnOpQrStUvWxYz', name: 'backend-engineer-first-round — anuradha-singh.webm', bytes: 7116119, webViewLink: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view', deleted: false },
  description: 'Upload one file from this company\'s data folder to the app\'s own folder in a person\'s My Drive, signed in with Google (drive.file); resumable, in pieces; the file stays private. Returns { id, name, bytes, webViewLink, deleted }.',
  requires: [],

  inputSchema: [
    { name: 'connection', type: 'object', required: true, order: 1,
      description: '{ clientId, clientSecret, refreshToken, folderName } — a "Google Drive (sign in with Google)" connection (connectionInfoId), resolved by the host.' },
    { name: 'filePath', type: 'string', required: true, order: 2,
      description: 'The file, in this company\'s data folder, e.g. {steps.record.filePath}.' },
    { name: 'name', type: 'string', order: 3,
      description: 'The file\'s name in Drive. Default: its own name.' },
    { name: 'deleteAfter', type: 'boolean', default: false, order: 4,
      description: 'Delete the local file once it is uploaded.' },
    { name: 'contentType', type: 'string', order: 5, group: 'Upload options',
      description: 'Default: application/octet-stream.' }
  ],
  outputSchema: [
    { name: 'id', type: 'string' }, { name: 'name', type: 'string' },
    { name: 'bytes', type: 'number' }, { name: 'webViewLink', type: 'string' }, { name: 'deleted', type: 'boolean' }
  ],

  execute: async function(ctx) {
    var input = ctx.input || {};
    var conn = input.connection || {};
    if (!conn.refreshToken) {
      var e = new Error('drive-personal-upload: this connection is not signed in yet — press "Sign in with Google" on Settings → Connections.');
      e.code = 'NOT_SIGNED_IN';
      throw e;
    }
    // In this company's data folder only (refuses a path outside it).
    var file = dataDir.resolve(input.filePath, 'The file to upload');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      var m = new Error('drive-personal-upload: "' + input.filePath + '" is not a file that exists.');
      m.code = 'FILE_NOT_FOUND';
      throw m;
    }
    var bytes = fs.statSync(file).size;
    var name = (String(input.name || '').trim() || path.basename(file)).replace(/[\\/]+/g, '_').slice(0, 255);

    var made = await drive.upload(conn, { filePath: input.filePath, name: name, contentType: input.contentType });

    var deleted = false;
    if (input.deleteAfter === true) { fs.unlinkSync(file); deleted = true; }
    return { id: made.id || null, name: made.name || name, bytes: bytes, webViewLink: made.webViewLink || null, deleted: deleted };
  }
};
