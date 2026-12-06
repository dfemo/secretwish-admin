"use client";

import { useState } from "react";
import { CheckCircle2, Mail, XCircle } from "lucide-react";
import { api, useApi, useMutation } from "@/shared/lib/api";
import { Button, cx, ErrorState, Notice, Spinner, Tabs } from "@/shared/ui/primitives";
import { Modal } from "@/shared/ui/overlay";

type Party = "Sender" | "Recipient" | "Vendor";
type Copy = { party: Party; name: string; email: string | null; subject: string; html: string };
type Preview = { reference: string; number: string; blocked: string | null; copies: Copy[] };
type Result = { party: Party; name: string; email: string | null; sent: boolean; outbox: boolean; error: string | null };
type Sent = { reference: string; number: string; results: Result[] };

const partyLabel: Record<Party, string> = { Sender: "Sender", Recipient: "Recipient", Vendor: "Store" };
const partyNote: Record<Party, string> = {
  Sender: "What they paid, with any discount and refund.",
  Recipient: "No secret sender's name, and no prices the sender chose to hide.",
  Vendor: "Their earnings after VeilWish's commission. Never shows the sender.",
};

/**
 * Previews and emails the VeilWish invoice for a paid order or cash gift. `path` is the API path of the gift, e.g.
 * `/admin/orders/{id}` or `/admin/cash-gifts/{id}`; the dialog uses `{path}/invoice`. Each person gets their own copy.
 */
export function InvoiceDialog({ open, onClose, path, onSent }: { open: boolean; onClose: () => void; path: string; onSent?: (r: Sent) => void }) {
  return (
    <Modal open={open} onClose={onClose} size="2xl" title="Send invoice" description="Each person gets their own copy with the VeilWish logo. Preview each one before sending.">
      {open && <Body path={path} onClose={onClose} onSent={onSent} />}
    </Modal>
  );
}

function Body({ path, onClose, onSent }: { path: string; onClose: () => void; onSent?: (r: Sent) => void }) {
  const { data, error, loading, reload } = useApi<Preview>(`${path}/invoice`);
  const [chosen, setChosen] = useState<Set<Party> | null>(null);
  const [tab, setTab] = useState<Party | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const send = useMutation((to: Party[]) => api<Sent>(`${path}/invoice`, { method: "POST", body: { to: to.map((p) => p.toLowerCase()) } }));

  if (loading && !data) return <Spinner />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;

  const reachable = data.copies.filter((c) => c.email);
  const picked = chosen ?? new Set(reachable.map((c) => c.party));
  const current = data.copies.find((c) => c.party === (tab ?? data.copies[0]?.party));
  const toggle = (p: Party) => {
    const next = new Set(picked);
    if (next.has(p)) next.delete(p);
    else next.add(p);
    setChosen(next);
  };

  if (sent)
    return (
      <div className="space-y-4">
        <p className="text-sm text-ink-700">Invoice <span className="font-semibold">{sent.number}</span>:</p>
        <ul className="space-y-2">
          {sent.results.map((r) => (
            <li key={r.party} className="flex items-start gap-3 rounded-xl border border-ink-200 px-3 py-2.5">
              {r.sent ? <CheckCircle2 className="mt-0.5 size-4 text-success-700" aria-hidden /> : <XCircle className="mt-0.5 size-4 text-danger-700" aria-hidden />}
              <span className="text-sm">
                <span className="font-semibold">{partyLabel[r.party]}</span> · {r.name}
                <span className="block text-xs text-ink-500">
                  {r.sent ? (r.outbox ? "Email isn't set up, so it was kept in the dev outbox instead." : `Emailed to ${r.email}`) : r.error}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      {data.blocked && <Notice tone="warning">{data.blocked}</Notice>}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink-900">Send {data.number} to</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {data.copies.map((c) => (
            <label key={c.party} className={cx("flex items-start gap-3 rounded-xl border px-3 py-2.5", c.email ? "cursor-pointer" : "opacity-60", picked.has(c.party) ? "border-plum-600 bg-plum-50" : "border-ink-200")}>
              <input type="checkbox" className="mt-1 accent-plum-700" disabled={!c.email} checked={picked.has(c.party)} onChange={() => toggle(c.party)} />
              <span className="min-w-0 text-sm">
                <span className="block font-semibold">{partyLabel[c.party]}</span>
                <span className="block truncate text-xs text-ink-700">{c.name || "—"}</span>
                <span className="block truncate text-xs text-ink-500">{c.email ?? "No email address on file"}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <Tabs tabs={data.copies.map((c) => ({ value: c.party, label: `${partyLabel[c.party]}'s copy` }))} value={current?.party ?? "Sender"} onChange={setTab} />
        {current && (
          <>
            <p className="mt-2 text-xs text-ink-500">{partyNote[current.party]} Subject: “{current.subject}”</p>
            {/* No scripts or same-origin access for the email preview. */}
            <iframe title={`${partyLabel[current.party]}'s invoice`} sandbox="" srcDoc={current.html} className="mt-2 h-[28rem] w-full rounded-xl border border-ink-200 bg-white" />
          </>
        )}
      </div>
      {send.error && <Notice tone="danger">{send.error.message}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button
          icon={Mail}
          disabled={!!data.blocked || picked.size === 0}
          loading={send.pending}
          onClick={async () => {
            const r = await send.run([...picked]);
            if (r) {
              setSent(r);
              onSent?.(r);
            }
          }}
        >
          {picked.size === 0 ? "Choose who gets it" : `Email ${picked.size === 1 ? "1 copy" : `${picked.size} copies`}`}
        </Button>
      </div>
    </div>
  );
}
