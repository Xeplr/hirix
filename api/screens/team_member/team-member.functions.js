// Functions for team member records — the "team_member_edit" screen's events
// (team-member-edit.screen.json → "events"). Loaded by functions/index.js.
//
// A team member is a person who works in THIS company: a Recruiter
// (interviews and candidates) or a Company admin (also the team, Settings →
// Connections and the forms). Saving one is how a company admin ADDS a
// recruiter:
//
//   - no account for that email yet → @xeplr/auth invites them (an email with
//     a link to set their password; needs email set up — App settings);
//   - an account already → nothing is sent, they simply get the role here;
//   - either way: a membership of this company (userTenantsMapping, level l1)
//     holding the chosen role — so the role counts in this company only, and
//     the company is in their picker.
//
// Done in beforeSave, so a refused invite refuses the save (afterSave would
// save anyway). Deleting a team member takes the membership away.

var { register } = require('@xeplr/actions');
var { generateId } = require('@xeplr/utils');
var authLib = require('@xeplr/auth');
var auth = require('../../routes/tenants').auth;

var ROLE = { recruiter: 'Recruiter', company_admin: 'CompanyAdmin' };

async function roleId(conn, key) {
  var role = await conn('roles').where({ name: ROLE[key], isActive: true }).first('id');
  if (!role) throw new Error('The role "' + ROLE[key] + '" is missing — run npm run migrate:auth (migrations-auth/0009_hiring_roles.sql).');
  return role.id;
}

/** A role change counts at once (the access answer is cached 5 minutes) — best effort from this process. */
async function forget(userId) {
  try { await authLib.accessService.clearUserAccess(userId); } catch (_) { /* counts within 5 minutes anyway */ }
}

register({
  name: 'inviteTeamMember',
  event: 'beforeSave',
  description: 'Invites the person (if they have no account) and gives them the chosen role in this company.',
  execute: async function(ctx) {
    var company = ctx.tenant && ctx.tenant.mtId1;
    if (!company) ctx.reject('Choose a company first');
    var v = Object.assign({}, ctx.values);
    var before = ctx.previous || {};
    v.email = String(v.email || '').trim().toLowerCase();
    v.name = String(v.name || '').replace(/\s+/g, ' ').trim();
    if (!ROLE[v.role]) ctx.reject('Pick a role', { field: 'role' });
    if (!ctx.isNew && before.email && v.email !== String(before.email).toLowerCase()) {
      ctx.reject('The email of someone already added cannot change — remove them and add the new address', { field: 'email' });
    }
    if (ctx.isNew) {
      var twice = await ctx.db().whereRaw('lower(email) = ?', [v.email]).first('id');
      if (twice) ctx.reject('Already in the team', { field: 'email' });
    }

    await auth.ready();
    var conn = auth.conn();
    var userId = before.userId;
    var status = before.status || 'invited';
    if (!userId) {
      var who = ctx.user || {};
      var company_ = await ctx.knex('companies').where({ id: company }).first('name');
      try {
        var invited = await auth.service.invite({
          email: v.email, name: v.name, invitedBy: who.id, inviterName: who.name || who.email,
          appName: company_ ? company_.name : undefined, knex: conn
        });
        userId = invited.id;
        status = invited.isActivated ? 'active' : 'invited';
      } catch (err) {
        ctx.reject('Could not invite ' + v.email + ': ' + (err.message || err) + (/mail|smtp|email/i.test(String(err.message)) ? ' — set up email in App settings' : ''), { field: 'email' });
      }
    } else {
      var u = await conn('users').where({ id: userId }).first('isActivated');
      status = u && u.isActivated ? 'active' : 'invited';
    }

    var rid = await roleId(conn, v.role);
    var now = new Date();
    var by = String((ctx.user && ctx.user.id) || '').slice(0, 25) || null;
    // One membership of this company, holding the chosen role (the other
    // team role taken away when it changes).
    var others = Object.keys(ROLE).filter(function(k) { return k !== v.role; });
    for (var i = 0; i < others.length; i++) {
      var oid = await roleId(conn, others[i]);
      await conn('userTenantsMapping').where({ userId: userId, level: 'l1', value: company, roleId: oid }).update({ isActive: false, recordModifiedDate: now, recordModifiedBy: by });
    }
    var row = await conn('userTenantsMapping').where({ userId: userId, level: 'l1', value: company, roleId: rid }).first('id');
    if (row) await conn('userTenantsMapping').where({ id: row.id }).update({ isActive: true, recordModifiedDate: now, recordModifiedBy: by });
    else {
      await conn('userTenantsMapping').insert({
        id: generateId(), userId: userId, level: 'l1', value: company, roleId: rid, isActive: true,
        mtId1: '*', recordCreatedDate: now, recordModifiedDate: now, recordCreatedBy: by, recordModifiedBy: by
      });
    }
    await forget(userId);
    v.userId = userId;
    v.status = status;
    return v;
  }
});

register({
  name: 'removeTeamMember',
  event: 'beforeDelete',
  description: 'Takes the person\'s team role in this company away (their account stays).',
  execute: async function(ctx) {
    var company = ctx.tenant && ctx.tenant.mtId1;
    var p = ctx.previous || {};
    if (!company || !p.userId) return;
    if (ctx.user && String(ctx.user.id) === String(p.userId)) ctx.reject('You cannot remove yourself — ask another company admin');
    await auth.ready();
    var conn = auth.conn();
    var ids = [];
    for (var k in ROLE) ids.push(await roleId(conn, k));
    await conn('userTenantsMapping').where({ userId: p.userId, level: 'l1', value: company }).whereIn('roleId', ids)
      .update({ isActive: false, recordModifiedDate: new Date() });
    await forget(p.userId);
  }
});
