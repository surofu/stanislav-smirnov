import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';

const SITE = (__ENV.SITE || '').replace(/\/+$/, '');
const SITEMAP = __ENV.SITEMAP || (SITE && `${SITE}/sitemap.xml`);
const MODE = __ENV.MODE || 'audit';
const SLOW_MS = Number(__ENV.SLOW_MS || 1000);
const LIMIT = Number(__ENV.LIMIT || 500);
const VUS = Number(__ENV.VUS || (MODE === 'load' ? 10 : 3));
const DURATION = __ENV.DURATION || '2m';

if (!SITEMAP) throw new Error('Укажите сайт: -e SITE=https://example.com');

const scenarios = {
  audit: { executor: 'per-vu-iterations', vus: 1, iterations: 1, maxDuration: '30m', exec: 'audit' },
  load: {
    executor: 'ramping-vus',
    exec: 'load',
    stages: [
      { duration: '30s', target: VUS },
      { duration: DURATION, target: VUS },
      { duration: '30s', target: 0 },
    ],
  },
};

export const options = {
  scenarios: { [MODE]: scenarios[MODE] },
  batch: VUS,
  batchPerHost: VUS,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: [`p(95)<${SLOW_MS}`],
  },
};

function readSitemap(url, depth = 0) {
  const res = http.get(url, { tags: { name: 'sitemap' } });
  if (res.status !== 200) {
    exec.test.abort(`Не удалось загрузить ${url}: статус ${res.status} ${res.error}`);
  }
  const links = (res.body.match(/<loc>[\s\S]*?<\/loc>/g) || []).map((s) =>
    s.replace(/<\/?loc>|<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').trim()
                                                                   );
  if (!res.body.includes('<sitemapindex') || depth > 2) return links;

  let pages = [];
  for (const link of links) {
    if (pages.length >= LIMIT) break;
    pages = pages.concat(readSitemap(link, depth + 1));
  }
  return pages;
}

export function setup() {
  const pages = [...new Set(readSitemap(SITEMAP))].slice(0, LIMIT);
  if (pages.length === 0) exec.test.abort(`В ${SITEMAP} нет ссылок`);
  console.log(`Страниц для проверки: ${pages.length}`);
  return pages;
}

const params = { tags: { name: 'page' } };

function inspect(res, url) {
  const ok = check(res, {
    'статус 200': (r) => r.status === 200,
    'есть <title>': (r) => /<title[^>]*>\s*[^<\s]/i.test(r.body || ''),
    'ответ быстрее порога': (r) => r.timings.duration < SLOW_MS,
  });
  if (ok) return;

  if (res.status !== 200) console.error(`БИТАЯ ${res.status} ${url} ${res.error}`);
  else if (res.timings.duration >= SLOW_MS) console.warn(`МЕДЛЕННАЯ ${Math.round(res.timings.duration)} мс ${url}`);
  else console.warn(`БЕЗ TITLE ${url}`);
}

export function audit(pages) {
  for (let i = 0; i < pages.length; i += VUS) {
    const chunk = pages.slice(i, i + VUS);
    const responses = http.batch(chunk.map((url) => ['GET', url, null, params]));
    responses.forEach((res, j) => inspect(res, chunk[j]));
    sleep(0.5);
  }
}

export function load(pages) {
  const url = pages[Math.floor(Math.random() * pages.length)];
  inspect(http.get(url, params), url);
  sleep(1 + Math.random() * 3);
}
