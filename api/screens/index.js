// THE SCREENS THIS APP SHIPS WITH — designed with @xeplr/ui-factory.
//
// Each entity is two screens: a list, and the add / edit form the list opens
// in a popup. Their records live in a REAL table named for the entity
// ("tasks"), one column per field.
//
// On startup (bin/www) every screen here that has never been published is
// published — which creates its table. After that the DATABASE holds the
// design: change it in the app's Configure UI → Forms, where Publish changes the
// table to match. Editing a .screen.json later changes nothing for an
// already-published screen.
//
// ADD ONE: follow "Create a new UI" in the project's CLAUDE.md — or ask Claude
// to, with the prompt there. Every form's folder holds the same files:
//
//   screens/<form>/<form>.entity.json       its name and fields
//   screens/<form>/<form>-list.screen.json  the list
//   screens/<form>/<form>-edit.screen.json  the add / edit form
//   screens/<form>/<form>.model.js          server model — getters / setters
//
// Code around a form's records — checks on save, an email after — is not in
// these folders: it is a FUNCTION in functions/, named in the screen's
// `events` (task-edit.screen.json names tidyTaskTitle).

module.exports = {
  // Publish order is worked out for you: a table before the dropdowns that
  // point at it, lists last.
  documents: [
    require('./task/task-edit.screen.json'),
    require('./task/task-list.screen.json'),
    // VIDEO INTERVIEWS. An interview and its questions (a sub-table on the
    // interview's second step), the candidates invited to one, and the screen
    // a candidate records on (one recorder control; public, by link).
    require('./interview/interview-edit.screen.json'),
    require('./interview/interview-list.screen.json'),
    require('./interview_question/interview-question-edit.screen.json'),
    require('./interview_question/interview-question-list.screen.json'),
    require('./candidate/candidate-edit.screen.json'),
    require('./candidate/candidate-list.screen.json'),
    // The candidate's page: tabs, details, mail, result (opens candidate_edit to edit).
    require('./candidate/candidate-view.screen.json'),
    // A candidate's own details, sent from their interview link before it
    // starts (routes/candidateForm.js), and shown on the candidate's page.
    require('./candidate_profile/candidate-profile-edit.screen.json'),
    require('./candidate_profile/candidate-profile-list.screen.json'),
    // A candidate's email history, shown on the candidate's page.
    require('./candidate_email/candidate-email-edit.screen.json'),
    require('./candidate_email/candidate-email-list.screen.json'),
    // (not used: Additional questions is a field on the candidate form) require('./candidate_question/candidate-question-edit.screen.json'),
    // (not used: Additional questions is a field on the candidate form) require('./candidate_question/candidate-question-list.screen.json'),
    require('./interview_session/interview-session.screen.json'),
    // The company's people: recruiters and company admins (CompanyAdmin only).
    require('./team_member/team-member-edit.screen.json'),
    require('./team_member/team-member-list.screen.json'),
    // A signed-in candidate's own invitations, across companies (Candidate role).
    require('./my_interview/my-interview-list.screen.json')
  ],

  // How each table's values are shaped — see task/task.model.js.
  models: [
    require('./task/task.model'),
    require('./interview/interview.model'),
    require('./interview_question/interview-question.model'),
    require('./candidate/candidate.model'),
    require('./candidate_profile/candidate-profile.model'),
    require('./candidate_email/candidate-email.model'),
    // (not used: Additional questions is a field on the candidate form) require('./candidate_question/candidate-question.model'),
    require('./team_member/team-member.model')
  ]
};
