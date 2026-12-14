// A SIGNED-IN CANDIDATE BELONGS TO NO COMPANY — yet their page (My
// interviews) is a published screen, and a request that names no company
// reads no rows at all (@xeplr/db, @xeplr/factory: a missing level matches
// nothing). Screens are shared rows (mtId1 '*').
//
// So exactly these reads, when no company is named, run in the SHARED scope
// ('*'): the my_interview_list screen and its rows. '*' matches only rows
// that belong to every company (the published screens), never one company's
// data; the rows come from myInterviews, which reads the caller's own
// invitations by their email. GET only — nothing is written in that scope.
//
// Every other request is left exactly as mtMiddleware made it.

var { runWithMt, getMtContext } = require('@xeplr/db');

var CANDIDATE_READS = /^\/api\/factory\/(screens|rows)\/my_interview_list(\/|\?|$)/;

module.exports = function candidateScope(req, res, next) {
  if (req.method !== 'GET' || !CANDIDATE_READS.test(req.originalUrl || req.url)) return next();
  if (getMtContext().mtId1) return next();
  return runWithMt({ mtId1: '*' }, next);
};
