/* ===== مطعم النهضة — طبقة البيانات ===== */
"use strict";

const CHANNELS = [
  { id: "cash",    name: "نقدي",       type: "direct" },
  { id: "network", name: "شبك",        type: "direct" },
  { id: "hunger",  name: "هنقرستيشن",  type: "app" },
  { id: "jahez",   name: "جاهز",       type: "app" },
  { id: "keeta",   name: "كيتا",       type: "app" },
  { id: "chefs",   name: "شيفز",       type: "app" },
  { id: "mrsool",  name: "مرسول",      type: "app" }
];
const APP_IDS = CHANNELS.filter(c => c.type === "app").map(c => c.id);

const EXPENSE_CATEGORIES = [
  "مواد ومستلزمات", "رواتب", "إيجار", "كهربا وماء", "غاز",
  "صيانة", "تسويق", "نقل وتوصيل", "أخرى"
];

const DB_KEY = "nahda_v2";
const LEGACY_KEY = "nahda";

let DB = null;

function defaultDB() {
  return {
    v: 2,
    settings: { name: "مطعم النهضة" },
    entries: {},     // { "YYYY-MM-DD": {cash,network,hunger,...} }
    workers: [],     // {id,name,salary,phone}
    payments: [],    // {id,date,workerId,workerName,amount,note}
    expenses: []     // {id,date,category,amount,note}
  };
}

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && data.v === 2) { DB = Object.assign(defaultDB(), data); return; }
    }
  } catch (e) { /* بيانات تالفة — نبدأ من جديد */ }
  DB = defaultDB();
  migrateLegacy();
  saveDB();
}

function migrateLegacy() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return;
    const old = JSON.parse(raw);
    if (old && old.entries) DB.entries = Object.assign({}, old.entries, DB.entries);
    if (old && Array.isArray(old.workers))  DB.workers  = old.workers;
    if (old && Array.isArray(old.payments)) DB.payments = old.payments;
    if (old && Array.isArray(old.expenses)) DB.expenses = old.expenses;
  } catch (e) { /* لا يوجد إصدار قديم */ }
}

function saveDB() {
  localStorage.setItem(DB_KEY, JSON.stringify(DB));
}

/* ===== أدوات ===== */
const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2, 9));

function todayStr() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function monthOf(dateStr) { return (dateStr || "").slice(0, 7); }
function thisMonth() { return todayStr().slice(0, 7); }

function monthLabel(m) {
  const [y, mm] = m.split("-").map(Number);
  const names = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  return names[mm - 1] + " " + y;
}

function prevMonth(m) {
  const [y, mm] = m.split("-").map(Number);
  return mm === 1 ? (y - 1) + "-12" : y + "-" + String(mm - 1).padStart(2, "0");
}

function daysInMonth(m) {
  const [y, mm] = m.split("-").map(Number);
  return new Date(y, mm, 0).getDate();
}

function fmt(n) {
  return (Math.round((n || 0) * 100) / 100).toLocaleString("en-US");
}

/* ===== الإدخالات اليومية ===== */
function getEntry(d) { return DB.entries[d] || null; }

function setEntry(d, obj) {
  const has = Object.values(obj).some(v => v > 0);
  if (has) DB.entries[d] = obj; else delete DB.entries[d];
  saveDB();
}

function dayStats(d) {
  const e = DB.entries[d] || {};
  const perChannel = {};
  let cash = 0, network = 0, apps = 0;
  CHANNELS.forEach(c => {
    const v = e[c.id] || 0;
    perChannel[c.id] = v;
    if (c.id === "cash") cash = v;
    else if (c.id === "network") network = v;
    else apps += v;
  });
  const income = cash + network + apps;
  const expenses = DB.expenses.filter(x => x.date === d).reduce((s, x) => s + x.amount, 0);
  const payments = DB.payments.filter(x => x.date === d).reduce((s, x) => s + x.amount, 0);
  return { date: d, perChannel, cash, network, apps, income, expenses, payments, net: income - expenses - payments };
}

function monthStats(m) {
  const perChannel = {};
  CHANNELS.forEach(c => perChannel[c.id] = 0);
  const days = {};
  let income = 0, expenses = 0, payments = 0, activeDays = 0;
  const n = daysInMonth(m);
  for (let i = 1; i <= n; i++) {
    const d = m + "-" + String(i).padStart(2, "0");
    const s = dayStats(d);
    days[d] = s;
    if (s.income > 0 || s.expenses > 0 || s.payments > 0) activeDays++;
    income += s.income; expenses += s.expenses; payments += s.payments;
    CHANNELS.forEach(c => perChannel[c.id] += s.perChannel[c.id]);
  }
  return { month: m, perChannel, days, activeDays, income, expenses, payments, net: income - expenses - payments };
}

function lastMonths(n, endMonth) {
  const out = [];
  let m = endMonth || thisMonth();
  for (let i = 0; i < n; i++) { out.unshift(m); m = prevMonth(m); }
  return out;
}

/* ===== العمال ===== */
function upsertWorker(w) {
  if (w.id) {
    const i = DB.workers.findIndex(x => x.id === w.id);
    if (i > -1) {
      const oldName = DB.workers[i].name;
      Object.assign(DB.workers[i], w);
      if (w.name !== oldName)
        DB.payments.forEach(p => { if (p.workerId === w.id) p.workerName = w.name; });
    }
  } else {
    w.id = uid();
    DB.workers.push(w);
  }
  saveDB();
}

function deleteWorker(id) {
  DB.workers = DB.workers.filter(w => w.id !== id);
  saveDB();
}

function workerTotals(workerId, month) {
  const list = DB.payments.filter(p => p.workerId === workerId && (!month || monthOf(p.date) === month));
  return list.reduce((s, p) => s + p.amount, 0);
}

/* ===== الدفعات ===== */
function addPayment(p) {
  p.id = uid();
  const w = DB.workers.find(x => x.id === p.workerId);
  p.workerName = w ? w.name : (p.workerName || "—");
  DB.payments.push(p);
  saveDB();
}

function deletePayment(id) {
  DB.payments = DB.payments.filter(p => p.id !== id);
  saveDB();
}

function filteredPayments(month, workerId) {
  return DB.payments
    .filter(p => (!month || monthOf(p.date) === month) && (!workerId || p.workerId === workerId))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/* ===== المصاريف ===== */
function addExpense(x) {
  x.id = uid();
  DB.expenses.push(x);
  saveDB();
}

function deleteExpense(id) {
  DB.expenses = DB.expenses.filter(x => x.id !== id);
  saveDB();
}

function filteredExpenses(month, category) {
  return DB.expenses
    .filter(x => (!month || monthOf(x.date) === month) && (!category || x.category === category))
    .sort((a, b) => b.date.localeCompare(a.date));
}

function expenseBreakdown(month) {
  const map = {};
  DB.expenses
    .filter(x => !month || monthOf(x.date) === month)
    .forEach(x => { map[x.category] = (map[x.category] || 0) + x.amount; });
  return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

/* ===== النسخ الاحتياطي ===== */
function backupJSON() { return JSON.stringify(DB, null, 2); }

function restoreJSON(text) {
  const data = JSON.parse(text);
  if (!data || data.v !== 2 || typeof data.entries !== "object") throw new Error("bad");
  DB = Object.assign(defaultDB(), data);
  saveDB();
}
