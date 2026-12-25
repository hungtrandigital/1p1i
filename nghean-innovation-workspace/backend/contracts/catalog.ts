/* Danh mục dùng chung. Mã lưu trong cơ sở dữ liệu là chữ, nên sau này chuyển sang bảng cấu hình không phải đổi dữ liệu. */
export const OUTCOMES = {approved: 'Chấp thuận', improve: 'Khuyến nghị hoàn thiện', rejected: 'Không chấp thuận'} as const;
export const RECORD_TYPES = {onep: 'Ghi danh 1PERSON1IP', ip: 'Văn bằng bảo hộ', support: 'Hỗ trợ, giải thưởng'} as const;
export const FOLLOW_TYPES = {note: 'Cập nhật tiến độ', prototype: 'Có mẫu thử', verified: 'Đã kiểm chứng', adopted: 'Được tiếp nhận sử dụng', transferred: 'Đã chuyển giao'} as const;
export const PROBLEM_KINDS = {government: 'Địa phương', enterprise: 'Doanh nghiệp', inspiration: 'Tư liệu tham khảo'} as const;
export const AUDIENCES = {public: 'Công khai', signed_in: 'Chỉ người đã đăng nhập'} as const;
export const DIMENSIONS = {
  sector: {label: 'Lĩnh vực', items: {public_service: 'Dịch vụ công', environment: 'Môi trường', agriculture: 'Nông nghiệp', health: 'Y tế, cộng đồng', education: 'Giáo dục', tourism: 'Du lịch, văn hóa', production: 'Sản xuất, chuỗi cung ứng', urban: 'Đô thị', other: 'Khác'}},
  area: {label: 'Địa bàn', items: {province: 'Toàn tỉnh', urban: 'Khu vực đô thị', coastal: 'Khu vực ven biển', highland: 'Khu vực miền núi', unknown: 'Chưa xác định'}},
  beneficiary: {label: 'Đối tượng hưởng lợi', items: {citizens: 'Người dân', officials: 'Cán bộ, cơ quan nhà nước', farmers: 'Nông dân, hợp tác xã', business: 'Doanh nghiệp', students: 'Học sinh, sinh viên'}},
  solution: {label: 'Loại giải pháp', items: {digital: 'Ứng dụng số', process: 'Quy trình, phương pháp', physical: 'Sản phẩm vật lý', business_model: 'Mô hình kinh doanh', other: 'Khác'}},
  maturity: {label: 'Mức độ hoàn thiện', items: {idea: 'Ý tưởng', plan: 'Phương án', prototype: 'Mẫu thử', verified: 'Giải pháp đã kiểm chứng', applied: 'Giải pháp đã ứng dụng'}},
  purpose: {label: 'Mục đích hỗ trợ', items: {refine: 'Hoàn thiện ý tưởng', verify: 'Kiểm chứng, thử nghiệm', connect: 'Kết nối đơn vị ứng dụng', ip: 'Ghi danh, tư vấn sở hữu trí tuệ'}},
} as const;
/* Các ô nội dung của hồ sơ và bài toán. required: phải có khi gửi hoặc trình duyệt; bản nháp được để trống. */
export const CASE_FIELDS = {
  title: {label: 'Tên sáng kiến', required: true}, problem: {label: 'Vấn đề cần giải quyết', required: true}, solution: {label: 'Hướng giải quyết', required: true}, users: {label: 'Đối tượng hưởng lợi', required: true},
  assumptions: {label: 'Giả định cần kiểm chứng', required: false}, evidence: {label: 'Bằng chứng, nguồn tham khảo', required: false}, risks: {label: 'Phản biện, rủi ro', required: false},
  outcome: {label: 'Mục tiêu, tiêu chí nghiệm thu', required: true}, milestones: {label: 'Mốc thực hiện', required: false}, resources: {label: 'Nguồn lực, chi phí dự kiến', required: false},
  deliverables: {label: 'Sản phẩm bàn giao', required: true}, tests: {label: 'Kế hoạch kiểm thử, bằng chứng', required: false}, links: {label: 'Tài liệu, liên kết', required: false},
} as const;
export const PROBLEM_FIELDS = {
  title: {label: 'Tên bài toán', required: true}, summary: {label: 'Vấn đề và hiện trạng', required: true}, beneficiary: {label: 'Đối tượng hưởng lợi', required: true}, kpi: {label: 'Mục tiêu, chỉ tiêu đo lường', required: true},
  data: {label: 'Mô tả dữ liệu được phép công bố', required: true}, need: {label: 'Đầu ra kỳ vọng', required: true}, criteria: {label: 'Tiêu chí tuyển chọn', required: true},
} as const;
