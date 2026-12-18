'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BookMarked,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import {
  CHATBOT_PROVIDERS,
  type ChatbotProviderId,
  loadChatbotPreferences,
  resolveChatbotTarget,
  saveChatbotPreferences,
} from '@/lib/ai-prompt-template';
import {
  readTextFileSafely,
  TEXT_FILE_INPUT_ACCEPT,
} from '@/lib/files/read-text-file';
import {
  createStudySectionLocalFirst,
  createStudyTopicLocalFirst,
  patchStudySectionLocalFirst,
} from '@/lib/offline/topics-repository';
import { resolveInitialTipTapDoc } from '@/lib/tiptap-utils';
import { STUDY_TOPIC_CATEGORIES } from '@/lib/topics/topic-constants';
import {
  analyzeGeminiTopicPaste,
  appendConvertedSectionToExisting,
} from '@/lib/topics/topic-importer';
import {
  compileTopicMasterPrompt,
  DEFAULT_TOPIC_MASTER_PROMPT,
  loadSavedTopicPrompt,
  resetSavedTopicPrompt,
  saveTopicPrompt,
  TOPIC_AI_MODE_META,
  TOPIC_DEPTH_OPTIONS,
  type TopicAiMode,
  type TopicDepthKey,
} from '@/lib/topics/topic-prompts';
import type { StudySectionItem, StudyTopicItem } from '@/types';

export interface AiTopicStudioModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  mode: TopicAiMode;
  initialTab?: 'prompt' | 'paste';
  targetTopic?: StudyTopicItem | null;
  targetSection?: StudySectionItem | null;
  existingSectionCount?: number;
  onSaved?: (createdSectionId?: string) => void;
}

export function AiTopicStudioModal({
  open,
  onClose,
  userId,
  mode,
  initialTab = 'prompt',
  targetTopic = null,
  targetSection = null,
  existingSectionCount = 0,
  onSaved,
}: AiTopicStudioModalProps) {
  const router = useRouter();
  const { showToast } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'prompt' | 'paste'>(initialTab);
  const [topicIdea, setTopicIdea] = useState('');
  const [depth, setDepth] = useState<TopicDepthKey>('balanced');

  // Editable prompt state
  const [promptEditorOpen, setPromptEditorOpen] = useState(false);
  const [promptTemplate, setPromptTemplate] = useState(
    DEFAULT_TOPIC_MASTER_PROMPT
  );
  const [isCustomPrompt, setIsCustomPrompt] = useState(false);

  // Chatbot preference
  const [chatbotId, setChatbotId] = useState<ChatbotProviderId>('gemini');
  const [customChatbotUrl, setCustomChatbotUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Paste & Import state
  const [pastedText, setPastedText] = useState('');
  const [splitMarkdownByHeadings, setSplitMarkdownByHeadings] = useState(true);
  const [overrideTitle, setOverrideTitle] = useState('');
  const [overrideCategory, setOverrideCategory] = useState<string>(
    STUDY_TOPIC_CATEGORIES[0]
  );
  const [deepDiveApplyMode, setDeepDiveApplyMode] = useState<
    'append' | 'new_section'
  >('append');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(initialTab);
    setPastedText('');
    setOverrideTitle('');
    setOverrideCategory(targetTopic?.category || STUDY_TOPIC_CATEGORIES[0]);
    setSplitMarkdownByHeadings(mode !== 'deep_dive_section');
    setDeepDiveApplyMode('append');

    if (mode === 'deep_dive_section' && targetSection) {
      const snippet = (targetSection.tldr || targetSection.plainText || '').slice(
        0,
        450
      );
      setTopicIdea(
        `اشرحلي بتعمق أكتر وبأمثلة عملية الجزء ده: «${targetSection.title}».\n\nسياق مختصر من اللي ذاكرته:\n${snippet}`
      );
    } else {
      setTopicIdea('');
    }

    const prefs = loadChatbotPreferences();
    setChatbotId(prefs.providerId);
    setCustomChatbotUrl(prefs.customUrl);

    const saved = loadSavedTopicPrompt(mode);
    setPromptTemplate(saved.template);
    setIsCustomPrompt(saved.isCustom);
    setPromptEditorOpen(false);
  }, [open, mode, initialTab, targetTopic?.category, targetSection]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const compiledPrompt = useMemo(
    () =>
      compileTopicMasterPrompt({
        template: promptTemplate,
        mode,
        depth,
        topicTitle:
          targetTopic?.title || topicIdea.split('\n')[0]?.slice(0, 80) || '',
        sectionTitle: targetSection?.title,
        rawText: topicIdea,
      }),
    [
      promptTemplate,
      mode,
      depth,
      targetTopic?.title,
      targetSection?.title,
      topicIdea,
    ]
  );

  const analysis = useMemo(
    () =>
      analyzeGeminiTopicPaste(pastedText, mode, {
        fallbackTitle:
          overrideTitle.trim() ||
          topicIdea.split('\n')[0]?.trim().slice(0, 80) ||
          targetSection?.title ||
          targetTopic?.title,
        splitMarkdownByHeadings,
      }),
    [
      pastedText,
      mode,
      overrideTitle,
      topicIdea,
      targetSection?.title,
      targetTopic?.title,
      splitMarkdownByHeadings,
    ]
  );

  if (!open) return null;

  const chatbotTarget = resolveChatbotTarget(chatbotId, customChatbotUrl);
  const canSave =
    (analysis.status === 'valid' || analysis.status === 'fixable') &&
    ((mode === 'generate_topic' && Boolean(analysis.topicPayload)) ||
      (mode !== 'generate_topic' &&
        Boolean(analysis.sectionsPayload && analysis.sectionsPayload.length > 0)));

  async function copyAndOptionallyLaunch(
    text: string,
    key: string,
    launch: boolean
  ) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
      if (launch) {
        if (!chatbotTarget.url) {
          showToast('أدخل رابط الشات بوت المخصص أولاً.', 'error');
          return;
        }
        showToast(
          `تم النسخ! الصق في ${chatbotTarget.name} وارجع بالرد هنا ✓`,
          'success'
        );
        window.open(chatbotTarget.url, '_blank', 'noopener,noreferrer');
      } else {
        showToast('تم النسخ إلى الحافظة ✓', 'success');
      }
    } catch {
      showToast('تعذر النسخ التلقائي — حدد النص وانسخه يدويًا.', 'error');
    }
  }

  async function handleClipboardPaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setPastedText(text);
        showToast('تم اللصق من الحافظة ✓', 'success');
      } else {
        showToast('الحافظة فارغة حاليًا.', 'info');
      }
    } catch {
      showToast('الصق النص مباشرة داخل المربع (Ctrl+V / لصق).', 'info');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await readTextFileSafely(file);
      setPastedText(res.text);
      if (!overrideTitle && res.baseTitle) {
        setOverrideTitle(res.baseTitle);
      }
      showToast(`تمت قراءة ${res.fileName} بنجاح ✓`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر قراءة الملف.',
        'error'
      );
    }
  }

  async function handleSave() {
    if (!userId || !canSave || saving) return;
    setSaving(true);
    try {
      if (mode === 'generate_topic' && analysis.topicPayload) {
        const tp = analysis.topicPayload;
        const finalTitle = overrideTitle.trim() || tp.title;
        const finalCategory =
          tp.category && tp.category !== 'عام'
            ? tp.category
            : overrideCategory || 'عام';

        const createdTopic = await createStudyTopicLocalFirst({
          userId,
          title: finalTitle,
          description: tp.description,
          category: finalCategory,
          tags: tp.tags,
          sourceAi: chatbotTarget.name,
        });

        let order = 0;
        for (const sec of tp.sections) {
          await createStudySectionLocalFirst({
            userId,
            topicClientId: createdTopic.clientId,
            title: sec.title,
            tldr: sec.tldr,
            orderIndex: order,
            status: order === 0 ? 'studying' : 'not_started',
            contentJson: sec.contentJson,
            plainText: sec.plainText,
            keyTakeaways: sec.keyTakeaways,
            quickCheck: sec.quickCheck,
            references: sec.references,
          });
          order += 1;
        }

        showToast(
          `تم حفظ «${createdTopic.title}» (${tp.sections.length} أجزاء فرعية) أوفلاين ✓`,
          'success'
        );
        onSaved?.();
        onClose();
        router.push(`/topics/${createdTopic.clientId}`);
        return;
      }

      if (!targetTopic || !analysis.sectionsPayload?.length) {
        setSaving(false);
        return;
      }

      if (
        mode === 'deep_dive_section' &&
        targetSection &&
        deepDiveApplyMode === 'append'
      ) {
        const incoming = analysis.sectionsPayload[0];
        const existingDoc = resolveInitialTipTapDoc(
          targetSection.contentJson,
          targetSection.plainText
        );
        const merged = appendConvertedSectionToExisting(
          existingDoc,
          targetSection.keyTakeaways ?? [],
          targetSection.quickCheck ?? [],
          targetSection.references ?? [],
          incoming
        );
        await patchStudySectionLocalFirst({
          userId,
          clientId: targetSection.clientId,
          patch: {
            contentJson: merged.contentJson,
            plainText: merged.plainText,
            keyTakeaways: merged.keyTakeaways,
            quickCheck: merged.quickCheck,
            references: merged.references,
          },
        });
        showToast('تم إلحاق التعمّق بنهاية الجزء الحالي ✓', 'success');
        onSaved?.(targetSection.clientId);
        onClose();
        return;
      }

      let order = existingSectionCount;
      let firstCreatedId: string | undefined;
      for (const sec of analysis.sectionsPayload) {
        const created = await createStudySectionLocalFirst({
          userId,
          topicClientId: targetTopic.clientId,
          title: sec.title,
          tldr: sec.tldr,
          orderIndex: order,
          status: 'not_started',
          contentJson: sec.contentJson,
          plainText: sec.plainText,
          keyTakeaways: sec.keyTakeaways,
          quickCheck: sec.quickCheck,
          references: sec.references,
        });
        if (!firstCreatedId) firstCreatedId = created.clientId;
        order += 1;
      }

      showToast(
        `تمت إضافة ${analysis.sectionsPayload.length} جزء فرعي للموضوع ✓`,
        'success'
      );
      onSaved?.(firstCreatedId);
      onClose();
    } catch {
      showToast('تعذر حفظ البيانات حاليًا.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TOPIC_AI_MODE_META[mode].label}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#E5E7EB] bg-white text-[#111827] shadow-2xl sm:max-w-3xl sm:rounded-2xl dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5 dark:border-[#262B38]">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                <Sparkles className="h-3.5 w-3.5" />
                استوديو المذاكرة مع Gemini
              </span>
              {targetTopic && (
                <span className="truncate rounded-full border border-[#E5E7EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563] dark:border-[#262B38] dark:text-[#9CA3AF]">
                  {targetTopic.title}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold sm:text-lg">
              {TOPIC_AI_MODE_META[mode].label}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#9CA3AF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 2-Step Tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 sm:px-5 dark:border-[#262B38] dark:bg-[#1A1E28]/60">
          <button
            type="button"
            onClick={() => setStep('prompt')}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold sm:text-sm ${
              step === 'prompt'
                ? 'border-[#0F766E] bg-white text-[#0F766E] shadow-xs dark:border-[#14B8A6] dark:bg-[#12151C] dark:text-[#14B8A6]'
                : 'border-transparent text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            <span>1. برومبت لـ Gemini</span>
          </button>
          <button
            type="button"
            onClick={() => setStep('paste')}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold sm:text-sm ${
              step === 'paste'
                ? 'border-[#0F766E] bg-white text-[#0F766E] shadow-xs dark:border-[#14B8A6] dark:bg-[#12151C] dark:text-[#14B8A6]'
                : 'border-transparent text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            <span>2. لصق رد Gemini (JSON أو نص)</span>
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {step === 'prompt' ? (
            <>
              <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                {TOPIC_AI_MODE_META[mode].description}
              </p>

              <div className="space-y-1.5">
                <label
                  htmlFor="topic-idea-input"
                  className="block text-sm font-bold"
                >
                  {mode === 'generate_topic'
                    ? 'إيه الموضوع اللي عايز تذاكره؟'
                    : mode === 'deep_dive_section'
                    ? 'عايز تتعمق في إيه تحديداً في الجزء ده؟'
                    : 'عنوان أو تفاصيل الجزء الفرعي الجديد'}
                </label>
                <textarea
                  id="topic-idea-input"
                  rows={4}
                  value={topicIdea}
                  onChange={(e) => setTopicIdea(e.target.value)}
                  placeholder="مثال: أساسيات Pivot Tables في Excel من الصفر، أو مبادئ Git وGitHub للعمل الجماعي..."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base leading-relaxed outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                />
              </div>

              {mode === 'generate_topic' && (
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                    حجم وتفصيل خطة المذاكرة:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {TOPIC_DEPTH_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setDepth(opt.key)}
                        className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-semibold ${
                          depth === opt.key
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Editable Master Prompt */}
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]">
                <button
                  type="button"
                  onClick={() => setPromptEditorOpen((v) => !v)}
                  className="flex min-h-11 w-full items-center justify-between px-3.5 text-xs font-bold text-[#374151] dark:text-[#D1D5DB]"
                >
                  <span className="flex items-center gap-1.5">
                    <Settings2 className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>تعديل برومبت المذاكرة الأساسي</span>
                    {isCustomPrompt && (
                      <span className="rounded-full bg-[#0F766E]/10 px-2 py-0.5 text-[10px] text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                        معدل
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      promptEditorOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {promptEditorOpen && (
                  <div className="space-y-2 border-t border-[#E5E7EB] p-3.5 dark:border-[#262B38]">
                    <textarea
                      rows={6}
                      value={promptTemplate}
                      onChange={(e) => {
                        setPromptTemplate(e.target.value);
                        setIsCustomPrompt(true);
                      }}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white p-2.5 font-mono text-xs leading-relaxed outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#12151C]"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPromptTemplate(resetSavedTopicPrompt(mode));
                          setIsCustomPrompt(false);
                          showToast('تمت استعادة البرومبت الافتراضي.', 'info');
                        }}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#12151C]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>استعادة الافتراضي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          saveTopicPrompt(mode, promptTemplate);
                          showToast('تم حفظ البرومبت الخاص بك ✓', 'success');
                        }}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#0F766E] px-3.5 text-xs font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>حفظ التعديل</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Chatbot Picker */}
              <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
                <span className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                  الشات بوت المفضل للفتح المباشر:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CHATBOT_PROVIDERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setChatbotId(p.id);
                        saveChatbotPreferences(p.id, customChatbotUrl);
                      }}
                      className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold ${
                        chatbotId === p.id
                          ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                          : 'border-[#E5E7EB] bg-white text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                {chatbotId === 'custom' && (
                  <input
                    type="url"
                    dir="ltr"
                    value={customChatbotUrl}
                    onChange={(e) => {
                      setCustomChatbotUrl(e.target.value);
                      saveChatbotPreferences('custom', e.target.value);
                    }}
                    placeholder="https://..."
                    className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base outline-none dark:border-[#2E3545] dark:bg-[#12151C]"
                  />
                )}
              </div>
            </>
          ) : (
            /* Step 2: Dual Paste (JSON OR Direct Gemini Markdown!) */
            <>
              <div className="rounded-xl border border-[#0F766E]/25 bg-[#0F766E]/5 px-3.5 py-2.5 text-xs leading-relaxed text-[#0F766E] dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]">
                <strong>ذكي ومرن:</strong> الصق هنا إما كود <strong>JSON</strong> من البرومبت، أو اعمل <strong>Copy &amp; Paste مباشر</strong> لأي رد Markdown عادي من محادثة Gemini — التطبيق هيكتشفه ويقسّمه أوتوماتيك لأجزاء فرعية منظمة!
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="topic-paste-input"
                    className="text-sm font-bold"
                  >
                    الصق رد Gemini هنا
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClipboardPaste}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3 text-xs font-bold text-[#0F766E] dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
                    >
                      <ClipboardPaste className="h-4 w-4" />
                      <span>لصق سريع</span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={TEXT_FILE_INPUT_ACCEPT}
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#1A1E28]"
                    >
                      <Upload className="h-4 w-4" />
                      <span>ملف (.txt/.json/.md)</span>
                    </button>

                    {pastedText && (
                      <button
                        type="button"
                        onClick={() => setPastedText('')}
                        aria-label="مسح النص"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] text-rose-600 dark:border-[#262B38] dark:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  id="topic-paste-input"
                  rows={7}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="الصق رد Gemini هنا (سواء كان كود JSON أو شرح Markdown عادي بعناوين ##)..."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base leading-relaxed outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                />
              </div>

              {/* Markdown Auto-Split Toggle */}
              {analysis.detectedFormat === 'markdown' &&
                mode !== 'deep_dive_section' && (
                  <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 dark:border-[#262B38] dark:bg-[#1A1E28]">
                    <span className="flex items-center gap-2 text-xs font-bold">
                      <FileText className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span>
                        تقسيم رد Gemini تلقائيًا عند كل عنوان (##) إلى أجزاء فرعية منفصلة
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={splitMarkdownByHeadings}
                      onChange={(e) =>
                        setSplitMarkdownByHeadings(e.target.checked)
                      }
                      className="h-5 w-5 accent-[#0F766E]"
                    />
                  </label>
                )}

              {/* Applied Auto-clean pills */}
              {analysis.autoFixesApplied.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {analysis.autoFixesApplied.map((msg) => (
                    <span
                      key={msg}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {msg}
                    </span>
                  ))}
                </div>
              )}

              {/* Fixable JSON Alert */}
              {analysis.status === 'fixable' && (
                <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800/60 dark:bg-amber-950/30">
                  <div className="flex items-start gap-2">
                    <Wand2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
                    <div className="text-xs">
                      <p className="font-bold text-amber-950 dark:text-amber-100">
                        أخطاء بسيطة قابلة للإصلاح الفوري:
                      </p>
                      <ul className="mt-1 list-disc ps-4 text-amber-900 dark:text-amber-200">
                        {analysis.autoFixesAvailable.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (analysis.fixedJson) {
                        setPastedText(analysis.fixedJson);
                        showToast('تم الإصلاح التلقائي ✓', 'success');
                      }
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white"
                  >
                    <Wand2 className="h-4 w-4" />
                    <span>إصلاح تلقائي سريع</span>
                  </button>
                </div>
              )}

              {/* Error Diagnostics + Repair Prompt */}
              {(analysis.status === 'syntax_error' ||
                analysis.status === 'schema_error') && (
                <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-800/60 dark:bg-rose-950/30">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300" />
                    <div className="text-xs">
                      <p className="font-bold text-rose-950 dark:text-rose-100">
                        طبيب الـ JSON اكتشف مشاكل في الكود:
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {analysis.diagnostics.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-lg border border-rose-200 bg-white/80 p-2.5 text-xs dark:border-rose-900/50 dark:bg-[#12151C]"
                      >
                        <strong className="text-rose-800 dark:text-rose-200">
                          {d.arabicTitle}:{' '}
                        </strong>
                        <span>{d.arabicDetail}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copyAndOptionallyLaunch(
                          analysis.repairPrompt,
                          'repair',
                          false
                        )
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 text-xs font-bold text-rose-800 dark:border-rose-800 dark:bg-[#12151C] dark:text-rose-200"
                    >
                      <Copy className="h-4 w-4" />
                      <span>نسخ برومبت التصليح</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void copyAndOptionallyLaunch(
                          analysis.repairPrompt,
                          'repair-go',
                          true
                        )
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-rose-700 px-4 text-xs font-bold text-white"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>نسخ وفتح في {chatbotTarget.name}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Ready Preview */}
              {canSave && (
                <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="h-5 w-5" />
                      جاهز للحفظ ({analysis.sectionsPayload?.length ?? 0} أجزاء فرعية)
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E] dark:bg-[#12151C] dark:text-[#14B8A6]">
                      {analysis.detectedFormat === 'json'
                        ? 'JSON منظّم'
                        : 'نسخ مباشر من Gemini'}
                    </span>
                  </div>

                  {mode === 'generate_topic' && analysis.topicPayload && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="override-topic-title"
                          className="block text-xs font-bold"
                        >
                          عنوان الموضوع الرئيسي
                        </label>
                        <input
                          id="override-topic-title"
                          type="text"
                          value={overrideTitle || analysis.topicPayload.title}
                          onChange={(e) => setOverrideTitle(e.target.value)}
                          className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base font-semibold outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#12151C]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="override-topic-cat"
                          className="block text-xs font-bold"
                        >
                          التصنيف
                        </label>
                        <select
                          id="override-topic-cat"
                          value={overrideCategory}
                          onChange={(e) => setOverrideCategory(e.target.value)}
                          className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base outline-none dark:border-[#2E3545] dark:bg-[#12151C]"
                        >
                          {STUDY_TOPIC_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {mode === 'deep_dive_section' && targetSection && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setDeepDiveApplyMode('append')}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                          deepDiveApplyMode === 'append'
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]'
                        }`}
                      >
                        إلحاق في نهاية الجزء الحالي
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeepDiveApplyMode('new_section')}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                          deepDiveApplyMode === 'new_section'
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]'
                        }`}
                      >
                        إضافته كجزء فرعي مستقل
                      </button>
                    </div>
                  )}

                  {/* Sections Preview */}
                  <div className="max-h-52 space-y-2 overflow-y-auto">
                    {(analysis.sectionsPayload ?? []).map((sec, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#E5E7EB] bg-white p-3 dark:border-[#262B38] dark:bg-[#12151C]"
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-[#111827] dark:text-[#F3F4F6]">
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E] tabular-nums dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                            {idx + 1}
                          </span>
                          <span dir="auto" className="truncate">
                            {sec.title}
                          </span>
                        </div>
                        {sec.tldr && (
                          <p
                            dir="auto"
                            className="mt-1 line-clamp-2 text-[11px] text-[#6B7280] dark:text-[#9CA3AF]"
                          >
                            {sec.tldr}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 sm:px-5 dark:border-[#262B38] dark:bg-[#1A1E28]">
          {step === 'prompt' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyAndOptionallyLaunch(compiledPrompt, 'p', false)
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-xs font-bold text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                >
                  {copiedKey === 'p' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>نسخ البرومبت</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void copyAndOptionallyLaunch(compiledPrompt, 'pl', true)
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>نسخ وفتح في {chatbotTarget.name}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setStep('paste')}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/10 px-4 text-xs font-bold text-[#0F766E] dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
              >
                <span>التالي: لصق الرد</span>
                <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep('prompt')}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold dark:border-[#262B38] dark:bg-[#12151C]"
              >
                <span>رجوع للبرومبت</span>
              </button>
              <button
                type="button"
                disabled={!canSave || saving}
                onClick={handleSave}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-xs hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <BookMarked className="h-4 w-4" />
                )}
                <span>
                  {saving
                    ? 'جارٍ الحفظ أوفلاين...'
                    : mode === 'generate_topic'
                    ? 'حفظ الموضوع وفتحه للمذاكرة'
                    : mode === 'deep_dive_section' &&
                      deepDiveApplyMode === 'append'
                    ? 'إلحاق الشرح بالجزء الحالي'
                    : 'حفظ الأجزاء الفرعية'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
