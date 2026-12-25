/* Trợ lý của bản thử nghiệm v3: phần tra cứu và kịch bản, không đụng tới trang. Nạp sau data-province.js, data-business.js, data-heritage.js và data.js.
   Giao diện (v3.js) chỉ gọi assistant.reply(conversation, {name}) và nhận về {text, steps[], sources[], choices[], draft?}.
   Bản thật thay scripted bằng một hàm gửi conversation lên máy chủ; máy chủ tra cùng ba kho (bài toán đang mở, Kho tri thức, Bảng vàng),
   đưa kết quả cho mô hình AI và trả về đúng hình dạng trên. Giao diện không phải đổi. */
const V3Assistant = (() => {
'use strict';
/* Tên và mô tả lấy nguyên văn từ Kho tri thức của cổng (knowledgeVi trong app.js); tests/version3.test.js kiểm hai nơi khớp nhau. */
const KNOWLEDGE = [
  ['k1', 'Business Model Canvas', 'Mô hình hóa cách một giải pháp tạo giá trị, tiếp cận khách hàng và duy trì dòng thu.'],
  ['k2', 'Design Thinking', 'Phát hiện vấn đề thật bằng thấu hiểu người dùng và lặp lại các phương án thiết kế.'],
  ['k3', 'Lean Startup & MVP', 'Kiểm chứng giả thuyết bằng vòng lặp xây dựng, đo lường và học hỏi.'],
  ['k4', 'Đặc tả yêu cầu & kiến trúc ứng dụng', 'Chuyển vấn đề thành yêu cầu chức năng, phi chức năng, tiêu chí nghiệm thu và cấu trúc dữ liệu.'],
  ['k5', 'Đánh giá tác động & chỉ số kết quả', 'Lập đường cơ sở, đầu ra, kết quả kỳ vọng và cách thu thập bằng chứng.'],
  ['k6', 'Quản trị dữ liệu & AI có trách nhiệm', 'Phân định mô tả dữ liệu, dữ liệu thật, quyền truy cập, chất lượng và kiểm soát đầu ra AI.'],
  ['k7', 'SWOT & kiểm tra giả định', 'Rà soát điểm mạnh, điểm yếu, cơ hội, thách thức rồi chuyển thành giả thuyết kiểm chứng.'],
  ['k8', 'Lập kế hoạch theo mốc nghiệm thu', 'Chia công việc theo đầu ra kiểm tra được, cùng người phụ trách và nguồn lực.']
];
const FIRST_READ = 'k2'; // khung nên đọc trước khi viết tiếp bản nháp đầu tiên

/* ---------- Tra cứu: chấm điểm theo từ, khớp cả khi người viết không gõ dấu ---------- */
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const words = s => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Từ quá chung, không nói lên chủ đề. Viết có dấu thì so đúng chữ, để "bản", "đo", "cá" không bị bỏ nhầm theo "bạn", "do", "cả".
const STOP = new Set('tôi mình em anh chị bạn họ chúng ta là và của cho có không nhưng các một nhiều rất bị được ở tại trong khi thì mà để với người làm cần hay này đó về lên ra vào qua cũng thế nào gì sao đang sẽ đã còn nên từ đến hơn lại việc vẫn muốn thấy như nếu vì bởi do rồi lúc nơi hiện mỗi cái những kia ấy đây ai cách giúp rằng chưa phải thêm biết thật quá cứ bằng đi trên dưới ngoài sau trước nhất mọi từng hết khó dễ ít theo mới cả'.split(' ')), STOP_PLAIN = new Set([...STOP].map(w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')));
const index = text => { const exact = new Set(words(text)); return {exact, folded: new Set([...exact].map(fold)), text: ' ' + words(text).join(' ') + ' ', line: ' ' + words(text).map(fold).join(' ') + ' '}; };
const doc = (kind, type, id, title, tags, body, line, href, extra = {}) => ({kind, type, id, title, line, href, ...extra, at: {title: index(title), tags: index(tags), body: index(body)}});
const WEIGHT = {title: [4, 2], tags: [3, 1.5], body: [1.5, .5]};
/* Người viết có dấu thì chỉ khớp đúng chữ ("thải" không khớp "thai"). Viết không dấu thì phải so bản bỏ dấu, nên đòi ít nhất hai từ cùng khớp. */
function score(d, query) {
  const plain = !/[^\x00-\x7f]/.test(query), stop = w => plain ? STOP_PLAIN.has(w) : STOP.has(w), asked = [...new Set(words(query))].filter(w => w.length > 1 && !stop(w)).slice(0, 24); let total = 0, hits = 0, strong = false;
  for (const w of asked) {
    const f = fold(w); let best = 0;
    for (const [field, [exact, folded]] of Object.entries(WEIGHT)) { const got = plain ? (d.at[field].folded.has(f) ? folded : 0) : d.at[field].exact.has(w) ? exact : 0; if (got > best) { best = got; if (field !== 'body') strong = true; } }
    if (best) { total += best; hits++; }
  }
  // Hai từ đi liền nhau cùng xuất hiện trong tên hoặc mô tả thì chắc hơn hẳn hai từ rời.
  const all = words(query), near = t => ' ' + (plain ? t.map(fold) : t).join(' ') + ' ';
  for (let k = 0; k + 1 < all.length; k++) if (!stop(all[k]) && !stop(all[k + 1])) { const pair = near([all[k], all[k + 1]]); if (d.at.title[plain ? 'line' : 'text'].includes(pair)) { total += 3; strong = true; } else if (d.at.body[plain ? 'line' : 'text'].includes(pair)) total += 1.5; }
  return hits >= (plain ? 2 : 1) && total >= (plain ? 3 : 4) ? {total, strong} : null;
}
let library;
function collections() {
  if (library) return library;
  const first = v => Array.isArray(v) ? v[0] : v;
  return library = {
    challenges: baseChallenges.map(c => doc('challenge', 'Bài toán đang mở', c.id, c.title, c.sector + ' ' + c.area, c.desc + ' ' + c.beneficiary + ' ' + c.need, c.desc, '/#challenge/' + c.id, {beneficiary: c.beneficiary, start: c.start})),
    heritage: [...HERITAGE.past, ...HERITAGE.recent].map((h, k) => doc('heritage', 'Bảng vàng', 'h' + k, first(h.name), '', first(h.place) + ' ' + first(h.text), first(h.when) + ' · ' + first(h.place), '/#records')),
    knowledge: KNOWLEDGE.map(([id, title, desc]) => doc('knowledge', 'Kho tri thức', id, title, '', desc, desc, '/#knowledge'))
  };
}
/* Kết quả thứ hai trở đi phải gần bằng kết quả đầu, để không kéo theo bài chỉ trùng một từ. need: điểm tối thiểu; strong: phải trùng ở tên hoặc lĩnh vực, nơi chốn. */
function top(list, query, n, {need = 0, strong = false} = {}) {
  const found = list.map(d => [score(d, query), d]).filter(x => x[0] && x[0].total >= need && (!strong || x[0].strong)).sort((a, b) => b[0].total - a[0].total);
  return found.filter(x => x[0].total >= Math.max(need, found[0][0].total * .7)).slice(0, n).map(x => x[1]);
}
function retrieve(query) {
  const lib = collections();
  return {challenges: top(lib.challenges, query, 2), heritage: top(lib.heritage, query, 1, {need: 5, strong: true}), knowledge: top(lib.knowledge, query, 1, {need: 5, strong: true})};
}

/* ---------- Kịch bản: bốn lượt, mỗi lượt tính lại từ cả cuộc trò chuyện nên không giữ trạng thái riêng ---------- */
const splitList = v => String(v || '').split(';').map(x => x.trim()).filter(Boolean);
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);
const quote = d => '“' + d.title + '”';
const card = d => ({type: d.type, title: d.title, line: d.line, href: d.href});
const OPENERS = ['Rác thải sinh hoạt dồn ứ ở khu tôi ở', 'Nước ao tôm đổi bất thường mà không biết trước', 'Người lớn tuổi khó dùng dịch vụ trên điện thoại', 'Nghề dệt thổ cẩm ít người trẻ theo'];
const PEOPLE = ['Người dân quanh nơi tôi sống', 'Học sinh, sinh viên', 'Hộ sản xuất, kinh doanh nhỏ'];
const ANGLES = ['Thử một mẫu nhỏ với vài người dùng thật', 'Gom thông tin đang rời rạc về một chỗ dễ xem', 'Sắp lại cách làm hiện nay, chưa cần công nghệ'];
function titleOf(text) {
  const one = text.split(/[.!?\n]/)[0].trim() || text.trim(), short = one.length > 80 ? one.slice(0, 80).replace(/\s+\S*$/, '') + '…' : one;
  return upper(short);
}
const scripted = {
  async reply(conversation, {name = ''} = {}) {
    const said = conversation.filter(m => m.role === 'user').map(m => String(m.text).trim()), hello = name ? 'Chào ' + name + '. ' : 'Chào bạn. ';
    if (!said.length) return {steps: [], sources: [], text: hello + 'Điều gì ở nơi bạn sống, học tập hay làm việc khiến bạn trăn trở và muốn nó khác đi? Kể bằng lời của bạn, một hai câu là đủ.', choices: OPENERS};
    const found = retrieve(said[0]), main = found.challenges[0];
    if (said.length === 1) {
      const sources = [...found.challenges, ...found.heritage, ...found.knowledge], no = d => ' [' + (sources.indexOf(d) + 1) + ']';
      let text = found.challenges.length
        ? 'Tôi tìm thấy ' + found.challenges.length + ' bài toán đang mở gần với điều bạn kể: ' + found.challenges.map(d => quote(d) + no(d)).join(' và ') + '.'
        : 'Tôi chưa tìm thấy bài toán đang mở nào khớp với điều bạn kể. Bạn vẫn đi tiếp được theo hướng ý tưởng tự do.';
      if (found.heritage.length) text += ' Trên Bảng vàng có một câu chuyện liên quan: ' + quote(found.heritage[0]) + no(found.heritage[0]) + '.';
      if (found.knowledge.length) text += ' Kho tri thức có ' + quote(found.knowledge[0]) + no(found.knowledge[0]) + '.';
      return {steps: ['Tra Bài toán đang mở', 'Tra Kho tri thức', 'Tra Bảng vàng'], sources: sources.map(card), text: text + ' Để ý tưởng trúng hơn: ai là người chịu ảnh hưởng nhiều nhất?',
        choices: main ? splitList(main.beneficiary).slice(0, 3).map(upper) : PEOPLE};
    }
    if (said.length === 2) {
      const starts = main ? splitList(main.start).slice(0, 3) : [];
      return starts.length
        ? {steps: ['Đọc gợi ý bắt đầu của bài toán'], sources: [card(main)], text: 'Với ' + quote(main) + ' [1], nơi đặt bài toán gợi ý bắt đầu từ những việc dưới đây. Bạn nghiêng về hướng nào, hay có cách riêng?', choices: starts}
        : {steps: [], sources: [], text: 'Bạn định giải quyết theo hướng nào? Chọn một gợi ý hoặc viết cách của bạn.', choices: ANGLES};
    }
    if (said.length === 3) {
      const story = top(collections().heritage, said[0] + ' ' + said[2], 1, {need: 5, strong: true})[0], read = collections().knowledge.find(d => d.id === FIRST_READ), sources = [main, story, read].filter(Boolean), no = d => ' [' + (sources.indexOf(d) + 1) + ']';
      let text = 'Tôi đã gom ba câu trả lời của bạn thành bản nháp dưới đây, ' + (main ? 'gắn với bài toán ' + quote(main) + no(main) + '.' : 'theo hướng ý tưởng tự do.');
      if (story) text += ' Bạn có thể xem ' + quote(story) + no(story) + ' trên Bảng vàng để biết người đi trước đã làm thế nào.';
      text += ' Trước khi viết tiếp, nên đọc ' + quote(read) + no(read) + ' trong Kho tri thức. Nội dung là lời của bạn, tôi chỉ sắp lại; hãy đọc và sửa cho đúng ý mình.';
      return {steps: ['Tra bài toán liên quan', 'Đối chiếu Bảng vàng', 'Soạn bản nháp'], sources: sources.map(card), text, choices: [],
        draft: {title: titleOf(said[0]), problem: said[0], users: said[1], solution: said[2], challenge: main ? main.id : '', challengeTitle: main ? main.title : ''}};
    }
    return {steps: [], sources: [], text: 'Bản nháp ở trên vẫn còn nguyên. Bạn có thể lưu để soạn tiếp, hoặc bấm “Làm lại” để kể một câu chuyện khác.', choices: []};
  }
};
return {reply: scripted.reply, retrieve, fold, KNOWLEDGE};
})();
