// 화면을 만들 때 함께 쓰는 작은 도구들

import { parseKey } from './core.js?v=2';

export const $ = (selector) => document.querySelector(selector);

/** 작은 DOM 생성 도우미. 문자열 자식은 텍스트로만 들어갑니다(XSS 안전). */
export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  node.append(...children.flat().filter((child) => child != null && child !== false));
  return node;
}

export function svgIcon(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild;
}

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/* ───────────────────────── 날짜 · 시간 표시 ───────────────────────── */

export const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function formatLongDate(key) {
  const d = parseKey(key);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`;
}

export function formatShortDate(key) {
  const d = parseKey(key);
  const year = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}년 ` : '';
  return `${year}${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`;
}

/** 오후 2:05 */
export function formatTimeOfDay(ms) {
  const d = new Date(ms);
  const hour = d.getHours();
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const two = (value) => String(value).padStart(2, '0');

/** 5025 → "01:23:45" */
export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

/** 2847 → "47:27", 5025 → "1:23:45" */
export function formatShortClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(s / 3600);
  const rest = `${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  return hours ? `${hours}:${rest}` : rest;
}

/* ───────────────────────── 어떤 기기인지 ───────────────────────── */

const ua = navigator.userAgent || '';
/** iPhone · iPad (iPad는 Mac이라고 알려 줘서 터치로 구분) */
export const IS_IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const IS_PHONE = IS_IOS || navigator.userAgentData?.mobile === true || /Android|Mobile/i.test(ua);
/** 홈 화면에 추가해서 앱처럼 연 상태인지 */
export const IS_INSTALLED = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
