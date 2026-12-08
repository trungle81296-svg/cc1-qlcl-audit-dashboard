import { Cloud, Info, RefreshCw, Search, X } from 'lucide-react';
import { formatDateTimeVN } from '../lib/formatters';

interface HeaderProps {
  pageTitle: string;
  search: string;
  onSearchChange: (val: string) => void;
  cloudMode: 'cloud' | 'local';
  isDemo: boolean;
  lastSyncedAt: string | null;
  onOpenSyncLogs: () => void;
  onOpenSyncModal: () => void;
  onRefreshFromCloud: () => void;
  refreshing: boolean;
}

export function Header({
  pageTitle,
  search,
  onSearchChange,
  cloudMode,
  isDemo,
  lastSyncedAt,
  onOpenSyncLogs,
  onOpenSyncModal,
  onRefreshFromCloud,
  refreshing,
}: HeaderProps) {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500">Phòng Quản lý Chất lượng</div>
          <h1 className="text-xl sm:text-2xl font-bold text-emerald-800 tracking-tight">
            {pageTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search */}
          <div className="relative flex-1 sm:flex-initial sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm dự án, ngày, auditor..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition"
            />
            {search && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Cloud Status Pill */}
          <button
            onClick={onRefreshFromCloud}
            title="Tải lại dữ liệu mới nhất từ hệ thống"
            className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs text-left transition"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                cloudMode === 'cloud' ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <div>
              <div className="font-medium text-slate-700 leading-none flex items-center gap-1">
                <Cloud className="w-3 h-3 text-slate-500" />
                <span>
                  {cloudMode === 'cloud'
                    ? 'Dữ liệu dùng chung'
                    : isDemo
                      ? 'Chế độ dữ liệu mẫu'
                      : 'Lưu cục bộ (chưa gắn Cloud)'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {refreshing ? 'Đang tải...' : `Cập nhật ${formatDateTimeVN(lastSyncedAt)}`}
              </div>
            </div>
          </button>

          {/* Sync Log Info Button */}
          <button
            onClick={onOpenSyncLogs}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-emerald-700 transition"
            title="Xem nhật ký đồng bộ"
          >
            <Info className="w-4 h-4" />
          </button>

          {/* Sync Button */}
          <button
            onClick={onOpenSyncModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium shadow-sm transition active:scale-[0.98]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Đồng bộ</span>
          </button>
        </div>
      </div>
    </header>
  );
}
