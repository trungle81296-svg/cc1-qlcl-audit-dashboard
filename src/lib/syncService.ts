import { createDemoProjects, DEFAULT_SETTINGS } from '../data/demoProjects';
import type {
  AppSettings,
  AuditProject,
  FolderScanResult,
  NcrFileItem,
  SyncLog,
  SyncMode,
} from '../types/audit';
import { stripVietnameseAccents } from './docxParser';
import { getSupabaseClient } from './supabaseClient';

const LOCAL_PROJECTS_KEY = 'cc1_qlcl_local_projects_v1';
const LOCAL_LOGS_KEY = 'cc1_qlcl_local_logs_v1';
const LOCAL_SETTINGS_KEY = 'cc1_qlcl_local_settings_v1';
const IDB_NAME = 'cc1_qlcl_local_files_db';
const IDB_STORE = 'files';

function sanitizeStorageSegment(name: string): string {
  return stripVietnameseAccents(name)
    .replace(/[^a-z0-9._-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120) || 'file';
}

// ============================================================================
// IndexedDB helper for local file storage fallback when Supabase is not set up
// ============================================================================
function openLocalFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveBlobLocally(key: string, file: File): Promise<void> {
  const db = await openLocalFilesDb();
  const buffer = await file.arrayBuffer();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put({ buffer, type: file.type, name: file.name }, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadBlobLocally(key: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openLocalFilesDb();
    return await new Promise<ArrayBuffer | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result as { buffer?: ArrayBuffer } | undefined;
        resolve(val?.buffer ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function fetchReportFileBuffer(
  storagePath: string | null | undefined,
  publicUrl: string | null | undefined,
): Promise<ArrayBuffer> {
  if (publicUrl && (publicUrl.startsWith('http://') || publicUrl.startsWith('https://'))) {
    const res = await fetch(publicUrl);
    if (!res.ok) throw new Error(`Không tải được file từ Cloud (${res.status}).`);
    return await res.arrayBuffer();
  }

  if (storagePath && storagePath.startsWith('local://')) {
    const buf = await loadBlobLocally(storagePath);
    if (!buf) throw new Error('Không tìm thấy file trong bộ nhớ trình duyệt. Hãy đồng bộ lại thư mục.');
    return buf;
  }

  throw new Error('File mẫu chưa được đồng bộ lên hệ thống. Hãy chọn thư mục và bấm Đồng bộ để tải file lên.');
}

// ============================================================================
// Database mappers
// ============================================================================
interface DbProjectRow {
  id: string;
  project_key: string;
  project_name: string;
  folder_name: string;
  source_folder: string;
  audit_date: string | null;
  audit_period: string | null;
  auditor: string;
  ncr_count: number;
  note: string;
  has_ppt: boolean;
  has_doc: boolean;
  ppt_file_name: string | null;
  ppt_storage_path: string | null;
  ppt_public_url: string | null;
  doc_file_name: string | null;
  doc_storage_path: string | null;
  doc_public_url: string | null;
  doc_preview_text: string | null;
  ncr_files: NcrFileItem[] | null;
  parse_warnings: string[] | null;
  synced_at: string;
}

function mapDbRowToProject(row: DbProjectRow): AuditProject {
  return {
    id: row.id,
    projectKey: row.project_key,
    projectName: row.project_name,
    folderName: row.folder_name,
    sourceFolder: row.source_folder,
    auditDate: row.audit_date,
    auditPeriod: row.audit_period,
    auditor: row.auditor,
    ncrCount: row.ncr_count,
    note: row.note,
    hasPpt: row.has_ppt,
    hasDoc: row.has_doc,
    pptFileName: row.ppt_file_name,
    pptStoragePath: row.ppt_storage_path,
    pptPublicUrl: row.ppt_public_url,
    docFileName: row.doc_file_name,
    docStoragePath: row.doc_storage_path,
    docPublicUrl: row.doc_public_url,
    docPreviewText: row.doc_preview_text,
    ncrFiles: Array.isArray(row.ncr_files) ? row.ncr_files : [],
    parseWarnings: Array.isArray(row.parse_warnings) ? row.parse_warnings : [],
    syncedAt: row.synced_at,
  };
}

// ============================================================================
// Load & Save Dashboard Data
// ============================================================================
export async function loadDashboardData(): Promise<{
  mode: 'cloud' | 'local';
  isDemo: boolean;
  projects: AuditProject[];
  logs: SyncLog[];
  settings: AppSettings;
}> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const [projRes, logsRes, settingsRes] = await Promise.all([
      supabase
        .from('audit_projects')
        .select('*')
        .order('audit_date', { ascending: false, nullsFirst: false })
        .order('project_name', { ascending: true }),
      supabase.from('sync_logs').select('*').order('synced_at', { ascending: false }).limit(20),
      supabase.from('app_settings').select('*').eq('id', 'default').maybeSingle(),
    ]);

    if (projRes.error) {
      throw new Error(`Lỗi tải dữ liệu Supabase: ${projRes.error.message}`);
    }

    const projects = (projRes.data as DbProjectRow[]).map(mapDbRowToProject);
    const logs: SyncLog[] = (logsRes.data || []).map((l: Record<string, unknown>) => ({
      id: String(l.id),
      mode: (l.mode as SyncMode) || 'merge',
      sourceFolder: String(l.source_folder || ''),
      projectsCount: Number(l.projects_count || 0),
      pptCount: Number(l.ppt_count || 0),
      docCount: Number(l.doc_count || 0),
      ncrCount: Number(l.ncr_count || 0),
      skippedOutsideCount: Number(l.skipped_outside_count || 0),
      uploadedFilesCount: Number(l.uploaded_files_count || 0),
      warningsCount: Number(l.warnings_count || 0),
      syncedAt: String(l.synced_at || new Date().toISOString()),
    }));

    const settingsRow = settingsRes.data as {
      source_folder?: string;
      skip_outside_files?: boolean;
      priority_auditors?: string[];
    } | null;

    const settings: AppSettings = {
      sourceFolder: settingsRow?.source_folder || DEFAULT_SETTINGS.sourceFolder,
      skipOutsideFiles: settingsRow?.skip_outside_files ?? DEFAULT_SETTINGS.skipOutsideFiles,
      priorityAuditors:
        Array.isArray(settingsRow?.priority_auditors) && settingsRow.priority_auditors.length > 0
          ? settingsRow.priority_auditors
          : [...DEFAULT_SETTINGS.priorityAuditors],
    };

    return {
      mode: 'cloud',
      isDemo: false,
      projects,
      logs,
      settings,
    };
  }

  // Local fallback
  let projects: AuditProject[] = [];
  let isDemo = false;
  try {
    const raw = window.localStorage.getItem(LOCAL_PROJECTS_KEY);
    if (raw) {
      projects = JSON.parse(raw) as AuditProject[];
    } else {
      projects = createDemoProjects();
      isDemo = true;
    }
  } catch {
    projects = createDemoProjects();
    isDemo = true;
  }

  let logs: SyncLog[] = [];
  try {
    const rawLogs = window.localStorage.getItem(LOCAL_LOGS_KEY);
    if (rawLogs) logs = JSON.parse(rawLogs) as SyncLog[];
  } catch {
    logs = [];
  }

  let settings: AppSettings = { ...DEFAULT_SETTINGS };
  try {
    const rawSettings = window.localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings) as Partial<AppSettings>;
      settings = {
        sourceFolder: parsed.sourceFolder || DEFAULT_SETTINGS.sourceFolder,
        skipOutsideFiles: parsed.skipOutsideFiles ?? DEFAULT_SETTINGS.skipOutsideFiles,
        priorityAuditors: parsed.priorityAuditors?.length
          ? parsed.priorityAuditors
          : [...DEFAULT_SETTINGS.priorityAuditors],
      };
    }
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }

  return { mode: 'local', isDemo, projects, logs, settings };
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  window.localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from('app_settings').upsert({
      id: 'default',
      source_folder: settings.sourceFolder,
      skip_outside_files: settings.skipOutsideFiles,
      priority_auditors: settings.priorityAuditors,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      throw new Error(`Không lưu được cấu hình lên Cloud: ${error.message}`);
    }
  }
}

export async function executeSync(
  scanResult: FolderScanResult,
  syncMode: SyncMode,
  onProgress?: (label: string, done: number, total: number) => void,
): Promise<{
  projectsCount: number;
  pptCount: number;
  docCount: number;
  ncrCount: number;
  uploadedFilesCount: number;
  warningsCount: number;
}> {
  const supabase = getSupabaseClient();
  const nowIso = new Date().toISOString();

  const totalFiles = scanResult.projects.reduce(
    (sum, p) => sum + (p.pptFile ? 1 : 0) + (p.docFile ? 1 : 0) + p.ncrFiles.length,
    0,
  );
  let uploadedDone = 0;
  let uploadedFilesCount = 0;

  const uploadSingleFile = async (
    projectKey: string,
    subFolder: string,
    file: File,
  ): Promise<{ storagePath: string; publicUrl: string | null }> => {
    const safeKey = sanitizeStorageSegment(projectKey);
    const safeName = sanitizeStorageSegment(file.name);
    const storagePath = `projects/${safeKey}/${subFolder}/${safeName}`;

    if (supabase) {
      const { error } = await supabase.storage.from('audit-reports').upload(storagePath, file, {
        upsert: true,
        contentType: file.type || 'application/octet-stream',
      });
      if (error) {
        throw new Error(`Upload "${file.name}" thất bại: ${error.message}`);
      }
      const { data } = supabase.storage.from('audit-reports').getPublicUrl(storagePath);
      uploadedFilesCount += 1;
      return { storagePath, publicUrl: data.publicUrl };
    } else {
      const localKey = `local://${storagePath}`;
      await saveBlobLocally(localKey, file);
      uploadedFilesCount += 1;
      return { storagePath: localKey, publicUrl: null };
    }
  };

  const builtRows: Array<{
    draft: (typeof scanResult.projects)[number];
    pptStoragePath: string | null;
    pptPublicUrl: string | null;
    docStoragePath: string | null;
    docPublicUrl: string | null;
    ncrItems: NcrFileItem[];
  }> = [];

  for (const draft of scanResult.projects) {
    let pptStoragePath: string | null = null;
    let pptPublicUrl: string | null = null;
    let docStoragePath: string | null = null;
    let docPublicUrl: string | null = null;
    const ncrItems: NcrFileItem[] = [];

    if (draft.pptFile) {
      onProgress?.(`Đang tải lên ${draft.pptFile.name}...`, uploadedDone, totalFiles);
      const uploaded = await uploadSingleFile(draft.projectKey, 'ppt', draft.pptFile);
      pptStoragePath = uploaded.storagePath;
      pptPublicUrl = uploaded.publicUrl;
      uploadedDone += 1;
    }

    if (draft.docFile) {
      onProgress?.(`Đang tải lên ${draft.docFile.name}...`, uploadedDone, totalFiles);
      const uploaded = await uploadSingleFile(draft.projectKey, 'doc', draft.docFile);
      docStoragePath = uploaded.storagePath;
      docPublicUrl = uploaded.publicUrl;
      uploadedDone += 1;
    }

    for (const nf of draft.ncrFiles) {
      onProgress?.(`Đang tải lên NCR ${nf.name}...`, uploadedDone, totalFiles);
      const uploaded = await uploadSingleFile(draft.projectKey, 'ncr', nf.file);
      ncrItems.push({
        name: nf.name,
        ext: nf.ext,
        storagePath: uploaded.storagePath,
        publicUrl: uploaded.publicUrl,
        previewText: nf.previewText,
      });
      uploadedDone += 1;
    }

    builtRows.push({
      draft,
      pptStoragePath,
      pptPublicUrl,
      docStoragePath,
      docPublicUrl,
      ncrItems,
    });
  }

  onProgress?.('Đang lưu dữ liệu vào Database dùng chung...', totalFiles, totalFiles);

  const pptCount = builtRows.filter((r) => r.draft.hasPpt).length;
  const docCount = builtRows.filter((r) => r.draft.hasDoc).length;
  const ncrCount = builtRows.reduce((s, r) => s + r.draft.ncrCount, 0);
  const warningsCount = builtRows.reduce((s, r) => s + r.draft.parseWarnings.length, 0);

  if (supabase) {
    if (syncMode === 'replace') {
      const { error: delError } = await supabase
        .from('audit_projects')
        .delete()
        .neq('project_key', '__never_match__');
      if (delError) {
        throw new Error(`Không thể xóa dữ liệu cũ khi thay thế: ${delError.message}`);
      }
    }

    if (builtRows.length > 0) {
      const payload = builtRows.map((item) => ({
        project_key: item.draft.projectKey,
        project_name: item.draft.projectName,
        folder_name: item.draft.folderName,
        source_folder: item.draft.sourceFolder,
        audit_date: item.draft.auditDate,
        audit_period: item.draft.auditPeriod,
        auditor: item.draft.auditor,
        ncr_count: item.draft.ncrCount,
        note: item.draft.note,
        has_ppt: item.draft.hasPpt,
        has_doc: item.draft.hasDoc,
        ppt_file_name: item.draft.pptFile?.name || null,
        ppt_storage_path: item.pptStoragePath,
        ppt_public_url: item.pptPublicUrl,
        doc_file_name: item.draft.docFile?.name || null,
        doc_storage_path: item.docStoragePath,
        doc_public_url: item.docPublicUrl,
        doc_preview_text: item.draft.docPreviewText,
        ncr_files: item.ncrItems,
        parse_warnings: item.draft.parseWarnings,
        synced_at: nowIso,
        updated_at: nowIso,
      }));

      const { error: upsertError } = await supabase
        .from('audit_projects')
        .upsert(payload, { onConflict: 'project_key' });

      if (upsertError) {
        throw new Error(`Lỗi lưu bảng audit_projects: ${upsertError.message}`);
      }
    }

    await supabase.from('sync_logs').insert({
      mode: syncMode,
      source_folder: scanResult.sourceFolder,
      projects_count: builtRows.length,
      ppt_count: pptCount,
      doc_count: docCount,
      ncr_count: ncrCount,
      skipped_outside_count: scanResult.skippedOutsideCount,
      uploaded_files_count: uploadedFilesCount,
      warnings_count: warningsCount,
      synced_at: nowIso,
    });

    await supabase.from('app_settings').upsert({
      id: 'default',
      source_folder: scanResult.sourceFolder,
      updated_at: nowIso,
    });
  } else {
    // Local fallback persistence
    let existing: AuditProject[] = [];
    if (syncMode === 'merge') {
      try {
        const raw = window.localStorage.getItem(LOCAL_PROJECTS_KEY);
        if (raw) existing = JSON.parse(raw) as AuditProject[];
      } catch {
        existing = [];
      }
    }

    const byKey = new Map<string, AuditProject>();
    for (const p of existing) {
      byKey.set(p.projectKey, p);
    }

    for (const item of builtRows) {
      byKey.set(item.draft.projectKey, {
        id: item.draft.projectKey,
        projectKey: item.draft.projectKey,
        projectName: item.draft.projectName,
        folderName: item.draft.folderName,
        sourceFolder: item.draft.sourceFolder,
        auditDate: item.draft.auditDate,
        auditPeriod: item.draft.auditPeriod,
        auditor: item.draft.auditor,
        ncrCount: item.draft.ncrCount,
        note: item.draft.note,
        hasPpt: item.draft.hasPpt,
        hasDoc: item.draft.hasDoc,
        pptFileName: item.draft.pptFile?.name || null,
        pptStoragePath: item.pptStoragePath,
        pptPublicUrl: item.pptPublicUrl,
        docFileName: item.draft.docFile?.name || null,
        docStoragePath: item.docStoragePath,
        docPublicUrl: item.docPublicUrl,
        docPreviewText: item.draft.docPreviewText,
        ncrFiles: item.ncrItems,
        parseWarnings: item.draft.parseWarnings,
        syncedAt: nowIso,
      });
    }

    window.localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify([...byKey.values()]));

    let existingLogs: SyncLog[] = [];
    try {
      const rawLogs = window.localStorage.getItem(LOCAL_LOGS_KEY);
      if (rawLogs) existingLogs = JSON.parse(rawLogs) as SyncLog[];
    } catch {
      existingLogs = [];
    }

    const newLog: SyncLog = {
      id: `local-log-${Date.now()}`,
      mode: syncMode,
      sourceFolder: scanResult.sourceFolder,
      projectsCount: builtRows.length,
      pptCount,
      docCount,
      ncrCount,
      skippedOutsideCount: scanResult.skippedOutsideCount,
      uploadedFilesCount,
      warningsCount,
      syncedAt: nowIso,
    };
    window.localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify([newLog, ...existingLogs].slice(0, 20)));
  }

  return {
    projectsCount: builtRows.length,
    pptCount,
    docCount,
    ncrCount,
    uploadedFilesCount,
    warningsCount,
  };
}
