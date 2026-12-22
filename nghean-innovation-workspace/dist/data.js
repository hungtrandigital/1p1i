/* Danh mục bài toán dùng chung cho cổng (app.js) và trang quản trị (admin-core.js). Nạp sau data-province.js và data-business.js. */
const program = 'https://beyondpilot.ai/vi/programs/nestle-vietnam-ai-reinvention';
const CHALLENGE_COLUMNS = ['id', 'icon', 'sector', 'area', 'org', 'title', 'desc', 'context', 'beneficiary', 'need', 'kpi', 'data', 'start'];
function parseChallenges(rows, kind) {
  return rows.trim().split('\n').map(line => {
    const cells = line.split('|'), c = Object.fromEntries(CHALLENGE_COLUMNS.map((k, i) => [k, cells[i]?.trim() || '']));
    if (cells.length !== CHALLENGE_COLUMNS.length) console.error('Sai số cột ở đề bài', c.id, cells.length);
    return {...c, kind, ...(c.id.startsWith('ne') ? {source: program} : {sample: true})};
  });
}
const inspirationRows = `
in1|recycle|Nông nghiệp|Toàn tỉnh|Gợi mở sáng tạo|Ý tưởng kinh tế tuần hoàn từ phụ phẩm nông nghiệp|Tìm cơ hội tạo sản phẩm, dịch vụ hoặc mô hình kinh doanh mới từ phụ phẩm và chất thải nông nghiệp.|Sau vụ gặt, rơm nằm kín ruộng mà vụ mới đã sát bên. Thuê người cuốn thì phải chờ máy, nên có nhà châm lửa cho nhanh, khói phủ cả con đường làng. Ở vùng khác, vỏ cam chất sau xưởng ép, vỏ lạc đổ thành đống cạnh nhà máy dầu, bã mía chua dần trong nắng. Mỗi nơi đều thấy tiếc, nhưng thứ ấy nằm đó chỉ là việc phải dọn. // Rơm đã có người mua về trồng nấm, cho bò ăn, vỏ lạc đem đốt lò. Nhiều ý tưởng làm ra được mẫu đẹp rồi dừng, vì chưa hỏi ai sẽ mua đều và tiền xe gom hàng ai trả. // Thứ cồng kềnh, ẩm và mau hỏng thì càng đi xa càng lỗ, nên hãy nghĩ trong phạm vi vài xã. Phụ phẩm có thể còn dư thuốc bảo vệ thực vật, cần kiểm tra nếu làm thức ăn hay đồ dùng tiếp xúc với người. Bắt đầu với một loại, đi theo nó từ ruộng tới người dùng cuối, và hỏi người đang mua xem họ còn thiếu gì.|Nông dân; hợp tác xã; doanh nghiệp|Bản đồ nguồn phụ phẩm; Khách hàng tiềm năng; Mẫu thử hoặc mô hình kinh doanh|Giá trị tạo ra trên mỗi tấn; Lượng phụ phẩm không bị đốt bỏ; Chi phí thu gom|Nghiên cứu công khai, phỏng vấn và mô tả nguồn cung.|Chọn một phụ phẩm và một huyện; Tìm người mua trước khi làm mẫu
in2|heart|Cộng đồng|Toàn tỉnh|Gợi mở sáng tạo|Nâng cao khả năng tiếp cận dịch vụ cho người cao tuổi|Khám phá giải pháp công nghệ hoặc phi công nghệ giúp người cao tuổi dễ dàng tiếp cận tiện ích thiết yếu.|Ông cụ ra bưu điện hỏi chuyện nhận tiền, được bảo giờ làm trên điện thoại cho tiện. Về nhà, ông nhờ cháu cài giúp. Chữ nhỏ, mã xác nhận hiện lên rồi biến mất, bấm nhầm một lần là quay lại từ đầu. Cháu làm hộ cho nhanh, thế là lần sau ông vẫn phải chờ cháu về. // Đã có những buổi hướng dẫn tại nhà văn hóa, các cụ học xong về nhà thì quên, mà ứng dụng cập nhật lại đổi chỗ các nút. Nhiều người đưa luôn điện thoại và mật khẩu cho người khác làm giúp, tiện nhưng dễ bị lợi dụng. // Người cao tuổi không giống nhau: người mắt kém, người run tay, người nghe không rõ, người rất rành công nghệ nhưng sống một mình. Lời giải có thể là một tờ giấy, một quầy có người, một cuộc gọi, chưa chắc là ứng dụng mới. Cần giữ cho họ quyền tự làm và sự kín đáo. Hãy xin phép ngồi cạnh vài người khi họ làm cùng một việc, đừng nhắc, chỉ ghi lại chỗ họ dừng.|Người cao tuổi; người chăm sóc|Bản đồ rào cản; Một thử nghiệm nhỏ; Bài học rút ra|Tỷ lệ tự hoàn thành việc; Số lần cần giúp; Mức tự tin sau khi thử|Khảo sát tự nguyện; không dùng dữ liệu cá nhân khi chưa được phép.|Quan sát năm người làm cùng một việc; Thử giải pháp không cần công nghệ
`;
const baseChallenges = [...parseChallenges(provinceRows, 'government'), ...parseChallenges(businessRows, 'enterprise'), ...parseChallenges(inspirationRows, 'inspiration')];
const splitList = v => String(v || '').split(';').map(x => x.trim()).filter(Boolean);

/* Icon nét 24×24, dùng làm logo loại hình đơn vị. */
const ICONS = {
  chat: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5', doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z', water: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11zM9 15a3 3 0 0 0 3 3', bus: 'M5 5h14v12H5zM5 11h14M8 17v2M16 17v2M8 14h.01M16 14h.01',
  book: 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14', heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11zM8 11h2l1.500-2 1.500 4 1-2h2',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 3-5 6-5s6 2 6 5M16 6a3 3 0 0 1 0 5M18 14c2 .6 3 2.500 3 5', leaf: 'M5 19C5 10 11 5 20 4c0 9-5 15-13 14M5 20c1-5 5-8 9-10',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', cow: 'M6 8c-2 0-3-1-3-3 2 0 3 1 4 2h10c1-1 2-2 4-2 0 2-1 3-3 3v5c0 4-3 7-6 7s-6-3-6-7zM9 11h.01M15 11h.01M9 16h6',
  fish: 'M3 12c3-5 9-6 14-1l4-3v8l-4-3c-5 5-11 4-14-1zM8 11h.01', alert: 'M12 4 3 20h18zM12 10v4M12 17h.01', tree: 'M12 3 6 11h3l-4 6h14l-4-6h3zM12 17v4', map: 'M12 21s7-6.500 7-11a7 7 0 0 0-14 0c0 4.500 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  music: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z', shirt: 'M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-7 2-8 0z', brief: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 12v2',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4', factory: 'M4 20V10l5 3v-3l5 3V5h5v15zM8 17h.01M12 17h.01M16 17h.01', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5', chart: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6',
  tool: 'M14 6a4 4 0 0 1 5-1l-3 3 1 2 2 1 2-3a4 4 0 0 1-6 5l-7 7-2-2 7-7a4 4 0 0 1 1-5z', cup: 'M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M8 5V3M12 5V3', recycle: 'M9 5l3-2 3 5M12 3l4 7M19 13l2 4-3 3h-5M15 17l-2 3 2 2M5 11l-3 5 2 4h5M3 12l3-1 1 3',
  bag: 'M5 8h14l1 12H4zM9 10V7a3 3 0 0 1 6 0v3', cold: 'M12 3v18M4 7.500l16 9M20 7.500l-16 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500', gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C9 7 7 6 7 4.500S10 3 12 7c2-4 5-4 5-2.500S15 7 12 7z',
  truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', port: 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 7v14M8 10h8M4 14c0 4 4 7 8 7s8-3 8-7', cart: 'M3 4h3l2 11h10l2-8H7M9 20h.01M17 20h.01',
  phone: 'M7 3h10v18H7zM11 18h2', bed: 'M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11h.01', mount: 'M3 19l6-11 4 6 2-3 6 8zM17 7h.01', build: 'M5 21V9l7-5 7 5v12M9 21v-6h6v6M9 11h.01M15 11h.01', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400',
  coin: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM14.500 9.500c-1-1-5-1-5 .8s5 1 5 3-4 1.800-5 .7M12 7v10'
};
const iconSvg = name => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + (ICONS[name] || ICONS.chat) + '"/></svg>';
/* Logo: một khuôn chung, màu theo nhóm đơn vị (chính quyền, doanh nghiệp, gợi mở). */
function orgLogo(c, size = '') {
  return '<span class="org-logo-mark kind-' + c.kind + ' ' + size + '">' + iconSvg(ICONS[c.icon] ? c.icon : {government: 'doc', enterprise: 'factory', inspiration: 'chat'}[c.kind]) + '</span>';
}
