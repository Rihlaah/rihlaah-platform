import localFont from 'next/font/local';

export const metropolis = localFont({
  src: [
    { path: './fonts/Metropolis-Regular.woff2', weight: '400', style: 'normal' },
    { path: './fonts/Metropolis-Medium.woff2', weight: '500', style: 'normal' },
    { path: './fonts/Metropolis-Bold.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'sans-serif'],
});
