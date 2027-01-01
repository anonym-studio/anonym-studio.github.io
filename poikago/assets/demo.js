// 最初の画面の見本。アプリと同じく、買った品は「よく買うもの」へ移り、押すと戻る。何も保存しない。
(() => {
  const list = document.querySelector('.demo ul');
  const chips = document.querySelector('.chips');
  const count = document.querySelector('.demo-count');
  const basket = document.querySelector('.demo-head svg');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const update = () => {
    const left = list.querySelectorAll('li:not(.done)').length;
    count.textContent = left ? `残り${left}件` : '買うものはありません';
  };

  function toss(from) {
    if (calm.matches) return;
    const a = from.getBoundingClientRect();
    const b = basket.getBoundingClientRect();
    const x = a.left + 12, y = a.top + a.height / 2;
    const dx = b.left + b.width / 2 - x, dy = b.top + b.height / 2 - y;
    const fruit = document.createElement('i');
    fruit.className = 'fruit';
    fruit.style.cssText = `left:${x}px;top:${y}px`;
    document.body.append(fruit);
    const frames = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return { transform: `translate(${dx * t}px, ${dy * t - 70 * Math.sin(Math.PI * t)}px) scale(${1 - .4 * t})` };
    });
    fruit.animate(frames, { duration: 550, easing: 'ease-in' }).finished.finally(() => fruit.remove());
  }

  function add(name, amount = '') {
    const row = document.createElement('li');
    const button = document.createElement('button');
    const quantity = document.createElement('span');
    button.type = 'button';
    quantity.textContent = amount;
    button.append(name, quantity);
    row.append(button);
    list.prepend(row);
    button.addEventListener('click', () => {
      if (row.classList.contains('done')) return;
      row.classList.add('done');
      toss(button);
      update();
      setTimeout(() => {
        const hadFocus = row.contains(document.activeElement);
        row.remove();
        const chip = remember(name);
        if (hadFocus) (list.querySelector('button') ?? chip).focus({ preventScroll: true });
      }, 900);
    });
  }

  function remember(name) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = name;
    chip.addEventListener('click', () => {
      add(name);
      chip.remove();
      update();
      list.querySelector('button').focus({ preventScroll: true });
    });
    chips.prepend(chip);
    return chip;
  }

  for (const [name, amount] of [['玉ねぎ', '3個'], ['鶏もも肉', '300g'], ['卵', ''], ['牛乳', '2本']]) add(name, amount);
  for (const name of ['豆腐', 'バナナ', '食パン']) remember(name);
  update();
  document.querySelector('.demo-box').hidden = false;
})();
