import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import iconv from 'iconv-lite';
import Papa from 'papaparse';
import XLSX from 'xlsx';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';

dotenv.config();

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const RAW_DIR = path.join(DATA_DIR, 'raw');
export const PROCESSED_DIR = path.join(DATA_DIR, 'processed');
export const PUBLIC_PROCESSED_DIR = path.join(ROOT_DIR, 'public', 'data', 'processed');
export const PUBLIC_SUPPORT_DIR = path.join(ROOT_DIR, 'public', 'data', 'support');
export const DISTRICT_GEOJSON_URL =
  'https://raw.githubusercontent.com/southkorea/seoul-maps/master/kostat/2013/json/seoul_municipalities_geo_simple.json';

export const HOUR_KEYS = Array.from({ length: 19 }, (_, index) => {
  const hour = index + 5;
  const nextHour = hour + 1;
  return `${String(hour).padStart(2, '0')}-${String(nextHour).padStart(2, '0')}`;
});

export const SAMPLE_SUBWAY_LINES = [
  '1호선',
  '2호선',
  '3호선',
  '4호선',
  '5호선',
  '6호선',
  '7호선',
  '8호선',
  '9호선',
];

export const SAMPLE_BUS_ROUTES = ['100', '143', '340', '360', '721'];

export function logStep(message) {
  console.log(`[seoul-flow-map] ${message}`);
}

export async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

export function getEnv(name, fallback = '') {
  return process.env[name] ?? fallback;
}

export function getSeoulApiKey() {
  const apiKey = getEnv('SEOUL_API_KEY') || getEnv('VITE_SEOUL_API_KEY');
  if (!apiKey) {
    throw new Error(
      'SEOUL_API_KEY 환경변수가 없습니다. 필요하면 VITE_SEOUL_API_KEY도 fallback으로 읽을 수 있으니 .env 파일을 확인하세요.',
    );
  }

  return apiKey;
}

export function getTargetMonth() {
  const overrideMonth = getEnv('SEOUL_TARGET_MONTH');
  if (overrideMonth) {
    return overrideMonth;
  }

  const now = new Date();
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function parseList(value, fallback = []) {
  if (!value) {
    return fallback;
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function writeJson(filePath, data) {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

export async function readJson(filePath) {
  const content = await fs.readFile(filePath, 'utf8');
  return JSON.parse(content);
}

export async function copyToPublic(fileName, data) {
  await writeJson(path.join(PROCESSED_DIR, fileName), data);
  await writeJson(path.join(PUBLIC_PROCESSED_DIR, fileName), data);
}

export async function downloadFormFile({ infId, seq, infSeq, outputPath }) {
  await ensureDir(path.dirname(outputPath));
  await execFileAsync('curl', [
    '-sS',
    '-L',
    'https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?useCache=false',
    '--data',
    `infId=${infId}&seq=${seq}&infSeq=${infSeq}`,
    '-o',
    outputPath,
  ]);
}

export async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'seoul-flow-map/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`요청 실패: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function fetchSeoulOpenApi({ serviceName, month, apiKey, extraParams = [] }) {
  const rows = [];
  const chunkSize = apiKey === 'sample' ? 5 : 1000;
  let startIndex = 1;
  let totalCount = Infinity;

  while (rows.length < totalCount) {
    const endIndex = startIndex + chunkSize - 1;
    const params = [month, ...extraParams].map(encodeURIComponent).join('/');
    const url = `http://openAPI.seoul.go.kr:8088/${apiKey}/json/${serviceName}/${startIndex}/${endIndex}/${params}/`;
    const response = await fetch(url);
    const body = await response.text();

    if (!response.ok) {
      throw new Error(`${serviceName} 응답 실패: ${response.status} ${response.statusText}`);
    }

    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      throw new Error(`${serviceName} 응답 파싱 실패: ${body.slice(0, 200)}`);
    }

    const servicePayload = payload[serviceName];
    const resultPayload = payload.RESULT ?? servicePayload?.RESULT;

    if (!servicePayload || resultPayload?.CODE?.startsWith('ERROR')) {
      throw new Error(
        `${serviceName} API 오류: ${resultPayload?.CODE ?? 'UNKNOWN'} ${resultPayload?.MESSAGE ?? ''}`.trim(),
      );
    }

    rows.push(...(servicePayload.row ?? []));
    totalCount = Math.min(servicePayload.list_total_count ?? rows.length, apiKey === 'sample' ? rows.length : Infinity);

    if (apiKey === 'sample' || !(servicePayload.row?.length)) {
      break;
    }

    startIndex += chunkSize;
  }

  return rows;
}

export function getHourSlotLabel(hour) {
  return `${String(hour).padStart(2, '0')}-${String(hour + 1).padStart(2, '0')}`;
}

export function parseNumericValue(value) {
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  const normalized = String(value).replace(/,/gu, '').trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function createHourlyValueMap(initialValue = 0) {
  return Object.fromEntries(HOUR_KEYS.map((slot) => [slot, initialValue]));
}

export function mergeHourlyMetrics(target, metrics) {
  HOUR_KEYS.forEach((slot) => {
    target.flows[slot] += metrics.flows[slot];
    target.boarding[slot] += metrics.boarding[slot];
    target.alighting[slot] += metrics.alighting[slot];
  });
}

export function extractHourlyMetrics(row, mode) {
  const flows = {};
  const boarding = {};
  const alighting = {};

  for (let hour = 5; hour <= 23; hour += 1) {
    const slot = getHourSlotLabel(hour);
    const onKeys =
      mode === 'bus'
        ? [`HR_${hour}_GET_ON_TNOPE`, `HR_${hour}_GET_ON_NOPE`]
        : [`HR_${hour}_GET_ON_NOPE`];
    const offKeys =
      mode === 'bus'
        ? [`HR_${hour}_GET_OFF_TNOPE`, `HR_${hour}_GET_OFF_NOPE`]
        : [`HR_${hour}_GET_OFF_NOPE`];

    const on = parseNumericValue(onKeys.map((key) => row[key]).find((value) => value !== undefined));
    const off = parseNumericValue(offKeys.map((key) => row[key]).find((value) => value !== undefined));

    boarding[slot] = on;
    alighting[slot] = off;
    flows[slot] = on + off;
  }

  return { flows, boarding, alighting };
}

export async function readCsv(filePath, encoding = 'utf8') {
  const buffer = await fs.readFile(filePath);
  const text = encoding === 'utf8' ? buffer.toString('utf8') : iconv.decode(buffer, encoding);
  const parsed = Papa.parse(text, {
    header: true,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0) {
    throw new Error(`${path.basename(filePath)} CSV 파싱 오류: ${parsed.errors[0].message}`);
  }

  return parsed.data;
}

export function readWorkbookRows(filePath) {
  const workbook = XLSX.readFile(filePath);
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(firstSheet, {
    defval: '',
  });
}

export async function loadDistrictGeoJson(filePath) {
  const geoJson = await readJson(filePath);
  return geoJson.features;
}

export function cleanBusStopName(name) {
  return String(name ?? '')
    .replace(/\(\d+\)\s*$/u, '')
    .trim();
}

export function normalizeStationName(name) {
  return String(name ?? '')
    .replace(/\([^)]*\)/gu, '')
    .replace(/\s+/gu, '')
    .replace(/역$/u, '')
    .replace(/[·.]/gu, '')
    .replace(/[()[\]-]/gu, '')
    .trim();
}

export function normalizeRouteName(routeName) {
  const value = String(routeName ?? '').trim();
  const digitMatch = value.match(/(\d+)/u);

  if (digitMatch) {
    return `${digitMatch[1]}호선`;
  }

  return value.replace(/\s+/gu, '');
}

export function averageCoordinate(entries) {
  if (!entries.length) {
    return null;
  }

  const totals = entries.reduce(
    (accumulator, entry) => {
      accumulator.lat += Number(entry.lat);
      accumulator.lng += Number(entry.lng);
      return accumulator;
    },
    { lat: 0, lng: 0 },
  );

  return {
    lat: totals.lat / entries.length,
    lng: totals.lng / entries.length,
  };
}

export function computeFeatureCenter(feature) {
  const coordinates = [];

  function visitCoordinate(value) {
    if (typeof value?.[0] === 'number' && typeof value?.[1] === 'number') {
      coordinates.push(value);
      return;
    }

    if (Array.isArray(value)) {
      value.forEach(visitCoordinate);
    }
  }

  visitCoordinate(feature.geometry.coordinates);

  const bounds = coordinates.reduce(
    (accumulator, coordinate) => {
      accumulator.minLng = Math.min(accumulator.minLng, coordinate[0]);
      accumulator.maxLng = Math.max(accumulator.maxLng, coordinate[0]);
      accumulator.minLat = Math.min(accumulator.minLat, coordinate[1]);
      accumulator.maxLat = Math.max(accumulator.maxLat, coordinate[1]);
      return accumulator;
    },
    {
      minLat: Infinity,
      maxLat: -Infinity,
      minLng: Infinity,
      maxLng: -Infinity,
    },
  );

  return {
    lat: (bounds.minLat + bounds.maxLat) / 2,
    lng: (bounds.minLng + bounds.maxLng) / 2,
  };
}

export function findDistrictName(lat, lng, districtFeatures) {
  const currentPoint = point([lng, lat]);
  const matchedFeature = districtFeatures.find((feature) => booleanPointInPolygon(currentPoint, feature));
  return matchedFeature?.properties?.name ?? null;
}

export async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function geocodeStationWithCache({ stationName, routeName, cachePath }) {
  let cache = {};

  try {
    cache = await readJson(cachePath);
  } catch {
    cache = {};
  }

  const cacheKey = `${normalizeRouteName(routeName)}:${normalizeStationName(stationName)}`;
  if (Object.hasOwn(cache, cacheKey)) {
    return cache[cacheKey];
  }

  const query = `${stationName}역 ${routeName} 서울특별시`;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=kr&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'seoul-flow-map/1.0',
      'Accept-Language': 'ko',
    },
  });

  if (!response.ok) {
    throw new Error(`지오코딩 실패: ${response.status} ${response.statusText}`);
  }

  const results = await response.json();
  const first = results[0];

  const coordinates = first
    ? {
        lat: Number(first.lat),
        lng: Number(first.lon),
      }
    : null;

  cache[cacheKey] = coordinates;
  await writeJson(cachePath, cache);
  await sleep(1100);

  return coordinates;
}

export async function findLatestFile(dirPath, matcher) {
  const entries = await fs.readdir(dirPath);
  const matches = entries.filter((entry) => matcher(entry)).sort().reverse();
  if (!matches.length) {
    return null;
  }

  return path.join(dirPath, matches[0]);
}
