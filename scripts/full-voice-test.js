#!/usr/bin/env node
require('dotenv').config();

const BASE_URL = process.env.TEST_BASE_URL || `http://127.0.0.1:${process.env.PORT || 8091}`;
const TEST_TEXT = process.env.TEST_TEXT || '这是一次自动化配音测试。';
const TEST_LOCALE = process.env.TEST_LOCALE || '';
const CONCURRENCY = Number(process.env.TEST_CONCURRENCY || 3);

async function fetchJson(url, init) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function getVoices() {
  const query = new URLSearchParams();
  if (TEST_LOCALE) query.set('locale', TEST_LOCALE);
  const { res, data } = await fetchJson(`${BASE_URL}/api/voices?${query.toString()}`);
  if (!res.ok) throw new Error(`读取 voices 失败: ${res.status} ${JSON.stringify(data)}`);
  return data.voices || [];
}

async function synthOne(voice) {
  const style = Array.isArray(voice.StyleList) && voice.StyleList.length ? voice.StyleList[0] : '';
  const body = {
    text: TEST_TEXT,
    voiceName: voice.ShortName,
    style,
    role: '',
    styleDegree: 1,
    rate: 0,
    pitch: 0,
    volume: 0,
    format: 'mp3_24k'
  };

  const res = await fetch(`${BASE_URL}/api/synthesize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    let err = '';
    try {
      const j = await res.json();
      err = j.error || JSON.stringify(j);
    } catch {
      err = await res.text();
    }
    return { ok: false, voice: voice.ShortName, status: res.status, error: err };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) return { ok: false, voice: voice.ShortName, status: 200, error: '音频为空' };
  return { ok: true, voice: voice.ShortName, bytes: buf.length };
}

async function pool(items, worker, concurrency = 3) {
  const out = [];
  let idx = 0;

  async function run() {
    while (idx < items.length) {
      const current = idx++;
      out[current] = await worker(items[current], current);
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, run));
  return out;
}

(async () => {
  try {
    console.log(`== Full Voice Test ==\nBASE_URL=${BASE_URL} locale=${TEST_LOCALE || 'ALL'} textLen=${TEST_TEXT.length}`);

    const health = await fetchJson(`${BASE_URL}/api/health`);
    if (!health.res.ok) throw new Error(`health check失败: ${health.res.status}`);
    if (!health.data.azureConfigured) {
      throw new Error('Azure 凭据未配置（.env 缺少 AZURE_SPEECH_KEY/AZURE_SPEECH_REGION）');
    }

    const voices = await getVoices();
    console.log(`Voices loaded: ${voices.length}`);
    if (!voices.length) throw new Error('声音列表为空，无法测试');

    const started = Date.now();
    const results = await pool(voices, synthOne, CONCURRENCY);
    const passed = results.filter((r) => r?.ok);
    const failed = results.filter((r) => !r?.ok);

    console.log(`\n=== RESULT ===`);
    console.log(`Total: ${results.length}`);
    console.log(`Passed: ${passed.length}`);
    console.log(`Failed: ${failed.length}`);
    console.log(`Duration: ${((Date.now() - started) / 1000).toFixed(1)}s`);

    if (failed.length) {
      console.log('\n--- Failed voices ---');
      for (const f of failed) {
        console.log(`${f.voice} => [${f.status}] ${f.error}`);
      }
      process.exit(2);
    }

    process.exit(0);
  } catch (error) {
    console.error(`Test aborted: ${error.message || error}`);
    process.exit(1);
  }
})();
