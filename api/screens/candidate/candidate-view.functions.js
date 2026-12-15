// THE CANDIDATE'S PAGE — what the "candidate_view" screen shows and does.
//
// Approved by the person on 2026-12-15 (option 2 of the candidate page
// design). The page itself is a xeplr screen (candidate-view.screen.json):
// tabs, details panels, lists, the timeline feed and buttons. These are the
// functions it names:
//   candidateHeader  (recordDetails) the name with the Result as a badge, email,
//                    phone, and the Interview / Current round / Applied on cards
//   candidateInfo    (recordDetails) Candidate information, read-only
//   candidateJourney (recordDetails) the timeline across the page
//   candidateResult  (button)        Update result: the Result and the Feedback
// Editing the candidate is the "candidate_edit" form, opened by Edit (no code).

var { register } = require('@xeplr/actions');
var factory = require('@xeplr/factory');
var interviews = require('../../interviews');

var RESULTS = [
  { value: 'pending', label: 'Pending', tone: 'muted' },
  { value: 'selected', label: 'Selected', tone: 'success' },
  { value: 'rejected', label: 'Rejected', tone: 'danger' },
  { value: 'on_hold', label: 'On Hold', tone: 'warning' },
  { value: 'next_round', label: 'Next Round', tone: 'success' }
];
var ROUND_TEXT = { first: 'First Round', second: 'Second Round', final: 'Final Round', face_to_face: 'Face-to-face' };
var PURPOSE_TEXT = { invitation: 'Interview invitation', resend: 'Invitation sent again', next_round: 'Next round invitation', face_to_face: 'Face-to-face interview', result: 'Result sent' };

function resultOf(c) {
  return RESULTS.filter(function(r) { return r.value === (c.result || 'pending'); })[0] || RESULTS[0];
}

function when(d) {
  if (!d) return '';
  var t = new Date(d);
  return isNaN(t) ? '' : t.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function dayOf(d) {
  if (!d) return '';
  var t = new Date(d);
  return isNaN(t) ? '' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

register({
  name: 'candidateHeader',
  event: 'recordDetails',
  description: 'The top of the candidate\'s page: their name with their Result, email and phone, and their interview, round and the day they were added.',
  execute: async function(ctx) {
    var c = ctx.record;
    if (!c) return { sections: [] };
    var interview = await interviews.interviewById(c.interviewId);
    var r = resultOf(c);
    // return { sections: [
    // { kind: 'header', title: c.name, badges: [{ text: r.label, tone: r.tone }], sub: [c.email, c.phone].filter(Boolean).join('  ·  ') },
    // { title: 'Interview', rows: [{ text: interview ? interview.name : '' }] },
    // { title: 'Current round', rows: [{ text: ROUND_TEXT[c.round] || 'First Round' }] },
    // { title: 'Added on', rows: [{ text: dayOf(c.recordCreatedDate) }] }
    // ] };
    // Interview, round and the day added on the header's right (its aside), on one line.
    return { sections: [
      { kind: 'header', title: c.name, badges: [{ text: r.label, tone: r.tone }], sub: [c.email, c.phone].filter(Boolean).join('  ·  '),
        aside: ['Interview: ' + (interview ? interview.name : '—'), 'Current round: ' + (ROUND_TEXT[c.round] || 'First Round'), 'Added on: ' + dayOf(c.recordCreatedDate)].join('   ·   ') }
    ] };
  }
});

register({
  name: 'candidateInfo',
  event: 'recordDetails',
  description: 'Candidate information, read-only: name, email, phone, interview, round, notes and additional questions.',
  execute: async function(ctx) {
    var c = ctx.record;
    if (!c) return { sections: [] };
    var interview = await interviews.interviewById(c.interviewId);
    // return { sections: [
    //   { title: 'Contact', rows: [
    //     { label: 'Name', text: c.name },
    //     { label: 'Email', text: c.email, href: c.email ? 'mailto:' + c.email : undefined },
    //     { label: 'Phone', text: c.phone || '—', href: c.phone ? 'tel:' + c.phone : undefined }
    //   ] },
    //   { title: 'Interview', rows: [
    //     { label: 'Interview', text: interview ? interview.name : '' },
    //     { label: 'Round', text: ROUND_TEXT[c.round] || 'First Round' },
    //     { label: 'Notes', text: c.notes || '—' },
    //     { label: 'Additional questions', text: c.additionalQuestions || '' }
    //   ] }
    // ] };
    // Reference: one "Candidate Information" box instead of two (Contact / Interview).
    return { sections: [
      { title: 'Candidate Information', rows: [
        { label: 'Name', text: c.name },
        { label: 'Email', text: c.email, href: c.email ? 'mailto:' + c.email : undefined },
        { label: 'Phone', text: c.phone || '—', href: c.phone ? 'tel:' + c.phone : undefined },
        { label: 'Interview', text: interview ? interview.name : '' },
        { label: 'Round', text: ROUND_TEXT[c.round] || 'First Round' },
        { label: 'Notes', text: c.notes || '—' },
        { label: 'Additional questions', text: c.additionalQuestions || '' }
      ] }
    ] };
  }
});

register({
  name: 'candidateJourney',
  event: 'recordDetails',
  description: 'The candidate\'s timeline across the page: mails, the interview, the recording and the result.',
  execute: async function(ctx) {
    var c = ctx.record;
    if (!c) return { sections: [] };
    var mails = await factory.table('candidate_emails').where({ candidateId: c.id }).orderBy('sentAt', 'asc');
    var steps = [{ label: 'Added', at: when(c.recordCreatedDate), done: true }];
    mails.forEach(function(m) {
      steps.push({ label: 'Mail sent', sub: PURPOSE_TEXT[m.purpose] || m.purpose, at: when(m.sentAt), done: true, _t: new Date(m.sentAt).getTime() });
    });
    steps.push({ label: 'Interview started', at: when(c.startedAt), done: Boolean(c.startedAt), _t: c.startedAt ? new Date(c.startedAt).getTime() : Infinity });
    steps.push({ label: 'Questions answered', at: when(c.finishedAt), done: Boolean(c.finishedAt), tone: c.endedBy && c.endedBy !== 'completed' ? 'warning' : undefined, _t: c.finishedAt ? new Date(c.finishedAt).getTime() : Infinity });
    steps.push({ label: 'Recording stored', done: c.storageStatus === 'stored', tone: c.storageStatus === 'failed' ? 'danger' : undefined, _t: c.finishedAt ? new Date(c.finishedAt).getTime() + 1 : Infinity });
    var r = resultOf(c);
    steps.push({ label: 'Result', sub: r.label, done: r.value !== 'pending', tone: r.value === 'rejected' ? 'danger' : undefined, _t: Infinity });
    var first = steps.shift();
    steps.sort(function(a, b) { return a._t - b._t; });
    steps.unshift(first);
    steps.forEach(function(s) { delete s._t; });
    return { sections: [{ kind: 'journey', title: 'Timeline', steps: steps }] };
  }
});

register({
  name: 'candidateEvaluation',
  event: 'recordDetails',
  description: 'The Result and Feedback given for the candidate, read-only (Update result changes them).',
  execute: async function(ctx) {
    var c = ctx.record;
    if (!c) return { sections: [] };
    var r = resultOf(c);
    return { sections: [{ title: 'Evaluation', rows: [
      { label: 'Result', text: r.label, tone: r.tone },
      { label: 'Feedback', text: c.feedback || 'No feedback yet' }
    ] }] };
  }
});

register({
  name: 'candidateResult',
  event: 'button',
  description: 'Saves the candidate\'s Result and Feedback. Sends nothing — mail goes only from Send Mail.',
  inputSchema: [
    { name: 'result', type: 'string', required: true, options: RESULTS.map(function(r) { return { value: r.value, label: r.label }; }) },
    { name: 'feedback', type: 'string' }
  ],
  execute: async function(o) {
    var input = o.input;
    var system = o.system;
    var c = await interviews.candidateById(system.id);
    if (!c) system.reject('This candidate no longer exists');
    var feedback = String(input.feedback || '').trim().slice(0, 4000);
    await system.db('candidates').where({ id: c.id }).update({ result: input.result, feedback: feedback || null, recordModifiedDate: new Date() });
    var r = RESULTS.filter(function(x) { return x.value === input.result; })[0];
    return { message: 'Result saved: ' + r.label + '.' };
  }
});
