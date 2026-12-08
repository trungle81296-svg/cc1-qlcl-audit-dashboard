export function formatDateVN(iso: string | null | undefined): string {
  if (!iso) return 'Chưa xác định';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatPeriodLabel(period: string): string {
  if (period === 'all') return 'Tất cả các kỳ';
  if (period === 'unknown') return 'Chưa xác định kỳ';
  const [y, m] = period.split('-');
  if (!y || !m) return period;
  return `Tháng ${m}/${y}`;
}

export function formatDateTimeVN(iso: string | null | undefined): string {
  if (!iso) return 'Chưa đồng bộ';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const mo = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${hh}:${mm} ${dd}/${mo}/${yyyy}`;
}

export function auditorNames(label: string): string[] {
  const names = label.split(/\s*[·,;]\s*/).map(name => name.trim()).filter(Boolean);
  return names.length ? [...new Set(names)] : ['Chưa xác định'];
}
