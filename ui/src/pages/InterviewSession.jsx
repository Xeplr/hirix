// THE CANDIDATE'S PAGE — /interview/:token, opened from the link a recruiter
// sends. No sign-in: the token in the address IS the permission, checked by
// the API on every call (api/routes/interviewSession.js).
//
// Nothing about the session is drawn here. The page is the published
// "interview_session" SCREEN — one `recorder` control (@xeplr/ui-factory),
// which checks the browser (Chrome or Edge, one screen, full screen), turns
// the camera on, walks the questions and records ONE video. This file only
// hands it the questions and where the video goes:
//
//   start      → POST /api/interview-session/:token/start
//   sendChunk  → PUT  /api/interview-session/:token/chunk?seq=N  (in order;
//                the same seq is sent again on a retry, and the server writes
//                it at its offset, so a retry never doubles bytes)
//   log        → POST /api/interview-session/:token/event
//   finish     → POST /api/interview-session/:token/finish
//
// A refusal the candidate cannot fix by trying again (link used, expired,
// interview closed) comes back with `fatal`, and the recorder stops retrying.
// import { useEffect, useMemo, useState } from 'react'
// import { useParams } from 'react-router-dom'
// import { FactoryScreen } from '@xeplr/ui-factory'
//
// const BASE = '/api/interview-session/'
//
// BEFORE THE INTERVIEW: THE CANDIDATE'S DETAILS (2026-12-15). The page first
// shows xeplr's own "candidate_profile_edit" form — the screen as published,
// sent with the session — and only once it is saved, the interview. It is
// saved by @xeplr/factory's own routes (save, checks, the ID card's upload),
// mounted for this link at /api/interview-form/<token> (routes/candidateForm.js);
// the token in that address is the key, so plain fetch is enough — the
// candidate has no account. Moving on after Save is the form's front-end
// hook (save → super, then onSaved).
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { FactoryScreen, FactoryHooks, createFactoryApi } from '@xeplr/ui-factory'

const BASE = '/api/interview-session/'
const FORM_BASE = '/api/interview-form/'

/** The details form's hooks: every method runs the default; after Save, the interview. */
class ProfileHooks extends FactoryHooks {
  constructor(onSaved) {
    super()
    this.onSaved = onSaved
  }

  save(values, ctx) {
    return Promise.resolve(super.save(values, ctx)).then((saved) => {
      this.onSaved()
      return saved
    })
  }
}

/** One call; a refusal becomes an Error carrying the server's words and `fatal`. */
async function call(url, init) {
  const res = await fetch(url, init)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(body.error || 'The server answered ' + res.status + '.')
    err.status = res.status
    err.code = body.code
    err.fatal = Boolean(body.fatal)
    throw err
  }
  return body
}

function json(body, signal) {
  return { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal }
}

export default function InterviewSession() {
  const { token } = useParams()
  const [session, setSession] = useState(null)
  const [error, setError] = useState(null)
  const path = BASE + encodeURIComponent(token || '')

  useEffect(() => {
    const ctl = new AbortController()
    call(path, { signal: ctl.signal }).then(setSession, (e) => { if (e.name !== 'AbortError') setError(e.message) })
    return () => ctl.abort()
  }, [path])

  const recording = useMemo(() => session && {
    session: { questions: session.questions, who: session.who },
    start: ({ mimeType, signal }) => call(path + '/start', json({ mimeType }, signal)),
    sendChunk: (blob, { seq, signal }) => call(path + '/chunk?seq=' + seq, {
      method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: blob, signal
    }),
    log: (entry) => call(path + '/event', json(entry)),
    finish: (summary) => call(path + '/finish', json(summary))
  }, [session, path])

  // xeplr's form API for this link, and the details form's hooks.
  const [profileSent, setProfileSent] = useState(false)
  const profileApi = useMemo(() => createFactoryApi({
    fetch: (url, init) => window.fetch(url, init),
    base: FORM_BASE + encodeURIComponent(token || '')
  }), [token])
  const profileHooks = useMemo(() => new ProfileHooks(() => setProfileSent(true)), [])

  if (error) {
    return (
      <div className="app-page app-interview">
        <div className="app-error">{error}</div>
      </div>
    )
  }
  if (!session) return null
  // return (
  //   <div className="app-page app-interview">
  //     <FactoryScreen document={session.screen} recording={recording} />
  //   </div>
  // )
  const needsProfile = session.profile && !session.profile.done && !profileSent
  return (
    <div className="app-page app-interview">
      {needsProfile
        ? <FactoryScreen document={session.profile.screen} {...profileApi.screenProps} hooks={profileHooks} />
        : <FactoryScreen document={session.screen} recording={recording} />}
    </div>
  )
}
