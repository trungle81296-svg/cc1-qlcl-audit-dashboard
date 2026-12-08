import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Menu, X } from 'lucide-react';
import { ConfigModal } from './components/ConfigModal';
import { FileViewerModal } from './components/FileViewerModal';
import { Header } from './components/Header';
import { OverviewView } from './components/OverviewView';
import { ReportsView } from './components/ReportsView';
import { Sidebar } from './components/Sidebar';
import { SyncLogsModal } from './components/SyncLogsModal';
import { SyncModal } from './components/SyncModal';
import { DEFAULT_SETTINGS } from './data/demoProjects';
import { formatDateVN } from './lib/formatters';
import { loadDashboardData, saveAppSettings } from './lib/syncService';
import type { AppSettings, AuditProject, SyncLog, SyncMode } from './types/audit';

export default function App() {
  const [activeNav, setActiveNav] = useState<'overview' | 'reports'>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [projects, setProjects] = useState<AuditProject[]>([]);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [cloudMode, setCloudMode] = useState<'cloud' | 'local'>('local');
  const [isDemo, setIsDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState('all');

  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [logsModalOpen, setLogsModalOpen] = useState(false);

  const [viewerProject, setViewerProject] = useState<AuditProject | null>(null);
  const [viewerType, setViewerType] = useState<'PPT' | 'DOC' | 'NCR' | null>(null);

  const [toast, setToast] = useState<{ title: string; msg: string } | null>(null);

  const showToast = useCallback((title: string, msg: string) => {
    setToast({ title, msg });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadDashboardData();
      setProjects(data.projects);
      setLogs(data.logs);
      setSettings(data.settings);
      setCloudMode(data.mode);
      setIsDemo(data.isDemo);
    } catch (err) {
      showToast(
        'Lỗi tải dữ liệu',
        err instanceof Error ? err.message : 'Không thể tải dữ liệu từ Cloud.',
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleSyncComplete = async (summary: {
    projectsCount: number;
    pptCount: number;
    docCount: number;
    ncrCount: number;
    skippedOutsideCount: number;
    mode: SyncMode;
  }) => {
    await refreshData();
    const modeText = summary.mode === 'replace' ? 'Thay thế toàn bộ' : 'Bổ sung / Cập nhật';
    showToast(
      `Đồng bộ thành công (${modeText})`,
      `Đã cập nhật ${summary.projectsCount} dự án, ${summary.pptCount} báo cáo hình ảnh, ${summary.docCount} biên bản Word, ${summary.ncrCount} NCR.` +
        (summary.skippedOutsideCount > 0
          ? ` Đã bỏ qua ${summary.skippedOutsideCount} file ngoài thư mục dự án.`
          : ''),
    );
  };

  const handleSaveSettings = async (next: AppSettings) => {
    await saveAppSettings(next);
    setSettings(next);
    showToast('Đã lưu cấu hình', `Thư mục nguồn: ${next.sourceFolder}`);
  };

  const handleExportCsv = () => {
    const header = ['Du an', 'Ngay audit', 'Auditor', 'NCR', 'Ghi chu'];
    const rows = projects.map((p) =>
      [
        `"${p.projectName.replace(/"/g, '""')}"`,
        formatDateVN(p.auditDate),
        `"${p.auditor.replace(/"/g, '""')}"`,
        p.ncrCount,
        `"${p.note.replace(/"/g, '""')}"`,
      ].join(','),
    );
    const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cc1-audit-qaqc.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file CSV', `Danh sách ${projects.length} dự án đã được tải xuống.`);
  };

  const lastSyncedAt = logs[0]?.syncedAt || projects[0]?.syncedAt || null;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Mobile Top Bar */}
      <div className="lg:hidden cc1-sidebar text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center font-bold text-sm tracking-tight">
            CC1
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">QLCL</div>
            <div className="text-[11px] text-emerald-100/80">Audit QA/QC</div>
          </div>
        </div>
        <button
          onClick={() => setMobileSidebarOpen(true)}
          className="p-2 rounded-lg hover:bg-white/10 transition"
          aria-label="Mở menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* Sidebar */}
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        sourceFolder={settings.sourceFolder}
        projectsCount={projects.length}
        cloudMode={cloudMode}
        isDemo={isDemo}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onOpenConfig={() => setConfigModalOpen(true)}
      />

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <Header
          pageTitle={
            activeNav === 'overview' ? 'Tổng quan Audit QA/QC' : 'Báo cáo & Tổng hợp NCR'
          }
          search={search}
          onSearchChange={setSearch}
          cloudMode={cloudMode}
          isDemo={isDemo}
          lastSyncedAt={lastSyncedAt}
          onOpenSyncLogs={() => setLogsModalOpen(true)}
          onOpenSyncModal={() => setSyncModalOpen(true)}
          onRefreshFromCloud={refreshData}
          refreshing={loading}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {cloudMode === 'local' && isDemo && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <strong>Đang hiển thị dữ liệu mẫu:</strong> Bấm <strong>Đồng bộ</strong> để đọc thư mục OneDrive thật từ máy bạn, hoặc bấm{' '}
                <strong>Cấu hình nguồn &amp; Cloud</strong> ở góc dưới trái để kết nối Supabase Cloud cho nhiều người cùng xem.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setConfigModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 font-semibold text-amber-900"
                >
                  Kết nối Cloud
                </button>
              </div>
            </div>
          )}

          {activeNav === 'overview' ? (
            <OverviewView
              projects={projects}
              search={search}
              period={period}
              setPeriod={setPeriod}
              onOpenFile={(proj, type) => {
                setViewerProject(proj);
                setViewerType(type);
              }}
            />
          ) : (
            <ReportsView
              projects={projects}
              search={search}
              period={period}
              setPeriod={setPeriod}
              onOpenFile={(proj, type) => {
                setViewerProject(proj);
                setViewerType(type);
              }}
              onExportCsv={handleExportCsv}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <SyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        settings={settings}
        cloudMode={cloudMode}
        onSyncComplete={handleSyncComplete}
      />

      <FileViewerModal
        project={viewerProject}
        viewType={viewerType}
        onClose={() => {
          setViewerProject(null);
          setViewerType(null);
        }}
      />

      <ConfigModal
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        onCloudConfigSaved={refreshData}
      />

      <SyncLogsModal
        open={logsModalOpen}
        onClose={() => setLogsModalOpen(false)}
        logs={logs}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-start gap-3 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold">{toast.title}</div>
            <div className="text-xs text-slate-300 mt-0.5">{toast.msg}</div>
          </div>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
