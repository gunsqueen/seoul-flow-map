import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { HOUR_OPTIONS } from '../utils/constants'
import { formatNumber, formatTypeLabel, getCurrentFlow } from '../utils/format'

function formatCompactValue(value) {
  if (!Number.isFinite(value) || value <= 0) {
    return '0'
  }

  if (value >= 1000) {
    const compact = value >= 100000 ? (value / 1000).toFixed(0) : (value / 1000).toFixed(1)
    return `${compact.replace(/\.0$/u, '')}k`
  }

  return `${value}`
}

function TrendTooltip({ active, payload, label }) {
  if (!active || !payload?.length) {
    return null
  }

  return (
    <div className="trend-tooltip">
      <strong>{label}</strong>
      <span>유동량 {formatNumber(payload[0].value)}명</span>
    </div>
  )
}

function TrendChart({ data, isMobile }) {
  const chartHeight = isMobile ? 240 : 284
  const barSize = isMobile ? 8 : 14
  const tickInterval = isMobile ? 1 : 0

  return (
    <div className="trend-chart-shell">
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart
          data={data}
          margin={{
            top: isMobile ? 10 : 18,
            right: isMobile ? 8 : 12,
            left: isMobile ? -16 : -6,
            bottom: isMobile ? 0 : 6,
          }}
          barCategoryGap={isMobile ? '28%' : '18%'}
        >
          <CartesianGrid stroke="rgba(24, 48, 47, 0.08)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="slot"
            axisLine={false}
            tickLine={false}
            minTickGap={isMobile ? 16 : 8}
            interval={tickInterval}
            tickMargin={8}
            tickFormatter={(value) => (isMobile ? String(value).slice(0, 2) : value)}
            tick={{ fill: '#55706f', fontSize: isMobile ? 11 : 12 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={isMobile ? 34 : 46}
            tickFormatter={formatCompactValue}
            tick={{ fill: '#55706f', fontSize: isMobile ? 11 : 12 }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(13, 95, 92, 0.08)' }}
            content={<TrendTooltip />}
            labelFormatter={(value) => `${value}`}
          />
          <Bar dataKey="flow" name="유동량" fill="#0d5f5c" radius={[8, 8, 3, 3]} barSize={barSize} maxBarSize={barSize}>
            {!isMobile ? <LabelList dataKey="flow" position="top" formatter={formatCompactValue} fontSize={11} fill="#244948" /> : null}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function DetailPanel({ item, selectedTime, viewMode }) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 760px)').matches : false,
  )

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 760px)')
    const updateViewport = (event) => setIsMobile(event.matches)

    mediaQuery.addEventListener('change', updateViewport)

    return () => {
      mediaQuery.removeEventListener('change', updateViewport)
    }
  }, [])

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
          <TrendChart data={chartData} isMobile={isMobile} />
        ) : (
          <p className="detail-warning">시간대별 유동량 데이터가 없어 차트를 그릴 수 없습니다.</p>
        )}
      </div>
    </section>
  )
}

export default DetailPanel
