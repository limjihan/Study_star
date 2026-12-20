# Study Star

매일의 공부 시간이 **계급장**이 되어, 남색 계급판에 왼쪽부터 차례로 쌓이는 공부 기록 웹사이트입니다.
계급판 위에는 서울대학교 상징을, 아래에는 내가 정한 좌우명을 새깁니다.

## 주요 기능

- **시작 화면 = 계급** — 기록할 때마다 계급장이 왼쪽 → 오른쪽, 위 → 아래로 쌓여요.
- **하루 한 번 공부 시간 기록** — 시간에 따라 계급이 자동으로 정해지고, 오늘 기록은 오늘 안에 수정할 수 있어요.
- **좌우명 바꾸기** — 좌우명을 누르면 바뀌어요. 기본 문구: “배움은 자신을 위한 것이지만, 위대한 실천은 세상을 위한 것이다.”
- **Google 로그인** — 기록이 내 계정(Firebase)에 저장돼서 어느 기기에서나 같은 계급판을 볼 수 있어요.
- 로그인 전에는 이 브라우저에 임시 저장 → 로그인하면 계정으로 옮길 수 있어요.
- 요약 통계(기록한 날·총 시간·평균·연속 기록·최고 계급), 계급표, 기록 목록(삭제 가능)

## 계급표

| 하루 공부 시간 | 계급 |
| --- | --- |
| 1시간 미만 | 병장 |
| 1시간 ~ 1시간 30분 | 하사 |
| 1시간 30분 ~ 2시간 | 중사 |
| 2시간 ~ 2시간 30분 | 상사 |
| 2시간 30분 ~ 3시간 | 원사 |
| 3시간 ~ 4시간 | 소위 |
| 4시간 ~ 5시간 | 소령 |
| 5시간 ~ 6시간 | 준장 |
| 6시간 이상 | 대장 (준장 계급장 4개를 길게, 계급판에서 3칸) |

구간은 **이상 ~ 미만**이에요. 예) 1시간 30분은 중사.

---

## 배포하기 (인터넷에 공개)

Google의 **Firebase 무료 요금제(Spark)** 하나로 로그인·저장·호스팅을 모두 해결합니다. 카드 등록이 필요 없어요.
처음 한 번만 아래 순서대로 하면 되고, 15분 정도 걸려요.

> Firebase 콘솔 메뉴 위치는 가끔 바뀌어요. 메뉴가 안 보이면 왼쪽 메뉴의 묶음을 펼쳐 보거나(휴대폰은 왼쪽 위 ☰), 아래 주소로 바로 들어가세요. `<프로젝트ID>`만 내 것으로 바꾸면 돼요.
> - Authentication: `https://console.firebase.google.com/project/<프로젝트ID>/authentication`
> - 승인된 도메인: `https://console.firebase.google.com/project/<프로젝트ID>/authentication/settings`
> - Firestore: `https://console.firebase.google.com/project/<프로젝트ID>/firestore`

### 1. Firebase 프로젝트 만들기

1. <https://console.firebase.google.com> 접속 → Google 계정으로 로그인
2. **프로젝트 만들기** → 이름 입력(예: `study-star`) → Google 애널리틱스는 꺼도 돼요 → 만들기

### 2. 웹 앱 등록하고 설정값 붙여넣기

1. 프로젝트 첫 화면에서 **웹 아이콘 `</>`** 클릭 → 앱 닉네임 입력 → **앱 등록**
   (“Firebase 호스팅도 설정”은 체크하지 않아도 돼요)
2. 화면에 나오는 `firebaseConfig = { ... }` 안의 값을 복사
3. 이 저장소의 **`public/js/firebase-config.js`** 를 열고 빈칸에 붙여넣기

```js
export const firebaseConfig = {
  apiKey: 'AIza....',
  authDomain: 'study-star-xxxx.firebaseapp.com',
  projectId: 'study-star-xxxx',
  storageBucket: 'study-star-xxxx.firebasestorage.app',
  messagingSenderId: '1234567890',
  appId: '1:1234567890:web:abcdef',
};
```

> 이 값들은 공개돼도 괜찮은 식별자예요(비밀번호가 아니에요). 실제 데이터는 `firestore.rules`가 “본인만 읽고 쓰기”로 지켜 줍니다.
> 나중에 설정을 다시 보려면: ⚙ **프로젝트 설정 → 일반 → 내 앱**

### 3. Google 로그인 켜기

**Authentication → 시작하기 → 로그인 방법(Sign-in method) → Google → 사용 설정** → 프로젝트 지원 이메일 선택 → **저장**

### 4. 데이터베이스(Firestore) 만들기

**Firestore Database → 데이터베이스 만들기** → (버전을 묻는다면 **Standard**) → 위치 **`asia-northeast3 (서울)`** → **프로덕션 모드에서 시작** → 만들기

보안 규칙은 다음 단계의 `firebase deploy` 때 이 저장소의 `firestore.rules`로 자동 적용돼요.

### 5. 배포하기

내 컴퓨터에 **Node.js LTS(22 이상)** 를 설치하세요: <https://nodejs.org>
설치 후에는 터미널(Windows는 ‘명령 프롬프트’, Mac은 ‘터미널’)을 새로 열고 아래를 한 줄씩 실행합니다.

① 코드 내려받기 (지금 코드는 `claude/bold-pasteur-6bizlz` 브랜치에 있어요. main에 합쳤다면 `-b ...` 부분은 빼도 돼요)

```bash
git clone -b claude/bold-pasteur-6bizlz https://github.com/limjihan/Study_star.git
```

```bash
cd Study_star
```

> git이 없다면 GitHub 저장소 페이지에서 **Code → Download ZIP**으로 받아 압축을 풀고 그 폴더에서 실행해도 돼요.
> 2단계의 설정값 붙여넣기를 아직 안 했다면, 받은 폴더의 `public/js/firebase-config.js`에 지금 붙여넣으세요.

② Firebase 도구 설치 → 로그인 (브라우저가 열리면 Firebase 프로젝트를 만든 Google 계정으로 허용)

```bash
npm install -g firebase-tools
```

```bash
firebase login
```

③ 내 Firebase 프로젝트 연결 (목록에서 1단계에서 만든 프로젝트를 고르고, 별칭은 `default` 입력)

```bash
firebase use --add
```

④ 배포

```bash
firebase deploy
```

끝! 터미널 마지막에 나오는 **Hosting URL** — `https://<프로젝트ID>.web.app` — 이 내 사이트 주소예요. 누구나 접속할 수 있어요.
코드를 고친 뒤에는 `firebase deploy`만 다시 실행하면 됩니다.

> - Windows PowerShell에서 “스크립트를 실행할 수 없으므로…” 오류가 나면 **명령 프롬프트(cmd)** 에서 실행하세요.
> - Mac에서 `npm install -g`가 권한 오류(EACCES)로 실패하면 앞에 `sudo `를 붙여 실행하세요.

### GitHub Pages로 공개할 때 (프로그램 설치 없이)

GitHub Pages를 켜 두었다면 <https://limjihan.github.io/Study_star/public/> 에서 사이트가 열려요.
이 주소에서 Google 로그인을 쓰려면, 위 1~4단계를 한 뒤 아래를 추가로 해 주세요. 5단계(`firebase deploy`)는 하지 않아도 돼요.

1. **설정값 넣기**: GitHub 저장소에서 `public/js/firebase-config.js` 열기 → 연필(✏️) 아이콘 → 2단계에서 복사한 값 붙여넣기 → **Commit changes**
2. **승인된 도메인 추가**: Firebase 콘솔 → Authentication → 설정 → 승인된 도메인 → **도메인 추가** → `limjihan.github.io`
3. **보안 규칙 붙여넣기**: Firebase 콘솔 → Firestore Database → **규칙** 탭 → 원래 내용을 모두 지우고 이 저장소의 `firestore.rules` 내용을 붙여넣기 → **게시**
4. 1~2분 뒤 사이트를 새로고침하면 오른쪽 위에 **Google로 로그인** 버튼이 생겨요.

> GitHub에서 “API 키가 노출됐다”는 경고 메일이 올 수 있어요. Firebase 웹 설정값은 원래 공개되는 값이라 괜찮아요. 데이터는 3번의 보안 규칙이 지켜 줘요.

#### 설치 없이 브라우저에서 배포하기 (Google Cloud Shell)

<https://shell.cloud.google.com> 에 같은 Google 계정으로 접속하면 브라우저 안에 터미널이 열려요.
거기서 ①을 실행하고, `firebase` 명령이 없다고 나오면 `npm install -g firebase-tools`를 실행한 뒤
`firebase login --no-localhost` → ③ → ④ 순서로 하면 됩니다. (설정값은 Cloud Shell 편집기에서 `public/js/firebase-config.js`를 열어 붙여넣기)

### 6. (선택) 더 해 볼 수 있는 것

- **GitHub에 올리면 자동 배포**: 저장소 폴더에서 `firebase init hosting:github` 실행 → 안내대로 저장소(`limjihan/Study_star`)를 입력하면, main 브랜치에 push할 때마다 자동으로 배포돼요.
- **내 도메인 연결**: Firebase 콘솔 → Hosting → 커스텀 도메인 추가
- **Apple 로그인**: Apple Developer Program(유료, 연 $99) 가입이 필요해서 기본으로 꺼 두었어요. 가입했다면 Apple Developer에서 Services ID·키를 만들고 → Firebase Authentication에서 Apple 제공업체를 사용 설정 → `public/js/firebase-config.js`의 `APPLE_LOGIN_ENABLED`를 `true`로 바꾸고 다시 배포하면 Apple 로그인 버튼이 나타나요.

---

## 문제 해결

| 증상 | 해결 방법 |
| --- | --- |
| 로그인 버튼 대신 “로그인 준비 중”만 보여요 | `public/js/firebase-config.js` 값을 확인하고 다시 `firebase deploy` (GitHub Pages는 커밋하고 1~2분 뒤 새로고침) |
| “이 주소는 아직 로그인이 허용되지 않았어요” | Authentication → 설정 → **승인된 도메인**에 사이트 주소 추가 (`web.app`, `firebaseapp.com`, `localhost`는 처음부터 등록돼 있어요) |
| “로그인 제공업체가 꺼져 있어요” | 3단계(Google 사용 설정) 확인 |
| “브라우저가 로그인 창(팝업)을 막았어요” | 주소창의 팝업 차단 표시를 눌러 이 사이트의 팝업을 허용한 뒤 다시 로그인 |
| “데이터베이스를 찾을 수 없어…” | 4단계(Firestore 만들기)를 하고 `firebase deploy` 다시 실행 (GitHub Pages는 규칙 탭에 `firestore.rules` 붙여넣기) |
| “권한이 없어…” | `firebase deploy`로 `firestore.rules`가 배포됐는지 확인 (GitHub Pages는 Firestore → 규칙 탭에 붙여넣고 **게시**했는지 확인) |
| 카카오톡·인스타그램에서 링크를 열면 로그인이 안 돼요 | Google 정책상 앱 안 브라우저에서는 로그인이 막혀 있어요. 사이트가 ‘외부 브라우저로 열기’ 안내를 띄워 줘요 |
| 고쳤는데 사이트가 그대로예요 | 강력 새로고침 (Windows `Ctrl+Shift+R`, Mac `Cmd+Shift+R`) |

## 직접 바꿔 보기

| 바꾸고 싶은 것 | 파일 |
| --- | --- |
| 계급 구간·계급장 이미지 | `public/js/ranks.js` |
| 원사 계급장을 갈매기 4개로 | `public/js/ranks.js`에서 원사의 `img`를 `assets/insignia/wonsa-chevron4.webp`로 |
| 기본 좌우명 | `public/js/store.js`의 `DEFAULT_MOTTO` |
| 계급판 위의 로고 | `public/assets/snu-emblem.webp` |
| 색·글꼴·크기 | `public/css/style.css` |
| 예전 디자인(검은 벽) 다시 보기 | `design-archive/v1-black-wall/` |

## 내 컴퓨터에서 미리 보기

```bash
npx serve public
```

브라우저에서 <http://localhost:3000> 을 열면 돼요. (Firebase 설정 전에는 이 브라우저에만 저장되는 모드로 동작하고, 설정 후에는 `localhost`에서도 Google 로그인이 돼요.)

개발자용 — Firebase 에뮬레이터로 로그인·저장을 테스트하려면(Java 25 이상 필요):
`firebase emulators:start --project demo-studystar` 실행 후 <http://localhost:5000/?emulator> 접속

## 폴더 구조

```
public/                  ← 웹사이트 (이 폴더가 그대로 배포돼요)
  index.html
  css/style.css
  js/app.js              화면과 동작
  js/ranks.js            계급표
  js/store.js            로그인 전 임시 저장 (localStorage)
  js/firebase.js         Google 로그인 + Firestore 저장
  js/firebase-config.js  ← Firebase 설정값을 붙여넣는 곳
  assets/                계급장·로고 이미지
firebase.json            배포 설정 (Hosting + Firestore 규칙)
firestore.rules          데이터 보안 규칙 (본인만 읽기/쓰기)
```

저장 구조: `users/{uid}` → 좌우명, `users/{uid}/records/{YYYY-MM-DD}` → 그날의 공부 시간(분). 날짜가 문서 이름이라 하루에 기록은 하나만 생겨요.

## 참고

서울대학교 상징은 서울대학교의 상표예요. 개인 동기부여용으로 쓰되, 공식 사이트처럼 보이게 쓰지는 마세요.
