import { pageLocale, type PageProps } from "@/lib/page";
import { getSettings } from "@/server/settings";
import { PageHeader } from "@/components/dashboard/shell";
import { AdminForm } from "@/components/admin/act";
import { savePlatformSettingsAction } from "@/app/actions/admin";

export default async function AdminSettings({ params }: PageProps) {
  const { dict: d } = await pageLocale(params);
  const s = d.admin.settings;
  const v = await getSettings();
  return (
    <div className="space-y-6">
      <PageHeader title={s.title} />
      <section className="card max-w-3xl p-6">
        <AdminForm action={savePlatformSettingsAction} submit={d.common.save} success={s.saved} columns={2} fields={[
          { name: "marketplaceWeight", label: s.marketplaceWeight, type: "number", defaultValue: String(v.ratingWeights.marketplace), required: true, hint: s.ratingWeights },
          { name: "googleWeight", label: s.googleWeight, type: "number", defaultValue: String(v.ratingWeights.google), required: true },
          { name: "defaultCommissionPercent", label: d.admin.commissions.default, type: "number", defaultValue: v.defaultCommissionPercent, required: true },
          { name: "vatPercent", label: s.taxRate, type: "number", defaultValue: v.vatPercent, required: true },
          { name: "orderExpiryHours", label: s.orderExpiryHours, type: "number", defaultValue: String(v.orderExpiryHours), required: true },
          { name: "requireProductReview", label: s.productReview, type: "checkbox", defaultChecked: v.requireProductReview },
        ]} />
      </section>
    </div>
  );
}
