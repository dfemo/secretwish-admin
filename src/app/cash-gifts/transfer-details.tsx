"use client";

import { AlertTriangle, ArrowRightLeft, BadgeCheck, CheckCircle2, CircleDollarSign, Gift, Radio, RefreshCw, Search, Send, XCircle, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { api, useApi, useMutation } from "@/shared/lib/api";
import { useSession } from "@/shared/lib/session";
import { dateTime, moneyIn, timeAgo } from "@/shared/lib/format";
import { Badge, Button, cx, ErrorState, Field, Notice, Spinner, Textarea } from "@/shared/ui/primitives";
import { Modal, useToast } from "@/shared/ui/overlay";

type Step = { at: string; kind: string; source: string; status: string | null; detail: string | null; gateway: string | null };
type Transfer = {
  id: string; reference: string; amountUsd: number; feeUsd: number; totalUsd: number; status: string; paymentReference: string | null;
  gateway: string | null; transferId: string | null; ourReference: string | null; pending: boolean; transferSubmittedAt: string | null;
  paidOutAt: string | null; receivedAt: string | null; failureReason: string | null; processedBy: string | null; sender: string; recipient: string;
  bank: { bankName: string; accountNumberLast4: string; accountName: string; verified: boolean } | null;
  sentCurrency?: string | null; sentAmount?: number | null;
  /** The engine never answered about it, and why staff can't yet say it wasn't sent (null when they can). */
  unconfirmed?: boolean; notSentBlocked?: string | null;
  canCheck: boolean; canMark: boolean; steps: Step[];
};

/** How each step looks on the timeline. */
const look: Record<string, { label: string; icon: LucideIcon; tone: string }> = {
  Created: { label: "Cash gift created", icon: Gift, tone: "bg-ink-100 text-ink-700" },
  SenderPaid: { label: "Sender paid", icon: CircleDollarSign, tone: "bg-plum-100 text-plum-800" },
  Sent: { label: "Transfer sent to the engine", icon: Send, tone: "bg-plum-100 text-plum-800" },
  Unconfirmed: { label: "Engine didn't answer: it may have gone", icon: AlertTriangle, tone: "bg-warning-50 text-warning-700" },
  NotSent: { label: "Staff confirmed it wasn't sent", icon: XCircle, tone: "bg-ink-100 text-ink-700" },
  PaidTwice: { label: "Paid out twice", icon: AlertTriangle, tone: "bg-danger-50 text-danger-700" },
  Refused: { label: "Engine refused the transfer", icon: XCircle, tone: "bg-danger-50 text-danger-700" },
  Webhook: { label: "Engine webhook received", icon: Radio, tone: "bg-sky-100 text-sky-800" },
  StatusCheck: { label: "Status checked with the engine", icon: Search, tone: "bg-sky-100 text-sky-800" },
  Succeeded: { label: "Money reached the bank", icon: CheckCircle2, tone: "bg-success-50 text-success-700" },
  Failed: { label: "Transfer failed", icon: AlertTriangle, tone: "bg-danger-50 text-danger-700" },
  Received: { label: "Recipient confirmed it arrived", icon: BadgeCheck, tone: "bg-success-50 text-success-700" },
  Confirmed: { label: "Marked received by staff", icon: BadgeCheck, tone: "bg-success-50 text-success-700" },
  Refunded: { label: "Refunded to the sender", icon: BadgeCheck, tone: "bg-ink-100 text-ink-700" },
  ClosedByStaff: { label: "Marked received and closed by staff", icon: BadgeCheck, tone: "bg-success-50 text-success-700" },
  ClosedByRecipient: { label: "Closed by the recipient's confirmation", icon: BadgeCheck, tone: "bg-success-50 text-success-700" },
};

/** A cash gift's transfer, step by step: amounts, where it went, the engine's ids, and every event up to the bank's confirmation. */
export function TransferDetails({ id, onClose, onChanged, startMarking = false }: { id: string | null; onClose: () => void; onChanged: () => void; startMarking?: boolean }) {
  const { fmt } = useSession();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<Transfer>(id ? `/admin/cash-gifts/${id}/transfer` : null);
  const check = useMutation((gid: string) => api<{ status: string; succeeded: boolean | null; message: string | null }>(`/admin/cash-gifts/${gid}/check-transfer`, { method: "POST" }));
  const t = data && data.id === id ? data : undefined;
  const [note, setNote] = useState("");
  const [marking, setMarking] = useState(startMarking);
  // Opening it from the list's "Mark as received" button goes straight to the form.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if (id !== openedFor) { setOpenedFor(id); setMarking(startMarking); setNote(""); }
  const mark = useMutation((gid: string, text: string) => api(`/admin/cash-gifts/${gid}/mark-received`, { method: "POST", body: { note: text } }));
  const [answer, setAnswer] = useState<{ id: string; status: string; succeeded: boolean | null; message: string | null } | null>(null);

  return (
    <Modal panel open={!!id} onClose={onClose} size="xl" title={t ? `Transfer for ${t.reference}` : "Transfer"} description={t ? `${t.sender} → ${t.recipient}` : undefined}
      footer={t?.canCheck ? (
        <Button icon={RefreshCw} loading={check.pending} onClick={async () => {
          const r = await check.run(t.id);
          if (r) {
            setAnswer({ id: t.id, ...r });
            toast(r.succeeded === true ? { tone: "success", title: `${t.gateway} says it's paid`, body: "Marked received by recipient; they were asked to confirm." }
              : r.succeeded === false ? { tone: "error", title: `${t.gateway} says it failed`, body: r.message ?? r.status }
              : { tone: "info", title: `Still on its way (${r.status})`, body: "VeilWish checks again every few minutes." });
            reload();
            onChanged();
          }
        }}>Check status with {t.gateway}</Button>
      ) : undefined}>
      {t?.canMark && (
        <div className="mb-4 rounded-2xl border border-ink-100 p-4">
          {!marking ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-ink-700">
              <span>{t.status === "PaidOut" ? "The recipient has the money but hasn't confirmed?" : `The money arrived, but ${t.gateway ?? "the engine"} hasn't said so here?`}</span>
              <Button size="sm" variant="secondary" icon={BadgeCheck} onClick={() => setMarking(true)}>Mark as received</Button>
            </div>
          ) : (
            <form className="grid gap-3" onSubmit={async (e) => {
              e.preventDefault();
              if ((await mark.run(t.id, note)) !== undefined) {
                toast({ tone: "success", title: `${t.reference} received and closed`, body: "The recipient and the sender have been told it was delivered." });
                setMarking(false); setNote(""); reload(); onChanged();
              }
            }}>
              <p className="text-sm text-ink-700">This closes the cash gift, whatever {t.gateway ?? "the engine"}&apos;s webhook says now or later. It can&apos;t be sent again or refunded after that, so check the money really arrived.</p>
              <Field label="How do you know it arrived?" hint={`E.g. "${t.gateway} dashboard shows transfer ${t.transferId ?? "…"} successful". Kept on the timeline and in the audit log.`}
                error={mark.error?.errors?.note?.[0]}>
                {(fid, d) => <Textarea id={fid} aria-describedby={d} required minLength={5} maxLength={300} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
              </Field>
              {mark.error && !mark.error.errors && <Notice tone="danger">{mark.error.message}</Notice>}
              <div className="flex gap-2">
                <Button type="submit" size="sm" icon={BadgeCheck} loading={mark.pending}>Mark as received and close</Button>
                <Button size="sm" variant="ghost" onClick={() => { setMarking(false); mark.setError(null); }}>Cancel</Button>
              </div>
            </form>
          )}
        </div>
      )}
      {loading && !t && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {check.error && <Notice tone="danger" title="Couldn't ask the engine">{check.error.message}</Notice>}
      {t && answer?.id === t.id && (
        <Notice tone={answer.succeeded === true ? "success" : answer.succeeded === false ? "danger" : "info"} title={`${t.gateway ?? "The engine"} says: ${answer.status}`}>
          {answer.succeeded === null
            ? `${answer.message ? `${answer.message}. ` : ""}It isn't finished at ${t.gateway} yet, so it stays as sending. If ${t.gateway}'s dashboard shows it as successful, compare the transfer id below with the one there.`
            : answer.message ?? (answer.succeeded ? "Marked transferred." : "Marked failed.")}
        </Notice>
      )}
      {t && (
        <div className="space-y-5">
          <dl className="grid gap-3 rounded-2xl bg-ink-50 p-4 text-sm sm:grid-cols-2">
            <Row label="To recipient" value={t.sentCurrency && t.sentCurrency !== "USD" ? <>{moneyIn(t.sentAmount, t.sentCurrency)} <span className="font-normal text-ink-500">({moneyIn(t.amountUsd, "USD")})</span></> : fmt(t.amountUsd)} />
            <Row label="Fee · total paid" value={`${fmt(t.feeUsd)} · ${fmt(t.totalUsd)}`} />
            <Row label="Bank" value={t.bank ? `${t.bank.bankName} ••••${t.bank.accountNumberLast4}` : "No bank details"} />
            <Row label="Account name" value={t.bank ? <>{t.bank.accountName} {t.bank.verified ? <Badge tone="success">Checked with bank</Badge> : <Badge tone="warning">Not checked</Badge>}</> : "—"} />
            <Row label="Engine" value={t.gateway ?? "Not sent yet"} />
            <Row label="Engine's transfer id" value={<code className="break-all">{t.transferId ?? "—"}</code>} />
            <Row label="VeilWish reference" value={<code className="break-all">{t.ourReference ?? "—"}</code>} />
            <Row label="Sender's payment" value={<code className="break-all">{t.paymentReference ?? "—"}</code>} />
          </dl>

          {t.unconfirmed ? (
            <Notice tone="warning" title={`${t.gateway} hasn't confirmed this transfer`}>
              It didn&apos;t answer in time, so the money may or may not have gone. VeilWish keeps asking {t.gateway} and updates this by itself. It can&apos;t be sent again until that&apos;s known.
              {!t.notSentBlocked ? (
                <div className="mt-3"><NotSent t={t} onDone={() => { reload(); onChanged(); }} /></div>
              ) : t.notSentBlocked.startsWith("Give") && <p className="mt-2">{t.notSentBlocked}</p>}
            </Notice>
          ) : t.pending && (
            <Notice tone="info" icon={ArrowRightLeft} title="Waiting for the bank">
              Sent {t.transferSubmittedAt ? timeAgo(t.transferSubmittedAt) : ""} with {t.gateway}. It&apos;s marked received when {t.gateway}&apos;s webhook arrives, when
              VeilWish checks with {t.gateway} (every few minutes, or now with the button below), when the recipient confirms it arrived, or when you mark it received above, which closes it.
            </Notice>
          )}
          {t.failureReason && t.status === "PayoutPending" && !t.pending && <Notice tone="danger">{t.failureReason}. It can be sent again from the list. If the money did arrive, mark it received above instead.</Notice>}

          <ol className="relative space-y-4 border-l border-ink-100 pl-6">
            {t.steps.map((s, i) => {
              const l = look[s.kind] ?? { label: s.kind, icon: Radio, tone: "bg-ink-100 text-ink-700" };
              return (
                <li key={i} className="relative">
                  <span className={cx("absolute -left-[37px] grid size-7 place-items-center rounded-full ring-4 ring-white", l.tone)}><l.icon className="size-3.5" aria-hidden /></span>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="font-semibold text-ink-900">{l.label}</p>
                    {s.status && <Badge tone="neutral">{s.status}</Badge>}
                  </div>
                  <p className="text-xs text-ink-500">{dateTime(s.at)} · {s.source}</p>
                  {s.detail && <p className="mt-1 text-sm text-ink-700 break-words">{s.detail}</p>}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Modal>
  );
}

/** For a transfer the engine never answered about, once staff have looked in its dashboard: frees it to be sent again. */
function NotSent({ t, onDone }: { t: Transfer; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const save = useMutation(() => api<{ found: string | null }>(`/admin/cash-gifts/${t.id}/mark-not-sent`, { method: "POST", body: { note } }));
  if (!open) return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>It isn&apos;t in {t.gateway}&apos;s dashboard</Button>;
  return (
    <form className="grid gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const r = await save.run();
      if (!r) return;
      toast(r.found ? { tone: "info", title: `${t.gateway} does have it (${r.found})`, body: "It's been updated here, so don't send it again." } : { tone: "success", title: `${t.reference} can be sent again` });
      onDone();
    }}>
      <Field label="How do you know it wasn't sent?" hint={`Search ${t.gateway}'s dashboard for ${t.ourReference ?? "the VeilWish reference"} first. If it did go, sending again pays them twice.`} error={save.error?.errors?.note?.[0]}>
        {(id, d) => <Textarea id={id} aria-describedby={d} required minLength={5} maxLength={300} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {save.error && !save.error.errors && <Notice tone="danger">{save.error.message}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={save.pending}>It wasn&apos;t sent</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="mt-0.5 flex flex-wrap items-center gap-1.5 font-medium text-ink-900">{value}</dd>
    </div>
  );
}
