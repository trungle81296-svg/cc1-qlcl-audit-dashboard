export type SyncMode = 'merge' | 'replace';

export interface NcrFileItem {
  name: string;
  ext: string;
  storagePath?: string | null;
  publicUrl?: string | null;
  previewText?: string | null;
}

export interface AuditProject {
  id: string;
  projectKey: string;
  projectName: string;
  folderName: string;
  sourceFolder: string;
  auditDate: string | null; // YYYY-MM-DD or null ("Chưa xác định")
  auditPeriod: string | null; // YYYY-MM from the report folder; nullable for older records
  auditor: string;
  ncrCount: number;
  note: string;
  hasPpt: boolean;
  hasDoc: boolean;
  pptFileName: string | null;
  pptStoragePath: string | null;
  pptPublicUrl: string | null;
  docFileName: string | null;
  docStoragePath: string | null;
  docPublicUrl: string | null;
  docPreviewText: string | null;
  ncrFiles: NcrFileItem[];
  parseWarnings: string[];
  syncedAt: string;
}

export interface SyncLog {
  id: string;
  mode: SyncMode;
  sourceFolder: string;
  projectsCount: number;
  pptCount: number;
  docCount: number;
  ncrCount: number;
  skippedOutsideCount: number;
  uploadedFilesCount: number;
  warningsCount: number;
  syncedAt: string;
}

export interface AppSettings {
  sourceFolder: string;
  skipOutsideFiles: boolean;
  priorityAuditors: string[];
}

export interface CloudConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface ScannedNcrFile {
  name: string;
  ext: string;
  file: File;
  relativePath: string;
  previewText: string | null;
}

export interface ScannedProjectDraft {
  projectKey: string;
  projectName: string;
  folderName: string;
  sourceFolder: string;
  auditDate: string | null;
  auditPeriod: string | null;
  auditor: string;
  ncrCount: number;
  note: string;
  hasPpt: boolean;
  hasDoc: boolean;
  pptFile: File | null;
  docFile: File | null;
  pptRelativePath: string | null;
  docRelativePath: string | null;
  docPreviewText: string | null;
  ncrFiles: ScannedNcrFile[];
  parseWarnings: string[];
}

export interface FolderScanResult {
  sourceFolder: string;
  projects: ScannedProjectDraft[];
  skippedOutsideCount: number;
}
