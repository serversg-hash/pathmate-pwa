'use client';
import { useEffect, useState } from 'react';

export function currentTheme() {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}
export function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('pm_theme', t); } catch (e) {}
  window.dispatchEvent(new CustomEvent('pm-theme', { detail: t }));
}
export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useState('dark');
  useEffect(() => {
    setTheme(currentTheme());
    const on = (e) => setTheme(e.detail);
    window.addEventListener('pm-theme', on);
    return () => window.removeEventListener('pm-theme', on);
  }, []);
  const next = theme === 'light' ? 'dark' : 'light';
  return (
    <button
      type="button"
      className={'pm-theme-toggle ' + className}
      aria-label={next === 'light' ? 'Light theme on karein' : 'Dark theme on karein'}
      title={next === 'light' ? 'Light theme' : 'Dark theme'}
      onClick={() => { applyTheme(next); setTheme(next); }}
    >
      {theme === 'light' ? '☾ Dark' : '☀ Light'}
    </button>
  );
}
