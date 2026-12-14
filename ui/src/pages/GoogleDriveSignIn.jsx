// "SIGN IN WITH GOOGLE" FOR GOOGLE DRIVE CONNECTIONS — a panel on
// Settings → Connections, above @xeplr/ui-connections' list.
//
// Hand-written (2026-12-14, the person asked for Google Drive without their
// company's Google admin): @xeplr/ui-connections draws a connection's fields,
// but has no "sign in" step. The connection itself (its client ID and secret)
// is added in the list below like any other; this panel only starts Google's
// sign-in (GET /api/google-drive/:id/connect, routes/googleDrive.js) and shows
// how it went when Google sends the person back (?google=connected|failed|refused).
//
// Shown only to whoever may sign in (the route answers 403 otherwise).
import { useEffect, useState } from 'react'
import { authFetch } from '@xeplr/ui-account'

export default function GoogleDriveSignIn() {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [result] = useState(() => {
    const q = new URLSearchParams(window.location.search)
    return q.get('google') ? { kind: q.get('google'), message: q.get('message') || '' } : null
  })

  useEffect(() => {
    authFetch('/api/google-drive').then(setData, () => setData(null))
    // Drop ?google=… from the address, so a reload does not show it again.
    if (result) {
      const q = new URLSearchParams(window.location.search)
      q.delete('google'); q.delete('message')
      const rest = q.toString()
      window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : ''))
    }
  }, [result])

  function signIn(id) {
    setBusy(id); setError(null)
    authFetch('/api/google-drive/' + encodeURIComponent(id) + '/connect')
      .then((r) => { window.location.assign(r.url) }, (e) => { setBusy(null); setError(e.message || 'Could not start the sign-in.') })
  }

  // if (!data) return null
  // const list = data.connections || []
  // Only once a "sign in with Google" connection exists (or Google just sent
  // the person back) — never an empty box of instructions (2026-12-14).
  // if (!data) return null
  // const list = data.connections || []
  // if (!list.length && !result) return null
  // Only while a connection still waits for its sign-in, or a sign-in just
  // failed — once every one is signed in the panel is gone (2026-12-14, the
  // person: "after sign in it should not be visible"); the list below says
  // "Works".
  if (!data) return null
  const list = (data.connections || []).filter((c) => !c.signedIn)
  const failed = result && result.kind !== 'connected'
  if (!list.length && !failed) return null

  return (
    <section className="app-gdrive" aria-label="Google Drive sign-in">
      <div className="app-gdrive-head">
        <h2>Google Drive</h2>
        <p>Save recordings in your own Google Drive. Add a connection of type <b>Google Drive (sign in with Google)</b> below, then sign in here.</p>
      </div>

      {result && result.kind === 'connected' ? <p className="app-gdrive-msg app-gdrive-msg--ok">Signed in. {result.message}</p> : null}
      {result && result.kind !== 'connected' ? <p className="app-gdrive-msg app-gdrive-msg--bad">Sign-in did not finish. {result.message}</p> : null}
      {error ? <p className="app-gdrive-msg app-gdrive-msg--bad">{error}</p> : null}

      {list.length ? (
        <ul className="app-gdrive-list">
          {list.map((c) => (
            <li key={c.id} className="app-gdrive-row">
              <div className="app-gdrive-what">
                <span className="app-gdrive-name">{c.label}</span>
                <span className={'app-gdrive-state' + (c.signedIn ? ' app-gdrive-state--ok' : '')}>{c.summary}</span>
              </div>
              <button type="button" className="app-btn app-gdrive-btn" disabled={busy === c.id} onClick={() => signIn(c.id)}>
                {busy === c.id ? 'Opening Google…' : c.signedIn ? 'Sign in again' : 'Sign in with Google'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="app-gdrive-note">
        In Google Cloud, the OAuth client's <b>Authorised redirect URI</b> must be: <code>{data.redirectUri}</code>
      </p>
    </section>
  )
}
