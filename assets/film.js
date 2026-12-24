// トップページの動画。
(() => {
  // スタジオ紹介: 見えている間だけ、音なしで再生する
  const film = document.querySelector('.film');
  const video = film.querySelector('video');
  const [sound, toggle] = film.querySelectorAll('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let stopped = reduced.matches; // 利用者が止めた、または動きを減らす設定
  let visible = false;

  video.controls = false;
  film.querySelector('.film-controls').hidden = false;
  if (matchMedia('(min-width: 48rem)').matches) video.src = 'assets/video/studio-1080.mp4';

  const show = () => {
    sound.dataset.on = !video.muted;
    toggle.dataset.on = !video.paused;
  };
  // 端末が自動再生を止めた場合は、再生ボタンのまま待つ
  const play = () => video.play().catch(show);
  function update() {
    if (visible && !document.hidden) {
      if (!stopped) play();
      return;
    }
    video.pause();
    video.muted = true; // 戻った時に、急に音が出ないようにする
  }

  new IntersectionObserver(entries => {
    const entry = entries[entries.length - 1];
    // 動画が画面より高い場合は、画面の半分を占めたら見えているとみなす
    const next = entry.intersectionRatio >= .5 || entry.intersectionRect.height >= innerHeight / 2;
    if (next === visible) return;
    visible = next;
    update();
  }, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] }).observe(video);
  document.addEventListener('visibilitychange', update);
  reduced.addEventListener('change', () => { stopped = reduced.matches; if (stopped) video.pause(); else update(); });
  for (const event of ['play', 'pause', 'volumechange']) video.addEventListener(event, show);
  toggle.addEventListener('click', () => {
    stopped = !video.paused;
    if (stopped) video.pause(); else play();
  });
  sound.addEventListener('click', () => {
    video.muted = !video.muted;
    if (!video.muted) { stopped = false; play(); }
  });
  show();

  // EMITTER、VOLDZ: 押した時だけ YouTube を読み込み、サムネイルと入れ替える
  let restore;
  for (const link of document.querySelectorAll('a.trailer')) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      restore?.();
      stopped = true;
      video.pause();
      const player = document.createElement('iframe');
      const query = new URLSearchParams({ autoplay: 1, playsinline: 1, rel: 0, hl: document.documentElement.lang });
      player.className = 'trailer';
      player.title = `${link.dataset.name} — YouTube`;
      player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      player.allowFullscreen = true;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      player.src = `https://www.youtube-nocookie.com/embed/${link.dataset.video}?${query}`;
      link.replaceWith(player);
      player.focus();
      restore = () => player.replaceWith(link);
    });
  }
})();
