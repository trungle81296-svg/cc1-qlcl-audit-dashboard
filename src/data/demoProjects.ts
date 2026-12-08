import type { AppSettings, AuditProject } from '../types/audit';

export const DEFAULT_PRIORITY_AUDITORS = [
  'Nguyễn Thành Trung',
  'Trần Đình Tài',
  'Nguyễn Văn Lâm',
  'Phan Thành Hưng',
  'Nguyễn Đỗ Cao Cường',
];

export const DEFAULT_SETTINGS: AppSettings = {
  sourceFolder: '2025.05 Bao cao audit thang',
  skipOutsideFiles: true,
  priorityAuditors: [...DEFAULT_PRIORITY_AUDITORS],
};

const BASE_DEMO: Array<{
  id: number;
  project: string;
  date: string;
  auditor: string;
  ncr: number;
  hasPpt: boolean;
  hasDoc: boolean;
  note: string;
}> = [
  { id: 1, project: 'Sân bay Long Thành GT4.8', date: '2026-11-20', auditor: 'Nguyễn Văn Lâm', ncr: 2, hasPpt: true, hasDoc: true, note: '2 NCR về hồ sơ nghiệm thu cốt thép & bảo dưỡng bê tông.' },
  { id: 2, project: 'ITS01 (Gói thầu phía Nam)', date: '2026-11-14', auditor: 'Nguyễn Văn Lâm', ncr: 2, hasPpt: true, hasDoc: true, note: '2 NCR về lắp đặt tủ điện ngoài trời và tiếp địa.' },
  { id: 3, project: 'ITS01 (Trạm thu phí)', date: '2026-11-14', auditor: 'Nguyễn Văn Lâm', ncr: 2, hasPpt: true, hasDoc: true, note: '2 NCR về cao độ hố ga cáp quang.' },
  { id: 4, project: 'KCN WHA Thanh Hóa', date: '2026-11-06', auditor: 'Nguyễn Văn Lâm', ncr: 1, hasPpt: true, hasDoc: true, note: '1 NCR về kiểm soát vật liệu đầu vào cấp phối đá dăm.' },
  { id: 5, project: 'Hau Giang - Ca Mau', date: '2026-11-06', auditor: 'Nguyễn Thành Trung', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 6, project: 'Ho Guom Xanh', date: '2026-11-06', auditor: 'Nguyễn Thành Trung', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 7, project: 'ITS 01', date: '2026-11-06', auditor: 'Nguyễn Thành Trung', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 8, project: 'Aeon Mall Thanh Hóa', date: '2026-09-15', auditor: 'Nguyễn Văn Lâm', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 9, project: 'Bình Đáng', date: '2026-07-20', auditor: 'Nguyễn Văn Lâm', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 10, project: 'Bờ kè', date: '2026-09-25', auditor: 'Nguyễn Văn Lâm', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 11, project: 'Long Thành 11.5', date: '2026-10-18', auditor: 'Nguyễn Thành Trung', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 12, project: 'Vành đai 3 TP.HCM - XL2', date: '2026-10-22', auditor: 'Trần Đình Tài', ncr: 0, hasPpt: true, hasDoc: true, note: 'Đạt yêu cầu QA/QC định kỳ.' },
  { id: 13, project: 'Cảng Liên Chiểu', date: '2026-10-12', auditor: 'Trần Đình Tài', ncr: 0, hasPpt: false, hasDoc: true, note: 'Đạt yêu cầu QA/QC (chưa có báo cáo ảnh).' },
];

const EXTRA_NAMES = [
  'Cao tốc Biên Hòa - Vũng Tàu', 'Nhà máy Nhiệt điện Quảng Trạch', 'Cầu Rạch Miễu 2',
  'KĐT Thủ Thiêm Eco', 'Bệnh viện Đa khoa Cà Mau', 'KCN VSIP III Bình Dương',
  'Trường ĐH Quốc tế Miền Đông', 'Thủy điện Hòa Bình MR', 'Sân bay Nội Bài T2',
  'Cầu Đại Ngãi', 'Nhà ga T3 Tân Sơn Nhất', 'KCN Amata Long Thành',
  'Cao tốc Khánh Hòa - Buôn Ma Thuột', 'Dự án Thủy lợi Cái Lớn', 'Chung cư Moonlight Centre',
  'KCN Deep C Hải Phòng', 'Cảng Gemalink Giai đoạn 2', 'Đường Vành đai 4 Hà Nội',
  'Nhà máy Nước Nhị Thành', 'Khu phức hợp Lotte Eco', 'Cầu Mỹ Thuận 2 - Gói B',
  'Cao tốc Cần Thơ - Hậu Giang', 'KCN Phú Mỹ 3', 'Nhà máy Lọc hóa dầu Nghi Sơn',
  'Trung tâm Logistics Bắc Ninh', 'Dự án Cải tạo Kênh Tham Lương', 'KĐT Vinhomes Global Gate',
  'Cầu Nhật Lệ 3', 'Trạm biến áp 500kV Long Thành', 'Nhà máy Sữa Vinamilk Hưng Yên',
  'KCN Becamex Bình Phước', 'Tuyến Metro số 1 - Depot', 'Cảng cạn ICD Long Bình',
];

const EXTRA_DATES = ['2026-11-14', '2026-11-06', '2026-10-28', '2026-10-15', '2026-09-20', '2026-09-08', '2026-07-24'];

export function createDemoProjects(): AuditProject[] {
  const combined = [...BASE_DEMO];
  EXTRA_NAMES.forEach((name, idx) => {
    combined.push({
      id: 14 + idx,
      project: name,
      date: EXTRA_DATES[idx % EXTRA_DATES.length],
      auditor: idx < 25 ? 'Nguyễn Thành Trung' : 'Nguyễn Văn Lâm',
      ncr: 0,
      hasPpt: true,
      hasDoc: true,
      note: 'Đạt yêu cầu QA/QC định kỳ.',
    });
  });

  return combined.map((item) => ({
    id: `demo-${item.id}`,
    projectKey: `demo::${item.id}`,
    projectName: item.project,
    folderName: item.project,
    sourceFolder: DEFAULT_SETTINGS.sourceFolder,
    auditDate: item.date,
    auditPeriod: item.date.slice(0, 7),
    auditor: item.auditor,
    ncrCount: item.ncr,
    note: item.note,
    hasPpt: item.hasPpt,
    hasDoc: item.hasDoc,
    pptFileName: item.hasPpt ? `Bao cao hinh anh - ${item.project}.pptx` : null,
    pptStoragePath: null,
    pptPublicUrl: null,
    docFileName: item.hasDoc ? `Bien ban kiem tra - ${item.project}.docx` : null,
    docStoragePath: null,
    docPublicUrl: null,
    docPreviewText: `${item.project}\nNgày audit: ${item.date}\nAuditor: ${item.auditor}\n${item.note}`,
    ncrFiles: Array.from({ length: item.ncr }, (_, idx) => ({
      name: `NCR_${idx + 1}_${item.project}.docx`,
      ext: '.docx',
      storagePath: null,
      publicUrl: null,
      previewText: `Hồ sơ NCR #${idx + 1} của dự án ${item.project}. ${item.note}`,
    })),
    parseWarnings: [],
    syncedAt: '2026-12-07T08:10:00.000Z',
  }));
}
