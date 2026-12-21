// Tiny procedural audio: stone rumble, broom scrub, hits, and spoken skip calls.
// Skip calls use your own recordings (./voice, made in Settings → Record your calls) when there
// are any, picking a random take; anything not recorded falls back to the computer voice.
export const PHRASES = [
  { id: 'off', text: 'Off!', when: 'Stop sweeping' },
  { id: 'sweep', text: 'Sweep!', when: 'Both sweepers hard' },
  { id: 'green-curl', text: 'Green! Curl!', when: 'Green sweeps toward the curl' },
  { id: 'red-curl', text: 'Red! Curl!', when: 'Red sweeps toward the curl' },
  { id: 'green-straight', text: 'Green! Straight!', when: 'Green sweeps away from the curl' },
  { id: 'red-straight', text: 'Red! Straight!', when: 'Red sweeps away from the curl' },
  { id: 'curl-hard', text: 'Curl — hard!', when: 'One toward the curl, the other for weight' },
  { id: 'straight-hard', text: 'Straight — hard!', when: 'One away from the curl, the other for weight' },
  { id: 'in-the-green', text: 'Yes! In the green!', when: 'Shot made' },
];

export class Audio {
  constructor() { this.ctx = null; this.on = true; this.voice = true; this.clips = {}; this.files = {}; }
  // fetch the list of recorded takes and decode them (needs the audio context)
  async loadClips() {
    try {
      const idx = await (await fetch('/voice/index.json', { cache: 'no-store' })).json();
      this.files = idx;
      if (!this.ctx) return;
      const clips = {};
      for (const [id, names] of Object.entries(idx)) {
        clips[id] = [];
        for (const n of names) {
          try { clips[id].push(await this.ctx.decodeAudioData(await (await fetch('/voice/' + n, { cache: 'no-store' })).arrayBuffer())); } catch { /* skip a bad file */ }
        }
      }
      this.clips = clips;
    } catch { this.files = {}; this.clips = {}; }
  }
  // play one random take of a recorded phrase; false if there is none
  playClip(id) {
    const takes = this.ctx && this.clips[id];
    if (!takes || !takes.length) return false;
    this.stopVoice();
    const src = this.ctx.createBufferSource(); src.buffer = takes[Math.floor(Math.random() * takes.length)];
    src.connect(this.ctx.destination); src.start();
    this.voiceSrc = src; return true;
  }
  playBuffer(buf) {
    if (!this.ctx) return; this.stopVoice();
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.connect(this.ctx.destination); src.start(); this.voiceSrc = src;
  }
  stopVoice() { try { this.voiceSrc?.stop(); } catch { /* already ended */ } this.voiceSrc = null; }
  init() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    // rumble
    const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 180;
    this.rumble = ctx.createGain(); this.rumble.gain.value = 0;
    noise().connect(rf).connect(this.rumble).connect(ctx.destination);
    // scrub
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2400; sf.Q.value = 0.7;
    this.scrub = ctx.createGain(); this.scrub.gain.value = 0;
    noise().connect(sf).connect(this.scrub).connect(ctx.destination);
    this.buf = buf;
    this.loadClips();
  }
  update(speed, sweepers, t) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.rumble.gain.setTargetAtTime(this.on ? Math.min(0.5, speed * 0.22) : 0, now, 0.05);
    let s = 0;
    for (const sw of sweepers) {
      const f = 2.2 + 2.8 * sw.pressure;
      s += sw.pressure * (0.55 + 0.45 * Math.abs(Math.sin(t * f * Math.PI)));
    }
    this.scrub.gain.setTargetAtTime(this.on ? Math.min(0.35, s * 0.12) : 0, now, 0.02);
  }
  // cut everything at once: stone rumble, broom scrub and any call still being spoken
  silence() {
    if (this.ctx) { const now = this.ctx.currentTime; this.rumble.gain.cancelScheduledValues(now); this.rumble.gain.setValueAtTime(0, now);
      this.scrub.gain.cancelScheduledValues(now); this.scrub.gain.setValueAtTime(0, now); }
    if (window.speechSynthesis) speechSynthesis.cancel();
    this.stopVoice();
  }
  hit(strength) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = this.buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2;
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.min(1, strength), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    src.connect(f).connect(g).connect(ctx.destination); src.start(); src.stop(ctx.currentTime + 0.2);
  }
  say(text, id) {
    if (!this.voice) return;
    if (id && this.playClip(id)) { if (window.speechSynthesis) speechSynthesis.cancel(); return; }
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/—/g, ',').toLowerCase());
    u.rate = 1.15; u.pitch = 0.9; u.volume = 1;
    speechSynthesis.speak(u);
  }
}
