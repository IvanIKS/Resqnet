import { useEffect, useState } from 'react'
import { GeoJSON, MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

const DEFAULT_CENTER = [50.4501, 30.5234]

function LocationPicker({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect({ lat: e.latlng.lat, lon: e.latlng.lng })
    },
  })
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

  return (
    <MapContainer center={DEFAULT_CENTER} zoom={12} className="map-container">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <LocationPicker onSelect={onSelectPoint} />
      {live && live.features && (
        // key forces a fresh layer when the live data changes (react-leaflet
        // GeoJSON does not diff its data prop).
        <GeoJSON
          key={refreshKey}
          data={live}
          style={styleFeature}
          pointToLayer={pointToLayer}
          onEachFeature={onEachFeature}
        />
      )}
      {selectedPoint && (
        <Marker position={[selectedPoint.lat, selectedPoint.lon]}>
          <Popup>
            {selectedPoint.lat.toFixed(5)}, {selectedPoint.lon.toFixed(5)}
          </Popup>
        </Marker>
      )}
    </MapContainer>
  )
}
