// 1초마다 신호를 보냅니다. (창을 내려도 느려지지 않도록 화면과 따로 돌아요)
// 시작 시각에 맞춰 울려서 화면의 초가 건너뛰지 않습니다.
let next = 0;

self.onmessage = ({ data: startedAt }) => {
  clearTimeout(next);
  if (startedAt) schedule(startedAt);
};

function schedule(startedAt) {
  const passed = (((Date.now() - startedAt) % 1000) + 1000) % 1000;
  next = setTimeout(() => {
    self.postMessage('tick');
    schedule(startedAt);
  }, 1000 - passed + 5);
}
