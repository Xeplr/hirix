// Functions for interview records — the code the "interview_edit" screen's
// events run (interview-edit.screen.json → "events"). Loaded by functions/index.js.

var { register } = require('@xeplr/actions');

// factory.table(name): another table, this company's rows only (ctx.db() in a
// screen event is this form's own table).
var factory = require('@xeplr/factory');

// Where recordings may go: an S3 bucket, a shared-drive folder (a service
// account), or a person's own Google Drive they signed in to (Gmail works).
var STORAGE_TYPES = ['s3', 'google_drive', 'google_drive_account'];

register({
  name: 'checkInterview',
  event: 'beforeSave',
  description: 'Tidies an interview\'s name and checks "Store recordings in" is an S3 bucket or a Google Drive (a shared-drive folder, or one signed in to) that still exists.',
  execute: async function(ctx) {
    var name = String(ctx.values.name || '').replace(/\s+/g, ' ').trim();
    if (!name) ctx.reject('An interview needs a name', { field: 'name' });
    var storage = await factory.table('connection_info').where({ id: ctx.values.storageId, isActive: true }).first('connectionType', 'label');
    if (!storage) ctx.reject('Pick where recordings go — add an S3 bucket or a Google Drive in Settings → Connections first', { field: 'storageId' });
    if (STORAGE_TYPES.indexOf(storage.connectionType) === -1) {
      ctx.reject('"' + storage.label + '" is not an S3 bucket or a Google Drive', { field: 'storageId' });
    }
    return Object.assign({}, ctx.values, { name: name });
  }
});
