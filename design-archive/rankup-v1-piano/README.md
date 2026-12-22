# 계급 상승 장면 1 — 피아노와 월계수 (2026-12-22)

빛이 모여들다가 피아노 화음과 함께 새 계급장이 나타나고, 월계수 가지가 피어나는 장면이에요.
`preview.mp4`를 열면 소리와 함께 볼 수 있어요. (소령 → 준장)

| 파일 | 내용 |
| --- | --- |
| `preview.mp4` | 미리 보기 영상 |
| `rankup.js` | 장면 (원래 자리: `public/js/rankup.js`) |
| `rankup.css` | 모양 (원래 자리: `public/css/style.css` 안의 ‘계급 상승 장면’ 부분) |
| `rank-up.mp3` | 피아노 소리 (원래 자리: `public/assets/sound/`) |
| `render.py` | 피아노 소리를 만드는 프로그램과 악보 |

## 다시 쓰려면

1. `rankup.js`를 `public/js/rankup.js`에 덮어쓰기. 파일 위쪽 `import` 줄의 `?v=2`는 지금 사이트의 숫자(다른 `public/js/*.js` 파일에 적힌 `?v=` 숫자)로 바꾸기
2. `public/css/style.css`에서 ‘계급 상승 장면’ 부분을 `rankup.css` 내용으로 바꾸기
3. `rank-up.mp3`를 `public/assets/sound/`에 넣고, `public/js/sound.js`의 `FILES.rankUp` 주소를 `rank-up.mp3`로 바꾸기

피아노 녹음: [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) — Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
