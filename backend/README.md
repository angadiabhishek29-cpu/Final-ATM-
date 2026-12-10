# Smart ATM Backend

Node.js + Express + SQLite backend for the included Smart ATM frontend.

## Requirements
- Node.js 20 or later (Node.js 22 is recommended)

## Setup (Windows PowerShell)
1. Open this folder in VS Code.
2. Open Terminal and make sure the terminal path ends in `backend`.
3. Install dependencies:
   ```powershell
   npm install
   ```
4. Create your environment file:
   ```powershell
   Copy-Item .env.example .env
   ```
5. Start the server:
   ```powershell
   npm start
   ```
6. Open `http://localhost:3000` in your browser (or serve the separate `frontend` folder directly—CORS is enabled for local origins).

The SQLite database file `smart_atm.db` is created automatically. Do not delete it if you want to keep registered accounts, balances, transactions and ATM cash stock.

## Included features
- Account registration and secure PIN hashing
- Login with a signed session token
- Shared SQLite account and ATM cash inventory
- Balance check and transaction history
- Deposits add to account balance and ATM note stock
- Withdrawals reduce account balance and ATM note stock
- Exact note-combination planning using available ₹500, ₹200, ₹100 and ₹50 notes
- ₹25,000 daily withdrawal limit (configurable in `server.js`)

## Important
This is a college-project/demo ATM. It is not connected to a real bank. For public deployment, use HTTPS, a strong private `JWT_SECRET`, rate limiting, audit logging, secure operational controls and a proper banking integration. The included initial ATM stock is demo stock and is seeded only when the database is first created.
