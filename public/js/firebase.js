// Firebase(로그인 + Firestore 저장) 연결. 설정이 있을 때만 app.js가 불러옵니다.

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
 * 로그인한 사용자의 Firestore 저장소.
 *   users/{uid}                 → { motto, updatedAt }
 *   users/{uid}/records/{날짜}   → { date: 'YYYY-MM-DD', minutes, createdAt, updatedAt }
 */
export function createCloudStore(fb, uid) {
  const { db, fs } = fb;
  const userRef = fs.doc(db, 'users', uid);
  const recordsRef = fs.collection(db, 'users', uid, 'records');

  return {
    kind: 'cloud',

    async load() {
      const [userSnap, recordSnap] = await Promise.all([fs.getDoc(userRef), fs.getDocs(recordsRef)]);
      const userData = userSnap.exists() ? userSnap.data() : {};
      const records = new Map();
      recordSnap.forEach((snap) => {
        const minutes = snap.data().minutes;
        if (Number.isInteger(minutes) && minutes > 0) records.set(snap.id, minutes);
      });
      return { motto: typeof userData.motto === 'string' ? userData.motto : null, records };
    },

    async saveRecord(date, minutes, isNew = false) {
      const data = { date, minutes, updatedAt: fs.serverTimestamp() };
      if (isNew) data.createdAt = fs.serverTimestamp();
      await fs.setDoc(fs.doc(recordsRef, date), data, { merge: true });
    },

    async deleteRecord(date) {
      await fs.deleteDoc(fs.doc(recordsRef, date));
    },

    async saveMotto(motto) {
      await fs.setDoc(userRef, { motto, updatedAt: fs.serverTimestamp() }, { merge: true });
    },

    /** 게스트 기록 여러 개를 한 번에 옮깁니다. entries: [[date, minutes], ...] */
    async importRecords(entries) {
      for (let i = 0; i < entries.length; i += 400) {
        const batch = fs.writeBatch(db);
        for (const [date, minutes] of entries.slice(i, i + 400)) {
          batch.set(fs.doc(recordsRef, date), {
            date,
            minutes,
            createdAt: fs.serverTimestamp(),
            updatedAt: fs.serverTimestamp(),
          });
        }
        await batch.commit();
      }
    },
  };
}
