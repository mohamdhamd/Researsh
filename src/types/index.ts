export type ReportStatus = 'new' | 'studying' | 'completed';

export type ReferenceType = 'article' | 'paper' | 'video' | 'book' | 'other';

export type AttachmentKind =
  | 'image'
  | 'pdf'
  | 'audio'
  | 'image_link'
  | 'pdf_link'
  | 'video_link';

export interface AuthUser {
  id: string;
  name: string;
  username?: string;
  email?: string;
}

export interface FolderItem {
  _id: string;
  clientId: string;
  userId: string;
  name: string;
  color: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportReferenceItem {
  id: string;
  title: string;
  url: string;
  type: ReferenceType;
  summary: string;
  createdAt: string;
}

export interface ReportNoteItem {
  id: string;
  quote: string;
  noteText: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReportAttachmentItem {
  id: string;
  kind: AttachmentKind;
  title: string;
  caption?: string;
  fileId?: string;
  r2Key?: string;
  externalUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt: string;
}

export type RecallConfidence = 'hard' | 'good' | 'easy';

export interface RecallCardItem {
  id: string;
  question: string;
  answer: string;
  confidence?: RecallConfidence;
  lastReviewedAt?: string | null;
}

export type InboxItemKind = 'thought' | 'link' | 'image';
export type InboxItemStatus = 'open' | 'converted' | 'archived';

export interface InboxItem {
  _id: string;
  clientId: string;
  userId: string;
  kind: InboxItemKind;
  content: string;
  url: string;
  attachmentId: string | null;
  inlineThumbnail: string;
  status: InboxItemStatus;
  convertedReportClientId: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SummaryDepthStyle = 'brief' | 'balanced' | 'detailed';

export interface StructuredSummaryTerm {
  term: string;
  meaning: string;
}

export interface StructuredSummary {
  tldr: string;
  keyPoints: string[];
  keyTerms?: StructuredSummaryTerm[];
  actionableTakeaway?: string;
  style?: SummaryDepthStyle;
  updatedAt: string;
}

export interface ReportItem {
  _id: string;
  clientId: string;
  userId: string;
  folderId: string | null;
  title: string;
  summary: string;
  structuredSummary?: StructuredSummary | null;
  tags: string[];
  status: ReportStatus;
  contentJson: unknown;
  plainText: string;
  references: ReportReferenceItem[];
  notes: ReportNoteItem[];
  attachments: ReportAttachmentItem[];
  recallCards: RecallCardItem[];
  lastReviewedAt: string | null;
  personalDecision: string;
  relatedReportIds: string[];
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}
