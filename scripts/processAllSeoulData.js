import path from 'node:path';
import {
  HOUR_KEYS,
  PROCESSED_DIR,
  RAW_DIR,
  PUBLIC_SUPPORT_DIR,
  cleanBusStopName,
  computeFeatureCenter,
  copyToPublic,
  createHourlyValueMap,
  ensureDir,
  extractHourlyMetrics,
  findDistrictName,
  findLatestFile,
  geocodeStationWithCache,
  getTargetMonth,
  loadDistrictGeoJson,
  logStep,
  mergeHourlyMetrics,
  normalizeRouteName,
  normalizeStationName,
  readCsv,
  readJson,
  readWorkbookRows,
  writeJson,
} from './utils.js';

const targetMonth = getTargetMonth();
const busStopsPath = path.join(RAW_DIR, 'bus', 'bus-stops.xlsx');
const flatBusFlowPath = path.join(RAW_DIR, 'bus_flow.json');
const subway1to8Path = path.join(RAW_DIR, 'subway', 'subway-1-8.csv');
const subway9Path = path.join(RAW_DIR, 'subway', 'subway-9.csv');
const districtGeoPath = path.join(RAW_DIR, 'support', 'seoul-districts.geojson');
const geocodeCachePath = path.join(RAW_DIR, 'support', 'subway-geocode-cache.json');
const subwayTargetNames = ['까치산', '발산', '우장산', '화곡', '마곡', '송정'];
const enableSubwayGeocode = process.env.SEOUL_ENABLE_SUBWAY_GEOCODE === '1';

const busFlowPath =
  (await readJson(flatBusFlowPath).then(() => flatBusFlowPath).catch(() => null)) ??
  (await findLatestFile(path.join(RAW_DIR, 'bus'), (entry) => entry.startsWith(`bus-flow-${targetMonth}`))) ??
  (await findLatestFile(path.join(RAW_DIR, 'bus'), (entry) => entry.startsWith('bus-flow-')));
const subwayFlowPath =
  (await findLatestFile(path.join(RAW_DIR, 'subway'), (entry) => entry.startsWith(`subway-flow-${targetMonth}`))) ??
  (await findLatestFile(path.join(RAW_DIR, 'subway'), (entry) => entry.startsWith('subway-flow-')));

if (!busFlowPath || !subwayFlowPath) {
  throw new Error(
    '시간대별 승하차 원본이 없습니다. 먼저 npm run data:bus-flow 와 npm run data:subway-flow 를 실행하세요.',
  );
}

await ensureDir(PROCESSED_DIR);

const busStopRows = readWorkbookRows(busStopsPath);
const subwayRows1to8 = await readCsv(subway1to8Path, 'cp949');
const subwayRows9 = await readCsv(subway9Path, 'cp949');
const districtFeatures = await loadDistrictGeoJson(districtGeoPath);
const busFlowPayload = await readJson(busFlowPath);
const subwayFlowPayload = await readJson(subwayFlowPath);

const rawCounts = {
  busStops: busStopRows.length,
  subwayStations: subwayRows1to8.length + subwayRows9.length,
  busFlowRows: busFlowPayload.rows.length,
  subwayFlowRows: subwayFlowPayload.rows.length,
};

const busDebug = {
  duplicateStopIds: 0,
  invalidCoordinates: 0,
  unknownDistrict: 0,
  flowMatchedRows: 0,
  flowMissingStopReference: 0,
  joinKeyName: 'bus stop NODE_ID (location) <- STOPS_ID (flow)',
  joinMatchedByNodeId: 0,
  joinMatchedByArsId: 0,
  joinSuccessSamples: [],
  joinFailureSamples: [],
  targetStationId: '100000005',
  targetRawRows: [],
};

const subwayDebug = {
  duplicateStationIds: 0,
  invalidCoordinates: 0,
  unknownDistrict: 0,
  rawCoordinateMatches: 0,
  geocodeCreatedStations: 0,
  geocodeFailedRows: 0,
  geocodeSkippedRows: 0,
  ambiguousRawMatches: 0,
  joinKeyName: 'stationCode if present in flow, otherwise normalized route + station name',
};

function resolveDistrict(lat, lng, debugBucket) {
  const district = findDistrictName(lat, lng, districtFeatures);
  if (!district) {
    debugBucket.unknownDistrict += 1;
  }

  return district ?? '미확인';
}

function normalizeBusKey(value) {
  const normalized = String(value ?? '').replace(/\D/gu, '').trim();
  return normalized.replace(/^0+/u, '') || normalized;
}

function createBasePoint({ id, stationId, arsId = '', name, type, district, lat, lng, lines = [] }) {
  return {
    id,
    stationId,
    arsId,
    name,
    type,
    district,
    lat,
    lng,
    flows: createHourlyValueMap(0),
    boarding: createHourlyValueMap(0),
    alighting: createHourlyValueMap(0),
    lines: new Set(lines),
  };
}

const busPointsMap = new Map();
const busPointsByArsId = new Map();
for (const row of busStopRows) {
  const nodeId = String(row['NODE_ID(노드ID)']).trim();
  const arsId = String(row['STTN_NO(정류소ID)']).trim();
  const lat = Number(row['CRDNT_Y(Y좌표)']);
  const lng = Number(row['CRDNT_X(X좌표)']);

  if (!nodeId || busPointsMap.has(nodeId)) {
    busDebug.duplicateStopIds += 1;
    continue;
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    busDebug.invalidCoordinates += 1;
    continue;
  }

  const district = resolveDistrict(lat, lng, busDebug);
  busPointsMap.set(
    nodeId,
    createBasePoint({
      id: `bus:${nodeId}`,
      stationId: nodeId,
      arsId,
      name: cleanBusStopName(row['STTN_NM(정류소명칭)']) || arsId || nodeId,
      type: 'bus',
      district,
      lat,
      lng,
    }),
  );

  const normalizedArsId = normalizeBusKey(arsId);
  if (normalizedArsId && !busPointsByArsId.has(normalizedArsId)) {
    busPointsByArsId.set(normalizedArsId, busPointsMap.get(nodeId));
  }
}

for (const row of busFlowPayload.rows) {
  const stopId = String(row.STOPS_ID).trim();
  const arsId = String(row.STOPS_ARS_NO ?? '').trim();
  let point = busPointsMap.get(stopId);
  let matchedBy = 'nodeId';

  if (!point) {
    point = busPointsByArsId.get(normalizeBusKey(arsId)) ?? null;
    if (point) {
      matchedBy = 'arsId';
    }
  }

  const isTargetRow = stopId === busDebug.targetStationId || normalizeBusKey(arsId) === normalizeBusKey('01005');

  if (isTargetRow && busDebug.targetRawRows.length < 20) {
    busDebug.targetRawRows.push(row);
  }

  if (!point) {
    busDebug.flowMissingStopReference += 1;
    if (busDebug.joinFailureSamples.length < 20) {
      busDebug.joinFailureSamples.push({
        stopId,
        arsId: String(row.STOPS_ARS_NO ?? '').trim(),
        routeNo: String(row.RTE_NO ?? '').trim(),
        stopName: String(row.SBWY_STNS_NM ?? '').trim(),
      });
    }
    continue;
  }

  mergeHourlyMetrics(point, extractHourlyMetrics(row, 'bus'));
  point.lines.add(String(row.RTE_NO).trim());
  busDebug.flowMatchedRows += 1;
  if (matchedBy === 'nodeId') {
    busDebug.joinMatchedByNodeId += 1;
  } else {
    busDebug.joinMatchedByArsId += 1;
  }
  if (busDebug.joinSuccessSamples.length < 20) {
    busDebug.joinSuccessSamples.push({
      stopId,
      arsId,
      pointId: point.id,
      pointName: point.name,
      matchedBy,
      routeNo: String(row.RTE_NO ?? '').trim(),
    });
  }
}

const subwayPointsMap = new Map();
const subwayLookupByCode = new Map();
const subwayLookupByRouteAndName = new Map();

function registerSubwayRawRow(row, lineField, codeField, sourceKey) {
  const routeName = normalizeRouteName(row[lineField]);
  const routeDisplayName = String(row[lineField]).trim();
  const code = String(row[codeField]).trim();
  const stationName = String(row['역명']).trim();
  const normalizedName = normalizeStationName(stationName);
  const lat = Number(row['위도']);
  const lng = Number(row['경도']);
  const stationId = `${routeName}:${code}`;

  if (!code || subwayPointsMap.has(`subway:${stationId}`)) {
    subwayDebug.duplicateStationIds += 1;
    return;
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    subwayDebug.invalidCoordinates += 1;
    return;
  }

  const district = resolveDistrict(lat, lng, subwayDebug);
  const point = createBasePoint({
    id: `subway:${stationId}`,
    stationId,
    name: stationName,
    type: 'subway',
    district,
    lat,
    lng,
    lines: [routeDisplayName || routeName],
  });

  point.source = sourceKey;
  point.stationCode = code;
  point.normalizedName = normalizedName;
  point.normalizedRoute = routeName;

  subwayPointsMap.set(point.id, point);
  subwayLookupByCode.set(`${routeName}:${code}`, point.id);

  const lookupKey = `${routeName}:${normalizedName}`;
  if (!subwayLookupByRouteAndName.has(lookupKey)) {
    subwayLookupByRouteAndName.set(lookupKey, []);
  }
  subwayLookupByRouteAndName.get(lookupKey).push(point.id);
}

subwayRows1to8.forEach((row) => registerSubwayRawRow(row, '호선', '고유역번호(외부역코드)', 'official-1-8'));
subwayRows9.forEach((row) => registerSubwayRawRow(row, '호선', '역번호', 'official-9'));

for (const row of subwayFlowPayload.rows) {
  const stationName = String(row.STTN).trim();
  const routeDisplayName = String(row.SBWY_ROUT_LN_NM).trim();
  const routeName = normalizeRouteName(routeDisplayName);
  const normalizedName = normalizeStationName(stationName);
  const flowStationCode = String(row.STATION_CD ?? row.STTN_CD ?? row.STTN_ID ?? '').trim();
  const codeLookupKey = flowStationCode ? `${routeName}:${flowStationCode}` : '';
  const nameLookupKey = `${routeName}:${normalizedName}`;
  const codeMatchedId = codeLookupKey ? subwayLookupByCode.get(codeLookupKey) ?? null : null;
  const matchedIds = codeMatchedId ? [codeMatchedId] : subwayLookupByRouteAndName.get(nameLookupKey) ?? [];

  let targetPoint = null;

  if (matchedIds.length) {
    if (matchedIds.length > 1) {
      subwayDebug.ambiguousRawMatches += 1;
    }
    targetPoint = subwayPointsMap.get(matchedIds[0]);
    subwayDebug.rawCoordinateMatches += 1;
  } else {
    if (!enableSubwayGeocode) {
      subwayDebug.geocodeSkippedRows += 1;
      subwayDebug.geocodeFailedRows += 1;
      continue;
    }

    const coordinates = await geocodeStationWithCache({
      stationName,
      routeName: routeDisplayName || routeName,
      cachePath: geocodeCachePath,
    });

    if (!coordinates) {
      subwayDebug.geocodeFailedRows += 1;
      continue;
    }

    const syntheticId = `subway:geocode:${nameLookupKey}`;
    targetPoint = subwayPointsMap.get(syntheticId);

    if (!targetPoint) {
      const district = resolveDistrict(coordinates.lat, coordinates.lng, subwayDebug);
      targetPoint = createBasePoint({
        id: syntheticId,
        stationId: nameLookupKey,
        name: stationName,
        type: 'subway',
        district,
        lat: coordinates.lat,
        lng: coordinates.lng,
        lines: [routeDisplayName || routeName],
      });
      targetPoint.source = 'geocoded';
      targetPoint.stationCode = flowStationCode;
      targetPoint.normalizedName = normalizedName;
      targetPoint.normalizedRoute = routeName;
      subwayPointsMap.set(syntheticId, targetPoint);
      subwayLookupByRouteAndName.set(nameLookupKey, [syntheticId]);
      if (flowStationCode) {
        subwayLookupByCode.set(codeLookupKey, syntheticId);
      }
      subwayDebug.geocodeCreatedStations += 1;
    }
  }

  mergeHourlyMetrics(targetPoint, extractHourlyMetrics(row, 'subway'));
  targetPoint.lines.add(routeDisplayName || routeName);
}

const allPoints = [...busPointsMap.values(), ...subwayPointsMap.values()]
  .map((item) => ({
    id: item.id,
    stationId: item.stationId,
    arsId: item.arsId ?? '',
    name: item.name,
    type: item.type,
    district: item.district,
    lat: item.lat,
    lng: item.lng,
    flows: item.flows,
    boarding: item.boarding,
    alighting: item.alighting,
    lines: Array.from(item.lines).filter(Boolean).sort(),
  }))
  .sort((left, right) => (right.flows['08-09'] ?? 0) - (left.flows['08-09'] ?? 0));

const districtCenters = new Map(
  districtFeatures.map((feature) => [feature.properties.name, computeFeatureCenter(feature)]),
);

const districtSummaryMap = new Map();
for (const point of allPoints) {
  const current = districtSummaryMap.get(point.district) ?? {
    district: point.district,
    centroid: districtCenters.get(point.district) ?? { lat: point.lat, lng: point.lng },
    pointCount: 0,
    busCount: 0,
    subwayCount: 0,
    flows: {
      all: createHourlyValueMap(0),
      bus: createHourlyValueMap(0),
      subway: createHourlyValueMap(0),
    },
  };

  current.pointCount += 1;
  if (point.type === 'bus') {
    current.busCount += 1;
  } else {
    current.subwayCount += 1;
  }

  HOUR_KEYS.forEach((slot) => {
    current.flows.all[slot] += point.flows[slot];
    current.flows[point.type][slot] += point.flows[slot];
  });

  districtSummaryMap.set(point.district, current);
}

const districtSummary = Array.from(districtSummaryMap.values()).sort((left, right) =>
  left.district.localeCompare(right.district, 'ko'),
);

const processedCounts = {
  busPoints: allPoints.filter((item) => item.type === 'bus').length,
  subwayPoints: allPoints.filter((item) => item.type === 'subway').length,
  totalPoints: allPoints.length,
};

const flowCoverage = {
  bus: {
    rawFlowRows: rawCounts.busFlowRows,
    matchedFlowRows: busDebug.flowMatchedRows,
    missingStopReferenceRows: busDebug.flowMissingStopReference,
    nonZeroPointCount: allPoints.filter((item) => item.type === 'bus' && Object.values(item.flows).some((value) => value > 0)).length,
  },
  subway: {
    rawFlowRows: rawCounts.subwayFlowRows,
    matchedFlowRows: subwayDebug.rawCoordinateMatches + subwayDebug.geocodeCreatedStations,
    missingCoordinateRows: subwayDebug.geocodeFailedRows,
    nonZeroPointCount: allPoints.filter((item) => item.type === 'subway' && Object.values(item.flows).some((value) => value > 0)).length,
  },
};

flowCoverage.bus.zeroPointCount = processedCounts.busPoints - flowCoverage.bus.nonZeroPointCount;
flowCoverage.subway.zeroPointCount = processedCounts.subwayPoints - flowCoverage.subway.nonZeroPointCount;
flowCoverage.bus.nonZeroRatio = processedCounts.busPoints ? flowCoverage.bus.nonZeroPointCount / processedCounts.busPoints : 0;
flowCoverage.subway.nonZeroRatio = processedCounts.subwayPoints
  ? flowCoverage.subway.nonZeroPointCount / processedCounts.subwayPoints
  : 0;

const targetBusPoint = allPoints.find((item) => item.type === 'bus' && item.stationId === busDebug.targetStationId) ?? null;
const targetBusRawAggregate = createHourlyValueMap(0);
for (const row of busDebug.targetRawRows) {
  const metrics = extractHourlyMetrics(row, 'bus');
  HOUR_KEYS.forEach((slot) => {
    targetBusRawAggregate[slot] += metrics.flows[slot];
  });
}

const subwayTargetDiagnostics = subwayTargetNames.map((targetName) => {
  const rawRows = subwayFlowPayload.rows
    .filter((row) => normalizeStationName(row.STTN) === normalizeStationName(targetName))
    .slice(0, 20);
  const masterRows = [...subwayRows1to8, ...subwayRows9]
    .filter((row) => normalizeStationName(row['역명']) === normalizeStationName(targetName))
    .slice(0, 20);
  const processedRows = allPoints.filter(
    (item) => item.type === 'subway' && normalizeStationName(item.name) === normalizeStationName(targetName),
  );

  let failureReason = 'matched';
  if (!rawRows.length) {
    failureReason = 'raw data missing';
  } else if (!masterRows.length) {
    failureReason = 'station master missing';
  } else if (!processedRows.length) {
    failureReason = 'join failed';
  } else if (!processedRows.some((item) => Object.values(item.flows).some((value) => value > 0))) {
    failureReason = 'hourly aggregation missing';
  }

  return {
    targetName,
    failureReason,
    rawRows: rawRows.map((row) => ({
      stationName: row.STTN,
      lineName: row.SBWY_ROUT_LN_NM,
      stationCode: row.STATION_CD ?? row.STTN_CD ?? row.STTN_ID ?? null,
      hourly: extractHourlyMetrics(row, 'subway').flows,
    })),
    masterRows: masterRows.map((row) => ({
      stationName: row['역명'],
      lineName: row['호선'],
      stationCode: row['고유역번호(외부역코드)'] || row['역번호'] || null,
      lat: Number(row['위도']),
      lng: Number(row['경도']),
    })),
    processedRows: processedRows.map((item) => ({
      id: item.id,
      stationId: item.stationId,
      name: item.name,
      lines: item.lines,
      flows: {
        '07-08': item.flows['07-08'],
        '08-09': item.flows['08-09'],
        '18-19': item.flows['18-19'],
      },
    })),
  };
});

const metadata = {
  generatedAt: new Date().toISOString(),
  busSourceMonth: busFlowPayload.targetMonth,
  subwaySourceMonth: subwayFlowPayload.targetMonth,
  apiModes: {
    bus: busFlowPayload.apiKeyMode,
    subway: subwayFlowPayload.apiKeyMode,
  },
  rawCounts,
  processedCounts,
  flowCoverage,
  coordinateMapping: {
    bus: busDebug,
    subway: subwayDebug,
  },
  joinDiagnostics: {
    bus: {
      locationKey: 'NODE_ID(노드ID)',
      flowKey: 'STOPS_ID (fallback: STOPS_ARS_NO -> STTN_NO)',
      successCount: busDebug.flowMatchedRows,
      failureCount: busDebug.flowMissingStopReference,
      matchedByNodeId: busDebug.joinMatchedByNodeId,
      matchedByArsId: busDebug.joinMatchedByArsId,
      failureSamples: busDebug.joinFailureSamples,
      successSamples: busDebug.joinSuccessSamples,
    },
    subway: {
      locationKey: 'stationCode if present, fallback route + normalized station name',
      flowKey: 'SBWY_ROUT_LN_NM + STTN (+ optional station code fields if provided)',
      successCount: subwayDebug.rawCoordinateMatches + subwayDebug.geocodeCreatedStations,
      failureCount: subwayDebug.geocodeFailedRows,
      flowHasStationCode: Boolean(
        subwayFlowPayload.rows.some((row) => String(row.STATION_CD ?? row.STTN_CD ?? row.STTN_ID ?? '').trim()),
      ),
    },
  },
  samples: {
    bus: allPoints
      .filter((item) => item.type === 'bus')
      .slice(0, 5)
      .map((item) => ({
        id: item.id,
        name: item.name,
        type: item.type,
        district: item.district,
        lat: item.lat,
        lng: item.lng,
        flows: item.flows,
        boarding: item.boarding,
        alighting: item.alighting,
      })),
    subway: allPoints
      .filter((item) => item.type === 'subway')
      .slice(0, 3)
      .map((item) => ({
        id: item.id,
        name: item.name,
        type: item.type,
        district: item.district,
        lat: item.lat,
        lng: item.lng,
        flows: item.flows,
        boarding: item.boarding,
        alighting: item.alighting,
      })),
  },
  targetStationDiagnostics: {
    bus: {
      stationId: busDebug.targetStationId,
      rawMatchCount: busDebug.targetRawRows.length,
      rawRows: busDebug.targetRawRows,
      rawAggregateFlows: targetBusRawAggregate,
      processedFlows: targetBusPoint?.flows ?? createHourlyValueMap(0),
      processedPoint: targetBusPoint,
    },
    subway: subwayTargetDiagnostics,
  },
};

await copyToPublic('all_points.json', allPoints);
await copyToPublic('district_summary.json', districtSummary);
await copyToPublic('metadata.json', metadata);
await writeJson(path.join(PUBLIC_SUPPORT_DIR, 'seoul-districts.geojson'), {
  type: 'FeatureCollection',
  features: districtFeatures,
});

logStep(`raw 버스정류장 총 건수: ${rawCounts.busStops}`);
logStep(`raw 지하철역 총 건수: ${rawCounts.subwayStations}`);
logStep(`processed 버스정류장 총 건수: ${processedCounts.busPoints}`);
logStep(`processed 지하철역 총 건수: ${processedCounts.subwayPoints}`);
logStep(
  `버스 좌표 매핑 성공/실패: ${busDebug.flowMatchedRows}/${busDebug.flowMissingStopReference} (flow row 기준)`,
);
if (busDebug.joinFailureSamples.length) {
  logStep(`버스 join 실패 샘플 20개 이하: ${JSON.stringify(busDebug.joinFailureSamples.slice(0, 20))}`);
}
logStep(`버스 조인 키: NODE_ID(노드ID) 우선, STOPS_ARS_NO -> STTN_NO fallback`);
logStep(`버스 조인 성공 by NODE_ID / by ARS-ID: ${busDebug.joinMatchedByNodeId}/${busDebug.joinMatchedByArsId}`);
logStep(`stationId 100000005 raw rows (up to 20): ${JSON.stringify(busDebug.targetRawRows)}`);
logStep(
  `stationId 100000005 raw match rows: ${busDebug.targetRawRows.length}, raw aggregate: ${JSON.stringify(targetBusRawAggregate)}, processed flows: ${JSON.stringify(targetBusPoint?.flows ?? createHourlyValueMap(0))}`,
);
logStep(
  `지하철 좌표 매핑 성공/실패: ${subwayDebug.rawCoordinateMatches + subwayDebug.geocodeCreatedStations}/${subwayDebug.geocodeFailedRows}`,
);
logStep(`지하철 지오코딩 사용 여부: ${enableSubwayGeocode ? 'enabled' : 'disabled'}`);
logStep(`지하철 조인 키: stationCode 우선, 없으면 normalized route + station name`);
for (const diagnostic of subwayTargetDiagnostics) {
  logStep(`지하철 raw 샘플 ${diagnostic.targetName}: ${JSON.stringify(diagnostic.rawRows.slice(0, 20))}`);
  logStep(`지하철 위치 샘플 ${diagnostic.targetName}: ${JSON.stringify(diagnostic.masterRows.slice(0, 20))}`);
  logStep(
    `지하철 processed ${diagnostic.targetName}: 원인=${diagnostic.failureReason}, 결과=${JSON.stringify(diagnostic.processedRows)}`,
  );
}
logStep(
  `버스 유동량 포함 정류장: ${flowCoverage.bus.nonZeroPointCount}/${processedCounts.busPoints} (${Math.round(flowCoverage.bus.nonZeroRatio * 100)}%)`,
);
logStep(
  `지하철 유동량 포함 역사: ${flowCoverage.subway.nonZeroPointCount}/${processedCounts.subwayPoints} (${Math.round(flowCoverage.subway.nonZeroRatio * 100)}%)`,
);
logStep(`전처리 완료: 전체 ${processedCounts.totalPoints}개 지점`);
