# Smart ATM — My Cash Manager

Full-stack Smart ATM terminal with separated `frontend/` and `backend/` folders.

## Project Structure
- `frontend/` — Static HTML, CSS, and vanilla JS client (`index.html`, `styles.css`, `app.js`)
- `backend/` — Node.js + Express + SQLite API server (`server.js`, `package.json`, `.env.example`)

## Features
- Account registration with linked 10-digit mobile number and strong 6-digit PIN rules
- Session login with JWT authentication and 60-second inactivity auto-lock
- Balance check & monthly inflow/outflow summary
- Cash deposit & planned withdrawal (exact ₹500, ₹200, ₹100, ₹50 note inventory & optimizer)
- Account-to-account money transfer with recipient verification, PIN authorization, and remarks
- PIN update protected by OTP sent to the account's linked mobile number

## Quick Start (Windows PowerShell)
1. Open terminal in `backend`:
   ```powershell
   cd backend
   ```
2. Install dependencies:
   ```powershell
   npm install
   ```
3. Create your `.env` file:
   ```powershell
   Copy-Item .env.example .env
   ```
4. Start the server:
   ```powershell
   npm start
   ```
5. Open `http://localhost:3000` in your browser (or serve `frontend/` separately on another local port—CORS is enabled).
