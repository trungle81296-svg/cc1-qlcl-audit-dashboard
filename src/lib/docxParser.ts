import JSZip from 'jszip';
import mammoth from 'mammoth';
import { DEFAULT_PRIORITY_AUDITORS } from '../data/demoProjects';

export interface DocxParseResult {
  auditDate: string | null; // YYYY-MM-DD
  auditPeriod: string | null; // YYYY-MM
  auditor: string;
  previewText: string;
  coverText: string;
  warnings: string[];
}

export function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function cleanLine(text: string): string {
  return text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

interface ExtractedXmlLines {
  coverLines: string[];
  allLines: string[];
}

/**
 * Extract readable lines from word/document.xml while:
 * 1) Skipping mc:Fallback (avoids duplicate text boxes) and w:del / w:instrText
 * 2) Combining table cells in the same row so "Ngày: | 08/01/2026 đến 12/01/2026" stays on one line
 * 3) Stopping coverLines at the first page break / rendered page break / section break after cover content
 */
export function extractDocxLinesFromXml(xml: string): ExtractedXmlLines {
  const sanitized = xml
    .replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/gi, '')
    .replace(/<w:del\b[\s\S]*?<\/w:del>/gi, '')
    .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/gi, '');

  const allLines: string[] = [];
  const coverLines: string[] = [];
  let coverEnded = false;
  let hasCoverContent = false;

  // Walk body-level elements (<w:p> and <w:tbl>) in order.
  // Note: nested tables or textboxes inside <w:p> are handled inside paragraph text extraction.
  const tokenRegex =
    /(<w:tbl\b[^>]*>|<\/w:tbl>|<w:tr\b[^>]*>|<\/w:tr>|<w:tc\b[^>]*>|<\/w:tc>|<w:p\b[^>]*>|<\/w:p>|<w:br\b[^>]*\/?>|<w:lastRenderedPageBreak\b[^>]*\/?>|<w:pageBreakBefore\b[^>]*\/?>|<w:sectPr\b[\s\S]*?<\/w:sectPr>|<w:t\b[^>]*>[\s\S]*?<\/w:t>|<w:tab\b[^>]*\/?>)/gi;

  let inTable = false;
  let inRow = false;
  let inCell = false;
  let inParagraph = false;
  let pText = '';
  let cellTexts: string[] = [];
  let rowCells: string[] = [];
  let paragraphStartedWithBreak = false;
  let sawBreakInCurrentParagraph = false;
  let paragraphHasSectPr = false;

  const pushCoverLine = (line: string) => {
    if (!coverEnded && line) {
      coverLines.push(line);
      hasCoverContent = true;
    }
  };

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(sanitized)) !== null) {
    const token = match[0];
    const lower = token.toLowerCase();

    if (lower.startsWith('<w:tbl')) {
      inTable = true;
    } else if (lower === '</w:tbl>') {
      inTable = false;
    } else if (lower.startsWith('<w:tr')) {
      inRow = true;
      rowCells = [];
    } else if (lower === '</w:tr>') {
      const rowLine = cleanLine(rowCells.filter(Boolean).join(' '));
      if (rowLine) {
        allLines.push(rowLine);
        pushCoverLine(rowLine);
      }
      inRow = false;
      rowCells = [];
    } else if (lower.startsWith('<w:tc')) {
      inCell = true;
      cellTexts = [];
    } else if (lower === '</w:tc>') {
      const cellLine = cleanLine(cellTexts.join(' '));
      if (inRow && cellLine) {
        rowCells.push(cellLine);
      }
      inCell = false;
      cellTexts = [];
    } else if (lower.startsWith('<w:p') && !lower.startsWith('<w:ppr') && !lower.startsWith('<w:page')) {
      inParagraph = true;
      pText = '';
      paragraphStartedWithBreak = false;
      sawBreakInCurrentParagraph = false;
      paragraphHasSectPr = false;
    } else if (lower === '</w:p>') {
      const line = cleanLine(pText);
      if (paragraphStartedWithBreak && hasCoverContent) {
        coverEnded = true;
      }
      if (line) {
        allLines.push(line);
        if (inTable && inCell) {
          cellTexts.push(line);
        } else {
          pushCoverLine(line);
        }
      }
      if ((sawBreakInCurrentParagraph || paragraphHasSectPr) && hasCoverContent) {
        coverEnded = true;
      }
      inParagraph = false;
      pText = '';
    } else if (lower.startsWith('<w:pagebreakbefore')) {
      const disabled = /w:val="(?:0|false)"/i.test(token);
      if (!disabled && inParagraph && hasCoverContent) {
        coverEnded = true;
      }
    } else if (lower.startsWith('<w:lastrenderedpagebreak') || (lower.startsWith('<w:br') && /w:type="page"/i.test(token))) {
      if (inParagraph) {
        if (cleanLine(pText) === '') {
          paragraphStartedWithBreak = true;
        } else {
          sawBreakInCurrentParagraph = true;
        }
      } else if (hasCoverContent) {
        coverEnded = true;
      }
    } else if (lower.startsWith('<w:sectpr')) {
      if (inParagraph) {
        paragraphHasSectPr = true;
      } else if (hasCoverContent) {
        coverEnded = true;
      }
    } else if (lower.startsWith('<w:tab')) {
      if (inParagraph) pText += ' ';
    } else if (lower.startsWith('<w:t')) {
      if (inParagraph) {
        const inner = token.replace(/^<w:t\b[^>]*>/i, '').replace(/<\/w:t>$/i, '');
        pText += decodeXmlEntities(inner);
      }
    }
  }

  // Fallback when a document has no explicit page breaks at all
  const finalCover = coverLines.length > 0 ? coverLines : allLines.slice(0, 35);
  return { coverLines: finalCover, allLines };
}

function toValidIsoDate(dayNum: number, monthNum: number, yearNum: number): string | null {
  if (yearNum < 2000 || yearNum > 2100) return null;
  if (monthNum < 1 || monthNum > 12) return null;
  if (dayNum < 1 || dayNum > 31) return null;

  const dt = new Date(Date.UTC(yearNum, monthNum - 1, dayNum));
  if (
    dt.getUTCFullYear() !== yearNum ||
    dt.getUTCMonth() !== monthNum - 1 ||
    dt.getUTCDate() !== dayNum
  ) {
    return null;
  }

  const mm = String(monthNum).padStart(2, '0');
  const dd = String(dayNum).padStart(2, '0');
  return `${yearNum}-${mm}-${dd}`;
}

/**
 * Extract all valid dates from a single cover-page date line, in order of appearance.
 * Supports:
 * - dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy
 * - ngày dd tháng mm năm yyyy
 * - abbreviated range like "08 - 12/01/2026" (last full date is 12/01/2026)
 */
export function extractDatesFromLine(line: string): string[] {
  const results: string[] = [];

  const textDateRegex = /ng[aà]y\s*(\d{1,2})\s*th[aá]ng\s*(\d{1,2})\s*n[aă]m\s*(\d{4})/gi;
  const numericDateRegex = /(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})/g;

  const matches: Array<{ index: number; iso: string }> = [];

  let m: RegExpExecArray | null;
  while ((m = textDateRegex.exec(line)) !== null) {
    const iso = toValidIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) matches.push({ index: m.index, iso });
  }

  while ((m = numericDateRegex.exec(line)) !== null) {
    const iso = toValidIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) matches.push({ index: m.index, iso });
  }

  matches.sort((a, b) => a.index - b.index);
  for (const item of matches) {
    results.push(item.iso);
  }
  return results;
}

/**
 * Cover-page date rule:
 * - ONLY scan cover page lines
 * - Match line starting with "Thời gian:" or "Ngày:" (and explicit audit date labels)
 * - If a date range appears (e.g. "08/01/2026 đến 12/01/2026"), return the END date
 * - Never fall back to scanning arbitrary dates across the rest of the document
 */
export function extractCoverAuditDate(coverLines: string[]): string | null {
  const labelPattern =
    /^(?:[-•*+]\s*)?(?:thoi\s*gian(?:\s*kiem\s*tra|\s*audit)?|ngay(?:\s*kiem\s*tra|\s*audit)?|thoi\s*diem\s*kiem\s*tra)\s*:\s*(.+)$/i;

  for (const rawLine of coverLines) {
    const normalized = stripVietnameseAccents(rawLine);
    const match = normalized.match(labelPattern);
    if (!match) continue;

    // Extract from original rawLine after the first colon to keep exact characters
    const colonIdx = rawLine.indexOf(':');
    const valuePart = colonIdx >= 0 ? rawLine.slice(colonIdx + 1) : rawLine;
    const dates = extractDatesFromLine(valuePart);
    if (dates.length > 0) {
      return dates[dates.length - 1];
    }
  }

  return null;
}

/**
 * Auditor rule:
 * - Search "Thành phần kiểm tra" section in the main Word report
 * - Prioritize configured list (5 core auditors)
 */
export function extractAuditorFromLines(
  allLines: string[],
  coverLines: string[],
  priorityAuditors: string[] = DEFAULT_PRIORITY_AUDITORS,
): string {
  const normalizedPriority = priorityAuditors.map((name) => ({
    canonical: name,
    norm: stripVietnameseAccents(name).replace(/\s+/g, ' ').trim(),
  }));

  const findPriorityInLines = (lines: string[]): string | null => {
    const combined = stripVietnameseAccents(lines.join(' ')).replace(/\s+/g, ' ');
    for (const candidate of normalizedPriority) {
      if (candidate.norm && combined.includes(candidate.norm)) {
        return candidate.canonical;
      }
    }
    return null;
  };

  // 1. Locate "Thành phần kiểm tra" section
  const sectionIdx = allLines.findIndex((line) => {
    const norm = stripVietnameseAccents(line);
    return (
      norm.includes('thanh phan kiem tra') ||
      norm.includes('thanh phan doan kiem tra') ||
      norm.includes('thanh phan audit')
    );
  });

  if (sectionIdx >= 0) {
    const windowLines: string[] = [];
    for (let i = sectionIdx; i < Math.min(allLines.length, sectionIdx + 25); i++) {
      const line = allLines[i];
      const norm = stripVietnameseAccents(line);
      if (
        i > sectionIdx + 1 &&
        /^(?:[ivx]+\.|[2-9]\.|noi dung kiem tra|ket qua kiem tra|kien nghi|danh gia)/i.test(norm)
      ) {
        break;
      }
      windowLines.push(line);
    }

    const matched = findPriorityInLines(windowLines);
    if (matched) return matched;
  }

  // 2. Fallback: check cover page or full document for any priority auditor
  const coverMatch = findPriorityInLines(coverLines);
  if (coverMatch) return coverMatch;

  const fullMatch = findPriorityInLines(allLines);
  if (fullMatch) return fullMatch;

  return 'Chưa xác định';
}

export async function parseDocxFile(
  file: File,
  priorityAuditors: string[] = DEFAULT_PRIORITY_AUDITORS,
): Promise<DocxParseResult> {
  const warnings: string[] = [];
  const ext = file.name.toLowerCase();

  if (ext.endsWith('.doc') && !ext.endsWith('.docx')) {
    warnings.push(
      `File "${file.name}" là định dạng .doc cũ (Word 97-2003), trình duyệt không đọc trực tiếp XML được -> Ngày audit & Auditor cần kiểm tra thủ công.`,
    );
    return {
      auditDate: null,
      auditPeriod: null,
      auditor: 'Chưa xác định',
      previewText: `File "${file.name}" ở định dạng .doc cũ. Bạn vẫn có thể tải file gốc để xem.`,
      coverText: '',
      warnings,
    };
  }

  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const docXmlFile = zip.file('word/document.xml');

  if (!docXmlFile) {
    warnings.push(`Không tìm thấy word/document.xml trong "${file.name}".`);
    return {
      auditDate: null,
      auditPeriod: null,
      auditor: 'Chưa xác định',
      previewText: '',
      coverText: '',
      warnings,
    };
  }

  const xml = await docXmlFile.async('string');
  const { coverLines, allLines } = extractDocxLinesFromXml(xml);

  const auditDate = extractCoverAuditDate(coverLines);
  if (!auditDate) {
    warnings.push(`Không tìm thấy dòng "Thời gian:" hoặc "Ngày:" hợp lệ trên trang bìa của "${file.name}".`);
  }

  const auditor = extractAuditorFromLines(allLines, coverLines, priorityAuditors);
  if (auditor === 'Chưa xác định') {
    warnings.push(`Không nhận diện được Auditor trong mục "Thành phần kiểm tra" của "${file.name}".`);
  }

  const previewText = allLines.slice(0, 60).join('\n');
  const coverText = coverLines.join('\n');

  return {
    auditDate,
    auditPeriod: auditDate ? auditDate.slice(0, 7) : null,
    auditor,
    previewText,
    coverText,
    warnings,
  };
}

export async function extractDocxPreviewText(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith('.docx')) {
    return `File "${file.name}" ở định dạng .doc cũ. Bấm Tải file gốc để mở bằng Microsoft Word.`;
  }
  try {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return result.value.trim().slice(0, 3000);
  } catch {
    return '';
  }
}

export async function renderDocxBufferToHtml(buffer: ArrayBuffer): Promise<string> {
  const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
  return result.value;
}
