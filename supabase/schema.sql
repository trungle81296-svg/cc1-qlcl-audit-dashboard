-- ============================================================================
-- CC1 QLCL — Dashboard Audit QA/QC (Supabase Cloud Schema)
-- Chạy toàn bộ script này trong Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Bảng dự án đã audit
create table if not exists public.audit_projects (
  id uuid primary key default gen_random_uuid(),
  project_key text unique not null,
  project_name text not null,
  folder_name text not null,
  source_folder text not null,
  audit_date date,
  audit_period text,
  auditor text not null default 'Chưa xác định',
  ncr_count integer not null default 0,
  note text not null default '',
  has_ppt boolean not null default false,
  has_doc boolean not null default false,
  ppt_file_name text,
  ppt_storage_path text,
  ppt_public_url text,
  doc_file_name text,
  doc_storage_path text,
  doc_public_url text,
  doc_preview_text text,
  ncr_files jsonb not null default '[]'::jsonb,
  parse_warnings jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_audit_projects_date on public.audit_projects (audit_date desc nulls last);
create index if not exists idx_audit_projects_period on public.audit_projects (audit_period);
create index if not exists idx_audit_projects_auditor on public.audit_projects (auditor);

-- 2. Bảng nhật ký đồng bộ
create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('merge', 'replace')),
  source_folder text not null,
  projects_count integer not null default 0,
  ppt_count integer not null default 0,
  doc_count integer not null default 0,
  ncr_count integer not null default 0,
  skipped_outside_count integer not null default 0,
  uploaded_files_count integer not null default 0,
  warnings_count integer not null default 0,
  details jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now()
);

create index if not exists idx_sync_logs_synced_at on public.sync_logs (synced_at desc);

-- 3. Bảng cấu hình dùng chung
create table if not exists public.app_settings (
  id text primary key default 'default',
  source_folder text not null default '2025.05 Bao cao audit thang',
  skip_outside_files boolean not null default true,
  priority_auditors jsonb not null default '["Nguyễn Thành Trung","Trần Đình Tài","Nguyễn Văn Lâm","Phan Thành Hưng","Nguyễn Đỗ Cao Cường"]'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, source_folder, skip_outside_files, priority_auditors)
values (
  'default',
  '2025.05 Bao cao audit thang',
  true,
  '["Nguyễn Thành Trung","Trần Đình Tài","Nguyễn Văn Lâm","Phan Thành Hưng","Nguyễn Đỗ Cao Cường"]'::jsonb
)
on conflict (id) do nothing;

-- 4. RLS Public Policies (không yêu cầu đăng nhập theo cấu hình dự án)
alter table public.audit_projects enable row level security;
alter table public.sync_logs enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Public full access audit_projects" on public.audit_projects;
create policy "Public full access audit_projects"
  on public.audit_projects for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Public full access sync_logs" on public.sync_logs;
create policy "Public full access sync_logs"
  on public.sync_logs for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Public full access app_settings" on public.app_settings;
create policy "Public full access app_settings"
  on public.app_settings for all
  to anon, authenticated
  using (true)
  with check (true);

-- 5. Storage Bucket chứa file Word (.doc/.docx) & PowerPoint (.ppt/.pptx)
insert into storage.buckets (id, name, public)
values ('audit-reports', 'audit-reports', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read audit-reports" on storage.objects;
create policy "Public read audit-reports"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'audit-reports');

drop policy if exists "Public insert audit-reports" on storage.objects;
create policy "Public insert audit-reports"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'audit-reports');

drop policy if exists "Public update audit-reports" on storage.objects;
create policy "Public update audit-reports"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'audit-reports')
  with check (bucket_id = 'audit-reports');

drop policy if exists "Public delete audit-reports" on storage.objects;
create policy "Public delete audit-reports"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'audit-reports');
