// Arabic for the form builder screens. DRAFT for native review. English is the key, so the English text stays in the code where it is used.
// Technical names (MIME, regular expression, GPS, QR, N/A) stay as they are.
export const BUILDER_AR: Record<string, string> = {
  "Publish": "انشر", "Save draft": "احفظ المسودة", "Save changes": "احفظ التغييرات", "Preview": "معاينة", "Edit": "تعديل", "Close": "إغلاق", "Saved": "تم الحفظ", "Unsaved changes": "تغييرات غير محفوظة",
  "Close builder": "أغلق المنشئ", "English title": "العنوان بالإنجليزية", "Category": "الفئة", "Add section": "أضف قسمًا", "Delete selected section": "احذف القسم المحدد",
  "Add field type": "أضف حقلًا", "Choose field…": "اختر نوع الحقل…", "SENTRIQ · FORM DESIGN": "SENTRIQ · تصميم النماذج", "LIVE PREVIEW": "معاينة مباشرة", "Preview language": "لغة المعاينة",
  "Field settings": "إعدادات الحقل", "English question": "السؤال بالإنجليزية", "English help text": "نص المساعدة بالإنجليزية", "Required answer": "إجابة إلزامية", "Section": "القسم",
  "Conditional behavior": "السلوك الشرطي", "Rules run against live Preview answers. Matching hide rules hide a field; when any show rule exists, at least one must match.": "تُطبَّق القواعد على إجابات المعاينة. قاعدة الإخفاء تخفي الحقل، وإذا وُجدت قاعدة إظهار فيجب أن تتحقق واحدة منها على الأقل.",
  "Add condition": "أضف شرطًا", "Choose source": "اختر المصدر", "True": "صحيح", "False": "خطأ", "Yes": "نعم", "No": "لا",
  "Minimum": "الحد الأدنى", "Maximum": "الحد الأقصى", "Unit": "الوحدة", "Precision": "الدقة", "Placeholder": "نص توضيحي", "Minimum length": "أقل طول", "Maximum length": "أقصى طول",
  "Minimum date": "أقرب تاريخ", "Maximum date": "أبعد تاريخ", "Timezone (explicit label)": "المنطقة الزمنية (نص صريح)", "Time semantics": "معنى الوقت", "Pattern (regular expression)": "النمط (تعبير نمطي)",
  "Maximum file size (bytes)": "أقصى حجم للملف (بايت)", "Maximum files": "أقصى عدد للملفات", "Minimum rows": "أقل عدد صفوف", "Maximum rows": "أقصى عدد صفوف", "Preview notice": "إشعار المعاينة", "Location prompt": "نص طلب الموقع",
  "Yes label (English)": "نص «نعم» بالإنجليزية", "Yes label (Arabic)": "نص «نعم» بالعربية", "No label (English)": "نص «لا» بالإنجليزية", "No label (Arabic)": "نص «لا» بالعربية", "Passing answer": "الإجابة الناجحة",
  "Date-time semantics": "معنى التاريخ والوقت", "Absolute instant": "لحظة مطلقة", "Local wall time": "الوقت المحلي", "Time format": "تنسيق الوقت", "24-hour": "24 ساعة", "12-hour display (24-hour stored)": "عرض 12 ساعة (يُحفظ بنظام 24 ساعة)",
  "Choices": "الخيارات", "Add choice": "أضف خيارًا", "Remove choice": "احذف الخيار", "Finding": "ملاحظة", "Required": "إلزامي", "Child fields": "الحقول الفرعية", "Add child field": "أضف حقلًا فرعيًا",
  "Repeating rows count as one answerable question. Preview only.": "الصفوف المتكررة تُحسب سؤالًا واحدًا قابلًا للإجابة. للمعاينة فقط.",
  "Local selection preview only; no secure storage or upload service is connected.": "اختيار محلي للمعاينة فقط. لا يوجد تخزين آمن ولا خدمة رفع متصلة.",
  "Safe arithmetic formula": "صيغة حسابية آمنة", "Only numeric fields and arithmetic are intended; arbitrary code is never evaluated.": "المقصود حقول رقمية وعمليات حسابية فقط. لا يُنفَّذ أي كود آخر.",
  "Acknowledgment (English)": "الإقرار بالإنجليزية", "Instruction (English)": "التعليمات بالإنجليزية", "Allowed record types (comma separated)": "أنواع السجلات المسموحة (مفصولة بفواصل)",
  "Limit references to this workspace (preview setting)": "حصر المراجع في مساحة العمل هذه (إعداد المعاينة)", "Active users only": "المستخدمون النشطون فقط", "Limit sites to this workspace (preview setting)": "حصر المواقع في مساحة العمل هذه (إعداد المعاينة)",
  "Selection scoring policy": "سياسة احتساب الاختيار", "Score each selected choice": "احسب درجة كل خيار محدد", "Use highest selected choice": "استخدم أعلى خيار محدد", "Accepted MIME types (comma separated)": "أنواع MIME المقبولة (مفصولة بفواصل)",
  "Decimal precision": "الدقة العشرية", "Rounding method": "طريقة التقريب", "Half up": "التقريب للأعلى عند النصف", "Half even": "التقريب لأقرب زوجي", "Truncate": "الاقتطاع",
  "Allow N/A in scoring": "اسمح بـ N/A في الدرجة", "Allow Unknown in scoring": "اسمح بـ «غير معروف» في الدرجة", "Score weight": "وزن الدرجة", "Include in local scoring preview": "أدرجه في معاينة الدرجة المحلية",
  "Answer control preview": "معاينة حقل الإجابة", "English section title": "عنوان القسم بالإنجليزية", "English description": "الوصف بالإنجليزية", "New questions are added to this selected section.": "تُضاف الأسئلة الجديدة إلى هذا القسم المحدد.",
  "Select or add a field": "اختر حقلًا أو أضف حقلًا", "Author reusable forms without site or inspector scheduling.": "أنشئ نماذج قابلة لإعادة الاستخدام دون جدولة للموقع أو المفتش.",
  "Delete field": "احذف الحقل", "Duplicate field": "انسخ الحقل", "Local scoring preview": "معاينة الدرجة المحلية", "Local score": "الدرجة المحلية", "Not configured": "غير مضبوطة",
  "Type name to simulate drawing": "اكتب الاسم لمحاكاة الرسم", "e.g. {{question-id}} + 4": "مثال: {{question-id}} + 4",
  "Required evidence · local selection only": "دليل مطلوب · اختيار محلي فقط", "Attach at least one evidence file to satisfy this requirement.": "أرفق ملف دليل واحدًا على الأقل لتلبية هذا الشرط.",
  "Preview responses are temporary and do not create an inspection record. Uploads are not stored.": "إجابات المعاينة مؤقتة ولا تُنشئ سجل تفتيش. الملفات المرفوعة لا تُحفظ.",
  "Manual latitude and longitude entry only. Device location is not requested.": "إدخال خطوط الطول والعرض يدويًا فقط. لا يُطلب موقع الجهاز.",
  "Local selection only; files are not uploaded or persisted.": "اختيار محلي فقط. لا تُرفع الملفات ولا تُحفظ.", "Not a certified electronic signature.": "ليس توقيعًا إلكترونيًا معتمدًا.",
  "Sample data only — not connected to live records": "بيانات تجريبية فقط، غير متصلة بسجلات حقيقية", "Enter valid numeric dependencies to calculate.": "أدخل قيمًا رقمية صالحة للحساب.",
  "Signature drawing preview ": "معاينة رسم التوقيع ", "Untitled question": "سؤال بلا عنوان", "Hide settings": "إخفاء الإعدادات", "Form settings": "إعدادات النموذج", "Add row": "أضف صفًا", "Remove row": "احذف الصف",
  "Choose…": "اختر…", "English · LTR": "English · LTR",
  "Draft saved.": "تم حفظ المسودة.", "Save failed": "تعذر الحفظ", "Publish failed": "تعذر النشر", "A form must keep at least one section.": "يجب أن يحتفظ النموذج بقسم واحد على الأقل.",
  "Delete this empty section?": "هل تحذف هذا القسم الفارغ؟",
  "equals": "يساوي", "not_equals": "لا يساوي", "greater_than": "أكبر من", "less_than": "أصغر من", "is_empty": "فارغ", "is_not_empty": "غير فارغ", "contains": "يحتوي على",
  "show": "أظهر", "hide": "أخفِ", "require": "اجعله إلزاميًا", "require_evidence": "اطلب دليلًا",
  // field type names
  "Short text": "نص قصير", "Long text": "نص طويل", "Integer": "عدد صحيح", "Decimal": "عدد عشري", "Date": "تاريخ", "Time": "وقت", "Date & time": "تاريخ ووقت", "Yes / No": "نعم / لا",
  "Single select": "اختيار واحد", "Multi-select": "اختيار متعدد", "Reference": "مرجع", "User": "مستخدم", "Site": "موقع", "Location": "الموقع الجغرافي", "Photo": "صورة", "File": "ملف", "Attestation": "إقرار",
  "Signature drawing": "رسم التوقيع", "Instruction": "تعليمات", "GPS coordinates": "إحداثيات GPS", "Barcode / QR": "باركود / QR", "Calculated": "محسوب", "Repeat group": "مجموعة متكررة",
  // builder toolbar, structure, read-only, validation, and preview strings
  "Check form": "فحص النموذج", "No validation issues found.": "لم يتم العثور على مشاكل في التحقق.", "Validation issues": "ملاحظات التحقق",
  "Section settings": "إعدادات القسم", "Move up": "تحريك لأعلى", "Move down": "تحريك لأسفل", "Move section up": "تحريك القسم لأعلى", "Move section down": "تحريك القسم لأسفل",
  "Remove rule": "حذف القاعدة", "Question ID": "معرّف السؤال", "I acknowledge": "أقرّ بذلك", "Enter a response": "أدخل إجابة",
  "Latitude, longitude (manual entry)": "خط العرض، خط الطول (إدخال يدوي)", "Building, floor, or area": "المبنى أو الطابق أو المنطقة",
  "Local scoring formula": "النقاط الموزونة المكتسبة ÷ إجمالي الوزن المحدد؛ تستخدم أسئلة نعم/لا إجابة النجاح وتُحسب الخيارات وفق درجاتها المحددة نسبةً إلى أعلى درجة.",
  "Evidence": "الدليل", "calculated result": "النتيجة المحسوبة", "Question": "السؤال", "KB": "كيلوبايت", "Repeating rows": "صفوف متكررة", "Row": "الصف",
  "Read-only": "للقراءة فقط", "Read-only preview · editing is disabled": "عرض للقراءة فقط · التعديل معطّل",
  "Reusable template authoring · saved to the server": "إنشاء نموذج قابل لإعادة الاستخدام · يُحفظ على الخادم",
  "Save the draft first, or press Close again to discard.": "احفظ المسودة أولًا، أو اضغط إغلاق مرة ثانية لتجاهل التغييرات.",
  "The limit is 150 answerable questions.": "الحد الأقصى 150 سؤالًا قابلًا للإجابة.",
  "Review due": "موعد المراجعة الدورية", "STRUCTURE": "البنية", "Show structure": "إظهار البنية", "Hide structure": "إخفاء البنية",
  "Rule source question": "سؤال المصدر للقاعدة", "Rule operator": "عامل القاعدة", "Rule comparison value": "قيمة المقارنة للقاعدة",
  "Rule target question": "السؤال المستهدف للقاعدة", "Rule effect": "تأثير القاعدة",
  "Choice English label": "تسمية الخيار بالإنجليزية", "Choice Arabic label": "تسمية الخيار بالعربية", "Choice score": "درجة الخيار",
  "Child field type": "نوع الحقل الفرعي", "Child English label": "تسمية الحقل الفرعي بالإنجليزية", "Child Arabic label": "تسمية الحقل الفرعي بالعربية",
  "Remove child field": "حذف الحقل الفرعي",
}
/** Translate a builder string. Unknown strings stay English (a test lists every string the builder uses). */
export const trBuilder = (rtl: boolean, en: string): string => (rtl ? BUILDER_AR[en] ?? en : en)
export const fieldsCount = (rtl: boolean, n: number): string => {
  if (!rtl) return `${n} ${n === 1 ? "field" : "fields"}`
  const r = Math.abs(n) % 100
  return n === 1 ? "حقل واحد" : n === 2 ? "حقلان" : r >= 3 && r <= 10 ? `${n} حقول` : `${n} حقلًا`
}
export const sectionsCountEn = (n: number) => `${n} ${n === 1 ? "section" : "sections"}`
export const questionsCountEn = (n: number) => `${n} ${n === 1 ? "question" : "questions"}`
