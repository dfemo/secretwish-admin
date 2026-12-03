"use client";

import { useState } from "react";
import { ExternalLink, FileText, Send } from "lucide-react";
import { api, useApi, useMutation, usePagedApi } from "@/shared/lib/api";
import { date, dateTime } from "@/shared/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Notice, PageHeader, PageSkeleton, SearchInput, Spinner, Tabs, Textarea } from "@/shared/ui/primitives";
import { Modal, useToast } from "@/shared/ui/overlay";
import { PagedFooter } from "@/shared/ui/data";
import { LegalText, legalHref, type LegalBlock, type LegalSlug } from "@/shared/ui/legal";
import { useAccess } from "@/lib/access";

type Doc = {
  slug: LegalSlug; title: string; forStores: boolean; accepted: number;
  draft: { body: string; blocks: LegalBlock[]; updatedAt: string; updatedBy: string } | null;
  published: { version: number; body: string; askAgain: boolean; publishedAt: string; publishedBy: string | null }[];
};
type Data = { documents: Doc[]; canEdit: boolean };
type Acceptance = { id: string; title: string; version: number; at: string; store: string | null; name: string; email: string | null };

/**
 * The terms, refund policy, privacy policy and vendor agreement. Staff paste in the reviewed text, check how it looks and publish it;
 * people are then asked to accept it. Below, who has accepted what.
 */
export default function LegalDocumentsPage() {
  const { data, error, loading, reload } = useApi<Data>("/admin/legal");
  const { can } = useAccess();
  const [slug, setSlug] = useState<LegalSlug>("terms");
  if (loading && !data) return <PageSkeleton />;
  if (!data) return <ErrorState error={error} onRetry={reload} />;
  const doc = data.documents.find((d) => d.slug === slug)!;
  return (
    <>
      <PageHeader title="Legal documents" description="What people accept when they join, and what stores accept when they apply. Nobody is asked for anything until a document is published." />
      <Card>
        <div className="border-b border-ink-100 p-4">
          <Tabs value={slug} onChange={setSlug} tabs={data.documents.map((d) => ({ value: d.slug, label: d.title }))} />
        </div>
        <Editor key={`${doc.slug}-${doc.draft?.updatedAt ?? ""}-${doc.published.length}`} doc={doc} canEdit={data.canEdit} onSaved={reload} />
      </Card>
      {can("customers.view") && <Acceptances />}
    </>
  );
}

function Editor({ doc, canEdit, onSaved }: { doc: Doc; canEdit: boolean; onSaved: () => void }) {
  const toast = useToast();
  const now = doc.published[0];
  const saved = doc.draft?.body ?? "";
  const [body, setBody] = useState(doc.draft?.body ?? now?.body ?? "");
  const [publishing, setPublishing] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [askAgain, setAskAgain] = useState(true);
  const save = useMutation((text: string) => api<Data>(`/admin/legal/${doc.slug}/draft`, { method: "PUT", body: { body: text } }));
  const publish = useMutation(() => api<Data>(`/admin/legal/${doc.slug}/publish`, { method: "POST", body: { reviewed, askAgain, updatedAt: doc.draft?.updatedAt } }));
  const changed = body.trim() !== (doc.draft?.body ?? now?.body ?? "").trim();
  const who = doc.forStores ? "stores" : "people";

  return (
    <div className="space-y-5 p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {now ? (
          <>
            <Badge tone="success">Version {now.version} in use</Badge>
            <span className="text-ink-500">Published {date(now.publishedAt)}{now.publishedBy ? ` by ${now.publishedBy}` : ""} · accepted by {doc.accepted.toLocaleString()} {doc.accepted === 1 ? (doc.forStores ? "store" : "person") : who}</span>
            <a href={legalHref(doc.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-plum-700 hover:underline">Read it <ExternalLink className="size-3.5" aria-hidden /></a>
          </>
        ) : (
          <Badge tone="warning">Not published</Badge>
        )}
        {doc.draft && <Badge tone="plum">Draft saved {dateTime(doc.draft.updatedAt)} by {doc.draft.updatedBy}</Badge>}
      </div>

      <fieldset disabled={!canEdit}>
        <Field label={doc.draft || !now ? "Draft" : "Text in use (change it to start a new draft)"} hint="Paste the reviewed text. Start a line with “# ” for a heading or “- ” for a bullet, and leave a blank line between paragraphs.">
          {(id, d) => <Textarea id={id} aria-describedby={d} rows={18} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono text-[13px]" />}
        </Field>
      </fieldset>
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={save.pending} disabled={!changed || !body.trim()} onClick={async () => { if (await save.run(body)) { toast({ tone: "success", title: "Draft saved" }); onSaved(); } }}>Save draft</Button>
          <Button icon={Send} disabled={!doc.draft || changed} onClick={() => { setReviewed(false); setAskAgain(true); publish.setError(null); setPublishing(true); }}>Check and publish</Button>
          {doc.draft && <Button variant="ghost" disabled={save.pending} onClick={async () => { if (await save.run("")) { toast({ tone: "success", title: "Draft deleted" }); onSaved(); } }}>Delete draft</Button>}
        </div>
      )}
      {canEdit && changed && saved !== "" && <p className="text-xs text-ink-500">Save your changes before publishing.</p>}

      {doc.published.length > 1 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-plum-700">Earlier versions ({doc.published.length - 1})</summary>
          <ul className="mt-3 space-y-2">
            {doc.published.slice(1).map((v) => (
              <li key={v.version} className="rounded-xl border border-ink-200">
                <details>
                  <summary className="cursor-pointer px-4 py-3 text-sm">Version {v.version} · {date(v.publishedAt)}{v.publishedBy ? ` · ${v.publishedBy}` : ""}</summary>
                  <pre className="max-h-80 overflow-auto border-t border-ink-100 p-4 font-sans text-[13px] whitespace-pre-wrap">{v.body}</pre>
                </details>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Modal open={publishing} onClose={() => setPublishing(false)} size="lg" title={`Publish the ${doc.title.toLowerCase()}`} description={`This is how ${who} will see it.`}>
        {doc.draft && (
          <div className="space-y-4">
            <div className="max-h-[45vh] overflow-y-auto rounded-2xl border border-ink-200 p-5"><LegalText blocks={doc.draft.blocks} /></div>
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-plum-700" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /><span>A professional has reviewed this text.</span></label>
            {now && (
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-plum-700" checked={askAgain} onChange={(e) => setAskAgain(e.target.checked)} /><span>Ask everyone who accepted an earlier version to accept this one. Leave it off only for small corrections.</span></label>
            )}
            <Notice tone="warning">
              It goes live straight away and can&apos;t be edited, only replaced by a new version. {!now || askAgain ? `${doc.forStores ? "Stores are" : "Everyone is"} asked to accept it the next time they sign in. Anyone signed in now carries on until their sign-in ends, after 2 days at most.` : "Nobody is asked to accept it again."}
            </Notice>
            {publish.error && <Notice tone="danger">{publish.error.message}</Notice>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPublishing(false)}>Cancel</Button>
              <Button loading={publish.pending} disabled={!reviewed} onClick={async () => { if (await publish.run()) { setPublishing(false); toast({ tone: "success", title: `${doc.title} published` }); onSaved(); } }}>Publish version {(now?.version ?? 0) + 1}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Acceptances() {
  const { data: paged, items, error, loading, reload, setPage, search, setSearch } = usePagedApi<Acceptance>("/admin/legal/acceptances", {}, 20);
  return (
    <Card className="mt-6">
      <CardHeader title="Who has accepted" description="Every acceptance, newest first." />
      <div className="border-b border-ink-100 p-4"><SearchInput value={search} onChange={setSearch} label="Search acceptances" placeholder="Name, email or store" className="sm:w-80" /></div>
      {loading && !items && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {items?.length === 0 && <EmptyState icon={FileText} title={search ? "Nobody matches" : "Nobody has accepted anything yet"} />}
      <ul className="divide-y divide-ink-100">
        {items?.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-semibold">{a.name}{a.store && <span className="font-normal text-ink-500"> for {a.store}</span>}</p>
              <p className="text-xs break-all text-ink-500">{a.email}</p>
            </div>
            <p className="text-ink-700">{a.title}, version {a.version} <span className="text-xs text-ink-500">· {dateTime(a.at)}</span></p>
          </li>
        ))}
      </ul>
      <PagedFooter data={paged} onPage={setPage} />
    </Card>
  );
}
