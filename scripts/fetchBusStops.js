import path from 'node:path';
import { downloadFormFile, RAW_DIR, logStep } from './utils.js';

const outputPath = path.join(RAW_DIR, 'bus', 'bus-stops.xlsx');

await downloadFormFile({
  infId: 'OA-12912',
  seq: 72,
  infSeq: 3,
  outputPath,
});

logStep(`버스 정류장 좌표 파일 저장: ${outputPath}`);
