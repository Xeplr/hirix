import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FactoryScreen } from '@xeplr/ui-factory'
import { factory } from '../api/factory.js'
import RecordingPlayer from './RecordingPlayer.jsx'

/**
 * The candidate's page, drawn by hand to match the agreed design (approved by
 * the user on 2026-12-15: "yes please using xeplr and custom code").
 *
 * Only the DRAWING is ours. Every read and every change still goes through
 * xeplr, on the "candidate_view" screen:
 *   - the record ............ factory.fetchRecord (candidate_view)
 *   - Candidate information . details node "info"      → candidateInfo
 *   - Results ............... details node "interview" → candidateInterview
 *   - Timeline / mail history details node "journey"   → candidateJourney
 *   - Send Mail ............. button "sendMail" / "resendMail" → candidateMail
 *   - Update Result ......... button "updateResult"    → candidateResult
 *   - Edit .................. the "candidate_edit" form (FactoryScreen)
 * The recording is RecordingPlayer.jsx (the factory has no video control).
 */

const SCREEN = 'candidate_view'
const ROUND_TEXT = { first: 'First Round', second: 'Second Round', final: 'Final Round', face_to_face: 'Face-to-face' }
const RESULTS = [
  { value: 'pending', label: 'Pending', tone: 'muted' },
  { value: 'selected', label: 'Selected', tone: 'success' },
  { value: 'rejected', label: 'Rejected', tone: 'danger' },
  { value: 'on_hold', label: 'On Hold', tone: 'warning' },
  { value: 'next_round', label: 'Next Round', tone: 'success' }
]
const ACTIONS = [
  { value: 'invitation', label: 'Send Interview Invitation' },
  { value: 'resend', label: 'Resend Interview Mail' },
  { value: 'next_round', label: 'Next Round Invitation' },
  { value: 'face_to_face', label: 'Office / Face to Face Interview' }
]
const ACTION_TEXT = {
  invitation: 'Interview Invitation', resend: 'Interview Invitation (again)', next_round: 'Next Round Invitation',
  face_to_face: 'Face to Face Interview', result: 'Result'
}

function resultOf(value) {
  return RESULTS.find((r) => r.value === (value || 'pending')) || RESULTS[0]
}

function dayOf(d) {
  if (!d) return '—'
  const t = new Date(d)
  return isNaN(t) ? '—' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// "14:30" (a time input) → "2:30 PM", the way the mail writes it.
function timeText(v) {
  if (!v) return ''
  const [h, m] = v.split(':').map(Number)
  if (isNaN(h)) return v
  return ((h % 12) || 12) + ':' + String(m || 0).padStart(2, '0') + (h < 12 ? ' AM' : ' PM')
}

/* Small line icons (stroke follows the text colour, so every theme works). */
const PATHS = {
  back: 'M19 12H5M12 19l-7-7 7-7',
  more: 'M12 5h.01M12 12h.01M12 19h.01',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  user: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  round: 'M21 12a9 9 0 0 1-15.5 6.3L3 16M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M3 21v-5h5',
  calendar: 'M4 5h16v16H4zM16 3v4M8 3v4M4 10h16',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  briefcase: 'M3 7h18v13H3zM8 7V4h8v3',
  note: 'M5 3h10l4 4v14H5zM9 12h6M9 16h6'
}
function Icon({ name, size = 16 }) {
  return (
    <svg className="cd-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

function Badge({ tone, children }) {
  return <span className={'cd-badge cd-badge--' + (tone || 'muted')}>{children}</span>
}

export default function CandidateDetails({ id }) {
  const navigate = useNavigate()
  const [rec, setRec] = useState(null)
  const [info, setInfo] = useState([])
  const [results, setResults] = useState([])
  const [steps, setSteps] = useState([])
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [tab, setTab] = useState('overview')
  const refs = { overview: useRef(null), interview: useRef(null), result: useRef(null), mail: useRef(null) }

  const details = (node) => factory.fetchDetails({ screen: SCREEN, node, id }).then((d) => (d && d.sections) || [], () => [])
  const reload = () => Promise.all([
    factory.fetchRecord({ screen: SCREEN, id }),
    details('info'), details('interview'), details('journey')
  ]).then(([r, i, res, j]) => {
    setRec(r)
    setInfo((i[0] && i[0].rows) || [])
    setResults(res)
    setSteps((j.find((s) => s.kind === 'journey') || {}).steps || [])
  }, (e) => setError(e.message))
  useEffect(() => { reload() }, [id])

  if (error) return <div className="app-error">Could not load the candidate — {error}</div>
  if (!rec) return null

  const row = (label) => (info.find((r) => r.label === label) || {}).text || ''
  const interviewName = row('Interview')
  const result = resultOf(rec.result)
  const mails = steps.filter((s) => s.label === 'Mail sent')
  const lastMail = mails[mails.length - 1]
  const mailCount = Number(rec.mailsSent) || 0

  const go = (key) => {
    setTab(key)
    const el = refs[key].current
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const openEdit = () => {
    setMenuOpen(false)
    Promise.all([factory.loadScreen('candidate_edit'), factory.fetchRecord({ screen: 'candidate_edit', id })])
      .then(([doc, r]) => setEditing({ doc, r }), (e) => setError(e.message))
  }

  return (
    <div className="cd-page">
      {/* Title row */}
      <div className="cd-top">
        <button type="button" className="cd-back" onClick={() => navigate('/candidates')} aria-label="Back to candidates"><Icon name="back" size={22} /></button>
        <h1 className="cd-title">Candidate Details</h1>
        <div className="cd-top-actions">
          <button type="button" className="cd-btn cd-btn--primary" onClick={() => go('mail')}><Icon name="mail" /> Send Mail</button>
          <div className="cd-menu">
            <button type="button" className="cd-btn cd-btn--icon" onClick={() => setMenuOpen(!menuOpen)} aria-label="More"><Icon name="more" size={20} /></button>
            {menuOpen ? (
              <div className="cd-menu-list" role="menu">
                <button type="button" role="menuitem" onClick={openEdit}>Edit candidate</button>
                <button type="button" role="menuitem" onClick={() => navigate('/candidates')}>Back to candidates</button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Header: picture, name, contact, and the interview strip */}
      <section className="cd-card cd-hero" ref={refs.overview}>
        <div className="cd-hero-main">
          <div className="cd-avatar" aria-hidden="true"><Icon name="user" size={38} /></div>
          <div className="cd-hero-who">
            <div className="cd-name-row"><h2 className="cd-name">{rec.name}</h2><Badge tone={result.tone}>{result.label}</Badge></div>
            {rec.email ? <a className="cd-contact" href={'mailto:' + rec.email}><Icon name="mail" /> {rec.email}</a> : null}
            {rec.phone ? <a className="cd-contact" href={'tel:' + rec.phone}><Icon name="phone" /> {rec.phone}</a> : null}
          </div>
          <div className="cd-strip">
            <div className="cd-strip-item"><Icon name="user" size={18} /><div><span>Interview:</span><b>{interviewName || '—'}</b></div></div>
            <div className="cd-strip-item"><Icon name="round" size={18} /><div><span>Current Round</span><b>{ROUND_TEXT[rec.round] || 'First Round'}</b></div></div>
            <div className="cd-strip-item"><Icon name="calendar" size={18} /><div><span>Applied On:</span><b>{dayOf(rec.recordCreatedDate)}</b></div></div>
          </div>
        </div>
        {/* Tabs removed at the user's request (2026-12-15):
        <nav className="cd-tabs" aria-label="Sections">
          <button type="button" className={tab === 'overview' ? 'is-on' : ''} onClick={() => go('overview')}>Overview</button>
          <button type="button" className={tab === 'interview' ? 'is-on' : ''} onClick={() => go('interview')}>Interview &amp; Responses</button>
          <button type="button" className={tab === 'result' ? 'is-on' : ''} onClick={() => go('result')}>Result</button>
          <button type="button" className={tab === 'mail' ? 'is-on' : ''} onClick={() => go('mail')}>Mail History ({mailCount})</button>
        </nav>
        */}
      </section>

      {/* Candidate information */}
      <section className="cd-card">
        <div className="cd-card-head">
          <h3><Icon name="user" size={20} /> Candidate Information</h3>
          <button type="button" className="cd-btn cd-btn--outline" onClick={openEdit}><Icon name="edit" /> Edit</button>
        </div>
        <div className="cd-info">
          <dl>
            <div><dt><Icon name="user" size={14} /> Name:</dt><dd>{rec.name}</dd></div>
            <div><dt><Icon name="mail" size={14} /> Email:</dt><dd>{rec.email || '—'}</dd></div>
            <div><dt><Icon name="phone" size={14} /> Phone:</dt><dd>{rec.phone || '—'}</dd></div>
          </dl>
          <dl>
            <div><dt><Icon name="briefcase" size={14} /> Interview:</dt><dd>{interviewName || '—'}</dd></div>
            <div><dt><Icon name="round" size={14} /> Round:</dt><dd>{ROUND_TEXT[rec.round] || 'First Round'}</dd></div>
            <div><dt><Icon name="note" size={14} /> Notes:</dt><dd>{rec.notes || '—'}</dd></div>
            {rec.additionalQuestions ? <div><dt><Icon name="note" size={14} /> Additional questions:</dt><dd>{rec.additionalQuestions}</dd></div> : null}
          </dl>
        </div>
      </section>

      {/* Send / Resend Mail */}
      <div ref={refs.mail}>
        <MailCard id={id} mailCount={mailCount} lastMail={lastMail} onSent={reload} />
      </div>

      {/* Interview recording */}
      <div ref={refs.interview} className="cd-recording">
        <RecordingPlayer candidateId={id} />
      </div>

      {/* Results */}
      <div ref={refs.result}>
        <ResultsCard id={id} rec={rec} sections={results} onSaved={reload} />
      </div>

      {/* Timeline */}
      <Timeline steps={steps} results={results} feedback={rec.feedback} />

      {editing ? (
        <div className="cd-modal" role="dialog" aria-modal="true" aria-label="Edit candidate">
          <div className="cd-modal-box">
            <FactoryScreen document={editing.doc} record={editing.r} {...factory.screenProps}
              onDone={() => { setEditing(null); reload() }} />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MailCard({ id, mailCount, lastMail, onSent }) {
  const blank = { action: mailCount ? 'resend' : 'invitation', nextRound: 'second', mode: 'online', date: '', time: '', location: '', instructions: '' }
  const [f, setF] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const needsWhen = f.action === 'next_round' || f.action === 'face_to_face'

  const send = async () => {
    setNote(null)
    setBusy(true)
    try {
      let out
      if (f.action === 'invitation' && !mailCount) {
        out = await factory.pressButton({ screen: SCREEN, button: 'sendMail', id })
      } else {
        const values = { purpose: f.action === 'invitation' ? 'resend' : f.action }
        if (f.action === 'next_round') { values.nextRound = f.nextRound; values.mode = f.mode }
        if (needsWhen) { if (f.date) values.date = f.date; if (f.time) values.time = timeText(f.time) }
        if (f.action === 'face_to_face') { values.mode = 'office'; if (f.location) values.location = f.location }
        if (f.instructions.trim()) values.instructions = f.instructions.trim()
        out = await factory.pressButton({ screen: SCREEN, button: 'resendMail', id, values })
      }
      setNote({ ok: true, text: (out && out.message) || 'Mail sent.' })
      setF({ ...blank, action: 'resend' })
      onSent()
    } catch (e) {
      setNote({ ok: false, text: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="cd-card">
      <div className="cd-card-head">
        <h3><Icon name="mail" size={20} /> Send / Resend Mail</h3>
        <Badge tone={mailCount ? 'success' : 'muted'}>{mailCount ? 'Sent (' + mailCount + ')' : 'Not sent'}</Badge>
      </div>
      <div className="cd-mail">
        <div className="cd-mail-left">
          <p className="cd-muted">{lastMail ? 'Last mail sent: ' + (lastMail.at || '') + ' (' + (lastMail.sub || 'Mail') + ')' : 'No mail sent yet.'}</p>
          <fieldset className="cd-radios">
            <legend>Action <i>*</i></legend>
            {ACTIONS.map((a) => (
              <label key={a.value} className="cd-radio">
                <input type="radio" name="cd-action" value={a.value} checked={f.action === a.value} onChange={set('action')} />
                <span>{a.label}</span>
              </label>
            ))}
          </fieldset>
        </div>
        <div className="cd-mail-right">
          <div className="cd-grid">
            {f.action === 'next_round' ? (
              <>
                <label className="cd-field"><span>Next Round <i>*</i></span>
                  <select value={f.nextRound} onChange={set('nextRound')}>
                    <option value="second">Second Round</option>
                    <option value="final">Final Round</option>
                  </select>
                </label>
                <label className="cd-field"><span>Mode <i>*</i></span>
                  <select value={f.mode} onChange={set('mode')}>
                    <option value="online">Virtual (Online)</option>
                    <option value="office">At the office</option>
                  </select>
                </label>
              </>
            ) : null}
            {f.action === 'face_to_face' ? (
              <label className="cd-field cd-field--wide"><span>Office address <i>*</i></span>
                <input type="text" value={f.location} onChange={set('location')} placeholder="Where the candidate should come" />
              </label>
            ) : null}
            {needsWhen ? (
              <>
                <label className="cd-field"><span>Date <i>*</i></span>
                  <input type="date" value={f.date} min={new Date().toISOString().slice(0, 10)} onChange={set('date')} />
                </label>
                <label className="cd-field"><span>Time <i>*</i></span>
                  <input type="time" value={f.time} onChange={set('time')} />
                </label>
              </>
            ) : null}
            <label className="cd-field cd-field--wide"><span>Additional Instructions</span>
              <textarea rows={3} value={f.instructions} onChange={set('instructions')} placeholder="Please join the interview on the given date and time." />
            </label>
          </div>
        </div>
      </div>
      {note ? <p className={'cd-note ' + (note.ok ? 'cd-note--ok' : 'cd-note--bad')}>{note.text}</p> : null}
      <div className="cd-actions">
        <button type="button" className="cd-btn cd-btn--outline cd-btn--big" onClick={() => { setF(blank); setNote(null) }} disabled={busy}>Cancel</button>
        <button type="button" className="cd-btn cd-btn--primary cd-btn--big" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send Mail'}</button>
      </div>
    </section>
  )
}

function ResultsCard({ id, rec, sections, onSaved }) {
  const [result, setResult] = useState(rec.result || 'pending')
  const [feedback, setFeedback] = useState(rec.feedback || '')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  useEffect(() => { setResult(rec.result || 'pending'); setFeedback(rec.feedback || '') }, [rec.result, rec.feedback])

  const head = sections.find((s) => s.kind === 'header')
  const boxes = sections.filter((s) => s.kind !== 'header' && s.kind !== 'journey')

  const save = async () => {
    setNote(null)
    setBusy(true)
    try {
      const out = await factory.pressButton({ screen: SCREEN, button: 'updateResult', id, values: { result, feedback } })
      setNote({ ok: true, text: (out && out.message) || 'Result saved.' })
      onSaved()
    } catch (e) {
      setNote({ ok: false, text: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="cd-card">
      <h3 className="cd-plain-title">Results</h3>
      {head ? (
        <div className="cd-results-head">
          <div className="cd-name-row"><h2 className="cd-name cd-name--small">{head.title}</h2>{(head.badges || []).map((b, i) => <Badge key={i} tone={b.tone}>{b.text}</Badge>)}</div>
          {head.sub ? <p className="cd-results-sub">{head.sub}</p> : null}
        </div>
      ) : null}
      <div className="cd-results">
        <div className="cd-results-left">
          {boxes.length ? boxes.map((s, i) => (
            <div className="cd-box" key={i}>
              <h4>{s.title}</h4>
              <dl>
                {(s.rows || []).map((r, j) => (
                  <div key={j}><dt>{r.label}</dt><dd>{r.href ? <a href={r.href} target="_blank" rel="noreferrer">{r.text}</a> : r.text}</dd></div>
                ))}
              </dl>
            </div>
          )) : <p className="cd-muted">The interview has not been taken yet.</p>}
        </div>
        <div className="cd-results-right">
          <label className="cd-field"><span>Result <i>*</i></span>
            <select value={result} onChange={(e) => setResult(e.target.value)}>
              {RESULTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="cd-field"><span>Feedback</span>
            <textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="How did the candidate do?" />
          </label>
          {note ? <p className={'cd-note ' + (note.ok ? 'cd-note--ok' : 'cd-note--bad')}>{note.text}</p> : null}
          <button type="button" className="cd-btn cd-btn--primary cd-btn--big cd-btn--center" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Update Result'}</button>
        </div>
      </div>
    </section>
  )
}

function Timeline({ steps, results, feedback }) {
  const length = (() => {
    for (const s of results) for (const r of s.rows || []) if (r.label === 'Length') return r.text
    return ''
  })()
  const describe = (s) => {
    if (s.label === 'Added') return { title: 'Candidate added', text: 'Added for the interview.' }
    if (s.label === 'Mail sent') return { title: 'Mail sent – ' + (s.sub || 'Mail'), text: s.sub === 'Interview invitation' ? 'Interview link shared with the candidate.' : 'Mail sent to the candidate.' }
    if (s.label === 'Interview started') return { title: 'Interview started', text: 'The candidate opened the link and started.' }
    if (s.label === 'Questions answered') return { title: 'Questions answered', text: 'All questions answered by the candidate.' }
    if (s.label === 'Recording stored') return { title: 'Recording stored', text: 'Interview recording' + (length ? ' (' + length + ')' : '') + ' saved.' }
    if (s.label === 'Result') return s.done
      ? { title: 'Result updated – ' + s.sub, text: feedback ? 'Feedback added.' : 'No feedback yet.' }
      : { title: 'Result', text: 'Not given yet.' }
    return { title: s.label, text: s.sub || '' }
  }
  return (
    <section className="cd-card">
      <h3 className="cd-plain-title">Timeline</h3>
      <ol className="cd-timeline">
        {steps.map((s, i) => {
          const d = describe(s)
          return (
            <li key={i} className={s.done ? 'is-done' : ''}>
              <span className="cd-dot" />
              <b>{d.title}</b>
              <span className="cd-muted">{d.text}</span>
              <span className="cd-when">{s.at || '—'}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
