(function () {
  const S = window.SITE || {};
  const API = (S.supabaseUrl || '').replace(/\/$/, '');
  const KEY = S.supabaseKey || '';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  const money = (c) => '$' + (Number(c || 0) / 100).toFixed(2).replace(/\.00$/, '');
  const mins = (s) => { s = Math.round(s || 0); return s < 60 ? s + ' ث' : Math.floor(s / 60) + ' د ' + (s % 60) + ' ث'; };
  const STAGES = ['', 'زار الصفحة', 'تفاعل', 'شاف الفيديو', 'ضغط شراء', 'كتب إيميله ورقمه', 'راح للدفع', 'اشترى'];
  const TYPES = ((window.HK_CATALOG || {}).types || []).map((t) => ({ key: t.id, name: t.name }));
  const LEGACY = { rise: 'rise-ai', weird: 'weird3d', challenge: 'challenge' };
  const show = (id) => ['login', 'unlock', 'pending', 'app', 'setup', 'reset'].forEach((x) => { $(x).hidden = x !== id; });
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(API) || !KEY) { show('setup'); return; }
  const siteBase = (/^https:\/\//.test(S.siteUrl || '') ? S.siteUrl : 'https://laitarx.github.io/hikaya-toon/').replace(/\/?$/, '/');
  const inviteBase = (/^https:\/\//.test(S.appUrl || '') ? S.appUrl : siteBase).replace(/\/?$/, '/');

  // ------------------------------------------------------------ auth (session lives in this tab only)
  let sess = null;
  try { sess = JSON.parse(sessionStorage.getItem('hk_partner') || 'null'); } catch (_) {}
  const DEV = HKRemember('partner');
  const save = (s) => { sess = s; try { s ? sessionStorage.setItem('hk_partner', JSON.stringify(s)) : sessionStorage.removeItem('hk_partner'); } catch (_) {} if (s) DEV.touch(s); };
  async function auth(path, body) {
    const r = await fetch(API + '/auth/v1/' + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.error_description || j.message || 'خطأ');
    return j;
  }
  const keep = (j) => save({ at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 60000, meta: (j.user && j.user.user_metadata) || (sess && sess.meta) || {} });
  async function token() { if (!sess) throw new Error('auth'); if (Date.now() > sess.exp) keep(await auth('token?grant_type=refresh_token', { refresh_token: sess.rt })); return sess.at; }
  async function api(path, opt = {}) {
    const r = await fetch(API + '/rest/v1/' + path, { ...opt, headers: { apikey: KEY, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opt.headers || {}) } });
    if (r.status === 401) { save(null); DEV.clear(); location.reload(); }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || 'خطأ ' + r.status);
    return j;
  }
  const rpc = (fn, body) => api('rpc/' + fn, { method: 'POST', body: JSON.stringify(body || {}) });

  let mode = 'in';
  document.querySelectorAll('#loginForm .seg button').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.mode; document.querySelectorAll('#loginForm .seg button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('[data-up]').forEach((el) => { el.hidden = mode !== 'up'; });
    $('loginBtn').textContent = mode === 'up' ? 'أنشئ الحساب' : 'دخول'; $('loginMsg').textContent = '';
  }));
  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; $('loginMsg').textContent = '';
    const email = f.email.value.trim(); const pw = f.password.value;
    try {
      if (mode === 'up') {
        if (!f.name.value.trim()) { $('loginMsg').textContent = 'اكتب اسمك'; return; }
        if (!/^[a-z0-9_-]{2,32}$/i.test(f.code.value.trim())) { $('loginMsg').textContent = 'اكتب كود رابطك (حروف إنجليزية وأرقام)'; return; }
        if (pw.length < 10) { $('loginMsg').textContent = 'كلمة المرور 10 أحرف أو أكثر'; return; }
        const j = await auth('signup?redirect_to=' + encodeURIComponent(siteBase + 'partner.html'), { email, password: pw, data: { name: f.name.value.trim(), contact: f.contact.value.trim(), code: f.code.value.trim().toLowerCase() } });
        if (j.access_token) { keep(j); await enter(pw); } else $('loginMsg').textContent = 'وصلك إيميل تأكيد. أكّده، وبعدين ارجع هنا وسجّل دخول.';
        return;
      }
      keep(await auth('token?grant_type=password', { email, password: pw })); await enter(pw);
    } catch (err) { $('loginMsg').textContent = /not confirmed/i.test(err.message) ? 'أكّد إيميلك من الرسالة اللي وصلتك أول' : /registered|exists/i.test(err.message) ? 'هذا الإيميل مسجّل، اختر دخول' : mode === 'up' ? err.message : 'الإيميل أو كلمة المرور غلط'; }
  });
  document.querySelectorAll('[data-logout]').forEach((b) => b.addEventListener('click', async () => {
    try { await fetch(API + '/auth/v1/logout', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + sess.at } }); } catch (_) {}
    save(null); DEV.clear(); location.reload();
  }));

  // ------------------------------------------------------------ keys
  let PRIV = null, UID = null, ME = null;
  const uidOf = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (_) { return null; } };
  async function keys(pw) {
    const rows = await api('keyring?select=user_id,pub,priv_enc,salt,iv&user_id=eq.' + UID);
    if (rows.length) { PRIV = await HKCrypto.unlock(rows[0], pw); return; }
    const k = await HKCrypto.newKeyring(pw);
    await api('keyring', { method: 'POST', body: JSON.stringify({ user_id: UID, ...k.row }) }); PRIV = k.priv;
  }
  async function enter(pw) {
    UID = uidOf(await token());
    ME = await rpc('aff_me');
    if (!ME) { const m = sess.meta || {}; try { await rpc('affiliate_apply', { p_name: m.name || 'مسوّق', p_contact: m.contact || '', p_code: m.code || '' }); } catch (e) { codeError(e); } ME = await rpc('aff_me'); }
    if (pw) { try { await keys(pw); } catch (e) { console.error(e); } }
    if (!ME) { $('pendingText').textContent = 'اكتب كود رابطك عشان نكمل طلبك.'; $('codeForm').hidden = false; show('pending'); return; }
    applyTheme(ME.theme || {});
    if (ME.status !== 'approved' || !ME.codes.length) {
      $('pendingText').textContent = ME.status === 'rejected' ? 'للأسف ما انقبل طلبك. لو عندك سؤال تواصل مع صاحب الأداة.'
        : ME.status === 'approved' ? 'انقبل حسابك ✅ باقي يربطك صاحب الأداة برابطك، وبعدها تطلع أرقامك هنا.' : 'صاحب الأداة يراجع طلبك. أول ما يوافق ويربطك برابطك، تطلع لك أرقامك هنا.';
      $('codeForm').hidden = ME.status !== 'pending'; if (ME.requested_code) $('codeForm').code.value = ME.requested_code;
      show('pending'); return;
    }
    if (!PRIV) { show('unlock'); return; }
    show('app'); load();
  }
  function codeError(e) { const m = String(e && e.message || e); $('codeMsg').textContent = /not found/.test(m) ? 'الكود هذا مو موجود، تأكد منه من صاحب الأداة' : /taken/.test(m) ? 'الكود هذا مربوط بحساب ثاني' : /confirm/.test(m) ? 'أكّد إيميلك أول' : 'صار خطأ، جرّب مرة ثانية'; }
  $('codeForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('codeMsg').textContent = '';
    const m = sess.meta || {};
    try { await rpc('affiliate_apply', { p_name: (ME && ME.name) || m.name || 'مسوّق', p_contact: m.contact || '', p_code: e.target.code.value.trim().toLowerCase() }); $('codeMsg').style.color = 'var(--g)'; $('codeMsg').textContent = 'انحفظ ✓ ينتظر موافقة صاحب الأداة'; ME = await rpc('aff_me'); }
    catch (err) { $('codeMsg').style.color = ''; codeError(err); }
  });
  HKPassword({ panel: $('pwPanel'), API, KEY, token, api, uid: () => UID });
  $('pwBtn').addEventListener('click', () => { $('pwPanel').hidden = !$('pwPanel').hidden; });

  // ------------------------------------------------------------ pages (sidebar)
  const PAGES = { home: 'نظرة سريعة على أرقامك', money: 'عمولتك والمبيعات والدفعات', visits: 'كم واحد زار روابطك ووين وصل', customers: 'الناس اللي جو من روابطك', guide: 'روابطك ومزايا أكوادك والقواعد', account: 'الأمان وشكل اللوحة' };
  function go(p) {
    if (!PAGES[p]) p = 'home';
    document.querySelectorAll('.page').forEach((el) => { el.hidden = el.dataset.page !== p; });
    document.querySelectorAll('#nav button').forEach((x) => x.classList.toggle('on', x.dataset.page === p));
    $('pageSub').textContent = PAGES[p]; $('app').classList.remove('open');
    if (location.hash.slice(1) !== p) history.replaceState(null, '', '#' + p);
    window.scrollTo(0, 0);
  }
  $('nav').addEventListener('click', (e) => { const x = e.target.closest('[data-page]'); if (x) go(x.dataset.page); });
  $('menuBtn').addEventListener('click', () => $('app').classList.toggle('open'));
  window.addEventListener('hashchange', () => { if (!/access_token/.test(location.hash)) go(location.hash.slice(1)); });
  if (!/access_token/.test(location.hash)) go(location.hash.slice(1));

  $('newKey').addEventListener('click', async () => {
    const pw = $('unlockForm').password.value; $('unlockMsg').textContent = '';
    if (pw.length < 10) { $('unlockMsg').textContent = 'اكتب كلمة مرورك الحالية فوق أول'; return; }
    if (!confirm('ينشئ مفتاح تشفير جديد بكلمة مرورك الحالية. عملاؤك القدامى يرجعون يطلعون لك بعد ما يفتح صاحب الأداة لوحته. متأكد؟')) return;
    try { const k = await HKCrypto.newKeyring(pw); await api('keyring?user_id=eq.' + UID, { method: 'PATCH', body: JSON.stringify({ ...k.row, updated_at: new Date().toISOString() }) }); PRIV = k.priv; $('unlockForm').reset(); show('app'); load(); }
    catch (err) { $('unlockMsg').textContent = err.message; }
  });
  $('unlockForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('unlockMsg').textContent = '';
    try { await keys(e.target.password.value); e.target.reset(); show('app'); load(); } catch (_) { $('unlockMsg').textContent = 'كلمة المرور غلط'; }
  });

  // ------------------------------------------------------------ theme (saved to the account)
  const COLORS = ['#ffd43b', '#ff8787', '#69db7c', '#74c0fc', '#b197fc', '#ffa94d', '#63e6be', '#f783ac'];
  let THEME = {};
  function applyTheme(t) {
    THEME = Object.assign({ color: COLORS[0], mode: 'auto', size: 'm', corners: 'round', density: 'cozy', first: 'money' }, t || {});
    const R = document.documentElement;
    R.style.setProperty('--acc', COLORS.includes(THEME.color) ? THEME.color : COLORS[0]);
    if (THEME.mode === 'auto') R.removeAttribute('data-mode'); else R.setAttribute('data-mode', THEME.mode === 'dark' ? 'dark' : 'light');
    R.style.setProperty('--fs', { s: '13px', m: '15px', l: '18px' }[THEME.size] || '15px');
    R.style.setProperty('--rad', THEME.corners === 'sharp' ? '4px' : '18px');
    R.style.setProperty('--pad', THEME.density === 'compact' ? '10px' : '16px');
    $('swatches').innerHTML = COLORS.map((c) => `<button type="button" data-c="${c}" class="${c === THEME.color ? 'on' : ''}" aria-label="${c}"></button>`).join('');
    $('swatches').querySelectorAll('button').forEach((b) => { b.style.background = b.dataset.c; });
    document.querySelectorAll('#themePanel .seg').forEach((g) => g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', THEME[g.dataset.key] === b.dataset.v)));
  }
  let saveT = null;
  function setTheme(k, v) { THEME[k] = v; applyTheme(THEME); clearTimeout(saveT); saveT = setTimeout(() => rpc('aff_set_theme', { p_theme: THEME }).then(() => { $('themeMsg').textContent = 'انحفظ ✓'; }).catch(() => { $('themeMsg').textContent = 'ما انحفظ، جرّب مرة ثانية'; }), 500); }
  $('swatches').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTheme('color', b.dataset.c); });
  document.querySelectorAll('#themePanel .seg').forEach((g) => g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTheme(g.dataset.key, b.dataset.v); }));
  $('themeBtn').addEventListener('click', () => { $('themePanel').hidden = !$('themePanel').hidden; });

  // ------------------------------------------------------------ data (refreshes every 30 s)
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
    const days = +$('range').value;
    try {
      const [st, leads, sales, pays] = await Promise.all([rpc('aff_stats', { p_days: days }), rpc('aff_leads', { p_days: days }), rpc('aff_sales', { p_days: days }), rpc('aff_payouts').catch(() => [])]);
      for (const l of leads) { const d = PRIV && l.enc && await HKCrypto.open(l.enc, UID, PRIV); l.email = d ? d.email : '🔒'; l.phone = d ? d.phone : ''; }
      for (const x of sales) { const d = PRIV && x.enc && await HKCrypto.open(x.enc, UID, PRIV); x.email = d ? d.email : ''; }
      render(st, leads, sales, pays || []); loadDeal(); $('live').classList.remove('off'); $('live').textContent = '● مباشر · ' + new Date().toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { console.error(e); $('live').classList.add('off'); $('live').textContent = '● متوقف'; }
  }
  $('range').addEventListener('change', load);
  // the deal of each code: views (SAR per 1000, capped) or commission (% for a period), and the marketer's own access
  const sar = (h) => (Number(h || 0) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ر.س';
  const day = (d) => (d ? String(d).slice(0, 10) : '');
  async function loadDeal() {
    let deals = []; try { deals = await rpc('aff_deal'); } catch (_) { return; }
    $('dealCard').hidden = !deals.length;
    $('deal').innerHTML = deals.map((d) => {
      const views = `<b>عرض المشاهدات:</b> ${sar(d.rate)} لكل 1000 مشاهدة، والحد ${sar(d.cap)}${d.cap_step ? '، ويزيد ' + sar(d.cap_step) + ' مع كل بيعة من كودك' : ''}. وتاخذ ${d.views_access_videos} فيديو تستخدمها.`;
      const com = `<b>عرض العمولة:</b> ${+d.pct}% من مبيعات كودك لمدة ${d.deal_months || d.commission_access_months || 3} أشهر، ووصول لامحدود للأداة ${d.commission_access_months} أشهر.`;
      if (d.options) return `<div class="sec-row"><div><b dir="ltr">${esc(d.code)}</b><span class="small">اختر عرضك (مرة وحدة بس، وما يتغيّر بعدها):</span>
        <p>${views}</p><p>${com}</p></div><div><button class="btn" type="button" data-pick="views" data-code="${esc(d.code)}">أختار المشاهدات</button> <button class="btn" type="button" data-pick="commission" data-code="${esc(d.code)}">أختار العمولة</button></div></div>`;
      const body = d.kind === 'views'
        ? `${views}<br>مشاهداتك المسجّلة: <b>${Number(d.views_count).toLocaleString('en-US')}</b> = ${sar(d.earned_halalas)} · الحد الحالي ${sar(d.cap_halalas)} · مستحق لك <b>${sar(d.owed_halalas)}</b> · وصلك ${sar(d.paid_halalas)}`
        : d.kind === 'commission' ? `<b>عمولة:</b> ${+d.pct}% من مبيعات كودك${d.deal_end ? ' من ' + day(d.deal_start) + ' إلى ' + day(d.deal_end) : ''}.` : '';
      return body ? `<div class="sec-row"><div><b dir="ltr">${esc(d.code)}</b><span class="small">${body}</span>${d.access_granted_at ? '<span class="small">✓ وصولك للأداة انعطى ' + day(d.access_granted_at) + '</span>' : ''}</div></div>` : '';
    }).join('');
  }
  $('deal').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const name = b.dataset.pick === 'views' ? 'عرض المشاهدات' : 'عرض العمولة';
    if (!confirm('تختار ' + name + '؟ ما تقدر تغيّره بعدين.')) return;
    $('dealMsg').textContent = '';
    try { const r = await rpc('aff_choose_deal', { p_code: b.dataset.code, p_kind: b.dataset.pick });
      $('dealMsg').textContent = r && r.ok ? '✓ تم. ' + (r.videos ? 'انضاف لحسابك في التطبيق ' + r.videos + ' فيديو.' : 'حسابك في التطبيق صار لامحدود إلى ' + day(r.until) + '.') : '✓ تم الاختيار. وصولك للأداة يجهّزه صاحب الأداة' + (r && r.reason === 'no_account' ? ' بعد ما تسجّل دخول في التطبيق بنفس إيميلك.' : '.');
      loadDeal(); }
    catch (err) { $('dealMsg').textContent = err.message; }
  });
  setInterval(() => { if (!document.hidden && !$('app').hidden) load(); }, 30000);

  function render(st, leads, sales, pays) {
    $('hello').textContent = 'أهلاً ' + (ME.name || '');
    // subscribers you brought pay every month, and you earn your % on every payment, not only the first
    const kpi = [['عمولتك', money(st.commission_cents), true], ['مبيعات', fmt(st.sales)], ['زوار', fmt(st.visitors)], ['عملاء محتملين', fmt(st.leads)],
      ['متوسط الوقت', mins(st.avg_sec)], ['تحويل', st.visitors ? ((st.sales / st.visitors) * 100).toFixed(1) + '%' : '0%']];
    $('kpis').innerHTML = kpi.map(([l, v, big]) => `<div class="kpi ${big ? 'big' : ''}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
    const typeName = (k) => ((TYPES.find((t) => t.key === (LEGACY[k] || k)) || {}).name) || 'الافتراضي';
    $('byCode').innerHTML = '<tr><th>رابطك</th><th>النوع اللي يشوفه زوارك</th><th>عمولتك عن كل بيعة</th><th>زوار</th><th>مبيعات</th><th>عمولتك</th></tr>' + st.by_code.map((c) => {
      const me = ME.codes.find((x) => x.code === c.code) || {}; const link = inviteBase + '?ref=' + c.code;
      return `<tr><td dir="ltr"><button class="link copy" data-link="${esc(link)}">${esc(link.replace(/^https?:\/\//, ''))} 📋</button></td><td>${esc(typeName(me.type))}</td><td>${esc(c.kind === 'fixed' ? '$' + (Number(c.fixed_cents || 0) / 100) + ' لكل بيعة' : c.kind === 'no_commission' ? '—' : +c.pct + '%')}</td><td>${fmt(c.visitors)}</td><td>${fmt(c.sales)}</td><td>${money(c.commission_cents)}</td></tr>`;
    }).join('');
    const kindName = () => 'شراء حكاية تون';
    $('sales').innerHTML = '<tr><th>التاريخ</th><th>العميل</th><th>النوع</th><th>المبلغ</th><th>عمولتك</th></tr>' + (sales.map((x) =>
      `<tr class="${x.refunded || x.kind === 'trial' ? 'muted' : ''}"><td>${esc(new Date(x.created_at).toLocaleString('ar'))}</td><td dir="ltr">${esc(x.email || '—')}</td><td>${esc(kindName(x))}</td><td>${money(x.price_cents)}${x.refunded ? ' (مسترجع)' : ''}</td><td>${x.refunded ? '—' : money(x.commission_cents)}</td></tr>`).join('') || '<tr><td colspan="5" class="small">ما فيه مبيعات بهذي الفترة للحين</td></tr>');
    const due = Number(st.commission_cents || 0), paid = pays.filter((p) => p.currency !== 'SAR').reduce((n, p) => n + Number(p.amount_cents || 0), 0);
    $('payKpis').innerHTML = [['عمولتك المستحقة', money(due), true], ['وصلك', money(paid)], ['الباقي لك', money(Math.max(0, due - paid))]]
      .map(([l, v, big]) => `<div class="kpi ${big ? 'big' : ''}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
    $('payouts').innerHTML = '<tr><th>التاريخ</th><th>الكود</th><th>المبلغ</th><th>الطريقة</th></tr>' + (pays.map((p) =>
      `<tr><td>${esc(p.paid_at)}</td><td class="code">${esc(p.ref)}</td><td>${p.currency === 'SAR' ? sar(p.amount_cents) : money(p.amount_cents)}</td><td>${esc(p.method || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="small">ما فيه دفعات مسجّلة للحين.</td></tr>');
    const com = (c) => c.kind === 'fixed' ? money(c.fixed_cents) + ' عن كل بيعة' : c.kind === 'no_commission' ? 'بدون عمولة' : (+c.pct || 0) + '% من كل بيعة';
    const linkOf = (c) => inviteBase + '?ref=' + c.code;
    $('homeLinks').innerHTML = ME.codes.map((c) => `<div class="sec-row"><div><b dir="ltr">${esc(linkOf(c).replace(/^https?:\/\//, ''))}</b><span class="small">${esc(com(c))} · ${fmt(c.free_videos ?? 3)} فيديو مجاني للعميل${c.discount ? ' · خصم على الشراء' : ''}</span></div><button class="btn sm copy" type="button" data-link="${esc(linkOf(c))}">📋 نسخ</button></div>`).join('');
    $('codeTiles').innerHTML = ME.codes.map((c) => `<div class="tile"><div class="tile-h"><div class="tile-ic">🎟️</div><div><b dir="ltr">${esc(c.code)}</b><span class="small">${c.active ? 'شغّال' : 'موقوف'}</span></div></div>
      <div class="chips"><span class="chip ok">🎬 ${fmt(c.free_videos ?? 3)} فيديو مجاني</span>${c.discount ? '<span class="chip import">خصم على الشراء</span>' : ''}${c.auto_attach !== false ? '<span class="chip mcp">⚡ يتفعّل تلقائياً</span>' : ''}${c.is_promo ? '<span class="chip api">🎁 كود عرض</span>' : ''}</div>
      <p><b>عمولتك:</b> ${esc(com(c))}</p><p class="small"><b>النوع اللي يفتح للعميل:</b> ${esc(typeName(c.type))}</p>
      <div class="tile-f"><span dir="ltr">${esc(linkOf(c).replace(/^https?:\/\//, ''))}</span><button class="link copy" type="button" data-link="${esc(linkOf(c))}">📋 نسخ</button></div></div>`).join('');
    const first = ME.codes[0] ? ME.codes[0].code : '';
    $('linkTiles').innerHTML = [['🎬', 'التطبيق', 'اللي يفتحه العميل ويصنع فيه', inviteBase + (first ? '?ref=' + first : '')],
      ['🌐', 'صفحة التعريف', 'تشرح الأداة بالتفصيل، ومعها كودك', siteBase + (first ? '?ref=' + first : '')],
      ['🤝', 'شروط المسوّقين', 'العمولة والممنوع والإفصاح', 'https://hikaya.yusefai.com/affiliates'],
      ['📜', 'الشروط والاسترجاع', 'اللي يوافق عليه العميل', 'https://hikaya.yusefai.com/terms'],
      ['✉️', 'الدعم', 'yusefai855@gmail.com', 'mailto:yusefai855@gmail.com']]
      .map(([ic, n, d, u]) => `<a class="tile tile-link" href="${esc(u)}" target="_blank" rel="noopener"><div class="tile-h"><div class="tile-ic">${ic}</div><div><b>${esc(n)}</b><span class="small">${esc(d)}</span></div></div></a>`).join('');
    // daily visitors
    const days = Math.min(+$('range').value, 30); const map = new Map(st.daily.map((d) => [d.d, d.v])); const arr = [];
    for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); arr.push([d, map.get(d) || 0]); }
    const mx = Math.max(1, ...arr.map((a) => a[1]));
    $('daily').innerHTML = arr.map(([d, v]) => `<span data-h="${(v / mx) * 100}" title="${esc(d)}: ${v}"><i>${v || ''}</i></span>`).join('');
    $('daily').querySelectorAll('span').forEach((el) => { el.style.height = Math.max(2, +el.dataset.h) + '%'; });
    const f = st.funnel || []; const top = Math.max(1, f[0] || 0);
    $('funnel').innerHTML = f.map((n, i) => `<div class="step"><span class="lbl">${esc(STAGES[i + 1])}</span><span class="track"><span data-w="${(n / top) * 100}"></span></span><span class="num">${fmt(n)}</span></div>`).join('');
    $('funnel').querySelectorAll('[data-w]').forEach((el) => { el.style.width = Math.max(0, Math.min(100, +el.dataset.w)) + '%'; });
    $('leads').innerHTML = '<tr><th>الإيميل</th><th>الجوال</th><th>وصل لـ</th><th>وقته بالصفحة</th><th>الرابط</th><th>التاريخ</th></tr>' + (leads.map((l) =>
      `<tr><td dir="ltr">${esc(l.email)}</td><td dir="ltr">${l.phone ? `<a href="https://wa.me/${esc(String(l.phone).replace(/\D/g, ''))}" target="_blank" rel="noopener noreferrer">${esc(l.phone)}</a>` : ''}</td>
        <td>${l.bought ? '<span class="tag bought">اشترى ✅</span>' : esc(STAGES[Math.min(7, l.stage || 5)])}</td><td>${esc(mins(l.total_sec))}</td><td class="code">${esc(l.ref)}</td><td>${esc(new Date(l.created_at).toLocaleDateString('ar'))}</td></tr>`).join('') || '<tr><td colspan="6" class="small">ما فيه عملاء بهذي الفترة للحين</td></tr>');
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('button.copy'); if (b) navigator.clipboard.writeText(b.dataset.link).then(() => { const t = b.textContent; b.textContent = 'تم النسخ ✓'; setTimeout(() => { b.textContent = t; }, 1500); }); });

  // back from the confirmation email: the session is in the address hash
  const hh = new URLSearchParams(location.hash.slice(1));
  if (hh.get('access_token')) {
    let meta = {}; try { meta = JSON.parse(atob(hh.get('access_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_metadata || {}; } catch (_) {}
    save({ at: hh.get('access_token'), rt: hh.get('refresh_token'), exp: Date.now() + (+hh.get('expires_in') || 3600) * 1000 - 60000, meta });
    history.replaceState(null, '', location.pathname);
  }
  const recovering = HKRecover({ API, KEY, redirect: location.origin + location.pathname, forgotBtn: $('forgot'), emailField: $('loginForm').email, msg: $('loginMsg'), resetSection: $('reset'),
    onDone: async (tok, pw) => { keep(tok); await enter(pw); } });
  if (recovering) show('reset');
  else if (DEV.get()) (async () => {
    const d = DEV.get(); if (!sess) save(d.sess);
    if (uidOf(sess.at) === d.uid) PRIV = await DEV.key(d.uid);
    if (!PRIV) DEV.clear();
    await enter();
  })().catch(() => { DEV.clear(); save(null); show('login'); });
  else if (sess) enter().catch(() => { save(null); show('login'); }); else show('login');
})();
