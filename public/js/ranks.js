// ─────────────────────────────────────────────────────────────
//  계급표 — 하루 공부 시간(분)에 따라 계급이 정해집니다.
//  각 계급은 min(분) 이상 ~ 다음 계급의 min 미만입니다.
//  예) 90분(1시간 30분)은 중사.
//  en 은 계급이 오를 때 나오는 영어 이름이에요.
//
//  ※ 원사 계급장을 '갈매기 4개'로 바꾸고 싶다면
//     img 를 'assets/insignia/wonsa-chevron4.webp' 로 바꾸세요.
// ─────────────────────────────────────────────────────────────
export const RANKS = [
  { id: 'byeongjang', name: '병장', en: 'SERGEANT', group: '병사', min: 0, img: 'assets/insignia/byeongjang.webp' },
  { id: 'hasa', name: '하사', en: 'STAFF SERGEANT', group: '부사관', min: 60, img: 'assets/insignia/hasa.webp' },
  { id: 'jungsa', name: '중사', en: 'SERGEANT FIRST CLASS', group: '부사관', min: 90, img: 'assets/insignia/jungsa.webp' },
  { id: 'sangsa', name: '상사', en: 'MASTER SERGEANT', group: '부사관', min: 120, img: 'assets/insignia/sangsa.webp' },
  { id: 'wonsa', name: '원사', en: 'SERGEANT MAJOR', group: '부사관', min: 150, img: 'assets/insignia/wonsa.webp' },
  { id: 'sowi', name: '소위', en: 'SECOND LIEUTENANT', group: '장교', min: 180, img: 'assets/insignia/sowi.webp' },
  { id: 'soryeong', name: '소령', en: 'MAJOR', group: '장교', min: 240, img: 'assets/insignia/soryeong.webp' },
  { id: 'junjang', name: '준장', en: 'BRIGADIER GENERAL', group: '장성', min: 300, img: 'assets/insignia/junjang.webp' },
  // 대장: 준장 계급장 4개를 길게 이어 붙인 계급장 (계급판에서 3칸을 차지)
  { id: 'daejang', name: '대장', en: 'GENERAL', group: '장성', min: 360, img: 'assets/insignia/daejang.webp', wide: true },
];

/** 계급이 오를 때의 빛깔: 부사관 은빛, 장교 금빛, 장성 붉은빛 (style.css) */
export const colorClass = (rank) => ({ 장교: 'is-gold', 장성: 'is-crimson' })[rank.group] ?? 'is-silver';

/** 하루 최대 기록 가능 시간 (24시간) */
export const MAX_MINUTES = 24 * 60;

/** 공부 시간(분)에 해당하는 계급 */
export function rankFor(minutes) {
  let found = RANKS[0];
  for (const rank of RANKS) {
    if (minutes >= rank.min) found = rank;
  }
  return found;
}

/** 다음 계급과 남은 시간(분). 이미 최고 계급이면 null */
export function nextRankInfo(minutes) {
  const next = RANKS.find((rank) => rank.min > minutes);
  return next ? { rank: next, remaining: next.min - minutes } : null;
}

/** 135 → "2시간 15분" */
export function formatDuration(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m}분`;
  if (!m) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

/** 계급의 시간 구간 설명. 예) "1시간 ~ 1시간 30분", "1시간 미만", "6시간 이상" */
export function rangeText(rank) {
  const next = RANKS[RANKS.indexOf(rank) + 1];
  if (rank.min === 0) return `${formatDuration(next.min)} 미만`;
  if (!next) return `${formatDuration(rank.min)} 이상`;
  return `${formatDuration(rank.min)} ~ ${formatDuration(next.min)}`;
}
