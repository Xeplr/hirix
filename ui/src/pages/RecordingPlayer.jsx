// THE CANDIDATE'S RECORDING, PLAYED ON THEIR PAGE (/candidates/:id).
//
// Hand-written on purpose (the person chose it, 2026-12-14): @xeplr/ui-factory
// has no video control. Asks the API for a short-lived play address
// (GET /api/recordings/:id/watch, routes/recordings.js) and plays it in the
// browser's own player — seeking works, the video streams from the local copy
// or the interview's S3 bucket and the keys never reach the browser. Below it,
// each question and each answer is a moment to jump to.
//
// Web only: the phone app (mobile/) draws the screens natively and has no
// player yet.
import { useEffect, useRef, useState } from 'react'
import { authFetch } from '@xeplr/ui-account'

function clock(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

export default function RecordingPlayer({ candidateId }) {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)
  const video = useRef(null)

  useEffect(() => {
    let live = true
    setInfo(null); setError(null)
    authFetch('/api/recordings/' + encodeURIComponent(candidateId) + '/watch')
      .then((r) => { if (live) setInfo(r) }, (e) => { if (live) setError(e.message || 'Could not open the recording.') })
    return () => { live = false }
  }, [candidateId])

  function jump(ms) {
    const v = video.current
    if (!v) return
    v.currentTime = (Number(ms) || 0) / 1000
    v.play().catch(() => {})
  }

  if (!info && !error) return <section className="app-recording"><p className="app-recording-note">Loading the recording…</p></section>

  return (
    <section className="app-recording" aria-label="Interview recording">
      <div className="app-recording-head">
        <h2>Interview recording</h2>
        {info && info.lengthSeconds ? <span className="app-recording-length">{clock(info.lengthSeconds * 1000)}</span> : null}
      </div>

      {error ? <p className="app-recording-note">{error}</p> : null}

      {info && info.status === 'ready' ? (
        // <>
        // The video and its moments side by side (stacked on a phone).
        <div className="app-recording-body">
          <video ref={video} className="app-recording-video" controls preload="metadata" playsInline>
            <source src={info.url} type={info.type} />
            Your browser cannot play this video. Use Chrome or Edge.
          </video>
          {info.moments && info.moments.length ? (
            <div className="app-recording-moments">
              <span className="app-recording-label">Jump to</span>
              <ul>
                {info.moments.map((m, i) => (
                  <li key={i}>
                    <button type="button" className="app-recording-moment" onClick={() => jump(m.atMs)}>
                      <span className="app-recording-time">{clock(m.atMs)}</span>
                      <span className="app-recording-what">
                        {m.kind === 'question' ? 'Question ' + m.number : 'Answer ' + m.number + ' starts'}
                        {m.kind === 'question' && m.text ? <span className="app-recording-text"> · {m.text}</span> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        // </>
      ) : null}

      {info && info.status === 'elsewhere' ? (
        <p className="app-recording-note">{info.message} <a href={info.href} target="_blank" rel="noreferrer">Open in Google Drive</a></p>
      ) : null}

      {info && info.status === 'none' ? <p className="app-recording-note">{info.message}</p> : null}
    </section>
  )
}
