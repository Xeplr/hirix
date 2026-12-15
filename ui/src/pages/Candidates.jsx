// CANDIDATES — the people invited to an interview: each gets a link of their
// own, and the form shows the recording, where it is stored and what happened.
//
// Nothing about candidates is written in this file: the list and the form are
// SCREENS ("candidate_list", "candidate_edit"), designed in Configure UI → Forms.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FactoryScreen } from '@xeplr/ui-factory'
import { factory } from '../api/factory.js'
import { candidateHooks } from './EditCandidate.jsx'

export default function Candidates() {
  const [screen, setScreen] = useState(null)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    factory.loadScreen('candidate_list').then(setScreen, (e) => setError(e.message))
  }, [])

  return (
    // <div className="app-page">
    <div className="app-page app-candidates">
      <div className="app-page-main">
        {error && <div className="app-error">Could not load the candidate list — {error}</div>}
        {/* loadScreen lets the list's Edit / New fetch "candidate_edit" when first opened. */}
        {screen && (
          <FactoryScreen
            document={screen}
            {...factory.screenProps}
            hooks={candidateHooks}
            // The list opens records on a page, so it asks this app where to go.
            onOpenRecord={({ id }) => navigate(id ? `/candidates/${id}` : '/candidates/new')}
          />
        )}
      </div>
    </div>
  )
}
