"use client";

import { useState } from "react";
import { api, useMutation } from "@/shared/lib/api";
import { dateTime } from "@/shared/lib/format";
import { Button, Field, Notice, Textarea } from "@/shared/ui/primitives";
import { Modal, useToast } from "@/shared/ui/overlay";

export type PayoutAccount = {
  /** No payout can go out until the new account has been checked. */
  held: boolean;
  paysTo: { kind: "bank" | "stripe"; label: string; name: string | null; how: string | null } | null;
  waiting: { kind: "bank" | "stripe"; id: string; label: string; name: string | null; /** The name came from the bank. */ bankConfirmed: boolean; since: string | null } | null;
  checkedAccount: { label: string; name: string | null } | null;
};

/** Approve or turn down the new account a store wants to be paid into, next to the one checked when it was verified. */
export function AccountReviewDialog({ vendor, account, onClose, onDone }: { vendor: { id: string; name: string } | null; account: PayoutAccount | null; onClose: () => void; onDone: () => void }) {
  return (
    <Modal panel open={!!vendor} onClose={onClose} title={`Check ${vendor?.name ?? "this store"}'s payout account`} description="Someone who gets into a store's account could change where its money goes. Confirm it with the owner first.">
      {vendor && account?.waiting && <Form key={account.waiting.id} vendor={vendor} account={account} waiting={account.waiting} onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

function Form({ vendor, account, waiting: w, onClose, onDone }: { vendor: { id: string; name: string }; account: PayoutAccount; waiting: NonNullable<PayoutAccount["waiting"]>; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const review = useMutation((decision: "approve" | "reject") => api<PayoutAccount>(`/admin/vendors/${vendor.id}/payout-account/review`, { method: "POST", body: { id: w.id, decision, reason } }));
  const decide = async (decision: "approve" | "reject") => {
    if (!(await review.run(decision))) return;
    toast({ tone: "success", title: decision === "approve" ? "Account approved" : "Account turned down", body: `${vendor.name} has been told.` });
    onDone();
  };
  const ready = reason.trim().length >= 3;
  return (
    <div className="space-y-4">
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-warning-50 p-3">
          <dt className="text-xs font-semibold text-ink-500">New account</dt>
          <dd className="mt-1 text-sm">
            <b className="block">{w.label}</b>
            <span className="block break-all">{w.name}</span>
            <span className="block text-xs text-ink-500">{w.kind === "stripe" ? "Look it up in Stripe to see whose it is" : w.bankConfirmed ? "Name confirmed by the bank" : "Name typed in, not confirmed by the bank"}</span>
            {w.since && <span className="block text-xs text-ink-500">Added {dateTime(w.since)}</span>}
          </dd>
        </div>
        <div className="rounded-xl bg-ink-50 p-3">
          <dt className="text-xs font-semibold text-ink-500">Checked when the store was verified</dt>
          <dd className="mt-1 text-sm">{account.checkedAccount ? <><b className="block">{account.checkedAccount.label}</b><span className="block">{account.checkedAccount.name}</span></> : "None on record"}</dd>
        </div>
      </dl>
      <Notice>
        Call the owner on the number you already have, not one from a recent message. {account.checkedAccount ? "If you turn it down, payouts go to the account checked at verification." : "If you turn it down, the store has to add another account before it can be paid."}
      </Notice>
      <Field label="How you checked, or why not (recorded in audit log)" required hint="If you turn it down, the store sees this.">
        {(id, d) => <Textarea id={id} aria-describedby={d} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      {review.error && <Notice tone="danger">{review.error.message}</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="secondary" disabled={!ready || review.pending} onClick={() => decide("reject")}>Turn down</Button>
        <Button disabled={!ready} loading={review.pending} onClick={() => decide("approve")}>Approve account</Button>
      </div>
    </div>
  );
}
