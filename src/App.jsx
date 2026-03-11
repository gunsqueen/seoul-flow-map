import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import './App.css'
import ControlBar from './components/ControlBar'
import DebugPanel from './components/DebugPanel'
import DetailPanel from './components/DetailPanel'
import RankingPanel from './components/RankingPanel'
import StatusMessage from './components/StatusMessage'
import SummaryBar from './components/SummaryBar'
import TransitMap from './components/TransitMap'
import { useTransitData } from './hooks/useTransitData'
import { DISTRICT_ALL_VALUE } from './utils/constants'
import { DEBUG_MODE } from './utils/debug'
import { formatNumber, getCurrentFlow, getFlowDiagnostics, getVisibleRankedPoints, resolveFlowKey } from './utils/format'
import { getBoundsForDistrict } from './utils/mapBounds'

function App() {
  const { loading, error, allPoints, districtSummary, districtGeoJson, metadata } = useTransitData()
  const [selectedTime, setSelectedTime] = useState('08-09')
  const [viewMode, setViewMode] = useState('all')
  const [rankingMode, setRankingMode] = useState('viewport')
  const [districtFilter, setDistrictFilter] = useState(DISTRICT_ALL_VALUE)
  const [viewport, setViewport] = useState(null)
  const [selectedItem, setSelectedItem] = useState(null)
  const [focusTarget, setFocusTarget] = useState(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [renderStats, setRenderStats] = useState({
    clusterCount: 0,
    markerCount: 0,
    zoomLevel: 11,
    renderMode: 'cluster',
  })
  const detailPanelRef = useRef(null)

  const typeFilteredPoints = useMemo(() => {
    return allPoints.filter((point) => (viewMode === 'all' ? true : point.type === viewMode))
  }, [allPoints, viewMode])

  const districts = useMemo(
    () => districtSummary.map((item) => item.district).sort((left, right) => left.localeCompare(right, 'ko')),
    [districtSummary],
  )

  const filteredPoints = useMemo(() => {
    return typeFilteredPoints.filter((point) => {
      const matchesDistrict = districtFilter === DISTRICT_ALL_VALUE ? true : point.district === districtFilter
      return matchesDistrict
    })
  }, [districtFilter, typeFilteredPoints])

  const viewportBounds = useMemo(() => {
    if (!viewport) {
      return null
    }

    return L.latLngBounds(
      [viewport.south, viewport.west],
      [viewport.north, viewport.east],
    )
  }, [viewport])

  const visiblePoints = useMemo(() => {
    if (!viewportBounds) {
      return filteredPoints
    }

    return filteredPoints.filter((point) => viewportBounds.contains([point.lat, point.lng]))
  }, [filteredPoints, viewportBounds])

  const visibleCounts = useMemo(() => {
    const bus = visiblePoints.filter((point) => point.type === 'bus').length
    const subway = visiblePoints.filter((point) => point.type === 'subway').length
    const visibleFlowTotal = visiblePoints.reduce((sum, point) => sum + (point.flows[selectedTime] ?? 0), 0)

    return {
      bus,
      subway,
      total: visiblePoints.length,
      visibleFlowTotal,
    }
  }, [selectedTime, visiblePoints])

  const districtItems = useMemo(() => {
    return districtSummary
      .filter((item) => (districtFilter === DISTRICT_ALL_VALUE ? true : item.district === districtFilter))
      .map((item) => ({
        ...item,
        kind: 'district',
        currentFlow: getCurrentFlow({ ...item, kind: 'district' }, selectedTime, viewMode),
      }))
      .sort((left, right) => right.currentFlow - left.currentFlow)
  }, [districtFilter, districtSummary, selectedTime, viewMode])

  const viewportRanking = useMemo(
    () => getVisibleRankedPoints(filteredPoints, viewportBounds, selectedTime, viewMode, 20),
    [filteredPoints, selectedTime, viewMode, viewportBounds],
  )

  const seoulRanking = useMemo(
    () => getVisibleRankedPoints(filteredPoints, null, selectedTime, viewMode, 20),
    [filteredPoints, selectedTime, viewMode],
  )

  const rankedItems = useMemo(() => {
    if (rankingMode === 'district') {
      return districtItems.slice(0, 20)
    }

    return rankingMode === 'viewport' ? viewportRanking.topPoints : seoulRanking.topPoints
  }, [districtItems, rankingMode, seoulRanking.topPoints, viewportRanking.topPoints])

  const mapDistrictSummaries = useMemo(() => districtItems, [districtItems])

  const filteredDistrictGeoJson = useMemo(() => {
    if (!districtGeoJson) {
      return null
    }

    const features = districtGeoJson.features.filter((feature) =>
      districtFilter === DISTRICT_ALL_VALUE ? true : feature.properties.name === districtFilter,
    )

    return {
      ...districtGeoJson,
      features,
    }
  }, [districtFilter, districtGeoJson])

  const selectedKey = selectedItem
    ? selectedItem.kind === 'district'
      ? `district:${selectedItem.district}`
      : selectedItem.id
    : ''

  const openPointDetail = useCallback(
    (point) => {
      if (!point) {
        return
      }

      const normalizedPoint =
        point.kind === 'district'
          ? {
              ...point,
              kind: 'district',
              currentFlow: point.currentFlow ?? getCurrentFlow(point, selectedTime, viewMode),
            }
          : {
              ...point,
              kind: 'point',
              ...getFlowDiagnostics(point, selectedTime, viewMode),
            }

      setSelectedItem(normalizedPoint)
      setIsDetailOpen(true)

      window.requestAnimationFrame(() => {
        detailPanelRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        })
      })

      if (normalizedPoint.kind === 'point') {
        setFocusTarget(normalizedPoint)
        return
      }

      const feature = filteredDistrictGeoJson?.features.find((candidate) => candidate.properties.name === normalizedPoint.district)
      if (!feature) {
        return
      }

      setFocusTarget({
        kind: 'district',
        bounds: getBoundsForDistrict(feature),
      })
    },
    [filteredDistrictGeoJson, selectedTime, viewMode],
  )

  const emptyData = !loading && !error && filteredPoints.length === 0
  const busCoverageWarning = useMemo(() => {
    const busMode = metadata.apiModes?.bus
    const coverage = metadata.flowCoverage?.bus

    if (!coverage) {
      return null
    }

    if (busMode === 'sample') {
      return {
        title: '버스 유동량 원본이 샘플 모드입니다',
        message: `현재 버스 유동량은 sample 키로 수집된 ${formatNumber(coverage.rawFlowRows ?? 0)}개 원본 행만 반영되어, 실제 버스정류장 ${formatNumber(
          coverage.nonZeroPointCount ?? 0,
        )}곳에만 값이 있습니다. 실 API 키로 다시 수집해야 대부분의 버스정류장 유동량이 채워집니다.`,
        action: 'SEOUL_API_KEY=실제키 npm run data:all',
      }
    }

    if ((coverage.nonZeroRatio ?? 0) < 0.1) {
      return {
        title: '버스 유동량 커버리지가 매우 낮습니다',
        message: `버스정류장 ${formatNumber(metadata.processedCounts?.busPoints ?? 0)}곳 중 유동량이 들어간 곳이 ${formatNumber(
          coverage.nonZeroPointCount ?? 0,
        )}곳뿐입니다. .env의 API 키와 bus-flow 원본을 다시 확인하세요.`,
        action: 'npm run data:bus-flow && npm run data:process',
      }
    }

    return null
  }, [metadata])

  const debugInfo = useMemo(
    () => ({
      selectedHour: selectedTime,
      selectedMode: viewMode,
      preDistrictCount: typeFilteredPoints.length,
      postDistrictCount: filteredPoints.length,
      viewportBusCount: visibleCounts.bus,
      viewportSubwayCount: visibleCounts.subway,
      viewportTotalCount: visibleCounts.total,
      rankingTargetCount: rankingMode === 'viewport' ? viewportRanking.rankedPoints.length : rankingMode === 'seoul' ? seoulRanking.rankedPoints.length : districtItems.length,
      topFiveFlows: rankedItems
        .slice(0, 5)
        .map((item) => formatNumber(item.currentFlow ?? getCurrentFlow(item, selectedTime, viewMode)))
        .join(', '),
      clusterCount: renderStats.clusterCount,
      renderedMarkerCount: renderStats.markerCount,
      zoomLevel: renderStats.zoomLevel,
      renderModeLabel:
        renderStats.renderMode === 'district'
          ? '자치구 집계'
          : renderStats.renderMode === 'cluster'
            ? '클러스터'
            : '개별 마커',
      selectedPointName: selectedItem?.name ?? selectedItem?.district ?? '-',
      selectedPointHasFlows: selectedItem?.flows ? '있음' : '없음',
      detailPanelOpen: isDetailOpen ? '열림' : '닫힘',
      busNonZeroCount: metadata.flowCoverage?.bus?.nonZeroPointCount ?? 0,
      busCoverageRatio: `${Math.round((metadata.flowCoverage?.bus?.nonZeroRatio ?? 0) * 100)}%`,
      selectedPointDiagnostics:
        selectedItem && selectedItem.kind !== 'district' ? getFlowDiagnostics(selectedItem, selectedTime, viewMode) : null,
      selectedPointRaw: selectedItem && selectedItem.kind !== 'district' ? selectedItem : null,
    }),
    [districtItems.length, filteredPoints.length, isDetailOpen, metadata.flowCoverage?.bus?.nonZeroPointCount, metadata.flowCoverage?.bus?.nonZeroRatio, rankedItems, rankingMode, renderStats, selectedItem, selectedTime, seoulRanking.rankedPoints.length, typeFilteredPoints.length, viewMode, viewportRanking.rankedPoints.length, visibleCounts],
  )

  useEffect(() => {
    if (!DEBUG_MODE || !allPoints.length) {
      return
    }

    console.groupCollapsed('[debug] transit counts')
    console.table({
      rawBusStops: metadata.rawCounts?.busStops ?? 0,
      rawSubwayStations: metadata.rawCounts?.subwayStations ?? 0,
      processedBusPoints: metadata.processedCounts?.busPoints ?? 0,
      processedSubwayPoints: metadata.processedCounts?.subwayPoints ?? 0,
      busCoordinateMatched: metadata.coordinateMapping?.bus?.flowMatchedRows ?? 0,
      busCoordinateFailed: metadata.coordinateMapping?.bus?.flowMissingStopReference ?? 0,
      subwayCoordinateMatched:
        (metadata.coordinateMapping?.subway?.rawCoordinateMatches ?? 0) +
        (metadata.coordinateMapping?.subway?.geocodeCreatedStations ?? 0),
      subwayCoordinateFailed: metadata.coordinateMapping?.subway?.geocodeFailedRows ?? 0,
      beforeDistrictFilter: debugInfo.preDistrictCount,
      afterDistrictFilter: debugInfo.postDistrictCount,
      viewportBus: debugInfo.viewportBusCount,
      viewportSubway: debugInfo.viewportSubwayCount,
      viewportTotal: debugInfo.viewportTotalCount,
      renderedClusters: debugInfo.clusterCount,
      renderedMarkers: debugInfo.renderedMarkerCount,
      selectedHour: selectedTime,
      selectedMode: viewMode,
      rankingTargetCount: debugInfo.rankingTargetCount,
      selectedPoint: debugInfo.selectedPointName,
      detailPanelOpen: debugInfo.detailPanelOpen,
      busJoinKey: metadata.joinDiagnostics?.bus?.locationKey ? `${metadata.joinDiagnostics?.bus?.locationKey} <- ${metadata.joinDiagnostics?.bus?.flowKey}` : '-',
    })
    console.log('processed bus sample (5)', JSON.stringify(metadata.samples?.bus ?? [], null, 2))
    console.log('processed subway sample (3)', JSON.stringify(metadata.samples?.subway ?? [], null, 2))
    console.log('bus vs subway flow structure comparison', JSON.stringify({
      busFlowKeys: Object.keys(metadata.samples?.bus?.[0]?.flows ?? {}),
      busBoardingKeys: Object.keys(metadata.samples?.bus?.[0]?.boarding ?? {}),
      subwayFlowKeys: Object.keys(metadata.samples?.subway?.[0]?.flows ?? {}),
      subwayBoardingKeys: Object.keys(metadata.samples?.subway?.[0]?.boarding ?? {}),
    }, null, 2))
    console.log(
      'bus selectedHour mapping sample',
      JSON.stringify(
        filteredPoints
          .filter((point) => point.type === 'bus')
          .slice(0, 5)
          .map((point) => {
          const diagnostics = getFlowDiagnostics(point, selectedTime, viewMode)
          return {
            id: point.id,
            name: point.name,
            selectedHour: selectedTime,
            resolvedKey: diagnostics.resolvedFlowKey,
            source: diagnostics.source,
            valueState: diagnostics.valueState,
            currentFlow: diagnostics.currentFlow,
            rawFlowValue: diagnostics.resolvedFlowKey ? point.flows?.[diagnostics.resolvedFlowKey] : undefined,
          }
          }),
        null,
        2,
      ),
    )
    console.log('bus join diagnostics', JSON.stringify(metadata.joinDiagnostics?.bus ?? {}, null, 2))
    console.log('bus join failure samples (max 20)', JSON.stringify(metadata.joinDiagnostics?.bus?.failureSamples ?? [], null, 2))
    console.log('ranking sample', rankedItems.slice(0, 5).map((item) => ({
      name: item.name ?? item.district,
      currentFlow: item.currentFlow ?? getCurrentFlow(item, selectedTime, viewMode),
      resolvedFlowKey: item.resolvedFlowKey ?? resolveFlowKey(item.flows, selectedTime),
    })))
    if (selectedItem && selectedItem.kind !== 'district') {
      const diagnostics = getFlowDiagnostics(selectedItem, selectedTime, viewMode)
      console.log('selected point diagnostics', JSON.stringify({
        selectedHour: selectedTime,
        selectedPoint: selectedItem.name,
        type: selectedItem.type,
        resolvedFlowKey: diagnostics.resolvedFlowKey,
        source: diagnostics.source,
        valueState: diagnostics.valueState,
        reason: diagnostics.reason,
        currentFlow: diagnostics.currentFlow,
        rawFlowObject: selectedItem.flows,
      }, null, 2))
    }
    console.groupEnd()
  }, [allPoints.length, debugInfo, filteredPoints, metadata, rankedItems, selectedItem, selectedTime, viewMode])

  return (
    <div className="app-shell">
      <ControlBar
        selectedTime={selectedTime}
        onTimeChange={setSelectedTime}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        rankingMode={rankingMode}
        onRankingModeChange={setRankingMode}
        districtFilter={districtFilter}
        onDistrictFilterChange={setDistrictFilter}
        districts={districts}
        metadata={metadata}
      />

      {error ? (
        <StatusMessage
          title="데이터 로딩 실패"
          message="JSON 파일을 읽지 못했습니다. public/data/processed 안의 파일과 브라우저 콘솔을 함께 확인하세요."
          action="npm run data:all"
        />
      ) : null}

      {!error && !loading && busCoverageWarning ? (
        <StatusMessage title={busCoverageWarning.title} message={busCoverageWarning.message} action={busCoverageWarning.action} />
      ) : null}

      <main className="app-layout">
        <section className="map-column">
          <SummaryBar
            counts={visibleCounts}
            selectedTime={selectedTime}
            visibleFlowTotal={visibleCounts.visibleFlowTotal}
            renderStats={renderStats}
            debugMode={DEBUG_MODE}
          />

          {loading ? <StatusMessage title="데이터 준비 중" message="처리된 JSON 파일을 읽고 있습니다." /> : null}

          {!loading && !error && !allPoints.length ? (
            <StatusMessage
              title="처리된 데이터가 없습니다"
              message="실제 공공데이터를 내려받아 전처리해야 지도가 채워집니다. .env에 SEOUL_API_KEY를 넣은 뒤 데이터 스크립트를 먼저 실행하세요."
              action="npm run data:all"
            />
          ) : null}

          {emptyData ? (
            <StatusMessage
              title="선택 조건에 맞는 지점이 없습니다"
              message="시간대, 보기 방식, 자치구 필터를 바꾸거나 지도를 다른 영역으로 이동해 보세요."
            />
          ) : null}

          <TransitMap
            points={filteredPoints}
            visiblePoints={visiblePoints}
            districtGeoJson={filteredDistrictGeoJson}
            districtSummaries={mapDistrictSummaries}
            selectedTime={selectedTime}
            selectedItem={selectedItem}
            onSelectItem={openPointDetail}
            onViewportChange={setViewport}
            focusTarget={focusTarget}
            onRenderStatsChange={setRenderStats}
          />
        </section>

        <aside className="side-panel">
          <RankingPanel
            items={rankedItems}
            rankingMode={rankingMode}
            districtFilter={districtFilter}
            selectedTime={selectedTime}
            viewMode={viewMode}
            onSelectItem={openPointDetail}
            selectedKey={selectedKey}
          />
          <div ref={detailPanelRef}>
            <DetailPanel item={selectedItem} selectedTime={selectedTime} viewMode={viewMode} />
          </div>
          {DEBUG_MODE ? <DebugPanel metadata={metadata} debugInfo={debugInfo} /> : null}
        </aside>
      </main>
    </div>
  )
}

export default App
