"use client";

import { useEffect, useState } from "react";
import { api, useApi, useMutation } from "@/shared/lib/api";
import Link from "next/link";
import { Button, Card, CardHeader, ErrorState, Field, Input, Notice, PageHeader, PageSkeleton, Switch } from "@/shared/ui/primitives";
import { ConfirmDialog, useToast } from "@/shared/ui/overlay";
import { EmailDeliverySettings } from "./email-settings";
import { AllDataSettings, CurrencySettings, SampleDataSettings } from "./data-settings";
import { WebsiteLinkSettings, type WebsiteLink } from "./website-settings";
import { ContactDetailsSettings, type ContactDetails } from "./contact-settings";
import { PaymentEngineSettings } from "./payment-engines";

type Settings = { id: string; commissionRate: number; fxRateNgn: number; payoutHoldDays: number; freeSampleLimitUsd: number; taxRate: number; verificationCodeTtlHours: number; verificationMaxAttempts: number; requireDeliveryEvidenceForPayout: boolean; cashGiftFeeRate: number;
  /** Where vendors deliver gifts going through VeilWish. */
  hubName: string; hubAddress: string; hubCity: string; hubPhone: string;
  /** Wishlist limits: new lists per calendar month (Free / paid plans), per calendar year for people who haven't sent a gift that year,
   * and how long a sender can hold a wish without paying for it. */
  freeWishlistsPerMonth: number; paidWishlistsPerMonth: number; nonSenderWishlistsPerYear: number; wishClaimHoldHours: number;
  /** Whether senders can use the WELCOME5 promo code. */
  welcomeCodeEnabled: boolean;
  /** The first and last day it works (Nigerian time), or null for no limit. */
  welcomeCodeFrom: string | null; welcomeCodeUntil: string | null;
};
type Data = { settings: Settings; canEdit: boolean; website?: WebsiteLink; contact?: ContactDetails };

export default function SettingsPage() {
  const { data, error, loading, reload } = useApi<Data>("/admin/settings");
  const toast = useToast();
  const [form, setForm] = useState<Settings | null>(null);
  const [confirm, setConfirm] = useState(false);
  const save = useMutation((s: Settings) => api<Settings>("/admin/settings", { method: "PUT", body: s }));
  useEffect(() => { if (data) setForm(data.settings); }, [data]);
  if (loading || !form) return error ? <ErrorState error={error} onRetry={reload} /> : <PageSkeleton />;
  const editable = data!.canEdit;
  const num = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: Number(e.target.value) });
  const errs = {
    commission: form.commissionRate < 0 || form.commissionRate > 0.5 ? "Between 0% and 50%." : null,
    hold: form.payoutHoldDays < 0 || form.payoutHoldDays > 30 ? "Between 0 and 30 days." : null,
    fx: form.fxRateNgn <= 0 ? "Must be positive." : null,
    attempts: form.verificationMaxAttempts < 1 || form.verificationMaxAttempts > 10 ? "Between 1 and 10." : null,
    cashFee: form.cashGiftFeeRate < 0 || form.cashGiftFeeRate > 0.3 ? "Between 0% and 30%." : null,
    freeLists: form.freeWishlistsPerMonth < 1 || form.freeWishlistsPerMonth > 20 ? "Between 1 and 20." : null,
    paidLists: form.paidWishlistsPerMonth < 1 || form.paidWishlistsPerMonth > 50 ? "Between 1 and 50." : null,
    yearLists: form.nonSenderWishlistsPerYear < 1 || form.nonSenderWishlistsPerYear > 100 ? "Between 1 and 100." : null,
    claimHold: form.wishClaimHoldHours < 1 || form.wishClaimHoldHours > 720 ? "Between 1 and 720 hours." : null,
  };
  const promoError = form.welcomeCodeFrom && form.welcomeCodeUntil && form.welcomeCodeFrom > form.welcomeCodeUntil ? "Must be on or after the first day." : null;
  const invalid = !!promoError || Object.values(errs).some(Boolean);

  return (
    <>
      <PageHeader title="Settings" description="Business rules that drive payouts, pricing display and verification. Changes are audited." />
      {!editable && <Notice className="mb-6">You can view settings. Your team role doesn't include changing them.</Notice>}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Marketplace rules" />
          <fieldset disabled={!editable} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Commission rate (%)" error={errs.commission} hint="Applied to the product subtotal.">
              {(id, d) => <Input id={id} aria-describedby={d} type="number" step="0.5" value={+(form.commissionRate * 100).toFixed(2)} onChange={(e) => setForm({ ...form, commissionRate: Number(e.target.value) / 100 })} />}
            </Field>
            <Field label="Cash gift fee (%)" error={errs.cashFee} hint="Paid by the sender on top of the cash amount.">
              {(id, d) => <Input id={id} aria-describedby={d} type="number" step="0.5" value={+(form.cashGiftFeeRate * 100).toFixed(2)} onChange={(e) => setForm({ ...form, cashGiftFeeRate: Number(e.target.value) / 100 })} />}
            </Field>
            <Field label="Payout hold after delivery (days)" error={errs.hold}>
              {(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.payoutHoldDays} onChange={num("payoutHoldDays")} />}
            </Field>
            <Field label="Display FX rate (₦ per $1)" error={errs.fx} hint="Used to show and charge naira prices. It isn't updated automatically.">
              {(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.fxRateNgn} onChange={num("fxRateNgn")} />}
            </Field>
            <Field label="Free first gift limit (USD)" hint="Fixed by pricing policy.">
              {(id, d) => <Input id={id} aria-describedby={d} value={form.freeSampleLimitUsd} disabled readOnly />}
            </Field>
            <div className="sm:col-span-2">
              <Switch checked={form.requireDeliveryEvidenceForPayout} onChange={(v) => setForm({ ...form, requireDeliveryEvidenceForPayout: v })} label="Require delivery evidence for payout" description="Orders without a verified code or courier proof are never paid out." disabled={!editable} />
              <Switch checked={form.welcomeCodeEnabled} onChange={(v) => setForm({ ...form, welcomeCodeEnabled: v })} label="WELCOME5 promo code" description="$5 off one gift per person, paid for by VeilWish. It only works between the dates below; outside them, or when off, the promo code box is hidden at checkout." disabled={!editable} />
              {form.welcomeCodeEnabled && (
                <div className="mt-2 grid gap-4 sm:grid-cols-2">
                  <Field label="WELCOME5 first day" hint="Empty: already started.">
                    {(id, d) => <Input id={id} aria-describedby={d} type="date" value={form.welcomeCodeFrom ?? ""} onChange={(e) => setForm({ ...form, welcomeCodeFrom: e.target.value || null })} />}
                  </Field>
                  <Field label="WELCOME5 last day" error={promoError} hint="Works until midnight that day, Nigerian time. Empty: no end.">
                    {(id, d) => <Input id={id} aria-describedby={d} type="date" min={form.welcomeCodeFrom ?? undefined} value={form.welcomeCodeUntil ?? ""} onChange={(e) => setForm({ ...form, welcomeCodeUntil: e.target.value || null })} />}
                  </Field>
                </div>
              )}
            </div>
          </fieldset>
        </Card>
        <Card>
          <CardHeader title="Wishlist limits" description="How many wishlists people can create. Counts lists created, so deleting one doesn't free a slot. Everyone needs a date of birth first." />
          <fieldset disabled={!editable} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Free plan · lists per month" error={errs.freeLists}>
              {(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.freeWishlistsPerMonth} onChange={num("freeWishlistsPerMonth")} />}
            </Field>
            <Field label="Subscribers · lists per month" error={errs.paidLists} hint="Customer Monthly and Yearly plans.">
              {(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.paidWishlistsPerMonth} onChange={num("paidWishlistsPerMonth")} />}
            </Field>
            <Field label="Lists per year if they haven't sent a gift" error={errs.yearLists} hint="Resets on 1 January; sending any gift that year lifts it.">
              {(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.nonSenderWishlistsPerYear} onChange={num("nonSenderWishlistsPerYear")} />}
            </Field>
            <Field label="Wish hold without payment (hours)" error={errs.claimHold} hint="One sender per wish: an unpaid claim frees up after this.">
              {(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.wishClaimHoldHours} onChange={num("wishClaimHoldHours")} />}
            </Field>
          </fieldset>
        </Card>
        <Card>
          <CardHeader title="VeilWish hub" description="Where vendors deliver gifts that VeilWish delivers itself. Vendors see this on those orders instead of the recipient's address." />
          <fieldset disabled={!editable} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Hub name">{(id) => <Input id={id} value={form.hubName ?? ""} onChange={(e) => setForm({ ...form, hubName: e.target.value })} />}</Field>
            <Field label="Phone for vendors">{(id) => <Input id={id} type="tel" value={form.hubPhone ?? ""} onChange={(e) => setForm({ ...form, hubPhone: e.target.value })} />}</Field>
            <Field label="Address" className="sm:col-span-2">{(id) => <Input id={id} value={form.hubAddress ?? ""} onChange={(e) => setForm({ ...form, hubAddress: e.target.value })} placeholder="12 Admiralty Way, Lekki Phase 1" />}</Field>
            <Field label="City">{(id) => <Input id={id} value={form.hubCity ?? ""} onChange={(e) => setForm({ ...form, hubCity: e.target.value })} />}</Field>
          </fieldset>
        </Card>
        <Card>
          <CardHeader title="Secret-code verification" />
          <fieldset disabled={!editable} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Code lifetime (hours)" hint="From when the gift leaves or is due, whichever is later.">{(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.verificationCodeTtlHours} onChange={num("verificationCodeTtlHours")} />}</Field>
            <Field label="Max attempts before lockout" error={errs.attempts}>{(id, d) => <Input id={id} aria-describedby={d} type="number" value={form.verificationMaxAttempts} onChange={num("verificationMaxAttempts")} />}</Field>
            <p className="text-xs text-ink-500 sm:col-span-2">Lockout lasts an hour; requests are also rate-limited to 10 per minute per user at the API.</p>
          </fieldset>
          {editable && (
            <div className="flex justify-end gap-2 border-t border-ink-100 px-5 py-3">
              <Button variant="ghost" onClick={() => setForm(data!.settings)}>Reset</Button>
              <Button disabled={invalid} onClick={() => setConfirm(true)}>Save changes</Button>
            </div>
          )}
        </Card>
      </div>
      {data!.website && <WebsiteLinkSettings website={data!.website} canEdit={editable} onSaved={reload} />}
      {data!.contact && <ContactDetailsSettings contact={data!.contact} canEdit={editable} onSaved={reload} />}
      <CurrencySettings />
      <PaymentEngineSettings />
      <EmailDeliverySettings />
      <SampleDataSettings />
      <AllDataSettings />
      <Notice className="mt-6" title="Who can do what">
        Team roles and their privileges are managed by super admins in{" "}
        <Link href="/roles" className="font-semibold text-plum-700 underline">Roles &amp; Privileges</Link>.
      </Notice>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Save platform settings?"
        description="These rules apply immediately to payout eligibility, verification and price display across every dashboard. The change is recorded in the audit log."
        confirmLabel="Save settings"
        pending={save.pending}
        error={save.error?.message}
        onConfirm={async () => {
          if (await save.run(form)) {
            toast({ tone: "success", title: "Settings saved" });
            setConfirm(false);
          }
        }}
      />
    </>
  );
}
