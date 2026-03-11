function normalizeHourLabel(value) {
  return String(value ?? '')
    .replace(/\s+/g, '')
    .replace(/:00/g, '')
}

export function resolveFlowKey(flows, selectedHour) {
  if (!flows || typeof flows !== 'object') {
    return null
  }

  if (selectedHour in flows) {
    return selectedHour
  }

  const normalizedSelectedHour = normalizeHourLabel(selectedHour)
  return Object.keys(flows).find((key) => normalizeHourLabel(key) === normalizedSelectedHour) ?? null
}

export function formatNumber(value) {
  return new Intl.NumberFormat('ko-KR').format(Number(value ?? 0))
}

export function formatTypeLabel(type) {
  return type === 'bus' ? '버스' : '지하철'
}

export function getFlowDiagnostics(point, selectedHour, mode = 'all') {
  if (!point) {
    return {
      currentFlow: 0,
      resolvedFlowKey: null,
      source: 'missing-point',
      valueState: 'undefined',
      reason: 'point is missing',
    }
  }

  if (point.kind === 'district') {
    const bucket = mode === 'bus' ? point.flows?.bus : mode === 'subway' ? point.flows?.subway : point.flows?.all
    const flowKey = resolveFlowKey(bucket, selectedHour)

    if (!flowKey) {
      return {
        currentFlow: 0,
        resolvedFlowKey: null,
        source: 'district-bucket',
        valueState: 'undefined',
        reason: 'district flow key not found',
      }
    }

    const rawValue = bucket?.[flowKey]
    return {
      currentFlow: Number(rawValue ?? 0),
      resolvedFlowKey: flowKey,
      source: 'district-bucket',
      valueState: rawValue === undefined ? 'undefined' : Number(rawValue) === 0 ? 'zero' : 'value',
      reason: rawValue === undefined ? 'district flow value missing' : 'district flow value found',
    }
  }

  if (mode !== 'all' && point.type !== mode) {
    return {
      currentFlow: 0,
      resolvedFlowKey: null,
      source: 'mode-mismatch',
      valueState: 'undefined',
      reason: `point type ${point.type} does not match mode ${mode}`,
    }
  }

  const flowKey = resolveFlowKey(point.flows, selectedHour)
  const boardingKey = resolveFlowKey(point.boarding, selectedHour)
  const alightingKey = resolveFlowKey(point.alighting, selectedHour)
  const flowRaw = flowKey ? point.flows?.[flowKey] : undefined
  const boardingRaw = boardingKey ? point.boarding?.[boardingKey] : undefined
  const alightingRaw = alightingKey ? point.alighting?.[alightingKey] : undefined

  if (point.type === 'bus') {
    if (flowRaw !== undefined) {
      const hasJoinedRoutes = Array.isArray(point.lines) ? point.lines.length > 0 : false
      const hasAnyFlow = Object.values(point.flows ?? {}).some((value) => Number(value) > 0)
      return {
        currentFlow: Number(flowRaw ?? 0),
        resolvedFlowKey: flowKey,
        source: 'bus-flows',
        valueState: Number(flowRaw) === 0 ? 'zero' : 'value',
        reason:
          !hasJoinedRoutes && !hasAnyFlow
            ? 'bus point has initialized zero flows and no joined bus-flow rows'
            : 'used bus flows bucket',
      }
    }

    if (boardingRaw !== undefined || alightingRaw !== undefined) {
      return {
        currentFlow: Number(boardingRaw ?? 0) + Number(alightingRaw ?? 0),
        resolvedFlowKey: boardingKey ?? alightingKey,
        source: 'bus-boarding-alighting',
        valueState:
          Number(boardingRaw ?? 0) + Number(alightingRaw ?? 0) === 0
            ? 'zero'
            : 'value',
        reason: 'flows bucket missing, summed boarding and alighting for bus',
      }
    }

    return {
      currentFlow: 0,
      resolvedFlowKey: flowKey ?? boardingKey ?? alightingKey,
      source: 'bus-missing',
      valueState: 'undefined',
      reason: 'bus flows, boarding, and alighting keys are all missing',
    }
  }

  if (flowRaw !== undefined) {
    return {
      currentFlow: Number(flowRaw ?? 0),
      resolvedFlowKey: flowKey,
      source: 'subway-flows',
      valueState: Number(flowRaw) === 0 ? 'zero' : 'value',
      reason: 'used subway flows bucket',
    }
  }

  if (boardingRaw !== undefined || alightingRaw !== undefined) {
    return {
      currentFlow: Number(boardingRaw ?? 0) + Number(alightingRaw ?? 0),
      resolvedFlowKey: boardingKey ?? alightingKey,
      source: 'subway-boarding-alighting',
      valueState:
        Number(boardingRaw ?? 0) + Number(alightingRaw ?? 0) === 0
          ? 'zero'
          : 'value',
      reason: 'flows bucket missing, summed boarding and alighting for subway',
    }
  }

  return {
    currentFlow: 0,
    resolvedFlowKey: flowKey ?? boardingKey ?? alightingKey,
    source: 'subway-missing',
    valueState: 'undefined',
    reason: 'subway flows, boarding, and alighting keys are all missing',
  }
}

export function getCurrentFlow(point, selectedHour, mode = 'all') {
  return getFlowDiagnostics(point, selectedHour, mode).currentFlow
}

export function getVisibleRankedPoints(points, bounds, selectedHour, mode = 'all', limit = 20) {
  const visibleRealPoints = points.filter((point) => {
    if (mode !== 'all' && point.type !== mode) {
      return false
    }

    if (!bounds) {
      return true
    }

    return bounds.contains([point.lat, point.lng])
  })

  const rankedPoints = visibleRealPoints
    .map((point) => ({
      ...point,
      kind: 'point',
      ...getFlowDiagnostics(point, selectedHour, mode),
    }))
    .sort((left, right) => right.currentFlow - left.currentFlow)

  return {
    visibleRealPoints,
    rankedPoints,
    topPoints: rankedPoints.slice(0, limit),
  }
}

export function getRankingHeading(rankingMode, districtFilter) {
  if (rankingMode === 'viewport') {
    return '현재 화면 기준 TOP 20'
  }

  if (rankingMode === 'district') {
    return districtFilter === 'all' ? '자치구 기준 TOP 20' : '선택 자치구 요약'
  }

  return '서울 전체 기준 TOP 20'
}
