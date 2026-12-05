"use client";

import Link from "next/link";
import { Landmark, RefreshCw, Send, Wallet } from "lucide-react";
import { api, useApi, useMutation } from "@/shared/lib/api";
import { date, moneyIn } from "@/shared/lib/format";
import { Badge, Button, cx, ErrorState, Notice, Spinner } from "@/shared/ui/primitives";
import { Modal } from "@/shared/ui/overlay";

/** VeilWish's balance at the engine, in the currency the payout goes in: the payout is debited from it. */
export type EngineBalance = { engine: string; currency: string; available: number | null; problem: string | null };

type Preview = {
  vendor: { id: string; name: string };
  orders: { id: string; reference: string; deliveredAt: string | null; gross: number; fee: number; net: number }[];
  gross: number; fees: number; owed: number; deductions: number; net: number; owedAfter: number; commissionRate: number;
  paysTo: { label: string; name: string | null; verified: boolean } | null;
  /** What the store gets in its account's currency (naira for Nigerian banks, at VeilWish's rate) and the rate from dollars. */
  via: string | null; simulated: boolean; currency: string | null; amountMinor: number | null; amount: number | null; rate: number | null;
  balance: EngineBalance | null;
  /** Why it can't be sent now. */
  blocked: string | null;
};

const usd = (n: number) => moneyIn(n, "USD");

/**
 * A panel from the right to pay a store: the orders it covers, the breakdown in dollars, VeilWish's exchange rate, exactly what the
 * store receives, and whether the engine's balance can cover it. It sends exactly what it shows.
 */
export function PayoutPanel({ vendorId, onClose, onDone }: { vendorId: string | null; onClose: () => void; onDone: (r: { reference: string; net: number; orders: number }) => void }) {
  return (
    <Modal open={!!vendorId} onClose={onClose} panel title="Initiate payout" description="Check what the store gets before it's sent. This can't be undone.">
      {vendorId && <Body key={vendorId} vendorId={vendorId} onDone={onDone} />}
    </Modal>
  );
}

function Body({ vendorId, onDone }: { vendorId: string; onDone: (r: { reference: string; net: number; orders: number }) => void }) {
  const { data: p, error, loading, reload } = useApi<Preview>(`/admin/payouts/preview/${vendorId}`);
  const run = useMutation(() => api<{ reference: string; net: number; orders: number }>("/admin/payouts/run", {
    method: "POST", body: { vendorId, currency: p?.currency ?? null, amountMinor: p?.amountMinor ?? null },
  }));
  if (loading && !p) return <Spinner />;
  if (error && !p) return <ErrorState error={error} onRetry={reload} />;
  if (!p) return null;
  const receives = p.currency && p.amount != null ? moneyIn(p.amount, p.currency) : null;
  const nothingToSend = p.net <= 0 && p.orders.length > 0;
  const canSend = !p.blocked && (receives || nothingToSend);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-plum-50 p-5 text-center">
        <p className="text-xs font-semibold text-plum-800">{p.vendor.name} receives</p>
        <p className="mt-1 text-3xl font-bold break-words text-plum-900 tabular">{receives ?? (nothingToSend ? moneyIn(0, "NGN") : usd(p.net))}</p>
        {receives && p.currency !== "USD" && <p className="mt-1 text-sm text-ink-500">Worth {usd(p.net)} at VeilWish&apos;s rate</p>}
      </div>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Breakdown</h3>
        <dl className="divide-y divide-ink-100 rounded-2xl border border-ink-100 px-4 text-sm">
          <Line label={`${p.orders.length} eligible order${p.orders.length === 1 ? "" : "s"}`} value={usd(p.gross)} />
          <Line label={`VeilWish commission (${Math.round(p.commissionRate * 100)}%)`} value={`−${usd(p.fees)}`} />
          {p.deductions > 0 && <Line label="Refunds of orders already paid out" value={`−${usd(p.deductions)}`} />}
          <Line label="Net payable" value={usd(p.net)} strong />
          {p.rate != null && p.currency && <Line label="VeilWish exchange rate" value={`${usd(1)} = ${moneyIn(p.rate, p.currency)}`} />}
          {receives && p.currency !== "USD" && <Line label={`Sent in ${p.currency}`} value={receives} strong />}
        </dl>
        {p.owedAfter > 0 && <p className="mt-2 text-xs text-ink-500">{usd(p.owedAfter)} of refunds is still owed after this and comes out of the next payout.</p>}
        {nothingToSend && <p className="mt-2 text-xs text-ink-500">Nothing is sent: all of it goes towards refunds the store owes.</p>}
      </section>

      {p.balance && <PaidFrom balance={p.balance} amount={p.amount} />}

      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Goes to</h3>
        <div className="flex items-start gap-3 rounded-2xl border border-ink-100 p-4 text-sm">
          <Landmark className="mt-0.5 size-5 shrink-0 text-plum-700" aria-hidden />
          {p.paysTo ? (
            <div className="min-w-0">
              <p className="font-semibold break-words">{p.paysTo.label}</p>
              {p.paysTo.name && <p className="break-words text-ink-700">{p.paysTo.name}</p>}
              <Badge className="mt-1.5" tone={p.paysTo.verified ? "success" : "warning"}>{p.paysTo.verified ? "Checked with the bank" : "Not checked with the bank"}</Badge>
            </div>
          ) : <p className="text-ink-500">No payout account yet.</p>}
        </div>
        {p.via && <p className="mt-2 text-xs text-ink-500">Sent with {p.via}</p>}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Orders in this payout</h3>
        <ul className="divide-y divide-ink-100 rounded-2xl border border-ink-100 px-4 text-sm">
          {p.orders.map((o) => (
            <li key={o.id} className="flex items-baseline justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <Link href={`/orders/${o.id}`} className="font-semibold text-plum-700 hover:underline">{o.reference}</Link>
                <span className="block text-xs text-ink-500">Delivered {date(o.deliveredAt)} · {usd(o.gross)} less {usd(o.fee)} commission</span>
              </span>
              <span className="font-semibold tabular">{usd(o.net)}</span>
            </li>
          ))}
          {p.orders.length === 0 && <li className="py-3 text-ink-500">No orders are eligible right now.</li>}
        </ul>
      </section>

      {p.blocked && <Notice tone="danger" title="This can't be sent now">{p.blocked}</Notice>}
      {run.error && (
        <Notice tone="danger" title="Nothing was sent">
          {run.error.message}
          <Button className="mt-3" size="sm" variant="secondary" icon={RefreshCw} onClick={() => { run.setError(null); reload(); }}>Refresh the amounts</Button>
        </Notice>
      )}

      {canSend && (
        <div className="sticky bottom-0 -mx-5 -mb-4 space-y-2 border-t border-ink-100 bg-white px-5 py-4">
          <Button className="w-full justify-center" variant="gold" icon={Send} loading={run.pending} onClick={async () => { const r = await run.run(); if (r) onDone(r); }}>
            {nothingToSend ? "Record the payout" : `Send ${receives}`}
          </Button>
          <p className="text-center text-xs text-ink-500">{run.pending ? "Waiting for the bank. This can take up to a minute." : "Eligibility is checked again when you send. Recorded in the audit log."}</p>
        </div>
      )}
    </div>
  );
}

/** Where the money comes from: VeilWish's balance at the engine in the transfer's currency, and whether it covers the amount. */
export function PaidFrom({ balance, amount }: { balance: EngineBalance; amount: number | null }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-ink-900">Paid from</h3>
      <div className="flex items-start gap-3 rounded-2xl border border-ink-100 p-4 text-sm">
        <Wallet className="mt-0.5 size-5 shrink-0 text-plum-700" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{balance.engine} · {balance.currency} balance</p>
          {balance.available != null ? (
            <>
              <p className="tabular">{moneyIn(balance.available, balance.currency)} available</p>
              {amount != null && (balance.available >= amount
                ? <p className="text-xs text-ink-500">{moneyIn(balance.available - amount, balance.currency)} left after this, before the engine&apos;s transfer fee.</p>
                : <Badge className="mt-1.5" tone="danger">Not enough to send this</Badge>)}
            </>
          ) : <p className="text-ink-500">{balance.problem}</p>}
        </div>
      </div>
    </section>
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
