# CC1 QLCL — Dashboard Audit QA/QC (Cloud Multi-User)

Ứng dụng web Dashboard Audit QA/QC dành cho nhiều người dùng dùng chung trên Cloud:
- Chọn thư mục OneDrive trực tiếp trên máy khi đồng bộ.
- Đọc/parse file Word (`.docx`) và PowerPoint (`.pptx`) theo đúng bộ quy tắc CC1 QLCL.
- Lưu dữ liệu dùng chung lên **Supabase PostgreSQL** và upload file báo cáo (Word, PowerPoint, NCR Word) lên **Supabase Storage**.
- Người dùng khác vào web có thể **xem trực tiếp nội dung Word / Slide PowerPoint / Hồ sơ NCR ngay trên trình duyệt** hoặc **tải/mở file gốc từ Cloud**.

## Quy tắc đọc dữ liệu đã tích hợp
1. **Thư mục dự án:** Mỗi thư mục con cấp 1 trong thư mục gốc là 1 dự án; tự động bỏ qua file rời nằm ngoài thư mục dự án (có thể bật/tắt trong Cấu hình).
2. **File chính:** Trong mỗi thư mục dự án, lấy file Word đầu tiên theo tên (ngoài thư mục `NCR`) làm *Biên bản kiểm tra*, và file PowerPoint làm *Báo cáo hình ảnh*.
3. **Thư mục con `NCR`:** Nếu có thư mục `NCR`, chỉ đếm và upload các file `.doc` / `.docx` (bỏ qua `.pdf` để tránh đếm trùng); không nhận nhầm file NCR thành biên bản chính.
4. **Ngày audit:** Chỉ quét **trang bìa** của file `.docx` chính, tìm dòng bắt đầu bằng `Thời gian:` hoặc `Ngày:`. Nếu là khoảng thời gian (ví dụ `08/01/2026 đến 12/01/2026`), lấy **ngày kết thúc** (`12/01/2026`). Không fallback sang ngày ở các trang sau; không có thì hiển thị `Chưa xác định`.
5. **Auditor:** Đọc mục `Thành phần kiểm tra` trong biên bản Word chính, ưu tiên 5 nhân sự:
   - Nguyễn Thành Trung
   - Trần Đình Tài
   - Nguyễn Văn Lâm
   - Phan Thành Hưng
   - Nguyễn Đỗ Cao Cường
6. **2 chế độ đồng bộ:**
   - **Bổ sung / Cập nhật:** Giữ dữ liệu các kỳ trước, cập nhật dự án trùng và thêm dự án mới.
   - **Thay thế toàn bộ:** Ghi đè toàn bộ danh sách dự án bằng thư mục vừa quét.

---

## Hướng dẫn đưa lên Cloud (Supabase + Vercel)

### Bước 1: Tạo Database & Storage trên Supabase (Miễn phí)
1. Tạo project mới trên [Supabase](https://supabase.com/).
2. Mở **SQL Editor** -> dán toàn bộ nội dung file `supabase/schema.sql` -> bấm **Run**.
   - Script sẽ tự tạo 3 bảng (`audit_projects`, `sync_logs`, `app_settings`) và Storage bucket công khai `audit-reports`.
3. Lấy 2 thông tin kết nối:
   - **`VITE_SUPABASE_URL`**: Vào **Project Settings -> Data API** (hoặc nút **Connect** trên thanh trên cùng) để copy **Project URL** (`https://xxxxx.supabase.co`).
   - **`VITE_SUPABASE_ANON_KEY`**: Vào **Project Settings -> API Keys** → copy **Publishable key** (`sb_publishable_...`) — *hoặc* chuyển sang tab **Legacy anon, service_role API keys** để lấy **anon public** (`eyJ...`). **Không dùng Secret key** ở frontend.

### Bước 2: Deploy lên Vercel (hoặc nhập trực tiếp trong giao diện web)
- **Cách A (Khuyên dùng cho cả team):** Deploy thư mục dự án lên Vercel, thêm 2 Environment Variables:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
- **Cách B (Thử nhanh):** Chạy web và bấm **Cấu hình nguồn & Cloud** ở góc dưới bên trái -> dán `Supabase URL` & `Anon Key` -> bấm **Kiểm tra kết nối** -> **Lưu cấu hình**.

### Chạy local
```bash
npm install
npm run dev
```
