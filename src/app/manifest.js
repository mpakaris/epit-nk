export default function manifest() {
  return {
    name: 'OkosSzaki',
    short_name: 'OkosSzaki',
    description: 'Könnyű szervező és koordináció kisvállalkozóknak',
    start_url: '/dashboard',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#EDEBE5',
    theme_color: '#EDEBE5',
    lang: 'hu',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
}
