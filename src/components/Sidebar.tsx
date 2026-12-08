import { FileText, LayoutGrid, Settings, X } from 'lucide-react';

interface SidebarProps {
  activeNav: 'overview' | 'reports';
  onSelectNav: (nav: 'overview' | 'reports') => void;
  sourceFolder: string;
  projectsCount: number;
  cloudMode: 'cloud' | 'local';
  isDemo: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenConfig: () => void;
}

export function Sidebar({
  activeNav,
  onSelectNav,
  sourceFolder,
  projectsCount,
  cloudMode,
  isDemo,
  mobileOpen,
  onCloseMobile,
  onOpenConfig,
}: SidebarProps) {
  const statusLabel =
    cloudMode === 'cloud'
      ? `${projectsCount} dự án · Cloud dùng chung`
      : isDemo
        ? `${projectsCount} dự án · Dữ liệu mẫu`
        : `${projectsCount} dự án · Lưu cục bộ`;

  return (
    <>
      <aside
        className={`${
          mobileOpen ? 'flex' : 'hidden'
        } lg:flex lg:flex-col lg:w-64 lg:shrink-0 cc1-sidebar text-white justify-between fixed lg:sticky top-0 left-0 h-screen z-40 w-64 shadow-xl lg:shadow-none`}
      >
        <div>
          {/* Brand */}
          <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white text-emerald-800 flex items-center justify-center font-extrabold text-sm tracking-tight shadow-sm">
                CC1
              </div>
              <div>
                <div className="font-bold text-base tracking-tight">QLCL</div>
                <div className="text-xs text-emerald-100/80">Audit QA/QC</div>
              </div>
            </div>
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg hover:bg-white/10"
              aria-label="Đóng menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="p-3 space-y-1">
            <button
              onClick={() => {
                onSelectNav('overview');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                activeNav === 'overview'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Tổng quan</span>
            </button>
            <button
              onClick={() => {
                onSelectNav('reports');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                activeNav === 'reports'
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Báo cáo &amp; NCR</span>
            </button>
          </nav>
        </div>

        {/* Bottom Data Source */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="bg-black/15 rounded-xl p-3">
            <div className="text-[11px] uppercase tracking-wider text-emerald-200/75 font-medium">
              Nguồn dữ liệu
            </div>
            <div className="text-xs font-medium text-white mt-1 truncate" title={sourceFolder}>
              {sourceFolder}
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-emerald-200/80">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  cloudMode === 'cloud' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>{statusLabel}</span>
            </div>
          </div>
          <button
            onClick={onOpenConfig}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-emerald-100 hover:bg-white/10 hover:text-white transition"
          >
            <Settings className="w-4 h-4" />
            <span>Cấu hình nguồn &amp; Cloud</span>
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden"
        />
      )}
    </>
  );
}
