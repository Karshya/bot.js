const { Bot, InlineKeyboard } = require('grammy');
const fs = require('fs'), path = require('path');
const bot = new Bot(process.env.BOT_TOKEN || 'YOUR_BOT_TOKEN_HERE');
const ADMIN = 'mr_karshya';
const UF = path.join(__dirname, 'users.json'), TF = path.join(__dirname, 'transfers.json'), AF = path.join(__dirname, 'admin.json');
const EMPTY = { inline_keyboard: [] };
const PAD = '⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀';
const FULL = '⠀'.repeat(50); // forces full bubble width in FA & EN
const wide = t => PAD + t + PAD;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const MAX_E = 100, REGEN = 45000;

const rj = (f, fb) => { try { if (!fs.existsSync(f)) return fb; const x = fs.readFileSync(f, 'utf8'); return x.trim() ? JSON.parse(x) : fb; } catch { return fb; } };
const wjSync = (f, d) => { try { fs.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2)); fs.renameSync(f + '.tmp', f); } catch (e) { console.error(`[SAVE SYNC] ${f}: ${e.message}`); } };

let users = rj(UF, {}), transfers = rj(TF, []), adminInfo = rj(AF, { chatId: null, userId: null });
if (!fs.existsSync(UF)) wjSync(UF, users);
if (!fs.existsSync(TF)) wjSync(TF, transfers);
if (!fs.existsSync(AF)) wjSync(AF, adminInfo);

// Async debounced saves (fast on PRoot)
let tU = null, tT = null, tA = null;
async function wjAsync(f, data) {
  try {
    await fs.promises.writeFile(f + '.tmp', JSON.stringify(data, null, 2));
    await fs.promises.rename(f + '.tmp', f);
  } catch (e) { console.error(`[SAVE ASYNC] ${f}: ${e.message}`); }
}
function sU() {
  if (tU) return;
  tU = setTimeout(() => { tU = null; wjAsync(UF, users); }, 80);
}
function sT() {
  if (tT) return;
  tT = setTimeout(() => { tT = null; wjAsync(TF, transfers); }, 80);
}
function sA() {
  if (tA) return;
  tA = setTimeout(() => { tA = null; wjAsync(AF, adminInfo); }, 80);
}
async function sU_now() { if (tU) { clearTimeout(tU); tU = null; } await wjAsync(UF, users); }
async function sT_now() { if (tT) { clearTimeout(tT); tT = null; } await wjAsync(TF, transfers); }

const state = {};

const log = (a, c, x = '') => {
  const id = c?.from?.id || '-';
  const u = c?.from?.username ? '@' + c.from.username : (c?.from?.first_name || '?');
  console.log(`[${new Date().toISOString()}] [${a}] user=${id} (${u})${x ? ' | ' + x : ''}`);
};

const gu = id => {
  const u = users[id] ||= {};
  if (u.lang === undefined) u.lang = null;
  if (u.balance === undefined) u.balance = 0;
  if (u.energy === undefined) u.energy = MAX_E;
  if (!u.lastEnergy) u.lastEnergy = Date.now();
  if (u.robloxName === undefined) u.robloxName = '';
  if (u.robloxUsername === undefined) u.robloxUsername = '';
  if (u.tgUsername === undefined) u.tgUsername = '';
  if (!Array.isArray(u.history)) u.history = [];
  if (u.lastMenuId === undefined) u.lastMenuId = null;
  return u;
};

function updE(u) {
  const now = Date.now();
  if (u.energy >= MAX_E) { u.energy = MAX_E; u.lastEnergy = now; return; }
  const el = now - u.lastEnergy;
  if (el >= REGEN) {
    const g = Math.floor(el / REGEN);
    u.energy = Math.min(MAX_E, u.energy + g);
    u.lastEnergy = u.energy >= MAX_E ? now : (now - (el % REGEN));
  }
}
function nextEText(u, lang) {
  updE(u);
  if (u.energy >= MAX_E) return lang === 'fa' ? `⚡ انرژی پر است (${MAX_E}/${MAX_E})` : `⚡ Energy full (${MAX_E}/${MAX_E})`;
  const rem = Math.max(0, Math.ceil((REGEN - (Date.now() - u.lastEnergy)) / 1000));
  const m = Math.floor(rem / 60), s = rem % 60;
  return lang === 'fa'
    ? `⏳ انرژی بعدی تا ${m > 0 ? m + ' دقیقه و ' : ''}${s} ثانیه دیگر`
    : `⏳ Next energy in ${m > 0 ? m + 'm ' : ''}${s}s`;
}

const isAdm = c => !!(c.from?.username && c.from.username.toLowerCase() === ADMIN.toLowerCase());
const vN = s => { const v = String(s || '').trim(); return v.length >= 1 && v.length <= 50 ? v : null; };
const vU = s => { const v = String(s || '').trim(); return /^[A-Za-z0-9_]{3,20}$/.test(v) ? v : null; };
const ack = (c, o) => { c.answerCallbackQuery(o).catch(() => {}); };

const tR = async (c, t, o = {}, ms = 10000) => {
  try { const m = await c.reply(t, o); setTimeout(() => c.api.deleteMessage(c.chat.id, m.message_id).catch(() => {}), ms); return m; }
  catch (e) { console.error(`[TEMP REPLY] ${e.message}`); return null; }
};
const tE = async (c, id, t, o = {}, ms = 10000) => {
  if (!id) return tR(c, t, o, ms);
  try { await c.api.editMessageText(c.chat.id, id, t, { reply_markup: EMPTY, ...o }); setTimeout(() => c.api.deleteMessage(c.chat.id, id).catch(() => {}), ms); }
  catch { return tR(c, t, o, ms); }
};

const S = {
  fa: {
    cl: `🌐 لطفاً زبان ربات را انتخاب کنید:\n${FULL}`,
    fB: wide('🇮🇷 فارسی'), eB: wide('🇬🇧 English'),
    etitle: '💰 کسب روباکس',
    elabel: 'انرژی', bal: 'موجودی', cur: 'روبا‌کس',
    edesc: `با هر بار زدن دکمه پایین بین 0.05 تا 0.07 روباکس می‌گیری.\nهر 45 ثانیه 1 انرژی به حسابت اضافه می‌شود (تا سقف 100).`,
    bg: wide('💰 کسب روباکس'), bh: '📜 تاریخچه', bp: '👤 پروفایل', bt: '💸 واریز',
    br: '👤 ثبت اکانت', bc: '🌐 تغییر زبان',
    back: '🔙 بازگشت',
    gr: a => `✅ شما ${a} روباکس گرفتید!`,
    noEn: m => `⏳ انرژی تمام شد! تا شارژ بعدی: ${m}`,
    an: `👤 لطفاً اسم اکانت روبلاکس خود را وارد کنید:\n${FULL}`,
    au: `🔹 لطفاً یوزرنیم اکانت روبلاکس خود را وارد کنید:\n${FULL}`,
    rs: '✅ اطلاعات اکانت روبلاکس شما ذخیره شد.',
    nr: `❌ ابتدا از منو، اکانت روبلاکس خود را ثبت کنید.\n${FULL}`,
    ne: b => `❌ حداقل 25 روباکس برای انتقال لازم است.\nموجودی شما: ${b.toFixed(2)} روباکس\n${FULL}`,
    to: `✅ درخواست انتقال 25 روباکس ثبت شد و به ادمین اطلاع داده شد.\n${FULL}`,
    se: `❌ خطا در ذخیره اطلاعات.\n${FULL}`,
    in: `❌ اسم نامعتبر است (۱ تا ۵۰ کاراکتر). دوباره وارد کنید:\n${FULL}`,
    iu: `❌ یوزرنیم نامعتبر است (۳ تا ۲۰ کاراکتر، حروف/عدد/_). دوباره وارد کنید:\n${FULL}`,
    id: `❌ آیدی عددی نامعتبر است.\n${FULL}`,
    cn: wide('❌ انصراف'), cd2: '❌ عملیات لغو شد.',
    ac: '⛔ ادمین نمی‌تواند از این بخش استفاده کند.',
    ap: `👑 پنل مدیریت — یک گزینه را انتخاب کنید:\n${FULL}`,
    au2: wide('📋 لیست کاربران'), at: wide('💸 درخواست‌های انتقال'), acList: wide('📦 واریزهای انجام‌شده'),
    bB: wide('📢 ارسال پیام همگانی'), bS: wide('✉️ ارسال پیام به یک کاربر'),
    bSt: '📊 وضعیت ربات',
    nt: `📭 درخواست انتقالی وجود ندارد.\n${FULL}`, nc: `📭 واریزی انجام‌شده‌ای وجود ندارد.\n${FULL}`, nu: `📭 کاربری ثبت نشده.\n${FULL}`,
    nh: `📭 تاریخچه خالی است.\n${FULL}`,
    db: n => wide(`✅ انجام شد: ${n}`), dm: '✅ انجام شد.',
    uh: n => `📋 کاربران (${n} نفر):`,
    ph: u => `👤 پروفایل شما:\n\n🆔 آیدی تلگرام: ${u.id}\n💵 موجودی: ${u.balance.toFixed(2)} روباکس\n⚡ انرژی: ${u.energy}/${MAX_E}\n🎮 اسم روبلاکس: ${u.robloxName || 'ثبت نشده'}\n🔹 یوزر روبلاکس: ${u.robloxUsername || 'ثبت نشده'}\n${FULL}`,
    hi: h => `${h.type === 'claim' ? '🎁 دریافت' : '💸 انتقال'} | ${h.amt} | ${h.date}`,
    ti: r => `💸 درخواست #${r.id}\n👤 ${r.tgUsername} (ID: ${r.userId})\n🎮 ${r.robloxName} | ${r.robloxUsername}\n💰 ${r.amount} Robux\n🕒 ${r.date}\n${FULL}`,
    ci: r => `✅ انجام‌شده #${r.id}\n👤 ${r.tgUsername} (ID: ${r.userId})\n🎮 ${r.robloxName} | ${r.robloxUsername}\n💰 ${r.amount} Robux\n🕒 ${r.date}\n${FULL}`,
    nt2: r => `💸 <b>درخواست انتقال جدید</b>\n👤 کاربر: ${r.tgUsername} (ID: <code>${r.userId}</code>)\n🎮 اسم: ${r.robloxName}\n🔹 یوزر روبلاکس: <code>${r.robloxUsername}</code>\n💰 مبلغ: ${r.amount} روباکس\n${FULL}`,
    dt: n => `✅ انتقال به ${n} انجام شد.\n${FULL}`,
    st: (u, p) => `📊 وضعیت ربات:\n👥 کاربران: ${u}\n💸 در انتظار: ${p}\n${FULL}`,
    bA: `📢 متن پیام همگانی را وارد کنید:\n${FULL}`,
    sA: `✉️ آیدی عددی تلگرام کاربر را وارد کنید:\n${FULL}`,
    sM: u => `✉️ متن پیام برای کاربر ${u} را وارد کنید:\n${FULL}`,
    bS2: n => `⏳ ارسال به ${n} کاربر...\n${FULL}`,
    bD: (o, f) => `✅ ارسال همگانی تمام شد.\nموفق: ${o} | ناموفق: ${f}\n${FULL}`,
    sD: o => o ? `✅ ارسال شد.\n${FULL}` : `❌ ارسال ناموفق بود.\n${FULL}`
  },
  en: {
    cl: `🌐 Please select bot language:\n${FULL}`,
    fB: wide('🇮🇷 فارسی'), eB: wide('🇬🇧 English'),
    etitle: '💰 Get Robux',
    elabel: 'Energy', bal: 'Balance', cur: 'Robux',
    edesc: `Each tap gives random 0.05 to 0.07 Robux.\n1 energy regenerates every 45 seconds (max 100).`,
    bg: wide('💰 Get Robux'), bh: '📜 History', bp: '👤 Profile', bt: '💸 Transfer',
    br: '👤 Register Account', bc: '🌐 Change Language',
    back: '🔙 Back',
    gr: a => `✅ You got ${a} Robux!`,
    noEn: m => `⏳ Out of energy! Next in: ${m}`,
    an: `👤 Enter Roblox display name:\n${FULL}`,
    au: `🔹 Enter Roblox username:\n${FULL}`,
    rs: '✅ Roblox account saved.',
    nr: `❌ Register your Roblox account first.\n${FULL}`,
    ne: b => `❌ Minimum 25 Robux required.\nBalance: ${b.toFixed(2)}\n${FULL}`,
    to: `✅ Transfer request for 25 Robux sent to admin.\n${FULL}`,
    se: `❌ Save error.\n${FULL}`,
    in: `❌ Invalid name (1-50 chars). Try again:\n${FULL}`,
    iu: `❌ Invalid username (3-20 chars, A-Z/0-9/_). Try again:\n${FULL}`,
    id: `❌ Invalid numeric ID.\n${FULL}`,
    cn: wide('❌ Cancel'), cd2: '❌ Cancelled.',
    ac: '⛔ Admin cannot use this.',
    ap: `👑 Admin Panel:\n${FULL}`,
    au2: wide('📋 Users List'), at: wide('💸 Transfer Requests'), acList: wide('📦 Completed Transfers'),
    bB: wide('📢 Broadcast'), bS: wide('✉️ Message User'),
    bSt: '📊 Bot Status',
    nt: `📭 No transfer requests.\n${FULL}`, nc: `📭 No completed transfers.\n${FULL}`, nu: `📭 No users.\n${FULL}`,
    nh: `📭 History empty.\n${FULL}`,
    db: n => wide(`✅ Done: ${n}`), dm: '✅ Done.',
    uh: n => `📋 Users (${n}):`,
    ph: u => `👤 Profile:\n\n🆔 Telegram ID: ${u.id}\n💵 Balance: ${u.balance.toFixed(2)} Robux\n⚡ Energy: ${u.energy}/${MAX_E}\n🎮 Roblox Name: ${u.robloxName || 'not set'}\n🔹 Roblox User: ${u.robloxUsername || 'not set'}\n${FULL}`,
    hi: h => `${h.type === 'claim' ? '🎁 Claim' : '💸 Transfer'} | ${h.amt} | ${h.date}`,
    ti: r => `💸 Request #${r.id}\n👤 ${r.tgUsername} (ID: ${r.userId})\n🎮 ${r.robloxName} | ${r.robloxUsername}\n💰 ${r.amount} Robux\n🕒 ${r.date}\n${FULL}`,
    ci: r => `✅ Completed #${r.id}\n👤 ${r.tgUsername} (ID: ${r.userId})\n🎮 ${r.robloxName} | ${r.robloxUsername}\n💰 ${r.amount} Robux\n🕒 ${r.date}\n${FULL}`,
    nt2: r => `💸 <b>New transfer</b>\n👤 ${r.tgUsername} (ID: <code>${r.userId}</code>)\n🎮 ${r.robloxName}\n🔹 <code>${r.robloxUsername}</code>\n💰 ${r.amount} Robux\n${FULL}`,
    dt: n => `✅ Transfer to ${n} done.\n${FULL}`,
    st: (u, p) => `📊 Status:\n👥 Users: ${u}\n💸 Pending: ${p}\n${FULL}`,
    bA: `📢 Enter broadcast text:\n${FULL}`,
    sA: `✉️ Enter target Telegram ID:\n${FULL}`,
    sM: u => `✉️ Enter message for user ${u}:\n${FULL}`,
    bS2: n => `⏳ Sending to ${n} users...\n${FULL}`,
    bD: (o, f) => `✅ Broadcast done.\nOK: ${o} | Fail: ${f}\n${FULL}`,
    sD: o => o ? `✅ Sent.\n${FULL}` : `❌ Failed to send.\n${FULL}`
  }
};

const L = c => S[gu(c.from.id).lang || 'fa'];
const lkB = () => new InlineKeyboard().text(S.fa.fB, 'set_lang_fa').row().text(S.en.eB, 'set_lang_en');
const mkB = t => new InlineKeyboard()
  .text(t.bg, 'get_robux').row()
  .text(t.bh, 'history').text(t.bp, 'profile').text(t.bt, 'transfer_robux').row()
  .text(t.br, 'register_account').text(t.bc, 'change_lang');
const akB = t => new InlineKeyboard()
  .text(t.au2, 'admin_users').row()
  .text(t.at, 'admin_transfers').row()
  .text(t.acList, 'admin_completed').row()
  .text(t.bB, 'admin_broadcast').row()
  .text(t.bS, 'admin_msg_single').row()
  .text(t.bSt, 'admin_status').text(t.bc, 'change_lang');
const bkK = t => new InlineKeyboard().text(t.back, 'back_menu');

function menuText(u, lang) {
  updE(u);
  const t = S[lang || 'fa'];
  return `${t.etitle}\n\n⚡ ${t.elabel}: ${u.energy}/${MAX_E}\n${nextEText(u, lang || 'fa')}\n💵 ${t.bal}: ${u.balance.toFixed(2)} ${t.cur}\n\n${t.edesc}\n${FULL}`;
}

async function sendMenu(c, editId = null) {
  const u = gu(c.from.id);
  const t = L(c);
  const txt = menuText(u, u.lang || 'fa');
  if (editId) {
    try {
      await c.api.editMessageText(c.chat.id, editId, txt, { reply_markup: mkB(t) });
      u.lastMenuId = editId;
      return;
    } catch {}
  }
  if (u.lastMenuId && u.lastMenuId !== editId) {
    c.api.deleteMessage(c.chat.id, u.lastMenuId).catch(() => {});
  }
  const m = await c.reply(txt, { reply_markup: mkB(t) });
  u.lastMenuId = m.message_id;
}

async function sendAdminPanel(c, editId = null) {
  const u = gu(c.from.id);
  const t = L(c);
  const txt = t.ap;
  if (editId) {
    try {
      await c.api.editMessageText(c.chat.id, editId, txt, { reply_markup: akB(t) });
      u.lastMenuId = editId;
      return;
    } catch {}
  }
  if (u.lastMenuId && u.lastMenuId !== editId) {
    c.api.deleteMessage(c.chat.id, u.lastMenuId).catch(() => {});
  }
  const m = await c.reply(txt, { reply_markup: akB(t) });
  u.lastMenuId = m.message_id;
}

bot.command('start', async c => {
  const id = c.from.id, u = gu(id);
  u.tgUsername = c.from.username ? '@' + c.from.username : '';
  sU();
  c.deleteMessage().catch(() => {});

  if (isAdm(c)) {
    adminInfo.chatId = c.chat.id; adminInfo.userId = id;
    sA();
    log('ADMIN_CONNECT', c, `chatId=${adminInfo.chatId}`);
    await sendAdminPanel(c);
    return;
  }

  log('START', c);
  if (!u.lang) {
    if (u.lastMenuId) { c.api.deleteMessage(c.chat.id, u.lastMenuId).catch(() => {}); u.lastMenuId = null; }
    const m = await c.reply(S.fa.cl, { reply_markup: lkB() });
    u.lastMenuId = m.message_id;
    return;
  }
  await sendMenu(c);
});

bot.command('status', async c => {
  if (!isAdm(c)) return;
  const t = L(c), tu = Object.keys(users).length, p = transfers.filter(x => x.status === 'pending').length;
  log('ADMIN_STATUS', c, `users=${tu} pending=${p}`);
  try { await c.reply(t.st(tu, p)); } catch {}
});

bot.on('callback_query:data', async c => {
  const d = c.callbackQuery.data, id = c.from.id, u = gu(id);
  const mid = c.callbackQuery?.message?.message_id;

  if (d === 'set_lang_fa' || d === 'set_lang_en') {
    u.lang = d.endsWith('fa') ? 'fa' : 'en';
    sU();
    ack(c);
    log('LANG_SET', c, `lang=${u.lang}`);
    if (isAdm(c)) return sendAdminPanel(c, mid);
    return sendMenu(c, mid);
  }

  if (d === 'change_lang') {
    ack(c);
    const t = L(c);
    try { await c.editMessageText(t.cl, { reply_markup: lkB() }); } catch {}
    return;
  }

  if (d === 'back_menu') {
    ack(c);
    if (isAdm(c)) return sendAdminPanel(c, mid);
    return sendMenu(c, mid);
  }

  if (d === 'admin_status') {
    if (!isAdm(c)) { ack(c, { text: '⛔' }); return; }
    ack(c);
    const t = L(c), tu = Object.keys(users).length, p = transfers.filter(x => x.status === 'pending').length;
    log('ADMIN_STATUS', c, `users=${tu} pending=${p}`);
    try { await c.reply(t.st(tu, p)); } catch {}
    return;
  }

  if (d === 'get_robux') {
    const t = L(c);
    if (isAdm(c)) { ack(c, { text: t.ac, show_alert: true }); return; }
    updE(u);
    if (u.energy < 1) {
      const rem = nextEText(u, u.lang || 'fa');
      log('CLAIM_NO_ENERGY', c, `energy=${u.energy}`);
      ack(c, { text: t.noEn(rem), show_alert: true });
      return sendMenu(c, mid);
    }
    const amt = (Math.floor(Math.random() * 3) + 5) / 100;
    u.energy -= 1;
    u.balance = Number((u.balance + amt).toFixed(2));
    u.history.unshift({ type: 'claim', amt: amt.toFixed(2), date: new Date().toLocaleString('fa-IR') });
    if (u.history.length > 20) u.history.length = 20;
    sU();
    log('CLAIM', c, `+${amt.toFixed(2)} energy=${u.energy} balance=${u.balance.toFixed(2)}`);
    ack(c, { text: t.gr(amt.toFixed(2)) });
    return sendMenu(c, mid);
  }

  if (d === 'profile') {
    ack(c);
    const t = L(c);
    u.id = id;
    const kb = new InlineKeyboard().text(t.br, 'register_account').row().text(t.back, 'back_menu');
    try { await c.editMessageText(t.ph(u), { reply_markup: kb }); } catch {}
    return;
  }

  if (d === 'history') {
    ack(c);
    const t = L(c);
    if (!u.history.length) {
      try { await c.editMessageText(t.nh, { reply_markup: bkK(t) }); } catch {}
      return;
    }
    let txt = t.bh + ':\n\n';
    u.history.slice(0, 15).forEach((h, i) => { txt += `${i + 1}. ${t.hi(h)}\n`; });
    txt += FULL;
    try { await c.editMessageText(txt, { reply_markup: bkK(t) }); } catch {}
    return;
  }

  if (d === 'register_account') {
    const t = L(c);
    if (isAdm(c)) { ack(c, { text: t.ac, show_alert: true }); return; }
    ack(c);
    log('REG_START', c);
    state[id] = { step: 'ask_name', pid: null };
    const kb = new InlineKeyboard().text(t.cn, 'cancel_action');
    const m = await c.reply(t.an, { reply_markup: kb });
    state[id].pid = m.message_id;
    return;
  }

  if (d === 'transfer_robux') {
    const t = L(c);
    if (isAdm(c)) { ack(c, { text: t.ac, show_alert: true }); return; }
    ack(c);
    if (!u.robloxUsername) { log('TRANSFER_NEED_REG', c); await tR(c, t.nr); return; }
    if (u.balance < 25) { log('TRANSFER_LOW_BAL', c, `balance=${u.balance.toFixed(2)}`); await tR(c, t.ne(u.balance)); return; }
    const ob = u.balance;
    const req = { id: Date.now(), userId: id, tgUsername: c.from.username ? '@' + c.from.username : '—', robloxName: u.robloxName, robloxUsername: u.robloxUsername, amount: 25, date: new Date().toLocaleString('fa-IR'), status: 'pending' };
    u.balance = Number((ob - 25).toFixed(2));
    u.history.unshift({ type: 'transfer', amt: '25.00', date: req.date });
    transfers.push(req);
    await sU_now(); await sT_now();
    log('TRANSFER_REQUEST', c, `amount=25 roblox=${u.robloxUsername} balance=${u.balance.toFixed(2)}`);
    if (adminInfo.chatId) {
      const at = S[gu(adminInfo.userId).lang || 'fa'];
      const sf = { id: req.id, userId: id, tgUsername: esc(req.tgUsername), robloxName: esc(u.robloxName), robloxUsername: esc(u.robloxUsername), amount: 25 };
      const kb = new InlineKeyboard().text(wide(`✅ ${u.robloxUsername}`), `admin_done_transfer_${req.id}`);
      bot.api.sendMessage(adminInfo.chatId, at.nt2(sf), { parse_mode: 'HTML', reply_markup: kb }).catch(e => console.error(`[ADMIN NOTIFY] ${e.message}`));
    }
    await tR(c, t.to);
    return sendMenu(c, mid);
  }

  if (d === 'cancel_action') {
    const st = state[id];
    delete state[id];
    const t = L(c);
    log('CANCEL', c, `step=${st?.step || '?'}`);
    ack(c, { text: t.cd2 });
    await tE(c, st?.pid || mid, t.cd2);
    return;
  }

  if (d === 'admin_users') {
    if (!isAdm(c)) { ack(c, { text: '⛔' }); return; }
    ack(c);
    log('ADMIN_USERS', c);
    const t = L(c), ids = Object.keys(users);
    if (!ids.length) { await tR(c, t.nu); return; }
    let txt = `<b>${esc(t.uh(ids.length))}</b>\n\n`;
    ids.forEach((uid, i) => { const x = users[uid]; txt += `${i + 1}. ${esc(x.tgUsername || '—')} | ID: <code>${uid}</code>\n   💰 ${Number(x.balance || 0).toFixed(2)} | ⚡ ${x.energy ?? MAX_E}/100 | 🎮 ${esc(x.robloxUsername || '—')}\n\n`; });
    txt += FULL;
    try { await c.reply(txt, { parse_mode: 'HTML' }); } catch {}
    return;
  }

  if (d === 'admin_transfers') {
    if (!isAdm(c)) { ack(c, { text: '⛔' }); return; }
    ack(c);
    log('ADMIN_TRANSFERS', c);
    const t = L(c);
    const pnd = transfers.filter(x => x.status === 'pending').sort((a, b) => a.id - b.id);
    if (!pnd.length) { await tR(c, t.nt); return; }
    for (const r of pnd) {
      const sf = { id: r.id, userId: r.userId, tgUsername: esc(r.tgUsername), robloxName: esc(r.robloxName), robloxUsername: esc(r.robloxUsername), amount: r.amount, date: r.date };
      const kb = new InlineKeyboard().text(t.db(r.robloxUsername), `admin_done_transfer_${r.id}`);
      try { await c.reply(t.ti(sf), { parse_mode: 'HTML', reply_markup: kb }); } catch {}
      await sleep(60);
    }
    return;
  }

  if (d === 'admin_completed') {
    if (!isAdm(c)) { ack(c, { text: '⛔' }); return; }
    ack(c);
    log('ADMIN_COMPLETED', c);
    const t = L(c);
    const done = transfers.filter(x => x.status === 'done').sort((a, b) => a.id - b.id);
    if (!done.length) { await tR(c, t.nc); return; }
    for (const r of done) {
      const sf = { id: r.id, userId: r.userId, tgUsername: esc(r.tgUsername), robloxName: esc(r.robloxName), robloxUsername: esc(r.robloxUsername), amount: r.amount, date: r.date };
      try { await c.reply(t.ci(sf), { parse_mode: 'HTML' }); } catch {}
      await sleep(60);
    }
    return;
  }

  if (d === 'admin_broadcast') {
    if (!isAdm(c)) { ack(c, { text: '⛔' }); return; }
    ack(c);
    log('ADMIN_BROADCAST_START', c);
    const t = L(c);
    state[id] = { step: 'broadcast', pid: null };
    const kb = new InlineKeyboard().text(t.cn, 'cancel_action');
    const m = await c.reply(t.bA, { reply_markup: kb });
    state[id].pid = m.message_id;
    return;
  }

  if (d === 'admin_msg_single') {
    if (!isAdm(c)) { ack(c, { text: '⛔' }); return; }
    ack(c);
    log('ADMIN_SINGLE_START', c);
    const t = L(c);
    state[id] = { step: 'single_uid', pid: null };
    const kb = new InlineKeyboard().text(t.cn, 'cancel_action');
    const m = await c.reply(t.sA, { reply_markup: kb });
    state[id].pid = m.message_id;
    return;
  }

  if (d.startsWith('admin_done_transfer_')) {
    if (!isAdm(c)) { ack(c, { text: '⛔' }); return; }
    const tid = Number(d.replace('admin_done_transfer_', ''));
    const r = transfers.find(x => x.id === tid), t = L(c);
    if (r) {
      r.status = 'done';
      sT();
      log('ADMIN_TRANSFER_DONE', c, `transfer=${tid} roblox=${r.robloxUsername}`);
    }
    ack(c, { text: t.dm });
    await tE(c, mid, t.dt(esc(r ? r.robloxUsername : '')), { parse_mode: 'HTML' });
    return;
  }
});

bot.on('message:text', async c => {
  const id = c.from.id, txt = c.message.text.trim();
  if (txt.startsWith('/')) return;
  const st = state[id]; if (!st) return;
  const t = L(c), u = gu(id);

  if (st.step === 'ask_name') {
    const v = vN(txt);
    c.api.deleteMessage(c.chat.id, c.message.message_id).catch(() => {});
    const kb = new InlineKeyboard().text(t.cn, 'cancel_action');
    if (!v) { log('REG_INVALID_NAME', c); try { await c.api.editMessageText(c.chat.id, st.pid, `${t.in}\n${FULL}`, { reply_markup: kb }); } catch {} return; }
    u.robloxName = v; st.step = 'ask_user';
    sU();
    log('REG_NAME_SET', c, `name="${v}"`);
    try { await c.api.editMessageText(c.chat.id, st.pid, `👤 ${v}\n\n${t.au}`, { reply_markup: kb }); } catch {}
    return;
  }

  if (st.step === 'ask_user') {
    const v = vU(txt);
    c.api.deleteMessage(c.chat.id, c.message.message_id).catch(() => {});
    const kb = new InlineKeyboard().text(t.cn, 'cancel_action');
    if (!v) { log('REG_INVALID_USER', c); try { await c.api.editMessageText(c.chat.id, st.pid, `👤 ${u.robloxName}\n❌ ${t.iu}\n${FULL}`, { reply_markup: kb }); } catch {} return; }
    u.robloxUsername = v; delete state[id];
    sU();
    log('REG_DONE', c, `name="${u.robloxName}" username="${v}"`);
    await tE(c, st.pid, t.rs);
    return sendMenu(c);
  }

  if (st.step === 'broadcast') {
    c.api.deleteMessage(c.chat.id, c.message.message_id).catch(() => {});
    const ids = Object.keys(users);
    log('ADMIN_BROADCAST_SEND', c, `users=${ids.length}`);
    try { await c.api.editMessageText(c.chat.id, st.pid, t.bS2(ids.length), { reply_markup: EMPTY }); } catch {}
    let ok = 0, f = 0;
    for (const uid of ids) { try { await bot.api.sendMessage(uid, txt); ok++; } catch { f++; } await sleep(40); }
    log('ADMIN_BROADCAST_DONE', c, `sent=${ok} failed=${f}`);
    delete state[id];
    await tE(c, st.pid, t.bD(ok, f));
    return;
  }

  if (st.step === 'single_uid') {
    c.api.deleteMessage(c.chat.id, c.message.message_id).catch(() => {});
    const kb = new InlineKeyboard().text(t.cn, 'cancel_action');
    if (!/^\d+$/.test(txt)) { log('ADMIN_SINGLE_INVALID_UID', c); try { await c.api.editMessageText(c.chat.id, st.pid, `${t.id}\n${FULL}`, { reply_markup: kb }); } catch {} return; }
    st.targetUid = Number(txt); st.step = 'single_msg';
    log('ADMIN_SINGLE_UID', c, `target=${st.targetUid}`);
    try { await c.api.editMessageText(c.chat.id, st.pid, t.sM(st.targetUid), { reply_markup: kb }); } catch {}
    return;
  }

  if (st.step === 'single_msg') {
    c.api.deleteMessage(c.chat.id, c.message.message_id).catch(() => {});
    let ok = false;
    try { await bot.api.sendMessage(st.targetUid, txt); ok = true; } catch (e) { console.error(`[SINGLE SEND] ${e.message}`); }
    log('ADMIN_SINGLE_SEND', c, `target=${st.targetUid} ok=${ok}`);
    delete state[id];
    await tE(c, st.pid, t.sD(ok));
    return;
  }
});

bot.catch(e => { const m = e?.error?.description || e?.message || String(e); console.error(`[${new Date().toISOString()}] [ERROR] ${m}`); });

async function run() {
  while (true) {
    try {
      console.log('[START] Connecting...');
      await bot.start({
        drop_pending_updates: true,
        onStart: me => {
          console.log(`[${new Date().toISOString()}] [READY] @${me.username}`);
          console.log('[INFO] Waiting... (Ctrl+C to stop)');
        }
      });
      break;
    } catch (e) { console.error(`[${new Date().toISOString()}] [NETWORK] ${e.message}`); await sleep(3000); }
  }
}

process.on('SIGINT', async () => {
  console.log('[SHUTDOWN] Saving...');
  try { await sU_now(); await sT_now(); wjSync(AF, adminInfo); } catch {}
  try { await bot.stop(); } catch {}
  process.exit(0);
});

run();