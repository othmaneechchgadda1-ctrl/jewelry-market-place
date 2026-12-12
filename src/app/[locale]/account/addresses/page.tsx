import { pageLocale, type PageProps } from "@/lib/page";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { PageHeader } from "@/components/dashboard/shell";
import { AddressCard, AddressForm } from "@/components/account/forms";
import { saveAddressAction, deleteAddressAction, setDefaultAddressAction } from "@/app/actions/account";

export default async function AddressesPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale);
  const addresses = await db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
  return (
    <div className="space-y-8">
      <PageHeader title={d.account.addresses} />
      {addresses.length === 0 ? <p className="text-sm text-muted">{d.account.noAddresses}</p> : (
        <div className="grid gap-4 md:grid-cols-2">
          {addresses.map((a) => <AddressCard key={a.id} v={a} update={saveAddressAction.bind(null, a.id)} remove={deleteAddressAction} makeDefault={setDefaultAddressAction} />)}
        </div>
      )}
      <section className="card p-6"><h2 className="mb-4 font-display text-2xl">{d.account.addAddress}</h2><AddressForm action={saveAddressAction.bind(null, null)} /></section>
    </div>
  );
}
