import { useEffect, useState } from 'react';
import { CheckCircle2, Cloud, Database, Loader2, X } from 'lucide-react';
import {
  getStoredCloudConfig,
  hasEnvCloudConfig,
  saveStoredCloudConfig,
  testSupabaseConnection,
} from '../lib/supabaseClient';
import type { AppSettings } from '../types/audit';

interface ConfigModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onCloudConfigSaved: () => Promise<void>;
}

export function ConfigModal({
  open,
  onClose,
  settings,
  onSaveSettings,
  onCloudConfigSaved,
}: ConfigModalProps) {
  const [sourceFolder, setSourceFolder] = useState(settings.sourceFolder);
  const [skipOutside, setSkipOutside] = useState(settings.skipOutsideFiles);
  const [auditorsText, setAuditorsText] = useState(settings.priorityAuditors.join('\n'));
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const envLocked = hasEnvCloudConfig();

  useEffect(() => {
    if (!open) return;
    setSourceFolder(settings.sourceFolder);
    setSkipOutside(settings.skipOutsideFiles);
    setAuditorsText(settings.priorityAuditors.join('\n'));
    const cfg = getStoredCloudConfig();
    setSupabaseUrl(cfg.supabaseUrl);
    setSupabaseAnonKey(cfg.supabaseAnonKey);
    setTestResult(null);
  }, [open, settings]);

  if (!open) return null;

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testSupabaseConnection({
      supabaseUrl,
      supabaseAnonKey,
    });
    setTestResult(res);
    setTesting(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (!envLocked) {
        saveStoredCloudConfig({ supabaseUrl, supabaseAnonKey });
      }
      const priorityAuditors = auditorsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      await onSaveSettings({
        sourceFolder: sourceFolder.trim() || '2025.05 Bao cao audit thang',
        skipOutsideFiles: skipOutside,
        priorityAuditors:
          priorityAuditors.length > 0 ? priorityAuditors : settings.priorityAuditors,
      });
      await onCloudConfigSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-base">Cấu hình nguồn dữ liệu &amp; Cloud</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* Source folder settings */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Quy tắc đọc thư mục &amp; nhân sự
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tên thư mục gốc hiển thị
              </label>
              <input
                type="text"
                value={sourceFolder}
                onChange={(e) => setSourceFolder(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={skipOutside}
                onChange={(e) => setSkipOutside(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>Bỏ qua các file rời nằm ngoài thư mục dự án</span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Danh sách Auditor ưu tiên (mỗi người 1 dòng, đọc trong mục &ldquo;Thành phần kiểm tra&rdquo;)
              </label>
              <textarea
                rows={5}
                value={auditorsText}
                onChange={(e) => setAuditorsText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 font-sans"
              />
            </div>
          </div>

          {/* Supabase Cloud Connection */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-emerald-700" />
                <span>Kết nối Database &amp; Storage dùng chung (Supabase)</span>
              </div>
              {envLocked && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Cấu hình qua biến môi trường
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Supabase Project URL
              </label>
              <input
                type="url"
                disabled={envLocked}
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
                placeholder="https://xxxxx.supabase.co"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Supabase Publishable Key (hoặc Legacy Anon Key)
              </label>
              <input
                type="password"
                disabled={envLocked}
                value={supabaseAnonKey}
                onChange={(e) => setSupabaseAnonKey(e.target.value)}
                placeholder="sb_publishable_... hoặc eyJhbGciOi..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 disabled:bg-slate-100"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={testing || !supabaseUrl || !supabaseAnonKey}
                onClick={handleTestConnection}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 disabled:opacity-40"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Database className="w-3.5 h-3.5" />
                )}
                <span>Kiểm tra kết nối</span>
              </button>
              <span className="text-[11px] text-slate-500">
                Cần chạy file <code className="bg-slate-100 px-1 rounded">supabase/schema.sql</code> trước
              </span>
            </div>

            {testResult && (
              <div
                className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
                  testResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{testResult.message}</span>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
          </button>
        </div>
      </div>
    </div>
  );
}
