// "SIGN IN WITH GOOGLE" FOR A GOOGLE DRIVE CONNECTION
// (interviews/googleDrivePersonal.js — the connection type).
//
//   /api/google-drive                SIGNED IN (memberGate + "Sign in to Google
//     GET  /                         Drive", migrations-auth/0011: Super Admin,
//     GET  /:id/connect              CompanyAdmin). The list of this company's
//                                    "sign in with Google" connections with who
//                                    is signed in; and, for one, the Google page
//                                    to open — its `state` signed with
//                                    AUTH_JWT_SECRET (the connection, the
//                                    company, 10 minutes).
//
//   /api/google-drive-callback       PUBLIC (app.js publicPaths): where Google
//     GET  /?code&state              sends the browser back after "Allow". The
//                                    signed state is the key. Trades the code
//                                    for a lasting sign-in and saves it INTO THE
//                                    CONNECTION (connections.save — sealed like
//                                    every login), then returns the person to
//                                    Settings → Connections.

var crypto = require('crypto');
var express = require('express');
var { requireApi } = require('@xeplr/base-apis');
var { getMtContext, runWithMt } = require('@xeplr/db');
var connections = require('@xeplr/connections');
var personal = require('../interviews/googleDrivePersonal');

var STATE_TTL_MS = 10 * 60 * 1000;

function secret() { return String(process.env.AUTH_JWT_SECRET || ''); }

function sign(payload) {
  var body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return body + '.' + crypto.createHmac('sha256', secret()).update(body).digest('base64url');
}

function verify(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 2 || !secret()) return null;
  var mac = Buffer.from(crypto.createHmac('sha256', secret()).update(parts[0]).digest('base64url'));
  var got = Buffer.from(parts[1]);
  if (mac.length !== got.length || !crypto.timingSafeEqual(mac, got)) return null;
  try {
    var p = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    return p && p.c && p.exp > Date.now() ? p : null;
  } catch (_) { return null; }
}

/** The app's own address (the UI), where the person lands back. */
function appOrigin() {
  try { return new URL(String(process.env.INTERVIEW_LINK_URL)).origin; } catch (_) { return ''; }
}

/** This company's connection of this type, or null. */
async function personalConnection(id) {
  var rows = await connections.list([personal.TYPE]);
  return rows.find(function(r) { return r.id === id; }) || null;
}

// ── signed in ────────────────────────────────────────────────────────────

var gated = express.Router();

gated.get('/', requireApi('Sign in to Google Drive'), async function(req, res) {
  try {
    var rows = await connections.list([personal.TYPE]);
    res.json({
      redirectUri: personal.redirectUri(),
      connections: rows.map(function(r) {
        return { id: r.id, label: r.label, summary: r.summary || '', signedIn: /^Signed in/.test(r.summary || '') };
      })
    });
  } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
});

gated.get('/:id/connect', requireApi('Sign in to Google Drive'), async function(req, res) {
  try {
    var row = await personalConnection(req.params.id);
    if (!row) return res.status(404).json({ error: 'No such Google Drive connection.' });
    var login = await connections.resolveConnection(row.id);
    var mt = {};
    var ctx = getMtContext() || {};
    ['mtId1', 'mtId2', 'mtId3', 'mtId4'].forEach(function(m) { if (ctx[m]) mt[m] = ctx[m]; });
    var state = sign({ c: row.id, m: mt, exp: Date.now() + STATE_TTL_MS });
    res.json({ url: personal.authUrl(login, state) });
  } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
});

var gatedCatalog = {
  source: 'hirix',
  groups: ['googledrive:connect'],
  routes: [
    { method: 'GET', path: '/', group: 'googledrive:connect', label: 'Sign in to Google Drive' },
    { method: 'GET', path: '/:id/connect', group: 'googledrive:connect', label: 'Sign in to Google Drive' }
  ]
};

// ── public: Google sends the browser back here ───────────────────────────

var callback = express.Router();

callback.get('/', function(req, res) {
  function back(result, message) {
    var q = new URLSearchParams({ google: result });
    if (message) q.set('message', String(message).slice(0, 300));
    res.redirect(appOrigin() + '/settings/connections?' + q.toString());
  }
  if (req.query.error) return back('refused', req.query.error === 'access_denied' ? 'You did not allow access.' : String(req.query.error));
  var p = verify(req.query.state);
  if (!p) return back('failed', 'The sign-in took too long or did not start here. Press "Sign in with Google" again.');
  if (!req.query.code) return back('failed', 'Google sent no sign-in code.');

  runWithMt(p.m || {}, async function() {
    try {
      var row = await personalConnection(p.c);
      if (!row) return back('failed', 'That Google Drive connection is gone.');
      var login = await connections.resolveConnection(row.id);
      var got = await personal.exchangeCode(login, String(req.query.code));
      await connections.save(row.id, {
        label: row.label,
        values: {
          clientId: login.clientId,
          clientSecret: '',            // a secret left empty keeps the saved one
          folderName: login.folderName || '',
          refreshToken: got.refreshToken,
          account: got.account
        }
      });
      // Try it once, so the list says "Works" (or why not) straight away.
      var tried = await connections.test(row.id).catch(function(e) { return { ok: false, message: e.message }; });
      back(tried && tried.ok === false ? 'failed' : 'connected', tried && tried.message);
    } catch (err) {
      back('failed', err.message || 'Could not finish the sign-in.');
    }
  });
});

module.exports = { gated: gated, gatedCatalog: gatedCatalog, callback: callback };
