"use client"

import { useEffect, useState } from "react"
import { VERIFICATION_DOC_FIELDS, verificationGaps } from "@/lib/agentAccount"
import VerifiedCheck from "../../VerifiedCheck"
import { AGENT_RENEW } from "@/lib/agentPlans"
import { agentHomeMode, formatDate } from "@/lib/agentFormat"
import { useT } from "@/lib/i18n/I18nProvider"
import { getSupabase } from "@/lib/supabaseBrowser"
import { useAgentSession } from "../../useAgentSession"
import AgentHowItWorks from "../../AgentHowItWorks"
import { WIZARD_CSS } from "../../agentStyles"
import { ZONE_CSS } from "../zoneUi"
import AdminHome from "./AdminHome"
import { ListingPanel, QrPanel, RenewAlert, ZoneHead, sumText, useEarnings, ZoneSkeleton } from "../ZoneBits"

type HomeStats = {
  pilgrim_count: number
  leads_this_month: number
}

function AdminHomeCard() {
  const { t } = useT()
  return (
    <main className="agent-page">
      <section className="agent-section">
        <div className="page-container agent-dashboard">
          <section className="agent-card">
            <h2>{t.home.adminTitle}</h2>
            <a className="agent-btn agent-btn--navy" href="/agents/admin">{t.home.manage}</a>
          </section>
        </div>
      </section>
    </main>
  )
}

/** Email and WhatsApp contacts (agencies are free for now, so there is nothing to pay). */
function ContactUs({ note }: { note: string }) {
  return (
    <section className="agent-renew">
      <p>{note}</p>
      <p>
        <a href={`mailto:${AGENT_RENEW.email}`}>{AGENT_RENEW.email}</a>
        {" · WhatsApp "}
        <a href={AGENT_RENEW.whatsappUrl}>{AGENT_RENEW.whatsappDisplay}</a>
      </p>
    </section>
  )
}

function DocChecklist({ agent }: { agent: NonNullable<ReturnType<typeof useAgentSession>["agent"]> }) {
  const { t } = useT()
  const labels: Record<(typeof VERIFICATION_DOC_FIELDS)[number]["key"], string> = {
    doc_business_reg: t.docs.businessReg,
    doc_licence: t.docs.licence,
    doc_owner_id: t.docs.ownerId,
    doc_office_photo: t.docs.officePhoto,
  }
  return (
    <ul>
      {VERIFICATION_DOC_FIELDS.map((field) => (
        <li key={field.key}>
          {labels[field.key]}: {agent[field.key] ? t.common.uploaded : t.common.missing}
        </li>
      ))}
    </ul>
  )
}

export default function Home() {
  const { t } = useT()
  const { agent, isAdmin, loading, error, loginEmail } = useAgentSession()
  const [stats, setStats] = useState<HomeStats | null>(null)
  const earnings = useEarnings(agent && agentHomeMode(agent) === "active" ? agent.id : null)

  useEffect(() => {
    if (!agent || agentHomeMode(agent) !== "active") return
    let cancelled = false
    async function loadStats() {
      const supabase = getSupabase()
      const { data, error: rpcError } = await supabase.rpc("own_agent_home_stats")
      if (!rpcError && data) {
        const row = (Array.isArray(data) ? data[0] : data) as HomeStats | undefined
        // Real pilgrims only (fake / throwaway accounts don't count; SQL: real_pilgrim_count).
        const real = agent ? await supabase.rpc("real_pilgrim_count", { p_agent: agent.id }) : null
        const realCount = real && !real.error && real.data ? Number((real.data as { real?: number }).real ?? 0) : null
        if (!cancelled && row) {
          setStats({
            pilgrim_count: realCount ?? Number(row.pilgrim_count || 0),
            leads_this_month: Number(row.leads_this_month || 0),
          })
          return
        }
      }
      if (!agent) return
      const start = new Date()
      start.setDate(1)
      start.setHours(0, 0, 0, 0)
      const [leads, pilgrims] = await Promise.all([
        supabase.from("agent_leads").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).gte("created_at", start.toISOString()),
        supabase.from("agent_pilgrims").select("id", { count: "exact", head: true }).eq("agent_id", agent.id),
      ])
      if (!cancelled) {
        setStats({
          leads_this_month: leads.count ?? 0,
          pilgrim_count: pilgrims.count ?? 0,
        })
      }
    }
    loadStats().catch(() => {
      if (!cancelled) setStats({ pilgrim_count: 0, leads_this_month: 0 })
    })
    return () => {
      cancelled = true
    }
  }, [agent])

  if (loading) {
    return <ZoneSkeleton />
  }

  // Admins (UmrahConnect team) see the admin dashboard, never the agency tools.
  if (isAdmin) return <AdminHome email={loginEmail} />

  if (!agent) {
    if (isAdmin) return <AdminHomeCard />
    return <main className="agent-page">{error ? <p className="agent-error">{error}</p> : null}</main>
  }

  const mode = agentHomeMode(agent)
  const docsComplete = verificationGaps(agent).length === 0

  // ─── Active agency: app-style overview ───────────────────────────────────
  if (mode === "active") {
    const premiumCount = earnings ? earnings.reduce((n, r) => n + r.premium_pilgrims, 0) : null
    return (
      <main className="z-page">
        <style>{ZONE_CSS}</style>
        <div className="z-wrap">
          <ZoneHead agent={agent} subtitle={t.zui.welcome} />
          {error ? <p className="agent-error">{error}</p> : null}
          <RenewAlert agent={agent} />
          {agent.verified && !agent.description?.trim() ? (
            <section className="agent-card agent-info-request">
              <h2>{t.home.aboutTitle}</h2>
              <p>{t.home.aboutBody}</p>
              <a className="agent-btn agent-btn--navy" href="/agents/settings#about">{t.home.aboutBtn}</a>
            </section>
          ) : null}
          {agent.info_request && !agent.verified ? (
            <section className="agent-card agent-info-request">
              <h2>{t.home.infoTitle}</h2>
              <p>{t.home.infoBody}</p>
              <blockquote>{agent.info_request}</blockquote>
              <a className="agent-btn agent-btn--navy" href="/agents/settings">{t.home.infoBtn}</a>
            </section>
          ) : null}

          {/* Numbers at a glance */}
          <div className="z-kpis">
            <div className="z-kpi z-kpi--navy">
              <span>{t.zui.pilgrims}</span>
              <strong>{stats ? stats.pilgrim_count : "…"}</strong>
            </div>
            <div className="z-kpi">
              <span>{t.zui.onPremium}</span>
              <strong>{premiumCount ?? "…"}</strong>
            </div>
            <div className="z-kpi">
              <span>{t.zui.contacts}</span>
              <strong>{stats ? stats.leads_this_month : "…"}</strong>
            </div>
            <div className="z-kpi">
              <span>{t.zui.ready}</span>
              <strong>{sumText(earnings, "ready")}</strong>
            </div>
          </div>

          <div className="z-grid">
            <div className="z-col">
              {/* Shortcuts to everything else */}
              <section className="z-panel">
                <div className="z-panel-head"><h2>{t.zui.quick}</h2></div>
                <div className="z-actions">
                  <a className="z-action" href="/agents/dashboard#updates">
                    <strong>{t.zui.postUpdate}</strong>
                    <small>{t.zui.postUpdateSub}</small>
                  </a>
                  <a className="z-action" href="/agents/dashboard">
                    <strong>{t.zui.seePilgrims}</strong>
                    <small>{t.zui.seePilgrimsSub}</small>
                  </a>
                  <a className="z-action" href="/agents/earnings">
                    <strong>{t.zui.seeEarnings}</strong>
                    <small>{t.zui.seeEarningsSub}</small>
                  </a>
                  <a className="z-action" href="/agents/settings">
                    <strong>{t.zui.editProfile}</strong>
                    <small>{t.zui.editProfileSub}</small>
                  </a>
                </div>
              </section>

              {/* Earnings summary */}
              <section className="z-panel">
                <div className="z-panel-head">
                  <h2>{t.zui.earnTitle}</h2>
                  <a className="z-link" href="/agents/earnings">{t.zui.seeEarnings} →</a>
                </div>
                <div className="z-kpis" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", marginBottom: 8 }}>
                  <div className="z-kpi"><span>{t.zui.pending}</span><strong style={{ fontSize: 20 }}>{sumText(earnings, "pending")}</strong></div>
                  <div className="z-kpi"><span>{t.zui.ready}</span><strong style={{ fontSize: 20 }}>{sumText(earnings, "ready")}</strong></div>
                  <div className="z-kpi"><span>{t.zui.paid}</span><strong style={{ fontSize: 20 }}>{sumText(earnings, "paid")}</strong></div>
                </div>
                <p className="z-muted">{t.zui.earnLead}</p>
              </section>

              {!docsComplete ? (
                <section className="z-panel">
                  <div className="z-panel-head">
                    <h2>{t.home.faster}</h2>
                    <a className="z-link" href="/agents/settings">{t.home.docsLink}</a>
                  </div>
                  <DocChecklist agent={agent} />
                </section>
              ) : null}
            </div>

            <div className="z-col">
              <QrPanel agent={agent} />
              <ListingPanel agent={agent} />
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="agent-page">
      <style>{WIZARD_CSS}</style>
      <section className="agent-section">
        <div className="page-container agent-dashboard">
          <div className="section-label">{t.home.label}</div>
          <h1>
            {agent.business_name || t.common.yourAgency}
            {agent.verified ? <VerifiedCheck /> : null}
          </h1>
          {error ? <p className="agent-error">{error}</p> : null}

          {mode === "pending" && agent.info_request ? (
            <section className="agent-card agent-info-request">
              <h2>{t.home.infoTitle}</h2>
              <p>{t.home.infoBody}</p>
              <blockquote>{agent.info_request}</blockquote>
              <a className="agent-btn agent-btn--navy" href="/agents/settings">{t.home.infoBtn}</a>
            </section>
          ) : mode === "pending" && docsComplete ? (
            <section className="agent-card agent-processing">
              <h2>{t.home.processingTitle}</h2>
              <p>{t.home.processingBody}</p>
            </section>
          ) : mode === "pending" ? (
            <section className="agent-card">
              <h2>{t.home.completeTitle}</h2>
              <p>{t.home.completeBody}</p>
              <DocChecklist agent={agent} />
              <a className="agent-btn agent-btn--navy" href="/agents/signup">{t.home.completeBtn}</a>
            </section>
          ) : !docsComplete ? (
            <section className="agent-card">
              <h2>{t.home.faster}</h2>
              <DocChecklist agent={agent} />
              <a className="agent-btn agent-btn--navy" href="/agents/settings">{t.home.docsLink}</a>
            </section>
          ) : null}

          {mode === "suspended" ? (
            <>
              <ContactUs note={t.home.suspended} />
            </>
          ) : null}

          {mode === "pay" ? (
            <>
              {/* Verified but not switched on yet (e.g. an old expired listing): free, just ask us */}
              <ContactUs note={t.founding.homeNote} />
            </>
          ) : null}

          <AgentHowItWorks
            compact
            done={[
              true,
              docsComplete,
              Boolean(agent.verified),
              Boolean(agent.verified), // free: verified = live
              false, // first pilgrims/contacts: only possible once active
              false, // live: this page only shows before the agency is active
            ]}
          />
        </div>
      </section>
    </main>
  )
}
