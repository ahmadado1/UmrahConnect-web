// Known email providers (same list as the SQL function email_domain_trusted in the app's
// supabase/migrations/20261206120000_fake_account_guard.sql — keep both in sync).
// Accounts from other domains still work, but don't count for agencies until an admin marks them real.
export const TRUSTED_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.fr", "yahoo.co.uk", "yahoo.in", "yahoo.com.ng", "ymail.com", "rocketmail.com",
  "hotmail.com", "hotmail.fr", "hotmail.co.uk", "outlook.com", "outlook.fr", "live.com", "live.fr", "live.co.uk", "msn.com",
  "icloud.com", "me.com", "mac.com", "privaterelay.appleid.com", "aol.com", "proton.me", "protonmail.com", "pm.me", "zoho.com",
  "yandex.com", "yandex.ru", "mail.ru", "gmx.com", "gmx.de", "gmx.fr", "web.de", "orange.fr", "free.fr", "laposte.net", "sfr.fr",
  "wanadoo.fr", "qq.com", "163.com", "rediffmail.com", "myumrahconnect.com",
])

export function emailDomain(email: string | null | undefined) {
  return String(email ?? "").toLowerCase().split("@")[1] ?? ""
}
