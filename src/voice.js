// "Record your calls": shout each skip call into the mic. Each take is trimmed of silence,
// levelled, saved as a WAV in the project's ./voice folder (via the dev server), and used in
// the game instead of the computer voice. Up to 3 takes per phrase; the game picks one at random.
import { PHRASES } from './audio.js';

const MAX_TAKES = 3;
const $ = id => document.getElementById(id);

export class VoiceRecorder {
  constructor(audio) {
    this.audio = audio;
    this.stream = null;
    this.rec = null;      // the recording in progress: { id, stop() }
  }

  async open() {
    this.audio.init();
    $('voice').classList.remove('hidden');
    this.msg('');
    await this.audio.loadClips();
    this.render();
  }
  close() { this.rec?.stop(true); $('voice').classList.add('hidden'); }
  msg(t, bad = false) { const m = $('voice-msg'); m.textContent = t; m.classList.toggle('bad', bad); }

  render() {
    const files = this.audio.files || {};
    $('voice-list').innerHTML = '';
    for (const p of PHRASES) {
      const takes = files[p.id] || [];
      const row = document.createElement('div'); row.className = 'vrow';
      const recording = this.rec?.id === p.id;
      row.innerHTML = `<div class="vtxt"><b>${p.text}</b><span>${p.when}</span></div>
        <div class="vtakes">${takes.length ? '' : '<i>not recorded — silent</i>'}</div>
        <button class="vrec${recording ? ' on' : ''}" ${takes.length >= MAX_TAKES && !recording ? 'disabled title="Delete a take to record another"' : ''}>${recording ? '■ Stop' : '● Record'}</button>`;
      const tk = row.querySelector('.vtakes');
      takes.forEach((f, i) => {
        const t = document.createElement('span'); t.className = 'vtake';
        t.innerHTML = `<button class="vplay" title="Play take ${i + 1}">▶ ${i + 1}</button><button class="vdel" title="Delete take ${i + 1}">✕</button>`;
        t.querySelector('.vplay').onclick = () => { const b = this.audio.clips[p.id]?.[i]; if (b) this.audio.playBuffer(b); };
        t.querySelector('.vdel').onclick = () => this.remove(f);
        tk.appendChild(t);
      });
      if (recording) { const m = document.createElement('div'); m.className = 'vmeter'; m.innerHTML = '<div id="voice-level"></div>'; tk.appendChild(m); }
      row.querySelector('.vrec').onclick = () => recording ? this.rec.stop() : this.record(p.id, takes);
      $('voice-list').appendChild(row);
    }
  }

  async remove(file) {
    await fetch('/voice/' + file, { method: 'DELETE' });
    await this.audio.loadClips(); this.render();
  }

  async record(id, takes) {
    if (this.rec) return;
    try {
      this.stream ||= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false } });
    } catch {
      return this.msg('The browser was not allowed to use the microphone. Allow it in the address bar, then try again.', true);
    }
    const ctx = this.audio.ctx;
    if (ctx.state === 'suspended') await ctx.resume();
    const mr = new MediaRecorder(this.stream), chunks = [];
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    // level meter + auto-stop: once you've shouted, ~0.6 s of quiet ends the take (4 s max)
    const an = ctx.createAnalyser(); an.fftSize = 1024; const src = ctx.createMediaStreamSource(this.stream); src.connect(an);
    const buf = new Float32Array(an.fftSize);
    let heard = false, quietFor = 0, last = performance.now(), cancelled = false;
    const t0 = last;
    const tick = () => {
      if (mr.state !== 'recording') return;
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v; const rms = Math.sqrt(sum / buf.length);
      const lvl = $('voice-level'); if (lvl) lvl.style.width = Math.min(100, rms * 400) + '%';
      const now = performance.now(), dt = now - last; last = now;
      if (rms > 0.04) { heard = true; quietFor = 0; } else if (heard && rms < 0.02) quietFor += dt;
      if ((heard && quietFor > 600) || now - t0 > 4000) mr.stop(); else requestAnimationFrame(tick);
    };
    const done = new Promise(r => { mr.onstop = r; });
    this.rec = { id, stop: (cancel = false) => { cancelled = cancel; if (mr.state === 'recording') mr.stop(); } };
    this.msg('Recording… shout it!');
    mr.start(); this.audio.stopVoice(); this.render(); requestAnimationFrame(tick);
    await done;
    src.disconnect(); this.rec = null;
    if (cancelled) return;
    if (!heard) { this.render(); return this.msg("Didn't hear anything — check the mic and try again.", true); }
    try {
      const raw = await ctx.decodeAudioData(await new Blob(chunks, { type: mr.mimeType }).arrayBuffer());
      const wav = toWav(trim(raw));
      const used = new Set(takes.map(f => +f.match(/-(\d)\.wav$/)[1]));
      const n = [1, 2, 3].find(k => !used.has(k));
      const r = await fetch(`/voice/${id}-${n}.wav`, { method: 'POST', body: wav });
      if (!r.ok) throw new Error(await r.text());
      await this.audio.loadClips();
      this.render();
      this.audio.playClip(id);
      this.msg('Saved. Record another take, or move on to the next call.');
    } catch (e) {
      this.render();
      this.msg('Could not save the recording. Is the game running from Play.command? (' + e.message + ')', true);
    }
  }
}

// cut the silence before and after the shout, and level it to a strong peak
function trim(b) {
  const d = b.getChannelData(0), sr = b.sampleRate;
  let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v));
  const th = peak * 0.08;
  let a = 0; while (a < d.length && Math.abs(d[a]) < th) a++;
  let z = d.length - 1; while (z > a && Math.abs(d[z]) < th) z--;
  a = Math.max(0, a - Math.round(sr * 0.05)); z = Math.min(d.length, z + Math.round(sr * 0.15));
  const out = d.slice(a, z), g = peak > 0 ? 0.9 / peak : 1;
  const fade = Math.min(out.length >> 1, Math.round(sr * 0.01));
  for (let i = 0; i < out.length; i++) {
    let k = g; if (i < fade) k *= i / fade; else if (i > out.length - fade) k *= (out.length - i) / fade;
    out[i] *= k;
  }
  return { data: out, sr };
}

// 16-bit mono PCM WAV
function toWav({ data, sr }) {
  const v = new DataView(new ArrayBuffer(44 + data.length * 2));
  const s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); v.setUint32(4, 36 + data.length * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return new Blob([v], { type: 'audio/wav' });
}
