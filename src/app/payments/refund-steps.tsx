"use client";

import { useState } from "react";
import { CheckCircle2, ContactRound } from "lucide-react";
import { api, useMutation } from "@/shared/lib/api";
import { useSession } from "@/shared/lib/session";
import { useAccess } from "@/lib/access";
import { dateTime } from "@/shared/lib/format";
import { Badge, Button, cx, Field, Input, Notice, Textarea } from "@/shared/ui/primitives";
import { Modal, useToast } from "@/shared/ui/overlay";

/** How a refund was agreed and sent. By hand: staff have sent the money themselves; otherwise the payment engine sends it. */
export type RefundHow = { contact: string; byHand: boolean; reference: string };
export const newRefundHow: RefundHow = { contact: "", byHand: true, reference: "" };
export const refundHowReady = (h: RefundHow) => h.contact.trim().length >= 3 && (!h.byHand || h.reference.trim().length >= 3);

/** A refund that was made (api/admin). It waits for a super admin until closedAt is set. */
export type Refund = {
  id: string; amount: number; contactNote: string | null; byHand: boolean; reference: string | null; refundedBy: string | null; refundedAt: string; closedAt: string | null; closedBy: string | null;
};

type Target = { caseId: string } | { cashGiftId: string } | { paymentId: string };

/** The steps before any refund: contact the person who paid, note what was agreed, and say how the money goes back. */
export function RefundSteps({ target, value, onChange }: { target: Target; value: RefundHow; onChange: (v: RefundHow) => void }) {
  const contact = useMutation(() => api<{ name: string; email: string | null; phone: string | null }>("/admin/refunds/contact", { method: "POST", body: target }));
  const [person, setPerson] = useState<{ name: string; email: string | null; phone: string | null } | null>(null);
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-ink-50 p-3 text-sm">
        <p className="font-semibold text-ink-900">Contact the person who paid</p>
        {person ? (
          <dl className="mt-1 space-y-0.5">
            <div>{person.name}</div>
            <div>{person.email ? <a className="break-all text-plum-700 hover:underline" href={`mailto:${person.email}`}>{person.email}</a> : "No email address"}</div>
            <div>{person.phone ? <a className="text-plum-700 hover:underline" href={`tel:${person.phone}`}>{person.phone}</a> : "No phone number"}</div>
          </dl>
        ) : (
          <>
            <p className="text-[13px] text-ink-500">Agree the refund with them by email or phone first. Looking is recorded in the audit log.</p>
            <Button size="sm" variant="secondary" className="mt-2" icon={ContactRound} loading={contact.pending} onClick={async () => { const r = await contact.run(); if (r) setPerson(r); }}>Show contact details</Button>
            {contact.error && <p className="mt-1 text-[13px] text-danger-700" role="alert">{contact.error.message}</p>}
          </>
        )}
      </div>
      <Field label="How you reached them and what was agreed" required>
        {(id) => <Textarea id={id} rows={2} maxLength={1000} value={value.contact} onChange={(e) => onChange({ ...value, contact: e.target.value })} placeholder="Called on 3 Dec, agreed to a transfer to the account they paid from" />}
      </Field>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold text-ink-900">How the money goes back</legend>
        {([[true, "Mark as refunded", "You've already sent the money back yourself. This only records it."], [false, "Send it with the payment engine now", "It goes back to the card or account they paid with, in 5–10 working days."]] as const).map(([byHand, label, hint]) => (
          <label key={label} className={cx("flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm", value.byHand === byHand ? "border-plum-700 bg-plum-50/50" : "border-ink-200")}>
            <input type="radio" name="refund-how" className="mt-0.5 size-4 accent-plum-700" checked={value.byHand === byHand} onChange={() => onChange({ ...value, byHand })} />
            <span><span className="font-semibold">{label}</span><span className="block text-[13px] text-ink-500">{hint}</span></span>
          </label>
        ))}
      </fieldset>
      {value.byHand && (
        <Field label="Reference of the money sent" required hint="From the bank or the payment engine, so a super admin can check it. The person who paid sees it too.">
          {(id, d) => <Input id={id} aria-describedby={d} maxLength={200} value={value.reference} onChange={(e) => onChange({ ...value, reference: e.target.value })} />}
        </Field>
      )}
    </div>
  );
}

/** What happened with a refund, and the button for a super admin to close it once they've checked it. */
export function RefundRecord({ refund: r, onClosed }: { refund: Refund; onClosed: (r: Refund) => void }) {
  const { isSuperAdmin } = useAccess();
  const { fmt } = useSession();
  const toast = useToast();
  const close = useMutation(() => api<Refund>(`/admin/refunds/${r.id}/close`, { method: "POST" }));
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{fmt(r.amount)} refunded</span>
        {r.closedAt ? <Badge tone="success" icon={CheckCircle2}>Closed</Badge> : <Badge tone="warning">Waiting for a super admin to close</Badge>}
      </div>
      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
        <dt className="text-ink-500">Refunded by</dt><dd>{r.refundedBy ?? "Not recorded"} · {dateTime(r.refundedAt)}</dd>
        <dt className="text-ink-500">Agreed with them</dt><dd className="break-words whitespace-pre-line">{r.contactNote ?? "Not recorded"}</dd>
        <dt className="text-ink-500">Sent</dt><dd className="break-all">{r.byHand ? "By hand" : "With the payment engine"}{r.reference && <> · reference {r.reference}</>}</dd>
        {r.closedAt && <><dt className="text-ink-500">Closed by</dt><dd>{r.closedBy} · {dateTime(r.closedAt)}</dd></>}
      </dl>
      {close.error && <Notice tone="danger">{close.error.message}</Notice>}
      {!r.closedAt && (isSuperAdmin ? (
        <div>
          <p className="mb-2 text-[13px] text-ink-500">Check that the money reached them, then close it.</p>
          <Button icon={CheckCircle2} loading={close.pending} onClick={async () => { const c = await close.run(); if (c) { toast({ tone: "success", title: "Refund closed" }); onClosed(c); } }}>Close refund</Button>
        </div>
      ) : <p className="text-[13px] text-ink-500">Super admins have been asked to check it and close it.</p>)}
    </div>
  );
}

export function RefundRecordDialog({ refund, onClose, onClosed }: { refund: Refund | null; onClose: () => void; onClosed: () => void }) {
  return (
    <Modal panel open={!!refund} onClose={onClose} title="Refund">
      {refund && <RefundRecord refund={refund} onClosed={() => { onClose(); onClosed(); }} />}
    </Modal>
  );
}
