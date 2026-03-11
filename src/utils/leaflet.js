import L from 'leaflet'

export function getTransitColor(type) {
  return type === 'bus' ? '#0b6ef3' : '#ff7a00'
}

export function createTransitIcon(type, isSelected = false) {
  const color = getTransitColor(type)
  const label = type === 'bus' ? 'B' : 'S'
  const size = isSelected ? 22 : 18

  return L.divIcon({
    className: '',
    html: `<div class="marker-badge ${isSelected ? 'is-selected' : ''}" style="--marker-color:${color};--marker-size:${size}px">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

export function getDistrictFillColor(intensity) {
  if (intensity > 0.85) return '#c83a14'
  if (intensity > 0.65) return '#e45d23'
  if (intensity > 0.4) return '#f38b2a'
  if (intensity > 0.2) return '#f6b553'
  return '#fbd89b'
}
