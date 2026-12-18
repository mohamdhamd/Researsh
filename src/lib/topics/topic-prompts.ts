export type TopicAiMode = 'generate_topic' | 'add_section' | 'deep_dive_section';

export type TopicDepthKey = 'quick' | 'balanced' | 'deep';

export const TOPIC_DEPTH_OPTIONS: Array<{
  key: TopicDepthKey;
  label: string;
  sectionHint: string;
  instruction: string;
}> = [
  {
    key: 'quick',
    label: 'سريع (3–4 أجزاء)',
    sectionHint: '3 إلى 4 أجزاء فرعية مركزة',
    instruction:
      'قسّم الموضوع إلى 3–4 أجزاء فرعية مركزة وسريعة تدخل في الصميم مباشرة بأمثلة واضحة بدون إطالة.',
  },
  {
    key: 'balanced',
    label: 'متوسط ومنظم (5–7 أجزاء)',
    sectionHint: '5 إلى 7 أجزاء فرعية متدرجة',
    instruction:
      'قسّم الموضوع إلى 5–7 أجزاء فرعية متدرجة من الأساسيات للتطبيق العملي بالعامية المصرية المنظمة.',
  },
  {
    key: 'deep',
    label: 'شامل ومفصل (8–12 جزء)',
    sectionHint: '8 إلى 12 جزءاً شاملاً',
    instruction:
      'قسّم الموضوع إلى 8–12 جزءاً فرعياً تغطي الموضوع بعمق مع مقارنات وأمثلة متقدمة وأخطاء شائعة وتطبيقات.',
  },
];

export const TOPIC_AI_MODE_META: Record<
  TopicAiMode,
  { label: string; shortLabel: string; description: string }
> = {
  generate_topic: {
    label: 'تجهيز موضوع مذاكرة كامل من Gemini',
    shortLabel: 'موضوع كامل بأجزائه',
    description:
      'اكتب الموضوع اللي عايز تذاكره، وانسخ البرومبت لـ Gemini (أو الصق أي رد جاهز من Gemini مباشرة وهيتقسم أوتوماتيك لأجزاء فرعية!).',
  },
  add_section: {
    label: 'إضافة أجزاء فرعية جديدة من Gemini',
    shortLabel: 'إضافة جزء فرعي',
    description:
      'ولّد جزء فرعي جديد (أو عدة أجزاء) داخل هذا الموضوع، أو الصق رد Gemini العادي مباشرة.',
  },
  deep_dive_section: {
    label: 'تعمّق في الجزء ده مع Gemini',
    shortLabel: 'تعمّق في الجزء الحالي',
    description:
      'اطلب من Gemini شرح أعمق وأمثلة إضافية على الجزء الفرعي الحالي وألحقه مباشرة أو احفظه كجزء جديد.',
  },
};

const TOPIC_JSON_SCHEMA_EXAMPLES: Record<TopicAiMode, string> = {
  generate_topic: `{
  "title": "عنوان واضح للموضوع الرئيسي",
  "description": "وصف قصير في سطرين يوضح إيه اللي هنتعلمه من الموضوع ده.",
  "category": "تقنية وبرمجة",
  "tags": ["وسم1", "وسم2"],
  "sections": [
    {
      "title": "1. البداية والفكرة الأساسية",
      "tldr": "الزتونة في سطرين: تفهم الفكرة الأساسية في 15 ثانية.",
      "blocks": [
        { "type": "heading", "level": 2, "text": "يعني إيه المفهوم ده ببساطة؟" },
        { "type": "paragraph", "text": "شرح بالعامية المصرية المنظمة مع **كلمات مفتاحية بارزة** والمصطلح بالإنجليزية (Key Term).", "highlight": "yellow" },
        { "type": "callout", "variant": "example", "title": "مثال عملي سريع", "text": "مثال من الواقع يقرب الفكرة فوراً." },
        {
          "type": "table",
          "headers": ["الطريقة", "امتى تستخدمها", "الميزة"],
          "rows": [["الخيار الأول", "للمبتدئين", "بسيط وسريع"]]
        },
        { "type": "bulletList", "items": ["نقطة عملية 1", "نقطة عملية 2"] }
      ],
      "keyTakeaways": [
        "أهم خلاصة عملية لازم تثبت في دماغك من الجزء ده",
        "قاعدة ذهبية تطبقها على طول"
      ],
      "quickCheck": [
        {
          "question": "سؤال سريع يختبر فهمك للجزء ده؟",
          "answer": "إجابة واضحة ومباشرة في سطرين."
        }
      ]
    }
  ]
}`,
  add_section: `{
  "title": "عنوان الجزء الفرعي الجديد",
  "tldr": "ملخص سريع في سطرين لأهم ما في الجزء.",
  "blocks": [
    { "type": "heading", "level": 2, "text": "الشرح العملي" },
    { "type": "paragraph", "text": "شرح واضح بالعامية المصرية مع **تأكيد الأفكار الأساسية** والمصطلح (English Term).", "highlight": "blue" },
    { "type": "callout", "variant": "takeaway", "title": "الخلاصة", "text": "القاعدة الأهم هنا." }
  ],
  "keyTakeaways": ["خلاصة 1", "خلاصة 2"],
  "quickCheck": [
    { "question": "سؤال تأكيد فهم؟", "answer": "الإجابة المختصرة." }
  ]
}`,
  deep_dive_section: `{
  "title": "تعمّق: نفس عنوان الجزء أو زاوية إضافية",
  "tldr": "إيه الإضافة العميقة أو الأمثلة الجديدة اللي هنا.",
  "blocks": [
    { "type": "heading", "level": 2, "text": "تفاصيل متقدمة وأمثلة واقعية" },
    { "type": "paragraph", "text": "شرح عميق بالأمثلة مع تجنب الأخطاء الشائعة.", "highlight": "yellow" },
    { "type": "callout", "variant": "warning", "title": "غلط شائع خلي بالك منه", "text": "تنبيه مهم يفرق معاك في التطبيق." }
  ],
  "keyTakeaways": ["تفصيلة متقدمة مهمة"],
  "quickCheck": [
    { "question": "تطبيق عملي سريع؟", "answer": "طريقة الحل الصح." }
  ]
}`,
};

export const DEFAULT_TOPIC_MASTER_PROMPT = `أنت معلّم ومساعد مذاكرة خبير بتشرح المواضيع بطريقة **العامية المصرية المنظمة والواضحة** (سهلة وممتعة ومن غير حشو)، مع الحفاظ على المصطلحات العلمية والتقنية الإنجليزية بين قوسين زي (Pivot Table) أو (Indexing).

## مهمتك
ساعدني أذاكر الموضوع اللي تحت وحوّله إلى **محتوى مذاكرة منظم بـ JSON سليم 100%** عشان أنسخه وأحطه مباشرة في قسم «مواضيع المذاكرة» في التطبيق بتاعي.

## قواعد التنظيم والشرح
1. **تقسيم ذكي:** {{DEPTH_INSTRUCTION}}
2. **لكل جزء فرعي اكتب:**
   - \`tldr\`: الزتونة في سطرين عشان أراجعها في 10 ثواني.
   - \`blocks\`: شرح سلس متقسم بعناوين (\`heading\`), فقرات (\`paragraph\` مع \`**كلمات بارزة**\` و\`highlight\` عند الحاجة: \`yellow\` للفكرة الأساسية، \`green\` للأرقام، \`blue\` للتعريفات، \`rose\` للتنبيهات)، صناديق (\`callout\`: \`takeaway\`, \`example\`, \`warning\`, \`info\`), قوائم (\`bulletList\`/\`orderedList\`), جداول مقارنة (\`table\`), أكواد (\`code\`) لو الموضوع تقني، أو معادلات (\`formula\` بـ LaTeX باستخدام \`\\\\frac\`).
   - \`keyTakeaways\`: 2–4 خلاصات عملية سريعة.
   - \`quickCheck\`: 1–2 سؤال وإجابة سريعة للتأكد من الفهم.

## الصيغة الصارمة للـ JSON
رجّعلي **كود JSON فقط** داخل \`\`\`json ... \`\`\` بدون أي كلام قبله أو بعده وبدون trailing commas:
\`\`\`json
{{SCHEMA_EXAMPLE}}
\`\`\`

## سياق المذاكرة:
- الموضوع الرئيسي: {{TOPIC_TITLE}}
- الجزء الحالي (إن وُجد): {{SECTION_TITLE}}

## الموضوع أو الملاحظات أو الأسئلة المطلوب مذاكرتها:
"""
{{RAW_TEXT}}
"""`;

function storageKey(mode: TopicAiMode): string {
  return `research_study_topic_prompt_v1_${mode}`;
}

export function loadSavedTopicPrompt(mode: TopicAiMode): {
  template: string;
  isCustom: boolean;
} {
  if (typeof window === 'undefined') {
    return { template: DEFAULT_TOPIC_MASTER_PROMPT, isCustom: false };
  }
  try {
    const saved = window.localStorage.getItem(storageKey(mode));
    if (saved && saved.trim()) {
      return {
        template: saved,
        isCustom: saved.trim() !== DEFAULT_TOPIC_MASTER_PROMPT.trim(),
      };
    }
  } catch {
    // Ignore storage limits
  }
  return { template: DEFAULT_TOPIC_MASTER_PROMPT, isCustom: false };
}

export function saveTopicPrompt(mode: TopicAiMode, template: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (template.trim() === DEFAULT_TOPIC_MASTER_PROMPT.trim()) {
      window.localStorage.removeItem(storageKey(mode));
    } else {
      window.localStorage.setItem(storageKey(mode), template);
    }
  } catch {
    // Ignore storage limits
  }
}

export function resetSavedTopicPrompt(mode: TopicAiMode): string {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(storageKey(mode));
    } catch {
      // Ignore
    }
  }
  return DEFAULT_TOPIC_MASTER_PROMPT;
}

export function compileTopicMasterPrompt(params: {
  template: string;
  mode: TopicAiMode;
  depth: TopicDepthKey;
  topicTitle?: string;
  sectionTitle?: string;
  rawText: string;
}): string {
  const depthObj =
    TOPIC_DEPTH_OPTIONS.find((d) => d.key === params.depth) ??
    TOPIC_DEPTH_OPTIONS[1];

  const depthInstruction =
    params.mode === 'generate_topic'
      ? depthObj.instruction
      : params.mode === 'deep_dive_section'
      ? 'تعمّق في هذا الجزء الفرعي بأمثلة عملية حقيقية، حالات تطبيقية، وتنبيه على الأخطاء الشائعة.'
      : 'اشرح هذا الجزء الفرعي بشكل مرتب وعملي يمكن قراءته في 3–5 دقائق.';

  const rawSection =
    params.rawText.trim() ||
    '[اكتب هنا الموضوع اللي عايز تذاكره أو السؤال اللي بتبحث عنه]';

  let out = params.template || DEFAULT_TOPIC_MASTER_PROMPT;
  out = out.replaceAll('{{DEPTH_INSTRUCTION}}', depthInstruction);
  out = out.replaceAll('{{SCHEMA_EXAMPLE}}', TOPIC_JSON_SCHEMA_EXAMPLES[params.mode]);
  out = out.replaceAll(
    '{{TOPIC_TITLE}}',
    params.topicTitle?.trim() || 'موضوع مذاكرة جديد'
  );
  out = out.replaceAll(
    '{{SECTION_TITLE}}',
    params.sectionTitle?.trim() || 'غير محدد'
  );
  out = out.includes('{{RAW_TEXT}}')
    ? out.replaceAll('{{RAW_TEXT}}', rawSection)
    : `${out}\n\n## الموضوع:\n"""\n${rawSection}\n"""`;

  return out.trim();
}
