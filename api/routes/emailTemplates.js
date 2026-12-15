// EMAIL TEMPLATES — @xeplr/email's routes (list, one, save, remove, preview),
// mounted at /api/email (app.js) for the Email templates page and its email
// designer (ui/src/pages/EmailTemplates.jsx, EmailTemplate.jsx).
//
// Every route checks its own permission (requireApi, @xeplr/email's
// migrations-auth: admins; Recruiter in migrations-auth/0020) and is always
// ONE company's: its templates are that company's copies, else the ones every
// company starts from (migrations-email/). Saving never changes those — the
// company gets its own copy (@xeplr/email 1.3). A request naming no company is
// refused (memberGate lets an absent header through), so nobody, Super Admin
// included, edits the defaults here: they come from migrations-email/.
var email = require('@xeplr/email');
var { requireApi } = require('@xeplr/base-apis');
var { getMtContext } = require('@xeplr/db');

function oneCompany(req, res, next) {
  if (getMtContext().mtId1) return next();
  res.status(400).json({ code: 'NO_COMPANY', message: 'Choose a company first.' });
}

/** { router, catalog } for createApp's routes, behind the app's member gate. */
function emailTemplates(memberGate) {
  return {
    router: [memberGate, oneCompany, email.templatesRouter({
      requireApi: requireApi,
      owner: function() { return { mtId1: getMtContext().mtId1 }; }
    })],
    catalog: email.templatesCatalog
  };
}

module.exports = emailTemplates;
