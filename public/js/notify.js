// 알림: 창을 내려 두었을 때 '공부 시간이 흐르고 있어요', 쉬는 시간, 계급 상승을 기기 알림으로 보냅니다.
// 실제 표시와 눌렀을 때의 처리는 서비스 워커(sw.js)가 맡아요.

let registration = null;

/**
 * 서비스 워커를 등록합니다. onAction('open' | 'stop' | 'rankUp')은 알림을 눌렀을 때 불려요.
 * files: 인터넷이 끊겨도 쓸 수 있게 함께 보관할 파일 주소들 (화면에 이미 쓴 파일은 저절로 보관돼요)
 */
export async function setup(onAction, files = []) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'notification') onAction(event.data.action);
  });
  try {
    await navigator.serviceWorker.register('sw.js');
    registration = await navigator.serviceWorker.ready;
  } catch (err) {
    console.warn('알림 기능을 준비하지 못했어요.', err);
    return;
  }
  if (document.readyState !== 'complete') await new Promise((done) => window.addEventListener('load', done, { once: true }));
  const used = performance.getEntriesByType('resource').map((entry) => entry.name);
  registration.active?.postMessage({ type: 'keep', files: [new URL('./', document.baseURI).href, ...used, ...files] });
}

/** granted(허용) | denied(차단) | default(아직 안 물어봄) | unsupported(지원 안 함) */
export function permission() {
  return 'Notification' in window && 'serviceWorker' in navigator ? Notification.permission : 'unsupported';
}

/** 알림 허용을 물어봅니다. 버튼을 누른 순간에만 물어볼 수 있어요. */
export async function ask() {
  if (permission() !== 'default') return permission();
  try {
    return await Notification.requestPermission();
  } catch {
    return permission();
  }
}

/* 휴대폰에서 목록에 겹치지 않도록 종류마다 하나씩만 보여 줍니다. */
const tagOf = (kind) => `studystar-${kind}`;

function build(kind, { title, body, action = 'open', buttons = [], loud = false, stay = false, time }) {
  const file = (name) => new URL(`assets/icons/${name}`, registration.scope).href;
  return {
    title,
    options: {
      body,
      tag: tagOf(kind),
      renotify: loud,
      silent: !loud,
      requireInteraction: stay,
      timestamp: time,
      icon: file('icon-192.png'),
      badge: file('badge-96.png'),
      lang: 'ko',
      data: { action },
      actions: buttons,
    },
  };
}

export async function show(kind, content) {
  if (!registration || permission() !== 'granted') return false;
  const { title, options } = build(kind, content);
  try {
    await registration.showNotification(title, options);
    return true;
  } catch (err) {
    console.warn('알림을 보내지 못했어요.', err);
    return false;
  }
}

/** 창을 완전히 닫을 때: 새로고침이 아니라면 서비스 워커가 대신 알림을 띄웁니다. */
export function showAfterClosing(kind, content) {
  if (!registration?.active || permission() !== 'granted') return;
  registration.active.postMessage({ type: 'closing', ...build(kind, content) });
}

export async function clear(...kinds) {
  if (!registration?.getNotifications) return;
  try {
    for (const kind of kinds) for (const item of await registration.getNotifications({ tag: tagOf(kind) })) item.close();
  } catch {
    /* 무시 */
  }
}
