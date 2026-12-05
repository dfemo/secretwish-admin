"use client";

import Link from "next/link";
import { Landmark, RefreshCw, Send, X } from "lucide-react";
import { api, useApi, useMutation } from "@/shared/lib/api";
import { moneyIn } from "@/shared/lib/format";
import { Badge, Button, cx, ErrorState, Notice, Spinner } from "@/shared/ui/primitives";
import { Drawer, useToast } from "@/shared/ui/overlay";
import { PaidFrom, type EngineBalance } from "../payouts/payout-panel";

type Preview = {
  id: string; reference: string; amountUsd: number; feeUsd: number; totalUsd: number; sender: string; recipient: string;
  /** Why it can't be sent now; the amounts below are then missing. */
  blocked: string | null;
  failureReason: string | null;
  bank: { bankName: string; last4: string; accountName: string; verified: boolean } | null;
  via: string | null; simulated: boolean;
  /** What the recipient gets, in their account's own currency, and the rate from dollars (null when it's dollars). */
  currency: string | null; amountMinor: number | null; amount: number | null; rate: number | null;
  flagged: boolean;
  balance: EngineBalance | null;
};

const usd = (n: number) => moneyIn(n, "USD");

/** A panel from the right to send a cash gift to the recipient's bank: what was paid, the exchange rate, and exactly what they'll receive. */
export function TransferPanel({ id, onClose, onDone }: { id: string | null; onClose: () => void; onDone: () => void }) {
  return (
    <Drawer open={!!id} onClose={onClose} side="right" label="Transfer cash gift">
      {id && <Panel key={id} id={id} onClose={onClose} onDone={onDone} />}
    </Drawer>
  );
}

function Panel({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { data: p, error, loading, reload } = useApi<Preview>(`/admin/cash-gifts/${id}/transfer-preview`);
  const send = useMutation((currency: string, amountMinor: number) =>
    api<{ via: string; pending: boolean; amount: string; unclear: string | null }>(`/admin/cash-gifts/${id}/process`, { method: "POST", body: { currency, amountMinor } }));
  const receives = p?.currency && p.amount != null ? moneyIn(p.amount, p.currency) : null;

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-ink-100 p-5">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-plum-900">Transfer cash gift</h2>
          {p && <p className="mt-1 text-sm text-ink-500">{p.reference} · to {p.recipient}</p>}
        </div>
        <button type="button" autoFocus onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-100" aria-label="Close">
          <X className="size-5" />
        </button>
      </div>

      <div className="flex-1 space-y-5 p-5">
        {loading && !p && <Spinner />}
        {error && !p && <ErrorState error={error} onRetry={reload} />}
        {p && (
          <>
            {receives && (
              <div className="rounded-2xl bg-plum-50 p-5 text-center">
                <p className="text-xs font-semibold text-plum-800">{p.recipient} receives</p>
                <p className="mt-1 text-3xl font-bold break-words text-plum-900 tabular">{receives}</p>
                {p.currency !== "USD" && <p className="mt-1 text-sm text-ink-500">Worth {usd(p.amountUsd)}</p>}
              </div>
            )}

            <section>
              <h3 className="mb-2 text-sm font-semibold text-ink-900">Breakdown</h3>
              <dl className="divide-y divide-ink-100 rounded-2xl border border-ink-100 px-4 text-sm">
                <Line label={`${p.sender} paid`} value={usd(p.totalUsd)} />
                <Line label="VeilWish fee" value={`−${usd(p.feeUsd)}`} />
                <Line label="Cash gift" value={usd(p.amountUsd)} strong />
                {p.rate != null && p.currency && <Line label="Exchange rate" value={`${usd(1)} = ${moneyIn(p.rate, p.currency)}`} />}
                {receives && <Line label="Recipient receives" value={receives} strong />}
              </dl>
            </section>

            {p.balance && <PaidFrom balance={p.balance} amount={p.amount} />}

            <section>
              <h3 className="mb-2 text-sm font-semibold text-ink-900">Goes to</h3>
              <div className="flex items-start gap-3 rounded-2xl border border-ink-100 p-4 text-sm">
                <Landmark className="mt-0.5 size-5 shrink-0 text-plum-700" aria-hidden />
                {p.bank ? (
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{p.bank.bankName} ••••{p.bank.last4}</p>
                    <p className="break-words text-ink-700">{p.bank.accountName}</p>
                    <Badge className="mt-1.5" tone={p.bank.verified ? "success" : "warning"}>{p.bank.verified ? "Name checked with the bank" : "Name not checked with the bank"}</Badge>
                  </div>
                ) : <p>Their Stripe account</p>}
              </div>
              {p.via && <p className="mt-2 text-xs text-ink-500">Sent with {p.via}</p>}
            </section>

            {p.flagged && (
              <Notice tone="warning" title="Check this person first">
                Their bank details match someone else&apos;s. <Link href="/flagged-accounts" className="font-semibold underline">See flagged accounts</Link> before sending: a transfer can&apos;t be taken back.
              </Notice>
            )}
            {p.blocked ? <Notice tone="danger" title="This can't be sent now">{p.blocked}</Notice>
              : p.failureReason && !send.error && <Notice tone="warning" title="The last try didn't go through">{p.failureReason}.</Notice>}
            {send.error && (
              <Notice tone="danger" title="Nothing was sent">
                {send.error.message}
                <Button className="mt-3" size="sm" variant="secondary" icon={RefreshCw} onClick={() => { send.setError(null); reload(); }}>Refresh the amounts</Button>
              </Notice>
            )}
          </>
        )}
      </div>

      {p && !p.blocked && receives && (
        <div className="sticky bottom-0 space-y-2 border-t border-ink-100 bg-white p-5">
          <Button className="w-full justify-center" icon={Send} loading={send.pending} onClick={async () => {
            const r = await send.run(p.currency!, p.amountMinor!);
            if (!r) return;
            toast(r.unclear
              ? { tone: "info", title: `${r.via} hasn't confirmed ${p.reference}`, body: "The money may have gone, so it can't be sent again for now. VeilWish is checking and will update it here." }
              : r.pending
                ? { tone: "success", title: `${p.reference} sent with ${r.via}`, body: `${r.amount} is on its way. It's marked transferred when ${r.via} confirms the bank has it.` }
                : { tone: "success", title: `${p.reference} transferred with ${r.via}`, body: `${r.amount}. The recipient has been asked to confirm it arrived.` });
            onDone();
          }}>Send {receives}</Button>
          <p className="text-center text-xs text-ink-500">{send.pending ? "Waiting for the bank. This can take up to a minute." : "This can't be undone. It's recorded in the audit log."}</p>
        </div>
      )}
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className={strong ? "font-semibold text-ink-900" : "text-ink-500"}>{label}</dt>
      <dd className={cx("text-right tabular", strong ? "font-bold text-ink-900" : "text-ink-900")}>{value}</dd>
    </div>
  );
}
