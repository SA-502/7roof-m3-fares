import { QuestionCategory, TriviaQuestion } from '../types/game';

export const ARABIC_LETTERS = [
  'أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ',
  'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص',
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق',
  'ك', 'ل', 'م', 'ن', 'هـ', 'و', 'ي',
] as const;

export const CATEGORIES: Array<{ id: QuestionCategory; label: string }> = [
  { id: 'all', label: 'جميع التصنيفات' },
  { id: 'saudi', label: 'السعودية والخليج' },
  { id: 'general', label: 'ثقافة عامة' },
  { id: 'geography', label: 'تاريخ وجغرافيا' },
  { id: 'religion', label: 'دين وسيرة' },
  { id: 'sports', label: 'رياضة' },
  { id: 'science', label: 'علوم وطبيعة' },
  { id: 'riddles', label: 'ألغاز وفوازير' },
];

const CATEGORY_MAP: Record<Exclude<QuestionCategory, 'all'>, string> = {
  saudi: 'السعودية والخليج',
  general: 'ثقافة عامة',
  geography: 'تاريخ وجغرافيا',
  religion: 'دين وسيرة',
  sports: 'رياضة',
  science: 'علوم وطبيعة',
  riddles: 'ألغاز وفوازير',
};

interface RawQuestion {
  letter: string;
  question: string;
  answer: string;
  wrongChoices: [string, string, string];
  hint: string;
  category: Exclude<QuestionCategory, 'all'>;
}

const RAW_QUESTIONS: RawQuestion[] = [
  // ===================== حرف أ =====================
  {
    letter: 'أ',
    question: 'مدينة سعودية عروس الجبل وتقع في منطقة عسير وتشتهر بجوها البارد صيفاً؟',
    answer: 'أبها',
    wrongChoices: ['أملج', 'أحد رفيدة', 'أبو عريش'],
    hint: 'تقع في جنوب المملكة العربية السعودية بالقرب من جبل السودة.',
    category: 'saudi',
  },
  {
    letter: 'أ',
    question: 'أكبر قارة في العالم من حيث المساحة وعدد السكان؟',
    answer: 'آسيا',
    wrongChoices: ['أفريقيا', 'أوروبا', 'أستراليا'],
    hint: 'تقع فيها المملكة العربية السعودية والصين والهند.',
    category: 'geography',
  },
  {
    letter: 'أ',
    question: 'الغاز الذي نتنفسه لنبقى أحياء ويشكّل نحو 21% من الهواء؟',
    answer: 'أكسجين',
    wrongChoices: ['أرجون', 'أوزون', 'أمونيا'],
    hint: 'رمزه الكيميائي O2 ولا يمكن للكائنات الحية العيش بدونه.',
    category: 'science',
  },
  {
    letter: 'أ',
    question: 'أول الخلفاء الراشدين وأقرب أصحاب النبي محمد ﷺ إليه؟',
    answer: 'أبو بكر الصديق',
    wrongChoices: ['أبو عبيدة', 'أبو هريرة', 'أبو ذر'],
    hint: 'لُقّب بالصديق ورافق النبي في الهجرة.',
    category: 'religion',
  },
  {
    letter: 'أ',
    question: 'حيوان مفترس يُلقّب بملك الغابة؟',
    answer: 'أسد',
    wrongChoices: ['أرنب', 'أفعى', 'أخطبوط'],
    hint: 'يُعرف بصوته الجهوري الذي يسمى الزئير.',
    category: 'general',
  },

  // ===================== حرف ب =====================
  {
    letter: 'ب',
    question: 'مملكة خليجية تتكون من أرخبيل جزر وعاصمتها المنامة؟',
    answer: 'البحرين',
    wrongChoices: ['البصرة', 'بريدة', 'الباحة'],
    hint: 'يربطها بالسعودية جسر الملك فهد.',
    category: 'saudi',
  },
  {
    letter: 'ب',
    question: 'أول غزوة كبرى في الإسلام وقعت في السنة الثانية للهجرة؟',
    answer: 'بدر',
    wrongChoices: ['بني قريظة', 'بني المصطلق', 'بؤاط'],
    hint: 'تُسمى يوم الفرقان ووقعت في شهر رمضان.',
    category: 'religion',
  },
  {
    letter: 'ب',
    question: 'الدولة التي حققت كأس العالم لكرة القدم خمس مرات كأكثر منتخب تتويجاً؟',
    answer: 'البرازيل',
    wrongChoices: ['البرتغال', 'بلجيكا', 'بولندا'],
    hint: 'منتخب السامبا الشهير بقميصه الأصفر.',
    category: 'sports',
  },
  {
    letter: 'ب',
    question: 'طائر ليلي بعينين كبيرتين يستطيع أن يدير رأسه بزاوية واسعة جداً؟',
    answer: 'بومة',
    wrongChoices: ['ببغاء', 'بطريق', 'بجعة'],
    hint: 'ينشط في الليل ويصطاد الفئران بصمت.',
    category: 'science',
  },
  {
    letter: 'ب',
    question: 'مدينة سعودية هي العاصمة الإدارية لمنطقة القصيم وتشتهر بالتمور؟',
    answer: 'بريدة',
    wrongChoices: ['بيشة', 'بلجرشي', 'بقيق'],
    hint: 'تستضيف أكبر مهرجان للتمور في العالم.',
    category: 'saudi',
  },

  // ===================== حرف ت =====================
  {
    letter: 'ت',
    question: 'منطقة سعودية تقع في الشمال الغربي وتضم مشروع نيوم؟',
    answer: 'تبوك',
    wrongChoices: ['تيماء', 'تربة', 'تثليث'],
    hint: 'تُلقب ببوابة الشمال ويزورها الثلج شتاءً في جبل اللوز.',
    category: 'saudi',
  },
  {
    letter: 'ت',
    question: 'ثمرة مباركة تشتهر بها المملكة العربية السعودية وتُقدم مع القهوة العربية؟',
    answer: 'تمر',
    wrongChoices: ['تين', 'تفاح', 'توت'],
    hint: 'يُقطف من أشجار النخيل.',
    category: 'general',
  },
  {
    letter: 'ت',
    question: 'رياضة تُلعب بمضرب وكرة صفراء صغيرة على ملاعب عشبية أو ترابية؟',
    answer: 'تنس',
    wrongChoices: ['تجديف', 'تزلج', 'تايكوندو'],
    hint: 'من أشهر بطولاتها ويمبلدون ورولان غاروس.',
    category: 'sports',
  },
  {
    letter: 'ت',
    question: 'آلة فلكية تُستخدم لرصد الكواكب والنجوم البعيدة في الفضاء؟',
    answer: 'تلسكوب',
    wrongChoices: ['ترمومتر', 'توربين', 'ترانزستور'],
    hint: 'من أشهرها تلسكوب جيمس ويب وهابل.',
    category: 'science',
  },
  {
    letter: 'ت',
    question: 'دولة عربية مغاربية عاصمتها تحمل نفس اسمها وتشتهر بمدينة قرطاج؟',
    answer: 'تونس',
    wrongChoices: ['تركيا', 'تنزانيا', 'تايلاند'],
    hint: 'تُعرف باسم الخضراء.',
    category: 'geography',
  },

  // ===================== حرف ث =====================
  {
    letter: 'ث',
    question: 'حيوان يُضرب به المثل في المكر والدهاء في القصص العربية؟',
    answer: 'ثعلب',
    wrongChoices: ['ثور', 'ثعبان', 'ثديي'],
    hint: 'لونه برتقالي محمر وله ذيل كثيف.',
    category: 'general',
  },
  {
    letter: 'ث',
    question: 'الغار الذي اختبأ فيه النبي ﷺ وأبو بكر الصديق أثناء الهجرة إلى المدينة؟',
    answer: 'ثور',
    wrongChoices: ['ثبير', 'ثقيف', 'ثمود'],
    hint: 'يقع في جبل جنوب مكة المكرمة.',
    category: 'religion',
  },
  {
    letter: 'ث',
    question: 'جهاز منزلي أساسي يحفظ الأطعمة والمشروبات باردة وطازجة؟',
    answer: 'ثلاجة',
    wrongChoices: ['ثريا', 'ثوب', 'ثقالة'],
    hint: 'توجد في كل مطبخ.',
    category: 'general',
  },
  {
    letter: 'ث',
    question: 'اللباس السعودي التقليدي الأبيض الذي يرتديه الرجال في المملكة والخليج؟',
    answer: 'ثوب',
    wrongChoices: ['ثريا', 'ثمر', 'ثقل'],
    hint: 'يُلبس مع الشماغ أو الغترة والعقال.',
    category: 'saudi',
  },
  {
    letter: 'ث',
    question: 'وحدة قياس زمنية تساوي جزءاً من ستين جزءاً من الدقيقة؟',
    answer: 'ثانية',
    wrongChoices: ['ثلاثة', 'ثمن', 'ثلث'],
    hint: 'أصغر وحدة رئيسية على عقارب الساعة.',
    category: 'science',
  },

  // ===================== حرف ج =====================
  {
    letter: 'ج',
    question: 'مدينة سعودية ساحلية تُلقب بعروس البحر الأحمر وبوابة الحرمين؟',
    answer: 'جدة',
    wrongChoices: ['جازان', 'الجبيل', 'الجوف'],
    hint: 'تضم نافورة الملك فهد الأطول في العالم.',
    category: 'saudi',
  },
  {
    letter: 'ج',
    question: 'سفينة الصحراء الحيوان الذي يتحمل العطش لأيام طويلة؟',
    answer: 'جمل',
    wrongChoices: ['جاموس', 'جراد', 'جربوع'],
    hint: 'يمتلك سناماً على ظهره ويُعد رمزاً للتراث العربي.',
    category: 'general',
  },
  {
    letter: 'ج',
    question: 'أكبر دولة عربية من حيث المساحة وتُلقب ببلد المليون شهيد؟',
    answer: 'الجزائر',
    wrongChoices: ['جيبوتي', 'جزر القمر', 'جورجيا'],
    hint: 'تقع في شمال أفريقيا بين المغرب وتونس.',
    category: 'geography',
  },
  {
    letter: 'ج',
    question: 'قوة فيزيائية تجذب الأجسام نحو مركز الأرض واكتشف قوانينها نيوتن؟',
    answer: 'جاذبية',
    wrongChoices: ['جزيء', 'جينات', 'جلد'],
    hint: 'السبب في سقوط التفاحة نحو الأسفل.',
    category: 'science',
  },
  {
    letter: 'ج',
    question: 'رياضة قتالية يابانية أولمبية تعتمد على الرمي والتوازن دون لكمات؟',
    answer: 'جودو',
    wrongChoices: ['جمباز', 'جري', 'جولف'],
    hint: 'يرتدي لاعبوها بدلة بيضاء وحزاماً ملوناً.',
    category: 'sports',
  },

  // ===================== حرف ح =====================
  {
    letter: 'ح',
    question: 'مدينة سعودية شمال المملكة تشتهر بكرم حاتم الطائي وجبلي أجا وسلمى؟',
    answer: 'حائل',
    wrongChoices: ['حفر الباطن', 'حقل', 'حوطة بني تميم'],
    hint: 'تُعرف بعروس الشمال.',
    category: 'saudi',
  },
  {
    letter: 'ح',
    question: 'الركن الخامس من أركان الإسلام ويؤديه المسلمون في مكة المكرمة؟',
    answer: 'الحج',
    wrongChoices: ['الحمد', 'الحياء', 'الحكمة'],
    hint: 'يكون في شهر ذي الحجة.',
    category: 'religion',
  },
  {
    letter: 'ح',
    question: 'أضخم كائن حي يعيش على وجه الأرض وفي أعماق المحيطات؟',
    answer: 'حوت',
    wrongChoices: ['حصان', 'حمار', 'حرباء'],
    hint: 'نوعه الأزرق هو الأكبر حجماً على الإطلاق.',
    category: 'science',
  },
  {
    letter: 'ح',
    question: 'اللاعب الذي يقف بين القائمين والعارضة لمنع دخول الكرة للمرمى؟',
    answer: 'حارس',
    wrongChoices: ['حكم', 'حامل راية', 'حكم رابع'],
    hint: 'اللاعب الوحيد المسموح له بلمس الكرة بيده داخل منطقة الجزاء.',
    category: 'sports',
  },
  {
    letter: 'ح',
    question: 'معدن صلب جداً يُستخدم في البناء وصناعة السيارات وسُميت به سورة في القرآن؟',
    answer: 'حديد',
    wrongChoices: ['حجر', 'حرير', 'حبر'],
    hint: 'ينجذب بقوة إلى المغناطيس.',
    category: 'general',
  },

  // ===================== حرف خ =====================
  {
    letter: 'خ',
    question: 'الصحابي الجليل الذي لُقّب بسيف الله المسلول ولم يُهزم في معركة؟',
    answer: 'خالد بن الوليد',
    wrongChoices: ['خباب بن الأرت', 'خبيب بن عدي', 'خزيمة بن ثابت'],
    hint: 'قاد جيش المسلمين في معركة اليرموك.',
    category: 'religion',
  },
  {
    letter: 'خ',
    question: 'مدينة ساحلية سعودية جميلة في المنطقة الشرقية تشتهر بكورنيشها وجسر البحرين؟',
    answer: 'الخبر',
    wrongChoices: ['الخرج', 'خميس مشيط', 'خيبر'],
    hint: 'تقع بجوار الدمام والظهران.',
    category: 'saudi',
  },
  {
    letter: 'خ',
    question: 'رسم يوضح مواقع الدول والمدن والبحار والجبال على سطح مستوٍ؟',
    answer: 'خريطة',
    wrongChoices: ['خط استواء', 'خليج', 'خيمة'],
    hint: 'نستخدمها لمعرفة الاتجاهات والمواقع الجغرافية.',
    category: 'geography',
  },
  {
    letter: 'خ',
    question: 'مادة غذائية يومية أساسية تُصنع من الدقيق والماء وتُخبز في الفرن؟',
    answer: 'خبز',
    wrongChoices: ['خل', 'خيار', 'خوخ'],
    hint: 'لا تكاد تخلو منه مائدة طعام.',
    category: 'general',
  },
  {
    letter: 'خ',
    question: 'أصغر وحدة حيوية تبني أجسام جميع الكائنات الحية؟',
    answer: 'خلية',
    wrongChoices: ['خلاصة', 'خميرة', 'خيشوم'],
    hint: 'تُرى تحت المجهر وتحتوي على النواة.',
    category: 'science',
  },

  // ===================== حرف د =====================
  {
    letter: 'د',
    question: 'العاصمة الإدارية للمنطقة الشرقية في المملكة العربية السعودية؟',
    answer: 'الدمام',
    wrongChoices: ['الدرعية', 'الدوادمي', 'دومة الجندل'],
    hint: 'تطل على الخليج العربي وتعد مركزاً رئيسياً للنفط.',
    category: 'saudi',
  },
  {
    letter: 'د',
    question: 'المدينة التاريخية التي انطلقت منها الدولة السعودية الأولى وتضم حي الطريف؟',
    answer: 'الدرعية',
    wrongChoices: ['الدمام', 'الدوحة', 'دبي'],
    hint: 'تقع شمال غرب الرياض ومدرجة في قائمة اليونسكو.',
    category: 'saudi',
  },
  {
    letter: 'د',
    question: 'كائن بحري ذكي ولطيف يحب القفز فوق الأمواج والسباحة بجانب السفن؟',
    answer: 'دولفين',
    wrongChoices: ['دب', 'ديك', 'ديناصور'],
    hint: 'من الثدييات البحرية المعروفة بذكائها وصداقتها للإنسان.',
    category: 'science',
  },
  {
    letter: 'د',
    question: 'أقدم عاصمة مأهولة باستمرار في العالم وتُلقب بالفيحاء؟',
    answer: 'دمشق',
    wrongChoices: ['الدوحة', 'دبلن', 'داكار'],
    hint: 'عاصمة سوريا.',
    category: 'geography',
  },
  {
    letter: 'د',
    question: 'وسيلة نقل ذات عجلتين تُدار بالبدّالين وصديقة للبيئة؟',
    answer: 'دراجة',
    wrongChoices: ['دبابة', 'دفة', 'دولاب'],
    hint: 'تُستخدم في سباق طواف فرنسا الشهير.',
    category: 'sports',
  },

  // ===================== حرف ذ =====================
  {
    letter: 'ذ',
    question: 'معدن نفيس أصفر اللون يُستخدم في صناعة الحلي والمجوهرات؟',
    answer: 'ذهب',
    wrongChoices: ['ذرة', 'ذخيرة', 'ذراع'],
    hint: 'يُقاس نقاؤه بالعيار مثل عيار 24 و 21.',
    category: 'general',
  },
  {
    letter: 'ذ',
    question: 'حيوان مفترس يعيش في قطعان ويُعرف بصوته الشهير العواء؟',
    answer: 'ذئب',
    wrongChoices: ['ذبابة', 'ذكر', 'ذيل'],
    hint: 'يرمز للذكاء والقوة والشجاعة في التراث العربي.',
    category: 'general',
  },
  {
    letter: 'ذ',
    question: 'الشهر الهجري الثاني عشر والأخير الذي يقع فيه موسم الحج وعيد الأضحى؟',
    answer: 'ذو الحجة',
    wrongChoices: ['ذو القعدة', 'ذكرى', 'ذو النورين'],
    hint: 'يسبقه شهر ذو القعدة.',
    category: 'religion',
  },
  {
    letter: 'ذ',
    question: 'أصغر جزء في العنصر الكيميائي تتكون من نواة وإلكترونات تدور حولها؟',
    answer: 'ذرة',
    wrongChoices: ['ذبذبة', 'ذوبان', 'ذاكرة'],
    hint: 'تُبنى منها الجزيئات والمواد كافة.',
    category: 'science',
  },
  {
    letter: 'ذ',
    question: 'محصول زراعي أصفر الحبوب يُصنع منه الفشار وزيت الطهي؟',
    answer: 'ذرة',
    wrongChoices: ['ذبيحة', 'ذيل', 'ذراع'],
    hint: 'تُشوى على الفحم وتُؤكل في المتنزهات.',
    category: 'general',
  },

  // ===================== حرف ر =====================
  {
    letter: 'ر',
    question: 'عاصمة المملكة العربية السعودية وأكبر مدنها؟',
    answer: 'الرياض',
    wrongChoices: ['رابغ', 'رفحاء', 'رنية'],
    hint: 'تقع في قلب نجد وتضم برج المملكة والفيصلية.',
    category: 'saudi',
  },
  {
    letter: 'ر',
    question: 'شهر الصيام والقرآن الذي ينتظره المسلمون كل عام؟',
    answer: 'رمضان',
    wrongChoices: ['رجب', 'ربيع الأول', 'ربيع الآخر'],
    hint: 'الشهر التاسع في التقويم الهجري.',
    category: 'religion',
  },
  {
    letter: 'ر',
    question: 'أكبر دولة في العالم من حيث المساحة الجغرافية؟',
    answer: 'روسيا',
    wrongChoices: ['رومانيا', 'رواندا', 'روما'],
    hint: 'عاصمتها موسكو وتمتد بين أوروبا وآسيا.',
    category: 'geography',
  },
  {
    letter: 'ر',
    question: 'العملة الرسمية للمملكة العربية السعودية؟',
    answer: 'ريال',
    wrongChoices: ['روبية', 'روبل', 'رينغيت'],
    hint: 'ينقسم إلى مئة هللة.',
    category: 'saudi',
  },
  {
    letter: 'ر',
    question: 'عضو حيوي في جسم الإنسان مسؤول عن التنفس وتبادل الأكسجين؟',
    answer: 'رئة',
    wrongChoices: ['رقبة', 'ركبة', 'رمش'],
    hint: 'يوجد منها اثنتان داخل القفص الصدري.',
    category: 'science',
  },

  // ===================== حرف ز =====================
  {
    letter: 'ز',
    question: 'البئر المباركة الموجودة في المسجد الحرام بمكة المكرمة؟',
    answer: 'زمزم',
    wrongChoices: ['زيتون', 'زعفران', 'زبد'],
    hint: 'تفجرت تحت قدمي النبي إسماعيل عليه السلام.',
    category: 'religion',
  },
  {
    letter: 'ز',
    question: 'أطول حيوان بري على وجه الأرض وتتميز برقبتها الطويلة جداً؟',
    answer: 'زرافة',
    wrongChoices: ['زرزور', 'زاحف', 'زنبور'],
    hint: 'تأكل أوراق الأشجار العالية في أفريقيا.',
    category: 'general',
  },
  {
    letter: 'ز',
    question: 'سادس كواكب المجموعة الشمسية ويشتهر بحلقاته الدائرية الجميلة؟',
    answer: 'زحل',
    wrongChoices: ['الزهرة', 'زمرد', 'زلزال'],
    hint: 'ثاني أكبر كوكب بعد المشتري.',
    category: 'science',
  },
  {
    letter: 'ز',
    question: 'أغلى نوع من التوابل في العالم ويُضاف للقهوة العربية ليعطيها لوناً ذهبياً ورائحة زكية؟',
    answer: 'زعفران',
    wrongChoices: ['زنجبيل', 'زعتر', 'زبيب'],
    hint: 'يُستخرج من خيوط زهرة بنفسجية رقيقة.',
    category: 'saudi',
  },
  {
    letter: 'ز',
    question: 'هزة أرضية طبيعية مفاجئة ناتجة عن حركة الصفائح التكتونية؟',
    answer: 'زلزال',
    wrongChoices: ['زوبعة', 'زبد', 'زئير'],
    hint: 'تُقاس شدته بمقياس ريختر.',
    category: 'science',
  },

  // ===================== حرف س =====================
  {
    letter: 'س',
    question: 'جهاز يوضع على المعصم أو الجدار لمعرفة الوقت؟',
    answer: 'ساعة',
    wrongChoices: ['سماعة', 'سيارة', 'سفينة'],
    hint: 'تحتوي على عقارب أو شاشة رقمية.',
    category: 'general',
  },
  {
    letter: 'س',
    question: 'رياضة مائية أولمبية تتحرك فيها الأجسام داخل المسابح بأسرع زمن ممكن؟',
    answer: 'سباحة',
    wrongChoices: ['سباق خيل', 'سلة', 'سهام'],
    hint: 'من أشهر أساليبها الحرة والفراشة والظهر.',
    category: 'sports',
  },
  {
    letter: 'س',
    question: 'زاحف بطيء الحركة يحمل بيته على ظهره؟',
    answer: 'سلحفاة',
    wrongChoices: ['سحلية', 'سمكة', 'سنجاب'],
    hint: 'تشتهر بقصتها مع الأرنب وتعيش لعشرات السنين.',
    category: 'general',
  },
  {
    letter: 'س',
    question: 'سلاح أبيض تقليدي عربي يظهر على علم المملكة العربية السعودية؟',
    answer: 'سيف',
    wrongChoices: ['سهم', 'سنبلة', 'سوار'],
    hint: 'يرمز للعدل والقوة في العرضة السعودية.',
    category: 'saudi',
  },
  {
    letter: 'س',
    question: 'أعلى قمة جبلية في المملكة العربية السعودية وتقع في منطقة عسير؟',
    answer: 'السودة',
    wrongChoices: ['سلمى', 'سراة', 'ساجر'],
    hint: 'تشتهر بأشجار العرعر والضباب والتلفريك.',
    category: 'saudi',
  },

  // ===================== حرف ش =====================
  {
    letter: 'ش',
    question: 'النجم المضيء الذي يقع في مركز مجموعتنا الشمسية ويمد الأرض بالضوء والدفء؟',
    answer: 'الشمس',
    wrongChoices: ['الشهاب', 'الشفق', 'الشعاع'],
    hint: 'تشرق من الشرق وتغرب في الغرب.',
    category: 'science',
  },
  {
    letter: 'ش',
    question: 'لعبة ذهنية استراتيجية عالمية تُلعب على رقعة من 64 مربعاً؟',
    answer: 'شطرنج',
    wrongChoices: ['شد الحبل', 'شباك', 'شوت'],
    hint: 'تضم الملك والوزير والرخ والفيل والحصان.',
    category: 'sports',
  },
  {
    letter: 'ش',
    question: 'غطاء الرأس الأحمر والأبيض التقليدي الذي يرتديه الرجل السعودي؟',
    answer: 'شماغ',
    wrongChoices: ['شال', 'شماعة', 'شعار'],
    hint: 'يُثبّت فوق الرأس بالعقال.',
    category: 'saudi',
  },
  {
    letter: 'ش',
    question: 'الشهر الهجري الذي يلي شهر رمضان ويأتي فيه عيد الفطر المبارك؟',
    answer: 'شوال',
    wrongChoices: ['شعبان', 'شهادة', 'شروق'],
    hint: 'يُستحب فيه صيام ستة أيام.',
    category: 'religion',
  },
  {
    letter: 'ش',
    question: 'ماء ينحدر من أعلى الجبل بقوة وله صوت هادر، ومن أشهره نياجرا؟',
    answer: 'شلال',
    wrongChoices: ['شمع', 'شراع', 'شريط'],
    hint: 'يتكوّن عندما ينحدر مجرى النهر فجأة.',
    category: 'geography',
  },

  // ===================== حرف ص =====================
  {
    letter: 'ص',
    question: 'الركن الثاني من أركان الإسلام وعمود الدين؟',
    answer: 'الصلاة',
    wrongChoices: ['الصيام', 'الصدقة', 'الصبر'],
    hint: 'يؤديها المسلم خمس مرات في اليوم والليلة.',
    category: 'religion',
  },
  {
    letter: 'ص',
    question: 'طائر جارح سريع جداً يرتبط برياضة المقناص والتراث السعودي والخليجي؟',
    answer: 'صقر',
    wrongChoices: ['صوص', 'صرصور', 'صياد'],
    hint: 'يُلقب منتخب السعودية لكرة القدم بـ«الصقور الخضر».',
    category: 'saudi',
  },
  {
    letter: 'ص',
    question: 'دولة آسيوية ضخمة تشتهر بالسور العظيم وتعد من أكبر اقتصادات العالم؟',
    answer: 'الصين',
    wrongChoices: ['الصومال', 'صربيا', 'صنعاء'],
    hint: 'عاصمتها بكين.',
    category: 'geography',
  },
  {
    letter: 'ص',
    question: 'مركبة تطلق نحو الفضاء بسرعة هائلة لتحمل الأقمار الصناعية ورواد الفضاء؟',
    answer: 'صاروخ',
    wrongChoices: ['صحن طائر', 'صخرة', 'صدى'],
    hint: 'يعتمد على قوة الدفع النفاث.',
    category: 'science',
  },
  {
    letter: 'ص',
    question: 'أرض قاحلة واسعة تغطيها الرمال مثل الربع الخالي والنفود؟',
    answer: 'صحراء',
    wrongChoices: ['صخرة', 'صومعة', 'صالة'],
    hint: 'تشتهر بالكثبان الرملية وقلة الأمطار.',
    category: 'geography',
  },

  // ===================== حرف ض =====================
  {
    letter: 'ض',
    question: 'حيوان برمائي يقفز على الأرض ويسبح في الماء وصوته النقيق؟',
    answer: 'ضفدع',
    wrongChoices: ['ضبع', 'ضب', 'ضأن'],
    hint: 'لونه غالباً أخضر ويعيش قرب البرك والمستنقعات.',
    category: 'general',
  },
  {
    letter: 'ض',
    question: 'زاحف صحراوي شهير في الجزيرة العربية يعيش في الجحور وله ذيل شوكي يُسمى العكرة؟',
    answer: 'ضب',
    wrongChoices: ['ضبع', 'ضفدع', 'ضرغام'],
    hint: 'يتغذى على النباتات الصحراوية ويُعرف به في نجد.',
    category: 'saudi',
  },
  {
    letter: 'ض',
    question: 'أسرع شيء في الكون وتبلغ سرعته نحو 300 ألف كيلومتر في الثانية؟',
    answer: 'ضوء',
    wrongChoices: ['ضغط', 'ضباب', 'ضجيج'],
    hint: 'يأتينا من الشمس في ثماني دقائق تقريباً.',
    category: 'science',
  },
  {
    letter: 'ض',
    question: 'سحابة منخفضة قريبة من سطح الأرض تحجب الرؤية في الصباح الباكر؟',
    answer: 'ضباب',
    wrongChoices: ['ضغط', 'ضوء', 'ضفيرة'],
    hint: 'يتشكل كثيراً في مرتفعات أبها والطائف.',
    category: 'science',
  },
  {
    letter: 'ض',
    question: 'صلاة نافلة تُصلى بعد ارتفاع الشمس وقبل أذان الظهر؟',
    answer: 'الضحى',
    wrongChoices: ['الضمان', 'الضبط', 'الضيافة'],
    hint: 'سُميت بها سورة كريمة في القرآن الكريم.',
    category: 'religion',
  },

  // ===================== حرف ط =====================
  {
    letter: 'ط',
    question: 'مدينة سعودية جبلية قريبة من مكة المكرمة تُلقب بمدينة الورد ومصيف العرب؟',
    answer: 'الطائف',
    wrongChoices: ['طريف', 'طبرجل', 'طيبة'],
    hint: 'تشتهر بوردها العطري والهدا والشفا.',
    category: 'saudi',
  },
  {
    letter: 'ط',
    question: 'وسيلة نقل جوية حديثة تنقل المسافرين بين القارات في ساعات قليلة؟',
    answer: 'طائرة',
    wrongChoices: ['طوافة', 'طراد', 'طنبور'],
    hint: 'تهبط وتقلع من المطارات.',
    category: 'general',
  },
  {
    letter: 'ط',
    question: 'عاصمة اليابان ومن أكبر مدن العالم سكاناً؟',
    answer: 'طوكيو',
    wrongChoices: ['طرابلس', 'طهران', 'طنجة'],
    hint: 'استضافت الألعاب الأولمبية الصيفية عام 2020.',
    category: 'geography',
  },
  {
    letter: 'ط',
    question: 'طائر جميل يشتهر بذيله الطويل الملوّن الذي يفتحه كالمروحة؟',
    answer: 'طاووس',
    wrongChoices: ['طوقان', 'طنان', 'طائر النورس'],
    hint: 'يُضرب به المثل في الجمال والزينة.',
    category: 'general',
  },
  {
    letter: 'ط',
    question: 'شعيرة يؤديها المسلمون بالدوران حول الكعبة المشرفة سبعة أشواط؟',
    answer: 'طواف',
    wrongChoices: ['طهارة', 'طاعة', 'طلوع'],
    hint: 'يبدأ وينتهي عند الحجر الأسود.',
    category: 'religion',
  },

  // ===================== حرف ظ =====================
  {
    letter: 'ظ',
    question: 'مدينة سعودية في المنطقة الشرقية تضم مقر شركة أرامكو وجامعة الملك فهد للبترول والمعادن؟',
    answer: 'الظهران',
    wrongChoices: ['ظلم', 'ظهران الجنوب', 'ظفار'],
    hint: 'يقع فيها مركز الملك عبدالعزيز الثقافي العالمي «إثراء».',
    category: 'saudi',
  },
  {
    letter: 'ظ',
    question: 'شيء يتبعك أينما ذهبت في النهار ويختفي تماماً في الظلام الدامس؟',
    answer: 'ظل',
    wrongChoices: ['ظفر', 'ظرف', 'ظهر'],
    hint: 'يتكون عندما يعترض جسمك أشعة الشمس.',
    category: 'riddles',
  },
  {
    letter: 'ظ',
    question: 'غزال صحراوي رشيق تغنّى بجماله الشعراء العرب قديماً؟',
    answer: 'ظبي',
    wrongChoices: ['ظليم', 'ظفر', 'ظهر'],
    hint: 'أُخذ منه اسم عاصمة الإمارات «أبو ظبي».',
    category: 'general',
  },
  {
    letter: 'ظ',
    question: 'إحدى الصلوات الخمس المفروضة وتُصلى في منتصف النهار؟',
    answer: 'الظهر',
    wrongChoices: ['الظل', 'الظلام', 'الظهور'],
    hint: 'تتكون من أربع ركعات وتليها صلاة العصر.',
    category: 'religion',
  },
  {
    letter: 'ظ',
    question: 'غطاء ورقي تُوضع بداخله الرسائل البريدية قبل إرسالها؟',
    answer: 'ظرف',
    wrongChoices: ['ظفر', 'ظل', 'ظن'],
    hint: 'يُلصق عليه الطابع البريدي.',
    category: 'general',
  },

  // ===================== حرف ع =====================
  {
    letter: 'ع',
    question: 'واحة تاريخية سعودية مذهلة تضم مدائن صالح وصخرة الفيل وقاعة مرايا؟',
    answer: 'العلا',
    wrongChoices: ['عرعر', 'عنيزة', 'عفيف'],
    hint: 'من أبرز الوجهات السياحية والتراثية في رؤية 2030.',
    category: 'saudi',
  },
  {
    letter: 'ع',
    question: 'مادة غذائية حلوة وشفائية ينتجها النحل من رحيق الأزهار؟',
    answer: 'عسل',
    wrongChoices: ['عنب', 'عصير', 'عجين'],
    hint: 'ذُكر في القرآن الكريم أن فيه شفاءً للناس.',
    category: 'general',
  },
  {
    letter: 'ع',
    question: 'أقرب كواكب المجموعة الشمسية إلى الشمس وأصغرها حجماً؟',
    answer: 'عطارد',
    wrongChoices: ['عذراء', 'عقرب', 'عاصفة'],
    hint: 'يدور حول الشمس في 88 يوماً أرضياً فقط.',
    category: 'science',
  },
  {
    letter: 'ع',
    question: 'الرقصة الشعبية الوطنية الرسمية في المملكة العربية السعودية بالسيوف والطبول؟',
    answer: 'العرضة',
    wrongChoices: ['العباءة', 'العقال', 'العنبر'],
    hint: 'تُؤدى في الأعياد والمناسبات الوطنية الكبرى.',
    category: 'saudi',
  },
  {
    letter: 'ع',
    question: 'ثاني الخلفاء الراشدين ولُقّب بالفاروق لعدله الشديد؟',
    answer: 'عمر بن الخطاب',
    wrongChoices: ['عثمان بن عفان', 'علي بن أبي طالب', 'عمرو بن العاص'],
    hint: 'في عهده فُتحت بيت المقدس ووضع التقويم الهجري.',
    category: 'religion',
  },

  // ===================== حرف غ =====================
  {
    letter: 'غ',
    question: 'حيوان بري رشيق وسريع جداً يُضرب به المثل في الجمال والرشاقة؟',
    answer: 'غزال',
    wrongChoices: ['غراب', 'غوريلا', 'غرير'],
    hint: 'يُسمى أيضاً الريم.',
    category: 'general',
  },
  {
    letter: 'غ',
    question: 'سفينة عسكرية أو استكشافية مصممة للإبحار والغوص تحت سطح البحر؟',
    answer: 'غواصة',
    wrongChoices: ['غيمة', 'غسالة', 'غرفة'],
    hint: 'تستخدم منظاراً يُسمى البيريسكوب.',
    category: 'science',
  },
  {
    letter: 'غ',
    question: 'مساحة شاسعة مليئة بالأشجار الكثيفة مثل الأمازون؟',
    answer: 'غابة',
    wrongChoices: ['غدير', 'غار', 'غيمة'],
    hint: 'تُسمى رئة الأرض لأنها تنتج الأكسجين.',
    category: 'geography',
  },
  {
    letter: 'غ',
    question: 'طائر أسود ذكي علّم قابيل كيف يواري سوأة أخيه؟',
    answer: 'غراب',
    wrongChoices: ['غزال', 'غاق', 'غواص'],
    hint: 'يُسمى صوته النعيق.',
    category: 'religion',
  },
  {
    letter: 'غ',
    question: 'قطعة قماش بيضاء ناصعة يرتديها الخليجيون على رؤوسهم في المناسبات؟',
    answer: 'غترة',
    wrongChoices: ['غمد', 'غلاف', 'غصن'],
    hint: 'تُلبس مع العقال وتنافس الشماغ في الأناقة.',
    category: 'saudi',
  },

  // ===================== حرف ف =====================
  {
    letter: 'ف',
    question: 'أضخم حيوان بري يعيش على اليابسة ويمتلك خرطوماً طويلاً وأنياباً؟',
    answer: 'فيل',
    wrongChoices: ['فهد', 'فرس النهر', 'فأر'],
    hint: 'سُميت باسمه سورة في القرآن الكريم.',
    category: 'general',
  },
  {
    letter: 'ف',
    question: 'أسرع حيوان بري في العالم وتصل سرعته إلى أكثر من 110 كم/ساعة؟',
    answer: 'فهد',
    wrongChoices: ['فرس', 'فيل', 'فقمة'],
    hint: 'يتميز بفرائه المنقّط باللون الأسود.',
    category: 'science',
  },
  {
    letter: 'ف',
    question: 'دولة أوروبية عاصمتها باريس وتشتهر ببرج إيفل؟',
    answer: 'فرنسا',
    wrongChoices: ['فنلندا', 'فنزويلا', 'الفلبين'],
    hint: 'حقق منتخبها كأس العالم مرتين عامي 1998 و2018.',
    category: 'geography',
  },
  {
    letter: 'ف',
    question: 'أول سورة في المصحف الشريف وتُسمى أم الكتاب؟',
    answer: 'الفاتحة',
    wrongChoices: ['الفلق', 'الفجر', 'الفرقان'],
    hint: 'تُقرأ في كل ركعة من ركعات الصلاة.',
    category: 'religion',
  },
  {
    letter: 'ف',
    question: 'الكوب الصغير بدون مقبض الذي تُصب فيه القهوة العربية في المجالس؟',
    answer: 'فنجان',
    wrongChoices: ['فانوس', 'فرشاة', 'فخار'],
    hint: 'عندما تكتفي من القهوة تقوم بهزّه.',
    category: 'saudi',
  },

  // ===================== حرف ق =====================
  {
    letter: 'ق',
    question: 'المشروب العربي الأصيل ورمز الضيافة السعودية المُعد من البن والهيل؟',
    answer: 'قهوة',
    wrongChoices: ['قرفة', 'قرنفل', 'قشدة'],
    hint: 'تُصب من الدلة في الفنجان وتُقدم مع التمر.',
    category: 'saudi',
  },
  {
    letter: 'ق',
    question: 'العضو العضلي الذي يضخ الدم إلى جميع أنحاء جسم الإنسان دون توقف؟',
    answer: 'قلب',
    wrongChoices: ['قدم', 'قصبة هوائية', 'قولون'],
    hint: 'ينبض قرابة 70 مرة في الدقيقة.',
    category: 'science',
  },
  {
    letter: 'ق',
    question: 'دولة خليجية استضافت بطولة كأس العالم لكرة القدم عام 2022؟',
    answer: 'قطر',
    wrongChoices: ['القاهرة', 'القصيم', 'قبرص'],
    hint: 'عاصمتها الدوحة.',
    category: 'sports',
  },
  {
    letter: 'ق',
    question: 'الجرم السماوي الذي يدور حول الأرض ويضيء ليلنا بأطواره المختلفة؟',
    answer: 'القمر',
    wrongChoices: ['القطب', 'القوس', 'القنطور'],
    hint: 'يبدأ هلالاً ثم يصبح بدراً مكتملاً في منتصف الشهر.',
    category: 'science',
  },
  {
    letter: 'ق',
    question: 'عاصمة جمهورية مصر العربية وأكبر مدينة عربية من حيث السكان؟',
    answer: 'القاهرة',
    wrongChoices: ['القدس', 'قرطبة', 'قسنطينة'],
    hint: 'تُلقب بمدينة الألف مئذنة.',
    category: 'geography',
  },

  // ===================== حرف ك =====================
  {
    letter: 'ك',
    question: 'أقدس بيت على وجه الأرض وقبلة المسلمين جميعاً في مكة المكرمة؟',
    answer: 'الكعبة',
    wrongChoices: ['الكوثر', 'الكهف', 'الكرسي'],
    hint: 'بناها النبي إبراهيم وابنه إسماعيل عليهما السلام.',
    category: 'religion',
  },
  {
    letter: 'ك',
    question: 'أشهر وجبة سعودية تقليدية تُحضر من الأرز البسمتي واللحم أو الدجاج والتوابل؟',
    answer: 'كبسة',
    wrongChoices: ['كليجا', 'كنافة', 'كباب'],
    hint: 'طبق رئيسي لا يكاد يخلو منه بيت سعودي.',
    category: 'saudi',
  },
  {
    letter: 'ك',
    question: 'دولة خليجية شقيقة عاصمتها تحمل نفس اسمها وتشتهر بأبراجها الشهيرة؟',
    answer: 'الكويت',
    wrongChoices: ['كندا', 'كوريا', 'كينيا'],
    hint: 'عملتها الدينار وتقع شمال شرق السعودية.',
    category: 'saudi',
  },
  {
    letter: 'ك',
    question: 'حيوان أسترالي شهير يقفز على رجليه الخلفيتين ويحمل صغاره في جراب ببطنه؟',
    answer: 'كنغر',
    wrongChoices: ['كوالا', 'كلب', 'كركدن'],
    hint: 'يُعد الرمز الوطني لأستراليا.',
    category: 'general',
  },
  {
    letter: 'ك',
    question: 'أكثر لعبة رياضية شعبية في العالم وتُلعب بين فريقين من 11 لاعباً؟',
    answer: 'كرة القدم',
    wrongChoices: ['كرة السلة', 'كرة الطائرة', 'كاراتيه'],
    hint: 'بطولتها الكبرى هي كأس العالم.',
    category: 'sports',
  },

  // ===================== حرف ل =====================
  {
    letter: 'ل',
    question: 'فاكهة حمضية صفراء أو خضراء غنية بفيتامين سي وتُستخدم في العصائر والسلطات؟',
    answer: 'ليمون',
    wrongChoices: ['لوز', 'ليتشي', 'لفت'],
    hint: 'طعمها حامض ومنعش جداً.',
    category: 'general',
  },
  {
    letter: 'ل',
    question: 'جوهرة بيضاء ثمينة تُستخرج من داخل المحار في أعماق الخليج العربي؟',
    answer: 'لؤلؤ',
    wrongChoices: ['لازورد', 'لماس', 'لوح'],
    hint: 'كانت مهنة الغوص للبحث عنه مصدر رزق رئيسي في الخليج قديماً.',
    category: 'saudi',
  },
  {
    letter: 'ل',
    question: 'عاصمة المملكة المتحدة وتشتهر بساعة بيغ بن ونهر التايمز؟',
    answer: 'لندن',
    wrongChoices: ['لشبونة', 'ليون', 'ليما'],
    hint: 'تشتهر بحافلاتها الحمراء ذات الطابقين.',
    category: 'geography',
  },
  {
    letter: 'ل',
    question: 'عضلة في الفم تساعدنا على التذوق والنطق والكلام؟',
    answer: 'لسان',
    wrongChoices: ['لثة', 'لوزتان', 'لحية'],
    hint: 'ليس فيه عظم واحد.',
    category: 'science',
  },
  {
    letter: 'ل',
    question: 'دولة عربية تشتهر بأشجار الأرز وعاصمتها بيروت؟',
    answer: 'لبنان',
    wrongChoices: ['ليبيا', 'لاتفيا', 'لوكسمبورغ'],
    hint: 'تطل على البحر الأبيض المتوسط في بلاد الشام.',
    category: 'geography',
  },

  // ===================== حرف م =====================
  {
    letter: 'م',
    question: 'أقدس مدينة في الإسلام وفيها المسجد الحرام ومولد النبي ﷺ؟',
    answer: 'مكة المكرمة',
    wrongChoices: ['المدينة المنورة', 'مسقط', 'مراكش'],
    hint: 'يهفو إليها المسلمون من كل بقاع الأرض للعمرة والحج.',
    category: 'saudi',
  },
  {
    letter: 'م',
    question: 'أكبر كوكب في المجموعة الشمسية؟',
    answer: 'المشتري',
    wrongChoices: ['المريخ', 'المجرة', 'المذنب'],
    hint: 'كوكب غازي عملاق يتميز بالبقعة الحمراء العظيمة.',
    category: 'science',
  },
  {
    letter: 'م',
    question: 'أطول سباق جري أولمبي وتبلغ مسافته 42.195 كيلومتراً؟',
    answer: 'ماراثون',
    wrongChoices: ['ملاكمة', 'مصارعة', 'مبارزة'],
    hint: 'سُمي تيمناً بمدينة يونانية قديمة.',
    category: 'sports',
  },
  {
    letter: 'م',
    question: 'ثاني أكبر مدينة في الحجاز وتضم المسجد النبوي الشريف وتُلقب بطيبة الطيبة؟',
    answer: 'المدينة المنورة',
    wrongChoices: ['مكة المكرمة', 'المجمعة', 'محايل'],
    hint: 'هاجر إليها النبي ﷺ من مكة.',
    category: 'saudi',
  },
  {
    letter: 'م',
    question: 'جهاز بصري يُستخدم لتكبير الكائنات الدقيقة والخلايا التي لا تُرى بالعين المجردة؟',
    answer: 'مجهر',
    wrongChoices: ['منظار', 'مقياس', 'مولد'],
    hint: 'يُستخدم في المختبرات الطبية والعلمية.',
    category: 'science',
  },

  // ===================== حرف ن =====================
  {
    letter: 'ن',
    question: 'حشرة مجتهدة تُنتج العسل وتعيش في خلايا منظمة وسُميت بها سورة في القرآن؟',
    answer: 'نحل',
    wrongChoices: ['نمل', 'ناموس', 'نعامة'],
    hint: 'تتنقل بين الأزهار لجمع الرحيق.',
    category: 'general',
  },
  {
    letter: 'ن',
    question: 'أطول نهر في قارة أفريقيا ويمر عبر مصر والسودان؟',
    answer: 'النيل',
    wrongChoices: ['النيجر', 'النهر الأصفر', 'نهر دجلة'],
    hint: 'قيل قديماً: مصر هبة هذا النهر.',
    category: 'geography',
  },
  {
    letter: 'ن',
    question: 'المدينة المستقبلية الضخمة قيد الإنشاء في شمال غرب السعودية ضمن رؤية 2030؟',
    answer: 'نيوم',
    wrongChoices: ['نجران', 'النعيرية', 'النماص'],
    hint: 'تضم مشروع «ذا لاين» وتروجينا وأوكساجون.',
    category: 'saudi',
  },
  {
    letter: 'ن',
    question: 'الشجرة المباركة التي تظهر على شعار المملكة العربية السعودية فوق السيفين؟',
    answer: 'نخلة',
    wrongChoices: ['نعناع', 'نرجس', 'نبات السدر'],
    hint: 'ترمز للنماء والرخاء وتعطينا التمر.',
    category: 'saudi',
  },
  {
    letter: 'ن',
    question: 'نادي كرة قدم سعودي عريق في الرياض يُلقب بـ«العالمي» ويرتدي الأصفر والأزرق؟',
    answer: 'النصر',
    wrongChoices: ['النهضة', 'نجران', 'نيوم'],
    hint: 'أول نادٍ آسيوي يشارك في كأس العالم للأندية عام 2000.',
    category: 'sports',
  },

  // ===================== حرف هـ =====================
  {
    letter: 'هـ',
    question: 'نادي كرة قدم سعودي يُلقب بـ«الزعيم» وهو الأكثر تتويجاً بدوري أبطال آسيا؟',
    answer: 'الهلال',
    wrongChoices: ['هجر', 'هلال القدس', 'هايدنهايم'],
    hint: 'مقره الرياض ولونه الأزرق والأبيض.',
    category: 'sports',
  },
  {
    letter: 'هـ',
    question: 'الانتقال التاريخي العظيم للنبي ﷺ من مكة إلى المدينة الذي بدأ به التقويم الإسلامي؟',
    answer: 'الهجرة',
    wrongChoices: ['الهدنة', 'الهداية', 'الهدي'],
    hint: 'يُحسب بها التاريخ الهجري.',
    category: 'religion',
  },
  {
    letter: 'هـ',
    question: 'البهار العطري الأخضر الذي لا تكتمل القهوة السعودية الأصيلة بدونه؟',
    answer: 'هيل',
    wrongChoices: ['هرد', 'هليون', 'هندباء'],
    hint: 'يُطحن ويُضاف للدلة ليعطي نكهة مميزة.',
    category: 'saudi',
  },
  {
    letter: 'هـ',
    question: 'أخف عنصر كيميائي في الكون وأكثرها انتشاراً ويدخل في تركيب الماء؟',
    answer: 'هيدروجين',
    wrongChoices: ['هيليوم', 'هالوجين', 'هيموغلوبين'],
    hint: 'رمزه الكيميائي H ورقمه الذري 1.',
    category: 'science',
  },
  {
    letter: 'هـ',
    question: 'بناء أثري عظيم في مصر يُعد الوحيد الباقي من عجائب الدنيا السبع القديمة؟',
    answer: 'هرم',
    wrongChoices: ['هيكل', 'هضبة', 'هلال'],
    hint: 'أشهرها خوفو وخفرع ومنقرع في الجيزة.',
    category: 'geography',
  },

  // ===================== حرف و =====================
  {
    letter: 'و',
    question: 'عملية الطهارة بالماء قبل الصلاة لغسل الوجه واليدين ومسح الرأس وغسل الرجلين؟',
    answer: 'وضوء',
    wrongChoices: ['وقوف', 'وتر', 'وحي'],
    hint: 'لا تصح الصلاة بدونه.',
    category: 'religion',
  },
  {
    letter: 'و',
    question: 'منطقة خضراء خصبة فيها ماء ونخيل وسط الصحراء القاحلة؟',
    answer: 'واحة',
    wrongChoices: ['وادي', 'ورقة', 'وسادة'],
    hint: 'من أشهرها واحة الأحساء الأكبر في العالم.',
    category: 'saudi',
  },
  {
    letter: 'و',
    question: 'عاصمة الولايات المتحدة الأمريكية وسُميت باسم أول رئيس لها؟',
    answer: 'واشنطن',
    wrongChoices: ['وارسو', 'ويلينغتون', 'وهران'],
    hint: 'يقع فيها البيت الأبيض.',
    category: 'geography',
  },
  {
    letter: 'و',
    question: 'المادة الرقيقة المصنوعة من لب الأشجار التي نكتب ونطبع عليها الكتب؟',
    answer: 'ورق',
    wrongChoices: ['وبر', 'وتر', 'وعاء'],
    hint: 'اخترعه الصينيون قديماً وانتشر عبر الحضارة الإسلامية.',
    category: 'general',
  },
  {
    letter: 'و',
    question: 'قطعة الشطرنج الأقوى حركةً على الرقعة والتي تتحرك في كل الاتجاهات؟',
    answer: 'وزير',
    wrongChoices: ['وسط', 'وتر', 'واثب'],
    hint: 'يُعرف أيضاً بالملكة في الشطرنج العالمي.',
    category: 'sports',
  },

  // ===================== حرف ي =====================
  {
    letter: 'ي',
    question: 'دولة آسيوية متطورة تُلقب بكوكب التكنولوجيا وأرض الشمس المشرقة؟',
    answer: 'اليابان',
    wrongChoices: ['اليمن', 'اليونان', 'يوغوسلافيا'],
    hint: 'عاصمتها طوكيو وتشتهر بالقطارات السريعة.',
    category: 'geography',
  },
  {
    letter: 'ي',
    question: 'مدينة سعودية صناعية وساحلية على البحر الأحمر تُلقب بلؤلؤة البحر الأحمر؟',
    answer: 'ينبع',
    wrongChoices: ['يدمة', 'يثرب', 'يبرين'],
    hint: 'تشتهر بمهرجان الزهور والحدائق وبالميناء الصناعي.',
    category: 'saudi',
  },
  {
    letter: 'ي',
    question: 'حجر كريم ثمين لونه أحمر قانٍ وذُكر في القرآن الكريم في سورة الرحمن؟',
    answer: 'ياقوت',
    wrongChoices: ['يشم', 'يورانيوم', 'يود'],
    hint: 'يُقرن غالباً بالمرجان.',
    category: 'general',
  },
  {
    letter: 'ي',
    question: 'نبي كريم أُلقي في الجبّ وصار عزيز مصر وقصته «أحسن القصص» في القرآن؟',
    answer: 'يوسف',
    wrongChoices: ['يونس', 'يعقوب', 'يحيى'],
    hint: 'ابن النبي يعقوب عليهما السلام.',
    category: 'religion',
  },
  {
    letter: 'ي',
    question: 'العملة الرسمية الموحدة لدول منطقة الاتحاد الأوروبي؟',
    answer: 'يورو',
    wrongChoices: ['ين', 'يوان', 'ياردة'],
    hint: 'تُستخدم في فرنسا وألمانيا وإيطاليا وإسبانيا.',
    category: 'general',
  },
];

// Fix the one hint/question typo for ب (index 8) cleanly before exporting:
const CLEANED_RAW: RawQuestion[] = RAW_QUESTIONS.map((item) => {
  if (item.letter === 'ب' && item.answer === 'بوصَلة') {
    return {
      letter: 'ب',
      question: 'أداة ملاحية مغناطيسية تشير إبرتها دائماً نحو الشمال لتحديد الاتجاهات؟',
      answer: 'بوصلة',
      wrongChoices: ['برق', 'بركان', 'بلورة'],
      hint: 'اعتمد عليها البحارة والمسافرون قبل ظهور GPS.',
      category: 'science',
    };
  }
  return item;
});

export const QUESTIONS_BANK: TriviaQuestion[] = CLEANED_RAW.map((q, index) => ({
  id: `bank-${q.letter}-${index}`,
  letter: q.letter,
  question: q.question,
  answer: q.answer,
  wrongChoices: q.wrongChoices,
  hint: q.hint,
  category: q.category,
  categoryLabel: CATEGORY_MAP[q.category],
  source: 'bank',
}));

/**
 * Normalizes Arabic text for forgiving answer comparison:
 * strips tashkeel, normalizes alef/yaa/taa marbuta, collapses whitespace, and strips leading "ال".
 */
export function normalizeArabicText(input: string): string {
  return input
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // remove tashkeel & tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isArabicAnswerMatch(userInput: string, correctAnswer: string): boolean {
  const normUser = normalizeArabicText(userInput);
  const normCorrect = normalizeArabicText(correctAnswer);
  if (!normUser || !normCorrect) return false;

  if (normUser === normCorrect) return true;

  const stripAl = (s: string) => (s.startsWith('ال') && s.length > 3 ? s.slice(2) : s);
  const userNoAl = stripAl(normUser);
  const correctNoAl = stripAl(normCorrect);

  if (userNoAl === correctNoAl) return true;

  // Allow matching the first significant word if the answer is a multi-word famous name (e.g. "عمر" for "عمر بن الخطاب", "مكة" for "مكة المكرمة")
  const correctWords = correctNoAl.split(' ');
  if (correctWords.length >= 2 && userNoAl.length >= 3 && userNoAl === correctWords[0]) {
    return true;
  }

  return false;
}

/**
 * Selects an unused question from the built-in bank for the requested letter and category.
 * Falls back to other categories for the same letter if the chosen category is exhausted.
 */
export function pickBankQuestion(
  letter: string,
  category: QuestionCategory,
  usedIds: Set<string>
): TriviaQuestion | null {
  const forLetter = QUESTIONS_BANK.filter((q) => q.letter === letter);
  if (forLetter.length === 0) return null;

  const inCategoryUnused =
    category === 'all'
      ? forLetter.filter((q) => !usedIds.has(q.id))
      : forLetter.filter((q) => q.category === category && !usedIds.has(q.id));

  if (inCategoryUnused.length > 0) {
    return inCategoryUnused[Math.floor(Math.random() * inCategoryUnused.length)];
  }

  const anyCategoryUnused = forLetter.filter((q) => !usedIds.has(q.id));
  if (anyCategoryUnused.length > 0) {
    return anyCategoryUnused[Math.floor(Math.random() * anyCategoryUnused.length)];
  }

  // If all bank questions for this letter were used, recycle from the same category or all
  const pool =
    category === 'all'
      ? forLetter
      : forLetter.filter((q) => q.category === category);
  const finalPool = pool.length > 0 ? pool : forLetter;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}
