// GOOGLE DRIVE — a saved connection type (Settings → Connections → Add
// connection → Google Drive). The upload itself is @xeplr/actions'
// `drive-upload` step (actions.builtins.driveUpload); this file only says what
// the connection form asks and how Test checks it (driveUpload.checkFolder —
// signs in and opens the folder, writes nothing).
//
// A service account has NO storage of its own, so it can only write into a
// SHARED DRIVE (Google Workspace) it is a member of.
//
// How a person sets it up (the form says it in these words):
//   1. In Google Cloud: IAM → Service accounts → make one → Keys → Add key →
//      JSON. Turn on the Google Drive API for that project.
//   2. In Google Drive: open the shared drive → Manage members → add the
//      service account's address (name@project.iam.gserviceaccount.com) as
//      Content manager.
//   3. Make (or pick) a folder in that shared drive, and paste its link here.
//
// Saved login: { key: <the key file>, folder: <folder id> } — exactly the
// `connection` drive-upload takes.
//
// Added to @xeplr/connections in bin/www: configure({ add: [googleDrive.type] }).
// Candidate to move into @xeplr/connections' own types once a second app needs it.

var driveUpload = require('@xeplr/actions').builtins.driveUpload;

function refuse(message, code) {
  var err = new Error(message);
  err.code = code || 'CONNECTION_INVALID';
  err.status = 400;
  return err;
}

function keyOf(value) {
  var key = value;
  if (typeof key === 'string') {
    try { key = JSON.parse(key); } catch (e) { key = null; }
  }
  if (!key || typeof key !== 'object' || key.type !== 'service_account' || !key.client_email || !key.private_key) {
    throw refuse('That is not a service account key. Upload the JSON file Google gave you (Service accounts → Keys → Add key → JSON).', 'KEY_INVALID');
  }
  return key;
}

function folderIdOf(value) {
  try { return driveUpload.folderIdOf(value); } catch (e) {
    throw refuse('Paste the folder\'s link (https://drive.google.com/drive/folders/…) or its id.', 'FOLDER_INVALID');
  }
}

var type = {
  name: 'google_drive',
  label: 'Google Drive (shared drive)',
  description: 'Google Workspace: save files in a folder of a shared drive. Upload a Google service account key, then add it to the shared drive. For a Gmail account, use Google Drive (sign in).',
  fields: [
    { name: 'key', label: 'Key file', kind: 'file', accept: '.json', required: true,
      help: 'In Google Cloud: IAM → Service accounts → Keys → Add key → JSON. Upload the file it downloads. Turn on the Google Drive API for that project.' },
    { name: 'folder', label: 'Folder', required: true, placeholder: 'https://drive.google.com/drive/folders/…',
      help: 'A folder in a SHARED DRIVE. Add the key\'s address to that shared drive as Content manager.' }
  ],

  check: function(login) {
    login.key = keyOf(login.key);
    login.folder = folderIdOf(login.folder);
    return login;
  },

  summary: function(login) { return login.key.client_email + ' · folder ' + login.folder; },
  hint: function(login) { return 'Add ' + login.key.client_email + ' to the shared drive as Content manager.'; },

  // What drive-upload gets as its `connection`: the login as it is.
  toConnection: function(login) { return login; },

  // Signs in, then opens the folder: says whether files can go there.
  test: function(login, columns, opts) {
    return driveUpload.checkFolder(login, opts);
  }
};

module.exports = { type: type, folderIdOf: folderIdOf };
