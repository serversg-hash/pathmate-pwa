'use client';
import Link from 'next/link';

// Branded error state — kuch toot jaye to bhi PathMate wala page,
// default Next wala safed page kabhi nahi. Retry pehle, phir raastay.
export default function ErrorPage({ reset }) {
  return (
    <main className="pm-home">
      <section className="pm-cta">
        <img src="/logo.png" alt="PathMate" />
        <h2>Kuch garbar ho gayi</h2>
        <p>
          Page load karte hue masla aaya hai. Internet check karke dobara
          try karein — aap ka data aur live link mehfooz hai, ye sirf
          is screen ki kharabi hai.
        </p>
        <div className="pm-hero-cta">
          <button type="button" className="pm-btn pm-btn-yellow pm-btn-lg" onClick={() => reset()}>
            Dobara try karein
          </button>
          <Link href="/" className="pm-btn pm-btn-outline pm-btn-lg">PathMate home</Link>
          <Link href="/app" className="pm-btn pm-btn-ghost pm-btn-lg">App kholein</Link>
        </div>
      </section>
    </main>
  );
}
