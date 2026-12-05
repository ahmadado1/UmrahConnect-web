// Admin: accounts that look fake (Dec 2026: one person made 40+ "pilgrims" on one phone with temp-mail).
// GET  → accounts with at least one warning sign, newest first, plus a count per agency.
// POST → { userIds: string[], action: "real" | "fake" | "delete" }
//        real / fake: saved in account_reviews (real = counts anyway, fake = never counts).
//        delete: removes the accounts for good (only accounts that are not admins or agencies).
import { NextResponse } from "next/server"
import { emailDomain, TRUSTED_EMAIL_DOMAINS } from "@/lib/emailTrust"
import { requireAdmin } from "@/lib/requireAdmin"
import { getSupabaseAdmin } from "@/lib/supabaseAdmin"

export const dynamic = "force-dynamic"

type Flag = "unknown_email" | "blocked_email" | "same_phone_device" | "shared_phone_number" | "never_back"

function denied(status: 401 | 403) {
  return NextResponse.json({ error: status === 401 ? "Log in again." : "Only an admin can see this." }, { status })
}

/** Every row of a table (Supabase returns at most 1,000 rows per request). */
async function all<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = []
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await fetchPage(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return out
}

export async function GET(request: Request) {
  const gate = await requireAdmin(request)
  if (!("user" in gate)) return denied(gate.status)
  const admin = getSupabaseAdmin()
  try {
    // All accounts.
    const users: { id: string; email?: string; created_at: string; last_sign_in_at?: string | null; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }[] = []
    for (let page = 1; page <= 50; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
      if (error) throw new Error(error.message)
      users.push(...(data.users as typeof users))
      if (data.users.length < 1000) break
    }

    const [pilgrims, agents, devices, days, reviews, profiles] = await Promise.all([
      all<{ user_id: string; agent_id: string }>((f, t) => admin.from("agent_pilgrims").select("user_id, agent_id").range(f, t)),
      all<{ id: string; agency_name: string | null; business_name: string | null; user_id: string | null; owner_user_id: string | null }>((f, t) =>
        admin.from("agents").select("id, agency_name, business_name, user_id, owner_user_id").range(f, t),
      ),
      all<{ device_id: string; user_id: string; first_seen: string }>((f, t) => admin.from("account_devices").select("device_id, user_id, first_seen").range(f, t)).catch(() => []),
      all<{ user_id: string; day: string }>((f, t) => admin.from("account_active_days").select("user_id, day").range(f, t)).catch(() => []),
      all<{ user_id: string; status: "real" | "fake"; note: string }>((f, t) => admin.from("account_reviews").select("user_id, status, note").range(f, t)).catch(() => []),
      all<{ id: string; role: string }>((f, t) => admin.from("profiles").select("id, role").range(f, t)),
    ])
    const blockedDomains = new Set<string>()
    {
      const doms = users.map((u) => emailDomain(u.email)).filter(Boolean)
      const unique = [...new Set(doms)]
      for (let i = 0; i < unique.length; i += 500) {
        const { data } = await admin.from("blocked_email_domains").select("domain").in("domain", unique.slice(i, i + 500))
        for (const row of data ?? []) blockedDomains.add(row.domain as string)
      }
    }

    const agencyName = new Map(agents.map((a) => [a.id, a.agency_name || a.business_name || "Agency"]))
    const agencyOf = new Map(pilgrims.map((p) => [p.user_id, p.agent_id]))
    const ownsAgency = new Set(agents.flatMap((a) => [a.user_id, a.owner_user_id]).filter(Boolean) as string[])
    const role = new Map(profiles.map((p) => [p.id, p.role]))
    const review = new Map(reviews.map((r) => [r.user_id, r]))
    const daysUsed = new Map<string, number>()
    for (const d of days) daysUsed.set(d.user_id, (daysUsed.get(d.user_id) ?? 0) + 1)

    // Accounts per phone (device) and per typed phone number.
    const perDevice = new Map<string, string[]>()
    for (const d of [...devices].sort((a, b) => a.first_seen.localeCompare(b.first_seen))) {
      perDevice.set(d.device_id, [...(perDevice.get(d.device_id) ?? []), d.user_id])
    }
    const deviceCount = new Map<string, number>()
    for (const ids of perDevice.values()) for (const id of ids) deviceCount.set(id, Math.max(deviceCount.get(id) ?? 0, ids.length))
    const phoneOf = (u: (typeof users)[number]) => String(u.user_metadata?.phone ?? "").replace(/\D/g, "")
    const perPhone = new Map<string, number>()
    for (const u of users) {
      const p = phoneOf(u)
      if (p.length >= 7) perPhone.set(p, (perPhone.get(p) ?? 0) + 1)
    }

    const guardStart = Date.parse("2026-12-06")
    const rows = users
      .filter((u) => role.get(u.id) !== "admin" && !ownsAgency.has(u.id))
      .map((u) => {
        const domain = emailDomain(u.email)
        const provider = String(u.app_metadata?.provider ?? "")
        const providers = (u.app_metadata?.providers as string[] | undefined) ?? []
        const viaGoogleApple = ["google", "apple"].includes(provider) || providers.some((p) => p === "google" || p === "apple")
        const flags: Flag[] = []
        if (domain && blockedDomains.has(domain)) flags.push("blocked_email")
        else if (domain && !TRUSTED_EMAIL_DOMAINS.has(domain) && !viaGoogleApple) flags.push("unknown_email")
        if ((deviceCount.get(u.id) ?? 0) > 3) flags.push("same_phone_device")
        const phone = phoneOf(u)
        if (phone.length >= 7 && (perPhone.get(phone) ?? 0) > 3) flags.push("shared_phone_number")
        if (Date.parse(u.created_at) >= guardStart && Date.now() - Date.parse(u.created_at) > 3 * 86400000 && (daysUsed.get(u.id) ?? 0) < 2) flags.push("never_back")
        const agentId = agencyOf.get(u.id)
        return {
          id: u.id,
          email: u.email ?? "",
          name: String(u.user_metadata?.full_name ?? ""),
          phone: String(u.user_metadata?.phone ?? ""),
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at ?? null,
          agency: agentId ? agencyName.get(agentId) ?? "Agency" : "",
          accounts_on_phone: deviceCount.get(u.id) ?? 0,
          days_used: daysUsed.get(u.id) ?? 0,
          review: review.get(u.id)?.status ?? null,
          flags,
        }
      })
      .filter((r) => r.flags.length > 0 || r.review === "fake")
      .sort((a, b) => b.created_at.localeCompare(a.created_at))

    // Per agency: how many of its "pilgrims" look fake.
    const byAgency = new Map<string, { agency: string; suspicious: number; total: number }>()
    for (const p of pilgrims) {
      const name = agencyName.get(p.agent_id) ?? "Agency"
      const row = byAgency.get(p.agent_id) ?? { agency: name, suspicious: 0, total: 0 }
      row.total++
      byAgency.set(p.agent_id, row)
    }
    for (const r of rows) {
      const agentId = agencyOf.get(r.id)
      if (agentId && r.review !== "real") byAgency.get(agentId)!.suspicious++
    }
    const agencies = [...byAgency.values()].filter((a) => a.suspicious > 0).sort((a, b) => b.suspicious - a.suspicious)

    return NextResponse.json({ accounts: rows, agencies, totalAccounts: users.length })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not load accounts." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const gate = await requireAdmin(request)
  if (!("user" in gate)) return denied(gate.status)
  const body = await request.json().catch(() => null)
  const ids: string[] = Array.isArray(body?.userIds) ? body.userIds.filter((x: unknown) => typeof x === "string").slice(0, 500) : []
  const action = body?.action
  if (!ids.length || !["real", "fake", "delete"].includes(action)) {
    return NextResponse.json({ error: "Choose accounts and an action." }, { status: 400 })
  }
  const admin = getSupabaseAdmin()

  if (action === "real" || action === "fake") {
    const { error } = await admin
      .from("account_reviews")
      .upsert(ids.map((user_id) => ({ user_id, status: action, reviewed_at: new Date().toISOString() })), { onConflict: "user_id" })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ message: `${ids.length} account${ids.length === 1 ? "" : "s"} marked ${action}.` })
  }

  // Delete for good: never admins, agencies, or the admin doing it.
  const [{ data: profiles }, { data: agents }] = await Promise.all([
    admin.from("profiles").select("id, role").in("id", ids),
    admin.from("agents").select("user_id, owner_user_id"),
  ])
  const protectedIds = new Set<string>([
    gate.user?.id ?? "",
    ...(profiles ?? []).filter((p) => p.role === "admin").map((p) => p.id as string),
    ...((agents ?? []).flatMap((a) => [a.user_id, a.owner_user_id]).filter(Boolean) as string[]),
  ])
  let deleted = 0
  const failed: string[] = []
  for (const id of ids) {
    if (protectedIds.has(id)) {
      failed.push(id)
      continue
    }
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) failed.push(id)
    else deleted++
  }
  return NextResponse.json({
    message: `${deleted} account${deleted === 1 ? "" : "s"} deleted.${failed.length ? ` ${failed.length} skipped (admin, agency or error).` : ""}`,
  })
}
