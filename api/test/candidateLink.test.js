// A CANDIDATE'S LINK, end to end on a real Postgres (the Mac's own, no
// password; skipped, out loud, without one): this app's real migrations and
// screens published into a scratch database, as bin/www does; the public
// routes as app.js mounts them (routes/interviewSession.js,
// routes/candidateForm.js) over HTTP, with no sign-in. Holds the link to:
//   - the details form first (name and email filled in), when the interview
//     asks for them; straight to the video when it does not;
//   - the form saved through @xeplr/factory's own routes for that link only,
//     tied to the person, once; then the session says: the video;
//   - one timer per question: no thinking time, the question's own seconds,
//     else the interview's, else 50.
var { test, before, after } = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var os = require('node:os');
var path = require('node:path');
var crypto = require('node:crypto');
var express = require('express');
var knexLib = require('knex');

var DB = 'hirix_api_test_' + process.pid;
var admin, server, base, k, skip = null;
var COMPANY = 'cotest0000000000000001';

before(async function() {
  admin = knexLib({ client: 'pg', connection: { database: 'postgres' } });
  try { await admin.raw('SELECT 1'); } catch (err) { skip = 'no Postgres available (' + err.message + ')'; return; }
  await admin.raw('DROP DATABASE IF EXISTS ??', [DB]);
  await admin.raw('CREATE DATABASE ??', [DB]);
  process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  process.env.HIRIX_CONNECTION = await require('@xeplr/utils/isomorphic/crypto').encrypt(JSON.stringify({ host: 'localhost', port: 5432, user: os.userInfo().username, password: '' }), process.env.ENCRYPTION_KEY);
  process.env.DB_API = DB;
  process.env.XEPLR_DATA_DIR = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hirix-data-')));
  process.env.INTERVIEW_LINK_URL = 'https://hire.example.com/interview';

  // As bin/www: the product, the migrations, the models, the screens.
  var db = require('@xeplr/db');
  db.registerApplication('hirix');
  await db.resolveConfig('api', process.env.HIRIX_CONNECTION);
  var factory = require('@xeplr/factory');
  var log = console.log; console.log = function() {};
  try {
    await db.sqlMigrator.up({ db: DB, dir: factory.migrationsDir, extDir: [require('@xeplr/connections').migrationsDir, path.join(__dirname, '..', 'migrations')], connectionName: 'api' });
    k = await require('../db/setup');
    require('../functions');
    var screens = require('../screens');
    await factory.init({ knex: k, models: screens.models });
    var published = await factory.publishScreens(screens.documents);
    assert.deepEqual(published.refused || [], [], 'every screen of this app publishes');
  } finally { console.log = log; }

  var app = express();
  app.use(express.json());
  app.use(db.mtMiddleware());
  app.use('/api/interview-session', require('../routes/interviewSession'));
  app.use('/api/interview-form', require('../routes/candidateForm'));
  await new Promise(function(r) { server = app.listen(0, '127.0.0.1', r); });
  base = 'http://127.0.0.1:' + server.address().port;
});

after(async function() {
  if (server) server.close();
  if (k) await k.destroy();
  if (admin && !skip) await admin.raw('DROP DATABASE IF EXISTS ?? WITH (FORCE)', [DB]);
  if (admin) await admin.destroy();
});

var n = 0;
function id(prefix) { n++; return (prefix + '0000000000000000000000').slice(0, 22 - String(n).length) + n; }
var stamp = function(row) { return Object.assign({ isActive: true, mtId1: COMPANY, recordCreatedDate: new Date(), recordModifiedDate: new Date() }, row); };

/** An interview with two questions (one with its own seconds), a person, and a link to it. */
async function aLink(interview) {
  var interviews = require('../interviews');
  var iv = stamp(Object.assign({ id: id('iv'), name: 'Data analyst', status: 'open', storageId: null, linkDays: 7, onLeave: 'log' }, interview));
  await k('interviews').insert(iv);
  await k('interview_questions').insert([
    stamp({ id: id('q'), interviewId: iv.id, position: 1, question: 'Tell us about a project.', thinkSeconds: 30, answerSeconds: 120 }),
    stamp({ id: id('q'), interviewId: iv.id, position: 2, question: 'Which tool first?', thinkSeconds: 30, answerSeconds: 120, seconds: 20 })
  ]);
  var person = stamp({ id: id('ca'), name: 'Asha Verma', email: 'asha@example.com', status: 'invited' });
  await k('candidates').insert(person);
  var invite = await require('@xeplr/db').runWithMt({ mtId1: COMPANY }, function() {
    return interviews.createInvite({ candidateId: person.id, interviewId: iv.id, expiresAt: interviews.addDays(7) });
  });
  return { interview: iv, person: person, token: invite.token };
}

async function session(token) {
  var res = await fetch(base + '/api/interview-session/' + token);
  return { status: res.status, body: await res.json() };
}

test('the link opens the details form first, filled in with their name and email; one timer per question', async function(t) {
  if (skip) return t.skip(skip);
  var l = await aLink({ secondsPerQuestion: 40, askDetails: true });
  var s = await session(l.token);
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.details.screen.id, 'candidate_profile_edit');
  assert.deepEqual(s.body.details.params, { name: 'Asha Verma', email: 'asha@example.com' });
  assert.deepEqual(s.body.questions.map(function(q) { return [q.thinkSeconds, q.answerSeconds]; }), [[0, 40], [0, 20]], 'no time to think; the question\'s own seconds, else the interview\'s');
  var recorder = s.body.screen.nodes.filter(function(x) { return x.type === 'recorder'; })[0];
  assert.ok(recorder && s.body.screen.width >= 1600, 'the interview screen leaves room for the big camera');
});

test('the details are saved through xeplr\'s form routes for that link, tied to the person, once; then the video', async function(t) {
  if (skip) return t.skip(skip);
  var l = await aLink({ secondsPerQuestion: 50 });
  var form = base + '/api/interview-form/' + l.token + '/factory';

  var file = new FormData();
  file.append('file', new Blob(['%PDF-1.4 resume'], { type: 'application/pdf' }), 'resume.pdf');
  var up = await fetch(form + '/files/candidate_profile_edit/resume', { method: 'POST', body: file });
  var upBody = await up.json();
  assert.equal(up.status, 200, JSON.stringify(upBody));
  var stored = (upBody.dataArray || [upBody])[0].path;
  assert.ok(stored, 'the resume is kept');

  var values = {
    candidateId: 'someone-else-entirely', fullName: '  Asha   Verma ', email: 'asha@example.com', contactNumber: '+919876543210',
    dateOfBirth: '2002-03-14', address: '12 MG Road, Bengaluru 560001', resume: stored,
    collegeName: 'DTU', course: 'B.Tech', academicYear: '4th_year', branch: 'Computer Science'
  };
  // Address and resume are required — left out, or sent EMPTY as a form does
  // for a box left blank (@xeplr/schema-handler 1.1, through factory 3.9).
  var blank = await fetch(form + '/records/candidate_profile_edit/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: Object.assign({}, values, { address: '  ', resume: '' }) }) });
  assert.notEqual(blank.status, 200, 'an empty address and resume are refused too');
  assert.match(JSON.stringify(await blank.json()), /address/);
  var without = Object.assign({}, values); delete without.address; delete without.resume;
  var missing = await fetch(form + '/records/candidate_profile_edit/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: without }) });
  assert.notEqual(missing.status, 200, 'address and resume are asked for');
  assert.match(JSON.stringify(await missing.json()), /address/);
  var res = await fetch(form + '/records/candidate_profile_edit/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: values }) });
  var body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  var row = await k('candidate_profiles').where({ mtId1: COMPANY, collegeName: 'DTU' }).orderBy('recordCreatedDate', 'desc').first();
  assert.equal(row.candidateId, l.person.id, 'tied to the link\'s person, whatever the browser sent');
  assert.equal(row.fullName, 'Asha Verma');
  assert.deepEqual([row.address, String(row.dateOfBirth).length > 0, row.resume === stored, row.aggregatePercentage], ['12 MG Road, Bengaluru 560001', true, true, null], 'the new questions saved; percentage no longer asked');

  var again = await fetch(form + '/records/candidate_profile_edit/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: values }) });
  assert.equal(again.status, 422, 'sent once: refused by the form\'s own rule');
  assert.match((await again.json()).message || '', /already sent/);

  var other = await fetch(form + '/records/interviews/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: { name: 'x' } }) });
  assert.equal(other.status, 403, 'the link saves that one form and nothing else');

  var s = await session(l.token);
  assert.equal(s.body.details, null, 'sent: the link goes straight to the video');
});

test('an interview that does not ask: straight to the video; an interview from before (no seconds set) gets 50', async function(t) {
  if (skip) return t.skip(skip);
  var l = await aLink({ askDetails: false, secondsPerQuestion: null });
  var s = await session(l.token);
  assert.equal(s.body.details, null);
  assert.deepEqual(s.body.questions.map(function(q) { return q.answerSeconds; }), [50, 20]);
});
