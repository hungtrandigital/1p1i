/* Trợ lý của bản thử nghiệm v3: phần tra cứu và kịch bản, không đụng tới trang. Nạp sau data-province.js, data-business.js, data-heritage.js và data.js.
   Giao diện (v3.js) chỉ gọi assistant.reply(conversation, {name}) và nhận về {text, steps[], sources[], choices[], draft?, tip?}. draft.fresh: chuyện do người dùng tự nêu, chưa có bài toán đang mở nào gần; kèm draft.rows (các dòng để hiện).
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
  na4: 'đèn đường, đường tối, chiếu sáng', na5: 'đường ngập, ngập nước, ngập lụt, điểm ngập, mưa ngập, mưa là ngập', na6: 'xe buýt, tuyến buýt, đi học bằng xe buýt', na7: 'mạng yếu, học trực tuyến, học online, mất mạng',
  na8: 'tiêm chủng, khám thai, lịch tiêm', na9: 'người già neo đơn, người cao tuổi, sống một mình', na10: 'sâu bệnh, cây cam, vườn cam', na11: 'tưới chè, đồi chè, cây chè', na12: 'sản phẩm ocop, đặc sản quê',
  na13: 'vật nuôi, chăn nuôi, nuôi bò, nuôi lợn, dịch bệnh vật nuôi', na14: 'tàu cá, đi biển, ngư dân, ngư trường', na15: 'sạt lở, lũ quét, lũ lụt, mưa lũ, lũ ống', na16: 'cháy rừng',
  na17: 'nước giếng, nước sạch, nước sinh hoạt, nước nhiễm phèn', na18: 'du lịch, quê bác, tour du lịch', na19: 'dân ca, ví giặm, hát ví', na20: 'thổ cẩm, dệt thổ cẩm, nghề dệt',
  na21: 'thất nghiệp, tìm việc, việc làm, lao động về quê', na22: 'hướng nghiệp, chọn nghề, chọn ngành', na23: 'lừa đảo, lừa đảo qua mạng, cuộc gọi lừa đảo', na24: 'bệnh viện quá tải, chờ khám, xếp hàng khám, khám bệnh',
  na25: 'nước thải, làng nghề, ô nhiễm làng nghề', na26: 'rác nhựa, rác bãi biển, rác trên biển', na27: 'tài liệu giấy, kho lưu trữ', na28: 'công việc cấp xã, cán bộ xã',
  dn04: 'mật ong, mật ong giả', dn08: 'ao tôm, nuôi tôm, nước ao', dn26: 'du lịch biển, khách du lịch', dn27: 'homestay, du lịch cộng đồng', dn32: 'gạch không nung', dn45: 'đồ điện tử cũ, rác điện tử',
  in1: 'phụ phẩm nông nghiệp, rơm rạ, kinh tế tuần hoàn', in2: 'người lớn tuổi, người cao tuổi, người già, dùng dịch vụ, dịch vụ công trực tuyến',
  h4: 'thổ cẩm, dệt thổ cẩm, nghề dệt', h5: 'dân ca, ví giặm', h9: 'gạch không nung, gạch đất', h11: 'cá lồng, nuôi cá lồng, lồng cá'
};
const index = text => { const parts = phrases(text), all = parts.flat(); return {exact: new Set(all), folded: new Set(all.map(fold)), text: ' ' + parts.map(p => p.join(' ')).join(' | ') + ' ', line: ' ' + parts.map(p => p.map(fold).join(' ')).join(' | ') + ' '}; };
const doc = (kind, type, id, title, area, body, line, href, open, extra = {}) => ({kind, type, id, title, line, href, open, ...extra, at: {title: index(title), keys: index(KEYWORDS[id] || ''), body: index(body), area: index(area)}});
const WORD = {title: 4, keys: 3, body: 1.5, area: .5}, PAIR = {title: 3, keys: 3, body: 1.5}, COMMON = 4;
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
      const field = ['title', 'body'].find(f => d.at[f][side].includes(pair));
      if (!field || list.filter(x => x.at.title[side].includes(pair) || x.at.body[side].includes(pair)).length > COMMON) continue;
      total += PAIR[field]; pairs++; if (field === 'title') strong = true;
    }
  }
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
const PEOPLE = ['Người dân quanh nơi tôi sống', 'Học sinh, sinh viên', 'Hộ sản xuất, kinh doanh nhỏ'];
const ANGLES = ['Thử một mẫu nhỏ với vài người dùng thật', 'Gom thông tin đang rời rạc về một chỗ dễ xem', 'Sắp lại cách làm hiện nay, chưa cần công nghệ'];
const OTHER = 'Chuyện của tôi khác các bài toán này'; // người dùng chọn câu này thì trợ lý thôi gắn với bài toán có sẵn
/* Điều người dùng kể chưa có trong các bài toán đang mở: vẫn cùng họ phát triển thành ý tưởng. Trợ lý chỉ hỏi cho rõ và sắp lại lời của họ, không thêm dữ kiện, không dẫn nguồn. */
const FRESH = [
  ['where', 'Nơi xảy ra', 'Chuyện này xảy ra ở đâu?', ['Ở khu tôi sống', 'Ở trường tôi học', 'Ở nơi tôi làm việc']],
  ['users', 'Người chịu ảnh hưởng', 'Ai là người chịu ảnh hưởng nhiều nhất?', PEOPLE],
  ['signal', 'Dấu hiệu và mức độ', 'Bạn nhận ra chuyện này qua đâu, và nó xảy ra thường xuyên tới mức nào?', ['Tôi gặp hằng ngày', 'Mỗi tuần vài lần', 'Theo mùa hoặc theo đợt']],
  ['tried', 'Đã thử', 'Đã có ai thử làm gì để giải quyết chưa, và kết quả ra sao?', ['Chưa thấy ai làm gì', 'Có làm nhưng chưa hiệu quả', 'Tôi chưa rõ']],
  ['solution', 'Hướng giải quyết', 'Bạn định giải quyết theo hướng nào? Chọn một gợi ý hoặc viết cách của bạn.', ANGLES]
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
      ? {steps: [], sources: [], text: 'Vậy ta đi theo chuyện của riêng bạn, không gắn với bài toán có sẵn. Tôi sẽ hỏi vài câu để làm rõ, rồi sắp lại thành bản nháp ý tưởng bằng chính lời của bạn. ' + ask, choices}
      : {steps: ['Tra Bài toán đang mở', 'Tra Kho tri thức', 'Tra Bảng vàng'], sources: [], text: 'Tôi chưa tìm thấy bài toán đang mở nào gần với điều bạn kể, nên không gợi ý bài toán nào. Không sao: đây là bài toán do chính bạn nêu, và ta vẫn cùng phát triển nó thành ý tưởng. Tôi sẽ hỏi vài câu để làm rõ, rồi sắp lại thành bản nháp bằng chính lời của bạn. ' + ask, choices};
  }
  if (n > FRESH.length) return {steps: [], sources: [], text: 'Bản nháp ở trên vẫn còn nguyên. Bạn có thể lưu để soạn tiếp, hoặc bấm “Làm lại” để kể một câu chuyện khác.', choices: []};
  const got = Object.fromEntries(FRESH.map(([key], k) => [key, answers[k]])), rows = FRESH.filter(([key]) => !['users', 'solution'].includes(key)).map(([key, label]) => [label, got[key]]);
  return {steps: ['Sắp lại lời của bạn', 'Soạn bản nháp'], sources: [], choices: [], tip,
    text: 'Tôi đã sắp các câu trả lời của bạn thành bản nháp dưới đây. Mọi nội dung là lời của bạn; tôi không thêm dữ kiện và không có nguồn nào để dẫn, vì chưa có bài toán đang mở nào gần với chuyện này. Lưu lại để soạn tiếp trong không gian làm việc, như mọi ý tưởng khác.',
    draft: {fresh: true, title: titleOf(said[0]), problem: [said[0], ...rows.map(([label, value]) => label + ': ' + value)].join('\n'), users: got.users, solution: got.solution, challenge: '', challengeTitle: '', rows: [['Vấn đề', said[0]], ...rows.slice(0, 1), ['Người chịu ảnh hưởng', got.users], ...rows.slice(1), ['Hướng giải quyết', got.solution]]}};
}
const scripted = {
  async reply(conversation, {name = ''} = {}) {
    const every = conversation.filter(m => m.role === 'user').map(m => String(m.text).trim()), hello = name ? 'Chào ' + name + '. ' : 'Chào bạn. ';
    if (!every.length) return {steps: [], sources: [], text: hello + 'Điều gì ở nơi bạn sống, học tập hay làm việc khiến bạn trăn trở và muốn nó khác đi? Kể bằng lời của bạn, một hai câu là đủ. Chuyện chưa có trong các bài toán đang mở cũng được: ta vẫn cùng làm rõ và phát triển thành ý tưởng.', choices: OPENERS};
    const found = retrieve(every[0]), main = found.challenges[0], turn = every.indexOf(OTHER, 1);
    if (!main || turn > 0) return fresh(turn > 0 ? [every[0], ...every.slice(turn + 1)] : every, turn > 0);
    const said = every;
    if (said.length === 1) {
      const sources = [...found.challenges, ...found.heritage, ...found.knowledge], no = d => ' [' + (sources.indexOf(d) + 1) + ']';
      let text = 'Tôi tìm thấy ' + found.challenges.length + ' bài toán đang mở gần với điều bạn kể: ' + found.challenges.map(d => quote(d) + no(d)).join(' và ') + '.';
      if (found.heritage.length) text += ' Trên Bảng vàng có một câu chuyện liên quan: ' + quote(found.heritage[0]) + no(found.heritage[0]) + '.';
      if (found.knowledge.length) text += ' Kho tri thức có ' + quote(found.knowledge[0]) + no(found.knowledge[0]) + '.';
      return {steps: ['Tra Bài toán đang mở', 'Tra Kho tri thức', 'Tra Bảng vàng'], sources: sources.map(card), text: text + ' Nếu chuyện của bạn khác, hãy chọn “' + OTHER + '”. Còn nếu gần đúng: ai là người chịu ảnh hưởng nhiều nhất?',
        choices: [...splitList(main.beneficiary).slice(0, 3).map(upper), OTHER]};
    }
    if (said.length === 2) {
      const starts = splitList(main.start).slice(0, 3);
      return starts.length
        ? {steps: ['Đọc gợi ý bắt đầu của bài toán'], sources: [card(main)], text: 'Với ' + quote(main) + ' [1], nơi đặt bài toán gợi ý bắt đầu từ những việc dưới đây. Bạn nghiêng về hướng nào, hay có cách riêng?', choices: [...starts, OTHER]}
        : {steps: [], sources: [], text: 'Bạn định giải quyết theo hướng nào? Chọn một gợi ý hoặc viết cách của bạn.', choices: [...ANGLES, OTHER]};
    }
    if (said.length === 3) {
      const story = top(collections().heritage, said[0] + '. ' + said[2], 1, true)[0], read = collections().knowledge.find(d => d.id === FIRST_READ), sources = [main, story].filter(Boolean), no = d => ' [' + (sources.indexOf(d) + 1) + ']';
      let text = 'Tôi đã gom ba câu trả lời của bạn thành bản nháp dưới đây, gắn với bài toán ' + quote(main) + no(main) + '.';
      if (story) text += ' Bạn có thể xem ' + quote(story) + no(story) + ' trên Bảng vàng để biết người đi trước đã làm thế nào.';
      text += ' Nội dung là lời của bạn, tôi chỉ sắp lại; hãy đọc và sửa cho đúng ý mình.';
      return {steps: ['Tra bài toán liên quan', 'Đối chiếu Bảng vàng', 'Soạn bản nháp'], sources: sources.map(card), text, choices: [], tip: card(read), // tip: gợi ý đọc thêm đặt sẵn theo kịch bản, không phải kết quả tra cứu
        draft: {title: titleOf(said[0]), problem: said[0], users: said[1], solution: said[2], challenge: main.id, challengeTitle: main.title}};
    }
    return {steps: [], sources: [], text: 'Bản nháp ở trên vẫn còn nguyên. Bạn có thể lưu để soạn tiếp, hoặc bấm “Làm lại” để kể một câu chuyện khác.', choices: []};
  }
};
return {reply: scripted.reply, retrieve, fold, KNOWLEDGE, KEYWORDS, OTHER};
})();
