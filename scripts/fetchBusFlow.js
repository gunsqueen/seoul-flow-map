import path from 'node:path';
import { RAW_DIR, SAMPLE_BUS_ROUTES, getSeoulApiKey, getTargetMonth, parseList, fetchSeoulOpenApi, logStep, writeJson } from './utils.js';

const apiKey = getSeoulApiKey();
const targetMonth = getTargetMonth();
const routeFilters =
  apiKey === 'sample'
    ? SAMPLE_BUS_ROUTES
    : parseList(process.env.SEOUL_BUS_ROUTES);

const combinedRows = [];

if (routeFilters.length) {
  for (const routeNumber of routeFilters) {
    logStep(`버스 시간대별 승하차 조회: ${targetMonth} / 노선 ${routeNumber}`);
    const rows = await fetchSeoulOpenApi({
      serviceName: 'CardBusTimeNew',
      apiKey,
      month: targetMonth,
      extraParams: [routeNumber],
    });
    combinedRows.push(...rows);
  }
} else {
  logStep(`버스 시간대별 승하차 전체 조회: ${targetMonth}`);
  const rows = await fetchSeoulOpenApi({
    serviceName: 'CardBusTimeNew',
    apiKey,
    month: targetMonth,
  });
  combinedRows.push(...rows);
}

const dedupedRows = Array.from(
  new Map(combinedRows.map((row) => [`${row.USE_YM}-${row.RTE_NO}-${row.STOPS_ID}`, row])).values(),
);

const outputPath = path.join(RAW_DIR, 'bus', `bus-flow-${targetMonth}.json`);
const flatOutputPath = path.join(RAW_DIR, 'bus_flow.json');
const payload = {
  serviceName: 'CardBusTimeNew',
  targetMonth,
  apiKeyMode: apiKey === 'sample' ? 'sample' : 'full',
  routeFilters,
  rowCount: dedupedRows.length,
  fetchedAt: new Date().toISOString(),
  rows: dedupedRows,
};

await writeJson(outputPath, payload);
await writeJson(flatOutputPath, payload);

logStep(`버스 승하차 원본 저장: ${outputPath} (${dedupedRows.length}건)`);
logStep(`버스 승하차 원본 저장: ${flatOutputPath} (${dedupedRows.length}건)`);
