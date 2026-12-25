/* Lớp nghiệp vụ của trang quản trị: danh mục, phân quyền, chuyển trạng thái, gợi ý, dữ liệu minh họa.
   Không đụng tới DOM. Quy trình bám theo mục 3–7 của đề án Portal ĐMST v0.1. */
/* demo: tài khoản xem thử công khai, do máy chủ báo. Dùng dữ liệu mẫu ở ngăn lưu riêng, không đọc dữ liệu có sẵn của trang hay của cổng. */
let ADMIN_KEY = 'innovationworks-admin-v1', demo = false;
const PORTAL_KEY = 'innovationworks-na-v1', DAY = 864e5;

const OFFICERS = [
  {id: 'coord', role: 'coord', name: 'Điều phối viên TT ĐMST'},
  {id: 'auth', role: 'auth', name: 'Người có thẩm quyền'},
  {id: 'tech', role: 'tech', name: 'Quản trị kỹ thuật'}
];
/* Mười chuyên gia minh họa, nạp vào db.experts khi kho chưa có. Từ đó danh sách nằm trong kho; id không đổi vì phiếu và nhật ký trỏ tới id. */
const SAMPLE_EXPERTS = [
  {id: 'ex1', name: 'TS. Hoàng Khắc Duy', field: 'Công nghệ số', title: 'Trưởng nhóm nghiên cứu hệ thống thông tin', org: 'Viện Công nghệ số Lam Thành', sectors: ['Dịch vụ công', 'Giáo dục', 'Sản xuất, chuỗi cung ứng']},
  {id: 'ex2', name: 'PGS.TS. Cao Thị Nhã Uyên', field: 'Nông nghiệp, môi trường', title: 'Nghiên cứu viên cao cấp', org: 'Viện Nông nghiệp Sinh thái Đồi Xanh', sectors: ['Nông nghiệp', 'Môi trường']},
  {id: 'ex3', name: 'TS. Đặng Trọng Nghi', field: 'Kinh tế, quản trị', title: 'Giảng viên chính', org: 'Trường Quản trị Kinh doanh Sông Cả', sectors: ['Du lịch, văn hóa', 'Sản xuất, chuỗi cung ứng']},
  {id: 'ex4', name: 'ThS. Võ Khánh Tường Mai', field: 'Dịch vụ công', title: 'Chuyên gia cải cách hành chính', org: 'Trung tâm Sáng kiến Dịch vụ công Tân Lam', sectors: ['Dịch vụ công', 'Y tế, cộng đồng', 'Giáo dục']},
  {id: 'ex5', name: 'TS. Trần Hữu Quyết Tâm', field: 'Cơ khí, chế biến nông sản', title: 'Kỹ sư trưởng', org: 'Công ty Cơ điện Nông sản Trường Lam', sectors: ['Sản xuất, chuỗi cung ứng', 'Nông nghiệp']},
  {id: 'ex6', name: 'ThS. Ngô Bá Thuần', field: 'Quy trình, chuyển đổi số hành chính', title: 'Tư vấn trưởng', org: 'Công ty Tư vấn Quy trình Bến Sông', sectors: ['Dịch vụ công', 'Giáo dục']},
  {id: 'ex7', name: 'BSCKII. Phạm Diệu Hân', field: 'Y tế cộng đồng', title: 'Bác sĩ, trưởng khoa', org: 'Phòng khám Cộng đồng An Lam', sectors: ['Y tế, cộng đồng']},
  {id: 'ex8', name: 'TS. Lô Thị Sương Mai', field: 'Văn hóa, du lịch cộng đồng', title: 'Nghiên cứu viên', org: 'Trung tâm Văn hóa Bản địa Mường Xanh', sectors: ['Du lịch, văn hóa', 'Giáo dục']},
  {id: 'ex9', name: 'TS. Hồ Viết Kỳ Nam', field: 'Môi trường, tài nguyên nước', title: 'Trưởng phòng thí nghiệm', org: 'Viện Môi trường Nước Lam Giang', sectors: ['Môi trường', 'Nông nghiệp']},
  {id: 'ex10', name: 'ThS. Bùi Thanh Nguyệt Hà', field: 'Sở hữu trí tuệ, chuyển giao công nghệ', title: 'Chuyên gia tư vấn', org: 'Văn phòng Sở hữu trí tuệ Minh Lam', sectors: ['Sản xuất, chuỗi cung ứng', 'Khác']}
];
/* Tên người, đơn vị ở đây và trong dữ liệu minh họa đều là hư cấu, chờ TT ĐMST cung cấp danh sách thật. */
const STAFF = {cb1: 'Nguyễn Hoài An', cb2: 'Trương Quốc Bảo', cb3: 'Đậu Thị Minh Châu'};
const SOURCE = {portal: 'Gửi từ cổng', direct: 'Nhập trực tiếp', sample: 'Dữ liệu minh họa'};
const STATUS = {
  received: 'Đã tiếp nhận', review: 'Đang rà soát', supplement: 'Cần bổ sung', eligible: 'Đủ điều kiện đánh giá',
  evaluating: 'Đang thẩm định', decided: 'Có kết quả', followup: 'Theo dõi sau đánh giá', closed: 'Kết thúc'
};
const PSTATUS = {
  proposed: 'Mới đề xuất', needinfo: 'Chờ đơn vị bổ sung', standardizing: 'Đang chuẩn hóa', pending: 'Chờ duyệt công bố',
  published: 'Đã công bố', testing: 'Đang thử nghiệm', closed: 'Kết thúc'
};
const OUTCOME = {approved: 'Chấp thuận', improve: 'Khuyến nghị hoàn thiện', rejected: 'Không chấp thuận'};
const RECORDS = {
  recognition: 'Quyết định công nhận', onep: 'Ghi danh 1PERSON1IP', ip: 'Văn bằng bảo hộ', support: 'Hỗ trợ / giải thưởng'
};
const FOLLOW = {
  note: 'Cập nhật tiến độ', prototype: 'Có mẫu thử', verified: 'Đã kiểm chứng', adopted: 'Được tiếp nhận sử dụng', transferred: 'Đã chuyển giao'
};
const CRITERIA = [
  {id: 'fit', name: 'Mức độ đáp ứng', desc: 'Bám sát nhu cầu, người sử dụng, kết quả kỳ vọng.', weight: 25},
  {id: 'novelty', name: 'Điểm cải tiến', desc: 'Khác biệt so với cách làm hiện tại hoặc phương án đã biết.', weight: 20},
  {id: 'feasible', name: 'Tính khả thi', desc: 'Nguồn lực, dữ liệu, kỹ thuật, điều kiện thực hiện.', weight: 25},
  {id: 'impact', name: 'Hiệu quả kỳ vọng', desc: 'Lợi ích, cách đo, bằng chứng hoặc giả định kiểm chứng được.', weight: 20},
  {id: 'scale', name: 'Khả năng áp dụng', desc: 'Đơn vị tiếp nhận, người dùng, duy trì và nhân rộng.', weight: 10}
];
const SCALE = ['Không đáp ứng', 'Rất yếu', 'Yếu', 'Đạt', 'Tốt', 'Rất tốt'];
const DIMS = {
  sector: ['Lĩnh vực', ['Dịch vụ công', 'Môi trường', 'Nông nghiệp', 'Y tế, cộng đồng', 'Giáo dục', 'Du lịch, văn hóa', 'Sản xuất, chuỗi cung ứng', 'Khác']],
  area: ['Địa bàn', ['Toàn tỉnh', 'Khu vực đô thị', 'Khu vực ven biển', 'Khu vực miền núi', 'Chưa xác định']],
  beneficiary: ['Đối tượng hưởng lợi', ['Người dân', 'Cán bộ, cơ quan nhà nước', 'Nông dân, hợp tác xã', 'Doanh nghiệp', 'Học sinh, sinh viên']],
  solution: ['Loại giải pháp', ['Ứng dụng số', 'Quy trình / phương pháp', 'Sản phẩm vật lý', 'Mô hình kinh doanh', 'Khác']],
  maturity: ['Mức độ hoàn thiện', ['Ý tưởng', 'Phương án', 'Mẫu thử', 'Giải pháp đã kiểm chứng', 'Giải pháp đã ứng dụng']],
  purpose: ['Mục đích hỗ trợ', ['Hoàn thiện ý tưởng', 'Kiểm chứng, thử nghiệm', 'Kết nối đơn vị ứng dụng', 'Ghi danh, tư vấn sở hữu trí tuệ']]
};
const CASE_FIELDS = {
  problem: 'Vấn đề cần giải quyết', solution: 'Hướng giải quyết', users: 'Đối tượng hưởng lợi', assumptions: 'Giả định cần kiểm chứng',
  evidence: 'Bằng chứng, nguồn tham khảo', risks: 'Phản biện, rủi ro', outcome: 'Mục tiêu, tiêu chí nghiệm thu', milestones: 'Mốc thực hiện',
  resources: 'Nguồn lực, chi phí dự kiến', deliverables: 'Sản phẩm bàn giao', tests: 'Kế hoạch kiểm thử, bằng chứng', links: 'Tài liệu, liên kết'
};
const REQUIRED = ['title', 'problem', 'solution', 'users', 'outcome', 'deliverables'];
const PROBLEM_FIELDS = {
  title: 'Tên bài toán', org: 'Đơn vị đề xuất', contact: 'Người đầu mối', sector: 'Lĩnh vực', area: 'Địa bàn', desc: 'Vấn đề và hiện trạng',
  beneficiary: 'Đối tượng hưởng lợi', kpi: 'Mục tiêu, chỉ tiêu đo lường', data: 'Mô tả dữ liệu được phép công bố', need: 'Đầu ra kỳ vọng',
  criteria: 'Tiêu chí tuyển chọn', deadline: 'Hạn nộp (nếu có)', visibility: 'Phạm vi hiển thị'
};
const PROBLEM_REQUIRED = Object.keys(PROBLEM_FIELDS).filter(k => k !== 'deadline');
const DEFAULT_CONFIG = {
  weights: Object.fromEntries(CRITERIA.map(c => [c.id, c.weight])),
  sla: {received: 2, review: 5, supplement: 10, eligible: 3, evaluating: 10}, minReviews: 2, ai: true
};

const clone = v => JSON.parse(JSON.stringify(v));
const text = v => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
/* Bản chuyên gia và người có thẩm quyền đọc: đúng phiên bản đang/đã được chấm. */
const versionFor = (c, actor) => (actor.role !== 'coord' && c.evalSetup && c.versions.find(v => v.n === c.evalSetup.version)) || current(c);
const everRecused = c => [c.assignments, ...c.rounds.map(r => r.assignments)].flat().filter(a => a.state === 'recused').map(a => a.expert);
const EXPERT_FIELDS = {name: 'Họ tên', title: 'Học vị, chức danh', org: 'Đơn vị', field: 'Chuyên môn', email: 'Email'};
const EXPERT_STATUS = {active: 'Đang tham gia', paused: 'Tạm ngừng tham gia'};
const findExpert = id => db.experts.find(e => e.id === id);
const actors = () => remote?.expert ? db.experts : [OFFICERS[0], ...db.experts, ...OFFICERS.slice(1)];
const findActor = id => actors().find(a => a.id === id);
const freeExperts = c => db.experts.filter(a => a.status === 'active' && !c.assignments.some(x => x.expert === a.id && x.state !== 'withdrawn') && !everRecused(c).includes(a.id));
const isPublished = p => ['published', 'testing'].includes(p.status);
const isOpen = c => !['decided', 'followup', 'closed'].includes(c.status);

/* ---------- Kho dữ liệu ---------- */
let db;
const readJSON = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
const persist = () => { if (!remote) localStorage.setItem(ADMIN_KEY, JSON.stringify(db)); };
function loadStore() {
  db = readJSON(ADMIN_KEY);
  if (db?.v === 1) migrateV1();
  if (!db || db.v !== 2) db = seedStore();
  addSampleExperts();
  renameSamples();
  for (const c of baseChallenges) if (!findProblem(c.id)) db.problems.push(sampleProblem(c));
  syncPortal();
  persist();
}
/* Bản 1 cùng cấu trúc; chỉ làm mới nội dung các bài toán mẫu chưa ai thao tác, giữ nguyên mọi hồ sơ và nhật ký. */
function migrateV1() {
  db.v = 2;
  for (const c of baseChallenges) {
    const p = findProblem(c.id);
    if (p?.source === 'sample' && db.log.filter(l => l.ref === p.id).length < 2) for (const k of Object.keys(PROBLEM_FIELDS)) if (text(c[k])) p.data[k] = text(c[k]);
  }
}
/* Trình duyệt đã mở bản trước còn lưu tên "mẫu". Chỉ thay khi khớp nguyên văn giá trị cũ của đúng hồ sơ minh họa đó, để không đụng nội dung người dùng nhập. */
const OLD_SEED = {
  reviewers: {m6: ['ex2'], m7: ['ex3', 'ex4'], m8: ['ex1', 'ex2'], m9: ['ex2', 'ex3'], m10: ['ex4', 'ex3']},
  decision: {m9: ['KQ-MAU-01', 'KQ-MH-01'], m10: ['KQ-MAU-02', 'KQ-MH-02']},
  records: {m10: [['recognition', 'QD-MAU-01', 'QD-MH-01', 'Dữ liệu mẫu'], ['onep', '1P1IP-MAU-01', '1P1IP-MH-01', 'Mã đối chiếu mẫu']]},
  supplement: ['(Dữ liệu mẫu) Nội dung tác giả bổ sung theo yêu cầu.', '(Dữ liệu minh họa) Nội dung tác giả bổ sung theo yêu cầu.']
};
/* Tên đơn vị ra đề trước khi đổi sang tên hư cấu, theo thứ tự na1, na2… và dn01, dn02… Tên mới lấy từ data-province.js, data-business.js. */
const OLD_ORGS = {
  na: 'Đơn vị tiếp nhận phản ánh|Đơn vị vệ sinh môi trường|Bộ phận một cửa|Đơn vị quản lý hạ tầng đô thị|Đơn vị thoát nước|Đơn vị quản lý giao thông|Trường học vùng cao|Trạm y tế xã|Đơn vị công tác xã hội|Hợp tác xã vùng cam|Vùng chè Thanh Chương|Chủ thể OCOP|Đơn vị chăn nuôi thú y|Tổ đội khai thác biển|Ban chỉ huy cấp xã|Đơn vị quản lý rừng|Tổ quản lý nước sạch|Đơn vị xúc tiến du lịch|Câu lạc bộ dân ca|Làng nghề thổ cẩm|Trung tâm dịch vụ việc làm|Trường trung học phổ thông|Đơn vị an toàn thông tin|Bệnh viện tuyến tỉnh|Ban quản lý làng nghề|Phường du lịch biển|Đơn vị lưu trữ|Ủy ban nhân dân cấp xã'.split('|'),
  dn: 'Cơ sở chế biến cam|Doanh nghiệp chế biến chè|Hợp tác xã nông sản|Cơ sở mật ong|Doanh nghiệp chế biến tinh bột sắn|Cơ sở nước mắm truyền thống|Nhà bán buôn nông sản|Trang trại nuôi tôm|Doanh nghiệp đông lạnh thủy sản|Cơ sở chế biến cá|Nhà máy linh kiện điện tử|Nhà máy bao bì|Xưởng cơ khí|Doanh nghiệp chế biến gỗ|Doanh nghiệp may|Xưởng may đồng phục|Hợp tác xã mây tre đan|Doanh nghiệp vận tải|Đơn vị giao hàng nội thành|Kho hàng tổng hợp|Doanh nghiệp dịch vụ cảng|Chuỗi cửa hàng tiện lợi|Đại lý tạp hóa|Cửa hàng đặc sản|Sàn thương mại nông sản|Khách sạn biển|Homestay cộng đồng|Nhà hàng món Nghệ|Công ty lữ hành|Nhà thầu xây dựng|Tổng thầu công trình|Doanh nghiệp vật liệu xây dựng|Doanh nghiệp điện mặt trời|Đơn vị tư vấn năng lượng|Hợp tác xã sấy nông sản|Dịch vụ kế toán|Tổ chức tài chính vi mô|Doanh nghiệp khu công nghiệp|Trung tâm đào tạo nghề|Công ty truyền thông|Nhà thuốc|Doanh nghiệp dược liệu|Doanh nghiệp phần mềm|Đơn vị dịch vụ công nghệ|Doanh nghiệp thu gom đồ điện tử'.split('|')
};
function renameSamples() {
  for (const c of db.cases.filter(x => x.source === 'sample')) {
    // Kho lưu trước khi có phân công theo khâu: thêm phân công mẫu, trừ khi người dùng đã tự phân công hồ sơ đó.
    if (SAMPLE_STEPS[c.id] && !('stepHandlers' in c) && !db.log.some(l => l.ref === c.id && l.action === COMMANDS.assignSteps.label)) c.stepHandlers = clone(SAMPLE_STEPS[c.id]);
    if (c.author.org === 'Đơn vị mẫu' && SAMPLE_AUTHORS[c.id]) [c.author.name, c.author.org] = SAMPLE_AUTHORS[c.id];
    const [oldRef, newRef] = OLD_SEED.decision[c.id] || [];
    for (const round of [c, ...c.rounds]) {
      if (oldRef && round.decision?.ref === oldRef) round.decision.ref = newRef;
      for (const a of round.assignments.filter(x => x.review && OLD_SEED.reviewers[c.id]?.includes(x.expert)))
        for (const k of CRITERIA) { const x = a.review.scores[k.id]; if (x.reason === 'Nhận xét mẫu cho tiêu chí ' + k.name.toLowerCase() + '.') x.reason = sampleReason(k.id, x.score); }
    }
    for (const [type, from, to, note] of OLD_SEED.records[c.id] || []) for (const x of c.records) if (x.type === type && x.ref === from) { x.ref = to; if (x.note === note) x.note = 'Dữ liệu minh họa'; }
    // Bản bổ sung do nút "Mô phỏng tác giả gửi bổ sung" tạo ra, nằm trọn một dòng trong các phiên bản sau.
    const [from, to] = OLD_SEED.supplement;
    for (const v of c.versions.slice(1)) for (const k of Object.keys(v.data)) v.data[k] = v.data[k].split('\n').map(l => l === from ? to : l).join('\n');
  }
  for (const p of db.problems.filter(x => x.source === 'sample')) {
    const [, kind, n] = /^(na|dn)(\d+)$/.exec(p.id) || [], base = kind && baseChallenges.find(c => c.id === p.id);
    if (base && p.data.org === OLD_ORGS[kind][n - 1]) p.data.org = base.org;
    if (p.data.contact === 'Đầu mối mẫu') p.data.contact = sampleContact(p.id);
    if (p.data.contact === 'Đầu mối mẫu 1') p.data.contact = SAMPLE_OWNERS['bt-m1'][1];
    if (['Đơn vị hạ tầng (mẫu)', 'Hợp tác xã (mẫu)'].includes(p.data.org) && SAMPLE_OWNERS[p.id]) p.data.org = SAMPLE_OWNERS[p.id][0];
  }
  // Nhật ký ghi tên theo danh sách tại thời điểm thao tác; đổi ở phần do hệ thống sinh, giữ nguyên lý do người dùng nhập.
  const person = (_, kind, n) => kind === 'Cán bộ' ? STAFF['cb' + n] : actorName('ex' + n);
  for (const l of db.log) {
    if (l.action === COMMANDS.assign.label) l.detail = l.detail.replace(/(Chuyên gia) ([1-4])(?=,|$)/g, person);
    else if (l.action === COMMANDS.withdrawAssign.label) l.detail = l.detail.replace(/^(Chuyên gia) ([1-4])(?=:)/, person);
    else if (l.action === COMMANDS.setHandler.label) l.detail = l.detail.replace(/^(Cán bộ) ([1-3]) \(mẫu\)/, person);
  }
}
function addLog(actor, ref, code, action, detail = '', at = new Date().toISOString()) {
  db.log.push({at, actor, ref, code, action, detail});
}
const nextCode = kind => kind === 'case'
  ? 'SK-' + new Date().getFullYear() + '-' + String(++db.seq.case).padStart(4, '0')
  : 'BT-' + new Date().getFullYear() + '-' + String(++db.seq.problem).padStart(3, '0');
const findCase = id => db.cases.find(c => c.id === id);
const findProblem = id => db.problems.find(p => p.id === id);
const current = c => c.versions[c.versions.length - 1];
const actorName = id => id === 'system' ? 'Hệ thống' : id === 'author' ? 'Tác giả' : findActor(id)?.name || id;

function setStatus(c, status, at = new Date().toISOString()) { c.status = status; c.statusAt = at; c.extraDays = 0; }

/* Nhận hồ sơ và bài toán người dùng đã gửi trên cổng (cùng trình duyệt). Chỉ đọc kho của cổng. */
function syncPortal() {
  if (demo) return 0;
  const portal = readJSON(PORTAL_KEY);
  return portal ? importPortal(fromBrowser(portal)).changes : 0;
}
/* Nhận hồ sơ, bài toán từ cổng. Có userId khi đọc từ sổ nhận của máy chủ: mã do trình duyệt tác giả tạo nên chỉ duy nhất trong một tài khoản.
   Nội dung (data) do người dùng gửi, có thể sai kiểu: chỉ lấy các ô có tên. Người gửi, số phiên bản, giờ nhận lấy ở phần máy chủ gắn. */
const KINDS = ['government', 'enterprise', 'inspiration'], SAFE_ID = /^[\w-]{1,80}$/;
const LIMIT = {store: 6e6}; // chừa chỗ cho thao tác của cán bộ trong 8 MB máy chủ nhận
const isData = v => !!v && typeof v === 'object' && !Array.isArray(v);
const items = v => (Array.isArray(v) ? v : []).filter(x => isData(x) && typeof x.id === 'string' && SAFE_ID.test(x.id));
const pastDate = v => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return new Date(t <= Date.now() ? t : Date.now()).toISOString(); };
const bytes = v => new TextEncoder().encode(JSON.stringify(v)).length;
/* Kho chung chỉ giữ tham chiếu tới nội dung trong sổ nhận: mọi phiên bản hồ sơ, và bài toán chưa ai xử lý (xử lý rồi thì kho giữ bản đã chuẩn hóa). */
const slimItem = ({lost, ...x}) => {
  if (!x.userId) return x;
  if (x.versions) return {...x, versions: x.versions.map(({data, ...v}) => v)};
  if (x.status !== 'proposed') return x;
  const {data, ...b} = x; return b;
};
const slim = store => ({...store, cases: store.cases.map(slimItem), problems: store.problems.map(slimItem)});
/* Chưa cán bộ nào rà soát: bản gửi lại thay bản cũ thay vì cộng thêm phiên bản. */
const isUnseen = c => !!c.userId && !c.evalSetup && !c.rounds.length && (c.status === 'received' || (c.status === 'closed' && !c.firstResponseAt));
/* Tác giả từ dữ liệu trình duyệt: chỉ lấy bốn ô trang quản trị dùng, để thứ khác cổng ghi kèm (số điện thoại) không vào kho quản trị. */
const pickAuthor = a => a && typeof a === 'object' ? Object.fromEntries(['name', 'org', 'role', 'email'].filter(k => a[k] !== undefined).map(k => [k, a[k]])) : a;
const fromBrowser = ({customChallenges, ideas, profile}) => ({
  problems: items(customChallenges).map(p => ({id: p.id, at: pastDate(p.at), data: p})),
  ideas: items(ideas).filter(i => i.submitted).map(i => [i, i.submission || {version: 1, author: profile, data: i}]).filter(([, s]) => isData(s.data))
    .map(([i, s]) => ({id: i.id, author: pickAuthor(s.author), versions: [{n: Number.isInteger(s.version) && s.version > 0 ? s.version : 1, at: pastDate(s.at), data: s.data}]}))
});
/* room: số byte còn được nhận vào kho chung; bỏ trống khi đọc từ trình duyệt. */
function importPortal({userId = '', author, problems, ideas}, room = Infinity) {
  const own = userId ? 'p-' + userId + '-' : '', skipped = [];
  let changes = 0, added = 0;
  const fits = (x, title) => {
    if (!userId) return true;
    const n = bytes(slimItem(x)) + 300; if (added + n > room) { skipped.push({title: text(title), author: text(author?.name)}); return false; } // 300: dòng nhật ký đi kèm
    added += n; return true;
  };
  for (const p of problems) {
    const known = findProblem(own + p.id);
    if (known) { if (!known.data) known.data = problemData(p.data); continue; }
    const b = newProblem({...problemData(p.data), id: own + p.id, source: 'portal', kind: KINDS.includes(p.data.kind) ? p.data.kind : undefined, status: 'proposed', at: p.at});
    if (userId) Object.assign(b, {userId, portalId: p.id});
    if (!fits(b, b.data.title)) { db.seq.problem--; continue; }
    db.problems.unshift(b);
    addLog('system', b.id, b.code, 'Tiếp nhận bài toán từ cổng');
    changes++;
  }
  for (const idea of ideas) {
    const own1 = v => ({...v, data: pickData(v.data)}), last = idea.versions.at(-1), who = (userId ? author : idea.author) || {}, wanted = text(last.data.challenge);
    let c = db.cases.find(x => x.ideaId === idea.id && (x.userId || '') === userId);
    if (!c) {
      c = newCase({id: own ? own + idea.id : 'p-' + idea.id, ideaId: idea.id, source: 'portal', problemId: [own + wanted, wanted].find(findProblem) || '', author: who, at: last.at});
      if (userId) c.userId = userId;
      c.versions.push(own1(last));
      if (!fits(c, last.data.title)) { db.seq.case--; continue; }
      db.cases.unshift(c);
      addLog('system', c.id, c.code, 'Tiếp nhận hồ sơ từ cổng', 'Phiên bản ' + last.n, last.at);
      changes++; continue;
    }
    if (userId) for (const v of c.versions) if (!v.data) { const kept = idea.versions.find(x => x.n === v.n); if (kept) v.data = pickData(kept.data); }
    const unseen = isUnseen(c);
    for (const v of unseen ? [last] : idea.versions) {
      if (v.n <= current(c).n) continue;
      if (!unseen && !fits(v, last.data.title)) break;
      if (unseen) c.versions = [];
      c.versions.push(own1(v));
      if (!unseen) addLog('author', c.id, c.code, 'Gửi phiên bản mới', 'Phiên bản ' + v.n, v.at); // bản thay khi chưa ai xem không ghi, để nhật ký không phình
      c.author = who;
      if (['supplement', 'eligible'].includes(c.status)) { c.supplement = null; setStatus(c, 'review', v.at); }
      changes++;
    }
  }
  return {changes, skipped, added};
}

/* ---------- Kho dùng chung trên máy chủ ----------
   Có máy chủ tài khoản: mọi cán bộ dùng chung một kho, không ghi hồ sơ thật vào trình duyệt.
   Phục vụ tĩnh (không có /api): giữ kho trong trình duyệt như trước.
   Ở chế độ này db không bao giờ bị sửa tại chỗ: thao tác chạy trên bản sao, máy chủ nhận rồi mới thay db. */
let remote = null, queue = Promise.resolve(), apart = false; // apart: trang quản trị có địa chỉ và phiên đăng nhập riêng
const fail = (status, code) => Object.assign(new Error('api ' + status), {status, code});
async function request(method, path, body, wait = 30000) {
  let res;
  try {
    res = await fetch('/api' + path, {method, cache: 'no-store', signal: globalThis.AbortSignal?.timeout?.(wait), headers: {...(body && {'Content-Type': 'application/json'}), ...(remote && {'X-Account': remote.user})}, ...(body && {body: JSON.stringify(body)})});
  } catch (e) { throw fail(0); }
  if (!res.ok) { const p = await res.json().catch(() => null), e = Object.assign(fail(res.status, p?.error), {field: p?.field}); if (remote && ([401, 403].includes(e.status) || switched(e))) remote.denied = e; throw e; }
  // Máy chủ tĩnh có thể trả trang HTML cho mọi đường dẫn.
  if (path === '/me' && !/json/.test(res.headers.get('content-type') || '')) throw fail(404);
  try { return await res.json(); } catch (e) { throw fail(0); }
}
const switched = e => e.code === 'account_changed';
/* Lý do máy chủ từ chối, theo mã trong server/EXPERT-API.md. */
const REFUSED = {
  expert_sheet: 'Chuyên gia này có tài khoản riêng, nên chỉ họ được xác nhận, chấm hoặc sửa phiếu của mình.',
  expert_only: 'Tài khoản này không còn quyền chuyên gia. Liên hệ điều phối viên nếu bạn cần tiếp tục.',
  own_case: 'Bạn là tác giả của hồ sơ này nên chỉ có thể khai báo xung đột lợi ích.',
  case: 'Hồ sơ này không còn được giao cho bạn.', step: 'Phân công vừa chuyển bước nên thao tác này không còn dùng được.',
  sheet_changed: 'Hồ sơ đã sang phiên bản hoặc vòng thẩm định khác. Mở lại hồ sơ để chấm bản mới.',
  sheet: 'Phiếu còn thiếu hoặc sai ở một ô.', reason: 'Lý do cần từ 10 đến 5.000 ký tự, riêng lý do tạm ngừng tối đa 500 ký tự.',
  expert: 'Không tìm thấy hồ sơ chuyên gia này trong kho chung.', expert_linked: 'Chuyên gia này đã có tài khoản.'
};
const explain = e => REFUSED[e.code] ? REFUSED[e.code] : switched(e) ? 'Trình duyệt đã chuyển sang tài khoản khác. Tải lại trang rồi làm tiếp.' : ({0: 'Mất kết nối với máy chủ.', 401: 'Phiên đăng nhập đã hết. Đăng nhập lại rồi mở lại trang này.', 404: 'Máy chủ chưa sẵn sàng cho trang quản trị. Báo người vận hành.', 403: 'Tài khoản này không có quyền vào trang quản trị.', 409: 'Nhiều người đang lưu cùng lúc. Thử lại sau ít giây.', 429: 'Thao tác quá nhanh. Thử lại sau ít phút.', 413: 'Kho dữ liệu đã đầy. Báo người vận hành.'})[e.status] || 'Máy chủ chưa xử lý được yêu cầu.';
/* Việc xếp hàng cho một phiên thì không chạy khi phiên đó đã kết thúc: trang sắp hoặc vừa bỏ remote. */
const serial = job => {
  const own = remote, run = async () => { if (own && (own.out || remote !== own)) throw Object.assign(fail(401), {over: true}); try { return await job(); } finally { await settle(); } };
  return queue = queue.then(run, run);
};
/* Trình duyệt còn đúng tài khoản đã mở trang này không. ok, ended: đã đăng xuất, switched: người khác, gone: mất quyền, unknown: chưa hỏi được. */
async function session() {
  let me; try { me = await request('GET', '/me', undefined, 8000); } catch (e) { return e.status === 401 ? 'ended' : 'unknown'; }
  if (!me.user) return me.ended === 'removed' ? 'gone' : 'ended';
  if (me.user.id !== remote.user) return 'switched';
  return (remote.expert ? me.user.expert === remote.expert : me.user.staff) ? 'ok' : 'gone';
}
/* Máy chủ vừa từ chối: hỏi lại đang là ai rồi mới kết luận, vì "không phải chuyên gia" cũng là câu trả lời khi người khác đăng nhập.
   remote.out có giá trị thì màn hình phải bỏ hết dữ liệu (xem lock trong admin.js). */
async function settle() {
  const e = remote?.denied; if (!e) return;
  const now = await session(); remote.denied = null;
  remote.out ||= !['ok', 'unknown'].includes(now) ? now : e.code === 'expert_only' ? 'gone' : now === 'ok' ? undefined : e.status === 401 ? 'ended' : switched(e) ? 'switched' : undefined;
}
/* Trả kết quả của session. unknown: chưa hỏi được máy chủ, chưa kết luận gì. */
const verify = () => serial(async () => { const now = await session(); if (!['ok', 'unknown'].includes(now)) remote.out ||= now; return now; }).catch(() => 'over'); // lượt trước đã kết luận
/* Kho trong trình duyệt chỉ dùng trên máy phát triển. Trên trang thật, thiếu máy chủ là lỗi. */
const isLocal = () => location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(location.hostname || '');
async function connect() {
  if (location.protocol === 'file:') return loadStore();
  let me;
  try { me = await request('GET', '/me'); } catch (e) { if (e.status === 404 && isLocal()) return loadStore(); throw e; }
  apart = me.apart === true;
  if (!me.user) throw fail(401);
  if (!me.user.staff && !me.user.expert) throw fail(403);
  if (me.user.demo === true) { demo = true; ADMIN_KEY = 'innovationworks-admin-demo'; return loadStore(); } // chỉ tin cờ này, không suy từ lỗi mạng hay 403
  remote = {rev: 0, user: me.user.id, account: me.user.name || me.user.email, warning: '', skipped: [], inbox: emptyInbox(), accounts: null, ...(!me.user.staff && {expert: me.user.expert})};
  try { await serial(pull); } catch (e) {
    remote = null; db = undefined; throw e; // đã biết là cán bộ thì mọi lỗi đều là lỗi, không quay về kho trình duyệt
  }
}
const LOST = 'Chưa tải được nội dung';
/* Sổ nhận của máy chủ, giữ trong bộ nhớ và chỉ xin phần mới. Máy chủ không báo khi tài khoản bị xóa, nên có dấu hiệu đó thì tải lại từ đầu. */
const emptyInbox = () => ({seq: 0, users: new Map()});
async function readInbox() {
  const box = remote.inbox, r = await request('GET', '/submissions?after=' + box.seq);
  if (!Array.isArray(r.submissions) || !Number.isInteger(r.seq)) throw fail(500);
  const now = new Date().toISOString();
  for (const s of r.submissions) {
    if (typeof s?.userId !== 'string' || !SAFE_ID.test(s.userId)) continue;
    if (!box.users.has(s.userId)) box.users.set(s.userId, {problems: new Map(), ideas: new Map()});
    const u = box.users.get(s.userId); u.author = s.author;
    for (const p of items(s.customChallenges)) if (isData(p.data)) u.problems.set(p.id, {id: p.id, at: now, data: p.data});
    for (const i of items(s.ideas)) {
      if (!u.ideas.has(i.id)) u.ideas.set(i.id, {id: i.id, versions: []});
      const list = u.ideas.get(i.id).versions;
      /* Thời hạn tính từ lúc nhận vào kho. sentAt: giờ máy chủ ghi; claimedAt: ngày tác giả khai, chỉ dùng khi máy chủ không biết. */
      for (const v of Array.isArray(i.versions) ? i.versions : []) if (Number.isInteger(v?.n) && isData(v.data) && !list.some(x => x.n === v.n))
        list.push({n: v.n, at: now, ...(v.receivedAt ? {sentAt: pastDate(v.receivedAt)} : v.claimedAt ? {claimedAt: pastDate(v.claimedAt)} : {}), data: v.data});
      list.sort((a, b) => a.n - b.n);
    }
  }
  box.seq = r.seq;
}
/* Chỉ việc xóa tài khoản mới làm mục từ cổng biến mất khỏi kho hoặc mất userId. */
const someoneLeft = (old, store) => { const has = new Set([...store.cases, ...store.problems].filter(x => x.userId).map(x => x.id)); return [...old.cases, ...old.problems].some(x => x.userId && !has.has(x.id)); };
/* ---------- Tài khoản chuyên gia ----------
   Chuyên gia không đọc, không ghi kho chung: máy chủ chỉ trả phần của họ và tự ghi từng thao tác. Điền các ô bị lược bỏ để dùng lại màn hình sẵn có. */
function ownStore(r) {
  if (r?.state?.v !== 2 || r.expert !== remote.expert || r.state.experts?.length !== 1 || r.state.experts[0].id !== remote.expert) throw fail(500);
  const s = r.state;
  return {...emptyStore(), config: {...DEFAULT_CONFIG, ...s.config, ai: false}, log: [], ops: [],
    experts: s.experts.map(e => ({sectors: [], ...e, role: 'expert'})),
    problems: (s.problems || []).map(p => ({responses: [], note: '', ...p, data: problemData(p.data || {})})),
    cases: (s.cases || []).map(c => ({...blankCase(), ...c, author: {...c.author}, versions: c.versions.map(v => ({...v, data: pickData(v.data)})), rounds: (c.rounds || []).map(x => ({assignments: [], ...x}))}))};
}
async function pullOwn() {
  const r = await request('GET', '/expert/state'); if (r.user !== remote.user) throw remote.denied = fail(409, 'account_changed');
  const next = ownStore(r), changed = !db || face(next) !== face(db); // bản nháp không làm rev tăng, nên so nội dung
  const added = db ? next.cases.filter(c => !db.cases.some(x => x.id === c.id)).length : 0;
  if (changed) db = next;
  remote.rev = r.rev; return {changed, added};
}
/* Thao tác chạy thử tại trang để báo lỗi ngay, rồi máy chủ kiểm lại và ghi. Gửi lại y nguyên thì máy chủ không ghi hai lần. */
async function act(run) {
  const base = db; let r; remote.action = null;
  try { db = clone(base); r = run(); } finally { db = base; }
  if (r.error || !remote.action) return r;
  for (let i = 0; ; i++) {
    try { const res = await request('POST', '/expert/action', {user: remote.user, ...remote.action}); db = ownStore({...res, user: remote.user, expert: remote.expert}); remote.rev = res.rev; /* phản hồi thao tác không kèm user, expert; máy chủ đã đối chiếu user */ return {...r, ...(res.at && {at: res.at})}; }
    catch (e) {
      if (!e.status || e.status >= 500) { if (!i) continue; return {error: explain(e) + ' Chưa rõ thao tác đã được lưu chưa. Khi có kết nối, bấm lại: thao tác không bị ghi hai lần.', unsure: true}; }
      if (!switched(e) && [404, 409].includes(e.status)) await pullOwn().catch(() => {});
      if (e.status === 429 && /^(pause|resume)Expert$/.test(remote.action.name)) return {error: 'Bạn đã đổi trạng thái tham gia quá nhiều lần. Thử lại sau tối đa một giờ.'};
      return e.code === 'draft_newer' ? NEWER : {error: explain(e), ...(e.field && {at: e.field})};
    }
  }
}
/* Cán bộ: tài khoản và lời mời của từng chuyên gia. Không đọc được thì trang vẫn dùng bình thường, chỉ phần tài khoản báo lỗi. */
async function readAccounts() {
  try { const r = await request('GET', '/expert-accounts'), next = new Map(r.accounts.map(x => [x.expert, x])), changed = JSON.stringify([...next]) !== JSON.stringify([...(remote.accounts || [])]); remote.accounts = next; return changed; }
  catch (e) { const had = !!remote.accounts; remote.accounts = null; return had; }
}
const hasAccount = id => !!remote?.accounts?.get(id)?.account;
const ACCOUNT_STATE = {linked: ['Đã nhận', 'green'], pending: ['Đang chờ nhận', 'amber'], expired: ['Lời mời hết hạn', 'gray'], revoked: ['Đã thu hồi lời mời', 'gray'], unlinked: ['Đã gỡ quyền', 'gray'], none: ['Chưa mời', 'gray']};
function accountState(id, now = Date.now()) {
  const x = remote?.accounts?.get(id), i = x?.invite;
  if (x?.account) return 'linked';
  if (i && (i.state || 'pending') === 'pending') return Date.parse(i.expiresAt) > now ? 'pending' : 'expired';
  return i ? i.state : x?.unlinkedAt ? 'unlinked' : 'none';
}
/* Tạo, thu hồi lời mời và gỡ quyền: máy chủ ghi thẳng, không đi qua kho. */
const manage = (path, expert) => serial(async () => {
  let r; try { r = await request('POST', path, {user: remote.user, expert}); } catch (e) { r = {error: explain(e)}; }
  await pull().catch(() => {});
  return r;
});

/* Tải kho mới nhất rồi nhận hồ sơ mới. Trả {changed, added}. */
async function pull() {
  if (remote.expert) return pullOwn();
  const r = await pullStore();
  return await readAccounts() ? {...r, changed: true} : r;
}
async function pullStore() {
  let full = false; // kho đầy: vẫn mở dữ liệu đã lưu, không nhận mục mới
  for (let i = 0; i < 5; i++) {
    const store = await request('GET', '/admin-state');
    if (store.state && store.state.v !== 2) throw fail(500);
    if (store.rev < remote.rev || (db && store.state && someoneLeft(db, store.state))) remote.inbox = emptyInbox(); // số lùi lại: máy chủ vừa khôi phục bản sao lưu
    await readInbox(); // đọc sau kho, để không thiếu nội dung của mục đã có trong kho
    const old = db, known = remote.rev;
    let next, missing = 0, changes = store.state ? 0 : 1, before;
    const skipped = [];
    try {
      db = store.state || emptyStore(); before = db.cases.length;
      for (const c of baseChallenges) if (!findProblem(c.id)) { db.problems.push(sampleProblem(c)); changes++; }
      let room = full ? 0 : LIMIT.store - bytes(db);
      for (const [userId, u] of remote.inbox.users) {
        const r = importPortal({userId, author: u.author, problems: [...u.problems.values()], ideas: [...u.ideas.values()].filter(x => x.versions.length)}, room);
        changes += r.changes; room -= r.added; skipped.push(...r.skipped);
      }
      for (const c of db.cases) for (const v of c.versions) if (!v.data) { v.data = pickData({title: LOST}); c.lost = true; missing++; }
      for (const b of db.problems) if (!b.data) { b.data = problemData({title: LOST}); b.lost = true; missing++; }
      next = db;
    } finally { db = old; }
    if (missing && i < 4) { remote.inbox = emptyInbox(); continue; } // tác giả vừa xóa tài khoản giữa hai lần đọc
    const warning = skipped.length ? 'Kho gần đầy: ' + skipped.length + ' mục gửi từ cổng chưa được nhận. Báo người vận hành.' : ''; remote.skipped = skipped;
    if (!changes || full) { db = next; remote.rev = store.rev; remote.warning = warning; return {changed: store.rev !== known || !old, added: 0}; }
    try {
      const {rev} = await request('PUT', '/admin-state', {user: remote.user, rev: store.rev, state: slim(next)});
      db = next; remote.rev = rev; remote.warning = warning;
      return {changed: true, added: next.cases.length - before};
    } catch (e) {
      if (e.status === 409 && !switched(e)) continue;
      if (e.status !== 413 || !store.state || full) throw e;
      full = true;
    }
  }
  throw fail(409);
}
/* Thao tác chỉ thêm hoặc chỉ đụng phần của chính người làm: chạy được dù hồ sơ vừa có thay đổi khác. */
const INDEPENDENT = ['acceptReview', 'recuse', 'saveDraft', 'submitReview', 'addNote'];
const targetIn = (store, name, id) => { const on = COMMANDS[name]?.on; return on === 'config' ? store.config : on === 'new' ? null : store[{case: 'cases', problem: 'problems', expert: 'experts'}[on]]?.find(x => x.id === id); };
/* base là kho lúc người dùng nhìn thấy trang: mục đang sửa đã khác thì dừng, để không duyệt hay ghi đè thứ họ chưa xem. */
/* Ghi chú nội bộ chỉ thêm vào cuối, không đổi thứ người dùng đang duyệt. */
const face = x => JSON.stringify(x, (k, v) => k === 'notes' ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v); // không phụ thuộc thứ tự trường
const differs = (base, name, id) => !!remote && face(targetIn(base, name, id)) !== face(targetIn(db, name, id));
const outdated = (base, name, id) => !INDEPENDENT.includes(name) && differs(base, name, id);
const MOVED = {error: 'Người khác hoặc tác giả vừa thay đổi mục này. Bạn cần xem bản mới trước khi làm tiếp.', moved: true};
/* Chạy thao tác rồi lưu. Người khác vừa lưu trước: tải bản mới và chạy lại đúng thao tác đó, không ghi đè.
   op: mã của một lần gửi, lưu cùng thay đổi. Mất phản hồi rồi gửi lại thì nhận ra là đã lưu, không tạo hai lần.
   sent: nội dung của lần gửi. Lần đã lưu có nội dung khác thì trả changed, để không báo nhầm phần sửa thêm là đã lưu. */
const mark = s => { let h = 5381; for (const ch of String(s ?? '')) h = (h * 33 ^ ch.codePointAt(0)) >>> 0; return h.toString(36); };
const doneBefore = op => op && db.ops?.find(x => x.op === op);
function change(run, op, sent) {
  if (!remote) return Promise.resolve(run());
  const over = e => { if (e.over) return {error: explain(e)}; throw e; }; // phiên kết thúc khi việc này còn chờ
  if (remote.expert) return serial(() => act(run)).catch(over);
  return serial(async () => {
    for (let i = 0; i < 6; i++) {
      const old = doneBefore(op); if (old) return {...old.result, repeated: true, changed: old.sent !== mark(sent)};
      const base = db; let r, next;
      try { db = clone(base); r = run(); next = db; } finally { db = base; }
      if (r.error) return r;
      if (op) next.ops = [...(next.ops || []), {op, sent: mark(sent), result: r}].slice(-200);
      try { const {rev} = await request('PUT', '/admin-state', {user: remote.user, rev: remote.rev, state: slim(next)}); db = next; remote.rev = rev; return r; }
      catch (e) {
        if (switched(e) || [401, 403].includes(e.status)) return {error: explain(e)}; // máy chủ đã từ chối, không phải mất kết nối
        if (e.status === 409 && i) await new Promise(r => setTimeout(r, Math.random() * 100 * 2 ** i)); // nhiều người cùng lưu: chờ lệch nhau rồi mới tải bản mới
        try { await pullStore(); } catch (e2) { return {error: explain(e2) + ' Chưa rõ thao tác đã được lưu chưa. Khi có kết nối, bấm lại: thao tác không bị ghi hai lần.', unsure: true}; }
        if (e.status !== 409 && !doneBefore(op)) return {error: explain(e) + ' Thao tác chưa được lưu, bạn có thể làm lại.'};
      }
    }
    return {error: explain({status: 409})};
  }).catch(over);
}
/* Tài liệu tác giả liệt kê trên cổng. Bản thử nghiệm chỉ có tên và dung lượng do trình duyệt khai: máy chủ không nhận và không giữ tài liệu. */
/* Tên bỏ ký tự điều khiển, ký tự vô hình và ký tự ép chiều chữ; dung lượng là số nguyên từ 0 đến 20 MB, khác thì ghi 0. Cùng quy tắc ở dist/app.js và server/experts.js. */
const FILE_MAX = 5, FILE_BYTES = 20 * 1024 * 1024, FILE_JUNK = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060\u2066-\u2069\ufeff]/g;
const listedFiles = d => (Array.isArray(d?.files) ? d.files : []).map(f => isData(f) ? {name: text(f.name).replace(FILE_JUNK, '').trim().slice(0, 200), size: Number.isSafeInteger(f.size) && f.size >= 0 && f.size <= FILE_BYTES ? f.size : 0} : {}).filter(f => f.name).slice(0, FILE_MAX);
const pickData = d => { const files = listedFiles(d); return {...Object.fromEntries(['title', 'type', ...Object.keys(CASE_FIELDS)].map(k => [k, text(d[k])])), ...(files.length && {files})}; };
const problemData = p => Object.fromEntries(Object.keys(PROBLEM_FIELDS).map(k => [k, text(p[k])]));
const blankCase = () => ({versions: [], cls: {}, similar: {}, supplement: null, supplementCount: 0, assignments: [], evalSetup: null, minutes: null, decision: null,
  records: [], follow: [], rounds: [], closing: null});
function newCase({id, ideaId = null, source, problemId = '', author, at}) {
  return {id, ideaId, source, problemId, author, code: nextCode('case'), status: 'received', receivedAt: at, statusAt: at, firstResponseAt: null, ...blankCase()};
}
function newProblem(p) {
  const at = p.at || new Date().toISOString();
  return {id: p.id, code: nextCode('problem'), source: p.source, kind: p.kind, status: p.status || 'proposed', statusAt: at, createdAt: at, note: '', responses: [],
    data: problemData(p)};
}

/* ---------- Tính toán ---------- */
function dueInfo(c, now = Date.now()) {
  const base = db.config.sla[c.status], days = base + (c.extraDays || 0);
  if (!base || !Date.parse(c.statusAt)) return null;
  const left = Math.ceil((Date.parse(c.statusAt) + days * DAY - now) / DAY);
  return {left, at: new Date(Date.parse(c.statusAt) + days * DAY).toISOString(), overdue: Date.parse(c.statusAt) + days * DAY < now};
}
/* Bản có tài liệu đính kèm: nội dung nằm trong tài liệu, chỉ bắt buộc có tên. */
const requiredFor = d => d?.files?.length ? ['title'] : REQUIRED;
const missingFields = c => requiredFor(current(c).data).filter(k => !text(current(c).data[k]));
const missingDims = c => Object.keys(DIMS).filter(k => !c.cls[k]);
const missingProblem = p => PROBLEM_REQUIRED.filter(k => !text(p.data[k]));
const reviewScore = (r, w) => CRITERIA.reduce((s, k) => s + r.scores[k.id].score * w[k.id], 0) / 5;
/* Phiếu đánh giá: một chỗ kiểm tra dùng cho cả màn hình xem lại lẫn lệnh gửi. at là ô cần sửa. */
const REASON_MIN = 10;
const draftScore = (p, k) => /^[0-5]$/.test(p?.['s_' + k.id] ?? '') ? Number(p['s_' + k.id]) : null;
const criterionDone = (p, k) => draftScore(p, k) !== null && text(p['r_' + k.id]).length >= REASON_MIN;
const sheetProgress = (p, w) => ({done: CRITERIA.filter(k => criterionDone(p, k)).length, scored: CRITERIA.filter(k => draftScore(p, k) !== null).length, total: CRITERIA.reduce((s, k) => s + (draftScore(p, k) || 0) * w[k.id], 0) / 5});
/* Một lần thẩm định: đúng phân công và đúng phiên bản. Form giữ mã này, để chữ gõ cho vòng cũ không ghi vào vòng mới. */
const sheetKey = (c, a) => a.at + '|' + c.evalSetup?.version;
function sheetError(c, a, p, state) {
  if (a?.state !== 'accepted') return state;
  return p.sheet !== undefined && p.sheet !== sheetKey(c, a) ? REFUSED.sheet_changed : '';
}
function readSheet(p) {
  const scores = {};
  for (const k of CRITERIA) {
    const score = draftScore(p, k), e = need(p['r_' + k.id], 'Căn cứ của “' + k.name + '”', REASON_MIN);
    if (score === null) return {error: 'Chọn điểm cho “' + k.name + '”.', at: 's_' + k.id};
    if (e) return {error: e, at: 'r_' + k.id};
    scores[k.id] = {score, reason: text(p['r_' + k.id])};
  }
  if (!OUTCOME[p.recommend]) return {error: 'Chọn khuyến nghị.', at: 'recommend'};
  return {review: {scores, recommend: p.recommend, comment: text(p.comment)}};
}
const activeAssignments = c => c.assignments.filter(a => !['recused', 'withdrawn'].includes(a.state));
/* Phiếu trong kho chung không do tài khoản chuyên gia gửi là do cán bộ nhập thay. Kho trong trình duyệt không có tài khoản nên không phân biệt. */
const standIn = a => !!remote && a.state === 'submitted' && a.via !== 'account';
const submittedReviews = c => c.assignments.filter(a => a.state === 'submitted');
function evaluation(c) {
  const done = submittedReviews(c), w = c.evalSetup?.weights;
  if (!done.length || !w) return null;
  const totals = done.map(a => reviewScore(a.review, w));
  return {count: done.length, average: totals.reduce((a, b) => a + b, 0) / totals.length, spread: Math.max(...totals) - Math.min(...totals)};
}
const readyForMinutes = c => activeAssignments(c).length >= (c.evalSetup?.minReviews ?? db.config.minReviews) && activeAssignments(c).every(a => a.state === 'submitted');

/* ---------- Tổng hợp cho màn hình điều hành ---------- */
const average = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
const pipeline = (cases, now = Date.now()) => Object.keys(STATUS).map(status => {
  const list = cases.filter(c => c.status === status);
  return {status, count: list.length, limit: average(list.map(c => db.config.sla[status] + (c.extraDays || 0))), overdue: list.filter(c => dueInfo(c, now)?.overdue).length, wait: average(list.map(c => (now - Date.parse(c.statusAt)) / DAY))};
});
/* Số hồ sơ nhận trong từng khoảng 7 ngày, khoảng cuối kết thúc ở thời điểm hiện tại. */
const weeklyIntake = (cases, weeks = 8, now = Date.now()) => Array.from({length: weeks}, (_, i) => {
  const to = now - (weeks - 1 - i) * 7 * DAY, from = to - 7 * DAY;
  return {from, to, count: cases.filter(c => Date.parse(c.receivedAt) > from && Date.parse(c.receivedAt) <= to).length};
});
/* Phiếu của các vòng cũ vẫn tính vào số đã gửi; việc đang mở chỉ tính ở vòng hiện tại. */
const expertLoad = () => db.experts.map(expert => {
  const live = db.cases.filter(c => c.status === 'evaluating').flatMap(c => c.assignments.filter(a => a.expert === expert.id)),
    all = db.cases.flatMap(c => [...c.assignments, ...c.rounds.flatMap(r => r.assignments)]).filter(a => a.expert === expert.id), count = (list, s) => list.filter(a => a.state === s).length;
  return {expert, pending: count(live, 'pending'), accepted: count(live, 'accepted'), submitted: count(all, 'submitted'), recused: count(all, 'recused')};
});
/* Đã vào theo dõi theo kết quả hiện hành; mở lại hồ sơ thì tính lại từ đầu. */
const isFollowed = c => !!c.decision && c.follow.length > 0;
/* Tình trạng suy ra từ số phiếu đang giữ, không phải lịch do chuyên gia khai. */
const WORKLOAD = {free: 'Đang sẵn sàng', busy: 'Đang có hồ sơ', full: 'Đang có nhiều hồ sơ', paused: EXPERT_STATUS.paused};
const workload = x => { if (x.expert?.status === 'paused') return 'paused'; const n = x.pending + x.accepted; return n >= 3 ? 'full' : n ? 'busy' : 'free'; };
/* Mọi lần được phân công, gồm cả các vòng cũ. live: phân công còn hiệu lực. */
const expertCases = id => db.cases.flatMap(c => [...c.assignments.map(a => ({c, a, live: c.status === 'evaluating'})), ...c.rounds.flatMap((r, i) => r.assignments.map(a => ({c, a, live: false, round: i + 1})))])
  .filter(x => x.a.expert === id).sort((x, y) => y.live - x.live || y.a.at.localeCompare(x.a.at));
/* Việc chuyên gia đang phải làm, hạn gần nhất lên đầu. */
const expertTasks = id => expertCases(id).filter(x => x.live && x.a === x.c.assignments.findLast(a => a.expert === id) && ['pending', 'accepted'].includes(x.a.state))
  .map(x => ({...x, due: dueInfo(x.c)})).sort((x, y) => (x.due?.at ?? '9').localeCompare(y.due?.at ?? '9'));
/* Chỉ số theo mục 7 của đề án. base là mẫu số; bài toán tính trên toàn danh mục, không theo kỳ. */
function indicators(cases) {
  const pubs = db.problems.filter(isPublished), open = cases.filter(isOpen), judged = cases.filter(c => c.decision),
    responded = cases.filter(c => c.firstResponseAt), followed = cases.filter(isFollowed), reached = r => followed.filter(c => c.follow.some(f => f.result === r)).length,
    distinct = pick => new Set(cases.map(c => text(pick(c)).toLowerCase()).filter(Boolean)).size;
  const row = (group, key, label, value, base = null, baseLabel = '', unit = '') => ({group, key, label, value, base, baseLabel, unit});
  return [
    row('Bài toán', 'published', 'Đang công bố', pubs.length),
    row('Bài toán', 'solved', 'Có phương án gửi đến', pubs.filter(p => db.cases.some(c => c.problemId === p.id)).length, pubs.length, 'bài toán đang công bố'),
    row('Bài toán', 'answered', 'Chủ bài toán đã phản hồi', pubs.filter(p => p.responses.length).length, pubs.length, 'bài toán đang công bố'),
    row('Bài toán', 'testing', 'Đi tiếp đến thử nghiệm', pubs.filter(p => p.status === 'testing').length, pubs.length, 'bài toán đang công bố'),
    row('Sáng kiến', 'received', 'Hồ sơ tiếp nhận', cases.length),
    row('Sáng kiến', 'valid', 'Đủ thông tin bắt buộc', cases.filter(c => !missingFields(c).length).length, cases.length, 'hồ sơ tiếp nhận'),
    row('Sáng kiến', 'open', 'Đang xử lý', open.length, cases.length, 'hồ sơ tiếp nhận'),
    row('Sáng kiến', 'judged', 'Đã có kết quả thẩm định', judged.length, cases.length, 'hồ sơ tiếp nhận'),
    row('Sáng kiến', 'recognized', 'Được công nhận theo quyết định', cases.filter(c => c.records.some(r => r.type === 'recognition')).length, judged.length, 'hồ sơ có kết quả'),
    row('Tiến độ', 'response', 'Thời gian phản hồi đầu tiên, trung bình', average(responded.map(c => (Date.parse(c.firstResponseAt) - Date.parse(c.receivedAt)) / DAY)), null, 'trên ' + responded.length + ' hồ sơ đã phản hồi', 'ngày'),
    row('Tiến độ', 'overdue', 'Quá hạn bước hiện tại', open.filter(c => dueInfo(c)?.overdue).length, open.length, 'hồ sơ đang xử lý'),
    row('Tiến độ', 'supplemented', 'Từng phải bổ sung', cases.filter(c => c.supplementCount).length, cases.length, 'hồ sơ tiếp nhận'),
    ...['prototype', 'verified', 'adopted', 'transferred'].map(k => row('Kết quả', k, FOLLOW[k], reached(k), followed.length, 'hồ sơ đã vào theo dõi')),
    row('Tham gia', 'authors', 'Tác giả, nhóm tác giả', distinct(c => c.author.name)),
    row('Tham gia', 'orgs', 'Đơn vị của tác giả', distinct(c => c.author.org)),
    row('Tham gia', 'sectors', 'Lĩnh vực có hồ sơ đã phân loại', distinct(c => c.cls.sector))
  ];
}
function caseSteps(c) {
  const order = ['received', 'review', 'eligible', 'evaluating', 'decided', 'followup', 'closed'], at = order.indexOf(c.status === 'supplement' ? 'review' : c.status);
  // Hồ sơ có thể kết thúc giữa chừng, nên chỉ đánh dấu những bước còn dấu vết trong dữ liệu.
  const passed = {received: true, review: !!c.firstResponseAt, eligible: !!c.evalSetup, evaluating: !!c.evalSetup, decided: !!c.decision, followup: c.follow.length > 0};
  return order.map((k, i) => ({key: k, label: k === 'review' && c.status === 'supplement' ? STATUS.supplement : STATUS[k], state: i === at ? 'now' : i < at && (c.status !== 'closed' && k !== 'followup' || passed[k]) ? 'done' : i < at ? 'skipped' : 'next'}));
}

/* ---------- Phân công theo khâu ----------
   handler là cán bộ phụ trách chung của hồ sơ. stepHandlers giao riêng từng khâu xử lý cho một cán bộ: {khâu: mã cán bộ}, khâu chưa giao riêng thì không có mục.
   Hồ sơ chưa phân công theo khâu không có trường này. Chỉ dùng trong trang quản trị: máy chủ không chép trường này cho tác giả hay chuyên gia. */
const STEP_WORK = {received: 'Tiếp nhận', review: 'Rà soát, phân loại', eligible: 'Xác nhận đủ điều kiện', evaluating: 'Điều phối thẩm định', decided: 'Ghi nhận kết quả', followup: 'Theo dõi sau đánh giá'};
const stepOf = c => c.status === 'supplement' ? 'review' : c.status; // chờ tác giả bổ sung vẫn là việc của khâu rà soát
const staffId = v => typeof v === 'string' && Object.hasOwn(STAFF, v) ? v : '';
const stepHandler = (c, step) => isData(c.stepHandlers) && Object.hasOwn(STEP_WORK, step) && Object.hasOwn(c.stepHandlers, step) ? staffId(c.stepHandlers[step]) : '';
/* Người đang lo hồ sơ lúc này: cán bộ của khâu hiện tại, khâu chưa giao riêng thì cán bộ phụ trách chung. Mọi nơi hiện hoặc lọc người phụ trách đều dùng hàm này. */
const handlerNow = c => stepHandler(c, stepOf(c)) || staffId(c.handler);
/* Khâu đã qua hoặc bị bỏ qua thì không phân công lại. */
const stepLocked = (c, step) => ['done', 'skipped'].includes(caseSteps(c).find(x => x.key === step)?.state);

/* ---------- Trợ lý AI (mô phỏng bằng quy tắc) ----------
   Mỗi gợi ý kèm căn cứ và chờ người xác nhận hoặc bác bỏ. Kết quả gắn với phiên bản hồ sơ: có bản mới thì rà lại từ đầu.
   Khi có máy chủ AI, thay phần thân của draftSummary và aiFindings; luồng xác nhận giữ nguyên. */
const AI_FROM = ['received', 'review', 'supplement', 'eligible'];
const QUESTIONS = {
  title: 'Tên ngắn gọn của sáng kiến là gì?', problem: 'Vấn đề đang xảy ra ở đâu, với ai và gây hệ quả gì?', solution: 'Giải pháp hoạt động thế nào, khác gì cách làm hiện tại?', users: 'Ai trực tiếp dùng hoặc hưởng lợi từ giải pháp?',
  assumptions: 'Điều gì phải đúng thì giải pháp mới có tác dụng?', evidence: 'Có số liệu, khảo sát hoặc nguồn nào cho thấy nhu cầu này?', risks: 'Rủi ro lớn nhất là gì và nhóm xử lý ra sao?',
  outcome: 'Đo kết quả bằng chỉ số nào, mức nào được coi là đạt?', milestones: 'Các mốc chính và thời gian của từng mốc?', resources: 'Cần nhân lực, thiết bị và kinh phí khoảng bao nhiêu?',
  deliverables: 'Nhóm sẽ bàn giao sản phẩm cụ thể nào?', tests: 'Thử nghiệm ở đâu, với ai và ghi nhận bằng chứng thế nào?', links: 'Có bản mẫu, hình ảnh hoặc tài liệu để xem không?'
};
const fieldLabel = k => k === 'title' ? 'Tên sáng kiến' : CASE_FIELDS[k];
const firstSentence = t => text(t).split(/(?<=[.!?])\s|\r?\n/)[0];
function draftSummary(c) {
  const d = current(c).data;
  return ['problem', 'solution', 'users', 'outcome'].filter(k => text(d[k])).map(k => ({field: k, label: CASE_FIELDS[k], quote: firstSentence(d[k])}));
}
function aiFindings(c) {
  const d = current(c).data, out = [], all = ['title', ...Object.keys(CASE_FIELDS)], add = (key, level, field, note, ask, quote = '') => out.push({key, level, field, note, ask, quote});
  for (const k of requiredFor(d)) if (!text(d[k])) add('missing-' + k, 'Thiếu bắt buộc', k, 'Mục bắt buộc đang trống.', QUESTIONS[k]);
  if (text(d.outcome) && !/\d|một nửa|gấp đôi/i.test(d.outcome)) add('weak-outcome', 'Cần làm rõ', 'outcome', 'Mục tiêu chưa có con số hoặc mức đạt để đo.', QUESTIONS.outcome, firstSentence(d.outcome));
  if (text(d.solution) && text(d.solution).length < 40) add('weak-solution', 'Cần làm rõ', 'solution', 'Mô tả giải pháp rất ngắn, khó đánh giá điểm khác biệt.', QUESTIONS.solution, d.solution);
  const health = all.find(k => /sức khỏe|khám|bệnh án|người bệnh/i.test(d[k] || '')), guarded = all.some(k => /bảo mật|bảo vệ (thông tin|dữ liệu)|ẩn danh|đồng ý/i.test(d[k] || ''));
  if (health && !guarded) add('privacy-health', 'Rủi ro dữ liệu', health, 'Có liên quan đến sức khỏe nhưng chưa nêu cách bảo vệ thông tin cá nhân.', 'Nhóm thu thập, lưu giữ và bảo vệ thông tin cá nhân của người tham gia thế nào?', firstSentence(d[health]));
  const personal = all.find(k => /(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}\.\w|(?<!\d)0\d{9}(?!\d)|(?<!\d)\d{12}(?!\d)/.test(d[k] || ''));
  if (personal) add('privacy-contact', 'Rủi ro dữ liệu', personal, 'Nội dung có vẻ chứa email, số điện thoại hoặc số định danh. Nên bỏ trước khi chuyển chuyên gia.', 'Đề nghị bỏ thông tin liên hệ cá nhân khỏi mục “' + fieldLabel(personal) + '”.');
  if (!d.files?.length) for (const k of ['evidence', 'tests', 'risks', 'resources', 'milestones']) if (!text(d[k])) add('optional-' + k, 'Nên bổ sung', k, 'Mục tùy chọn đang trống, chuyên gia thường cần khi chấm điểm.', QUESTIONS[k]);
  return out;
}
const similarVerdict = (c, id) => c.similar[id]?.version === current(c).n ? c.similar[id].verdict : '';
const aiState = c => c.ai?.version === current(c).n ? c.ai : {version: current(c).n, findings: {}, summary: null};
/* Bắt đầu rà soát phiên bản mới thì cất kết quả của phiên bản cũ để thống kê không bị mất. */
function openAi(c) {
  if (c.ai && c.ai.version !== current(c).n) (c.aiHistory ??= []).push(c.ai);
  c.ai = clone(aiState(c));
}
const aiPending = c => !db.config.ai || !AI_FROM.includes(c.status) ? 0 : aiFindings(c).filter(f => !aiState(c).findings[f.key]).length + (aiState(c).summary ? 0 : 1);
const acceptedAsks = c => aiFindings(c).filter(f => aiState(c).findings[f.key] === 'accepted').map(f => f.ask);
function aiStats() {
  const n = (list, v) => list.filter(x => x === v).length, live = db.cases.filter(c => AI_FROM.includes(c.status)), checked = db.cases.flatMap(c => [...(c.aiHistory || []), c.ai]).filter(Boolean), found = checked.flatMap(a => Object.values(a.findings)), sums = checked.map(a => a.summary?.verdict),
    cls = db.cases.map(c => c.aiCls).filter(Boolean), kept = cls.reduce((s, x) => s + x.kept, 0), total = cls.reduce((s, x) => s + x.total, 0), sims = db.cases.flatMap(c => Object.values(c.similar)).map(x => x.verdict || x);
  return {
    summary: {accepted: n(sums, 'accepted'), edited: n(sums, 'edited'), rejected: n(sums, 'rejected'), waiting: live.filter(c => !aiState(c).summary).length},
    findings: {accepted: n(found, 'accepted'), edited: 0, rejected: n(found, 'rejected'), waiting: live.reduce((s, c) => s + aiFindings(c).filter(f => !aiState(c).findings[f.key]).length, 0)},
    classify: {accepted: kept, edited: total - kept, rejected: 0, waiting: db.cases.filter(c => c.status === 'review' && missingDims(c).length).reduce((s, c) => s + Object.keys(suggest(c)).length, 0)},
    similar: {accepted: n(sims, 'related'), edited: 0, rejected: n(sims, 'unrelated'), waiting: db.cases.filter(c => c.status === 'review').reduce((s, c) => s + similarCases(c).filter(x => !similarVerdict(c, x.other.id)).length, 0)}
  };
}
/* Xếp chuyên gia chưa được phân công: đúng lĩnh vực trước, đang ít việc trước. */
const rankExperts = c => expertLoad().filter(x => freeExperts(c).includes(x.expert))
  .map(x => ({...x, match: x.expert.sectors.includes(c.cls.sector), busy: x.pending + x.accepted})).sort((a, b) => b.match - a.match || a.busy - b.busy);

/* Gợi ý theo quy tắc từ khóa. Đây là mô phỏng, không gọi mô hình AI. */
const RULES = {
  sector: {'Dịch vụ công': ['phản ánh', 'hồ sơ hành chính', 'thủ tục', 'một cửa', 'cán bộ'], 'Môi trường': ['rác', 'chất thải', 'thu gom', 'ngập', 'ô nhiễm'],
    'Nông nghiệp': ['phụ phẩm', 'nông nghiệp', 'nông dân', 'hợp tác xã', 'vỏ cam'], 'Y tế, cộng đồng': ['người cao tuổi', 'sức khỏe', 'y tế', 'khám'],
    'Giáo dục': ['học sinh', 'sinh viên', 'lớp học'], 'Du lịch, văn hóa': ['du lịch', 'di sản', 'dân ca'], 'Sản xuất, chuỗi cung ứng': ['chứng từ', 'nhà máy', 'kho hàng', 'giao nhận']},
  area: {'Khu vực đô thị': ['đô thị', 'thành phố', 'phường'], 'Khu vực ven biển': ['ven biển', 'cửa lò', 'ngư dân'], 'Khu vực miền núi': ['miền núi', 'vùng cao', 'bản làng'], 'Toàn tỉnh': ['toàn tỉnh', 'các xã']},
  beneficiary: {'Nông dân, hợp tác xã': ['nông dân', 'hợp tác xã', 'hộ trồng'], 'Cán bộ, cơ quan nhà nước': ['cán bộ', 'đơn vị xử lý'], 'Doanh nghiệp': ['doanh nghiệp', 'cơ sở kinh doanh'], 'Học sinh, sinh viên': ['học sinh', 'sinh viên'], 'Người dân': ['người dân', 'hộ gia đình', 'người cao tuổi']},
  maturity: {'Giải pháp đã ứng dụng': ['đang sử dụng tại', 'đã áp dụng'], 'Giải pháp đã kiểm chứng': ['đã thử nghiệm', 'kết quả thử'], 'Mẫu thử': ['mẫu thử', 'prototype', 'bản mẫu'], 'Phương án': ['mốc', 'giai đoạn', 'tuần']},
  purpose: {'Ghi danh, tư vấn sở hữu trí tuệ': ['sở hữu trí tuệ', 'bảo hộ', '1person1ip'], 'Kết nối đơn vị ứng dụng': ['đơn vị tiếp nhận', 'chuyển giao'], 'Kiểm chứng, thử nghiệm': ['thử nghiệm', 'kiểm thử', 'dùng thử']}
};
function suggest(c) {
  const d = current(c).data, source = ['title', ...Object.keys(CASE_FIELDS)].map(k => d[k]).filter(Boolean), out = {};
  for (const [dim, rules] of Object.entries(RULES)) {
    let best = null;
    for (const [value, words] of Object.entries(rules)) {
      const hits = words.filter(w => source.some(t => t.toLowerCase().includes(w)));
      if (hits.length && (!best || hits.length > best.hits)) {
        const t = source.find(x => x.toLowerCase().includes(hits[0])), at = t.toLowerCase().indexOf(hits[0]), from = Math.max(0, at - 35), to = at + hits[0].length + 35;
        best = {value, hits: hits.length, quote: (from ? '…' : '') + t.slice(from, to).trim() + (to < t.length ? '…' : '')};
      }
    }
    if (best) out[dim] = best;
  }
  if (DIMS.solution[1].includes(d.type)) out.solution = {value: d.type, quote: 'Tác giả chọn “' + d.type + '”'};
  return out;
}
const STOP = new Set('và của cho các với theo để là có được một những từ trong khi tại về hoặc đến bằng này không người'.split(' '));
function phrases(c) {
  const d = current(c).data;
  const words = [d.title, d.problem, d.solution].join(' . ').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), set = new Set();
  for (let i = 0; i < words.length - 1; i++) if (!STOP.has(words[i]) && !STOP.has(words[i + 1])) set.add(words[i] + ' ' + words[i + 1]);
  return set;
}
function similarCases(c) {
  const mine = phrases(c);
  return db.cases.filter(o => o.id !== c.id).map(o => {
    const theirs = phrases(o), shared = [...mine].filter(p => theirs.has(p));
    return {other: o, shared, ratio: shared.length / Math.max(1, Math.min(mine.size, theirs.size))};
  }).filter(x => x.shared.length >= 3 && x.ratio >= .12).sort((a, b) => b.ratio - a.ratio).slice(0, 3);
}

/* ---------- Phân quyền xem ---------- */
const assignmentOf = (c, actor) => c.assignments.findLast(a => a.expert === actor.id);
function canView(c, actor) {
  if (actor.role === 'coord' || actor.role === 'auth') return true;
  return actor.role === 'expert' && ['pending', 'accepted', 'submitted'].includes(assignmentOf(c, actor)?.state);
}
/* Ý kiến độc lập: chuyên gia chỉ thấy phiếu của mình; người có thẩm quyền thấy phiếu khi đã có biên bản. */
function visibleReviews(c, actor) {
  if (actor.role === 'coord') return submittedReviews(c);
  if (actor.role === 'auth') return c.minutes ? submittedReviews(c) : [];
  if (actor.role === 'expert') return submittedReviews(c).filter(a => a.expert === actor.id);
  return [];
}

/* ---------- Lệnh nghiệp vụ: vai trò, trạng thái cho phép, xử lý ---------- */
const PAUSE_MAX = 500; // máy chủ cũng giới hạn như vậy với chuyên gia
const need = (v, label, min = 10) => text(v).length < min ? label + ' cần ít nhất ' + min + ' ký tự.' : '';
const archiveRound = (c, reason) => {
  if (c.assignments.length || c.decision) c.rounds.push({at: new Date().toISOString(), reason, version: c.evalSetup?.version, evalSetup: c.evalSetup, assignments: c.assignments, minutes: c.minutes, decision: c.decision});
  const tested = db.problems.find(p => p.status === 'testing' && p.testCase === c.id);
  if (tested) { tested.testCase = null; setStatus(tested, 'published'); addLog('system', tested.id, tested.code, 'Dừng thử nghiệm', 'Phương án ' + c.code + ' được mở lại để xem xét'); }
  c.returned = null; c.assignments = []; c.evalSetup = null; c.minutes = null; c.decision = null;
};
const plain = v => text(v).normalize('NFC').replace(/\s+/g, ' ');
/* Đọc form chuyên gia. Trùng thì cảnh báo; người nhập xác nhận là người khác (same) mới lưu. */
function readExpert(p, self) {
  const data = Object.fromEntries(Object.keys(EXPERT_FIELDS).map(k => [k, plain(p[k])]));
  data.sectors = DIMS.sector[1].filter(s => [].concat(p.sectors || []).includes(s));
  if (data.name.length < 2) return {error: 'Nhập họ tên chuyên gia.'};
  const long = Object.keys(EXPERT_FIELDS).find(k => data[k].length > 160);
  if (long) return {error: EXPERT_FIELDS[long] + ' dài quá 160 ký tự.'};
  if (data.email && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(data.email)) return {error: 'Email chưa đúng định dạng.'};
  if (!data.sectors.length) return {error: 'Chọn ít nhất một lĩnh vực nhận thẩm định.'};
  const key = v => plain(v).toLowerCase(), others = db.experts.filter(e => e !== self);
  const twin = others.find(e => key(e.name) === key(data.name) && key(e.org) === key(data.org)), mail = data.email && others.find(e => key(e.email) === key(data.email));
  if ((twin || mail) && p.same !== 'yes') return {error: twin ? 'Đã có ' + twin.name + (twin.org ? ' ở ' + twin.org : ', chưa ghi đơn vị') + ' trong danh sách.' : 'Email này đang dùng cho ' + mail.name + '.', duplicate: true};
  return {data};
}
const NEWER = {error: 'Tab hoặc máy khác đã lưu một bản nháp mới hơn. Mở lại hồ sơ để xem bản đó.', newer: true};
const COMMANDS = {
  createExpert: {on: 'new', roles: ['coord'], label: 'Thêm chuyên gia', run(_, p) {
    const {data, ...stop} = readExpert(p); if (!data) return stop;
    const id = 'ex' + (Math.max(0, ...db.experts.map(e => Number(e.id.slice(2)) || 0)) + 1), e = {id, role: 'expert', status: 'active', source: 'direct', ...data};
    db.experts.push(e);
    return {target: e, detail: data.sectors.join('; ')};
  }},
  saveExpert: {on: 'expert', roles: ['coord'], from: ['active', 'paused'], label: 'Sửa chuyên gia', run(e, p) {
    const {data, ...stop} = readExpert(p, e); if (!data) return stop;
    const show = v => [].concat(v).join('; ') || 'trống', changed = Object.keys(data).filter(k => show(data[k]) !== show(e[k]));
    if (!changed.length) return {error: 'Chưa có thay đổi nào.'};
    const detail = changed.map(k => (EXPERT_FIELDS[k] || 'Lĩnh vực') + ': ' + show(e[k]) + ' → ' + show(data[k])).join('. ');
    Object.assign(e, data);
    return {detail};
  }},
  /* Chuyên gia tự tạm ngừng và tự mở lại phần của mình; điều phối viên đã tạm ngừng thì chỉ điều phối viên mở lại. */
  pauseExpert: {on: 'expert', roles: ['coord', 'expert'], own: true, from: ['active', 'paused'], label: 'Tạm ngừng tham gia', run(e, p, actor) {
    const stop = need(p.reason, 'Lý do') || (text(p.reason).length > PAUSE_MAX ? 'Lý do tạm ngừng tối đa ' + PAUSE_MAX + ' ký tự.' : ''); if (stop) return {error: stop};
    e.status = 'paused'; e.pause = {by: actor.id, reason: text(p.reason), at: new Date().toISOString()}; return {detail: text(p.reason)};
  }},
  resumeExpert: {on: 'expert', roles: ['coord', 'expert'], own: true, from: ['paused'], label: 'Tham gia trở lại', run(e) { e.status = 'active'; e.pause = null; }},
  startReview: {on: 'case', roles: ['coord'], from: ['received'], label: 'Bắt đầu rà soát', run(c) { c.firstResponseAt = new Date().toISOString(); setStatus(c, 'review'); }},
  classify: {on: 'case', roles: ['coord'], from: ['review'], label: 'Xác nhận phân loại', run(c, p) {
    const next = {};
    for (const [k, [name, values]] of Object.entries(DIMS)) {
      if (!values.includes(p[k])) return {error: 'Chọn ' + name.toLowerCase() + '.'};
      next[k] = p[k];
    }
    const s = db.config.ai ? suggest(c) : {}, keys = Object.keys(s), kept = keys.filter(k => s[k].value === next[k]).length;
    c.cls = next;
    if (keys.length) c.aiCls = {kept, total: keys.length};
    return {detail: keys.length ? 'Theo gợi ý ' + kept + '/' + keys.length + ' chiều' : 'Phân loại thủ công'};
  }},
  markSimilar: {on: 'case', roles: ['coord'], from: ['review'], label: 'Đánh giá tương đồng', run(c, p) {
    const o = findCase(p.other);
    if (!o || o.id === c.id || !['related', 'unrelated'].includes(p.verdict)) return {error: 'Lựa chọn không hợp lệ.'};
    c.similar[o.id] = {verdict: p.verdict, version: current(c).n};
    return {detail: o.code + ': ' + (p.verdict === 'related' ? 'có liên quan' : 'không liên quan')};
  }},
  /* p: {khâu: mã cán bộ, hoặc '' để bỏ giao riêng}. Khâu không gửi lên thì giữ nguyên. */
  assignSteps: {on: 'case', roles: ['coord'], from: ['received', 'review', 'supplement', 'eligible', 'evaluating', 'decided', 'followup'], label: 'Phân công theo khâu', run(c, p) {
    if (Object.keys(p).some(k => !Object.hasOwn(STEP_WORK, k))) return {error: 'Khâu không hợp lệ.'};
    const next = {}, changed = [];
    for (const k of Object.keys(STEP_WORK)) {
      const was = stepHandler(c, k), want = Object.hasOwn(p, k) ? p[k] : was;
      if (typeof want !== 'string' || want && !Object.hasOwn(STAFF, want)) return {error: 'Chọn cán bộ trong danh sách.'};
      if (want !== was && stepLocked(c, k)) return {error: 'Khâu “' + STEP_WORK[k] + '” đã qua nên không phân công lại.'};
      if (want !== was) changed.push(STEP_WORK[k] + ': ' + (want ? STAFF[want] : 'bỏ giao riêng'));
      if (want) next[k] = want;
    }
    if (!changed.length) return {error: 'Chưa có thay đổi nào.'};
    if (Object.keys(next).length) c.stepHandlers = next; else delete c.stepHandlers;
    return {detail: changed.join('; ')};
  }},
  setHandler: {on: 'case', roles: ['coord'], from: ['received', 'review', 'supplement', 'eligible', 'evaluating', 'decided', 'followup'], label: 'Giao cán bộ phụ trách', run(c, p) {
    if (!staffId(p.handler)) return {error: 'Chọn cán bộ phụ trách.'};
    c.handler = p.handler; c.urgent = p.urgent === undefined ? !!c.urgent : p.urgent === 'yes';
    return {detail: STAFF[c.handler] + (c.urgent ? ', ưu tiên' : '')};
  }},
  extendDue: {on: 'case', roles: ['coord'], from: Object.keys(DEFAULT_CONFIG.sla), label: 'Gia hạn bước hiện tại', run(c, p) {
    const days = Number(p.days), e = need(p.reason, 'Lý do');
    if (!Number.isInteger(days) || days < 1 || days > 30) return {error: 'Số ngày gia hạn từ 1 đến 30.'};
    if (e) return {error: e};
    c.extraDays = (c.extraDays || 0) + days;
    return {detail: 'Thêm ' + days + ' ngày: ' + text(p.reason)};
  }},
  addNote: {on: 'case', roles: ['coord', 'auth'], from: Object.keys(STATUS), label: 'Thêm ghi chú nội bộ', run(c, p, actor) {
    if (!text(p.note)) return {error: 'Nhập nội dung ghi chú.'};
    (c.notes ??= []).push({note: text(p.note), by: actor.id, at: new Date().toISOString()});
  }},
  aiSummary: {on: 'case', roles: ['coord'], from: AI_FROM, label: 'Rà soát tóm tắt gợi ý', run(c, p) {
    if (!db.config.ai) return {error: 'Trợ lý AI đang tắt.'};
    const draft = draftSummary(c).map(x => x.label + ': ' + x.quote).join('\n'), value = text(p.text).replace(/\r\n/g, '\n');
    if (!['accept', 'reject'].includes(p.verdict)) return {error: 'Chọn xác nhận hoặc bác bỏ.'};
    if (p.verdict === 'accept' && value.length < 10) return {error: 'Tóm tắt cần ít nhất 10 ký tự.'};
    openAi(c);
    c.ai.summary = p.verdict === 'reject' ? {verdict: 'rejected'} : {verdict: value === draft ? 'accepted' : 'edited', text: value};
    return {detail: {accepted: 'Chấp nhận nguyên văn', edited: 'Chấp nhận sau khi sửa', rejected: 'Bác bỏ'}[c.ai.summary.verdict]};
  }},
  aiVerdict: {on: 'case', roles: ['coord'], from: AI_FROM, label: 'Rà soát phát hiện của AI', run(c, p) {
    if (!db.config.ai) return {error: 'Trợ lý AI đang tắt.'};
    const f = aiFindings(c).find(x => x.key === p.key);
    if (!f || !['accepted', 'rejected'].includes(p.verdict)) return {error: 'Gợi ý không còn hiệu lực.'};
    openAi(c); c.ai.findings[f.key] = p.verdict;
    return {detail: (p.verdict === 'accepted' ? 'Chấp nhận: ' : 'Bác bỏ: ') + fieldLabel(f.field) + ', ' + f.level.toLowerCase()};
  }},
  enterSupplement: {on: 'case', roles: ['coord'], from: ['supplement'], label: 'Nhập bản bổ sung', run(c, p) {
    if (c.source !== 'direct') return {error: 'Chỉ nhập thay cho hồ sơ nộp trực tiếp.'};
    const v = clone(current(c)); v.n++; v.at = new Date().toISOString();
    for (const k of ['title', 'type', ...Object.keys(CASE_FIELDS)]) if (k in p) v.data[k] = text(p[k]);
    if (!v.data.title) return {error: 'Hồ sơ cần có tên.'};
    if (JSON.stringify(v.data) === JSON.stringify(current(c).data)) return {error: 'Nội dung chưa thay đổi so với phiên bản trước.'};
    c.versions.push(v); c.supplement = null; setStatus(c, 'review');
    return {detail: 'Phiên bản ' + v.n};
  }},
  saveDraft: {on: 'case', roles: ['expert'], from: ['evaluating'], label: 'Lưu nháp phiếu đánh giá', run(c, p, actor) {
    const a = assignmentOf(c, actor);
    const stop = sheetError(c, a, p, 'Chỉ lưu nháp khi đang chấm.'); if (stop) return {error: stop};
    if (p.base !== undefined && p.base !== (a.draftAt || '')) return NEWER;
    a.draft = Object.fromEntries([...CRITERIA.flatMap(k => ['s_' + k.id, 'r_' + k.id]), 'recommend', 'comment'].map(k => [k, text(p[k])]));
    a.draftAt = new Date().toISOString();
    return {at: a.draftAt};
  }},
  createCase: {on: 'new', roles: ['coord'], label: 'Nhập hồ sơ nộp trực tiếp', run(_, p) {
    if (text(p.title).length < 5) return {error: 'Tên sáng kiến cần ít nhất 5 ký tự.'};
    if (!text(p.author)) return {error: 'Nhập tên tác giả hoặc nhóm.'};
    if (p.problemId && !['published', 'testing'].includes(findProblem(p.problemId)?.status)) return {error: 'Bài toán này không nhận phương án.'};
    const at = new Date().toISOString(), c = newCase({id: 'd-' + Date.now().toString(36) + '-' + db.cases.length, source: 'direct', problemId: p.problemId || '', author: {name: text(p.author), org: text(p.org), email: text(p.email)}, at});
    c.versions.push({n: 1, at, data: pickData(p)}); db.cases.unshift(c);
    return {target: c, detail: text(p.title)};
  }},
  createProblem: {on: 'new', roles: ['coord'], label: 'Nhập bài toán mới', run(_, p) {
    if (text(p.title).length < 5) return {error: 'Tên bài toán cần ít nhất 5 ký tự.'};
    if (!text(p.org)) return {error: 'Nhập đơn vị đề xuất.'};
    const b = newProblem({...Object.fromEntries(Object.keys(PROBLEM_FIELDS).map(k => [k, p[k]])), id: 'd-bt-' + Date.now().toString(36) + '-' + db.problems.length, source: 'direct', kind: 'government'});
    db.problems.unshift(b);
    return {target: b, detail: b.data.title};
  }},
  requestSupplement: {on: 'case', roles: ['coord'], from: ['review', 'evaluating'], label: 'Yêu cầu bổ sung', run(c, p) {
    const e = need(p.message, 'Nội dung yêu cầu'); if (e) return {error: e};
    if (c.status === 'evaluating') archiveRound(c, 'Yêu cầu bổ sung trong khi thẩm định');
    c.supplement = {message: text(p.message), at: new Date().toISOString()}; c.supplementCount++;
    setStatus(c, 'supplement');
    return {detail: text(p.message)};
  }},
  simulateSupplement: {on: 'case', roles: ['coord'], from: ['supplement'], label: 'Mô phỏng tác giả gửi bổ sung', run(c) {
    if (c.source !== 'sample') return {error: 'Chỉ mô phỏng được với hồ sơ minh họa.'};
    const v = clone(current(c)), added = OLD_SEED.supplement[1];
    v.n++; v.at = new Date().toISOString();
    for (const k of requiredFor(v.data)) if (!text(v.data[k])) v.data[k] = added;
    v.data.evidence = [v.data.evidence, added].filter(Boolean).join('\n');
    c.versions.push(v); c.supplement = null; setStatus(c, 'review');
    return {detail: 'Phiên bản ' + v.n};
  }},
  markEligible: {on: 'case', roles: ['coord'], from: ['review'], label: 'Xác nhận đủ điều kiện', run(c) {
    if (missingFields(c).length) return {error: 'Hồ sơ còn thiếu thông tin bắt buộc.'};
    if (missingDims(c).length) return {error: 'Cần xác nhận phân loại trước.'};
    setStatus(c, 'eligible');
  }},
  assign: {on: 'case', roles: ['coord'], from: ['eligible', 'evaluating'], label: 'Phân công chuyên gia', run(c, p) {
    if (c.minutes) return {error: 'Đã lập biên bản, không thể phân công thêm.'};
    const ids = [...new Set([].concat(p.experts || []))].filter(id => freeExperts(c).some(a => a.id === id));
    if (!ids.length) return {error: 'Chọn ít nhất một chuyên gia chưa được phân công.'};
    const min = c.evalSetup?.minReviews ?? db.config.minReviews;
    if (activeAssignments(c).length + ids.length < min) return {error: 'Cần tối thiểu ' + min + ' chuyên gia.'};
    if (c.status === 'eligible') {
      c.evalSetup = {weights: clone(db.config.weights), minReviews: db.config.minReviews, version: current(c).n};
      setStatus(c, 'evaluating');
    }
    ids.forEach(id => c.assignments.push({expert: id, state: 'pending', at: new Date().toISOString()}));
    return {detail: ids.map(actorName).join(', ')};
  }},
  withdrawAssign: {on: 'case', roles: ['coord'], from: ['evaluating'], label: 'Thu hồi phân công', run(c, p) {
    const a = activeAssignments(c).find(x => x.expert === p.expert), e = need(p.reason, 'Lý do');
    if (!a || a.state === 'submitted') return {error: 'Chỉ thu hồi được phân công chưa gửi phiếu.'};
    if (e) return {error: e};
    a.state = 'withdrawn'; a.reason = text(p.reason);
    return {detail: actorName(a.expert) + ': ' + a.reason};
  }},
  acceptReview: {on: 'case', roles: ['expert'], from: ['evaluating'], label: 'Xác nhận không xung đột lợi ích', run(c, p, actor) {
    const a = assignmentOf(c, actor);
    if (a?.state !== 'pending') return {error: 'Phân công không còn chờ xác nhận.'};
    if (c.own) return {error: REFUSED.own_case};
    if (p.sheet !== undefined && p.sheet !== sheetKey(c, a)) return {error: REFUSED.sheet_changed};
    a.state = 'accepted';
  }},
  recuse: {on: 'case', roles: ['expert'], from: ['evaluating'], label: 'Khai báo xung đột lợi ích', run(c, p, actor) {
    const a = assignmentOf(c, actor), e = need(p.reason, 'Lý do');
    if (!['pending', 'accepted'].includes(a?.state)) return {error: 'Không thể khai báo ở bước này.'};
    if (e) return {error: e};
    if (p.sheet !== undefined && p.sheet !== sheetKey(c, a)) return {error: REFUSED.sheet_changed};
    a.state = 'recused'; a.reason = text(p.reason);
    return {detail: a.reason};
  }},
  submitReview: {on: 'case', roles: ['expert'], from: ['evaluating'], label: 'Gửi phiếu đánh giá', run(c, p, actor) {
    const a = assignmentOf(c, actor);
    const stop = sheetError(c, a, p, 'Cần xác nhận không xung đột lợi ích trước khi chấm.'); if (stop) return {error: stop};
    if (p.base !== undefined && p.base !== (a.draftAt || '')) return NEWER; // phiếu gửi đi không sửa được nữa
    const sheet = readSheet(p); if (sheet.error) return sheet;
    delete a.draft; delete a.draftAt; a.state = 'submitted'; a.review = {...sheet.review, at: new Date().toISOString()};
  }},
  saveMinutes: {on: 'case', roles: ['coord'], from: ['evaluating'], label: 'Lập biên bản thẩm định', run(c, p) {
    if (c.minutes) return {error: 'Hồ sơ đã có biên bản.'};
    if (!readyForMinutes(c)) return {error: 'Chưa đủ phiếu đánh giá để lập biên bản.'};
    const e = need(p.summary, 'Tổng hợp ý kiến'); if (e) return {error: e};
    if (!OUTCOME[p.recommend]) return {error: 'Chọn đề xuất kết quả.'};
    c.minutes = {summary: text(p.summary), recommend: p.recommend, at: new Date().toISOString()}; c.returned = null;
    return {detail: 'Đề xuất: ' + OUTCOME[p.recommend]};
  }},
  returnMinutes: {on: 'case', roles: ['auth'], from: ['evaluating'], label: 'Trả lại biên bản', run(c, p) {
    const e = need(p.reason, 'Lý do');
    if (!c.minutes) return {error: 'Chưa có biên bản.'};
    if (e) return {error: e};
    c.minutes = null; c.returned = text(p.reason);
    return {detail: c.returned};
  }},
  decide: {on: 'case', roles: ['auth'], from: ['evaluating'], label: 'Ghi nhận kết quả thẩm định', run(c, p) {
    if (!c.minutes) return {error: 'Cần có biên bản trước khi quyết định.'};
    if (!OUTCOME[p.outcome]) return {error: 'Chọn kết quả.'};
    const e = need(p.reason, 'Căn cứ quyết định'); if (e) return {error: e};
    c.decision = {outcome: p.outcome, reason: text(p.reason), ref: text(p.ref), at: new Date().toISOString()};
    setStatus(c, 'decided');
    return {detail: OUTCOME[p.outcome]};
  }},
  addRecord: {on: 'case', roles: ['coord', 'auth'], from: ['decided', 'followup'], label: 'Lưu bản ghi liên quan', run(c, p, actor) {
    if (!RECORDS[p.type]) return {error: 'Chọn loại bản ghi.'};
    if (p.type === 'recognition' && actor.role !== 'auth') return {error: 'Chỉ người có thẩm quyền ghi quyết định công nhận.'};
    if (p.type === 'recognition' && c.decision.outcome !== 'approved') return {error: 'Chỉ công nhận hồ sơ có kết quả chấp thuận.'};
    if (p.type === 'recognition' && c.records.some(r => r.type === 'recognition')) return {error: 'Hồ sơ đã có quyết định công nhận.'};
    if (!text(p.ref)) return {error: 'Nhập số hoặc mã đối chiếu.'};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) return {error: 'Nhập ngày của văn bản.'};
    c.records.push({type: p.type, ref: text(p.ref), date: p.date, note: text(p.note), by: actor.id});
    return {detail: RECORDS[p.type] + ' · ' + text(p.ref)};
  }},
  startFollow: {on: 'case', roles: ['coord'], from: ['decided'], label: 'Chuyển theo dõi sau đánh giá', run(c, p) {
    if (c.decision.outcome === 'rejected') return {error: 'Hồ sơ không được chấp thuận không chuyển sang theo dõi.'};
    const e = need(p.plan, 'Hướng hỗ trợ'); if (e) return {error: e};
    c.follow.push({result: 'note', note: text(p.plan), at: new Date().toISOString()});
    setStatus(c, 'followup');
    return {detail: text(p.plan)};
  }},
  addFollow: {on: 'case', roles: ['coord'], from: ['followup'], label: 'Cập nhật theo dõi', run(c, p) {
    const e = need(p.note, 'Nội dung, minh chứng');
    if (!FOLLOW[p.result]) return {error: 'Chọn loại cập nhật.'};
    if (e) return {error: e};
    c.follow.push({result: p.result, note: text(p.note), at: new Date().toISOString()});
    return {detail: FOLLOW[p.result]};
  }},
  reopen: {on: 'case', roles: ['coord'], from: ['decided', 'closed'], label: 'Mở lại để xem xét', run(c, p) {
    if (c.authorGone) return {error: 'Hồ sơ không còn nội dung nên không mở lại được.'};
    const e = need(p.reason, 'Lý do'); if (e) return {error: e};
    if (c.records.some(r => r.type === 'recognition')) return {error: 'Hồ sơ đã có quyết định công nhận, không thể mở lại.'};
    archiveRound(c, text(p.reason)); c.closing = null; c.firstResponseAt ??= new Date().toISOString(); setStatus(c, 'review');
    return {detail: text(p.reason)};
  }},
  closeCase: {on: 'case', roles: ['coord'], from: ['received', 'review', 'supplement', 'eligible', 'evaluating', 'decided', 'followup'], label: 'Kết thúc hồ sơ', run(c, p) {
    const e = need(p.reason, 'Lý do'); if (e) return {error: e};
    if (!['done', 'withdrawn'].includes(p.kind)) return {error: 'Chọn hình thức kết thúc.'};
    c.closing = {kind: p.kind, reason: text(p.reason), at: new Date().toISOString()}; c.supplement = null; setStatus(c, 'closed');
    return {detail: (p.kind === 'withdrawn' ? 'Tác giả rút hồ sơ: ' : 'Kết thúc: ') + text(p.reason)};
  }},

  saveProblem: {on: 'problem', roles: ['coord'], from: ['proposed', 'needinfo', 'standardizing'], label: 'Lưu đề bài chuẩn hóa', run(b, p) {
    for (const k of Object.keys(PROBLEM_FIELDS)) if (k in p) b.data[k] = text(p[k]);
    if (!b.data.title) return {error: 'Bài toán cần có tên.'};
    if (b.status !== 'standardizing') setStatus(b, 'standardizing');
  }},
  askOwner: {on: 'problem', roles: ['coord'], from: ['proposed', 'standardizing'], label: 'Yêu cầu đơn vị bổ sung', run(b, p) {
    const e = need(p.message, 'Nội dung yêu cầu'); if (e) return {error: e};
    b.note = text(p.message); setStatus(b, 'needinfo');
    return {detail: b.note};
  }},
  submitPublish: {on: 'problem', roles: ['coord'], from: ['standardizing'], label: 'Trình duyệt công bố', run(b) {
    if (missingProblem(b).length) return {error: 'Đề bài còn thiếu thông tin tối thiểu.'};
    b.note = ''; setStatus(b, 'pending');
  }},
  publish: {on: 'problem', roles: ['auth'], from: ['pending'], label: 'Duyệt công bố', run(b) { b.publishedAt = new Date().toISOString(); setStatus(b, 'published'); }},
  rejectPublish: {on: 'problem', roles: ['auth'], from: ['pending'], label: 'Trả lại đề bài', run(b, p) {
    const e = need(p.reason, 'Lý do'); if (e) return {error: e};
    b.note = text(p.reason); setStatus(b, 'standardizing');
    return {detail: b.note};
  }},
  ownerResponse: {on: 'problem', roles: ['coord'], from: ['published', 'testing'], label: 'Ghi phản hồi của chủ bài toán', run(b, p) {
    const e = need(p.note, 'Nội dung phản hồi'); if (e) return {error: e};
    b.responses.push({note: text(p.note), at: new Date().toISOString()});
    return {detail: text(p.note)};
  }},
  startTest: {on: 'problem', roles: ['coord'], from: ['published'], label: 'Chuyển sang thử nghiệm', run(b, p) {
    const c = findCase(p.caseId);
    if (!c || c.problemId !== b.id || !['decided', 'followup'].includes(c.status) || c.decision?.outcome !== 'approved') return {error: 'Chọn một phương án của bài toán đã được chấp thuận.'};
    b.testCase = c.id; setStatus(b, 'testing');
    return {detail: 'Phương án ' + c.code};
  }},
  closeProblem: {on: 'problem', roles: ['coord'], from: ['proposed', 'needinfo', 'standardizing', 'published', 'testing'], label: 'Kết thúc bài toán', run(b, p) {
    const e = need(p.reason, 'Lý do'); if (e) return {error: e};
    b.note = text(p.reason); setStatus(b, 'closed');
    return {detail: b.note};
  }},
  reopenProblem: {on: 'problem', roles: ['coord'], from: ['closed'], label: 'Mở lại bài toán', run(b) { b.note = ''; b.testCase = null; setStatus(b, 'standardizing'); }},

  saveRules: {on: 'config', roles: ['coord'], label: 'Cập nhật tiêu chí và thời hạn', run(_, p) {
    const w = {}, sla = {}, min = Number(p.minReviews), whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    for (const k of CRITERIA) { w[k.id] = Number(p['w_' + k.id]); if (p['w_' + k.id] === '' || !whole(w[k.id], 0, 100)) return {error: 'Trọng số phải là số nguyên từ 0 đến 100.'}; }
    if (Object.values(w).reduce((a, b) => a + b, 0) !== 100) return {error: 'Tổng trọng số phải bằng 100%.'};
    for (const k of Object.keys(db.config.sla)) { sla[k] = Number(p['d_' + k]); if (!whole(sla[k], 1, 90)) return {error: 'Thời hạn phải từ 1 đến 90 ngày.'}; }
    if (!whole(min, 1, 3)) return {error: 'Số chuyên gia tối thiểu từ 1 đến 3.'};
    Object.assign(db.config, {weights: w, sla, minReviews: min});
    return {detail: 'Trọng số ' + Object.values(w).join('/') + ', tối thiểu ' + min + ' chuyên gia'};
  }},
  toggleAI: {on: 'config', roles: ['coord', 'tech'], label: 'Bật/tắt gợi ý', run() { db.config.ai = !db.config.ai; return {detail: db.config.ai ? 'Bật' : 'Tắt'}; }}
};
function allowed(name, target, actor) {
  const k = COMMANDS[name];
  if (!k || !actor || !k.roles.includes(actor.role)) return false;
  if (k.on === 'config' || k.on === 'new') return true;
  if (!target || !k.from.includes(target.status)) return false;
  // Chuyên gia đang tự tạm ngừng: điều phối viên vẫn đặt tạm ngừng của mình đè lên được.
  if (name === 'pauseExpert' && target.status === 'paused') return actor.role === 'coord' && target.pause?.by === target.id;
  if (k.own && actor.role === 'expert') return target.id === actor.id && (name !== 'resumeExpert' || target.pause?.by === actor.id);
  return k.on !== 'case' || canView(target, actor);
}
/* Mọi thay đổi đều đi qua đây: kiểm tra quyền, trạng thái, chạy lệnh, ghi nhật ký, lưu. */
function execute(name, id, payload, actor) {
  const latest = remote ? null : readJSON(ADMIN_KEY);
  if (latest?.v === 2) db = latest; // tab khác có thể vừa ghi
  actor = findActor(actor?.id);
  const k = COMMANDS[name], target = {case: findCase, problem: findProblem, expert: findExpert}[k?.on]?.(id) || null;
  if (!allowed(name, target, actor)) return {error: 'Vai trò hiện tại không thực hiện được thao tác này ở trạng thái của hồ sơ.'};
  if (target?.lost) return {error: LOST + ' của mục này. Tải lại trang rồi thử lại.'};
  const logged = db.log.length, backup = clone(db), result = k.run(target, payload || {}, actor) || {};
  if (result.error) { db = backup; return result; }
  if (remote?.expert) remote.action = {name, id, payload: payload || {}};
  const done = target || result.target;
  addLog(actor.id, done?.id || 'config', done ? done.code || done.name : 'Cấu hình', k.label, result.detail);
  if (remote) for (const l of db.log.slice(logged)) if (l.actor === actor.id) l.account = remote.account;
  persist();
  return {ok: true, label: k.label, id: done?.id, ...(result.at && {at: result.at})};
}

/* Một thao tác cho nhiều hồ sơ: từng hồ sơ được kiểm riêng, hồ sơ vừa đổi so với bản đang nhìn thấy thì bỏ qua. */
function bulk(base, name, ids, payload, actor) {
  const moved = ids.filter(id => outdated(base, name, id)), failed = ids.filter(id => !moved.includes(id) && execute(name, id, payload, actor).error);
  return moved.length + failed.length === ids.length && remote ? {failed, moved, error: moved.length ? 'Các hồ sơ đã chọn vừa có thay đổi. Hãy xem lại rồi chọn lại.' : 'Không hồ sơ nào ở bước phù hợp.'} : {ok: true, failed, moved};
}
/* ---------- Dữ liệu minh họa: mọi tên người, đơn vị đều là hư cấu ---------- */
const SAMPLE_STEPS = {m1: {received: 'cb2', review: 'cb1', evaluating: 'cb3'}, m3: {review: 'cb1'}, m6: {evaluating: 'cb3', decided: 'cb1'}};
const SAMPLE_AUTHORS = {
  m1: ['Nhóm Phố Sáng (Trần Gia Hưng)', 'Câu lạc bộ Sinh viên Công nghệ Sông Cả'], m2: ['Nhóm Lắng Nghe (Lê Thảo Vy)', 'Câu lạc bộ Dữ liệu trẻ Tân Lam'],
  m3: ['Phan Thị Thu Hiên', 'Tổ dân phố Tân Lam 3'], m4: ['Nhóm Bạn Già (Nguyễn Đức Khoa)', 'Câu lạc bộ Tình nguyện An Lam'],
  m5: ['ThS. Hồ Thị Bích Ngân', 'Khoa Hành chính, Trường Quản trị Sông Cả'], m6: ['Nhóm Than Xanh (Vi Văn Thái)', 'Câu lạc bộ Khởi nghiệp Nông nghiệp Đồi Xanh'],
  m7: ['Vương Đình Toại', 'Công ty Du lịch Miền Ví Giặm'], m8: ['Nhóm Phố Sạch (Đinh Nhật Linh)', 'Câu lạc bộ Môi trường trẻ Lam Giang'],
  m9: ['Nguyễn Cảnh Thắng', 'Hợp tác xã Cam Đồi Xanh'], m10: ['Nhóm Một Lần Hẹn (Trần Thị Lệ Thu)', 'Tổ cải tiến thủ tục Tân Lam'], m11: ['Bùi Minh Quân', 'Khoa Công nghệ, Trường Kỹ thuật Lam Thành']
};
const SAMPLE_OWNERS = {'bt-m1': ['Công ty Chiếu sáng Đô thị Tân Lam', 'Đinh Văn Lực'], 'bt-m2': ['Hợp tác xã Nông sản Bến Sông']};
const SAMPLE_CONTACTS = ['Nguyễn Thị Hải Yến', 'Trần Đình Phúc', 'Lê Thị Kim Oanh', 'Phan Văn Lộc', 'Hoàng Thu Trà', 'Hồ Sỹ Tùng', 'Cao Thị Lan Phương', 'Đặng Văn Hiếu', 'Võ Thị Ánh Tuyết', 'Bùi Đức Long', 'Thái Thị Hồng Nhung', 'Lương Văn Sơn'];
/* Tư liệu tham khảo thuộc chương trình có thật nên không gán tên người. */
function sampleContact(id) { const i = baseChallenges.findIndex(c => c.id === id); return i < 0 || baseChallenges[i].source ? 'Ban tổ chức chương trình' : SAMPLE_CONTACTS[i % SAMPLE_CONTACTS.length]; }
const SAMPLE_REASONS = {
  fit: ['Bám sát nhu cầu của bài toán, xác định rõ người sử dụng.', 'Có liên quan đến nhu cầu nhưng chưa nêu rõ người sử dụng chính.'],
  novelty: ['Có điểm cải tiến rõ so với cách làm hiện tại.', 'Điểm khác biệt so với phương án đã có còn ít.'],
  feasible: ['Nguồn lực và kỹ thuật cần dùng phù hợp quy mô thử nghiệm.', 'Cần làm rõ nguồn lực và điều kiện thực hiện.'],
  impact: ['Lợi ích đo được, có cách kiểm chứng.', 'Lợi ích hợp lý nhưng cách đo chưa cụ thể.'],
  scale: ['Có thể áp dụng thêm ở đơn vị tương tự.', 'Chưa rõ đơn vị duy trì sau giai đoạn thử.']
};
const sampleReason = (id, score) => SAMPLE_REASONS[id][score >= 4 ? 0 : 1];
function sampleProblem(c) {
  const at = new Date(Date.now() - 20 * DAY).toISOString(), p = newProblem({...c, source: 'sample', status: c.source ? 'closed' : 'published', at, contact: sampleContact(c.id), criteria: 'Theo 5 tiêu chí thẩm định', visibility: 'Công khai'});
  p.publishedAt = at;
  if (c.source) p.note = 'Tư liệu tham khảo, chương trình gốc đã đóng nhận hồ sơ.';
  return p;
}
/* Kho lưu trước khi có danh sách chuyên gia: thêm đủ mười người mẫu, không đụng người đã có. */
function addSampleExperts() {
  if (!Array.isArray(db.experts)) db.experts = [];
  for (const e of SAMPLE_EXPERTS) if (!findExpert(e.id)) db.experts.push({...clone(e), role: 'expert', email: '', status: 'active', source: 'sample'});
}
/* Kho dùng chung bắt đầu không có hồ sơ và chuyên gia hư cấu; danh mục bài toán được thêm khi tải. */
const emptyStore = () => ({v: 2, seq: {case: 0, problem: 0}, cases: [], problems: [], log: [], experts: [], ops: [], config: clone(DEFAULT_CONFIG)});
function seedStore() {
  const now = Date.now(), ago = d => new Date(now - d * DAY).toISOString();
  db = {v: 2, seq: {case: 0, problem: 0}, cases: [], problems: [], log: [], experts: [], config: clone(DEFAULT_CONFIG)};
  addSampleExperts();
  for (const c of baseChallenges) { const p = sampleProblem(c); db.problems.push(p); addLog('system', p.id, p.code, 'Nạp bài toán minh họa', '', p.createdAt); }
  const drafts = [
    {id: 'bt-m1', status: 'pending', at: ago(3), title: 'Quản lý lịch bảo trì hệ thống chiếu sáng công cộng', org: SAMPLE_OWNERS['bt-m1'][0], contact: SAMPLE_OWNERS['bt-m1'][1], sector: 'Dịch vụ công', area: 'Khu vực đô thị', desc: 'Sự cố đèn được báo qua nhiều kênh, chưa có lịch bảo trì chung.', beneficiary: 'Người dân', kpi: 'Giảm thời gian từ khi báo sự cố đến khi khắc phục', data: 'Mô tả danh mục tuyến đèn và lịch bảo trì', need: 'Quy trình và công cụ theo dõi sự cố', criteria: 'Theo 5 tiêu chí thẩm định', visibility: 'Công khai'},
    {id: 'bt-m2', status: 'proposed', at: ago(1), title: 'Truy xuất nguồn gốc nông sản cho hợp tác xã nhỏ', org: SAMPLE_OWNERS['bt-m2'][0], sector: 'Nông nghiệp', desc: 'Ghi chép sổ tay, khó chứng minh nguồn gốc khi bán vào siêu thị.', need: 'Cách ghi chép đơn giản và mã tra cứu'}
  ];
  for (const d of drafts) { const p = newProblem({...d, kind: 'government', source: 'sample'}); db.problems.unshift(p); addLog('system', p.id, p.code, 'Tiếp nhận đề xuất bài toán', '', d.at); }

  const add = (id, problemId, status, received, since, type, data, extra = {}) => {
    const [name, org] = SAMPLE_AUTHORS[id], c = newCase({id, source: 'sample', problemId, author: {name, org, email: ''}, at: ago(received)});
    c.versions.push({n: 1, at: ago(received), data: pickData({...data, type})});
    Object.assign(c, {status, statusAt: ago(since)}, extra);
    if (status !== 'received') c.firstResponseAt = ago(received - Math.min(1.5, received - since));
    db.cases.push(c);
    addLog('system', c.id, c.code, 'Tiếp nhận hồ sơ', 'Phiên bản 1', ago(received));
    if (status !== 'received') addLog('coord', c.id, c.code, 'Bắt đầu rà soát', '', c.firstResponseAt);
    return c;
  };
  const cls = (sector, area, beneficiary, solution, maturity, purpose) => ({sector, area, beneficiary, solution, maturity, purpose});
  const setup = () => ({weights: clone(DEFAULT_CONFIG.weights), minReviews: 2, version: 1});
  const review = (expert, s, recommend, days) => ({expert, state: 'submitted', at: ago(days + 2), review: {recommend, comment: '', at: ago(days),
    scores: Object.fromEntries(CRITERIA.map((k, i) => [k.id, {score: s[i], reason: sampleReason(k.id, s[i])}]))}});

  add('m1', 'na1', 'received', 1, 1, 'Ứng dụng số', {title: 'Kênh gửi phản ánh đô thị bằng ảnh và vị trí', problem: 'Người dân gửi phản ánh qua nhiều kênh, đơn vị xử lý phải nhập lại và khó phân loại phản ánh.', solution: 'Ứng dụng nhận ảnh, vị trí, tự gợi ý loại phản ánh và chuyển đến đơn vị xử lý ở từng phường.', users: 'Người dân và cán bộ phường', outcome: 'Giảm một nửa thời gian chuyển phản ánh đến đúng đơn vị', deliverables: 'Bản mẫu ứng dụng và quy trình phân loại phản ánh', milestones: 'Tuần 1–4 khảo sát, tuần 5–10 làm mẫu thử'});
  add('m2', 'na1', 'review', 4, 2.5, 'Ứng dụng số', {title: 'Trợ lý phân loại phản ánh của người dân', problem: 'Người dân gửi phản ánh qua nhiều kênh nên việc phân loại phản ánh tốn thời gian của cán bộ.', solution: 'Công cụ đọc nội dung, gợi ý loại phản ánh và chuyển đến đơn vị xử lý, cán bộ xác nhận trước khi gửi.', users: 'Cán bộ tiếp nhận phản ánh', outcome: 'Đạt tỷ lệ gợi ý đúng do cán bộ xác nhận từ 80%', deliverables: 'Mẫu thử công cụ phân loại và bộ dữ liệu giả lập', tests: 'Dùng thử với dữ liệu giả lập, cán bộ chấm kết quả'});
  add('m3', 'na2', 'review', 9, 7.5, 'Quy trình / phương pháp', {title: 'Lịch thu gom rác theo mức phát sinh của khu dân cư', problem: 'Xe thu gom chạy tuyến cố định, có nơi rác đầy trước giờ, có nơi xe chạy gần như trống.', solution: 'Ghi nhận mức đầy theo điểm tập kết và xếp lại lịch thu gom hằng tuần.', users: '', outcome: 'Giảm số chuyến chạy trống', deliverables: 'Quy trình ghi nhận và mẫu lịch thu gom'});
  add('m4', 'in2', 'supplement', 8, 5, 'Ứng dụng số', {title: 'Nhắc lịch khám và đi lại cho người cao tuổi', problem: 'Người cao tuổi quên lịch khám, khó sắp xếp người đưa đi.', solution: 'Cuộc gọi nhắc tự động và kết nối tình nguyện viên gần nhà.', users: 'Người cao tuổi sống một mình', outcome: '', deliverables: 'Kịch bản cuộc gọi và mẫu thử'}, {supplement: {message: 'Bổ sung mục tiêu đo được và cách bảo vệ thông tin sức khỏe của người tham gia.', at: ago(5)}, supplementCount: 1});
  add('m5', 'na3', 'eligible', 7, 1.5, 'Quy trình / phương pháp', {title: 'Bộ kiểm tra hồ sơ hành chính trước khi nộp', problem: 'Hồ sơ hành chính thường thiếu giấy tờ, người dân phải đi lại nhiều lần.', solution: 'Danh sách kiểm tra theo từng thủ tục và bước đối chiếu tại nhà văn hóa.', users: 'Người dân, cán bộ một cửa', outcome: 'Giảm tỷ lệ hồ sơ phải bổ sung', deliverables: 'Bộ biểu mẫu cho 5 thủ tục phổ biến', tests: 'Thử nghiệm tại một phường'}, {cls: cls('Dịch vụ công', 'Khu vực đô thị', 'Người dân', 'Quy trình / phương pháp', 'Phương án', 'Kiểm chứng, thử nghiệm')});
  add('m6', 'in1', 'evaluating', 12, 4, 'Sản phẩm vật lý', {title: 'Than sinh học từ vỏ trấu cho đất trồng cam', problem: 'Phụ phẩm vỏ trấu bị đốt bỏ, đất trồng cam bạc màu.', solution: 'Lò đốt yếm khí quy mô hộ và hướng dẫn trộn than vào đất.', users: 'Hộ trồng cam, hợp tác xã', outcome: 'Đo độ ẩm đất và năng suất trên ô thử', deliverables: 'Lò mẫu và sổ tay hướng dẫn', evidence: 'Cần đo thêm trên ô đối chứng', tests: 'Thử nghiệm trên hai vườn'}, {cls: cls('Nông nghiệp', 'Khu vực miền núi', 'Nông dân, hợp tác xã', 'Sản phẩm vật lý', 'Mẫu thử', 'Kiểm chứng, thử nghiệm'), evalSetup: setup(), assignments: [review('ex2', [4, 3, 3, 4, 4], 'approved', 1), {expert: 'ex1', state: 'pending', at: ago(4)}]});
  add('m7', '', 'evaluating', 14, 6, 'Mô hình kinh doanh', {title: 'Tuyến trải nghiệm dân ca và làng nghề cuối tuần', problem: 'Du lịch lưu trú ngắn, làng nghề ít khách ngoài mùa lễ hội.', solution: 'Gói trải nghiệm cuối tuần do nghệ nhân và hộ gia đình cùng vận hành.', users: 'Hộ làm nghề, khách du lịch', outcome: 'Có 10 chuyến thử trong một mùa', deliverables: 'Bộ kịch bản tuyến và mô hình chia sẻ doanh thu', resources: 'Cần đơn vị lữ hành đồng hành'}, {cls: cls('Du lịch, văn hóa', 'Toàn tỉnh', 'Người dân', 'Mô hình kinh doanh', 'Phương án', 'Kết nối đơn vị ứng dụng'), evalSetup: setup(), assignments: [review('ex3', [4, 3, 4, 3, 3], 'approved', 2), review('ex4', [3, 2, 3, 3, 3], 'improve', 1)]});
  add('m8', 'na2', 'evaluating', 16, 9, 'Ứng dụng số', {title: 'Bản đồ điểm tập kết rác tự phát', problem: 'Điểm rác tự phát thay đổi liên tục, đơn vị thu gom không nắm kịp.', solution: 'Bản đồ do tổ dân phố cập nhật và cảnh báo điểm tái phát.', users: 'Tổ dân phố, đơn vị thu gom', outcome: 'Giảm số điểm tái phát sau 3 tháng', deliverables: 'Bản đồ và quy trình cập nhật'}, {cls: cls('Môi trường', 'Khu vực đô thị', 'Người dân', 'Ứng dụng số', 'Mẫu thử', 'Kiểm chứng, thử nghiệm'), evalSetup: setup(), assignments: [review('ex1', [4, 3, 4, 4, 4], 'approved', 4), review('ex2', [4, 4, 4, 3, 4], 'approved', 3)], minutes: {summary: 'Hai chuyên gia thống nhất giải pháp bám sát nhu cầu. Lưu ý cơ chế duy trì cập nhật sau thử nghiệm.', recommend: 'approved', at: ago(1)}});
  add('m9', 'in1', 'decided', 25, 3, 'Sản phẩm vật lý', {title: 'Tinh dầu và phân bón từ vỏ cam', problem: 'Vỏ cam sau chế biến là phụ phẩm phải trả phí xử lý.', solution: 'Tách tinh dầu rồi ủ phần bã làm phân bón cho hợp tác xã.', users: 'Hợp tác xã, cơ sở chế biến', outcome: 'Xử lý hết lượng vỏ cam của một cơ sở', deliverables: 'Dây chuyền mẫu và bảng tính chi phí', evidence: 'Đã thử nghiệm một mẻ nhỏ'}, {cls: cls('Nông nghiệp', 'Khu vực miền núi', 'Nông dân, hợp tác xã', 'Sản phẩm vật lý', 'Mẫu thử', 'Ghi danh, tư vấn sở hữu trí tuệ'), evalSetup: setup(), assignments: [review('ex2', [5, 4, 4, 4, 4], 'approved', 7), review('ex5', [4, 4, 4, 4, 3], 'approved', 6)], minutes: {summary: 'Đề xuất chấp thuận, cần bổ sung phân tích chi phí khi mở rộng.', recommend: 'approved', at: ago(5)}, decision: {outcome: 'approved', reason: 'Đáp ứng tiêu chí, có kết quả thử nghiệm ban đầu.', ref: 'KQ-MH-01', at: ago(3)}});
  add('m10', 'na3', 'followup', 40, 12, 'Quy trình / phương pháp', {title: 'Phiếu hẹn một lần cho thủ tục liên thông', problem: 'Người dân đi lại nhiều nơi cho các thủ tục liên quan nhau.', solution: 'Gộp lịch hẹn và phiếu theo dõi chung giữa các bộ phận.', users: 'Người dân, cán bộ một cửa', outcome: 'Giảm số lần đi lại', deliverables: 'Mẫu phiếu và hướng dẫn phối hợp', evidence: 'Kết quả thử tại một điểm tiếp nhận'}, {cls: cls('Dịch vụ công', 'Toàn tỉnh', 'Người dân', 'Quy trình / phương pháp', 'Giải pháp đã kiểm chứng', 'Kết nối đơn vị ứng dụng'), evalSetup: setup(), assignments: [review('ex4', [5, 3, 5, 4, 5], 'approved', 22), review('ex6', [4, 4, 4, 4, 4], 'approved', 21)], minutes: {summary: 'Đề xuất chấp thuận và mở rộng thử nghiệm.', recommend: 'approved', at: ago(19)}, decision: {outcome: 'approved', reason: 'Giải pháp đã có kết quả thử và đơn vị sẵn sàng tiếp nhận.', ref: 'KQ-MH-02', at: ago(15)}, records: [{type: 'recognition', ref: 'QD-MH-01', date: ago(13).slice(0, 10), note: 'Dữ liệu minh họa', by: 'auth'}, {type: 'onep', ref: '1P1IP-MH-01', date: ago(11).slice(0, 10), note: 'Dữ liệu minh họa', by: 'coord'}], follow: [{result: 'note', note: 'Kết nối điểm tiếp nhận thứ hai để thử nghiệm.', at: ago(12)}, {result: 'verified', note: 'Hoàn thành đợt thử tại điểm thứ hai.', at: ago(4)}]});
  add('m11', '', 'closed', 30, 24, 'Ứng dụng số', {title: 'Ứng dụng tìm nhóm học tập', problem: 'Sinh viên khó tìm nhóm học cùng môn.', solution: 'Ghép nhóm theo lịch học.', users: 'Sinh viên', outcome: 'Có 5 nhóm dùng thử', deliverables: 'Mẫu thử'}, {closing: {kind: 'withdrawn', reason: 'Tác giả rút hồ sơ để gộp với nhóm khác.', at: ago(24)}});
  ['m2', 'm3', 'm5', 'm7'].forEach((id, i) => { findCase(id).handler = Object.keys(STAFF)[i % 3]; });
  // Phân công theo khâu: m1 chưa có cán bộ phụ trách chung, m3 có cán bộ rà soát khác cán bộ phụ trách chung.
  for (const [id, steps] of Object.entries(SAMPLE_STEPS)) findCase(id).stepHandlers = clone(steps);
  findCase('m3').urgent = true;
  findProblem('na2').responses.push({note: 'Chủ bài toán đã xem hai phương án, đề nghị ưu tiên thử nghiệm tại một phường.', at: ago(2)});
  findProblem('na3').status = 'testing'; findProblem('na3').testCase = 'm10'; findProblem('na3').responses.push({note: 'Đồng ý thử nghiệm phương án phiếu hẹn một lần.', at: ago(14)});
  const trail = [['m4', 'coord', 'Yêu cầu bổ sung', 5], ['m5', 'coord', 'Xác nhận đủ điều kiện', 1.5], ['m6', 'coord', 'Phân công chuyên gia', 4], ['m6', 'ex2', 'Gửi phiếu đánh giá', 1], ['m7', 'coord', 'Phân công chuyên gia', 6], ['m7', 'ex3', 'Gửi phiếu đánh giá', 2], ['m7', 'ex4', 'Gửi phiếu đánh giá', 1], ['m8', 'coord', 'Phân công chuyên gia', 9], ['m8', 'ex1', 'Gửi phiếu đánh giá', 4], ['m8', 'ex2', 'Gửi phiếu đánh giá', 3], ['m8', 'coord', 'Lập biên bản thẩm định', 1], ['m9', 'coord', 'Lập biên bản thẩm định', 5], ['m9', 'auth', 'Ghi nhận kết quả thẩm định', 3], ['m10', 'auth', 'Ghi nhận kết quả thẩm định', 15], ['m10', 'auth', 'Lưu bản ghi liên quan', 13], ['m10', 'coord', 'Chuyển theo dõi sau đánh giá', 12], ['m11', 'coord', 'Kết thúc hồ sơ', 24]];
  for (const [id, who, what, d] of trail) addLog(who, id, findCase(id).code, what, '', ago(d));
  db.log.sort((a, b) => a.at.localeCompare(b.at));
  return db;
}
