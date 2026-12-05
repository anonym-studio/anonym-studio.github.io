// 言語の切り替え。アプリからは #en 付きで開かれる。外部への通信はしない。
(() => {
  const root = document.documentElement;
  const query = new URLSearchParams(location.search).get('lang');
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch {}
  const browser = (navigator.language || 'ja').startsWith('ja') ? 'ja' : 'en';
  const initial = location.hash === '#en' ? 'en' : (query || saved || browser);

  function apply(lang) {
    root.lang = lang === 'en' ? 'en' : 'ja';
    document.title = root.dataset[root.lang === 'en' ? 'titleEn' : 'titleJa'];
    for (const img of document.querySelectorAll('img[data-shot]')) {
      img.src = `assets/img/${root.lang}-${img.dataset.shot}.jpg`;
      img.alt = img.dataset[root.lang === 'en' ? 'altEn' : 'altJa'] || '';
    }
    // ページを移っても同じ言語で開く。
    for (const a of document.querySelectorAll('a[data-keep]')) {
      const url = new URL(a.getAttribute('href'), location.href);
      url.searchParams.set('lang', root.lang);
      a.href = url.pathname + url.search + url.hash;
    }
    document.dispatchEvent(new Event('langchange'));
  }

  root.classList.add('js');
  root.lang = initial === 'en' ? 'en' : 'ja';

  document.addEventListener('DOMContentLoaded', () => {
    apply(initial);
    document.querySelector('.lang')?.addEventListener('click', () => {
      const next = root.lang === 'ja' ? 'en' : 'ja';
      try { localStorage.setItem('lang', next); } catch {}
      const url = new URL(location.href);
      url.searchParams.set('lang', next);
      if (url.hash === '#en') url.hash = '';
      history.replaceState(null, '', url);
      apply(next);
    });

    // マニュアルの目次で、読んでいる章を示す。
    const links = [...document.querySelectorAll('.toc a')];
    if (links.length && 'IntersectionObserver' in window) {
      const watch = new IntersectionObserver(entries => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          for (const a of links) a.classList.toggle('here', a.hash === '#' + e.target.id);
        }
      }, { rootMargin: '-15% 0px -75% 0px' });
      for (const s of document.querySelectorAll('.prose section')) watch.observe(s);
    }
  });
})();
