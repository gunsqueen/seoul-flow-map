import { formatNumber } from '../utils/format'

function DebugRow({ label, value }) {
  return (
    <div className="debug-row">
      <span>{label}</span>
      <strong>{typeof value === 'number' ? formatNumber(value) : value}</strong>
    </div>
  )
}

function DebugJson({ label, value }) {
  return (
    <div className="debug-json-block">
      <span>{label}</span>
      <pre>{JSON.stringify(value, null, 2)}</pre>
    </div>
  )
}

function DebugPanel({ metadata, debugInfo }) {
  return (
    <section className="panel-card debug-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Debug</p>
          <h2>집계 검증 패널</h2>
        </div>
        <span className="panel-badge">개발 모드</span>
      </div>

      <div className="debug-grid">
        <div className="debug-group">
          <h3>raw / processed</h3>
          <DebugRow label="raw 버스정류장 총 건수" value={metadata.rawCounts?.busStops ?? '-'} />
          <DebugRow label="raw 지하철역 총 건수" value={metadata.rawCounts?.subwayStations ?? '-'} />
          <DebugRow label="processed 버스정류장 총 건수" value={metadata.processedCounts?.busPoints ?? '-'} />
          <DebugRow label="processed 지하철역 총 건수" value={metadata.processedCounts?.subwayPoints ?? '-'} />
        </div>

        <div className="debug-group">
          <h3>좌표 매핑</h3>
          <DebugRow
            label="버스 좌표 매핑 성공/실패"
            value={`${formatNumber(metadata.coordinateMapping?.bus?.flowMatchedRows ?? 0)} / ${formatNumber(metadata.coordinateMapping?.bus?.flowMissingStopReference ?? 0)}`}
          />
          <DebugRow
            label="지하철 좌표 매핑 성공/실패"
            value={`${formatNumber((metadata.coordinateMapping?.subway?.rawCoordinateMatches ?? 0) + (metadata.coordinateMapping?.subway?.geocodeCreatedStations ?? 0))} / ${formatNumber(metadata.coordinateMapping?.subway?.geocodeFailedRows ?? 0)}`}
          />
          <DebugRow label="버스 district 미확인" value={metadata.coordinateMapping?.bus?.unknownDistrict ?? '-'} />
          <DebugRow label="지하철 district 미확인" value={metadata.coordinateMapping?.subway?.unknownDistrict ?? '-'} />
        </div>

        <div className="debug-group">
          <h3>flow 커버리지</h3>
          <DebugRow label="버스 유동량 포함 정류장 수" value={metadata.flowCoverage?.bus?.nonZeroPointCount ?? '-'} />
          <DebugRow label="버스 유동량 포함 비율" value={debugInfo.busCoverageRatio ?? '-'} />
          <DebugRow label="지하철 유동량 포함 역사 수" value={metadata.flowCoverage?.subway?.nonZeroPointCount ?? '-'} />
          <DebugRow label="버스 sample 원본 행 수" value={metadata.flowCoverage?.bus?.rawFlowRows ?? '-'} />
          <DebugRow
            label="버스 join 키"
            value={`${metadata.joinDiagnostics?.bus?.locationKey ?? '-'} <- ${metadata.joinDiagnostics?.bus?.flowKey ?? '-'}`}
          />
          <DebugRow
            label="버스 join 성공/실패"
            value={`${formatNumber(metadata.joinDiagnostics?.bus?.successCount ?? 0)} / ${formatNumber(metadata.joinDiagnostics?.bus?.failureCount ?? 0)}`}
          />
        </div>

        <div className="debug-group">
          <h3>필터 / viewport</h3>
          <DebugRow label="selectedHour" value={debugInfo.selectedHour} />
          <DebugRow label="selectedMode" value={debugInfo.selectedMode} />
          <DebugRow label="자치구 필터 적용 전 총 건수" value={debugInfo.preDistrictCount} />
          <DebugRow label="자치구 필터 적용 후 총 건수" value={debugInfo.postDistrictCount} />
          <DebugRow label="현재 viewport 실제 버스정류장 수" value={debugInfo.viewportBusCount} />
          <DebugRow label="현재 viewport 실제 지하철역 수" value={debugInfo.viewportSubwayCount} />
          <DebugRow label="현재 viewport 실제 전체 지점 수" value={debugInfo.viewportTotalCount} />
          <DebugRow label="랭킹 계산 대상 수" value={debugInfo.rankingTargetCount} />
          <DebugRow label="랭킹 1~5위 currentFlow" value={debugInfo.topFiveFlows} />
        </div>

        <div className="debug-group">
          <h3>지도 렌더링</h3>
          <DebugRow label="현재 지도 표시 클러스터 수" value={debugInfo.clusterCount} />
          <DebugRow label="현재 지도 표시 개별 마커 수" value={debugInfo.renderedMarkerCount} />
          <DebugRow label="현재 지도 줌 레벨" value={debugInfo.zoomLevel} />
          <DebugRow label="현재 지도 렌더링 모드" value={debugInfo.renderModeLabel} />
          <DebugRow label="selectedPoint 이름" value={debugInfo.selectedPointName} />
          <DebugRow label="selectedPoint flows 존재 여부" value={debugInfo.selectedPointHasFlows} />
          <DebugRow label="상세 패널 렌더링 여부" value={debugInfo.detailPanelOpen} />
        </div>

        <div className="debug-group">
          <h3>선택 지점 진단</h3>
          <DebugRow label="selectedHour" value={debugInfo.selectedHour} />
          <DebugRow label="선택된 버스 정류장 이름" value={debugInfo.selectedPointName} />
          <DebugRow label="사용된 시간대 키" value={debugInfo.selectedPointDiagnostics?.resolvedFlowKey ?? '-'} />
          <DebugRow label="getCurrentFlow 계산 결과" value={debugInfo.selectedPointDiagnostics?.currentFlow ?? '-'} />
          <DebugRow label="getCurrentFlow source" value={debugInfo.selectedPointDiagnostics?.source ?? '-'} />
          <DebugRow label="getCurrentFlow valueState" value={debugInfo.selectedPointDiagnostics?.valueState ?? '-'} />
          <DebugRow label="getCurrentFlow reason" value={debugInfo.selectedPointDiagnostics?.reason ?? '-'} />
        </div>

        <div className="debug-group">
          <h3>원본 객체</h3>
          <DebugJson label="선택된 정류장의 원본 데이터 전체" value={debugInfo.selectedPointRaw ?? null} />
          <DebugJson label="선택된 정류장의 flow 원본 구조" value={debugInfo.selectedPointRaw?.flows ?? null} />
          <DebugJson label="버스 join 실패 샘플 20개" value={metadata.joinDiagnostics?.bus?.failureSamples ?? []} />
        </div>
      </div>
    </section>
  )
}

export default DebugPanel
