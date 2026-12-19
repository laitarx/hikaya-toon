// Generated from hikaya-cloud (lib/content.js + app/plugins.js). Re-generate when types or plugins change.
window.HK_CATALOG = {
 "types": [
  {
   "id": "hikaya",
   "name": "كرتون التحدي والقصص بقرار المتابعين",
   "en": "Comment-driven cartoon challenge / story",
   "ready": true,
   "images": false,
   "len": [
    45,
    75
   ]
  },
  {
   "id": "pixel-body",
   "name": "علوم البكسل من داخل الجسم",
   "en": "Pixel-art body science: time jumps inside an organ",
   "ready": true,
   "images": false,
   "len": [
    40,
    60
   ]
  },
  {
   "id": "detective",
   "name": "مين الكذاب؟ لغز المحقق",
   "en": "Detective puzzle: who is lying / who did it",
   "ready": true,
   "images": false,
   "len": [
    40,
    60
   ]
  },
  {
   "id": "how-it-works",
   "name": "كيف يشتغل الشي؟",
   "en": "How it works: machine cross-section, slowed steps",
   "ready": true,
   "images": false,
   "len": [
    35,
    55
   ]
  },
  {
   "id": "true-story",
   "name": "قصة حقيقية مرسومة",
   "en": "True story in flat vector with rising tension",
   "ready": true,
   "images": false,
   "len": [
    40,
    65
   ]
  },
  {
   "id": "science",
   "name": "شروحات علمية (حيوانات وأرقام)",
   "en": "Science and animal explainer: depth gauges, counters, facts (Hikaya Animate)",
   "ready": true,
   "images": false,
   "len": [
    30,
    75
   ]
  },
  {
   "id": "weird3d",
   "name": "«في هذا العالم…» قصص ثلاثية الأبعاد",
   "en": "\"In this world…\" blocky 3D story with fly-overs, punch-ins and motion blur (Hikaya 3D)",
   "ready": true,
   "images": false,
   "len": [
    10,
    45
   ]
  },
  {
   "id": "paper",
   "name": "شرح تقني بالورق",
   "en": "Paper-card tech explainer: cards, UI panels, charts and a presenter (Hikaya Reels)",
   "ready": true,
   "images": true,
   "len": [
    15,
    60
   ]
  },
  {
   "id": "brand",
   "name": "إعلان لمشروعك",
   "en": "Brand ad that builds itself: shop, app, cafe, phone notifications (Hikaya Reels)",
   "ready": true,
   "images": false,
   "len": [
    10,
    45
   ]
  },
  {
   "id": "rise-ai",
   "name": "قصة صعود بالذكاء الاصطناعي",
   "en": "Illustrated rise story: one consistent character, AI-drawn frames with camera moves, HUD and captions (Hikaya Reels)",
   "ready": true,
   "images": true,
   "len": [
    15,
    60
   ]
  },
  {
   "id": "challenge",
   "name": "تحدي 30 يوم (الجمهور يقرر)",
   "en": "30-day challenge: the audience decides each day",
   "ready": true,
   "images": false,
   "len": [
    45,
    75
   ]
  },
  {
   "id": "city",
   "name": "مدينة المتابعين (كل متابع بيت)",
   "en": "Follower city: every follower gets a house",
   "ready": true,
   "images": false,
   "len": [
    30,
    60
   ]
  },
  {
   "id": "whatif",
   "name": "«لو كنت هناك» قصص كرتون مرسومة",
   "en": "\"What if / if you were there\" rich 2D cartoon story: painted sets, Iraqi and Arab cast, light that follows the story (Hikaya Panels)",
   "ready": true,
   "images": false,
   "len": [
    15,
    70
   ]
  }
 ],
 "plugins": [
  {
   "id": "claude-code",
   "name": "Claude Code",
   "kind": "mcp",
   "url": "https://docs.anthropic.com/en/docs/claude-code/mcp",
   "use": "وكيل في الترمينال يكتب الحلقة ويرسلها لحكاية تون.",
   "needs": "حساب Claude يشغّل Claude Code.",
   "cost": "حسب اشتراكك في Claude."
  },
  {
   "id": "claude",
   "name": "Claude",
   "kind": "mcp",
   "url": "https://claude.ai",
   "use": "Claude في الموقع أو التطبيق يكتب الحلقة ويرسلها.",
   "needs": "خطة Claude تسمح بإضافة Connector مخصّص.",
   "cost": "حسب خطتك في Claude (الموصلات المخصّصة مو متوفرة بكل الخطط)."
  },
  {
   "id": "chatgpt",
   "name": "ChatGPT",
   "kind": "mcp",
   "url": "https://chatgpt.com",
   "use": "ChatGPT يكتب الحلقة. لو خطتك ما تسمح بالموصلات، استخدم «فيديو جديد ← أنسخ برومبت».",
   "needs": "وضع المطوّر والموصلات (حسب الخطة) أو النسخ واللصق.",
   "cost": "حسب خطتك في ChatGPT."
  },
  {
   "id": "codex",
   "name": "Codex",
   "kind": "mcp",
   "url": "https://developers.openai.com/codex",
   "use": "وكيل برمجة من OpenAI يقدر يستخدم خوادم MCP.",
   "needs": "Codex CLI أو الإضافة.",
   "cost": "حسب حسابك في OpenAI."
  },
  {
   "id": "cursor",
   "name": "Cursor",
   "kind": "mcp",
   "url": "https://cursor.com",
   "use": "محرر فيه وكيل يقدر يتصل بخوادم MCP.",
   "needs": "Cursor.",
   "cost": "حسب خطتك في Cursor."
  },
  {
   "id": "antigravity",
   "name": "Antigravity",
   "kind": "mcp",
   "url": "https://antigravity.google",
   "use": "بيئة وكلاء من Google. يدعم خوادم MCP حسب توثيقه؛ ما جرّبناه مع حكاية تون للحين.",
   "needs": "Antigravity بنسخة تدعم خوادم MCP البعيدة.",
   "cost": "حسب حسابك في Google."
  },
  {
   "id": "gemini",
   "name": "Gemini",
   "kind": "import",
   "url": "https://gemini.google.com",
   "use": "يكتب الحلقة بالبرومبت، أو يسوي صور للأنواع اللي تحتاج صور.",
   "needs": "حساب Google.",
   "cost": "مجاني أو حسب خطتك في Google."
  },
  {
   "id": "ai-studio",
   "name": "Google AI Studio",
   "kind": "import",
   "url": "https://aistudio.google.com",
   "use": "نفس Gemini مع تحكّم أكثر بالنموذج. يكتب الحلقة بالبرومبت.",
   "needs": "حساب Google.",
   "cost": "فيه استخدام مجاني بحدود، والباقي حسب حسابك."
  },
  {
   "id": "flow",
   "name": "Google Flow",
   "kind": "link",
   "url": "https://labs.google/fx/tools/flow",
   "use": "لصنع لقطات وصور سينمائية تزيّن فيها الغلاف أو تكمّل الفيديو في المونتاج.",
   "needs": "حساب Google بخطة تدعم Flow.",
   "cost": "حسب خطتك في Google."
  },
  {
   "id": "elevenlabs",
   "name": "ElevenLabs",
   "kind": "api",
   "url": "https://elevenlabs.io",
   "use": "صوت التعليق مع توقيت كل كلمة، عشان الكابشن يمشي مع الصوت.",
   "needs": "مفتاح API من حسابك. الأفضل مفتاح بصلاحية «تحويل النص لصوت» وقراءة الأصوات بس، وبحد صرف.",
   "cost": "من رصيدك في ElevenLabs (حكاية تون ما تدفع عنك ولا تاخذ منك)."
  },
  {
   "id": "yusef-edit",
   "name": "Yusef Edit",
   "kind": "link",
   "url": "https://yusefai.com",
   "use": "محرر على جهازك تفتح فيه الفيديو بعد ما ينصنع وتعدّل عليه.",
   "needs": "Yusef Edit على جهازك.",
   "cost": "حسب عرض Yusef Edit."
  },
  {
   "id": "yusef-motion",
   "name": "Yusef Motion",
   "kind": "link",
   "url": "https://yusefai.com",
   "use": "موشن قرافيكس عربي فوق الفيديو.",
   "needs": "Yusef Motion.",
   "cost": "حسب عرض Yusef Motion."
  }
 ],
 "kinds": {
  "api": {
   "ar": "ربط مباشر بمفتاحك (API)",
   "tip": "الطلب يطلع من متصفحك للأداة مباشرة، بمفتاحك."
  },
  "mcp": {
   "ar": "عن طريق MCP",
   "tip": "وكيلك يتصل بخادم حكاية تون بمفتاح ربط من لوحتك."
  },
  "oauth": {
   "ar": "تسجيل دخول OAuth",
   "tip": "ما فيه إضافة تستخدمه حالياً."
  },
  "import": {
   "ar": "تستورد النتيجة",
   "tip": "تشتغل في الأداة نفسها، وتجيب نتيجتها لحكاية تون (برومبت ونسخ، أو صور)."
  },
  "link": {
   "ar": "رابط وشرح",
   "tip": "أداة منفصلة تكمّل شغلك. ما فيه ربط آلي."
  }
 }
};
