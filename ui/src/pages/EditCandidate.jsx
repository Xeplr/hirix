// THE CANDIDATE FORM — and what the candidate screens do in the browser.
//
// The form itself is the "candidate_edit" screen, designed in Configure UI → Forms. This
// module holds its HOOKS, used by this page, by the Candidates list and by the
// popup the list opens.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FactoryScreen, FactoryHooks } from '@xeplr/ui-factory'
import { factory } from '../api/factory.js'
import RecordingPlayer from './RecordingPlayer.jsx'
import CandidateDetails from './CandidateDetails.jsx'

// ── WHAT THE TASK SCREENS DO IN THE BROWSER ──────────────────────────────
// Every method runs the default (super). Change the ones you need; leave the
// rest as they are.
//
//   before    change the input, then call super
//   after     call super, then use or change what it returns
//   override  do not call super
//
// ctx.screen says which screen is calling ("candidate_list" or "candidate_edit").
// Keep them as methods (save(values, ctx) { … }) — super does not work in
// arrow functions. Rules that must hold belong in a server function
// (api/functions/), named in the screen's events.
export class CandidateHooks extends FactoryHooks {
  /** A list's rows (ctx.many), or the record Edit opens (ctx.id). */
  get(ctx) {
    return super.get(ctx)
  }

  /** The Save button — one AJAX call. Returns the saved record. */
  save(values, ctx) {
    return super.save(values, ctx)
  }

  /** A list row, after the person confirmed. */
  delete(record, ctx) {
    return super.delete(record, ctx)
  }

  /**
   * Before a stepper moves — Next, Back, or a click on the bar.
   *
   * Return false to stay where you are, or a step (its key or its number) to
   * go there instead. ctx.disable(['planning']) rules steps out — they stay on
   * the bar, struck through, and Next and Back pass over them; ctx.enable()
   * brings them all back. The step's own required fields are checked before
   * this runs, so this is for your rules, not theirs. For example:
   *
   *   if (ctx.from === 0 && ctx.values.priority === 'low') {
   *     ctx.disable(['planning'])
   *     return 'attachment'
   *   }
   *   ctx.enable()
   */
  step(ctx) {
    return super.step(ctx)
  }

  /** Extra row buttons beside Edit / Delete: [{ label, onClick: (record, ctx) => … }]. ctx.refresh() reloads. */
  actions(ctx) {
    return super.actions(ctx)
  }
}

export const candidateHooks = new CandidateHooks()

// // The candidate's page (the "candidate_view" screen) tells this page which tab
// // is open, so the recording shows on "Interview & Responses" (approved
// // 2026-12-15: the factory has no video control to put inside a tab).
// const RESPONSES_TAB = 1
// class CandidateViewHooks extends CandidateHooks {
//   constructor(onTab) {
//     super()
//     this.onTab = onTab
//   }

//   step(ctx) {
//     const go = super.step(ctx)
//     if (go !== false) this.onTab(ctx.to === 'responses' ? RESPONSES_TAB : Number(ctx.to))
//     return go
//   }
// }

/**
 * The candidate form on a page of its own — /candidates/new, or /candidates/:id for one
 * that exists. The list sends people here (its "Opens in" is a page).
 *
 * Nothing is written while typing. Save sends the record (one AJAX call, never
 * a form submit) and comes back to the list; Cancel comes back without
 * saving, asking first if anything is unsaved. Both go through onDone.
 */
export default function EditCandidate({ record }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [screen, setScreen] = useState(null)
  const [rec, setRec] = useState(record || null)
  const [error, setError] = useState(null)

  useEffect(() => {
    factory.loadScreen('candidate_edit').then(setScreen, (e) => setError(e.message))
  }, [])

  // The record as it is NOW, through the server's events — not a copy the
  // list happened to have.
  useEffect(() => {
    if (record || !id || id === 'new') return
    factory.fetchRecord({ screen: 'candidate_edit', id }).then(setRec, (e) => setError(e.message))
  }, [id, record])

  if (error) return <div className="app-error">Could not load the candidate form — {error}</div>
  if (!screen || (id && id !== 'new' && !rec)) return null
  // return (
  //   <FactoryScreen
  //     document={screen}
  //     record={rec}
  //     {...factory.screenProps}
  //     hooks={candidateHooks}
  //     onDone={() => navigate('/candidates')}
  //   />
  // )
  // The recording plays above the form, for a candidate that exists
  // (RecordingPlayer.jsx — the factory has no video control).
  const candidateId = (rec && rec.id) || (id !== 'new' ? id : null)
  // return (
  //   <>
  //     {candidateId ? <RecordingPlayer candidateId={candidateId} /> : null}
  //     <FactoryScreen
  //       document={screen}
  //       record={rec}
  //       {...factory.screenProps}
  //       hooks={candidateHooks}
  //       onDone={() => navigate('/candidates')}
  //     />
  //   </>
  // )
  // A candidate that exists opens on their page; a new one on the form.
  // if (candidateId) return <CandidatePage id={candidateId} />
  if (candidateId) return <CandidateDetails id={candidateId} />
  return (
    <FactoryScreen
      document={screen}
      record={rec}
      {...factory.screenProps}
      hooks={candidateHooks}
      onDone={() => navigate('/candidates')}
    />
  )
}

// /**
//  * The candidate's page — the "candidate_view" screen: the header, Send / Resend
//  * Mail and Edit (which opens the "candidate_edit" form in a popup), the tabs,
//  * the result and the mail history. The recording plays under the
//  * "Interview & Responses" tab (RecordingPlayer.jsx).
//  */
// function CandidatePage({ id }) {
//   const [screen, setScreen] = useState(null)
//   const [rec, setRec] = useState(null)
//   const [error, setError] = useState(null)
//   const [tab, setTab] = useState(0)
//   const [hooks] = useState(() => new CandidateViewHooks(setTab))

//   useEffect(() => {
//     factory.loadScreen('candidate_view').then(setScreen, (e) => setError(e.message))
//     factory.loadScreen('candidate_edit').catch(() => {})
//   }, [])

//   useEffect(() => {
//     factory.fetchRecord({ screen: 'candidate_view', id }).then(setRec, (e) => setError(e.message))
//   }, [id])

//   if (error) return <div className="app-error">Could not load the candidate — {error}</div>
//   if (!screen || !rec) return null
//   return (
//     <>
//       <FactoryScreen document={screen} record={rec} {...factory.screenProps} hooks={hooks} />
//       {tab === RESPONSES_TAB ? <RecordingPlayer candidateId={id} /> : null}
//     </>
//   )
// }

/**
 * The candidate's page — everything on one page: the "candidate_view" screen
 * (header, Send / Resend Mail, Edit — which opens the "candidate_edit" form in a
 * popup —, information, results, mail history, activity, timeline), with the
 * recording (RecordingPlayer.jsx — the factory has no video control) between
 * its top part and the rest. One screen document, drawn in two parts; after a
 * button or an Edit the record is read again, so both parts show it as it is.
 */
// const TOP_PART = ['header', 'topButtons', 'info', 'candidateDetails']
const TOP_PART = ['pageTitle', 'header', 'topButtons', 'info']
function CandidatePage({ id }) {
  const [screen, setScreen] = useState(null)
  const [rec, setRec] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    factory.loadScreen('candidate_view').then(setScreen, (e) => setError(e.message))
    factory.loadScreen('candidate_edit').catch(() => {})
  }, [])

  const reload = () => factory.fetchRecord({ screen: 'candidate_view', id }).then(setRec, (e) => setError(e.message))
  useEffect(() => { reload() }, [id])

  if (error) return <div className="app-error">Could not load the candidate — {error}</div>
  if (!screen || !rec) return null
  const top = { ...screen, nodes: screen.nodes.filter((n) => TOP_PART.includes(n.id)) }
  const rest = { ...screen, nodes: screen.nodes.filter((n) => !TOP_PART.includes(n.id)) }
  return (
    <>
      <FactoryScreen document={top} record={rec} {...factory.screenProps} hooks={candidateHooks} onButtonDone={reload} />
      <RecordingPlayer candidateId={id} />
      <FactoryScreen document={rest} record={rec} {...factory.screenProps} hooks={candidateHooks} onButtonDone={reload} />
    </>
  )
}
