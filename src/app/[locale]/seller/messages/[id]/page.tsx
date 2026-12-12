import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { requireRole } from "@/server/auth/session";
import { openConversation } from "@/server/services/account";
import { NotFoundError, ForbiddenError } from "@/server/errors";
import { ConversationView } from "@/components/messages/conversation";

export default async function ConversationPage({ params }: PageProps<{ id: string }>) {
  const { locale, id } = await pageLocale(params);
  const user = await requireRole(locale, "SELLER");
  let data;
  try {
    data = await openConversation({ id: user.id, role: user.role, status: user.status }, id);
  } catch (e) {
    if (e instanceof NotFoundError || e instanceof ForbiddenError) notFound();
    throw e;
  }
  const { conversation: c, messages } = data;
  if (c.boutique.ownerId !== user.id) notFound();
  const t = c.product?.translations.find((x) => x.locale === locale) ?? c.product?.translations[0];
  return (
    <ConversationView
      locale={locale} me={user.id} title={c.subject} conversationId={c.id} messages={messages}
      counterpart={c.buyer.name}
      product={c.product && t ? { slug: c.product.slug, title: t.title } : null}
    />
  );
}
