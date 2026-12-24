import './legacy.css';
import './globals.css';

export const metadata = {
  title: 'PathMate — Light at night. Shade by day.',
  description: 'Safe routes for Karachi: lit streets at night, shade by day, family always with you.',
  manifest: '/manifest.webmanifest',
  themeColor: '#0A1628',
  icons: { icon: '/logo-pin.png', apple: '/logo-pin.png' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0A1628',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/legacy/maplibre-gl.css" />
      </head>
      <body>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})}`,
          }}
        />
      </body>
    </html>
  );
}
