"use client";

import { Fragment, type ReactNode } from "react";
import { API_URL, useApi } from "../lib/api";
import { cx } from "./primitives";

export type LegalSlug = "terms" | "refunds" | "privacy" | "vendor-agreement";
/** A published document (api/legal). */
export type LegalDoc = { slug: LegalSlug; title: string; version: number; publishedAt: string };
export type LegalBlock = { type: "heading" | "paragraph" | "list"; text: string | null; items: string[] | null };

/** Where a document can be read. It's on the sign-in server, so the link works whatever the website's address is. */
export const legalHref = (slug: LegalSlug) => `${process.env.NEXT_PUBLIC_AUTH_URL ?? API_URL}/account/legal/${slug}`;

/** The documents published so far; none until staff publish the first one. */
export function useLegalDocs() {
  return useApi<LegalDoc[]>("/legal").data ?? [];
}

export function LegalLink({ slug, children, className }: { slug: LegalSlug; children: ReactNode; className?: string }) {
  return <a href={legalHref(slug)} target="_blank" rel="noopener noreferrer" className={cx("font-semibold underline-offset-2 hover:underline", className)}>{children}</a>;
}

/** Links to the published documents, for the foot of an app. Shows nothing until one is published. */
export function LegalLinks({ store, className }: { store?: boolean; className?: string }) {
  const docs = useLegalDocs().filter((d) => store || d.slug !== "vendor-agreement");
  if (docs.length === 0) return null;
  return (
    <nav aria-label="Legal" className={cx("flex flex-wrap justify-center gap-x-5 gap-y-1 px-4 py-5 text-xs text-ink-500", className)}>
      {docs.map((d) => <LegalLink key={d.slug} slug={d.slug} className="font-medium">{d.title}</LegalLink>)}
    </nav>
  );
}

/** "By paying, you accept the terms of use and refund policy", naming only what's published. */
export function PayingAccepts({ className }: { className?: string }) {
  const docs = useLegalDocs().filter((d) => d.slug === "terms" || d.slug === "refunds");
  if (docs.length === 0) return null;
  return (
    <p className={cx("text-xs text-ink-500", className)}>
      By paying, you accept the{" "}
      {docs.map((d, i) => <Fragment key={d.slug}>{i > 0 && " and "}<LegalLink slug={d.slug} className="text-plum-700">{d.title.toLowerCase()}</LegalLink></Fragment>)}.
    </p>
  );
}

/** The text of a document. */
export function LegalText({ blocks }: { blocks: LegalBlock[] }) {
  return (
    <div className="space-y-3 text-[15px] leading-relaxed break-words text-ink-700">
      {blocks.map((b, i) =>
        b.type === "heading" ? <h2 key={i} className="pt-4 text-lg font-bold text-ink-900">{b.text}</h2>
        : b.items ? <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
        : <p key={i} className="whitespace-pre-line">{b.text}</p>,
      )}
    </div>
  );
}
