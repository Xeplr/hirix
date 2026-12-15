// A CANDIDATE'S DETAILS, FROM THEIR INTERVIEW LINK — /api/interview-form/:token
//
// The form is xeplr's own: the "candidate_profile_edit" screen, saved by
// @xeplr/factory's OWN router (save, validation, the ID card's upload) — none
// of that is written here. The candidate has no account, so this only fills
// in the one setting @xeplr/factory leaves to the app, its auth gate
// (factory README → "Access": router({ access: true, auth })):
//   - the link's token must be a real, still-open link (as routes/interviewSession.js);
//   - the request runs in that candidate's company (interviews.runIn);
//   - req.access allows ONE thing: "Save factory record: candidate_profile_edit"
//     (factory.formApiName — save and the file field's upload, that form only;
//     every other factory route answers 403);
//   - req.user is the link's candidate, so the form's beforeSave
//     (ownCandidateProfile) ties the record to them and allows it once.
// Public (app.js publicPaths): the token in the address is the key.
//
// Approved by the person on 2026-12-15 as the only glue around xeplr's form.

var express = require('express');
var factory = require('@xeplr/factory');
var interviews = require('../interviews');

var FORM = 'candidate_profile_edit';
var ALLOWED = [factory.formApiName(factory.API_NAMES.saveRecord, FORM)];

// xeplr's form router, as it is, behind the link's gate below — made on the
// first request, because @xeplr/factory must be started (init) first.
var _forms = null;
function forms() {
  if (!_forms) _forms = factory.router({ access: true });
  return _forms;
}

var router = express.Router();

router.use('/:token', async function(req, res, next) {
  try {
    var candidate = await interviews.candidateByToken(req.params.token);
    if (!candidate) return res.status(404).json({ code: 404, message: 'This interview link is not valid.', dataArray: [] });
    // var interview = await interviews.interviewById(candidate.interviewId);
    // if (interviews.linkState(candidate, interview) !== 'open') {
    //   return res.status(409).json({ code: 409, message: 'This interview link can no longer be used.', dataArray: [] });
    // }
    // interviews.runIn(candidate, function() {
    //   req.user = { id: candidate.id, name: candidate.name, email: candidate.email, candidateLink: true, candidateId: candidate.id };
    //   req.access = { roles: [], apis: ALLOWED.slice() };
    //   forms()(req, res, next);
    // });
    // The interview is read inside the candidate's company: interviewById is scoped.
    await interviews.runIn(candidate, async function() {
      var interview = await interviews.interviewById(candidate.interviewId);
      if (interviews.linkState(candidate, interview) !== 'open') {
        return res.status(409).json({ code: 409, message: 'This interview link can no longer be used.', dataArray: [] });
      }
      req.user = { id: candidate.id, name: candidate.name, email: candidate.email, candidateLink: true, candidateId: candidate.id };
      req.access = { roles: [], apis: ALLOWED.slice() };
      forms()(req, res, next);
    });
  } catch (err) {
    console.error('[interview-form]', err.stack || err.message);
    res.status(500).json({ code: 500, message: 'Something went wrong on our side. Try again in a moment.', dataArray: [] });
  }
});

module.exports = router;
