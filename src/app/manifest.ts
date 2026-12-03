import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'مفكرة الأبحاث الذكية',
    short_name: 'مفكرة الأبحاث',
    description:
      'تطبيق أبحاث عربي أوفلاين (Local-First PWA) لتنظيم التقارير والمصادر والملاحظات.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    dir: 'rtl',
    lang: 'ar',
    theme_color: '#0F766E',
    background_color: '#F8F9FA',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
