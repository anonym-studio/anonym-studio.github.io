// 「別の画面で続きから」の説明図。画面を選ぶと、同じ位置から再生が続く。映像は図形で、通信はしない。
(() => {
  const LENGTH = 300;
  const box = document.querySelector('.relay');
  const screens = [...box.querySelectorAll('.screen')];
  let at = 130;
  let timer = null;

  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function draw() {
    box.style.setProperty('--at', at / LENGTH);
    for (const el of box.querySelectorAll('[data-time]')) el.textContent = clock(at);
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    box.classList.remove('playing');
  }

  function start() {
    stop();
    box.classList.add('playing');
    timer = setInterval(() => {
      at = at < LENGTH ? at + 1 : 0;
      draw();
    }, 1000);
  }

  for (const screen of screens) {
    screen.addEventListener('click', () => {
      const same = screen.getAttribute('aria-pressed') === 'true';
      for (const s of screens) s.setAttribute('aria-pressed', String(s === screen));
      if (same && timer) stop(); else start();
    });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  draw();
})();
