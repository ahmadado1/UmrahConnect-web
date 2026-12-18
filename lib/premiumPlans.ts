/** Pilgrim Premium plans. Safe to use in the browser and on the server. */

export type PremiumPlanId = "monthly" | "yearly"

export const PREMIUM_PLANS: PremiumPlanId[] = ["monthly", "yearly"]

/** Plans offered to new buyers (Dec 2026: yearly is back at $9.99, about 2 months free). */
export const PREMIUM_PLANS_FOR_SALE: PremiumPlanId[] = ["monthly", "yearly"]

/** Prices in USD. Change here and in PayPal together (and in App Store Connect / Play Console for the apps). */
export const PREMIUM_PRICES: Record<PremiumPlanId, number> = {
  monthly: 0.99,
  yearly: 9.99,
}

/** How many months one payment adds. */
export const PREMIUM_MONTHS: Record<PremiumPlanId, number> = {
  monthly: 1,
  yearly: 12,
}

/** PayPal plan IDs (Premium product). Set them in .env.local after creating the plans in PayPal. */
export const PREMIUM_PAYPAL_PLAN_IDS: Record<PremiumPlanId, string> = {
  monthly: process.env.NEXT_PUBLIC_PAYPAL_PREMIUM_MONTHLY || "P-0C266215F6024261MNLIKSPA",
  // New $9.99 yearly plan: create it in PayPal and put its ID in NEXT_PUBLIC_PAYPAL_PREMIUM_YEARLY (Vercel).
  yearly: process.env.NEXT_PUBLIC_PAYPAL_PREMIUM_YEARLY || "P-3R7964164R763420BNLIKUZA",
}

/**
 * Older PayPal plans that are no longer sold but still renew for people who bought them
 * (the $21.99 yearly). Their renewals must still be recognised.
 */
const PREMIUM_PAYPAL_LEGACY_IDS: Record<string, PremiumPlanId> = {
  "P-3R7964164R763420BNLIKUZA": "yearly",
}

/** PayPal custom_id for a pilgrim: "user:<uuid>". Agents use their plain agent id. */
export const PREMIUM_CUSTOM_PREFIX = "user:"

export function premiumPlanFromPaypalId(id: string | null | undefined): PremiumPlanId | null {
  if (!id) return null
  if (id === PREMIUM_PAYPAL_PLAN_IDS.monthly) return "monthly"
  if (id === PREMIUM_PAYPAL_PLAN_IDS.yearly) return "yearly"
  return PREMIUM_PAYPAL_LEGACY_IDS[id] ?? null
}

/** "Save 8%" on the yearly plan compared with 12 monthly payments. */
export function yearlySavingPercent() {
  const full = PREMIUM_PRICES.monthly * 12
  return Math.max(0, Math.round(((full - PREMIUM_PRICES.yearly) / full) * 100))
}

export function formatUsd(amount: number) {
  return `$${amount.toFixed(2)}`
}

/** Prices for OPay (Naira) and MyNita (CFA) transfers. One payment = PREMIUM_MONTHS of Premium. */
export const PREMIUM_LOCAL_PRICES: Record<PremiumPlanId, { NGN: number; XOF: number }> = {
  monthly: { NGN: 1500, XOF: 600 },
  // Same deal as $9.99 / year: about 10 months' price for 12. Change the Paystack yearly plan amount too.
  yearly: { NGN: 15000, XOF: 6000 },
}

/** Short code the pilgrim writes in the transfer note, so the admin can match the payment. */
export function premiumPayCode(userId: string) {
  return `UC-${userId.replace(/-/g, "").slice(0, 6).toUpperCase()}`
}
