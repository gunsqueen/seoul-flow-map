import { formatNumber, formatTypeLabel, getCurrentFlow, getRankingHeading } from '../utils/format'

function RankingPanel({ items, rankingMode, districtFilter, selectedTime, viewMode, onSelectItem, selectedKey }) {
  return (
    <section className="panel-card">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Ranking</p>
          <h2>{getRankingHeading(rankingMode, districtFilter)}</h2>
        </div>
        <span className="panel-badge">{items.length}개 표시</span>
      </div>

      <ol className="ranking-list">
        {items.map((item, index) => {
          const flow = item.currentFlow ?? getCurrentFlow(item, selectedTime, viewMode)
          const key = item.kind === 'district' ? `district:${item.district}` : item.id

          return (
            <li key={key}>
              <button
                type="button"
                className={`ranking-item ${selectedKey === key ? 'is-selected' : ''}`}
                onClick={() => onSelectItem(item)}
              >
                <span className="ranking-order">{index + 1}</span>
                <span className="ranking-body">
                  <strong>{item.kind === 'district' ? item.district : item.name}</strong>
                  <span className="ranking-meta">
                    {item.kind === 'district'
                      ? `버스 ${formatNumber(item.busCount)} / 지하철 ${formatNumber(item.subwayCount)}`
                      : `${formatTypeLabel(item.type)} · ${item.district}`}
                  </span>
                </span>
                <span className="ranking-value">{formatNumber(flow)}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export default RankingPanel
