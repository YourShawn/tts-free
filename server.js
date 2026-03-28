require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const fs = require('fs/promises');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const app = express();
const PORT = Number(process.env.PORT || 8091);
const DEFAULT_VOICE = process.env.DEFAULT_VOICE || 'zh-CN-YunxiNeural';
const EDGE_PYTHON = process.env.EDGE_PYTHON || 'python3';

let edgeVoicesCache = { data: null, ts: 0 };

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(morgan('tiny'));
app.use(express.static(path.join(__dirname, 'public')));

function clamp(value, min, max, fallback) {
  const num = Number(value);
  if (Number.isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

async function fetchEdgeVoices() {
  const now = Date.now();
  if (edgeVoicesCache.data && now - edgeVoicesCache.ts < 10 * 60 * 1000) {
    return edgeVoicesCache.data;
  }

  const script = [
    'import asyncio, json, edge_tts',
    'async def main():',
    '    voices = await edge_tts.list_voices()',
    '    print(json.dumps(voices, ensure_ascii=False))',
    'asyncio.run(main())'
  ].join('\n');

  const { stdout } = await execFileAsync(EDGE_PYTHON, ['-c', script], { timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  const voices = JSON.parse(stdout || '[]');
  edgeVoicesCache = { data: voices, ts: now };
  return voices;
}

function filterVoices(list, locale, q) {
  return list
    .filter((v) => {
      const localeMatch = locale ? v.Locale === locale : true;
      const queryMatch = q
        ? [v.ShortName, v.LocalName, v.DisplayName, v.Gender, v.LocaleName]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(q))
        : true;
      return localeMatch && queryMatch;
    })
    .sort((a, b) => (a.Locale || '').localeCompare(b.Locale || ''));
}

app.get('/api/health', (_, res) => {
  res.json({ ok: true, engine: 'edge', defaultVoice: DEFAULT_VOICE });
});

app.get('/api/voices', async (req, res) => {
  try {
    const locale = String(req.query.locale || '').trim();
    const q = String(req.query.q || '').toLowerCase();
    const allVoices = await fetchEdgeVoices();
    return res.json({ voices: filterVoices(allVoices, locale, q), engine: 'edge' });
  } catch (error) {
    res.status(500).json({ error: error.message || '读取声音列表失败' });
  }
});

async function synthesizeWithEdge({ text, voiceName, rate, pitch, volume, format }) {
  const ext = format.startsWith('wav') ? 'wav' : 'mp3';
  const tmpFile = path.join(os.tmpdir(), `edge-tts-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`);

  try {
    const args = [
      '-m', 'edge_tts',
      '--voice', voiceName,
      `--rate=${Number(rate) >= 0 ? '+' : ''}${rate}%`,
      `--pitch=${Number(pitch) >= 0 ? '+' : ''}${pitch}Hz`,
      `--volume=${Number(volume) >= 0 ? '+' : ''}${volume}%`,
      '--text', text,
      '--write-media', tmpFile
    ];

    await execFileAsync('python3', args, { timeout: 120000 });
    const data = await fs.readFile(tmpFile);
    return { data, extension: ext };
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

app.post('/api/synthesize', async (req, res) => {
  try {
    const {
      text,
      voiceName = DEFAULT_VOICE,
      rate = 0,
      pitch = 0,
      volume = 0,
      format = 'mp3_24k'
    } = req.body || {};

    if (!text || String(text).trim().length < 1) {
      return res.status(400).json({ error: '请输入要配音的文本。' });
    }
    if (String(text).length > 6000) {
      return res.status(400).json({ error: '单次文本最多 6000 字符，请拆分后再生成。' });
    }

    const payload = {
      text: String(text),
      voiceName: String(voiceName),
      rate: clamp(rate, -100, 200, 0),
      pitch: clamp(pitch, -100, 100, 0),
      volume: clamp(volume, -100, 100, 0),
      format: String(format || 'mp3_24k')
    };

    const { data, extension } = await synthesizeWithEdge(payload);
    const filename = `tts-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${extension}`;
    res.setHeader('Content-Type', extension === 'wav' ? 'audio/wav' : 'audio/mpeg');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(data);
  } catch (error) {
    return res.status(500).json({ error: error.message || '生成失败，请稍后重试。' });
  }
});

app.get(/.*/, (_, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Edge TTS Studio is running on port ${PORT}`);
});
