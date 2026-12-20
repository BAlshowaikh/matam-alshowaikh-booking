 (() => {
    // ==================== 1. CONSTANTS & I18N ====================
    const SALAH_PWA_URL = "https://haidarali147.github.io/salah/pwa/index.html";
    // Offline fallback matching https://haidarali147.github.io/salah/pwa/prayer.js
    const FALLBACK_PRAYER_CALC = (() => {
      const LAT = 26.2285, LNG = 50.5860, TZ = 3;
      const FAJR = 16, MAGHRIB = 4, ISHA = 14;
      const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
      const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
      function julian(y, m, d) {
        if (m <= 2) { y -= 1; m += 12; }
        const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
        return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
      }
      function hourAngle(alt, decl) {
        const c = (Math.sin(rad(alt)) - Math.sin(rad(LAT)) * Math.sin(rad(decl))) /
                  (Math.cos(rad(LAT)) * Math.cos(rad(decl)));
        return deg(Math.acos(Math.max(-1, Math.min(1, c)))) / 15;
      }
      function compute(y, m, d) {
        const jd = julian(y, m, d) - LNG / (15 * 24);
        const D = jd - 2451545;
        const g = fix(357.529 + 0.98560028 * D, 360);
        const q = fix(280.459 + 0.98564736 * D, 360);
        const L = fix(q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g)), 360);
        const e = 23.439 - 0.00000036 * D;
        const RA = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15, 24);
        const eqt = q / 15 - RA;
        const decl = deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L))));
        const noon = fix(12 - eqt - LNG / 15 + TZ, 24);
        const t = { dhuhr: noon };
        t.sunrise = noon - hourAngle(-0.833, decl);
        t.sunset = noon + hourAngle(-0.833, decl);
        t.fajr = noon - hourAngle(-FAJR, decl);
        t.maghrib = noon + hourAngle(-MAGHRIB, decl);
        t.isha = noon + hourAngle(-ISHA, decl);
        const asrAlt = deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(LAT - decl))))));
        t.asr = noon + hourAngle(asrAlt, decl);
        t.midnight = t.sunset + fix(t.fajr - t.sunset, 24) / 2;
        return t;
      }
      const minutes = h => Math.round(h * 60);
      return { compute, minutes };
    })();

    function isLivePrayerCalc() {
      return typeof PrayerCalc !== "undefined" && PrayerCalc && typeof PrayerCalc.compute === "function" && typeof PrayerCalc.minutes === "function";
    }
    function getPrayerCalc() {
      return isLivePrayerCalc() ? PrayerCalc : FALLBACK_PRAYER_CALC;
    }
    function getBahrainNow(offsetMs = 0) {
      const d = new Date(Date.now() + 3 * 3600e3 + offsetMs);
      return {
        y: d.getUTCFullYear(),
        m: d.getUTCMonth() + 1,
        d: d.getUTCDate(),
        wd: d.getUTCDay(),
        min: d.getUTCHours() * 60 + d.getUTCMinutes(),
        sec: d.getUTCSeconds()
      };
    }
    function getBahrainTodayISO() {
      const n = getBahrainNow();
      return `${n.y}-${String(n.m).padStart(2, "0")}-${String(n.d).padStart(2, "0")}`;
    }
    function formatPrayerMinutes24(mins) {
      mins = ((mins % 1440) + 1440) % 1440;
      return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
    }
    function formatPrayerMinutes12(mins, lang) {
      mins = ((mins % 1440) + 1440) % 1440;
      const h = Math.floor(mins / 60), m = mins % 60;
      const h12 = h % 12 === 0 ? 12 : h % 12;
      const suffix = lang === "ar" ? (h < 12 ? "ص" : "م") : (h < 12 ? "AM" : "PM");
      return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
    }

    const PRAYER_DEFINITIONS = [
      { key: "fajr", ar: "الفجر", en: "Fajr", isPrayer: true },
      { key: "sunrise", ar: "الشروق", en: "Sunrise", isPrayer: false },
      { key: "dhuhr", ar: "الظهر", en: "Dhuhr", isPrayer: true },
      { key: "maghrib", ar: "المغرب", en: "Maghrib", isPrayer: true },
      { key: "midnight", ar: "منتصف الليل الشرعي", en: "Midnight", isPrayer: false }
    ];

    function computePrayerTimesForDate(y, m, d) {
      const calc = getPrayerCalc();
      const raw = calc.compute(y, m, d);
      return PRAYER_DEFINITIONS.map(def => {
        const mins = calc.minutes(raw[def.key]);
        return {
          ...def,
          minutes: mins,
          time: formatPrayerMinutes24(mins)
        };
      });
    }

    const INIT_BH_NOW = getBahrainNow();
    let TODAY_ISO = getBahrainTodayISO();

    const HIJRI_MONTHS_AR = ["محرم","صفر","ربيع الأول","ربيع الآخر","جمادى الأولى","جمادى الآخرة","رجب","شعبان","رمضان","شوال","ذو القعدة","ذو الحجة"];
    const HIJRI_MONTHS_EN = ["Muharram","Safar","Rabi' al-awwal","Rabi' al-thani","Jumada al-awwal","Jumada al-thani","Rajab","Sha'ban","Ramadan","Shawwal","Dhu al-Qi'dah","Dhu al-Hijjah"];
    const GREG_MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    const GREG_MONTHS_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    const WEEKDAYS_AR = ["السبت","الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة"];
    const WEEKDAYS_EN = ["Sat","Sun","Mon","Tue","Wed","Thu","Fri"];

    const I18N = {
      ar: {
        brand: "مأتم الشويخ", brandSub: "مأتم باربار — مملكة البحرين", quickSearch: "بحث",
        adminBtn: "الإدارة", navHome: "الرئيسية", navBooking: "حجز المأتم", navLookup: "متابعة الحجز",
        navHalls: "القاعات والمرافق", navMedia: "التغطيات والصوتيات", navAdmin: "لوحة الإدارة", navBookCta: "احجز الآن",
        darkMode: "الوضع الداكن", lightMode: "الوضع الفاتح", langToggle: "English",
        heroEyebrow: "البوابة الرسمية والحجز الإلكتروني",
        heroTitle: "مأتم الشويخ ( مأتم باربار )\nمنارة إيمانية وخدمة مجتمعية",
        heroDesc: "بوابة موحّدة لحجز قاعات المأتم ومتابعة الطلبات دون الحاجة لتسجيل دخول، مع استعراض أوقات الصلاة في البحرين، والإعلانات، ومرافق القاعات.",
        heroCtaBook: "📅 حجز المأتم الآن", heroCtaTrack: "🔎 متابعة طلب سابق", heroCtaAdmin: "⚙ لوحة الإدارة",
        todayEventTitle: "📌 جدول فعاليات اليوم", todayEventName: "مجلس الدعاء والتثويبات الأسبوعي — صالة الرجال",
        todayEventMeta: "الوقت: 7:30 مساءً • يمكنكم تصفح تقويم الأسبوع أو حجز إحدى القاعات للأيام القادمة.",
        prayerTitle: "🕌 مواقيت الصلاة — مملكة البحرين",
        hallsTitle: "القاعات والمرافق", hallsSub: "اختر القاعة المناسبة لمناسبتكم وتعرّف على خصائصها وتوفرها",
        hallsPageSub: "مرافق مأتم الشويخ في باربار المجهزة للمناسبات الدينية والاجتماعية",
        bookThisHall: "احجز هذه القاعة", viewAll: "عرض الكل",
        newsTitle: "أحدث التغطيات والمنشورات", newsSub: "تصنيف مرن للمناسبات العامة والأفراح والأحزان",
        audioTitle: "المكتبة الصوتية والمرئية", audioSub: "مختارات من المجالس الحسينية والدروس الثقافية",
        mediaCenterTitle: "المركز الإعلامي والأرشيف الرقمي", mediaCenterSub: "أرشيف التغطيات المصورة والمجالس الصوتية مصنّفة حسب الموسم والفئة",
        audioArchiveTitle: "أرشيف الصوتيات والمجالس", audioArchiveSub: "مشغّل تفاعلي تجريبي لمحاكاة الاستماع للمجالس والمحاضرات",
        booking: "حجز المأتم", bookingIntro: "اختر التاريخ والفترة المناسبة لتقديم طلب الحجز",
        bookingNoLogin: "لا يتطلب تقديم الطلب تسجيل دخول — احصل على رقم حجز فوري للمتابعة",
        step1: "التاريخ والفترة", step2: "بيانات مقدم الطلب", step3: "المراجعة والإرسال",
        showHijri: "عرض الهجري", showGregorian: "عرض الميلادي",
        free: "متاح", pending: "بانتظار الإدارة", approved: "محجوز", blocked: "غير متاح", fullyBlocked: "محظور بالكامل",
        rejected: "مرفوض", cancelled: "ملغي",
        selectDay: "اختر يوماً من التقويم", selectDaySub: "انقر على أي يوم متاح لإظهار الخيارات والفترات",
        selEmptyHint: "لم يتم اختيار تاريخ بعد. اختر يوماً متاحاً من التقويم للبدء.",
        attending: "الحضور", male: "رجال", female: "نساء",
        place: "المكان", old_matam: "المأتم القديم", male_hall: "صالة الرجال", female_hall: "صالة النساء", male_tent: "خيمة الرجال",
        purpose: "الغرض من الحجز", fatiha: "فاتحة", wedding: "زواج", aqd_qiran: "عقد قران", tathwibat: "تثويبات", nuthur: "نذور", mawaqeet: "مواقيت", other: "أخرى",
        purposeOtherPlaceholder: "يرجى ذكر السبب",
        allMaleHallsNotice: "سيتم حجز جميع صالات الرجال (المأتم القديم، صالة الرجال، خيمة الرجال) لهذه الفاتحة.",
        alsoBookFemaleHallLabel: "هل ترغب بحجز صالة النساء أيضاً؟",
        period: "الفترة", morning: "الفترة الصباحية", afternoon: "فترة الظهيرة", evening: "الفترة المسائية", all: "اليوم الكامل",
        fullName: "الاسم الكامل", phone: "رقم التواصل", phoneHint: "٨ أرقام؛ يمكن استخدام الأرقام العربية أو الإنجليزية",
        customerNotes: "ملاحظات إضافية", optional: "اختياري",
        back: "رجوع", continue: "متابعة", review: "مراجعة الطلب", confirmText: "يرجى التأكد من التاريخ والفترة قبل الإرسال",
        submit: "إرسال طلب الحجز", success: "تم استلام طلبكم", reference: "رقم الحجز",
        saveReference: "احتفظ بهذا الرقم لمتابعة حالة الطلب", copyReference: "نسخ رقم الحجز",
        newBooking: "حجز جديد", lookup: "متابعة الحجز",
        lookupTitle: "متابعة حالة الحجز", lookupHelp: "أدخل رقم الحجز ورقم التواصل المستخدم في الطلب",
        search: "عرض الحالة", demoHint: "للتجربة:",
        followUs: "تابعونا", footerCopy: "© 2026 مأتم الشويخ (مأتم باربار) • جميع الحقوق محفوظة",
        adminLogin: "دخول الإدارة", administration: "لوحة الإدارة", username: "اسم المستخدم", password: "كلمة المرور",
        signIn: "تسجيل الدخول", adminDemoHint: "يُستخدم اسم المستخدم وكلمة المرور المخزنان في ملف البيئة.",
        admDashboard: "الرئيسية", admBookings: "طلبات الحجز", admBlocks: "الفترات المحظورة",
        admHijri: "تصحيح الهجري", admAdmins: "المشرفون", admAudit: "سجل العمليات", admSettings: "الإعدادات",
        admRequests: "طلبات الزوار",
        admPublicSite: "الموقع العام", admLogout: "تسجيل الخروج", admChangePassword: "تغيير كلمة المرور",
        catAll: "الكل", catJoy: "الأفراح", catSorrow: "الأحزان", catGeneral: "العامة",
        seasonAll: "جميع المواسم", seasonMuharram: "محرم", seasonRamadan: "رمضان", seasonRajab: "رجب"
      },
      en: {
        brand: "Matam Al-Showaikh", brandSub: "Barbar Matam — Kingdom of Bahrain", quickSearch: "Search",
        adminBtn: "Admin", navHome: "Home", navBooking: "Book", navLookup: "Track Booking",
        navHalls: "Halls & Facilities", navMedia: "Media & Audio", navAdmin: "Admin Portal", navBookCta: "Book Now",
        darkMode: "Dark Mode", lightMode: "Light Mode", langToggle: "العربية",
        heroEyebrow: "Official Portal & Online Booking",
        heroTitle: "Matam Al-Showaikh (Barbar)\nFaith & Community Landmark",
        heroDesc: "A unified portal to book Matam halls and track requests without login, featuring live Bahrain prayer times, announcements, and hall details.",
        heroCtaBook: "📅 Book the Matam", heroCtaTrack: "🔎 Track Request", heroCtaAdmin: "⚙ Admin Portal",
        todayEventTitle: "📌 Today's Program", todayEventName: "Weekly Supplication & Tathwibat — Men's Hall",
        todayEventMeta: "Time: 7:30 PM • Browse the calendar or reserve a hall for upcoming dates.",
        prayerTitle: "🕌 Prayer Times — Kingdom of Bahrain",
        hallsTitle: "Halls & Facilities", hallsSub: "Explore Matam facilities and check availability for your occasion",
        hallsPageSub: "Matam Al-Showaikh spaces in Barbar prepared for religious and community gatherings",
        bookThisHall: "Book this hall", viewAll: "View all",
        newsTitle: "Latest Coverage & News", newsSub: "Flexible filters for general events, celebrations, and mourning",
        audioTitle: "Media & Audio Library", audioSub: "Selected majalis and educational lectures",
        mediaCenterTitle: "Media Center & Digital Archive", mediaCenterSub: "Photo coverages and audio lectures organized by season and category",
        audioArchiveTitle: "Audio & Majalis Archive", audioArchiveSub: "Interactive demo player simulating lecture playback",
        booking: "Book the Matam", bookingIntro: "Choose a suitable date and period to submit your booking request",
        bookingNoLogin: "No visitor login required — receive an instant booking reference",
        step1: "Date & Slot", step2: "Requester Details", step3: "Review & Submit",
        showHijri: "Hijri view", showGregorian: "Gregorian view",
        free: "Available", pending: "Waiting for admin", approved: "Booked", blocked: "Unavailable", fullyBlocked: "Fully blocked",
        rejected: "Rejected", cancelled: "Cancelled",
        selectDay: "Choose a day", selectDaySub: "Tap any available date to view halls and time slots",
        selEmptyHint: "No date selected yet. Pick an available day from the calendar to begin.",
        attending: "Attending", male: "Men", female: "Women",
        place: "Place", old_matam: "Old Matam", male_hall: "Men's Hall", female_hall: "Women's Hall", male_tent: "Men's Tent",
        purpose: "Aim of booking", fatiha: "Fatiha", wedding: "Wedding", aqd_qiran: "Aqd Qiran", tathwibat: "Tathwibat", nuthur: "Nuthur", mawaqeet: "Mawaqeet", other: "Other",
        purposeOtherPlaceholder: "Please specify the reason",
        allMaleHallsNotice: "All men's halls (Old Matam, Men's Hall, Men's Tent) will be reserved for this Fatiha.",
        alsoBookFemaleHallLabel: "Do you want to book the Women's Hall too?",
        period: "Period", morning: "Morning", afternoon: "Afternoon", evening: "Evening", all: "Whole day",
        fullName: "Full name", phone: "Contact number", phoneHint: "8 digits; Arabic or English numerals are accepted",
        customerNotes: "Additional notes", optional: "Optional",
        back: "Back", continue: "Continue", review: "Review request", confirmText: "Please confirm the date and period before submitting",
        submit: "Submit booking request", success: "Your request was received", reference: "Booking reference",
        saveReference: "Keep this number to track your request", copyReference: "Copy reference",
        newBooking: "New booking", lookup: "Track booking",
        lookupTitle: "Track your booking", lookupHelp: "Enter the booking reference and contact number used in your request",
        search: "Show status", demoHint: "Try demo:",
        followUs: "Follow us", footerCopy: "© 2026 Matam Al-Showaikh (Barbar) • All rights reserved",
        adminLogin: "Admin sign in", administration: "Administration", username: "Username", password: "Password",
        signIn: "Sign in", adminDemoHint: "Use the username and password stored in the environment file.",
        admDashboard: "Dashboard", admBookings: "Bookings", admBlocks: "Blocked periods",
        admHijri: "Hijri corrections", admAdmins: "Administrators", admAudit: "Audit history", admSettings: "Settings",
        admRequests: "Guest submissions",
        admPublicSite: "Public site", admLogout: "Log out", admChangePassword: "Change password",
        catAll: "All", catJoy: "Celebrations", catSorrow: "Mourning", catGeneral: "General",
        seasonAll: "All Seasons", seasonMuharram: "Muharram", seasonRamadan: "Ramadan", seasonRajab: "Rajab"
      }
    };

    const HALLS = [
      { id: "old_matam", gender: "male", icon: "🕌", ar: "المأتم القديم", en: "Old Matam", descAr: "الصالة التراثية الأصيلة لمجالس التثويبات والمناسبات الدينية والتاريخية.", descEn: "The historic heritage hall for traditional majalis and religious observances.", capAr: "سعة واسعة • تكييف مركزي", capEn: "Spacious • Central AC", tags: ["fatiha","tathwibat","mawaqeet"] },
      { id: "male_hall", gender: "male", icon: "🏛️", ar: "صالة الرجال", en: "Men's Hall", descAr: "صالة رئيسية حديثة ومجهزة بنظام صوتيات متكامل للعقد والزواج والمحاضرات.", descEn: "Modern main hall equipped with audio systems for ceremonies, weddings, and talks.", capAr: "مجهزة صوتياً • مناسبات عامة", capEn: "Audio-equipped • All events", tags: ["wedding","aqd_qiran","fatiha"] },
      { id: "female_hall", gender: "female", icon: "🌸", ar: "صالة النساء", en: "Women's Hall", descAr: "قاعة مخصصة ومستقلة للنساء مع خصوصية كاملة وإمكانية إضافتها مع حجوزات الفاتحة.", descEn: "Dedicated women's hall with full privacy; optionally bundled with Fatiha bookings.", capAr: "خصوصية كاملة • مدخل مستقل", capEn: "Full privacy • Separate entry", tags: ["fatiha","nuthur","wedding"] },
      { id: "male_tent", gender: "male", icon: "⛺", ar: "خيمة الرجال", en: "Men's Tent", descAr: "مساحة إضافية مهيأة للضيافة والاستقبالات الكبرى خلال المواسم والفواتح.", descEn: "Additional covered space for hospitality and large gatherings during major seasons.", capAr: "مساحة ضيافة • مرنة", capEn: "Hospitality space • Flexible", tags: ["fatiha","mawaqeet","nuthur"] }
    ];

    const NEWS_ITEMS = [
      { id: 1, cat: "general", dateAr: "18 ديسمبر 2026", dateEn: "18 Dec 2026", titleAr: "انطلاق برنامج التوعية الدينية والاجتماعية لشهر رجب", titleEn: "Launch of the Rajab Religious & Community Program", descAr: "سلسلة محاضرات أسبوعية وورش ثقافية تستضيف نخبة من الخطباء والأكاديميين في صالة الرجال.", descEn: "Weekly lectures and cultural workshops hosted in the Men's Hall." },
      { id: 2, cat: "joy", dateAr: "12 ديسمبر 2026", dateEn: "12 Dec 2026", titleAr: "الاحتفال بذكرى مولد الإمام علي الهادي (ع)", titleEn: "Celebration of Imam Ali al-Hadi's (AS) Birth Anniversary", descAr: "أمسية إنشادية وشعرية بمشاركة الرواديد والأهالي وسط حضور مجتمعي واسع في المأتم.", descEn: "An evening of poetry and celebration with strong community attendance." },
      { id: 3, cat: "sorrow", dateAr: "24 نوفمبر 2026", dateEn: "24 Nov 2026", titleAr: "تغطية مجلس استشهاد السيدة أم البنين (ع)", titleEn: "Coverage of Sayyida Umm al-Banin (AS) Commemoration", descAr: "توثيق مصور وصوتي لفعاليات الليلة واليوم بمشاركة جمع من المؤمنين في قرية باربار.", descEn: "Photo and audio documentation of the commemoration gathering in Barbar." },
      { id: 4, cat: "general", dateAr: "10 نوفمبر 2026", dateEn: "10 Nov 2026", titleAr: "تحديث نظام الحجز الإلكتروني وإضافة التقويم الهجري المزدوج", titleEn: "Online Booking Upgrade with Dual Hijri Calendar", descAr: "يمكنكم الآن تقديم طلبات الحجز واختيار القاعات ومتابعة الحالة مباشرة دون الحاجة لتسجيل الدخول.", descEn: "Submit requests, select halls, and track status directly with zero login required." },
      { id: 5, cat: "joy", dateAr: "02 ديسمبر 2026", dateEn: "02 Dec 2026", titleAr: "حفل مولد الصديقة الزهراء (ع) الموحد", titleEn: "Unified Celebration of Sayyida Fatima al-Zahra (AS)", descAr: "أجواء إيمانية واحتفالية بحضور العائلات والشباب مع توزيع الضيافة والهدايا التذكارية.", descEn: "Joyful community celebration with families and youth." },
      { id: 6, cat: "sorrow", dateAr: "25 أكتوبر 2026", dateEn: "25 Oct 2026", titleAr: "مجالس الليالي الفاطمية — الرواية الثانية", titleEn: "Fatimiyya Nights Majalis — Second Narration", descAr: "سلسلة مجالس الخطابة والعزاء التي أُقيمت على مدى ثلاث ليالٍ متتالية في المأتم القديم.", descEn: "Three consecutive nights of majalis held at the Old Matam." }
    ];

    const AUDIO_ITEMS = [
      { id: "a1", season: "rajab", duration: "34:18", titleAr: "محاضرة: آداب الدعاء في شهر رجب الأصب", titleEn: "Lecture: Etiquettes of Supplication in Rajab", speakerAr: "إدارة المأتم — سلسلة رجب ١٤٤٨ هـ", speakerEn: "Matam Series — Rajab 1448 AH" },
      { id: "a2", season: "muharram", duration: "48:05", titleAr: "مجلس الخطابة الحسينية — الليلة العاشرة", titleEn: "Husseini Majlis — Tenth Night", speakerAr: "أرشيف محرم الحرام ١٤٤٨ هـ", speakerEn: "Muharram 1448 AH Archive" },
      { id: "a3", season: "ramadan", duration: "29:40", titleAr: "وقفة قرآنية: التدبر في سورة الإنسان", titleEn: "Quranic Reflection: Surah Al-Insan", speakerAr: "أمسية رمضانية — ١٤٤٧ هـ", speakerEn: "Ramadan Evening — 1447 AH" },
      { id: "a4", season: "muharram", duration: "21:15", titleAr: "مقتطفات عزاء داخل المأتم القديم", titleEn: "Selected Lamentations at the Old Matam", speakerAr: "أرشيف عاشوراء — ١٤٤٧ هـ", speakerEn: "Ashura Archive — 1447 AH" }
    ];

    // ==================== 2. STATE ====================
    const state = {
      lang: "ar",
      theme: "light",
      view: "home",
      newsFilter: "all",
      audioFilter: "all",
      // Booking settings (admin-mutable)
      hijriOffset: 0, // -2 .. +2 global offset
      hijriAnchors: [], // { iso, hijriYear, hijriMonth, hijriDay, applyForward }
      bookingHorizonMonths: 6,
      // Calendar navigation
      calYear: INIT_BH_NOW.y,
      calMonth: INIT_BH_NOW.m - 1, // 0-indexed
      calMode: "hijri", // hijri | greg
      // Current booking draft
      selectedDate: null,
      draft: {
        gender: null,
        purpose: "",
        purposeOther: "",
        place: null,
        includeFemaleHall: false,
        period: null,
        name: "",
        phone: "",
        notes: ""
      },
      bookingStep: 1,
      lastRefCode: null,
      // Admin state
      adminLoggedIn: false,
      adminUser: "admin",
      adminRole: "",
      adminAccounts: [],
      adminTab: "dashboard",
      adminPage: 1,
      adminPageSize: 5,
      adminFilterStatus: "all",
      adminFilterPeriod: "all",
      adminFilterQuery: "",
      // Bookings & Blocks & Admins & Audit
      bookings: [
        { id: "b1", ref: "MS-2026-1001", date: "2026-12-20", periods: ["evening"], gender: "male", place: "male_hall", plusFemale: false, purpose: "aqd_qiran", purposeOther: "", name: "محمد جعفر الشويخ", phone: "39112233", notes: "تجهيز الميكروفونات قبل صلاة المغرب", adminNote: "تم التنسيق مع اللجنة", rejectionReason: "", status: "approved", createdAt: "2026-12-12T10:15:00" },
        { id: "b2", ref: "MS-2026-1002", date: "2026-12-22", periods: ["morning","afternoon","evening"], gender: "male", place: "old_matam", allMaleHalls: true, plusFemale: true, purpose: "fatiha", purposeOther: "", name: "حسن علي أحمد", phone: "39445566", notes: "فاتحة لمدة يوم كامل", adminNote: "", rejectionReason: "", status: "pending", createdAt: "2026-12-15T14:20:00" },
        { id: "b3", ref: "MS-2026-1003", date: "2026-12-24", periods: ["afternoon"], gender: "female", place: "female_hall", plusFemale: false, purpose: "nuthur", purposeOther: "", name: "فاطمة عبدالله", phone: "39778899", notes: "مجلس نذر نسائي", adminNote: "", rejectionReason: "", status: "approved", createdAt: "2026-12-16T09:00:00" },
        { id: "b4", ref: "MS-2026-1004", date: "2026-12-25", periods: ["evening"], gender: "male", place: "male_hall", plusFemale: false, purpose: "wedding", purposeOther: "", name: "سعيد منصور", phone: "36112244", notes: "حفل زواج", adminNote: "قيد مراجعة اللجنة", rejectionReason: "", status: "pending", createdAt: "2026-12-17T18:40:00" },
        { id: "b5", ref: "MS-2026-1005", date: "2026-12-28", periods: ["morning"], gender: "male", place: "male_tent", plusFemale: false, purpose: "tathwibat", purposeOther: "", name: "إبراهيم سلمان", phone: "33556677", notes: "", adminNote: "", rejectionReason: "", status: "rejected", createdAt: "2026-12-14T11:10:00" },
        { id: "b6", ref: "MS-2026-1006", date: "2027-01-02", periods: ["evening"], gender: "male", place: "old_matam", plusFemale: false, purpose: "mawaqeet", purposeOther: "", name: "حسين عبدالرضا", phone: "39887766", notes: "ليلة وفاة", adminNote: "", rejectionReason: "", status: "pending", createdAt: "2026-12-18T20:05:00" }
      ],
      blockedPeriods: loadBlockedPeriods([
        { id: "bl1", date: "2026-12-26", period: "all", reasonAr: "صيانة دورية للمكيفات والأنظمة الصوتية", reasonEn: "Routine AC & audio maintenance" },
        { id: "bl2", date: "2026-12-30", period: "evening", reasonAr: "فعالية مركزية لإدارة المأتم", reasonEn: "Central Matam board event" }
      ]),
      serviceRequests: loadJson("matam_service_requests", []),
      publicSettings: loadPublicSettings(),
      auditLogs: [
        { id: "l1", ts: "2026-12-18 20:05", admin: "system", action: "booking.created", entity: "MS-2026-1006", details: "New pending request for 2027-01-02 (evening)" },
        { id: "l2", ts: "2026-12-16 09:30", admin: "admin", action: "booking.approved", entity: "MS-2026-1003", details: "Approved Women's Hall afternoon slot" },
        { id: "l3", ts: "2026-12-15 16:00", admin: "admin", action: "block.added", entity: "2026-12-26", details: "Blocked whole day for routine maintenance" }
      ],
      // Audio demo state
      audioPlayingId: null,
      audioTimer: null,
      audioProgress: 0
    };

    try {
      const savedTheme = localStorage.getItem("matam_theme");
      if (savedTheme === "dark" || savedTheme === "light") state.theme = savedTheme;
      const savedLang = localStorage.getItem("matam_lang");
      if (savedLang === "en" || savedLang === "ar") state.lang = savedLang;
    } catch {}

    // ==================== 3. HELPERS ====================
    const t = (k) => (I18N[state.lang] && I18N[state.lang][k]) || I18N.ar[k] || k;
    const missingElement = new Proxy({}, {
      get(_, prop) {
        if (prop === "classList" || prop === "style") return missingElement;
        if (prop === "querySelectorAll") return () => [];
        if (prop === "addEventListener" || prop === "dispatchEvent" || prop === "reset" || prop === "focus") return () => {};
        if (prop === "add" || prop === "remove" || prop === "toggle") return () => {};
        if (prop === "contains") return false;
        return "";
      },
      set() { return true; }
    });
    const $ = (id) => document.getElementById(id) || missingElement;

    function showToast(msg, type = "info") {
      const box = $("toast-container");
      const el = document.createElement("div");
      el.className = `toast ${type}`;
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 250); }, 3200);
    }

    function normalizePhone(raw) {
      let digits = String(raw || "")
        .trim()
        .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
        .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
        .replace(/[\s()+-]/g, "");
      if (/^973\d{8}$/.test(digits)) digits = digits.slice(3);
      else if (/^00973\d{8}$/.test(digits)) digits = digits.slice(5);
      return /^\d{8}$/.test(digits) ? digits : null;
    }

    function pad(n) { return String(n).padStart(2, "0"); }
    function toISO(y, m0, d) { return `${y}-${pad(m0 + 1)}-${pad(d)}`; }

    // Hijri calculation (Umm al-Qura via Intl with fallback + admin offset & forward anchor support)
    function getHijriForISO(iso) {
      const [y, m, d] = iso.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      // Check forward anchor
      let baseDate = new Date(dt.getTime() + state.hijriOffset * 86400000);
      const sortedAnchors = [...state.hijriAnchors].sort((a, b) => a.iso.localeCompare(b.iso));
      for (const anc of sortedAnchors) {
        if (iso === anc.iso) {
          return { year: anc.hijriYear, month: anc.hijriMonth, day: anc.hijriDay };
        }
        if (anc.applyForward && iso > anc.iso) {
          const [ay, am, ad] = anc.iso.split("-").map(Number);
          const diffDays = Math.round((dt - new Date(Date.UTC(ay, am - 1, ad, 12))) / 86400000);
          let hy = anc.hijriYear, hm = anc.hijriMonth, hd = anc.hijriDay + diffDays;
          while (hd > 30) { hd -= 30; hm++; if (hm > 12) { hm = 1; hy++; } }
          while (hd < 1) { hd += 30; hm--; if (hm < 1) { hm = 12; hy--; } }
          return { year: hy, month: hm, day: hd };
        }
      }
      // Standard Intl Islamic Umm al-Qura calendar
      try {
        const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }).formatToParts(baseDate);
        const hy = parseInt(parts.find(p => p.type === "year").value, 10);
        const hm = parseInt(parts.find(p => p.type === "month").value, 10);
        const hd = parseInt(parts.find(p => p.type === "day").value, 10);
        if (!isNaN(hy) && !isNaN(hm) && !isNaN(hd)) return { year: hy, month: hm, day: hd };
      } catch {}
      // Reliable tabular fallback anchored to 2026-12-19 = 9 Rajab 1448
      const anchorMs = Date.UTC(2026, 11, 19, 12);
      const diff = Math.round((baseDate.getTime() - anchorMs) / 86400000);
      let day = 9 + diff, month = 7, year = 1448;
      while (day > 30) { day -= 30; month++; if (month > 12) { month = 1; year++; } }
      while (day < 1) { day += 30; month--; if (month < 1) { month = 12; year--; } }
      return { year, month, day };
    }

    function formatHijri(iso) {
      const h = getHijriForISO(iso);
      const mName = (state.lang === "ar" ? HIJRI_MONTHS_AR : HIJRI_MONTHS_EN)[h.month - 1] || "";
      return state.lang === "ar" ? `${h.day} ${mName} ${h.year} هـ` : `${h.day} ${mName} ${h.year} AH`;
    }

    function formatGreg(iso) {
      const [y, m, d] = iso.split("-").map(Number);
      const mName = (state.lang === "ar" ? GREG_MONTHS_AR : GREG_MONTHS_EN)[m - 1];
      return state.lang === "ar" ? `${d} ${mName} ${y} م` : `${d} ${mName} ${y}`;
    }

    function addAudit(action, entity, details) {
      const now = new Date();
      const ts = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
      state.auditLogs.unshift({ id: "l" + Date.now(), ts, admin: state.adminUser || "admin", action, entity, details });
    }

    function loadJson(key, fallback) {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        return Array.isArray(saved) ? saved : fallback;
      } catch {
        return fallback;
      }
    }

    function loadBlockedPeriods(fallback) {
      const saved = loadJson("matam_blocked_periods", fallback);
      return saved;
    }

    function loadPublicSettings() {
      const now = getBahrainNow();
      const fallback = {
        nextProgram: {
          titleAr: "مجلس الدعاء والتثويبات الأسبوعي — صالة الرجال",
          titleEn: "Weekly Supplication & Tathwibat — Men's Hall",
          detailsAr: "الوقت: 7:30 مساءً • يمكنكم تصفح تقويم الأسبوع أو حجز إحدى القاعات للأيام القادمة.",
          detailsEn: "Time: 7:30 PM • Browse the calendar or reserve a hall for upcoming dates."
        },
        prayerTimes: computePrayerTimesForDate(now.y, now.m, now.d)
      };
      try {
        const saved = JSON.parse(localStorage.getItem("matam_public_settings"));
        if (!saved || typeof saved !== "object") return fallback;
        return {
          nextProgram: { ...fallback.nextProgram, ...(saved.nextProgram || {}) },
          prayerTimes: fallback.prayerTimes
        };
      } catch {
        return fallback;
      }
    }

    function savePublicSettings() {
      try {
        localStorage.setItem("matam_public_settings", JSON.stringify(state.publicSettings));
      } catch {}
    }

    function saveServiceRequests() {
      try {
        localStorage.setItem("matam_service_requests", JSON.stringify(state.serviceRequests));
      } catch {}
    }

    function saveBlockedPeriods() {
      try {
        localStorage.setItem("matam_blocked_periods", JSON.stringify(state.blockedPeriods));
      } catch {}
    }

    function getDaySlotStatus(iso, hallId = null) {
      // Returns status per specific period: free | pending | approved | blocked
      const res = { morning: "free", afternoon: "free", evening: "free" };
      for (const bl of state.blockedPeriods) {
        if (bl.date === iso) {
          const blockHall = bl.hallId || "all_halls";
          if ((hallId && (blockHall === "all_halls" || blockHall === hallId)) ||
              (!hallId && blockHall === "all_halls")) {
            if (bl.period === "all") { res.morning = "blocked"; res.afternoon = "blocked"; res.evening = "blocked"; }
            else res[bl.period] = "blocked";
          }
        }
      }
      for (const bk of state.bookings) {
        if (bk.date === iso && (bk.status === "pending" || bk.status === "approved")) {
          const matchesHall = !hallId ||
            bk.place === hallId ||
            (bk.allMaleHalls && ["old_matam", "male_hall", "male_tent"].includes(hallId)) ||
            (bk.plusFemale && hallId === "female_hall");
          if (!matchesHall) continue;
          for (const p of bk.periods) {
            if (res[p] !== "blocked") {
              if (bk.status === "approved") res[p] = "approved";
              else if (res[p] === "free") res[p] = "pending";
            }
          }
        }
      }
      return res;
    }

    function getCombinedSlotStatus(iso, hallIds) {
      const result = { morning: "free", afternoon: "free", evening: "free" };
      const priority = { free: 0, pending: 1, approved: 2, blocked: 3 };
      for (const hallId of hallIds) {
        const slots = getDaySlotStatus(iso, hallId);
        ["morning", "afternoon", "evening"].forEach(period => {
          if (priority[slots[period]] > priority[result[period]]) result[period] = slots[period];
        });
      }
      return result;
    }

    function getSelectedHallIds(draft) {
      if (draft.purpose === "fatiha" && draft.gender === "male") {
        const ids = ["old_matam", "male_hall", "male_tent"];
        if (draft.includeFemaleHall) ids.push("female_hall");
        return ids;
      }
      return draft.place ? [draft.place] : [];
    }

    function isHallUnavailable(iso, hallId) {
      const slots = getDaySlotStatus(iso, hallId);
      return ["morning", "afternoon", "evening"].every(p => slots[p] !== "free");
    }

    function isDateBeyondHorizon(iso) {
      const [ty, tm, td] = TODAY_ISO.split("-").map(Number);
      const limit = new Date(ty, tm - 1 + state.bookingHorizonMonths, td);
      const [y, m, d] = iso.split("-").map(Number);
      return new Date(y, m - 1, d) > limit;
    }

    // ==================== 4. THEME, LANG & ROUTING ====================
    function applyThemeAndLang() {
      document.documentElement.setAttribute("data-theme", state.theme);
      document.documentElement.setAttribute("lang", state.lang);
      document.documentElement.setAttribute("dir", state.lang === "ar" ? "rtl" : "ltr");
      $("lbl-theme").textContent = state.theme === "dark" ? t("lightMode") : t("darkMode");
      $("btn-lang").textContent = t("langToggle");
      document.querySelectorAll("[data-i18n]").forEach(el => {
        const key = el.getAttribute("data-i18n");
        const val = t(key);
        if (val.includes("\n")) {
          el.innerHTML = val.split("\n").map(s => s).join("<br>");
        } else {
          el.textContent = val;
        }
      });
      $("util-hijri").textContent = formatHijri(TODAY_ISO);
      $("util-greg").textContent = formatGreg(TODAY_ISO);
      $("prayer-date-tag").textContent = formatGreg(TODAY_ISO);
      const nextProgram = state.publicSettings.nextProgram;
      $("next-occasion-badge").textContent = state.lang === "ar"
        ? `البرنامج القادم: ${nextProgram.titleAr}`
        : `Next program: ${nextProgram.titleEn}`;
      $("today-event-name").textContent = state.lang === "ar" ? nextProgram.titleAr : nextProgram.titleEn;
      $("today-event-meta").textContent = state.lang === "ar" ? nextProgram.detailsAr : nextProgram.detailsEn;

      renderHome();
      renderHallsPage();
      renderMediaPage();
      renderBookingCalendar();
      renderSelectionPanel();
      updatePrayerCountdown(true);
      if (state.adminLoggedIn) renderAdminTab();
    }

    function navigate(view) {
      state.view = view;
      const currentPage = document.body.dataset.page || "home";
      if (currentPage !== view) {
        window.location.href = view === "home" ? "index.html" : `${view}.html`;
        return;
      }
      document.querySelectorAll(".nav-btn").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-nav") === view && !b.classList.contains("cta"));
      });
      $("main-nav").classList.remove("open");
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (view === "admin") renderAdminView();
    }

    // ==================== 5. LIVE PRAYER COUNTDOWN ====================
    let lastPrayerDateKey = "";
    let lastPrayerGridKey = "";

    function updatePrayerCountdown(forceRender = false) {
      const n = getBahrainNow();
      const dateKey = `${n.y}-${pad(n.m)}-${pad(n.d)}`;
      let dateChanged = false;
      if (lastPrayerDateKey !== dateKey) {
        lastPrayerDateKey = dateKey;
        TODAY_ISO = dateKey;
        state.publicSettings.prayerTimes = computePrayerTimesForDate(n.y, n.m, n.d);
        $("util-hijri").textContent = formatHijri(TODAY_ISO);
        $("util-greg").textContent = formatGreg(TODAY_ISO);
        $("prayer-date-tag").textContent = formatGreg(TODAY_ISO);
        dateChanged = true;
        forceRender = true;
      }

      const nowSec = n.min * 60 + n.sec;
      let next = null;
      let diffSec = 0;
      for (const p of state.publicSettings.prayerTimes) {
        if (!p.isPrayer) continue;
        const pSec = p.minutes * 60;
        if (pSec > nowSec) { next = p; diffSec = pSec - nowSec; break; }
      }
      if (!next) {
        const tm = getBahrainNow(86400e3);
        const calc = getPrayerCalc();
        const tomorrowFajrMins = calc.minutes(calc.compute(tm.y, tm.m, tm.d).fajr);
        next = {
          ...PRAYER_DEFINITIONS[0],
          minutes: tomorrowFajrMins,
          time: formatPrayerMinutes24(tomorrowFajrMins)
        };
        diffSec = (86400 - nowSec) + tomorrowFajrMins * 60;
      }
      const hrs = Math.floor(diffSec / 3600);
      const mins = Math.floor((diffSec % 3600) / 60);
      const secs = diffSec % 60;
      $("util-next-prayer-label").textContent = state.lang === "ar" ? next.ar : next.en;
      const nextTimeEl = $("util-next-prayer-time");
      nextTimeEl.textContent = formatPrayerMinutes12(next.minutes, state.lang);
      nextTimeEl.dir = state.lang === "ar" ? "rtl" : "ltr";
      $("util-prayer-countdown").textContent = `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;

      const gridKey = `${dateKey}|${state.lang}|${next.key}`;
      if (forceRender || lastPrayerGridKey !== gridKey) {
        lastPrayerGridKey = gridKey;
        const grid = $("home-prayer-grid");
        grid.innerHTML = state.publicSettings.prayerTimes.map(p => `
          <div class="prayer-box ${p.isPrayer ? "" : "minor"} ${p.key === next.key ? "next" : ""}">
            <span>${state.lang === "ar" ? p.ar : p.en}</span>
            <strong dir="${state.lang === "ar" ? "rtl" : "ltr"}">${formatPrayerMinutes12(p.minutes, state.lang)}</strong>
          </div>
        `).join("");
        if (dateChanged && state.adminLoggedIn && state.adminTab === "settings") {
          renderAdminTab();
        }
      }
    }

    // ==================== 6. HOME, HALLS & MEDIA RENDER ====================
    function renderHallCard(h, compact = false) {
      return `
        <div class="card">
          <div class="card-icon">${h.icon}</div>
          <h3>${state.lang === "ar" ? h.ar : h.en}</h3>
          <p>${state.lang === "ar" ? h.descAr : h.descEn}</p>
          <div class="card-meta">
            <span class="tag cyan">${state.lang === "ar" ? h.capAr : h.capEn}</span>
            <span class="tag">${h.gender === "male" ? t("male") : t("female")}</span>
          </div>
          ${!compact ? `<button type="button" class="btn btn-primary btn-sm" style="margin-top:.5rem" data-book-hall="${h.id}" data-hall-gender="${h.gender}">${t("bookThisHall")}</button>` : `<button type="button" class="btn btn-outline btn-sm" style="margin-top:.4rem" data-book-hall="${h.id}" data-hall-gender="${h.gender}">${t("bookThisHall")}</button>`}
        </div>
      `;
    }

    function renderNewsFilters(containerId, onSelect) {
      const cats = [
        { k: "all", label: t("catAll") },
        { k: "joy", label: `🌸 ${t("catJoy")}` },
        { k: "sorrow", label: `🏴 ${t("catSorrow")}` },
        { k: "general", label: `📢 ${t("catGeneral")}` }
      ];
      $(containerId).innerHTML = cats.map(c => `<button type="button" class="pill ${state.newsFilter === c.k ? "active" : ""}" data-ncat="${c.k}">${c.label}</button>`).join("");
      $(containerId).querySelectorAll("[data-ncat]").forEach(btn => {
        btn.addEventListener("click", () => {
          state.newsFilter = btn.getAttribute("data-ncat");
          onSelect();
        });
      });
    }

    function renderNewsCard(n) {
      const catLabel = n.cat === "joy" ? t("catJoy") : n.cat === "sorrow" ? t("catSorrow") : t("catGeneral");
      return `
        <div class="card">
          <div class="news-banner ${n.cat}"><span>${catLabel}</span></div>
          <small style="color:var(--ink-muted);font-size:.74rem">${state.lang === "ar" ? n.dateAr : n.dateEn}</small>
          <h3>${state.lang === "ar" ? n.titleAr : n.titleEn}</h3>
          <p>${state.lang === "ar" ? n.descAr : n.descEn}</p>
        </div>
      `;
    }

    function renderAudioRow(a) {
      const isPlaying = state.audioPlayingId === a.id;
      return `
        <div class="audio-row ${isPlaying ? "playing" : ""}">
          <button type="button" class="play-btn" data-audio-play="${a.id}" aria-label="Play">${isPlaying ? "❚❚" : "▶"}</button>
          <div class="audio-info">
            <strong>${state.lang === "ar" ? a.titleAr : a.titleEn}</strong>
            <small>${state.lang === "ar" ? a.speakerAr : a.speakerEn}</small>
          </div>
          <span class="tag ltr-input">${a.duration}</span>
        </div>
      `;
    }

    function bindDynamicButtons(scope) {
      scope.querySelectorAll("[data-book-hall]").forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-book-hall");
          const gender = btn.getAttribute("data-hall-gender");
          state.draft.gender = gender;
          state.draft.place = id;
          if (!state.selectedDate) state.selectedDate = "2026-12-21";
          navigate("booking");
          renderBookingCalendar();
          renderSelectionPanel();
          showToast(state.lang === "ar" ? "تم تحديد القاعة في صفحة الحجز" : "Hall pre-selected in booking", "success");
        });
      });
      scope.querySelectorAll("[data-audio-play]").forEach(btn => {
        btn.addEventListener("click", () => toggleAudio(btn.getAttribute("data-audio-play")));
      });
    }

    function renderHome() {
      $("home-halls-grid").innerHTML = HALLS.map(h => renderHallCard(h, true)).join("");
      bindDynamicButtons($("home-halls-grid"));

      // News and audio sections removed per user request
    }

    function renderHallsPage() {
      $("full-halls-grid").innerHTML = HALLS.map(h => renderHallCard(h, false)).join("");
      bindDynamicButtons($("full-halls-grid"));
    }

    function renderMediaPage() { return; /* removed */ 
      renderNewsFilters("media-news-filters", () => { renderHome(); renderMediaPage(); });
      const news = state.newsFilter === "all" ? NEWS_ITEMS : NEWS_ITEMS.filter(n => n.cat === state.newsFilter);
      $("media-news-grid").innerHTML = news.map(renderNewsCard).join("");

      const seasons = [
        { k: "all", label: t("seasonAll") },
        { k: "rajab", label: t("seasonRajab") },
        { k: "muharram", label: t("seasonMuharram") },
        { k: "ramadan", label: t("seasonRamadan") }
      ];
      $("audio-season-filters").innerHTML = seasons.map(s => `<button type="button" class="pill ${state.audioFilter === s.k ? "active" : ""}" data-aseason="${s.k}">${s.label}</button>`).join("");
      $("audio-season-filters").querySelectorAll("[data-aseason]").forEach(btn => {
        btn.addEventListener("click", () => {
          state.audioFilter = btn.getAttribute("data-aseason");
          renderMediaPage();
        });
      });

      const auds = state.audioFilter === "all" ? AUDIO_ITEMS : AUDIO_ITEMS.filter(a => a.season === state.audioFilter);
      $("full-audio-grid").innerHTML = auds.map(renderAudioRow).join("");
      bindDynamicButtons($("full-audio-grid"));
    }

    function toggleAudio(id) {
      const item = AUDIO_ITEMS.find(a => a.id === id);
      if (!item) return;
      if (state.audioPlayingId === id) {
        clearInterval(state.audioTimer);
        state.audioPlayingId = null;
        $("player-toggle").textContent = "▶";
        renderHome(); renderMediaPage();
        return;
      }
      clearInterval(state.audioTimer);
      state.audioPlayingId = id;
      state.audioProgress = 0;
      $("player-title").textContent = state.lang === "ar" ? item.titleAr : item.titleEn;
      $("player-speaker").textContent = state.lang === "ar" ? item.speakerAr : item.speakerEn;
      $("player-toggle").textContent = "❚❚";
      $("audio-bar").classList.add("visible");
      $("player-seek").value = 0;
      state.audioTimer = setInterval(() => {
        state.audioProgress = Math.min(100, state.audioProgress + 1);
        $("player-seek").value = state.audioProgress;
        const sec = Math.floor(state.audioProgress * 1.8);
        $("player-time").textContent = `${pad(Math.floor(sec/60))}:${pad(sec%60)}`;
        if (state.audioProgress >= 100) clearInterval(state.audioTimer);
      }, 600);
      renderHome(); renderMediaPage();
    }

    // ==================== 7. BOOKING CALENDAR & WORKFLOW ====================
    function renderBookingCalendar() {
      const y = state.calYear, m0 = state.calMonth;
      const firstIso = toISO(y, m0, 1);
      const midIso = toISO(y, m0, 15);
      const hMid = getHijriForISO(midIso);
      const gTitle = `${(state.lang === "ar" ? GREG_MONTHS_AR : GREG_MONTHS_EN)[m0]} ${y}`;
      const hTitle = `${(state.lang === "ar" ? HIJRI_MONTHS_AR : HIJRI_MONTHS_EN)[hMid.month - 1]} ${hMid.year} ${state.lang === "ar" ? "هـ" : "AH"}`;

      $("cal-month-primary").textContent = state.calMode === "hijri" ? hTitle : gTitle;
      $("cal-month-secondary").textContent = state.calMode === "hijri" ? gTitle : hTitle;
      $("horizon-note").textContent = state.lang === "ar"
        ? `حد الحجز المسبق المسموح به حالياً: ${state.bookingHorizonMonths} أشهر من اليوم (قابل للتعديل من لوحة الإدارة).`
        : `Current advance booking horizon: ${state.bookingHorizonMonths} months ahead (configurable in Admin Settings).`;

      const [ty, tm] = TODAY_ISO.split("-").map(Number);
      $("cal-prev").disabled = (y === ty && m0 <= tm - 1);
      const maxMonth = (tm - 1) + state.bookingHorizonMonths;
      const curOffset = (y - ty) * 12 + m0;
      $("cal-next").disabled = curOffset >= maxMonth;

      $("mode-hijri").classList.toggle("active", state.calMode === "hijri");
      $("mode-greg").classList.toggle("active", state.calMode === "greg");

      const weekdays = state.lang === "ar" ? WEEKDAYS_AR : WEEKDAYS_EN;
      let html = weekdays.map(w => `<div class="cal-weekday">${w}</div>`).join("");

      const firstDow = new Date(y, m0, 1).getDay(); // 0=Sun..6=Sat
      const satFirstOffset = (firstDow + 1) % 7;
      for (let i = 0; i < satFirstOffset; i++) html += `<div class="cal-empty"></div>`;

      const daysInMonth = new Date(y, m0 + 1, 0).getDate();
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = toISO(y, m0, d);
        const h = getHijriForISO(iso);
        const selectedHallIds = getSelectedHallIds(d);
        const slots = selectedHallIds.length ? getCombinedSlotStatus(iso, selectedHallIds) : getDaySlotStatus(iso);
        const fullyBlocked = slots.morning === "blocked" && slots.afternoon === "blocked" && slots.evening === "blocked";
        const past = iso < TODAY_ISO;
        const beyond = isDateBeyondHorizon(iso);
        const disabled = past || beyond || fullyBlocked;
        const primary = state.calMode === "hijri" ? h.day : d;
        const secondary = state.calMode === "hijri" ? `${d}/${m0+1}` : `${h.day} ${(state.lang === "ar" ? HIJRI_MONTHS_AR : HIJRI_MONTHS_EN)[h.month-1].slice(0,6)}`;
        html += `
          <button type="button" class="cal-day ${iso === TODAY_ISO ? "today" : ""} ${iso === state.selectedDate ? "selected" : ""} ${fullyBlocked ? "fully-blocked" : ""}" data-iso="${iso}" ${disabled ? "disabled" : ""}>
            <span class="cal-primary">${primary}</span>
            <span class="cal-secondary">${secondary}</span>
            <span class="cal-marks">
              <i class="mark-bar ${slots.morning !== "free" ? slots.morning : ""}"></i>
              <i class="mark-bar ${slots.afternoon !== "free" ? slots.afternoon : ""}"></i>
              <i class="mark-bar ${slots.evening !== "free" ? slots.evening : ""}"></i>
            </span>
          </button>
        `;
      }
      $("booking-cal-grid").innerHTML = html;
      $("booking-cal-grid").querySelectorAll("[data-iso]").forEach(btn => {
        btn.addEventListener("click", () => {
          state.selectedDate = btn.getAttribute("data-iso");
          state.draft.period = null;
          renderBookingCalendar();
          renderSelectionPanel();
        });
      });
    }

    function renderSelectionPanel() {
      const iso = state.selectedDate;
      if (!iso) {
        $("sel-date-primary").textContent = t("selectDay");
        $("sel-date-secondary").textContent = t("selectDaySub");
        $("sel-body").innerHTML = `<p style="text-align:center;color:var(--ink-muted);font-size:.86rem;padding:2rem .5rem">${t("selEmptyHint")}</p>`;
        return;
      }
      $("sel-date-primary").textContent = formatHijri(iso);
      $("sel-date-secondary").textContent = formatGreg(iso);

      const slots = getDaySlotStatus(iso);
      const anyBlockedOrBusy = slots.morning !== "free" || slots.afternoon !== "free" || slots.evening !== "free";
      const d = state.draft;
      const isFatihaMale = d.purpose === "fatiha" && d.gender === "male";
      const placeChoices = d.gender === "female" ? ["female_hall"] : ["old_matam","male_hall","female_hall","male_tent"];

      const periodAvailable = d.period === "all"
        ? ["morning", "afternoon", "evening"].every(p => slots[p] === "free")
        : d.period && slots[d.period] === "free";
      const canContinue = d.gender && d.purpose && (d.purpose !== "other" || d.purposeOther.trim()) &&
        (isFatihaMale || d.place) && periodAvailable;

      $("sel-body").innerHTML = `
        <div class="sel-group">
          <h4><span>1</span> ${t("attending")}</h4>
          <div class="choice-grid">
            <button type="button" class="choice-btn ${d.gender === "male" ? "selected" : ""}" data-gender="male">${t("male")} ${d.gender === "male" ? "<i>✓</i>" : ""}</button>
            <button type="button" class="choice-btn ${d.gender === "female" ? "selected" : ""}" data-gender="female">${t("female")} ${d.gender === "female" ? "<i>✓</i>" : ""}</button>
          </div>
        </div>

        <div class="sel-group">
          <h4><span>2</span> ${t("purpose")}</h4>
          <div class="form-field" style="margin:0">
            <select id="sel-purpose">
              <option value="" disabled ${!d.purpose ? "selected" : ""}>${t("purpose")}</option>
              ${["fatiha","wedding","aqd_qiran","tathwibat","nuthur","mawaqeet","other"].map(p => `<option value="${p}" ${d.purpose === p ? "selected" : ""}>${t(p)}</option>`).join("")}
            </select>
          </div>
          ${d.purpose === "other" ? `<div class="form-field" style="margin:.6rem 0 0"><input id="sel-purpose-other" type="text" placeholder="${t("purposeOtherPlaceholder")}" value="${d.purposeOther}" /></div>` : ""}
        </div>

        ${d.gender ? `
          <div class="sel-group">
            <h4><span>3</span> ${t("place")}</h4>
            ${isFatihaMale ? `
              <div class="notice-box">${t("allMaleHallsNotice")}</div>
              <label class="checkbox-row" style="margin-top:.55rem">
                <input type="checkbox" id="chk-plus-female" ${d.includeFemaleHall ? "checked" : ""} />
                <span>${t("alsoBookFemaleHallLabel")}</span>
              </label>
            ` : `
              <div class="choice-grid">
                ${placeChoices.map(p => {
                  const unavailable = isHallUnavailable(iso, p);
                  return `<button type="button" class="choice-btn ${d.place === p ? "selected" : ""}" data-place="${p}" ${unavailable ? "disabled" : ""}>${t(p)} ${d.place === p ? "<i>✓</i>" : ""}${unavailable ? `<small>${t("blocked")}</small>` : ""}</button>`;
                }).join("")}
              </div>
            `}
          </div>
        ` : ""}

        <div class="sel-group">
          <h4><span>4</span> ${t("period")}</h4>
          <div class="choice-grid">
            ${["morning","afternoon","evening"].map(p => {
              const st = slots[p];
              return `<button type="button" class="choice-btn ${d.period === p ? "selected" : ""}" data-period="${p}" ${st !== "free" ? "disabled" : ""}>
                <span>${t(p)}</span><small>${t(st)}</small>
              </button>`;
            }).join("")}
            <button type="button" class="choice-btn ${d.period === "all" ? "selected" : ""}" data-period="all" ${anyBlockedOrBusy ? "disabled" : ""}>
              <span>${t("all")}</span><small>${anyBlockedOrBusy ? t("blocked") : t("free")}</small>
            </button>
          </div>
        </div>

        <button type="button" class="btn btn-primary" id="btn-to-step2" style="width:100%" ${!canContinue ? "disabled" : ""}>${t("continue")}</button>
      `;

      $("sel-body").querySelectorAll("[data-gender]").forEach(btn => {
        btn.addEventListener("click", () => {
          d.gender = btn.getAttribute("data-gender");
          if (d.gender === "female") d.place = "female_hall";
          else if (d.place === "female_hall") d.place = null;
          if (d.purpose === "fatiha" && d.gender === "male") d.place = "male_hall";
          renderSelectionPanel();
        });
      });
      $("sel-purpose").addEventListener("change", (e) => {
        d.purpose = e.target.value;
        if (d.purpose === "fatiha" && d.gender === "male") d.place = "male_hall";
        renderSelectionPanel();
      });
      if ($("sel-purpose-other")) {
        $("sel-purpose-other").addEventListener("input", (e) => {
          d.purposeOther = e.target.value;
          $("btn-to-step2").disabled = !(d.gender && d.purpose && d.purposeOther.trim() && (isFatihaMale || d.place) && d.period);
        });
      }
      if ($("chk-plus-female")) {
        $("chk-plus-female").addEventListener("change", (e) => { d.includeFemaleHall = e.target.checked; });
      }
      $("sel-body").querySelectorAll("[data-place]").forEach(btn => {
        btn.addEventListener("click", () => { d.place = btn.getAttribute("data-place"); renderSelectionPanel(); });
      });
      $("sel-body").querySelectorAll("[data-period]").forEach(btn => {
        btn.addEventListener("click", () => { d.period = btn.getAttribute("data-period"); renderSelectionPanel(); });
      });
      $("btn-to-step2").addEventListener("click", () => setBookingStep(2));
    }

    function setBookingStep(n) {
      state.bookingStep = n;
      [1,2,3,4].forEach(i => { $(`booking-step-${i}`).style.display = i === n ? "block" : "none"; });
      [1,2,3].forEach(i => {
        const el = $(`step-ind-${i}`);
        el.classList.toggle("active", i === Math.min(n, 3));
        el.classList.toggle("done", i < n);
      });
      if (n === 2) {
        const d = state.draft;
        const placeText = (d.purpose === "fatiha" && d.gender === "male") ? (state.lang === "ar" ? "جميع صالات الرجال" : "All men's halls") : t(d.place);
        $("step2-context").textContent = `${formatHijri(state.selectedDate)} (${formatGreg(state.selectedDate)}) • ${placeText} • ${t(d.period)}`;
      }
      if (n === 3) {
        const d = state.draft;
        const isFatihaMale = d.purpose === "fatiha" && d.gender === "male";
        const placeText = isFatihaMale
          ? `${state.lang === "ar" ? "جميع صالات الرجال" : "All men's halls"}${d.includeFemaleHall ? " + " + t("female_hall") : ""}`
          : t(d.place);
        $("review-summary").innerHTML = `
          <div class="summary-row"><span>${t("showHijri")}</span><strong>${formatHijri(state.selectedDate)}</strong></div>
          <div class="summary-row"><span>${t("showGregorian")}</span><strong>${formatGreg(state.selectedDate)}</strong></div>
          <div class="summary-row"><span>${t("period")}</span><strong>${t(d.period)}</strong></div>
          <div class="summary-row"><span>${t("attending")}</span><strong>${t(d.gender)}</strong></div>
          <div class="summary-row"><span>${t("place")}</span><strong>${placeText}</strong></div>
          <div class="summary-row"><span>${t("purpose")}</span><strong>${t(d.purpose)}${d.purpose === "other" ? ` (${d.purposeOther})` : ""}</strong></div>
          <div class="summary-row"><span>${t("fullName")}</span><strong>${d.name}</strong></div>
          <div class="summary-row"><span>${t("phone")}</span><strong class="ltr-input">${d.phone}</strong></div>
          ${d.notes ? `<div class="summary-row"><span>${t("customerNotes")}</span><strong>${d.notes}</strong></div>` : ""}
        `;
      }
    }

    // ==================== 8. ADMIN DASHBOARD ====================
    function renderAdminView() {
      $("admin-login-screen").style.display = state.adminLoggedIn ? "none" : "block";
      $("admin-app-shell").style.display = state.adminLoggedIn ? "grid" : "none";
      if (state.adminLoggedIn) {
        $("admin-current-user").textContent = state.adminUser;
        renderAdminTab();
      }
    }

    function renderAdminTab() {
      document.querySelectorAll("#admin-nav-btns button").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-adm-tab") === state.adminTab);
      });
      const area = $("admin-content-area");
      const tab = state.adminTab;

      if (tab === "dashboard") {
        const pending = state.bookings.filter(b => b.status === "pending").length;
        const approved = state.bookings.filter(b => b.status === "approved").length;
        const blocked = state.blockedPeriods.filter(bl => bl.date >= TODAY_ISO).length;
        const total = state.bookings.length;
        const ar = state.lang === "ar";
        area.innerHTML = `
          <div style="margin-bottom:1.25rem">
            <span class="eyebrow">◆ ${t("administration")}</span>
            <h1 style="margin:.35rem 0 0;font-size:1.65rem">${ar ? "مرحباً، " : "Welcome, "}${state.adminUser}</h1>
          </div>
          <div class="admin-command-grid">
            <div class="attention-card">
              <div>
                <span style="opacity:.85;font-size:.86rem">${ar ? "طلبات بانتظار المراجعة" : "Requests awaiting review"}</span>
                <strong>${pending}</strong>
              </div>
              <button type="button" class="btn btn-sm" style="width:fit-content;background:rgba(255,255,255,.18);color:#fff;border-color:rgba(255,255,255,.35)" id="adm-go-pending">
                ${ar ? "إدارة الطلبات ←" : "Manage bookings →"}
              </button>
            </div>
            <div class="quick-panel">
              <button type="button" data-qtab="bookings">▤ ${t("admBookings")} <span>←</span></button>
              <button type="button" data-qtab="blocks">⊘ ${t("admBlocks")} <span>←</span></button>
              <button type="button" data-qtab="requests">✉ ${t("admRequests")} <span>←</span></button>
              <button type="button" data-qtab="hijri">☾ ${t("admHijri")} <span>←</span></button>
              <button type="button" data-qtab="settings">⚙ ${t("admSettings")} <span>←</span></button>
            </div>
          </div>
          <div class="grid-4" style="margin-bottom:1.2rem">
            <div class="kpi-card total"><span>${ar ? "إجمالي الطلبات" : "Total requests"}</span><strong>${total}</strong></div>
            <div class="kpi-card approved"><span>${ar ? "الحجوزات المؤكدة" : "Approved"}</span><strong>${approved}</strong></div>
            <div class="kpi-card blocked"><span>${ar ? "الفترات المحظورة" : "Blocked periods"}</span><strong>${blocked}</strong></div>
            <div class="kpi-card"><span>${ar ? "تصحيح الهجري الحالي" : "Current Hijri offset"}</span><strong class="ltr-input">${state.hijriOffset > 0 ? "+" : ""}${state.hijriOffset}</strong></div>
          </div>
          <div class="table-wrap">
            <div class="table-toolbar"><span>${ar ? "أحدث الطلبات" : "Recent requests"}</span><span class="tag cyan">${total}</span></div>
            <div class="table-scroll">
              <table>
                <thead><tr><th>${t("reference")}</th><th>${ar ? "مقدم الطلب" : "Requester"}</th><th>${ar ? "التاريخ" : "Date"}</th><th>${t("period")}</th><th>${ar ? "الحالة" : "Status"}</th><th>${ar ? "الإجراءات" : "Actions"}</th></tr></thead>
                <tbody>
                  ${state.bookings.slice(0, 5).map(b => `
                    <tr>
                      <td class="ltr-input"><strong>${b.ref}</strong></td>
                      <td>${b.name}<br><small style="color:var(--ink-muted)" class="ltr-input">${b.phone}</small></td>
                      <td>${formatHijri(b.date)}<br><small style="color:var(--ink-muted)">${b.date}</small></td>
                      <td>${b.periods.length === 3 ? t("all") : b.periods.map(p => t(p)).join("، ")}</td>
                      <td><span class="status-badge ${b.status}">${t(b.status)}</span></td>
                      <td><button type="button" class="btn btn-outline btn-sm" data-view-bk="${b.id}">${ar ? "عرض" : "View"}</button></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
        $("adm-go-pending").addEventListener("click", () => { state.adminFilterStatus = "pending"; state.adminTab = "bookings"; renderAdminTab(); });
        area.querySelectorAll("[data-qtab]").forEach(btn => btn.addEventListener("click", () => { state.adminTab = btn.getAttribute("data-qtab"); renderAdminTab(); }));
        area.querySelectorAll("[data-view-bk]").forEach(btn => btn.addEventListener("click", () => openBookingModal(btn.getAttribute("data-view-bk"))));
      }

      if (tab === "bookings") {
        const ar = state.lang === "ar";
        const filtered = state.bookings.filter(b => {
          if (state.adminFilterStatus !== "all" && b.status !== state.adminFilterStatus) return false;
          if (state.adminFilterPeriod !== "all") {
            if (state.adminFilterPeriod === "all_day" && b.periods.length !== 3) return false;
            if (state.adminFilterPeriod !== "all_day" && !b.periods.includes(state.adminFilterPeriod)) return false;
          }
          if (state.adminFilterQuery.trim()) {
            const q = state.adminFilterQuery.trim().toLowerCase();
            if (!b.ref.toLowerCase().includes(q) && !b.name.toLowerCase().includes(q) && !b.phone.includes(q)) return false;
          }
          return true;
        });
        const totalPages = Math.max(1, Math.ceil(filtered.length / state.adminPageSize));
        state.adminPage = Math.min(state.adminPage, totalPages);
        const start = (state.adminPage - 1) * state.adminPageSize;
        const pageItems = filtered.slice(start, start + state.adminPageSize);

        area.innerHTML = `
          <h1 style="margin:0 0 1rem;font-size:1.55rem">${t("admBookings")}</h1>
          <div class="panel">
            <div class="filter-bar">
              <div class="form-field" style="margin:0"><label>${ar ? "بحث" : "Search"}</label><input id="flt-q" type="text" placeholder="${ar ? "الرقم أو الاسم..." : "Ref or name..."}" value="${state.adminFilterQuery}" /></div>
              <div class="form-field" style="margin:0"><label>${ar ? "الحالة" : "Status"}</label>
                <select id="flt-status">
                  <option value="all" ${state.adminFilterStatus==="all"?"selected":""}>${t("catAll")}</option>
                  <option value="pending" ${state.adminFilterStatus==="pending"?"selected":""}>${t("pending")}</option>
                  <option value="approved" ${state.adminFilterStatus==="approved"?"selected":""}>${t("approved")}</option>
                  <option value="rejected" ${state.adminFilterStatus==="rejected"?"selected":""}>${t("rejected")}</option>
                </select>
              </div>
              <div class="form-field" style="margin:0"><label>${t("period")}</label>
                <select id="flt-period">
                  <option value="all" ${state.adminFilterPeriod==="all"?"selected":""}>${t("catAll")}</option>
                  <option value="morning" ${state.adminFilterPeriod==="morning"?"selected":""}>${t("morning")}</option>
                  <option value="afternoon" ${state.adminFilterPeriod==="afternoon"?"selected":""}>${t("afternoon")}</option>
                  <option value="evening" ${state.adminFilterPeriod==="evening"?"selected":""}>${t("evening")}</option>
                  <option value="all_day" ${state.adminFilterPeriod==="all_day"?"selected":""}>${t("all")}</option>
                </select>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="flt-apply" style="min-height:2.75rem">${ar ? "تصفية" : "Filter"}</button>
              <button type="button" class="btn btn-outline btn-sm" id="flt-reset" style="min-height:2.75rem">${ar ? "مسح" : "Reset"}</button>
            </div>
          </div>
          <div class="table-wrap">
            <div class="table-toolbar"><span>${t("admBookings")}</span><span class="tag cyan">${filtered.length}</span></div>
            <div class="table-scroll">
              <table>
                <thead><tr><th>${t("reference")}</th><th>${ar ? "مقدم الطلب" : "Requester"}</th><th>${t("place")}</th><th>${ar ? "التاريخ" : "Date"}</th><th>${t("period")}</th><th>${ar ? "الحالة" : "Status"}</th><th>${ar ? "الإجراءات" : "Actions"}</th></tr></thead>
                <tbody>
                  ${pageItems.length ? pageItems.map(b => `
                    <tr>
                      <td class="ltr-input"><strong>${b.ref}</strong></td>
                      <td>${b.name}<br><small style="color:var(--ink-muted)" class="ltr-input">${b.phone}</small></td>
                      <td>${b.allMaleHalls ? (ar ? "جميع صالات الرجال" : "All men's halls") : t(b.place)}</td>
                      <td>${formatHijri(b.date)}<br><small style="color:var(--ink-muted)">${b.date}</small></td>
                      <td>${b.periods.length === 3 ? t("all") : b.periods.map(p => t(p)).join("، ")}</td>
                      <td><span class="status-badge ${b.status}">${t(b.status)}</span></td>
                      <td><button type="button" class="btn btn-outline btn-sm" data-view-bk="${b.id}">${ar ? "عرض / مراجعة" : "Review"}</button></td>
                    </tr>
                  `).join("") : `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--ink-muted)">${ar ? "لا توجد طلبات مطابقة" : "No matching bookings"}</td></tr>`}
                </tbody>
              </table>
            </div>
            <div class="pagination-bar">
              <button type="button" class="btn btn-outline btn-sm" id="pg-prev" ${state.adminPage<=1?"disabled":""}>‹</button>
              <span>${ar ? `صفحة ${state.adminPage} من ${totalPages}` : `Page ${state.adminPage} of ${totalPages}`}</span>
              <button type="button" class="btn btn-outline btn-sm" id="pg-next" ${state.adminPage>=totalPages?"disabled":""}>›</button>
            </div>
          </div>
        `;
        $("flt-apply").addEventListener("click", () => {
          state.adminFilterQuery = $("flt-q").value;
          state.adminFilterStatus = $("flt-status").value;
          state.adminFilterPeriod = $("flt-period").value;
          state.adminPage = 1;
          renderAdminTab();
        });
        $("flt-reset").addEventListener("click", () => {
          state.adminFilterQuery = ""; state.adminFilterStatus = "all"; state.adminFilterPeriod = "all"; state.adminPage = 1;
          renderAdminTab();
        });
        $("pg-prev").addEventListener("click", () => { state.adminPage--; renderAdminTab(); });
        $("pg-next").addEventListener("click", () => { state.adminPage++; renderAdminTab(); });
        area.querySelectorAll("[data-view-bk]").forEach(btn => btn.addEventListener("click", () => openBookingModal(btn.getAttribute("data-view-bk"))));
      }

      if (tab === "blocks") {
        const ar = state.lang === "ar";
        const hallLabel = hallId => hallId === "all_halls"
          ? (ar ? "جميع القاعات" : "All halls")
          : t(hallId);
        area.innerHTML = `
          <h1 style="margin:0 0 1rem;font-size:1.55rem">${t("admBlocks")}</h1>
          <div class="panel">
            <h3 style="margin:0 0 .9rem">${ar ? "إضافة فترة محظورة جديدة" : "Add new blocked period"}</h3>
            <form id="form-add-block" class="filter-bar">
              <div class="form-field" style="margin:0"><label>${ar ? "التاريخ" : "Date"}</label><input id="bl-date" type="date" value="2026-12-27" required /></div>
              <div class="form-field" style="margin:0"><label>${t("period")}</label>
                <select id="bl-period">
                  <option value="all">${t("all")}</option>
                  <option value="morning">${t("morning")}</option>
                  <option value="afternoon">${t("afternoon")}</option>
                  <option value="evening">${t("evening")}</option>
                </select>
              </div>
              <div class="form-field" style="margin:0"><label>${ar ? "القاعة" : "Hall"}</label>
                <select id="bl-hall">
                  <option value="all_halls">${ar ? "جميع القاعات" : "All halls"}</option>
                  ${HALLS.map(h => `<option value="${h.id}">${ar ? h.ar : h.en}</option>`).join("")}
                </select>
              </div>
              <div class="form-field" style="margin:0;grid-column:span 2"><label>${ar ? "السبب" : "Reason"}</label><input id="bl-reason" type="text" placeholder="${ar ? "صيانة أو مناسبة خاصة..." : "Maintenance or private event..."}" required /></div>
              <button type="submit" class="btn btn-primary btn-sm" style="min-height:2.75rem">${ar ? "حظر الفترة" : "Block period"}</button>
            </form>
          </div>
          <div class="table-wrap">
            <div class="table-toolbar"><span>${t("admBlocks")}</span><span class="tag cyan">${state.blockedPeriods.length}</span></div>
            <div class="table-scroll">
              <table>
                <thead><tr><th>${ar ? "التاريخ" : "Date"}</th><th>${t("period")}</th><th>${ar ? "القاعة" : "Hall"}</th><th>${ar ? "السبب" : "Reason"}</th><th>${ar ? "إجراء" : "Action"}</th></tr></thead>
                <tbody>
                  ${state.blockedPeriods.map(bl => `
                    <tr>
                      <td>${formatHijri(bl.date)}<br><small style="color:var(--ink-muted)">${bl.date}</small></td>
                      <td>${t(bl.period)}</td>
                      <td>${hallLabel(bl.hallId || "all_halls")}</td>
                      <td>${ar ? bl.reasonAr : bl.reasonEn}</td>
                      <td><button type="button" class="btn btn-danger btn-sm" data-del-block="${bl.id}">${ar ? "إلغاء الحظر" : "Unblock"}</button></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
        $("form-add-block").addEventListener("submit", (e) => {
          e.preventDefault();
          const date = $("bl-date").value, period = $("bl-period").value, hallId = $("bl-hall").value, reason = $("bl-reason").value.trim();
          state.blockedPeriods.unshift({ id: "bl" + Date.now(), date, period, hallId, reasonAr: reason, reasonEn: reason });
          saveBlockedPeriods();
          addAudit("block.added", date, `Blocked ${period} for ${hallLabel(hallId)}: ${reason}`);
          showToast(ar ? "تم حظر الفترة وتحديث التقويم العام" : "Period blocked & public calendar updated", "success");
          renderAdminTab(); renderBookingCalendar();
        });
        area.querySelectorAll("[data-del-block]").forEach(btn => {
          btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-del-block");
            const bl = state.blockedPeriods.find(x => x.id === id);
            state.blockedPeriods = state.blockedPeriods.filter(x => x.id !== id);
            saveBlockedPeriods();
            if (bl) addAudit("block.removed", bl.date, `Removed block for ${bl.period}`);
            showToast(ar ? "تم إلغاء الحظر" : "Block removed", "info");
            renderAdminTab(); renderBookingCalendar();
          });
        });
      }

      if (tab === "requests") {
        const ar = state.lang === "ar";
        const typeLabel = type => ({
          volunteer: ar ? "طلب تطوع" : "Volunteer request",
          inquiry: ar ? "استفسار عام" : "General inquiry",
          suggestion: ar ? "اقتراح" : "Suggestion"
        })[type] || type;
        area.innerHTML = `
          <h1 style="margin:0 0 1rem;font-size:1.55rem">${t("admRequests")}</h1>
          <div class="table-wrap">
            <div class="table-toolbar"><span>${ar ? "طلبات الزوار" : "Guest submissions"}</span><span class="tag cyan">${state.serviceRequests.length}</span></div>
            <div class="table-scroll">
              <table>
                <thead><tr><th>${ar ? "النوع" : "Type"}</th><th>${ar ? "الاسم" : "Name"}</th><th>${ar ? "الهاتف" : "Phone"}</th><th>${ar ? "الرسالة" : "Message"}</th><th>${ar ? "التاريخ" : "Date"}</th><th>${ar ? "الحالة" : "Status"}</th></tr></thead>
                <tbody>
                  ${state.serviceRequests.map(r => `
                    <tr>
                      <td>${typeLabel(r.type)}</td>
                      <td>${r.name}</td>
                      <td class="ltr-input">${r.phone}</td>
                      <td>${r.message}</td>
                      <td class="ltr-input">${r.createdAt}</td>
                      <td><button type="button" class="btn ${r.reviewed ? "btn-outline" : "btn-primary"} btn-sm" data-review-request="${r.id}" ${r.reviewed ? "disabled" : ""}>${r.reviewed ? (ar ? "تمت المراجعة" : "Reviewed") : (ar ? "وضع كمراجع" : "Mark reviewed")}</button></td>
                    </tr>
                  `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--ink-muted)">${ar ? "لا توجد طلبات بعد" : "No submissions yet"}</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        `;
        area.querySelectorAll("[data-review-request]").forEach(btn => {
          btn.addEventListener("click", () => {
            const request = state.serviceRequests.find(r => r.id === btn.getAttribute("data-review-request"));
            if (!request) return;
            request.reviewed = true;
            saveServiceRequests();
            addAudit("service.reviewed", request.name, `Reviewed ${request.type} submission`);
            renderAdminTab();
          });
        });
      }

      if (tab === "hijri") {
        const ar = state.lang === "ar";
        area.innerHTML = `
          <h1 style="margin:0 0 1rem;font-size:1.55rem">${t("admHijri")}</h1>
          <div class="grid-2" style="margin-bottom:1.1rem">
            <div class="panel">
              <h3 style="margin:0 0 .4rem">${ar ? "التعديل السريع (± أيام)" : "Quick Offset (± Days)"}</h3>
              <p style="margin:0 0 1rem;font-size:.82rem;color:var(--ink-muted)">${ar ? "يُطبّق فوراً على الشريط العلوي والتقويم العام وتفاصيل الطلبات." : "Applied immediately to the header, public calendar, and booking summaries."}</p>
              <div class="offset-grid">
                ${[-2,-1,0,1,2].map(v => `<button type="button" class="offset-btn ${state.hijriOffset===v?"active":""}" data-offset="${v}"><strong>${v>0?"+"+v:v}</strong><small>${v===0?(ar?"افتراضي":"Default"):(ar?"يوم":"day")}</small></button>`).join("")}
              </div>
              <div class="notice-box" style="margin-top:1rem">
                ${ar ? "اليوم بعد التصحيح:" : "Today after correction:"} <strong>${formatHijri(TODAY_ISO)}</strong>
              </div>
            </div>

            <div class="panel">
              <h3 style="margin:0 0 .7rem">${ar ? "إضافة نقطة تصحيح يدوية (Anchor)" : "Add Manual Anchor Correction"}</h3>
              <form id="form-hijri-anchor">
                <div class="form-field"><label>${ar ? "التاريخ الميلادي" : "Gregorian date"}</label><input id="ha-iso" type="date" value="${TODAY_ISO}" required /></div>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.5rem">
                  <div class="form-field"><label>${ar ? "اليوم" : "Day"}</label><input id="ha-day" type="number" min="1" max="30" value="10" required /></div>
                  <div class="form-field"><label>${ar ? "الشهر" : "Month"}</label><input id="ha-month" type="number" min="1" max="12" value="7" required /></div>
                  <div class="form-field"><label>${ar ? "السنة" : "Year"}</label><input id="ha-year" type="number" min="1445" max="1460" value="1448" required /></div>
                </div>
                <label class="checkbox-row" style="margin-bottom:.9rem">
                  <input type="checkbox" id="ha-fwd" checked />
                  <span>${ar ? "تطبيق التصحيح على جميع الأيام التالية" : "Apply forward to following dates"}</span>
                </label>
                <button type="submit" class="btn btn-primary btn-sm">${ar ? "حفظ التصحيح" : "Save correction"}</button>
              </form>
            </div>
          </div>
          ${state.hijriAnchors.length ? `
            <div class="table-wrap">
              <div class="table-toolbar"><span>${ar ? "التصحيحات اليدوية النشطة" : "Active Anchor Corrections"}</span></div>
              <div class="table-scroll">
                <table>
                  <thead><tr><th>${ar ? "الميلادي" : "Gregorian"}</th><th>${ar ? "الهجري" : "Hijri"}</th><th>${ar ? "تطبيق مستقبلي" : "Forward"}</th><th></th></tr></thead>
                  <tbody>
                    ${state.hijriAnchors.map((a, i) => `
                      <tr>
                        <td>${a.iso}</td>
                        <td>${a.hijriDay}/${a.hijriMonth}/${a.hijriYear}</td>
                        <td>${a.applyForward ? "✓" : "—"}</td>
                        <td><button type="button" class="btn btn-danger btn-sm" data-del-anc="${i}">${ar ? "حذف" : "Remove"}</button></td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ""}
        `;
        area.querySelectorAll("[data-offset]").forEach(btn => {
          btn.addEventListener("click", () => {
            state.hijriOffset = parseInt(btn.getAttribute("data-offset"), 10);
            addAudit("hijri.offset", "global", `Set Hijri offset to ${state.hijriOffset}`);
            showToast(ar ? "تم تحديث التصحيح الهجري" : "Hijri offset updated", "success");
            applyThemeAndLang();
          });
        });
        $("form-hijri-anchor").addEventListener("submit", (e) => {
          e.preventDefault();
          state.hijriAnchors.push({
            iso: $("ha-iso").value,
            hijriDay: parseInt($("ha-day").value, 10),
            hijriMonth: parseInt($("ha-month").value, 10),
            hijriYear: parseInt($("ha-year").value, 10),
            applyForward: $("ha-fwd").checked
          });
          addAudit("hijri.anchor", $("ha-iso").value, "Added manual Hijri anchor correction");
          showToast(ar ? "تم حفظ نقطة التصحيح" : "Anchor saved", "success");
          applyThemeAndLang();
        });
        area.querySelectorAll("[data-del-anc]").forEach(btn => {
          btn.addEventListener("click", () => {
            state.hijriAnchors.splice(parseInt(btn.getAttribute("data-del-anc"), 10), 1);
            addAudit("hijri.anchor.removed", "anchor", "Removed manual Hijri anchor");
            applyThemeAndLang();
          });
        });
      }

      if (tab === "admins") {
        const ar = state.lang === "ar";
        area.innerHTML = `
          <h1 style="margin:0 0 1rem;font-size:1.55rem">${t("admAdmins")}</h1>
          <div class="panel">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap">
              <div>
                <h3 style="margin:0 0 .4rem">${ar ? "حسابات البيئة الآمنة" : "Secure environment accounts"}</h3>
                <p style="margin:0;font-size:.82rem;color:var(--ink-muted)">
                  ${ar ? "تُحفظ كلمات المرور مشفرة فقط في ملف .env على الخادم ولا تظهر أبداً في المتصفح." : "Passwords are stored only as scrypt hashes in the server .env file and are never exposed in the browser."}
                </p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="btn-tab-change-pass">🔑 ${t("admChangePassword")}</button>
            </div>
          </div>
          <div class="table-wrap">
            <div class="table-toolbar"><span>${t("admAdmins")}</span><span class="tag cyan">${state.adminAccounts.length}</span></div>
            <div class="table-scroll">
              <table>
                <thead><tr><th>${t("username")}</th><th>${ar ? "الدور" : "Role"}</th><th>${ar ? "الحالة" : "Status"}</th></tr></thead>
                <tbody>
                  ${state.adminAccounts.map(u => `
                    <tr>
                      <td class="ltr-input"><strong>${u.username}</strong></td>
                      <td>${u.role}</td>
                      <td><span class="status-badge ${u.active?"approved":"cancelled"}">${u.active?(ar?"مفعل":"Active"):(ar?"معطل":"Inactive")}</span></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
        $("btn-tab-change-pass").addEventListener("click", openChangePasswordModal);
      }

      if (tab === "audit") {
        const ar = state.lang === "ar";
        area.innerHTML = `
          <h1 style="margin:0 0 1rem;font-size:1.55rem">${t("admAudit")}</h1>
          <div class="table-wrap">
            <div class="table-toolbar"><span>${t("admAudit")}</span><span class="tag cyan">${state.auditLogs.length}</span></div>
            <div class="table-scroll">
              <table>
                <thead><tr><th>${ar ? "الوقت" : "Timestamp"}</th><th>${ar ? "المشرف" : "Actor"}</th><th>${ar ? "العملية" : "Action"}</th><th>${ar ? "السجل" : "Entity"}</th><th>${ar ? "التفاصيل" : "Details"}</th></tr></thead>
                <tbody>
                  ${state.auditLogs.map(l => `
                    <tr>
                      <td class="ltr-input">${l.ts}</td>
                      <td class="ltr-input"><strong>${l.admin}</strong></td>
                      <td><code>${l.action}</code></td>
                      <td class="ltr-input">${l.entity}</td>
                      <td>${l.details}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
      }

      if (tab === "settings") {
        const ar = state.lang === "ar";
        area.innerHTML = `
          <h1 style="margin:0 0 1rem;font-size:1.55rem">${t("admSettings")}</h1>
          <div class="panel" style="max-width:36rem;margin-bottom:1rem">
            <h3 style="margin:0 0 .4rem">${ar ? "حد الحجز المسبق (Booking Horizon)" : "Advance Booking Limit (Horizon)"}</h3>
            <p style="margin:0 0 1rem;font-size:.82rem;color:var(--ink-muted)">${ar ? "عدد الأشهر التي يمكن للزوار الحجز مسبقاً خلالها عبر التقويم العام." : "Maximum number of months ahead visitors can select on the public calendar."}</p>
            <form id="form-horizon" style="display:flex;gap:.75rem;align-items:end">
              <div class="form-field" style="margin:0;flex:1">
                <label>${ar ? "عدد الأشهر (1 – 18)" : "Months (1 – 18)"}</label>
                <input id="inp-horizon" type="number" min="1" max="18" value="${state.bookingHorizonMonths}" required />
              </div>
              <button type="submit" class="btn btn-primary" style="min-height:2.75rem">${ar ? "حفظ الإعداد" : "Save"}</button>
            </form>
          </div>
          <div class="panel" style="max-width:44rem;margin-bottom:1rem">
            <h3 style="margin:0 0 .4rem">${ar ? "البرنامج القادم" : "Next program"}</h3>
            <p style="margin:0 0 1rem;font-size:.82rem;color:var(--ink-muted)">${ar ? "يظهر هذا البرنامج في بطاقة الفعاليات في الصفحة الرئيسية." : "This program appears in the home-page event card."}</p>
            <form id="form-next-program">
              <div class="form-field"><label>${ar ? "عنوان البرنامج بالعربية" : "Arabic program title"}</label><input id="next-title-ar" type="text" value="${state.publicSettings.nextProgram.titleAr}" required /></div>
              <div class="form-field"><label>${ar ? "عنوان البرنامج بالإنجليزية" : "English program title"}</label><input id="next-title-en" type="text" value="${state.publicSettings.nextProgram.titleEn}" required /></div>
              <div class="form-field"><label>${ar ? "تفاصيل البرنامج بالعربية" : "Arabic program details"}</label><textarea id="next-details-ar" rows="2" required>${state.publicSettings.nextProgram.detailsAr}</textarea></div>
              <div class="form-field"><label>${ar ? "تفاصيل البرنامج بالإنجليزية" : "English program details"}</label><textarea id="next-details-en" rows="2" required>${state.publicSettings.nextProgram.detailsEn}</textarea></div>
              <button type="submit" class="btn btn-primary">${ar ? "حفظ البرنامج" : "Save program"}</button>
            </form>
          </div>
          <div class="panel" style="max-width:44rem">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap;margin-bottom:.4rem">
              <h3 style="margin:0">${ar ? "مواقيت الصلاة (تحديث تلقائي)" : "Prayer times (Auto-synced)"}</h3>
              <span class="tag cyan">${isLivePrayerCalc() ? (ar ? "متصل بالمصدر المباشر ✓" : "Synced with live source ✓") : (ar ? "وضع الحساب المحلي" : "Offline calculation")}</span>
            </div>
            <p style="margin:0 0 1rem;font-size:.82rem;color:var(--ink-muted)">
              ${ar
                ? "يتم جلب وحساب مواقيت الصلاة تلقائياً يومياً للمنامة — البحرين (المذهب الجعفري: الفجر 16°، المغرب 4°، العشاء 14°) من تطبيق مواقيت الصلاة."
                : "Prayer times are automatically synced and recalculated daily for Manama, Bahrain (Ja'fari method: Fajr 16°, Maghrib 4°, Isha 14°) from the Salah PWA."}
            </p>
            <div class="prayer-grid" style="margin-bottom:1rem">
              ${state.publicSettings.prayerTimes.map(p => `
                <div class="prayer-box ${p.isPrayer ? "" : "minor"}">
                  <span>${ar ? p.ar : p.en}</span>
                  <strong dir="${ar ? "rtl" : "ltr"}">${formatPrayerMinutes12(p.minutes, state.lang)}</strong>
                </div>
              `).join("")}
            </div>
            <div style="display:flex;gap:.6rem;flex-wrap:wrap">
              <a href="${SALAH_PWA_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">${ar ? "فتح مصدر مواقيت الصلاة ↗" : "Open Prayer Times Source ↗"}</a>
              <button type="button" id="btn-refresh-prayers" class="btn btn-primary btn-sm">${ar ? "تحديث الأوقات الآن" : "Recalculate now"}</button>
            </div>
          </div>
        `;
        $("form-horizon").addEventListener("submit", (e) => {
          e.preventDefault();
          const val = Math.max(1, Math.min(18, parseInt($("inp-horizon").value, 10) || 6));
          state.bookingHorizonMonths = val;
          addAudit("settings.horizon", "bookingHorizonMonths", `Updated advance limit to ${val} months`);
          showToast(ar ? `تم تحديث حد الحجز إلى ${val} أشهر` : `Booking horizon set to ${val} months`, "success");
          renderBookingCalendar();
        });
        $("form-next-program").addEventListener("submit", (e) => {
          e.preventDefault();
          state.publicSettings.nextProgram = {
            titleAr: $("next-title-ar").value.trim(),
            titleEn: $("next-title-en").value.trim(),
            detailsAr: $("next-details-ar").value.trim(),
            detailsEn: $("next-details-en").value.trim()
          };
          savePublicSettings();
          addAudit("settings.nextProgram", "public", "Updated next program");
          showToast(ar ? "تم تحديث البرنامج القادم" : "Next program updated", "success");
          applyThemeAndLang();
        });
        $("btn-refresh-prayers").addEventListener("click", () => {
          lastPrayerDateKey = "";
          updatePrayerCountdown(true);
          renderAdminTab();
          showToast(ar ? "تم تحديث مواقيت الصلاة تلقائياً" : "Prayer times refreshed automatically", "success");
        });
      }
    }

    function openBookingModal(id) {
      const b = state.bookings.find(x => x.id === id);
      if (!b) return;
      const ar = state.lang === "ar";
      $("modal-title").textContent = `${ar ? "مراجعة الطلب" : "Review Booking"} — ${b.ref}`;
      $("modal-body").innerHTML = `
        <div class="summary-list" style="margin-top:0">
          <div class="summary-row"><span>${ar ? "الحالة" : "Status"}</span><strong><span class="status-badge ${b.status}">${t(b.status)}</span></strong></div>
          <div class="summary-row"><span>${ar ? "مقدم الطلب" : "Requester"}</span><strong>${b.name} (<span class="ltr-input">${b.phone}</span>)</strong></div>
          <div class="summary-row"><span>${ar ? "التاريخ" : "Date"}</span><strong>${formatHijri(b.date)} / ${b.date}</strong></div>
          <div class="summary-row"><span>${t("place")}</span><strong>${b.allMaleHalls ? (ar ? "جميع صالات الرجال" : "All men's halls") : t(b.place)}${b.plusFemale ? " + " + t("female_hall") : ""}</strong></div>
          <div class="summary-row"><span>${t("period")}</span><strong>${b.periods.length===3 ? t("all") : b.periods.map(p=>t(p)).join("، ")}</strong></div>
          <div class="summary-row"><span>${t("purpose")}</span><strong>${t(b.purpose)}${b.purposeOther ? ` (${b.purposeOther})` : ""}</strong></div>
          ${b.notes ? `<div class="summary-row"><span>${t("customerNotes")}</span><strong>${b.notes}</strong></div>` : ""}
        </div>
        <div class="form-field">
          <label>${ar ? "ملاحظة إدارية داخلية" : "Internal admin note"}</label>
          <textarea id="m-adm-note" rows="2">${b.adminNote || ""}</textarea>
        </div>
        <div class="form-field">
          <label>${ar ? "سبب الرفض (عند الرفض)" : "Rejection reason (if rejecting)"}</label>
          <input id="m-rej-reason" type="text" value="${b.rejectionReason || ""}" placeholder="${ar ? "مثال: تعارض مع فعالية داخلية" : "e.g. Conflict with internal event"}" />
        </div>
        <div style="display:flex;gap:.55rem;flex-wrap:wrap;justify-content:space-between">
          <div style="display:flex;gap:.5rem;flex-wrap:wrap">
            <button type="button" class="btn btn-success btn-sm" id="m-approve">✓ ${ar ? "تأكيد الحجز" : "Approve"}</button>
            <button type="button" class="btn btn-danger btn-sm" id="m-reject">✕ ${ar ? "رفض الطلب" : "Reject"}</button>
            <button type="button" class="btn btn-outline btn-sm" id="m-save-note">${ar ? "حفظ الملاحظة" : "Save note"}</button>
          </div>
          <button type="button" class="btn btn-dark btn-sm" id="m-delete">${ar ? "حذف" : "Delete"}</button>
        </div>
      `;
      $("modal-backdrop").classList.add("open");

      $("m-approve").addEventListener("click", () => {
        b.status = "approved";
        b.adminNote = $("m-adm-note").value;
        addAudit("booking.approved", b.ref, "Approved request");
        showToast(ar ? "تم تأكيد الحجز" : "Booking approved", "success");
        closeModal(); renderAdminTab(); renderBookingCalendar();
      });
      $("m-reject").addEventListener("click", () => {
        b.status = "rejected";
        b.adminNote = $("m-adm-note").value;
        b.rejectionReason = $("m-rej-reason").value;
        addAudit("booking.rejected", b.ref, b.rejectionReason || "Rejected request");
        showToast(ar ? "تم رفض الطلب" : "Booking rejected", "info");
        closeModal(); renderAdminTab(); renderBookingCalendar();
      });
      $("m-save-note").addEventListener("click", () => {
        b.adminNote = $("m-adm-note").value;
        addAudit("booking.note", b.ref, "Updated internal note");
        showToast(ar ? "تم حفظ الملاحظة" : "Note saved", "success");
      });
      $("m-delete").addEventListener("click", () => {
        state.bookings = state.bookings.filter(x => x.id !== b.id);
        addAudit("booking.deleted", b.ref, "Deleted booking record");
        showToast(ar ? "تم حذف السجل" : "Record deleted", "info");
        closeModal(); renderAdminTab(); renderBookingCalendar();
      });
    }
    function closeModal() { $("modal-backdrop").classList.remove("open"); }

    // ==================== 9. EVENT BINDINGS ====================
    document.querySelectorAll("[data-nav]").forEach(el => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigate(el.getAttribute("data-nav"));
      });
    });
    $("btn-util-admin").addEventListener("click", () => navigate("admin"));
    $("mobile-menu-btn").addEventListener("click", () => $("main-nav").classList.toggle("open"));

    $("btn-theme").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("matam_theme", state.theme); } catch {}
      applyThemeAndLang();
    });
    $("btn-lang").addEventListener("click", () => {
      state.lang = state.lang === "ar" ? "en" : "ar";
      try { localStorage.setItem("matam_lang", state.lang); } catch {}
      applyThemeAndLang();
    });

    $("cal-prev").addEventListener("click", () => {
      if (state.calMonth === 0) { state.calMonth = 11; state.calYear--; } else state.calMonth--;
      renderBookingCalendar();
    });
    $("cal-next").addEventListener("click", () => {
      if (state.calMonth === 11) { state.calMonth = 0; state.calYear++; } else state.calMonth++;
      renderBookingCalendar();
    });
    $("mode-hijri").addEventListener("click", () => { state.calMode = "hijri"; renderBookingCalendar(); });
    $("mode-greg").addEventListener("click", () => { state.calMode = "greg"; renderBookingCalendar(); });

    $("btn-back-1").addEventListener("click", () => setBookingStep(1));
    $("btn-back-2").addEventListener("click", () => setBookingStep(2));
    $("btn-to-3").addEventListener("click", () => {
      const name = $("inp-name").value.trim();
      const norm = normalizePhone($("inp-phone").value);
      $("err-name").textContent = name.length < 2 ? (state.lang === "ar" ? "أدخل حرفين على الأقل" : "Enter at least 2 characters") : "";
      $("err-phone").textContent = !norm ? (state.lang === "ar" ? "أدخل رقم تواصل مكوّناً من ٨ أرقام" : "Enter an 8-digit phone number") : "";
      if (name.length < 2 || !norm) return;
      state.draft.name = name;
      state.draft.phone = norm;
      state.draft.notes = $("inp-notes").value.trim();
      setBookingStep(3);
    });

    $("btn-submit-booking").addEventListener("click", () => {
      const d = state.draft;
      const ref = `MS-2026-${Math.floor(1100 + Math.random() * 8800)}`;
      const periods = d.period === "all" ? ["morning","afternoon","evening"] : [d.period];
      const isFatihaMale = d.purpose === "fatiha" && d.gender === "male";
      state.bookings.unshift({
        id: "b" + Date.now(), ref, date: state.selectedDate, periods,
        gender: d.gender, place: isFatihaMale ? "male_hall" : d.place,
        allMaleHalls: isFatihaMale, plusFemale: isFatihaMale && d.includeFemaleHall,
        purpose: d.purpose, purposeOther: d.purposeOther,
        name: d.name, phone: d.phone, notes: d.notes, adminNote: "", rejectionReason: "",
        status: "pending", createdAt: new Date().toISOString()
      });
      addAudit("booking.created", ref, `Guest submitted request for ${state.selectedDate} (${d.period})`);
      state.lastRefCode = ref;
      $("conf-ref-code").textContent = ref;
      setBookingStep(4);
      renderBookingCalendar();
      showToast(state.lang === "ar" ? "تم إرسال طلب الحجز بنجاح" : "Booking request submitted", "success");
    });

    $("btn-copy-ref").addEventListener("click", () => {
      const code = $("conf-ref-code").textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
      else { const ta = document.createElement("textarea"); ta.value = code; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
      showToast(state.lang === "ar" ? "تم نسخ رقم الحجز" : "Reference copied", "success");
    });
    $("btn-new-booking").addEventListener("click", () => {
      state.selectedDate = null;
      state.draft = { gender: null, purpose: "", purposeOther: "", place: null, includeFemaleHall: false, period: null, name: "", phone: "", notes: "" };
      $("inp-name").value = ""; $("inp-phone").value = ""; $("inp-notes").value = "";
      setBookingStep(1);
      renderBookingCalendar();
      renderSelectionPanel();
    });
    $("btn-track-this").addEventListener("click", () => {
      $("lk-ref").value = state.lastRefCode || "";
      $("lk-phone").value = state.draft.phone || "";
      navigate("lookup");
      if (state.lastRefCode) $("lookup-form").dispatchEvent(new Event("submit"));
    });

    // Lookup form
    $("btn-fill-demo-lookup").addEventListener("click", () => {
      $("lk-ref").value = "MS-2026-1001";
      $("lk-phone").value = "39112233";
    });
    $("lookup-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const ref = $("lk-ref").value.trim().toUpperCase();
      const phone = normalizePhone($("lk-phone").value);
      const found = state.bookings.find(b => b.ref.toUpperCase() === ref && b.phone === phone);
      const res = $("lookup-result");
      if (!found) {
        res.innerHTML = `<div class="notice-box" style="border-inline-start-color:#a84444;color:#a84444">${state.lang === "ar" ? "لم نعثر على حجز بهذه البيانات" : "No booking matched these details"}</div>`;
        return;
      }
      res.innerHTML = `
        <div class="summary-list">
          <div class="summary-row"><span>${t("reference")}</span><strong class="ltr-input">${found.ref}</strong></div>
          <div class="summary-row"><span>${state.lang === "ar" ? "الحالة" : "Status"}</span><strong><span class="status-badge ${found.status}">${t(found.status)}</span></strong></div>
          <div class="summary-row"><span>${t("showHijri")}</span><strong>${formatHijri(found.date)}</strong></div>
          <div class="summary-row"><span>${t("showGregorian")}</span><strong>${found.date}</strong></div>
          <div class="summary-row"><span>${t("place")}</span><strong>${found.allMaleHalls ? (state.lang==="ar"?"جميع صالات الرجال":"All men's halls") : t(found.place)}</strong></div>
          <div class="summary-row"><span>${t("period")}</span><strong>${found.periods.length===3?t("all"):found.periods.map(p=>t(p)).join("، ")}</strong></div>
          ${found.rejectionReason ? `<div class="summary-row"><span>${state.lang==="ar"?"سبب الرفض":"Rejection reason"}</span><strong style="color:#a84444">${found.rejectionReason}</strong></div>` : ""}
        </div>
      `;
    });

    // Admin login / logout / tabs
    $("admin-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = $("adm-user").value.trim(), password = $("adm-pass").value;
      try {
        const response = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ username, password })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Invalid credentials");
        state.adminLoggedIn = true;
        state.adminUser = result.username;
        state.adminRole = result.role;
        $("adm-login-err").textContent = "";
        addAudit("admin.login", username, "Signed into admin portal");
        renderAdminView();
        loadAdminAccounts();
      } catch (error) {
        $("adm-login-err").textContent = state.lang === "ar" ? "اسم المستخدم أو كلمة المرور غير صحيحة" : "Invalid username or password";
      }
    });
    function openChangePasswordModal() {
      const ar = state.lang === "ar";
      $("modal-title").textContent = ar ? "تغيير كلمة المرور" : "Change Password";
      $("modal-body").innerHTML = `
        <p style="margin:0 0 1rem;font-size:.82rem;color:var(--ink-muted)">
          ${ar
            ? "سيتم تشفير كلمة المرور الجديدة وحفظها مباشرة في ملف .env على الخادم."
            : "Your new password will be hashed and saved securely to the server .env file."}
        </p>
        <form id="form-change-password" autocomplete="off">
          <div class="form-field">
            <label for="cp-current">${ar ? "كلمة المرور الحالية" : "Current password"}</label>
            <input id="cp-current" type="password" class="ltr-input" autocomplete="current-password" required />
          </div>
          <div class="form-field">
            <label for="cp-new">${ar ? "كلمة المرور الجديدة (8 أحرف على الأقل)" : "New password (at least 8 characters)"}</label>
            <input id="cp-new" type="password" class="ltr-input" minlength="8" autocomplete="new-password" required />
          </div>
          <div class="form-field">
            <label for="cp-confirm">${ar ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}</label>
            <input id="cp-confirm" type="password" class="ltr-input" minlength="8" autocomplete="new-password" required />
          </div>
          <div class="form-error" id="cp-error" style="margin-bottom:.6rem"></div>
          <div style="display:flex;gap:.5rem;justify-content:flex-end">
            <button type="button" class="btn btn-outline btn-sm" id="cp-cancel">${ar ? "إلغاء" : "Cancel"}</button>
            <button type="submit" class="btn btn-primary btn-sm" id="cp-submit">${ar ? "حفظ كلمة المرور الجديدة" : "Save new password"}</button>
          </div>
        </form>
      `;
      $("modal-backdrop").classList.add("open");
      setTimeout(() => $("cp-current").focus(), 50);
      $("cp-cancel").addEventListener("click", closeModal);
      $("form-change-password").addEventListener("submit", async (e) => {
        e.preventDefault();
        const errEl = $("cp-error");
        const submitBtn = $("cp-submit");
        const currentPassword = $("cp-current").value;
        const newPassword = $("cp-new").value;
        const confirmPassword = $("cp-confirm").value;
        errEl.textContent = "";

        if (newPassword.length < 8) {
          errEl.textContent = ar ? "يجب أن تكون كلمة المرور الجديدة 8 أحرف على الأقل" : "New password must be at least 8 characters";
          return;
        }
        if (newPassword !== confirmPassword) {
          errEl.textContent = ar ? "كلمتا المرور الجديدتان غير متطابقتين" : "New passwords do not match";
          return;
        }
        if (newPassword === currentPassword) {
          errEl.textContent = ar ? "يجب أن تختلف كلمة المرور الجديدة عن الحالية" : "New password must be different from current password";
          return;
        }

        submitBtn.disabled = true;
        try {
          const response = await fetch("/api/admin/change-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) {
            const msgMap = {
              "Current password is incorrect": ar ? "كلمة المرور الحالية غير صحيحة" : "Current password is incorrect",
              "Too many password change attempts": ar ? "محاولات كثيرة جداً، يرجى المحاولة لاحقاً" : "Too many attempts. Please try again later.",
              "New password must be at least 8 characters": ar ? "يجب أن تكون كلمة المرور الجديدة 8 أحرف على الأقل" : "New password must be at least 8 characters",
              "New passwords do not match": ar ? "كلمتا المرور الجديدتان غير متطابقتين" : "New passwords do not match",
              "New password must be different from current password": ar ? "يجب أن تختلف كلمة المرور الجديدة عن الحالية" : "New password must be different from current password",
              "Unauthorized": ar ? "انتهت الجلسة، يرجى تسجيل الدخول مجدداً" : "Session expired. Please sign in again."
            };
            errEl.textContent = msgMap[result.error] || (ar ? "تعذر تغيير كلمة المرور" : "Could not change password");
            submitBtn.disabled = false;
            return;
          }
          addAudit("admin.password_changed", state.adminUser || "admin", "Password updated in .env");
          closeModal();
          showToast(ar ? "تم تغيير كلمة المرور بنجاح وحفظها في .env" : "Password changed and saved securely to .env", "success");
        } catch {
          errEl.textContent = ar ? "تعذر الاتصال بالخادم" : "Could not connect to server";
          submitBtn.disabled = false;
        }
      });
    }

    $("btn-adm-change-pass").addEventListener("click", openChangePasswordModal);
    $("btn-adm-logout").addEventListener("click", async () => {
      try {
        await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
      } catch {
        showToast(state.lang === "ar" ? "تعذر إنهاء الجلسة" : "Could not end session", "info");
      }
      state.adminLoggedIn = false;
      renderAdminView();
    });
    document.querySelectorAll("#admin-nav-btns button").forEach(btn => {
      btn.addEventListener("click", () => {
        state.adminTab = btn.getAttribute("data-adm-tab");
        renderAdminTab();
      });
    });

    // Modal & audio bar close
    $("modal-close").addEventListener("click", closeModal);
    $("modal-backdrop").addEventListener("click", (e) => { if (e.target === $("modal-backdrop")) closeModal(); });
    
    
    

    
    // ==================== 10. REFERENCE PORTAL FEATURES ====================
    const PROJECTS = [
      { titleAr: "تطوير النظام الصوتي والمرئي", titleEn: "Audio & Broadcast Upgrade", descAr: "تركيب أنظمة صوت رقمية وبث مباشر عالي الدقة في صالة الرجال.", descEn: "Installing digital audio and HD streaming gear in Men's Hall.", pct: 85 },
      { titleAr: "أرشفة المكتبة الصوتية الرقمية", titleEn: "Digital Audio Archive", descAr: "فهرسة وتسجيل مجالس المحرم وشهر رمضان والمناسبات السابقة.", descEn: "Indexing past Muharram and Ramadan majalis recordings.", pct: 65 },
      { titleAr: "تأهيل مرافق الضيافة وخيمة الرجال", titleEn: "Hospitality & Tent Upgrade", descAr: "تحديث التكييف والإنارة وتجهيزات الضيافة للمواسم الكبرى.", descEn: "Upgrading AC, lighting, and hospitality setup for major seasons.", pct: 90 }
    ];

    function renderRefFeatures() {
      const ar = state.lang === "ar";
      if ($("home-projects-grid")) {
        $("home-projects-grid").innerHTML = PROJECTS.map(p => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h3 style="margin:0">${ar ? p.titleAr : p.titleEn}</h3>
              <span class="tag cyan ltr-input">${p.pct}%</span>
            </div>
            <p>${ar ? p.descAr : p.descEn}</p>
            <div class="progress-track"><div class="progress-fill" style="width:${p.pct}%"></div></div>
          </div>
        `).join("");
      }
      if ($("home-wisdom-text")) {
        $("home-wisdom-text").textContent = ar
          ? "«إِذَا قَدَرْتَ عَلَى عَدُوِّكَ فَاجْعَلِ الْعَفْوَ عَنْهُ شُكْراً لِلْقُدْرَةِ عَلَيْهِ»"
          : "“When you gain power over your adversary, make forgiveness your gratitude for that power.”";
        $("home-wisdom-src").textContent = ar ? "الإمام علي (ع) — نهج البلاغة" : "Imam Ali (AS) — Nahj al-Balagha";
        $("dua-title").textContent = ar ? "📿 دعاء يوم السبت" : "📿 Saturday Supplication";
        $("btn-copy-dua").textContent = ar ? "نسخ الدعاء" : "Copy Dua";
        $("dua-body").textContent = ar
          ? "بِسْمِ اللهِ كَلِمَةُ الْمُعْتَصِمينَ وَمَقالَةُ الْمُتَحَرِّزينَ، وَاَعُوذُ بِاللهِ تَعالى مِنْ جَوْرِ الْجائِرينَ، وَكَيْدِ الْحاسِدينَ وَبَغْيِ الظّالِمينَ، وَاَحْمَدُهُ فَوْقَ حَمْدِ الْحامِدينَ."
          : "In the name of Allah, the word of those who hold fast and the statement of those who seek protection. I seek refuge in Allah the Most High from the tyranny of the oppressive and the envy of the envious.";
        $("live-badge-text").textContent = ar ? "البث المباشر والمجالس" : "Live Broadcast & Majalis";
        $("live-platform-text").textContent = ar ? "يوتيوب • إنستغرام" : "YouTube • Instagram";
        $("live-card-title").textContent = ar ? "متابعة البث المباشر لمجالس المأتم" : "Watch Matam Majalis Live";
        $("live-card-desc").textContent = ar
          ? "تابع البث المباشر للمناسبات الدينية ومجالس الخطابة عبر القناة الرسمية لمأتم الشويخ."
          : "Follow live religious gatherings and lectures via the official Matam Al-Showaikh channel.";
        $("live-yt-btn").textContent = ar ? "▶ قناة اليوتيوب" : "▶ YouTube Channel";
        if ($("live-archive-btn")) $("live-archive-btn").textContent = ar ? "🎧 أرشيف الصوتيات" : "🎧 Audio Archive";
        $("proj-title").textContent = ar ? "مشاريع ومبادرات المأتم" : "Matam Projects & Initiatives";
        $("proj-sub").textContent = ar ? "متابعة نسب الإنجاز في تطوير المرافق والخدمات الرقمية" : "Progress across facility upgrades and digital archiving";
        $("svc-title").textContent = ar ? "الخدمات المجتمعية والتواصل" : "Community Services & Contact";
        $("svc-sub").textContent = ar ? "أرسل طلب تطوع أو استفسار أو مقترح مباشرة لإدارة المأتم" : "Send a volunteer request, question, or suggestion directly to management";
        $("svctab-vol").textContent = ar ? "طلب تشرف بالخدمة" : "Volunteer Request";
        $("svctab-q").textContent = ar ? "استفسار عام" : "General Inquiry";
        $("svctab-sug").textContent = ar ? "صندوق الاقتراحات" : "Suggestions";
        $("svc-lbl-name").textContent = ar ? "الاسم" : "Name";
        $("svc-lbl-phone").textContent = ar ? "رقم التواصل" : "Phone";
        $("svc-lbl-msg").textContent = ar ? "التفاصيل" : "Details";
        $("svc-submit-btn").textContent = ar ? "إرسال الطلب" : "Submit Request";
        $("ticker-label").textContent = ar ? "📢 آخر الإعلانات" : "📢 Announcements";
        $("ticker-text").textContent = ar
          ? "التسجيل الإلكتروني متاح حالياً لحجوزات شهر رجب وشعبان 1448 هـ دون الحاجة لتسجيل دخول • للاستفسار عبر واتساب: 39727111"
          : "Online booking is open for Rajab & Sha'ban 1448 AH with no login required • WhatsApp inquiries: +973 39727111";
        $("search-modal-title").textContent = ar ? "بحث سريع في البوابة" : "Quick Portal Search";
        $("quick-search-input").placeholder = ar ? "ابحث عن قاعة أو رقم حجز..." : "Search halls or booking refs...";
      }
    }

    // Dua Copy
    if ($("btn-copy-dua")) {
      $("btn-copy-dua").addEventListener("click", () => {
        const txt = $("dua-body").textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
        else { const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
        showToast(state.lang === "ar" ? "تم نسخ الدعاء" : "Supplication copied", "success");
      });
    }

    // Service tabs & form
    let currentServiceType = "volunteer";
    document.querySelectorAll("[data-svctab]").forEach(btn => {
      btn.addEventListener("click", () => {
        currentServiceType = btn.getAttribute("data-svctab");
        document.querySelectorAll("[data-svctab]").forEach(b => b.classList.toggle("active", b === btn));
      });
    });
    if ($("service-form")) {
      $("service-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const name = $("svc-name").value.trim();
        const message = $("svc-msg").value.trim();
        state.serviceRequests.unshift({
          id: "sr" + Date.now(),
          type: currentServiceType,
          name,
          phone: $("svc-phone").value.trim(),
          message,
          createdAt: new Date().toISOString().slice(0, 16).replace("T", " "),
          reviewed: false
        });
        saveServiceRequests();
        addAudit("service." + currentServiceType, name, message);
        $("service-form").reset();
        showToast(state.lang === "ar" ? "تم استلام رسالتكم بنجاح — شكراً لتواصلكم" : "Your request was received successfully", "success");
      });
    }

    // Quick Search (⌘K)
    function openSearch() {
      $("search-backdrop").classList.add("open");
      $("quick-search-input").value = "";
      renderQuickSearch("");
      setTimeout(() => $("quick-search-input").focus(), 50);
    }
    function closeSearch() { $("search-backdrop").classList.remove("open"); }
    function renderQuickSearch(q) {
      const term = q.trim().toLowerCase();
      const hits = [];
      HALLS.forEach(h => {
        if (!term || h.ar.includes(term) || h.en.toLowerCase().includes(term)) {
          hits.push({ label: state.lang === "ar" ? `قاعة: ${h.ar}` : `Hall: ${h.en}`, action: () => navigate("halls") });
  
      }
      });
      state.bookings.forEach(b => {
        if (term && (b.ref.toLowerCase().includes(term) || b.name.includes(term))) {
          hits.push({ label: `${state.lang === "ar" ? "حجز" : "Booking"}: ${b.ref} — ${b.name}`, action: () => { $("lk-ref").value = b.ref; $("lk-phone").value = b.phone; navigate("lookup"); $("lookup-form").dispatchEvent(new Event("submit")); } });
        }
      });
      const box = $("quick-search-results");
      if (!hits.length) {
        box.innerHTML = `<p style="text-align:center;color:var(--ink-muted);font-size:.84rem;padding:1rem">${state.lang === "ar" ? "لا توجد نتائج مطابقة" : "No matching results"}</p>`;
        return;
      }
      box.innerHTML = hits.slice(0, 8).map((h, i) => `<div class="search-result-item" data-sidx="${i}"><span>${h.label}</span><span>←</span></div>`).join("");
      box.querySelectorAll("[data-sidx]").forEach(el => {
        el.addEventListener("click", () => {
          closeSearch();
          hits[parseInt(el.getAttribute("data-sidx"), 10)].action();
        });
      });
    }
    $("btn-open-search").addEventListener("click", openSearch);
    $("search-close").addEventListener("click", closeSearch);
    $("search-backdrop").addEventListener("click", (e) => { if (e.target === $("search-backdrop")) closeSearch(); });
    $("quick-search-input").addEventListener("input", (e) => renderQuickSearch(e.target.value));
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
      if (e.key === "Escape") { closeSearch(); closeModal(); }
    });

    // Hook reference features into language switch
    const _origRenderHome = renderHome;
    renderHome = function() { _origRenderHome(); renderRefFeatures(); };

    async function checkAdminSession() {
      if (document.body.dataset.page !== "admin") return;
      try {
        const response = await fetch("/api/admin/session", { credentials: "same-origin" });
        const result = await response.json();
        state.adminLoggedIn = response.ok && result.authenticated;
        state.adminUser = result.username || "admin";
        state.adminRole = result.role || "";
      } catch {
        state.adminLoggedIn = false;
      }
      renderAdminView();
      if (state.adminLoggedIn) loadAdminAccounts();
    }

    async function loadAdminAccounts() {
      try {
        const response = await fetch("/api/admin/accounts", { credentials: "same-origin" });
        if (!response.ok) return;
        const result = await response.json();
        state.adminAccounts = result.accounts || [];
        if (state.adminTab === "admins") renderAdminTab();
      } catch {}
    }

    // Init
    applyThemeAndLang();
    navigate(document.body.dataset.page || "home");
    checkAdminSession();
    updatePrayerCountdown(true);
    setInterval(() => updatePrayerCountdown(), 1000);
  })();