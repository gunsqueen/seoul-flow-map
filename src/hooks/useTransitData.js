import { useEffect, useState } from 'react'

export function useTransitData() {
  const [state, setState] = useState({
    loading: true,
    error: '',
    allPoints: [],
    districtSummary: [],
    districtGeoJson: null,
    metadata: {},
  })

  useEffect(() => {
    let cancelled = false

    async function loadAll() {
      try {
        const responses = await Promise.all([
          fetch('/data/processed/all_points.json'),
          fetch('/data/processed/district_summary.json'),
          fetch('/data/processed/metadata.json'),
          fetch('/data/support/seoul-districts.geojson'),
        ])

        const failedResponse = responses.find((response) => !response.ok)
        if (failedResponse) {
          throw new Error(`데이터 파일을 불러오지 못했습니다. (${failedResponse.status})`)
        }

        const [allPoints, districtSummary, metadata, districtGeoJson] = await Promise.all(
          responses.map((response) => response.json()),
        )

        if (!cancelled) {
          setState({
            loading: false,
            error: '',
            allPoints,
            districtSummary,
            districtGeoJson,
            metadata,
          })
        }
      } catch (error) {
        console.error(error)
        if (!cancelled) {
          setState((current) => ({
            ...current,
            loading: false,
            error: error.message || '데이터를 읽는 중 오류가 발생했습니다.',
          }))
        }
      }
    }

    loadAll()

    return () => {
      cancelled = true
    }
  }, [])

  return state
}
