import { useState } from 'react'
import { AuthProvider, useAuth } from './context/AuthContext'
import AuthForm from './components/AuthForm'
import FloodScenarioPanel from './components/FloodScenarioPanel'
import MapView from './components/MapView'
import './style.css'
import './App.css'

function AppContent() {
  const { user, logout } = useAuth()
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [showAuth, setShowAuth] = useState(false)
  // Bumped after a scenario is pushed so MapView re-fetches /api/map/live.
  const [mapRefresh, setMapRefresh] = useState(0)

  return (
    <main className="map-wrapper">
      {user ? (
        <div className="map-user-pill">
          <span>
            {user.username} ({user.role})
          </span>
          <button type="button" className="map-auth-btn" onClick={logout}>
            Sign Out
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="map-auth-btn map-signin-floating"
          onClick={() => setShowAuth(true)}
        >
          My Account
        </button>
      )}

      <MapView selectedPoint={selectedPoint} onSelectPoint={setSelectedPoint} refreshKey={mapRefresh} />

      <FloodScenarioPanel selectedPoint={selectedPoint} onPushed={() => setMapRefresh((n) => n + 1)} />

      {showAuth && !user && (
        <div className="auth-modal-backdrop">
          <AuthForm onClose={() => setShowAuth(false)} />
        </div>
      )}
    </main>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
