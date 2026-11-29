// Orchestration glue between the standalone FloodLab Rapid service (/flood) and
// the RESQNET backend (/api). The frontend drives both: it runs a flood
// scenario, then pushes the resulting extent into the live map as a *simulated*
// disaster area (kind=simulated_flood) so it is drawn but never affects
// operational calculations.

const SIMULATION_DISASTER_NAME = 'Scenario simulations'
const SIMULATED_SOURCE = 'FloodLab Rapid 0.1 (scenario)'

async function asJson(res) {
  const body = await res.json()
  if (!res.ok) {
    const detail = body && body.detail
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail || body))
  }
  return body
}

// Submit a scenario config and poll until it finishes. onPhase(text) reports
// progress. Resolves to { id, report }.
export async function runScenario(config, onPhase = () => {}) {
  const form = new FormData()
  form.append('config', JSON.stringify(config))
  onPhase('Submitting…')
  const { id } = await asJson(await fetch('/flood/api/jobs', { method: 'POST', body: form }))
  const started = performance.now()
  for (;;) {
    const status = await asJson(await fetch(`/flood/api/jobs/${id}`))
    if (status.state === 'failed') throw new Error(status.error || 'Scenario failed')
    if (status.state === 'done') return { id, report: status.report }
    const secs = Math.round((performance.now() - started) / 1000)
    onPhase(`${status.phase || 'Running'} · ${secs}s`)
    await new Promise((r) => setTimeout(r, 800))
  }
}

export async function fetchExtent(id, name = 'flood_extent.geojson') {
  return asJson(await fetch(`/flood/api/jobs/${id}/files/${name}`))
}

// Find the pre-seeded container disaster that simulated areas attach to.
// Note: the disaster routes are mounted at the root ('/disaster*'), not '/api'.
export async function getSimulationDisasterId() {
  const disasters = await asJson(await fetch('/disaster/all'))
  const match = disasters.find((d) => d.name === SIMULATION_DISASTER_NAME)
  if (!match) throw new Error(`Seed disaster "${SIMULATION_DISASTER_NAME}" not found`)
  return match.id
}

// GeoJSON ring [[lon,lat],...] -> WKT coordinate list "lon lat, lon lat".
const ring = (coords) => coords.map(([lon, lat]) => `${lon} ${lat}`).join(', ')
// A GeoJSON Polygon (rings = exterior + holes) -> WKT "POLYGON((...),(...))".
const polygonWkt = (rings) => `POLYGON(${rings.map((r) => `(${ring(r)})`).join(', ')})`

// Each Polygon part becomes one disaster_areas row (the column type is POLYGON).
function polygonsOf(featureCollection) {
  const out = []
  for (const f of featureCollection.features || []) {
    const g = f.geometry
    if (!g) continue
    if (g.type === 'Polygon') out.push(g.coordinates)
    else if (g.type === 'MultiPolygon') out.push(...g.coordinates)
  }
  return out
}

// Push a scenario extent into the live map as simulated disaster areas. Left
// untimed on purpose so the overlay is always drawn regardless of replay time.
// Returns the number of areas created.
export async function pushExtentToLiveMap(featureCollection, { jobId, disasterId, label }) {
  const polygons = polygonsOf(featureCollection)
  let created = 0
  for (let i = 0; i < polygons.length; i++) {
    await asJson(
      await fetch('/disasterArea', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${label} #${i + 1}`,
          disaster_id: disasterId,
          area: polygonWkt(polygons[i]),
          kind: 'simulated_flood',
          source: SIMULATED_SOURCE,
          product: jobId,
        }),
      }),
    )
    created++
  }
  return created
}
