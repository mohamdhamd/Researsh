export type ReportStatus = 'new' | 'studying' | 'completed';

export type ReferenceType = 'article' | 'paper' | 'video' | 'book' | 'other';

export type AttachmentKind =
  | 'image'
  | 'pdf'
  | 'image_link'
  | 'pdf_link'
  | 'video_link';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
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
  externalUrl?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt: string;
}

export interface ReportItem {
  _id: string;
  clientId: string;
  userId: string;
  folderId: string | null;
  title: string;
  summary: string;
  tags: string[];
  status: ReportStatus;
  contentJson: unknown;
  plainText: string;
  references: ReportReferenceItem[];
  notes: ReportNoteItem[];
  attachments: ReportAttachmentItem[];
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}
