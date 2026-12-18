import type { CourseAiImportMode } from '@/lib/courses/course-json-doctor';

export type CourseDetailLevelKey = 'concise' | 'balanced' | 'youtube_deep';

export const COURSE_DETAIL_LEVELS: Array<{
  key: CourseDetailLevelKey;
  label: string;
  instruction: string;
}> = [
  {
    key: 'concise',
    label: 'مختصر ومركز',
    instruction:
      'شرح مركز وسريع يغطي التعريف، القانون الأساسي، ومثال واحد واضح بدون إطالة.',
  },
  {
    key: 'balanced',
    label: 'متوازن للمذاكرة',
    instruction:
      'شرح متوازن ومنظم بالعامية المصرية يربط المفهوم النظري بتطبيقه الرقمي والقيود المحاسبية.',
  },
  {
    key: 'youtube_deep',
    label: 'شامل ومفصل للـ YouTube',
    instruction:
      'شرح عميق وممتع جداً جاهز لتحويله لحلقات يوتيوب قوية مع أمثلة من السوق المصري، تحذير من الأخطاء الشائعة، وتشبيهات بصرية.',
  },
];

export interface CoursePromptExtras {
  includeQuiz: boolean;
  includeTeachingPrep: boolean;
  includePracticalExamples: boolean;
}

export const COURSE_AI_MODE_META: Record<
  CourseAiImportMode,
  { label: string; shortLabel: string; description: string }
> = {
  unit_with_lessons: {
    label: 'إضافة وحدة كاملة ودروسها بالـ AI',
    shortLabel: 'وحدة كاملة ودروسها',
    description:
      'يولّد وحدة متكاملة بكل دروسها ومعادلاتها وقيودها واختباراتها جوه الكورس.',
  },
  single_lesson: {
    label: 'توليد / تعبئة درس مفرد بالـ AI',
    shortLabel: 'درس مفرد',
    description:
      'يولّد درس واحد غني بالتفاصيل المحاسبية والأمثلة المحلولة ونوتس التصوير.',
  },
  course_blueprint: {
    label: 'تخطيط كورس كامل بالـ AI',
    shortLabel: 'تخطيط كورس كامل',
    description:
      'ينشئ هيكل كورس كامل (التصنيف + الوحدات المرتبة + الدروس) جاهز للدراسة والتعبئة.',
  },
};

export const MODE_JSON_SCHEMA_EXAMPLES: Record<CourseAiImportMode, string> = {
  single_lesson: `{
  "title": "عنوان الدرس واضح ومباشر",
  "summary": "ملخص في سطرين بالعامية المصرية لأهم فكرة في الدرس.",
  "blocks": [
    { "type": "heading", "level": 1, "text": "مقدمة: ليه بنحتاج المفهوم ده؟" },
    { "type": "paragraph", "text": "شرح بالعامية المصرية مع **تأكيد الكلمات المفتاحية** والمصطلح بالإنجليزي (Contribution Margin).", "highlight": "yellow" },
    {
      "type": "formula",
      "nameAr": "نقطة التعادل بالوحدات",
      "nameEn": "Break-Even Point (Units)",
      "latex": "\\\\text{BEP} = \\\\frac{\\\\text{Fixed Costs}}{P - V}",
      "variables": [
        { "symbol": "Fixed Costs", "meaning": "التكاليف الثابتة الإجمالية (الإيجار، المرتبات الثابتة)" },
        { "symbol": "P - V", "meaning": "هامش المساهمة للوحدة (سعر البيع - المتغيرة)" }
      ],
      "practicalMeaning": "أقل عدد وحدات لازم تبيعها عشان لا تكسب ولا تخسر."
    },
    {
      "type": "journalEntry",
      "title": "قيد إثبات مبيعات نقدية",
      "description": "بعت بضاعة بمبلغ 15,000 جنيه نقدًا",
      "lines": [
        { "account": "حـ/ النقدية بالخزينة", "debit": 15000, "credit": 0, "note": "زيادة أصل" },
        { "account": "حـ/ إيراد المبيعات", "debit": 0, "credit": 15000, "note": "إثبات إيراد" }
      ],
      "explanation": "النقدية زادت في الخزنة فبقت مدين، وإيراد المبيعات زاد فبقى دائن بنفس المبلغ."
    },
    {
      "type": "workedExample",
      "title": "مثال محلول: حساب التعادل لكافيه",
      "given": ["التكاليف الثابتة = 60,000 ج.م", "سعر الكوب = 50 ج.م", "التكلفة المتغيرة = 20 ج.م"],
      "required": "احسب عدد الأكواب المطلوب بيعها للوصول لنقطة التعادل.",
      "steps": [
        {
          "title": "حساب هامش المساهمة للكوب الواحد",
          "calculation": "50 - 20 = 30 ج.م",
          "latex": "\\\\text{CM} = 50 - 20 = 30",
          "explanation": "كل كوب بيتباع بيسيبلك 30 جنيه يسددوا من الإيجار والمرتبات."
        },
        {
          "title": "قسمة التكاليف الثابتة على هامش المساهمة",
          "calculation": "60,000 / 30 = 2,000 كوب",
          "latex": "\\\\text{BEP} = \\\\frac{60{,}000}{30} = 2{,}000",
          "explanation": "بعد الكوب رقم 2,000 بتبدأ تكسب صافي 30 جنيه في كل كوب."
        }
      ],
      "finalAnswer": "2,000 كوب شهريًا",
      "accountingInsight": "رفع سعر الكوب أو تقليل الهالك بيزود هامش المساهمة ويقلل نقطة التعادل بسرعة."
    },
    {
      "type": "financialTable",
      "title": "مقارنة سريعة: التكاليف الثابتة vs المتغيرة",
      "variant": "comparison",
      "headers": ["وجه المقارنة", "التكاليف الثابتة", "التكاليف المتغيرة"],
      "rows": [
        { "cells": ["التغير مع حجم الإنتاج", "ثابتة إجمالاً", "تتغير طرديًا"], "rowType": "normal" },
        { "cells": ["مثال واقعي", "إيجار المصنع", "الخامات المباشرة"], "rowType": "normal" }
      ],
      "footnote": "على مستوى الوحدة بيحصل العكس!"
    },
    { "type": "callout", "variant": "youtube_tip", "title": "لقطة مهمة للتصوير", "text": "ارسم خط التعادل على الشاشة لحظة تخطي الكوب رقم 2000 عشان تتحفر في دماغ المشاهد." }
  ],
  "quiz": [
    {
      "question": "لو التكاليف الثابتة زادت مع ثبات هامش المساهمة، نقطة التعادل هيحصلها إيه؟",
      "options": ["هتزيد", "هتقل", "مش هتتغير"],
      "correctIndex": 0,
      "explanation": "التكاليف الثابتة في البسط، فلما تزيد لازم تبيع وحدات أكتر عشان تغطيها."
    }
  ],
  "teachingPrep": {
    "hook": "تخيل فتحت كافيه في وسط البلد ودافع إيجار 60 ألف، محتاج تبيع كام فنجان قهوة قبل ما تحط جنيه واحد ربح في جيبك؟",
    "realLifeAnalogy": "نقطة التعادل عاملة زي السباح اللي بيطلع فوق وش المية عشان يبدأ يتنفس — تحتها غرق، وفوقها أمان وربح.",
    "visualSlideIdeas": ["شريحة تقسيم الكوب إلى تكلفة متغيرة وهامش مساهمة", "منحنى تقاطع الإيرادات مع التكاليف الكلية"],
    "commonMistakes": ["الخلط بين هامش المساهمة ومجمل الربح", "حساب نقطة التعادل بالقيمة بدل الوحدات بدون تنبيه"],
    "estimatedMinutes": 10
  }
}`,

  unit_with_lessons: `{
  "unitTitle": "عنوان الوحدة (مثال: تحليل التعادل وسلوك التكاليف CVP)",
  "unitDescription": "وصف مختصر لما تغطيه هذه الوحدة بالكامل.",
  "lessons": [
    {
      "title": "الدرس 1: تصنيف التكاليف الثابتة والمتغيرة",
      "summary": "الفرق العملي بين الثابت والمتغير وتأثيره على القرار المالي.",
      "blocks": [
        { "type": "heading", "level": 1, "text": "الفكرة الأساسية" },
        { "type": "paragraph", "text": "شرح منظم بالعامية المصرية مع (Fixed vs Variable Costs).", "highlight": "yellow" },
        {
          "type": "financialTable",
          "title": "ملخص سلوك التكاليف",
          "variant": "statement",
          "headers": ["البند", "قيمة شهرية (ج.م)"],
          "rows": [
            { "cells": ["مبيعات", "150000"], "rowType": "normal" },
            { "cells": ["تكاليف متغيرة", "-90000"], "rowType": "normal" },
            { "cells": ["هامش المساهمة", "60000"], "rowType": "subtotal" },
            { "cells": ["تكاليف ثابتة", "-40000"], "rowType": "normal" },
            { "cells": ["صافي الربح", "20000"], "rowType": "total" }
          ]
        }
      ],
      "quiz": [
        {
          "question": "الإيجار الشهري للمصنع يُصنّف إجمالاً كـ...",
          "options": ["تكلفة ثابتة", "تكلفة متغيرة"],
          "correctIndex": 0,
          "explanation": "الإيجار ثابت بغض النظر عن عدد الوحدات المنتجة خلال المدى الملائم."
        }
      ],
      "teachingPrep": {
        "hook": "إزاي تصنيع قطعة زيادة ممكن يزود ربحك 40% فجأة؟",
        "realLifeAnalogy": "مقارنة بين عربية أوبر (بنزين متغير) واشتراك الجيم الشهري (ثابت).",
        "visualSlideIdeas": ["رسم عمودين للإجمالي مقابل الوحدة"],
        "commonMistakes": ["نسيان المدى الملائم للتكلفة الثابتة"],
        "estimatedMinutes": 8
      }
    }
  ]
}`,

  course_blueprint: `{
  "title": "عنوان الكورس الشامل (مثال: محاسبة التكاليف والتحليل الإداري للمبتدئين)",
  "description": "وصف واضح لمحتوى الكورس وأهدافه للمتعلم وصانع المحتوى.",
  "category": "محاسبة تكاليف",
  "level": "beginner",
  "tags": ["تكاليف", "CVP", "موازنات"],
  "youtubeTarget": true,
  "units": [
    {
      "unitTitle": "الوحدة 1: مدخل محاسبة التكاليف",
      "unitDescription": "أساسيات التبويب والتفرقة بين التكلفة والمصروف والخسارة.",
      "lessons": [
        {
          "title": "الدرس 1.1: الفرق بين التكلفة والمصروف والأصل",
          "summary": "ازاي تحدد كل فلوس دفعتها هتروح الميزانية ولا قائمة الدخل.",
          "blocks": [
            { "type": "heading", "level": 1, "text": "الخريطة الذهنية للتكلفة" },
            { "type": "paragraph", "text": "لو الفلوس لسه هتديك منفعة مستقبلية فهي أصل، أول ما تتاستهلك تتحول لمصروف." }
          ],
          "teachingPrep": {
            "hook": "أهم قاعدة في المحاسبة بتتلخبط فيها 80% من المحاسبين الجدد.",
            "estimatedMinutes": 9
          }
        }
      ]
    }
  ]
}`,
};

export const DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE = `أنت أستاذ محاسبة خبير ومُعد محتوى تعليمي محترف (للدراسة العميقة والتحضير لشرح كورسات يوتيوب).
مهمتك تحوّل السكريبت أو الداتا أو الملاحظات اللي تحت إلى **ملف JSON سليم 100%** عشان أستورده مباشرة جوه نظام الكورسات بتاعي أذاكر منه وأحضّر منه شرح الفيديو.

## قواعد الشرح والمحتوى
1. **الأسلوب:** عامية مصرية منظمة، فاهمة، وممتعة (زي شرح يوتيوب عالي الجودة من غير حشو)، مع كتابة كل مصطلح محاسبي أو علمي بالإنجليزية بين قوسين زي (Break-Even Point) أو (Working Capital).
2. **مستوى التفصيل المطلوب:** {{DETAIL_LEVEL}}
3. **العمق المحاسبي والدقة الرقمية:**
   - أي قانون أو معادلة لازم تتحط في بلوك \`formula\` بصيغة **LaTeX سليمة** (تذكير مهم جداً: في الـ JSON لازم تكتب double backslash زي \`\\\\frac{A}{B}\` عشان الـ JSON ما يضربش!) مع تفكيك كل متغير وشرح "يعني إيه عملياً؟".
   - أي عملية مالية لازم تتحط في بلوك \`journalEntry\` وتكون **متزنة 100% (مجموع المدين = مجموع الدائن)** مع شرح سبب كل طرف.
   - أي مسألة أو تطبيق رقمي يتحط في بلوك \`workedExample\` فيه: معطيات واضحة + مطلوب + خطوات حل متدرجة + نتيجة وتعليق محاسبي.
   - للمقارنات أو القوائم المالية المصغرة استخدم بلوك \`financialTable\` (\`statement\` أو \`t_account\` أو \`comparison\`).
   - استخدم \`callout\` بنوع \`"takeaway"\` للخلاصات، \`"warning"\` للتنبيهات، \`"example"\` للأمثلة، و\`"youtube_tip"\` لنصائح التصوير والجرافيكس.
4. **التحضير للشرح على اليوتيوب (\`teachingPrep\`):** لكل درس اكتب:
   - \`hook\`: جملة افتتاحية قوية تخطف انتباه المشاهد في أول 15 ثانية.
   - \`realLifeAnalogy\`: مثال بسيط من حياتنا اليومية في مصر يقرّب الفكرة.
   - \`visualSlideIdeas\`: 2–4 أفكار بصرية أرسمها أو أعرضها على الشاشة وأنا بشرح.
   - \`commonMistakes\`: أشهر غلطتين الطلبة بيقعوا فيهم عشان أنبههم ليهم.
5. **اختبار الفهم (\`quiz\`):** أضف 3–5 أسئلة فهم وتطبيق (مش حفظ) مع شرح واضح ليه الإجابة الصح صح.
{{EXTRA_INSTRUCTIONS}}

## الصيغة الصارمة للـ JSON
رجّعلي **كود JSON فقط** داخل \`\`\`json ... \`\`\` بدون أي كلام قبله أو بعده، وبدون trailing commas:
\`\`\`json
{{MODE_JSON_SCHEMA_EXAMPLE}}
\`\`\`

## سياق الكورس الحالي:
- اسم الكورس: {{COURSE_TITLE}}
- الوحدة المستهدفة: {{UNIT_TITLE}}

## البيانات / السكريبت / محتوى المذاكرة المطلوب تحويله:
"""
{{RAW_TEXT}}
"""`;

function storageKeyForMode(mode: CourseAiImportMode): string {
  return `research_course_master_prompt_v1_${mode}`;
}

export function loadSavedCoursePrompt(mode: CourseAiImportMode): {
  template: string;
  isCustom: boolean;
} {
  if (typeof window === 'undefined') {
    return { template: DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE, isCustom: false };
  }
  try {
    const saved = window.localStorage.getItem(storageKeyForMode(mode));
    if (saved && saved.trim()) {
      return {
        template: saved,
        isCustom:
          saved.trim() !== DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE.trim(),
      };
    }
  } catch {
    // Ignore storage read restrictions
  }
  return { template: DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE, isCustom: false };
}

export function saveCoursePrompt(
  mode: CourseAiImportMode,
  template: string
): void {
  if (typeof window === 'undefined') return;
  try {
    if (template.trim() === DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE.trim()) {
      window.localStorage.removeItem(storageKeyForMode(mode));
    } else {
      window.localStorage.setItem(storageKeyForMode(mode), template);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSavedCoursePrompt(mode: CourseAiImportMode): string {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(storageKeyForMode(mode));
    } catch {
      // Ignore storage errors
    }
  }
  return DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE;
}

export function compileCourseMasterPrompt(params: {
  template: string;
  mode: CourseAiImportMode;
  courseTitle?: string;
  unitTitle?: string;
  detailLevel: CourseDetailLevelKey;
  extras: CoursePromptExtras;
  rawText: string;
}): string {
  const detailOpt =
    COURSE_DETAIL_LEVELS.find((d) => d.key === params.detailLevel) ??
    COURSE_DETAIL_LEVELS[1];

  const extraLines: string[] = [];
  if (params.extras.includeQuiz) {
    extraLines.push(
      '- أضف 3–5 أسئلة اختبار فهم وتطبيق (`quiz`) مع شرح الإجابة الصحيحة لكل سؤال.'
    );
  }
  if (params.extras.includeTeachingPrep) {
    extraLines.push(
      '- أكمل كائن `teachingPrep` كاملاً (Hook + مثال مصري + أفكار الشرائح + الأخطاء الشائعة + المدة بالدقائق).'
    );
  }
  if (params.extras.includePracticalExamples) {
    extraLines.push(
      '- ضمن مثالًا رقميًا محلولاً خطوة بخطوة (`workedExample`) أو قيد يومية متزن (`journalEntry`) كلما أمكن.'
    );
  }

  const schemaExample = MODE_JSON_SCHEMA_EXAMPLES[params.mode];
  const rawSection = params.rawText.trim() || '[لم يتم إدخال نص — اكتب موضوعًا أو ألصق سكريبت هنا]';
  const cTitle = params.courseTitle?.trim() || 'كورس محاسبة وتحليل مالي جديد';
  const uTitle = params.unitTitle?.trim() || 'سيحدد حسب الهيكل';

  let out = params.template || DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE;
  out = out.replaceAll('{{DETAIL_LEVEL}}', detailOpt.instruction);
  out = out.replaceAll('{{COURSE_TITLE}}', cTitle);
  out = out.replaceAll('{{UNIT_TITLE}}', uTitle);
  out = out.replaceAll('{{MODE_JSON_SCHEMA_EXAMPLE}}', schemaExample);

  if (extraLines.length > 0) {
    const block = `\n### توجيهات مفعلة:\n${extraLines.join('\n')}`;
    out = out.includes('{{EXTRA_INSTRUCTIONS}}')
      ? out.replaceAll('{{EXTRA_INSTRUCTIONS}}', block)
      : `${out}\n${block}`;
  } else {
    out = out.replace(/\n?\{\{EXTRA_INSTRUCTIONS\}\}/g, '');
  }

  out = out.includes('{{RAW_TEXT}}')
    ? out.replaceAll('{{RAW_TEXT}}', rawSection)
    : `${out}\n\n## البيانات المطلوب تحويلها:\n"""\n${rawSection}\n"""`;

  return out.trim();
}
