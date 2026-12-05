"use client"

// Admin: "Suspicious accounts" — accounts that look fake, with their warning signs.
// Tick accounts, then: Mark real (they count), Mark fake (never count, kept), or Delete (gone for good).
// Fake accounts already don't count for agencies (SQL is_real_account); this list is for reviewing / cleaning up.
import { useCallback, useMemo, useState } from "react"
import { formatDate } from "@/lib/agentFormat"
import { getSupabase } from "@/lib/supabaseBrowser"

type Flag = "unknown_email" | "blocked_email" | "same_phone_device" | "shared_phone_number" | "never_back"
type Account = {
  id: string
  email: string
  name: string
  phone: string
  created_at: string
  last_sign_in_at: string | null
  agency: string
  accounts_on_phone: number
  days_used: number
  review: "real" | "fake" | null
  flags: Flag[]
}

const FLAG_TEXT: Record<Flag, string> = {
  unknown_email: "Unknown email site",
  blocked_email: "Temp-mail site",
  same_phone_device: "Many accounts on one phone",
  shared_phone_number: "Same phone number on many accounts",
  never_back: "Never came back",
}

async function headers() {
  const { data: { session } } = await getSupabase().auth.getSession()
  if (!session) throw new Error("Log in again.")
  return { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" }
}

export default function AdminSuspicious() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [agencies, setAgencies] = useState<{ agency: string; suspicious: number; total: number }[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [agencyFilter, setAgencyFilter] = useState("")
  const [showReviewed, setShowReviewed] = useState(false)
  const [open, setOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/admin/suspicious", { headers: await headers(), cache: "no-store" })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error || "Could not load accounts.")
      setAccounts(payload.accounts as Account[])
      setAgencies(payload.agencies)
      setSelected(new Set())
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load accounts.")
    } finally {
      setLoading(false)
    }
  }, [])


  const shown = useMemo(
    () =>
      accounts.filter(
        (a) => (showReviewed || !a.review) && (!agencyFilter || (agencyFilter === "(none)" ? !a.agency : a.agency === agencyFilter)),
      ),
    [accounts, showReviewed, agencyFilter],
  )
  const allTicked = shown.length > 0 && shown.every((a) => selected.has(a.id))

  function toggle(id: string) {
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function act(action: "real" | "fake" | "delete") {
    const ids = [...selected]
    if (!ids.length) return
    if (action === "delete" && !window.confirm(`Delete ${ids.length} account${ids.length === 1 ? "" : "s"} for good? This can't be undone.`)) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const response = await fetch("/api/admin/suspicious", { method: "POST", headers: await headers(), body: JSON.stringify({ userIds: ids, action }) })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(payload?.error || "Could not save.")
      setMessage(payload?.message || "Saved.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="suspicious" className="agent-card" style={{ margin: "16px 0 24px" }}>
      <h2>Suspicious accounts</h2>
      <p className="agent-lead">
        Accounts that look fake: temp-mail or unknown email sites, many accounts on one phone, or never used again.
        They already don&apos;t count in agencies&apos; pilgrim numbers. Mark the real ones as real, and clean up the rest.
      </p>
      {!open ? (
        <button
          className="agent-btn agent-btn--navy"
          type="button"
          onClick={() => {
            // Loads only when asked (it reads every account).
            setOpen(true)
            void load()
          }}
        >
          Check accounts
        </button>
      ) : (
        <>
          {error ? <p className="agent-error">{error}</p> : null}
          {message ? <p className="agent-note">{message}</p> : null}
          {loading ? <p className="agent-lead">Checking every account…</p> : null}

          {agencies.length ? (
            <div style={{ margin: "8px 0 14px" }}>
              <strong>By agency</strong>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {agencies.map((a) => (
                  <li key={a.agency}>
                    {a.agency}: <strong>{a.suspicious}</strong> suspicious of {a.total} pilgrims
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
            <label className="agent-filter" style={{ margin: 0 }}>
              Agency
              <select value={agencyFilter} onChange={(e) => setAgencyFilter(e.target.value)}>
                <option value="">All</option>
                <option value="(none)">No agency</option>
                {[...new Set(accounts.map((a) => a.agency).filter(Boolean))].sort().map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </label>
            <label className="agent-filter" style={{ margin: 0 }}>
              <input type="checkbox" checked={showReviewed} onChange={(e) => setShowReviewed(e.target.checked)} /> Show reviewed
            </label>
            <button className="agent-btn agent-btn--line" type="button" onClick={() => void load()} disabled={loading}>Refresh</button>
          </div>

          <div className="admin-actions" style={{ margin: "8px 0" }}>
            <span>{selected.size} selected</span>
            <button className="agent-btn agent-btn--line" type="button" disabled={busy || !selected.size} onClick={() => void act("real")}>Mark real</button>
            <button className="agent-btn agent-btn--navy" type="button" disabled={busy || !selected.size} onClick={() => void act("fake")}>Mark fake</button>
            <button className="agent-btn agent-btn--danger" type="button" disabled={busy || !selected.size} onClick={() => void act("delete")}>Delete</button>
          </div>

          {shown.length ? (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select all shown"
                        checked={allTicked}
                        onChange={() => setSelected(allTicked ? new Set() : new Set(shown.map((a) => a.id)))}
                      />
                    </th>
                    <th>Account</th>
                    <th>Agency</th>
                    <th>Warning signs</th>
                    <th>Used</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((a) => (
                    <tr key={a.id}>
                      <td><input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} aria-label={`Select ${a.email}`} /></td>
                      <td>
                        <strong style={{ wordBreak: "break-all" }}>{a.email || "No email"}</strong>
                        <div>{a.name || "—"}{a.phone ? ` · ${a.phone}` : ""}</div>
                        <div><small>Joined {formatDate(a.created_at)}{a.review ? ` · marked ${a.review}` : ""}</small></div>
                      </td>
                      <td>{a.agency || "—"}</td>
                      <td>
                        {a.flags.map((f) => (
                          <div key={f}>
                            {FLAG_TEXT[f]}
                            {f === "same_phone_device" ? ` (${a.accounts_on_phone})` : ""}
                          </div>
                        ))}
                      </td>
                      <td>
                        {a.days_used ? `${a.days_used} day${a.days_used === 1 ? "" : "s"}` : "—"}
                        <div><small>Last login {a.last_sign_in_at ? formatDate(a.last_sign_in_at) : "never"}</small></div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !loading ? (
            <p className="agent-lead">No suspicious accounts{agencyFilter ? " for this filter" : ""}.</p>
          ) : null}
        </>
      )}
    </section>
  )
}
