export const SEOUL_CENTER = [37.5665, 126.978]
export const SEOUL_BOUNDS = [
  [37.4133, 126.7341],
  [37.7151, 127.2693],
]

export const HOUR_OPTIONS = Array.from({ length: 19 }, (_, index) => {
  const hour = index + 5
  return `${String(hour).padStart(2, '0')}-${String(hour + 1).padStart(2, '0')}`
})

export const VIEW_MODE_OPTIONS = [
  { value: 'all', label: '통합 보기' },
  { value: 'bus', label: '버스만' },
  { value: 'subway', label: '지하철만' },
]

export const RANKING_MODE_OPTIONS = [
  { value: 'viewport', label: '현재 화면' },
  { value: 'district', label: '자치구 기준' },
  { value: 'seoul', label: '서울 전체' },
]

export const DISTRICT_ALL_VALUE = 'all'
