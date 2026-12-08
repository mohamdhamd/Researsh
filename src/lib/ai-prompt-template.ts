export type DetailLevelKey = 'concise' | 'balanced' | 'comprehensive';

export interface DetailLevelOption {
  key: DetailLevelKey;
  label: string;
  promptInstruction: string;
}

export const DETAIL_LEVEL_OPTIONS: DetailLevelOption[] = [
  {
    key: 'concise',
    label: 'مختصر وسريع',
    promptInstruction:
      'ملخص مركز وسريع يغطي النقاط الجوهرية والنتائج العملية مباشرة بدون إطالة.',
  },
  {
    key: 'balanced',
    label: 'متوسط ومنظم',
    promptInstruction:
      'شرح متوازن ومنظم بالعامية المصرية يغطي كل فكرة بوضوح وعمق مع أمثلة مختصرة وتنظيم بصري مريح.',
  },
  {
    key: 'comprehensive',
    label: 'شامل ومفصل جداً',
    promptInstruction:
      'شرح شامل ومفصل جداً يغطي كل الجوانب، الآليات، المقارنات، الأرقام، والاستثناءات مع أمثلة عملية مفصلة وجداول مقارنة.',
  },
];

export interface PromptExtrasConfig {
  includeTables: boolean;
  includePracticalExamples: boolean;
  includeReviewNotes: boolean;
}

export type ChatbotProviderId =
  | 'gemini'
  | 'chatgpt'
  | 'claude'
  | 'perplexity'
  | 'custom';

export interface ChatbotProviderOption {
  id: ChatbotProviderId;
  name: string;
  url: string;
}

export const CHATBOT_PROVIDERS: ChatbotProviderOption[] = [
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app' },
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new' },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai/' },
  { id: 'custom', name: 'رابط مخصص', url: '' },
];

export const DEFAULT_MASTER_PROMPT_TEMPLATE = `أنت باحث خبير ومعلّم شاطر بتشرح المواضيع والأبحاث بأسلوب **العامية المصرية المنظمة والواضحة** (زي صديق خبير فاهم مجاله صح وبيبسطلك المعلومة من غير حشو ولا ركاكة)، مع الحفاظ على المصطلحات العلمية والتقنية الإنجليزية زي ما هي بين قوسين عشان أبقى عارف الأصل العلمي.

## مهمتك
حوّل النص أو الموضوع البحثي اللي تحت إلى **ملف JSON سليم 100%** متوافق مع نظام تطبيق الأبحاث بتاعي عشان أستورده مباشرة.

## قواعد الأسلوب والتنظيم
1. **الشرح بالعامية المصرية الفاهمة:** اشرح الأفكار بسلاسة وعمق، وقرّب المفاهيم بأمثلة واقعية لو ينفع.
2. **مستوى التفصيل المطلوب:** {{DETAIL_LEVEL}}
3. **الهيكلة الذكية:** قسّم التقرير لعناوين واضحة (\`H1\` للأقسام الرئيسية، \`H2\` للفرعية، \`H3\` للنقاط الدقيقة).
4. **استخدم العناصر البصرية المناسبة:**
   - استخدم \`callout\` بنوع \`"takeaway"\` للخلاصات الذهبية، \`"warning"\` للتنبيهات والأخطاء الشائعة، \`"example"\` للأمثلة العملية، \`"info"\` للملاحظات الإضافية.
   - استخدم \`highlight\` بذكاء وبدلالة ثابتة: \`"yellow"\` للفكرة الرئيسية، \`"green"\` للأرقام والإحصائيات، \`"blue"\` للتعريفات والمصطلحات، \`"rose"\` للنقاط اللي محتاجة مراجعة.
   - استخدم \`table\` لما يكون في مقارنة أو أرقام أو خطوات منظمة.
   - استخدم \`**كلام مهم**\` جوه الفقرات والقوائم لإبراز الكلمات المفتاحية.
5. **المصادر والميديا:** لو في النص روابط أو مصادر أو فيديوهات أو PDFs أو صور، استخرجها في \`references\` أو \`attachments\` واكتب لكل مصدر \`summary\` قصير بالعامية المصرية عشان أفتكره وأنا أوفلاين، واربط الفقرة بالمصدر عن طريق \`refKeys\`.
6. **ملاحظات للمذاكرة:** أضف في \`notes\` أهم 2–4 جمل مفتاحية مع ملاحظة مذاكرة أو سؤال مراجعة لكل جملة.
7. **بطاقات المراجعة النشطة (\`recallCards\`):** ولّد من 3 إلى 5 بطاقات سؤال وجواب (\`question\`, \`answer\`) بالعامية المصرية تقيس فهمي الحقيقي للموضوع وتطبيقه (تجنب الأسئلة الحرفية السطحية)، عشان أختبر نفسي بيها في وضع المراجعة النشطة.
{{EXTRA_INSTRUCTIONS}}

## الصيغة الصارمة للـ JSON (التزم بأسماء الحقول والأنواع بالحرف)
رجّعلي **كود JSON فقط** داخل \`\`\`json ... \`\`\` من غير أي كلام قبله أو بعده، وبدون trailing commas:

\`\`\`json
{
  "title": "عنوان واضح ومباشر للتقرير",
  "summary": "ملخص مركز في سطرين أو تلاتة بالعامية المصرية بيلخص التقرير كله.",
  "tags": ["وسم1", "وسم2"],
  "status": "new",
  "references": [
    {
      "key": "ref-1",
      "title": "اسم المصدر أو المقال",
      "url": "https://example.com",
      "type": "article",
      "summary": "ملخص سريع في سطر عن فائدة المصدر ده عشان القراءة الأوفلاين"
    }
  ],
  "attachments": [
    {
      "kind": "video_link",
      "title": "عنوان الفيديو أو الملف",
      "externalUrl": "https://youtube.com/watch?v=...",
      "caption": "شرح سريع لمحتوى الرابط"
    }
  ],
  "blocks": [
    { "type": "heading", "level": 1, "text": "عنوان القسم الأول" },
    { "type": "paragraph", "text": "شرح بالعامية المصرية مع **توضيح النقطة المهمة** والمصطلح (English Term).", "highlight": "yellow", "refKeys": ["ref-1"] },
    { "type": "callout", "variant": "takeaway", "title": "الخلاصة هنا", "text": "أهم فكرة لازم تطلع بيها من الجزء ده." },
    { "type": "bulletList", "items": ["**نقطة أولى:** شرحها", "**نقطة تانية:** شرحها"] },
    { "type": "table", "headers": ["العنصر", "الميزة", "العيوب"], "rows": [["خيار أ", "سريع", "مكلف"]] },
    { "type": "quote", "text": "اقتباس مهم من البحث", "attribution": "اسم المصدر" }
  ],
  "notes": [
    { "quote": "جملة مفتاحية من التقرير", "noteText": "ملاحظة سريعة أو سؤال للمراجعة على الجملة دي", "color": "blue" }
  ],
  "recallCards": [
    {
      "question": "سؤال فهم وتطبيق بالعامية المصرية على أهم فكرة في التقرير؟",
      "answer": "إجابة واضحة ومباشرة في سطر أو اتنين بتثبت المعلومة."
    }
  ]
}
\`\`\`

## النص الخام / موضوع التقرير المطلوب تحويله:
"""
{{RAW_TEXT}}
"""`;

/** Backward-compatible export for Phase 3 references & tests */
export const AI_IMPORT_PROMPT_TEMPLATE = DEFAULT_MASTER_PROMPT_TEMPLATE;

const STORAGE_KEYS = {
  masterPrompt: 'research_vault_master_prompt_v3',
  chatbotId: 'research_vault_chatbot_id_v3',
  customChatbotUrl: 'research_vault_custom_chatbot_url_v3',
};

export function compileMasterPrompt(params: {
  template: string;
  rawText: string;
  detailLevel: DetailLevelKey;
  extras: PromptExtrasConfig;
}): string {
  const detailMeta =
    DETAIL_LEVEL_OPTIONS.find((opt) => opt.key === params.detailLevel) ??
    DETAIL_LEVEL_OPTIONS[1];

  const extraLines: string[] = [];
  if (params.extras.includeTables) {
    extraLines.push(
      '- **تركيز إضافي على الجداول:** لخّص المقارنات أو الخطوات أو الأرقام في جدول (`"type": "table"`) واضح ومنظم على الأقل مرة واحدة.'
    );
  }
  if (params.extras.includePracticalExamples) {
    extraLines.push(
      '- **أمثلة عملية:** أضف صندوق مثال عملي (`"type": "callout", "variant": "example"`) لتقريب المفهوم بمثال واقعي ملموس.'
    );
  }
  if (params.extras.includeReviewNotes) {
    extraLines.push(
      '- **أسئلة للمراجعة:** املأ مصفوفة `notes[]` بأسئلة مراجعة ذكية وإجاباتها المختصرة مرتبطة بأهم الجمل في التقرير.'
    );
  }

  const rawSection =
    params.rawText.trim() || '[اكتب أو الصق النص البحثي أو موضوع التقرير هنا]';

  let output = params.template || DEFAULT_MASTER_PROMPT_TEMPLATE;

  output = output.replaceAll('{{DETAIL_LEVEL}}', detailMeta.promptInstruction);

  if (extraLines.length > 0) {
    const block = `\n### توجيهات إضافية مفعّلة لهذا التقرير:\n${extraLines.join('\n')}`;
    output = output.includes('{{EXTRA_INSTRUCTIONS}}')
      ? output.replaceAll('{{EXTRA_INSTRUCTIONS}}', block)
      : `${output}\n${block}`;
  } else {
    output = output.replace(/\n?\{\{EXTRA_INSTRUCTIONS\}\}/g, '');
  }

  output = output.includes('{{RAW_TEXT}}')
    ? output.replaceAll('{{RAW_TEXT}}', rawSection)
    : `${output}\n\n## النص الخام / موضوع التقرير المطلوب تحويله:\n"""\n${rawSection}\n"""`;

  return output.trim();
}

export function loadSavedMasterPrompt(): {
  template: string;
  isCustom: boolean;
} {
  if (typeof window === 'undefined') {
    return { template: DEFAULT_MASTER_PROMPT_TEMPLATE, isCustom: false };
  }
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.masterPrompt);
    if (saved && saved.trim()) {
      return {
        template: saved,
        isCustom: saved.trim() !== DEFAULT_MASTER_PROMPT_TEMPLATE.trim(),
      };
    }
  } catch {
    // Ignore storage read restrictions
  }
  return { template: DEFAULT_MASTER_PROMPT_TEMPLATE, isCustom: false };
}

export function saveMasterPrompt(template: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (template.trim() === DEFAULT_MASTER_PROMPT_TEMPLATE.trim()) {
      window.localStorage.removeItem(STORAGE_KEYS.masterPrompt);
    } else {
      window.localStorage.setItem(STORAGE_KEYS.masterPrompt, template);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSavedMasterPrompt(): string {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.masterPrompt);
    } catch {
      // Ignore storage errors
    }
  }
  return DEFAULT_MASTER_PROMPT_TEMPLATE;
}

export function loadChatbotPreferences(): {
  providerId: ChatbotProviderId;
  customUrl: string;
} {
  if (typeof window === 'undefined') {
    return { providerId: 'gemini', customUrl: '' };
  }
  try {
    const rawId = window.localStorage.getItem(STORAGE_KEYS.chatbotId);
    const validId = CHATBOT_PROVIDERS.some((p) => p.id === rawId)
      ? (rawId as ChatbotProviderId)
      : 'gemini';
    const customUrl =
      window.localStorage.getItem(STORAGE_KEYS.customChatbotUrl) ?? '';
    return { providerId: validId, customUrl };
  } catch {
    return { providerId: 'gemini', customUrl: '' };
  }
}

export function saveChatbotPreferences(
  providerId: ChatbotProviderId,
  customUrl: string
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.chatbotId, providerId);
    window.localStorage.setItem(STORAGE_KEYS.customChatbotUrl, customUrl);
  } catch {
    // Ignore storage errors
  }
}

export function resolveChatbotTarget(
  providerId: ChatbotProviderId,
  customUrl: string
): { name: string; url: string | null } {
  if (providerId === 'custom') {
    const trimmed = customUrl.trim();
    const valid = /^https?:\/\/.+/i.test(trimmed);
    return {
      name: 'الشات بوت المخصص',
      url: valid ? trimmed : null,
    };
  }
  const found =
    CHATBOT_PROVIDERS.find((p) => p.id === providerId) ?? CHATBOT_PROVIDERS[0];
  return { name: found.name, url: found.url };
}
