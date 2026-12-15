// SENDING MAIL TO A CANDIDATE — from the candidate list's "…" on each row.
//
// Approved by the person on 2026-12-15 as the only code behind "Send Mail":
// xeplr lets a list row carry a button only when a function gives the list
// its rows, and a button only does something through a registered function.
// Everything else is xeplr's own:
//   - the list and its "…" menu: the "candidate_list" screen (rowsFrom, rowMenu)
//   - the popup asking the purpose, date, time, place: the button's ask.fields
//   - the emails: designed in xeplr's email format (api/emails/*.email.json),
//     drawn by @xeplr/ui-factory's emailHtml / fillEmail
//   - sending: @xeplr/actions' email-send, over the mail server set in
//     App settings (SMTP_*) — no login is written here
//   - the history: rows of the "candidate_email" form, shown on the candidate's page
//
// Nothing is sent when a Result is saved: only a press of Send / Resend Mail sends.

var { register, runAction, builtins } = require('@xeplr/actions');
var factory = require('@xeplr/factory');
var interviews = require('../../interviews');

var STATUS_TEXT = { invited: 'Invited', started: 'Recording now', completed: 'Completed', ended_early: 'Ended early', expired: 'Link expired' };
var STORAGE_TEXT = { none: '', pending: 'Waiting to send', sending: 'Sending', stored: 'Stored', failed: 'Failed — retry' };
// var RESULT_TEXT = { pending: 'Pending', selected: 'Selected', rejected: 'Rejected', on_hold: 'On hold', next_round: 'Next round' };
var RESULT_TEXT = { pending: 'Pending', selected: 'Selected', rejected: 'Rejected', on_hold: 'On Hold', next_round: 'Next Round' };
// The colour of the Result cell (xeplr tones).
var RESULT_TONE = { pending: 'muted', selected: 'success', rejected: 'danger', on_hold: 'warning', next_round: 'success' };
var ROUND_TEXT = { first: 'First Round', second: 'Second Round', final: 'Final Round', face_to_face: 'Face-to-face' };

// What the result email says, by the candidate's Result.
var RESULT_MESSAGE = {
  selected: 'We are delighted to inform you that you have been selected. Our team will contact you shortly with the next steps.',
  rejected: 'After careful consideration, we regret to inform you that we will not be moving forward with your application at this time. We wish you all the best in your career.',
  on_hold: 'Your application is currently on hold. We will get back to you as soon as we have an update.',
  next_round: 'We are pleased to inform you that you have been shortlisted for the next round. We will share its details with you soon.'
};

var PURPOSES = [
  { value: 'invitation', label: 'Interview invitation' },
  { value: 'resend', label: 'Send the interview invitation again' },
  { value: 'next_round', label: 'Next interview round' },
  { value: 'face_to_face', label: 'Face-to-face interview at the office' },
  { value: 'result', label: 'Result (by the candidate\'s Result)' }
];

function day(d) {
  var t = new Date(d);
  return isNaN(t) ? '' : t.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** The date the popup gave ("YYYY-MM-DD") with the time typed, as one moment — or the day alone. */
function meetingAt(date, time) {
  if (!date) return null;
  var withTime = time ? new Date(date + ' ' + time) : null;
  return withTime && !isNaN(withTime) ? withTime : new Date(date + 'T00:00:00');
}

var designs = {};
function design(name) {
  if (!designs[name]) designs[name] = require('../../emails/' + name + '.email.json');
  return designs[name];
}

/** One recipient's copy of a design: { subject, html, text }. */
async function made(name, values) {
  var m = await import('@xeplr/ui-factory/model');
  return m.fillEmail(m.emailHtml(design(name)), values);
}

// ── the list: the candidates, with their mail count ──────────────────────

register({
  name: 'candidateRows',
  event: 'listRows',
  description: 'The company\'s candidates for the candidate list, with their result and how many mails were sent — so each row can offer Send Mail or Resend Mail.',
  execute: async function(ctx) {
    var q = String((ctx.query && ctx.query.q) || '').trim().toLowerCase();
    var rows = await factory.table('candidates').orderBy('recordCreatedDate', 'desc');
    var names = {};
    (await factory.table('interviews').select('id', 'name')).forEach(function(i) { names[i.id] = i.name; });
    var out = rows.map(function(c) {
      var sent = Number(c.mailsSent) || 0;
      return {
        id: c.id,
        name: c.name,
        email: c.email,
        interviewId: names[c.interviewId] || '',
        status: c.status, statusText: STATUS_TEXT[c.status] || c.status || '',
// result: c.result || '', resultText: RESULT_TEXT[c.result] || '',
        result: c.result || 'pending', resultText: RESULT_TEXT[c.result || 'pending'], resultTone: RESULT_TONE[c.result || 'pending'],
        round: c.round || '', roundText: ROUND_TEXT[c.round] || names[c.interviewId] || '',
        storageStatus: c.storageStatus, recordingText: STORAGE_TEXT[c.storageStatus] || '',
        // mailsSent: sent, mailsText: sent ? (sent === 1 ? 'Sent once' : 'Sent ' + sent + ' times') : 'Not sent'
        mailsSent: sent, mailsText: sent ? 'Sent (' + sent + ')' : 'Not sent'
      };
    });
    if (q) {
      out = out.filter(function(r) {
        return [r.name, r.email, r.interviewId, r.statusText, r.resultText].join(' ').toLowerCase().indexOf(q) !== -1;
      });
    }
    return { rows: out };
  }
});

// ── the button: Send Mail / Resend Mail ──────────────────────────────────

register({
  name: 'candidateMail',
  event: 'button',
  description: 'Emails the candidate: the interview invitation, the invitation again, a next round or face-to-face interview with its date, time and place, or their result. Kept in the candidate\'s email history.',
  inputSchema: [
    { name: 'purpose', type: 'string', required: true, options: PURPOSES },
    { name: 'date', type: 'string' },
    { name: 'time', type: 'string' },
    { name: 'location', type: 'string' },
    { name: 'instructions', type: 'string' },
    { name: 'mode', type: 'string', options: [{ value: 'online', label: 'Online (video call)' }, { value: 'office', label: 'At the office' }] },
    { name: 'nextRound', type: 'string', options: [{ value: 'second', label: 'Second Round' }, { value: 'final', label: 'Final Round' }] }
  ],
  execute: async function(o) {
    var input = o.input;
    var system = o.system;
    var c = await interviews.candidateById(system.id);
    if (!c) system.reject('This candidate no longer exists');
    if (!c.email) system.reject('This candidate has no email address');
    var purpose = input.purpose;
    var trim = function(v, n) { return String(v || '').trim().slice(0, n); };
    var location = trim(input.location, 300);
    var instructions = trim(input.instructions, 2000);
    var when = meetingAt(input.date, trim(input.time, 40));
    var mail;

    if (purpose === 'invitation' || purpose === 'resend') {
      var interview = await interviews.interviewById(c.interviewId);
      var state = interviews.linkState(c, interview);
      if (state === 'closed') system.reject('The interview is closed — open it first');
      if (state !== 'open') system.reject('Their link can no longer be used (' + state + ') — give them a new link on their page first');
      mail = await made('interview-invitation', {
        name: c.name, link: interviews.linkFor(c), validUntil: c.expiresAt ? day(c.expiresAt) : 'further notice'
      });
    } else if (purpose === 'next_round' || purpose === 'face_to_face') {
      if (!input.date) system.reject('Enter the interview date', { field: 'date' });
      if (purpose === 'face_to_face' && !location) system.reject('Enter the office address', { field: 'location' });
      var f2f = purpose === 'face_to_face';
      mail = await made('interview-next-step', {
        name: c.name,
        title: f2f ? 'Face-to-Face Interview Invitation' : 'Next Round Interview',
        message: f2f
          ? 'Congratulations! We would like to invite you for a face-to-face interview at our office.'
          : 'Congratulations! We are pleased to inform you that you have been shortlisted for the next round of our hiring process.',
        when: day(when) + (input.time ? ' at ' + trim(input.time, 40) : ''),
        mode: f2f || input.mode === 'office' ? 'At the office' : input.mode === 'online' ? 'Online (video call)' : 'We will confirm it with you',
        location: location || 'We will share it with you before the interview',
        instructions: instructions || 'None'
      });
    } else if (purpose === 'result') {
      if (!RESULT_MESSAGE[c.result]) system.reject('Choose a Result on their page first (Selected, Rejected, On hold or Next round)');
      mail = await made('interview-result', { name: c.name, message: RESULT_MESSAGE[c.result] });
    } else {
      system.reject('Choose what the mail is for', { field: 'purpose' });
    }

    // The install's own mail server (App settings); without it nothing can go out.
    var provider = String(process.env.EMAIL_PROVIDER || 'smtp').toLowerCase();
    if (provider === 'smtp' && !(process.env.SMTP_HOST && process.env.SMTP_FROM)) {
      system.reject('Email is not set up yet — a Super Admin fills in the mail server in App settings');
    }
    try {
      // The system sender takes html only (no plain-text part).
      await runAction(builtins.sendEmail, { to: [c.email], subject: mail.subject, html: mail.html });
    } catch (err) {
      system.reject('The mail could not be sent: ' + (err && err.message || 'unknown error'));
    }

    await factory.table('candidate_emails', { user: system.user }).insert({
      candidateId: c.id, purpose: purpose, sentAt: new Date(), sentTo: c.email,
      meetingAt: purpose === 'next_round' || purpose === 'face_to_face' ? when : null,
      location: location || null, instructions: instructions || null
    });
    // await system.db('candidates').where({ id: c.id }).update({ mailsSent: (Number(c.mailsSent) || 0) + 1, recordModifiedDate: new Date() });
    var change = { mailsSent: (Number(c.mailsSent) || 0) + 1, recordModifiedDate: new Date() };
    // A next round sent moves the candidate to that round; face-to-face is a round of its own.
    if (purpose === 'next_round' && (input.nextRound === 'second' || input.nextRound === 'final')) change.round = input.nextRound;
    if (purpose === 'face_to_face') change.round = 'face_to_face';
    await system.db('candidates').where({ id: c.id }).update(change);
    var label = PURPOSES.filter(function(p) { return p.value === purpose; })[0].label;
    await interviews.addEvent(c.id, 'mail-sent', null, { by: system.user && (system.user.name || system.user.email) || '', what: label });
    return { message: label + ' sent to ' + c.email + '.' };
  }
});
