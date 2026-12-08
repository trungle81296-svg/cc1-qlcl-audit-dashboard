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
  return lower.endsWith('.pptx') && !name.startsWith('~$');
}

function parseMonthFolder(name: string): string | null {
  const monthFirst = name.match(/(?:^|\D)(0?[1-9]|1[0-2])[.\-_ ]+(20\d{2})(?:\D|$)/);
  if (monthFirst) return `${monthFirst[2]}-${monthFirst[1].padStart(2, '0')}`;
  const yearFirst = name.match(/(?:^|\D)(20\d{2})[.\-_ ]+(0?[1-9]|1[0-2])(?:\D|$)/);
  return yearFirst ? `${yearFirst[1]}-${yearFirst[2].padStart(2, '0')}` : null;
}

function ncrFileKey(name: string): string {
  return name.replace(/\.(?:docx?|pdf)$/i, '').normalize('NFC').trim()
    .replace(/\s+/g, ' ').toLocaleLowerCase('vi');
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
    priorityAuditors?: string[];
    onProgress?: (current: number, total: number, projectName: string) => void;
  },
): Promise<FolderScanResult> {
  const priorityAuditors = options.priorityAuditors?.length
    ? options.priorityAuditors
    : DEFAULT_PRIORITY_AUDITORS;

  const supported = entries.filter(({ file }) => isWordFile(file.name)
    || isPptFile(file.name) || /\.pdf$/i.test(file.name));
  const invalidMonths = [...new Set(supported.map(({ segments }) => segments[0]).filter(name =>
    name && /^(?:(?:0?[1-9]|1[0-2])[.\-_ ]+\d{4}|\d{4}[.\-_ ]+(?:0?[1-9]|1[0-2]))(?:\D|$)/.test(name)
      && !parseMonthFolder(name),
  ))];
  if (invalidMonths.length) {
    throw new Error(`Tên thư mục kỳ chưa đúng: ${invalidMonths.join(', ')}. Dùng định dạng MM.YYYY, ví dụ 11.2026.`);
  }

  let skippedOutsideCount = 0;
  const projectBuckets = new Map<string, {
    projectFolder: string;
    auditPeriod: string;
    documents: CollectedFileEntry[];
    presentations: CollectedFileEntry[];
    ncrFiles: CollectedFileEntry[];
  }>();

  for (const entry of supported) {
    const folders = entry.segments.slice(0, -1);
    let monthIndex = folders.length - 1;
    while (monthIndex >= 0 && !parseMonthFolder(folders[monthIndex])) monthIndex -= 1;
    const projectFolder = folders[monthIndex + 1];
    if (monthIndex === -1 || !projectFolder) {
      skippedOutsideCount += 1;
      continue;
    }

    const ncr = folders.slice(monthIndex + 2).some(folder =>
      /(^|[^a-z0-9])ncr([^a-z0-9]|$)/.test(stripVietnameseAccents(folder)),
    );
    if (!ncr && /\.pdf$/i.test(entry.file.name)) continue;
    if (ncr && isPptFile(entry.file.name)) continue;

    const auditPeriod = parseMonthFolder(folders[monthIndex])!;
    const projectKey = JSON.stringify([auditPeriod, projectFolder]);
    let bucket = projectBuckets.get(projectKey);
    if (!bucket) {
      bucket = { projectFolder, auditPeriod, documents: [], presentations: [], ncrFiles: [] };
      projectBuckets.set(projectKey, bucket);
    }
    if (ncr) bucket.ncrFiles.push(entry);
    else if (isWordFile(entry.file.name)) bucket.documents.push(entry);
    else bucket.presentations.push(entry);
  }

  const groups = [...projectBuckets].sort(([, left], [, right]) =>
    right.auditPeriod.localeCompare(left.auditPeriod)
    || left.projectFolder.localeCompare(right.projectFolder, 'vi'),
  );
  const projects: ScannedProjectDraft[] = [];
  const byFileName = (a: CollectedFileEntry, b: CollectedFileEntry) =>
    a.file.name.localeCompare(b.file.name, 'vi') || a.relativePath.localeCompare(b.relativePath, 'vi');
  const ncrFormatRank = (name: string) => /\.docx$/i.test(name) ? 0 : /\.doc$/i.test(name) ? 1 : 2;

  for (const [index, [projectKey, bucket]] of groups.entries()) {
    const { projectFolder, auditPeriod } = bucket;
    const projectName = projectFolder.replace(/^\s*\d+\s*[.\-_)]\s*/, '').trim() || projectFolder;
    options.onProgress?.(index + 1, groups.length, projectName);

    const document = bucket.documents.sort(byFileName)[0];
    const presentation = bucket.presentations.sort(byFileName)[0];
    const docFile = document?.file ?? null;
    const pptFile = presentation?.file ?? null;

    let auditDate: string | null = null;
    let auditor = 'Chưa xác định';
    let docPreviewText: string | null = null;
    const parseWarnings: string[] = [];

    if (docFile) {
      try {
        const parsed = await parseDocxFile(docFile, priorityAuditors);
        auditDate = parsed.auditDate;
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
    const seenNcrNames = new Set<string>();
    bucket.ncrFiles.sort((a, b) => ncrFormatRank(a.file.name) - ncrFormatRank(b.file.name) || byFileName(a, b));
    for (const { file, relativePath } of bucket.ncrFiles) {
      const key = ncrFileKey(file.name);
      if (seenNcrNames.has(key)) continue;
      seenNcrNames.add(key);
      const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
      const previewText = ext === '.pdf' ? null : await extractDocxPreviewText(file);
      ncrFiles.push({ name: file.name, ext, file, relativePath, previewText });
    }

    const ncrCount = ncrFiles.length;
    const note =
      ncrCount > 0
        ? `${ncrCount} NCR: ${ncrFiles.map((f) => f.name).join(', ')}`
        : '0 NCR theo hồ sơ trong thư mục dự án.';

    projects.push({
      projectKey,
      projectName,
      folderName: projectFolder,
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
      pptRelativePath: presentation?.relativePath ?? null,
      docRelativePath: document?.relativePath ?? null,
      docPreviewText,
      ncrFiles,
      parseWarnings,
    });
  }

  return {
    sourceFolder,
    projects,
    skippedOutsideCount,
  };
}
