// 계급장이 부서졌다가 새 계급장으로 맞춰지는 장면 (WebGL2)
// 조각 하나하나가 두께를 가진 금속판이에요. 빛을 받으며 돌다가 제자리에 맞물립니다.
// 모든 움직임을 '소리가 시작된 뒤 흐른 시간 t(초)'만으로 계산해서, 느린 기기에서도 소리와 어긋나지 않아요.

import { wait } from './util.js?v=3';

/** 장면의 시각(초) — 소리를 만드는 tools/rank-sound/render.py 와 같아야 해요. */
export const TIMES = {
  cracks: [0.35, 0.7, 1.05, 1.225], // 금이 가는 순간
  burst: 1.4, //                       부서지는 순간
  docks: [2.8, 3.15, 3.5, 3.675, 3.85, 4.025], // 새 조각이 맞물리는 순간
  ignite: 4.2, //                      새 계급장 완성
  wings: 4.9, //                       날개가 펼쳐짐
  title: 5.6, //                       계급 이름
};

/** 계급 묶음마다 빛과 금속의 색 */
const LOOKS = {
  부사관: { light: [0.5, 0.74, 1], metal: ['#ffffff', '#b4bdca', '#4b5361', '#1a1e26'] },
  장교: { light: [1, 0.66, 0.24], metal: ['#fff6d8', '#e0b45a', '#7d5418', '#251604'] },
  장성: { light: [1, 0.36, 0.13], metal: ['#fff8ea', '#eebf6c', '#93421c', '#2c0a04'] },
};
/** 계급이 높을수록 날개와 왕관 깃이 늘어납니다. [한쪽 날개, 왕관] */
const FEATHERS = { hasa: [2, 0], jungsa: [3, 0], sangsa: [3, 0], wonsa: [4, 0], sowi: [4, 1], soryeong: [5, 1], junjang: [5, 3], daejang: [6, 5] };

/* ───────────────────────── 작은 계산 도구 ───────────────────────── */

const TAU = Math.PI * 2;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const mix = (a, b, k) => a + (b - a) * k;
const between = (min, max) => min + Math.random() * (max - min);
const ramp = (from, to, v) => clamp((v - from) / (to - from));
const smooth = (from, to, v) => ramp(from, to, v) ** 2 * (3 - 2 * ramp(from, to, v));
/** at 순간에 1이 되었다가 speed 빠르기로 잦아드는 값 */
const pulse = (t, at, speed) => (t < at ? 0 : Math.exp(-(t - at) * speed));

/** 축을 중심으로 돌리는 3×3 행렬 (열 우선) */
function turnAround([x, y, z], angle, out) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  out[0] = x * x * k + c;
  out[1] = y * x * k + z * s;
  out[2] = z * x * k - y * s;
  out[3] = x * y * k - z * s;
  out[4] = y * y * k + c;
  out[5] = z * y * k + x * s;
  out[6] = x * z * k + y * s;
  out[7] = y * z * k - x * s;
  out[8] = z * z * k + c;
  return out;
}
const FLAT = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

const randomAxis = () => {
  const z = between(-1, 1);
  const a = between(0, TAU);
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};

function makeCanvas(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })];
}

/* ───────────────────────── 계급장을 조각내기 ───────────────────────── */

/**
 * 그림을 여러 다각형 조각으로 나눕니다. (보로노이 분할) grain: 조각 하나의 대략적인 너비(그림 px)
 * 좌표는 그림 가운데가 0, 위쪽이 +, 단위는 그림의 px이에요.
 */
function shatter(image, grain, [least, most], crackAt) {
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  const shrink = 140 / Math.max(w, h);
  const [small, g] = makeCanvas(Math.max(1, Math.round(w * shrink)), Math.max(1, Math.round(h * shrink)));
  g.drawImage(image, 0, 0, small.width, small.height);
  const { data } = g.getImageData(0, 0, small.width, small.height);
  const solid = [];
  for (let i = 0; i < small.width * small.height; i += 1) {
    if (data[i * 4 + 3] > 110) solid.push([((i % small.width) + 0.5) / shrink - w / 2, h / 2 - (Math.floor(i / small.width) + 0.5) / shrink]);
  }
  if (!solid.length) throw new Error('빈 그림이에요.');
  const count = Math.round(clamp(solid.length / shrink ** 2 / grain ** 2, least, most));

  // 씨앗: 후보 몇 개 중에서 이미 뽑은 것들과 가장 먼 곳을 고르면 크기가 고르게 섞여요.
  const seeds = [];
  while (seeds.length < count) {
    let best = null;
    let far = -1;
    for (let k = 0; k < 7; k += 1) {
      const spot = solid[Math.floor(Math.random() * solid.length)];
      const gap = Math.min(...seeds.map((s) => Math.hypot(s[0] - spot[0], s[1] - spot[1])), 1e9);
      if (gap > far) [best, far] = [spot, gap];
    }
    seeds.push([best[0] + between(-1, 1), best[1] + between(-1, 1)]);
  }

  const x1 = w / 2 + 3;
  const y1 = h / 2 + 3;
  const pieces = [];
  const vertices = [];
  for (const seed of seeds) {
    let shape = [[-x1, -y1], [x1, -y1], [x1, y1], [-x1, y1]];
    for (const other of seeds) {
      if (other === seed) continue;
      // 두 씨앗의 한가운데를 지나는 선으로 잘라 냅니다.
      const nx = other[0] - seed[0];
      const ny = other[1] - seed[1];
      const limit = (other[0] ** 2 + other[1] ** 2 - seed[0] ** 2 - seed[1] ** 2) / 2;
      const next = [];
      shape.forEach((a, i) => {
        const b = shape[(i + 1) % shape.length];
        const da = a[0] * nx + a[1] * ny - limit;
        const db = b[0] * nx + b[1] * ny - limit;
        if (da <= 0) next.push(a);
        if (da * db < 0) next.push([mix(a[0], b[0], da / (da - db)), mix(a[1], b[1], da / (da - db))]);
      });
      shape = next;
      if (shape.length < 3) break;
    }
    if (shape.length < 3) continue;
    const cx = shape.reduce((sum, p) => sum + p[0], 0) / shape.length;
    const cy = shape.reduce((sum, p) => sum + p[1], 0) / shape.length;
    const first = vertices.length / 6;
    const point = (x, y, edge, at) => vertices.push(x - cx, y - cy, x, y, edge, at);
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const reach = Math.abs((cx - a[0]) * (b[1] - a[1]) - (cy - a[1]) * (b[0] - a[0])) / length;
      const at = crackAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      point(cx, cy, reach, at);
      point(a[0], a[1], 0, at);
      point(b[0], b[1], 0, at);
    });
    pieces.push({ x: cx, y: cy, first, count: vertices.length / 6 - first, size: Math.max(...shape.map((p) => Math.hypot(p[0] - cx, p[1] - cy))) });
  }
  // 다 맞춰진 뒤에 쓰는, 자르지 않은 한 장
  const whole = { first: vertices.length / 6, count: 6, pos: new Float32Array(3), turn: FLAT };
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) vertices.push(x * x1, y * y1, x * x1, y * y1, 1e4, 0);
  return { w, h, pieces, whole, vertices: new Float32Array(vertices) };
}

/** 새 계급장이 맞춰지는 순서: 조각마다 0~5번째 박자를 정합니다. 계급장 모양을 따라가요. */
function dockOrder(rank, { w, h, pieces }) {
  const last = TIMES.docks.length - 1;
  if (rank.id === 'soryeong' || rank.id === 'junjang') {
    // 꽃잎·별의 다섯 갈래를 하나씩, 마지막에 가운데
    const cy = rank.id === 'junjang' ? -h * 0.03 : -h * 0.02;
    return pieces.map((p) => {
      if (Math.hypot(p.x, p.y - cy) < Math.min(w, h) * 0.17) return last;
      const turn = (Math.atan2(p.x, p.y - cy) / TAU + 1.1) % 1; // 위쪽 갈래부터 시계 방향
      return Math.min(last - 1, Math.floor(turn * 5));
    });
  }
  const step = { hasa: 0, jungsa: 0.37, sangsa: 0.28 }[rank.id];
  const score = pieces.map((p) => {
    if (rank.wide) return -Math.abs(p.x) / w; // 양 끝에서 가운데로
    if (step == null) return p.y / h; // 아래에서 위로
    // 갈매기: 아래 갈매기부터, 날개 끝에서 꼭짓점으로
    const row = step ? Math.floor((h / 2 + p.y + Math.abs(p.x) * 0.56) / (h * step)) : 0;
    return row - Math.abs(p.x) / w;
  });
  const order = score.map((_, i) => i).sort((a, b) => score[a] - score[b]);
  const beat = [];
  order.forEach((piece, place) => { beat[piece] = Math.floor((place / order.length) * (last + 1)); });
  return beat;
}

/* ───────────────────────── 날개 깃 그림 ───────────────────────── */

/** 칼날처럼 생긴 깃 하나. 왼쪽 끝이 뿌리, 오른쪽 끝이 뾰족한 끝이에요. */
function drawBlade([bright, body, shade, dark]) {
  const [canvas, g] = makeCanvas(1024, 256);
  const steps = Array.from({ length: 81 }, (_, i) => i / 80);
  const X = (k) => 14 + k * 996;
  const ridge = (k) => 150 - 34 * Math.sin(k * Math.PI * 0.62) + 6 * k;
  const full = (k) => (k < 0.3 ? 0.34 + 0.66 * Math.sin((k / 0.3) * (Math.PI / 2)) : Math.cos(((k - 0.3) / 0.7) ** 1.35 * (Math.PI / 2)));
  const top = (k) => ridge(k) - 66 * full(k);
  const low = (k) => ridge(k) + 44 * full(k) ** 1.15;
  const trace = (...edges) => {
    g.beginPath();
    edges.forEach(([line, back], e) => (back ? [...steps].reverse() : steps).forEach((k, i) => g[e || i ? 'lineTo' : 'moveTo'](X(k), line(k))));
  };
  const along = (...stops) => {
    const fill = g.createLinearGradient(X(0), 0, X(1), 0);
    stops.forEach(([at, color]) => fill.addColorStop(at, color));
    return fill;
  };
  g.lineJoin = 'round';
  trace([top], [low, true]);
  g.closePath();
  g.lineWidth = 13;
  g.strokeStyle = 'rgba(6,6,9,0.92)';
  g.stroke();
  // 아랫면(그늘)과 윗면(빛)
  g.fillStyle = along([0, dark], [0.35, shade], [0.8, body], [1, bright]);
  g.fill();
  trace([top], [ridge, true]);
  g.closePath();
  g.fillStyle = along([0, shade], [0.22, body], [0.62, bright], [1, bright]);
  g.fill();
  const across = g.createLinearGradient(0, 70, 0, 170);
  across.addColorStop(0, 'rgba(255,255,255,0.42)');
  across.addColorStop(0.5, 'rgba(255,255,255,0)');
  across.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = across;
  g.fill();
  // 능선, 홈, 날의 빛나는 가장자리
  const line = (curve, width, color, until = 80) => {
    g.beginPath();
    steps.slice(6, until).forEach((k, i) => g[i ? 'lineTo' : 'moveTo'](X(k), curve(k)));
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  };
  line((k) => ridge(k) + 1.5, 3, 'rgba(10,8,6,0.55)');
  line((k) => ridge(k) - 1.5, 2.4, 'rgba(255,255,255,0.75)');
  line((k) => mix(ridge(k), top(k), 0.52), 4.5, 'rgba(10,8,6,0.42)', 66);
  line((k) => mix(ridge(k), top(k), 0.52) + 3.5, 2, 'rgba(255,255,255,0.5)', 66);
  line((k) => top(k) + 3, 3.4, 'rgba(255,255,255,0.85)');
  line((k) => low(k) - 2.5, 2.4, along([0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0.6)']));
  return canvas;
}

/** 대장의 별 네 개를 받치는 가로 막대 */
function drawBar([bright, body, shade, dark]) {
  const [canvas, g] = makeCanvas(1024, 128);
  const shape = (top, low, inset) => {
    g.beginPath();
    [[8 + inset, 64], [70 + inset * 0.6, top], [954 - inset * 0.6, top], [1016 - inset, 64], [954 - inset * 0.6, low], [70 + inset * 0.6, low]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.closePath();
  };
  const fill = (top, low, ...stops) => {
    const paint = g.createLinearGradient(0, top, 0, low);
    stops.forEach((color, i) => paint.addColorStop(i / (stops.length - 1), color));
    g.fillStyle = paint;
    g.fill();
  };
  g.lineJoin = 'round';
  shape(22, 106, 0);
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(6,6,9,0.92)';
  g.stroke();
  fill(22, 106, bright, body, shade, dark);
  shape(34, 94, 22);
  fill(34, 94, dark, '#0d0c10', dark);
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.stroke();
  return canvas;
}

/* ───────────────────────── 셰이더 ───────────────────────── */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
const PROJECT = `
uniform vec4 u_cam;  // 가운데 x, y (CSS px), 눈까지의 거리, 확대
uniform vec2 u_view; // 화면 크기 (CSS px)
uniform mat3 u_tilt; // 전체의 기울기
vec4 project(vec3 p) {
  float w = max(0.12, 1.0 - p.z / u_cam.z);
  vec2 s = u_cam.xy * w + vec2(p.x, -p.y) * u_cam.w;
  return vec4(s.x / u_view.x * 2.0 - w, w - s.y / u_view.y * 2.0, 0.0, w);
}
`;

const PIECE_VS = `${HEAD}
layout(location = 0) in vec2 a_at;   // 조각의 가운데에서 본 자리 (그림 px)
layout(location = 1) in vec2 a_spot; // 계급장 전체에서의 자리 (그림 px)
layout(location = 2) in vec2 a_edge; // 가장자리까지의 거리, 금이 가는 시각
uniform vec3 u_pos;
uniform mat3 u_turn;
uniform vec4 u_form; // 확대, 두께, 겹 수, 여백을 더한 그림의 크기
uniform float u_skip; // 몇 번째 겹부터 그릴지
uniform float u_fine; // 작은 화면에서는 금도 가늘게
uniform vec2 u_size; // 그림 크기
out vec2 v_uv;
out vec2 v_edge;
out float v_depth;
flat out vec3 v_normal;
${PROJECT}
void main() {
  v_normal = u_tilt * (u_turn * vec3(0.0, 0.0, 1.0));
  float i = float(gl_InstanceID) + u_skip;
  v_depth = (v_normal.z >= 0.0 ? i : u_form.z - 1.0 - i) / (u_form.z - 1.0); // 0 뒷면 … 1 앞면
  vec3 p = u_turn * vec3(a_at * u_form.x, (v_depth - 1.0) * u_form.y) + u_pos;
  v_uv = vec2(a_spot.x, -a_spot.y) / u_form.w + 0.5;
  v_edge = vec2(a_edge.x * u_form.x * u_fine, a_edge.y);
  gl_Position = project(u_tilt * p);
}`;
const PIECE_FS = `${HEAD}
in vec2 v_uv;
in vec2 v_edge;
in float v_depth;
flat in vec3 v_normal;
uniform sampler2D u_tex;
uniform sampler2D u_noise;
uniform vec3 u_light;
uniform vec4 u_state; // 달아오름, 이음매의 빛, 떨어져 나온 정도, 투명도
uniform float u_time;
uniform float u_dim;
out vec4 color;
void main() {
  vec4 t = texture(u_tex, v_uv);
  float a = t.a * mix(1.0, smoothstep(0.0, fwidth(v_edge.x) * 1.4 + 0.0001, v_edge.x), u_state.z);
  if (a < 0.008) discard;
  vec3 metal = t.rgb / max(t.a, 0.004);
  vec3 l = normalize(vec3(-0.35, 0.62, 0.7));
  vec3 n = v_normal;
  vec3 c;
  if (v_depth > 0.99 && n.z > 0.0) {
    float shine = pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0), 14.0);
    c = metal * (0.40 + 0.86 * max(dot(n, l), 0.0)) + (metal * 0.7 + 0.3) * shine * 1.5;
  } else if (v_depth < 0.01 && n.z < 0.0) {
    c = vec3(dot(metal, vec3(0.3, 0.5, 0.2))) * (0.16 + 0.5 * max(dot(-n, l), 0.0));
  } else {
    float k = n.z >= 0.0 ? v_depth : 1.0 - v_depth;
    c = vec3(0.30, 0.31, 0.35) * (0.22 + 0.78 * k * k) * (0.7 + 0.5 * n.y);
  }
  c *= u_dim;
  float hot = u_state.x;
  float grain = texture(u_noise, v_uv * 0.11 + u_time * 0.004).r * 0.6 + texture(u_noise, v_uv * 0.27 - u_time * 0.006).g * 0.4;
  vec3 molten = u_light * hot * (0.75 + 0.8 * grain) + vec3(1.0, 0.98, 0.95) * hot * hot * hot * (0.3 + 0.8 * grain);
  c = c * (1.0 - 0.8 * clamp(hot, 0.0, 1.0)) + molten;
  float open = smoothstep(v_edge.y, v_edge.y + 0.05, u_time) * u_state.y;
  float vein = 0.55 + 0.9 * texture(u_noise, v_uv * 0.4).g;
  float seam = open * (exp(-v_edge.x * 0.95 / vein) * 2.1 + exp(-v_edge.x * 0.2) * 0.13);
  c += u_light * seam + vec3(1.0) * open * exp(-v_edge.x * 2.4 / vein) * 0.8;
  color = vec4(c * a, a) * u_state.w;
}`;

// 네모판 하나에 그리는 것들: 그림자, 빛으로 된 새 계급장의 모습, 깃, 둥근 빛, 물결
const PLATE_VS = `${HEAD}
uniform vec3 u_pos;
uniform mat3 u_turn;
uniform vec4 u_box; // 왼쪽, 아래, 너비, 높이
out vec2 v_uv;
${PROJECT}
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  v_uv = vec2(k.x, 1.0 - k.y);
  gl_Position = project(u_tilt * (u_turn * vec3(u_box.xy + k * u_box.zw, 0.0) + u_pos));
}`;
const PLATE_FS = `${HEAD}
in vec2 v_uv;
uniform int u_kind;
uniform sampler2D u_tex;
uniform sampler2D u_noise;
uniform vec3 u_light;
uniform vec4 u_look;
uniform float u_time;
out vec4 color;
void main() {
  vec2 c = v_uv * 2.0 - 1.0;
  float r = length(c);
  if (u_kind == 0) { // 그림자
    color = vec4(0.0, 0.0, 0.0, textureLod(u_tex, v_uv, 4.6).a * u_look.x);
  } else if (u_kind == 1) { // 빛으로 그린 새 계급장
    float a = texture(u_tex, v_uv).a;
    float soft = textureLod(u_tex, v_uv, 3.4).a;
    float rim = clamp(a - soft, 0.0, 1.0) * a + a * (1.0 - a) * 1.6;
    float flow = texture(u_noise, v_uv * 0.06 + vec2(u_time * 0.004, -u_time * 0.012)).r * 0.6 + texture(u_noise, v_uv * 0.15 - vec2(u_time * 0.01, u_time * 0.02)).g * 0.4;
    float body = a * (0.12 + 0.95 * flow * flow * flow) + rim * 1.7 + soft * 0.10;
    color = vec4(u_light * body * u_look.x + vec3(rim * rim * 0.9 + a * u_look.y), a * 0.55 * u_look.x);
  } else if (u_kind == 2) { // 깃
    vec4 t = texture(u_tex, v_uv);
    vec3 metal = t.rgb / max(t.a, 0.004) * u_look.x;
    float away = (v_uv.x + (v_uv.y - 0.5) * 0.12 - u_look.y) * 9.0;
    float glint = exp(-away * away);
    metal += metal * glint * 0.55 + glint * 0.06;
    vec3 molten = u_light * 1.7 + 0.7;
    metal = mix(metal, molten, clamp(u_look.z, 0.0, 1.0)) + u_light * u_look.z * 0.5;
    color = vec4(metal * t.a, t.a) * u_look.w;
  } else if (u_kind == 3) { // 둥근 빛
    float glow = max(0.0, (exp(-u_look.y * r * r) - exp(-u_look.y)) / (1.0 - exp(-u_look.y)));
    color = vec4((u_light * glow + vec3(pow(glow, 5.0)) * u_look.z) * u_look.x, 0.0);
  } else { // 바깥으로 퍼지는 물결
    float turn = atan(c.y, c.x) / 6.28318;
    float rough = 0.35 + 1.1 * texture(u_noise, vec2(turn * 2.0, u_time * 0.12)).r * texture(u_noise, vec2(turn * 5.0 + 0.3, 0.4)).g * 1.6;
    float d = (r - 0.82) / u_look.y;
    float inner = 1.0 - smoothstep(0.7, 0.88, r); // 물결이 지나간 안쪽에 남는 옅은 빛
    float ring = exp(-d * d) + (0.35 * exp(-abs(d) * 0.45) + 0.12 * pow(clamp(r / 0.82, 0.0, 1.0), 5.0)) * inner;
    color = vec4(u_light * ring * rough * u_look.x * smoothstep(1.0, 0.92, r), 0.0);
  }
}`;

const SPARK_VS = `${HEAD}
layout(location = 0) in vec4 a_when; // 시작, 수명, 크기, 종류
layout(location = 1) in vec4 a_from;
layout(location = 2) in vec4 a_move;
uniform float u_time;
uniform float u_fall;
out vec2 v_at;
out float v_alpha;
out float v_long;
${PROJECT}
vec3 place(float t) {
  float dt = a_when.w > 2.5 ? mod(t - a_when.x, a_when.y) : max(t - a_when.x, 0.0);
  if (a_when.w < 0.5) { // 튀는 불꽃
    return a_from.xyz + a_move.xyz * (1.0 - exp(-a_move.w * dt)) / a_move.w - vec3(0.0, u_fall * dt * dt, 0.0);
  }
  if (a_when.w < 1.5) { // 소용돌이치며 모이는 빛: 반지름, 각도, 높이
    float k = clamp(dt / a_when.y, 0.0, 1.0);
    float m = pow(k, 1.8);
    float r = a_from.x * (1.0 - m) + 2.0;
    float turn = a_from.y + a_move.x * k + a_move.y * m;
    return vec3(cos(turn) * r, a_from.z * (1.0 - m) + sin(turn) * r * a_move.z, sin(turn) * r);
  }
  // 떠다니는 불티
  return a_from.xyz + vec3(sin(dt * a_move.w + a_from.w * 40.0) * a_move.x, a_move.y * dt, 0.0);
}
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float age = a_when.w > 2.5 ? mod(u_time - a_when.x, a_when.y) : u_time - a_when.x;
  float life = age / a_when.y;
  v_at = k;
  if (life <= 0.0 || life >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float size = a_when.z;
  if (a_when.w < 0.5) { v_alpha = pow(1.0 - life, 1.3); size *= 1.0 - 0.5 * life; }
  else if (a_when.w < 1.5) v_alpha = sin(3.14159 * min(1.0, life * 1.05));
  else v_alpha = sin(3.14159 * life) * (0.62 + 0.38 * sin(age * (3.0 + 5.0 * a_from.w) + a_from.w * 90.0));
  vec4 now = project(u_tilt * place(u_time));
  vec4 past = project(u_tilt * place(max(a_when.w > 2.5 ? 0.0 : a_when.x, u_time - 0.022)));
  vec2 a = now.xy / now.w * u_view * 0.5;
  vec2 b = past.xy / past.w * u_view * 0.5;
  vec2 way = a - b;
  float len = min(length(way), 90.0);
  vec2 dir = len > 0.4 ? way / max(length(way), 0.0001) : vec2(1.0, 0.0);
  float near = clamp(1.0 / now.w, 0.4, 2.6);
  float half_ = size * near;
  v_long = 1.0 + len * 0.5 / half_;
  vec2 spot = a - dir * len * 0.5 + dir * k.x * (half_ * v_long) + vec2(-dir.y, dir.x) * k.y * half_;
  v_alpha /= sqrt(v_long);
  gl_Position = vec4(spot / (u_view * 0.5), 0.0, 1.0);
}`;
const SPARK_FS = `${HEAD}
in vec2 v_at;
in float v_alpha;
in float v_long;
uniform vec3 u_light;
uniform float u_power;
out vec4 color;
void main() {
  vec2 p = vec2(max(abs(v_at.x) * v_long - (v_long - 1.0), 0.0), v_at.y);
  float d = dot(p, p);
  if (d > 1.0) discard;
  float soft = exp(-4.5 * d) - 0.011;
  float core = exp(-26.0 * d);
  color = vec4((u_light * soft * 0.75 + (u_light * 0.4 + 0.75) * core * 1.5) * v_alpha * u_power, 0.0);
}`;

// 마무리: 번지는 빛, 가운데에서 뻗는 빛, 연기, 밝기 다듬기
const SCREEN_VS = `${HEAD}
out vec2 v;
void main() {
  v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0);
}`;
const BRIGHT_FS = `${HEAD}
in vec2 v;
uniform sampler2D u_tex;
uniform vec2 u_step;
uniform float u_from;
out vec4 color;
vec3 take(vec2 at) {
  vec3 c = min(texture(u_tex, at).rgb, vec3(12.0));
  float top = max(c.r, max(c.g, c.b));
  float keep = clamp((top - u_from) / 0.5, 0.0, 1.0);
  return c * keep / (1.0 + top * 0.25);
}
void main() {
  color = vec4((take(v + u_step * vec2(-1.0, -1.0)) + take(v + u_step * vec2(1.0, -1.0)) + take(v + u_step * vec2(-1.0, 1.0)) + take(v + u_step)) * 0.25, 1.0);
}`;
const DOWN_FS = `${HEAD}
in vec2 v;
uniform sampler2D u_tex;
uniform vec2 u_step;
out vec4 color;
void main() {
  vec3 c = texture(u_tex, v).rgb * 4.0;
  c += texture(u_tex, v - u_step).rgb + texture(u_tex, v + u_step).rgb;
  c += texture(u_tex, v + vec2(u_step.x, -u_step.y)).rgb + texture(u_tex, v + vec2(-u_step.x, u_step.y)).rgb;
  color = vec4(c / 8.0, 1.0);
}`;
const UP_FS = `${HEAD}
in vec2 v;
uniform sampler2D u_tex;
uniform vec2 u_step;
uniform float u_power;
out vec4 color;
void main() {
  vec2 s = u_step;
  vec3 c = texture(u_tex, v + vec2(-s.x * 2.0, 0.0)).rgb + texture(u_tex, v + vec2(s.x * 2.0, 0.0)).rgb + texture(u_tex, v + vec2(0.0, -s.y * 2.0)).rgb + texture(u_tex, v + vec2(0.0, s.y * 2.0)).rgb;
  c += (texture(u_tex, v - s).rgb + texture(u_tex, v + s).rgb + texture(u_tex, v + vec2(s.x, -s.y)).rgb + texture(u_tex, v + vec2(-s.x, s.y)).rgb) * 2.0;
  color = vec4(c / 12.0 * u_power, 1.0);
}`;
const RAYS_FS = `${HEAD}
in vec2 v;
uniform sampler2D u_tex;
uniform vec2 u_heart;
uniform bool u_first;
out vec4 color;
const float RATIO = 0.9868; // 81번 거듭하면 가운데까지 거리의 34%
void main() {
  vec3 c = vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < 17; i++) {
    if (u_first && i > 8) break;
    float k = u_first ? float(i) * 9.0 : float(i) - 8.0;
    float w = u_first ? 1.0 - float(i) * 0.09 : 1.0 - abs(k) / 9.0;
    c += texture(u_tex, u_heart + (v - u_heart) * pow(RATIO, k)).rgb * w;
    sum += w;
  }
  color = vec4(c / sum, 1.0);
}`;
const FINAL_FS = `${HEAD}
in vec2 v;
uniform sampler2D u_tex;
uniform sampler2D u_bloom;
uniform sampler2D u_rays;
uniform sampler2D u_noise;
uniform vec2 u_view;
uniform vec2 u_heart;
uniform vec3 u_light;
uniform vec4 u_mix;  // 번지는 빛, 뻗는 빛, 연기, 전체 밝기
uniform vec3 u_wave; // 일렁임의 반지름, 두께, 세기 (CSS px)
uniform float u_time;
out vec4 color;
void main() {
  vec2 d = (v - u_heart) * u_view;
  float r = length(d);
  float q = (r - u_wave.x) / max(u_wave.y, 1.0);
  vec2 uv = v - d / max(r, 1.0) * exp(-q * q) * u_wave.z / u_view;
  vec4 scene = texture(u_tex, uv);
  float span = max(u_view.x, u_view.y);
  vec2 at = d / span;
  float n = texture(u_noise, at * 0.045 + vec2(u_time * 0.0012, -u_time * 0.0026)).r * 0.6
    + texture(u_noise, at * 0.1 + vec2(-u_time * 0.0022, -u_time * 0.004)).g * 0.27
    + texture(u_noise, at * 0.23 - vec2(0.0, u_time * 0.007)).b * 0.13;
  float near = exp(-dot(at, at) * 9.0);
  vec3 back = vec3(0.021, 0.022, 0.026) * (0.35 + 0.9 * near) + u_light * smoothstep(0.3, 0.8, n) * near * u_mix.z;
  vec3 c = scene.rgb + back * (1.0 - scene.a);
  c += texture(u_bloom, uv).rgb * u_mix.x;
  c += texture(u_rays, v).rgb * u_mix.y * (0.55 + 0.45 * n);
  c *= u_mix.w * (1.0 - 0.42 * smoothstep(0.35, 0.95, length((v - 0.5) * vec2(1.0, 0.92)) * 1.25));
  float top = max(c.r, max(c.g, c.b));
  c = mix(c, vec3(top), 0.75 * smoothstep(1.0, 4.5, top)); // 아주 밝은 곳은 하얗게
  c = mix(c, 0.72 + 0.28 * (1.0 - exp(-(c - 0.72) / 0.28)), step(0.72, c));
  float dust = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  color = vec4(c + (dust - 0.5) / 255.0, 1.0);
}`;

/* ───────────────────────── 장면 ───────────────────────── */

const LAYERS = 13; // 조각의 두께를 이루는 얇은 판의 수

export class Forge {
  /** WebGL2를 쓸 수 없는 기기에서는 null을 돌려줍니다. (그때는 부드럽게 바뀌는 간단한 장면을 보여 줘요) */
  static async create(...args) {
    let forge = null;
    try {
      forge = new Forge(...args);
      await forge.warm();
      return forge;
    } catch (error) {
      forge?.stop();
      console.warn('3D 장면을 켤 수 없어 간단한 장면으로 보여 줘요.', error);
      return null;
    }
  }

  constructor(canvas, stage, { from, to, oldImage, newImage }) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('WebGL2 없음');
    Object.assign(this, { canvas, stage, gl, to, look: LOOKS[to.group] ?? LOOKS.부사관, quality: 1, took: [] });
    // 그래픽 카드 없이 계산으로만 그리는 컴퓨터에서는 처음부터 작게 그립니다.
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (/swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) this.quality = 0.36;
    // 밝은 빛을 넉넉하게 담을 수 있는 화면이 있으면 쓰고, 없으면 보통 화면으로
    this.wideColor = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

    this.programs = {
      piece: this.program(PIECE_VS, PIECE_FS),
      plate: this.program(PLATE_VS, PLATE_FS),
      spark: this.program(SPARK_VS, SPARK_FS),
      bright: this.program(SCREEN_VS, BRIGHT_FS),
      down: this.program(SCREEN_VS, DOWN_FS),
      up: this.program(SCREEN_VS, UP_FS),
      rays: this.program(SCREEN_VS, RAYS_FS),
      final: this.program(SCREEN_VS, FINAL_FS),
    }; // 다 되었는지는 맨 나중에 확인해요. 그동안 그래픽 카드가 여덟 개를 함께 준비합니다.
    this.noise = this.makeNoise();
    this.blade = this.texture(drawBlade(this.look.metal));
    this.bar = to.wide ? this.texture(drawBar(this.look.metal)) : null;
    this.empty = gl.createVertexArray();

    this.measure();
    this.before = this.insignia(oldImage, from, true);
    this.after = this.insignia(newImage, to, false);
    this.sparks = this.makeSparks();
    this.order = [];
    for (const item of Object.values(this.programs)) this.locate(item);
    this.resize();
  }

  /* ── 준비 ── */

  program(vertex, fragment) {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return { program, at: {} };
  }

  locate({ program, at }) {
    const { gl } = this;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const why = [gl.getProgramInfoLog(program), ...(gl.getAttachedShaders(program) ?? []).map((shader) => gl.getShaderInfoLog(shader))];
      throw new Error(why.filter(Boolean).join('\n') || '셰이더를 준비하지 못했어요.');
    }
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
      const { name } = gl.getActiveUniform(program, i);
      at[name] = gl.getUniformLocation(program, name);
    }
  }

  texture(source) {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  makeNoise() {
    const { gl } = this;
    const data = new Uint8Array(128 * 128 * 4).map(() => Math.random() * 256);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    // 작은 모눈의 무작위 값을 부드럽게 이어 연기처럼 씁니다.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return texture;
  }

  insignia(image, rank, old) {
    const { gl } = this;
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    // 금은 네 번에 걸쳐 번집니다. 부딪힌 자리에서 가까운 곳부터.
    const hits = [[-0.22, 0.2, 0.3], [0.26, -0.12, 0.42], [-0.1, -0.24, 0.7], [0.05, 0.1, 9]].map(([x, y, reach], i) => ({
      x: x * w, y: y * h, reach: reach * Math.max(w, h), at: TIMES.cracks[i],
    }));
    const crackAt = (x, y) => {
      const hit = hits.find((e) => Math.hypot(x - e.x, y - e.y) < e.reach);
      return hit.at + (Math.hypot(x - hit.x, y - hit.y) / Math.max(w, h)) * 0.16;
    };
    const parts = shatter(image, (this.size * 0.1) / this.fit(image, rank), rank.wide ? [68, 92] : [26, 84], old ? crackAt : () => 0);

    // 가장자리의 빛과 그림자가 잘리지 않게 여백을 두고 옮겨 그린 그림
    const pad = Math.ceil(Math.max(w, h) * 1.36);
    const [canvas, g] = makeCanvas(pad, pad);
    g.drawImage(image, (pad - w) / 2, (pad - h) / 2);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, parts.vertices, gl.STATIC_DRAW);
    [0, 8, 16].forEach((offset, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 24, offset);
    });
    gl.bindVertexArray(null);

    const beats = old ? null : dockOrder(rank, parts);
    const far = Math.hypot(w, h) / 2;
    parts.pieces.forEach((p, i) => {
      const way = Math.atan2(p.y + between(-0.15, 0.15) * h, p.x + between(-0.15, 0.15) * w);
      const throwing = between(0.5, 1.35) * (0.75 + (0.5 * Math.hypot(p.x, p.y)) / far);
      Object.assign(p, {
        axis: randomAxis(),
        spin: between(3.5, 9) * (Math.random() < 0.5 ? -1 : 1),
        // 부서진 뒤 도착할 자리 (계급장 크기를 1로 본 값)
        x1: Math.cos(way) * throwing,
        y1: Math.sin(way) * throwing * 0.72 + between(-0.1, 0.1),
        z1: between(-1.05, 1.05),
        late: Math.random(),
        shake: between(0, TAU),
        dock: beats ? TIMES.docks[beats[i]] + between(-0.028, 0.004) : 0,
        orbit: [between(0.62, 1.35), between(0, TAU), between(-0.62, 0.62)],
        pos: new Float32Array(3),
        turn: new Float32Array(9),
      });
    });
    return { ...parts, image, rank, pad, vao, texture: this.texture(canvas) };
  }

  /** 불꽃·불티: 언제 어디에서 튀는지만 정해 두면, 움직임은 그래픽 카드가 계산합니다. */
  makeSparks() {
    const { gl } = this;
    const list = [];
    // kind 0 튀는 불꽃, 1 모이는 빛, 2 불티, 3 계속 떠다니는 빛 (길이 단위: 계급장 크기 = 1)
    const add = (at, life, size, kind, from, move) => list.push(at, life, size, kind, ...from, ...move);
    const spray = (at, count, spot, speed, { life = [0.3, 0.9], size = [0.9, 2], up = 0, drag = [2.2, 5] } = {}) => {
      for (let i = 0; i < count; i += 1) {
        const [x, y, z] = randomAxis();
        const v = between(...speed);
        add(at + between(0, 0.03), between(...life), between(...size), 0, [...spot(), Math.random()], [x * v, y * v + up, z * v * 0.8, between(...drag)]);
      }
    };
    const unit = Math.max(this.after.w, this.after.h);
    const oldUnit = Math.max(this.before.w, this.before.h);
    const inside = (set, scale) => () => {
      const p = set[Math.floor(Math.random() * set.length)];
      return [p.x / scale, p.y / scale, 0.02];
    };
    TIMES.cracks.forEach((at, i) => spray(at, 14 + i * 12, inside(this.before.pieces, oldUnit), [0.4, 1.9 + i * 0.5]));
    spray(TIMES.burst, 260, inside(this.before.pieces, oldUnit), [0.8, 7], { life: [0.4, 1.5], size: [0.8, 2.3], drag: [2.5, 5.5] });
    for (let i = 0; i < 400; i += 1) {
      const at = between(TIMES.burst + 0.05, TIMES.ignite - 0.75);
      const life = Math.min(between(0.8, 1.7), TIMES.ignite - 0.05 - at);
      add(at, life, between(0.7, 1.9), 1, [between(0.9, 2.7), between(0, TAU), between(-1, 1), Math.random()], [between(0.6, 1.6), between(2.2, 5), between(-0.28, 0.28), 0]);
    }
    TIMES.docks.forEach((at, i) => {
      const group = this.after.pieces.filter((p) => Math.abs(p.dock - at) < 0.04);
      if (group.length) spray(at, 46 + i * 12, inside(group, unit), [0.7, 4.6], { life: [0.25, 0.85], up: 0.4 });
    });
    // 완성되기 직전, 사방의 빛이 한 점으로
    for (let i = 0; i < 130; i += 1) add(TIMES.ignite - 0.36 + between(0, 0.1), 0.26, between(0.9, 2.2), 1, [between(1, 3.4), between(0, TAU), between(-1.4, 1.4), Math.random()], [0.2, 0.5, between(-0.4, 0.4), 0]);
    spray(TIMES.ignite, 420, inside(this.after.pieces, unit), [1, 10], { life: [0.5, 2.1], size: [0.9, 2.7], drag: [2, 5], up: 0.3 });
    spray(TIMES.title, 90, () => [between(-1.5, 1.5), -0.9, 0], [0.3, 2.2], { life: [0.4, 1.2], up: 0.3 });
    for (let i = 0; i < 150; i += 1) add(TIMES.ignite + between(0, 2.4), between(2.4, 6), between(1, 2.6), 2, [between(-2.6, 2.6), between(-1.5, 0.7), between(-0.8, 0.8), Math.random()], [between(0.02, 0.12), between(0.06, 0.26), 0, between(0.5, 1.6)]);
    for (let i = 0; i < 90; i += 1) add(between(-8, 0), between(5, 10), between(0.8, 2.2), 3, [between(-3, 3), between(-1.9, 1), between(-0.9, 0.9), Math.random()], [between(0.02, 0.12), between(0.05, 0.17), 0, between(0.4, 1.2)]);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    this.sparkUnits = new Float32Array(list);
    gl.bufferData(gl.ARRAY_BUFFER, this.sparkUnits.byteLength, gl.DYNAMIC_DRAW);
    [0, 16, 32].forEach((offset, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, offset);
      gl.vertexAttribDivisor(i, 1);
    });
    gl.bindVertexArray(null);
    const buffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    return { vao, buffer, count: list.length / 12 };
  }

  /** 화면 크기가 바뀔 때마다 계급장의 크기와 그릴 화면을 다시 맞춥니다. */
  resize() {
    const { gl, canvas } = this;
    this.w = canvas.clientWidth || 1;
    this.h = canvas.clientHeight || 1;
    const sharp = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / (this.w * this.h))) * this.quality;
    canvas.width = Math.round(this.w * sharp);
    canvas.height = Math.round(this.h * sharp);

    this.measure();
    this.before.scale = this.fit(this.before.image, this.before.rank);
    this.after.scale = this.fit(this.after.image, this.after.rank);
    this.eye = this.size * 4.2;

    // 불꽃의 길이 단위를 화면 px로
    const units = this.sparkUnits.slice();
    const s = this.size;
    const grain = clamp(s / 230, 0.62, 1.25);
    for (let i = 0; i < units.length; i += 12) {
      const kind = units[i + 3];
      units[i + 2] *= 1.9 * grain;
      if (kind === 1) {
        units[i + 4] *= s;
        units[i + 6] *= s;
      } else {
        for (let k = 4; k < 7; k += 1) units[i + k] *= s;
        for (let k = 8; k < 11; k += 1) units[i + k] *= s;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparks.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, units);

    for (const target of this.targets ?? []) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.frame);
    }
    const share = (part) => [Math.max(2, Math.round(canvas.width / part)), Math.max(2, Math.round(canvas.height / part))];
    this.scene = this.target(...share(1));
    this.blur = [2, 4, 8, 16, 32].map((part) => this.target(...share(part)));
    this.ray = [this.target(...share(4)), this.target(...share(4))];
    this.targets = [this.scene, ...this.blur, ...this.ray];
  }

  /** 계급장이 놓일 자리와 장면의 기준 길이 */
  measure() {
    const box = this.stage.getBoundingClientRect();
    this.box = box;
    this.home = [box.left + box.width / 2, box.top + box.height / 2];
    this.size = Math.max(40, Math.min(box.width * 0.36, box.height * 0.68));
  }

  /** 그림 1px을 화면에서 몇 px로 그릴지 */
  fit(image, rank) {
    return Math.min((this.box.width * (rank.wide ? 0.66 : 0.36)) / image.naturalWidth, (this.box.height * 0.68) / image.naturalHeight);
  }

  target(width, height) {
    const { gl } = this;
    const texture = gl.createTexture();
    const frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    const attach = () => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (this.wideColor) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      attach();
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.wideColor = false;
    }
    if (!this.wideColor) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      attach();
    }
    return { texture, frame, width, height };
  }

  /* ── 재생 ── */

  /** 소리가 시작되기 전에 장면마다 한 번씩 미리 그려 봅니다. 처음 그릴 때의 멈칫거림을 없애 줘요. (화면에는 마지막 그림만 보여요) */
  async warm() {
    const { gl } = this;
    for (const t of [1.2, 1.6, 3.5, TIMES.ignite + 0.3, TIMES.title + 0.2, 0]) this.draw(t);
    // 그래픽 카드가 다 그릴 때까지 기다립니다. (아무리 길어도 1.5초)
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let i = 0; i < 60 && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED; i += 1) await wait(25);
    if (gl.getError() || gl.isContextLost()) throw new Error('그래픽 카드가 장면을 그리지 못했어요.');
  }

  play(startAt) {
    const loop = (now) => {
      const t = (now - startAt) / 1000;
      // 버거워하던 기기는 움직임이 끝나면, 그 밖의 기기는 오래 켜 두면 한 장을 또렷하게 그려 두고 쉽니다.
      const rest = t > (this.quality < 0.6 ? TIMES.title + 2.6 : 240);
      if (rest) {
        this.still = t;
        this.quality = 1;
        this.resize();
      } else {
        this.frame = requestAnimationFrame(loop);
        this.pace(now);
      }
      this.draw(t);
    };
    this.onResize = () => {
      this.resize();
      if (this.still) this.draw(this.still);
    };
    window.addEventListener('resize', this.onResize);
    this.draw((performance.now() - startAt) / 1000);
    this.frame = requestAnimationFrame(loop);
  }

  /** 버거워하는 기기에서는 그림을 작게 그려 부드러움을 지킵니다. 줄여도 나아지지 않으면 되돌려요. */
  pace(now) {
    const took = now - (this.last ?? now);
    this.last = now;
    if (this.steady || took <= 0) return;
    this.took.push(took);
    if (this.took.length < 14 && (this.took.length < 3 || this.took.reduce((sum, v) => sum + v, 0) < 260)) return;
    const usual = this.took.sort((a, b) => a - b)[this.took.length >> 1]; // 한 번 멈칫한 것은 치지 않도록 가운데 값으로
    this.took = [];
    if (this.tried && usual > this.tried.usual * 0.87) {
      this.quality = this.tried.quality; // 원래 초당 30장만 그리는 기기 등
      this.steady = true;
      this.resize();
    } else if (usual > 23 && this.quality > 0.33) {
      this.tried = { usual, quality: this.quality };
      this.quality = Math.max(0.33, this.quality * clamp(Math.sqrt(19 / usual), 0.45, 0.8));
      this.resize();
    } else {
      this.tried = null;
    }
  }

  stop() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.onResize);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext(); // 그래픽 메모리 돌려주기
  }

  /* ── 한 장면 그리기 ── */

  draw(t) {
    const { gl, size } = this;
    if (gl.isContextLost()) return;
    const T = TIMES;
    const after = t - T.ignite;

    // 화면 가운데에서 벌어지다가, 이름이 나올 때 제자리로 비켜 줍니다.
    const settle = smooth(T.ignite + 0.12, T.title - 0.05, t);
    const hit = (at, power, speed = 13) => pulse(t, at, speed) * power;
    const shake = T.cracks.reduce((sum, at, i) => sum + hit(at, 1.2 + i * 0.9, 16), 0) + hit(T.burst, 8, 7) + T.docks.reduce((sum, at, i) => sum + hit(at, 2.6 + i * 0.6, 14), 0) + hit(T.ignite, 13, 6) + hit(T.wings, 4, 9) + hit(T.title, 7, 8);
    const quake = (shake * size) / 260;
    const x = mix(this.w / 2, this.home[0], settle) + Math.sin(t * 71) * quake;
    const y = mix(this.h / 2, this.home[1], settle) + Math.cos(t * 83) * quake;
    const close = 1 + 0.32 * (1 - smooth(T.ignite + 0.1, T.wings + 0.5, t));
    const zoom = close * mix(0.95, 1.06, smooth(0, T.ignite, t)) + (after > 0 ? -0.06 * (1 - Math.exp(-after * 5)) + 0.12 * Math.exp(-after * 7) : 0) + T.docks.reduce((sum, at) => sum + hit(at, 0.012), 0);
    this.x = x;
    this.y = y;
    this.zoom = zoom;

    const calm = smooth(T.title, T.title + 1.6, t);
    const swing = mix(0.1, 0.17, calm);
    this.tilt = this.tilt ?? new Float32Array(9);
    const a = turnAround([0, 1, 0], swing * Math.sin(t * 0.95 + 0.6), []);
    const b = turnAround([1, 0, 0], swing * 0.45 * Math.sin(t * 0.7 + 1.9), []);
    for (let c = 0; c < 3; c += 1) for (let r = 0; r < 3; r += 1) this.tilt[c * 3 + r] = b[r] * a[c * 3] + b[3 + r] * a[c * 3 + 1] + b[6 + r] * a[c * 3 + 2];

    // 완성되기 직전, 숨을 들이쉬듯 어두워졌다가
    const breath = smooth(T.ignite - 0.13, T.ignite - 0.04, t) * (after < 0 ? 1 : 0);
    const flash = pulse(t, T.ignite, 3.4);
    const dockGlow = T.docks.reduce((sum, at) => sum + hit(at, 1, 6), 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.frame);
    gl.viewport(0, 0, this.scene.width, this.scene.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 가운데의 빛
    const core = 0.1 * smooth(0, 1, t) + T.cracks.reduce((sum, at) => sum + hit(at, 0.1, 5), 0) + 0.62 * smooth(T.burst - 0.05, T.docks[0], t) * (after < 0 ? 1 : 0) + hit(T.burst, 0.75, 4.5) + dockGlow * 0.16;
    const light = core * (1 - 0.86 * breath) * (after < 0 ? 1 : 0) + (after < 0 ? 0 : 0.8 * flash + 0.3 * (1 - Math.exp(-after * 2)) + 0.03 * Math.sin(t * 1.5) + hit(T.wings, 0.3, 4) + hit(T.title, 0.35, 3));
    const spread = size * (after < 0 ? mix(3.2, 4.4, smooth(T.burst, T.ignite, t)) * (1 - 0.72 * breath) : 4.4 + 4.6 * flash);
    this.plate(3, { box: [-spread / 2, -spread / 2, spread, spread], pos: [0, 0, -size * 0.35], look: [light * 0.62, 6.5, after < 0 ? 0.5 * smooth(1.6, 2.6, t) : 0.7 * flash, 0] });

    if (t < T.ignite) this.drawForging(t, breath);
    else this.drawFinished(t, after);
    this.drawWaves(t);
    this.drawSparks(t, 1 - 0.5 * breath);

    // 마무리
    const rays = 0.18 + T.cracks.reduce((sum, at, i) => sum + (t >= at ? 0.1 + 0.06 * i : 0), 0) * (t < T.burst ? 1 : 0) + hit(T.burst, 1.2, 3) + 0.42 * smooth(T.burst, T.docks[0], t) * (after < 0 ? 1 : 0) + dockGlow * 0.3 + 1.5 * flash + hit(T.wings, 0.4, 4);
    const haze = 0.03 + 0.05 * smooth(0.3, T.burst, t) + hit(T.burst, 0.22, 2) + 0.12 * smooth(T.burst, T.docks[0], t) + 0.3 * flash;
    const wave = [[T.burst, 1, 1.7], [T.ignite, 1.7, 2.5], [T.title, 0.5, 2]].reduce((best, [at, power, speed]) => (t >= at ? [size * (0.3 + (t - at) * speed * 2.2), size * 0.16, power * size * 0.075 * Math.exp(-(t - at) * 4.2)] : best), [0, 1, 0]);
    this.finish(t, [0.5 * (1 - 0.5 * breath), rays * (1 - 0.6 * breath), haze * (1 - 0.8 * breath), smooth(-0.05, 0.4, t) * (1 - 0.62 * breath)], wave);
  }

  /** 금이 가고 → 부서지고 → 녹아 돌다가 → 새 조각이 되어 맞물리는 부분 */
  drawForging(t, breath) {
    const { size, before, after } = this;
    const T = TIMES;
    const loose = t - T.burst;
    this.order.length = 0;

    // 빛으로 먼저 그려지는 새 계급장의 모습
    const shape = smooth(2.2, 2.75, t);
    const quad = (set, grow = 1) => { const side = set.pad * set.scale * grow; return [-side / 2, -side / 2, side, side]; };
    if (shape > 0) this.plate(1, { texture: after.texture, box: quad(after, mix(1.35, 1, shape ** 0.6)), pos: [0, 0, -size * 0.05], look: [shape * (0.85 + T.docks.reduce((sum, at) => sum + pulse(t, at, 7) * 0.8, 0)) * (1 - 0.75 * breath), 0.05 * shape, 0, 0] });

    // 소용돌이: 점점 빨라집니다.
    const u = Math.max(0, loose - 0.08);
    const turned = 1.0 * u + 1.05 * u * u;
    const pull = 1 - 0.3 * smooth(1.9, 3.4, t);

    if (t < 2.62) {
      const gap = T.cracks.reduce((sum, at, i) => sum + (t < at ? 0 : [0.004, 0.009, 0.016, 0.03][i] * (1 - Math.exp(-(t - at) * 20))), 0);
      const jolt = T.cracks.reduce((sum, at, i) => sum + pulse(t, at, 15) * Math.sin((t - at) * 80) * (0.006 + 0.005 * i), 0);
      const tremble = smooth(0.8, T.burst, t) * size * 0.012 * (loose < 0 ? 1 : 0);
      const thrown = loose > 0 ? 1 - Math.exp(-loose * 4.4) : 0;
      const old = size;
      for (const p of before.pieces) {
        const start = 2.02 + p.late * 0.3;
        const melt = smooth(start - 0.55, start, t);
        const shrink = 1 - smooth(start, start + 0.3, t);
        if (shrink <= 0) continue;
        let px = p.x * before.scale * (1 + gap + jolt) + Math.sin(t * 90 + p.shake) * tremble;
        let py = p.y * before.scale * (1 + gap + jolt) + Math.cos(t * 97 + p.shake) * tremble;
        let pz = gap * size * 1.4 * (p.z1 + 0.4);
        if (thrown) {
          px += p.x1 * old * thrown;
          py += p.y1 * old * thrown + size * 0.03 * Math.sin(t * 2 + p.shake) * thrown;
          pz += p.z1 * old * thrown;
          const c = Math.cos(turned);
          const s = Math.sin(turned);
          [px, pz] = [(px * c + pz * s) * mix(1, pull, thrown), (pz * c - px * s) * mix(1, pull, thrown)];
        }
        p.pos[0] = px;
        p.pos[1] = py;
        p.pos[2] = pz;
        // 터지는 순간 빠르게 돌다가 느려집니다.
        const angle = loose > 0 ? p.spin * (0.32 * loose + 0.42 * (1 - Math.exp(-loose * 3.6))) : (gap + jolt) * p.spin * 0.35;
        turnAround(p.axis, angle, p.turn);
        const veins = loose < 0 ? 0.5 + 0.5 * smooth(0.7, T.burst, t) + T.cracks.reduce((sum, at) => sum + pulse(t, at, 9) * 0.6, 0) : 0.9 * Math.exp(-loose * 1.1) + 0.35;
        const state = [melt * 0.62 + pulse(t, T.burst, 7) * 0.34, veins, loose > 0 ? 1 : 0, clamp(shrink * 4)];
        if (loose > 0) this.order.push({ set: before, piece: p, z: pz, scale: before.scale * shrink, state });
        else this.lay(before, p, state);
      }
    }

    if (t > 2) {
      for (const p of after.pieces) {
        const born = 2.02 + p.late * 0.36;
        const grown = smooth(born, born + 0.34, t);
        if (grown <= 0) continue;
        const hx = p.x * after.scale;
        const hy = p.y * after.scale;
        const left = p.dock - t;
        const landed = left <= 0;
        // 궤도 위의 자리
        const angle = p.orbit[1] + turned;
        const r = p.orbit[0] * size * pull;
        const ox = Math.cos(angle) * r;
        const oy = (p.orbit[2] + 0.05 * Math.sin(t * 2 + p.shake)) * size;
        const oz = Math.sin(angle) * r;
        // 제자리 앞으로 날아와(come) 내리꽂힙니다(slam).
        const k = clamp(1 - left / 0.5);
        const come = smooth(0, 0.74, k);
        const slam = clamp((k - 0.66) / 0.34) ** 2.4;
        const lift = size * 0.62;
        p.pos[0] = landed ? hx : mix(ox, hx, come);
        p.pos[1] = landed ? hy : mix(oy, hy, come);
        p.pos[2] = landed ? -Math.exp(left * 16) * Math.sin(-left * 46) * size * 0.03 : mix(oz, lift, come) * (1 - slam);
        turnAround(p.axis, landed ? 0 : p.spin * 0.62 * left * (1 - 0.35 * come), p.turn);
        const heat = landed ? 0.62 * Math.exp(left * 6.5) + 0.03 : mix(0.8, 0.1, smooth(born + 0.15, born + 0.75, t)) + 0.25 * k ** 3;
        const seams = landed ? 0.42 + 0.9 * Math.exp(left * 6) + 0.4 * smooth(T.docks[5], T.ignite, t) : 0.62;
        const state = [heat, seams, landed ? 0 : 1, clamp(grown * 3)];
        if (landed) this.lay(after, p, state);
        else this.order.push({ set: after, piece: p, z: p.pos[2], scale: after.scale * mix(0.3, 1, grown), state });
      }
    }
    this.order.sort((a, b) => a.z - b.z); // 멀리 있는 조각부터
    // 금이 갈수록 겉은 어두워지고, 속에서 새는 빛이 도드라집니다.
    this.drawPieces(t, t < T.burst ? mix(0.92, 0.55, smooth(0.3, 1.25, t)) : 0.86);
  }

  /** 나란히 붙어 있는 조각: 옆면을 모두 먼저, 앞면을 모두 나중에 그려야 이음매가 깨끗해요. */
  lay(set, piece, state) {
    this.order.push({ set, piece, z: -1, scale: set.scale, state, part: 'body' }, { set, piece, z: 0, scale: set.scale, state, part: 'face' });
  }

  /** 완성된 뒤: 하얗게 달았던 쇠가 식고, 날개가 펼쳐집니다. */
  drawFinished(t, after) {
    const set = this.after;
    const { size } = this;
    this.drawWings(t);
    const side = set.pad * set.scale;
    this.plate(0, { texture: set.texture, box: [-side / 2 + size * 0.012, -side / 2 - size * 0.05, side, side], pos: [0, 0, -size * 0.06], look: [0.85 * smooth(0.1, 0.8, after), 0, 0, 0] });
    const heat = 1.15 * Math.exp(-after * 2.9);
    const seams = 1.5 * Math.exp(-after * 3.4);
    this.order.length = 0;
    this.order.push({ set, piece: set.whole, scale: set.scale, state: [heat, 0, 0, 1] });
    if (seams > 0.02) {
      for (const p of set.pieces) {
        p.pos.set([p.x * set.scale, p.y * set.scale, 0]);
        this.order.push({ set, piece: p, scale: set.scale, state: [heat, seams, 0, 1], part: 'face' });
      }
    }
    this.drawPieces(t, 1.04, true);
  }

  drawPieces(t, dim, flat = false) {
    const { gl } = this;
    const { at } = this.use('piece');
    gl.uniform1f(at.u_time, t);
    gl.uniform1f(at.u_dim, dim);
    gl.uniform1f(at.u_fine, clamp(235 / this.size, 0.75, 2.4));
    gl.uniform1i(at.u_tex, 0);
    gl.uniform1i(at.u_noise, 1);
    this.bind(1, this.noise);
    let current = null;
    for (const { set, piece, scale, state, part } of this.order) {
      if (set !== current) {
        current = set;
        gl.bindVertexArray(set.vao);
        this.bind(0, set.texture);
      }
      gl.uniform3fv(at.u_pos, piece.pos);
      gl.uniformMatrix3fv(at.u_turn, false, flat ? FLAT : piece.turn);
      gl.uniform4f(at.u_form, scale, this.size * 0.045, LAYERS, set.pad);
      gl.uniform4fv(at.u_state, state);
      gl.uniform1f(at.u_skip, part === 'face' ? LAYERS - 1 : 0);
      gl.drawArraysInstanced(gl.TRIANGLES, piece.first, piece.count, part === 'face' ? 1 : part === 'body' ? LAYERS - 1 : LAYERS);
    }
    gl.bindVertexArray(null);
  }

  drawWings(t) {
    const { size, box, after, to } = this;
    const [count, crown] = FEATHERS[to.id] ?? [3, 0];
    const half = Math.min((after.w * after.scale) / 2, box.width * 0.33);
    const steepest = [0, 30, 30, 39, 44, 46, 45][count]; // 깃이 많을수록 위로 활짝
    const root = to.wide ? half * 0.84 : Math.min(half, size * 0.5) * 0.42;
    const room = this.home[1] - 20; // 화면 위쪽에 닿지 않게
    const longest = Math.min(box.height * 0.82, (box.width / 2 - root) / 0.88, room / Math.sin((steepest * Math.PI) / 180), room / 0.76);
    const start = TIMES.wings;
    const one = ({ angle, length, order, x = root, y, z, side, bright = 1, wide = 0.25 }) => {
      const since = t - start - order * 0.052;
      if (since <= 0) return;
      // 접혀 있던 깃이 펼쳐지며 살짝 지나쳤다가 돌아옵니다.
      const spring = Math.exp(-since * 7.5) * Math.cos(since * 13);
      const now = angle - spring * 78;
      const reach = length * (1 - 0.72 * Math.exp(-since * 9));
      const rad = (now * Math.PI) / 180;
      const turn = turnAround([0, 0, 1], side < 0 ? Math.PI - rad : rad, []);
      if (side < 0) for (let i = 3; i < 6; i += 1) turn[i] *= -1; // 왼쪽 깃은 거울처럼 뒤집어 윗면이 밝게
      const width = length * wide;
      const glint = since < 1.1 ? since * 1.9 - 0.35 : ((t * 0.26 + order * 0.045) % 2.6) * 1.4 - 0.3;
      this.plate(2, {
        texture: this.blade,
        box: [0, -width * 0.41, reach, width],
        pos: [x * side, y, z],
        turn,
        look: [mix(0.84, 1.04, Math.sin(rad) * 0.5 + 0.5) * bright, glint, 1.1 * Math.exp(-since * 3.6), clamp(since * 9)],
      });
    };
    // 왕관: 계급장 뒤에서 위로 솟는 깃
    for (let i = 0; i < crown; i += 1) {
      const lean = i - (crown - 1) / 2;
      one({ angle: 90 - lean * (to.wide ? 10 : 14), length: longest * (0.72 - Math.abs(lean) * 0.1), order: Math.abs(lean) + 1, x: lean * size * (to.wide ? 0.2 : 0.08), y: 0, z: -size * 0.26 - Math.abs(lean) * 2, side: 1, wide: 0.27 });
    }
    if (this.bar) {
      const since = t - start + 0.06;
      if (since > 0) {
        const long = half * 2.14 * (1 - Math.exp(-since * 9));
        const tall = after.h * after.scale * 0.5;
        this.plate(2, { texture: this.bar, box: [-long / 2, -tall * 0.62, long, tall], pos: [0, 0, -size * 0.075], look: [1, ((t * 0.26) % 2.6) * 1.4 - 0.3, 1.1 * Math.exp(-since * 3.6), clamp(since * 9)] });
      }
    }
    // 날개: 어두운 속깃을 먼저 깔고, 그 위에 밝은 겉깃을 얹습니다.
    const spot = (k) => ({
      angle: mix(steepest, -10, clamp(k) ** 0.92),
      length: longest * (1 - 0.5 * clamp(k) ** 1.25),
      y: -size * (0.02 + k * 0.13),
    });
    const steps = Math.max(1, count - 1);
    for (const side of [-1, 1]) {
      for (let j = count - 2; j >= 0; j -= 1) {
        const inner = spot((j + 0.5) / steps);
        one({ ...inner, length: inner.length * 0.68, order: j + 0.6, z: -size * 0.2 - (count - j) * 1.5, side, bright: 0.52, wide: 0.34 });
      }
      for (let j = count - 1; j >= 0; j -= 1) one({ ...spot(j / steps), order: j, z: -size * 0.1 - (count - j) * 2, side });
    }
  }

  drawWaves(t) {
    const { size } = this;
    const lying = turnAround([1, 0, 0], -1.2, []);
    for (const [at, power, speed, far, turn] of [
      [TIMES.burst, 0.3, 2.6, 5.4, lying], [TIMES.ignite, 0.62, 2.1, 8.5, lying], [TIMES.title, 0.2, 2.4, 7, lying],
    ]) {
      const k = t - at;
      if (k <= 0 || k > 2.2) continue;
      const side = size * (0.5 + far * (1 - Math.exp(-k * speed)));
      this.plate(4, { box: [-side / 2, -side / 2, side, side], pos: [0, -size * 0.12, 0], turn, look: [power * Math.exp(-k * 3.1), 0.07 + 0.09 * k, 0, 0] });
    }
  }

  drawSparks(t, power) {
    const { gl } = this;
    const { at } = this.use('spark');
    gl.uniform1f(at.u_time, t);
    gl.uniform1f(at.u_fall, this.size * 0.42);
    gl.uniform1f(at.u_power, power * 1.25);
    gl.bindVertexArray(this.sparks.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.sparks.count);
    gl.bindVertexArray(null);
  }

  /* ── 그리기 도우미 ── */

  use(name) {
    const { gl } = this;
    const { program, at } = this.programs[name];
    gl.useProgram(program);
    if (at.u_cam) gl.uniform4f(at.u_cam, this.x, this.y, this.eye, this.zoom);
    if (at.u_view) gl.uniform2f(at.u_view, this.w, this.h);
    if (at.u_tilt) gl.uniformMatrix3fv(at.u_tilt, false, this.tilt);
    if (at.u_light) gl.uniform3fv(at.u_light, this.look.light);
    return this.programs[name];
  }

  bind(slot, texture) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  plate(kind, { texture = this.noise, box, pos, turn = FLAT, look }) {
    const { gl } = this;
    const { at } = this.use('plate');
    this.bind(0, texture);
    this.bind(1, this.noise);
    gl.uniform1i(at.u_tex, 0);
    gl.uniform1i(at.u_noise, 1);
    gl.uniform1i(at.u_kind, kind);
    gl.uniform1f(at.u_time, performance.now() / 1000);
    gl.uniform4fv(at.u_box, box);
    gl.uniform3fv(at.u_pos, pos);
    gl.uniformMatrix3fv(at.u_turn, false, turn);
    gl.uniform4fv(at.u_look, look);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** 화면 전체에 한 번 그리기 */
  pass(name, target, source, set = () => {}) {
    const { gl } = this;
    const { at } = this.use(name);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null);
    gl.viewport(0, 0, target?.width ?? this.canvas.width, target?.height ?? this.canvas.height);
    this.bind(0, source.texture);
    gl.uniform1i(at.u_tex, 0);
    if (at.u_step) gl.uniform2f(at.u_step, 0.5 / source.width, 0.5 / source.height);
    set(at);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  finish(t, mixing, wave) {
    const { gl, blur, ray } = this;
    const heart = [this.x / this.w, 1 - this.y / this.h];
    gl.disable(gl.BLEND);
    this.pass('bright', blur[0], this.scene, (at) => gl.uniform1f(at.u_from, this.wideColor ? 1.02 : 0.86));
    for (let i = 1; i < blur.length; i += 1) this.pass('down', blur[i], blur[i - 1]);
    const streak = (first) => (at) => {
      gl.uniform2fv(at.u_heart, heart);
      gl.uniform1i(at.u_first, first);
    };
    this.pass('rays', ray[0], blur[1], streak(1));
    this.pass('rays', ray[1], ray[0], streak(0));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = blur.length - 1; i > 0; i -= 1) this.pass('up', blur[i - 1], blur[i], (at) => gl.uniform1f(at.u_power, 0.82));
    gl.disable(gl.BLEND);
    this.pass('final', null, this.scene, (at) => {
      this.bind(1, blur[0].texture);
      this.bind(2, ray[1].texture);
      this.bind(3, this.noise);
      gl.uniform1i(at.u_bloom, 1);
      gl.uniform1i(at.u_rays, 2);
      gl.uniform1i(at.u_noise, 3);
      gl.uniform2fv(at.u_heart, heart);
      gl.uniform4fv(at.u_mix, mixing);
      gl.uniform3fv(at.u_wave, wave);
      gl.uniform1f(at.u_time, t);
    });
    gl.bindVertexArray(null);
  }
}
