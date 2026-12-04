"use client";

import { useId } from "react";
import { BRAND } from "@/lib/brand";
import { useSession } from "../lib/session";
import { cx } from "./primitives";

export type GiftTotal = { amountUsd: number; gifts: number };

/** Fine lines falling across the card like the folds of a veil. */
const folds = Array.from({ length: 22 }, (_, i) => `M${150 + i * 13} -10C${120 + i * 15} ${70 + i * 2} ${270 + i * 5} ${110 + i * 3} ${196 + i * 13} 262`).join("");

/**
 * Shows how much someone has gifted or received, drawn like a bank card. It's decoration, not a payment card: there's no card number and
 * nothing can be spent with it.
 */
export function TotalCard({ label, total, countLabel, name, note, className }: { label: string; total: GiftTotal; countLabel: string; name: string; note: string; className?: string }) {
  const { fmt } = useSession();
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // Gifts but no amount means every price is hidden from them; "0" would look like they'd received nothing.
  const amount = total.gifts > 0 && total.amountUsd === 0 ? "Priceless" : fmt(total.amountUsd);
  return (
    <figure className={cx("w-full max-w-[380px]", className)}>
      <div className="@container relative aspect-[1.586] overflow-hidden rounded-[18px] bg-[linear-gradient(125deg,var(--color-plum-950),var(--color-plum-800)_58%,var(--color-plum-700))] text-ivory-50 shadow-[0_18px_36px_-14px_rgb(43_23_54/0.5)] ring-1 ring-gold-300/30 ring-inset">
        <svg viewBox="0 0 400 252" preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 size-full [mask-image:linear-gradient(to_bottom,#000_45%,transparent_82%)]" aria-hidden>
          <defs>
            <linearGradient id={`${id}veil`} gradientUnits="userSpaceOnUse" x1="130" y1="0" x2="400" y2="60">
              <stop offset="0" stopColor="var(--color-gold-300)" stopOpacity="0" />
              <stop offset="1" stopColor="var(--color-gold-300)" stopOpacity=".5" />
            </linearGradient>
          </defs>
          <path d={folds} fill="none" stroke={`url(#${id}veil)`} strokeWidth=".7" />
        </svg>
        <div className="relative flex h-full flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-semibold">{BRAND}</span>
            <svg viewBox="0 0 30 22" className="h-[22px] w-[30px]" aria-hidden>
              <rect width="30" height="22" rx="4.5" fill="var(--color-gold-300)" />
              <path d="M0 7.5H10M0 14.5H10M20 7.5H30M20 14.5H30M10 0V22M20 0V22" stroke="var(--color-gold-600)" strokeWidth=".8" fill="none" />
            </svg>
          </div>
          <div>
            <p className="text-xs text-plum-200">{label}</p>
            {/* Long amounts shrink to stay inside the card. */}
            <p className="mt-0.5 font-display leading-tight font-semibold whitespace-nowrap tabular" style={{ fontSize: `min(1.625rem, ${130 / amount.length}cqw)` }}>{amount}</p>
          </div>
          <div className="flex items-end justify-between gap-4 text-xs">
            <span className="min-w-0 truncate font-medium">{name}</span>
            <span className="shrink-0 text-plum-200">{countLabel} <span className="font-semibold text-gold-300 tabular">{total.gifts.toLocaleString()}</span></span>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 px-1 text-xs leading-relaxed text-ink-500">{note}</figcaption>
    </figure>
  );
}
