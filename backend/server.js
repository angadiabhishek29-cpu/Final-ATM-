require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const os = require('os');

function createDatabase(file) {
  try {
    const Database = require('better-sqlite3');
    return new Database(file);
  } catch (err) {
    const { DatabaseSync } = require('node:sqlite');
    const sqliteDb = new DatabaseSync(file);
    sqliteDb.transaction = (fn) => (...args) => {
      sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        const result = fn(...args);
        sqliteDb.exec('COMMIT');
        return result;
      } catch (txErr) {
        try { sqliteDb.exec('ROLLBACK'); } catch {}
        throw txErr;
      }
    };
    return sqliteDb;
  }
}

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret-before-deployment';
const configuredDbFile = process.env.DB_FILE;
const DB_FILE = process.env.VERCEL
  ? (configuredDbFile && path.isAbsolute(configuredDbFile) && configuredDbFile.startsWith(os.tmpdir())
      ? configuredDbFile
      : path.join(os.tmpdir(), path.basename(configuredDbFile || 'smart_atm.db')))
  : (configuredDbFile || path.join(__dirname, 'smart_atm.db'));
if (process.env.VERCEL && !fs.existsSync(DB_FILE)) {
  const bundledDb = path.join(__dirname, 'smart_atm.db');
  if (fs.existsSync(bundledDb)) {
    try {
      fs.copyFileSync(bundledDb, DB_FILE);
      fs.chmodSync(DB_FILE, 0o666);
    } catch {}
  }
}
const db = createDatabase(DB_FILE);
const DENOMS = [500, 200, 100, 50];
const MAX_DEPOSIT_NOTES = Number.MAX_SAFE_INTEGER;
const DAILY_LIMIT = 25000;

const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '20kb' }));
app.use(express.static(FRONTEND_DIR));

// Database tables
 db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
 db.exec(`
 CREATE TABLE IF NOT EXISTS users (
   id INTEGER PRIMARY KEY AUTOINCREMENT,
   name TEXT NOT NULL,
   account TEXT NOT NULL UNIQUE,
   mobile TEXT,
   pin_hash TEXT NOT NULL,
   balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
   created_at INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS pin_otps (
   id INTEGER PRIMARY KEY AUTOINCREMENT,
   user_id INTEGER NOT NULL REFERENCES users(id),
   otp_hash TEXT NOT NULL,
   attempts INTEGER NOT NULL DEFAULT 0,
   used INTEGER NOT NULL DEFAULT 0,
   expires_at INTEGER NOT NULL,
   created_at INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS idx_pin_otps_user ON pin_otps(user_id, created_at DESC);
 CREATE TABLE IF NOT EXISTS atm_stock (
   denomination INTEGER PRIMARY KEY CHECK(denomination IN (50,100,200,500)),
   quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0)
 );
 CREATE TABLE IF NOT EXISTS transactions (
   id INTEGER PRIMARY KEY AUTOINCREMENT,
   user_id INTEGER NOT NULL REFERENCES users(id),
   type TEXT NOT NULL CHECK(type IN ('in','out')),
   kind TEXT NOT NULL DEFAULT 'cash',
   amount INTEGER NOT NULL CHECK(amount > 0),
   notes_json TEXT NOT NULL,
   created_at INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS idx_transactions_user_time ON transactions(user_id, created_at DESC);
 `);

// Migrate existing databases without mobile or transaction kind columns
const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
if (!userCols.includes('mobile')) db.exec('ALTER TABLE users ADD COLUMN mobile TEXT;');
const txCols = db.prepare('PRAGMA table_info(transactions)').all().map(c => c.name);
if (!txCols.includes('kind')) db.exec("ALTER TABLE transactions ADD COLUMN kind TEXT NOT NULL DEFAULT 'cash';");

// Initial demo cash inventory. Existing stock is never overwritten on restart.
const seedStock = db.prepare('INSERT OR IGNORE INTO atm_stock(denomination, quantity) VALUES (?, ?)');
[[500,100],[200,100],[100,100],[50,100]].forEach(([d,q]) => seedStock.run(d,q));

const now = () => Math.floor(Date.now() / 1000);
const fail = (res, status, error) => res.status(status).json({ error });
const total = notes => DENOMS.reduce((sum, d) => sum + d * (Number(notes?.[d]) || 0), 0);
const count = notes => DENOMS.reduce((sum, d) => sum + (Number(notes?.[d]) || 0), 0);

function cleanNotes(input, maxEach = 1000) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Select valid notes.');
  const notes = {};
  for (const d of DENOMS) {
    const value = input[d] === undefined ? 0 : Number(input[d]);
    if (!Number.isSafeInteger(value) || value < 0 || value > maxEach) throw new Error('Invalid note quantity.');
    notes[d] = value;
  }
  if (Object.keys(input).some(k => !DENOMS.includes(Number(k)))) throw new Error('Only ₹50, ₹100, ₹200 and ₹500 notes are accepted.');
  return notes;
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return fail(res, 401, 'Please log in.');
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return fail(res, 401, 'Your session has expired. Please log in again.');
  }
}

function getUser(id) {
  return db.prepare('SELECT id, name, account, mobile, balance FROM users WHERE id = ?').get(id);
}
const validMobile = m => /^\d{10}$/.test(m);
const maskMobile = m => m ? '••••••' + m.slice(-4) : '';
function hashOtp(userId, otp) {
  return crypto.createHmac('sha256', JWT_SECRET).update(`${userId}:${otp}`).digest('hex');
}
function getStock() {
  const rows = db.prepare('SELECT denomination, quantity FROM atm_stock').all();
  return Object.fromEntries(rows.map(r => [r.denomination, r.quantity]));
}
function withdrawnToday(userId) {
  const start = new Date(); start.setHours(0,0,0,0);
  const row = db.prepare("SELECT COALESCE(SUM(amount),0) AS amount FROM transactions WHERE user_id=? AND type='out' AND kind='cash' AND created_at>=?").get(userId, Math.floor(start.getTime()/1000));
  return row.amount;
}
function validPin(pin) {
  if (!/^\d{6}$/.test(pin)) return false;
  const common = ['000000','111111','222222','333333','444444','555555','666666','777777','888888','999999','123456','654321','121212','112233','123123','159753','147258','789456','696969','202020','101010','123321','007007','246810'];
  return new Set(pin).size >= 4 && !'0123456789'.includes(pin) && !'9876543210'.includes(pin) && !common.includes(pin);
}

// Bounded exact-change planner: finds a valid combination using current ATM stock.
function planNotes(amount, stock) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount % 50 !== 0) throw new Error('Enter an amount that is a multiple of ₹50.');
  const limit = amount / 50;
  const dp = Array(limit + 1).fill(null);
  dp[0] = { count: 0, notes: {500:0,200:0,100:0,50:0} };
  for (const d of DENOMS) {
    const units = d / 50;
    const available = Math.min(stock[d] || 0, Math.floor(limit / units));
    for (let k = 0; k < available; k++) {
      for (let value = limit; value >= units; value--) {
        const prev = dp[value - units];
        if (!prev) continue;
        const candidate = { count: prev.count + 1, notes: {...prev.notes, [d]: prev.notes[d] + 1} };
        if (!dp[value] || candidate.count < dp[value].count) dp[value] = candidate;
      }
    }
  }
  return dp[limit]?.notes || null;
}

app.post('/api/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const account = String(req.body.account || '').trim();
    const mobile = String(req.body.mobile || '').trim();
    const pin = String(req.body.pin || '');
    if (name.length < 2 || name.length > 40) return fail(res, 400, 'Enter a valid full name.');
    if (!/^\d{9,18}$/.test(account)) return fail(res, 400, 'Account number must contain 9 to 18 digits.');
    if (!validMobile(mobile)) return fail(res, 400, 'Enter a valid 10-digit mobile number.');
    if (!validPin(pin)) return fail(res, 400, 'PIN must be 6 digits, use at least 4 different digits and not be easy to guess.');
    const hash = await bcrypt.hash(pin, 12);
    db.prepare('INSERT INTO users(name, account, mobile, pin_hash, balance, created_at) VALUES(?,?,?,?,?,?)').run(name, account, mobile, hash, 0, now());
    res.status(201).json({ message: 'Account registered.' });
  } catch (e) {
    if (String(e.code).includes('SQLITE_CONSTRAINT') || String(e.errstr).includes('constraint') || String(e.message).includes('constraint failed')) return fail(res, 409, 'This account number is already registered.');
    return fail(res, 500, 'Could not create account.');
  }
});

app.post('/api/login', async (req, res) => {
  const account = String(req.body.account || '').trim();
  const pin = String(req.body.pin || '');
  const user = db.prepare('SELECT id, pin_hash FROM users WHERE account=?').get(account);
  if (!user || !(await bcrypt.compare(pin, user.pin_hash))) return fail(res, 401, 'Incorrect account number or PIN.');
  const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '15m' });
  res.json({ token });
});

app.post('/api/logout', auth, (req, res) => res.json({ message: 'Logged out.' }));
app.post('/api/link-mobile', auth, async (req, res) => {
  try {
    const mobile = String(req.body.mobile || '').trim();
    const currentPin = String(req.body.currentPin || '');
    if (!validMobile(mobile)) return fail(res, 400, 'Enter a valid 10-digit mobile number.');
    const user = db.prepare('SELECT mobile, pin_hash FROM users WHERE id=?').get(req.user.id);
    if (!user) return fail(res, 404, 'Account not found.');
    if (user.mobile && !(await bcrypt.compare(currentPin, user.pin_hash))) {
      return fail(res, 400, 'Enter your current PIN to update your linked mobile number.');
    }
    db.prepare('UPDATE users SET mobile=? WHERE id=?').run(mobile, req.user.id);
    res.json({ message: 'Mobile number linked to your account.', mobile_masked: maskMobile(mobile) });
  } catch (e) { return fail(res, 500, 'Could not link mobile number.'); }
});
app.post('/api/pin-otp', auth, async (req, res) => {
  try {
    const currentPin = String(req.body.currentPin || '');
    const newPin = String(req.body.newPin || '');
    const user = db.prepare('SELECT mobile, pin_hash FROM users WHERE id=?').get(req.user.id);
    if (!user) return fail(res, 404, 'Account not found.');
    if (!user.mobile) return fail(res, 400, 'Link a mobile number to your bank account first.');
    if (!(await bcrypt.compare(currentPin, user.pin_hash))) return fail(res, 400, 'Current PIN is incorrect.');
    if (!validPin(newPin)) return fail(res, 400, 'New PIN must be 6 digits, use at least 4 different digits and not be easy to guess.');
    if (currentPin === newPin) return fail(res, 400, 'New PIN must be different from your current PIN.');
    const otp = String(crypto.randomInt(100000, 1000000));
    const ts = now();
    db.prepare('UPDATE pin_otps SET used=1 WHERE user_id=? AND used=0').run(req.user.id);
    db.prepare('INSERT INTO pin_otps(user_id, otp_hash, expires_at, created_at) VALUES(?,?,?,?)').run(req.user.id, hashOtp(req.user.id, otp), ts + 300, ts);
    console.log(`[SMS -> ${maskMobile(user.mobile)}] Smart ATM PIN change OTP: ${otp} (valid 5 min)`);
    res.json({
      message: `OTP sent to linked mobile ${maskMobile(user.mobile)}.`,
      mobile_masked: maskMobile(user.mobile),
      expires_in: 300,
      demo_otp: otp
    });
  } catch (e) { return fail(res, 500, 'Could not send OTP.'); }
});
app.post('/api/change-pin', auth, async (req, res) => {
  try {
    const currentPin = String(req.body.currentPin || '');
    const newPin = String(req.body.newPin || '');
    const otp = String(req.body.otp || '').trim();
    const user = db.prepare('SELECT mobile, pin_hash FROM users WHERE id=?').get(req.user.id);
    if (!user) return fail(res, 404, 'Account not found.');
    if (!user.mobile) return fail(res, 400, 'Link a mobile number to your bank account first.');
    if (!(await bcrypt.compare(currentPin, user.pin_hash))) return fail(res, 400, 'Current PIN is incorrect.');
    if (!validPin(newPin)) return fail(res, 400, 'New PIN must be 6 digits, use at least 4 different digits and not be easy to guess.');
    if (currentPin === newPin) return fail(res, 400, 'New PIN must be different from your current PIN.');
    if (!/^\d{6}$/.test(otp)) return fail(res, 400, 'Enter the 6-digit OTP sent to your linked mobile.');
    const rec = db.prepare('SELECT id, otp_hash, attempts, expires_at FROM pin_otps WHERE user_id=? AND used=0 ORDER BY id DESC LIMIT 1').get(req.user.id);
    if (!rec) return fail(res, 400, 'Request an OTP first.');
    if (rec.expires_at < now()) return fail(res, 400, 'OTP has expired. Request a new OTP.');
    if (rec.attempts >= 5) return fail(res, 400, 'Too many incorrect OTP attempts. Request a new OTP.');
    const expected = Buffer.from(rec.otp_hash, 'hex');
    const actual = Buffer.from(hashOtp(req.user.id, otp), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      db.prepare('UPDATE pin_otps SET attempts=attempts+1 WHERE id=?').run(rec.id);
      return fail(res, 400, 'Incorrect OTP.');
    }
    db.prepare('UPDATE pin_otps SET used=1 WHERE id=?').run(rec.id);
    const hash = await bcrypt.hash(newPin, 12);
    db.prepare('UPDATE users SET pin_hash=? WHERE id=?').run(hash, req.user.id);
    res.json({ message: 'PIN changed successfully.' });
  } catch (e) { return fail(res, 500, 'Could not change PIN.'); }
});
app.get('/api/me', auth, (req, res) => {
  const user = getUser(req.user.id);
  if (!user) return fail(res, 404, 'Account not found.');
  const today = withdrawnToday(user.id);
  res.json({
    name: user.name,
    balance: user.balance,
    last4: user.account.slice(-4),
    has_mobile: Boolean(user.mobile),
    mobile_masked: maskMobile(user.mobile),
    daily_limit: DAILY_LIMIT,
    withdrawn_today: today
  });
});
app.get('/api/transactions', auth, (req, res) => {
  const rows = db.prepare('SELECT type, kind, amount, notes_json, created_at FROM transactions WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT 200').all(req.user.id);
  res.json({ transactions: rows.map(r => ({ type: r.type, kind: r.kind || 'cash', amount: r.amount, notes: JSON.parse(r.notes_json), created_at: r.created_at })) });
});
app.get('/api/stock', auth, (req, res) => res.json({ stock: getStock() }));

app.post('/api/plan', auth, (req, res) => {
  try {
    const amount = Number(req.body.amount);
    const user = getUser(req.user.id);
    if (!user) return fail(res, 404, 'Account not found.');
    if (amount > user.balance) return fail(res, 400, 'Insufficient account balance.');
    if (withdrawnToday(user.id) + amount > DAILY_LIMIT) return fail(res, 400, 'Daily withdrawal limit exceeded.');
    const notes = planNotes(amount, getStock());
    if (!notes) return fail(res, 400, 'ATM does not have the required note combination for this amount.');
    res.json({ notes });
  } catch (e) { return fail(res, 400, e.message); }
});

const performCash = db.transaction((userId, mode, notes) => {
  const amount = total(notes);
  if (!amount || amount % 50 !== 0) throw new Error('Select notes for a valid amount.');
  const user = getUser(userId);
  if (!user) throw new Error('Account not found.');
  if (mode === 'out') {
    if (amount > user.balance) throw new Error('Insufficient account balance.');
    if (withdrawnToday(userId) + amount > DAILY_LIMIT) throw new Error('Daily withdrawal limit exceeded.');
    const stock = getStock();
    for (const d of DENOMS) if (notes[d] > stock[d]) throw new Error(`Only ${stock[d]} notes of ₹${d} are available in the ATM.`);
    const updateStock = db.prepare('UPDATE atm_stock SET quantity=quantity-? WHERE denomination=?');
    for (const d of DENOMS) updateStock.run(notes[d], d);
    db.prepare('UPDATE users SET balance=balance-? WHERE id=?').run(amount, userId);
  } else {
    db.prepare('UPDATE users SET balance=balance+? WHERE id=?').run(amount, userId);
    const updateStock = db.prepare('UPDATE atm_stock SET quantity=quantity+? WHERE denomination=?');
    for (const d of DENOMS) updateStock.run(notes[d], d);
  }
  db.prepare('INSERT INTO transactions(user_id,type,amount,notes_json,created_at) VALUES(?,?,?,?,?)').run(userId, mode === 'in' ? 'in' : 'out', amount, JSON.stringify(notes), now());
  const balance = getUser(userId).balance;
  const stock = getStock();
  const low = DENOMS.filter(d => stock[d] < 10);
  return { amount, balance, notes, created_at: now(), low };
});

app.post('/api/withdraw', auth, (req, res) => {
  try {
    const notes = cleanNotes(req.body.notes);
    if (count(notes) === 0) return fail(res, 400, 'Choose some notes.');
    const result = performCash(req.user.id, 'out', notes);
    res.json(result);
  } catch (e) { return fail(res, 400, e.message || 'Withdrawal failed.'); }
});
app.post('/api/deposit', auth, (req, res) => {
  try {
    const notes = cleanNotes(req.body.notes, Number.MAX_SAFE_INTEGER);
    if (count(notes) === 0) return fail(res, 400, 'Choose some notes.');
    const result = performCash(req.user.id, 'in', notes);
    res.json(result);
  } catch (e) { return fail(res, 400, e.message || 'Deposit failed.'); }
});

app.post('/api/transfer/verify', auth, (req, res) => {
  const toAccount = String(req.body.toAccount || '').trim();
  if (!/^\d{9,18}$/.test(toAccount)) return fail(res, 400, 'Recipient account number must contain 9 to 18 digits.');
  const sender = getUser(req.user.id);
  if (!sender) return fail(res, 404, 'Account not found.');
  if (sender.account === toAccount) return fail(res, 400, 'Cannot transfer money to your own account.');
  const recipient = db.prepare('SELECT id, name, account FROM users WHERE account=?').get(toAccount);
  if (!recipient) return fail(res, 404, 'Recipient account not found.');
  res.json({ name: recipient.name, last4: recipient.account.slice(-4) });
});

const performTransfer = db.transaction((senderId, toAccount, amount, note) => {
  const sender = getUser(senderId);
  if (!sender) throw new Error('Account not found.');
  if (sender.account === toAccount) throw new Error('Cannot transfer money to your own account.');
  const recipient = db.prepare('SELECT id, name, account FROM users WHERE account=?').get(toAccount);
  if (!recipient) throw new Error('Recipient account not found.');
  if (amount > sender.balance) throw new Error('Insufficient account balance.');
  const ts = now();
  db.prepare('UPDATE users SET balance=balance-? WHERE id=?').run(amount, sender.id);
  db.prepare('UPDATE users SET balance=balance+? WHERE id=?').run(amount, recipient.id);
  const outMeta = JSON.stringify({ party_name: recipient.name, party_last4: recipient.account.slice(-4), note });
  const inMeta = JSON.stringify({ party_name: sender.name, party_last4: sender.account.slice(-4), note });
  db.prepare("INSERT INTO transactions(user_id,type,kind,amount,notes_json,created_at) VALUES(?,?,?,?,?,?)").run(sender.id, 'out', 'transfer', amount, outMeta, ts);
  db.prepare("INSERT INTO transactions(user_id,type,kind,amount,notes_json,created_at) VALUES(?,?,?,?,?,?)").run(recipient.id, 'in', 'transfer', amount, inMeta, ts);
  return {
    amount,
    balance: getUser(sender.id).balance,
    to_name: recipient.name,
    to_last4: recipient.account.slice(-4),
    note,
    created_at: ts
  };
});

app.post('/api/transfer', auth, async (req, res) => {
  try {
    const toAccount = String(req.body.toAccount || '').trim();
    const amount = Number(req.body.amount);
    const pin = String(req.body.pin || '');
    const note = String(req.body.note || '').trim().slice(0, 60);
    if (!/^\d{9,18}$/.test(toAccount)) return fail(res, 400, 'Recipient account number must contain 9 to 18 digits.');
    if (!Number.isSafeInteger(amount) || amount <= 0) return fail(res, 400, 'Enter a valid whole-rupee transfer amount.');
    const senderAuth = db.prepare('SELECT pin_hash FROM users WHERE id=?').get(req.user.id);
    if (!senderAuth || !(await bcrypt.compare(pin, senderAuth.pin_hash))) return fail(res, 400, 'Incorrect PIN.');
    const result = performTransfer(req.user.id, toAccount, amount, note);
    res.json(result);
  } catch (e) { return fail(res, 400, e.message || 'Transfer failed.'); }
});

app.get('*', (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'index.html')));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Smart ATM server running at http://localhost:${PORT}`));
}

module.exports = app;
