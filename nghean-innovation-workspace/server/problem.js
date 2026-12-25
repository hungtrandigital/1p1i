/* Lỗi có mã, trả về cho trình duyệt. */
'use strict';
class Problem extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
module.exports = {Problem};
