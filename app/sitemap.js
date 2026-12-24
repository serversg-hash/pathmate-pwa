export default function sitemap() {
  const base = 'https://pathmate-pwa.vercel.app';
  return [
    { url: base + '/', changeFrequency: 'weekly', priority: 1 },
    { url: base + '/app', changeFrequency: 'weekly', priority: 0.9 },
    { url: base + '/signup', changeFrequency: 'monthly', priority: 0.7 },
    { url: base + '/login', changeFrequency: 'monthly', priority: 0.6 },
  ];
}
