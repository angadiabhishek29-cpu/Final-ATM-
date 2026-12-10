const API_BASE = location.protocol.startsWith("http") ? "/api" : "http://localhost:3000/api";
const ND = [500, 200, 100, 50], MAXD = 100;
function blank() { return { 500: 0, 200: 0, 100: 0, 50: 0 }; }

let token = sessionStorage.getItem("tok") || "", me = null, txs = [], stock = {};
let view = token ? "home" : "login", tab = "o", msg = "", busy = false, idle = 60;
let lf = { user: "", pin: "" }, rf = { name: "", user: "", user2: "", mobile: "", pin: "", pin2: "" }, cp = { current: "", next: "", confirm: "", otp: "", step: "form", demoOtp: "", mobile: "", busy: false };
let tf = { toAccount: "", amount: "", note: "", pin: "", step: "form", recipient: null, receipt: null, busy: false };
let amode = "w", astep = "pick", sel = blank(), dsel = blank(), aamt = "", aerr = "", rc = null;

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");
const tot = r => ND.reduce((a, d) => a + d * (r[d] || 0), 0);
const cnt = r => ND.reduce((a, d) => a + (r[d] || 0), 0);
const when = t => new Date(t * 1000).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const desc = n => ND.filter(d => n[d]).map(d => n[d] + " × ₹" + d).join(", ");

// ---- Custom SVG Brand Logo & UI Icons ----
const LOGO_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <rect x="2.5" y="3.5" width="19" height="17" rx="3" stroke="#D9B464" stroke-width="1.8"/>
  <path d="M6.5 9.5H17.5M6.5 14.5H13.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="16.5" cy="14.5" r="1.5" fill="#D9B464"/>
</svg>`;

const IC = {
  home: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/></svg>`,
  withdraw: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>`,
  deposit: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7 7 17"/><path d="M16 17H7V8"/></svg>`,
  transfer: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/></svg>`,
  balance: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M5 6l7-3 7 3"/><path d="M4 10v11"/><path d="M20 10v11"/><path d="M8 14v3"/><path d="M12 14v3"/><path d="M16 14v3"/></svg>`,
  pin: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  logout: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  refresh: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
  check: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  alert: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  shield: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  dotOk: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  dotWait: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/></svg>`,
  dotErr: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`
};

// ---- Backend API ----
async function api(p, m = "GET", b) {
  const r = await fetch(API_BASE + p, {
    method: m,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: b ? JSON.stringify(b) : undefined
  });
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && token && p !== "/login") {
    token = "";
    sessionStorage.removeItem("tok");
    me = null;
    view = "login";
    msg = "Your session ended. Please log in again.";
    render();
    throw Error("session");
  }
  if (!r.ok) throw Error(j.error || "Something went wrong.");
  return j;
}

async function load() {
  const [a, b, c] = await Promise.all([api("/me"), api("/transactions"), api("/stock")]);
  me = a; txs = b.transactions; stock = c.stock;
}

function go(v) {
  view = v;
  msg = "";
  render(v === "login" ? "#l-user" : "#r-name");
}

function switchTab(k) {
  tab = k;
  msg = "";
  if (k === "w" || k === "d") {
    amode = k;
    astep = "pick";
    aerr = "";
  }
  if (k === "p") {
    cp.step = "form";
    cp.otp = "";
    cp.demoOtp = "";
    cp.busy = false;
  }
  if (k === "t") {
    tf.step = "form";
    tf.pin = "";
    tf.recipient = null;
    tf.receipt = null;
    tf.busy = false;
  }
  render();
}

// ---- PIN rules (validated by server as well) ----
const COMMON = ["000000", "111111", "222222", "333333", "444444", "555555", "666666", "777777", "888888", "999999", "123456", "654321", "121212", "112233", "123123", "159753", "147258", "789456", "696969", "202020", "101010", "123321", "007007", "246810"];
function pinRules(p) {
  const a = "0123456789", d = "9876543210", h = p.length > 0;
  return [
    ["Exactly 6 digits", /^\d{6}$/.test(p)],
    ["At least 4 different digits", new Set(p).size >= 4],
    ["Not a simple sequence like 123456", h && !a.includes(p) && !d.includes(p)],
    ["Not an easily guessed PIN", h && !COMMON.includes(p)]
  ];
}

function updReg() {
  const r = pinRules(rf.pin), n = r.filter(x => x[1]).length, el = $("#rules");
  if (!el) return;
  const label = n === 4 ? "Strong" : n >= 3 ? "Almost there" : "Weak";
  el.innerHTML = `<div class="rules-head"><span>PIN requirements</span><span class="${n === 4 ? "ok" : "mu"}">${label} (${n}/4)</span></div>` +
    r.map(x => `<div class="rule-line ${x[1] ? "ok" : "mu"}">${x[1] ? IC.dotOk : IC.dotWait}<span>${x[0]}</span></div>`).join("") +
    (rf.pin2 ? `<div class="rule-line ${rf.pin === rf.pin2 ? "ok" : "err"}">${rf.pin === rf.pin2 ? IC.dotOk : IC.dotErr}<span>${rf.pin === rf.pin2 ? "PINs match" : "PINs do not match"}</span></div>` : "");
}

async function register() {
  if (rf.name.trim().length < 2) { msg = "Enter your full name."; return render(); }
  if (!/^\d{10}$/.test(rf.mobile)) { msg = "Enter a valid 10-digit mobile number."; return render("#r-mobile"); }
  if (!/^\d{9,18}$/.test(rf.user)) { msg = "Enter your bank account number (9 to 18 digits)."; return render(); }
  if (rf.user !== rf.user2) { msg = "The two account numbers do not match."; return render(); }
  if (!pinRules(rf.pin).every(x => x[1])) { msg = "Please choose a stronger PIN that meets all the rules."; return render(); }
  if (rf.pin !== rf.pin2) { msg = "The two PINs do not match."; return render(); }
  busy = true; render();
  try {
    await api("/register", "POST", { name: rf.name.trim(), account: rf.user, mobile: rf.mobile, pin: rf.pin });
    lf = { user: rf.user, pin: "" };
    rf = { name: "", user: "", user2: "", mobile: "", pin: "", pin2: "" };
    view = "login";
    msg = "Account registered. Log in with your account number and PIN.";
    busy = false;
    return render("#l-pin");
  } catch (e) { msg = e.message; }
  busy = false; render();
}

async function login() {
  if (busy) return;
  if (!lf.user) { msg = "Enter your account number."; return render("#l-user"); }
  if (!lf.pin) { msg = "Enter your PIN."; return render("#l-pin"); }
  busy = true; render();
  try {
    const r = await api("/login", "POST", { account: lf.user, pin: lf.pin });
    token = r.token;
    sessionStorage.setItem("tok", token);
    await load();
    view = "home"; tab = "o"; msg = ""; idle = 60; busy = false;
    return render();
  } catch (e) { msg = e.message; }
  lf.pin = ""; busy = false; render("#l-pin");
}

async function logout(why) {
  try { if (token) await api("/logout", "POST"); } catch (e) {}
  token = ""; sessionStorage.removeItem("tok"); me = null; txs = []; view = "login";
  msg = why === "idle" ? "You were signed out because of inactivity." : "";
  lf = { user: "", pin: "" }; cp = { current: "", next: "", confirm: "", otp: "", step: "form", demoOtp: "", mobile: "", busy: false };
  tf = { toAccount: "", amount: "", note: "", pin: "", step: "form", recipient: null, receipt: null, busy: false };
  tab = "o"; sel = blank(); dsel = blank(); amode = "w"; astep = "pick"; aerr = ""; aamt = "";
  render("#l-user");
}

// ---- Inactivity timer ----
["click", "keydown", "touchstart"].forEach(ev => document.addEventListener(ev, () => { idle = 60; }, true));
setInterval(() => {
  if (view !== "home") return;
  idle--;
  const b = $("#idle");
  if (b) {
    if (idle <= 15 && idle > 0) {
      b.style.display = "flex";
      const t = b.querySelector("span");
      if (t) t.textContent = "For your security, this session ends in " + idle + "s. Interact anywhere to stay signed in.";
    } else {
      b.style.display = "none";
    }
  }
  if (idle <= 0) logout("idle");
}, 1000);

// ---- Cash desk ----
function setPreset(val) {
  aamt = String(val);
  if (amode === "w") sel = blank(); else dsel = blank();
  aerr = "";
  render();
}

function setWithdrawCount(d, v) {
  const q = v === "" ? 0 : Number(v);
  sel[d] = Number.isSafeInteger(q) && q >= 0 ? Math.min(q, stock[d] || 0) : 0;
  aerr = "";
  const el = $("#withdraw-total");
  if (el) el.textContent = inr(tot(sel));
}

async function continueCash() {
  const a = Number(aamt);
  if (!Number.isSafeInteger(a) || !(a > 0) || a % 50) {
    aerr = "Enter a valid amount that is a multiple of ₹50.";
    return render();
  }
  try {
    if (amode === "w") {
      if (a > me.balance) throw Error("Insufficient account balance.");
      if (a > me.daily_limit - me.withdrawn_today) throw Error("Daily withdrawal limit exceeded.");
      if (a <= 1000) {
        sel = blank(); astep = "manual"; aerr = ""; return render();
      }
      const r = await api("/plan", "POST", { amount: a });
      sel = Object.assign(blank(), r.notes);
    } else {
      let left = a; dsel = blank();
      for (const d of ND) { dsel[d] = Math.floor(left / d); left -= dsel[d] * d; }
      if (left) throw Error("Amount must be a multiple of ₹50.");
    }
    aerr = "";
    astep = "confirm";
  } catch (e) { aerr = e.message; }
  render();
}

function ask() {
  const n = amode === "w" ? sel : dsel;
  if (!cnt(n)) { aerr = "Choose some notes."; return render(); }
  if (amode === "w" && aamt && Number(aamt) !== tot(n)) {
    aerr = "Selected notes must exactly match the withdrawal amount.";
    return render();
  }
  aerr = ""; astep = "confirm"; render();
}

async function doIt() {
  const w = amode === "w", n = w ? sel : dsel;
  try {
    rc = await api(w ? "/withdraw" : "/deposit", "POST", { notes: n });
    rc.mode = amode;
    await load();
    sel = blank(); dsel = blank(); aamt = ""; astep = "done"; aerr = "";
  } catch (e) {
    aerr = e.message; astep = "pick";
  }
  render();
}

const nrows = r => ND.filter(d => r[d]).map(d =>
  `<div class="row"><span class="chip n${d}">₹${d}</span><span class="mono">${r[d]} × ₹${d} = <b>${inr(d * r[d])}</b></span></div>`
).join("");

function cashV() {
  const w = amode === "w", n = w ? sel : dsel;
  if (astep === "done") {
    const dp = rc.mode === "d";
    return `<div class="card center">
      <div class="receipt-badge">${IC.check}</div>
      <div style="font-size:18px;font-weight:700">${dp ? "Deposit successful" : "Please collect your cash"}</div>
      <div class="mu" style="margin-top:4px">${when(rc.created_at)}</div>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:10px">Denomination receipt</div>
      ${nrows(rc.notes)}
      <div class="row"><b>${dp ? "Total deposited" : "Total withdrawn"}</b><b class="mono" style="font-size:17px">${inr(rc.amount)}</b></div>
      ${rc.low && rc.low.length ? `<div class="notice notice-err" style="margin-top:12px;margin-bottom:0">${IC.alert}<span>Admin alert: low stock for ${rc.low.map(d => "₹" + d).join(", ")}.</span></div>` : ""}
    </div>
    <button class="p" onclick="astep='pick';render()">Done</button>`;
  }

  if (astep === "manual") {
    return `<div class="card">
      <div class="card-title">Choose your notes</div>
      <p class="mu" style="margin:4px 0 10px">For withdrawals of ₹1,000 or less, enter how many notes you want for ${inr(Number(aamt) || 0)}.</p>
      <div class="two-col">
        ${ND.map(d => `<div>
          <label class="field-label" for="wn-${d}">₹${d} notes <span class="mu">(avail: ${stock[d] || 0})</span></label>
          <input id="wn-${d}" class="mono-input" type="number" inputmode="numeric" min="0" max="${stock[d] || 0}" step="1" value="${sel[d] || ""}" placeholder="0" oninput="setWithdrawCount(${d},this.value)">
        </div>`).join("")}
      </div>
      <div class="row" style="margin-top:12px"><span>Selected total</span><b id="withdraw-total" class="mono">${inr(tot(sel))}</b></div>
      <div class="row"><span>Required amount</span><b class="mono">${inr(Number(aamt) || 0)}</b></div>
    </div>
    ${aerr ? `<div class="notice notice-err">${IC.alert}<span>${esc(aerr)}</span></div>` : ""}
    <div class="split">
      <button onclick="astep='pick';aerr='';render()">Back</button>
      <button class="p" style="margin-top:0" onclick="ask()">Continue</button>
    </div>`;
  }

  if (astep === "confirm") {
    const manualBack = w && Number(aamt) <= 1000;
    return `<div class="card">
      <div class="card-title">Planned notes — Confirm ${w ? "withdrawal" : "deposit"}</div>
      <p class="mu" style="margin:4px 0 12px">Review the note breakdown before completing this transaction.</p>
      ${nrows(n)}
      <div class="row"><b>Total amount</b><b class="mono" style="font-size:18px">${inr(tot(n))}</b></div>
    </div>
    <div class="split">
      <button onclick="astep='${manualBack ? "manual" : "pick"}';render()">${manualBack ? "Edit notes" : "Change amount"}</button>
      <button class="p" style="margin-top:0" onclick="doIt()">Confirm ${w ? "withdrawal" : "deposit"}</button>
    </div>`;
  }

  return `${aerr ? `<div class="notice notice-err">${IC.alert}<span>${esc(aerr)}</span></div>` : ""}
  <div class="card">
    <div class="card-title">${w ? IC.withdraw : IC.deposit}<span>${w ? "Cash withdrawal" : "Cash deposit"}</span></div>
    <p class="mu" style="margin:4px 0 12px">${w
      ? "Enter an amount in multiples of ₹50. Up to ₹1,000 you can choose exact notes; above ₹1,000 the terminal optimizes notes automatically."
      : "Enter the deposit amount in multiples of ₹50 to calculate the note breakdown automatically."}</p>
    <label class="field-label" for="cash-amount">${w ? "Withdrawal" : "Deposit"} amount (₹)</label>
    <input id="cash-amount" class="mono-input" type="number" inputmode="numeric" min="50" step="50" value="${esc(aamt)}"
      oninput="aamt=this.value;${w ? "sel=blank()" : "dsel=blank()"};aerr='';const b=document.getElementById('cash-total');if(b)b.textContent='₹'+(Number(this.value)||0).toLocaleString('en-IN');const btn=document.getElementById('cash-continue');if(btn)btn.disabled=!(Number(this.value)>0);syncPresets(this.value)"
      placeholder="e.g. 1500">
    <div class="presets">
      ${[500, 1000, 2000, 5000, 10000].map(v => `<button type="button" class="preset-btn mono ${Number(aamt) === v ? "on" : ""}" data-v="${v}" onclick="setPreset(${v})">₹${v.toLocaleString("en-IN")}</button>`).join("")}
    </div>
    <div class="row" style="margin-top:12px"><b>Amount entered</b><b id="cash-total" class="mono">${inr(Number(aamt) || 0)}</b></div>
    ${w ? `<div class="meta-bar">
      <span>Available balance: <b class="mono">${inr(me.balance)}</b></span>
      <span>Daily limit left: <b class="mono">${inr(me.daily_limit - me.withdrawn_today)}</b></span>
    </div>` : ""}
  </div>
  <button id="cash-continue" class="p" onclick="continueCash()" ${Number(aamt) > 0 ? "" : "disabled"}>${w ? "Continue to withdraw" : "Continue to deposit"}</button>`;
}

function balanceV() {
  return `<div class="balance-hero">
    <div class="balance-top">
      <div class="balance-label">Available Balance</div>
      ${LOGO_SVG}
    </div>
    <div class="balance-amount mono">${inr(me.balance)}</div>
    <div class="balance-foot">
      <span class="mono">Account •••• ${esc(me.last4)}</span>
      <span>Daily limit left: <b class="mono">${inr(me.daily_limit - me.withdrawn_today)}</b></span>
    </div>
  </div>
  <button class="p refresh-btn" onclick="load().then(render).catch(e=>{msg=e.message;render()})">${IC.refresh}<span>Refresh balance</span></button>`;
}

// ---- Signed-in screens ----
const txRow = t => {
  const isTr = t.kind === "transfer";
  const title = isTr ? (t.type === "in" ? "Transfer Received" : "Transfer Sent") : (t.type === "in" ? "Cash Deposit" : "Cash Withdrawal");
  const sub = isTr
    ? `${t.type === "in" ? "From" : "To"} ${esc(t.notes.party_name || "")} (•••• ${esc(t.notes.party_last4 || "")})${t.notes.note ? " · " + esc(t.notes.note) : ""}`
    : desc(t.notes);
  return `<div class="row tx-item">
  <div class="tx-left">
    <div class="tx-icon ${t.type === "in" ? "tx-icon-in" : "tx-icon-out"}">${isTr ? IC.transfer : (t.type === "in" ? IC.deposit : IC.withdraw)}</div>
    <div>
      <div style="font-weight:600">${title}</div>
      <div class="mu">${when(t.created_at)}</div>
      <div class="mu ${isTr ? "" : "mono"}" style="font-size:12.5px">${sub}</div>
    </div>
  </div>
  <b class="mono ${t.type === "in" ? "ok" : "err"}">${t.type === "in" ? "+" : "−"}${inr(t.amount)}</b>
</div>`;
};

function syncPresets(val) {
  const n = Number(val);
  document.querySelectorAll(".preset-btn[data-v]").forEach(el => {
    el.classList.toggle("on", Number(el.dataset.v) === n);
  });
}

function setTransferPreset(val) {
  tf.amount = String(val);
  msg = "";
  render();
}

async function verifyTransfer() {
  if (tf.busy) return;
  if (!/^\d{9,18}$/.test(tf.toAccount)) { msg = "Enter a valid recipient account number (9 to 18 digits)."; return render("#tf-to"); }
  const amt = Number(tf.amount);
  if (!Number.isSafeInteger(amt) || amt <= 0) { msg = "Enter a valid whole-rupee transfer amount."; return render("#tf-amt"); }
  if (amt > me.balance) { msg = "Insufficient account balance."; return render("#tf-amt"); }
  tf.busy = true; msg = ""; render();
  try {
    const r = await api("/transfer/verify", "POST", { toAccount: tf.toAccount });
    tf.recipient = r;
    tf.pin = "";
    tf.step = "confirm";
  } catch (e) { msg = e.message; }
  tf.busy = false;
  render(tf.step === "confirm" ? "#tf-pin" : "#tf-to");
}

async function executeTransfer() {
  if (tf.busy) return;
  if (!/^\d{6}$/.test(tf.pin)) { msg = "Enter your 6-digit PIN to authorize the transfer."; return render("#tf-pin"); }
  tf.busy = true; msg = ""; render();
  try {
    const r = await api("/transfer", "POST", {
      toAccount: tf.toAccount,
      amount: Number(tf.amount),
      pin: tf.pin,
      note: tf.note.trim()
    });
    tf.receipt = r;
    await load();
    tf.toAccount = ""; tf.amount = ""; tf.note = ""; tf.pin = ""; tf.recipient = null;
    tf.step = "done";
  } catch (e) { msg = e.message; tf.pin = ""; }
  tf.busy = false; render();
}

function transferV() {
  if (tf.step === "done" && tf.receipt) {
    const r = tf.receipt;
    return `<div class="card center">
      <div class="receipt-badge">${IC.check}</div>
      <div style="font-size:18px;font-weight:700">Transfer successful</div>
      <div class="mu" style="margin-top:4px">${when(r.created_at)}</div>
    </div>
    <div class="card">
      <div class="card-title" style="margin-bottom:10px">Transfer receipt</div>
      <div class="row"><span>Recipient</span><b>${esc(r.to_name)} (<span class="mono">•••• ${esc(r.to_last4)}</span>)</b></div>
      ${r.note ? `<div class="row"><span>Remark</span><span>${esc(r.note)}</span></div>` : ""}
      <div class="row"><span>Amount sent</span><b class="mono" style="font-size:17px">${inr(r.amount)}</b></div>
      <div class="row"><span>Updated balance</span><b class="mono">${inr(r.balance)}</b></div>
    </div>
    <button class="p" onclick="tf.step='form';tf.receipt=null;msg='';render()">Make another transfer</button>`;
  }

  if (tf.step === "confirm" && tf.recipient) {
    return `<div class="card">
      <div class="card-title">${IC.transfer}<span>Confirm transfer</span></div>
      <p class="mu" style="margin:4px 0 12px">Verify the recipient details and enter your PIN to send money.</p>
      <div class="row"><span>Recipient name</span><b>${esc(tf.recipient.name)}</b></div>
      <div class="row"><span>Recipient account</span><b class="mono">•••• ${esc(tf.recipient.last4)}</b></div>
      ${tf.note.trim() ? `<div class="row"><span>Remark</span><span>${esc(tf.note.trim())}</span></div>` : ""}
      <div class="row"><span>Transfer amount</span><b class="mono" style="font-size:18px">${inr(Number(tf.amount))}</b></div>
      <label class="field-label" for="tf-pin">Your 6-digit PIN</label>
      <input id="tf-pin" class="mono-input" type="password" inputmode="numeric" maxlength="6" value="${esc(tf.pin)}" oninput="this.value=this.value.replace(/\\D/g,'');tf.pin=this.value" placeholder="••••••">
    </div>
    <div class="split">
      <button type="button" onclick="tf.step='form';tf.pin='';msg='';render()">Back</button>
      <button class="p" style="margin-top:0" onclick="executeTransfer()" ${tf.busy ? "disabled" : ""}>${tf.busy ? "Sending…" : `Send ${inr(Number(tf.amount))}`}</button>
    </div>`;
  }

  return `<div class="card">
    <div class="card-title">${IC.transfer}<span>Transfer Money</span></div>
    <p class="mu" style="margin:4px 0 12px">Send funds directly from your account to another My Cash Manager account.</p>
    <label class="field-label" for="tf-to">Recipient account number</label>
    <input id="tf-to" class="mono-input" type="text" inputmode="numeric" maxlength="18" value="${esc(tf.toAccount)}" oninput="this.value=this.value.replace(/\\D/g,'');tf.toAccount=this.value" placeholder="9 to 18 digit account number">
    <label class="field-label" for="tf-amt">Transfer amount (₹)</label>
    <input id="tf-amt" class="mono-input" type="number" inputmode="numeric" min="1" step="1" value="${esc(tf.amount)}"
      oninput="tf.amount=this.value;const b=document.getElementById('tf-total');if(b)b.textContent='₹'+(Number(this.value)||0).toLocaleString('en-IN');const btn=document.getElementById('tf-next');if(btn)btn.disabled=!(Number(this.value)>0);syncPresets(this.value)"
      placeholder="e.g. 2500">
    <div class="presets">
      ${[500, 1000, 2000, 5000, 10000].map(v => `<button type="button" class="preset-btn mono ${Number(tf.amount) === v ? "on" : ""}" data-v="${v}" onclick="setTransferPreset(${v})">₹${v.toLocaleString("en-IN")}</button>`).join("")}
    </div>
    <label class="field-label" for="tf-note">Remark (optional)</label>
    <input id="tf-note" type="text" maxlength="60" value="${esc(tf.note)}" oninput="tf.note=this.value" placeholder="e.g. Rent, groceries, split bill">
    <div class="row" style="margin-top:12px"><b>Amount to send</b><b id="tf-total" class="mono">${inr(Number(tf.amount) || 0)}</b></div>
    <div class="meta-bar">
      <span>Available balance: <b class="mono">${inr(me.balance)}</b></span>
      <span>Instant account-to-account settlement</span>
    </div>
  </div>
  <button id="tf-next" class="p" onclick="verifyTransfer()" ${tf.busy || !(Number(tf.amount) > 0) ? "disabled" : ""}>${tf.busy ? "Verifying recipient…" : "Verify recipient & continue"}</button>`;
}

function homeTab() {
  const m = new Date().toISOString().slice(0, 7);
  const mt = txs.filter(t => new Date(t.created_at * 1000).toISOString().slice(0, 7) === m);
  const s = y => mt.filter(t => t.type === y).reduce((a, t) => a + t.amount, 0);
  return `<div class="stat-grid">
    <div class="stat-card stat-card-in">
      <div class="stat-label">This Month In</div>
      <div class="stat-val mono ok">+${inr(s("in"))}</div>
    </div>
    <div class="stat-card stat-card-out">
      <div class="stat-label">This Month Out</div>
      <div class="stat-val mono err">−${inr(s("out"))}</div>
    </div>
  </div>
  <div class="card">
    <div class="card-title" style="margin-bottom:8px">Recent Transactions</div>
    ${txs.length ? txs.slice(0, 5).map(txRow).join("") : `<p class="mu" style="margin:8px 0 0">No transactions yet. Use Withdraw or Deposit to get started.</p>`}
  </div>`;
}

function changePinV() {
  if (!me.has_mobile) {
    return `<div class="card">
      <div class="card-title">${IC.pin}<span>Link Mobile Number</span></div>
      <p class="mu" style="margin:4px 0 10px">No mobile number is linked to account <b class="mono">•••• ${esc(me.last4)}</b>. Link your 10-digit mobile number first to receive OTPs when updating your PIN.</p>
      <label class="field-label" for="cp-mobile">Mobile number (10 digits)</label>
      <input id="cp-mobile" class="mono-input" type="text" inputmode="numeric" maxlength="10" value="${esc(cp.mobile)}" oninput="this.value=this.value.replace(/\\D/g,'');cp.mobile=this.value" placeholder="10-digit mobile number">
      <button class="p" onclick="linkMobile()" ${cp.busy ? "disabled" : ""}>${cp.busy ? "Linking…" : "Link mobile number"}</button>
    </div>`;
  }

  if (cp.step === "otp") {
    return `<div class="card">
      <div class="card-title">${IC.pin}<span>Verify Mobile OTP</span></div>
      <p class="mu" style="margin:4px 0 12px">Enter the 6-digit OTP sent to your linked mobile <b class="mono">${esc(me.mobile_masked)}</b> to confirm the PIN update.</p>
      ${cp.demoOtp ? `<div class="notice notice-ok" style="margin-bottom:12px">${IC.shield}<span>Demo SMS to <b class="mono">${esc(me.mobile_masked)}</b>: your OTP is <b class="mono">${esc(cp.demoOtp)}</b></span></div>` : ""}
      <label class="field-label" for="cp-otp">6-digit OTP</label>
      <input id="cp-otp" class="mono-input" type="text" inputmode="numeric" maxlength="6" value="${esc(cp.otp)}" oninput="this.value=this.value.replace(/\\D/g,'');cp.otp=this.value" placeholder="Enter 6-digit OTP">
      <div class="split" style="margin-top:14px">
        <button type="button" onclick="cp.step='form';cp.otp='';cp.demoOtp='';msg='';render()">Back</button>
        <button type="button" onclick="sendPinOtp(true)" ${cp.busy ? "disabled" : ""}>Resend OTP</button>
      </div>
      <button class="p" onclick="changePin()" ${cp.busy ? "disabled" : ""}>${cp.busy ? "Verifying OTP…" : "Verify OTP & Update PIN"}</button>
    </div>`;
  }

  return `<div class="card">
    <div class="card-title">${IC.pin}<span>Change Account PIN</span></div>
    <p class="mu" style="margin:4px 0 10px">Enter your current PIN and new 6-digit PIN. An OTP will be sent to your linked mobile number to confirm.</p>
    <div class="meta-bar" style="margin-top:0;margin-bottom:8px">
      <span>Linked mobile: <b class="mono">${esc(me.mobile_masked)}</b></span>
      <span>Account: <b class="mono">•••• ${esc(me.last4)}</b></span>
    </div>
    <label class="field-label" for="cp-cur">Current PIN</label>
    <input id="cp-cur" class="mono-input" type="password" inputmode="numeric" maxlength="6" value="${esc(cp.current)}" oninput="this.value=this.value.replace(/\\D/g,'');cp.current=this.value" placeholder="••••••">
    <label class="field-label" for="cp-new">New 6-digit PIN</label>
    <input id="cp-new" class="mono-input" type="password" inputmode="numeric" maxlength="6" value="${esc(cp.next)}" oninput="this.value=this.value.replace(/\\D/g,'');cp.next=this.value" placeholder="••••••">
    <label class="field-label" for="cp-con">Confirm new PIN</label>
    <input id="cp-con" class="mono-input" type="password" inputmode="numeric" maxlength="6" value="${esc(cp.confirm)}" oninput="this.value=this.value.replace(/\\D/g,'');cp.confirm=this.value" placeholder="••••••">
    <button class="p" onclick="sendPinOtp(false)" ${cp.busy ? "disabled" : ""}>${cp.busy ? "Sending OTP…" : `Send OTP to ${esc(me.mobile_masked)}`}</button>
  </div>`;
}

async function linkMobile() {
  if (cp.busy) return;
  if (!/^\d{10}$/.test(cp.mobile)) { msg = "Enter a valid 10-digit mobile number."; return render("#cp-mobile"); }
  cp.busy = true; msg = ""; render();
  try {
    const r = await api("/link-mobile", "POST", { mobile: cp.mobile });
    cp.mobile = "";
    await load();
    msg = r.message;
  } catch (e) { msg = e.message; }
  cp.busy = false; render();
}

async function sendPinOtp(isResend) {
  if (cp.busy) return;
  if (!cp.current || !cp.next || !cp.confirm) { msg = "Fill in all PIN fields."; return render(); }
  if (!pinRules(cp.next).every(x => x[1])) { msg = "New PIN must be 6 digits, use at least 4 different digits and not be easy to guess."; return render(); }
  if (cp.next !== cp.confirm) { msg = "New PINs do not match."; return render(); }
  if (cp.current === cp.next) { msg = "New PIN must be different from your current PIN."; return render(); }
  cp.busy = true; msg = ""; render();
  try {
    const r = await api("/pin-otp", "POST", { currentPin: cp.current, newPin: cp.next });
    cp.step = "otp";
    cp.otp = "";
    cp.demoOtp = r.demo_otp || "";
    msg = isResend ? `New OTP sent to linked mobile ${r.mobile_masked}.` : r.message;
  } catch (e) { msg = e.message; }
  cp.busy = false; render("#cp-otp");
}

async function changePin() {
  if (cp.busy) return;
  if (!/^\d{6}$/.test(cp.otp)) { msg = "Enter the 6-digit OTP sent to your linked mobile."; return render("#cp-otp"); }
  cp.busy = true; msg = ""; render();
  try {
    await api("/change-pin", "POST", { currentPin: cp.current, newPin: cp.next, otp: cp.otp });
    cp = { current: "", next: "", confirm: "", otp: "", step: "form", demoOtp: "", mobile: "", busy: false };
    msg = "PIN changed successfully.";
  } catch (e) { msg = e.message; }
  cp.busy = false; render();
}

function homeV() {
  const t = (k, l, icon) => `<button class="${tab === k ? "on" : ""}" onclick="switchTab('${k}')">${icon}<span>${l}</span></button>`;
  return `<div class="app">
    <div id="idle" class="notice notice-warn" style="display:none">${IC.alert}<span></span></div>
    <div class="topbar">
      <div class="user-badge">
        <div class="brand-mark brand-mark-light">${LOGO_SVG}</div>
        <div class="user-meta">
          <h1>${esc(me.name)}</h1>
          <div class="acct-pill mono"><span class="status-dot" aria-hidden="true"></span><span>My Cash Manager · •••• ${esc(me.last4)}</span></div>
        </div>
      </div>
      <button class="btn-ghost" onclick="logout()">${IC.logout}<span>Finish</span></button>
    </div>
    <div class="nav-tabs">
      ${t("o", "Home", IC.home)}
      ${t("w", "Withdraw", IC.withdraw)}
      ${t("d", "Deposit", IC.deposit)}
      ${t("t", "Transfer", IC.transfer)}
      ${t("b", "Balance", IC.balance)}
      ${t("p", "PIN", IC.pin)}
    </div>
    ${msg ? `<div class="notice ${/(successfully|linked|OTP sent)/.test(msg) ? "notice-ok" : "notice-err"}">${/(successfully|linked|OTP sent)/.test(msg) ? IC.check : IC.alert}<span>${esc(msg)}</span></div>` : ""}
    <div class="panel-anim">${tab === "o" ? homeTab() : tab === "t" ? transferV() : tab === "b" ? balanceV() : tab === "p" ? changePinV() : cashV()}</div>
  </div>`;
}

// ---- Login & Register ----
const shell = h => `<div class="auth-wrap"><div class="auth-shell">
  <aside class="auth-aside">
    <div>
      <div class="brand-lockup">
        <div class="brand-mark">${LOGO_SVG}</div>
        <div>
          <div class="brand-title">My Cash Manager</div>
          <div class="brand-sub">Smart ATM Terminal</div>
        </div>
      </div>
      <div class="aside-copy">
        <div class="aside-rule"></div>
        <h2>Direct cash access, exact denomination control.</h2>
        <p>Manage deposits, planned withdrawals, live account balances, and PIN security from one dedicated terminal.</p>
      </div>
    </div>
    <div class="trust-list">
      <div class="trust-item">${IC.shield}<span>60-second inactivity auto-lock</span></div>
      <div class="trust-item">${IC.shield}<span>₹25,000 daily withdrawal protection</span></div>
      <div class="trust-item">${IC.shield}<span>Exact ₹50, ₹100, ₹200 & ₹500 dispenser</span></div>
    </div>
  </aside>
  <main class="auth-main">
    <div class="auth-header">
      <h1>${view === "login" ? "Terminal Sign In" : "Open Terminal Account"}</h1>
    </div>
    <div class="seg" style="margin-bottom:18px">
      <button type="button" class="${view === "login" ? "on" : ""}" onclick="go('login')">Log in</button>
      <button type="button" class="${view === "reg" ? "on" : ""}" onclick="go('reg')">Register</button>
    </div>
    <div class="panel-anim">${h}</div>
  </main>
</div></div>`;

const loginV = () => shell(`<form onsubmit="event.preventDefault();login()">
  ${msg ? `<div class="notice ${/registered/.test(msg) ? "notice-ok" : "notice-err"}">${/registered/.test(msg) ? IC.check : IC.alert}<span>${esc(msg)}</span></div>` : ""}
  <label class="field-label" for="l-user">Account number</label>
  <input id="l-user" class="mono-input" type="text" inputmode="numeric" autocomplete="username" maxlength="18" placeholder="9 to 18 digit account number" value="${esc(lf.user)}" oninput="this.value=this.value.replace(/\\D/g,'');lf.user=this.value">
  <label class="field-label" for="l-pin">6-digit PIN</label>
  <input id="l-pin" class="mono-input" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" placeholder="••••••" value="${esc(lf.pin)}" oninput="this.value=this.value.replace(/\\D/g,'');lf.pin=this.value">
  <button type="submit" class="p" ${busy ? "disabled" : ""}>${busy ? "Verifying credentials…" : "Log in to terminal"}</button>
</form>`);

const regV = () => shell(`<form onsubmit="event.preventDefault();register()">
  ${msg ? `<div class="notice notice-err">${IC.alert}<span>${esc(msg)}</span></div>` : ""}
  <div class="two-col">
    <div>
      <label class="field-label" for="r-name">Full name</label>
      <input id="r-name" type="text" autocomplete="name" maxlength="40" placeholder="Enter full name" value="${esc(rf.name)}" oninput="rf.name=this.value">
    </div>
    <div>
      <label class="field-label" for="r-mobile">Linked mobile number</label>
      <input id="r-mobile" class="mono-input" type="text" inputmode="numeric" autocomplete="tel" maxlength="10" placeholder="10-digit mobile" value="${esc(rf.mobile)}" oninput="this.value=this.value.replace(/\\D/g,'');rf.mobile=this.value">
    </div>
  </div>
  <div class="two-col">
    <div>
      <label class="field-label" for="r-user">Account number</label>
      <input id="r-user" class="mono-input" type="text" inputmode="numeric" maxlength="18" placeholder="9–18 digits" value="${esc(rf.user)}" oninput="this.value=this.value.replace(/\\D/g,'');rf.user=this.value">
    </div>
    <div>
      <label class="field-label" for="r-user2">Confirm account</label>
      <input id="r-user2" class="mono-input" type="text" inputmode="numeric" maxlength="18" placeholder="Re-enter number" value="${esc(rf.user2)}" oninput="this.value=this.value.replace(/\\D/g,'');rf.user2=this.value">
    </div>
  </div>
  <div class="two-col">
    <div>
      <label class="field-label" for="r-pin">Create 6-digit PIN</label>
      <input id="r-pin" class="mono-input" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="••••••" value="${esc(rf.pin)}" oninput="this.value=this.value.replace(/\\D/g,'');rf.pin=this.value;updReg()">
    </div>
    <div>
      <label class="field-label" for="r-pin2">Confirm PIN</label>
      <input id="r-pin2" class="mono-input" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="••••••" value="${esc(rf.pin2)}" oninput="this.value=this.value.replace(/\\D/g,'');rf.pin2=this.value;updReg()">
    </div>
  </div>
  <div id="rules" class="rules-box"></div>
  <button type="submit" class="p" ${busy ? "disabled" : ""}>${busy ? "Creating account…" : "Create account"}</button>
</form>`);

function render(focusSel) {
  $("#app").innerHTML = view === "login" ? loginV() : view === "reg" ? regV() : homeV();
  if (view === "reg") updReg();
  if (focusSel) { const el = $(focusSel); if (el) el.focus(); }
}

// ---- Tactile click ripple on all enabled buttons ----
document.addEventListener("pointerdown", e => {
  const btn = e.target.closest("button");
  if (!btn || btn.disabled) return;
  const r = btn.getBoundingClientRect();
  const size = Math.max(r.width, r.height);
  const wave = document.createElement("span");
  wave.className = "btn-ripple";
  wave.style.width = wave.style.height = size + "px";
  wave.style.left = (e.clientX ? e.clientX - r.left : r.width / 2) - size / 2 + "px";
  wave.style.top = (e.clientY ? e.clientY - r.top : r.height / 2) - size / 2 + "px";
  btn.appendChild(wave);
  wave.addEventListener("animationend", () => wave.remove(), { once: true });
  setTimeout(() => wave.remove(), 500);
}, true);

(async () => {
  if (token) { try { await load(); } catch (e) { token = ""; view = "login"; } }
  render(view === "login" ? "#l-user" : undefined);
})();
