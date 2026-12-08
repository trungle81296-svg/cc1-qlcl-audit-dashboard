import { DEFAULT_PRIORITY_AUDITORS } from '../data/demoProjects';
import type { FolderScanResult, ScannedNcrFile, ScannedProjectDraft } from '../types/audit';
import { extractDocxPreviewText, parseDocxFile, stripVietnameseAccents } from './docxParser';

interface CollectedFileEntry {
  file: File;
  relativePath: string; // relative inside root folder, e.g. "Project A/NCR/ncr1.docx"
  segments: string[];
}

function isIgnoredSystemName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    name.startsWith('~$') ||
    name.startsWith('.') ||
    lower === 'thumbs.db' ||
    lower === 'desktop.ini' ||
    lower === '__macosx'
  );
}

function isWordFile(name: string): boolean {
  const lower = name.toLowerCase();
  return (lower.endsWith('.docx') || lower.endsWith('.doc')) && !name.startsWith('~$');
}

function isPptFile(name: string): boolean {
  const lower = name.toLowerCase();
  return (lower.endsWith('.pptx') || lower.endsWith('.ppt')) && !name.startsWith('~$');
}

export function normalizeProjectKey(sourceFolder: string, folderName: string): string {
  const norm = (s: string) =>
    stripVietnameseAccents(s)
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  return `${norm(sourceFolder) || 'root'}::${norm(folderName) || 'project'}`;
}

export async function collectEntriesFromDirectoryHandle(
  rootHandle: FileSystemDirectoryHandle,
): Promise<{ rootName: string; entries: CollectedFileEntry[] }> {
  const entries: CollectedFileEntry[] = [];

  async function walk(dirHandle: FileSystemDirectoryHandle, prefix: string[]) {
    // @ts-expect-error FileSystemDirectoryHandle.values() is supported in Chromium
    for await (const handle of dirHandle.values() as AsyncIterable<FileSystemHandle>) {
      if (isIgnoredSystemName(handle.name)) continue;
      const nextSegments = [...prefix, handle.name];
      if (handle.kind === 'file') {
        const file = await (handle as FileSystemFileHandle).getFile();
        entries.push({
          file,
          relativePath: nextSegments.join('/'),
          segments: nextSegments,
        });
      } else if (handle.kind === 'directory') {
        await walk(handle as FileSystemDirectoryHandle, nextSegments);
      }
    }
  }

  await walk(rootHandle, []);
  return { rootName: rootHandle.name, entries };
}

export function collectEntriesFromFileList(fileList: FileList): {
  rootName: string;
  entries: CollectedFileEntry[];
} {
  const files = Array.from(fileList);
  if (files.length === 0) {
    return { rootName: '', entries: [] };
  }

  const firstRel = files[0].webkitRelativePath || files[0].name;
  const rootName = firstRel.includes('/') ? firstRel.split('/')[0] : 'Thu muc da chon';

  const entries: CollectedFileEntry[] = [];
  for (const file of files) {
    const rel = file.webkitRelativePath || file.name;
    const parts = rel.split('/').filter(Boolean);
    const insideRoot = parts.length > 1 && parts[0] === rootName ? parts.slice(1) : parts;
    if (insideRoot.some((seg) => isIgnoredSystemName(seg))) continue;

    entries.push({
      file,
      relativePath: insideRoot.join('/'),
      segments: insideRoot,
    });
  }

  return { rootName, entries };
}

export async function scanCollectedEntries(
  sourceFolder: string,
  entries: CollectedFileEntry[],
  options: {
    skipOutsideFiles: boolean;
    priorityAuditors?: string[];
    onProgress?: (current: number, total: number, projectName: string) => void;
  },
): Promise<FolderScanResult> {
  const priorityAuditors = options.priorityAuditors?.length
    ? options.priorityAuditors
    : DEFAULT_PRIORITY_AUDITORS;

  let skippedOutsideCount = 0;
  let ignoredNcrPdfCount = 0;

  // Group files by direct child folder (segments[0])
  const projectBuckets = new Map<
    string,
    {
      mainWordFiles: File[];
      pptFiles: File[];
      ncrWordFiles: File[];
    }
  >();

  for (const entry of entries) {
    // Direct files inside root folder (outside any project subfolder)
    if (entry.segments.length <= 1) {
      if (options.skipOutsideFiles) {
        skippedOutsideCount += 1;
        continue;
      }
      continue;
    }

    const projectFolder = entry.segments[0];
    if (!projectBuckets.has(projectFolder)) {
      projectBuckets.set(projectFolder, {
        mainWordFiles: [],
        pptFiles: [],
        ncrWordFiles: [],
      });
    }
    const bucket = projectBuckets.get(projectFolder)!;

    const subSegments = entry.segments.slice(1, -1).map((s) => s.trim().toLowerCase());
    const fileName = entry.segments[entry.segments.length - 1];
    const isInsideNcrSubfolder = subSegments.some((s) => s === 'ncr');

    if (isInsideNcrSubfolder) {
      if (isWordFile(fileName)) {
        bucket.ncrWordFiles.push(entry.file);
      } else if (fileName.toLowerCase().endsWith('.pdf')) {
        ignoredNcrPdfCount += 1;
      }
      continue;
    }

    if (isWordFile(fileName)) {
      bucket.mainWordFiles.push(entry.file);
    } else if (isPptFile(fileName)) {
      bucket.pptFiles.push(entry.file);
    }
  }

  const folderNames = [...projectBuckets.keys()].sort((a, b) => a.localeCompare(b, 'vi'));
  const projects: ScannedProjectDraft[] = [];

  for (let i = 0; i < folderNames.length; i++) {
    const folderName = folderNames[i];
    const bucket = projectBuckets.get(folderName)!;
    options.onProgress?.(i + 1, folderNames.length, folderName);

    // Pick first Word file alphabetically (outside NCR subfolder)
    const sortedDocs = [...bucket.mainWordFiles].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    const sortedPpts = [...bucket.pptFiles].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    const sortedNcrDocs = [...bucket.ncrWordFiles].sort((a, b) => a.name.localeCompare(b.name, 'vi'));

    const docFile = sortedDocs[0] ?? null;
    const pptFile = sortedPpts[0] ?? null;

    let auditDate: string | null = null;
    let auditPeriod: string | null = null;
    let auditor = 'Chưa xác định';
    let docPreviewText: string | null = null;
    const parseWarnings: string[] = [];

    if (docFile) {
      try {
        const parsed = await parseDocxFile(docFile, priorityAuditors);
        auditDate = parsed.auditDate;
        auditPeriod = parsed.auditPeriod;
        auditor = parsed.auditor;
        docPreviewText = parsed.previewText;
        parseWarnings.push(...parsed.warnings);
      } catch (err) {
        parseWarnings.push(
          `Lỗi đọc file Word "${docFile.name}": ${err instanceof Error ? err.message : 'Không xác định'}`,
        );
      }
    } else {
      parseWarnings.push('Thư mục dự án chưa có file Word biên bản kiểm tra.');
    }

    const ncrFiles: ScannedNcrFile[] = [];
    for (const nf of sortedNcrDocs) {
      const lower = nf.name.toLowerCase();
      const ext = lower.endsWith('.docx') ? '.docx' : '.doc';
      const previewText = await extractDocxPreviewText(nf);
      ncrFiles.push({
        name: nf.name,
        ext,
        file: nf,
        previewText,
      });
    }

    const ncrCount = ncrFiles.length;
    const note =
      ncrCount > 0
        ? `${ncrCount} NCR: ${ncrFiles.map((f) => f.name).join(', ')}`
        : pptFile
          ? 'Đạt yêu cầu QA/QC định kỳ.'
          : 'Đạt yêu cầu QA/QC (chưa có báo cáo ảnh).';

    projects.push({
      projectKey: normalizeProjectKey(sourceFolder, folderName),
      projectName: folderName,
      folderName,
      sourceFolder,
      auditDate,
      auditPeriod,
      auditor,
      ncrCount,
      note,
      hasPpt: Boolean(pptFile),
      hasDoc: Boolean(docFile),
      pptFile,
      docFile,
      docPreviewText,
      ncrFiles,
      parseWarnings,
    });
  }

  return {
    sourceFolder,
    projects,
    skippedOutsideCount,
    ignoredNcrPdfCount,
  };
}
