import { stripVietnameseAccents } from '../lib/docxParser';
import { Download, FileWarning } from 'lucide-react';
import { formatDateVN, formatPeriodLabel } from '../lib/formatters';
import type { AuditProject } from '../types/audit';

interface ReportsViewProps {
  projects: AuditProject[];
  search: string;
  period: string;
  setPeriod: (period: string) => void;
  onOpenFile: (project: AuditProject, type: 'PPT' | 'DOC' | 'NCR') => void;
  onExportCsv: () => void;
}

export function ReportsView({ projects, search, period, setPeriod, onOpenFile, onExportCsv }: ReportsViewProps) {
  const periods = [...new Set(projects.flatMap(p => p.auditPeriod ? [p.auditPeriod] : []))].sort().reverse();
  if (projects.some(project => !project.auditPeriod)) periods.push('unknown');
  const activePeriod = periods.includes(period) ? period : 'all';
  const query = stripVietnameseAccents(search.trim());
  const visibleProjects = projects.filter(project => {
    const matchesPeriod = activePeriod === 'all' || (project.auditPeriod ?? 'unknown') === activePeriod;
    const searchText = [project.projectName, project.auditor, formatDateVN(project.auditDate),
      project.docFileName, project.pptFileName].join(' ');
    return matchesPeriod && stripVietnameseAccents(searchText).includes(query);
  });

  return (
    <section className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Tổng hợp NCR &amp; Hồ sơ báo cáo</h2>
            <p className="text-sm text-slate-500 mt-1">
              Hồ sơ Word, PowerPoint và NCR theo thư mục dự án.
            </p>
          </div>
          <button
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium transition self-start"
          >
            <Download className="w-4 h-4" />
            <span>Xuất bảng CSV</span>
          </button>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm font-medium">
          Kỳ báo cáo
          <select value={activePeriod} onChange={event => setPeriod(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2">
            <option value="all">Tất cả các kỳ</option>
            {periods.map(value => <option key={value} value={value}>{formatPeriodLabel(value)}</option>)}
          </select>
        </label>

        {visibleProjects.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 mt-4 bg-slate-50 rounded-xl border border-slate-200/70">
            Chưa có hồ sơ audit trong kỳ này.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
            {visibleProjects.map((r) => (
              <div
                key={r.id}
                className={`p-4 rounded-xl border space-y-3 ${r.ncrCount ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{r.projectName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Ngày audit: {formatDateVN(r.auditDate)} · Auditor: {r.auditor}
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${r.ncrCount ? 'bg-rose-600 text-white' : 'bg-emerald-50 text-emerald-800'}`}>
                    {r.ncrCount} NCR
                  </span>
                </div>

                <p className="text-sm text-slate-700">{r.note}</p>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-rose-200/50">
                  {r.ncrCount > 0 && <button
                    onClick={() => onOpenFile(r, 'NCR')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition"
                  >
                    <FileWarning className="w-3.5 h-3.5" />
                    <span>Xem hồ sơ NCR ({r.ncrFiles.length || r.ncrCount})</span>
                  </button>}
                  {r.hasDoc && (
                    <button
                      onClick={() => onOpenFile(r, 'DOC')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                    >
                      Biên bản Word
                    </button>
                  )}
                  {r.hasPpt && (
                    <button
                      onClick={() => onOpenFile(r, 'PPT')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                    >
                      Báo cáo ảnh (PPT)
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
