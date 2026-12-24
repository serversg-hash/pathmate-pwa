export default function robots() {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/live/', '/circle/', '/profile'] }],
    sitemap: 'https://pathmate-pwa.vercel.app/sitemap.xml',
  };
}
