import { useState } from 'react'
import Home from './components/Home.jsx'
import DustGame from './components/DustGame.jsx'
import OrganizeGame from './components/OrganizeGame.jsx'
import { loadDustSave, loadOrganizeSave } from './game/save.js'
import './App.css'

export default function App() {
  const [session, setSession] = useState({ mode: 'home' })

  function startMode(mode, resume) {
    if (mode === 'dust') {
      setSession({
        mode,
        save: resume ? loadDustSave() : null,
      })
      return
    }
    if (mode === 'organize') {
      setSession({
        mode,
        save: resume ? loadOrganizeSave() : null,
      })
      return
    }
    setSession({ mode: 'home' })
  }

  return (
    <div className="app-shell">
      {session.mode === 'home' && <Home onStart={startMode} />}
      {session.mode === 'dust' && (
        <DustGame savedState={session.save} onBack={() => setSession({ mode: 'home' })} />
      )}
      {session.mode === 'organize' && (
        <OrganizeGame savedState={session.save} onBack={() => setSession({ mode: 'home' })} />
      )}
    </div>
  )
}
