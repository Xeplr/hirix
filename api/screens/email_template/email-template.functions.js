// The Email templates list (screen email_template_list): the emails this app
// sends, each with whose wording it is now — the company's own copy, or the
// one every company starts from (migrations-email/). A row opens the email
// designer on that template (ui/src/pages/EmailTemplate.jsx), where saving
// makes the company's own copy (@xeplr/email 1.3) and leaves the default as
// it is for everyone else.
var { register } = require('@xeplr/actions');
var email = require('@xeplr/email');

function when(d) {
  return d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

register({
  name: 'emailTemplateRows',
  event: 'listRows',
  description: 'The emails this app sends, with whether the company has its own wording or uses the default; a row opens the email designer.',
  execute: async function(ctx) {
    var company = ctx.tenant && ctx.tenant.mtId1;
    if (!company) ctx.reject('Choose a company first');
    var store = await email.initTemplates();   // started at boot; this hands back the store
    var rows = await store.list(company);
    return {
      rows: rows.map(function(t) {
        var own = t.mtId1 === company;
        return {
          id: t.id,
          name: t.name,
          description: t.description || '',
          subject: t.subject,
          whose: own ? 'own' : 'default',
          whoseText: own ? 'Your own' : 'The default',
          whoseTone: own ? 'success' : 'muted',
          changedAt: t.recordModifiedDate || t.recordCreatedDate,
          changedText: own ? when(t.recordModifiedDate || t.recordCreatedDate) : '',
          link: '/email-templates/' + encodeURIComponent(t.name)
        };
      })
    };
  }
});

// ── which email an interview sends, and making more of them ──────────────
//
// An interview picks its INVITATION EMAIL from this company's templates (the
// interview form's "Invitation email", a dropdown whose options this function
// works out — @xeplr/factory "fieldOptions"; empty = "Interview invitation").
// More emails are made from an existing one: "Make a copy…" on its row; a
// company's own email can be removed (its own copy of a default brings the
// default back).

var DEFAULT_INVITATION = 'Interview invitation';

async function storeAndCompany(ctx) {
  var company = ctx.tenant && ctx.tenant.mtId1;
  if (!company) ctx.reject('Choose a company first');
  return { store: await email.initTemplates(), company: company };
}

register({
  name: 'emailTemplateOptions',
  event: 'fieldOptions',
  description: 'This company\'s email templates — its own and the ones every company starts from — for an interview\'s "Invitation email".',
  execute: async function(ctx) {
    var s = await storeAndCompany(ctx);
    return (await s.store.list(s.company)).map(function(t) { return { id: t.name, name: t.name }; });
  }
});

register({
  name: 'copyEmailTemplate',
  event: 'button',
  description: 'Makes a new email of this company, starting from this one, under the name given.',
  inputSchema: [{ name: 'newName', type: 'string', required: true }],
  execute: async function(o) {
    var system = o.system;
    var s = await storeAndCompany(system);
    var name = String(o.input.newName || '').replace(/\s+/g, ' ').trim();
    if (!name) system.reject('Give the new email a name', { field: 'newName' });
    if (name.length > 120) system.reject('At most 120 characters', { field: 'newName' });
    if (await s.store.get(name, s.company)) system.reject('There is already an email called "' + name + '"', { field: 'newName' });
    var from = await s.store.get(system.record.name, s.company);
    if (!from || !from.document) system.reject('"' + system.record.name + '" cannot be copied');
    var document = Object.assign({}, from.document, { name: name });
    await s.store.save({ name: name, description: 'Started from "' + from.name + '"', document: document, mtId1: s.company }, system.user && system.user.id);
    return { message: '"' + name + '" is made — open it from the list to change what it says, then pick it on an interview.' };
  }
});

register({
  name: 'removeEmailTemplate',
  event: 'button',
  description: 'Removes this company\'s own email. Its own copy of a default brings the default back; an email an interview still sends is kept until another is picked there.',
  execute: async function(o) {
    var system = o.system;
    var s = await storeAndCompany(system);
    var row = await s.store.byId(system.record.id);
    if (!row || !row.isActive || s.store.relation(row, { mtId1: s.company }) !== 'own') system.reject('Only your company\'s own emails can be removed');
    var hasDefault = await s.store.get(row.name, null);
    if (!hasDefault || hasDefault.id === row.id) {
      var using = await system.db('interviews').where({ invitationEmail: row.name }).select('name');
      if (using.length) system.reject('"' + row.name + '" is the invitation of ' + using.map(function(i) { return '"' + i.name + '"'; }).join(', ') + ' — pick another email there first');
    }
    await s.store.remove(row.id, system.user && system.user.id);
    return { message: hasDefault && hasDefault.id !== row.id ? 'Your wording of "' + row.name + '" is removed — the default is used again.' : '"' + row.name + '" is removed.' };
  }
});

module.exports = { DEFAULT_INVITATION: DEFAULT_INVITATION };
