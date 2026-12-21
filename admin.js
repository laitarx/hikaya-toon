(function () {
  const S = window.SITE || {};
  const API = (S.supabaseUrl || '').replace(/\/$/, '');
  const KEY = S.supabaseKey || '';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  const mins = (s) => { s = Math.round(s || 0); return s < 60 ? s + ' ث' : Math.floor(s / 60) + ' د ' + (s % 60) + ' ث'; };
  const STAGES = ['', 'زار الصفحة', 'تفاعل (30ث أو نص الصفحة)', 'شاف الفيديو', 'ضغط شراء', 'كتب إيميله ورقمه', 'راح لصفحة الدفع', 'اشترى'];

  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(API) || !KEY) { $('setup').hidden = false; return; }

  // ------------------------------------------------------------ auth
  let sess = null;
  try { sess = JSON.parse(sessionStorage.getItem('hk_admin') || 'null'); } catch (_) {}
  const DEV = HKRemember('admin');
  const save = (s) => { sess = s; try { s ? sessionStorage.setItem('hk_admin', JSON.stringify(s)) : sessionStorage.removeItem('hk_admin'); } catch (_) {} if (s) DEV.touch(s); };
  async function auth(path, body) {
    const r = await fetch(API + '/auth/v1/' + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.error_description || j.message || 'خطأ');
    return j;
  }
  async function authU(method, path, body) {
    const r = await fetch(API + '/auth/v1/' + path, { method, headers: { apikey: KEY, Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.error_description || j.message || 'خطأ ' + r.status);
    return j;
  }
  const claims = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (_) { return {}; } };
  // Two-step sign-in (TOTP). Once a factor is verified, is_admin() in the database also refuses an aal1 session.
  function mfaStep(factorId, enroll) {
    return new Promise((resolve, reject) => {
      const f = $('mfaForm'); $('mfaMsg').textContent = ''; f.code.value = '';
      $('mfaQr').hidden = !enroll;
      if (enroll) { $('mfaImg').src = enroll.qr_code; $('mfaSecret').textContent = enroll.secret; }
      $('mfaText').textContent = enroll ? 'صوّر الرمز بتطبيق مصادقة في جوالك (Google Authenticator أو Microsoft Authenticator أو 1Password)، وبعدين اكتب الرمز اللي يطلع لك.' : 'اكتب الرمز اللي من 6 أرقام من تطبيق المصادقة في جوالك.';
      ['login', 'unlock', 'app'].forEach((id) => { $(id).hidden = true; }); $('mfa').hidden = false; f.code.focus();
      f.onsubmit = async (e) => {
        e.preventDefault(); $('mfaMsg').textContent = '';
        try {
          const ch = await authU('POST', 'factors/' + factorId + '/challenge');
          keep(await authU('POST', 'factors/' + factorId + '/verify', { challenge_id: ch.id, code: f.code.value.trim() }));
          $('mfa').hidden = true; resolve();
        } catch (err) { $('mfaMsg').textContent = 'الرمز غلط أو انتهى. جرّب الرمز الجديد.'; }
      };
      $('mfaCancel').onclick = () => { $('mfa').hidden = true; reject(new Error('cancel')); };
    });
  }
  async function mfaGate() {
    const me = await authU('GET', 'user');
    const f = (me.factors || []).find((x) => x.factor_type === 'totp' && x.status === 'verified');
    if (f && claims(await token()).aal !== 'aal2') await mfaStep(f.id);
    return !!f;
  }
  function keep(j) { save({ at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 60000 }); }
  async function token() {
    if (!sess) throw new Error('auth');
    if (Date.now() > sess.exp) keep(await auth('token?grant_type=refresh_token', { refresh_token: sess.rt }));
    return sess.at;
  }
  // CSV cell: quote, and neutralise leading = + - @ tab CR so a spreadsheet never runs it as a formula
  const csvCell = (v) => { let x = String(v ?? ''); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
  const toCsv = (head, rows) => [head.join(',')].concat(rows.map((r) => head.map((h) => csvCell(r[h])).join(','))).join('\n');
  const audit = (action, detail) => api('admin_audit', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ action, detail }) }).catch(() => {});
  async function api(path, opt = {}) {
    const t = await token();
    const r = await fetch(API + '/rest/v1/' + path, { ...opt, headers: { apikey: KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opt.headers || {}) } });
    if (r.status === 401) { save(null); DEV.clear(); location.reload(); }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || 'خطأ ' + r.status);
    return j;
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('loginMsg').textContent = '';
    const f = e.target;
    try { keep(await auth('token?grant_type=password', { email: f.email.value.trim(), password: f.password.value })); await enter(f.password.value); }
    catch (err) { $('loginMsg').textContent = /Email not confirmed/i.test(err.message) ? 'أكّد إيميلك من الرسالة اللي وصلتك أول' : 'الإيميل أو كلمة المرور غلط'; }
  });
  $('firstTime').addEventListener('click', async () => {
    const f = $('loginForm'); $('loginMsg').textContent = '';
    if (!f.email.value || f.password.value.length < 10) { $('loginMsg').textContent = 'اكتب إيميلك وكلمة مرور قوية (10 أحرف أو أكثر) وبعدين اضغط هنا'; return; }
    try {
      const j = await auth('signup', { email: f.email.value.trim(), password: f.password.value });
      if (j.access_token) { keep(j); await enter(f.password.value); }
      else $('loginMsg').textContent = 'وصلك إيميل تأكيد. أكّده وبعدين ارجع وسجّل دخول.';
    } catch (err) { $('loginMsg').textContent = err.message; }
  });
  $('logout').addEventListener('click', async () => { try { await fetch(API + '/auth/v1/logout', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + sess.at } }); } catch (_) {} save(null); DEV.clear(); location.reload(); });

  // ------------------------------------------------------------ encryption keys (private key never leaves this tab)
  let PRIV = null; let UID = null;
  const uidOf = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (_) { return null; } };
  async function keys(pw) {
    const rows = await api('keyring?select=user_id,pub,priv_enc,salt,iv&user_id=eq.' + UID);
    if (rows.length) { if (pw) PRIV = await HKCrypto.unlock(rows[0], pw); return; }
    if (!pw) return;
    const k = await HKCrypto.newKeyring(pw);
    await api('keyring', { method: 'POST', body: JSON.stringify({ user_id: UID, ...k.row }) });
    PRIV = k.priv;
  }
  async function enter(pw) {
    try { $('mfaBtn').textContent = (await mfaGate()) ? '🛡️ التحقق بخطوتين: شغّال' : '🛡️ فعّل التحقق بخطوتين'; }
    catch (err) { save(null); DEV.clear(); $('mfa').hidden = true; $('login').hidden = false; $('app').hidden = true; $('loginMsg').textContent = err.message === 'cancel' ? '' : err.message; return; }

    const ok = await api('rpc/claim_admin', { method: 'POST', body: '{}' });
    if (ok !== true) { save(null); $('login').hidden = false; $('app').hidden = true; $('loginMsg').textContent = 'هذا الحساب ما عنده صلاحية.'; return; }
    UID = uidOf(await token());
    if (pw) { try { await keys(pw); } catch (e) { console.error(e); } }
    $('login').hidden = true;
    if (!PRIV) { $('unlock').hidden = false; $('app').hidden = true; return; }
    $('unlock').hidden = true; $('app').hidden = false; load();
  }
  HKPassword({ panel: $('pwPanel'), API, KEY, token, api, uid: () => UID });
  $('pwBtn').addEventListener('click', () => { $('pwPanel').hidden = !$('pwPanel').hidden; if (!$('pwPanel').hidden) $('pwPanel').scrollIntoView({ behavior: 'smooth' }); });
  $('mfaBtn').addEventListener('click', async () => {
    try {
      const me = await authU('GET', 'user');
      if ((me.factors || []).some((x) => x.factor_type === 'totp' && x.status === 'verified')) { alert('التحقق بخطوتين شغّال على حسابك. لو ضاع جوالك: Supabase ← Authentication ← Users ← حسابك ← احذف عامل MFA.'); return; }
      for (const x of me.factors || []) if (x.status !== 'verified') await authU('DELETE', 'factors/' + x.id).catch(() => {});
      const en = await authU('POST', 'factors', { factor_type: 'totp', friendly_name: 'hikaya-admin-' + Date.now().toString(36) });
      await mfaStep(en.id, en.totp);
      $('mfaBtn').textContent = '🛡️ التحقق بخطوتين: شغّال'; $('app').hidden = false;
      alert('تم ✓ من الحين كل دخول للوحة يطلب الرمز من جوالك.');
    } catch (err) { $('mfa').hidden = true; $('app').hidden = false; if (err.message !== 'cancel') alert(err.message); }
  });
  $('unlockForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('unlockMsg').textContent = '';
    try { await keys(e.target.password.value); if (!PRIV) throw new Error(); e.target.reset(); $('unlock').hidden = true; $('app').hidden = false; load(); }
    catch (_) { $('unlockMsg').textContent = 'كلمة المرور غلط'; }
  });
  $('newKey').addEventListener('click', async () => {
    const pw = $('unlockForm').password.value; $('unlockMsg').textContent = '';
    if (pw.length < 10) { $('unlockMsg').textContent = 'اكتب كلمة مرورك الحالية (اللي دخلت فيها الحين) فوق أول'; return; }
    if (!confirm('ينشئ مفتاح تشفير جديد بكلمة مرورك الحالية.\nبيانات العملاء المشفّرة بالمفتاح القديم ما تنفتح بعد كذا (العملاء الجدد عادي).\nمتأكد؟')) return;
    try { const k = await HKCrypto.newKeyring(pw); await api('keyring?user_id=eq.' + UID, { method: 'PATCH', body: JSON.stringify({ ...k.row, updated_at: new Date().toISOString() }) }); PRIV = k.priv; $('unlockForm').reset(); $('unlock').hidden = true; $('app').hidden = false; load(); }
    catch (err) { $('unlockMsg').textContent = err.message; }
  });

  // readers of a record: every admin + the approved affiliate who owns the code
  function readers(code) {
    const out = DATA.keyring.filter((k) => DATA.adminIds.has(k.user_id)).map((k) => ({ kid: k.user_id, pub: k.pub, ver: k.updated_at }));
    const r = DATA.refRows.find((x) => x.code === code); const a = r && r.affiliate_id && DATA.affs.find((x) => x.user_id === r.affiliate_id && x.status === 'approved');
    const k = a && DATA.keyring.find((x) => x.user_id === a.user_id); if (k) out.push({ kid: k.user_id, pub: k.pub, ver: k.updated_at });
    return out;
  }
  // old plaintext leads -> encrypted; and every record shared with whoever should read it now
  async function secure() {
    if (!PRIV) return 0; let n = 0;
    const plain = await api('leads?select=id,email,phone,ref&email=not.is.null&limit=1000');
    for (const l of plain) {
      const enc = await HKCrypto.seal({ email: l.email, phone: l.phone }, readers(l.ref));
      await api('leads?id=eq.' + l.id, { method: 'PATCH', body: JSON.stringify({ enc, email_hash: await HKCrypto.emailHash(l.email), email: null, phone: null }) }); n++;
    }
    for (const x of await api('sales?select=sale_id,email,ref&email=not.is.null&limit=1000')) {
      const enc = await HKCrypto.seal({ email: x.email }, readers(x.ref));
      await api('sales?sale_id=eq.' + encodeURIComponent(x.sale_id), { method: 'PATCH', body: JSON.stringify({ enc, email_hash: await HKCrypto.emailHash(x.email), email: null }) }); n++;
    }
    const lists = [['leads', 'id', await api('leads?select=id,ref,enc&enc=not.is.null&ref=not.is.null&limit=5000')],
                   ['sales', 'sale_id', await api('sales?select=sale_id,ref,enc&enc=not.is.null&ref=not.is.null&limit=5000')]];
    for (const [table, key, rows] of lists) {
      for (const row of rows) {
        let enc = row.enc; let changed = false;
        for (const r of readers(row.ref)) if (r.kid !== UID && (!enc.k[r.kid] || !enc.kv || enc.kv[r.kid] !== r.ver)) { const e2 = await HKCrypto.share(enc, UID, PRIV, r.kid, r.pub, r.ver); if (e2) { enc = e2; changed = true; } }
        if (changed) { await api(table + '?' + key + '=eq.' + encodeURIComponent(row[key]), { method: 'PATCH', body: JSON.stringify({ enc }) }); n++; }
      }
    }
    return n;
  }
  async function decryptAll() {
    for (const l of DATA.leads) if (l.enc) { const d = PRIV && await HKCrypto.open(l.enc, UID, PRIV); l.email = d ? d.email : '🔒'; l.phone = d ? d.phone : ''; }
    for (const x of DATA.sales) if (x.enc) { const d = PRIV && await HKCrypto.open(x.enc, UID, PRIV); x.email = d ? d.email : '🔒'; }
  }

  // ------------------------------------------------------------ data
  let DATA = {}; let DEALS = {};
  // ---- remember this device (button in the header + the login checkbox)
  function devLabel() { const d = DEV.get(); $('devBtn').textContent = d ? '📌 الجهاز محفوظ · ' + Math.max(1, Math.ceil((d.until - Date.now()) / 864e5)) + ' يوم' : '📌 تذكّر هذا الجهاز'; }
  async function rememberDevice() {
    try { if (!PRIV) throw new Error('nokey'); const ok = await DEV.store(sess, UID, PRIV); if (!ok) throw new Error('extractable'); }
    catch (e) { alert('ما قدرت أحفظ الجهاز في هذا المتصفح (يمكن التصفح الخفي أو المتصفح يمنع التخزين).'); }
    devLabel();
  }
  $('devBtn').addEventListener('click', async () => {
    if (DEV.get()) { if (confirm('تبي تلغي حفظ هذا الجهاز؟ بيطلب كلمة المرور المرة الجاية.')) { DEV.clear(); devLabel(); } return; }
    if (confirm('تحفظ هذا الجهاز 30 يوم؟ تدخل بدون كلمة مرور لين ما تسجّل خروج.\nلا تسويها في جهاز مشترك.')) await rememberDevice();
  });
  async function load() {
    if (!load.rem) { load.rem = true; if (PRIV && ($('loginForm').remember.checked || $('unlockForm').remember.checked) && !DEV.get()) await rememberDevice(); devLabel(); }
    const days = +$('range').value; const since = new Date(Date.now() - days * 864e5).toISOString();
    const q = encodeURIComponent(since);
    const salesCols = 'sale_id,email,enc,price_cents,currency,ref,refunded,is_test,created_at';
    const [sessions, visitors, leads, sales, refs, events, keyring, admins, affs, refRows, subs] = await Promise.all([
      api(`sessions?select=id,visitor_id,ref,started_at,duration_sec,max_scroll,max_stage,video_sec&started_at=gte.${q}&limit=20000`),
      api(`visitors?select=id,referrer,utm,device,first_ref&last_seen=gte.${q}&limit=20000`),
      api(`v_lead_profiles?select=*&created_at=gte.${q}&order=created_at.desc&limit=5000`),
      // product/kind arrive with the subscription migration (003); before it, the old columns still load
      api(`sales?select=${salesCols},product,kind,subscription_id&created_at=gte.${q}&order=created_at.desc&limit=5000`)
        .catch(() => api(`sales?select=${salesCols}&created_at=gte.${q}&order=created_at.desc&limit=5000`)),
      api('v_ref_stats?select=*&order=revenue_cents.desc'),
      api(`events?select=type,data&at=gte.${q}&type=in.(section,faq_open,type_view)&limit=20000`),
      api('keyring?select=user_id,pub,updated_at'), api('admins?select=user_id'), api('affiliates?select=*&order=created_at.desc'), api('ref_links?select=code,affiliate_id'),
      api('v_subscriptions?select=subscription_id,ref,status,is_test,last_price_cents,paid_cents,started_at&limit=20000').catch(() => []),
    ]);
    DEALS = Object.fromEntries((await api('rpc/admin_deals', { method: 'POST', body: '{}' }).catch(() => [])).map((d) => [d.code, d]));
    DATA = { sessions, visitors, leads, sales, refs, events, keyring, adminIds: new Set(admins.map((a) => a.user_id)), affs, refRows, subs: subs.filter((s) => !s.is_test) };
    if (PRIV && !load.secured) { load.secured = true; try { if (await secure()) return load(); } catch (e) { console.error(e); } }
    await decryptAll();
    render();
  }
  $('range').addEventListener('change', load); $('reload').addEventListener('click', load);

  // ---------- pages (sidebar) ----------
  const PAGES = {
    home: ['الرئيسية', 'نظرة سريعة على الموقع والتطبيق'], users: ['المستخدمين', 'كل حسابات التطبيق السحابي'],
    codes: ['المسوّقين والأكواد', 'إنشاء الأكواد وأرقام كل مسوّق'], settings: ['إعدادات الأكواد', 'العمولة والمزايا والحدود لكل كود'], money: ['الأرباح والدفعات', 'الدخل والعمولات وتسجيل الدفعات'],
    sales: ['المبيعات والعملاء', 'آخر المبيعات والعملاء اللي يستاهلون تتواصل معهم'], visits: ['الزوار والصفحة', 'كيف يتصرف الزوار في صفحة التسويق'],
    types: ['أنواع الفيديو', 'كل أنواع الفيديو في التطبيق واستخدامها'], plugins: ['الإضافات والربط', 'كل الإضافات وطريقة ربطها، وحالة MCP'],
    services: ['الخدمات والروابط', 'كل الخدمات اللي يشتغل عليها الموقع'], security: ['الأمان', 'حماية حساب المدير'],
  };
  function go(p) {
    if (!PAGES[p]) p = 'home';
    document.querySelectorAll('.page').forEach((el) => { el.hidden = el.dataset.page !== p; });
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.page === p));
    $('pageTitle').textContent = PAGES[p][0]; $('pageSub').textContent = PAGES[p][1];
    $('app').classList.remove('open');
    if (location.hash.slice(1) !== p) history.replaceState(null, '', '#' + p);
    window.scrollTo(0, 0);
  }
  $('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) go(b.dataset.page); });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-goto]'); if (b) go(b.dataset.goto); });
  $('menuBtn').addEventListener('click', () => $('app').classList.toggle('open'));
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
  $('pwBtn').addEventListener('click', () => go('security'));
  go(location.hash.slice(1));

  // ---------- video types, plugins, services ----------
  const CAT = window.HK_CATALOG || { types: [], plugins: [], kinds: {} };
  const TYPE_IC = { hikaya: '🗳️', 'pixel-body': '🧬', detective: '🕵️', 'how-it-works': '⚙️', 'true-story': '📜', science: '🔬', weird3d: '🧊', paper: '📄', brand: '📣', 'rise-ai': '🚀', challenge: '📅', city: '🏘️', whatif: '🌍' };
  const PLUG_IC = { 'claude-code': '⌨️', claude: '✳️', chatgpt: '💬', codex: '🧑‍💻', cursor: '🖱️', antigravity: '🪐', gemini: '✨', 'ai-studio': '🧪', flow: '🎞️', elevenlabs: '🎙️', 'yusef-edit': '✂️', 'yusef-motion': '🎨' };
  const ago = (t) => { if (!t) return 'ما انستخدم'; const d = Math.floor((Date.now() - new Date(t)) / 864e5); return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : 'قبل ' + d + ' يوم'; };
  let plugKind = 'all';
  function renderCatalog(c) {
    c = c || {}; const T = c.types || {}; const M = c.mcp || {};
    const refsBy = {}; (DATA.refs || []).forEach((r) => { if (r.default_type) refsBy[r.default_type] = (refsBy[r.default_type] || 0) + 1; });
    const sum = (k) => Object.values(T).reduce((a, t) => a + (t[k] || 0), 0);
    const kp = (rows) => rows.map(([l, v]) => `<div class="kpi"><b>${esc(typeof v === 'number' ? fmt(v) : v)}</b><span>${esc(l)}</span></div>`).join('');
    $('typesKpis').innerHTML = kp([['أنواع متاحة', CAT.types.filter((t) => t.ready).length + ' / ' + CAT.types.length], ['فيديوهات انطلبت', sum('jobs')], ['خلصت', sum('done')], ['من وكيل (MCP)', sum('mcp')], ['من الموقع', sum('web')]]);
    if (c.error) $('typesNote').textContent = 'ما قدرنا نحمّل الأرقام: ' + c.error;
    const order = CAT.types.slice().sort((a, b) => ((T[b.id] || {}).jobs || 0) - ((T[a.id] || {}).jobs || 0));
    $('typesGrid').innerHTML = order.map((t) => { const x = T[t.id] || {};
      return `<div class="tile"><div class="tile-h"><div class="tile-ic">${TYPE_IC[t.id] || '🎬'}</div><div><b>${esc(t.name)}</b><span class="small" dir="ltr">${esc(t.id)}</span></div></div>
        <div class="chips"><span class="chip ${t.ready ? 'ok' : 'no'}">${t.ready ? 'شغّال في التطبيق' : 'مو جاهز'}</span>${t.images ? '<span class="chip import">يحتاج صور</span>' : ''}${t.len ? `<span class="chip">${esc([].concat(t.len).join('–'))} ث</span>` : ''}${refsBy[t.id] ? `<span class="chip mcp">${refsBy[t.id]} رابط مسوّق</span>` : ''}</div>
        <p class="small">${esc(t.en)}</p>
        <div class="stats"><div><b>${fmt(x.jobs)}</b><span>انطلب</span></div><div><b>${fmt(x.done)}</b><span>خلص</span></div><div><b>${fmt(x.people)}</b><span>شخص</span></div></div>
        <div class="tile-f"><span>MCP ${fmt(x.mcp)} · الموقع ${fmt(x.web)}</span><span>آخر مرة: ${ago(x.last)}</span></div></div>`; }).join('');

    $('mcpKpis').innerHTML = kp([['مفاتيح ربط فعّالة', M.tokens || 0], ['أشخاص ربطوا وكيل', M.people || 0], ['انستخدمت آخر 7 أيام', M.used_7d || 0], ['فيديوهات من وكيل', M.jobs || 0], ['فيديوهات من الموقع', c.web_jobs || 0], ['آخر استخدام', ago(M.last_used)]]);
    const kinds = ['all'].concat(Object.keys(CAT.kinds).filter((k) => CAT.plugins.some((p) => p.kind === k)));
    $('plugFilter').innerHTML = kinds.map((k) => `<button type="button" data-k="${k}" class="${k === plugKind ? 'on' : ''}">${k === 'all' ? 'الكل (' + CAT.plugins.length + ')' : esc(CAT.kinds[k].ar) + ' (' + CAT.plugins.filter((p) => p.kind === k).length + ')'}</button>`).join('');
    $('pluginsGrid').innerHTML = CAT.plugins.filter((p) => plugKind === 'all' || p.kind === plugKind).map((p) => `<div class="tile"><div class="tile-h"><div class="tile-ic">${PLUG_IC[p.id] || '🧩'}</div><div><b>${esc(p.name)}</b><span class="chip ${esc(p.kind)}">${esc((CAT.kinds[p.kind] || {}).ar || p.kind)}</span></div></div>
        <p>${esc(p.use)}</p><p class="small"><b>يحتاج:</b> ${esc(p.needs)}</p><p class="small"><b>التكلفة على العميل:</b> ${esc(p.cost)}</p>
        <div class="tile-f"><span>${esc((CAT.kinds[p.kind] || {}).tip || '')}</span><a href="${esc(p.url)}" target="_blank" rel="noopener">الموقع ↗</a></div></div>`).join('');
  }
  $('plugFilter').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; plugKind = b.dataset.k; renderCatalog(renderCatalog.last); });
  const _rc = renderCatalog; renderCatalog = (c) => { renderCatalog.last = c; _rc(c); };
  renderCatalog({});

  const SERVICES = [
    ['☁️', 'Cloudflare Pages', 'استضافة التطبيق hikaya.yusefai.com وخادم MCP', 'https://dash.cloudflare.com/?to=/:account/pages/view/hikaya-toon'],
    ['🗄️', 'Supabase: قاعدة البيانات', 'الحسابات والأكواد والمبيعات والفيديوهات', 'https://supabase.com/dashboard/project/xdermizqdbgxogbcbfpz'],
    ['📊', 'Supabase: الاستخدام', 'حدود الخطة المجانية وحجم القاعدة', 'https://supabase.com/dashboard/project/xdermizqdbgxogbcbfpz/usage'],
    ['✉️', 'Supabase: حدود البريد', 'كم إيميل تسجيل دخول يطلع بالساعة', 'https://supabase.com/dashboard/project/xdermizqdbgxogbcbfpz/auth/rate-limits'],
    ['👤', 'Supabase: المستخدمين', 'حذف عامل التحقق بخطوتين لو ضاع الجوال', 'https://supabase.com/dashboard/project/xdermizqdbgxogbcbfpz/auth/users'],
    ['🛒', 'Gumroad', 'المنتج والسعر وأكواد الخصم وصافي المبيعات', 'https://app.gumroad.com/dashboard'],
    ['🌐', 'صفحة التسويق', 'laitarx.github.io/hikaya-toon', 'https://laitarx.github.io/hikaya-toon/'],
    ['🎬', 'التطبيق', 'hikaya.yusefai.com', 'https://hikaya.yusefai.com/'],
    ['🤝', 'صفحة المسوّقين', 'تسجيل المسوّقين ولوحتهم', 'partner.html'],
    ['📜', 'الشروط والسياسات', 'الشروط، الخصوصية، الاسترجاع، المسوّقين', 'https://hikaya.yusefai.com/terms'],
  ];
  $('servicesGrid').innerHTML = SERVICES.map(([ic, n, d, u]) => `<a class="tile tile-link" href="${u}" target="_blank" rel="noopener"><div class="tile-h"><div class="tile-ic">${ic}</div><div><b>${esc(n)}</b><span class="small">${esc(d)}</span></div></div><div class="tile-f"><span></span><span>افتح ↗</span></div></a>`).join('');


  function bars(el, rows, total) {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    el.innerHTML = rows.map(([label, n, extra]) => `<div class="bar"><span class="lbl">${esc(label)}</span><span class="track"><span data-w="${(n / max) * 100}"></span></span><span class="num">${fmt(n)}${total ? ' · ' + Math.round((n / Math.max(1, total)) * 100) + '%' : ''}${extra ? ' · ' + esc(extra) : ''}</span></div>`).join('') || '<p class="small">ما فيه بيانات للحين</p>';
  }

  // what a sales row is: the $49 tool, a free-trial start, the first paid month, or a monthly renewal
  function saleKind(s) {
    if (s.product !== 'subscription') return 'شراء الأداة';
    return s.kind === 'trial' ? 'بداية تجربة مجانية' : s.kind === 'renewal' ? 'تجديد شهري' : 'اشتراك (أول دفعة)';
  }

  function render() {
    const { sessions, visitors, leads, sales, refs, events } = DATA;
    const real = sales.filter((s) => !s.is_test && !s.refunded && s.kind !== 'trial'); // a free-trial start is not a sale
    const revenue = real.reduce((a, s) => a + (s.price_cents || 0), 0) / 100;
    const subs = DATA.subs || [];
    const active = subs.filter((s) => s.status === 'active');
    const mrr = active.reduce((a, s) => a + (s.last_price_cents || 0), 0) / 100;
    const uniq = new Set(sessions.map((s) => s.visitor_id)).size;
    const avg = sessions.length ? sessions.reduce((a, s) => a + s.duration_sec, 0) / sessions.length : 0;
    // per-visitor best stage
    const best = new Map();
    sessions.forEach((s) => best.set(s.visitor_id, Math.max(best.get(s.visitor_id) || 0, s.max_stage)));
    const reached = (k) => [...best.values()].filter((v) => v >= k).length;
    const kpi = [
      ['زوار', uniq], ['زيارات', sessions.length], ['متوسط الوقت', mins(avg)], ['ضغطوا شراء', reached(4)],
      ['عملاء محتملين', leads.length], ['مبيعات', real.length], ['الدخل', '$' + revenue.toFixed(0)], ['تحويل زائر ← شراء', uniq ? ((real.length / uniq) * 100).toFixed(1) + '%' : '0%'],
    ];
    $('kpis').innerHTML = kpi.map(([l, v]) => `<div class="kpi"><b>${esc(typeof v === 'number' ? fmt(v) : v)}</b><span>${esc(l)}</span></div>`).join('');

    // funnel
    const fun = [1, 2, 3, 4, 5, 6].map((k) => [STAGES[k], reached(k)]);
    fun.push([STAGES[7], real.length]);
    const top = Math.max(1, fun[0][1]);
    $('funnel').innerHTML = fun.map(([l, n], i) => {
      const prev = i ? fun[i - 1][1] : n; const drop = i && prev ? Math.round((1 - n / prev) * 100) : 0;
      return `<div class="step"><span class="lbl">${i + 1}. ${esc(l)}</span><span class="track"><span data-w="${(n / top) * 100}"></span></span><span class="num">${fmt(n)}${i ? ` <em>(−${drop}%)</em>` : ''}</span></div>`;
    }).join('');

    // time + scroll
    const tb = [['أقل من 10ث', 0, 10], ['10-30ث', 10, 30], ['30ث-1د', 30, 60], ['1-2 د', 60, 120], ['2-5 د', 120, 300], ['أكثر من 5 د', 300, 1e9]];
    bars($('timeDist'), tb.map(([l, a, b]) => [l, sessions.filter((s) => s.duration_sec >= a && s.duration_sec < b).length]), sessions.length);
    const byStage = [1, 4, 5, 6].map((k) => { const ss = sessions.filter((s) => s.max_stage >= k); return STAGES[k] + ': ' + mins(ss.reduce((a, s) => a + s.duration_sec, 0) / Math.max(1, ss.length)); });
    $('timeNote').textContent = 'متوسط الوقت لكل مرحلة — ' + byStage.join(' · ');
    const sb = [['أقل من 25%', 0, 25], ['25-50%', 25, 50], ['50-75%', 50, 75], ['75-99%', 75, 99], ['آخر الصفحة', 99, 101]];
    bars($('scrollDist'), sb.map(([l, a, b]) => [l, sessions.filter((s) => s.max_scroll >= a && s.max_scroll < b).length]), sessions.length);

    renderLeads(); renderRefs(); renderAffs();
    loadCloud().catch((e) => { console.error(e); $('usersNote').textContent = 'ما قدرنا نحمّل بيانات السحابة: ' + e.message; });

    // sources
    const src = {};
    visitors.forEach((v) => {
      let k = v.first_ref ? 'رابط دعوة: ' + v.first_ref : v.utm && v.utm.utm_source ? 'utm: ' + v.utm.utm_source : '';
      if (!k) { try { k = v.referrer ? new URL(v.referrer).hostname.replace(/^www\./, '').replace(/^l\./, '') : 'مباشر / بايو'; } catch (_) { k = 'غير معروف'; } }
      src[k] = (src[k] || 0) + 1;
    });
    const dev = { mobile: 0, desktop: 0 }; visitors.forEach((v) => { if (dev[v.device] != null) dev[v.device]++; });
    $('sources').innerHTML = '<tr><th>المصدر</th><th>زوار</th></tr>' + Object.entries(src).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => `<tr><td>${esc(k)}</td><td>${fmt(n)}</td></tr>`).join('') +
      `<tr><td class="small">جوال / كمبيوتر</td><td class="small">${fmt(dev.mobile)} / ${fmt(dev.desktop)}</td></tr>`;
    $('sales').innerHTML = '<tr><th>التاريخ</th><th>الإيميل</th><th>النوع</th><th>المبلغ</th><th>الرابط</th></tr>' + sales.slice(0, 30).map((s) =>
      `<tr class="${s.refunded || s.is_test ? 'muted' : ''}"><td>${esc(new Date(s.created_at).toLocaleString('ar'))}</td><td dir="ltr">${esc(s.email)}</td><td>${esc(saleKind(s))}</td><td>${esc(((s.price_cents || 0) / 100).toFixed(2) + ' ' + (s.currency || ''))}${s.refunded ? ' (مسترجع)' : ''}${s.is_test ? ' (اختبار)' : ''}</td><td>${esc(s.ref || '—')}</td></tr>`).join('');

    const count = (type, key) => { const m = {}; events.filter((e) => e.type === type).forEach((e) => { const k = e.data && e.data[key]; if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    bars($('sections'), count('section', 't'), sessions.length);
    bars($('faqs'), count('faq_open', 'q').concat(count('type_view', 't').map(([k, n]) => ['نوع: ' + ((TYPES.find((t) => t.key === k) || {}).name || k), n])));
    document.querySelectorAll('[data-w]').forEach((el) => { el.style.width = Math.max(0, Math.min(100, +el.dataset.w)) + '%'; });
  }

  function score(l) {
    if (l.bought) return ['bought', 'اشترى ✅'];
    const hot = l.stage >= 6 && (l.total_sec >= 120 || l.video_sec >= 20 || l.sessions >= 2);
    return hot ? ['hot', 'اتصل الحين 🔥'] : ['warm', 'تابع'];
  }
  function renderLeads() {
    const f = $('leadFilter').value;
    const rows = DATA.leads.map((l) => ({ l, s: score(l) })).filter(({ s }) => f === 'all' || s[0] === f)
      .sort((a, b) => ({ hot: 0, warm: 1, bought: 2 }[a.s[0]] - { hot: 0, warm: 1, bought: 2 }[b.s[0]]) || b.l.total_sec - a.l.total_sec);
    $('leads').innerHTML = '<tr><th>التوصية</th><th>الإيميل</th><th>الجوال</th><th>وصل لـ</th><th>الوقت</th><th>الفيديو</th><th>زيارات</th><th>الرابط</th><th>الحالة</th><th>التاريخ</th></tr>' +
      rows.map(({ l, s }) => `<tr data-id="${esc(l.id)}"><td><span class="tag ${s[0]}">${esc(s[1])}</span></td><td dir="ltr">${esc(l.email)}</td>
        <td dir="ltr"><a href="https://wa.me/${esc(String(l.phone).replace(/\D/g, ''))}" target="_blank" rel="noopener noreferrer">${esc(l.phone)}</a></td>
        <td>${esc(STAGES[Math.min(7, l.stage || 5)])}</td><td>${esc(mins(l.total_sec))}</td><td>${esc(mins(l.video_sec))}</td><td>${fmt(l.sessions)}</td><td>${esc(l.ref || '—')}</td>
        <td><select class="status">${['new', 'contacted', 'bought', 'not_interested'].map((v) => `<option value="${v}" ${v === l.status ? 'selected' : ''}>${{ new: 'جديد', contacted: 'تواصلت', bought: 'اشترى', not_interested: 'غير مهتم' }[v]}</option>`).join('')}</select></td>
        <td>${esc(new Date(l.created_at).toLocaleDateString('ar'))}</td></tr>`).join('');
  }
  $('leadFilter').addEventListener('change', renderLeads);
  $('leads').addEventListener('change', async (e) => {
    if (!e.target.classList.contains('status')) return;
    const id = e.target.closest('tr').dataset.id;
    try { await api('leads?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) }); } catch (err) { alert(err.message); }
  });
  $('exportLeads').addEventListener('click', () => {
    const head = ['email', 'phone', 'stage', 'total_sec', 'video_sec', 'sessions', 'ref', 'status', 'bought', 'created_at'];
    const csv = toCsv(head, DATA.leads); audit('export_leads', { rows: DATA.leads.length });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'leads.csv'; a.click();
  });

  const TYPES = window.HK_TYPES || [];
  // types of the cloud app (hikaya-cloud/lib/templates.js): the invite link opens «فيديو جديد» on this type
  const APP_TYPES = [{"key":"hikaya","name":"كرتون التحدي والقصص"},{"key":"challenge","name":"تحدي 30 يوم"},{"key":"city","name":"مدينة المتابعين"},{"key":"rise-ai","name":"قصة صعود"},{"key":"weird3d","name":"في هذا العالم (3D)"},{"key":"whatif","name":"لو كنت هناك"},{"key":"science","name":"شروحات علمية"},{"key":"pixel-body","name":"علوم البكسل من داخل الجسم"},{"key":"detective","name":"مين الكذاب؟ لغز المحقق"},{"key":"how-it-works","name":"كيف يشتغل الشي؟"},{"key":"true-story","name":"قصة حقيقية مرسومة"},{"key":"paper","name":"شرح تقني بالورق"},{"key":"brand","name":"إعلان لمشروعك"}];
  const LEGACY_TYPE = { rise: 'rise-ai', weird: 'weird3d' };

  $('refType').innerHTML = '<option value="">النوع: الافتراضي</option>' + APP_TYPES.map((t) => `<option value="${t.key}">${esc(t.name)}</option>`).join('');
  const siteBase = (/^https:\/\//.test(S.siteUrl || '') ? S.siteUrl : 'https://laitarx.github.io/hikaya-toon/').replace(/\/?$/, '/');
  const inviteBase = (/^https:\/\//.test(S.appUrl || '') ? S.appUrl : siteBase).replace(/\/?$/, '/');
  const sar = (h) => (Number(h || 0) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ر.س';
  const dealLine = (d) => !d ? '' : d.kind === 'views'
    ? `${fmt(d.views_count)} مشاهدة = ${sar(d.earned_halalas)} · الحد ${sar(d.cap_halalas)} · المستحق ${sar(d.owed_halalas)} · دفعت ${sar(d.paid_halalas)} · الباقي ${sar(Math.max(0, d.owed_halalas - d.paid_halalas))}`
    : d.deal_end ? 'العمولة تنحسب من ' + d.deal_start + ' إلى ' + String(d.deal_end).slice(0, 10) : 'العمولة بدون مدة';
  const comLabel = (r) => r.kind === 'views' ? sar((DEALS[r.code] || r).rate) + ' لكل 1000 مشاهدة' : r.kind === 'no_commission' ? 'بدون عمولة' : r.kind === 'fixed' ? '$' + (Number(r.commission_fixed_cents || 0) / 100) + ' لكل بيعة' : +(r.commission_pct ?? r.pct) + '%';
  const cdF = $('codeForm'); let cdCode = null;
  const cdSync = () => { const k = cdF.kind.value; cdF.querySelectorAll('[data-for]').forEach((el) => { const w = el.dataset.for; el.hidden = w === 'discount' ? !cdF.discount.checked : w === 'nopromo' ? cdF.promo.checked : w !== k; }); };
  cdF.kind.addEventListener('change', cdSync); cdF.discount.addEventListener('change', cdSync); cdF.promo.addEventListener('change', cdSync);
  $('cdCancel').addEventListener('click', () => $('codeDlg').close());
  $('cdGrant').addEventListener('click', async () => {
    const d = DEALS[cdCode] || {}; const k = cdF.kind.value;
    const what = k === 'views' ? cdF.vacc.value + ' فيديو' : (k === 'commission' || k === 'fixed') ? 'وصول لامحدود ' + cdF.cacc.value + ' أشهر' : '';
    if (!what) { $('cdMsg').textContent = 'هذا النوع ما فيه وصول للمسوّق. احفظ نوع المشاهدات أو العمولة أول.'; return; }
    if (!confirm('تعطي مسوّق الكود ' + cdCode + ' ' + what + '؟ (احفظ التعديلات قبلها لو غيّرت شي)')) return;
    try { const r = await api('rpc/admin_grant_access', { method: 'POST', body: JSON.stringify({ p_code: cdCode }) }); audit('grant_access', { code: cdCode, r });
      const why = { no_marketer: 'ما فيه مسوّق مربوط بالكود', no_account: 'المسوّق ما دخل التطبيق ولا مرة، خلّه يسجّل دخول أول', already_bought: 'المسوّق شاري الأداة، عنده وصول لامحدود من قبل', nothing: 'العدد صفر' };
      $('cdMsg').textContent = r.ok ? '✓ انعطى: ' + (r.videos ? r.videos + ' فيديو' : 'لامحدود إلى ' + String(r.until).slice(0, 10)) : (why[r.reason] || r.reason); load(); }
    catch (err) { $('cdMsg').textContent = err.message; }
  });
  function openCfg(r) {
    cdCode = r.code; $('cdCode').textContent = r.code; $('cdMsg').textContent = '';
    cdF.kind.value = r.kind || 'commission'; cdF.pct.value = +r.commission_pct; cdF.fixed.value = Number(r.commission_fixed_cents || 0) / 100;
    cdF.free.value = r.free_videos ?? 3; cdF.discount.checked = r.discount !== false; cdF.gcode.value = r.gumroad_code || ''; cdF.auto.checked = r.auto_attach !== false;
    cdF.promo.checked = !!r.is_promo; cdF.perUser.value = r.max_per_user || 1; cdF.total.value = r.max_total || '';
    const d = DEALS[r.code] || {};
    cdF.dmonths.value = d.deal_months || ''; cdF.cacc.value = d.commission_access_months ?? 3; cdF.rate.value = (d.rate ?? 300) / 100; cdF.cap.value = (d.cap ?? 30000) / 100;
    cdF.step.value = (d.cap_step ?? 0) / 100; cdF.views.value = d.views_count ?? 0; cdF.vacc.value = d.views_access_videos ?? 15; cdF.dstart.value = d.deal_start || new Date().toISOString().slice(0, 10);
    cdF.choose.checked = Array.isArray(d.options) && d.options.length > 1;
    const who = r.affiliate_id ? (d.marketer_plan === 'paid' ? 'حساب المسوّق: لامحدود' + (d.marketer_until ? ' إلى ' + String(d.marketer_until).slice(0, 10) : '') : 'حساب المسوّق: ' + fmt(d.marketer_credits ?? 0) + ' فيديو') : 'ما فيه مسوّق مربوط بالكود (اربطه من جدول المسوّقين عشان تعطيه وصول)';
    $('cdDeal').textContent = [dealLine(d), who, d.access_granted_at ? 'آخر وصول انعطى: ' + String(d.access_granted_at).slice(0, 10) + ' (' + (d.access_note || '') + ')' : 'ما انعطى وصول للحين'].filter(Boolean).join(' · ');
    $('cdGrant').hidden = !r.affiliate_id;
    $('cdUses').textContent = 'انستخدم ' + fmt(r.uses) + ' مرة من ' + fmt(r.people) + ' شخص' + (r.max_total ? ' · باقي ' + fmt(Math.max(0, r.max_total - (r.uses || 0))) : '') + '.';
    cdSync(); $('codeDlg').showModal();
  }
  cdF.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = cdF;
    const pct = Number(f.pct.value), fixed = Math.round(Number(f.fixed.value) * 100), free = Number(f.free.value), g = f.gcode.value.trim();
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) { $('cdMsg').textContent = 'النسبة من 0 إلى 100'; return; }
    if (!Number.isFinite(fixed) || fixed < 0 || fixed > 100000) { $('cdMsg').textContent = 'المبلغ غير صحيح'; return; }
    if (!Number.isInteger(free) || free < 0 || free > 50) { $('cdMsg').textContent = 'الفيديوهات المجانية من 0 إلى 50'; return; }
    if (g && !/^[A-Za-z0-9_-]{2,40}$/.test(g)) { $('cdMsg').textContent = 'كود Gumroad حروف إنجليزية وأرقام بس'; return; }
    const per = Number(f.perUser.value), tot = f.total.value === '' ? null : Number(f.total.value);
    if (!Number.isInteger(per) || per < 1 || per > 100) { $('cdMsg').textContent = 'الاستخدام للشخص من 1 إلى 100'; return; }
    if (tot !== null && (!Number.isInteger(tot) || tot < 1)) { $('cdMsg').textContent = 'الاستخدام الكلي رقم من 1 وفوق، أو اتركه فاضي'; return; }
    const n = (v, lo, hi) => { const x = Number(v); return Number.isFinite(x) && x >= lo && x <= hi ? x : NaN; };
    const dm = f.dmonths.value === '' ? null : n(f.dmonths.value, 1, 120), cacc = n(f.cacc.value, 0, 60), rate = Math.round(n(f.rate.value, 0, 10000) * 100),
      cap = Math.round(n(f.cap.value, 0, 1000000) * 100), stp = Math.round(n(f.step.value, 0, 100000) * 100), views = n(f.views.value, 0, 1e11), vacc = n(f.vacc.value, 0, 100);
    if ([dm ?? 1, cacc, rate, cap, stp, views, vacc].some((x) => !Number.isFinite(x)) || !Number.isInteger(views) || !Number.isInteger(vacc) || !Number.isInteger(cacc) || (dm !== null && !Number.isInteger(dm))) { $('cdMsg').textContent = 'شيك أرقام العرض (المدة والمشاهدات والحد)'; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.dstart.value)) { $('cdMsg').textContent = 'اختر تاريخ بداية الاتفاق'; return; }
    const deal = { deal_months: dm, commission_access_months: cacc, views_rate_halalas: rate, views_cap_halalas: cap, views_cap_step_halalas: stp, views_count: views,
      views_access_videos: vacc, deal_start: f.dstart.value, deal_options: f.choose.checked ? ['views', 'commission'] : null };
    const body = { ...deal, kind: f.kind.value, commission_pct: pct, commission_fixed_cents: fixed, free_videos: free, discount: f.discount.checked, gumroad_code: g || null, auto_attach: f.auto.checked, is_promo: f.promo.checked, max_per_user: per, max_total: tot };
    try {
      await api('ref_links?code=eq.' + encodeURIComponent(cdCode), { method: 'PATCH', body: JSON.stringify(body) });
      $('codeDlg').close(); load();
    } catch (err) { $('cdMsg').textContent = err.message; }
  });
  function renderCodeCards() {
    const q = $('cfgSearch').value.trim().toLowerCase(), k = $('cfgKind').value;
    const rows = (DATA.refs || []).filter((r) => (!q || r.code.includes(q) || String(r.name || '').toLowerCase().includes(q))
      && (k === 'all' || (k === 'promo' ? r.is_promo : r.kind === k)));
    const yes = (b, t) => `<span class="chip ${b ? 'ok' : ''}">${b ? '✓' : '✗'} ${t}</span>`;
    $('codeCards').innerHTML = rows.map((r) => `<div class="tile ${r.active ? '' : 'off'}" data-code="${esc(r.code)}">
      <div class="tile-h"><div class="tile-ic">${r.is_promo ? '🎁' : r.kind === 'no_commission' ? '🎟️' : '💰'}</div><div><b dir="ltr">${esc(r.code)}</b><span class="small">${esc(r.name || '')}${r.active ? '' : ' · موقوف'}</span></div></div>
      <div class="kv"><span>المسوّق</span><b>${esc(KIND[r.kind] || 'بنسبة')}</b><span>العمولة</span><b>${esc(r.kind === 'no_commission' ? '—' : comLabel(r))}</b>
        <span>فيديوهات مجانية</span><b>${fmt(r.free_videos ?? 3)} لكل استخدام</b><span>الخصم</span><b>${r.discount ? 'نعم · ' + esc(r.gumroad_code || 'TOON15') : 'لا'}</b>
        ${r.kind === 'views' && DEALS[r.code] ? `<span>المشاهدات</span><b>${esc(dealLine(DEALS[r.code]))}</b>` : DEALS[r.code]?.deal_end ? `<span>مدة العمولة</span><b>إلى ${esc(String(DEALS[r.code].deal_end).slice(0, 10))}</b>` : ''}${DEALS[r.code]?.options ? '<span>العرض</span><b>المسوّق لسه ما اختار</b>' : ''}
        <span>الاستخدام</span><b>${fmt(r.max_per_user || 1)} للشخص · ${r.max_total ? fmt(r.max_total) + ' بالكامل' : 'بلا حد'}</b><span>انستخدم</span><b>${fmt(r.uses)} مرة · ${fmt(r.people)} شخص</b></div>
      <div class="chips">${yes(r.auto_attach !== false, 'يتفعّل تلقائياً')}${yes(r.is_promo, 'كود عرض للكل')}</div>
      <div class="tile-f"><span>${fmt(r.sales)} مبيعات · ${money(r.commission_cents)} عمولة</span><button class="btn sm cfg" type="button">⚙️ عدّل</button></div></div>`).join('')
      || '<p class="small">ما فيه أكواد بهذا البحث.</p>';
  }
  $('cfgSearch').addEventListener('input', renderCodeCards); $('cfgKind').addEventListener('change', renderCodeCards);
  $('codeCards').addEventListener('click', (e) => { const b = e.target.closest('.cfg'); if (!b) return; const r = DATA.refs.find((x) => x.code === b.closest('[data-code]').dataset.code); if (r) openCfg(r); });
  function renderRefs() {
    renderCodeCards();
    $('refs').innerHTML = '<tr><th>المسوّق</th><th>الرابط</th><th>النوع</th><th>حسابه</th><th>زوار</th><th>ضغطوا شراء</th><th>عملاء</th><th>مبيعات</th><th>الدخل</th><th>عمولته</th><th title="كود الخصم · الفيديوهات المجانية · ⚡ يتفعّل تلقائياً · 👤 مرات الاستخدام · 🎁 كود عرض">المزايا</th><th>تحويل</th><th></th></tr>' +
      DATA.refs.map((r) => {
        const rev = (r.revenue_cents || 0) / 100; const link = inviteBase + '?ref=' + r.code;
        return `<tr class="${r.active ? '' : 'muted'}" data-code="${esc(r.code)}"><td>${esc(r.name)}</td><td dir="ltr"><button class="link copy" data-link="${esc(link)}">${esc(link.replace(/^https?:\/\//, ''))} 📋</button></td>
        <td><select class="rtype" title="النوع اللي يفتح للعميل في «فيديو جديد»"><option value="">الافتراضي</option>${APP_TYPES.map((t) => `<option value="${t.key}" ${t.key === (LEGACY_TYPE[r.default_type] || r.default_type) ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></td>
        <td><select class="raff"><option value="">—</option>${DATA.affs.filter((a) => a.status === 'approved').map((a) => `<option value="${esc(a.user_id)}" ${a.user_id === r.affiliate_id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></td>
        <td>${fmt(r.visitors)}</td><td>${fmt(r.buy_clicks)}</td><td>${fmt(r.leads)}</td><td>${fmt(r.sales)}</td><td>$${rev.toFixed(0)}</td><td>$${(Number(r.commission_cents || 0) / 100).toFixed(0)} <span class="small">(${esc(comLabel(r))})</span> <button class="link cfg" title="إعدادات الكود">⚙️</button></td>
        <td><button class="link cfg" title="إعدادات الكود">${r.discount === false ? '❌ بدون خصم' : '✅ ' + esc(r.gumroad_code || 'TOON15')} · 🎬 ${fmt(r.free_videos ?? 3)}${r.auto_attach === false ? '' : ' · ⚡'} · 👤${fmt(r.uses)}${r.max_total ? '/' + fmt(r.max_total) : ''}${r.is_promo ? ' · 🎁 عرض' : ''}</button></td>
        <td>${r.visitors ? ((r.sales / r.visitors) * 100).toFixed(1) + '%' : '—'}</td><td><button class="link toggle">${r.active ? 'إيقاف' : 'تفعيل'}</button> · <button class="link del">حذف</button></td></tr>`;
      }).join('');
  }
  $('refs').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('copy')) { navigator.clipboard.writeText(b.dataset.link).then(() => { b.textContent = 'تم النسخ ✓'; }); return; }
    const code = b.closest('tr') && b.closest('tr').dataset.code; const r = DATA.refs.find((x) => x.code === code);
    if (!r) return;
    const where = 'ref_links?code=eq.' + encodeURIComponent(code);
    try {
      if (b.classList.contains('cfg')) { openCfg(r); return; }
      if (b.classList.contains('toggle')) {
        await api(where, { method: 'PATCH', body: JSON.stringify({ active: !r.active }) }); load();
      } else if (b.classList.contains('disc')) {
        await api(where, { method: 'PATCH', body: JSON.stringify({ discount: r.discount === false }) }); load();
      } else if (b.classList.contains('pct')) {
        const v = prompt('نسبة عمولة ' + r.name + ' (' + code + ') الجديدة %', String(+r.commission_pct));
        if (v === null) return;
        const n = Number(String(v).replace('%', '').trim());
        if (!Number.isFinite(n) || n < 0 || n > 100) { alert('اكتب رقم من 0 إلى 100'); return; }
        await api(where, { method: 'PATCH', body: JSON.stringify({ commission_pct: n }) }); load();
      } else if (b.classList.contains('del')) {
        if (!confirm('حذف ' + r.name + ' (' + code + ') نهائياً؟\nالرابط يوقف، وزياراته ومبيعاته السابقة تبقى بس بدون اسمه. ما ينفع التراجع.')) return;
        await api(where, { method: 'DELETE' }); load();
      }
    } catch (err) { alert(err.message); }
  });
  $('refs').addEventListener('change', async (e) => {
    const sel = e.target; const code = sel.closest('tr') && sel.closest('tr').dataset.code; if (!code) return;
    const where = 'ref_links?code=eq.' + encodeURIComponent(code);
    try {
      if (sel.classList.contains('rtype')) await api(where, { method: 'PATCH', body: JSON.stringify({ default_type: sel.value || null }) });
      if (sel.classList.contains('raff')) { await api(where, { method: 'PATCH', body: JSON.stringify({ affiliate_id: sel.value || null }) }); load.secured = false; load(); }
    } catch (err) { alert(err.message); }
  });
  function renderAffs() {
    const st = { pending: 'ينتظر موافقتك', approved: 'مقبول', rejected: 'مرفوض' };
    $('affs').innerHTML = '<tr><th>الاسم</th><th>الإيميل</th><th>التواصل</th><th>الكود اللي طلبه</th><th>الحالة</th><th>روابطه</th><th>تشفير</th><th></th></tr>' + (DATA.affs.map((a) => {
      const codes = DATA.refRows.filter((r) => r.affiliate_id === a.user_id).map((r) => r.code).join('، ') || '—';
      const hasKey = DATA.keyring.some((k) => k.user_id === a.user_id);
      return `<tr data-uid="${esc(a.user_id)}" class="${a.status === 'rejected' ? 'muted' : ''}"><td>${esc(a.name)}</td><td dir="ltr">${esc(a.email)}</td><td>${esc(a.contact || '')}</td><td dir="ltr">${esc(a.requested_code || '—')}</td><td><span class="tag ${a.status === 'approved' ? 'bought' : a.status === 'pending' ? 'warm' : 'hot'}">${esc(st[a.status])}</span></td>
        <td dir="ltr">${esc(codes)}</td><td>${hasKey ? '✅' : 'ما دخل للحين'}</td><td><button class="link give">🎁 أعطه وصول</button> · ${a.status !== 'approved' ? '<button class="link aok">موافقة</button>' : ''}${a.status !== 'rejected' ? ' · <button class="link ano">رفض</button>' : ''}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="small">ما فيه طلبات للحين</td></tr>');
  }
  $('affs').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const uid = b.closest('tr').dataset.uid;
    if (b.classList.contains('give')) { const a = DATA.affs.find((x) => x.user_id === uid) || {}; openGive(uid, (a.name || '') + ' · ' + (a.email || '')); return; }
    const status = b.classList.contains('aok') ? 'approved' : 'rejected';
    if (status === 'rejected' && !confirm('ترفض هذا المسوّق؟ يوقف وصوله لكل البيانات.')) return;
    try {
      await api('affiliates?user_id=eq.' + uid, { method: 'PATCH', body: JSON.stringify({ status, approved_at: status === 'approved' ? new Date().toISOString() : null }) });
      const A = DATA.affs.find((x) => x.user_id === uid);
      if (status === 'approved' && A && A.requested_code) {
        const r = DATA.refRows.find((x) => x.code === A.requested_code);
        if (r && r.affiliate_id && r.affiliate_id !== uid) alert('الكود ' + A.requested_code + ' مربوط بمسوّق ثاني، اربطه يدوياً من جدول الروابط');
        else if (r) await api('ref_links?code=eq.' + encodeURIComponent(A.requested_code), { method: 'PATCH', body: JSON.stringify({ affiliate_id: uid }) });
        else alert('الكود ' + A.requested_code + ' ما عاد موجود. أنشئه أو اربطه يدوياً.');
      }
      if (status === 'rejected') await api('ref_links?affiliate_id=eq.' + uid, { method: 'PATCH', body: JSON.stringify({ affiliate_id: null }) });
      load.secured = false; load();
    } catch (err) { alert(err.message); }
  });
  $('partnerLink').href = (/^https:\/\//.test(S.siteUrl || '') ? S.siteUrl : 'https://laitarx.github.io/hikaya-toon/').replace(/\/?$/, '/') + 'partner.html';

  $('refForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; $('refMsg').textContent = '';
    const code = f.code.value.trim().toLowerCase();
    if (!/^[a-z0-9_-]{2,32}$/.test(code)) { $('refMsg').textContent = 'الكود حروف إنجليزية صغيرة وأرقام فقط'; return; }
    try {
      await api('ref_links', { method: 'POST', body: JSON.stringify({ code, name: f.name.value.trim(), contact: f.contact.value.trim() || null, commission_pct: +f.pct.value || 0, default_type: f.type.value || null }) });
      f.reset(); f.pct.value = 30; await load();
      const nr = (DATA.refs || []).find((x) => x.code === code); if (nr) { go('settings'); openCfg(nr); }
    } catch (err) { $('refMsg').textContent = /duplicate/i.test(err.message) ? 'الكود مستخدم' : err.message; }
  });

  // ------------------------------------------------------------ cloud: earnings, payouts, users (rpc admin_* refuse non-admins)
  const money = (c) => '$' + (Number(c || 0) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const KIND = { commission: 'بنسبة', fixed: 'بمبلغ ثابت', no_commission: 'بدون عمولة', views: 'بالمشاهدات' };
  let CLOUD = { earn: [], users: [], pays: [] };
  async function loadCloud() {
    try { renderOverview(await api('rpc/admin_overview', { method: 'POST', body: '{}' })); } catch (e) { $('cloudKpis').textContent = e.message; }
    const [earn, users, pays] = await Promise.all([
      api('rpc/admin_earnings', { method: 'POST', body: '{}' }), api('rpc/admin_users', { method: 'POST', body: '{}' }),
      api('payouts?select=id,ref,amount_cents,currency,paid_at,method,note&order=paid_at.desc&limit=500'),
    ]);
    CLOUD = { earn: earn || [], users: users || [], pays: pays || [] };
    try { const acc = await api('rpc/admin_access_until', { method: 'POST', body: '{}' }); const m = new Map(acc.map((x) => [x.user_id, x])); CLOUD.users.forEach((u) => Object.assign(u, m.get(u.user_id) || {})); } catch (_) {}
    renderEarn(); renderUsers();
    renderCatalog(await api('rpc/admin_catalog', { method: 'POST', body: '{}' }).catch((e) => ({ error: e.message })));
  }
  function renderOverview(o) {
    const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
    const k = [['المستخدمين', o.users], ['مؤكدين', o.confirmed], ['مجاني', o.free], ['مدفوع', o.paid], ['عن طريق مسوّق', o.referred], ['خلص رصيدهم', o.free_used_up],
      ['التحويل للشراء', pct(o.paid, o.users)], ['الطلبات', o.jobs], ['بدأ صنعها', o.jobs_started], ['خلصت (حسب المتصفح)', o.jobs_done_reported], ['فشلت', o.jobs_failed],
      ['عن طريق MCP', o.via_mcp], ['مسلسلات', o.series], ['مبيعات', o.sales], ['مسترجعة', o.refunds], ['الإجمالي', '$' + (o.gross_cents / 100).toFixed(2)],
      ['حجم القاعدة', (o.db_bytes / 1048576).toFixed(1) + ' MB']];
    $('cloudKpis').innerHTML = k.map(([a, b]) => `<div class="kpi"><b>${esc(String(b))}</b><span>${esc(a)}</span></div>`).join('');
    const types = Object.entries(o.by_type || {}).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${esc(t)}: ${n}`).join(' · ') || '—';
    const errs = (o.top_errors || []).map((e) => `<li>${esc(e.error)} (${e.n})</li>`).join('');
    $('cloudMore').innerHTML = `<p>الأنواع: ${types}</p>${errs ? `<p>أكثر الأخطاء:</p><ul>${errs}</ul>` : ''}`;
  }
  function renderEarn() {
    const f = $('kindFilter').value; const rows = CLOUD.earn.filter((r) => f === 'all' || !r.ref || r.kind === f);
    const sum = (k) => CLOUD.earn.reduce((a, r) => a + Number(r[k] || 0), 0);
    const gross = sum('gross_cents'), com = sum('commission_cents'), paid = sum('paid_cents');
    $('earnKpis').innerHTML = [['الدخل', money(gross)], ['عمولات مستحقة', money(com)], ['دفعت للمسوّقين', money(paid)], ['باقي لهم', money(com - paid)], ['صافي لك', money(gross - paid - Math.max(0, com - paid))]]
      .map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${v}</b></div>`).join('');
    $('earn').innerHTML = '<tr><th>المسوّق</th><th>النوع</th><th>النسبة</th><th>مبيعات</th><th>الدخل</th><th>عمولته</th><th>دفعت له</th><th>الباقي</th><th>حسابات سحابية</th><th>مدفوعة</th></tr>' +
      rows.map((r) => `<tr data-code="${esc(r.ref)}"><td>${esc(r.ref ? r.name + ' (' + r.ref + ')' : 'بدون مسوّق')}</td>
        <td>${r.ref ? `<select class="kind">${Object.entries(KIND).map(([v, t]) => `<option value="${v}" ${v === r.kind ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '—'}</td>
        <td>${r.ref ? esc(comLabel(r)) : '—'}</td><td>${fmt(r.sales)}</td><td>${money(r.gross_cents)}</td><td>${money(r.commission_cents)}</td><td>${money(r.paid_cents)}</td>
        <td><b>${money(r.balance_cents)}</b></td><td>${fmt(r.accounts)}</td><td>${fmt(r.paid_accounts)}</td></tr>`).join('');
    $('payRef').innerHTML = CLOUD.earn.filter((r) => r.ref).map((r) => `<option value="${esc(r.ref)}">${esc(r.name + ' (' + r.ref + ')')} · باقي ${money(r.balance_cents)}</option>`).join('');
    const pf = $('payForm'); if (!pf.paid_at.value) pf.paid_at.value = new Date().toISOString().slice(0, 10);
    $('payouts').innerHTML = CLOUD.pays.length ? '<tr><th>المسوّق</th><th>المبلغ</th><th>التاريخ</th><th>الطريقة</th><th>ملاحظة</th><th></th></tr>' + CLOUD.pays.map((p) => `<tr data-id="${esc(p.id)}"><td>${esc(p.ref)}</td><td>${p.currency === 'SAR' ? sar(p.amount_cents) : money(p.amount_cents)}</td><td>${esc(p.paid_at.slice(0, 10))}</td><td>${esc(p.method || '')}</td><td>${esc(p.note || '')}</td><td><button class="link delpay">حذف</button></td></tr>`).join('') : '';
  }
  $('kindFilter').addEventListener('change', renderEarn);
  $('earn').addEventListener('change', async (e) => {
    if (!e.target.classList.contains('kind')) return; const code = e.target.closest('tr').dataset.code;
    try { await api('ref_links?code=eq.' + encodeURIComponent(code), { method: 'PATCH', body: JSON.stringify({ kind: e.target.value }) }); audit('ref_kind', { code, kind: e.target.value }); await loadCloud(); } catch (err) { alert(err.message); }
  });
  $('payForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; $('payMsg').textContent = '';
    const cents = Math.round(Number(f.amount.value) * 100); if (!(cents > 0)) { $('payMsg').textContent = 'اكتب المبلغ'; return; }
    try {
      await api('payouts', { method: 'POST', body: JSON.stringify({ ref: f.ref.value, amount_cents: cents, currency: f.currency.value, paid_at: f.paid_at.value, method: f.method.value.trim() || null, note: f.note.value.trim() || null }) }); audit('payout_add', { ref: f.ref.value, cents });
      f.amount.value = ''; f.note.value = ''; await loadCloud();
    } catch (err) { $('payMsg').textContent = err.message; }
  });
  $('payouts').addEventListener('click', async (e) => {
    const b = e.target.closest('.delpay'); if (!b || !confirm('تحذف هذي الدفعة من السجل؟')) return;
    try { await api('payouts?id=eq.' + encodeURIComponent(b.closest('tr').dataset.id), { method: 'DELETE' }); audit('payout_delete', { id: b.closest('tr').dataset.id }); await loadCloud(); } catch (err) { alert(err.message); }
  });
  const planText = (u) => u.plan !== 'paid' ? 'مجاني' : u.bought ? '💎 شاري' : u.plan_until ? '🎁 لامحدود إلى ' + String(u.plan_until).slice(0, 10) : '🎁 لامحدود دائماً';
  let gvUser = null;
  function openGive(uid, label) { gvUser = uid; $('gvWho').textContent = label; $('gvMsg').textContent = ''; $('giveDlg').showModal(); }
  $('gvClose').addEventListener('click', () => $('giveDlg').close());
  $('giveForm').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return; const f = $('giveForm'); const act = b.dataset.act;
    const n = act === 'videos' ? Number(f.videos.value) : act === 'months' ? Number(f.months.value) : 0;
    if ((act === 'videos' && !(n >= 1 && n <= 100)) || (act === 'months' && !(n >= 1 && n <= 60))) { $('gvMsg').textContent = 'اكتب رقم صحيح'; return; }
    try { const r = await api('rpc/admin_give_access', { method: 'POST', body: JSON.stringify({ p_user: gvUser, p_action: act, p_n: n }) }); audit('give_access', { user: gvUser, act, n });
      $('gvMsg').textContent = !r.ok ? (r.reason === 'bought' ? 'هذا شاري الأداة، عنده لامحدود من قبل.' : 'هذا الشخص ما دخل التطبيق ولا مرة. خلّه يسجّل دخول في التطبيق أول بنفس إيميله.')
        : '✓ تم: ' + (r.plan === 'paid' ? (r.until ? 'لامحدود إلى ' + String(r.until).slice(0, 10) : 'لامحدود دائماً') : 'مجاني، رصيده ' + r.credits + ' فيديو');
      await loadCloud(); }
    catch (err) { $('gvMsg').textContent = err.message; }
  });
  $('users').addEventListener('click', (e) => { const b = e.target.closest('.give'); if (!b) return; const tr = b.closest('tr'); openGive(tr.dataset.uid, tr.querySelector('td').textContent); });
  function userRows() {
    const q = $('userSearch').value.trim().toLowerCase(); const f = $('userFilter').value;
    return CLOUD.users.filter((u) => (f === 'all' || (f === 'paid' ? u.plan === 'paid' : f === 'free' ? u.plan !== 'paid' : !!u.ref)) && (!q || String(u.email).toLowerCase().includes(q) || String(u.ref || '').includes(q)));
  }
  function renderUsers() {
    const rows = userRows(); const paid = CLOUD.users.filter((u) => u.plan === 'paid').length;
    $('usersNote').textContent = `${fmt(CLOUD.users.length)} حساب · ${fmt(paid)} مدفوع · ${fmt(CLOUD.users.filter((u) => u.ref).length)} بكود مسوّق · ${fmt(CLOUD.users.reduce((a, u) => a + (u.videos_made || 0), 0))} فيديو`;
    $('users').innerHTML = '<tr><th>الإيميل</th><th>مؤكد</th><th>الخطة</th><th>رصيد</th><th>فيديوهات</th><th>المسوّق</th><th>التسجيل</th><th>آخر دخول</th><th></th></tr>' +
      rows.slice(0, 1000).map((u) => `<tr data-uid="${esc(u.user_id)}"><td dir="ltr">${esc(u.email)}</td><td>${u.confirmed ? '✅' : '—'}</td><td>${planText(u)}</td><td>${u.plan === 'paid' ? '∞' : fmt(u.free_credits)}</td>
        <td>${fmt(u.videos_made)} <span class="small">(${fmt(u.jobs)} طلب)</span></td><td>${esc(u.ref ? u.ref + (u.ref_kind ? ' · ' + (KIND[u.ref_kind] || '') : '') : '—')}</td>
        <td>${esc(new Date(u.created_at).toLocaleDateString('ar'))}</td><td>${(u.last_seen || u.last_seen_at) ? esc(new Date(u.last_seen || u.last_seen_at).toLocaleDateString('ar')) : '—'}</td><td><button class="btn sm give" type="button">🎁 أعطه وصول</button></td></tr>`).join('');
  }
  $('userSearch').addEventListener('input', renderUsers); $('userFilter').addEventListener('change', renderUsers);
  $('exportUsers').addEventListener('click', () => {
    const head = ['email', 'confirmed', 'plan', 'free_credits', 'videos_made', 'jobs', 'ref', 'ref_kind', 'created_at', 'last_seen_at'];
    const ur = userRows(); const csv = toCsv(head, ur); audit('export_users', { rows: ur.length });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'hikaya-users-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  });

  // ------------------------------------------------------------ start
  const recovering = HKRecover({ API, KEY, redirect: location.origin + location.pathname, forgotBtn: $('forgot'), emailField: $('loginForm').email, msg: $('loginMsg'), resetSection: $('reset'),
    onDone: async (tok, pw) => { keep(tok); await enter(pw); } });
  if (recovering) $('login').hidden = true;
  else if (DEV.get()) (async () => {
    // remembered device: reuse the session (this tab's, or the stored one) and the saved decryption key
    const d = DEV.get(); if (!sess) save(d.sess);
    if (uidOf(sess.at) === d.uid) PRIV = await DEV.key(d.uid);
    if (!PRIV) DEV.clear();
    await enter();
  })().catch(() => { DEV.clear(); save(null); $('login').hidden = false; $('app').hidden = true; });
  else if (sess) enter().catch((e) => { console.error(e); save(null); $('login').hidden = false; $('app').hidden = true; }); else $('login').hidden = false;
})();
