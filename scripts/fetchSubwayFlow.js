import path from 'node:path';
import {
  RAW_DIR,
  SAMPLE_SUBWAY_LINES,
  getSeoulApiKey,
  getTargetMonth,
  parseList,
  fetchSeoulOpenApi,
  logStep,
  writeJson,
} from './utils.js';

const apiKey = getSeoulApiKey();
const targetMonth = getTargetMonth();
const lineFilters =
  apiKey === 'sample'
    ? SAMPLE_SUBWAY_LINES
    : parseList(process.env.SEOUL_SUBWAY_LINES);

const combinedRows = [];

if (lineFilters.length) {
  for (const lineName of lineFilters) {
    logStep(`지하철 시간대별 승하차 조회: ${targetMonth} / ${lineName}`);
    const rows = await fetchSeoulOpenApi({
      serviceName: 'CardSubwayTime',
      apiKey,
      month: targetMonth,
      extraParams: [lineName],
    });
    combinedRows.push(...rows);
  }
} else {
  logStep(`지하철 시간대별 승하차 전체 조회: ${targetMonth}`);
  const rows = await fetchSeoulOpenApi({
    serviceName: 'CardSubwayTime',
    apiKey,
    month: targetMonth,
  });
  combinedRows.push(...rows);
}

const dedupedRows = Array.from(
  new Map(combinedRows.map((row) => [`${row.USE_MM}-${row.SBWY_ROUT_LN_NM}-${row.STTN}`, row])).values(),
);

const outputPath = path.join(RAW_DIR, 'subway', `subway-flow-${targetMonth}.json`);

await writeJson(outputPath, {
  serviceName: 'CardSubwayTime',
  targetMonth,
  apiKeyMode: apiKey === 'sample' ? 'sample' : 'full',
  lineFilters,
  rowCount: dedupedRows.length,
  fetchedAt: new Date().toISOString(),
  rows: dedupedRows,
});

logStep(`지하철 승하차 원본 저장: ${outputPath} (${dedupedRows.length}건)`);
