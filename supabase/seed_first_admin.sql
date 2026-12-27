-- ============================================================================
-- AgentVerse — Secure First Admin Provisioning Script
-- ============================================================================
-- HOW TO USE:
-- 1. First, register your own account normally through AgentVerse (Email+Password
--    and verify email, OR Continue with Google).
-- 2. Replace 'your-admin-email@example.com' below with your verified email.
-- 3. Run this query once in Supabase Dashboard -> SQL Editor.
--
-- NEVER hardcode admin passwords or create a public admin signup route.
-- ============================================================================

UPDATE public.profiles
SET role = 'ADMIN',
    is_active = TRUE,
    updated_at = NOW()
WHERE LOWER(email) = LOWER('your-admin-email@example.com')
  AND email_verified = TRUE;

-- Verify the update succeeded:
SELECT id, full_name, email, role, is_active, email_verified, updated_at
FROM public.profiles
WHERE role = 'ADMIN';
