import { useEffect, useState } from 'react'

interface HealthResponse {
  ok: boolean
  php_version: string
  db_configured: boolean
  db_connected: boolean
}

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/health.php')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return (await res.json()) as HealthResponse
      })
      .then((data) => {
        if (!cancelled) setHealth(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unknown error')
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="card">
      <h1>yonitetsu.skr.jp</h1>
      <p className="subtitle">Vite + React + PHP API デプロイ確認ページ</p>

      <section className="status-box" aria-label="サーバー疎通状態">
        <div className="status-row">
          <span>フロントエンド (React / Vite)</span>
          <span className="badge ok">OK</span>
        </div>

        <div className="status-row">
          <span>PHP API (/api/health.php)</span>
          {health ? (
            <span className="badge ok">PHP {health.php_version}</span>
          ) : error ? (
            <span className="badge err">{error}</span>
          ) : (
            <span className="badge warn">Checking...</span>
          )}
        </div>

        <div className="status-row">
          <span>MySQL 接続</span>
          {!health ? (
            <span className="badge warn">-</span>
          ) : health.db_connected ? (
            <span className="badge ok">Connected</span>
          ) : health.db_configured ? (
            <span className="badge err">Connection Failed</span>
          ) : (
            <span className="badge warn">未設定 (.env)</span>
          )}
        </div>
      </section>
    </main>
  )
}
