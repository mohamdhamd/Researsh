'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CALLOUT_TONE_META,
  formatArabicDate,
  REFERENCE_TYPE_LABELS,
  REPORT_STATUS_META,
  type CalloutTone,
} from '@/lib/report-constants';
import { extractTocHeadings, type TipTapNode } from '@/lib/tiptap-utils';
import type { FolderItem, ReportItem } from '@/types';

export interface PrintableReportConfig {
  mode: 'full' | 'sections' | 'selection';
  includeHeader: boolean;
  includeToc: boolean;
  includeImages: boolean;
  preserveHighlights: boolean;
  includeNotes: boolean;
  includeReferences: boolean;
  pageBreakBeforeAppendix: boolean;
}

interface PrintableReportContentProps {
  report: ReportItem;
  folderName?: string;
  bodyDoc: TipTapNode;
  config: PrintableReportConfig;
  resolvedMediaUrls: Record<string, string>;
  exportedAtIso: string;
}

function renderInlineMarks(
  node: TipTapNode,
  key: string
): React.ReactNode {
  const rawText = node.text ?? '';
  const marks = node.marks ?? [];
  let element: React.ReactNode = rawText;

  for (const mark of marks) {
    if (mark.type === 'bold') {
      element = <strong key={`${key}-b`}>{element}</strong>;
    } else if (mark.type === 'italic') {
      element = <em key={`${key}-i`}>{element}</em>;
    } else if (mark.type === 'underline') {
      element = <u key={`${key}-u`}>{element}</u>;
    } else if (mark.type === 'strike') {
      element = <s key={`${key}-s`}>{element}</s>;
    } else if (mark.type === 'code') {
      element = (
        <code
          key={`${key}-c`}
          style={{
            backgroundColor: '#F3F4F6',
            padding: '1pt 3pt',
            borderRadius: '3pt',
            fontFamily: 'ui-monospace, monospace',
            fontSize: '0.9em',
          }}
        >
          {element}
        </code>
      );
    } else if (mark.type === 'textStyle') {
      const color =
        typeof mark.attrs?.color === 'string' ? mark.attrs.color : undefined;
      if (color) {
        element = (
          <span key={`${key}-ts`} style={{ color }}>
            {element}
          </span>
        );
      }
    } else if (mark.type === 'highlight') {
      const bg =
        typeof mark.attrs?.color === 'string' ? mark.attrs.color : '#FEF08A';
      element = (
        <mark key={`${key}-hl`} style={{ backgroundColor: bg }}>
          {element}
        </mark>
      );
    } else if (mark.type === 'link') {
      const href =
        typeof mark.attrs?.href === 'string' ? mark.attrs.href : '#';
      element = (
        <a
          key={`${key}-lnk`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {element}
        </a>
      );
    }
  }

  return <React.Fragment key={key}>{element}</React.Fragment>;
}

function renderInlineChildren(
  nodes: TipTapNode[] | undefined,
  prefix: string
): React.ReactNode {
  if (!Array.isArray(nodes) || nodes.length === 0) return null;
  return nodes.map((child, idx) => {
    if (child.type === 'text') {
      return renderInlineMarks(child, `${prefix}-t-${idx}`);
    }
    if (child.type === 'hardBreak') {
      return <br key={`${prefix}-br-${idx}`} />;
    }
    if (Array.isArray(child.content)) {
      return renderInlineChildren(child.content, `${prefix}-sub-${idx}`);
    }
    return null;
  });
}

function renderBlockNode(
  node: TipTapNode,
  key: string,
  includeImages: boolean,
  resolvedMediaUrls: Record<string, string>
): React.ReactNode {
  switch (node.type) {
    case 'heading': {
      const level = Number(node.attrs?.level ?? 2);
      const children = renderInlineChildren(node.content, key);
      if (level === 1) {
        return (
          <h1 key={key} dir="auto">
            {children}
          </h1>
        );
      }
      if (level === 3) {
        return (
          <h3 key={key} dir="auto">
            {children}
          </h3>
        );
      }
      return (
        <h2 key={key} dir="auto">
          {children}
        </h2>
      );
    }

    case 'paragraph': {
      const children = renderInlineChildren(node.content, key);
      if (!children) {
        return <div key={key} style={{ height: '6pt' }} />;
      }
      return (
        <p key={key} dir="auto">
          {children}
        </p>
      );
    }

    case 'blockquote':
      return (
        <blockquote key={key} dir="auto">
          {node.content?.map((child, idx) =>
            renderBlockNode(
              child,
              `${key}-bq-${idx}`,
              includeImages,
              resolvedMediaUrls
            )
          )}
        </blockquote>
      );

    case 'callout': {
      const rawTone = String(node.attrs?.tone ?? 'info');
      const tone: CalloutTone =
        rawTone === 'warning' ||
        rawTone === 'key' ||
        rawTone === 'example' ||
        rawTone === 'youtube_tip'
          ? rawTone
          : 'info';
      return (
        <div
          key={key}
          dir="auto"
          className={`callout-box callout-${tone}`}
        >
          <div
            style={{
              fontSize: '8.5pt',
              fontWeight: 700,
              marginBottom: '4pt',
              color:
                tone === 'warning'
                  ? '#92400E'
                  : tone === 'key'
                  ? '#115E59'
                  : tone === 'example'
                  ? '#5B21B6'
                  : tone === 'youtube_tip'
                  ? '#9D174D'
                  : '#075985',
            }}
          >
            {CALLOUT_TONE_META[tone].label}
          </div>
          <div>
            {node.content?.map((child, idx) =>
              renderBlockNode(
                child,
                `${key}-co-${idx}`,
                includeImages,
                resolvedMediaUrls
              )
            )}
          </div>
        </div>
      );
    }

    case 'table':
      return (
        <table key={key} dir="auto">
          <tbody>
            {node.content?.map((row, rIdx) => (
              <tr key={`${key}-row-${rIdx}`}>
                {row.content?.map((cell, cIdx) => {
                  const isHeader = cell.type === 'tableHeader';
                  const Tag = isHeader ? 'th' : 'td';
                  return (
                    <Tag key={`${key}-c-${rIdx}-${cIdx}`} dir="auto">
                      {cell.content?.map((inner, iIdx) =>
                        renderBlockNode(
                          inner,
                          `${key}-c-${rIdx}-${cIdx}-${iIdx}`,
                          includeImages,
                          resolvedMediaUrls
                        )
                      )}
                    </Tag>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      );

    case 'bulletList':
      return (
        <ul key={key}>
          {node.content?.map((child, idx) =>
            renderBlockNode(
              child,
              `${key}-ul-${idx}`,
              includeImages,
              resolvedMediaUrls
            )
          )}
        </ul>
      );

    case 'orderedList':
      return (
        <ol key={key}>
          {node.content?.map((child, idx) =>
            renderBlockNode(
              child,
              `${key}-ol-${idx}`,
              includeImages,
              resolvedMediaUrls
            )
          )}
        </ol>
      );

    case 'listItem':
      return (
        <li key={key} dir="auto">
          {node.content?.map((child, idx) =>
            renderBlockNode(
              child,
              `${key}-li-${idx}`,
              includeImages,
              resolvedMediaUrls
            )
          )}
        </li>
      );

    case 'codeBlock': {
      const codeText =
        node.content?.map((c) => c.text ?? '').join('') ?? '';
      return (
        <pre key={key}>
          <code>{codeText}</code>
        </pre>
      );
    }

    case 'horizontalRule':
      return (
        <hr
          key={key}
          style={{
            border: 0,
            borderTop: '1pt solid #E5E7EB',
            margin: '12pt 0',
          }}
        />
      );

    case 'image': {
      if (!includeImages) return null;
      const attId =
        typeof node.attrs?.attachmentId === 'string'
          ? node.attrs.attachmentId
          : null;
      const fallbackSrc =
        typeof node.attrs?.src === 'string' ? node.attrs.src : '';
      const resolvedSrc =
        (attId && resolvedMediaUrls[attId]) ||
        (fallbackSrc.startsWith('/offline-media/') ? '' : fallbackSrc);
      const caption =
        String(node.attrs?.title || node.attrs?.alt || '').trim();

      return (
        <figure key={key} className="print-figure">
          {resolvedSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolvedSrc} alt={caption || 'صورة بحثية'} />
          ) : (
            <div
              style={{
                padding: '14pt',
                textAlign: 'center',
                fontSize: '9pt',
                color: '#6B7280',
              }}
            >
              [صورة غير محفوظة أوفلاين حاليًا]
            </div>
          )}
          {caption && (
            <figcaption
              dir="auto"
              style={{
                padding: '6pt 10pt',
                borderTop: '1pt solid #E5E7EB',
                fontSize: '9pt',
                color: '#4B5563',
              }}
            >
              {caption}
            </figcaption>
          )}
        </figure>
      );
    }

    default:
      if (Array.isArray(node.content)) {
        return (
          <div key={key}>
            {node.content.map((child, idx) =>
              renderBlockNode(
                child,
                `${key}-d-${idx}`,
                includeImages,
                resolvedMediaUrls
              )
            )}
          </div>
        );
      }
      return null;
  }
}

export function PrintableReportContent({
  report,
  folderName,
  bodyDoc,
  config,
  resolvedMediaUrls,
  exportedAtIso,
}: PrintableReportContentProps) {
  const headings = extractTocHeadings(bodyDoc);
  const statusLabel =
    REPORT_STATUS_META[report.status]?.label ?? REPORT_STATUS_META.new.label;

  const attachments = report.attachments ?? [];
  const galleryImages = config.includeImages
    ? attachments.filter((a) => a.kind === 'image' || a.kind === 'image_link')
    : [];
  const docAndVideoAttachments = config.includeImages
    ? attachments.filter((a) => a.kind !== 'image' && a.kind !== 'image_link')
    : [];

  return (
    <article
      dir="rtl"
      className={`research-print-doc ${
        config.preserveHighlights ? '' : 'print-no-highlights'
      }`}
    >
      {/* 1. Executive Header / Cover Strip */}
      {config.includeHeader && (
        <header
          style={{
            marginBottom: '14pt',
            paddingBottom: '12pt',
            borderBottom: '1.5pt solid #0F766E',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6pt',
              marginBottom: '8pt',
              fontSize: '8.5pt',
            }}
          >
            <span
              className="print-badge"
              style={{
                padding: '2pt 8pt',
                borderRadius: '999px',
                backgroundColor: '#F3F4F6',
                border: '1pt solid #D1D5DB',
                color: '#111827',
                fontWeight: 600,
              }}
            >
              {folderName || 'غير مصنف'}
            </span>
            <span
              className="print-badge"
              style={{
                padding: '2pt 8pt',
                borderRadius: '999px',
                backgroundColor: '#F0FDFA',
                border: '1pt solid #99F6E4',
                color: '#0F766E',
                fontWeight: 600,
              }}
            >
              {statusLabel}
            </span>
            {config.mode === 'selection' && (
              <span
                className="print-badge"
                style={{
                  padding: '2pt 8pt',
                  borderRadius: '999px',
                  backgroundColor: '#FEF3C7',
                  border: '1pt solid #FDE68A',
                  color: '#92400E',
                  fontWeight: 600,
                }}
              >
                مقتطف محدد
              </span>
            )}
            <span style={{ color: '#6B7280', marginInlineStart: 'auto' }}>
              تاريخ التصدير: {formatArabicDate(exportedAtIso)}
            </span>
          </div>

          <h1
            dir="auto"
            style={{
              fontSize: '18pt',
              borderBottom: 'none',
              marginTop: 0,
              marginBottom: '6pt',
              paddingBottom: 0,
            }}
          >
            {report.title}
          </h1>

          {report.structuredSummary ? (
            <div
              dir="auto"
              style={{
                marginTop: '8pt',
                padding: '9pt 11pt',
                backgroundColor: '#F0FDFA',
                border: '1pt solid #99F6E4',
                borderRadius: '7pt',
                fontSize: '9.5pt',
                color: '#1E293B',
                breakInside: 'avoid',
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  color: '#0F766E',
                  marginBottom: '4pt',
                  fontSize: '10pt',
                }}
              >
                ملخص التقرير — الزتونة:
              </div>
              <p style={{ margin: '0 0 6pt', lineHeight: 1.65 }}>
                {report.structuredSummary.tldr}
              </p>

              {report.structuredSummary.keyPoints.length > 0 && (
                <ul
                  style={{
                    margin: '4pt 0 6pt',
                    paddingInlineStart: '15pt',
                    lineHeight: 1.6,
                  }}
                >
                  {report.structuredSummary.keyPoints.map((pt, idx) => (
                    <li key={`ps-${idx}`}>{pt}</li>
                  ))}
                </ul>
              )}

              {report.structuredSummary.keyTerms &&
                report.structuredSummary.keyTerms.length > 0 && (
                  <div
                    style={{
                      marginTop: '5pt',
                      paddingTop: '5pt',
                      borderTop: '0.75pt solid #CCFBF1',
                      fontSize: '8.75pt',
                    }}
                  >
                    <strong>مصطلحات وأرقام مهمة: </strong>
                    {report.structuredSummary.keyTerms
                      .map((t) => `${t.term} (${t.meaning})`)
                      .join(' • ')}
                  </div>
                )}

              {report.structuredSummary.actionableTakeaway?.trim() && (
                <div
                  style={{
                    marginTop: '5pt',
                    paddingTop: '5pt',
                    borderTop: '0.75pt solid #CCFBF1',
                    fontSize: '9pt',
                  }}
                >
                  <strong>الخلاصة العملية: </strong>
                  {report.structuredSummary.actionableTakeaway}
                </div>
              )}
            </div>
          ) : (
            report.summary && (
              <div
                dir="auto"
                style={{
                  marginTop: '6pt',
                  padding: '8pt 10pt',
                  backgroundColor: '#F8FAFC',
                  border: '1pt solid #E2E8F0',
                  borderRadius: '6pt',
                  fontSize: '9.75pt',
                  color: '#334155',
                }}
              >
                {report.summary}
              </div>
            )
          )}

          {report.tags.length > 0 && (
            <div
              style={{
                marginTop: '7pt',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '4pt',
                fontSize: '8.5pt',
                color: '#475569',
              }}
            >
              {report.tags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    backgroundColor: '#F1F5F9',
                    padding: '1pt 6pt',
                    borderRadius: '4pt',
                  }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </header>
      )}

      {/* 2. Auto Table of Contents */}
      {config.includeToc && headings.length > 0 && (
        <section
          style={{
            marginBottom: '14pt',
            padding: '10pt 12pt',
            backgroundColor: '#F8FAFC',
            border: '1pt solid #E2E8F0',
            borderRadius: '7pt',
            breakInside: 'avoid',
          }}
        >
          <h2
            style={{
              fontSize: '11.5pt',
              marginTop: 0,
              marginBottom: '6pt',
              color: '#0F766E',
            }}
          >
            فهرس المحتويات
          </h2>
          <ol style={{ margin: 0, paddingInlineStart: '16pt', fontSize: '9.5pt' }}>
            {headings.map((h) => (
              <li
                key={`toc-${h.index}`}
                dir="auto"
                style={{
                  marginInlineStart:
                    h.level === 1 ? '0pt' : h.level === 2 ? '10pt' : '20pt',
                  fontWeight: h.level === 1 ? 700 : 400,
                }}
              >
                {h.text}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 3. Main Report Body */}
      <section>
        {Array.isArray(bodyDoc.content) && bodyDoc.content.length > 0 ? (
          bodyDoc.content.map((node, idx) =>
            renderBlockNode(
              node,
              `body-${idx}`,
              config.includeImages,
              resolvedMediaUrls
            )
          )
        ) : (
          <p style={{ color: '#6B7280' }}>لا يوجد محتوى نصي محدد للتصدير.</p>
        )}
      </section>

      {/* 4. Visuals & Attachments Appendix */}
      {(galleryImages.length > 0 || docAndVideoAttachments.length > 0) && (
        <section
          className={
            config.pageBreakBeforeAppendix ? 'print-page-break-before' : ''
          }
          style={{ marginTop: '18pt' }}
        >
          <h2>المرفقات والوسائط التوضيحية</h2>

          {galleryImages.length > 0 && (
            <div className="print-visual-grid" style={{ marginBottom: '12pt' }}>
              {galleryImages.map((imgAtt) => {
                const src = resolvedMediaUrls[imgAtt.id] || imgAtt.externalUrl || '';
                return (
                  <figure
                    key={imgAtt.id}
                    className="print-figure"
                    style={{ margin: 0 }}
                  >
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={src}
                        alt={imgAtt.title}
                        style={{ maxHeight: '110mm' }}
                      />
                    ) : (
                      <div
                        style={{
                          padding: '14pt',
                          textAlign: 'center',
                          fontSize: '8.5pt',
                          color: '#6B7280',
                        }}
                      >
                        [صورة غير محفوظة أوفلاين]
                      </div>
                    )}
                    <figcaption
                      dir="auto"
                      style={{
                        padding: '6pt 8pt',
                        borderTop: '1pt solid #E5E7EB',
                        fontSize: '8.5pt',
                      }}
                    >
                      <strong style={{ display: 'block', marginBottom: '2pt' }}>
                        {imgAtt.title}
                      </strong>
                      {imgAtt.caption && (
                        <span style={{ color: '#4B5563' }}>{imgAtt.caption}</span>
                      )}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )}

          {docAndVideoAttachments.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>العنوان</th>
                  <th>النوع</th>
                  <th>الملخص والرابط</th>
                </tr>
              </thead>
              <tbody>
                {docAndVideoAttachments.map((att) => (
                  <tr key={att.id}>
                    <td dir="auto" style={{ fontWeight: 600 }}>
                      {att.title}
                    </td>
                    <td>
                      {att.kind === 'pdf'
                        ? 'ملف PDF'
                        : att.kind === 'pdf_link'
                        ? 'رابط PDF'
                        : 'فيديو'}
                    </td>
                    <td dir="auto">
                      {att.caption && (
                        <div style={{ marginBottom: '3pt' }}>{att.caption}</div>
                      )}
                      {att.externalUrl && (
                        <a
                          href={att.externalUrl}
                          dir="ltr"
                          style={{
                            wordBreak: 'break-all',
                            fontSize: '8.5pt',
                          }}
                        >
                          {att.externalUrl}
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* 5. Study Notes Section */}
      {config.includeNotes && report.notes.length > 0 && (
        <section style={{ marginTop: '18pt' }}>
          <h2>الملاحظات والاقتباسات ({report.notes.length})</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8pt' }}>
            {report.notes.map((note) => (
              <div
                key={note.id}
                className="note-card"
                style={{
                  border: '1pt solid #E5E7EB',
                  borderRadius: '7pt',
                  padding: '8pt 10pt',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {note.quote && (
                  <div
                    dir="auto"
                    style={{
                      backgroundColor: note.color || '#FEF3C7',
                      padding: '4pt 8pt',
                      borderRadius: '5pt',
                      fontSize: '9pt',
                      marginBottom: '5pt',
                      color: '#111827',
                    }}
                  >
                    «{note.quote}»
                  </div>
                )}
                <p dir="auto" style={{ margin: 0, fontSize: '9.5pt' }}>
                  {note.noteText}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5b. Personal Practical Decision Box */}
      {Boolean(report.personalDecision?.trim()) && (
        <section
          className="callout-box"
          style={{
            marginTop: '18pt',
            border: '1.2pt solid #0F766E',
            borderRadius: '8pt',
            padding: '10pt 12pt',
            backgroundColor: '#F0FDFA',
          }}
        >
          <h2
            style={{
              marginTop: 0,
              marginBottom: '6pt',
              fontSize: '12pt',
              color: '#0F766E',
            }}
          >
            الخلاصة العملية والقرار
          </h2>
          <p
            dir="auto"
            style={{
              margin: 0,
              fontSize: '10pt',
              lineHeight: 1.7,
              whiteSpace: 'pre-wrap',
              color: '#111827',
            }}
          >
            {report.personalDecision}
          </p>
        </section>
      )}

      {/* 6. References Section */}
      {config.includeReferences && report.references.length > 0 && (
        <section style={{ marginTop: '18pt' }}>
          <h2>المصادر والمراجع ({report.references.length})</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7pt' }}>
            {report.references.map((ref, idx) => (
              <div
                key={ref.id}
                className="reference-item"
                style={{
                  border: '1pt solid #E5E7EB',
                  borderRadius: '6pt',
                  padding: '7pt 10pt',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '9.75pt' }} dir="auto">
                  [{idx + 1}] {ref.title}{' '}
                  <span
                    style={{
                      fontWeight: 500,
                      fontSize: '8.5pt',
                      color: '#4B5563',
                    }}
                  >
                    ({REFERENCE_TYPE_LABELS[ref.type] ?? 'مرجع'})
                  </span>
                </div>
                {ref.summary && (
                  <p
                    dir="auto"
                    style={{
                      margin: '3pt 0 2pt',
                      fontSize: '9pt',
                      color: '#374151',
                    }}
                  >
                    {ref.summary}
                  </p>
                )}
                {ref.url && (
                  <a
                    href={ref.url}
                    dir="ltr"
                    style={{
                      fontSize: '8.5pt',
                      wordBreak: 'break-all',
                    }}
                  >
                    {ref.url}
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. Document Footer */}
      <footer
        style={{
          marginTop: '20pt',
          paddingTop: '8pt',
          borderTop: '1pt solid #E2E8F0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '8pt',
          color: '#6B7280',
        }}
      >
        <span dir="auto">{report.title}</span>
        <span>تم التصدير في {formatArabicDate(exportedAtIso)}</span>
      </footer>
    </article>
  );
}

/**
 * Mounts `#research-print-root` directly under `document.body` cleanly via Portal
 * so @media print isolates the A4 document from all interactive modals and sidebars.
 */
export function PrintableReportPortal(props: PrintableReportContentProps & { active: boolean }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !props.active) return null;

  return createPortal(
    <div id="research-print-root" className="research-print-portal">
      <PrintableReportContent
        report={props.report}
        folderName={props.folderName}
        bodyDoc={props.bodyDoc}
        config={props.config}
        resolvedMediaUrls={props.resolvedMediaUrls}
        exportedAtIso={props.exportedAtIso}
      />
    </div>,
    document.body
  );
}

export function findFolderNameForReport(
  folders: FolderItem[],
  folderId: string | null
): string | undefined {
  if (!folderId) return undefined;
  return folders.find((f) => f.clientId === folderId || f._id === folderId)?.name;
}
