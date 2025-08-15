
let ctx, mic, analyser, data;
let running = false;
let ema = 0, emaA = 0.2;
let overFrames = 0;
let hopHz = 15; // ~ updates/sec estimate
let sensitivity = 0.6;
let holdSec = 6;

const qs = s => document.querySelector(s);
const scoreEl = qs('#score');
const barEl = qs('#bar');
const dbEl = qs('#db');
const statusEl = qs('#status');
const alarmEl = qs('#alarm');

qs('#sens').addEventListener('input', e => {
  sensitivity = parseFloat(e.target.value);
  qs('#sensV').textContent = sensitivity.toFixed(2);
});
qs('#hold').addEventListener('input', e => {
  holdSec = parseFloat(e.target.value);
  qs('#holdV').textContent = holdSec.toFixed(1);
});

qs('#test').onclick = () => {
  alarmEl.currentTime = 0;
  alarmEl.play().catch(() => {});
  if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
  statusEl.textContent = 'ALARM (test)';
  setTimeout(()=>{ alarmEl.pause(); statusEl.textContent='Idle';}, 2000);
};

qs('#start').onclick = async () => {
  if (running) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    await ctx.resume();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    mic = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.0;
    mic.connect(analyser);
    data = new Float32Array(analyser.frequencyBinCount);
    running = true;
    statusEl.textContent = 'Listening';

    loop();
  } catch (e) {
    alert('Mic error: ' + e);
  }
};

qs('#stop').onclick = () => {
  running = false;
  if (ctx) ctx.close();
  statusEl.textContent = 'Idle';
  alarmEl.pause();
};

function dbFromRMS(rms) {
  return 10 * Math.log10(rms + 1e-12);
}

function loop() {
  if (!running) return;
  analyser.getFloatFrequencyData(data); // frequency in dB
  // Convert to linear magnitudes
  const mag = new Float32Array(data.length);
  for (let i=0;i<data.length;i++) mag[i] = Math.pow(10, data[i]/10);

  // Bin Hz
  const binHz = ctx.sampleRate / (analyser.fftSize);

  // Low band 60–300 Hz
  const lowStart = Math.max(1, Math.floor(60 / binHz));
  const lowEnd   = Math.min(mag.length-1, Math.floor(300 / binHz));

  let total = 0, low = 0;
  for (let i=1;i<mag.length;i++) total += mag[i];
  for (let i=lowStart;i<=lowEnd;i++) low += mag[i];

  const ratio = total > 0 ? low/total : 0;

  // Approx RMS from frequency bins (rough)
  const rms = Math.max(1e-9, total / mag.length);
  const db = dbFromRMS(rms);

  const loudGate = Math.min(Math.max((db + 60) / 30, 0), 1);
  const raw = ratio * loudGate;

  ema = ema + emaA * (raw - ema);
  const score = ema;

  const threshold = Math.max(0.2, Math.min(0.9, sensitivity));
  const over = score > (1.0 - threshold);

  if (over) overFrames++; else overFrames = Math.max(0, overFrames - 1);
  const needed = Math.round(hopHz * holdSec);
  if (overFrames >= needed) {
    overFrames = 0;
    // Trigger alarm
    alarmEl.currentTime = 0;
    alarmEl.play().catch(()=>{});
    if (navigator.vibrate) navigator.vibrate([300,200,300,400,600]);
    statusEl.textContent = 'ALARM';
  }

  scoreEl.textContent = score.toFixed(2);
  barEl.style.width = (Math.min(score,1)*100).toFixed(0)+'%';
  dbEl.textContent = db.toFixed(1);

  requestAnimationFrame(loop);
}

// Register SW for PWA installability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js');
  });
}
