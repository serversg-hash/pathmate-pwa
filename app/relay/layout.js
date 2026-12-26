// Web Relay page public hai (ajnabi bhi madad kar sake), magar QR link
// mein location hoti hai — search engines mein index kabhi na ho.
export const metadata = {
  title: 'Web Relay — bina app, location family tak',
  description:
    'PathMate Web Relay: bina app install kiye, browser se awaz (Sound Beacon) sun kar ya QR scan karke kisi ki location us ki family tak pohchayein.',
  robots: { index: false, follow: false, nocache: true },
};
export default function RelayLayout({ children }) { return children; }
