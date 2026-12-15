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
