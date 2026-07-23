import { useEffect, useState } from 'react'

interface HealthResponse {
  status: string
  timestamp: string
}

function App() {
  const [apiStatus, setApiStatus] = useState<'loading' | 'ok' | 'error'>('loading')
  const [apiTimestamp, setApiTimestamp] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data: HealthResponse) => {
        setApiStatus(data.status === 'ok' ? 'ok' : 'error')
        setApiTimestamp(data.timestamp)
      })
      .catch(() => setApiStatus('error'))
  }, [])

  const statusColor = apiStatus === 'ok' ? '#22c55e' : apiStatus === 'error' ? '#ef4444' : '#f59e0b'
  const statusLabel = apiStatus === 'ok' ? 'Online' : apiStatus === 'error' ? 'Offline' : 'Verificando...'

  return (
    <div className="container">
      <div className="card">
        <div className="logo-row">
          <span className="logo-icon">🌾</span>
          <h1>Connect Agro <span className="version">V2</span></h1>
        </div>

        <p className="tagline">
          CRM &amp; Analytics para agências de marketing agro
        </p>

        <div className="divider" />

        <div className="status-row">
          <span className="status-dot" style={{ background: statusColor }} />
          <span className="status-label">API: <strong>{statusLabel}</strong></span>
          {apiTimestamp && (
            <span className="status-time">
              {new Date(apiTimestamp).toLocaleTimeString('pt-BR')}
            </span>
          )}
        </div>

        <div className="divider" />

        <div className="stack-grid">
          <div className="stack-item">
            <span className="stack-icon">⚙️</span>
            <span>NestJS</span>
          </div>
          <div className="stack-item">
            <span className="stack-icon">⚛️</span>
            <span>React + Vite</span>
          </div>
          <div className="stack-item">
            <span className="stack-icon">🐘</span>
            <span>PostgreSQL</span>
          </div>
          <div className="stack-item">
            <span className="stack-icon">🔴</span>
            <span>Redis + BullMQ</span>
          </div>
        </div>

        <div className="divider" />

        <p className="fase-badge">
          🚧 Fase 0 — Fundação do Repositório concluída
        </p>
      </div>
    </div>
  )
}

export default App
