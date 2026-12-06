"use client";

import { useCallback, useState } from "react";
import { BadgeCheck, BellRing, Banknote, FileText, ListTree, RefreshCw, RotateCcw, Send } from "lucide-react";
import { api, useApi, useMutation, usePagedApi } from "@/shared/lib/api";
import { useSession } from "@/shared/lib/session";
import { dateTime, moneyIn, timeAgo } from "@/shared/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, SearchInput, Select, Spinner } from "@/shared/ui/primitives";
import { ConfirmDialog, Modal, useToast } from "@/shared/ui/overlay";
import { DataTable, PagedFooter, type Column } from "@/shared/ui/data";
import { TransferDetails } from "./transfer-details";
import { TransferPanel } from "./transfer-panel";
import { InvoiceDialog } from "@/lib/invoice-dialog";
import { useAccess } from "@/lib/access";
import { newRefundHow, RefundSteps } from "../payments/refund-steps";

type CashGift = {
  id: string; reference: string; amountUsd: number; feeUsd: number; totalUsd: number; status: string; createdAt: string; paidOutAt: string | null;
  paymentReference: string | null; payoutReference: string | null; sender: string; recipient: string;
  recipientPhone: string | null; recipientCity: string; hasBankDetails: boolean; recipientFlagged: boolean; recipientBlacklisted: boolean; processedBy: string | null;
  receivedAt: string | null; thankYouNote: string | null;
  /** Why staff can't transfer it yet; null when the viewer can. */
  transferBlocked: string | null;
  /** When the recipient was last asked to add bank details, and why a reminder can't be sent now (null when it can). */
  remindedAt: string | null;
  remindBlocked: string | null;
  /** The engine that sent it, and whether it's waiting for the engine to confirm the bank has it. */
  transferGateway: string | null;
  transferPending: boolean;
  /** The engine never answered, so it may or may not have gone. */
  transferUnconfirmed?: boolean;
  /** What was sent to their bank, in its own currency. */
  sentCurrency?: string | null;
  sentAmount?: number | null;
  /** Whether the viewer can mark a sending transfer as received by the recipient. */
  canMark: boolean;
  transferSubmittedAt: string | null;
  /** Why the last transfer attempt failed (it can be tried again). */
  failureReason: string | null;
  /** Whether the viewer can give it back to the sender (only until it's sent on). */
  canRefund: boolean;
};

/** What sends money out now: e.g. "Paystack (test)" for Nigerian banks, Stripe abroad, or simulated when none is set up. */
type PayoutEngines = { nigeria: string | null; stripe: string | null; simulated: boolean };

function engineText(e: PayoutEngines | null | undefined) {
  if (!e) return null;
  const real = [e.nigeria && `${e.nigeria} for Nigerian banks`, e.stripe && `${e.stripe} outside Nigeria`].filter(Boolean).join(", ");
  if (real) return `Transfers go through ${real}.`;
  return e.simulated
    ? "No payout engine is set up, so transfers are simulated (no real money). A super admin can add Paystack or Flutterwave keys under Settings → Payment engines."
    : "No payout engine is set up. A super admin can add Paystack or Flutterwave keys under Settings → Payment engines.";
}

const statusTone: Record<string, "success" | "warning" | "neutral" | "danger" | "plum"> = { Received: "success", PaidOut: "plum", PayoutPending: "warning", PaymentPending: "neutral", Failed: "danger", Paid: "plum", Refunded: "neutral" };
const statusLabel: Record<string, string> = { PayoutPending: "Paid · to transfer", PaidOut: "Received by recipient · awaiting confirmation", Received: "Received · closed", PaymentPending: "Not paid", Failed: "Failed", Paid: "Paid", Refunded: "Refunded to sender" };

/** Admin → Money → Cash gifts: money senders gave instead of gifts, the VeilWish fee, the transfer and the recipient's receipt. */
export function CashGiftsCard() {
  const [status, setStatus] = useState("");
  const { data, items, error, loading, reload, setPage, search, setSearch } = usePagedApi<CashGift>("/admin/cash-gifts", { status }, 15);
  const { fmt } = useSession();
  const toast = useToast();
  const [transferring, setTransferring] = useState<string | null>(null);
  const closeTransfer = useCallback(() => setTransferring(null), []);
  const engines = useApi<PayoutEngines>("/admin/payout-engines");
  // Errors come back as the result so the toast can show them straight away.
  const remind = useMutation((id: string) =>
    api<{ emailed: boolean }>(`/admin/cash-gifts/${id}/remind`, { method: "POST" }).catch((e: Error) => ({ emailed: false, error: e.message })),
  );
  const [refunding, setRefunding] = useState<CashGift | null>(null);
  const refund = useMutation((id: string, body: string) => api(`/admin/cash-gifts/${id}/refund`, { method: "POST", body: { body, refund: how } }));
  const [how, setHow] = useState(newRefundHow);
  const [reminding, setReminding] = useState<string | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [invoicing, setInvoicing] = useState<string | null>(null);
  const { can } = useAccess();
  const [markFirst, setMarkFirst] = useState(false);
  const open = (id: string, mark = false) => { setMarkFirst(mark); setDetails(id); };
  type CheckRow = { id: string; reference: string; gateway: string | null; transferId: string | null; status: string | null; succeeded: boolean | null; message: string | null; error: string | null };
  const checkAll = useMutation(() => api<{ checkedCount: number; paid: number; failed: number; rows: CheckRow[] }>("/admin/cash-gifts/check-sending", { method: "POST" }));
  const [checked, setChecked] = useState<{ checkedCount: number; paid: number; failed: number; rows: CheckRow[] } | null>(null);
  const cols: Column<CashGift>[] = [
    {
      key: "ref",
      header: "Cash gift",
      render: (g) => (
        <div>
          <button type="button" className="font-semibold text-plum-800 hover:underline" onClick={() => open(g.id)} title="See the transfer step by step">{g.reference}</button>
          <p className="text-xs text-ink-500">{g.sender} → {g.recipient}</p>
          <p className="text-[11px] text-ink-500">{[g.recipientPhone, g.recipientCity].filter(Boolean).join(" · ") || "No phone or city yet"}</p>
        </div>
      ),
    },
    { key: "at", header: "Date", render: (g) => <span className="text-xs whitespace-nowrap">{dateTime(g.createdAt)}</span> },
    { key: "amt", header: "To recipient", align: "right", render: (g) => fmt(g.amountUsd) },
    { key: "fee", header: "Fee", align: "right", hideOnMobile: true, render: (g) => fmt(g.feeUsd) },
    {
      key: "s",
      header: "Status",
      render: (g) => (
        <div className="space-y-1">
          <Badge tone={g.transferPending ? "plum" : statusTone[g.status] ?? "neutral"}>{g.transferPending ? "Sending to bank" : statusLabel[g.status] ?? g.status}</Badge>
          {g.status === "PayoutPending" && !g.hasBankDetails && (
            <p className="text-[11px] text-warning-700">Waiting for bank details{g.remindedAt && ` · reminded ${timeAgo(g.remindedAt)}`}</p>
          )}
          {g.status === "PayoutPending" && (g.recipientBlacklisted
            ? <p className="text-[11px] font-semibold text-danger-700">Recipient is blacklisted</p>
            : g.recipientFlagged && <p className="text-[11px] font-semibold text-warning-700">Bank details match someone else&apos;s</p>)}
          {g.sentCurrency && g.sentCurrency !== "USD" && g.status !== "PayoutPending" && <p className="text-[11px] text-ink-700">{moneyIn(g.sentAmount, g.sentCurrency)} sent</p>}
          {g.transferUnconfirmed ? <p className="max-w-[240px] text-[11px] font-semibold text-warning-700">{g.transferGateway} hasn&apos;t confirmed it. It may have gone, so VeilWish is checking.</p>
            : g.transferPending && <p className="text-[11px] text-plum-700">{g.sentCurrency ? `${moneyIn(g.sentAmount, g.sentCurrency)} sent` : "Sent"} with {g.transferGateway} · waiting for the bank{g.transferSubmittedAt && ` · ${timeAgo(g.transferSubmittedAt)}`}</p>}
          {g.status === "PayoutPending" && !g.transferPending && g.failureReason && <p className="max-w-[240px] text-[11px] text-danger-700">{g.failureReason}. You can try again.</p>}
          {g.processedBy && <p className="text-[11px] text-ink-500">Sent by {g.processedBy}{g.transferGateway && ` with ${g.transferGateway}`}{g.paidOutAt && ` · ${dateTime(g.paidOutAt)}`}</p>}
          {g.status === "Received" && !g.receivedAt && <p className="text-[11px] text-success-700">Closed by staff</p>}
          {g.receivedAt && <p className="text-[11px] text-success-700">Confirmed {dateTime(g.receivedAt)}</p>}
          {g.thankYouNote && <p className="max-w-[220px] text-[11px] text-ink-700 italic">“{g.thankYouNote}”</p>}
        </div>
      ),
    },
    { key: "ref2", header: "Provider ref", hideOnMobile: true, render: (g) => <span className="font-mono text-[11px] text-ink-500">{g.payoutReference ?? g.paymentReference ?? "—"}</span> },
    {
      key: "act",
      header: "",
      render: (g) => (
        <div className="flex flex-wrap justify-end gap-1">
          {can("payouts.manage") && !["PaymentPending", "Failed"].includes(g.status) && (
            <Button size="sm" variant="ghost" icon={FileText} title="Email the VeilWish invoice to the sender and recipient" onClick={() => setInvoicing(g.id)}>Invoice</Button>
          )}
          {g.canRefund && <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => { refund.setError(null); setHow(newRefundHow); setRefunding(g); }}>Refund</Button>}
          {g.canMark && (
            <Button size="sm" variant="secondary" icon={BadgeCheck} title="The recipient has the money: close it, whatever the payment engine's webhook said" onClick={() => open(g.id, true)}>Mark as received</Button>
          )}
          {g.transferPending ? (
          <Button size="sm" variant="ghost" icon={ListTree} onClick={() => open(g.id)}>Details</Button>
        ) : g.status !== "PayoutPending" ? (
          g.transferGateway || g.status !== "PaymentPending" ? <Button size="sm" variant="ghost" icon={ListTree} onClick={() => open(g.id)}>Details</Button> : null
        ) : g.hasBankDetails ? (
          <Button size="sm" icon={Send} disabled={!!g.transferBlocked} title={g.transferBlocked ?? undefined} onClick={() => setTransferring(g.id)}>
            {g.failureReason ? "Try again" : "Transfer"}
          </Button>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            icon={BellRing}
            disabled={!!g.remindBlocked}
            title={g.remindBlocked ?? "Ask the recipient to add bank details, in the app and by email"}
            loading={remind.pending && reminding === g.id}
            onClick={async () => {
              setReminding(g.id);
              const r = await remind.run(g.id);
              setReminding(null);
              if (r && "error" in r) toast({ tone: "error", title: "Couldn't send the reminder", body: r.error });
              else if (r) toast({ tone: "success", title: `Reminder sent for ${g.reference}`, body: r.emailed ? "They got an in-app notice and an email." : "They got an in-app notice. Email isn't set up, so no email went out." });
              reload();
            }}
          >
            Remind
          </Button>
        )}
        </div>
      ),
    },
  ];
  return (
    <>
    <Card>
      <CardHeader
        title="Cash gifts"
        description={`Senders pay VeilWish; staff transfer the money once the recipient adds bank details, then the recipient confirms it arrived. ${engineText(engines.data) ?? ""}`}
        action={data?.counts ? <div className="flex flex-wrap items-center gap-2">{!!data.counts.sending && engines.data && !engines.data.simulated && (
          <Button size="sm" variant="secondary" icon={RefreshCw} loading={checkAll.pending} onClick={async () => { const r = await checkAll.run(); if (r) { setChecked(r); reload(); } }}>
            Check {data.counts.sending} sending with the engine
          </Button>
        )}<Badge tone={data.counts.readyToTransfer ? "warning" : "success"} icon={Banknote}>{data.counts.readyToTransfer ?? 0} ready to transfer{data.counts.sending ? ` · ${data.counts.sending} sending` : ""} · {(data.counts.awaitingPayout ?? 0) - (data.counts.readyToTransfer ?? 0) - (data.counts.sending ?? 0)} need bank details</Badge></div> : undefined}
      />
      <div className="flex flex-wrap items-center gap-3 border-y border-ink-100 p-4">
        <SearchInput value={search} onChange={setSearch} label="Search cash gifts" placeholder="Reference" className="min-w-[200px] flex-1" />
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-56">
          <option value="">All statuses</option>
          {Object.entries(statusLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </div>
      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {items && <DataTable caption="Cash gifts" columns={cols} rows={items} rowKey={(g) => g.id} empty={<EmptyState icon={Banknote} title="No cash gifts match" />} />}
      <PagedFooter data={data} onPage={setPage} />
      {checkAll.error && <p className="px-5 pb-3 text-sm text-danger-700">{checkAll.error.message}</p>}
      <Modal panel open={!!checked} onClose={() => setChecked(null)} size="xl" title="Transfers checked with the engine"
        description={checked ? `${checked.checkedCount} checked · ${checked.paid} now received by recipient · ${checked.failed} failed · ${checked.checkedCount - checked.paid - checked.failed} still sending or couldn't be checked` : undefined}>
        {checked && (
          <ul className="divide-y divide-ink-100 text-sm">
            {checked.rows.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="font-semibold text-plum-800 hover:underline" onClick={() => { setChecked(null); open(r.id); }}>{r.reference}</button>
                  <Badge tone={r.error ? "danger" : r.succeeded === true ? "success" : r.succeeded === false ? "danger" : "warning"}>
                    {r.error ? "Couldn't check" : r.succeeded === true ? "Received by recipient" : r.succeeded === false ? "Failed" : "Still sending"}
                  </Badge>
                  {r.status && <Badge tone="neutral">{r.gateway}: {r.status}</Badge>}
                  <span className="ml-auto font-mono text-xs text-ink-500">{r.transferId ?? "no transfer id"}</span>
                </div>
                {(r.error || r.message) && <p className="mt-1 break-words text-xs text-ink-700">{r.error ?? r.message}</p>}
              </li>
            ))}
            {checked.rows.length === 0 && <li className="py-3 text-ink-500">Nothing is sending right now.</li>}
          </ul>
        )}
      </Modal>
      <TransferDetails id={details} startMarking={markFirst} onClose={() => setDetails(null)} onChanged={reload} />
      <ConfirmDialog panel
        open={!!refunding}
        onClose={() => setRefunding(null)}
        title={`Refund ${refunding ? fmt(refunding.totalUsd) : ""} to ${refunding?.sender}`}
        description="Gives back everything the sender paid, including the fee. The recipient won't get the money, and is told it was cancelled. This can't be undone."
        reasonLabel="Reason (recorded in audit log)"
        confirmLabel={how.byHand ? "Mark as refunded" : "Send refund"}
        pending={refund.pending}
        error={refund.error?.message}
        onConfirm={async (reason) => {
          if (refunding && (await refund.run(refunding.id, reason)) !== undefined) {
            toast({ tone: "success", title: `${refunding.reference} refunded`, body: "Super admins have been asked to check it and close it, under Payments." });
            setRefunding(null);
            reload();
          }
        }}
      >
        {refunding && <RefundSteps key={refunding.id} target={{ cashGiftId: refunding.id }} value={how} onChange={setHow} />}
      </ConfirmDialog>
    </Card>
    {/* Outside the card: its blurred background would keep the panel inside it. */}
    <InvoiceDialog open={invoicing != null} onClose={() => setInvoicing(null)} path={`/admin/cash-gifts/${invoicing}`} />
    <TransferPanel id={transferring} onClose={closeTransfer} onDone={() => { closeTransfer(); reload(); }} />
    </>
  );
}
