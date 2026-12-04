"use client";

import { useId } from "react";
import { BRAND } from "@/lib/brand";
import { useSession } from "../lib/session";
import { cx } from "./primitives";

export type GiftTotal = { amountUsd: number; gifts: number };

const css = `
  @keyframes total-card-float { 50% { transform: translateY(-5px); } }
  @keyframes total-card-beam { 50% { opacity: .55; } }
  @media (prefers-reduced-motion: no-preference) {
    .total-card-float { animation: total-card-float 6s ease-in-out infinite; }
    .total-card-beam { animation: total-card-beam 6s ease-in-out infinite; }
  }
`;

const short = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/**
 * A glowing card floating over a phone, showing how much someone has gifted or received. It's decoration, not a payment card: there's no
 * card number and nothing can be spent with it.
 */
export function TotalCard({ label, total, countLabel, name, note, className }: { label: string; total: GiftTotal; countLabel: string; name: string; note: string; className?: string }) {
  const { fmt } = useSession();
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const url = (n: string) => `url(#${id}${n})`;
  // Gifts but no amount means every price is hidden from them; "0" would look like they'd received nothing.
  const amount = total.gifts > 0 && total.amountUsd === 0 ? "Priceless" : fmt(total.amountUsd);
  // Long amounts shrink to stay inside the card.
  const size = Math.min(44, 560 / amount.length);
  return (
    <figure className={cx("overflow-hidden rounded-[28px] bg-[#050b1c] text-white", className)}>
      <svg viewBox="0 0 460 372" className="mx-auto block w-full max-w-[480px]" role="img" aria-label={`${label}: ${amount}. ${countLabel}: ${total.gifts}.`} fontFamily="var(--font-sans)">
        <style>{css}</style>
        <defs>
          <radialGradient id={`${id}bg`} cx="50%" cy="48%" r="60%">
            <stop offset="0" stopColor="#14378f" stopOpacity=".75" />
            <stop offset="1" stopColor="#050b1c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}face`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2450c8" />
            <stop offset=".5" stopColor="#142a7c" />
            <stop offset="1" stopColor="#1d45b4" />
          </linearGradient>
          <linearGradient id={`${id}beam`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4f8dff" stopOpacity=".1" />
            <stop offset="1" stopColor="#7db4ff" stopOpacity=".75" />
          </linearGradient>
          <linearGradient id={`${id}edge`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#6f86ad" />
            <stop offset=".5" stopColor="#24365f" />
            <stop offset="1" stopColor="#8aa3cf" />
          </linearGradient>
          <filter id={`${id}glow`} x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
          <filter id={`${id}soft`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" /></filter>
        </defs>
        <rect width="460" height="372" fill={url("bg")} />

        {/* The phone, lying flat, and the light coming out of it */}
        <path d="M74 326 Q80 321 92 320 L360 302 Q374 301 384 306 L424 325 Q434 331 422 335 L136 358 Q122 359 112 353 L76 335 Q69 331 74 326Z" fill={url("edge")} transform="translate(0 6)" />
        <path d="M74 326 Q80 321 92 320 L360 302 Q374 301 384 306 L424 325 Q434 331 422 335 L136 358 Q122 359 112 353 L76 335 Q69 331 74 326Z" fill="#081127" stroke="#7fa8f5" strokeWidth="1.2" />
        <g className="total-card-beam">
          <ellipse cx="246" cy="329" rx="78" ry="12" fill="#3f83ff" opacity=".75" filter={url("soft")} />
          <path d="M150 270 L342 270 L256 330 L236 330Z" fill={url("beam")} opacity=".5" filter={url("soft")} />
          <path d="M246 268V329" stroke="#cfe2ff" strokeWidth="1.5" opacity=".7" />
          <ellipse cx="246" cy="329" rx="16" ry="3" fill="#e6f0ff" filter={url("soft")} />
        </g>

        <g className="total-card-float">
          <rect x="30" y="24" width="400" height="246" rx="18" fill="none" stroke="#3b7bff" strokeWidth="9" filter={url("glow")} />
          <rect x="30" y="24" width="400" height="246" rx="18" fill={url("face")} fillOpacity=".9" stroke="#cfe2ff" strokeWidth="2" />
          <g fill="none" stroke="#b9d3ff" strokeWidth="1.6">
            <path d="M110 24V72L92 92H30" />
            <path d="M118 24V76L96 100H30" />
            <path d="M232 270V228L252 208H430" />
            <path d="M240 270V232L256 216H430" />
          </g>

          {/* Chip */}
          <rect x="47" y="40" width="44" height="36" rx="7" fill="#d5e5ff" />
          <path d="M47 52H62M47 64H62M76 52H91M76 64H91M62 40V76M76 40V76" stroke="#2a56c4" strokeWidth="1.8" fill="none" />

          <text x="412" y="64" textAnchor="end" fill="#fff" fontSize="20" fontWeight="600">{label}</text>

          {/* Contactless waves */}
          <g fill="none" stroke="#d5e5ff" strokeWidth="2.2" strokeLinecap="round">
            <path d="M52 139q4 6 0 12" />
            <path d="M58 135q7 10 0 20" />
            <path d="M64 131q10 14 0 28" />
          </g>
          <text x="248" y={145 + size * 0.35} textAnchor="middle" fill="#fff" fontSize={size} fontWeight="600" letterSpacing="1" style={{ fontVariantNumeric: "tabular-nums" }}>{amount}</text>
          <text x="412" y="193" textAnchor="end" fill="#c7dbff" fontSize="14">{countLabel} <tspan fill="#fff" fontSize="17" fontWeight="600">{total.gifts.toLocaleString()}</tspan></text>

          <text x="50" y="229" fill="#fff" fontSize="17" fontWeight="500">{short(name, 18)}</text>
          <g fill="#9cc2ff">
            {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${56 + i * 12} 241h6l-7 12h-6z`} />)}
          </g>
          <rect x="266" y="237" width="34" height="11" fill="#7fb0ff" />
          <rect x="384" y="237" width="34" height="11" fill="#7fb0ff" />
          <text x="342" y="248.5" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="600">{BRAND}</text>
        </g>
      </svg>
      <figcaption className="px-5 pb-5 text-center text-xs text-[#b6c8ee]">{note}</figcaption>
    </figure>
  );
}
