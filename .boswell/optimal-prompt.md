Okay, Claude, we're diving into the `captable` repository.

This is a Next.js/React application designed to be a private, custom-built cap table management tool for COARE Holdings. It tracks shareholder ownership, stock certificates, employee options, vesting schedules, and potential valuations, effectively replacing expensive commercial solutions for this specific company.

**Already Fixed:**
*   Initial setup issues with Neon not being connected have been resolved.

**Your Immediate Focus (CRITICAL/HIGH issues, address in order):**

1.  **[CRITICAL] Authentication Rearchitect:** The current system is catastrophically insecure.
    *   **Eliminate hardcoded plaintext password:** `README.md` and `src/App.tsx`. The password `coare2026` must be removed from source files and git history.
    *   **Implement Server-Side Authentication:** The entire client-side authentication (`src/App.tsx`) is trivially bypassable. We need a robust backend for user authentication. Adhere to the "Custom JWT – No Supabase Auth" standard. This will require introducing an API layer.
    *   **Implement Server-Side Authorization:** Currently, there's no backend and thus no authorization. Every authenticated user has full read/write access. This must be rebuilt with proper access controls via the new API.

2.  **[CRITICAL] Data Storage Security:**
    *   **Remove sensitive data from `localStorage`:** `src/storage.ts` directly stores financial data like shareholder names, ownership, and valuations in plaintext. This is a critical data breach risk. All sensitive data must be securely managed via the new backend.

3.  **[CRITICAL] Dependency Management:**
    *   **Generate a lockfile:** `package.json` (root). Resolve `ENOLOCK` issues to enable dependency auditing. Ensure proper lockfile generation for `npm`.

4.  **[HIGH] Secret Management:**
    *   **Rewriting Git History:** The password `coare2026` is permanently embedded in git history (`commit 6c9b04f`). A `git rebase --interactive` or `git filter-repo` will be necessary to purge this secret.
    *   **Configure `.gitignore`:** Ensure `.env` is properly ignored to prevent future accidental secret commits.

5.  **[HIGH] Security Headers & Policies:**
    *   **Implement Content Security Policy (CSP):** Configure a `Content-Security-Policy` header in `vercel.json` or as a meta tag to mitigate XSS risks.
    *   **Configure HSTS & Other Security Headers:** Add `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` to `vercel.json` to enforce HTTPS and protect against common web vulnerabilities.

6.  **[HIGH] Input Validation:**
    *   **Shift validation to the backend:** While `zod` and `react-hook-form` provide good client-side validation, with the introduction of the backend, all critical input validation must also occur server-side to prevent malicious data injection.

**Key Standards to Enforce:**
*   **Database:** Utilize Neon if a database is required for the new backend (as per "Neon Only" standard).
*   **Authentication:** Custom JWT-based solution for the backend, NOT Supabase Auth.
*   **Secrets:** All environment variables and secrets must be managed securely (e.g., `.env`, Vercel environment variables), not hardcoded or committed to git.
*   **`.gitignore`:** Always include `.env` and other generated files as per standard.
*   **Edge Runtime:** Keep in mind the possibility