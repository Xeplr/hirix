// MY INTERVIEWS — a signed-in candidate's own invitations, in every company
// that invited them (the Candidate role's page). Outside the company picker:
// a candidate belongs to no company.
//
// Nothing about it is written here: the list is the "my_interview_list"
// SCREEN, whose rows the server function myInterviews works out (matched by
// the signed-in email). Each row's "…" → Open the interview opens its link.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FactoryScreen } from '@xeplr/ui-factory'
import { factory } from '../api/factory.js'

export default function MyInterviews() {
  const [screen, setScreen] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    factory.loadScreen('my_interview_list').then(setScreen, (e) => setError(e.message))
  }, [])

  return (
    <div className="app-page">
      {error && <div className="app-error">Could not load your interviews — {error}</div>}
      {screen && <FactoryScreen document={screen} {...factory.screenProps} />}
      {/* Hiring too? Adding a company makes you its admin (routes/tenants.js). */}
      <p className="app-sub">Hiring? <Link to="/select" state={{ hiring: true }}>Add your company</Link> — you become its admin.</p>
    </div>
  )
}
