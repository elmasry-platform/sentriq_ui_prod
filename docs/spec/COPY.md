# COPY.md — exact bilingual copy inventory
Generated mechanically from the prototype source at `src/**` by extracting every `t('<en>', '<ar>')` call, in file order, deduplicated per file. This is the authoritative string table: the implementations must render these exact strings. Keys are the ordinal within the file (`<File>#<n>`), because the prototype has no key-based i18n catalogue: copy is inline.
Total strings: see per-file counts.

## src/components/shell/AppShell.tsx  (74 strings)
| key | EN | AR |
|---|---|---|
| AppShell.tsx#1 | Site | موقع |
| AppShell.tsx#2 | Finding | ملاحظة |
| AppShell.tsx#3 | Corrective Action | إجراء تصحيحي |
| AppShell.tsx#4 | Inspection | تفتيش |
| AppShell.tsx#5 | Person | فرد |
| AppShell.tsx#6 | SaaS Platform Governance | حوكمة وإدارة المنصة |
| AppShell.tsx#7 | Platform navigation | تنقل المنصة |
| AppShell.tsx#8 | Platform Overview | نظرة عامة على المنصة |
| AppShell.tsx#9 | Companies | الشركات المشتركة |
| AppShell.tsx#10 | Platform Operators | مشغّلو المنصة |
| AppShell.tsx#11 | Platform Invitations | دعوات المنصة |
| AppShell.tsx#12 | Platform Access | صلاحيات وحوكمة المنصة |
| AppShell.tsx#13 | Tenant Context Boundary | عزل بيئات الشركات |
| AppShell.tsx#14 | Platform Administration governs tenant provisioning and entitlements separately from daily company HSE operations. | تُدار الشركات والاشتراكات هنا بمعزل تام عن العمليات اليومية للسلامة داخل كل شركة. |
| AppShell.tsx#15 | Company Control | إدارة الشركة |
| AppShell.tsx#16 | Company navigation | تنقل الشركة |
| AppShell.tsx#17 | Company Home | الرئيسية للشركة |
| AppShell.tsx#18 | Operational Structure | الهيكل التشغيلي |
| AppShell.tsx#19 | Structure navigation | تنقل الهيكل |
| AppShell.tsx#20 | Sites | المواقع |
| AppShell.tsx#21 | Organizational Units | الوحدات التنظيمية |
| AppShell.tsx#22 | People | القوى العاملة |
| AppShell.tsx#23 | Engagements | الارتباطات الوظيفية |
| AppShell.tsx#24 | Governance | الحوكمة والصلاحيات |
| AppShell.tsx#25 | Governance navigation | تنقل الحوكمة |
| AppShell.tsx#26 | Company Access | صلاحيات الشركة |
| AppShell.tsx#27 | Module Availability | إتاحة الوحدات |
| AppShell.tsx#28 | Open HSE Workspace | فتح مساحة عمل HSE |
| AppShell.tsx#29 | HSE Command | قيادة السلامة HSE |
| AppShell.tsx#30 | HSE overview navigation | تنقل السلامة |
| AppShell.tsx#31 | HSE Overview | نظرة عامة على HSE |
| AppShell.tsx#32 | Forms & Execution | النماذج والتفتيش الميداني |
| AppShell.tsx#33 | HSE operations navigation | عمليات التفتيش |
| AppShell.tsx#34 | Forms Library | مكتبة القوالب العامة |
| AppShell.tsx#35 | Company Forms | نماذج الشركة |
| AppShell.tsx#36 | Inspections | عمليات التفتيش |
| AppShell.tsx#37 | Follow-Up & Closure | المتابعة والإغلاق |
| AppShell.tsx#38 | HSE follow-up navigation | الملاحظات والإجراءات |
| AppShell.tsx#39 | Findings | الملاحظات المرصودة |
| AppShell.tsx#40 | Corrective Actions | الإجراءات التصحيحية |
| AppShell.tsx#41 | Reports & Exports | التقارير والتصدير |
| AppShell.tsx#42 | Roadmap Phases | مراحل قادمة |
| AppShell.tsx#43 | Planned modules | وحدات مخططة |
| AppShell.tsx#44 | Hazards & Risk | المخاطر والتقييم |
| AppShell.tsx#45 | Planned | مخطط |
| AppShell.tsx#46 | Incident Management | إدارة الحوادث |
| AppShell.tsx#47 | Toggle navigation menu | فتح قائمة التنقل |
| AppShell.tsx#48 | Workspace switcher | مبدّل مساحات العمل |
| AppShell.tsx#49 | Platform | المنصة |
| AppShell.tsx#50 | Company | الشركة |
| AppShell.tsx#51 | HSE | السلامة HSE |
| AppShell.tsx#52 | Active tenant company | الشركة النشطة |
| AppShell.tsx#53 | Active isolated tenant context | نطاق الشركة النشط والمعزول |
| AppShell.tsx#54 | Search records | البحث في السجلات |
| AppShell.tsx#55 | Search IDs, sites, people | بحث بالرمز أو الموقع أو الفرد |
| AppShell.tsx#56 | Language selector | اختيار اللغة |
| AppShell.tsx#57 | Prototype Review Utility | أداة مراجعة النموذج |
| AppShell.tsx#58 | Session & Sign-In Entry | صفحة الجلسة وتسجيل الدخول |
| AppShell.tsx#59 | Tenant scope | نطاق الشركة |
| AppShell.tsx#60 | Scope | النطاق |
| AppShell.tsx#61 | Close menu | إغلاق القائمة |
| AppShell.tsx#62 | Quick search | البحث السريع |
| AppShell.tsx#63 | Type an ID (e.g. FND-001, ACT-039, INS-2026-015), site name, or person name. Results are strictly isolated to the active tenant. | اكتب رمز السجل (مثل FND-001 أو ACT-039) أو اسم الموقع أو الموظف. النتائج معزولة حصرياً للشركة النشطة. |
| AppShell.tsx#64 | No matching records in current tenant. | لا توجد سجلات مطابقة في الشركة الحالية. |
| AppShell.tsx#65 | Isolated Evaluation Utility | أداة تقييم ومراجعة معزولة |
| AppShell.tsx#66 | SENTRIQ Prototype Review Panel | لوحة مراجعة نموذج SENTRIQ |
| AppShell.tsx#67 | Hidden in normal customer mode. Toggle anytime via Alt+R or the user menu. | مخفية في وضع العميل الفعلي. يمكن فتحها أو إخفاؤها عبر Alt+R أو قائمة المستخدم. |
| AppShell.tsx#68 | Close review utility | إغلاق لوحة المراجعة |
| AppShell.tsx#69 | Frontend Simulation Boundary | حدود المحاكاة المحلية |
| AppShell.tsx#70 | All role permissions, tenant boundaries, file evidence, and invitations are simulated locally in browser localStorage (key: sentriq_enterprise_prototype_v2). Not production RBAC. | جميع الصلاحيات وعزل الشركات والمرفقات والدعوات محاكاة محلياً في المتصفح فقط وليست نظام صلاحيات خادم إنتاجي. |
| AppShell.tsx#71 | Active Tenant Context (Isolation Test) | الشركة النشطة (اختبار عزل البيانات) |
| AppShell.tsx#72 | Switch Simulated Persona (7 Locked Roles) | تبديل الدور المحاكى (7 أدوار معتمدة) |
| AppShell.tsx#73 | Reset Demo Data | إعادة ضبط البيانات التجريبية |
| AppShell.tsx#74 | Return to Customer View | العودة لواجهة العميل |

## src/pages/SignInPage.tsx  (14 strings)
| key | EN | AR |
|---|---|---|
| SignInPage.tsx#1 | SANDBOX UX PROTOTYPE | نموذج تجربة مستخدم معزول |
| SignInPage.tsx#2 | Operational QHSE & Workforce Readiness for Multi-Site Industry | منصة إدارة السلامة والجاهزية التشغيلية للمنشآت الصناعية متعددة المواقع |
| SignInPage.tsx#3 | Select an evaluation persona to inspect SENTRIQ across Platform Administration, Company Readiness, and Field HSE Operations. | اختر شخصية التقييم لاستعراض تجربة SENTRIQ عبر إدارة المنصة، ومساحة الشركة، وعمليات السلامة الميدانية. |
| SignInPage.tsx#4 | No live database, authentication, storage, or email services are connected. | لا يوجد أي اتصال بقواعد بيانات حقيقية أو مصادقة أو بريد إلكتروني. |
| SignInPage.tsx#5 | Session Expired or Invalid Token (Simulated State) | انتهت صلاحية الجلسة أو رمز الدخول غير صالح (حالة محاكاة) |
| SignInPage.tsx#6 | Your workspace session timed out after inactivity or following a role delegation change. Re-authenticate to continue. | انتهت الجلسة بسبب عدم النشاط أو تغير نطاق التفويض. يرجى إعادة تسجيل الدخول للمتابعة. |
| SignInPage.tsx#7 | Return to Evaluation Sign-In | العودة لاختيار جلسة التقييم |
| SignInPage.tsx#8 | Sign in to SENTRIQ | تسجيل الدخول إلى SENTRIQ |
| SignInPage.tsx#9 | Choose a role and active tenant context. Inside the app, press Alt+R anytime to open the isolated Review Panel. | اختر الدور والشركة النشطة. داخل التطبيق يمكنك الضغط على Alt+R لفتح لوحة المراجعة المعزولة. |
| SignInPage.tsx#10 | Tenant Company Context | سياق الشركة (المستأجر) |
| SignInPage.tsx#11 | Preview expired-session state | معاينة حالة انتهاء الجلسة |
| SignInPage.tsx#12 | Restore canonical seed data | استعادة البيانات القياسية |
| SignInPage.tsx#13 | Reset Seed | إعادة الضبط |
| SignInPage.tsx#14 | Continue to Workspace | الدخول إلى مساحة العمل |

## src/pages/company/CompanyAccessPage.tsx  (26 strings)
| key | EN | AR |
|---|---|---|
| CompanyAccessPage.tsx#1 | Company Access & Delegation Envelope | صلاحيات الشركة ونطاقات التفويض |
| CompanyAccessPage.tsx#2 | Manage delegated scope, direct allow/deny rules, and member invitations. Conflicting rules fail closed (Explicit Deny overrides broader Allow). | إدارة النطاقات المفوضة وقواعد السماح والرفض المباشر ودعوات الانضمام. عند التعارض يسود الرفض الصريح على السماح الأوسع. |
| CompanyAccessPage.tsx#3 | Effective Access & Rules | الصلاحيات الفعلية |
| CompanyAccessPage.tsx#4 | Company Invitations | دعوات الشركة |
| CompanyAccessPage.tsx#5 | Deny-Overrides-Allow Precedence (Frontend UX Simulation): | أولوية الرفض الصريح على السماح (محاكاة تجربة المستخدم): |
| CompanyAccessPage.tsx#6 | A task-level or site-level Explicit Deny always overrides a broader Company Allow. Company Admins operate strictly inside their delegation envelope. | الرفض الصريح على مستوى المهمة أو الموقع يلغي أي سماح أوسع على مستوى الشركة، ويعمل مسؤولو الشركة داخل حدود التفويض فقط. |
| CompanyAccessPage.tsx#7 | Key Company Members | أعضاء الشركة الرئيسيون |
| CompanyAccessPage.tsx#8 | Full Tenant Superadmin Scope (All company & HSE capabilities allowed) | صلاحية المدير الأعلى الكاملة داخل حدود الشركة |
| CompanyAccessPage.tsx#9 | Standard Role Inheritance (No custom allow/deny overrides configured) | صلاحيات الدور القياسية الموروثة (بدون استثناءات مخصصة) |
| CompanyAccessPage.tsx#10 | Select "Layla Mansour" on the left to inspect a delegated Company Admin envelope with explicit Task-level Deny overrides. | اختر "ليلى منصور" من القائمة لاستعراض نموذج التفويض المقيد وأولوية الرفض الصريح. |
| CompanyAccessPage.tsx#11 | Effective result: | النتيجة الفعلية: |
| CompanyAccessPage.tsx#12 | Allowed | مسموح |
| CompanyAccessPage.tsx#13 | Denied / Restricted | مرفوض / مقيّد |
| CompanyAccessPage.tsx#14 | Bounded: High/Critical closures blocked by Task-level Explicit Deny | مقيّد: الحالات الحرجة والعالية محجوبة برفض صريح على مستوى المهمة |
| CompanyAccessPage.tsx#15 | Inherited | موروث |
| CompanyAccessPage.tsx#16 | Allowed | سماح |
| CompanyAccessPage.tsx#17 | Denied | رفض |
| CompanyAccessPage.tsx#18 | Recipient Name | اسم المدعو |
| CompanyAccessPage.tsx#19 | Email (Simulated Local Invite) | البريد الإلكتروني (محاكاة) |
| CompanyAccessPage.tsx#20 | Issue Simulated Invite | إصدار دعوة محاكاة |
| CompanyAccessPage.tsx#21 | Invitee | المدعو |
| CompanyAccessPage.tsx#22 | Role & Scope | الدور والنطاق |
| CompanyAccessPage.tsx#23 | Expires | تاريخ الانتهاء |
| CompanyAccessPage.tsx#24 | Status | الحالة |
| CompanyAccessPage.tsx#25 | Action | إجراء |
| CompanyAccessPage.tsx#26 | Resend (Simulated) | إعادة إرسال (محاكاة) |

## src/pages/company/CompanyEntitlementsPage.tsx  (12 strings)
| key | EN | AR |
|---|---|---|
| CompanyEntitlementsPage.tsx#1 | Module Availability & Entitlements | إتاحة الوحدات والاستحقاقات التشغيلية |
| CompanyEntitlementsPage.tsx#2 | Company-level module availability grants versus targeted Superadmin exceptions configured by the Platform Owner. | إتاحة الوحدات على مستوى الشركة مقارنة بالاستثناءات الموجهة للمدير الأعلى والمضبوطة من مالك المنصة. |
| CompanyEntitlementsPage.tsx#3 | Company Grants vs. Targeted Superadmin Exceptions | منح الوحدات للشركة مقابل الاستثناءات الفردية المحددة |
| CompanyEntitlementsPage.tsx#4 | Modules are granted at the company tenant boundary with a configurable duration (default 365 days / 1 year). Platform Owners can modify grant runtime durations or add targeted Superadmin exceptions in Platform Administration. | تُمنح الوحدات على مستوى الشركة بمدة صلاحية قابلة للضبط (الافتراضي 365 يوماً / سنة واحدة)، ويمكن لمالك المنصة تعديلها أو إضافة استثناء موجه للمدير الأعلى. |
| CompanyEntitlementsPage.tsx#5 | Company-Level Module Availability | إتاحة الوحدات على مستوى الشركة |
| CompanyEntitlementsPage.tsx#6 | Duration: | المدة: |
| CompanyEntitlementsPage.tsx#7 | Expires: | ينتهي في: |
| CompanyEntitlementsPage.tsx#8 | Scheduled roadmap phase — not active | مرحلة خارطة طريق مخططة — غير مفعلة حالياً |
| CompanyEntitlementsPage.tsx#9 | Targeted Superadmin Exceptions | الاستثناءات الموجهة للمدير الأعلى |
| CompanyEntitlementsPage.tsx#10 | No targeted Superadmin exceptions configured for this company. | لا توجد استثناءات مخصصة للمدير الأعلى في هذه الشركة. |
| CompanyEntitlementsPage.tsx#11 | Beneficiary: | المستفيد: |
| CompanyEntitlementsPage.tsx#12 | Configured by: | ضُبط بواسطة: |

## src/pages/company/CompanyHomePage.tsx  (40 strings)
| key | EN | AR |
|---|---|---|
| CompanyHomePage.tsx#1 | Active since | نشطة منذ |
| CompanyHomePage.tsx#2 | sites | مواقع |
| CompanyHomePage.tsx#3 | org units | وحدات تنظيمية |
| CompanyHomePage.tsx#4 | workforce | قوى عاملة |
| CompanyHomePage.tsx#5 | Corporate operational readiness, multi-site structure, contractor supervision coverage, and module governance. | مركز جاهزية الشركة والهيكل التشغيلي متعدد المواقع وتغطية إشراف المقاولين وإتاحة الوحدات. |
| CompanyHomePage.tsx#6 | Invite people | دعوة أعضاء |
| CompanyHomePage.tsx#7 | Open HSE workspace | فتح مساحة عمل HSE |
| CompanyHomePage.tsx#8 | Setup readiness | جاهزية الإعداد التشغيلي |
| CompanyHomePage.tsx#9 | Complete remaining workforce and form readiness items so every site operates with full HSE coverage. | أكمل بنود القوى العاملة والنماذج المتبقية لضمان التغطية التشغيلية الكاملة في كافة المواقع. |
| CompanyHomePage.tsx#10 | Sites and structure | المواقع والهيكل التشغيلي |
| CompanyHomePage.tsx#11 | Manage sites | إدارة المواقع |
| CompanyHomePage.tsx#12 | Site | الموقع |
| CompanyHomePage.tsx#13 | Org unit links | ارتباطات الوحدات |
| CompanyHomePage.tsx#14 | People | الأفراد |
| CompanyHomePage.tsx#15 | Supervisor coverage | تغطية المشرفين |
| CompanyHomePage.tsx#16 | Open findings | ملاحظات مفتوحة |
| CompanyHomePage.tsx#17 | links | ارتباطاً |
| CompanyHomePage.tsx#18 | Per-site engagement ratio | نسبة لكل موقع |
| CompanyHomePage.tsx#19 | Enabled Workspaces | مساحات العمل المُفعّلة |
| CompanyHomePage.tsx#20 | HSE Operations Workspace | مساحة عمل الصحة والسلامة HSE |
| CompanyHomePage.tsx#21 | Your effective role: | دورك الفعلي: |
| CompanyHomePage.tsx#22 | Inspections & Field Runner | التفتيش والمشغّل الميداني |
| CompanyHomePage.tsx#23 | Enabled | مُفعّل |
| CompanyHomePage.tsx#24 | Findings & Corrective Actions | الملاحظات والإجراءات التصحيحية |
| CompanyHomePage.tsx#25 | Forms Library & Builder | مكتبة ومحرر النماذج |
| CompanyHomePage.tsx#26 | Reports & CSV Export | التقارير وتصدير CSV |
| CompanyHomePage.tsx#27 | Closure reviews are assigned separately from assignees. | تُسند مراجعة الإغلاق لمراجع مستقل عن المنفّذ. |
| CompanyHomePage.tsx#28 | Open HSE | فتح HSE |
| CompanyHomePage.tsx#29 | Platform administration is managed by the SENTRIQ platform team and is strictly isolated from company workspaces. | تُدار المنصة العامة بواسطة فريق SENTRIQ وهي معزولة تماماً عن مساحات عمل الشركات. |
| CompanyHomePage.tsx#30 | Sites, people, forms, and HSE records displayed here belong exclusively to this tenant. | جميع المواقع والأفراد والنماذج والسجلات المعروضة هنا تخص هذه الشركة حصرياً. |
| CompanyHomePage.tsx#31 | Recent activity | النشاط الأخير |
| CompanyHomePage.tsx#32 | View actions | عرض السجل |
| CompanyHomePage.tsx#33 | Invite Company Member (Simulated) | دعوة عضو للشركة (محاكاة محلية) |
| CompanyHomePage.tsx#34 | Full Name | الاسم الكامل |
| CompanyHomePage.tsx#35 | e.g. Kareem Mansour | مثال: كريم منصور |
| CompanyHomePage.tsx#36 | Corporate Email | البريد الإلكتروني الوظيفي |
| CompanyHomePage.tsx#37 | Role Assignment | الدور الوظيفي |
| CompanyHomePage.tsx#38 | Primary Site Scope | نطاق الموقع الأساسي |
| CompanyHomePage.tsx#39 | Cancel | إلغاء |
| CompanyHomePage.tsx#40 | Record Simulated Invitation | تسجيل الدعوة المحاكاة |

## src/pages/company/EngagementsPage.tsx  (50 strings)
| key | EN | AR |
|---|---|---|
| EngagementsPage.tsx#1 | Contractor Company is mandatory when Engagement Type is Contractor Worker. | يجب تحديد اسم شركة المقاولات إلزامياً عند اختيار نوع الارتباط (عامل مقاول). |
| EngagementsPage.tsx#2 | Sites | المواقع |
| EngagementsPage.tsx#3 | Organizational Units | الوحدات التنظيمية |
| EngagementsPage.tsx#4 | People | القوى العاملة |
| EngagementsPage.tsx#5 | Engagements | الارتباطات الوظيفية |
| EngagementsPage.tsx#6 | Worker Engagements & Supervisor Coverage | الارتباطات الوظيفية وتغطية المشرفين |
| EngagementsPage.tsx#7 | A worker may hold multiple Engagements (at most one optional Primary). Internal Supervisor access is assigned_read with notes_only write. | يمكن للعامل أن يحمل ارتباطات متعددة (بارتباط أساسي اختياري واحد كحد أقصى). صلاحية المشرف الداخلي قراءة للمكلّف وملاحظات فقط للكتابة. |
| EngagementsPage.tsx#8 | Add Engagement | إضافة ارتباط وظيفي |
| EngagementsPage.tsx#9 | All Engagements | كل الارتباطات |
| EngagementsPage.tsx#10 | Missing Contractor Company | بدون شركة مقاولات |
| EngagementsPage.tsx#11 | Missing Internal Supervisor | بدون مشرف داخلي |
| EngagementsPage.tsx#12 | All 6 engagement types | جميع أنواع الارتباط (6) |
| EngagementsPage.tsx#13 | Person | العامل |
| EngagementsPage.tsx#14 | Engagement Type & Contractor | نوع الارتباط والمقاول |
| EngagementsPage.tsx#15 | Site & Org Unit | الموقع والوحدة |
| EngagementsPage.tsx#16 | Internal Supervisor | المشرف الداخلي |
| EngagementsPage.tsx#17 | Dates | الفترة |
| EngagementsPage.tsx#18 | Actions | إجراءات |
| EngagementsPage.tsx#19 | Primary Engagement | ارتباط أساسي |
| EngagementsPage.tsx#20 | Additional / Non-primary | ارتباط إضافي |
| EngagementsPage.tsx#21 | Contractor Company required | شركة المقاولات مطلوبة |
| EngagementsPage.tsx#22 | Unassigned (Action needed) | غير معيّن (يتطلب إجراء) |
| EngagementsPage.tsx#23 | Optional (None) | اختياري (لا يوجد) |
| EngagementsPage.tsx#24 | Notes | الملاحظات |
| EngagementsPage.tsx#25 | Remediate | تصحيح |
| EngagementsPage.tsx#26 | Edit | تعديل |
| EngagementsPage.tsx#27 | Previous | السابق |
| EngagementsPage.tsx#28 | Next | التالي |
| EngagementsPage.tsx#29 | Engagement Detail & Internal Supervisor Notes | تفاصيل الارتباط وملاحظات المشرف الداخلي |
| EngagementsPage.tsx#30 | Internal Supervisor permissions: assigned_read on engagement fields, notes_only for write operations. | صلاحيات المشرف الداخلي: قراءة فقط لبيانات الارتباط (assigned_read) وكتابة الملاحظات الإشرافية فقط (notes_only). |
| EngagementsPage.tsx#31 | Supervisor Access Mode: | وضع صلاحية المشرف: |
| EngagementsPage.tsx#32 | Supervisor Field Notes | ملاحظات المشرف الميدانية |
| EngagementsPage.tsx#33 | No supervisor notes recorded yet. | لا توجد ملاحظات إشرافية مسجلة بعد. |
| EngagementsPage.tsx#34 | Append Supervisor Note (notes_only write) | إضافة ملاحظة إشرافية (كتابة ملاحظات فقط) |
| EngagementsPage.tsx#35 | Log induction check, PPE verification, or task supervision note... | دوّن ملاحظة التحقق من التوجيه أو معدات الوقاية... |
| EngagementsPage.tsx#36 | Add Note | إضافة ملاحظة |
| EngagementsPage.tsx#37 | Edit / Remediate Engagement | تعديل أو استكمال الارتباط الوظيفي |
| EngagementsPage.tsx#38 | Add Worker Engagement | إضافة ارتباط وظيفي جديد |
| EngagementsPage.tsx#39 | Worker / Person | الفرد / العامل |
| EngagementsPage.tsx#40 | Engagement Type (6 Locked Types) | نوع الارتباط الوظيفي |
| EngagementsPage.tsx#41 | Contractor Company (Required for Contractor Worker) | شركة المقاولات (إلزامي لعامل المقاول) |
| EngagementsPage.tsx#42 | Site | الموقع |
| EngagementsPage.tsx#43 | Organizational Unit | الوحدة التنظيمية |
| EngagementsPage.tsx#44 | Internal Supervisor (Conditional · assigned_read / notes_only) | المشرف الداخلي |
| EngagementsPage.tsx#45 | None assigned | غير معيّن |
| EngagementsPage.tsx#46 | Designate as Primary Engagement (optional — automatically clears any previous Primary on this worker) | تعيين كارتباط أساسي (اختياري — يلغي تلقائياً أي ارتباط أساسي سابق لنفس الفرد) |
| EngagementsPage.tsx#47 | Start Date | تاريخ البدء |
| EngagementsPage.tsx#48 | End Date (Optional) | تاريخ الانتهاء (اختياري) |
| EngagementsPage.tsx#49 | Cancel | إلغاء |
| EngagementsPage.tsx#50 | Save Engagement | حفظ الارتباط |

## src/pages/company/OrgUnitsPage.tsx  (24 strings)
| key | EN | AR |
|---|---|---|
| OrgUnitsPage.tsx#1 | Sites | المواقع |
| OrgUnitsPage.tsx#2 | Organizational Units | الوحدات التنظيمية |
| OrgUnitsPage.tsx#3 | People | القوى العاملة |
| OrgUnitsPage.tsx#4 | Engagements | الارتباطات الوظيفية |
| OrgUnitsPage.tsx#5 | Add Organizational Unit | إضافة وحدة تنظيمية |
| OrgUnitsPage.tsx#6 | Organizational Unit | الوحدة التنظيمية |
| OrgUnitsPage.tsx#7 | Linked Sites (Many-to-Many) | المواقع المرتبطة |
| OrgUnitsPage.tsx#8 | Active Engagements | الارتباطات الوظيفية |
| OrgUnitsPage.tsx#9 | Actions | إجراءات |
| OrgUnitsPage.tsx#10 | No sites linked | غير مرتبطة بمواقع |
| OrgUnitsPage.tsx#11 | Linked Sites | ربط المواقع |
| OrgUnitsPage.tsx#12 | Edit | تعديل |
| OrgUnitsPage.tsx#13 | Manage Linked Sites: | ربط المواقع بالوحدة: |
| OrgUnitsPage.tsx#14 | Select all Sites where this Organizational Unit operates (many-to-many relationship). | حدد جميع المواقع التي تعمل بها هذه الوحدة التنظيمية (علاقة متعدد-إلى-متعدد). |
| OrgUnitsPage.tsx#15 | Cancel | إلغاء |
| OrgUnitsPage.tsx#16 | Save Site Links | حفظ ارتباطات المواقع |
| OrgUnitsPage.tsx#17 | Edit Organizational Unit | تعديل الوحدة التنظيمية |
| OrgUnitsPage.tsx#18 | Create Organizational Unit | إضافة وحدة تنظيمية جديدة |
| OrgUnitsPage.tsx#19 | Unit Name (English) | اسم الوحدة (بالإنجليزية) |
| OrgUnitsPage.tsx#20 | Unit Code | رمز الوحدة |
| OrgUnitsPage.tsx#21 | Unit Name (Arabic) | اسم الوحدة (بالعربية) |
| OrgUnitsPage.tsx#22 | Operational Scope | النطاق التشغيلي |
| OrgUnitsPage.tsx#23 | Link to Sites | ربط بالمواقع |
| OrgUnitsPage.tsx#24 | Save Unit | حفظ الوحدة |

## src/pages/company/PeoplePage.tsx  (37 strings)
| key | EN | AR |
|---|---|---|
| PeoplePage.tsx#1 | Sites | المواقع |
| PeoplePage.tsx#2 | Organizational Units | الوحدات التنظيمية |
| PeoplePage.tsx#3 | People | القوى العاملة |
| PeoplePage.tsx#4 | Engagements | الارتباطات الوظيفية |
| PeoplePage.tsx#5 | Workforce Directory (HSE Minimal Scope) | دليل القوى العاملة لعمليات السلامة |
| PeoplePage.tsx#6 | Focused HSE operational workforce identities, site assignments, and multiple worker engagements (no HR/payroll bloat). | سجل هويات العاملين والمقاولين المرتبطين بالمواقع والارتباطات الوظيفية لعمليات السلامة. |
| PeoplePage.tsx#7 | Manage Engagements | إدارة الارتباطات |
| PeoplePage.tsx#8 | Add Person | إضافة فرد |
| PeoplePage.tsx#9 | Search name, badge ID, email... | بحث بالاسم أو الرقم أو البريد... |
| PeoplePage.tsx#10 | All sites | كل المواقع |
| PeoplePage.tsx#11 | Person | الاسم والهوية |
| PeoplePage.tsx#12 | Company Role | الدور في الشركة |
| PeoplePage.tsx#13 | Primary Site | الموقع الأساسي |
| PeoplePage.tsx#14 | Status | الحالة |
| PeoplePage.tsx#15 | Actions | إجراءات |
| PeoplePage.tsx#16 | active | نشط |
| PeoplePage.tsx#17 | Primary: | أساسي: |
| PeoplePage.tsx#18 | No primary designated (optional) | بدون ارتباط أساسي (اختياري) |
| PeoplePage.tsx#19 | Profile | الملف |
| PeoplePage.tsx#20 | Suspend | إيقاف |
| PeoplePage.tsx#21 | Activate | تفعيل |
| PeoplePage.tsx#22 | Previous | السابق |
| PeoplePage.tsx#23 | Next | التالي |
| PeoplePage.tsx#24 | Email | البريد |
| PeoplePage.tsx#25 | Role | الدور |
| PeoplePage.tsx#26 | Worker Engagements | الارتباطات الوظيفية للفرد |
| PeoplePage.tsx#27 | Primary Engagement | الارتباط الأساسي |
| PeoplePage.tsx#28 | Contractor Firm: | شركة المقاولات: |
| PeoplePage.tsx#29 | Add Workforce Person | إضافة فرد للقوى العاملة |
| PeoplePage.tsx#30 | Minimal HSE workforce identity. Add worker engagements separately to configure contractor or multi-site assignments. | تسجيل هوية الفرد لعمليات السلامة. يمكن إضافة ارتباط واحد أو أكثر له لاحقاً. |
| PeoplePage.tsx#31 | Full Name (English) | الاسم الكامل (بالإنجليزية) |
| PeoplePage.tsx#32 | Full Name (Arabic) | الاسم الكامل (بالعربية) |
| PeoplePage.tsx#33 | Email Address | البريد الإلكتروني |
| PeoplePage.tsx#34 | Job Title | المسمى الوظيفي |
| PeoplePage.tsx#35 | Membership Role | مستوى العضوية |
| PeoplePage.tsx#36 | Cancel | إلغاء |
| PeoplePage.tsx#37 | Add Person | إضافة الفرد |

## src/pages/company/SitesPage.tsx  (43 strings)
| key | EN | AR |
|---|---|---|
| SitesPage.tsx#1 | Sites | المواقع |
| SitesPage.tsx#2 | Organizational Units | الوحدات التنظيمية |
| SitesPage.tsx#3 | People | القوى العاملة |
| SitesPage.tsx#4 | Engagements | الارتباطات الوظيفية |
| SitesPage.tsx#5 | Operational Sites | المواقع التشغيلية |
| SitesPage.tsx#6 | Sites are identified by human-readable names and operational codes — never raw UUIDs. Linked many-to-many with Organizational Units. | تُعرّف المواقع بأسماء واضحة ورموز تشغيلية — دون استخدام معرّفات UUID خام — وترتبط بعلاقة متعدد-إلى-متعدد مع الوحدات التنظيمية. |
| SitesPage.tsx#7 | Restore sites list | إظهار قائمة المواقع |
| SitesPage.tsx#8 | Preview empty state | معاينة الحالة الفارغة |
| SitesPage.tsx#9 | Add Site | إضافة موقع |
| SitesPage.tsx#10 | Filter by site name, code, or area... | تصفية باسم الموقع أو الرمز... |
| SitesPage.tsx#11 | sites shown | مواقع معروضة |
| SitesPage.tsx#12 | No operational sites configured yet | لا توجد مواقع تشغيلية مضافة بعد |
| SitesPage.tsx#13 | Create your first operational Site with a human-readable code (e.g. NSM-PN) before linking Organizational Units or starting field inspections. | أنشئ الموقع التشغيلي الأول برمز واضح قبل ربط الوحدات التنظيمية أو بدء جولات التفتيش. |
| SitesPage.tsx#14 | Create First Site | إنشاء الموقع الأول |
| SitesPage.tsx#15 | Site & Code | الموقع والرمز |
| SitesPage.tsx#16 | Linked Org Units | الوحدات التنظيمية المرتبطة |
| SitesPage.tsx#17 | People | الأفراد |
| SitesPage.tsx#18 | Supervisor Coverage | تغطية الإشراف |
| SitesPage.tsx#19 | Open Findings | ملاحظات مفتوحة |
| SitesPage.tsx#20 | Status | الحالة |
| SitesPage.tsx#21 | Actions | إجراءات |
| SitesPage.tsx#22 | units linked | وحدات |
| SitesPage.tsx#23 | None linked | لا يوجد |
| SitesPage.tsx#24 | Details | تفاصيل |
| SitesPage.tsx#25 | Edit | تعديل |
| SitesPage.tsx#26 | Workforce | الأفراد |
| SitesPage.tsx#27 | Supervisor Cov. | تغطية الإشراف |
| SitesPage.tsx#28 | Linked Organizational Units (Many-to-Many) | الوحدات التنظيمية المرتبطة بالموقع |
| SitesPage.tsx#29 | Site Superintendent: | مدير الموقع: |
| SitesPage.tsx#30 | Manage Org Unit Links | إدارة ارتباطات الوحدات |
| SitesPage.tsx#31 | Edit Site | تعديل بيانات الموقع |
| SitesPage.tsx#32 | Create Operational Site | إضافة موقع تشغيلي جديد |
| SitesPage.tsx#33 | Define a clear human-readable name and short operational site code. | أدخل اسماً واضحاً ورمزاً تشغيلياً مختصراً للموقع. |
| SitesPage.tsx#34 | Site Name (English) | اسم الموقع (بالإنجليزية) |
| SitesPage.tsx#35 | Site Code | رمز الموقع |
| SitesPage.tsx#36 | Site Name (Arabic) | اسم الموقع (بالعربية) |
| SitesPage.tsx#37 | Facility Location / Sector | الموقع الجغرافي / القطاع |
| SitesPage.tsx#38 | Site Lead | مسؤول الموقع |
| SitesPage.tsx#39 | Operational Status | الحالة التشغيلية |
| SitesPage.tsx#40 | Active | نشط |
| SitesPage.tsx#41 | Commissioning | قيد التهيئة |
| SitesPage.tsx#42 | Cancel | إلغاء |
| SitesPage.tsx#43 | Save Site | حفظ الموقع |

## src/pages/hse/ActionDetailPage.tsx  (38 strings)
| key | EN | AR |
|---|---|---|
| ActionDetailPage.tsx#1 | Corrective Action not found in active tenant. | الإجراء التصحيحي غير موجود في الشركة النشطة. |
| ActionDetailPage.tsx#2 | A clear return reason is mandatory before returning a Closure Request to the assignee. | يجب إدخال سبب واضح وإلزامي قبل إعادة طلب الإغلاق إلى المكلّف بالتنفيذ. |
| ActionDetailPage.tsx#3 | Corrective Actions register | سجل الإجراءات التصحيحية |
| ActionDetailPage.tsx#4 | Origin chain: | سلسلة المصدر: |
| ActionDetailPage.tsx#5 | Assignee: | المكلّف: |
| ActionDetailPage.tsx#6 | Reviewer: | المراجع المستقل: |
| ActionDetailPage.tsx#7 | Returned from Closure Review: | أُعيد من مراجعة الإغلاق للسبب التالي: |
| ActionDetailPage.tsx#8 | Start Work (Move to In Progress) | بدء التنفيذ (تحويل إلى قيد التنفيذ) |
| ActionDetailPage.tsx#9 | Acknowledges assignment and logs active remediation. | تأكيد استلام المهمة وبدء المعالجة الميدانية. |
| ActionDetailPage.tsx#10 | Submit work update or request independent closure verification | تسجيل تحديث التنفيذ أو تقديم طلب مراجعة الإغلاق المستقلة |
| ActionDetailPage.tsx#11 | Describe completed corrective work, parts installed, and verification test... | اشرح العمل التصحيحي المنفّذ والقطع المستبدلة ونتيجة الفحص... |
| ActionDetailPage.tsx#12 | Attach simulated completion photo evidence | إرفاق صورة إثبات الإنجاز (محاكاة محلية) |
| ActionDetailPage.tsx#13 | Request Closure Verification | تقديم طلب اعتماد الإغلاق |
| ActionDetailPage.tsx#14 | Approve & Close Action | اعتماد وإغلاق الإجراء |
| ActionDetailPage.tsx#15 | Return to Assignee | إعادة للمكلّف |
| ActionDetailPage.tsx#16 | Independent Reviewer check passed (reviewer is distinct from assignee). | تحقق الاستقلالية مستوفى (المراجع مختلف عن المنفّذ). |
| ActionDetailPage.tsx#17 | Closure Approval Restricted | اعتماد الإغلاق مقيّد بالحوكمة |
| ActionDetailPage.tsx#18 | Verified and closed on | تم التحقق واعتماد الإغلاق بتاريخ |
| ActionDetailPage.tsx#19 | Corrective work scope & traceability | نطاق العمل التصحيحي والارتباط المصدر |
| ActionDetailPage.tsx#20 | Source Finding | الملاحظة المصدر |
| ActionDetailPage.tsx#21 | View originating non-conformance & question | عرض تفاصيل عدم المطابقة والسؤال |
| ActionDetailPage.tsx#22 | Originating Inspection | سجل التفتيش الأصل |
| ActionDetailPage.tsx#23 | Inspect complete field checklist submission | استعراض قائمة الفحص الميداني الكاملة |
| ActionDetailPage.tsx#24 | Remediation & verification evidence | أدلة التنفيذ والتحقق المرفقة |
| ActionDetailPage.tsx#25 | No completion evidence attached yet. Evidence is captured when submitting a Closure Request. | لم يتم إرفاق أدلة إنجاز بعد. يتم إرفاقها عند تقديم طلب اعتماد الإغلاق. |
| ActionDetailPage.tsx#26 | Audit history & lifecycle log | سجل التدقيق وتغييرات الحالة |
| ActionDetailPage.tsx#27 | Separation of duties & SLA dates | فصل المهام وتواريخ الاستحقاق |
| ActionDetailPage.tsx#28 | Assignee (Executor) | المكلّف بالتنفيذ |
| ActionDetailPage.tsx#29 | Closure Reviewer | مراجع الإغلاق المستقل |
| ActionDetailPage.tsx#30 | Created date | تاريخ الإنشاء |
| ActionDetailPage.tsx#31 | Response due | استحقاق الاستجابة |
| ActionDetailPage.tsx#32 | Closure due | استحقاق الإغلاق |
| ActionDetailPage.tsx#33 | Governance enforcement: Assignees cannot close their own action. Closure verification requires an independent reviewer. | ضابط الحوكمة: لا يمكن للمكلّف بالتنفيذ إغلاق إجرائه ذاتياً، ويتطلب الإغلاق اعتماداً من مراجع مستقل. |
| ActionDetailPage.tsx#34 | Return Closure Request to Assignee | إعادة طلب الإغلاق إلى المكلّف بالتنفيذ |
| ActionDetailPage.tsx#35 | Mandatory Return Reason | سبب الإعادة الإلزامي |
| ActionDetailPage.tsx#36 | Explain what physical evidence or field remediation is missing before closure can be approved... | وضّح الأدلة أو المعالجات الميدانية الناقصة المطلوب استكمالها قبل اعتماد الإغلاق... |
| ActionDetailPage.tsx#37 | Cancel | إلغاء |
| ActionDetailPage.tsx#38 | Confirm Return to In Progress | تأكيد الإعادة لاستكمال التنفيذ |

## src/pages/hse/ActionsListPage.tsx  (13 strings)
| key | EN | AR |
|---|---|---|
| ActionsListPage.tsx#1 | Corrective Actions Register | سجل الإجراءات التصحيحية |
| ActionsListPage.tsx#2 | My assigned / review queue | مهامي ومراجعاتي فقط |
| ActionsListPage.tsx#3 | Search ID, title, assignee... | بحث بالرمز أو المكلّف... |
| ActionsListPage.tsx#4 | Site: All | الموقع: الكل |
| ActionsListPage.tsx#5 | ID & Corrective Action | الإجراء التصحيحي |
| ActionsListPage.tsx#6 | Origin Chain | سلسلة المصدر |
| ActionsListPage.tsx#7 | Site | الموقع |
| ActionsListPage.tsx#8 | Assignee | المكلّف بالتنفيذ |
| ActionsListPage.tsx#9 | Independent Reviewer | مراجع الإغلاق |
| ActionsListPage.tsx#10 | Lifecycle | المرحلة |
| ActionsListPage.tsx#11 | Due | الاستحقاق |
| ActionsListPage.tsx#12 | Previous | السابق |
| ActionsListPage.tsx#13 | Next | التالي |

## src/pages/hse/CompanyFormsPage.tsx  (25 strings)
| key | EN | AR |
|---|---|---|
| CompanyFormsPage.tsx#1 | Company Forms | نماذج الشركة المعتمدة والمسودات |
| CompanyFormsPage.tsx#2 | Tenant-owned inspection templates with controlled Draft, Revision, and Published lifecycle states. | قوالب التفتيش الخاصة بالشركة مع التحكم الكامل بحالات المسودة والإصدارات والنشر الميداني. |
| CompanyFormsPage.tsx#3 | Browse Public Library | مكتبة القوالب العامة |
| CompanyFormsPage.tsx#4 | Create Blank Form | إنشاء نموذج جديد |
| CompanyFormsPage.tsx#5 | All | الكل |
| CompanyFormsPage.tsx#6 | Published | منشور |
| CompanyFormsPage.tsx#7 | Draft | مسودة |
| CompanyFormsPage.tsx#8 | Archived | مؤرشف |
| CompanyFormsPage.tsx#9 | Form Template | النموذج |
| CompanyFormsPage.tsx#10 | Revision | الإصدار |
| CompanyFormsPage.tsx#11 | Status | الحالة |
| CompanyFormsPage.tsx#12 | Owner & Updated | المالك وآخر تحديث |
| CompanyFormsPage.tsx#13 | Actions | إجراءات |
| CompanyFormsPage.tsx#14 | sections | أقسام |
| CompanyFormsPage.tsx#15 | questions | أسئلة |
| CompanyFormsPage.tsx#16 | Copied from Public Library | منسوخ من المكتبة العامة |
| CompanyFormsPage.tsx#17 | Builder | المحرر |
| CompanyFormsPage.tsx#18 | Clone Rev | استنساخ |
| CompanyFormsPage.tsx#19 | Inspect | تفتيش |
| CompanyFormsPage.tsx#20 | Create Blank Company Form | إنشاء نموذج فحص جديد للشركة |
| CompanyFormsPage.tsx#21 | Form Code | رمز النموذج |
| CompanyFormsPage.tsx#22 | Form Title (English) | عنوان النموذج (بالإنجليزية) |
| CompanyFormsPage.tsx#23 | Form Title (Arabic) | عنوان النموذج (بالعربية) |
| CompanyFormsPage.tsx#24 | Cancel | إلغاء |
| CompanyFormsPage.tsx#25 | Open in Form Builder | فتح في محرر النماذج |

## src/pages/hse/FindingDetailPage.tsx  (43 strings)
| key | EN | AR |
|---|---|---|
| FindingDetailPage.tsx#1 | Finding not found in active tenant. | الملاحظة غير موجودة في الشركة الحالية. |
| FindingDetailPage.tsx#2 | Governance rule: The Corrective Action Assignee and Closure Reviewer must be two separate people. | قاعدة حوكمة: يجب أن يكون المكلّف بتنفيذ الإجراء التصحيحي ومراجع الإغلاق شخصين مختلفين. |
| FindingDetailPage.tsx#3 | Findings register | سجل الملاحظات المرصودة |
| FindingDetailPage.tsx#4 | Case reference: | مرجع الملف: |
| FindingDetailPage.tsx#5 | Raised on | تم الرصد بتاريخ |
| FindingDetailPage.tsx#6 | Open Corrective Action | فتح الإجراء التصحيحي |
| FindingDetailPage.tsx#7 | Create Corrective Action | إنشاء إجراء تصحيحي |
| FindingDetailPage.tsx#8 | Recorded non-conformance observation | تفاصيل عدم المطابقة المرصودة |
| FindingDetailPage.tsx#9 | Source inspection & question traceability | التتبع الكامل للتفتيش والسؤال المصدر |
| FindingDetailPage.tsx#10 | Open source inspection | فتح سجل التفتيش |
| FindingDetailPage.tsx#11 | Source Inspection | التفتيش المصدر |
| FindingDetailPage.tsx#12 | Where it was found | موقع الرصد الميداني |
| FindingDetailPage.tsx#13 | Section: | القسم: |
| FindingDetailPage.tsx#14 | Recorded triggering answer: | الإجابة المسجّلة المسببة للملاحظة: |
| FindingDetailPage.tsx#15 | Attached field evidence | الأدلة والصور الميدانية المرفقة |
| FindingDetailPage.tsx#16 | No photo attachment logged on source response. | لم يتم إرفاق صورة مع الإجابة المصدر. |
| FindingDetailPage.tsx#17 | Case activity & audit trail | سجل النشاط والتدقيق الزمني |
| FindingDetailPage.tsx#18 | Initial finding creation logged. | تم توثيق إنشاء الملاحظة. |
| FindingDetailPage.tsx#19 | Ownership & SLA | المسؤولية ومواعيد الاستحقاق |
| FindingDetailPage.tsx#20 | Finding owner | مسؤول الملاحظة |
| FindingDetailPage.tsx#21 | Site | الموقع |
| FindingDetailPage.tsx#22 | Raised date | تاريخ الرصد |
| FindingDetailPage.tsx#23 | Target due date | تاريخ الاستحقاق |
| FindingDetailPage.tsx#24 | Linked Corrective Actions | الإجراءات التصحيحية المرتبطة |
| FindingDetailPage.tsx#25 | No Corrective Action assigned yet | لم يُربط إجراء تصحيحي بعد |
| FindingDetailPage.tsx#26 | Assign an action owner and an independent closure reviewer to track remediation. | قم بتعيين مسؤول للتنفيذ ومراجع إغلاق مستقل لمتابعة المعالجة. |
| FindingDetailPage.tsx#27 | Assign Corrective Action | إسناد إجراء تصحيحي |
| FindingDetailPage.tsx#28 | Assignee: | المكلّف: |
| FindingDetailPage.tsx#29 | Reviewer: | المراجع المستقل: |
| FindingDetailPage.tsx#30 | Create Corrective Action | إنشاء إجراء تصحيحي مرتبط بالملاحظة |
| FindingDetailPage.tsx#31 | Corrective Action Title | عنوان الإجراء التصحيحي |
| FindingDetailPage.tsx#32 | Corrective Work Scope & Verification Criteria | نطاق العمل التصحيحي ومعايير التحقق |
| FindingDetailPage.tsx#33 | Action Assignee (Executes Work) | المكلّف بالتنفيذ |
| FindingDetailPage.tsx#34 | Independent Closure Reviewer | مراجع اعتماد الإغلاق المستقل |
| FindingDetailPage.tsx#35 | Priority | الأولوية |
| FindingDetailPage.tsx#36 | Critical | حرج |
| FindingDetailPage.tsx#37 | High | عالٍ |
| FindingDetailPage.tsx#38 | Medium | متوسط |
| FindingDetailPage.tsx#39 | Low | منخفض |
| FindingDetailPage.tsx#40 | Target Closure Due Date | تاريخ استحقاق الإغلاق |
| FindingDetailPage.tsx#41 | Cancel | إلغاء |
| FindingDetailPage.tsx#42 | Create & Assign Action | إنشاء وإسناد الإجراء |
| FindingDetailPage.tsx#43 | Print / Save as PDF | طباعة / حفظ بصيغة PDF |

## src/pages/hse/FindingsListPage.tsx  (19 strings)
| key | EN | AR |
|---|---|---|
| FindingsListPage.tsx#1 | Findings Register | سجل الملاحظات المرصودة |
| FindingsListPage.tsx#2 | Search ID, title, owner... | بحث بالرمز أو المالك... |
| FindingsListPage.tsx#3 | Severity: All | الخطورة: الكل |
| FindingsListPage.tsx#4 | Critical | حرج |
| FindingsListPage.tsx#5 | High | عالٍ |
| FindingsListPage.tsx#6 | Medium | متوسط |
| FindingsListPage.tsx#7 | Low | منخفض |
| FindingsListPage.tsx#8 | Site: All | الموقع: الكل |
| FindingsListPage.tsx#9 | Finding | الملاحظة |
| FindingsListPage.tsx#10 | Site | الموقع |
| FindingsListPage.tsx#11 | Source Inspection | التفتيش المصدر |
| FindingsListPage.tsx#12 | Severity | الخطورة |
| FindingsListPage.tsx#13 | Status | الحالة |
| FindingsListPage.tsx#14 | Linked Action | الإجراء المرتبط |
| FindingsListPage.tsx#15 | Due / SLA | الاستحقاق |
| FindingsListPage.tsx#16 | Owner: | المسؤول: |
| FindingsListPage.tsx#17 | Unassigned | غير مسند |
| FindingsListPage.tsx#18 | Previous | السابق |
| FindingsListPage.tsx#19 | Next | التالي |

## src/pages/hse/FormBuilderPage.tsx  (73 strings)
| key | EN | AR |
|---|---|---|
| FormBuilderPage.tsx#1 | No form found in active tenant. | لم يتم العثور على النموذج في الشركة النشطة. |
| FormBuilderPage.tsx#2 | Company forms | نماذج الشركة |
| FormBuilderPage.tsx#3 | Form builder mode | وضع محرر النماذج |
| FormBuilderPage.tsx#4 | Builder | المحرر |
| FormBuilderPage.tsx#5 | Form settings | إعدادات النموذج |
| FormBuilderPage.tsx#6 | Field worker preview | معاينة المفتش الميداني |
| FormBuilderPage.tsx#7 | Draft saved to local store | تم حفظ المسودة محلياً |
| FormBuilderPage.tsx#8 | Save draft | حفظ المسودة |
| FormBuilderPage.tsx#9 | New draft revision | استنساخ إصدار جديد |
| FormBuilderPage.tsx#10 | Revision published | تم نشر الإصدار |
| FormBuilderPage.tsx#11 | Publish revision | نشر الإصدار |
| FormBuilderPage.tsx#12 | Publish permission denied in delegated envelope | صلاحية النشر غير متاحة في النطاق المفوّض |
| FormBuilderPage.tsx#13 | Publish restricted | النشر مقيّد |
| FormBuilderPage.tsx#14 | Form Identity & Bilingual Metadata | بيانات النموذج والعناوين ثنائية اللغة |
| FormBuilderPage.tsx#15 | Form Title (English) | عنوان النموذج (بالإنجليزية) |
| FormBuilderPage.tsx#16 | Form Title (Arabic) | عنوان النموذج (بالعربية) |
| FormBuilderPage.tsx#17 | Operational Guidance / Summary (English) | الوصف التشغيلي (بالإنجليزية) |
| FormBuilderPage.tsx#18 | Operational Guidance / Summary (Arabic) | الوصف التشغيلي (بالعربية) |
| FormBuilderPage.tsx#19 | Field Worker Runner Preview — Read-only simulation separate from authoring mode | معاينة شاشة المفتش الميداني — منفصلة عن وضع التحرير |
| FormBuilderPage.tsx#20 | Back to editor | العودة للمحرر |
| FormBuilderPage.tsx#21 | FIELD PREVIEW | معاينة ميدانية |
| FormBuilderPage.tsx#22 | Yes — Compliant | نعم — مطابق |
| FormBuilderPage.tsx#23 | No — Flag Finding | لا — رصد ملاحظة |
| FormBuilderPage.tsx#24 | Tap to capture field photo (simulated) | اضغط لالتقاط صورة ميدانية (محاكاة) |
| FormBuilderPage.tsx#25 | Worker response input... | إجابة المفتش الميداني... |
| FormBuilderPage.tsx#26 | 1. Structure | 1. الهيكل |
| FormBuilderPage.tsx#27 | 2. Canvas | 2. مساحة التحرير |
| FormBuilderPage.tsx#28 | 3. Properties | 3. الخصائص |
| FormBuilderPage.tsx#29 | Structure | هيكل النموذج |
| FormBuilderPage.tsx#30 | sections | أقسام |
| FormBuilderPage.tsx#31 | questions | أسئلة |
| FormBuilderPage.tsx#32 | Section | قسم |
| FormBuilderPage.tsx#33 | Question | سؤال |
| FormBuilderPage.tsx#34 | Reorder with toolbar arrows or Alt + Up/Down keys. | أعد الترتيب بأسهم الأداة أو مفاتيح Alt + أعلى/أسفل. |
| FormBuilderPage.tsx#35 | Form authoring canvas | مساحة تحرير النموذج |
| FormBuilderPage.tsx#36 | Authoring canvas — English primary with bilingual Arabic labels | مساحة التأليف — عرض ثنائي اللغة (العربية والإنجليزية) |
| FormBuilderPage.tsx#37 | selected | محدد |
| FormBuilderPage.tsx#38 | Draft | مسودة |
| FormBuilderPage.tsx#39 | Published | منشور |
| FormBuilderPage.tsx#40 | Languages: English (required) · Arabic bilingual labels enabled | اللغات: الإنجليزية والعربية مفعّلة للمفتش الميداني |
| FormBuilderPage.tsx#41 | Move up (Alt+Up) | تحريك لأعلى |
| FormBuilderPage.tsx#42 | Move down (Alt+Down) | تحريك لأسفل |
| FormBuilderPage.tsx#43 | Duplicate with ID remap | تكرار السؤال مع إعادة ترقيم المعرف |
| FormBuilderPage.tsx#44 | Delete question | حذف السؤال |
| FormBuilderPage.tsx#45 | No — Non-Compliant | لا — غير مطابق |
| FormBuilderPage.tsx#46 | Add photo from camera or local file (simulated evidence) | إرفاق صورة من الكاميرا أو ملف محلي (محاكاة) |
| FormBuilderPage.tsx#47 | Condition: | شرط: |
| FormBuilderPage.tsx#48 | Question properties inspector | خصائص السؤال المحدد |
| FormBuilderPage.tsx#49 | Question properties | خصائص السؤال |
| FormBuilderPage.tsx#50 | Required | إلزامي |
| FormBuilderPage.tsx#51 | Question text (English) | نص السؤال (بالإنجليزية) |
| FormBuilderPage.tsx#52 | Question text (Arabic) | نص السؤال (بالعربية) |
| FormBuilderPage.tsx#53 | Answer type | نوع الإجابة |
| FormBuilderPage.tsx#54 | Required question | سؤال إلزامي |
| FormBuilderPage.tsx#55 | Worker must answer before submitting | يجب الإجابة قبل إرسال التفتيش |
| FormBuilderPage.tsx#56 | Options | الخيارات |
| FormBuilderPage.tsx#57 | Remove option | حذف الخيار |
| FormBuilderPage.tsx#58 | Add option | إضافة خيار |
| FormBuilderPage.tsx#59 | Help text (optional) | نص إرشادي للمفتش (اختياري) |
| FormBuilderPage.tsx#60 | Shown under the question in field runner | يظهر أسفل السؤال في شاشة التفتيش |
| FormBuilderPage.tsx#61 | Finding & evidence triggers | قواعد استخراج الملاحظات والأدلة |
| FormBuilderPage.tsx#62 | Derive Finding when flagged unsafe | استخراج ملاحظة عند الإجابة غير المطابقة |
| FormBuilderPage.tsx#63 | Default Finding severity | خطورة الملاحظة الافتراضية |
| FormBuilderPage.tsx#64 | Critical | حرج |
| FormBuilderPage.tsx#65 | High | عالٍ |
| FormBuilderPage.tsx#66 | Medium | متوسط |
| FormBuilderPage.tsx#67 | Low | منخفض |
| FormBuilderPage.tsx#68 | Require photo evidence when flagged | إلزام إرفاق صورة عند الرصد |
| FormBuilderPage.tsx#69 | Advanced logic, scoring & formula | المنطق الشرطي والأوزان والمعادلات |
| FormBuilderPage.tsx#70 | Conditional display / requirement | الشرط المنطقي (إظهار / إلزام) |
| FormBuilderPage.tsx#71 | Domain capability (simulated) | مدعوم (محاكاة) |
| FormBuilderPage.tsx#72 | Compliance scoring weight (pts) | وزن نقاط التقييم |
| FormBuilderPage.tsx#73 | Safe formula expression | معادلة الاحتساب الآمنة |

## src/pages/hse/FormsLibraryPage.tsx  (10 strings)
| key | EN | AR |
|---|---|---|
| FormsLibraryPage.tsx#1 | Global Public Forms Library | مكتبة قوالب التفتيش العامة |
| FormsLibraryPage.tsx#2 | Browse structured HSE starter templates and copy them non-destructively into your company forms library. | استعرض قوالب السلامة التأسيسية وانسخها بشكل مستقل وغير مدمّر إلى مكتبة نماذج شركتك. |
| FormsLibraryPage.tsx#3 | Template Technical & Regulatory Governance Notice | تنبيه حوكمة المراجعة الفنية والتنظيمية للقوالب |
| FormsLibraryPage.tsx#4 | These five starter templates are illustrative SENTRIQ checklists — they are NOT an official OSHA publication or regulatory compliance certificate. All checklist content must be reviewed by qualified HSE personnel and validated against applicable local law before production release. | هذه القوالب الخمسة هي نماذج تأسيسية توضيحية من SENTRIQ — وليست إصداراً رسمياً من OSHA أو شهادة امتثال قانوني. يجب مراجعة كافة البنود بواسطة مختصي سلامة مؤهلين والتحقق من مطابقتها للتشريعات المحلية قبل الاعتماد الميداني. |
| FormsLibraryPage.tsx#5 | Search starter templates... | البحث في القوالب... |
| FormsLibraryPage.tsx#6 | sections | أقسام |
| FormsLibraryPage.tsx#7 | questions | أسئلة |
| FormsLibraryPage.tsx#8 | Typical users: | المستخدمون: |
| FormsLibraryPage.tsx#9 | Preview Template | معاينة القالب |
| FormsLibraryPage.tsx#10 | Copy to Company Library | نسخ إلى مكتبة الشركة |

## src/pages/hse/HseOverviewPage.tsx  (39 strings)
| key | EN | AR |
|---|---|---|
| HseOverviewPage.tsx#1 | Owner: | المسؤول: |
| HseOverviewPage.tsx#2 | Assign Action | إنشاء إجراء |
| HseOverviewPage.tsx#3 | Open Finding | فتح الملاحظة |
| HseOverviewPage.tsx#4 | Assignee: | المكلّف: |
| HseOverviewPage.tsx#5 | Reviewer: | المراجع المستقل: |
| HseOverviewPage.tsx#6 | Review Closure | مراجعة الإغلاق |
| HseOverviewPage.tsx#7 | Inspect Action | فحص الإجراء |
| HseOverviewPage.tsx#8 | Reference date: | تاريخ القياس: |
| HseOverviewPage.tsx#9 | HSE overview | نظرة عامة على السلامة (HSE) |
| HseOverviewPage.tsx#10 | Filter by site | تصفية حسب الموقع |
| HseOverviewPage.tsx#11 | Reporting window | الفترة الزمنية |
| HseOverviewPage.tsx#12 | Start inspection | بدء تفتيش جديد |
| HseOverviewPage.tsx#13 | Management attention needed | يتطلب متابعة إدارية عاجلة |
| HseOverviewPage.tsx#14 | Inspection completion | إنجاز التفتيش المستحق |
| HseOverviewPage.tsx#15 | Open findings | الملاحظات المفتوحة |
| HseOverviewPage.tsx#16 | Overdue actions | إجراءات متأخرة |
| HseOverviewPage.tsx#17 | Closure review queue | بانتظار مراجعة الإغلاق |
| HseOverviewPage.tsx#18 | Independent verification | تحقق مراجع مستقل |
| HseOverviewPage.tsx#19 | HSE workflow sequence | تسلسل مسار السلامة |
| HseOverviewPage.tsx#20 | Connected workflow pipeline | سلسلة التتبع المترابطة للعمليات |
| HseOverviewPage.tsx#21 | Every record retains full traceability to the inspection and question that originated it | يحتفظ كل سجل بارتباطه الكامل بالتفتيش والسؤال المصدر |
| HseOverviewPage.tsx#22 | 1. Inspections | 1. عمليات التفتيش |
| HseOverviewPage.tsx#23 | 2. Findings raised | 2. إجمالي الملاحظات |
| HseOverviewPage.tsx#24 | 3. Corrective actions | 3. الإجراءات التصحيحية |
| HseOverviewPage.tsx#25 | 4. Closure requests | 4. طلبات الإغلاق |
| HseOverviewPage.tsx#26 | Awaiting independent review | بانتظار مراجع مستقل |
| HseOverviewPage.tsx#27 | 5. Verified closed | 5. إجراءات مُغلقة |
| HseOverviewPage.tsx#28 | Requires management intervention | بنود تتطلب تدخل الإدارة |
| HseOverviewPage.tsx#29 | Critical overdue findings and pending closure verifications prioritized by risk and days late. | الملاحظات الحرجة المتأخرة وطلبات الإغلاق المعلّقة مرتبة حسب الخطورة وأيام التأخير. |
| HseOverviewPage.tsx#30 | priority items | بنود ذات أولوية |
| HseOverviewPage.tsx#31 | Findings raised vs. closed | الملاحظات المرصودة مقابل المُغلقة |
| HseOverviewPage.tsx#32 | Weekly operational throughput (8-week trend) | معدل الرصد والإغلاق الأسبوعي (آخر 8 أسابيع) |
| HseOverviewPage.tsx#33 | Raised | مرصودة |
| HseOverviewPage.tsx#34 | Closed | مُغلقة |
| HseOverviewPage.tsx#35 | Line chart of findings raised versus closed | مخطط خطي للملاحظات المرصودة والمغلقة |
| HseOverviewPage.tsx#36 | Closures trailed newly raised observations in the past two weeks due to Pit B and Plant North backlog. | تأخرت وتيرة الإغلاق عن الملاحظات الجديدة خلال الأسبوعين الماضيين بسبب تراكم المنجم ب والمصنع الشمالي. |
| HseOverviewPage.tsx#37 | Inspection completion by site | نسبة إنجاز التفتيش حسب الموقع |
| HseOverviewPage.tsx#38 | Due/started cohort completion against 90% operational target | نسبة إنجاز الدفعة المستحقة مقارنة بالمستهدف التشغيلي 90% |
| HseOverviewPage.tsx#39 | Target 90% | المستهدف 90% |

## src/pages/hse/HseReportsPage.tsx  (29 strings)
| key | EN | AR |
|---|---|---|
| HseReportsPage.tsx#1 | HSE Operational Reports & CSV Export | تقارير السلامة التشغيلية وتصدير CSV |
| HseReportsPage.tsx#2 | Scope: All Sites | النطاق: كل المواقع |
| HseReportsPage.tsx#3 | Export CSV (Tenant-Scoped) | تصدير ملف CSV |
| HseReportsPage.tsx#4 | Metric & Denominator Definitions | تعريفات المؤشرات والمقامات الحسابية المعتمدة |
| HseReportsPage.tsx#5 | Inspection Cohort Completion: | نسبة إنجاز دفعة التفتيش: |
| HseReportsPage.tsx#6 | Findings Reconciliation: | تطابق سجل الملاحظات: |
| HseReportsPage.tsx#7 | total | إجمالي |
| HseReportsPage.tsx#8 | Corrective Actions Reconciliation: | تطابق الإجراءات التصحيحية: |
| HseReportsPage.tsx#9 | Multi-Site Performance Rollup | ملخص الأداء المقارن عبر المواقع |
| HseReportsPage.tsx#10 | Site | الموقع |
| HseReportsPage.tsx#11 | Workforce | الأفراد |
| HseReportsPage.tsx#12 | Supervisor Cov. | تغطية الإشراف |
| HseReportsPage.tsx#13 | Cohort Completion | إنجاز التفتيش |
| HseReportsPage.tsx#14 | Open Findings | ملاحظات مفتوحة |
| HseReportsPage.tsx#15 | Corrective Actions | الإجراءات التصحيحية |
| HseReportsPage.tsx#16 | Findings | الملاحظات |
| HseReportsPage.tsx#17 | Inspections | التفتيش |
| HseReportsPage.tsx#18 | Previewing top 10 rows of exportable dataset | معاينة أول 10 صفوف من البيانات القابلة للتصدير |
| HseReportsPage.tsx#19 | Code | الرمز |
| HseReportsPage.tsx#20 | Corrective Action | الإجراء |
| HseReportsPage.tsx#21 | Assignee / Reviewer | المكلّف / المراجع |
| HseReportsPage.tsx#22 | Priority | الأولوية |
| HseReportsPage.tsx#23 | Status | الحالة |
| HseReportsPage.tsx#24 | Finding | الملاحظة |
| HseReportsPage.tsx#25 | Owner | المالك |
| HseReportsPage.tsx#26 | Severity | الخطورة |
| HseReportsPage.tsx#27 | Inspection | التفتيش |
| HseReportsPage.tsx#28 | Inspector | المفتش |
| HseReportsPage.tsx#29 | Date | التاريخ |

## src/pages/hse/InspectionsPages.tsx  (52 strings)
| key | EN | AR |
|---|---|---|
| InspectionsPages.tsx#1 | Inspections Register | سجل عمليات التفتيش الميداني |
| InspectionsPages.tsx#2 | Start Inspection | بدء تفتيش جديد |
| InspectionsPages.tsx#3 | Search ID, title, inspector... | بحث بالرمز أو المفتش... |
| InspectionsPages.tsx#4 | All sites | كل المواقع |
| InspectionsPages.tsx#5 | Inspection & Source Form | التفتيش والنموذج المصدر |
| InspectionsPages.tsx#6 | Site | الموقع |
| InspectionsPages.tsx#7 | Inspector | المفتش |
| InspectionsPages.tsx#8 | Status | الحالة |
| InspectionsPages.tsx#9 | Date | التاريخ |
| InspectionsPages.tsx#10 | Action | إجراء |
| InspectionsPages.tsx#11 | Findings derived | ملاحظات مستخرجة |
| InspectionsPages.tsx#12 | Open Runner | متابعة التنفيذ |
| InspectionsPages.tsx#13 | View Record | عرض السجل |
| InspectionsPages.tsx#14 | Previous | السابق |
| InspectionsPages.tsx#15 | Next | التالي |
| InspectionsPages.tsx#16 | Required Site or Published Form Setup Missing | يلزم استكمال إعداد المواقع أو نشر نموذج تفتيش أولاً |
| InspectionsPages.tsx#17 | Before starting a field inspection, configure at least one operational Site and publish at least one Company Form. | قبل بدء عملية التفتيش، يجب إضافة موقع تشغيلي واحد على الأقل ونشر نموذج تفتيش في مكتبة الشركة. |
| InspectionsPages.tsx#18 | Configure Sites | إعداد المواقع |
| InspectionsPages.tsx#19 | Copy Form from Library | نسخ قالب من المكتبة |
| InspectionsPages.tsx#20 | Inspections register | سجل عمليات التفتيش |
| InspectionsPages.tsx#21 | Start New Field Inspection | بدء جولة تفتيش ميداني جديدة |
| InspectionsPages.tsx#22 | Select a published Company Form and an operational Site by human-readable name and code. | اختر نموذجاً منشوراً وموقعاً تشغيلياً بالاسم والرمز الواضح. |
| InspectionsPages.tsx#23 | 1. Select Published Form Template | 1. اختر نموذج التفتيش المنشور |
| InspectionsPages.tsx#24 | 2. Select Operational Site | 2. اختر الموقع التشغيلي |
| InspectionsPages.tsx#25 | Specific Bay / Facility Area | المنطقة الفرعية / العنبر |
| InspectionsPages.tsx#26 | e.g. Welding Bay 3 / Manifold East | مثال: عنبر اللحام 3 |
| InspectionsPages.tsx#27 | Assigned Inspector | المفتش المكلّف |
| InspectionsPages.tsx#28 | Cancel | إلغاء |
| InspectionsPages.tsx#29 | Launch Field Inspection Runner | بدء مشغّل التفتيش الميداني |
| InspectionsPages.tsx#30 | Resume Field Runner | متابعة مشغّل التفتيش |
| InspectionsPages.tsx#31 | Inspector: | المفتش: |
| InspectionsPages.tsx#32 | Completed: | تاريخ الإنجاز: |
| InspectionsPages.tsx#33 | Open Finding Detail | فتح تفاصيل الملاحظة |
| InspectionsPages.tsx#34 | Recorded Inspection Responses | إجابات الفحص الميداني المسجّلة |
| InspectionsPages.tsx#35 | recorded items | بنود مفحوصة |
| InspectionsPages.tsx#36 | All checklist items passed standard verification for this historical cohort record. | اجتازت جميع بنود القائمة التحقق القياسي في سجل الدفعة المكتمل. |
| InspectionsPages.tsx#37 | Flagged Observation: | ملاحظة المفتش المعلّمة: |
| InspectionsPages.tsx#38 | Inspections | التفتيش |
| InspectionsPages.tsx#39 | Saved locally | تم الحفظ محلياً |
| InspectionsPages.tsx#40 | flagged for Finding derivation | معلّمة لاستخراج ملاحظة |
| InspectionsPages.tsx#41 | Yes — Compliant | نعم — مطابق للمعيار |
| InspectionsPages.tsx#42 | No — Non-Compliant | لا — غير مطابق |
| InspectionsPages.tsx#43 | Enter field measurement or reading... | أدخل القراءة أو الملاحظة الميدانية... |
| InspectionsPages.tsx#44 | Flag answer to derive a Finding | تعليم الإجابة لاستخراج ملاحظة (Finding) |
| InspectionsPages.tsx#45 | Attach Simulated Photo | إرفاق صورة ميدانية (محاكاة) |
| InspectionsPages.tsx#46 | Flagged response — submitting will create a linked Finding traced to this question. | إجابة معلّمة — عند إرسال التفتيش سيتم إنشاء ملاحظة مرتبطة تلقائياً بهذا السؤال. |
| InspectionsPages.tsx#47 | Critical | حرج |
| InspectionsPages.tsx#48 | High | عالٍ |
| InspectionsPages.tsx#49 | Medium | متوسط |
| InspectionsPages.tsx#50 | Low | منخفض |
| InspectionsPages.tsx#51 | Describe the non-conformance observed on site... | اشرح حالة عدم المطابقة المرصودة في الموقع... |
| InspectionsPages.tsx#52 | Save Progress | حفظ التقدم |

## src/pages/hse/PlannedModulesPages.tsx  (19 strings)
| key | EN | AR |
|---|---|---|
| PlannedModulesPages.tsx#1 | PRIORITY 4 · PLANNED ROADMAP MODULE | الأولوية الرابعة · وحدة مخططة قادمة |
| PlannedModulesPages.tsx#2 | Hazards & Risk Register | سجل المخاطر ومصفوفة التقييم |
| PlannedModulesPages.tsx#3 | Site-scoped hazard registers, likelihood-by-severity risk matrices, and hierarchy-of-controls verification. | سجلات المخاطر للمواقع ومصفوفات الاحتمالية والشدة والتحقق من تسلسل الضوابط الوقائية. |
| PlannedModulesPages.tsx#4 | Back to HSE Overview | العودة لنظرة HSE |
| PlannedModulesPages.tsx#5 | Planned Future Module — Intentionally Disabled in Current Release | وحدة مستقبلية مخططة — معطّلة عمداً في الإصدار الحالي |
| PlannedModulesPages.tsx#6 | Per locked SENTRIQ delivery order, Hazards & Risk is scheduled as Priority 4 following (1) Tenant Operational Structure, (2) Forms & Inspections, and (3) Corrective Actions. | وفق ترتيب الأولويات المعتمد في SENTRIQ، تأتي وحدة المخاطر والتقييم في المرتبة الرابعة بعد اكتمال الهيكل التشغيلي والنماذج والتفتيش والإجراءات التصحيحية. |
| PlannedModulesPages.tsx#7 | Site Hazard Register & Control Assessment (Phase 4) | سجل المخاطر وتقييم الضوابط (المرحلة الرابعة) |
| PlannedModulesPages.tsx#8 | Planned capabilities include operational activity hazard identification, residual risk scoring, and direct linkage to inspection control verification questions. | تشمل القدرات المخططة تحديد مخاطر الأنشطة التشغيلية واحتساب المخاطر المتبقية وربطها بأسئلة التحقق في التفتيش الميداني. |
| PlannedModulesPages.tsx#9 | Log Hazard (Planned Phase 4) | تسجيل خطر (المرحلة 4) |
| PlannedModulesPages.tsx#10 | Open Risk Matrix (Planned Phase 4) | مصفوفة المخاطر (المرحلة 4) |
| PlannedModulesPages.tsx#11 | PRIORITY 5 (LAST) · PLANNED ROADMAP MODULE | الأولوية الخامسة والأخيرة · وحدة مخططة قادمة |
| PlannedModulesPages.tsx#12 | Incident Management | إدارة الحوادث والتحقيقات |
| PlannedModulesPages.tsx#13 | Incident and near-miss intake, formal root-cause investigation timelines, and corrective action linkage. | تسجيل الحوادث والحوادث الوشيكة، ومسارات التحقيق في الأسباب الجذرية، وربط الإجراءات الوقائية. |
| PlannedModulesPages.tsx#14 | Scheduled Last in HSE Delivery Order — Disabled in Current Release | مجدولة في المرحلة الأخيرة ضمن أولويات التنفيذ — معطّلة حالياً |
| PlannedModulesPages.tsx#15 | Authoritative priority order places Incident Management LAST (Phase 5) after Operational Structure, Forms & Inspections, Corrective Actions, and Hazards & Risk. | وفق الترتيب المعتمد للأولويات، تأتي إدارة الحوادث في المرحلة الخامسة والأخيرة بعد اكتمال كافة وحدات التفتيش والإجراءات والمخاطر. |
| PlannedModulesPages.tsx#16 | Incident Reporting & Root-Cause Investigation (Phase 5) | الإبلاغ عن الحوادث والتحقيق الجذري (المرحلة الخامسة) |
| PlannedModulesPages.tsx#17 | Clearly marked as Planned so evaluators distinguish roadmap capabilities from live Phase 1–3 operational workflows. | موسومة بوضوح كوحدة مخططة لتمييز مراحل خارطة الطريق عن المسارات التشغيلية الحية للمراحل 1–3. |
| PlannedModulesPages.tsx#18 | Report Incident (Phase 5) | تسجيل حادث (المرحلة 5) |
| PlannedModulesPages.tsx#19 | Start Investigation (Phase 5) | بدء تحقيق (المرحلة 5) |

## src/pages/hse/PublicTemplateDetailPage.tsx  (5 strings)
| key | EN | AR |
|---|---|---|
| PublicTemplateDetailPage.tsx#1 | Back to Forms Library | العودة لمكتبة القوالب |
| PublicTemplateDetailPage.tsx#2 | Public Read-Only Starter | قالب عام للقراءة فقط |
| PublicTemplateDetailPage.tsx#3 | Copy to My Company | نسخ إلى شركتي |
| PublicTemplateDetailPage.tsx#4 | Illustrative starter template — not an official OSHA publication. Copying creates an independent Draft in your company library with remapped section/question IDs for technical HSE review. | قالب تأسيسي توضيحي — وليس وثيقة رسمية من OSHA. النسخ ينشئ مسودة مستقلة في مكتبة شركتك لمراجعتها فنياً. |
| PublicTemplateDetailPage.tsx#5 | Derives Finding if unsafe | يستخرج ملاحظة عند المخالفة |

## src/pages/platform/PlatformPages.tsx  (106 strings)
| key | EN | AR |
|---|---|---|
| PlatformPages.tsx#1 | SENTRIQ SAAS CONTROL PLANE | مستوى إدارة وحوكمة منصة SENTRIQ |
| PlatformPages.tsx#2 | Platform Overview | نظرة عامة على إدارة المنصة |
| PlatformPages.tsx#3 | Administer tenant organizations, module availability durations, Superadmin invitations, and platform operators separately from tenant HSE data. | إدارة الشركات المشتركة وإتاحة الوحدات ودعوات المديرين ومشغّلي المنصة بمعزل عن بيانات السلامة اليومية. |
| PlatformPages.tsx#4 | Manage Companies | إدارة الشركات |
| PlatformPages.tsx#5 | Active Tenant Companies | الشركات النشطة |
| PlatformPages.tsx#6 | Strict tenant data boundary enforced | عزل كامل للبيانات بين الشركات |
| PlatformPages.tsx#7 | Enabled Module Grants | إتاحات الوحدات النشطة |
| PlatformPages.tsx#8 | Default 1-year runtime configurable | الافتراضي سنة واحدة قابلة للتعديل |
| PlatformPages.tsx#9 | Pending Invitations | الدعوات المعلّقة |
| PlatformPages.tsx#10 | Simulated onboarding tokens | رموز تهيئة محاكاة محلياً |
| PlatformPages.tsx#11 | Platform Operators | مشغّلو المنصة النشطون |
| PlatformPages.tsx#12 | 100% Verified MFA (AAL2) | تحقق ثنائي MFA (AAL2) مكتمل |
| PlatformPages.tsx#13 | Tenant Portfolio | محفظة الشركات المشتركة |
| PlatformPages.tsx#14 | Platform operators only enter an individual Company Workspace via an explicit context transition. | يدخل مشغّلو المنصة إلى مساحة عمل الشركة عبر انتقال سياقي صريح وواضح. |
| PlatformPages.tsx#15 | All companies | كل الشركات |
| PlatformPages.tsx#16 | sites | مواقع |
| PlatformPages.tsx#17 | workforce | أفراد |
| PlatformPages.tsx#18 | enabled modules | وحدات مفعّلة |
| PlatformPages.tsx#19 | Manage Modules | إدارة الوحدات |
| PlatformPages.tsx#20 | Open Company Workspace | دخول مساحة الشركة |
| PlatformPages.tsx#21 | Tenant Companies | سجل الشركات المشتركة |
| PlatformPages.tsx#22 | Provision isolated customer tenants, configure company lifecycle status, and manage module entitlements. | تهيئة بيئات الشركات المعزولة وإدارة حالة التفعيل وإتاحة الوحدات. |
| PlatformPages.tsx#23 | Create Company | إضافة شركة جديدة |
| PlatformPages.tsx#24 | Company & Code | الشركة والرمز |
| PlatformPages.tsx#25 | Primary Superadmin | المدير الأعلى |
| PlatformPages.tsx#26 | Active Modules | الوحدات النشطة |
| PlatformPages.tsx#27 | Status | الحالة |
| PlatformPages.tsx#28 | Actions | إجراءات |
| PlatformPages.tsx#29 | Suspend | إيقاف |
| PlatformPages.tsx#30 | Activate | تفعيل |
| PlatformPages.tsx#31 | Open Workspace | فتح المساحة |
| PlatformPages.tsx#32 | Provision New Tenant Company | تهيئة شركة مشتركة جديدة |
| PlatformPages.tsx#33 | Creates an isolated tenant boundary, grants default 1-year HSE Core availability, and issues the Superadmin invitation that appears in Platform Invitations. | ينشئ بيئة شركة معزولة مع إتاحة افتراضية لمدة عام واحد ويصدر دعوة المدير الأعلى التي تظهر في شاشة دعوات المنصة. |
| PlatformPages.tsx#34 | Company Name (English) | اسم الشركة (بالإنجليزية) |
| PlatformPages.tsx#35 | Tenant Code | رمز الشركة |
| PlatformPages.tsx#36 | Company Name (Arabic) | اسم الشركة (بالعربية) |
| PlatformPages.tsx#37 | Industry | القطاع الصناعي |
| PlatformPages.tsx#38 | Region | المنطقة |
| PlatformPages.tsx#39 | Initial Superadmin Name | اسم المدير الأعلى للشركة |
| PlatformPages.tsx#40 | Superadmin Email | بريد المدير الأعلى |
| PlatformPages.tsx#41 | Cancel | إلغاء |
| PlatformPages.tsx#42 | Provision Tenant & Issue Invite | تهيئة الشركة وإصدار الدعوة |
| PlatformPages.tsx#43 | Companies | سجل الشركات |
| PlatformPages.tsx#44 | Open Company Workspace | دخول مساحة عمل الشركة |
| PlatformPages.tsx#45 | Company Module Availability (Runtime Configurable) | إتاحة وحدات الشركة (قابلة للضبط تشغيلياً) |
| PlatformPages.tsx#46 | Default entitlement duration is 365 days (1 year) and can be adjusted per tenant agreement. No billing or payment engine is coupled here. | المدة الافتراضية للإتاحة هي 365 يوماً (عام واحد) وقابلة للتعديل، دون اقتران بمحرك فوترة أو دفع. |
| PlatformPages.tsx#47 | Days: | الأيام: |
| PlatformPages.tsx#48 | Expiry: | الانتهاء: |
| PlatformPages.tsx#49 | Disable | تعطيل |
| PlatformPages.tsx#50 | Enable | تفعيل |
| PlatformPages.tsx#51 | Targeted Superadmin Exceptions | استثناءات المدير الأعلى الموجهة |
| PlatformPages.tsx#52 | Enable a targeted module/capability exception for a specific Company Superadmin. | تمكين استثناء محدد الزمن لمدير أعلى بعينه داخل الشركة. |
| PlatformPages.tsx#53 | Add Exception | إضافة استثناء |
| PlatformPages.tsx#54 | No targeted exceptions configured. | لا توجد استثناءات مسجلة. |
| PlatformPages.tsx#55 | Expires: | ينتهي في: |
| PlatformPages.tsx#56 | Configure Targeted Superadmin Exception | إضافة استثناء موجه للمدير الأعلى |
| PlatformPages.tsx#57 | Capability / Module Exception | اسم الاستثناء |
| PlatformPages.tsx#58 | Governance Rationale | المبرر التشغيلي |
| PlatformPages.tsx#59 | Exception Expiry Date | تاريخ انتهاء الاستثناء |
| PlatformPages.tsx#60 | Save Exception | حفظ الاستثناء |
| PlatformPages.tsx#61 | Platform Operators | مشغّلو المنصة (المالك والمفوّضون) |
| PlatformPages.tsx#62 | Platform Owner and Platform Subowner accounts. Only the Platform Owner may add or deactivate Platform Subowners. | حسابات مالك المنصة ومشغّلي المنصة الفرعيين. يملك مالك المنصة وحده صلاحية إضافة أو تعطيل المشغّلين الفرعيين. |
| PlatformPages.tsx#63 | Add Subowner | إضافة مشغّل فرعي |
| PlatformPages.tsx#64 | Platform Subowners cannot add or deactivate other Subowners | لا يملك المشغّل الفرعي صلاحية إضافة أو تعطيل مشغّلين فرعيين آخرين |
| PlatformPages.tsx#65 | Operator | المشغّل |
| PlatformPages.tsx#66 | Platform Role | الدور |
| PlatformPages.tsx#67 | MFA Posture | التحقق الثنائي |
| PlatformPages.tsx#68 | Last Logged Action | آخر إجراء مسجل |
| PlatformPages.tsx#69 | Action | إجراء |
| PlatformPages.tsx#70 | Platform Owner | مالك المنصة |
| PlatformPages.tsx#71 | Platform Subowner | مشغّل منصة مفوّض |
| PlatformPages.tsx#72 | Primary Owner | المالك الأساسي |
| PlatformPages.tsx#73 | Deactivate | تعطيل |
| PlatformPages.tsx#74 | Reactivate | إعادة تفعيل |
| PlatformPages.tsx#75 | Owner-only control | للمالك فقط |
| PlatformPages.tsx#76 | Add Platform Subowner (Owner-Only Action) | إضافة مشغّل منصة فرعي (خاص بمالك المنصة) |
| PlatformPages.tsx#77 | Operator Full Name | الاسم الكامل |
| PlatformPages.tsx#78 | Platform Email | البريد الإلكتروني |
| PlatformPages.tsx#79 | Provision Subowner | إضافة المشغّل الفرعي |
| PlatformPages.tsx#80 | Platform Invitations | دعوات تهيئة الشركات والمديرين |
| PlatformPages.tsx#81 | Issue, resend, and revoke Company Superadmin onboarding invitations. Simulated locally — no real emails are sent. | إصدار وإعادة إرسال وإلغاء دعوات المدير الأعلى للشركات. محاكاة محلية بدون إرسال بريد إلكتروني حقيقي. |
| PlatformPages.tsx#82 | Invite Superadmin | دعوة مدير أعلى لشركة |
| PlatformPages.tsx#83 | Invitee | المدعو |
| PlatformPages.tsx#84 | Target Company | الشركة |
| PlatformPages.tsx#85 | Role Scope | مستوى الدور |
| PlatformPages.tsx#86 | Expires | الانتهاء |
| PlatformPages.tsx#87 | Resend | إعادة إرسال |
| PlatformPages.tsx#88 | Revoke | إلغاء |
| PlatformPages.tsx#89 | Issue Simulated Superadmin Invitation | إصدار دعوة مدير أعلى لشركة (محاكاة) |
| PlatformPages.tsx#90 | Target Tenant Company | الشركة المستهدفة |
| PlatformPages.tsx#91 | Recipient Name | الاسم الكامل |
| PlatformPages.tsx#92 | Recipient Email (No real email sent) | البريد الإلكتروني (محاكاة محلية) |
| PlatformPages.tsx#93 | Record Simulated Invite | تسجيل الدعوة المحاكاة |
| PlatformPages.tsx#94 | Platform Access & Governance Model | نموذج صلاحيات وحوكمة المنصة |
| PlatformPages.tsx#95 | Effective scopes and architectural guardrails across Platform Operators, Tenant Superadmins, and Delegated HSE roles. | النطاقات الفعلية والضوابط الحاكمة لمشغّلي المنصة ومديري الشركات وأدوار السلامة التشغيلية. |
| PlatformPages.tsx#96 | Effective Role Scope Summary | ملخص النطاقات الفعلية للأدوار السبعة |
| PlatformPages.tsx#97 | Role | الدور |
| PlatformPages.tsx#98 | Workspace Visibility | مساحات العمل المتاحة |
| PlatformPages.tsx#99 | Key Governance Boundary | القيد الحوكمي الأساسي |
| PlatformPages.tsx#100 | Sole role permitted to add or deactivate Platform Subowners | الدور الوحيد المخوّل بإضافة أو تعطيل المشغّلين الفرعيين |
| PlatformPages.tsx#101 | Cannot add or deactivate Platform Subowners | لا يمكنه إضافة أو تعطيل مشغّلي المنصة الفرعيين |
| PlatformPages.tsx#102 | Never sees Platform Administration or other tenants | معزول تماماً داخل شركته ولا يرى إدارة المنصة |
| PlatformPages.tsx#103 | Cannot activate/suspend users; task-level explicit deny overrides allow | لا يفعّل/يعطّل الحسابات؛ والرفض الصريح يلغي السماح الأوسع |
| PlatformPages.tsx#104 | Focused on assigned inspections and observations | يركّز على تنفيذ التفتيش ورصد الملاحظات الميدانية |
| PlatformPages.tsx#105 | Moves Open → In Progress → Closure Requested; cannot self-close | ينفذ الإجراء ويطلب الإغلاق؛ يُمنع من إغلاق إجرائه ذاتياً |
| PlatformPages.tsx#106 | Must be distinct from Assignee; returning requires mandatory reason | مستقل عن المنفّذ؛ وإعادة الطلب تتطلب سبباً إلزامياً |

## src/components/ui/EvidencePreview.tsx  (1 strings)
| key | EN | AR |
|---|---|---|
| EvidencePreview.tsx#1 | Local prototype simulation — not stored on external server | محاكاة محلية في النموذج — غير مخزنة على خادم خارجي |

## src/components/ui/Modal.tsx  (1 strings)
| key | EN | AR |
|---|---|---|
| Modal.tsx#1 | Close dialog | إغلاق النافذة |
