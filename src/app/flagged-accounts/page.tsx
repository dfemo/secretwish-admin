"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Ban, CheckCircle2, Fingerprint, Landmark, ShieldCheck, UserSearch } from "lucide-react";
import { api, useMutation, usePagedApi } from "@/shared/lib/api";
import { useSession } from "@/shared/lib/session";
import { date, dateTime } from "@/shared/lib/format";
import { useAccess } from "@/lib/access";
import { Avatar, Badge, Button, Card, cx, EmptyState, ErrorState, Field, Notice, PageHeader, SearchInput, Spinner, Tabs, Textarea } from "@/shared/ui/primitives";
import { Modal, useToast } from "@/shared/ui/overlay";
import { PagedFooter } from "@/shared/ui/data";

type Person = {
  id: string; name: string; email: string | null; city: string; memberSince: string; bankName: string; accountName: string; last4: string;
  blacklisted: boolean; isStaff: boolean; waitingUsd: number; sentUsd: number;
};
type Flag = {
  id: string; reason: "SameNumber" | "SameName"; status: "Open" | "Cleared" | "Blacklisted"; createdAt: string; reviewedAt: string | null; reviewedBy: string | null;
  note: string | null; masked: boolean; people: [Person, Person];
};

export default function FlaggedAccountsPage() {
  return <Suspense fallback={<Spinner />}><FlaggedAccounts /></Suspense>;
}

/** Recipients whose bank details match someone else's. Staff check each pair, then blacklist either or both, or say nothing is wrong. */
function FlaggedAccounts() {
  const customer = useSearchParams().get("customer");
  const { can } = useAccess();
  const [state, setState] = useState<"open" | "closed">("open");
  const { data: paged, items, error, loading, reload, setPage, search, setSearch } = usePagedApi<Flag>("/admin/flagged-accounts", { state, customer }, 10);
  const [reviewing, setReviewing] = useState<Flag | null>(null);

  return (
    <>
      <PageHeader
        title="Flagged accounts"
        description="Recipients who share a bank account number, or have the same account name with different numbers. Their details were saved as usual and they haven't been told."
      />
      <Notice className="mb-4" title="A match is a reason to check, not proof">
        Family members can share an account, and different people can have the same name. Compare the two people before you blacklist anyone.
      </Notice>
      {customer && (
        <p className="mb-4 text-sm text-ink-500">
          Showing one customer&apos;s matches. <Link href="/flagged-accounts" className="font-semibold text-plum-700 hover:underline">Show everyone&apos;s</Link>
        </p>
      )}
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
          <Tabs value={state} onChange={setState} tabs={[{ value: "open", label: "To check" }, { value: "closed", label: "Checked" }]} />
          <SearchInput value={search} onChange={setSearch} label="Search flagged accounts" placeholder="Name or last 4 digits" className="min-w-[200px] flex-1" />
        </div>
        {loading && !items && <Spinner />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {items?.length === 0 && (
          <EmptyState icon={ShieldCheck} title={search ? "No matches" : state === "open" ? "Nothing to check" : "Nothing checked yet"}
            description={!search && state === "open" ? "Recipients whose bank details match will show here." : undefined} />
        )}
        {items && items.length > 0 && (
          <ul className="divide-y divide-ink-100">
            {items.map((f) => (
              <li key={f.id} className="p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {f.reason === "SameNumber"
                      ? <Badge tone="danger" icon={Landmark}>Same account number</Badge>
                      : <Badge tone="warning" icon={Fingerprint}>Same name, different numbers</Badge>}
                    <span className="text-xs text-ink-500">Flagged {dateTime(f.createdAt)}</span>
                  </div>
                  {f.status === "Open"
                    ? can("customers.manage") && <Button size="sm" icon={UserSearch} onClick={() => setReviewing(f)}>Review</Button>
                    : <Badge tone={f.status === "Cleared" ? "success" : "danger"} icon={f.status === "Cleared" ? CheckCircle2 : Ban}>{f.status === "Cleared" ? "No action needed" : "Blacklisted"}</Badge>}
                </div>
                <div className="grid gap-3 md:grid-cols-2">{f.people.map((p) => <PersonCard key={p.id} person={p} />)}</div>
                {f.reviewedAt && <p className="mt-3 text-sm break-words text-ink-700">{f.reviewedBy}, {dateTime(f.reviewedAt)}: {f.note}</p>}
              </li>
            ))}
          </ul>
        )}
        <PagedFooter data={paged} onPage={setPage} />
      </Card>
      <Modal open={!!reviewing} onClose={() => setReviewing(null)} title="Review this match" description="Choose who to blacklist, or no one if nothing is wrong.">
        {reviewing && <Review key={reviewing.id} flag={reviewing} onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); reload(); }} />}
      </Modal>
    </>
  );
}

function PersonCard({ person: p }: { person: Person }) {
  const { fmt } = useSession();
  return (
    <div className="min-w-0 rounded-2xl border border-ink-100 p-4">
      <div className="flex items-start gap-3">
        <Avatar name={p.name} size={36} />
        <div className="min-w-0">
          <Link href={`/customers/${p.id}`} className="font-semibold text-plum-800 hover:underline">{p.name}</Link>{" "}
          {p.blacklisted && <Badge tone="danger" icon={Ban}>Blacklisted</Badge>}
          <p className="text-xs break-words text-ink-500">{[p.email, p.city].filter(Boolean).join(" · ")}</p>
          <p className="text-xs text-ink-500">Member since {date(p.memberSince)}</p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <Item label="Bank account" value={`${p.bankName} ••••${p.last4}`} />
        <Item label="Account name" value={p.accountName} />
        <Item label="Cash waiting to be sent" value={fmt(p.waitingUsd)} />
        <Item label="Cash already sent" value={fmt(p.sentUsd)} />
      </dl>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="font-medium break-words text-ink-900">{value}</dd>
    </div>
  );
}

function Review({ flag: f, onClose, onDone }: { flag: Flag; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const review = useMutation(() => api(`/admin/flagged-accounts/${f.id}/review`, { method: "POST", body: { note, blacklist: chosen } }));
  const names = f.people.filter((p) => chosen.includes(p.id)).map((p) => p.name).join(" and ");
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      if ((await review.run()) === undefined) return;
      toast({ tone: "success", title: chosen.length ? `${names} blacklisted` : "Marked as no action needed" });
      onDone();
    }}>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">Blacklist</legend>
        {f.people.map((p) => {
          const off = p.blacklisted || p.isStaff;
          return (
            <label key={p.id} className={cx("flex items-start gap-3 rounded-xl border p-3 text-sm", chosen.includes(p.id) ? "border-danger-500 bg-danger-50" : "border-ink-100", off ? "opacity-60" : "cursor-pointer")}>
              <input type="checkbox" className="mt-0.5 size-4 accent-plum-700" disabled={off} checked={chosen.includes(p.id)}
                onChange={(e) => setChosen(e.target.checked ? [...chosen, p.id] : chosen.filter((x) => x !== p.id))} />
              <span className="min-w-0">
                <b className="block">{p.name}</b>
                <span className="block break-words text-ink-500">{p.bankName} ••••{p.last4} · {p.accountName}</span>
                {off && <span className="block text-xs text-ink-700">{p.blacklisted ? "Already blacklisted" : "On the team: remove them from it first"}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>
      {chosen.length > 0 && (
        <Notice tone="danger" icon={Ban}>
          They won&apos;t be able to send or receive gifts or create wishlists, and cash waiting for them won&apos;t be sent. You can refund the sender from Cash Gifts. They&apos;re told their account is paused.
        </Notice>
      )}
      <Field label={chosen.length ? "Why are you blacklisting them?" : "Why is no action needed?"} required hint="Kept in the audit log.">
        {(id, d) => <Textarea id={id} aria-describedby={d} rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {review.error && <Notice tone="danger">{review.error.message}</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant={chosen.length ? "danger" : "primary"} disabled={note.trim().length < 3} loading={review.pending}>
          {chosen.length ? `Blacklist ${chosen.length === 2 ? "both" : "1 person"}` : "No action needed"}
        </Button>
      </div>
    </form>
  );
}
