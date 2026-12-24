// Live location link private hai — search engines mein kabhi index na ho.
export function generateMetadata({ params }) {
  const code = String(params.code || '').toUpperCase();
  return {
    title: 'Live Location ' + code,
    description: 'PathMate live location — bina login, bina app, browser mein dekhein.',
    robots: { index: false, follow: false, nocache: true },
  };
}
export default function LiveLayout({ children }) { return children; }
