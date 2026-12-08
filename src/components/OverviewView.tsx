import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CalendarClock,
  FolderCheck,
  Percent,
  X,
} from 'lucide-react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { auditorNames, formatDateVN, formatPeriodLabel } from '../lib/formatters';
import { stripVietnameseAccents } from '../lib/docxParser';
import type { AuditProject } from '../types/audit';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface OverviewViewProps {
  projects: AuditProject[];
  search: string;
  period: string;
  setPeriod: (period: string) => void;
  onOpenFile: (project: AuditProject, type: 'PPT' | 'DOC' | 'NCR') => void;
}

export function OverviewView({ projects, search, period, setPeriod, onOpenFile }: OverviewViewProps) {
  const [selectedAuditor, setSelectedAuditor] = useState<string | null>(null);
  const [ncrFilter, setNcrFilter] = useState<'all' | 'has_ncr' | 'no_ncr'>('all');
  const [sortBy, setSortBy] = useState<'project' | 'date' | 'ncr'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [chartTab, setChartTab] = useState<'trend' | 'top_ncr'>('trend');
  const [page, setPage] = useState<number>(1);
  const pageSize = 10;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    let hasUnknown = false;
    for (const p of projects) {
      if (p.auditPeriod) set.add(p.auditPeriod);
      else hasUnknown = true;
    }
    const sorted = [...set].sort((a, b) => b.localeCompare(a));
    if (hasUnknown) sorted.push('unknown');
    return sorted;
  }, [projects]);

  useEffect(() => {
    if (period !== 'all' && !availablePeriods.includes(period)) {
      setPeriod('all');
    }
  }, [availablePeriods, period, setPeriod]);

  const periodRows = useMemo(() => {
    return projects.filter((p) => {
      if (period === 'all') return true;
      if (period === 'unknown') return !p.auditPeriod;
      return p.auditPeriod === period;
    });
  }, [projects, period]);

  const kpis = useMemo(() => {
    const total = periodRows.length;
    const totalNcr = periodRows.reduce((s, r) => s + r.ncrCount, 0);
    const ncrProjects = periodRows.filter((r) => r.ncrCount > 0).length;
    const ncrRate = total > 0 ? ((ncrProjects / total) * 100).toFixed(1) : '0.0';
    const pptCount = periodRows.filter((r) => r.hasPpt).length;
    const docCount = periodRows.filter((r) => r.hasDoc).length;
    const uniqueDates = new Set(periodRows.map((r) => r.auditDate).filter(Boolean)).size;
    const dated = periodRows
      .filter((r) => Boolean(r.auditDate))
      .sort((a, b) => (b.auditDate || '').localeCompare(a.auditDate || ''));
    const latest = dated[0] ?? null;
    const auditorsCount = new Set(periodRows.flatMap(r => auditorNames(r.auditor)).filter(name => name !== 'Chưa xác định')).size;

    return {
      total,
      totalNcr,
      ncrProjects,
      ncrRate,
      pptCount,
      docCount,
      uniqueDates,
      latest,
      auditorsCount,
    };
  }, [periodRows]);

  const auditorStats = useMemo(() => {
    const map = new Map<string, { name: string; count: number; ncr: number }>();
    for (const r of periodRows) {
      for (const name of auditorNames(r.auditor)) {
        const item = map.get(name) ?? { name, count: 0, ncr: 0 };
        item.count += 1;
        item.ncr += r.ncrCount;
        map.set(name, item);
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [periodRows]);

  const ncrRowsInPeriod = useMemo(
    () => periodRows.filter((r) => r.ncrCount > 0).sort((a, b) => b.ncrCount - a.ncrCount),
    [periodRows],
  );

  // Trend chart data across all available monthly periods
  useEffect(() => {
    if (chartTab !== 'trend' || !canvasRef.current) return;

    const months = [...new Set(periodRows.map((p) => p.auditPeriod).filter((x): x is string => Boolean(x)))].sort(
      (a, b) => a.localeCompare(b),
    );
    const labels = months.map((m) => {
      const [y, mo] = m.split('-');
      return `Tháng ${mo}/${y}`;
    });
    const auditCounts = months.map((m) => periodRows.filter((p) => p.auditPeriod === m).length);
    const ncrCounts = months.map((m) =>
      periodRows.filter((p) => p.auditPeriod === m).reduce((s, p) => s + p.ncrCount, 0),
    );

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    chartInstanceRef.current = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels.length > 0 ? labels : ['Chưa có dữ liệu'],
        datasets: [
          {
            label: 'Lượt audit',
            data: labels.length > 0 ? auditCounts : [0],
            backgroundColor: '#15803d',
            borderRadius: 8,
            barPercentage: 0.55,
          },
          {
            label: 'Số NCR',
            data: labels.length > 0 ? ncrCounts : [0],
            backgroundColor: '#e11d48',
            borderRadius: 8,
            barPercentage: 0.55,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', align: 'end', labels: { boxWidth: 12, usePointStyle: true } },
        },
        scales: {
          y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { precision: 0 } },
          x: { grid: { display: false } },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [periodRows, chartTab]);

  const filteredTableRows = useMemo(() => {
    const q = stripVietnameseAccents(search.trim());
    return periodRows
      .filter((p) => {
        if (selectedAuditor && !auditorNames(p.auditor).includes(selectedAuditor)) return false;
        if (ncrFilter === 'has_ncr' && p.ncrCount === 0) return false;
        if (ncrFilter === 'no_ncr' && p.ncrCount > 0) return false;
        if (q) {
          const hay = stripVietnameseAccents(`${p.projectName} ${formatDateVN(p.auditDate)} ${p.auditor} ${p.docFileName ?? ''} ${p.pptFileName ?? ''}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'project') cmp = a.projectName.localeCompare(b.projectName, 'vi');
        else if (sortBy === 'date') cmp = (a.auditDate || '').localeCompare(b.auditDate || '');
        else if (sortBy === 'ncr') cmp = a.ncrCount - b.ncrCount;
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [periodRows, selectedAuditor, ncrFilter, search, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredTableRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filteredTableRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (col: 'project' | 'date' | 'ncr') => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const maxAuditorCount = Math.max(...auditorStats.map((a) => a.count), 1);
  const maxProjectNcr = Math.max(...ncrRowsInPeriod.map((r) => r.ncrCount), 1);

  return (
    <section className="space-y-6">
      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="periodFilter" className="text-sm font-medium text-slate-600">
            Kỳ báo cáo:
          </label>
          <select
            id="periodFilter"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2 text-sm font-medium bg-white border border-slate-200 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
          >
            <option value="all">Tất cả các kỳ</option>
            {availablePeriods.map((p) => (
              <option key={p} value={p}>
                {formatPeriodLabel(p)}
              </option>
            ))}
          </select>

          {selectedAuditor && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <span>
                Auditor: <strong>{selectedAuditor}</strong>
              </span>
              <button
                onClick={() => {
                  setSelectedAuditor(null);
                  setPage(1);
                }}
                className="hover:text-emerald-950 ml-0.5"
                title="Bỏ lọc auditor"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="text-xs sm:text-sm text-slate-500 font-medium tabular-nums">
          {formatPeriodLabel(period)} · {kpis.total} dự án · {kpis.docCount} biên bản ·{' '}
          {kpis.totalNcr} NCR · {kpis.auditorsCount} auditor
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-sm transition">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Dự án đã audit
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <FolderCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2 tabular-nums">{kpis.total}</div>
          <div className="text-xs text-slate-500 mt-1.5">
            {kpis.docCount} biên bản · {kpis.pptCount} báo cáo hình ảnh
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200/80 p-5 shadow-xs hover:shadow-sm transition ring-1 ring-rose-100">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Tổng số NCR
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2.5 mt-2">
            <span className="text-3xl font-bold text-rose-600 tabular-nums">{kpis.totalNcr}</span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                kpis.totalNcr > 0
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {kpis.totalNcr > 0 ? 'Cần theo dõi' : '0 NCR'}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            {kpis.ncrProjects > 0
              ? `Phát sinh tại ${kpis.ncrProjects} dự án trong kỳ`
              : 'Không có NCR phát sinh trong kỳ'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-sm transition">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Tỷ lệ dự án có NCR
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-amber-600 mt-2 tabular-nums">{kpis.ncrRate}%</div>
          <div className="text-xs text-slate-500 mt-1.5">
            {kpis.ncrProjects}/{kpis.total} dự án phát sinh NCR trong kỳ
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:shadow-sm transition">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Lần audit gần nhất
            </span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 tabular-nums">
            {kpis.latest ? formatDateVN(kpis.latest.auditDate) : '—'}
          </div>
          <div
            className="text-xs text-slate-500 mt-1.5 truncate"
            title={kpis.latest ? `${kpis.latest.projectName} · ${kpis.uniqueDates} ngày audit` : ''}
          >
            {kpis.latest
              ? `${kpis.latest.projectName} · ${kpis.uniqueDates} ngày audit`
              : 'Chưa có ngày audit xác định'}
          </div>
        </div>
      </div>

      {/* Middle Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Auditor Breakdown */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div>
              <div className="text-xs font-medium text-slate-500">Theo auditor</div>
              <h2 className="text-base font-bold text-slate-900 mt-0.5">
                Lượt audit và NCR theo người thực hiện
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bấm vào từng auditor để lọc nhanh danh sách dự án bên dưới
              </p>
            </div>

            <div className="mt-5 space-y-3">
              {auditorStats.length === 0 ? (
                <div className="text-sm text-slate-400 py-6 text-center">
                  Không có dữ liệu auditor trong kỳ này.
                </div>
              ) : (
                auditorStats.map((a) => {
                  const initials = a.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(-2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase();
                  const pct = Math.round((a.count / maxAuditorCount) * 100);
                  const isSelected = selectedAuditor === a.name;

                  return (
                    <button
                      key={a.name}
                      onClick={() => {
                        setSelectedAuditor((prev) => (prev === a.name ? null : a.name));
                        setPage(1);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-500/30'
                          : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-emerald-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {initials || '?'}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {a.name}
                            </div>
                            <div className="mt-1.5 w-36 sm:w-48 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <div className="text-sm font-bold text-slate-900 tabular-nums">
                            {a.count}{' '}
                            <span className="text-xs font-normal text-slate-500">lượt</span>
                          </div>
                          <div>
                            {a.ncr > 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                {a.ncr} NCR
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
                                0 NCR
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Lượt audit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Có NCR
              </span>
            </div>
            <span className="text-slate-400">Đọc từ biên bản Word</span>
          </div>
        </div>

        {/* Monthly Trend & Top NCR */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <div className="text-xs font-medium text-slate-500">Phân tích chất lượng</div>
              <h2 className="text-base font-bold text-slate-900 mt-0.5">
                {chartTab === 'trend'
                  ? 'Xu hướng Audit & NCR theo tháng'
                  : 'Các dự án phát sinh NCR trong kỳ'}
              </h2>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 self-start">
              <button
                onClick={() => setChartTab('trend')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  chartTab === 'trend'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Theo tháng
              </button>
              <button
                onClick={() => setChartTab('top_ncr')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  chartTab === 'top_ncr'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Dự án có NCR ({ncrRowsInPeriod.length})
              </button>
            </div>
          </div>

          {chartTab === 'trend' ? (
            <div className="relative h-64 sm:h-72">
              <canvas ref={canvasRef} />
            </div>
          ) : (
            <div className="space-y-3 my-auto max-h-72 overflow-y-auto pr-1">
              {ncrRowsInPeriod.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Không có dự án nào phát sinh NCR trong kỳ này.
                </div>
              ) : (
                ncrRowsInPeriod.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => onOpenFile(r, 'NCR')}
                    className="w-full text-left p-3 rounded-xl border border-rose-100 bg-rose-50/40 hover:bg-rose-50 flex items-center justify-between gap-4 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900 truncate">
                          {r.projectName}
                        </span>
                        <span className="text-xs text-slate-500 shrink-0">
                          {formatDateVN(r.auditDate)} · {r.auditor}
                        </span>
                      </div>
                      <div className="mt-2 w-full h-2 rounded-full bg-rose-100 overflow-hidden">
                        <div
                          className="h-full bg-rose-600 rounded-full"
                          style={{ width: `${Math.round((r.ncrCount / maxProjectNcr) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-600 text-white shrink-0 tabular-nums">
                      {r.ncrCount} NCR
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Danh sách dự án</div>
            <h2 className="text-base font-bold text-slate-900 mt-0.5">Các dự án đã audit trong kỳ</h2>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 self-start">
            <button
              onClick={() => {
                setNcrFilter('all');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                ncrFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả ({periodRows.length})
            </button>
            <button
              onClick={() => {
                setNcrFilter('has_ncr');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                ncrFilter === 'has_ncr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Có NCR ({periodRows.filter((r) => r.ncrCount > 0).length})
            </button>
            <button
              onClick={() => {
                setNcrFilter('no_ncr');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                ncrFilter === 'no_ncr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              0 NCR ({periodRows.filter((r) => r.ncrCount === 0).length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-5">
                  <button
                    onClick={() => toggleSort('project')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Dự án</span>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Ngày audit</span>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </th>
                <th className="py-3 px-4">Auditor</th>
                <th className="py-3 px-4 text-center">
                  <button
                    onClick={() => toggleSort('ncr')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>NCR</span>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </th>
                <th className="py-3 px-4">Báo cáo hình ảnh</th>
                <th className="py-3 px-5">Biên bản kiểm tra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                    Không tìm thấy dự án phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                pagedRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/90 transition">
                    <td className="py-3 px-5 font-semibold text-slate-900">{r.projectName}</td>
                    <td className="py-3 px-4 tabular-nums">
                      {r.auditDate ? (
                        <span className="text-slate-600">{formatDateVN(r.auditDate)}</span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                          Chưa xác định
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.auditor}</td>
                    <td className="py-3 px-4 text-center">
                      {r.ncrCount > 0 ? (
                        <button
                          onClick={() => onOpenFile(r, 'NCR')}
                          title="Bấm để xem các file NCR"
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 tabular-nums transition"
                        >
                          {r.ncrCount} NCR
                        </button>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                          0 NCR
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {r.hasPpt ? (
                        <button
                          onClick={() => onOpenFile(r, 'PPT')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-300 text-xs font-medium text-slate-700 transition"
                        >
                          <span className="px-1 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            PPT
                          </span>
                          <span>Mở PowerPoint</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Chưa có</span>
                      )}
                    </td>
                    <td className="py-3 px-5">
                      {r.hasDoc ? (
                        <button
                          onClick={() => onOpenFile(r, 'DOC')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-xs font-medium text-slate-700 transition"
                        >
                          <span className="px-1 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                            DOC
                          </span>
                          <span>Mở Word</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Chưa có</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3.5 bg-slate-50/60 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <div>
            {filteredTableRows.length > 0
              ? `Hiển thị ${(currentPage - 1) * pageSize + 1}–${Math.min(
                  currentPage * pageSize,
                  filteredTableRows.length,
                )} trên ${filteredTableRows.length} dự án`
              : '0 dự án'}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none font-medium text-slate-700"
            >
              Trước
            </button>
            <span className="px-2.5 font-medium text-slate-700 tabular-nums">
              Trang {currentPage} / {totalPages}
            </span>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none font-medium text-slate-700"
            >
              Sau
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
