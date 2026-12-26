import './legacy.css';
import './globals.css';

const SITE = 'https://pathmate-pwa.vercel.app';
const TITLE = 'PathMate — Light at night. Shade by day. Family always with you.';
const DESC =
  'Karachi ke liye mehfooz rastay: raat ko roshni aur bheer wala route, din mein chaon wala — aur family ko live location ek public link par, bina app, bina login. Awaz se location, Rakshak guardian timer, Family Circle Live Board.';

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: TITLE, template: '%s · PathMate' },
  description: DESC,
  applicationName: 'PathMate',
  keywords: [
    'PathMate', 'safe route Karachi', 'mehfooz rasta', 'family tracking',
    'live location link', 'night safe route', 'shade route', 'GharWala Mode',
    'Family Circle', 'SOS', 'Karachi navigation',
  ],
  authors: [{ name: 'M. Sufiyan' }],
  creator: 'M. Sufiyan',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/logo-pin.png', apple: '/icons/icon-192.png' },
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    url: SITE,
    siteName: 'PathMate',
    title: TITLE,
    description: DESC,
    locale: 'en_PK',
    images: [{ url: '/logo.png', alt: 'PathMate — Light at night. Shade by day.' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESC,
    images: ['/logo.png'],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFF9EC' },
    { media: '(prefers-color-scheme: dark)', color: '#0A1628' },
  ],
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'PathMate',
  url: SITE,
  applicationCategory: 'TravelApplication',
  operatingSystem: 'Web, Android',
  description: DESC,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'PKR' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "(function(){try{var t=localStorage.getItem('pm_theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}})()" }} />
        <link rel="stylesheet" href="/legacy/maplibre-gl.css" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      </head>
      <body>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').then(function(r){if(r&&r.update)r.update()}).catch(function(){})})}`,
          }}
        />
      </body>
    </html>
  );
}
