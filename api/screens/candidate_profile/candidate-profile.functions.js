// Functions for candidate profile records — the code the "candidate_profile_edit" screen's events run.
//
// Each is registered with @xeplr/actions under the EVENT it is for, and runs
// once the screen NAMES it — in candidate-profile-edit.screen.json's "events", or in the
// designer (Configure UI → Flows → a step → Events). A screen naming a function
// nobody registered is refused when it is published, so register first.
//
// Load this file once at startup, before the screens: require it from the
// app's functions/index.js.
//
//   event          runs                                   return
//   beforeLoad     before records are read                nothing, or a narrower ctx.query
//   beforeSave     before a record is written             the values to save
//   afterSave      once it is saved                       (ignored)
//   beforeDelete   before a delete                        nothing
//   onError        when load / save / delete failed       (ignored)
//
// ctx: op, screenKey, screen, table, id, isNew (save), many (get), input (what the
//      UI sent, read-only), values (save), previous (save / delete: the row
//      before), result (afterSave), error (onError), query (beforeLoad), user,
//      tenant, knex, db() (this form's table, scoped), reject(message, { field })

var { register } = require('@xeplr/actions');

// register({
//   name: 'candidate_profileBeforeSave',
//   event: 'beforeSave',
//   description: 'What it checks or changes, in one sentence — the designer shows it.',
//   execute: function(ctx) {
//     // ctx.reject('Explain what is wrong', { field: 'someField' })
//     return ctx.values;
//   }
// });

// THE CANDIDATE'S OWN DETAILS, FROM THEIR INTERVIEW LINK (2026-12-15).
// The link's form is saved through @xeplr/factory's own router, mounted for
// that link (routes/candidateForm.js): its gate puts the link's candidate on
// ctx.user ({ candidateLink: true, candidateId }). Here the browser is not
// trusted: the record is ALWAYS tied to that candidate, and one candidate
// sends their details once.
register({
  name: 'ownCandidateProfile',
  event: 'beforeSave',
  description: 'From an interview link: ties the details to that link\'s candidate and lets them be sent only once.',
  execute: async function(ctx) {
    var user = ctx.user || {};
    var values = Object.assign({}, ctx.values);
    if (user.candidateLink) {
      if (!ctx.isNew) ctx.reject('Your details were already sent.');
      var already = await ctx.db().where({ candidateId: user.candidateId }).first('id');
      if (already) ctx.reject('Your details were already sent.');
      values.candidateId = user.candidateId;
      // Who the link was sent to, never what the browser says: the name and
      // email come from the link (the form hides them — they were given).
      values.email = user.email || values.email;
      values.fullName = values.fullName || user.name;
    } else if (!values.candidateId) {
      ctx.reject('Pick the candidate these details belong to.', { field: 'candidateId' });
    }
    values.fullName = String(values.fullName || '').replace(/\s+/g, ' ').trim();
    if (!values.fullName) ctx.reject('Enter your full name.', { field: 'fullName' });
    return values;
  }
});
