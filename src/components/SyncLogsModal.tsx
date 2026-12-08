import { History, X } from 'lucide-react';
import { formatDateTimeVN } from '../lib/formatters';
import type { SyncLog } from '../types/audit';

interface SyncLogsModalProps {
  open: boolean;
  onClose: () => void;
  logs: SyncLog[];
}

export function SyncLogsModal({ open, onClose, logs }: SyncLogsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-700" />
            <h3 className="font-bold text-slate-900 text-base">Nhật ký đồng bộ gần nhất</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3">
          {logs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Chưa có lịch sử đồng bộ nào được ghi nhận. Hãy bấm nút <strong>Đồng bộ</strong> để chọn thư mục OneDrive.
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-900">{log.sourceFolder}</div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        log.mode === 'replace'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {log.mode === 'replace' ? 'Thay thế toàn bộ' : 'Bổ sung / Cập nhật'}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatDateTimeVN(log.syncedAt)}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-slate-600">
                  {log.projectsCount} dự án · {log.docCount} biên bản Word · {log.pptCount} báo cáo ảnh ·{' '}
                  {log.ncrCount} NCR{log.uploadedFilesCount > 0 ? ` · ${log.uploadedFilesCount} file đã upload` : ''}
                  {log.skippedOutsideCount > 0 && ` · Bỏ qua ${log.skippedOutsideCount} file ngoài thư mục`}
                  {log.warningsCount > 0 && ` · ${log.warningsCount} lưu ý`}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-sm font-medium"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
