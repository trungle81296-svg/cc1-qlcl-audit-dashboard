import JSZip from 'jszip';
import { scanCollectedEntries } from '../folderScanner';
import { parsePptxBuffer } from '../pptxParser';

function assertEqual(actual: unknown, expected: unknown, label: string) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${String(expected)}, got ${String(actual)}`);
  }
}

async function makeDocxFile(name: string, documentXml: string): Promise<File> {
  const zip = new JSZip();
  zip.file('word/document.xml', documentXml);
  const blob = await zip.generateAsync({ type: 'blob' });
  return new File([blob], name, {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

async function makePptxFile(name: string): Promise<File> {
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree>
        <p:sp><p:txBody><a:p><a:r><a:t>Báo cáo hình ảnh hiện trường</a:t></a:r></a:p><a:p><a:r><a:t>Hạng mục cốt thép đài móng</a:t></a:r></a:p></p:txBody></p:sp>
      </p:spTree></p:cSld>
    </p:sld>`,
  );
  const blob = await zip.generateAsync({ type: 'blob' });
  return new File([blob], name, {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

async function runTests() {
  const mainDoc = await makeDocxFile(
    'Bien ban kiem tra XL10.docx',
    `<w:document>
      <w:body>
        <w:p><w:r><w:t>CÔNG TY CC1 - PHÒNG QLCL</w:t></w:r></w:p>
        <w:p><w:r><w:t>Ngày: 08/01/2026 đến 12/01/2026</w:t></w:r></w:p>
        <w:p><w:r><w:br w:type="page"/></w:r></w:p>
        <w:p><w:r><w:t>Tham chiếu mẫu cũ 12/01/2024</w:t></w:r></w:p>
        <w:p><w:r><w:t>Thành phần kiểm tra:</w:t></w:r></w:p>
        <w:p><w:r><w:t>1. Nguyễn Thành Trung - QA/QC</w:t></w:r></w:p>
      </w:body>
    </w:document>`,
  );

  const ncrDoc1 = await makeDocxFile(
    'NCR_01_Cot_thep.docx',
    `<w:document><w:body><w:p><w:r><w:t>Phiếu NCR 01</w:t></w:r></w:p></w:body></w:document>`,
  );
  const ncrDoc2 = new File(['legacy doc'], 'NCR_02_Be_tong.doc', { type: 'application/msword' });
  const ncrPdf = new File(['%PDF-1.4'], 'NCR_01_Cot_thep.pdf', { type: 'application/pdf' });
  const pptFile = await makePptxFile('Bao cao hinh anh XL10.pptx');
  const outsideFile = new File(['summary'], 'Tong_hop_ngoai.docx');

  const fileInFolder = (file: File, folder: string) => ({
    file,
    relativePath: `${folder}/${file.name}`,
    segments: [...folder.split('/'), file.name],
  });
  const uniquePdf = new File(['%PDF-1.4'], 'NCR_03.pdf', { type: 'application/pdf' });
  const scan = await scanCollectedEntries(
    '2025.05 Bao cao audit thang',
    [
      fileInFolder(outsideFile, '11.2026'),
      fileInFolder(ncrDoc1, '11.2026/01. Du an XL10/NCR'),
      fileInFolder(ncrDoc2, '11.2026/01. Du an XL10/02 - NCR'),
      fileInFolder(ncrPdf, '11.2026/01. Du an XL10/NCR/Ban sao'),
      fileInFolder(uniquePdf, '11.2026/01. Du an XL10/NCR'),
      fileInFolder(mainDoc, '11.2026/01. Du an XL10'),
      fileInFolder(pptFile, '11.2026/01. Du an XL10/Bao cao'),
      fileInFolder(pptFile, '10.2026/01. Du an XL10'),
    ],
    {},
  );

  assertEqual(scan.skippedOutsideCount, 1, 'Exclude summary in the month folder');
  assertEqual(scan.projects.length, 2, 'Same project in distinct months');
  const [p, previous] = scan.projects;
  assertEqual(p.projectName, 'Du an XL10', 'Strip numbering from project display name');
  assertEqual(p.auditDate, '2026-01-12', 'Audit date from Word cover');
  assertEqual(p.auditPeriod, '2026-11', 'Report period from folder, independent of audit date');
  assertEqual(previous.auditPeriod, '2026-10', 'PPT-only project retains report period');
  assertEqual(previous.auditDate, null, 'PPT-only project has no assumed audit date');
  assertEqual(p.projectKey === previous.projectKey, false, 'Stable keys separate periods');
  assertEqual(p.auditor, 'Nguyễn Thành Trung', 'Auditor');
  assertEqual(p.ncrCount, 3, 'Duplicate Word/PDF counted once; PDF-only NCR included');
  assertEqual(p.ncrFiles.filter(file => file.ext === '.pdf').length, 1, 'Retain PDF-only NCR');
  assertEqual(p.docFile?.name, 'Bien ban kiem tra XL10.docx', 'Exclude NCRs from main Word selection');
  assertEqual(p.pptRelativePath, '11.2026/01. Du an XL10/Bao cao/Bao cao hinh anh XL10.pptx', 'OneDrive retains original path');

  let invalidFolderRejected = false;
  try {
    await scanCollectedEntries('Root', [fileInFolder(pptFile, '11.1900/XL10')], {});
  } catch {
    invalidFolderRejected = true;
  }
  assertEqual(invalidFolderRejected, true, 'Reject invalid month structure');

  const slides = await parsePptxBuffer(await pptFile.arrayBuffer());
  assertEqual(slides.length, 1, 'Slide count');
  assertEqual(slides[0].title, 'Báo cáo hình ảnh hiện trường', 'Slide title');

  console.log('All folderScanner & pptxParser tests passed.');
}

runTests();
