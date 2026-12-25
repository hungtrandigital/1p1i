/* Chạy trước khi vẽ trang: "js" bật phần tương tác, "dong" bật chuyển động. Thiếu cả hai, trang vẫn đọc được đầy đủ. */
document.documentElement.classList.add('js');
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('dong');
