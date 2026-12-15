// Functions for "my_interview_list" — the candidate's own list (the
// Candidate role's API). Loaded by functions/index.js.
//
// The ONE read across companies in this app, on purpose: a candidate belongs
// to no company, and the interviews they were invited to are in the
// companies that invited them. What makes it safe is the filter — the
// caller's own email, which sign-up proved (an account is activated from its
// email) — and that it answers no more than a candidate's own link would
// show: the interview's name, the company's, where the link stands.

var { register } = require('@xeplr/actions');
var interviews = require('../../interviews');

var STATE = {
  open: { text: 'Ready to start', tone: 'accent' },
  started: { text: 'Started', tone: 'warning' },
  done: { text: 'Done', tone: 'success' },
  expired: { text: 'Link expired', tone: 'muted' },
  closed: { text: 'Closed', tone: 'muted' }
};

function day(at) {
  if (!at) return '';
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

register({
  name: 'myInterviews',
  event: 'listRows',
  description: 'The interviews the signed-in person was invited to, in every company, matched by their email — each with its link while it can be used.',
  execute: async function(ctx) {
    var email = String((ctx.user && ctx.user.email) || '').trim().toLowerCase();
    if (!email) return { rows: [], counts: { open: 0, all: 0 } };
    var k = ctx.knex;
//     var found = await k('candidates as c')
//       .join('interviews as i', 'i.id', 'c.interviewId')
//       .leftJoin('companies as co', 'co.id', 'c.mtId1')
//       .whereRaw('lower(c.email) = ?', [email])
//       .where('c.isActive', true)
//       .orderBy('c.recordCreatedDate', 'desc')
//       .limit(200)
//       .select('c.id', 'c.token', 'c.status', 'c.expiresAt', 'i.name as interview', 'i.status as interviewStatus', 'co.name as company');
    // Every round sent to this email (interview_invites), each with its own link.
    var found = await k('interview_invites as v')
      .join('candidates as c', function() { this.on('c.id', 'v.candidateId').andOn('c.mtId1', 'v.mtId1'); })
      .join('interviews as i', 'i.id', 'v.interviewId')
      .leftJoin('companies as co', 'co.id', 'v.mtId1')
      .whereRaw('lower(c.email) = ?', [email])
      .where('v.isActive', true)
      .where('c.isActive', true)
      .orderBy('v.recordCreatedDate', 'desc')
      .limit(200)
      .select('v.id', 'v.token', 'v.status', 'v.expiresAt', 'i.name as interview', 'i.status as interviewStatus', 'co.name as company');
    var all = found.map(function(r) {
      var state = interviews.linkState({ status: r.status, expiresAt: r.expiresAt }, { status: r.interviewStatus });
      var s = STATE[state] || STATE.closed;
      return {
        id: r.id,
        interview: r.interview,
        company: r.company || '',
        state: state,
        stateText: s.text,
        tone: s.tone,
        expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : '',
        expiresText: state === 'open' ? day(r.expiresAt) : '',
        // Only while it can be used: a used or expired link opens nothing.
        link: state === 'open' ? interviews.linkFor(r) : ''
      };
    });
    var open = all.filter(function(r) { return r.state === 'open'; });
    return { rows: ctx.query && ctx.query.filter === 'all' ? all : open, counts: { open: open.length, all: all.length } };
  }
});
