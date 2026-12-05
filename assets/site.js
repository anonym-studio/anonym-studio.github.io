// 言語の切り替え。保存キー 'lang' は MOTONE サイトと共通。外部への通信はしない。
(() => {
  const root = document.documentElement;
  const query = new URLSearchParams(location.search).get('lang');
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch {}
  const browser = (navigator.language || 'ja').startsWith('ja') ? 'ja' : 'en';
  const initial = (query || saved || browser) === 'en' ? 'en' : 'ja';

  function apply(lang) {
    root.lang = lang;
    const suffix = lang === 'en' ? 'En' : 'Ja';
    document.title = root.dataset['title' + suffix];
    for (const img of document.querySelectorAll('img[data-alt-ja]')) {
      if (img.dataset['src' + suffix]) img.src = img.dataset['src' + suffix];
      img.alt = img.dataset['alt' + suffix];
    }
    // 移った先のページも同じ言語で開く。
    for (const a of document.querySelectorAll('a[data-keep]')) {
      const url = new URL(a.getAttribute('href'), location.href);
      url.searchParams.set('lang', lang);
      a.href = url.pathname + url.search + url.hash;
    }
  }

  root.classList.add('js');
  root.lang = initial;

  document.addEventListener('DOMContentLoaded', () => {
    apply(initial);
    document.querySelector('.lang')?.addEventListener('click', () => {
      const next = root.lang === 'ja' ? 'en' : 'ja';
      try { localStorage.setItem('lang', next); } catch {}
      const url = new URL(location.href);
      url.searchParams.set('lang', next);
      history.replaceState(null, '', url);
      apply(next);
    });
  });
})();
