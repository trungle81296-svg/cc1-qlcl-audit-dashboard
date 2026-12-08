import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Loader2, Presentation, X } from 'lucide-react';
import { renderDocxBufferToHtml } from '../lib/docxParser';
import { isOneDriveReportUrl } from '../lib/oneDriveLinks';
import { formatDateVN } from '../lib/formatters';
import { parsePptxBuffer, type ParsedSlide } from '../lib/pptxParser';
import { fetchReportFileBuffer } from '../lib/syncService';
import type { AuditProject, NcrFileItem } from '../types/audit';

interface FileViewerModalProps {
  project: AuditProject | null;
  viewType: 'PPT' | 'DOC' | 'NCR' | null;
  onClose: () => void;
}

export function FileViewerModal({ project, viewType, onClose }: FileViewerModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docHtml, setDocHtml] = useState<string>('');
  const [slides, setSlides] = useState<ParsedSlide[]>([]);
  const [selectedNcr, setSelectedNcr] = useState<NcrFileItem | null>(null);
  const [ncrHtml, setNcrHtml] = useState<string>('');

  useEffect(() => {
    if (!project || !viewType) return;

    let cancelled = false;
    setError(null);
    setLoading(false);
    setDocHtml('');
    setSlides([]);
    setNcrHtml('');
    setSelectedNcr(project.ncrFiles[0] ?? null);

    const loadMain = async () => {
      if (viewType === 'DOC') {
        if (isOneDriveReportUrl(project.docPublicUrl) || (!project.docStoragePath && !project.docPublicUrl)) {
          return;
        }
        if (project.docFileName && !project.docFileName.toLowerCase().endsWith('.docx')) {
          setError(
            `File "${project.docFileName}" là định dạng .doc cũ. Vui lòng tải file về để mở bằng Microsoft Word.`,
          );
          return;
        }
        setLoading(true);
        try {
          const buf = await fetchReportFileBuffer(project.docStoragePath, project.docPublicUrl);
          const html = await renderDocxBufferToHtml(buf);
          if (!cancelled) setDocHtml(html);
        } catch (err) {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Không thể hiển thị file Word.');
        } finally {
          if (!cancelled) setLoading(false);
        }
      } else if (viewType === 'PPT') {
        if (isOneDriveReportUrl(project.pptPublicUrl) || (!project.pptStoragePath && !project.pptPublicUrl)) {
          return;
        }
        if (project.pptFileName && !project.pptFileName.toLowerCase().endsWith('.pptx')) {
          setError(
            `File "${project.pptFileName}" là định dạng .ppt cũ. Vui lòng tải file về để mở bằng PowerPoint.`,
          );
          return;
        }
        setLoading(true);
        try {
          const buf = await fetchReportFileBuffer(project.pptStoragePath, project.pptPublicUrl);
          const parsedSlides = await parsePptxBuffer(buf);
          if (!cancelled) setSlides(parsedSlides);
        } catch (err) {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Không thể đọc nội dung PowerPoint.');
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      }
    };

    loadMain();
    return () => {
      cancelled = true;
    };
  }, [project, viewType]);

  // Load selected NCR Word file preview when in NCR mode
  useEffect(() => {
    if (!project || viewType !== 'NCR' || !selectedNcr) return;
    setLoading(false);
    setError(null);
    setNcrHtml('');
    if (isOneDriveReportUrl(selectedNcr.publicUrl)) return;
    if (!selectedNcr.storagePath && !selectedNcr.publicUrl) {
      setNcrHtml('');
      return;
    }
    if (!selectedNcr.name.toLowerCase().endsWith('.docx')) {
      setNcrHtml('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchReportFileBuffer(selectedNcr.storagePath, selectedNcr.publicUrl)
      .then((buf) => renderDocxBufferToHtml(buf))
      .then((html) => {
        if (!cancelled) setNcrHtml(html);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không đọc được file NCR.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [project, viewType, selectedNcr]);

  if (!project || !viewType) return null;

  const activeUrl =
    viewType === 'PPT'
      ? project.pptPublicUrl
      : viewType === 'DOC'
        ? project.docPublicUrl
        : selectedNcr?.publicUrl || null;

  const opensInOneDrive = isOneDriveReportUrl(activeUrl);

  const activeStoragePath =
    viewType === 'PPT'
      ? project.pptStoragePath
      : viewType === 'DOC'
        ? project.docStoragePath
        : selectedNcr?.storagePath || null;

  const activeFileName =
    viewType === 'PPT'
      ? project.pptFileName || `${project.projectName}.pptx`
      : viewType === 'DOC'
        ? project.docFileName || `${project.projectName}.docx`
        : selectedNcr?.name || 'ncr.docx';

  const handleDownloadLocalOrCloud = async () => {
    if (activeUrl) {
      window.open(activeUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (activeStoragePath) {
      try {
        const buf = await fetchReportFileBuffer(activeStoragePath, null);
        const blob = new Blob([buf]);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = activeFileName;
        a.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không tải được file.');
      }
    }
  };

  const badgeStyles =
    viewType === 'PPT'
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : viewType === 'DOC'
        ? 'bg-blue-100 text-blue-800 border-blue-200'
        : 'bg-rose-100 text-rose-800 border-rose-200';

  const modalTitle =
    viewType === 'PPT'
      ? `Báo cáo hình ảnh — ${project.projectName}`
      : viewType === 'DOC'
        ? `Biên bản kiểm tra — ${project.projectName}`
        : `Hồ sơ NCR (${project.ncrCount}) — ${project.projectName}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0 ${badgeStyles}`}>
              {viewType}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-base truncate">{modalTitle}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ngày audit: {formatDateVN(project.auditDate)} · Auditor: {project.auditor} · NCR:{' '}
                {project.ncrCount}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(activeUrl || activeStoragePath) && (
              <button
                onClick={handleDownloadLocalOrCloud}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium transition"
              >
                {activeUrl ? <ExternalLink className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                <span>{opensInOneDrive ? 'Mở trên OneDrive' : activeUrl ? 'Mở / Tải file gốc' : 'Tải file gốc'}</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/60 space-y-4">
          {viewType === 'NCR' && (
            <div className="flex flex-wrap gap-2">
              {project.ncrFiles.map((nf, idx) => {
                const isSelected = selectedNcr?.name === nf.name;
                return (
                  <button
                    key={`${nf.name}-${idx}`}
                    onClick={() => setSelectedNcr(nf)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                      isSelected
                        ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{nf.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {loading && (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-2 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              <span>Đang tải và dựng nội dung báo cáo...</span>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
              {error}
            </div>
          )}

          {/* DOC View */}
          {!loading && viewType === 'DOC' && (
            <>
              {docHtml ? (
                <div
                  className="docx-preview bg-white rounded-xl border border-slate-200 p-6 shadow-xs text-sm text-slate-800"
                  dangerouslySetInnerHTML={{ __html: docHtml }}
                />
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-5 text-sm text-slate-700 space-y-2">
                  <div className="font-semibold text-slate-900">Thông tin biên bản</div>
                  <div>
                    <strong>File:</strong> {project.docFileName || 'Chưa có'}
                  </div>
                  <div>
                    <strong>Ghi chú:</strong> {project.note}
                  </div>
                  {project.docPreviewText && (
                    <pre className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs whitespace-pre-wrap font-sans">
                      {project.docPreviewText}
                    </pre>
                  )}
                </div>
              )}
            </>
          )}

          {/* PPT View */}
          {!loading && viewType === 'PPT' && (
            <>
              {slides.length > 0 ? (
                <div className="space-y-4">
                  {slides.map((slide) => (
                    <div
                      key={slide.slideNumber}
                      className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3"
                    >
                      <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-bold">
                          Slide {slide.slideNumber}
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm">{slide.title}</h4>
                      </div>

                      {slide.texts.length > 0 && (
                        <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                          {slide.texts.map((t, idx) => (
                            <li key={idx}>{t}</li>
                          ))}
                        </ul>
                      )}

                      {slide.images.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {slide.images.map((img, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                            >
                              <img
                                src={img.dataUrl}
                                alt={`${slide.title} - ${img.name}`}
                                className="w-full h-56 object-contain bg-slate-900/5"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                !error && (
                  <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-700 space-y-2">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Presentation className="w-4 h-4 text-amber-600" />
                      <span>Báo cáo hình ảnh: {project.pptFileName || 'Báo cáo mẫu'}</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {opensInOneDrive
                        ? 'Bấm Mở trên OneDrive để xem slide và hình ảnh bằng tài khoản Microsoft 365.'
                        : project.pptStoragePath || project.pptPublicUrl
                        ? 'Không có slide văn bản/ảnh để hiển thị hoặc file là định dạng .ppt cũ. Bạn có thể bấm nút tải file gốc ở góc trên.'
                        : 'Đây là dữ liệu mẫu. Khi bạn đồng bộ thư mục OneDrive thật, bạn có thể mở báo cáo hình ảnh bằng link OneDrive.'}
                    </p>
                  </div>
                )
              )}
            </>
          )}

          {/* NCR View */}
          {!loading && viewType === 'NCR' && (
            <>
              {ncrHtml ? (
                <div
                  className="docx-preview bg-white rounded-xl border border-slate-200 p-6 shadow-xs text-sm text-slate-800"
                  dangerouslySetInnerHTML={{ __html: ncrHtml }}
                />
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-5 text-sm text-slate-700 space-y-2">
                  <div className="font-semibold text-slate-900">
                    {selectedNcr?.name || 'Chi tiết NCR'}
                  </div>
                  <p className="text-xs text-slate-500">
                    {selectedNcr?.previewText || project.note}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
