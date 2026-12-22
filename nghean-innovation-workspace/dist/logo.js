/* Chuyển động logo, dùng chung cho cổng và trang quản trị: bốn ô xoay, chụm lại thành bông hoa, rồi xoay tiếp về hình gốc.
   Khung đầu và khung cuối không khai báo hình dạng nên luôn khớp logo trong CSS. Chạy một lần khi mở trang và khi rê chuột vào logo. */
(() => {
  const PETALS = [['50% 50% 0 50%', 1, 1], ['50% 50% 50% 0', -1, 1], ['50% 0 50% 50%', 1, -1], ['0 50% 50% 50%', -1, -1]]; // góc nhọn hướng vào giữa
  const TIME = 2400, still = matchMedia('(prefers-reduced-motion: reduce)');
  const play = (mark, delay = 0) => {
    if (still.matches || !mark.animate || mark.getAnimations().length) return;
    const time = {duration: TIME, delay}, gap = parseFloat(getComputedStyle(mark).columnGap) / 2 || 0;
    mark.animate([
      {rotate: '0deg', scale: 1, easing: 'cubic-bezier(.5,0,.6,1)'},
      {rotate: '150deg', scale: 1.12, offset: .42, easing: 'linear'},
      {rotate: '192deg', scale: 1.12, offset: .6, easing: 'cubic-bezier(.3,0,.2,1)'},
      {rotate: '360deg', scale: 1}
    ], time);
    [...mark.children].forEach((tile, i) => {
      const [borderRadius, x, y] = PETALS[i], petal = {borderRadius, translate: x * gap + 'px ' + y * gap + 'px'};
      tile.animate([{offset: .1, easing: 'ease-in-out'}, {...petal, offset: .42}, {...petal, offset: .6, easing: 'ease-in-out'}, {offset: .95}], time);
    });
  };
  const marks = document.querySelectorAll('.brand-mark, .brand .mark');
  marks.forEach(mark => mark.closest('.brand').addEventListener('pointerenter', () => play(mark)));
  if (marks[0]) play(marks[0], 350);
})();
