import Link from 'next/link';

export const metadata = { title: 'Page nahi mila', robots: { index: false, follow: false } };

// Branded 404 — ghalat link par bhi PathMate wala page, default Next wala nahi.
export default function NotFound() {
  return (
    <main className="pm-home">
      <section className="pm-cta">
        <img src="/logo.png" alt="PathMate" />
        <h2>Ye page nahi mila</h2>
        <p>
          Link ghalat ho sakta hai ya page hat gaya hai. Live location ke liye
          family se mila hua poora link kholein — maslan
          pathmate-pwa.vercel.app/live/CODE
        </p>
        <div className="pm-hero-cta">
          <Link href="/" className="pm-btn pm-btn-yellow pm-btn-lg">PathMate home</Link>
          <Link href="/app" className="pm-btn pm-btn-outline pm-btn-lg">App kholein</Link>
        </div>
      </section>
    </main>
  );
}
