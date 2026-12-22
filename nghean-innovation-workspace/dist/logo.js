/* Chuyển động logo, dùng chung cho cổng và trang quản trị: bốn ô xoay, khép thành bông hoa, hoa xoay tiếp rồi mở ra về hình gốc.
   Logo đầu trang lặp liên tục; logo chân trang chạy một lần khi rê chuột. Khung đầu và cuối không khai báo hình dạng nên luôn khớp logo trong CSS. */
(() => {
  const PETALS = [['50% 50% 0 50%', 1, 1], ['50% 50% 50% 0', -1, 1], ['50% 0 50% 50%', 1, -1], ['0 50% 50% 50%', -1, -1]]; // góc nhọn hướng vào giữa
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  /* Tốc độ xoay không đổi nên chỗ nối giữa hai vòng không giật. open: lúc bắt đầu khép, bloom: hoa đã khép, fold: bắt đầu mở, rest: đã về hình gốc. */
  const LOOP = {time: {duration: 7000, iterations: Infinity}, open: .06, bloom: .28, fold: .78, rest: 1}, ONCE = {time: {duration: 2400}, open: .1, bloom: .42, fold: .6, rest: .95};
  /* Mỗi ô có hai lớp cùng màu: hình gốc và cánh hoa. Đổi hình bằng độ mờ của từng lớp, vì đổi bo góc buộc trình duyệt vẽ lại từng khung. */
  const layers = tile => {
    if (!tile.children.length) {
      const background = getComputedStyle(tile).backgroundColor;
      tile.style.cssText = 'display:grid;background:none';
      for (const borderRadius of ['inherit', PETALS[[...tile.parentNode.children].indexOf(tile)][0]]) Object.assign(tile.appendChild(document.createElement('s')).style, {gridArea: '1/1', background, borderRadius});
      tile.lastChild.style.opacity = 0;
    }
    return tile.children;
  };
  const play = (mark, {time, open, bloom, fold, rest}) => {
    const gap = parseFloat(getComputedStyle(mark).columnGap) / 2 || 0, easing = 'ease-in-out', move = (el, shape) => el.animate([{offset: open, easing}, {...shape, offset: bloom}, {...shape, offset: fold, easing}, {offset: rest}], time);
    const m1 = (open + bloom) / 2, m2 = (fold + rest) / 2; // cánh hoa hiện đủ rồi hình gốc mới mờ đi, để ô không bao giờ nhạt màu
    return [mark.animate({rotate: ['0deg', '360deg']}, time), move(mark, {scale: 1.12}), ...[...mark.children].flatMap((tile, i) => {
      const [square, petal] = layers(tile);
      return [move(tile, {translate: PETALS[i][1] * gap + 'px ' + PETALS[i][2] * gap + 'px'}),
        petal.animate([{opacity: 0}, {opacity: 0, offset: open}, {opacity: 1, offset: m1}, {opacity: 1, offset: m2}, {opacity: 0, offset: rest}, {opacity: 0}], time),
        square.animate([{opacity: 1}, {opacity: 1, offset: m1}, {opacity: 0, offset: bloom}, {opacity: 0, offset: fold}, {opacity: 1, offset: m2}, {opacity: 1}], time)];
    })];
  };
  /* Dừng khi tab ẩn hoặc logo ra ngoài màn hình; đứng yên khi máy bật giảm chuyển động. */
  const loop = mark => {
    let running = [], seen = true;
    const update = () => {
      if (still.matches) { running.forEach(a => a.cancel()); running = []; return; }
      const go = seen && !document.hidden;
      if (go && !running.length) running = play(mark, LOOP);
      else running.forEach(a => go ? a.play() : a.pause());
    };
    new IntersectionObserver(list => { seen = list.at(-1).isIntersecting; update(); }).observe(mark);
    document.addEventListener('visibilitychange', update);
    still.addEventListener('change', update);
  };
  for (const mark of document.querySelectorAll('.brand-mark, .brand .mark')) {
    if (!mark.animate) return;
    if (!mark.closest('.footer-brand')) loop(mark);
    else mark.closest('.brand').addEventListener('pointerenter', () => { if (!still.matches && !mark.getAnimations().length) play(mark, ONCE); });
  }
})();
