// Firebase(로그인 + Firestore 저장) 연결. 설정이 있을 때만 app.js가 불러옵니다.

import { applyOps, datesTouched, decodeDay, encodeDay, normalizeUser, userPatch } from './core.js?v=3';

const SDK_VERSION = '13.5.1';
const SDK = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`;

/**
 * Firebase SDK를 CDN에서 불러와 초기화합니다.
 * @param {{ config: object, emulator?: boolean }} options
 */
export async function loadFirebase({ config, emulator = false }) {
  const [appMod, authMod, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);

  const app = appMod.initializeApp(config);
  const auth = authMod.getAuth(app);
  auth.languageCode = 'ko';
  const db = fs.getFirestore(app);

  if (emulator) {
    // 로컬 테스트용 (firebase emulators:start)
    authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  return { app, auth, db, authMod, fs };
}

/** 로그인 상태 변화를 구독합니다. */
export function watchAuth(fb, callback) {
  return fb.authMod.onAuthStateChanged(fb.auth, callback);
}

/** 리다이렉트 방식 로그인 결과(실패 메시지 등)를 확인합니다. */
export function consumeRedirectResult(fb) {
  return fb.authMod.getRedirectResult(fb.auth);
}

/**
 * Google(기본) 또는 Apple 로그인. 기본은 팝업 방식입니다.
 * 팝업이 막혔을 때 리다이렉트 방식으로 다시 시도하는 건 사이트 주소가
 * authDomain과 같을 때(Firebase Hosting)뿐이에요. GitHub Pages처럼 주소가
 * 다르면 최신 브라우저가 리다이렉트 결과를 읽지 못해 조용히 실패하므로,
 * 그때는 오류를 그대로 넘겨 "팝업을 허용해 주세요" 안내를 띄웁니다.
 */
export async function signIn(fb, providerName = 'google') {
  const { authMod, auth } = fb;
  let provider;
  if (providerName === 'apple') {
    provider = new authMod.OAuthProvider('apple.com');
    provider.addScope('email');
    provider.addScope('name');
    provider.setCustomParameters({ locale: 'ko_KR' });
  } else {
    provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
  }

  try {
    return await authMod.signInWithPopup(auth, provider);
  } catch (err) {
    const popupUnavailable =
      err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment';
    if (popupUnavailable && location.hostname === auth.app.options.authDomain) {
      await authMod.signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export function signOut(fb) {
  return fb.authMod.signOut(fb.auth);
}

/**
 * 로그인한 사용자의 Firestore 저장소. (store.js가 사용)
 *   users/{uid}                 → { motto, categories, settings, timer, done, updatedAt }
 *   users/{uid}/records/{날짜}   → { date, minutes, seconds, parts, createdAt, updatedAt }
 */
export function connectCloud(fb, uid) {
  const { db, fs } = fb;
  const userRef = fs.doc(db, 'users', uid);
  const recordsRef = fs.collection(db, 'users', uid, 'records');

  return {
    /** 서버의 데이터를 실시간으로 받습니다. 다른 기기에서 시작한 타이머도 바로 보여요. */
    listen({ user, days, error }) {
      const live = { includeMetadataChanges: true };
      const stops = [
        fs.onSnapshot(
          userRef,
          live,
          (snap) => {
            if (!snap.metadata.fromCache) user(normalizeUser(snap.data())); // fromCache: 서버 확인 전의 임시 값
          },
          error,
        ),
        fs.onSnapshot(
          recordsRef,
          live,
          (snap) => {
            if (snap.metadata.fromCache) return;
            const all = {};
            snap.forEach((doc) => {
              const day = decodeDay(doc.data());
              if (day) all[doc.id] = day;
            });
            days(all);
          },
          error,
        ),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /**
     * 작업들을 서버의 최신 데이터에 이어서 적용합니다. (트랜잭션)
     * 저장한 뒤의 값 { motto, categories, …, days: { 날짜: 기록 | null } } 을 돌려줍니다.
     */
    commit(ops) {
      return fs.runTransaction(db, async (tx) => {
        const user = normalizeUser((await tx.get(userRef)).data());
        const dates = datesTouched(user, ops);
        const refs = dates.map((date) => fs.doc(recordsRef, date));
        const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

        const before = { ...user, days: {} };
        snaps.forEach((snap, i) => {
          const day = decodeDay(snap.data());
          if (day) before.days[dates[i]] = day;
        });
        const { days, ...after } = applyOps(before, ops);

        const now = fs.serverTimestamp();
        const patch = userPatch(user, after);
        if (patch) tx.set(userRef, { ...patch, updatedAt: now }, { merge: true });
        dates.forEach((date, i) => {
          const day = days[date];
          if (JSON.stringify(day) === JSON.stringify(before.days[date])) return;
          if (day) tx.set(refs[i], { ...encodeDay(date, day), createdAt: snaps[i].data()?.createdAt ?? now, updatedAt: now });
          else if (snaps[i].exists()) tx.delete(refs[i]);
        });
        return { ...after, days: Object.fromEntries(dates.map((date) => [date, days[date] ?? null])) };
      });
    },
  };
}
