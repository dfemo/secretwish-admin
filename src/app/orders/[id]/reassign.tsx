"use client";

import { useEffect, useState } from "react";
import { api, useApi, useMutation } from "@/shared/lib/api";
import { Button, cx, EmptyState, ErrorState, Field, Notice, SearchInput, Spinner, Textarea } from "@/shared/ui/primitives";
import { Modal } from "@/shared/ui/overlay";

type StoreOption = { id: string; name: string; city: string; primaryCategory: string; acceptanceRate: number; onTimeRate: number };

/** Gives an order to another store, at the same price, when its store declined it or hasn't answered. `pays` is what the new store earns. */
export function ReassignDialog({ open, onClose, orderId, pays, onDone }: { open: boolean; onClose: () => void; orderId: string; pays: string; onDone: (order: unknown) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Give to another store" description="Agree it with the store first. They get the same item, details and delivery date, and are asked to accept it.">
      {open && <Form orderId={orderId} pays={pays} onDone={onDone} onClose={onClose} />}
    </Modal>
  );
}

function Form({ orderId, pays, onDone, onClose }: { orderId: string; pays: string; onDone: (order: unknown) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const { data, error, loading, reload } = useApi<StoreOption[]>(`/admin/orders/${orderId}/stores?search=${encodeURIComponent(q)}`);
  const [store, setStore] = useState<StoreOption | null>(null);
  const [reason, setReason] = useState("");
  const give = useMutation(() => api(`/admin/orders/${orderId}/reassign`, { method: "POST", body: { vendorId: store!.id, reason } }));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <div className="space-y-4">
      <SearchInput value={search} onChange={setSearch} label="Search stores" placeholder="Store name or city" />
      {loading && !data && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.length === 0 && <EmptyState title="No stores match" description="Only approved stores with an account can be asked, and never the recipient's or sender's own store." />}
      {!!data?.length && (
        <ul role="radiogroup" aria-label="Store" className="max-h-64 space-y-2 overflow-y-auto p-0.5">
          {data.map((s) => (
            <li key={s.id}>
              <label className={cx("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5", store?.id === s.id ? "border-plum-600 bg-plum-50" : "border-ink-200 hover:bg-ink-50")}>
                <input type="radio" name="store" checked={store?.id === s.id} onChange={() => setStore(s)} className="accent-plum-700" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{s.name}</span>
                  <span className="block text-xs text-ink-500">{[s.city, s.primaryCategory].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="text-right text-xs text-ink-500">{pct(s.acceptanceRate)} accepted<br />{pct(s.onTimeRate)} on time</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <Field label="Why, and what you agreed (recorded in audit log)" required>
        {(id) => <Textarea id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Their phone was off all day. Spoke to the new store, who can deliver on the same date." />}
      </Field>
      <Notice>The sender pays nothing more, and the new store earns {pays}. The sender is told which store is making it.</Notice>
      {give.error && <Notice tone="danger">{give.error.message}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!store || reason.trim().length < 3} loading={give.pending} onClick={async () => { const r = await give.run(); if (r) onDone(r); }}>
          {store ? `Give to ${store.name}` : "Choose a store"}
        </Button>
      </div>
    </div>
  );
}
