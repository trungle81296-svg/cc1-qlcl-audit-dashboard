# CC1 QLCL — Dashboard Audit QA/QC (Cloud Multi-User)

Ứng dụng web Dashboard Audit QA/QC dành cho nhiều người dùng dùng chung trên Cloud:
- Chọn thư mục OneDrive trực tiếp trên máy khi đồng bộ.
- Đọc/parse file Word (`.docx`) và PowerPoint (`.pptx`) theo đúng bộ quy tắc CC1 QLCL.
- Lưu dữ liệu audit và URL hồ sơ OneDrive/SharePoint vào **Supabase PostgreSQL**.
- Đồng nghiệp mở file gốc qua **Mở trên OneDrive** với tài khoản Microsoft 365 có quyền xem. Hồ sơ đã lưu từ trước vẫn dùng link hiện có.

## Quy tắc đọc dữ liệu đã tích hợp
1. **Thư mục dự án:** Chọn thư mục gốc chứa các kỳ, theo cấu trúc `Gốc / MM.YYYY / Dự án / Hồ sơ`. Mỗi thư mục dự án trong một kỳ là một dòng. File tổng hợp đặt ở gốc hoặc trực tiếp trong thư mục tháng được bỏ qua.
2. **File chính:** Trong dự án, lấy file Word đầu tiên theo tên (ngoài thư mục NCR) làm biên bản kiểm tra, và file PowerPoint `.pptx` đầu tiên làm báo cáo hình ảnh.
3. **NCR:** Đếm các file `.doc`, `.docx` và `.pdf` trong thư mục NCR. Các bản cùng tên trong cùng dự án và kỳ được tính một lần, ưu tiên mở bản Word nếu có.
4. **Ngày audit:** Lấy ngày hoặc ngày kết thúc khoảng thời gian ở bìa Word. Kỳ báo cáo lấy từ tên thư mục, kể cả khi chưa xác định ngày audit.
5. **Auditor:** Dò các tên trong danh sách đã cấu hình ở mục Thành phần kiểm tra. Mặc định gồm Nguyễn Thành Trung, Trần Đình Tài và Nguyễn Văn Lâm.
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

### Đồng bộ hồ sơ OneDrive
1. Bấm **Đồng bộ**, chọn **Bổ sung / Cập nhật** và chọn thư mục từ OneDrive đã đồng bộ trên máy.
2. Mở đúng thư mục đó trên OneDrive doanh nghiệp, sao chép URL SharePoint từ thanh địa chỉ và dán vào ô **URL OneDrive của thư mục đã chọn**.
3. Bấm **Xác nhận cập nhật**. Supabase lưu thông tin và link hồ sơ. Bản cập nhật dùng các cột hiện có nên cơ sở dữ liệu đang chạy dùng được ngay.

**Dữ liệu từng đồng bộ bằng logic cũ:** Bản ghi cũ có thể chứa cả tháng dưới dạng một dự án. Đồng bộ bổ sung sẽ giữ các bản ghi đó. Để dựng lại toàn bộ dữ liệu, xuất CSV để đối chiếu trước, kiểm tra thư mục gốc có đủ các kỳ cần giữ rồi mới dùng **Thay thế toàn bộ**.

### Chạy local
```bash
npm install
npm run dev
```
