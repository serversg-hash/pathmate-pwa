// Family Circle board private hai — search engines mein kabhi index na ho.
export function generateMetadata({ params }) {
  const code = String(params.code || '').toUpperCase();
  return {
    title: 'Family Circle ' + code,
    description: 'PathMate Family Circle Live Board — poori family ek map par, bina login.',
    robots: { index: false, follow: false, nocache: true },
  };
}
export default function CircleLayout({ children }) { return children; }
