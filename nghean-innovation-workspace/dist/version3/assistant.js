/* Trợ lý của bản thử nghiệm v3: phần tra cứu và kịch bản, không đụng tới trang. Nạp sau data-province.js, data-business.js, data-heritage.js và data.js.
   Giao diện (v3.js) chỉ gọi assistant.reply(conversation, {name, ideas}) và nhận về {text, steps[], sources[], choices[], draft?, tip?, summary?, dossier?, progress?, carry?}. progress: đang ở chặng nào trong năm chặng; carry: mọi ô đã có tới lúc này và bước của cổng cần mở, để người dùng dừng và lưu ở bất cứ đâu; summary: thẻ tóm tắt một chặng; dossier: thẻ hồ sơ cuối, kèm các mục cổng cần mà còn thiếu. draft.fresh: chuyện do người dùng tự nêu, chưa có bài toán đang mở nào gần; kèm draft.rows (các dòng để hiện).
   Bản thật thay scripted bằng một hàm gửi conversation lên máy chủ; máy chủ tra cùng ba kho (bài toán đang mở, Kho tri thức, Bảng vàng),
   đưa kết quả cho mô hình AI và trả về đúng hình dạng trên cho từng chặng (kể chuyện, tìm hiểu thêm, lên kế hoạch, làm thử, gửi đi). Giao diện không phải đổi. */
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
const FIRST_READ = 'k2'; // gợi ý đọc thêm kèm bản nháp đầu tiên; đặt sẵn, không phải kết quả tra cứu

/* ---------- Tra cứu theo cụm từ, khớp cả khi người viết không gõ dấu ---------- */
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const words = s => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const phrases = s => String(s).split(/[.,;:!?()\n]+/).map(words).filter(p => p.length);
// Từ quá chung, không nói lên chủ đề. Viết có dấu thì so đúng chữ, để "bản", "đo", "cá" không bị bỏ nhầm theo "bạn", "do", "cả".
const STOP = new Set('tôi mình em anh chị bạn họ chúng ta là và của cho có không nhưng các một nhiều rất bị được ở tại trong khi thì mà để với người làm cần hay này đó về lên ra vào qua cũng thế nào gì sao đang sẽ đã còn nên từ đến hơn lại việc vẫn muốn thấy như nếu vì bởi do rồi lúc nơi hiện mỗi cái những kia ấy đây ai cách giúp rằng chưa phải thêm biết thật quá cứ bằng đi trên dưới ngoài sau trước nhất mọi từng hết khó dễ ít theo mới cả'.split(' ')), STOP_PLAIN = new Set([...STOP].map(fold));
/* Cụm từ người dân hay dùng mà tên và mô tả của mục không có (tên ghi "chất thải", người dân nói "rác thải"). Viết tay, chỉ thêm khi mục thật sự nói về việc đó.
   Bản thật không cần bảng này: tra theo nghĩa (embedding) làm thay. */
const KEYWORDS = {
  na1: 'phản ánh hiện trường, kiến nghị của dân', na2: 'rác thải, rác sinh hoạt, thu gom rác, xe rác, rác dồn ứ, điểm tập kết rác', na3: 'thủ tục hành chính, hồ sơ hành chính, một cửa, nộp hồ sơ',
  na4: 'đèn đường, đường tối, tối om, chiếu sáng', na5: 'đường ngập, ngập nước, ngập lụt, điểm ngập, mưa ngập, mưa là ngập, mưa to, nhà ngập', na6: 'xe buýt, tuyến buýt, đi học bằng xe buýt', na7: 'mạng yếu, học qua mạng, học online, mất mạng',
  na8: 'tiêm chủng, khám thai, lịch tiêm', na9: 'người già neo đơn, người cao tuổi, sống một mình', na10: 'sâu bệnh, cây cam, vườn cam', na11: 'tưới chè, đồi chè, cây chè', na12: 'sản phẩm ocop, đặc sản quê',
  na13: 'vật nuôi, chăn nuôi, nuôi bò, nuôi lợn, dịch bệnh vật nuôi, dịch tả lợn', na14: 'tàu cá, đi biển, ngư dân, ngư trường', na15: 'sạt lở, lũ quét, lũ lụt, mưa lũ, lũ ống', na16: 'cháy rừng, rừng cháy, đốt rừng',
  na17: 'nước giếng, nước sạch, nước sinh hoạt, nước nhiễm phèn', na18: 'du lịch, quê bác, tour du lịch', na19: 'dân ca, ví giặm, hát ví', na20: 'thổ cẩm, dệt thổ cẩm, nghề dệt',
  na21: 'thất nghiệp, tìm việc, tìm được việc, việc làm, lao động về quê', na22: 'hướng nghiệp, chọn nghề, chọn ngành', na23: 'lừa đảo, lừa đảo qua mạng, cuộc gọi lừa đảo', na24: 'bệnh viện quá tải, chờ khám, xếp hàng khám, khám bệnh',
  na25: 'nước thải, làng nghề, ô nhiễm làng nghề', na26: 'rác nhựa, rác bãi biển, rác trên biển', na27: 'tài liệu giấy, kho lưu trữ', na28: 'công việc cấp xã, cán bộ xã',
  dn04: 'mật ong, mật ong giả', dn08: 'ao tôm, nuôi tôm, nước ao', dn26: 'du lịch biển, khách du lịch, vắng khách, khách biển', dn27: 'homestay, đặt phòng homestay, trùng phòng', dn32: 'gạch không nung', dn45: 'đồ điện tử cũ, rác điện tử',
  in1: 'phụ phẩm nông nghiệp, rơm rạ, kinh tế tuần hoàn', in2: 'người lớn tuổi, người cao tuổi, người già, bố mẹ già, bố mẹ tôi già, ông bà già, ông bà tôi già, dùng dịch vụ, dịch vụ công trực tuyến',
  h4: 'thổ cẩm, dệt thổ cẩm, nghề dệt', h5: 'dân ca, ví giặm', h9: 'gạch không nung, gạch đất', h11: 'cá lồng, nuôi cá lồng, lồng cá'
};
const index = text => { const parts = phrases(text), all = parts.flat(); return {exact: new Set(all), folded: new Set(all.map(fold)), text: ' ' + parts.map(p => p.join(' ')).join(' | ') + ' ', line: ' ' + parts.map(p => p.map(fold).join(' ')).join(' | ') + ' '}; };
const doc = (kind, type, id, title, area, body, line, href, open, extra = {}) => ({kind, type, id, title, line, href, open, ...extra, at: {title: index(title), keys: index(KEYWORDS[id] || ''), body: index(body), area: index(area)}});
/* Cụm chỉ một nhóm người, một mùa hay một từ ghép quá chung: có trong tên hoặc mô tả của nhiều bài không cùng chủ đề, nên không tính là cụm khớp ở tên và mô tả. Trong từ khóa viết tay thì vẫn tính. */
const BLAND = new Set(['học sinh', 'sinh viên', 'nông dân', 'người dân', 'giáo viên', 'hợp tác', 'tác xã', 'mặt trời', 'mùa hè', 'mùa khô', 'mùa mưa', 'nguồn gốc'].flatMap(p => [' ' + p + ' ', ' ' + fold(p) + ' ']));
const WORD = {title: 4, keys: 3, body: 1.5, area: .5}, PAIR = {title: 3, keys: 3, body: 1.5}, COMMON = 4, GAP = 4;
/* Một mục chỉ được coi là khớp khi có ít nhất một cụm hai tiếng đi liền (không tính từ chung, trừ khi nó kẹp giữa hai tiếng) của câu hỏi nằm trong tên, từ khóa hoặc mô tả, và ít nhất hai tiếng trùng. Cụm ở tên (không có trong từ khóa) thì phải thêm một tiếng trùng nữa, cụm chỉ ở mô tả thì phải có hai cụm, vì "học sinh", "nông dân" có trong nhiều bài không cùng chủ đề.
   Cụm có ở quá nhiều mục ("an toàn", "du lịch") không nói lên chủ đề, nên chỉ tính khi nó nằm trong từ khóa viết tay. Lĩnh vực và địa bàn chỉ cộng điểm, không làm nên một kết quả.
   Viết có dấu thì so đúng chữ ("thải" không khớp "thai"); viết không dấu thì so bản bỏ dấu. Cùng một luật cho cả hai. */
function score(d, query, list) {
  const plain = !/[^\x00-\x7f]/.test(query), stop = w => plain ? STOP_PLAIN.has(w) : STOP.has(w), side = plain ? 'line' : 'text', seen = new Set(); let total = 0, hits = 0, pairs = 0, keyed = false, strong = false;
  const has = (field, w) => plain ? d.at[field].folded.has(w) : d.at[field].exact.has(w);
  for (const part of phrases(query).slice(0, 12)) {
    for (const w of part) { if (w.length < 2 || stop(w) || seen.has(w) || seen.size >= 24) continue; seen.add(w); const field = Object.keys(WORD).find(f => has(f, w)); if (field) { total += WORD[field]; hits++; } }
    for (let k = 0; k + 1 < part.length; k++) {
      // Hai tiếng liền nhau, hoặc hai tiếng kẹp một từ chung ở giữa ("gạch không nung", "mưa là ngập").
      const end = stop(part[k]) ? 0 : !stop(part[k + 1]) ? k + 2 : k + 2 < part.length && !stop(part[k + 2]) ? k + 3 : 0; if (!end) continue;
      const pair = ' ' + part.slice(k, end).join(' ') + ' ';
      if (d.at.keys[side].includes(pair)) { total += PAIR.keys; pairs++; keyed = strong = true; continue; }
      if (BLAND.has(pair)) continue;
      const field = ['title', 'body'].find(f => d.at[f][side].includes(pair));
      if (!field || list.filter(x => x.at.title[side].includes(pair) || x.at.body[side].includes(pair)).length > COMMON) continue;
      total += PAIR[field]; pairs++; if (field === 'title') strong = true;
    }
  }
  // Cả một cụm từ khóa nhiều tiếng nằm nguyên trong câu hỏi thì là khớp từ khóa, kể cả khi cụm gồm toàn từ chung ("sống một mình") nên không tạo được cặp nào ở trên.
  if (!keyed) { const asked = ' ' + phrases(query).map(part => (plain ? part.map(fold) : part).join(' ')).join(' | ') + ' '; if (d.at.keys[side].split(' | ').map(k => k.trim()).some(k => k.includes(' ') && asked.includes(' ' + k + ' '))) return {total: total + PAIR.keys, strong: true};
    // Từ khóa hai tiếng (không tiếng nào là từ chung) mà người viết chen vài tiếng vào giữa, đúng thứ tự: "rừng quê tôi hay bị cháy" vẫn là "rừng cháy".
    const two = d.at.keys[side].split(' | ').map(k => k.trim().split(' ')).filter(k => k.length === 2 && !stop(k[0]) && !stop(k[1]));
    for (const part of phrases(query).slice(0, 12)) { const w = plain ? part.map(fold) : part; if (two.some(([a, b]) => w.some((x, i) => x === a && w.slice(i + 1, i + 1 + GAP + 1).includes(b)))) return {total: total + PAIR.keys, strong: true}; } }
  return pairs && hits >= 2 && (keyed || (strong ? hits >= 3 : pairs >= 2)) ? {total, strong} : null;
}
let library;
function collections() {
  if (library) return library;
  const first = v => Array.isArray(v) ? v[0] : v;
  return library = {
    challenges: baseChallenges.map(c => doc('challenge', 'Bài toán đang mở', c.id, c.title, c.sector + ', ' + c.area, c.desc + '. ' + c.beneficiary + '. ' + c.need, c.desc, '/#challenge/' + c.id, 'Mở bài toán', {beneficiary: c.beneficiary, start: c.start})),
    // Cổng chưa có đường dẫn tới từng câu chuyện hay từng tài liệu, nên thẻ nguồn ghi rõ là mở cả danh sách.
    heritage: [...HERITAGE.past, ...HERITAGE.recent].map((h, k) => doc('heritage', 'Bảng vàng', 'h' + k, first(h.name), '', first(h.place) + '. ' + first(h.text), first(h.when) + ' · ' + first(h.place), '/#records', 'Mở Bảng vàng')),
    knowledge: KNOWLEDGE.map(([id, title, desc]) => doc('knowledge', 'Kho tri thức', id, title, '', desc, desc, '/#knowledge', 'Mở Kho tri thức'))
  };
}
/* Kết quả đứng đầu chỉ cần khớp. strong: cụm từ phải nằm ở tên hoặc từ khóa. Kết quả thứ hai luôn phải như vậy và gần bằng kết quả đầu, để không kéo theo bài chỉ trùng ở mô tả. */
function top(list, query, n, strong = false) {
  const found = list.map(d => [score(d, query, list), d]).filter(x => x[0] && (!strong || x[0].strong)).sort((a, b) => b[0].total - a[0].total);
  return found.filter((x, k) => !k || (x[0].strong && x[0].total >= found[0][0].total * .7)).slice(0, n).map(x => x[1]);
}
function retrieve(query) {
  const lib = collections();
  return {challenges: top(lib.challenges, query, 2), heritage: top(lib.heritage, query, 1, true), knowledge: top(lib.knowledge, query, 1, true)};
}

/* ---------- Kịch bản: bốn lượt, mỗi lượt tính lại từ cả cuộc trò chuyện nên không giữ trạng thái riêng ---------- */
const splitList = v => String(v || '').split(';').map(x => x.trim()).filter(Boolean);
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);
const quote = d => '“' + d.title + '”';
const card = d => ({type: d.type, title: d.title, line: d.line, href: d.href, open: d.open});
// Gợi ý cuối cố ý không có trong dữ liệu, để người trình bày cho thấy trợ lý làm gì khi chưa có bài toán nào gần.
const OPENERS = ['Rác thải sinh hoạt dồn ứ ở khu tôi ở', 'Nước ao tôm đổi bất thường mà không biết trước', 'Người lớn tuổi khó dùng dịch vụ trên điện thoại', 'Nghề dệt thổ cẩm ít người trẻ theo', 'Khu tôi ở gần như không có sân chơi cho trẻ nhỏ'];
const PEOPLE = ['Chính tôi và người nhà', 'Bà con hàng xóm quanh tôi', 'Mấy bạn học sinh, sinh viên'];
const ANGLES = ['Làm thử ở một chỗ nhỏ xem sao', 'Gom thông tin về một chỗ cho dễ xem', 'Sắp lại cách đang làm, chưa cần máy móc gì'];
/* Lời trợ lý: tiếng nói thường ngày, mỗi lượt một câu hỏi. Tên ô của cổng (vấn đề, người dùng, hướng giải quyết) không hiện với người dùng; v3.js chỉ ghép câu trả lời vào các ô đó khi chuyển sang cổng. */
const ASK_WHO = 'ai hay gặp cảnh này nhất?', ASK_TRY = 'Nếu được làm một việc để đỡ hơn, bạn muốn thử gì trước?', LOOKED = ['Tìm trong Bài toán đang mở', 'Tìm trong Kho tri thức', 'Tìm trong Bảng vàng'];
const OTHER = 'Chuyện của tôi khác các bài toán này'; // người dùng chọn câu này thì trợ lý thôi gắn với bài toán có sẵn
/* Điều người dùng kể chưa có trong các bài toán đang mở: vẫn cùng họ phát triển thành ý tưởng. Trợ lý chỉ hỏi cho rõ và sắp lại lời của họ, không thêm dữ kiện, không dẫn nguồn. */
const FRESH = [
  ['where', 'Ở đâu', 'Chuyện này bạn gặp ở đâu vậy?', ['Ngay khu tôi ở', 'Ở trường tôi học', 'Ở chỗ tôi làm']],
  ['users', 'Ai hay gặp', 'Ai hay gặp cảnh này nhất, bạn hay bà con quanh đó?', PEOPLE],
  ['signal', 'Có hay xảy ra không', 'Chuyện này có hay xảy ra không, bạn thấy rõ nhất là lúc nào?', ['Ngày nào tôi cũng gặp', 'Tuần nào cũng vài lần', 'Theo mùa, theo đợt thôi']],
  ['tried', 'Lâu nay xoay xở', 'Lâu nay mọi người xoay xở thế nào?', ['Chưa ai làm gì cả', 'Có làm nhưng chưa ăn thua', 'Tôi cũng chưa rõ']],
  ['solution', 'Bạn muốn thử gì', ASK_TRY, ANGLES]
];
function titleOf(text) {
  const one = text.split(/[.!?\n]/)[0].trim() || text.trim(), short = one.length > 80 ? one.slice(0, 80).replace(/\s+\S*$/, '') + '…' : one;
  return upper(short);
}
function fresh(said, switched) {
  const answers = said.slice(1), n = answers.length, tip = card(collections().knowledge.find(d => d.id === FIRST_READ));
  if (n < FRESH.length) {
    const [, , ask, choices] = FRESH[n];
    if (n) return {steps: [], sources: [], text: ask, choices};
    return switched
      ? {steps: [], sources: [], text: 'Vậy mình theo chuyện của riêng bạn, không gắn với bài toán có sẵn nữa. Mình hỏi thêm vài câu rồi ghi lại bằng chính lời của bạn nhé. ' + ask, choices}
      : {steps: LOOKED, sources: [], text: 'Mình chưa tìm thấy bài toán đang mở nào gần với chuyện bạn kể, nên không gợi ý bài nào. Không sao, đây là chuyện do chính bạn nêu, mình với bạn cứ nghĩ tiếp cho thành ý tưởng. Mình hỏi thêm vài câu rồi ghi lại bằng chính lời của bạn nhé. ' + ask, choices};
  }
  const got = Object.fromEntries(FRESH.map(([key], k) => [key, answers[k]])), rows = FRESH.filter(([key]) => !['users', 'solution'].includes(key)).map(([key, label]) => [label, got[key]]);
  return {steps: ['Ghi lại lời của bạn', 'Viết bản nháp'], sources: [], choices: [], tip,
    text: 'Mình đã ghi các câu trả lời của bạn thành bản nháp dưới đây. Tất cả là lời của bạn; mình không thêm gì vào, cũng không có nguồn nào để dẫn vì chưa có bài toán đang mở nào gần chuyện này. Bạn mở bản nháp ra viết tiếp lúc nào cũng được, như mọi ý tưởng khác.',
    draft: {fresh: true, title: titleOf(said[0]), problem: [said[0], ...rows.map(([label, value]) => label + ': ' + value)].join('\n'), users: got.users, solution: got.solution, challenge: '', challengeTitle: '', rows: [['Chuyện gì đang xảy ra', said[0]], ...rows.slice(0, 1), [FRESH[1][1], got.users], ...rows.slice(1), [FRESH[4][1], got.solution]]}};
}
/* ---------- Các chặng sau bản nháp: cùng người dùng đi tới một hồ sơ gửi được ----------
   Mỗi câu hỏi ứng với đúng một ô của cổng (fieldConfig trong app.js): [ô, bước của cổng, chặng, nhãn trên thẻ, câu hỏi, gợi ý trả lời].
   Người dùng có thể bấm "Để sau": ô đó để trống và thẻ hồ sơ nói rõ. Bản thật: mô hình trả về cùng hình dạng cho từng chặng. */
const CONTINUE = 'Đi tiếp với mình', SKIP = 'Để sau', FILL = 'Trả lời nốt bây giờ';
const LEGS = ['Kể chuyện', 'Tìm hiểu thêm', 'Lên kế hoạch', 'Làm thử', 'Gửi đi'];
const LATER = [
  ['evidence', 1, 1, 'Bạn biết chuyện này qua đâu', 'Bạn biết chuyện này qua đâu, tự thấy hay nghe ai kể?', ['Tôi thấy tận mắt', 'Tôi nghe bà con kể lại', 'Tôi có ảnh hoặc ghi chép']],
  ['assumptions', 1, 1, 'Điều còn chưa chắc', 'Có điều gì bạn đang đoán mà chưa chắc, muốn hỏi lại cho rõ không?', ['Chưa chắc mọi người chịu làm theo', 'Chưa rõ tốn kém bao nhiêu', 'Chưa biết ai sẽ đứng ra lo']],
  ['risks', 1, 1, 'Chỗ dễ vướng', 'Nếu làm thử, bạn sợ vướng chỗ nào nhất?', ['Sợ làm được ít bữa rồi bỏ', 'Sợ không ai ủng hộ', 'Sợ thiếu người, thiếu tiền']],
  ['outcome', 2, 2, 'Thế nào là được', 'Làm tới đâu thì bạn thấy là được rồi?', ['Bà con đỡ vất vả thấy rõ', 'Có một chỗ làm thử chạy ổn', 'Có người chịu làm theo']],
  ['milestones', 2, 2, 'Việc làm trước, làm sau', 'Việc đầu tiên bạn sẽ làm là gì, xong rồi tới việc nào?', ['Hỏi chuyện vài người trong cuộc trước', 'Rủ thêm một hai người cùng làm', 'Làm thử một bản đơn giản']],
  ['resources', 2, 2, 'Cần ai, cần gì', 'Để làm được, bạn cần ai giúp và cần thêm những gì?', ['Cần người rành kỹ thuật', 'Cần xã, phường hoặc nhà trường ủng hộ', 'Cần một ít kinh phí']],
  ['deliverables', 3, 3, 'Có gì trong tay khi xong', 'Làm xong thì bạn có cái gì trong tay để đưa cho người khác dùng?', ['Một bản hướng dẫn làm theo', 'Một mẫu làm thử', 'Một ứng dụng hoặc trang web nhỏ']],
  ['tests', 3, 3, 'Thử ở đâu, với ai', 'Bạn định đem nó ra thử ở đâu, với ai?', ['Thử với vài hộ quanh nhà', 'Thử trong lớp, trong trường tôi', 'Nhờ người trong nghề xem giúp']]
];
const REQUIRED = ['problem', 'solution', 'outcome', 'deliverables']; // như SEND_FIELDS của cổng: thiếu một trong các ô này thì cổng chưa cho gửi
const LEG_TIP = {1: 'k7', 2: 'k8'}; // gợi ý đọc thêm đặt sẵn cho từng chặng, không phải kết quả tra cứu
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
function later(base, rest, demo) {
  const d = base.draft, fields = {title: d.title, problem: d.problem, users: d.users, solution: d.solution}, story = d.problem.split('\n')[0];
  const carry = stage => ({...Object.fromEntries(Object.entries(fields).filter(([, v]) => v)), challenge: d.challenge, stage}), out = (at, stage, r) => ({steps: [], sources: [], choices: [], ...r, progress: {legs: LEGS, at}, carry: carry(stage)});
  const go = rest.indexOf(CONTINUE);
  if (!rest.length) return out(0, 0, {...base, text: base.text + ' Muốn mình đi cùng bạn tới lúc có hồ sơ gửi được thì bấm “' + CONTINUE + '”. Còn muốn dừng ở đây thì bạn mở bản nháp ra viết tiếp.', choices: [CONTINUE]});
  if (go < 0) return out(0, 0, {text: 'Bản nháp ở trên vẫn còn nguyên. Bạn bấm “' + CONTINUE + '” để mình đi cùng bạn, bấm “Mở bản nháp để viết tiếp” để dừng ở đây, hoặc bấm “Làm lại” để kể chuyện khác.', choices: [CONTINUE]});
  const answers = rest.slice(go + 1), n = Math.min(answers.length, LATER.length), value = a => a === SKIP ? '' : a, question = q => ({text: q[4], choices: [...q[5], SKIP]});
  LATER.slice(0, n).forEach((q, k) => { fields[q[0]] = value(answers[k]); });
  const rowsOf = leg => LATER.filter(q => q[2] === leg).map(q => [q[3], fields[q[0]] || '']), tipOf = leg => card(collections().knowledge.find(x => x.id === LEG_TIP[leg]));
  if (n < LATER.length) {
    const q = LATER[n], leg = q[2], ask = question(q);
    if (n && LATER[n - 1][2] === leg) return out(leg, q[1], ask);
    if (leg === 1) {
      // Việc của trợ lý ở chặng này: tìm xem đã có ai làm gần giống chưa, trong Bảng vàng và trong các bài toán đang mở khác.
      const lib = collections(), ask2 = story + '. ' + d.solution, near = [...top(lib.heritage, ask2, 1, true), ...top(lib.challenges, ask2, 2).filter(c => c.id !== d.challenge).slice(0, 1)], no = x => ' [' + (near.indexOf(x) + 1) + ']';
      const told = near.find(x => x.kind === 'heritage'), asked = near.find(x => x.kind === 'challenge');
      const seen = near.length ? [told && 'Mình tìm thấy trên Bảng vàng ' + quote(told) + no(told) + '. Bạn mở ra xem người ta làm thế nào.', asked && (told ? 'Trong các bài toán đang mở cũng có ' : 'Mình tìm thấy trong các bài toán đang mở ') + quote(asked) + no(asked) + ', gần với chuyện của bạn. Bạn mở ra xem người ta đang cần gì.'].filter(Boolean).join(' ') + ' Xem xong mình nói tiếp.' : (d.challenge ? 'Ngoài bài toán bạn đang gắn, mình' : 'Mình') + ' tìm trên Bảng vàng và trong các bài toán đang mở rồi, chưa thấy ai làm gần giống chuyện của bạn, nên chưa có gì thêm để bạn so.';
      return out(leg, q[1], {steps: ['Tìm trên Bảng vàng xem đã có ai làm gần giống chưa', 'Tìm trong các bài toán đang mở'], sources: near.map(card), tip: tipOf(leg), text: 'Được, mình đi cùng bạn. Trước hết mình xem đã có ai làm gần giống chưa. ' + seen + ' ' + ask.text, choices: ask.choices});
    }
    // Cả chặng trước để sau thì không dựng thẻ tóm tắt rỗng: nói thẳng là chưa có gì.
    const blank = rowsOf(leg - 1).every(r => !r[1]);
    if (leg === 2) return out(leg, q[1], blank ? {tip: tipOf(leg), text: 'Phần tìm hiểu bạn để sau cả, mình ghi là chưa có gì. Giờ mình với bạn lên kế hoạch nhé. ' + ask.text, choices: ask.choices} : {steps: ['Ghi lại phần tìm hiểu'], summary: {title: 'Phần tìm hiểu của bạn', rows: rowsOf(1)}, tip: tipOf(leg), text: 'Mình ghi lại phần tìm hiểu ở trên rồi. Giờ mình với bạn lên kế hoạch nhé. ' + ask.text, choices: ask.choices});
    return out(leg, q[1], blank ? {text: 'Phần kế hoạch bạn để sau cả, mình ghi là chưa có gì. Giờ tới phần làm thử. ' + ask.text, choices: ask.choices} : {steps: ['Xếp câu trả lời của bạn thành kế hoạch ngắn'], summary: {title: 'Kế hoạch ngắn của bạn', rows: rowsOf(2)}, text: 'Đây là kế hoạch ngắn, toàn bằng lời của bạn; mình không thêm con số, ngày tháng hay tên ai vào. Giờ tới phần làm thử. ' + ask.text, choices: ask.choices});
  }
  // Chặng cuối: gom thành hồ sơ, so với những ô cổng cần để gửi. Thiếu ô nào thì hỏi lại nếu người dùng muốn.
  // "Trả lời nốt bây giờ" có thể được bấm nhiều lần, và câu hỏi lại cũng để sau được: đi dọc phần còn lại, ghi từng câu trả lời ngay khi có, để dừng và lưu lúc nào cũng mang theo đủ.
  const need = () => REQUIRED.filter(k => !fields[k]); let tail = answers.slice(LATER.length);
  for (;;) {
    const gaps = need(), fill = gaps.length ? tail.indexOf(FILL) : -1; if (fill < 0) break;
    const more = tail.slice(fill + 1); let used = 0, open = '';
    for (const k of gaps) { if (used >= more.length) { open = k; break; } fields[k] = value(more[used++]); }
    if (open) { const ask = question(LATER.find(x => x[0] === open)); return out(4, 3, {...ask, text: (used ? '' : 'Được, mình hỏi lại nhé. ') + ask.text}); }
    tail = more.slice(used);
  }
  const label = k => k === 'problem' ? 'Chuyện gì đang xảy ra' : k === 'solution' ? 'Bạn muốn thử gì' : LATER.find(q => q[0] === k)[3], missing = need().map(k => lower(label(k)));
  const open = demo ? 'Mở hồ sơ để xem lại' : 'Mở hồ sơ để xem lại và gửi', only = 'Tài khoản xem thử chỉ để xem, không gửi được hồ sơ; muốn gửi thì bạn đăng ký tài khoản riêng.';
  if (tail.length) return out(4, 3, {text: 'Hồ sơ ở trên vẫn còn nguyên. Bạn bấm “' + open + '”, hoặc bấm “Làm lại” để kể chuyện khác.' + (missing.length ? ' Còn thiếu ' + missing.join(', ') + '; bấm “' + FILL + '” nếu bạn muốn trả lời luôn.' : ''), choices: missing.length ? [FILL] : []});
  const rows = [['Tên ý tưởng', fields.title], ...(d.rows || [['Chuyện gì đang xảy ra', d.problem], ['Ai hay gặp', d.users], ['Bạn muốn thử gì', d.solution]]), ...(d.challengeTitle ? [['Gắn với bài toán', d.challengeTitle]] : []), ...[1, 2, 3].flatMap(rowsOf)];
  return out(4, 3, {steps: ['Gom mọi câu trả lời thành một hồ sơ', 'So với những mục cổng cần để gửi'], choices: missing.length ? [FILL] : [],
    dossier: {title: fields.title, fresh: !!d.fresh, rows, missing, open, note: demo ? 'Chưa có gì được gửi đi. ' + only : 'Chưa có gì được gửi đi. Bạn mở hồ sơ, đọc lại rồi tự bấm “Gửi hồ sơ” ở đó.'},
    text: missing.length ? 'Hồ sơ của bạn ở dưới đây, toàn bằng lời của bạn. Để gửi được thì còn thiếu ' + missing.join(', ') + '. Bạn trả lời nốt bây giờ, hoặc mở hồ sơ rồi viết thêm ở đó cũng được. Mình chưa gửi gì đi cả.' + (demo ? ' ' + only : '') : 'Hồ sơ của bạn ở dưới đây, toàn bằng lời của bạn, và đã đủ các mục cần để gửi. Mình chưa gửi gì đi cả' + (demo ? '. ' + only : ': bạn mở hồ sơ, đọc lại rồi tự bấm “Gửi hồ sơ” ở đó.')});
}
const scripted = {
  async reply(conversation, {name = '', ideas = 0, demo = false} = {}) {
    const every = conversation.filter(m => m.role === 'user').map(m => String(m.text).trim()), hello = name ? 'Chào ' + name + '. ' : 'Chào bạn. ';
    // Người quay lại đã có ý tưởng lưu trong tài khoản: nhắc một câu và đưa lối mở danh sách; cuộc trò chuyện vẫn là chính.
    const saved = Number.isInteger(ideas) && ideas > 0 ? Math.min(ideas, 999) : 0, mine = saved ? 'Xem ý tưởng của tôi (' + saved + ')' : '';
    if (!every.length && saved) return {steps: [], sources: [], link: {text: mine, href: '/#ideas'}, text: hello + 'Bạn đang có ' + saved + ' ý tưởng đã lưu, muốn xem lại thì bấm “' + mine + '”. Còn nếu có chuyện mới quanh chỗ bạn ở, chỗ học hay chỗ làm mà bạn muốn nó khác đi thì bạn cứ kể, một hai câu là đủ.', choices: OPENERS};
    if (!every.length) return {steps: [], sources: [], text: hello + 'Quanh chỗ bạn ở, chỗ học hay chỗ làm, có chuyện gì bạn thấy bất tiện và muốn nó khác đi không? Bạn cứ kể như đang nói chuyện, một hai câu là đủ. Chuyện chưa có trong các bài toán đang mở cũng được, mình vẫn cùng bạn nghĩ tiếp.', choices: OPENERS};
    const found = retrieve(every[0]), main = found.challenges[0], turn = [1, 2].find(k => every[k] === OTHER) || 0;
    // Chặng đầu (kể chuyện) cần đúng `need` câu; những câu sau đó thuộc các chặng sau.
    const own = !main || turn > 0, all = turn > 0 ? [every[0], ...every.slice(turn + 1)] : every, need = own ? FRESH.length + 1 : 3, base = own ? fresh(all.slice(0, need), turn > 0) : matched(all.slice(0, need));
    return base.draft ? later(base, all.slice(need), demo) : {...base, progress: {legs: LEGS, at: 0}};
    function matched(said) {
    if (said.length === 1) {
      const sources = [...found.challenges, ...found.heritage, ...found.knowledge], no = d => ' [' + (sources.indexOf(d) + 1) + ']';
      let text = 'Mình tìm thấy ' + found.challenges.length + ' bài toán đang mở gần với chuyện bạn kể: ' + found.challenges.map(d => quote(d) + no(d)).join(' và ') + '.';
      if (found.heritage.length) text += ' Trên Bảng vàng có một chuyện gần giống: ' + quote(found.heritage[0]) + no(found.heritage[0]) + '.';
      if (found.knowledge.length) text += ' Kho tri thức có ' + quote(found.knowledge[0]) + no(found.knowledge[0]) + '.';
      return {steps: LOOKED, sources: sources.map(card), text: text + ' Nếu chuyện của bạn khác thì bạn chọn “' + OTHER + '” nhé. Còn nếu gần đúng: ' + ASK_WHO,
        choices: [...splitList(main.beneficiary).slice(0, 3).map(upper), OTHER]};
    }
    if (said.length === 2) {
      const starts = splitList(main.start).slice(0, 3);
      return starts.length
        ? {steps: ['Xem bài toán gợi ý bắt đầu từ đâu'], sources: [card(main)], text: 'Với ' + quote(main) + ' [1], nơi nêu bài toán gợi ý bắt đầu từ mấy việc dưới đây. Bạn muốn thử việc nào trước, hay bạn có cách riêng?', choices: [...starts, OTHER]}
        : {steps: [], sources: [], text: ASK_TRY, choices: [...ANGLES, OTHER]};
    }
    if (said.length === 3) {
      const story = top(collections().heritage, said[0] + '. ' + said[2], 1, true)[0], read = collections().knowledge.find(d => d.id === FIRST_READ), sources = [main, story].filter(Boolean), no = d => ' [' + (sources.indexOf(d) + 1) + ']';
      let text = 'Mình đã ghi ba câu trả lời của bạn thành bản nháp dưới đây, gắn với bài toán ' + quote(main) + no(main) + '.';
      if (story) text += ' Bạn xem thêm ' + quote(story) + no(story) + ' trên Bảng vàng để biết người đi trước đã làm thế nào.';
      text += ' Tất cả là lời của bạn, mình chỉ sắp lại; bạn đọc rồi sửa cho đúng ý nhé.';
      return {steps: ['Xem lại bài toán', 'Tìm chuyện gần giống trên Bảng vàng', 'Viết bản nháp'], sources: sources.map(card), text, choices: [], tip: card(read), // tip: gợi ý đọc thêm đặt sẵn theo kịch bản, không phải kết quả tra cứu
        draft: {title: titleOf(said[0]), problem: said[0], users: said[1], solution: said[2], challenge: main.id, challengeTitle: main.title}};
    }
    }
  }
};
return {reply: scripted.reply, retrieve, fold, KNOWLEDGE, KEYWORDS, OTHER, CONTINUE, SKIP, FILL, LEGS, LATER, REQUIRED};
})();
