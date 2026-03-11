import { formatNumber } from '../utils/format'

function SummaryBar({ counts, selectedTime, visibleFlowTotal, renderStats, debugMode = false }) {
  return (
    <>
      <section className="summary-strip">
        <div className="summary-card">
          <span>현재 화면 내 실제 버스 정류장</span>
          <strong>{formatNumber(counts.bus)}</strong>
        </div>
        <div className="summary-card">
          <span>현재 화면 내 실제 지하철역</span>
          <strong>{formatNumber(counts.subway)}</strong>
        </div>
        <div className="summary-card accent">
          <span>{selectedTime} 화면 내 총 유동량</span>
          <strong>{formatNumber(visibleFlowTotal)}</strong>
        </div>
        <div className="summary-card">
          <span>현재 화면 내 실제 전체 지점</span>
          <strong>{formatNumber(counts.total)}</strong>
        </div>
      </section>

      {debugMode ? (
        <div className="summary-caption">
          현재 지도 렌더링: 클러스터 {formatNumber(renderStats.clusterCount)}개 / 개별 마커{' '}
          {formatNumber(renderStats.markerCount)}개
        </div>
      ) : null}
    </>
  )
}

export default SummaryBar
