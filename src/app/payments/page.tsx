"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard, RotateCcw } from "lucide-react";
import { api, useApi, useMutation, type Paged } from "@/shared/lib/api";
import { useSession } from "@/shared/lib/session";
import { dateTime, pct } from "@/shared/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState, KpiCard, Notice, PageHeader, SearchInput, Select, Spinner, StatusBadge } from "@/shared/ui/primitives";
import { DataTable, PagedFooter, type Column } from "@/shared/ui/data";
import { ConfirmDialog, useToast } from "@/shared/ui/overlay";
import { useAccess } from "@/lib/access";
import { newRefundHow, RefundRecordDialog, RefundSteps, type Refund } from "./refund-steps";

type Payment = { id: string; at: string; kind: string; amount: number; status: string; provider: string; providerReference: string; method: string; failureReason?: string; orderId: string | null; orderReference: string | null;
  cashGiftReference: string | null; plan: string | null;
  /** It paid for nothing (a second payment, or one after the order closed), so it has to go back. */
  extra: boolean;
  refunded: boolean;
  /** Whether the viewer can refund it here. Orders are refunded through their case and cash gifts from their own list. */
  canRefund: boolean;
  /** On a refund: how it was made, and whether a super admin has closed it. */
  refund: Refund | null;
};
type Data = { summary: { counts: { charges: number; succeeded: number; failed: number; pending: number; extra: number; toClose: number }; refundedAmount: number }; page: Paged<Payment> };

const n = (v: number) => (v >= 10000 ? "10,000+" : v.toLocaleString());

function PaymentsInner() {
  const params = useSearchParams();
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState(params.get("kind") ?? "");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [status, kind, debounced]);
  const { data, error, loading, reload } = useApi<Data>(`/admin/payments?status=${status}&kind=${kind}&search=${encodeURIComponent(debounced)}&page=${page}`);
  const { fmt } = useSession();
  const toast = useToast();
  const [refunding, setRefunding] = useState<Payment | null>(null);
  const refund = useMutation((id: string, body: string) => api<{ providerReference: string }>(`/admin/payments/${id}/refund`, { method: "POST", body: { body, refund: how } }));
  const [how, setHow] = useState(newRefundHow);
  const [looking, setLooking] = useState<Refund | null>(null);
  const { isSuperAdmin } = useAccess();

  const cols: Column<Payment>[] = [
    { key: "ref", header: "Provider reference", render: (p) => <span className="font-mono text-xs">{p.providerReference}</span> },
    {
      key: "order",
      header: "For",
      render: (p) =>
        p.orderId ? <Link href={`/orders/${p.orderId}`} className="font-semibold text-plum-700 hover:underline">{p.orderReference}</Link>
        : p.cashGiftReference ? <Link href="/cash-gifts" className="font-semibold text-plum-700 hover:underline">{p.cashGiftReference}</Link>
        : p.plan ? `${p.plan} plan` : "—",
    },
    { key: "kind", header: "Type", render: (p) => `${p.kind} · ${p.method}` },
    { key: "amount", header: "Amount", align: "right", render: (p) => <span className={p.kind === "Refund" ? "text-danger-700" : ""}>{p.kind === "Refund" ? "−" : ""}{fmt(p.amount)}</span> },
    { key: "status", header: "Status", render: (p) => (<div><StatusBadge status={p.status} />{" "}{p.refunded ? <Badge tone="neutral">Refunded</Badge> : p.extra && <Badge tone="danger">Needs refunding</Badge>}{p.refund && !p.refund.closedAt && <Badge tone="warning">To close</Badge>}{p.failureReason && <p className="mt-0.5 text-[11px] text-danger-700">{p.failureReason}</p>}</div>) },
    { key: "provider", header: "Provider", hideOnMobile: true, render: (p) => <span className="text-xs">{p.provider}</span> },
    { key: "at", header: "When", render: (p) => <span className="text-xs">{dateTime(p.at)}</span> },
    { key: "act", header: <span className="sr-only">Actions</span>, render: (p) => (p.canRefund ? <Button size="sm" variant={p.extra ? "primary" : "ghost"} icon={RotateCcw} onClick={() => { refund.setError(null); setHow(newRefundHow); setRefunding(p); }}>Refund</Button> : p.refund ? <Button size="sm" variant={isSuperAdmin && !p.refund.closedAt ? "primary" : "ghost"} onClick={() => setLooking(p.refund)}>{isSuperAdmin && !p.refund.closedAt ? "Check and close" : "Details"}</Button> : null) },
  ];

  return (
    <>
      <PageHeader title="Payments & Transactions" description="Charges and refunds as reported by the payment provider." />
      {!!data?.summary.counts.extra && kind !== "extra" && (
        <Notice className="mb-6" tone="warning" title={`${n(data.summary.counts.extra)} ${data.summary.counts.extra === 1 ? "payment needs" : "payments need"} refunding`}>
          Someone paid twice, or paid after their order closed. <button type="button" className="font-semibold underline" onClick={() => { setStatus(""); setSearch(""); setKind("extra"); }}>Show them</button>
        </Notice>
      )}
      {!!data?.summary.counts.toClose && kind !== "to-close" && (
        <Notice className="mb-6" tone="plum" title={`${n(data.summary.counts.toClose)} ${data.summary.counts.toClose === 1 ? "refund is" : "refunds are"} waiting to be closed`}>
          A super admin checks that the money reached the person who paid, then closes it. <button type="button" className="font-semibold underline" onClick={() => { setStatus(""); setSearch(""); setKind("to-close"); }}>Show them</button>
        </Notice>
      )}
      {data && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard tint="plum" label="Charge attempts" value={n(data.summary.counts.charges)} />
          <KpiCard tint="sage" label="Successful" value={n(data.summary.counts.succeeded)} hint={data.summary.counts.charges < 10000 ? pct((data.summary.counts.succeeded / Math.max(1, data.summary.counts.charges)) * 100) + " success rate" : undefined} />
          <KpiCard tint="rose" label="Failed" value={n(data.summary.counts.failed)} hint={`${n(data.summary.counts.pending)} pending`} />
          <KpiCard tint="gold" label="Refunded" value={fmt(data.summary.refundedAmount)} />
        </div>
      )}
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
          <SearchInput value={search} onChange={setSearch} label="Search payments" placeholder="Provider or order reference" className="min-w-[200px] flex-1" />
          <label htmlFor="kind" className="sr-only">Type</label>
          <Select id="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="w-44">
            <option value="">All types</option>
            <option value="Charge">Charges</option>
            <option value="Refund">Refunds</option>
            <option value="extra">Needs refunding</option>
            <option value="to-close">Refunds to close</option>
          </Select>
          <label htmlFor="st" className="sr-only">Status</label>
          <Select id="st" value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
            <option value="">All statuses</option>
            {["Succeeded", "Failed", "Pending", "Refunded"].map((s) => (<option key={s}>{s}</option>))}
          </Select>
        </div>
        {loading && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && (
          <>
            <DataTable caption="Payments" columns={cols} rows={data.page.items} rowKey={(p) => p.id} empty={<EmptyState icon={CreditCard} title="No transactions match" />} />
            <PagedFooter data={data.page} onPage={setPage} />
          </>
        )}
      </Card>
      <ConfirmDialog panel
        open={!!refunding}
        onClose={() => setRefunding(null)}
        title={refunding ? `Refund ${fmt(refunding.amount)}` : ""}
        description={
          refunding?.plan
            ? `Refunds the whole ${refunding.plan} payment and takes back the time it bought. If it replaced another plan early, they go back to that one. Plans are only refunded when someone paid twice or by mistake; otherwise they run to their end date.`
            : "This payment didn't pay for anything, so all of it goes back. The order or cash gift isn't affected."
        }
        reasonLabel="Reason (recorded in audit log)"
        confirmLabel={how.byHand ? "Mark as refunded" : "Send refund"}
        pending={refund.pending}
        error={refund.error?.message}
        onConfirm={async (reason) => {
          if (refunding && (await refund.run(refunding.id, reason)) !== undefined) {
            toast({ tone: "success", title: how.byHand ? "Marked as refunded" : "Refund sent", body: "Super admins have been asked to check it and close it." });
            setRefunding(null);
            reload();
          }
        }}
      >
        {refunding && <RefundSteps key={refunding.id} target={{ paymentId: refunding.id }} value={how} onChange={setHow} />}
      </ConfirmDialog>
      <RefundRecordDialog refund={looking} onClose={() => setLooking(null)} onClosed={reload} />
    </>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <PaymentsInner />
    </Suspense>
  );
}
