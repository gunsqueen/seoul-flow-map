import L from 'leaflet'

export function getBoundsForDistrict(feature) {
  const layer = L.geoJSON(feature)
  const bounds = layer.getBounds()
  return [
    [bounds.getSouth(), bounds.getWest()],
    [bounds.getNorth(), bounds.getEast()],
  ]
}
