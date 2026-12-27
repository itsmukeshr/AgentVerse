# Supabase Authentication, Google OAuth & Email SMTP Setup Guide

Follow this beginner-friendly step-by-step guide to connect your **AgentVerse** app to a live **Supabase** project with Google Login, Email/Password verification, Resend SMTP delivery, and your first **ADMIN** account.

> **Security Rule:** Never commit `.env` files, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, Google OAuth Client Secret, or Resend SMTP passwords to GitHub.

---

## 1. Create a Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and sign in.
2. Click **New Project**, choose an organization, set a project name (`agentverse`), choose a strong database password, select the closest region, and click **Create new project**.

## 2. Get Your Supabase URL & API Keys
1. Open **Project Settings → API Keys**.
2. Copy:
   - **Project URL** (e.g., `https://abcdefghijklm.supabase.co`)
   - **Publishable key** (`sb_publishable_...`) — safe for the React frontend
   - **Secret key** (`sb_secret_...`) — **backend ONLY**, never put in `frontend/.env`!

## 3. Run the AgentVerse Database Schema & RLS Policies
1. In Supabase Dashboard, open **SQL Editor → New Query**.
2. Paste the full contents of [`supabase/migrations/001_agentverse_auth_schema.sql`](../supabase/migrations/001_agentverse_auth_schema.sql).
3. Click **Run**. This creates:
   - `public.profiles` (`id`, `full_name`, `email`, `role`, `is_active`, `email_verified`, `avatar_url`, `auth_provider`, `created_at`, `updated_at`)
   - `public.audit_logs`
   - `public.user_documents`
   - Automatic `on_auth_user_created` trigger (assigns `USER` role by default to both Email & Google signups — never trusts client roles)
   - Trigger blocking non-admins from modifying `role`, `is_active`, or `email_verified`
   - Strict **Row Level Security (RLS)** policies on all tables

## 4. Configure Environment Variables

### Frontend (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
VITE_API_BASE_URL=
```

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:
```env
SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
SUPABASE_SECRET_KEY=sb_secret_YOUR_KEY
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
```

## 5. Configure Supabase Redirect URLs
1. Open **Authentication → URL Configuration** in Supabase Dashboard.
2. Set **Site URL**:
   - Local dev: `http://localhost:5173`
   - Production: `https://your-deployed-frontend-domain.com`
3. Under **Redirect URLs**, add:
   - `http://localhost:5173/auth/callback`
   - `http://localhost:5173/reset-password`
   - *(and your production domain equivalents when deployed)*

## 6. Configure Google OAuth (Continue with Google)
1. Go to [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure **OAuth consent screen** (External, fill App Name = `AgentVerse`, support email, save).
3. Click **Create Credentials → OAuth client ID → Web application**.
4. Add **Authorized JavaScript origins**:
   - `http://localhost:5173`
   - *(and your production frontend URL)*
5. Add **Authorized redirect URI** (copy your exact Supabase callback URL from Supabase Dashboard → Authentication → Providers → Google):
   - `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
6. Copy the generated **Client ID** and **Client Secret**.
7. Back in **Supabase Dashboard → Authentication → Providers → Google**:
   - Toggle **Google** ON.
   - Paste **Client ID** and **Client Secret** (never put the Client Secret in React!).
   - Click **Save**.

> **Duplicate accounts protection:** Supabase links/matches verified Google identities by email automatically according to your Auth identity-linking settings. Verify **Authentication → Providers → Email → Confirm email** is enabled.

## 7. Configure Real Email Delivery (Resend SMTP) & Branded Templates
Supabase's built-in mailer is heavily rate-limited for testing only. Use **Resend** for reliable real emails:
1. Create a free account at [https://resend.com](https://resend.com), verify your domain (or use Resend's sandbox sender during testing), and generate an **API Key**.
2. In **Supabase Dashboard → Project Settings → Authentication → SMTP Settings**:
   - Enable **Custom SMTP**
   - **Host**: `smtp.resend.com`
   - **Port**: `465`
   - **Username**: `resend`
   - **Password**: *your Resend API key*
   - **Sender email**: `no-reply@your-verified-domain.com`
   - **Sender name**: `AgentVerse`
3. In **Supabase Dashboard → Authentication → Email Templates**, paste our branded HTML templates:
   - **Confirm signup**: [`supabase/email-templates/confirm-signup.html`](../supabase/email-templates/confirm-signup.html) (Subject: `Welcome to AgentVerse – Verify Your Email`)
   - **Reset password**: [`supabase/email-templates/reset-password.html`](../supabase/email-templates/reset-password.html) (Subject: `Reset Your AgentVerse Password`)
   - **Change email address**: [`supabase/email-templates/change-email.html`](../supabase/email-templates/change-email.html) (Subject: `Confirm Your Email Change — AgentVerse`)

## 8. Provision Your First ADMIN Account
1. Start AgentVerse and register your own account normally (Email + Password and click the verification link, **or** Continue with Google).
2. Open [`supabase/seed_first_admin.sql`](../supabase/seed_first_admin.sql).
3. Replace `'your-admin-email@example.com'` with your verified email.
4. Run it once in **Supabase Dashboard → SQL Editor**.
5. Sign out and sign back in — you will be redirected automatically to `/admin/dashboard`!

## 9. Run Backend & Frontend
### Backend
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
### Frontend
```powershell
cd frontend
npm run dev
```
Open `http://localhost:5173`.

## 10. End-to-End Verification Checklist
- [ ] **Email Registration**: Create account on `/register` → redirects to `/verify-email` → click link in inbox → lands on `/user/dashboard` with role `USER`.
- [ ] **Unverified Blocking**: Try logging in before clicking the email link → blocked and redirected to `/verify-email`.
- [ ] **Resend Email Cooldown**: On `/verify-email`, clicking Resend triggers a 60-second cooldown.
- [ ] **Google OAuth**: Click **Continue with Google** on `/login` → select account → lands on `/user/dashboard` (or `/admin/dashboard` for admins).
- [ ] **Forgot / Reset Password**: Click **Forgot Password?** → receive email → set new password on `/reset-password` → sign in with new password.
- [ ] **User Isolation**: Upload `Placement.pdf` as User A and `Internship.pdf` as User B → verify User A never sees User B's files, chunks, chats, agent runs, or reports.
- [ ] **RBAC**: As `USER`, manually visit `/admin/dashboard` → redirected to `/user/dashboard`; calling `/api/admin/overview` returns `403`.
- [ ] **Admin Portal**: Log in as `ADMIN` → manage roles, activate/deactivate accounts, inspect aggregate telemetry & health without viewing private user documents.
