/* ===== مطعم النهضة — منطق التطبيق ===== */
"use strict";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- تنبيهات ---------- */
let toastTimer = null;
function toast(msg, isErr) {
  const t = $("toast");
  t.textContent = msg;
  t.className = isErr ? "err" : "";
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidden = true, 2200);
}

/* ---------- نموذج منبثق ---------- */
function openModal(title, bodyHTML, onOk, okLabel) {
  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = bodyHTML;
  $("modalOk").textContent = okLabel || "حفظ";
  $("overlay").hidden = false;
  $("modalOk").onclick = () => { if (onOk() !== false) closeModal(); };
  const first = $("modalBody").querySelector("input,select");
  if (first) first.focus();
}
function closeModal() { $("overlay").hidden = true; }
$("modalCancel").onclick = closeModal;
$("overlay").addEventListener("click", e => { if (e.target === $("overlay")) closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

/* ---------- التنقل ---------- */
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => switchTab(b.dataset.t));
function switchTab(t) {
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x.dataset.t === t));
  ["today","daily","reports","workers","payments","expenses","settings"]
    .forEach(x => $("t-" + x).hidden = (x !== t));
  if (t === "daily")     renderDaily();
  if (t === "reports")   renderReports();
  if (t === "workers")   renderWorkers();
  if (t === "payments")  renderPayments();
  if (t === "expenses")  renderExpenses();
  if (t === "settings")  renderSettings();
}

/* ---------- شاشة اليوم ---------- */
function buildEntryFields() {
  const fld = c => `<div><label class="fld">${c.name}</label>
    <input type="number" step="0.01" min="0" inputmode="decimal" id="f_${c.id}"></div>`;
  $("directFields").innerHTML = CHANNELS.filter(c => c.type === "direct").map(fld).join("");
  $("appFields").innerHTML    = CHANNELS.filter(c => c.type === "app").map(fld).join("");
  CHANNELS.forEach(c => $("f_" + c.id).addEventListener("input", updateEntryTotal));
}

function readEntryForm() {
  const obj = {};
  CHANNELS.forEach(c => obj[c.id] = parseFloat($("f_" + c.id).value) || 0);
  return obj;
}
function updateEntryTotal() {
  const o = readEntryForm();
  $("entryTotal").textContent = fmt(Object.values(o).reduce((s, v) => s + v, 0));
}

function loadEntryForm() {
  const e = getEntry($("tDate").value) || {};
  CHANNELS.forEach(c => $("f_" + c.id).value = e[c.id] || "");
  updateEntryTotal();
  renderTodayKpis();
}

function renderTodayKpis() {
  const s = dayStats($("tDate").value);
  $("todayKpis").innerHTML = kpiHTML(s);
}

function kpiHTML(s) {
  return `
    <div class="kpi brand"><div class="t">الوارد</div><div class="v">${fmt(s.income)}</div></div>
    <div class="kpi amber"><div class="t">المصاريف</div><div class="v">${fmt(s.expenses)}</div></div>
    <div class="kpi amber"><div class="t">الدفعات</div><div class="v">${fmt(s.payments)}</div></div>
    <div class="kpi ${s.net < 0 ? "neg" : "brand"}"><div class="t">الصافي</div><div class="v">${fmt(s.net)}</div></div>`;
}

$("entryForm").addEventListener("submit", e => {
  e.preventDefault();
  setEntry($("tDate").value, readEntryForm());
  toast("تم الحفظ ✓");
  loadEntryForm();
});
$("btnClear").onclick = () => {
  CHANNELS.forEach(c => $("f_" + c.id).value = "");
  setEntry($("tDate").value, {});
  updateEntryTotal();
  renderTodayKpis();
  toast("تم التفريغ");
};
$("tDate").onchange = loadEntryForm;

function renderWeek() {
  const rows = [];
  const d = new Date();
  for (let i = 0; i < 7; i++) {
    const ds = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const s = dayStats(ds);
    rows.push(`<tr>
      <td>${ds}</td>
      <td class="num">${fmt(s.income)}</td>
      <td class="num">${fmt(s.expenses + s.payments)}</td>
      <td class="num ${s.net < 0 ? "neg" : "pos"}">${fmt(s.net)}</td>
      <td><button class="btn icon" data-day="${ds}" title="فتح الإدخال">✎</button></td>
    </tr>`);
    d.setDate(d.getDate() - 1);
  }
  $("weekBox").innerHTML = `<div class="tbl-wrap"><table>
    <thead><tr><th>التاريخ</th><th class="num">الوارد</th><th class="num">مصاريف + دفعات</th><th class="num">الصافي</th><th></th></tr></thead>
    <tbody>${rows.join("")}</tbody></table></div>`;
  $("weekBox").querySelectorAll("[data-day]").forEach(b => b.onclick = () => {
    $("tDate").value = b.dataset.day;
    switchTab("today");
    loadEntryForm();
  });
}

/* ---------- الكشف اليومي ---------- */
function dailyTableHTML(d) {
  const s = dayStats(d);
  const rows = CHANNELS.map(c =>
    `<tr><td>${c.name}</td><td class="num">${fmt(s.perChannel[c.id])}</td></tr>`).join("");
  return `<div class="tbl-wrap"><table>
    <thead><tr><th>البند</th><th class="num">المبلغ</th></tr></thead>
    <tbody>
      ${rows}
      <tr class="subtotal-row"><td>مجموع التطبيقات</td><td class="num">${fmt(s.apps)}</td></tr>
      <tr class="total"><td>الوارد (نقدي + شبك + التطبيقات)</td><td class="num">${fmt(s.income)}</td></tr>
      <tr><td>المصاريف</td><td class="num">${fmt(s.expenses)}</td></tr>
      <tr><td>الدفعات (سحبيات)</td><td class="num">${fmt(s.payments)}</td></tr>
      <tr class="total"><td>الصافي</td><td class="num ${s.net < 0 ? "neg" : "pos"}">${fmt(s.net)}</td></tr>
    </tbody></table></div>`;
}

function renderDaily() {
  $("dailyBox").innerHTML = dailyTableHTML($("sDate").value);
}
$("sDate").onchange = renderDaily;
$("btnPrintDaily").onclick = () => {
  const d = $("sDate").value;
  printDoc("كشف يومي", "التاريخ: " + d, dailyTableHTML(d));
};

/* ---------- التقارير ---------- */
function deltaHTML(now, before) {
  if (!before) return now ? `<span class="delta-up">جديد</span>` : `<span class="delta-down">—</span>`;
  const p = ((now - before) / before) * 100;
  const arrow = p >= 0 ? "▲" : "▼";
  const cls = p >= 0 ? "delta-up" : "delta-down";
  return `<span class="${cls}">${arrow} ${Math.abs(Math.round(p))}%</span>`;
}

function renderReports() {
  const m = $("rMonth").value;
  const s = monthStats(m);
  const prev = monthStats(prevMonth(m));

  $("reportKpis").innerHTML = `
    <div class="kpi brand"><div class="t">الوارد</div><div class="v">${fmt(s.income)}</div></div>
    <div class="kpi amber"><div class="t">المصاريف</div><div class="v">${fmt(s.expenses)}</div></div>
    <div class="kpi amber"><div class="t">الدفعات</div><div class="v">${fmt(s.payments)}</div></div>
    <div class="kpi ${s.net < 0 ? "neg" : "brand"}"><div class="t">الصافي</div><div class="v">${fmt(s.net)}</div></div>`;

  const cmpRow = (label, a, b, invert) => {
    const better = invert ? a < b : a > b;
    const cls = a === b ? "" : (better ? "delta-up" : "delta-down");
    const arrow = a === b ? "" : (better ? "▲" : "▼");
    const p = b ? Math.abs(Math.round((a - b) / b * 100)) + "%" : "";
    return `<tr><td>${label}</td><td class="num">${fmt(a)}</td><td class="num">${fmt(b)}</td>
      <td class="num"><span class="${cls}">${arrow} ${p}</span></td></tr>`;
  };
  $("compareBox").innerHTML = `<div class="tbl-wrap"><table>
    <thead><tr><th>البند</th><th class="num">${monthLabel(m)}</th><th class="num">${monthLabel(prevMonth(m))}</th><th class="num">التغير</th></tr></thead>
    <tbody>
      ${cmpRow("الوارد", s.income, prev.income)}
      ${cmpRow("المصاريف", s.expenses, prev.expenses, true)}
      ${cmpRow("الدفعات", s.payments, prev.payments, true)}
      ${cmpRow("الصافي", s.net, prev.net)}
    </tbody></table></div>`;

  drawBars($("chChannels"), CHANNELS.map(c => ({ label: c.name, value: s.perChannel[c.id] })));
  const n = daysInMonth(m);
  const dayPoints = [];
  for (let i = 1; i <= n; i++) {
    const d = m + "-" + String(i).padStart(2, "0");
    dayPoints.push({ label: String(i), value: s.days[d].income });
  }
  drawLine($("chDaily"), dayPoints);

  const months = lastMonths(6, m);
  $("monthsBox").innerHTML = `<div class="tbl-wrap"><table>
    <thead><tr><th>الشهر</th><th class="num">الوارد</th><th class="num">المصاريف</th><th class="num">الدفعات</th><th class="num">الصافي</th><th class="num">أيام مسجلة</th></tr></thead>
    <tbody>${months.map(mm => {
      const st = monthStats(mm);
      return `<tr><td>${monthLabel(mm)}</td>
        <td class="num">${fmt(st.income)}</td><td class="num">${fmt(st.expenses)}</td>
        <td class="num">${fmt(st.payments)}</td>
        <td class="num ${st.net < 0 ? "neg" : "pos"}">${fmt(st.net)}</td>
        <td class="num">${st.activeDays}</td></tr>`;
    }).join("")}</tbody></table></div>`;
}
$("rMonth").onchange = renderReports;

$("btnPrintReport").onclick = () => {
  const m = $("rMonth").value;
  const s = monthStats(m);
  const chartImg = $("chChannels").toDataURL("image/png");
  const months = lastMonths(6, m);
  const monthsRows = months.map(mm => {
    const st = monthStats(mm);
    return `<tr><td>${monthLabel(mm)}</td><td class="num">${fmt(st.income)}</td>
      <td class="num">${fmt(st.expenses)}</td><td class="num">${fmt(st.payments)}</td>
      <td class="num">${fmt(st.net)}</td></tr>`;
  }).join("");
  const body = `
    <table><thead><tr><th>البند</th><th class="num">المبلغ</th></tr></thead><tbody>
      ${CHANNELS.map(c => `<tr><td>${c.name}</td><td class="num">${fmt(s.perChannel[c.id])}</td></tr>`).join("")}
      <tr class="total"><td>الوارد</td><td class="num">${fmt(s.income)}</td></tr>
      <tr><td>المصاريف</td><td class="num">${fmt(s.expenses)}</td></tr>
      <tr><td>الدفعات</td><td class="num">${fmt(s.payments)}</td></tr>
      <tr class="total"><td>الصافي</td><td class="num">${fmt(s.net)}</td></tr>
    </tbody></table>
    <img class="chart" src="${chartImg}" alt="">
    <table><thead><tr><th>الشهر</th><th class="num">الوارد</th><th class="num">المصاريف</th><th class="num">الدفعات</th><th class="num">الصافي</th></tr></thead>
    <tbody>${monthsRows}</tbody></table>`;
  printDoc("تقرير شهري", monthLabel(m), body);
};

/* ---------- الرسوم البيانية ---------- */
function prepCanvas(cv) {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth || cv.parentElement.clientWidth || 600;
  const h = 240;
  cv.width = w * dpr; cv.height = h * dpr;
  cv.style.width = w + "px"; cv.style.height = h + "px";
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function drawBars(cv, items) {
  const { ctx, w, h } = prepCanvas(cv);
  ctx.direction = "rtl";
  ctx.clearRect(0, 0, w, h);
  const max = Math.max(...items.map(i => i.value), 1);
  const pad = 14, gap = 18;
  const bw = Math.min(58, (w - pad * 2 - gap * (items.length - 1)) / Math.max(items.length, 1));
  let x = w - pad - bw;
  const baseline = h - 28;
  items.forEach(it => {
    const bh = Math.max(it.value > 0 ? 6 : 0, (it.value / max) * (baseline - 30));
    ctx.fillStyle = it.value > 0 ? "#0e7c66" : "#c9d4dd";
    ctx.beginPath();
    ctx.roundRect(x, baseline - bh, bw, bh, 6);
    ctx.fill();
    if (it.value > 0) {
      ctx.fillStyle = "#182430";
      ctx.font = "600 11px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(fmt(it.value), x + bw / 2, baseline - bh - 5);
    }
    ctx.fillStyle = "#66788c";
    ctx.font = "11.5px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(it.label, x + bw / 2, h - 9);
    x -= bw + gap;
  });
  ctx.strokeStyle = "#e2e8f0";
  ctx.beginPath(); ctx.moveTo(6, baseline + .5); ctx.lineTo(w - 6, baseline + .5); ctx.stroke();
}

function drawLine(cv, points) {
  const { ctx, w, h } = prepCanvas(cv);
  ctx.clearRect(0, 0, w, h);
  const max = Math.max(...points.map(p => p.value), 1);
  const padR = 14, padL = 14, top = 22, baseline = h - 28;
  const step = (w - padR - padL) / Math.max(points.length - 1, 1);
  const px = i => w - padR - i * step;
  const py = v => baseline - (v / max) * (baseline - top);

  ctx.strokeStyle = "#e2e8f0";
  [0.25, 0.5, 0.75, 1].forEach(f => {
    const y = baseline - f * (baseline - top);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padL, y); ctx.stroke();
  });

  ctx.beginPath();
  points.forEach((p, i) => i ? ctx.lineTo(px(i), py(p.value)) : ctx.moveTo(px(i), py(p.value)));
  ctx.strokeStyle = "#0e7c66";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.lineTo(px(points.length - 1), baseline);
  ctx.lineTo(px(0), baseline);
  ctx.closePath();
  ctx.fillStyle = "rgba(14,124,102,.09)";
  ctx.fill();

  ctx.fillStyle = "#0e7c66";
  const maxIdx = points.reduce((bi, p, i) => p.value > points[bi].value ? i : bi, 0);
  ctx.beginPath(); ctx.arc(px(maxIdx), py(points[maxIdx].value), 4, 0, 7); ctx.fill();
  ctx.fillStyle = "#182430";
  ctx.font = "600 11px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillText(fmt(points[maxIdx].value), px(maxIdx), py(points[maxIdx].value) - 8);

  ctx.fillStyle = "#66788c";
  ctx.font = "10.5px Segoe UI";
  const labelEvery = Math.ceil(points.length / 8);
  points.forEach((p, i) => {
    if (i % labelEvery === 0) ctx.fillText(p.label, px(i), h - 9);
  });
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!$("t-reports").hidden) renderReports();
  }, 250);
});

/* ---------- العمال ---------- */
function renderWorkers() {
  const m = thisMonth();
  if (!DB.workers.length) {
    $("workersBox").innerHTML = `<div class="empty">لا يوجد عمال بعد — أضف أول عامل من الزر أعلى الشاشة.</div>`;
    return;
  }
  const rows = DB.workers.map(w => {
    const drawn = workerTotals(w.id, m);
    const remaining = (w.salary || 0) - drawn;
    return `<tr>
      <td>${esc(w.name)}</td>
      <td class="num">${fmt(w.salary)}</td>
      <td class="num">${esc(w.phone || "—")}</td>
      <td class="num">${fmt(drawn)}</td>
      <td class="num ${remaining < 0 ? "neg" : "pos"}">${fmt(remaining)}</td>
      <td class="num">
        <button class="btn icon" data-edit="${w.id}" title="تعديل">✎</button>
        <button class="btn icon" data-del="${w.id}" title="حذف">🗑</button>
      </td></tr>`;
  }).join("");
  $("workersBox").innerHTML = `<div class="tbl-wrap"><table>
    <thead><tr><th>الاسم</th><th class="num">الراتب</th><th>الجوال</th><th class="num">سحب ${monthLabel(m)}</th><th class="num">المتبقي</th><th></th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
  $("workersBox").querySelectorAll("[data-edit]").forEach(b => b.onclick = () => workerModal(b.dataset.edit));
  $("workersBox").querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
    const w = DB.workers.find(x => x.id === b.dataset.del);
    if (confirm("حذف العامل «" + w.name + "»؟ الدفعات المسجلة عليه ستبقى في سجل الدفعات.")) {
      deleteWorker(w.id); renderWorkers(); toast("تم الحذف");
    }
  });
}

function workerModal(id) {
  const w = id ? DB.workers.find(x => x.id === id) : { name: "", salary: "", phone: "" };
  openModal(id ? "تعديل عامل" : "عامل جديد", `
    <div class="fld"><label class="fld">الاسم</label><input type="text" id="wName" value="${esc(w.name)}"></div>
    <div class="fld"><label class="fld">الراتب الشهري</label><input type="number" step="0.01" min="0" inputmode="decimal" id="wSalary" value="${w.salary || ""}"></div>
    <div class="fld"><label class="fld">الجوال (اختياري)</label><input type="text" id="wPhone" value="${esc(w.phone || "")}"></div>
  `, () => {
    const name = $("wName").value.trim();
    if (!name) { toast("اكتب اسم العامل", true); return false; }
    upsertWorker({ id: id || null, name, salary: parseFloat($("wSalary").value) || 0, phone: $("wPhone").value.trim() });
    renderWorkers();
    toast("تم الحفظ ✓");
  });
}
$("btnAddWorker").onclick = () => workerModal(null);

/* ---------- الدفعات ---------- */
function monthOptions(selectEl, includeAll) {
  const months = [...new Set([
    thisMonth(),
    ...DB.payments.map(p => monthOf(p.date)),
    ...DB.expenses.map(x => monthOf(x.date))
  ])].sort().reverse();
  selectEl.innerHTML = (includeAll ? `<option value="">كل الشهور</option>` : "") +
    months.map(m => `<option value="${m}">${monthLabel(m)}</option>`).join("");
  return months;
}

function renderPayments() {
  monthOptions($("pMonth"), true);
  $("pWorker").innerHTML = `<option value="">كل العمال</option>` +
    DB.workers.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join("");
  renderPaymentsTable();
}
function renderPaymentsTable() {
  const list = filteredPayments($("pMonth").value, $("pWorker").value);
  if (!list.length) {
    $("paymentsBox").innerHTML = `<div class="empty">لا توجد دفعات مطابقة.</div>`;
    return;
  }
  const total = list.reduce((s, p) => s + p.amount, 0);
  $("paymentsBox").innerHTML = `<div class="tbl-wrap"><table>
    <thead><tr><th>التاريخ</th><th>العامل</th><th class="num">المبلغ</th><th>ملاحظة</th><th></th></tr></thead>
    <tbody>${list.map(p => `<tr>
      <td>${p.date}</td><td>${esc(p.workerName)}</td>
      <td class="num">${fmt(p.amount)}</td><td>${esc(p.note || "")}</td>
      <td class="num"><button class="btn icon" data-del="${p.id}" title="حذف">🗑</button></td>
    </tr>`).join("")}
    <tr class="total"><td colspan="2">الإجمالي</td><td class="num">${fmt(total)}</td><td colspan="2"></td></tr>
    </tbody></table></div>`;
  $("paymentsBox").querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
    if (confirm("حذف هذه الدفعة؟")) { deletePayment(b.dataset.del); renderPaymentsTable(); toast("تم الحذف"); }
  });
}
$("pMonth").onchange = renderPaymentsTable;
$("pWorker").onchange = renderPaymentsTable;

$("btnAddPayment").onclick = () => {
  if (!DB.workers.length) { toast("أضف عاملًا أولًا من شاشة العمال", true); return; }
  openModal("دفعة جديدة (سحب من الراتب)", `
    <div class="fld"><label class="fld">التاريخ</label><input type="date" id="pDate" value="${todayStr()}"></div>
    <div class="fld"><label class="fld">العامل</label><select id="pW">${
      DB.workers.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join("")}</select></div>
    <div class="fld"><label class="fld">المبلغ</label><input type="number" step="0.01" min="0" inputmode="decimal" id="pAmount"></div>
    <div class="fld"><label class="fld">ملاحظة (اختياري)</label><input type="text" id="pNote"></div>
  `, () => {
    const amount = parseFloat($("pAmount").value) || 0;
    if (!amount) { toast("اكتب المبلغ", true); return false; }
    addPayment({ date: $("pDate").value, workerId: $("pW").value, amount, note: $("pNote").value.trim() });
    renderPaymentsTable();
    toast("تم الحفظ ✓");
  });
};
$("btnPrintPayments").onclick = () => {
  const m = $("pMonth").value;
  const list = filteredPayments(m, $("pWorker").value);
  if (!list.length) { toast("لا توجد دفعات للطباعة", true); return; }
  const total = list.reduce((s, p) => s + p.amount, 0);
  const title = "كشف الدفعات" + (m ? " — " + monthLabel(m) : "");
  const body = `<div class="tbl-wrap"><table>
    <thead><tr><th>التاريخ</th><th>العامل</th><th class="num">المبلغ</th><th>ملاحظة</th></tr></thead>
    <tbody>${list.map(p => `<tr><td>${p.date}</td><td>${esc(p.workerName)}</td>
      <td class="num">${fmt(p.amount)}</td><td>${esc(p.note || "")}</td></tr>`).join("")}
    <tr class="total"><td colspan="2">الإجمالي</td><td class="num">${fmt(total)}</td><td></td></tr>
    </tbody></table></div>`;
  printDoc("كشف الدفعات", (m ? monthLabel(m) : "كل الفترات"), body);
};

/* ---------- المصاريف ---------- */
function renderExpenses() {
  monthOptions($("xMonth"), true);
  $("xCat").innerHTML = `<option value="">كل البنود</option>` +
    EXPENSE_CATEGORIES.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  renderExpensesTable();
}
function renderExpensesTable() {
  const list = filteredExpenses($("xMonth").value, $("xCat").value);
  if (!list.length) {
    $("expensesBox").innerHTML = `<div class="empty">لا توجد مصاريف مطابقة.</div>`;
    return;
  }
  const total = list.reduce((s, x) => s + x.amount, 0);
  $("expensesBox").innerHTML = `<div class="tbl-wrap"><table>
    <thead><tr><th>التاريخ</th><th>البند</th><th class="num">المبلغ</th><th>ملاحظة</th><th></th></tr></thead>
    <tbody>${list.map(x => `<tr>
      <td>${x.date}</td><td>${esc(x.category)}</td>
      <td class="num">${fmt(x.amount)}</td><td>${esc(x.note || "")}</td>
      <td class="num"><button class="btn icon" data-del="${x.id}" title="حذف">🗑</button></td>
    </tr>`).join("")}
    <tr class="total"><td colspan="2">الإجمالي</td><td class="num">${fmt(total)}</td><td colspan="2"></td></tr>
    </tbody></table></div>`;
  $("expensesBox").querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
    if (confirm("حذف هذا المصروف؟")) { deleteExpense(b.dataset.del); renderExpensesTable(); toast("تم الحذف"); }
  });
}
$("xMonth").onchange = renderExpensesTable;
$("xCat").onchange = renderExpensesTable;

$("btnAddExpense").onclick = () => {
  openModal("مصروف جديد", `
    <div class="fld"><label class="fld">التاريخ</label><input type="date" id="xDate" value="${todayStr()}"></div>
    <div class="fld"><label class="fld">البند</label><input type="text" id="xCat2" list="catList" placeholder="اختر أو اكتب بندًا">
      <datalist id="catList">${EXPENSE_CATEGORIES.map(c => `<option value="${esc(c)}">`).join("")}</datalist></div>
    <div class="fld"><label class="fld">المبلغ</label><input type="number" step="0.01" min="0" inputmode="decimal" id="xAmount"></div>
    <div class="fld"><label class="fld">ملاحظة (اختياري)</label><input type="text" id="xNote"></div>
  `, () => {
    const amount = parseFloat($("xAmount").value) || 0;
    const category = $("xCat2").value.trim() || "أخرى";
    if (!amount) { toast("اكتب المبلغ", true); return false; }
    addExpense({ date: $("xDate").value, category, amount, note: $("xNote").value.trim() });
    renderExpensesTable();
    toast("تم الحفظ ✓");
  });
};
$("btnPrintExpenses").onclick = () => {
  const m = $("xMonth").value;
  const list = filteredExpenses(m, $("xCat").value);
  if (!list.length) { toast("لا توجد مصاريف للطباعة", true); return; }
  const total = list.reduce((s, x) => s + x.amount, 0);
  const body = `<table>
    <thead><tr><th>التاريخ</th><th>البند</th><th class="num">المبلغ</th><th>ملاحظة</th></tr></thead>
    <tbody>${list.map(x => `<tr><td>${x.date}</td><td>${esc(x.category)}</td>
      <td class="num">${fmt(x.amount)}</td><td>${esc(x.note || "")}</td></tr>`).join("")}
    <tr class="total"><td colspan="2">الإجمالي</td><td class="num">${fmt(total)}</td><td></td></tr>
    </tbody></table>`;
  printDoc("كشف المصاريف", (m ? monthLabel(m) : "كل الفترات"), body);
};

/* ---------- الإعدادات ---------- */
function renderSettings() {
  $("setName").value = DB.settings.name;
}
$("btnSaveName").onclick = () => {
  const v = $("setName").value.trim() || "مطعم النهضة";
  DB.settings.name = v;
  saveDB();
  $("brandName").textContent = v;
  document.title = v + " — الإدارة";
  toast("تم الحفظ ✓");
};
$("btnBackup").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([backupJSON()], { type: "application/json" }));
  a.download = "nahda-backup-" + todayStr() + ".json";
  a.click();
  URL.revokeObjectURL(a.href);
  toast("تم تنزيل النسخة ✓");
};
$("restoreFile").onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      restoreJSON(r.result);
      applySettings();
      loadEntryForm();
      toast("تمت الاستعادة ✓");
      switchTab("today");
    } catch { toast("الملف غير صالح", true); }
  };
  r.readAsText(f);
  e.target.value = "";
};
$("btnReset").onclick = () => {
  if (confirm("سيتم حذف جميع البيانات نهائيًا. هل أنت متأكد؟") &&
      confirm("تأكيد أخير: حذف كل شيء؟ يُفضّل تنزيل نسخة احتياطية أولًا.")) {
    localStorage.removeItem(DB_KEY);
    loadDB();
    applySettings();
    loadEntryForm();
    renderWeek();
    toast("تم حذف جميع البيانات");
  }
};

/* ---------- الطباعة ---------- */
function printDoc(title, subtitle, bodyHTML, chartCanvas) {
  const chart = chartCanvas ? `<img class="chart" src="${chartCanvas.toDataURL("image/png")}" alt="">` : "";
  $("printArea").innerHTML = `
    <div class="p-head"><h1>${esc(DB.settings.name)}</h1><div class="p-sub">${esc(title)}${subtitle ? " — " + esc(subtitle) : ""}</div></div>
    ${bodyHTML}${chart}
    <div class="p-foot">طُبع بتاريخ ${todayStr()}</div>`;
  window.print();
}

/* ---------- تثبيت التطبيق (PWA) ---------- */
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredPrompt = e;
  $("installBtn").hidden = false;
});
$("installBtn").onclick = async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $("installBtn").hidden = true;
};
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

/* ---------- التشغيل ---------- */
function applySettings() {
  $("brandName").textContent = DB.settings.name;
  document.title = DB.settings.name + " — الإدارة";
}

loadDB();
applySettings();
$("tDate").value = todayStr();
$("sDate").value = todayStr();
$("rMonth").value = thisMonth();
buildEntryFields();
loadEntryForm();
renderWeek();
