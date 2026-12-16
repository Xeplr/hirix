// ONE EMAIL, IN THE EMAIL DESIGNER — @xeplr/ui-factory's EmailDesignerPage
// over @xeplr/email's routes (/api/email/email-templates, api/app.js). It
// opens the company's own copy, else the one every company starts from;
// Save makes (or updates) the company's own copy and never changes the
// default for anyone else (@xeplr/email 1.3). Web only: a designer is a tool
// for building, used on a computer (ui/pages.json).
//
// The values offered as you type {{ are what the code that sends these emails
// fills in (api/screens/interview_rollout/interview-rollout.functions.js).
import { useParams } from 'react-router-dom'
import { EmailDesignerPage } from '@xeplr/ui-factory'
import { emails } from '../api/emails.js'

// Every email here is an interview invitation (picked on an interview), so
// every one is offered the same values.
const VALUES = [
  { name: 'name', label: 'The candidate\'s name' },
  { name: 'companyName', label: 'Your company\'s name' },
  { name: 'link', label: 'The candidate\'s own interview link' },
  { name: 'validUntil', label: 'The day the link stops working' },
  { name: 'message', label: 'The rollout\'s message (may be empty)' }
]

export default function EmailTemplate() {
  const { name } = useParams()
  return (
    <div className="app-page">
      <div className="app-page-main">
        <EmailDesignerPage api={emails} name={name} values={VALUES} urlKey="email" />
      </div>
    </div>
  )
}
