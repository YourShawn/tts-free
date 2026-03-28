const textEl = document.getElementById('text');
const textCountEl = document.getElementById('textCount');
const presetEl = document.getElementById('preset');
const localeEl = document.getElementById('locale');
const voiceSearchEl = document.getElementById('voiceSearch');
const voiceEl = document.getElementById('voice');
const voiceMetaEl = document.getElementById('voiceMeta');
const styleEl = document.getElementById('style');
const roleEl = document.getElementById('role');
const styleDegreeEl = document.getElementById('styleDegree');
const rateEl = document.getElementById('rate');
const pitchEl = document.getElementById('pitch');
const volumeEl = document.getElementById('volume');
const styleDegreeValueEl = document.getElementById('styleDegreeValue');
const rateValueEl = document.getElementById('rateValue');
const pitchValueEl = document.getElementById('pitchValue');
const volumeValueEl = document.getElementById('volumeValue');
const formatEl = document.getElementById('format');
const generateBtn = document.getElementById('generateBtn');
const downloadBtn = document.getElementById('downloadBtn');
const player = document.getElementById('player');
const statusEl = document.getElementById('status');

let voices = [];
let latestBlob = null;

const PRESETS = {
  cold_deep: { rate: -22, pitch: -16, volume: 8, styleDegree: 1.3, role: 'YoungAdultMale' },
  epic_reverb: { rate: -30, pitch: -20, volume: 12, styleDegree: 1.5, role: 'SeniorMale' },
  warm_human: { rate: -6, pitch: 6, volume: 10, styleDegree: 1.0, role: 'OlderAdultMale' },
  firm_hope: { rate: 12, pitch: 8, volume: 12, styleDegree: 1.1, role: 'YoungAdultMale' }
};

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.style.color = isError ? '#fca5a5' : '#9ca3af';
}

function updateCounter() {
  textCountEl.textContent = `${textEl.value.length} / 6000`;
}

function bindRange(el, out) {
  const update = () => (out.textContent = el.value);
  el.addEventListener('input', update);
  update();
}

function normalizeStyleList(list = []) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function fillVoiceOptions(data) {
  voiceEl.innerHTML = '';
  if (!data.length) {
    const op = document.createElement('option');
    op.value = '';
    op.textContent = '无匹配声音';
    voiceEl.appendChild(op);
    voiceMetaEl.textContent = '';
    return;
  }

  data.forEach((v) => {
    const op = document.createElement('option');
    op.value = v.ShortName;
    op.textContent = `${v.LocalName || v.DisplayName} (${v.ShortName}) · ${v.Locale} · ${v.Gender}`;
    voiceEl.appendChild(op);
  });

  renderVoiceMeta();
}

function renderVoiceMeta() {
  const selected = voices.find((v) => v.ShortName === voiceEl.value);
  if (!selected) {
    styleEl.innerHTML = '<option value="">无</option>';
    voiceMetaEl.textContent = '';
    return;
  }

  const styleList = normalizeStyleList(selected.StyleList);
  styleEl.innerHTML = '<option value="">无</option>';
  styleList.forEach((style) => {
    const op = document.createElement('option');
    op.value = style;
    op.textContent = style;
    styleEl.appendChild(op);
  });

  const tags = [selected.LocaleName, selected.Gender, styleList.length ? `Style ${styleList.length}种` : '无风格'];
  voiceMetaEl.textContent = tags.join(' · ');

  styleEl.disabled = true;
  roleEl.disabled = true;
}

async function loadVoices() {
  setStatus('正在读取声音列表...');
  const locale = localeEl.value;
  const q = voiceSearchEl.value.trim();
  const query = new URLSearchParams();
  query.set('engine', 'edge');
  if (locale) query.set('locale', locale);
  if (q) query.set('q', q);

  const res = await fetch(`/api/voices?${query.toString()}`);
  const data = await res.json();

  if (!res.ok) throw new Error(data.error || '读取声音失败');

  voices = data.voices || [];
  fillVoiceOptions(voices);
  setStatus(`声音加载完成，共 ${voices.length} 个（edge）。`);
}

function applyPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  rateEl.value = p.rate;
  pitchEl.value = p.pitch;
  volumeEl.value = p.volume;
  styleDegreeEl.value = p.styleDegree;
  roleEl.value = p.role;

  rateValueEl.textContent = String(p.rate);
  pitchValueEl.textContent = String(p.pitch);
  volumeValueEl.textContent = String(p.volume);
  styleDegreeValueEl.textContent = String(p.styleDegree);

  setStatus(`已套用预设：${presetEl.options[presetEl.selectedIndex].text}`);
}

async function synthesize() {
  if (!textEl.value.trim()) {
    setStatus('请先输入文本。', true);
    return;
  }
  if (!voiceEl.value) {
    setStatus('请先选择声音。', true);
    return;
  }

  generateBtn.disabled = true;
  downloadBtn.disabled = true;
  setStatus('生成中，请稍候...');

  const payload = {
    engine: 'edge',
    text: textEl.value,
    voiceName: voiceEl.value,
    style: styleEl.value,
    role: roleEl.value,
    styleDegree: Number(styleDegreeEl.value),
    rate: Number(rateEl.value),
    pitch: Number(pitchEl.value),
    volume: Number(volumeEl.value),
    format: formatEl.value,
  };

  try {
    const res = await fetch('/api/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || '生成失败');
    }

    latestBlob = await res.blob();
    const audioUrl = URL.createObjectURL(latestBlob);
    player.src = audioUrl;
    player.play().catch(() => {});

    downloadBtn.disabled = false;
    setStatus(`生成成功，大小 ${(latestBlob.size / 1024).toFixed(1)} KB。`);
  } catch (error) {
    setStatus(error.message || '生成失败', true);
  } finally {
    generateBtn.disabled = false;
  }
}

function downloadLatest() {
  if (!latestBlob) return;
  const extMap = {
    mp3_24k: 'mp3',
    mp3_48k: 'mp3',
    wav_24k: 'wav',
    ogg_48k: 'ogg',
  };
  const ext = extMap[formatEl.value] || 'mp3';
  const url = URL.createObjectURL(latestBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tts-${Date.now()}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

textEl.addEventListener('input', updateCounter);
voiceEl.addEventListener('change', renderVoiceMeta);
presetEl.addEventListener('change', () => applyPreset(presetEl.value));
localeEl.addEventListener('change', () => loadVoices().catch((e) => setStatus(e.message, true)));
voiceSearchEl.addEventListener('change', () => loadVoices().catch((e) => setStatus(e.message, true)));
generateBtn.addEventListener('click', synthesize);
downloadBtn.addEventListener('click', downloadLatest);

bindRange(styleDegreeEl, styleDegreeValueEl);
bindRange(rateEl, rateValueEl);
bindRange(pitchEl, pitchValueEl);
bindRange(volumeEl, volumeValueEl);
updateCounter();

loadVoices().catch((e) => setStatus(e.message, true));
