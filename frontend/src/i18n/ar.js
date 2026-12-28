// Arabic copy. Wording is neutral so it reads the same for male and female students.
const plural = (n, forms) => {
  const r = new Intl.PluralRules('ar').select(n);
  return (forms[r] || forms.other).replace('{n}', n);
};

const students = (n) =>
  plural(n, { zero: 'لا يوجد أحد', one: 'طالب واحد', two: 'طالبان', few: '{n} طلاب', many: '{n} طالباً', other: '{n} طالب' });
const minutes = (n) =>
  plural(n, { zero: '{n} دقيقة', one: 'دقيقة واحدة', two: 'دقيقتان', few: '{n} دقائق', many: '{n} دقيقة', other: '{n} دقيقة' });

export default {
  appName: 'هَواك',
  langSwitch: 'English',
  langSwitchLabel: 'Switch to English',

  loc: {
    building: 'مبنى {n}',
    floor: ({ n }) => ({ 1: 'الدور الأول', 2: 'الدور الثاني', 3: 'الدور الثالث' }[n] || `الدور ${n}`),
    wing: 'الجناح {w}',
    room: 'قاعة {code}',
    metres: '{n} م',
  },

  count: {
    approx: ({ n }) => (n === 0 ? 'القاعة فارغة الآن' : `تقريباً ${students(n)}`),
    nowIn: ({ n }) => (n === 0 ? 'لا يوجد أحد فيها الآن' : `فيها الآن تقريباً ${students(n)}`),
    ofCapacity: ({ n, cap }) => (n === 0 ? 'لا يوجد أحد الآن' : `تقريباً ${n} من ${cap}`),
  },
  minutes: ({ n }) => minutes(n),

  status: {
    off: 'المكيّف مطفأ',
    offEmpty: 'القاعة فارغة الآن',
    offNoSuggestions: 'القاعة فارغة، ولا توجد قاعات مكيّفة قريبة',
    on: 'المكيّف يعمل، القاعة جاهزة',
    onCount: ({ n, cap }) => `تقريباً ${students(n)} من ${cap} مقعداً`,
    lectureSoon: 'محاضرة الساعة {time}',
    precool: ({ mins, time }) => `بعد ${minutes(mins)} · يبدأ التبريد تلقائياً الساعة ${time}`,
    precoolOn: ({ mins }) => `بعد ${minutes(mins)} · بدأ التبريد استعداداً للمحاضرة`,
    lectureNow: 'محاضرة جارية حتى {time}',
    closed: 'المبنى مغلق الآن',
    closedHours: 'أوقات الدوام من {open} إلى {close}',
  },

  suggest: {
    titleCooled: 'قاعات مكيّفة قريبة',
    hintCooled: 'الجلوس في إحداها يوفّر تشغيل قاعة كاملة',
    titleAny: 'قاعات قريبة متاحة للجلوس',
    tagCooled: 'مكيّفة الآن',
    tagIdle: 'فارغة',
    needsTurnOn: 'تحتاج تشغيل',
    listLabel: 'اختيار قاعة',
  },

  actions: {
    goTo: 'أذهب إلى قاعة {code}',
    turnOnMine: 'لا، شغّلوا مكيّف قاعتي',
    turnOn: 'شغّلوا المكيّف',
    turnOnNow: 'شغّلوا المكيّف الآن',
    turnOnNowNote: 'ستُستخدم القاعة لمحاضرة الساعة {time}',
    report: 'الإبلاغ عن مشكلة',
    back: 'رجوع',
    retry: 'حاول مرة أخرى',
    confirm: 'تأكيد',
    cancel: 'إلغاء',
  },

  starting: { title: 'جارٍ تشغيل المكيّف', hint: 'ننتظر تأكيد نظام التكييف' },
  started: {
    title: 'تم تشغيل المكيّف',
    autoOff: 'ينطفئ تلقائياً إذا فرغت القاعة {mins}',
  },
  failed: { title: 'تعذّر تشغيل المكيّف', hint: 'أبلغنا الصيانة تلقائياً' },

  timer: {
    title: 'إطفاء المكيّف بعد مدة محددة (اختياري)',
    none: 'لا',
    m30: '30 دقيقة',
    h1: 'ساعة',
    h2: 'ساعتان',
    custom: 'مدة أخرى',
    customLabel: 'المدة بالدقائق',
    customHelp: 'من {min} دقائق إلى وقت إغلاق المبنى ({max} دقيقة)',
    errMin: 'أقل مدة {min} دقائق',
    errMax: 'المبنى يُغلق بعد {max} دقيقة',
    errNumber: 'اكتب عدداً صحيحاً من الدقائق',
    cancelledNote: 'يُلغى المؤقت إذا دخل القاعة شخص آخر',
    set: 'سينطفئ المكيّف الساعة {time}',
    remove: 'إلغاء المؤقت',
    notAlone: 'المؤقت غير متاح لأن في القاعة أشخاصاً آخرين، وسينطفئ المكيّف تلقائياً بعد خروج الجميع',
  },

  goto: {
    label: 'التوجّه إلى',
    thanks: 'شكراً لك، هذا يوفّر تشغيل قاعة كاملة',
    idleHint: 'لتشغيل مكيّفها، صوّر الرمز الموجود على بابها',
    routeLater: 'وصف الطريق داخل المبنى سيُضاف لاحقاً',
  },

  errors: {
    notFound: 'لم نجد هذه القاعة',
    notFoundHint: 'يرجى التأكد من رقم القاعة والمحاولة مرة أخرى',
    network: 'تعذّر الاتصال',
    networkHint: 'يرجى التحقق من الاتصال بالإنترنت',
    generic: 'حدث خطأ غير متوقع',
    lectureInProgress: 'لا يمكن التشغيل أثناء محاضرة',
  },

  home: {
    title: 'التكييف على هواك، وقت الحاجة فقط',
    intro: 'صوّر الرمز الموجود على باب القاعة، أو اكتب رقمها هنا.',
    building: 'رقم المبنى',
    room: 'رقم القاعة',
    roomHelp: 'مثل 2A03',
    submit: 'عرض القاعة',
    errRoom: 'رقم القاعة يتكوّن من رقم الدور وحرف الجناح ورقمين، مثل 2A03',
    errBuilding: 'اكتب رقم المبنى',
  },

  report: {
    title: 'الإبلاغ عن مشكلة',
    question: 'ما المشكلة؟',
    notCooling: 'المكيّف لا يبرّد',
    tooCold: 'التكييف بارد جداً',
    onEmpty: 'المكيّف يعمل والقاعة فارغة',
    noise: 'صوت مزعج أو تسريب ماء',
    other: 'مشكلة أخرى',
    note: 'تفاصيل إضافية (اختياري)',
    submit: 'إرسال البلاغ',
    errType: 'يرجى اختيار نوع المشكلة',
    done: 'وصل البلاغ إلى الصيانة',
    doneHint: 'شكراً لك على المساعدة',
  },
};
