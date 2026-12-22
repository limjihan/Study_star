// 계급 상승 장면.
// 피아노가 여리게 올라가는 동안 빛이 모이고, 화음이 열리는 2.4초에 새 계급장이 나타나며
// 월계수 가지가 피어납니다. 계급이 높을수록 빛과 가지가 더 풍성해져요.

import { h, prefersReducedMotion, wait } from './util.js?v=2';

const OPEN = 2.4; // 소리에서 화음이 열리는 순간(초) — tools/piano/render.py 와 맞춤

const LOOKS = {
  병사: { metal: 'silver', light: '216,226,242', rays: 12, glow: 0.24, embers: 90, leaves: 10 },
  부사관: { metal: 'silver', light: '216,226,242', rays: 13, glow: 0.27, embers: 130, leaves: 11 },
  장교: { metal: 'gold', light: '240,205,132', rays: 16, glow: 0.31, embers: 180, leaves: 12 },
  장성: { metal: 'gold', light: '255,210,124', rays: 20, glow: 0.36, embers: 260, leaves: 13, crown: 5 },
};

/**
 * 장면을 보여 주고, 닫으면 끝나는 Promise를 돌려줍니다.
 * from/to: 계급, label·time: '오늘 공부 시간' '2시간 5분', startSound/stopSound: 소리 켜고 끄기
 */
export async function playRankUp({ from, to, label, time, startSound, stopSound }) {
  if (document.querySelector('dialog.rankup')) return;
  const look = LOOKS[to.group] ?? LOOKS.부사관;
  const calm = prefersReducedMotion.matches;

  const canvas = h('canvas', { class: 'ru-light', 'aria-hidden': 'true' });
  const oldImg = h('img', { class: `ru-old${from.wide ? ' is-wide' : ''}`, src: from.img, alt: '' });
  const newImg = h('img', { src: to.img, alt: '' });
  const shine = h('span', { class: 'ru-shine', style: `--insignia:url("${newImg.src}")` });
  const fresh = h('div', { class: 'ru-new' }, newImg, shine);
  const laurel = wreath(look, Boolean(to.wide));
  const stage = h('div', { class: `ru-stage${to.wide ? ' is-wide' : ''}`, 'aria-hidden': 'true' }, laurel, oldImg, fresh);
  const kicker = h('p', { class: 'ru-kicker' }, '계급 상승');
  const name = h('h2', { class: 'ru-name', id: 'ruName', tabindex: '-1', autofocus: true }, to.name); // 확인 버튼이 나오기 전에 실수로 닫히지 않게
  const path = h('p', { class: 'ru-path' }, from.name, h('i', { 'aria-label': '에서' }, '→'), h('b', {}, to.name));
  const studied = h('p', { class: 'ru-time' }, `${label} `, h('b', {}, time));
  const ok = h('button', { type: 'button', class: 'btn ru-ok', disabled: true }, '확인');
  const skip = h('button', { type: 'button', class: 'ru-skip' }, '건너뛰기');
  const dialog = h(
    'dialog',
    { class: `rankup is-${look.metal}`, 'aria-labelledby': 'ruName' },
    canvas,
    h('div', { class: 'ru-body' }, stage, kicker, name, path, studied, ok),
    skip,
  );

  const closed = new Promise((done) => {
    let leaving = false;
    const leave = async (event) => {
      event?.preventDefault();
      if (leaving) return;
      leaving = true;
      stopSound();
      await dialog.animate({ opacity: 0 }, { duration: calm ? 150 : 480, easing: 'ease-in', fill: 'forwards' }).finished;
      done();
    };
    ok.addEventListener('click', leave);
    skip.addEventListener('click', leave);
    dialog.addEventListener('cancel', leave); // Esc
    dialog.addEventListener('close', done);
  });

  document.body.append(dialog);
  dialog.showModal();
  dialog.animate({ opacity: [0, 1] }, { duration: 450, easing: 'ease-out' });
  oldImg.animate({ opacity: [0, 0.9], transform: ['scale(0.94)', 'scale(1)'] }, { duration: calm ? 300 : 900, easing: 'ease-out', fill: 'both' });

  await Promise.race([Promise.allSettled([oldImg.decode(), newImg.decode()]), wait(1500)]);
  // 소리가 켜지는 데 오래 걸리는 기기에서는 장면을 먼저 시작하고, 소리는 장면의 그 순간부터 따라옵니다.
  let startAt = Infinity;
  const passed = () => Math.max(0, performance.now() - startAt) / 1000;
  const sound = await Promise.race([startSound(passed).catch(() => null), wait(1600)]);
  startAt = performance.now() + (sound?.delay ?? 0) * 1000;

  // 소리의 시각(초)에 맞춰 움직임을 예약합니다.
  const at = (node, seconds, duration, keyframes, easing = 'cubic-bezier(0.16, 1, 0.3, 1)') =>
    node.animate(keyframes, { delay: Math.max(0, startAt - performance.now()) + seconds * 1000, duration: duration * 1000, easing, fill: 'both' });
  const rise = { opacity: [0, 1], transform: ['translateY(14px)', 'none'] };
  let light = null;

  if (calm) {
    at(oldImg, OPEN - 0.6, 0.6, { opacity: [0.9, 0] }, 'ease-in');
    for (const node of [fresh, laurel, kicker, name, path, studied, ok]) at(node, OPEN, 0.8, { opacity: [0, 1] }, 'ease-out');
  } else {
    light = new Light(canvas, stage, look);
    light.play(startAt);
    // 모이는 빛 속에서 예전 계급장이 점점 밝아지다가…
    at(oldImg, 0.9, OPEN - 0.9, { filter: ['brightness(1)', 'brightness(2.6)'], transform: ['scale(1)', 'scale(0.9)'] }, 'cubic-bezier(0.5, 0, 0.9, 0.6)');
    at(oldImg, OPEN - 0.06, 0.16, { opacity: [0.9, 0] }, 'ease-in');
    // …화음과 함께 새 계급장이 나타납니다.
    at(fresh, OPEN - 0.04, 1.7, [
      { opacity: 0, transform: 'scale(1.7)', filter: 'brightness(4) blur(7px)' },
      { opacity: 1, transform: 'scale(1.16)', filter: 'brightness(2.4) blur(1px)', offset: 0.22 },
      { opacity: 1, transform: 'scale(1)', filter: 'brightness(1) blur(0)' },
    ]);
    laurel.querySelectorAll('.stem').forEach((stem) => at(stem, OPEN + 0.1, 1.6, { strokeDashoffset: [1, 0], opacity: [0, 1] }));
    laurel.querySelectorAll('.leaf').forEach((leaf) => {
      at(leaf, OPEN + 0.18 + Number(leaf.dataset.order) * 0.075, 0.9, { opacity: [0, 1], transform: ['scale(0) rotate(-38deg)', 'none'] });
    });
    laurel.querySelectorAll('.gem').forEach((gem) => {
      at(gem, OPEN + 1.05 + Number(gem.dataset.order) * 0.13, 0.8, { opacity: [0, 1], transform: ['scale(0)', 'scale(1)'] });
    });
    at(kicker, OPEN + 0.95, 1.1, { opacity: [0, 1], letterSpacing: ['1.1em', '0.5em'] });
    at(name, OPEN + 1.1, 1.3, { opacity: [0, 1], transform: ['translateY(18px) scale(1.08)', 'none'], filter: ['blur(6px)', 'blur(0)'] });
    at(path, OPEN + 1.95, 0.9, rise);
    at(studied, OPEN + 2.2, 0.9, rise);
    at(ok, OPEN + 2.7, 0.8, rise);
    shine.animate(
      [{ backgroundPosition: '150% 0' }, { backgroundPosition: '-60% 0', offset: 0.3 }, { backgroundPosition: '-60% 0' }],
      { delay: (OPEN + 1.8) * 1000, duration: 5200, easing: 'ease-in-out', iterations: Infinity, fill: 'backwards' },
    );
  }
  at(skip, OPEN + (calm ? 0 : 2.2), 0.4, { opacity: [1, 0], visibility: ['visible', 'hidden'] });
  setTimeout(() => {
    ok.disabled = false;
    if (dialog.open) ok.focus({ preventScroll: true });
  }, Math.max(0, startAt - performance.now()) + (OPEN + (calm ? 0.4 : 2.7)) * 1000);

  await closed;
  light?.stop();
  dialog.remove();
}

/* ───────────────────────── 월계수 ───────────────────────── */

const SVG = 'http://www.w3.org/2000/svg';
function s(tag, attrs, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'order') node.dataset.order = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function wreath({ metal, leaves, crown = 0 }, wide) {
  const rx = wide ? 288 : 172;
  const ry = 164;
  const svg = s('svg', { class: 'ru-wreath', viewBox: wide ? '-340 -200 680 400' : '-210 -200 420 400' });
  const tones = metal === 'gold' ? ['#fff4d2', '#dcb866', '#8a6824'] : ['#ffffff', '#b9bfc8', '#6b717b'];
  const fill = (id, x2, y2) =>
    s('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, ...tones.map((color, i) => s('stop', { offset: i / 2, 'stop-color': color })));
  svg.append(s('defs', {}, fill('ruLeaf', 1, 1), fill('ruBack', 0, 1)));

  const total = leaves + (wide ? 4 : 0);
  for (const side of [-1, 1]) {
    const point = (deg) => [side * rx * Math.cos((deg * Math.PI) / 180), ry * Math.sin((deg * Math.PI) / 180)];
    const from = 86;
    const to = wide ? -24 : -34;
    const line = Array.from({ length: 25 }, (_, i) => point(from + ((to - from) * i) / 24));
    svg.append(s('path', { class: 'stem', d: `M${line.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`, pathLength: 1, fill: 'none', stroke: tones[1], 'stroke-width': 2 }));

    for (let i = 0; i < total; i += 1) {
      const deg = from - 5 + ((to - from + 5) * i) / (total - 1);
      const [x, y] = point(deg);
      const [nx, ny] = point(deg - 1);
      const along = (Math.atan2(ny - y, nx - x) * 180) / Math.PI;
      const size = 46 - (i / total) * 15;
      const tip = i === total - 1;
      const pair = tip ? [0] : [34, -30]; // 바깥 잎, 안쪽 잎
      pair.forEach((turn, k) => {
        const inner = k === 1;
        svg.append(
          s(
            'g',
            { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(along + turn * side).toFixed(1)})` },
            leafShape(size * (inner ? 0.8 : 1), inner ? 'url(#ruBack)' : 'url(#ruLeaf)', i),
          ),
        );
      });
    }
  }

  // 가지가 만나는 곳의 별, 장성은 위쪽에 작은 별들을 더합니다.
  svg.append(s('g', { transform: `translate(0 ${ry + 2})` }, star(17, 0)));
  for (let i = 0; i < crown; i += 1) {
    const spread = i - (crown - 1) / 2;
    const deg = -90 + spread * (wide ? 11 : 15);
    const x = (wide ? 250 : 178) * Math.cos((deg * Math.PI) / 180);
    const y = 178 * Math.sin((deg * Math.PI) / 180);
    svg.append(s('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(spread * 9).toFixed(1)})` }, star(spread === 0 ? 14 : 10, Math.abs(spread) + 1)));
  }
  return svg;
}

function leafShape(size, fill, order) {
  const p = (x, y) => `${(x * size).toFixed(1)} ${(y * size).toFixed(1)}`;
  return s(
    'g',
    { class: 'leaf', order },
    s('path', { d: `M0 0C${p(0.18, -0.24)} ${p(0.62, -0.3)} ${p(1, 0)}C${p(0.64, 0.18)} ${p(0.22, 0.2)} 0 0Z`, fill, stroke: 'rgba(0,0,0,.45)', 'stroke-width': 0.8 }),
    s('path', { d: `M${p(0.06, 0)}Q${p(0.5, -0.07)} ${p(0.9, -0.01)}`, fill: 'none', stroke: 'rgba(0,0,0,.28)', 'stroke-width': 0.9 }),
  );
}

function star(size, order) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? size * 0.42 : size;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`;
  });
  return s('g', { class: 'gem', order }, s('polygon', { points: points.join(' '), fill: 'url(#ruLeaf)', stroke: 'rgba(0,0,0,.4)', 'stroke-width': 0.8 }));
}

/* ───────────────────────── 빛 ───────────────────────── */

const TAU = Math.PI * 2;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const easeOut = (v) => 1 - (1 - v) ** 3;
const easeInOut = (v) => (v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2);
const between = (min, max) => min + Math.random() * (max - min);

/** 가운데에서 바깥으로 strength(0~1)만큼 밝은 동그란 빛을 미리 그려 둡니다. 매번 늘려서 찍기만 하면 돼요. */
function softLight(light, size, strength) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  const fill = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (let i = 0; i <= 200; i += 1) fill.addColorStop(i / 200, `rgba(${light},${clamp(strength(i / 200)).toFixed(4)})`);
  g.fillStyle = fill;
  g.fillRect(0, 0, size, size);
  return canvas;
}

/** 여러 갈래로 뻗는 부드러운 빛줄기 */
function softRays(light, count) {
  const size = 1024;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  if (!g.createConicGradient) return canvas; // 오래된 브라우저에서는 빛줄기 없이
  const rays = Array.from({ length: count }, (_, i) => ({ at: (i + between(-0.22, 0.22)) / count, width: between(0.1, 0.3) / count, power: between(0.35, 1) }));
  const fill = g.createConicGradient(0, size / 2, size / 2);
  for (let i = 0; i <= 720; i += 1) {
    const here = i / 720;
    const power = rays.reduce((sum, ray) => {
      const gap = Math.abs(((here - ray.at + 1.5) % 1) - 0.5);
      return sum + ray.power * Math.exp(-((gap / ray.width) ** 2));
    }, 0);
    fill.addColorStop(here, `rgba(${light},${clamp(power).toFixed(4)})`);
  }
  g.fillStyle = fill;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(softLight('255,255,255', size, (u) => clamp(u / 0.16) * (1 - u) ** 1.7), 0, 0);
  return canvas;
}

class Light {
  constructor(canvas, stage, look) {
    this.canvas = canvas;
    this.stage = stage;
    this.look = look;
    this.g = canvas.getContext('2d');

    const bell = (u, sharp) => (Math.exp(-sharp * u * u) - Math.exp(-sharp)) / (1 - Math.exp(-sharp));
    this.glow = softLight(look.light, 256, (u) => bell(u, 6));
    this.spark = softLight(look.light, 64, (u) => bell(u, 26) + 0.3 * bell(u, 5));
    this.core = softLight('255,255,255', 64, (u) => bell(u, 60));
    this.wave = softLight(look.light, 1024, (u) => 0.75 * Math.exp(-(((u - 0.86) / 0.012) ** 2)) + 0.4 * Math.exp(-(((u - 0.86) / 0.05) ** 2)) + 0.16 * clamp(u / 0.86) ** 6 * clamp((0.88 - u) / 0.04));
    this.rays = [softRays(look.light, look.rays), softRays(look.light, Math.round(look.rays * 0.62))];

    // 가운데로 모여드는 빛 알갱이
    this.dust = Array.from({ length: 210 }, () => {
      const start = between(-0.3, 1.8);
      return { start, end: Math.min(OPEN - 0.04, start + between(0.75, 1.4)), angle: between(0, TAU), spin: between(0.5, 1.5), far: between(1.4, 3.6), size: between(0.7, 1.9) };
    });
    // 열릴 때 퍼졌다가 천천히 내려앉는 불티
    this.embers = Array.from({ length: look.embers }, () => ({
      angle: between(0, TAU), speed: between(0.5, 6.2) ** 1.12, life: between(2.4, 6.6), size: between(2, 8) * (Math.random() < 0.12 ? 1.9 : 1), blink: between(2, 6), sway: between(-0.25, 0.25),
    }));
    // 계속 천천히 떠오르는 빛
    this.motes = Array.from({ length: 40 }, () => ({ x: Math.random(), offset: Math.random(), speed: between(0.02, 0.055), size: between(2.5, 7), blink: between(0.6, 1.8) }));

    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // 부드러운 빛이라 이 정도면 충분히 선명해요
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.stage.style.transform = '';
    const box = this.stage.getBoundingClientRect();
    this.home = [box.left + box.width / 2, box.top + box.height / 2];
    this.r = box.height * 0.47; // 월계수의 반지름
  }

  play(startAt) {
    const loop = (now) => {
      this.frame = requestAnimationFrame(loop);
      this.draw((now - startAt) / 1000);
    };
    this.draw((performance.now() - startAt) / 1000);
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
  }

  stamp(image, x, y, width, height, alpha) {
    if (alpha <= 0.002) return;
    this.g.globalAlpha = clamp(alpha);
    this.g.drawImage(image, x - width / 2, y - height / 2, width, height);
  }

  draw(t) {
    const { g, r } = this;
    const after = t - OPEN;
    // 화면 한가운데에서 시작해, 이름이 나올 때 제자리로 비켜 줍니다.
    const away = 1 - easeInOut(clamp((after - 0.22) / 0.95));
    const dx = (this.w / 2 - this.home[0]) * away;
    const dy = (this.h / 2 - this.home[1]) * away;
    this.stage.style.transform = away ? `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)` : '';
    this.x = this.home[0] + dx;
    this.y = this.home[1] + dy;
    const { x } = this;

    const flash = after < 0 ? clamp(1 + after / 0.14) ** 2 : Math.exp(-after * 2.1);
    const gather = after < 0 ? clamp(t / OPEN) ** 2.2 : 0;
    const steady = after < 0 ? 0 : 1 - Math.exp(-after * 1.3);

    g.clearRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = 'lighter';
    if (after >= 0) this.drawRays(t, after);
    const halo = r * 2 * (1.5 + gather * 0.6 + steady * 1.5);
    this.stamp(this.glow, x, this.y, halo, halo, gather * 0.55 + steady * (0.3 + 0.03 * Math.sin(t * 1.4)));
    const bloom = Math.hypot(this.w, this.h) * (0.9 + 0.5 * (1 - flash));
    this.stamp(this.glow, x, this.y, bloom, bloom, flash * 0.62);
    this.stamp(this.glow, x, this.y, this.w * (0.5 + 0.8 * (1 - flash)), 7 + 26 * flash, flash * 0.95); // 가로로 번지는 빛

    if (after < 0) this.drawGather(t);
    else this.drawOpen(t, after);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  drawRays(t, after) {
    const { g, x, y, look } = this;
    const size = Math.hypot(this.w, this.h) * 1.25;
    const power = look.glow * clamp(after / 0.9) * (1 + 1.7 * Math.exp(-after * 0.75));
    this.rays.forEach((rays, i) => {
      g.save();
      g.translate(x, y);
      g.rotate(t * (i ? -0.032 : 0.045));
      this.stamp(rays, 0, 0, size, size, power * (i ? 0.75 : 1));
      g.restore();
    });
  }

  drawGather(t) {
    const { g, x, y, r, look } = this;
    g.lineCap = 'round';
    g.strokeStyle = `rgb(${look.light})`;
    for (const p of this.dust) {
      const k = (t - p.start) / (p.end - p.start);
      if (k <= 0 || k >= 1) continue;
      const spot = (v) => {
        const e = clamp(v) ** 1.9;
        const distance = r * p.far * (1 - e) + r * 0.05;
        const angle = p.angle + p.spin * e;
        return [x + Math.cos(angle) * distance, y + Math.sin(angle) * distance];
      };
      g.globalAlpha = Math.sin(Math.PI * clamp(k * 0.92 + 0.04)) * 0.8;
      g.lineWidth = p.size;
      g.beginPath();
      g.moveTo(...spot(k - 0.05));
      g.lineTo(...spot(k));
      g.stroke();
    }

    // 한 바퀴를 채우는 가는 고리: 다 차는 순간 계급이 오릅니다.
    const k = clamp((t - 0.25) / (OPEN - 0.25));
    if (!k) return;
    const end = -Math.PI / 2 + TAU * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
    for (const [width, alpha] of [[5, 0.12], [1.5, 0.4 + 0.45 * k]]) {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.beginPath();
      g.arc(x, y, r, -Math.PI / 2, end);
      g.stroke();
    }
    const head = [x + Math.cos(end) * r, y + Math.sin(end) * r];
    this.stamp(this.spark, ...head, 34, 34, 0.9);
    this.stamp(this.core, ...head, 14, 14, 1);
  }

  drawOpen(t, after) {
    const { x, y, r } = this;
    // 바깥으로 퍼지는 물결
    for (const [delay, strength, speed] of [[0, 0.62, 1.9], [0.22, 0.26, 2.3]]) {
      const k = (after - delay) / speed;
      if (k <= 0 || k >= 1) continue;
      const size = (r * 2 * (1 + 3.6 * easeOut(k))) / 0.86;
      this.stamp(this.wave, x, y, size, size, strength * (1 - k) ** 2.2);
    }
    for (const p of this.embers) {
      const k = after / p.life;
      if (k >= 1) continue;
      const distance = r * 0.44 * p.speed * (1 - Math.exp(-after * 1.6));
      const px = x + Math.cos(p.angle) * distance + Math.sin(after * 0.9 + p.angle) * p.sway * r * after * 0.3;
      const py = y + Math.sin(p.angle) * distance + r * 0.03 * after * after;
      const alpha = (1 - k) ** 1.3 * (0.66 + 0.34 * Math.sin(after * p.blink + p.angle * 5));
      this.stamp(this.spark, px, py, p.size * 2.4, p.size * 2.4, alpha);
      this.stamp(this.core, px, py, p.size, p.size, alpha * 0.8);
    }
    const appear = clamp((after - 0.8) / 2);
    for (const p of this.motes) {
      const k = (p.offset + t * p.speed) % 1;
      const alpha = 0.5 * appear * Math.sin(Math.PI * k) * (0.6 + 0.4 * Math.sin(t * p.blink * 2));
      this.stamp(this.spark, p.x * this.w + Math.sin(t * 0.4 + p.offset * 9) * 14, this.h * (1.04 - k * 1.08), p.size * 2.2, p.size * 2.2, alpha);
    }
  }
}
