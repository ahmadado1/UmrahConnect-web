import "server-only"
// "Notify me" on the app's agencies screen: when an agency from a country is verified,
// everyone waiting for that country gets one notification (then they're marked as notified).
import { getSupabaseAdmin } from "@/lib/supabaseAdmin"

const TEXT: Record<string, { title: (c: string) => string; body: (a: string) => string }> = {
  en: { title: (c) => `An agency from ${c} just joined`, body: (a) => `${a} is now verified on UmrahConnect. Tap to see it.` },
  fr: { title: (c) => `Une agence de ${c} vient d'arriver`, body: (a) => `${a} est maintenant vérifiée sur UmrahConnect. Touchez pour la voir.` },
  ar: { title: (c) => `انضمت وكالة من ${c}`, body: (a) => `${a} موثقة الآن على UmrahConnect. اضغط للاطلاع عليها.` },
  ur: { title: (c) => `${c} کی ایک ایجنسی شامل ہو گئی`, body: (a) => `${a} اب UmrahConnect پر تصدیق شدہ ہے۔ دیکھنے کے لیے دبائیں۔` },
  tr: { title: (c) => `${c} ülkesinden bir acente katıldı`, body: (a) => `${a} artık UmrahConnect'te doğrulandı. Görmek için dokunun.` },
  bn: { title: (c) => `${c} থেকে একটি এজেন্সি যোগ দিয়েছে`, body: (a) => `${a} এখন UmrahConnect-এ যাচাইকৃত। দেখতে চাপুন।` },
}

const ALIAS: Record<string, string> = {
  uae: "united arab emirates", uk: "united kingdom", usa: "united states", us: "united states",
  ksa: "saudi arabia", saudi: "saudi arabia", "cote divoire": "ivory coast",
}
const norm = (s: string) => {
  const x = s.trim().toLowerCase().replace(/[.'’]/g, "")
  return ALIAS[x] ?? x
}

/** Returns how many phones were notified. Never throws (verifying must not fail because of this). */
export async function notifyAgencyWaitlist(agentId: string): Promise<number> {
  try {
    const admin = getSupabaseAdmin()
    const { data: agent } = await admin.from("agents").select("id, country, agency_name, business_name").eq("id", agentId).maybeSingle()
    if (!agent?.country) return 0
    const wanted = norm(String(agent.country))
    const { data: rows } = await admin.from("agency_waitlist").select("user_id, country").is("notified_at", null)
    const waiting = (rows ?? []).filter((r) => norm(String(r.country)) === wanted)
    if (!waiting.length) return 0
    const userIds = [...new Set(waiting.map((r) => r.user_id as string))]
    const { data: tokens } = await admin.from("push_tokens").select("token, language").in("user_id", userIds)
    const name = String(agent.agency_name || agent.business_name || "A new agency")
    const messages = (tokens ?? []).map((t) => {
      const txt = TEXT[String(t.language || "en").slice(0, 2)] ?? TEXT.en
      return {
        to: t.token as string,
        title: txt.title(String(agent.country)),
        body: txt.body(name),
        sound: "default",
        // Same tap action as agency announcements in the app: opens the agency page.
        data: { screen: "agency-announcement", agentId: agent.id },
      }
    })
    let sent = 0
    for (let i = 0; i < messages.length; i += 100) {
      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages.slice(i, i + 100)),
      })
      const out = await res.json().catch(() => null)
      sent += ((out?.data ?? []) as { status?: string }[]).filter((r) => r?.status === "ok").length
    }
    // Mark everyone waiting for this country as notified (once is enough).
    await admin
      .from("agency_waitlist")
      .update({ notified_at: new Date().toISOString() })
      .in("user_id", userIds)
      .is("notified_at", null)
    return sent
  } catch (e) {
    console.error("agency waitlist push failed", e)
    return 0
  }
}
