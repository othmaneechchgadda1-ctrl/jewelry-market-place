import Link from "next/link";
import { fmt, formatDate, getDictionary, href, type Locale } from "@/i18n";
import { ReplyForm } from "./reply-form";

type Msg = { id: string; senderId: string; body: string; createdAt: Date };

/** Conversation thread between a buyer and a boutique. Messages are plain text (rendered escaped). */
export function ConversationView({ locale, me, title, counterpart, product, messages, conversationId }: {
  locale: Locale; me: string; title: string; counterpart: string; product?: { slug: string; title: string } | null; messages: Msg[]; conversationId: string;
}) {
  const d = getDictionary(locale);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl">{title}</h1>
        <p className="text-sm text-muted">{counterpart}{product && <> · <Link className="link" href={href(locale, `/products/${product.slug}`)}>{fmt(d.account.conversationAbout, { product: product.title })}</Link></>}</p>
      </div>
      <ol className="space-y-3">
        {messages.map((m) => {
          const mine = m.senderId === me;
          return (
            <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${mine ? "bg-charcoal text-cream" : "bg-white ring-1 ring-sand"}`}>
                <p className="whitespace-pre-line break-words">{m.body}</p>
                <p className={`mt-1 text-[11px] ${mine ? "text-cream/60" : "text-muted"}`}>{mine ? d.account.you : counterpart} · {formatDate(m.createdAt, locale, true)}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <ReplyForm conversationId={conversationId} />
    </div>
  );
}
