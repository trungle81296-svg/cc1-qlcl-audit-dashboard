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
        <w:p><w:r><w:t>1. Phan Thành Hưng - QA/QC</w:t></w:r></w:p>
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

  const scan = await scanCollectedEntries(
    '2026.01 Bao cao audit thang',
    [
      { file: outsideFile, relativePath: 'Tong_hop_ngoai.docx', segments: ['Tong_hop_ngoai.docx'] },
      { file: ncrDoc1, relativePath: 'Du an XL10/NCR/NCR_01_Cot_thep.docx', segments: ['Du an XL10', 'NCR', 'NCR_01_Cot_thep.docx'] },
      { file: ncrDoc2, relativePath: 'Du an XL10/NCR/NCR_02_Be_tong.doc', segments: ['Du an XL10', 'NCR', 'NCR_02_Be_tong.doc'] },
      { file: ncrPdf, relativePath: 'Du an XL10/NCR/NCR_01_Cot_thep.pdf', segments: ['Du an XL10', 'NCR', 'NCR_01_Cot_thep.pdf'] },
      { file: mainDoc, relativePath: 'Du an XL10/Bien ban kiem tra XL10.docx', segments: ['Du an XL10', 'Bien ban kiem tra XL10.docx'] },
      { file: pptFile, relativePath: 'Du an XL10/Bao cao hinh anh XL10.pptx', segments: ['Du an XL10', 'Bao cao hinh anh XL10.pptx'] },
    ],
    { skipOutsideFiles: true },
  );

  assertEqual(scan.skippedOutsideCount, 1, 'Skipped outside files');
  assertEqual(scan.ignoredNcrPdfCount, 1, 'Ignored PDF in NCR');
  assertEqual(scan.projects.length, 1, 'Projects count');

  const p = scan.projects[0];
  assertEqual(p.projectName, 'Du an XL10', 'Project name');
  assertEqual(p.auditDate, '2026-01-12', 'Audit date');
  assertEqual(p.auditor, 'Phan Thành Hưng', 'Auditor');
  assertEqual(p.ncrCount, 2, 'NCR count (2 Word, ignore 1 PDF)');
  assertEqual(p.docFile?.name, 'Bien ban kiem tra XL10.docx', 'Main doc not confused with NCR');
  assertEqual(p.pptFile?.name, 'Bao cao hinh anh XL10.pptx', 'PPT file');

  const slides = await parsePptxBuffer(await pptFile.arrayBuffer());
  assertEqual(slides.length, 1, 'Slide count');
  assertEqual(slides[0].title, 'Báo cáo hình ảnh hiện trường', 'Slide title');

  console.log('All folderScanner & pptxParser tests passed.');
}

runTests();
