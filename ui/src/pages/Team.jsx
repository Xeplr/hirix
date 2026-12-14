// TEAM — the people of this company: recruiters and company admins
// (CompanyAdmin only). Adding one invites them by email when they have no
// account, and gives them the role in this company (team-member.functions.js).
//
// Nothing about the team is written here: the list and its popup form are the
// "team_member_list" and "team_member_edit" SCREENS.
import { useEffect, useState } from 'react'
import { FactoryScreen } from '@xeplr/ui-factory'
import { factory } from '../api/factory.js'

export default function Team() {
  const [screen, setScreen] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    factory.loadScreen('team_member_list').then(setScreen, (e) => setError(e.message))
  }, [])

  return (
    <div className="app-page">
      {error && <div className="app-error">Could not load the team — {error}</div>}
      {screen && <FactoryScreen document={screen} {...factory.screenProps} />}
    </div>
  )
}
