// The Coven's Oracle: guests tap their phone to an NFC tag hidden in a bowl of moss, land here,
// touch the sigil, and a random tarot card is summoned. Tap the card to turn it over.
// Add ?card=N (the card's number, 1-based) to force a card while testing.

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const cardEl = $('#card');
const frontImg = cardEl.querySelector('.front');
const back = cardEl.querySelector('.back');
const backArt = back.querySelector('.back-art');
const fortuneBox = back.querySelector('.fortune');
const fortuneText = fortuneBox.querySelector('p');
const nameText = back.querySelector('.name');
const hint = $('#hint');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {}
  return null;
}

function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => c1.map((v, i) => Math.round(lerp(v, c2[i], t)));

/* ------------------------------------------------------------- background */

// The background is a square painting shown with object-fit: cover at BG.pos (keep in sync with style.css).
// The moonbeams are centered on the painted moon, so its position on screen is computed here.
const BG = { moonX: 0.556, moonY: 0.181, posX: 0.5, posY: 0.35 };

function placeMoon() {
  const w = innerWidth;
  const h = innerHeight;
  const s = Math.max(w, h);
  const root = document.documentElement.style;
  root.setProperty('--moon-x', `${(w - s) * BG.posX + BG.moonX * s}px`);
  root.setProperty('--moon-y', `${(h - s) * BG.posY + BG.moonY * s}px`);
}

/* ------------------------------------------------------------- particles */

const COLORS = [[140, 255, 214], [196, 166, 255], [255, 216, 140], [130, 210, 255]];

class Sky {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.sprites = COLORS.map((col) => this.sprite(col));
    this.white = this.sprite([255, 245, 220]);
    this.wisps = [];
    this.glitter = [];
    this.sparks = [];
    this.gather = null;
    this.focus = null;
    this.resize();
    for (let i = 0; i < this.wispCount(); i++) this.wisps.push(this.newWisp(true));
    this.last = performance.now();
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  wispCount() {
    return Math.round(Math.min(46, Math.max(22, (this.w * this.h) / 18000)));
  }

  sprite([r, g, b]) {
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    const x = s.getContext('2d');
    const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.15, `rgba(${r},${g},${b},0.8)`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},0.18)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = grad;
    x.fillRect(0, 0, 64, 64);
    return s;
  }

  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth;
    this.h = innerHeight;
    this.c.width = Math.round(this.w * this.dpr);
    this.c.height = Math.round(this.h * this.dpr);
  }

  newWisp(init) {
    const dur = 7 + Math.random() * 10;
    return {
      x: Math.random() * this.w,
      y: this.h * (0.08 + Math.random() * 0.88),
      ang: Math.random() * Math.PI * 2,
      speed: 8 + Math.random() * 20,
      size: 2 + Math.random() * 3.5,
      sprite: Math.floor(Math.random() * this.sprites.length),
      life: init ? Math.random() * dur : 0,
      dur,
      phase: Math.random() * 100,
      trail: [],
      absorbed: false,
    };
  }

  // Spiral every wisp (plus extra motes from the edges) into a point.
  summon(cx, cy, ms) {
    this.gather = { cx, cy, start: performance.now(), ms };
    const R = Math.hypot(this.w, this.h) * 0.6;
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2;
      const w = this.newWisp(false);
      w.x = cx + Math.cos(a) * R * (0.6 + Math.random() * 0.5);
      w.y = cy + Math.sin(a) * R * (0.6 + Math.random() * 0.5);
      w.life = 1.5;
      w.dur = 30;
      w.extra = true;
      this.wisps.push(w);
    }
  }

  burst(cx, cy) {
    this.gather = null;
    for (const w of this.wisps) if (w.extra || w.absorbed) w.dead = true;
    this.wisps = this.wisps.filter((w) => !w.dead);
    while (this.wisps.length < this.wispCount()) this.wisps.push(this.newWisp(false));
    for (let i = 0; i < 180; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 120 + Math.random() * Math.random() * 900;
      this.sparks.push({
        x: cx, y: cy, px: cx, py: cy,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0, dur: 1 + Math.random() * 1.8,
        size: 1.5 + Math.random() * 3,
        sprite: Math.random() < 0.55 ? -1 : Math.floor(Math.random() * this.sprites.length),
      });
    }
  }

  tick(now) {
    requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden) return;
    const t = now / 1000;
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = 'lighter';

    const gather = this.gather;
    const pull = gather ? Math.min(1, (now - gather.start) / gather.ms) : 0;

    for (let i = 0; i < this.wisps.length; i++) {
      const p = this.wisps[i];
      p.life += dt;
      if (gather && !p.absorbed) {
        const dx = gather.cx - p.x;
        const dy = gather.cy - p.y;
        const d = Math.hypot(dx, dy);
        const k = 0.4 + pull * pull * 5;
        p.x += (dx * 0.9 - dy * 1.4) * k * dt;
        p.y += (dy * 0.9 + dx * 1.4) * k * dt;
        if (d < 14) p.absorbed = true;
      } else if (!p.absorbed) {
        p.ang += Math.sin(t * 0.6 + p.phase) * 0.9 * dt + (Math.random() - 0.5) * 0.8 * dt;
        p.x += Math.cos(p.ang) * p.speed * dt;
        p.y += Math.sin(p.ang) * p.speed * dt - 5 * dt;
      }
      if (!gather && (p.life > p.dur || p.x < -60 || p.x > this.w + 60 || p.y < -60 || p.y > this.h + 60)) {
        this.wisps[i] = this.newWisp(false);
        continue;
      }
      p.trail.push(p.x, p.y);
      if (p.trail.length > 28) p.trail.splice(0, 2);
      if (p.absorbed) continue;

      const fade = Math.min(1, p.life / 1.5, (p.dur - p.life) / 2);
      const alpha = Math.max(0, fade) * (0.7 + 0.3 * Math.sin(t * 5 + p.phase));
      const spr = this.sprites[p.sprite];
      const n = p.trail.length / 2;
      for (let j = 0; j < n - 1; j++) {
        const s = p.size * (2 + (j / n) * 4);
        g.globalAlpha = alpha * (j / n) * 0.25;
        g.drawImage(spr, p.trail[j * 2] - s, p.trail[j * 2 + 1] - s, s * 2, s * 2);
      }
      const s = p.size * 9;
      g.globalAlpha = alpha;
      g.drawImage(spr, p.x - s, p.y - s, s * 2, s * 2);
    }

    // Glitter: brief four-pointed twinkles, clustered around the card once it is out.
    const rate = this.focus ? 26 : 10;
    if (Math.random() < rate * dt) {
      let x = Math.random() * this.w;
      let y = Math.random() * this.h;
      if (this.focus && Math.random() < 0.7) {
        const f = this.focus;
        x = f.x + (Math.random() - 0.5) * f.w * 1.5;
        y = f.y + (Math.random() - 0.5) * f.h * 1.3;
      }
      this.glitter.push({ x, y, life: 0, dur: 0.7 + Math.random() * 1.6, size: 4 + Math.random() * 9, sprite: Math.floor(Math.random() * 4), rot: Math.random() * 0.6 });
    }
    this.glitter = this.glitter.filter((p) => (p.life += dt) < p.dur);
    for (const p of this.glitter) {
      const a = Math.pow(Math.sin((Math.PI * p.life) / p.dur), 2);
      const s = p.size * (0.6 + a * 0.6);
      g.globalAlpha = a * 0.6;
      g.drawImage(this.sprites[p.sprite], p.x - s * 1.6, p.y - s * 1.6, s * 3.2, s * 3.2);
      g.globalAlpha = a;
      g.strokeStyle = '#fff6dc';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(p.x - s, p.y);
      g.lineTo(p.x + s, p.y);
      g.moveTo(p.x, p.y - s * 1.3);
      g.lineTo(p.x, p.y + s * 1.3);
      g.stroke();
    }

    this.sparks = this.sparks.filter((p) => (p.life += dt) < p.dur);
    const drag = Math.exp(-2.4 * dt);
    for (const p of this.sparks) {
      p.px = p.x;
      p.py = p.y;
      p.vx *= drag;
      p.vy = p.vy * drag + 40 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = 1 - p.life / p.dur;
      g.globalAlpha = a;
      g.strokeStyle = 'rgba(255,240,200,0.9)';
      g.lineWidth = p.size * 0.6;
      g.beginPath();
      g.moveTo(p.px, p.py);
      g.lineTo(p.x, p.y);
      g.stroke();
      const s = p.size * 5;
      g.drawImage(p.sprite < 0 ? this.white : this.sprites[p.sprite], p.x - s, p.y - s, s * 2, s * 2);
    }

    // The gathering point glows brighter as the spell builds.
    if (gather) {
      const s = 30 + pull * pull * 160;
      g.globalAlpha = 0.3 + pull * 0.7;
      g.drawImage(this.white, gather.cx - s, gather.cy - s, s * 2, s * 2);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
}

/* ------------------------------------------------------------------ sound */

// Everything is synthesized with Web Audio: an ambient drone with wind, distant chimes,
// a rising whoosh for the summoning, a boom and shimmer for the reveal, and a swish for the flip.
const PENTA = [293.66, 349.23, 392.0, 440.0, 523.25]; // D minor pentatonic, D4 up

const Sound = {
  ctx: null,
  muted: store('oracle:muted') === '1',

  unlock() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume();
      return;
    }
    // Lets iPhones play sound even with the ring/silent switch set to silent.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(3.6, 2.6);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.8;
    this.verb.connect(this.wet).connect(this.master);
    this.noiseBuf = this.makeNoise();
    this.ambience();
    this.chimes();
  },

  setMuted(m) {
    this.muted = m;
    store('oracle:muted', m ? '1' : '0');
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.15);
  },

  impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  },

  makeNoise() {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  },

  out(node, dry = 1, wet = 0.5) {
    if (dry) {
      const g = this.ctx.createGain();
      g.gain.value = dry;
      node.connect(g).connect(this.dry);
    }
    if (wet) {
      const g = this.ctx.createGain();
      g.gain.value = wet;
      node.connect(g).connect(this.verb);
    }
  },

  noise(loop = false) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = loop;
    return src;
  },

  bell(freq, when, gain = 0.12, dur = 3, dry = 1, wet = 0.6) {
    const ctx = this.ctx;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(gain, when + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    this.out(env, dry, wet);
    for (const [mult, amp, life] of [[1, 1, 1], [2.756, 0.35, 0.5], [5.404, 0.12, 0.25]]) {
      const o = ctx.createOscillator();
      o.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * life);
      o.connect(g).connect(env);
      o.start(when);
      o.stop(when + dur);
    }
  },

  ambience() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pad = ctx.createGain();
    pad.gain.setValueAtTime(0, now);
    pad.gain.linearRampToValueAtTime(0.07, now + 5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.Q.value = 2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 260;
    lfo.connect(lfoAmt).connect(lp.frequency);
    lfo.start();
    lp.connect(pad);
    this.out(pad, 1, 0.6);
    for (const f of [73.42, 110, 146.83, 174.61, 220]) {
      for (const detune of [-7, 6]) {
        const o = ctx.createOscillator();
        o.type = f < 100 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = f < 100 ? 0.5 : 0.22;
        o.connect(g).connect(lp);
        o.start();
      }
    }

    const wind = this.noise(true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 0.8;
    const wl = ctx.createOscillator();
    wl.frequency.value = 0.09;
    const wlAmt = ctx.createGain();
    wlAmt.gain.value = 260;
    wl.connect(wlAmt).connect(bp.frequency);
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0, now);
    wg.gain.linearRampToValueAtTime(0.045, now + 6);
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.13;
    const gustAmt = ctx.createGain();
    gustAmt.gain.value = 0.025;
    gust.connect(gustAmt).connect(wg.gain);
    wind.connect(bp).connect(wg);
    this.out(wg, 1, 0.3);
    wind.start();
    wl.start();
    gust.start();
  },

  chimes() {
    const play = () => {
      if (this.ctx.state === 'running') {
        const when = this.ctx.currentTime + 0.05;
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const f = PENTA[Math.floor(Math.random() * PENTA.length)] * (Math.random() < 0.5 ? 2 : 4);
          this.bell(f, when + i * (0.15 + Math.random() * 0.3), 0.025 + Math.random() * 0.03, 4, 0.25, 1);
        }
      }
      setTimeout(play, 3500 + Math.random() * 6000);
    };
    setTimeout(play, 2500);
  },

  summon(dur) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = this.noise(true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(160, now);
    bp.frequency.exponentialRampToValueAtTime(4800, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.5, now + dur * 0.9);
    g.gain.linearRampToValueAtTime(0, now + dur + 0.08);
    src.connect(bp).connect(g);
    this.out(g, 1, 0.4);
    src.start(now);
    src.stop(now + dur + 0.2);
    // An accelerating, rising arpeggio.
    let t = 0;
    for (let i = 0; i < 16; i++) {
      const f = PENTA[i % 5] * Math.pow(2, Math.floor(i / 5));
      this.bell(f, now + t, 0.05 + i * 0.004, 1.6, 0.7, 0.6);
      t += 0.2 * Math.pow(0.86, i);
      if (t > dur) break;
    }
  },

  reveal() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, now);
    o.frequency.exponentialRampToValueAtTime(34, now + 1.4);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.7, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
    o.connect(og);
    this.out(og, 1, 0.4);
    o.start(now);
    o.stop(now + 1.9);

    const n = this.noise();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(200, now + 0.8);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.35, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    n.connect(lp).connect(ng);
    this.out(ng, 1, 0.8);
    n.start(now);
    n.stop(now + 1);

    for (let i = 0; i < 18; i++) {
      const f = PENTA[Math.floor(Math.random() * 5)] * (Math.random() < 0.5 ? 4 : 8);
      this.bell(f, now + 0.05 + Math.random() * 1.3, 0.03 + Math.random() * 0.04, 2.2, 0.6, 0.8);
    }
    // A warm chord that swells and lingers.
    const chord = ctx.createGain();
    chord.gain.setValueAtTime(0, now);
    chord.gain.linearRampToValueAtTime(0.06, now + 0.6);
    chord.gain.exponentialRampToValueAtTime(0.0001, now + 6);
    this.out(chord, 1, 0.9);
    for (const f of [146.83, 220, 293.66, 349.23, 440, 659.25]) {
      const v = ctx.createOscillator();
      v.type = 'triangle';
      v.frequency.value = f;
      v.connect(chord);
      v.start(now);
      v.stop(now + 6.2);
    }
  },

  flip() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(600, now + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    n.connect(bp).connect(g);
    this.out(g, 1, 0.3);
    n.start(now);
    n.stop(now + 0.45);
    this.bell(PENTA[3] * 2, now + 0.25, 0.05, 2.5, 0.6, 0.8);
    this.bell(PENTA[0] * 4, now + 0.38, 0.035, 2.5, 0.6, 0.8);
  },
};

/* ------------------------------------------------------------------- flow */

let cards = [];
let current = null;
let images = null;

// Deals from one deck shared by every guest (see src/worker.js), so no one draws the card the last few people got.
// ?card=N forces card N (1-based) for testing. If the deck can't be reached, falls back to a random card.
async function drawCard() {
  const forced = new URLSearchParams(location.search).get('card');
  if (forced !== null && cards[+forced - 1]) return +forced - 1;
  try {
    const r = await fetch('api/draw', { method: 'POST', signal: AbortSignal.timeout(5000) });
    const { index } = await r.json();
    if (cards[index]) return index;
  } catch {}
  const last = Number(store('oracle:last'));
  let i;
  do i = Math.floor(Math.random() * cards.length);
  while (cards.length > 1 && i === last);
  store('oracle:last', String(i));
  return i;
}

function prepare(index) {
  current = cards[index];
  $('#card-wrap').style.setProperty('--ratio', current.ratio);
  frontImg.src = current.front;
  frontImg.alt = current.name;
  back.querySelector('.numeral').textContent = current.numeral;
  nameText.textContent = current.name;
  fortuneText.textContent = current.fortune;
  cardEl.setAttribute('aria-label', `${current.name}. Tap to read your fortune.`);
  const fonts = Promise.all(["16px 'IM Fell English'", "700 16px 'Cinzel Decorative'"].map((f) => document.fonts.load(f))).catch(() => {});
  images = Promise.all([...[frontImg, backArt].map((img) => img.decode().catch(() => {})), fonts.then(fitText)]);
}

// Largest font size (px) at which el still fits: the fortune within its box, the name on one line.
function fit(el, fits, min, max) {
  let lo = min;
  let hi = max;
  while (hi - lo > 0.25) {
    const mid = (lo + hi) / 2;
    el.style.fontSize = `${mid}px`;
    if (fits()) lo = mid;
    else hi = mid;
  }
  el.style.fontSize = `${lo}px`;
}

function fitText() {
  if (!current) return;
  const w = cardEl.offsetWidth;
  fit(fortuneText, () => fortuneText.offsetHeight <= fortuneBox.clientHeight, 8, w * 0.075);
  nameText.style.fontSize = '';
  const maxName = parseFloat(getComputedStyle(nameText).fontSize);
  fit(nameText, () => nameText.scrollWidth <= nameText.clientWidth, 6, maxName);
}

function center(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
}

let busy = false;
async function summon() {
  if (busy || stage.dataset.state !== 'intro' || !cards.length) return;
  busy = true;
  Sound.unlock();
  const ms = reduceMotion ? 600 : 1900;
  stage.dataset.state = 'summoning';
  const c = center($('#card-wrap'));
  sky.summon(c.x, c.y, ms);
  Sound.summon(ms / 1000);
  navigator.vibrate?.(15);
  const ready = drawCard().then((i) => {
    prepare(i);
    return images;
  });
  await Promise.all([sleep(ms), ready]);
  $('#flash').classList.remove('go');
  void $('#flash').offsetWidth;
  $('#flash').classList.add('go');
  Sound.reveal();
  navigator.vibrate?.([30, 40, 60]);
  stage.dataset.state = 'revealed';
  sky.burst(c.x, c.y);
  sky.focus = c;
  busy = false;
}

function flip() {
  if (stage.dataset.state !== 'revealed') return;
  const flipped = cardEl.classList.toggle('flipped');
  stage.classList.add('read');
  cardEl.setAttribute('aria-label', flipped ? `${current.name}: ${current.fortune || ''} Tap to turn it back.` : `${current.name}. Tap to read your fortune.`);
  Sound.flip();
}

function again() {
  cardEl.classList.remove('flipped');
  stage.classList.remove('read');
  sky.focus = null;
  stage.dataset.state = 'intro';
}

const sky = new Sky($('#sky'));
placeMoon();
const bgImg = $('#forest img');
const showBg = () => document.body.classList.add('bg-ready');
if (bgImg.complete && bgImg.naturalWidth) showBg();
else bgImg.addEventListener('load', showBg);
let resizeTimer;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    placeMoon();
    sky.resize();
    fitText();
    if (sky.focus) sky.focus = center($('#card-wrap'));
  }, 150);
});

// Any tap during the intro casts the spell, not only one on the sigil.
stage.addEventListener('click', (e) => {
  if (stage.dataset.state === 'intro' && !e.target.closest('#again')) summon();
});
cardEl.addEventListener('click', flip);
$('#again').addEventListener('click', again);

const soundBtn = $('#sound');
const syncSoundBtn = () => {
  soundBtn.setAttribute('aria-pressed', String(!Sound.muted));
  soundBtn.setAttribute('aria-label', Sound.muted ? 'Turn sound on' : 'Turn sound off');
};
syncSoundBtn();
soundBtn.addEventListener('click', () => {
  Sound.unlock();
  Sound.setMuted(!Sound.muted);
  syncSoundBtn();
});
document.addEventListener('visibilitychange', () => {
  if (!Sound.ctx) return;
  if (document.hidden) Sound.ctx.suspend();
  else Sound.ctx.resume();
});

fetch('cards.json')
  .then((r) => r.json())
  .then((list) => {
    cards = list;
  });
