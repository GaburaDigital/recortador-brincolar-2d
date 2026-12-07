// Ícones desenhados em SVG, no espírito dos ícones clássicos do GIMP 2.8 (coloridos, traço escuro).

const svg = (corpo: string) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" stroke-linecap="round">${corpo}</svg>`;

export const ICONES: Record<string, string> = {
  mover: svg(`<path d="M12 2l3 3.5h-2v5h5v-2L21.5 12 18 15v-2h-5v5h2L12 21.5 9 18h2v-5H6v2L2.5 12 6 9v2h5V6H9z" fill="#3c6eb4" stroke="#1d3a66" stroke-width=".8"/>`),
  transformar: svg(`<rect x="5" y="5" width="12" height="12" fill="#f3d35b" stroke="#6b5714" stroke-width="1"/>
    <rect x="3" y="3" width="4" height="4" fill="#fff" stroke="#222"/><rect x="15" y="3" width="4" height="4" fill="#fff" stroke="#222"/>
    <rect x="3" y="15" width="4" height="4" fill="#fff" stroke="#222"/><rect x="15" y="15" width="4" height="4" fill="#fff" stroke="#222"/>
    <path d="M19 9a6 6 0 0 1 2 6" fill="none" stroke="#c0392b" stroke-width="1.6"/><path d="M22.5 13.5l-1.6 2.6-2.3-1.9" fill="none" stroke="#c0392b" stroke-width="1.4"/>`),
  retangulo: svg(`<rect x="3.5" y="5.5" width="17" height="13" fill="#dce8f7" stroke="#222" stroke-width="1.4" stroke-dasharray="2.5 2"/>`),
  elipse: svg(`<ellipse cx="12" cy="12" rx="9" ry="6.5" fill="#dce8f7" stroke="#222" stroke-width="1.4" stroke-dasharray="2.5 2"/>`),
  laco: svg(`<path d="M6 15c-4-3 0-10 7-10s9 5 5 8-9 2-10 0" fill="#dce8f7" stroke="#222" stroke-width="1.3" stroke-dasharray="2.5 1.8"/>
    <path d="M8 13c-1 3 0 5 2 7" fill="none" stroke="#7a4a1a" stroke-width="1.6"/>`),
  varinha: svg(`<path d="M4 20L14 10" stroke="#5a3d1e" stroke-width="2.6"/><path d="M4 20L14 10" stroke="#c98d4b" stroke-width="1.2"/>
    <path d="M17 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#ffe14d" stroke="#8a6d00" stroke-width=".8"/>`),
  porcor: svg(`<rect x="3" y="4" width="8" height="8" fill="#e74c3c" stroke="#222"/><rect x="13" y="12" width="8" height="8" fill="#e74c3c" stroke="#222"/>
    <rect x="13" y="4" width="8" height="8" fill="#3498db" stroke="#222"/><rect x="2" y="3" width="10" height="10" fill="none" stroke="#000" stroke-dasharray="2 1.5"/>`),
  bezier: svg(`<path d="M3 19C6 8 12 20 20 5" fill="none" stroke="#222" stroke-width="1.4"/>
    <rect x="1.5" y="17.5" width="3" height="3" fill="#fff" stroke="#222"/><rect x="18.5" y="3.5" width="3" height="3" fill="#fff" stroke="#222"/>
    <path d="M12 13l-4-7" stroke="#2f6fb3"/><circle cx="8" cy="6" r="1.6" fill="#fff" stroke="#2f6fb3"/>
    <circle cx="12" cy="13" r="2" fill="#1e6ff2" stroke="#000" stroke-width=".8"/>`),
  pincel: svg(`<path d="M20.5 3.5c-3 1-8 6-10 9l1.8 1.8c3-2 8-7 9-10z" fill="#c98d4b" stroke="#5a3d1e" stroke-width=".9"/>
    <path d="M10.3 12.7l2.4 2.4-1.2 1.2-2.4-2.4z" fill="#aaa" stroke="#444" stroke-width=".7"/>
    <path d="M8.8 14.2c-2.5 0-3.8 2-4 4-.1 1.5-1 2-2 2.3 3 .8 7 .2 7.6-3.2z" fill="#2f6fb3" stroke="#132c4d" stroke-width=".9"/>`),
  lapis: svg(`<path d="M4 20l1.2-4.6L16.5 4.1l3.4 3.4L8.6 18.8z" fill="#f3c84b" stroke="#5c4500" stroke-width=".9"/>
    <path d="M4 20l1.2-4.6 3.4 3.4z" fill="#f5deb3" stroke="#5c4500" stroke-width=".9"/><path d="M4 20l.5-1.9 1.4 1.4z" fill="#222"/>
    <path d="M16.5 4.1l3.4 3.4 1-1a1.2 1.2 0 0 0 0-1.7l-1.7-1.7a1.2 1.2 0 0 0-1.7 0z" fill="#e88" stroke="#5c4500" stroke-width=".9"/>`),
  borracha: svg(`<path d="M3 15l8-8 7 7-5 5H8z" fill="#f2f2f2" stroke="#333" stroke-width="1"/><path d="M11 7l3-3 7 7-3 3z" fill="#e57373" stroke="#333" stroke-width="1"/>
    <path d="M8 19h12" stroke="#333" stroke-width="1"/>`),
  restaurar: svg(`<path d="M20.5 3.5c-3 1-8 6-10 9l1.8 1.8c3-2 8-7 9-10z" fill="#c98d4b" stroke="#5a3d1e" stroke-width=".9"/>
    <path d="M8.8 14.2c-2.5 0-3.8 2-4 4-.1 1.5-1 2-2 2.3 3 .8 7 .2 7.6-3.2z" fill="#2ecc71" stroke="#145a32" stroke-width=".9"/>
    <path d="M3 8a6 6 0 0 1 9-5" fill="none" stroke="#c0392b" stroke-width="1.8"/><path d="M2 4.5L3 8.3l3.6-1.2" fill="none" stroke="#c0392b" stroke-width="1.6"/>`),
  tesoura: svg(`<circle cx="6" cy="18" r="3" fill="none" stroke="#c0392b" stroke-width="2"/><circle cx="18" cy="18" r="3" fill="none" stroke="#c0392b" stroke-width="2"/>
    <path d="M8 16L18 3M16 16L6 3" stroke="#444" stroke-width="2"/>`),
  balde: svg(`<path d="M5 10l7-6 7 7-7 7z" fill="#bdc3c7" stroke="#333" stroke-width="1"/><path d="M5 10l7 8" stroke="#333"/>
    <path d="M19 11c1 2 2.5 4 2.5 5.5a2 2 0 0 1-4 0c0-1.5 1-3 1.5-5.5z" fill="#2f6fb3" stroke="#132c4d" stroke-width=".8"/>`),
  contagotas: svg(`<path d="M15 3.5l5.5 5.5-2 2-1.2-1.2-8 8L6 19l-2 1 1-2 1.2-3.3 8-8L13 5.5z" fill="#ddd" stroke="#333" stroke-width=".9"/>
    <path d="M15 3.5l2-1.5 5 5-1.5 2z" fill="#444"/><path d="M6.5 17l7-7" stroke="#2f6fb3" stroke-width="1.6"/>`),
  pivo: svg(`<circle cx="12" cy="12" r="6" fill="none" stroke="#c0392b" stroke-width="1.8"/><path d="M12 2v20M2 12h20" stroke="#222" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="1.8" fill="#c0392b"/>`),
  alfinete: svg(`<path d="M12 22c-1-4-6-7-6-12a6 6 0 0 1 12 0c0 5-5 8-6 12z" fill="#c0392b" stroke="#6e1a12" stroke-width="1"/><circle cx="12" cy="10" r="2.4" fill="#fff"/>`),
  boca: svg(`<path d="M4 10c4 2 12 2 16 0-1 6-5 9-8 9s-7-3-8-9z" fill="#c0392b" stroke="#5c1a12" stroke-width="1.2"/><path d="M7 15c3-2 7-2 10 0" fill="none" stroke="#f5a3a3" stroke-width="1.5"/>`),
  zoom: svg(`<circle cx="10" cy="10" r="6" fill="#dce8f7" stroke="#222" stroke-width="1.6"/><path d="M14.5 14.5l6 6" stroke="#5a3d1e" stroke-width="3"/>
    <path d="M7 10h6M10 7v6" stroke="#222" stroke-width="1.3"/>`),
  olho: svg(`<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" fill="#fff" stroke="#222" stroke-width="1.3"/><circle cx="12" cy="12" r="3" fill="#222"/>`),
  corrente: svg(`<rect x="3" y="9" width="9" height="6" rx="3" fill="none" stroke="#555" stroke-width="1.8"/><rect x="12" y="9" width="9" height="6" rx="3" fill="none" stroke="#555" stroke-width="1.8"/>`),
  cadeado: svg(`<rect x="5" y="11" width="14" height="10" fill="#f1c40f" stroke="#7d6608"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#555" stroke-width="1.8"/>`),
};
