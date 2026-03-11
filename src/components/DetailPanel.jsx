import { HOUR_OPTIONS } from '../utils/constants'
import { formatNumber, formatTypeLabel, getCurrentFlow } from '../utils/format'

function TrendChart({ data }) {
  const maxFlow = Math.max(...data.map((item) => item.flow), 1)

  return (
    <div className="trend-chart">
      {data.map((item, index) => {
        const height = `${Math.max((item.flow / maxFlow) * 100, item.flow > 0 ? 6 : 2)}%`
        return (
          <div key={item.slot} className="trend-column" title={`${item.slot} · ${formatNumber(item.flow)}명`}>
            <div className="trend-bar-shell">
              <div className="trend-bar" style={{ height }} />
            </div>
            <span className="trend-value">{index % 3 === 0 ? formatNumber(item.flow) : ''}</span>
            <span className="trend-label">{item.slot}</span>
          </div>
        )
      })}
    </div>
  )
}

function DetailPanel({ item, selectedTime, viewMode }) {
  if (!item) {
    return (
      <section className="panel-card detail-empty">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Details</p>
            <h2>상세 정보</h2>
          </div>
        </div>
        <p>지도 마커나 랭킹 항목을 클릭하면 시간대별 추이와 선택 지점의 세부 정보를 여기에서 볼 수 있습니다.</p>
      </section>
    )
  }

  const currentFlow = item.currentFlow ?? getCurrentFlow(item, selectedTime, viewMode)
  const isDistrict = item.kind === 'district'
  const hasFlows = Boolean(item?.flows)
  const chartData = HOUR_OPTIONS.map((slot) => {
    if (isDistrict) {
      return {
        slot,
        flow: getCurrentFlow(item, slot, viewMode),
      }
    }

    return {
      slot,
      flow: getCurrentFlow(item, slot, viewMode),
    }
  })
  const currentFlowLabel = `${formatNumber(currentFlow)}명`

  return (
    <section className="panel-card">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Details</p>
          <h2>{isDistrict ? item.district : item.name}</h2>
        </div>
        <span className="panel-badge">{formatNumber(currentFlow)}명</span>
      </div>

      <div className="detail-meta-grid">
        <div>
          <span>유형</span>
          <strong>{isDistrict ? '자치구 요약' : formatTypeLabel(item.type)}</strong>
        </div>
        <div>
          <span>자치구</span>
          <strong>{item.district ?? item.name}</strong>
        </div>
        <div>
          <span>선택 시간대</span>
          <strong>{selectedTime}</strong>
        </div>
        <div>
          <span>선택 시간대 유동량</span>
          <strong>{currentFlowLabel}</strong>
        </div>
      </div>

      <div className="chart-card">
        <h3>시간대별 유동량 차트</h3>
        {hasFlows ? (
          <TrendChart data={chartData} />
        ) : (
          <p className="detail-warning">시간대별 유동량 데이터가 없어 차트를 그릴 수 없습니다.</p>
        )}
      </div>
    </section>
  )
}

export default DetailPanel
