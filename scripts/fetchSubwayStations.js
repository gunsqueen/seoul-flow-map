import path from 'node:path';
import { downloadFormFile, RAW_DIR, logStep } from './utils.js';

const downloads = [
  {
    infId: 'OA-22534',
    seq: 1,
    infSeq: 2,
    outputPath: path.join(RAW_DIR, 'subway', 'subway-1-8.csv'),
  },
  {
    infId: 'OA-22447',
    seq: 1,
    infSeq: 2,
    outputPath: path.join(RAW_DIR, 'subway', 'subway-9.csv'),
  },
];

for (const item of downloads) {
  await downloadFormFile(item);
  logStep(`지하철 좌표 파일 저장: ${item.outputPath}`);
}
