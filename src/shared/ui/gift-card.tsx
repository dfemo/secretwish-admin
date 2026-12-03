"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { api, useMutation } from "../lib/api";
import { Button, Notice, Spinner } from "./primitives";
import { Modal } from "./overlay";
import { BRAND } from "@/lib/brand";

/** What goes on the card in the parcel. It never says who sent the gift or what it cost. */
export type GiftCard = { reference: string; recipientFirstName: string; message: string; code: string; confirmUrl: string };

// Plain black on white, so it prints the same on any printer. Each card is A6 (a quarter of an A4 sheet) with a line to cut along.
const css = `
  * { box-sizing: border-box; margin: 0; }
  body { font-family: Georgia, "Times New Roman", serif; color: #000; background: #fff; }
  .card { width: 148mm; min-height: 105mm; padding: 9mm 11mm; border: 1px dashed #999; display: flex; flex-direction: column; text-align: center; break-inside: avoid; page-break-inside: avoid; margin-bottom: 6mm; }
  .for { font-size: 20pt; }
  .message { flex: 1; display: flex; align-items: center; justify-content: center; padding: 4mm 0; font-size: 13pt; line-height: 1.35; font-style: italic; white-space: pre-line; overflow-wrap: anywhere; }
  .long { font-size: 11pt; }
  .box { border: 1.5px solid #000; border-radius: 3mm; padding: 4mm; font-family: Arial, Helvetica, sans-serif; }
  .label { font-size: 9pt; }
  .code { margin: 1.5mm 0; font-family: "Courier New", monospace; font-size: 24pt; font-weight: 700; letter-spacing: 0.12em; white-space: nowrap; }
  .url { font-size: 9pt; font-weight: 700; overflow-wrap: anywhere; }
  .foot { margin-top: 3mm; display: flex; justify-content: space-between; font-family: Arial, Helvetica, sans-serif; font-size: 7.5pt; color: #444; }
  @page { margin: 10mm; }
`;

/** Text goes in as text nodes, never as HTML: the message is whatever the sender typed. */
function cardElement(doc: Document, card: GiftCard) {
  const add = (parent: HTMLElement, className: string, text?: string) => {
    const el = doc.createElement("div");
    el.className = className;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  };
  const root = doc.createElement("div");
  root.className = "card";
  add(root, "for", card.recipientFirstName ? `A gift for ${card.recipientFirstName}` : "A gift for you");
  add(root, card.message.length > 160 ? "message long" : "message", card.message);
  const box = add(root, "box");
  add(box, "label", "Your secret code. Enter it to say your gift has arrived:");
  add(box, "code", card.code);
  add(box, "url", card.confirmUrl ? card.confirmUrl.replace(/^https?:\/\//, "") : `${BRAND} › Your gifts`);
  const foot = add(root, "foot");
  add(foot, "", BRAND);
  add(foot, "", card.reference);
  return root;
}

/** The frame must have loaded this before it's filled: some browsers replace a new frame's first page. */
const blank = "<!doctype html><html lang='en'><head></head><body></body></html>";

function fill(doc: Document, cards: GiftCard[]) {
  doc.title = cards.length === 1 ? `Gift card ${cards[0].reference}` : "Gift cards";
  const style = doc.createElement("style");
  style.textContent = css;
  doc.head.replaceChildren(style);
  doc.body.replaceChildren(...cards.map((c) => cardElement(doc, c)));
}

/** Opens the browser's print window with just these cards. */
export function printGiftCards(cards: GiftCard[]) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.title = "Gift cards to print";
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    const win = frame.contentWindow!;
    fill(win.document, cards);
    win.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 0));
    win.focus();
    win.print();
  };
  frame.srcdoc = blank;
  document.body.appendChild(frame);
}

/** Shows an order's gift card as it will print. Opening it makes the card the first time; after that it's always the same one. */
export function GiftCardDialog({ basePath, orderId, onClose }: { basePath: string; orderId: string | null; onClose: () => void }) {
  const [card, setCard] = useState<GiftCard | null>(null);
  const load = useMutation((id: string) => api<GiftCard>(`${basePath}/orders/${id}/gift-card`, { method: "POST" }));

  useEffect(() => {
    setCard(null);
    load.setError(null);
    if (!orderId) return;
    let current = true;
    load.run(orderId).then((c) => { if (current && c) setCard(c); });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  if (!orderId) return null;
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Gift card"
      description="Print it and put it inside the parcel, where only the recipient will see it."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button icon={Printer} disabled={!card} onClick={() => card && printGiftCards([card])}>Print card</Button>
        </>
      }
    >
      <div className="space-y-4">
        {load.error && <Notice tone="danger">{load.error.message}</Notice>}
        {!card && !load.error && <Spinner />}
        {card && (
          <>
            <div className="overflow-x-auto rounded-xl border border-ink-200 bg-white">
              <iframe
                title={`Gift card for ${card.reference}`}
                className="block h-[430px] w-[600px] border-0"
                srcDoc={blank}
                onLoad={(e) => { const doc = e.currentTarget.contentDocument; if (doc) fill(doc, [card]); }}
              />
            </div>
            <Notice tone="info" title="Keep the code private">
              The recipient enters it to confirm their gift arrived. Don&apos;t send it to anyone or write it on the outside of the parcel. For an e-voucher, send this card with the voucher instead.
            </Notice>
          </>
        )}
      </div>
    </Modal>
  );
}
