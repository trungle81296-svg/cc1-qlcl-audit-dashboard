import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  Layers,
  RefreshCw,
  Replace,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  collectEntriesFromDirectoryHandle,
  collectEntriesFromFileList,
  scanCollectedEntries,
} from '../lib/folderScanner';
import { formatDateVN } from '../lib/formatters';
import { executeSync } from '../lib/syncService';
import type { AppSettings, FolderScanResult, SyncMode } from '../types/audit';

interface SyncModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  cloudMode: 'cloud' | 'local';
  onSyncComplete: (summary: {
    projectsCount: number;
    pptCount: number;
    docCount: number;
    ncrCount: number;
    skippedOutsideCount: number;
    uploadedFilesCount: number;
    mode: SyncMode;
  }) => Promise<void>;
}

export function SyncModal({
  open,
  onClose,
  settings,
  cloudMode,
  onSyncComplete,
}: SyncModalProps) {
  const [oneDriveFolderUrl, setOneDriveFolderUrl] = useState('');
  const [syncMode, setSyncMode] = useState<SyncMode>('merge');
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [scanResult, setScanResult] = useState<FolderScanResult | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ label: string; done: number; total: number } | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handlePickWithDirectoryPicker = async () => {
    setErrorMsg(null);
    if (typeof window.showDirectoryPicker !== 'function') {
      fileInputRef.current?.click();
      return;
    }

    try {
      const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
      setScanResult(null);
      setScanning(true);
      setScanProgress('Đang quét cấu trúc thư mục OneDrive...');
      const { rootName, entries } = await collectEntriesFromDirectoryHandle(dirHandle);
      const parsed = await scanCollectedEntries(rootName, entries, {
        priorityAuditors: settings.priorityAuditors,
        onProgress: (cur, total, name) => {
          setScanProgress(`Đang đọc (${cur}/${total}): ${name}`);
        },
      });
      if (!parsed.projects.length) {
        setErrorMsg('Không tìm thấy hồ sơ dự án. Hãy chọn thư mục gốc chứa các kỳ MM.YYYY, mỗi kỳ chứa các thư mục dự án.');
      } else {
        setScanResult(parsed);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc thư mục đã chọn.');
    } finally {
      setScanning(false);
      setScanProgress('');
    }
  };

  const handleFallbackInput = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setScanResult(null);
    setScanning(true);
    setScanProgress('Đang quét danh sách file...');
    try {
      const { rootName, entries } = collectEntriesFromFileList(files);
      const parsed = await scanCollectedEntries(rootName, entries, {
        priorityAuditors: settings.priorityAuditors,
        onProgress: (cur, total, name) => {
          setScanProgress(`Đang đọc (${cur}/${total}): ${name}`);
        },
      });
      if (!parsed.projects.length) {
        setErrorMsg('Không tìm thấy hồ sơ dự án. Hãy chọn thư mục gốc chứa các kỳ MM.YYYY, mỗi kỳ chứa các thư mục dự án.');
      } else {
        setScanResult(parsed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đọc thư mục.');
    } finally {
      setScanning(false);
      setScanProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmSync = async () => {
    if (!scanResult) return;
    setErrorMsg(null);
    setSyncing(true);
    try {
      const result = await executeSync(scanResult, syncMode, (label, done, total) => {
        setUploadProgress({ label, done, total });
      }, oneDriveFolderUrl);
      await onSyncComplete({
        ...result,
        skippedOutsideCount: scanResult.skippedOutsideCount,
        mode: syncMode,
      });
      setScanResult(null);
      setUploadProgress(null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đồng bộ thất bại.');
    } finally {
      setSyncing(false);
    }
  };

  const totalNcr = scanResult?.projects.reduce((s, p) => s + p.ncrCount, 0) ?? 0;
  const totalPpt = scanResult?.projects.filter((p) => p.hasPpt).length ?? 0;
  const totalDoc = scanResult?.projects.filter((p) => p.hasDoc).length ?? 0;
  const warningsCount = scanResult?.projects.reduce((s, p) => s + p.parseWarnings.length, 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-lg">Đồng bộ dữ liệu từ OneDrive</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Đọc trực tiếp biên bản Word (trang bìa + Thành phần kiểm tra), PowerPoint &amp; thư mục NCR
            </p>
          </div>
          <button
            disabled={syncing}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Step 1: Sync Mode */}
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              1. Chọn chế độ đồng bộ
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={syncing}
                onClick={() => setSyncMode('merge')}
                className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 ${
                  syncMode === 'merge'
                    ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-500/30'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Bổ sung / Cập nhật (Khuyên dùng)
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Giữ lại dữ liệu các tháng/kỳ cũ trên Cloud; cập nhật dự án trùng và thêm dự án mới.
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={syncing}
                onClick={() => setSyncMode('replace')}
                className={`p-3.5 rounded-xl border text-left transition flex items-start gap-3 ${
                  syncMode === 'replace'
                    ? 'border-rose-600 bg-rose-50/50 ring-1 ring-rose-500/30'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Replace className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Thay thế toàn bộ</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Xóa toàn bộ danh sách dự án hiện tại và thay bằng đúng thư mục vừa chọn.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Step 2: Folder Picker */}
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              2. Chọn thư mục gốc trên máy (OneDrive đã sync)
            </div>
            <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-sm text-slate-700">
                <div className="font-semibold text-slate-900">
                  {scanResult ? `Đã chọn: ${scanResult.sourceFolder}` : 'Chưa chọn thư mục nào'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Chọn thư mục chứa các kỳ MM.YYYY. Mỗi kỳ chứa thư mục dự án.
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={scanning || syncing}
                  onClick={handlePickWithDirectoryPicker}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium shadow-xs transition disabled:opacity-50"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span>{scanResult ? 'Chọn thư mục khác' : 'Chọn thư mục OneDrive'}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  webkitdirectory=""
                  multiple
                  onChange={(e) => handleFallbackInput(e.target.files)}
                />
              </div>
            </div>

            {scanning && (
              <div className="mt-3 flex items-center gap-2 text-xs text-emerald-700 font-medium">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{scanProgress || 'Đang xử lý...'}</span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {cloudMode === 'cloud' && scanResult && (
            <div>
              <label htmlFor="onedrive-folder-url" className="block text-sm font-semibold text-slate-800 mb-1">
                URL OneDrive của thư mục đã chọn
              </label>
              <input
                id="onedrive-folder-url"
                type="url"
                value={oneDriveFolderUrl}
                onChange={(event) => setOneDriveFolderUrl(event.target.value)}
                placeholder="https://…sharepoint.com/…"
                disabled={syncing}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <p className="mt-1 text-xs text-slate-600">
                Mở cùng thư mục trên OneDrive doanh nghiệp và sao chép URL trên thanh địa chỉ.
                Đồng nghiệp cần quyền xem hồ sơ trong Microsoft 365.
              </p>
            </div>
          )}

          {/* Step 3: Preview parsed projects */}
          {scanResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  3. Kết quả đọc dữ liệu ({scanResult.projects.length} dự án)
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium border border-emerald-200">
                    {totalDoc} Word chính
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 font-medium border border-amber-200">
                    {totalPpt} PowerPoint
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-medium border border-rose-200">
                    {totalNcr} NCR
                  </span>
                  {scanResult.skippedOutsideCount > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-medium">
                      Bỏ qua {scanResult.skippedOutsideCount} file ngoài thư mục
                    </span>
                  )}

                </div>
              </div>

              {warningsCount > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                  Có {warningsCount} lưu ý đọc dữ liệu (ví dụ: file .doc cũ hoặc trang bìa chưa có nhãn Ngày:/Thời gian:). Bạn có thể xem chi tiết ở bảng dưới trước khi đồng bộ.
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Dự án</th>
                      <th className="py-2 px-3 font-semibold">Ngày audit</th>
                      <th className="py-2 px-3 font-semibold">Auditor</th>
                      <th className="py-2 px-3 font-semibold text-center">NCR</th>
                      <th className="py-2 px-3 font-semibold">File phát hiện</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scanResult.projects.map((p) => (
                      <tr key={p.projectKey} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          <div>{p.projectName}</div>
                          {p.parseWarnings.length > 0 && (
                            <div className="text-[11px] font-normal text-amber-700 mt-0.5">
                              {p.parseWarnings[0]}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 tabular-nums">
                          {p.auditDate ? (
                            formatDateVN(p.auditDate)
                          ) : (
                            <span className="text-amber-700 font-medium">Chưa xác định</span>
                          )}
                        </td>
                        <td className="py-2 px-3">{p.auditor}</td>
                        <td className="py-2 px-3 text-center">
                          {p.ncrCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold">
                              {p.ncrCount}
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          <div className="flex flex-wrap gap-1">
                            {p.hasDoc && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                DOC
                              </span>
                            )}
                            {p.hasPpt && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                PPT
                              </span>
                            )}
                            {p.ncrFiles.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                {p.ncrFiles.length} NCR
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {uploadProgress && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                <span className="flex items-center gap-2">
                  <UploadCloud className="w-4 h-4 animate-pulse" />
                  {uploadProgress.label}
                </span>
                <span className="tabular-nums">
                  {uploadProgress.done}/{uploadProgress.total} file
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-emerald-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${
                      uploadProgress.total > 0
                        ? Math.round((uploadProgress.done / uploadProgress.total) * 100)
                        : 100
                    }%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-slate-500">
            {cloudMode === 'cloud'
              ? 'Dữ liệu audit và link hồ sơ được lưu trên Supabase. File gốc mở từ OneDrive.'
              : 'Chưa cấu hình Supabase Cloud: dữ liệu sẽ lưu tạm trong trình duyệt máy này.'}
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              disabled={syncing}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-100 disabled:opacity-40"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={!scanResult || scanResult.projects.length === 0 || syncing || (cloudMode === 'cloud' && !oneDriveFolderUrl.trim())}
              onClick={handleConfirmSync}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium shadow-xs disabled:opacity-40 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {syncing
                  ? 'Đang đồng bộ...'
                  : syncMode === 'replace'
                    ? 'Xác nhận thay thế'
                    : 'Xác nhận cập nhật'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
