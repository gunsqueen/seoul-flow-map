import { DISTRICT_ALL_VALUE, HOUR_OPTIONS, RANKING_MODE_OPTIONS, VIEW_MODE_OPTIONS } from '../utils/constants'

function ToggleGroup({ options, value, onChange }) {
  return (
    <div className="toggle-group" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={value === option.value ? 'is-active' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function ControlBar({
  selectedTime,
  onTimeChange,
  viewMode,
  onViewModeChange,
  rankingMode,
  onRankingModeChange,
  districtFilter,
  onDistrictFilterChange,
  districts,
  metadata,
}) {
  return (
    <header className="hero-bar">
      <div className="hero-copy">
        <p className="eyebrow">Seoul Transit Flow Explorer</p>
        <h1>서울 대중교통 유동인구 지도</h1>
        <p className="hero-description">
          버스정류장과 지하철역의 시간대별 승하차 데이터를 합쳐, 현재 화면 안에서 가장 붐비는 지점을 바로 찾을 수 있습니다.
        </p>
        <div className="hero-meta">
          <span>버스 기준월: {metadata.busSourceMonth ?? '-'}</span>
          <span>지하철 기준월: {metadata.subwaySourceMonth ?? '-'}</span>
        </div>
      </div>

      <div className="control-grid">
        <label className="control-field">
          <span>시간대</span>
          <div className="field-inline">
            <select value={selectedTime} onChange={(event) => onTimeChange(event.target.value)}>
              {HOUR_OPTIONS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => onTimeChange('08-09')}>
              출근 시간
            </button>
            <button type="button" onClick={() => onTimeChange('18-19')}>
              퇴근 시간
            </button>
          </div>
        </label>

        <label className="control-field">
          <span>보기 방식</span>
          <ToggleGroup options={VIEW_MODE_OPTIONS} value={viewMode} onChange={onViewModeChange} />
        </label>

        <label className="control-field">
          <span>랭킹 기준</span>
          <ToggleGroup options={RANKING_MODE_OPTIONS} value={rankingMode} onChange={onRankingModeChange} />
        </label>

        <label className="control-field">
          <span>자치구 필터</span>
          <select value={districtFilter} onChange={(event) => onDistrictFilterChange(event.target.value)}>
            <option value={DISTRICT_ALL_VALUE}>서울 전체</option>
            {districts.map((district) => (
              <option key={district} value={district}>
                {district}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  )
}

export default ControlBar
