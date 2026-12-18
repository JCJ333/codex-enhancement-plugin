'use strict';
const fs = require('node:fs');
const path = require('node:path');
const url = 'https://raw.githubusercontent.com/JCJ333/codex-enhancement-plugin/main/pricing.json';
const day = 86400000;
const limit = 256 * 1024;

function validRates(rate) {
  return rate && [rate.input, rate.cachedInput, rate.output]
    .every(value => Number.isFinite(value) && value >= 0 && value <= 1000000);
}

function validModel(rate) {
  if (!validRates(rate)) return false;
  if (rate.offPeak && !validRates(rate.offPeak)) return false;
  const long = rate.longContext;
  if (!long) return true;
  return Number.isSafeInteger(long.threshold) && long.threshold > 0 && validRates(long)
    && (!long.offPeak || validRates(long.offPeak));
}

function validTable(table) {
  const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value));
  const id = name => typeof name === 'string' && /^[a-z0-9][a-z0-9_.-]{0,100}$/.test(name);
  const map = value => value && typeof value === 'object' && !Array.isArray(value);
  const ranges = (values, check) => Array.isArray(values) && values.length > 0 &&
    values.every(pair => Array.isArray(pair) && pair.length === 2 && check(...pair));
  return table?.schema === 1 && table.unit === 1000000 && table.currency === 'USD'
    && Number.isSafeInteger(table.revision) && table.revision > 0
    && date(table.asOf) && date(table.fxDate)
    && Number.isFinite(table.usdToCny) && table.usdToCny > 0 && table.usdToCny < 100
    && map(table.models) && Object.keys(table.models).length > 0
    && Object.entries(table.models).every(([name, rate]) => id(name) && validModel(rate))
    && map(table.aliases) && Object.entries(table.aliases).every(([name, target]) =>
      id(name) && id(target) && Object.hasOwn(table.models, target))
    && ranges(table.peakHoursBeijing, (a,b) => Number.isInteger(a) && Number.isInteger(b) && a >= 0 && a < b && b <= 24)
    && ranges(table.holidays, (a,b) => date(a) && date(b) && a <= b);
}

function read(file) {
  try {
    if (fs.statSync(file).size <= limit + 1024) return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {}
  return null;
}

async function download() {
  const response = await fetch(url, {signal: AbortSignal.timeout(5000), redirect:'error'});
  if (!response.ok || Number(response.headers.get('content-length')) > limit) throw new Error('Unavailable');
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('Too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function createPricing(dir) {
  const cachePath = path.join(dir, 'pricing-cache.json');
  const bundled = read(path.join(dir, 'pricing.json'));
  const saved = read(cachePath);
  let table = validTable(bundled) ? bundled : null;
  if (validTable(saved?.table) && saved.table.revision > (table?.revision || 0)) table = saved.table;
  let checked = Number.isFinite(saved?.checked) && saved.checked <= Date.now() ? saved.checked : 0;
  let status = checked && saved?.failed ? 'offline' : 'ready';
  let started = false;
  let timer;
  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(() => refresh(), delay);
    timer.unref();
  }
  async function refresh() {
    if (status === 'checking') return;
    status = 'checking';
    try {
      const next = await download();
      if (!validTable(next) || next.revision < (table?.revision || 0)) throw new Error('Invalid catalog');
      if (next.revision > (table?.revision || 0)) table = next;
      status = 'updated';
    } catch {
      status = 'offline';
    }
    checked = Date.now();
    const failed = status === 'offline';
    schedule(failed ? day : 3 * day);
    const temp = cachePath + '.' + process.pid + '.tmp';
    try {
      await fs.promises.writeFile(temp, JSON.stringify({table, checked, failed}));
      await fs.promises.rename(temp, cachePath);
    } catch {
      await fs.promises.unlink(temp).catch(() => {});
    }
  }
  return {
    start() {
      if (started) return;
      started = true;
      const interval = status === 'offline' ? day : 3 * day;
      schedule(Math.max(15000, checked + interval - Date.now()));
    },
    refresh,
    snapshot: () => ({table, checked, status})
  };
}
module.exports = {createPricing};
