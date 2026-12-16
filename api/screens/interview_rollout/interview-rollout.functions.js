// Functions for interview rollout records — the code the "interview_rollout_edit" screen's events run.
//
// Each is registered with @xeplr/actions under the EVENT it is for, and runs
// once the screen NAMES it — in interview-rollout-edit.screen.json's "events", or in the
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
//
// THE INTERVIEW ROLLOUT (2026-12-15): one interview (the template) sent to
// many candidates at once. Saving a NEW rollout is "Send":
//   prepareRollout (beforeSave) — checks the interview, its questions, the
//     candidates and that mail is set up; refuses changing one already sent.
//   sendRollout (afterSave) — for each candidate: the interview, a new
//     private link (token), the extra questions, then the invitation mail
//     (the interview's "Invitation email", else the "Interview invitation" template, @xeplr/email's store: the company's
//     own copy from Email templates, else the one every company starts from,
//     migrations-email/; sent with @xeplr/actions' sendEmail through the
//     install's mail server). Counts what went out.

var { register, runAction, builtins } = require('@xeplr/actions');
var factory = require('@xeplr/factory');
var interviews = require('../../interviews');

// register({
//   name: 'interview_rolloutBeforeSave',
//   event: 'beforeSave',
//   description: 'What it checks or changes, in one sentence — the designer shows it.',
//   execute: function(ctx) {
//     // ctx.reject('Explain what is wrong', { field: 'someField' })
//     return ctx.values;
//   }
// });

var email = require('@xeplr/email');

// WHICH EMAIL: the interview's "Invitation email" (a template of the store,
// Email templates), else "Interview invitation" — the company's own copy
// first, else the default (migrations-email/hirix_email_0001_interview_invitation.sql).
var DEFAULT_INVITATION = 'Interview invitation';
function invitationOf(interview) { return (interview && interview.invitationEmail) || DEFAULT_INVITATION; }

/** The company's name, for the template's {{companyName}}. */
async function companyName(knex, mtId1) {
  var row = mtId1 ? await knex('companies').where({ id: mtId1 }).first('name') : null;
  return (row && row.name) || 'The hiring team';
}

function idsOf(v) {
  if (Array.isArray(v)) return v.map(String).filter(Boolean);
  return String(v || '').split(',').map(function(s) { return s.trim(); }).filter(Boolean);
}

function day(d) {
  return d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'further notice';
}

function mailIsSetUp() {
  var provider = String(process.env.EMAIL_PROVIDER || 'smtp').toLowerCase();
  return provider !== 'smtp' || Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

register({
  name: 'prepareRollout',
  event: 'beforeSave',
  description: 'Before an interview rollout is sent: the interview is open and has questions, the candidates exist and none is recording, and mail is set up. A rollout already sent cannot be changed.',
  execute: async function(ctx) {
    if (!ctx.isNew) ctx.reject('This rollout was already sent — make a new rollout to send again');
    var v = Object.assign({}, ctx.values);

    var interview = await factory.table('interviews').where({ id: v.interviewId, isActive: true }).first();
    if (!interview) ctx.reject('Pick an interview', { field: 'interviewId' });
    if (interview.status !== 'open') ctx.reject('"' + interview.name + '" is closed — open it first', { field: 'interviewId' });
    var asked = await factory.table('interview_questions').where({ interviewId: interview.id, isActive: true }).count({ n: '*' }).first();
    if (!asked || Number(asked.n) === 0) ctx.reject('"' + interview.name + '" has no questions yet — add them first', { field: 'interviewId' });

    var ids = idsOf(v.candidateIds);
    if (!ids.length) ctx.reject('Pick at least one candidate', { field: 'candidateIds' });
    var found = await factory.table('candidates').whereIn('id', ids).where({ isActive: true });
    if (found.length !== ids.length) ctx.reject('A candidate you picked no longer exists — pick again', { field: 'candidateIds' });
//     var busy = found.filter(function(c) { return c.status === 'started'; }).map(function(c) { return c.name; });
    // Rounds (interview_invites): a candidate recording any earlier round right now waits.
    var recording = await factory.table('interview_invites').whereIn('candidateId', ids).where({ status: 'started', isActive: true }).select('candidateId');
    var busy = found.filter(function(c) { return recording.some(function(x) { return x.candidateId === c.id; }); }).map(function(c) { return c.name; });
    if (busy.length) ctx.reject('Recording their interview right now: ' + busy.join(', ') + ' — wait until they finish', { field: 'candidateIds' });

    await refuseSend(interview, (ctx.tenant && ctx.tenant.mtId1) || null, function(m) { ctx.reject(m, { field: 'interviewId' }); });

    v.extraQuestions = String(v.extraQuestions || '').trim() || null;
    v.message = String(v.message || '').trim() || null;
    v.sentAt = new Date();
    v.sentCount = 0;
    v.notSent = null;
    return v;
  }
});

/**
 * Each candidate a new invite of this rollout — its own private link, the
 * extra questions — and the invitation mail. → { sent, notSent: [lines] }.
 * Used by the first send (sendRollout) and by "Add candidates" later.
 */
async function sendTo(r, interview, candidates, o) {
  var from = await companyName(o.knex, o.company);
  var sent = 0;
  var notSent = [];
  for (var i = 0; i < candidates.length; i++) {
    var c = candidates[i];
    // A new round: its own invite and link; the candidate's earlier rounds stay as they are.
    var change = await interviews.createInvite({
      candidateId: c.id, interviewId: interview.id, rolloutId: r.id, additionalQuestions: r.extraQuestions || null,
      expiresAt: interviews.addDays(interview.linkDays)
    });
    await interviews.addEvent(change.id, 'new-link', null, { by: o.by, note: 'Interview rollout' });
    var problem = await mailInvite(interview, c, change, r.message, from, o.company);
    if (problem) notSent.push(problem); else sent++;
  }
  return { sent: sent, notSent: notSent };
}

/** The invitation for one invite, sent. → null, or a line saying why it was not. */
async function mailInvite(interview, c, invite, message, from, company) {
  try {
    // strict: false — the message is optional (empty stays empty).
    var mail = await email.renderTemplate(invitationOf(interview), {
      name: c.name, companyName: from, link: interviews.linkFor(invite), validUntil: day(invite.expiresAt), message: message || ''
    }, { mtId1: company, strict: false });
    // The system sender takes html only (no plain-text part).
    await runAction(builtins.sendEmail, { to: [c.email], subject: mail.subject, html: mail.html });
    return null;
  } catch (err) {
    return c.name + ' <' + c.email + '>: ' + (err && err.message || 'could not be sent');
  }
}

/** What stops any send of this interview: mail not set up, its email gone. */
async function refuseSend(interview, company, reject) {
  if (!mailIsSetUp()) reject('Email is not set up yet — a Super Admin fills in the mail server in App settings');
  var store = await email.initTemplates();   // started at boot; this hands back the store
  if (!(await store.get(invitationOf(interview), company || null))) {
    reject('"' + interview.name + '" sends the email "' + invitationOf(interview) + '", which no longer exists — pick another on the interview');
  }
}

register({
  name: 'sendRollout',
  event: 'afterSave',
  description: 'Sends the rollout: each candidate gets the interview, a new private link, the extra questions and the invitation mail.',
  execute: async function(ctx) {
    if (!ctx.isNew) return;
    var r = Object.assign({}, ctx.result || {});
    r.id = r.id || ctx.id;
    var interview = await factory.table('interviews').where({ id: r.interviewId, isActive: true }).first();
    if (!interview) return;
    var company = (ctx.tenant && ctx.tenant.mtId1) || r.mtId1 || null;
    var candidates = await factory.table('candidates').whereIn('id', idsOf(r.candidateIds)).where({ isActive: true });
    var out = await sendTo(r, interview, candidates, { knex: ctx.knex, company: company, by: ctx.user && (ctx.user.name || ctx.user.email) || '' });
    await factory.table('interview_rollouts').where({ id: r.id }).update({ sentCount: out.sent, notSent: out.notSent.length ? out.notSent.join('\n') : null });
  }
});

// ── a rollout stays open: more candidates later, and a reminder ──────────
//
// One rollout per opening (the person's call, 2026-12-16): "Add candidates"
// on a sent rollout sends the same interview, message and extra questions to
// candidates not in it yet — ticked from the Candidates list, or typed in
// (name and email: a new candidate, or the one already on the list with that
// email). "Remind" sends the invitation again, with their same link, to those
// of this rollout who have not started and whose link still works.

var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

register({
  name: 'rolloutAddable',
  event: 'buttonOptions',
  description: 'The company\'s candidates not in this rollout yet — what "Add candidates" offers to tick.',
  execute: async function(ctx) {
    var r = ctx.record || {};
    var inIt = idsOf(r.candidateIds);
    var rows = await factory.table('candidates').select('id', 'name', 'email').orderBy('name');
    return rows.filter(function(c) { return inIt.indexOf(c.id) === -1; }).map(function(c) { return { id: c.id, label: c.name, sub: c.email || '' }; });
  }
});

register({
  name: 'addToRollout',
  event: 'button',
  description: 'Sends this rollout to more candidates: the ones ticked, and people typed in (a new candidate is made for an email not on the list). Only people not in it yet.',
  inputSchema: [{ name: 'candidateIds', type: 'array' }, { name: 'newPeople', type: 'array' }],
  execute: async function(o) {
    var system = o.system;
    var r = system.record;
    var interview = await factory.table('interviews').where({ id: r.interviewId, isActive: true }).first();
    if (!interview) system.reject('This rollout\'s interview no longer exists');
    if (interview.status !== 'open') system.reject('"' + interview.name + '" is closed — open it first');
    var company = (system.tenant && system.tenant.mtId1) || r.mtId1 || null;
    await refuseSend(interview, company, system.reject);

    var inIt = idsOf(r.candidateIds);
    var ids = idsOf(o.input.candidateIds);
    // People typed in: checked, then found by email or made.
    var typed = Array.isArray(o.input.newPeople) ? o.input.newPeople : [];
    for (var i = 0; i < typed.length; i++) {
      var name = String(typed[i].name || '').replace(/\s+/g, ' ').trim();
      var mail = String(typed[i].email || '').trim().toLowerCase();
      if (!name && !mail) continue;
      if (!name) system.reject('New candidate ' + (i + 1) + ': give their name', { field: 'newPeople' });
      if (!EMAIL_RE.test(mail)) system.reject('New candidate ' + (i + 1) + ': "' + mail + '" is not an email address', { field: 'newPeople' });
      var known = await factory.table('candidates').whereRaw('lower(email) = ?', [mail]).first('id');
      if (known) { ids.push(known.id); continue; }
      var made = await system.db('candidates').insert({ name: name, email: mail, status: 'invited', result: 'pending' }).returning('id');
      ids.push(made[0] && (made[0].id || made[0]));
    }
    ids = ids.filter(function(x, j) { return x && ids.indexOf(x) === j && inIt.indexOf(x) === -1; });
    if (!ids.length) system.reject('Tick a candidate or type one in — someone not in this rollout yet');

    var recording = await factory.table('interview_invites').whereIn('candidateId', ids).where({ status: 'started', isActive: true }).select('candidateId');
    var candidates = await factory.table('candidates').whereIn('id', ids).where({ isActive: true });
    var busy = candidates.filter(function(c) { return recording.some(function(x) { return x.candidateId === c.id; }); });
    if (busy.length) system.reject('Recording their interview right now: ' + busy.map(function(c) { return c.name; }).join(', ') + ' — wait until they finish');

    var out = await sendTo(r, interview, candidates, { knex: system.knex, company: company, by: system.user && (system.user.name || system.user.email) || '' });
    var notSent = [r.notSent].concat(out.notSent).filter(Boolean);
    await factory.table('interview_rollouts').where({ id: r.id }).update({
      candidateIds: inIt.concat(candidates.map(function(c) { return c.id; })).join(','),
      sentCount: (Number(r.sentCount) || 0) + out.sent,
      notSent: notSent.length ? notSent.join('\n') : null
    });
    var said = 'Sent to ' + out.sent + ' more' + (out.sent === 1 ? ' candidate' : ' candidates') + '.';
    if (out.notSent.length) said += ' Not sent: ' + out.notSent.join('; ');
    return { message: said };
  }
});

register({
  name: 'remindRollout',
  event: 'button',
  description: 'Sends the invitation again, with their same link, to everyone in this rollout who has not started and whose link still works.',
  inputSchema: [{ name: 'note', type: 'string' }],
  execute: async function(o) {
    var system = o.system;
    var r = system.record;
    var interview = await factory.table('interviews').where({ id: r.interviewId, isActive: true }).first();
    if (!interview) system.reject('This rollout\'s interview no longer exists');
    var company = (system.tenant && system.tenant.mtId1) || r.mtId1 || null;
    await refuseSend(interview, company, system.reject);
    var now = Date.now();
    var waiting = await factory.table('interview_invites').where({ rolloutId: r.id, status: 'invited', isActive: true });
    var live = waiting.filter(function(i) { return !i.expiresAt || new Date(i.expiresAt).getTime() > now; });
    var expired = waiting.length - live.length;
    if (!live.length) system.reject(expired ? 'Nobody to remind: the ' + expired + ' who have not started have links that expired — add them again for a new link' : 'Nobody to remind: everyone has started or finished');
    var people = {};
    (await factory.table('candidates').whereIn('id', live.map(function(i) { return i.candidateId; })).select('id', 'name', 'email')).forEach(function(c) { people[c.id] = c; });
    var from = await companyName(system.knex, company);
    var note = String(o.input.note || '').trim();
    var sent = 0;
    var notSent = [];
    for (var i = 0; i < live.length; i++) {
      var c = people[live[i].candidateId];
      if (!c) continue;
      var problem = await mailInvite(interview, c, live[i], note || r.message, from, company);
      if (problem) { notSent.push(problem); continue; }
      sent++;
      await interviews.addEvent(live[i].id, 'reminded', null, { by: system.user && (system.user.name || system.user.email) || '' });
    }
    var said = 'Reminded ' + sent + (sent === 1 ? ' candidate' : ' candidates') + '.';
    if (expired) said += ' ' + expired + ' with an expired link were left out — add them again for a new link.';
    if (notSent.length) said += ' Not sent: ' + notSent.join('; ');
    return { message: said };
  }
});

register({
  name: 'rolloutRows',
  event: 'listRows',
  description: 'The interview rollouts with what happened: when sent, to how many, how many finished, started or are still to do.',
  execute: async function(ctx) {
    var q = String((ctx.query && ctx.query.q) || '').trim().toLowerCase();
    var rows = await factory.table('interview_rollouts').orderBy('recordCreatedDate', 'desc');
    var names = {};
    (await factory.table('interviews').select('id', 'name')).forEach(function(i) { names[i.id] = i.name; });
//     var people = await factory.table('candidates').whereIn('rolloutId', rows.map(function(r) { return r.id; }).concat(['-'])).select('rolloutId', 'status');
    var people = await factory.table('interview_invites').whereIn('rolloutId', rows.map(function(r) { return r.id; }).concat(['-'])).select('rolloutId', 'status');
    var out = rows.map(function(r) {
      var mine = people.filter(function(p) { return p.rolloutId === r.id; });
      var done = mine.filter(function(p) { return p.status === 'completed' || p.status === 'ended_early'; }).length;
      var started = mine.filter(function(p) { return p.status === 'started'; }).length;
      var total = idsOf(r.candidateIds).length;
      return {
        id: r.id,
        interviewId: r.interviewId, interviewText: names[r.interviewId] || '',
        sentAt: r.sentAt, sentAtText: r.sentAt ? new Date(r.sentAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '',
        sentCount: r.sentCount, sentText: (Number(r.sentCount) || 0) + ' of ' + total,
        sentTone: Number(r.sentCount) === total ? 'success' : 'warning',
        doneCount: done, doneText: done + ' finished',
        waitingText: Math.max(mine.length - done - started, 0) + ' not yet' + (started ? ' · ' + started + ' recording' : '')
      };
    });
    if (q) out = out.filter(function(r) { return r.interviewText.toLowerCase().indexOf(q) !== -1; });
    return { rows: out };
  }
});

// What a sent rollout shows when its row is opened (interview_rollout_view's
// details control) — read only: the interview, when, and each candidate's state.
register({
  name: 'rolloutDetails',
  event: 'recordDetails',
  description: 'A sent rollout: the interview, when it went out, and where each candidate is now.',
  execute: async function(ctx) {
    var r = ctx.record || {};
    var interview = r.interviewId ? await factory.table('interviews').where({ id: r.interviewId }).first() : null;
    var ids = idsOf(r.candidateIds);
//     var people = ids.length ? await factory.table('candidates').whereIn('id', ids).select('id', 'name', 'email', 'status', 'rolloutId') : [];
    // This rollout's own round of each candidate (interview_invites), so a later round does not change it.
    var people = ids.length ? await factory.table('candidates').whereIn('id', ids).select('id', 'name', 'email') : [];
    var rounds = await factory.table('interview_invites').where({ rolloutId: r.id }).select('candidateId', 'status');
    people.forEach(function(p) { var x = rounds.find(function(i) { return i.candidateId === p.id; }); p.status = x ? x.status : 'invited'; p.rolloutId = r.id; });
    var STATE = {
      completed: { text: 'Finished', tone: 'success' },
      ended_early: { text: 'Ended early', tone: 'warning' },
      started: { text: 'Recording now', tone: 'accent' },
      invited: { text: 'Not started yet', tone: 'muted' }
    };
    var total = ids.length;
    var sent = Number(r.sentCount) || 0;
    var sections = [{
      kind: 'header',
      title: interview ? interview.name : 'Interview',
      badges: [{ text: 'Sent to ' + sent + ' of ' + total, tone: sent === total ? 'success' : 'warning' }],
      sub: r.sentAt ? 'Sent on ' + new Date(r.sentAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
    }, {
      title: 'Candidates',
      rows: people.map(function(p) {
        // A candidate sent again in a later rollout is no longer this one's.
        var s = p.rolloutId === r.id ? (STATE[p.status] || { text: p.status || '', tone: 'muted' }) : { text: 'Moved to a later rollout', tone: 'muted' };
        return { label: p.name + (p.email ? ' · ' + p.email : ''), text: s.text, tone: s.tone };
      })
    }];
    var extra = String(r.extraQuestions || '').split('\n').map(function(l) { return l.trim(); }).filter(Boolean);
    if (extra.length) sections.push({ title: 'Extra questions', rows: extra.map(function(q, i) { return { label: 'Q' + (i + 1), text: q.replace(/^\d+[.)]\s*/, '') }; }) });
    if (r.message) sections.push({ title: 'Message in the mail', rows: [{ label: 'Message', text: r.message }] });
    if (r.notSent) sections.push({ title: 'Mail not sent', rows: [{ label: 'Not sent', text: r.notSent, tone: 'danger' }] });
    return { sections: sections };
  }
});

// The rollout's Results tab (interview_rollout_view): its candidates, where
// each is, the result given, and a link to watch the video on the
// candidate's own page (a new tab). A row opens the candidate_result popup,
// whose buttons (setCandidateResult) save the result on the candidate.
var RESULT_SHOWN = {
  pending: { text: 'Pending', tone: 'muted' }, selected: { text: 'Selected', tone: 'success' },
  rejected: { text: 'Rejected', tone: 'danger' }, on_hold: { text: 'On hold', tone: 'warning' },
  next_round: { text: 'Next round', tone: 'accent' }
};
register({
  name: 'rolloutCandidates',
  event: 'listRows',
  description: 'The candidates of one rollout: their state, their result and a link to their video.',
  execute: async function(ctx) {
    var r = ctx.record;
    if (!r) return { rows: [] };
    var q = String((ctx.query && ctx.query.q) || '').trim().toLowerCase();
//     var people = await factory.table('candidates').where({ rolloutId: r.id }).orderBy('name');
    // This rollout's rounds (interview_invites) with the candidate's name; a row is the invite.
    var invites = await factory.table('interview_invites').where({ rolloutId: r.id });
    var names = {};
    (invites.length ? await factory.table('candidates').whereIn('id', invites.map(function(i) { return i.candidateId; })).select('id', 'name', 'email') : [])
      .forEach(function(p) { names[p.id] = p; });
    var people = invites.map(function(i) { var p = names[i.candidateId] || {}; return Object.assign({}, i, { name: p.name || '', email: p.email || '' }); })
      .sort(function(a, b) { return a.name.localeCompare(b.name); });
    var origin = '';
    try { origin = new URL(String(process.env.INTERVIEW_LINK_URL)).origin; } catch (_) { origin = ''; }
    var STATE = { completed: 'Finished', ended_early: 'Ended early', started: 'Recording now', invited: 'Not started yet' };
    var rows = people.map(function(p) {
      var res = RESULT_SHOWN[p.result || 'pending'] || { text: p.result, tone: 'muted' };
      var hasVideo = (p.status === 'completed' || p.status === 'ended_early') && origin;
      return {
        id: p.id,
        name: p.name, email: p.email,
        status: p.status, statusText: STATE[p.status] || p.status || '',
        result: p.result || 'pending', resultText: res.text, resultTone: res.tone,
        videoUrl: hasVideo ? origin + '/candidates/' + p.id : '',
        // The "Interview video" column: the row opens the result popup, which plays it.
        video: hasVideo ? 'ready' : 'none', videoText: hasVideo ? 'Watch video' : 'Not yet', videoTone: hasVideo ? 'accent' : 'muted'
      };
    });
    if (q) rows = rows.filter(function(x) { return (x.name + ' ' + x.email).toLowerCase().indexOf(q) !== -1; });
    return { rows: rows };
  }
});
