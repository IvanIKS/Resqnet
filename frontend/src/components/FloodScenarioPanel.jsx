import { useState } from 'react'
import { fetchExtent, getSimulationDisasterId, pushExtentToLiveMap, runScenario } from '../api/flood'

const km2 = (v) => (v == null ? '—' : `${Number(v).toFixed(2)} km²`)

export default function FloodScenarioPanel({ selectedPoint, onPushed }) {
  const [mode, setMode] = useState('demo')
  const [sideKm, setSideKm] = useState(10)
  const [hours, setHours] = useState(24)
  const [startUtc, setStartUtc] = useState('2023-05-16T17:14')

  const [running, setRunning] = useState(false)
  const [phase, setPhase] = useState('')
  const [report, setReport] = useState(null)
  const [jobId, setJobId] = useState(null)

  const [pushing, setPushing] = useState(false)
  const [pushMsg, setPushMsg] = useState('')
  const [error, setError] = useState(null)

  const run = async () => {
    setRunning(true)
    setError(null)
    setReport(null)
    setPushMsg('')
    try {
      const config = {
        mode,
        lat: selectedPoint?.lat ?? 44.26,
        lon: selectedPoint?.lon ?? 12.04,
        side_km: Number(sideKm),
        hours: Number(hours),
        start_utc: mode === 'historical' ? `${startUtc}:00Z` : '2023-05-16T17:14:00Z',
      }
      const result = await runScenario(config, setPhase)
      setJobId(result.id)
      setReport(result.report)
      setPhase('Done.')
    } catch (e) {
      setError(e.message)
      setPhase('')
    } finally {
      setRunning(false)
    }
  }

  const push = async () => {
    if (!jobId || !report) return
    setPushing(true)
    setError(null)
    setPushMsg('')
    try {
      const disasterId = await getSimulationDisasterId()
      const extent = await fetchExtent(jobId)
      const label = `Simulated flood ${report.start_utc} → ${report.end_utc}`
      const created = await pushExtentToLiveMap(extent, { jobId, disasterId, label })
      setPushMsg(
        created > 0
          ? `Pushed ${created} simulated area(s) to the live map.`
          : 'Scenario produced no flooded area above threshold.',
      )
      onPushed?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setPushing(false)
    }
  }

  return (
    <div className="sim-panel">
      <h2 className="sim-title">Flood scenario</h2>
      <p className="sim-sub">FloodLab Rapid — research screening, not an operational warning.</p>

      <label className="sim-field">
        Mode
        <select value={mode} onChange={(e) => setMode(e.target.value)} disabled={running}>
          <option value="demo">Forlì demo (offline)</option>
          <option value="forecast">Forecast (next {hours}h)</option>
          <option value="historical">Historical</option>
        </select>
      </label>

      {mode !== 'demo' && (
        <>
          <p className="sim-note">
            {selectedPoint
              ? `Point: ${selectedPoint.lat.toFixed(4)}, ${selectedPoint.lon.toFixed(4)} (click the map to change)`
              : 'Click the map to choose a point (defaults to Forlì).'}
          </p>
          <div className="sim-row">
            <label className="sim-field">
              Side (km)
              <input type="number" min="1" max="14" value={sideKm} onChange={(e) => setSideKm(e.target.value)} disabled={running} />
            </label>
            <label className="sim-field">
              Horizon
              <select value={hours} onChange={(e) => setHours(e.target.value)} disabled={running}>
                <option value={24}>24h</option>
                <option value={48}>48h</option>
                <option value={72}>72h</option>
              </select>
            </label>
          </div>
          {mode === 'historical' && (
            <label className="sim-field">
              Start (UTC)
              <input type="datetime-local" value={startUtc} onChange={(e) => setStartUtc(e.target.value)} disabled={running} />
            </label>
          )}
        </>
      )}

      <button type="button" className="sim-btn" onClick={run} disabled={running}>
        {running ? 'Running…' : 'Run scenario'}
      </button>

      {phase && <p className="sim-phase">{phase}</p>}
      {error && <p className="sim-error">{error}</p>}

      {report && (
        <div className="sim-report">
          <div className="sim-kpis">
            <div><b>{km2(report.areas?.mid?.area_km2)}</b><small>mid extent</small></div>
            <div><b>{km2(report.areas?.low?.area_km2)}–{km2(report.areas?.high?.area_km2)}</b><small>scenario range</small></div>
            <div><b>{Number(report.runtime_s ?? 0).toFixed(1)}s</b><small>runtime</small></div>
            <div><b>{report.extent_polygons ?? 0}</b><small>polygons</small></div>
          </div>
          <p className="sim-status">
            {report.status === 'partial_scenario' ? '⚠ Partial scenario — ' : 'Scenario estimate — '}
            rain: {report.components?.rain ? 'yes' : 'no'}; river: {report.components?.river ? 'JRC estimate' : 'unknown'}
          </p>
          <button type="button" className="sim-btn sim-btn-push" onClick={push} disabled={pushing}>
            {pushing ? 'Pushing…' : 'Push to live map (as simulated)'}
          </button>
          {pushMsg && <p className="sim-ok">{pushMsg}</p>}
        </div>
      )}
    </div>
  )
}
