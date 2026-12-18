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
  isArchived?: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CourseLevel = 'beginner' | 'intermediate' | 'advanced';

export type LessonStudyStatus =
  | 'not_started'
  | 'studying'
  | 'mastered'
  | 'ready_to_film'
  | 'filmed';

export interface FormulaVariableItem {
  symbol: string;
  meaning: string;
}

export interface ExtractedFormulaItem {
  id: string;
  nameAr: string;
  nameEn?: string;
  latex: string;
  variables: FormulaVariableItem[];
  practicalMeaning: string;
}

export interface LessonQuizItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  lastAnswerIndex?: number | null;
}

export interface TeachingPrepItem {
  hook?: string;
  realLifeAnalogy?: string;
  visualSlideIdeas?: string[];
  commonMistakes?: string[];
  scriptNotes?: string;
  estimatedMinutes?: number;
}

export interface JournalEntryLine {
  account: string;
  debit: number;
  credit: number;
  note?: string;
}

export interface WorkedExampleStep {
  title: string;
  calculation?: string;
  latex?: string;
  explanation: string;
}

export type FinancialTableVariant = 'statement' | 't_account' | 'comparison';
export type FinancialTableRowType = 'normal' | 'subtotal' | 'total';

export interface FinancialTableRow {
  cells: string[];
  rowType?: FinancialTableRowType;
}

export interface CourseItem {
  _id: string;
  clientId: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  level: CourseLevel;
  accentColor: string;
  tags: string[];
  youtubeTarget: boolean;
  isArchived?: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CourseUnitItem {
  _id: string;
  clientId: string;
  userId: string;
  courseClientId: string;
  title: string;
  description: string;
  orderIndex: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LessonItem {
  _id: string;
  clientId: string;
  userId: string;
  courseClientId: string;
  unitClientId: string;
  title: string;
  summary: string;
  orderIndex: number;
  studyStatus: LessonStudyStatus;
  contentJson: unknown;
  plainText: string;
  extractedFormulas: ExtractedFormulaItem[];
  quiz: LessonQuizItem[];
  teachingPrep: TeachingPrepItem;
  references: ReportReferenceItem[];
  notes: ReportNoteItem[];
  linkedReportClientIds: string[];
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StudySectionStatus = 'not_started' | 'studying' | 'understood';

export interface StudyCheckQuestionItem {
  id: string;
  question: string;
  answer: string;
}

export interface StudyTopicItem {
  _id: string;
  clientId: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  accentColor: string;
  tags: string[];
  sourceAi?: string;
  isArchived?: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudySectionItem {
  _id: string;
  clientId: string;
  userId: string;
  topicClientId: string;
  title: string;
  tldr: string;
  orderIndex: number;
  status: StudySectionStatus;
  contentJson: unknown;
  plainText: string;
  keyTakeaways: string[];
  quickCheck: StudyCheckQuestionItem[];
  notes: ReportNoteItem[];
  references: ReportReferenceItem[];
  version: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}
