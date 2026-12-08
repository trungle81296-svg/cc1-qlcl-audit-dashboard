import {
  extractAuditorFromLines,
  extractCoverAuditDate,
  extractDocxLinesFromXml,
} from '../docxParser';
import { DEFAULT_PRIORITY_AUDITORS } from '../../data/demoProjects';

function assertEqual(actual: unknown, expected: unknown, label: string) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${String(expected)}, got ${String(actual)}`);
  }
}

function runTests() {
  // 1. XL10 case: cover page has "Ngày: 08/01/2026 đến 12/01/2026" and page 2 has "12/01/2024"
  const xl10Xml = `
    <w:document>
      <w:body>
        <w:p><w:r><w:t>BÁO CÁO KIỂM TRA CHẤT LƯỢNG DỰ ÁN XL10</w:t></w:r></w:p>
        <w:p><w:r><w:t>Ngày: 08/01/2026 đến 12/01/2026</w:t></w:r></w:p>
        <w:p><w:r><w:br w:type="page"/></w:r></w:p>
        <w:p><w:r><w:t>Ngày ban hành quy trình: 12/01/2024</w:t></w:r></w:p>
        <w:p><w:r><w:t>Thành phần kiểm tra:</w:t></w:r></w:p>
        <w:p><w:r><w:t>- Ông Nguyễn Thành Trung - Chuyên viên QA/QC</w:t></w:r></w:p>
      </w:body>
    </w:document>
  `;
  const xl10 = extractDocxLinesFromXml(xl10Xml);
  assertEqual(extractCoverAuditDate(xl10.coverLines), '2026-01-12', 'XL10 cover date');
  assertEqual(
    extractAuditorFromLines(xl10.allLines, DEFAULT_PRIORITY_AUDITORS),
    'Nguyễn Thành Trung',
    'XL10 auditor',
  );

  // 2. Two-column table on cover page ("Thời gian:" | "02.11.2026 - 06.11.2026") + lastRenderedPageBreak
  const tableCoverXml = `
    <w:document>
      <w:body>
        <w:tbl>
          <w:tr>
            <w:tc><w:p><w:r><w:t>Thời gian:</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>02.11.2026 - 06.11.2026</w:t></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>
        <w:p>
          <w:r><w:lastRenderedPageBreak/><w:t>Ngày: 01/01/2023</w:t></w:r>
        </w:p>
        <w:p><w:r><w:t>Thành phần kiểm tra: Trần Đình Tài · Nguyễn Văn Lâm</w:t></w:r></w:p>
      </w:body>
    </w:document>
  `;
  const tableDoc = extractDocxLinesFromXml(tableCoverXml);
  assertEqual(extractCoverAuditDate(tableDoc.coverLines), '2026-11-06', 'Table cover date');
  assertEqual(
    extractAuditorFromLines(tableDoc.allLines, DEFAULT_PRIORITY_AUDITORS),
    'Trần Đình Tài · Nguyễn Văn Lâm',
    'Table auditor',
  );

  // 3. No "Ngày:" / "Thời gian:" label on cover page -> MUST return null ("Chưa xác định"), never random date
  const missingLabelXml = `
    <w:document>
      <w:body>
        <w:p><w:r><w:t>BIÊN BẢN KIỂM TRA HIỆN TRƯỜNG</w:t></w:r></w:p>
        <w:p><w:r><w:t>Ngày ban hành biểu mẫu: 15/03/2023</w:t></w:r></w:p>
        <w:p><w:r><w:br w:type="page"/></w:r></w:p>
        <w:p><w:r><w:t>Ngày: 20/11/2026</w:t></w:r></w:p>
      </w:body>
    </w:document>
  `;
  const missingDoc = extractDocxLinesFromXml(missingLabelXml);
  assertEqual(extractCoverAuditDate(missingDoc.coverLines), null, 'Missing label date');

  // 4. Textbox with mc:AlternateContent (avoid duplicate fallback)
  const textboxXml = `
    <w:document>
      <w:body>
        <w:p>
          <mc:AlternateContent>
            <mc:Choice><w:t>Thời gian: ngày 18 tháng 10 năm 2026</w:t></mc:Choice>
            <mc:Fallback><w:t>Thời gian: 01/01/2020</w:t></mc:Fallback>
          </mc:AlternateContent>
        </w:p>
      </w:body>
    </w:document>
  `;
  const tbDoc = extractDocxLinesFromXml(textboxXml);
  assertEqual(extractCoverAuditDate(tbDoc.coverLines), '2026-10-18', 'Textbox date');

  assertEqual(
    extractCoverAuditDate(['Thời gian kiểm tra:', 'ngày 19 tháng 11 năm 2026']),
    '2026-11-19',
    'Date on the line after its cover label',
  );
  assertEqual(
    extractCoverAuditDate(extractDocxLinesFromXml(
      '<w:p><w:r><w:t>Ngày:</w:t><w:br w:type="page"/><w:t>20/11/2026</w:t></w:r></w:p>',
    ).coverLines),
    null,
    'Date after a page break in the same paragraph',
  );

  console.log('All docxParser tests passed.');
}

runTests();
