"use client";
import { useI18n } from "@/components/providers";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { dict } = useI18n();
  return (
    <div className="container-page py-24 text-center">
      <h1 className="font-display text-4xl">{dict.errors.generic}</h1>
      <button onClick={reset} className="btn-primary mt-8">{dict.common.reset}</button>
    </div>
  );
}
