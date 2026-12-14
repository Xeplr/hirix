// INTERVIEWS — the interviews a recruiter sets up: the questions asked, how
// long to think and answer, where recordings are stored.
//
// Nothing about interviews is written in this file: the list and the form are
// SCREENS ("interview_list", "interview_edit"), designed in Configure UI → Forms.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FactoryScreen } from '@xeplr/ui-factory'
import { factory } from '../api/factory.js'
import { interviewHooks } from './EditInterview.jsx'

export default function Interviews() {
  const [screen, setScreen] = useState(null)
  const [error, setError] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    factory.loadScreen('interview_list').then(setScreen, (e) => setError(e.message))
  }, [])

  return (
    <div className="app-page">
      <div className="app-page-main">
        {error && <div className="app-error">Could not load the interview list — {error}</div>}
        {/* loadScreen lets the list's Edit / New fetch "interview_edit" when first opened. */}
        {screen && (
          <FactoryScreen
            document={screen}
            {...factory.screenProps}
            hooks={interviewHooks}
            // The list opens records on a page, so it asks this app where to go.
            onOpenRecord={({ id }) => navigate(id ? `/interviews/${id}` : '/interviews/new')}
          />
        )}
      </div>
    </div>
  )
}
