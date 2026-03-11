import { useCallback, useEffect, useState } from 'react'
import { CircleMarker, GeoJSON, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import { SEOUL_BOUNDS, SEOUL_CENTER } from '../utils/constants'
import { formatNumber, getCurrentFlow } from '../utils/format'
import { createTransitIcon, getDistrictFillColor, getTransitColor } from '../utils/leaflet'

function MapEventsBridge({ onViewportChange, onMapReady }) {
  const map = useMapEvents({
    moveend: emitViewport,
    zoomend: emitViewport,
  })

  function emitViewport() {
    const bounds = map.getBounds()
    const center = map.getCenter()

    onViewportChange({
      south: bounds.getSouth(),
      west: bounds.getWest(),
      north: bounds.getNorth(),
      east: bounds.getEast(),
      zoom: map.getZoom(),
      center: {
        lat: center.lat,
        lng: center.lng,
      },
    })
  }

  useEffect(() => {
    onMapReady(map)
    const bounds = map.getBounds()
    const center = map.getCenter()

    onViewportChange({
      south: bounds.getSouth(),
      west: bounds.getWest(),
      north: bounds.getNorth(),
      east: bounds.getEast(),
      zoom: map.getZoom(),
      center: {
        lat: center.lat,
        lng: center.lng,
      },
    })
  }, [map, onMapReady, onViewportChange])

  return null
}

function MapFocusController({ target }) {
  const map = useMap()

  useEffect(() => {
    if (!target) {
      return
    }

    if (target.kind === 'point') {
      map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 15), { duration: 0.8 })
      return
    }

    if (target.bounds) {
      map.fitBounds(target.bounds, {
        padding: [28, 28],
      })
    }
  }, [map, target])

  return null
}

function MapRenderStatsBridge({
  zoomLevel,
  clusterPointCount,
  visiblePointCount,
  districtFeatureCount,
  onRenderStatsChange,
}) {
  const map = useMap()

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const container = map.getContainer()
      const clusterCount = container.querySelectorAll('.marker-cluster').length
      const badgeCount = container.querySelectorAll('.marker-badge').length
      const circleCount = container.querySelectorAll('.transit-point-marker').length
      const markerCount = zoomLevel >= 14 ? circleCount : zoomLevel >= 11 ? badgeCount : 0
      const renderMode = zoomLevel < 11 ? 'district' : zoomLevel < 14 ? 'cluster' : 'point'

      onRenderStatsChange({
        clusterCount,
        markerCount,
        zoomLevel,
        renderMode,
      })
    }, 80)

    return () => window.clearTimeout(timeoutId)
  }, [clusterPointCount, districtFeatureCount, map, onRenderStatsChange, visiblePointCount, zoomLevel])

  return null
}

function TransitMap({
  points,
  visiblePoints,
  districtGeoJson,
  districtSummaries,
  selectedTime,
  selectedItem,
  onSelectItem,
  onViewportChange,
  focusTarget,
  onRenderStatsChange,
}) {
  const [zoomLevel, setZoomLevel] = useState(11)
  const handleMapReady = useCallback((map) => {
    setZoomLevel(map.getZoom())
  }, [])

  const handleViewportUpdate = useCallback(
    (viewport) => {
      setZoomLevel(viewport.zoom)
      onViewportChange(viewport)
    },
    [onViewportChange],
  )

  const districtFlowMap = new Map(districtSummaries.map((item) => [item.district, item.currentFlow]))
  const maxDistrictFlow = Math.max(...districtSummaries.map((item) => item.currentFlow), 1)
  const geoJsonKey = districtSummaries.map((item) => `${item.district}:${item.currentFlow}`).join('|')

  return (
    <div className="map-card">
      <MapContainer
        center={SEOUL_CENTER}
        zoom={11}
        minZoom={10}
        maxZoom={17}
        className="leaflet-map"
        maxBounds={SEOUL_BOUNDS}
        maxBoundsViscosity={0.8}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapEventsBridge
          onMapReady={handleMapReady}
          onViewportChange={handleViewportUpdate}
        />
        <MapFocusController target={focusTarget} />
        <MapRenderStatsBridge
          zoomLevel={zoomLevel}
          clusterPointCount={points.length}
          visiblePointCount={visiblePoints.length}
          districtFeatureCount={districtGeoJson?.features?.length ?? 0}
          onRenderStatsChange={onRenderStatsChange}
        />

        {zoomLevel < 11 && districtGeoJson ? (
          <GeoJSON
            key={geoJsonKey}
            data={districtGeoJson}
            style={(feature) => {
              const districtName = feature.properties.name
              const currentFlow = districtFlowMap.get(districtName) ?? 0
              const intensity = currentFlow / maxDistrictFlow

              return {
                color: '#194340',
                weight: 1,
                fillOpacity: districtSummaries.length ? 0.55 : 0.1,
                fillColor: getDistrictFillColor(intensity),
              }
            }}
            onEachFeature={(feature, layer) => {
              const districtName = feature.properties.name
              const summary = districtSummaries.find((item) => item.district === districtName)

              layer.bindTooltip(`${districtName} · ${formatNumber(summary?.currentFlow ?? 0)}명`)
              layer.on('click', () => {
                if (!summary) {
                  return
                }

                const bounds = layer.getBounds()
                onSelectItem({
                  ...summary,
                  kind: 'district',
                  bounds: [
                    [bounds.getSouth(), bounds.getWest()],
                    [bounds.getNorth(), bounds.getEast()],
                  ],
                })
              })
            }}
          />
        ) : null}

        {zoomLevel >= 11 && zoomLevel < 14 ? (
          <MarkerClusterGroup chunkedLoading>
            {points.map((point) => (
              <Marker
                key={point.id}
                position={[point.lat, point.lng]}
                icon={createTransitIcon(point.type, selectedItem?.id === point.id)}
                eventHandlers={{
                  click: () => onSelectItem({ ...point, kind: 'point' }),
                }}
              >
                <Tooltip direction="top" offset={[0, -10]}>
                  <div className="tooltip-body">
                    <strong>{point.name}</strong>
                    <span>
                      {point.district} · {formatNumber(getCurrentFlow(point, selectedTime, 'all'))}명
                    </span>
                  </div>
                </Tooltip>
              </Marker>
            ))}
          </MarkerClusterGroup>
        ) : null}

        {zoomLevel >= 14
          ? visiblePoints.map((point) => (
              <CircleMarker
                key={point.id}
                center={[point.lat, point.lng]}
                radius={selectedItem?.id === point.id ? 8 : 6}
                pathOptions={{
                  className: 'transit-point-marker',
                  color: '#ffffff',
                  weight: 1,
                  fillOpacity: 0.85,
                  fillColor: getTransitColor(point.type),
                }}
                eventHandlers={{
                  click: () => onSelectItem({ ...point, kind: 'point' }),
                }}
              >
                <Tooltip direction="top">
                  <div className="tooltip-body">
                    <strong>{point.name}</strong>
                    <span>
                      {point.district} · {formatNumber(getCurrentFlow(point, selectedTime, 'all'))}명
                    </span>
                  </div>
                </Tooltip>
              </CircleMarker>
            ))
          : null}
      </MapContainer>
    </div>
  )
}

export default TransitMap
