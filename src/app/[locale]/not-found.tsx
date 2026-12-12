import Link from "next/link";
export default function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 font-display text-4xl">Page introuvable · Page not found · الصفحة غير موجودة</h1>
      <Link href="/" className="btn-primary mt-8">Dahab</Link>
    </div>
  );
}
