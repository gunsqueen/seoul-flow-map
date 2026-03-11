import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DISTRICT_GEOJSON_URL,
  PUBLIC_SUPPORT_DIR,
  RAW_DIR,
  ensureDir,
  logStep,
} from './utils.js';

const response = await fetch(DISTRICT_GEOJSON_URL, {
  headers: {
    'User-Agent': 'seoul-flow-map/1.0',
  },
});

if (!response.ok) {
  throw new Error(`자치구 경계 GeoJSON 다운로드 실패: ${response.status} ${response.statusText}`);
}

const content = await response.text();
const rawPath = path.join(RAW_DIR, 'support', 'seoul-districts.geojson');
const publicPath = path.join(PUBLIC_SUPPORT_DIR, 'seoul-districts.geojson');

await ensureDir(path.dirname(rawPath));
await ensureDir(path.dirname(publicPath));
await fs.writeFile(rawPath, content, 'utf8');
await fs.writeFile(publicPath, content, 'utf8');

logStep(`자치구 경계 GeoJSON 저장: ${rawPath}`);
