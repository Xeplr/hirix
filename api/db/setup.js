// One call: decrypt the connection, connect to this app's own database, and
// wire the models to it. Exports the connection promise, awaited by callers
// that need it ready.
var { getConnection } = require('@xeplr/db');

// TENANCY — the levels data belongs to (company), from tenancy.js.
// The UI registers the same ones, so its requests carry the same headers.
require('@xeplr/db').registerMTs(require('../tenancy').slots);

// No `|| 'hirix_api'` fallback. DB_API is required at startup
// (env.required.js), so a default could only ever fire in a process that
// skipped that check — and silently connecting to a database nobody named is
// exactly what the check exists to prevent.
module.exports = getConnection(process.env.DB_API, process.env.HIRIX_CONNECTION);
