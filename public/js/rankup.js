// 계급 상승 장면의 창.
// 예전 계급장에 금이 가 부서지고, 조각들이 소용돌이치다 맞물려 새 계급장이 됩니다. (그림은 forge.js)
// 계급 이름은 영어로 나옵니다. (ranks.js 의 en)

import { h, prefersReducedMotion, wait } from './util.js?v=3';
import { Forge, TIMES } from './forge.js?v=3';
import { colorClass } from './ranks.js?v=3';

/**
 * 장면을 보여 주고, 닫으면 끝나는 Promise를 돌려줍니다.
 * from/to: 계급, label·time: '오늘 공부 시간' '2시간 5분', startSound/stopSound: 소리 켜고 끄기
 */
export async function playRankUp({ from, to, label, time, startSound, stopSound }) {
  const calm = prefersReducedMotion.matches;

  const canvas = h('canvas', { class: 'ru-light', 'aria-hidden': 'true' });
  const oldImage = h('img', { class: 'ru-old', src: from.img, alt: '' });
  const newImage = h('img', { class: 'ru-new', src: to.img, alt: '' });
  const stage = h('div', { class: `ru-stage${to.wide ? ' is-wide' : ''}`, 'aria-hidden': 'true' }, oldImage, newImage);
  const kicker = h('p', { class: 'ru-kicker', lang: 'en' }, 'PROMOTED');
  const name = h('h2', { class: 'ru-name', id: 'ruName', lang: 'en', tabindex: '-1', autofocus: true }, h('span', {}, to.en)); // 확인 버튼이 나오기 전에 실수로 닫히지 않게
  const flare = h('i', { class: 'ru-flare', 'aria-hidden': 'true' });
  const studied = h('p', { class: 'ru-time' }, `${label} `, h('b', {}, time));
  const ok = h('button', { type: 'button', class: 'btn ru-ok', disabled: true }, '확인');
  const skip = h('button', { type: 'button', class: 'ru-skip' }, '건너뛰기');
  const dialog = h(
    'dialog',
    { class: `rankup ${colorClass(to)}`, 'aria-labelledby': 'ruName' },
    canvas,
    h('div', { class: 'ru-body' }, stage, kicker, h('div', { class: 'ru-title' }, flare, name), studied, ok),
    skip,
  );

  let left = false; // 건너뛰거나 확인을 눌렀는지
  const closed = new Promise((done) => {
    const leave = async (event) => {
      event?.preventDefault();
      if (left) return;
      left = true;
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
  dialog.animate({ opacity: [0, 1] }, { duration: 350, easing: 'ease-out' });

  let forge = null;
  try {
    await Promise.race([Promise.allSettled([oldImage.decode(), newImage.decode(), document.fonts.load('700 60px Cinzel', to.en)]), wait(1500)]);
    if (!calm) forge = await Forge.create(canvas, stage, { from, to, oldImage, newImage });
    dialog.classList.toggle('is-plain', !forge); // 3D 장면이 없을 때는 그림 두 장이 부드럽게 바뀝니다.

    if (!left) await begin(); // 준비하는 사이에 건너뛰었으면 소리도 내지 않아요
    await closed;
  } finally {
    // 도중에 문제가 생겨도 창이 화면을 막거나 소리만 남지 않게
    if (!left) stopSound();
    forge?.stop();
    dialog.close(); // 열기 전에 누르던 버튼으로 돌아가게
    dialog.remove();
  }

  /** 소리와 장면을 함께 시작합니다. */
  async function begin() {
    // 소리가 켜지는 데 오래 걸리는 기기에서는 장면을 먼저 시작하고, 소리는 장면의 그 순간부터 따라옵니다.
    let startAt = Infinity;
    const passed = () => Math.max(0, performance.now() - startAt) / 1000;
    if (calm) {
      startAt = performance.now() - 2600; // 움직임을 줄인 화면에서는 뒷부분만 짧게
      startSound(passed).catch(() => null);
    } else {
      const sound = await Promise.race([startSound(passed).catch(() => null), wait(1600)]);
      startAt = performance.now() + (sound?.delay ?? 0) * 1000;
    }

    // 소리의 시각(초)에 맞춰 움직임을 예약합니다.
    const until = (seconds) => startAt + seconds * 1000 - performance.now();
    const at = (node, seconds, duration, keyframes, easing = 'cubic-bezier(0.16, 1, 0.3, 1)') =>
      node.animate(keyframes, { delay: until(seconds), duration: duration * 1000, easing, fill: 'both' });
    const { ignite, title } = TIMES;

    if (forge) {
      forge.play(startAt);
      canvas.addEventListener('webglcontextlost', () => {
        if (!dialog.open) return;
        dialog.classList.add('is-plain'); // 그래픽 카드가 중간에 멈추면 완성된 그림으로 바꿔 보여 줍니다.
        oldImage.style.opacity = 0;
      });
    } else {
      at(oldImage, ignite - 0.7, 0.7, { opacity: [1, 0] }, 'ease-in');
      at(newImage, ignite, calm ? 0.8 : 1.2, calm ? { opacity: [0, 1] } : { opacity: [0, 1], transform: ['scale(1.35)', 'none'], filter: ['brightness(3)', 'brightness(1)'] });
    }

    const shown = calm ? ignite : title;
    const rise = calm ? { opacity: [0, 1] } : { opacity: [0, 1], transform: ['translateY(12px)', 'none'] };
    if (calm) {
      for (const node of [name, kicker]) at(node, shown, 0.8, { opacity: [0, 1] }, 'ease-out');
    } else {
      // 이름이 멀리서 내리꽂히고, 뒤로 가로 빛이 번집니다.
      at(name, title - 0.1, 0.7, [
        { opacity: 0, transform: 'scale(1.8)', filter: 'blur(9px) brightness(3)', easing: 'cubic-bezier(0.6, 0, 1, 0.7)' },
        { opacity: 1, transform: 'scale(1.02)', filter: 'blur(0px) brightness(2.6)', offset: 0.15, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
        { opacity: 1, transform: 'scale(1)', filter: 'blur(0px) brightness(1)' },
      ], 'linear');
      at(flare, title - 0.02, 1.7, [
        { opacity: 0, transform: 'scaleX(0.1)' },
        { opacity: 1, transform: 'scaleX(0.75)', offset: 0.1 },
        { opacity: 0, transform: 'scaleX(1.25)' },
      ]);
      name.firstChild.animate(
        [{ backgroundPosition: '130% 0, 0 0' }, { backgroundPosition: '-60% 0, 0 0', offset: 0.26 }, { backgroundPosition: '-60% 0, 0 0' }],
        { delay: until(title + 0.45), duration: 5600, easing: 'ease-in-out', iterations: Infinity, fill: 'backwards' },
      );
      at(kicker, title + 0.3, 1, { opacity: [0, 1], letterSpacing: ['1.1em', '0.52em'] });
    }
    at(studied, shown + 0.55, 0.9, rise);
    at(ok, shown + 0.95, 0.8, rise);
    at(skip, shown + 0.5, 0.4, { opacity: [1, 0], visibility: ['visible', 'hidden'] });
    setTimeout(() => {
      ok.disabled = false;
      if (dialog.open) ok.focus({ preventScroll: true });
    }, until(shown + 0.95));
  }
}
