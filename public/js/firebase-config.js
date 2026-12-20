// ─────────────────────────────────────────────────────────────
//  Firebase 설정 (README.md의 "배포하기" 참고)
//
//  Firebase 콘솔 → ⚙ 프로젝트 설정 → 일반 → 내 앱(웹 앱)에 나오는
//  firebaseConfig 값을 아래에 그대로 붙여넣으세요.
//
//  ※ 이 값들은 공개되어도 괜찮은 '식별자'예요. (비밀번호가 아님)
//    실제 데이터는 firestore.rules 가 "본인만 읽고 쓰기"로 지켜줍니다.
//  ※ 비워 두더라도 Firebase Hosting에 배포하면 설정을 자동으로 불러옵니다.
// ─────────────────────────────────────────────────────────────
export const firebaseConfig = {
  apiKey: 'AIzaSyCcKZ9n9FArkFUxk8Y0iqWqVWKGh5nncuY',
  authDomain: 'study-star-adf83.firebaseapp.com',
  projectId: 'study-star-adf83',
  storageBucket: 'study-star-adf83.firebasestorage.app',
  messagingSenderId: '858023673676',
  appId: '1:858023673676:web:4d7d49b268d3c9248a99e9',
  measurementId: 'G-F9NGSRNLTB',
};

// Apple 로그인은 Apple Developer Program(연 $99) 가입 후
// Firebase 콘솔에서 Apple 제공업체를 설정해야 동작합니다. 설정을 마쳤다면 true로.
export const APPLE_LOGIN_ENABLED = false;
