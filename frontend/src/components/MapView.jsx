import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleMarker, GeoJSON, MapContainer, TileLayer, useMapEvents, Marker, Popup } from 'react-leaflet'
import { useEffect, useState } from 'react'
import { GeoJSON, MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// EMSR444 AOI02 (Chernivtsi) replay, see backend/demo/bild_demo_db.py.
const DEFAULT_AT = '2020-06-27T00:00:00Z'
const DEFAULT_CENTER = [48.295, 25.925]
const DEFAULT_ZOOM = 14
const REFRESH_DELAY_MS = 400

const ROAD_STYLES = {
  closed: { color: '#d7263d', weight: 4, opacity: 0.9 },
  mapped_option: { color: '#7a7f87', weight: 2, opacity: 0.75 },
  unknown: { color: '#e0a800', weight: 2, opacity: 0.85, dashArray: '6 5' },
}

const ROUTE_STYLES = {
  closed: { color: '#d7263d', weight: 7, opacity: 1 },
  // Dark charcoal: a drawn route never looks "safe" (unknown != safe).
  mapped_option: { color: '#2b2f36', weight: 7, opacity: 1 },
  unknown: { color: '#e0a800', weight: 7, opacity: 1, dashArray: '10 6' },
}

const ROUTE_STATUS_LABELS = {
  closed: 'Затоплено',
  mapped_option: 'Не перевірено',
  unknown: 'Немає даних',
}

// Dark blue water (CEMS observed flood); stays distinct from the charcoal route line.
const WATER_STYLE = { color: '#1e3a8a', weight: 1, fillColor: '#1d4ed8', fillOpacity: 0.4 }

const EVACUATION_POINT_COLOR = '#2563eb'

const VERDICT_COLORS = {
  authenticated: '#111827',
  rejected: '#d7263d',
}

function replayAt() {
  const param = new URLSearchParams(window.location.search).get('at')
  return param || DEFAULT_AT
}

function formatUtc(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`
}

function formatDistance(meters) {
  if (meters == null) return '—'
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} км` : `${Math.round(meters)} м`
}

function featureStyle(feature) {
  const p = feature.properties
  if (p.kind === 'disaster_area') {
    return WATER_STYLE
  }
  if (p.kind === 'settlement') {
    return { color: '#6b4fa3', weight: 1, fillOpacity: 0.05, dashArray: '2 4' }
  }
  if (p.kind === 'road') return ROAD_STYLES[p.route_status] || ROAD_STYLES.unknown
  return {}
}

function pointToLayer(feature, latlng) {
  const p = feature.properties
  if (p.kind === 'evacuation_point') {
    const color = p.in_danger ? '#d7263d' : EVACUATION_POINT_COLOR
    return L.circleMarker(latlng, { radius: 9, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 })
  }
  const color = VERDICT_COLORS[p.osnma_verdict] || '#8a8f98'
  return L.circleMarker(latlng, { radius: 5, color: '#fff', weight: 1, fillColor: color, fillOpacity: 1 })
}

function popupText(p) {
  switch (p.kind) {
    case 'road':
      return `Дорога #${p.id}: ${ROUTE_STATUS_LABELS[p.route_status] || p.route_status}${p.reason ? ` (${p.reason})` : ''}`
    case 'disaster_area':
      return `${p.disaster_name || 'Зона затоплення'}${p.since ? ` · з ${formatUtc(p.since)}` : ''}`
    case 'evacuation_point':
      return `${p.name || 'Пункт евакуації'}${p.in_danger ? ' · у зоні води' : ''}`
    case 'settlement':
      return `${p.name || 'Населений пункт'}${p.population ? ` · ${p.population} осіб` : ''}`
    case 'field_report':
      return `Звіт з поля: ${p.status} · OSNMA: ${p.osnma_verdict || 'немає'}`
    default:
      return p.kind
  }
}

function onEachFeature(feature, layer) {
  // Leaflet renders string popups as HTML; a text node keeps API data inert.
  const el = document.createElement('div')
  el.textContent = popupText(feature.properties)
  layer.bindPopup(el)
}

function bboxOf(map) {
  const b = map.getBounds()
  // A map that has not been laid out yet has zero-size bounds, which the API rejects.
  if (b.getWest() >= b.getEast() || b.getSouth() >= b.getNorth()) return null
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((v) => v.toFixed(5)).join(',')
}

function MapEvents({ onViewChange, onClick }) {
  const timer = useRef(null)
  const map = useMapEvents({
    moveend() {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        const bbox = bboxOf(map)
        if (bbox) onViewChange(bbox)
      }, REFRESH_DELAY_MS)
    },
    resize() {
      map.fire('moveend')
    },
    click(e) {
      onClick({ lat: e.latlng.lat, lon: e.latlng.lng })
    },
  })
  useEffect(() => {
    const bbox = bboxOf(map)
    if (bbox) onViewChange(bbox)
    return () => clearTimeout(timer.current)
  }, [map, onViewChange])
  return null
}

// Real observed floods are solid blue; simulated scenarios are a dashed deep
// blue outline so a dispatcher can never mistake a what-if for an observation.
function styleFeature(feature) {
  const p = feature.properties || {}
  if (p.kind === 'disaster_area') {
    return p.simulated
      ? { color: '#1e3a8a', weight: 2, dashArray: '6 4', fillColor: '#1e3a8a', fillOpacity: 0.18 }
      : { color: '#2b6cff', weight: 1, fillColor: '#3b82f6', fillOpacity: 0.35 }
  }
  if (p.kind === 'road') {
    return { color: p.flooded ? '#d7263d' : '#5aa469', weight: p.flooded ? 4 : 2 }
  }
  if (p.kind === 'settlement') {
    return { color: '#8a6d3b', weight: 1, fillColor: p.affected ? '#d7263d' : '#9ca3af', fillOpacity: 0.12 }
  }
  return { color: '#888', weight: 1 }
}

function pointToLayer(feature, latlng) {
  const p = feature.properties || {}
  return L.circleMarker(latlng, {
    radius: 6,
    color: p.in_danger ? '#d7263d' : '#2f855a',
    fillColor: p.in_danger ? '#d7263d' : '#2f855a',
    fillOpacity: 0.85,
    weight: 1,
  })
}

function onEachFeature(feature, layer) {
  const p = feature.properties || {}
  if (p.kind === 'disaster_area') {
    layer.bindPopup(
      p.simulated
        ? `<b>⚠ SIMULATED flood</b><br>${p.name || ''}<br><small>${p.source || 'scenario'} — not an observation; excluded from operations</small>`
        : `<b>Flood area</b><br>${p.name || ''}<br><small>${p.untimed ? 'untimed report' : `since ${p.since}`}</small>`,
    )
  } else if (p.kind === 'road') {
    layer.bindPopup(`Road #${p.id} — ${p.route_status}${p.reason ? ` (${p.reason})` : ''}`)
  } else if (p.kind === 'evacuation_point') {
    layer.bindPopup(`${p.name || 'Evacuation point'}${p.in_danger ? ' — ⚠ in danger' : ''}`)
  } else if (p.kind === 'settlement') {
    layer.bindPopup(`${p.name || 'Settlement'} — pop. ${p.population ?? '?'}${p.affected ? ' — affected' : ''}`)
  }
}

export default function MapView({ selectedPoint, onSelectPoint, refreshKey = 0 }) {
  const [live, setLive] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/map/live')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setLive(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [refreshKey])

// Real observed floods are solid blue; simulated scenarios are a dashed deep
// blue outline so a dispatcher can never mistake a what-if for an observation.
function styleFeature(feature) {
  const p = feature.properties || {}
  if (p.kind === 'disaster_area') {
    return p.simulated
      ? { color: '#1e3a8a', weight: 2, dashArray: '6 4', fillColor: '#1e3a8a', fillOpacity: 0.18 }
      : { color: '#2b6cff', weight: 1, fillColor: '#3b82f6', fillOpacity: 0.35 }
  }
  if (p.kind === 'road') {
    return { color: p.flooded ? '#d7263d' : '#5aa469', weight: p.flooded ? 4 : 2 }
  }
  if (p.kind === 'settlement') {
    return { color: '#8a6d3b', weight: 1, fillColor: p.affected ? '#d7263d' : '#9ca3af', fillOpacity: 0.12 }
  }
  return { color: '#888', weight: 1 }
}

function pointToLayer(feature, latlng) {
  const p = feature.properties || {}
  return L.circleMarker(latlng, {
    radius: 6,
    color: p.in_danger ? '#d7263d' : '#2f855a',
    fillColor: p.in_danger ? '#d7263d' : '#2f855a',
    fillOpacity: 0.85,
    weight: 1,
  })
}

function onEachFeature(feature, layer) {
  const p = feature.properties || {}
  if (p.kind === 'disaster_area') {
    layer.bindPopup(
      p.simulated
        ? `<b>⚠ SIMULATED flood</b><br>${p.name || ''}<br><small>${p.source || 'scenario'} — not an observation; excluded from operations</small>`
        : `<b>Flood area</b><br>${p.name || ''}<br><small>${p.untimed ? 'untimed report' : `since ${p.since}`}</small>`,
    )
  } else if (p.kind === 'road') {
    layer.bindPopup(`Road #${p.id} — ${p.route_status}${p.reason ? ` (${p.reason})` : ''}`)
  } else if (p.kind === 'evacuation_point') {
    layer.bindPopup(`${p.name || 'Evacuation point'}${p.in_danger ? ' — ⚠ in danger' : ''}`)
  } else if (p.kind === 'settlement') {
    layer.bindPopup(`${p.name || 'Settlement'} — pop. ${p.population ?? '?'}${p.affected ? ' — affected' : ''}`)
  }
}

export default function MapView({ selectedPoint, onSelectPoint, refreshKey = 0 }) {
  const [live, setLive] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/map/live')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setLive(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [refreshKey])

function routeStyle(feature) {
  return ROUTE_STYLES[feature.properties.route_status] || ROUTE_STYLES.unknown
}

function RouteCard({ start, route, error, onClose }) {
  let body
  if (error) {
    body = <p className="route-card-detail">{error}</p>
  } else if (!route) {
    body = <p className="route-card-detail">Рахую маршрут…</p>
  } else if (route.status === 'route_found') {
    body = (
      <dl className="route-card-grid">
        <dt>Статус</dt>
        <dd>
          <span className={`route-badge route-badge-${route.route_status}`}>
            {ROUTE_STATUS_LABELS[route.route_status] || route.route_status}
          </span>
        </dd>
        <dt>Перевірити ділянки</dt>
        <dd>{route.limiting_segment_ids.length}</dd>
        <dt>Відстань</dt>
        <dd>{formatDistance(route.distance_meters)}</dd>
        <dt>Ціль</dt>
        <dd>{route.target_point?.name || '—'}</dd>
      </dl>
    )
  } else {
    body = (
      <>
        <p className="route-card-detail">{route.detail || 'Маршрут не знайдено.'}</p>
        {route.target_point && <p className="route-card-detail">Найближчий пункт: {route.target_point.name}</p>}
      </>
    )
  }
  return (
    <section className="route-card" aria-live="polite">
      <header>
        <strong>Маршрут евакуації</strong>
        <button type="button" className="route-card-close" onClick={onClose} aria-label="Close route">
          ×
        </button>
      </header>
      <p className="route-card-start">
        Старт: {start.lat.toFixed(5)}, {start.lon.toFixed(5)}
        {route?.start_in_flood && ' · у зоні води'}
      </p>
      {body}
    </section>
  )
}

function Legend() {
  const line = (style) => (
    <svg width="28" height="10" aria-hidden="true">
      <line x1="0" y1="5" x2="28" y2="5" stroke={style.color} strokeWidth={Math.min(style.weight, 4)}
        strokeDasharray={style.dashArray} />
    </svg>
  )
  const dot = (color, r = 6) => (
    <svg width="28" height="14" aria-hidden="true">
      <circle cx="14" cy="7" r={r} fill={color} stroke="#fff" strokeWidth="1.5" />
    </svg>
  )
  return (
    <aside className="map-legend">
      <div>{line(ROAD_STYLES.closed)} Затоплено</div>
      <div>{line(ROAD_STYLES.mapped_option)} Не перевірено</div>
      <div>{line(ROAD_STYLES.unknown)} Немає даних</div>
      <div>{line(ROUTE_STYLES.mapped_option)} Маршрут: не перевірено</div>
      <div>{line(ROUTE_STYLES.unknown)} Маршрут: немає даних</div>
      <div>
        <svg width="28" height="14" aria-hidden="true">
          <rect x="2" y="1" width="24" height="12" fill={WATER_STYLE.fillColor}
            fillOpacity={WATER_STYLE.fillOpacity} stroke={WATER_STYLE.color} />
        </svg>{' '}
        Вода (CEMS)
      </div>
      <div>{dot(EVACUATION_POINT_COLOR, 6)} Пункт евакуації</div>
      <div>{dot('#d7263d', 6)} Пункт у зоні води</div>
      <div>{dot(VERDICT_COLORS.authenticated, 4)} Звіт: OSNMA автентифіковано</div>
      <div>{dot('#d7263d', 4)} Звіт: OSNMA відхилено</div>
      <div>{dot('#8a8f98', 4)} Звіт: не перевірено</div>
    </aside>
  )
}

export default function MapView() {
  const [at] = useState(replayAt)
  const [bbox, setBbox] = useState(null)
  const [live, setLive] = useState(null)
  const [liveError, setLiveError] = useState(null)
  const [start, setStart] = useState(null)
  const [route, setRoute] = useState(null)
  const [routeError, setRouteError] = useState(null)
  const routeRequest = useRef(0)

  useEffect(() => {
    if (!bbox) return undefined
    const controller = new AbortController()
    const params = new URLSearchParams({ at, bbox })
    fetch(`/api/map/live?${params}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        setLive(data)
        setLiveError(null)
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setLiveError(`Не вдалося завантажити карту: ${err.message}`)
      })
    return () => controller.abort()
  }, [at, bbox])

  const handleClick = useCallback(
    (point) => {
      const request = ++routeRequest.current
      setStart(point)
      setRoute(null)
      setRouteError(null)
      fetch('/api/evacuation-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: point.lat, lon: point.lon, at }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`)
          return res.json()
        })
        .then((data) => {
          if (request === routeRequest.current) setRoute(data)
        })
        .catch((err) => {
          if (request === routeRequest.current) setRouteError(`Маршрут недоступний: ${err.message}`)
        })
    },
    [at],
  )

  const clearRoute = () => {
    routeRequest.current += 1
    setStart(null)
    setRoute(null)
    setRouteError(null)
  }

  const observations = live?.summary?.observations || []
  const routeFeatures = route?.route?.features?.filter(
    // A closed start segment is only the place to leave, not part of the drawn way out.
    (f, i) => !(i === 0 && route.start_in_flood && f.properties.route_status === 'closed'),
  )

  return (
    <>
      <div className="replay-banner">
        Replay: {formatUtc(live?.summary?.at || at)} · CEMS EMSR444
        {liveError && <span className="replay-error"> · {liveError}</span>}
      </div>

      <MapContainer center={DEFAULT_CENTER} zoom={DEFAULT_ZOOM} className="map-container" preferCanvas>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapEvents onViewChange={setBbox} onClick={handleClick} />
        {live && (
          <GeoJSON
            key={live.summary.generated_at}
            data={live}
            style={featureStyle}
            pointToLayer={pointToLayer}
            onEachFeature={onEachFeature}
            eventHandlers={{
              // Clicking a road or water zone still starts a route from that spot.
              click: (e) => {
                if (e.layer.feature?.geometry?.type !== 'Point') {
                  handleClick({ lat: e.latlng.lat, lon: e.latlng.lng })
                }
              },
            }}
          />
        )}
        {routeFeatures && routeFeatures.length > 0 && (
          <GeoJSON
            key={`route-${routeRequest.current}`}
            data={{ type: 'FeatureCollection', features: routeFeatures }}
            style={routeStyle}
            onEachFeature={onEachFeature}
          />
        )}
        {start && (
          <CircleMarker
            center={[start.lat, start.lon]}
            radius={7}
            pathOptions={{ color: '#111', weight: 3, fillColor: '#fff', fillOpacity: 1 }}
          />
        )}
      </MapContainer>
        </>
  )
  }