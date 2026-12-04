/**
 * Crisp inline geometric SVG emblems for Bosses, Relics, and UI states.
 */

export const BOSS_EMBLEMS = {
  gate: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <polygon points="32,3 58,16 58,48 32,61 6,48 6,16" fill="#14181E" stroke="#7A5E32" stroke-width="2.5"/>
    <path d="M16 50 V26 A16 16 0 0 1 48 26 V50" fill="none" stroke="#9EA7B3" stroke-width="3.5"/>
    <line x1="24" y1="16" x2="24" y2="50" stroke="#5B9BD5" stroke-width="2.5"/>
    <line x1="32" y1="13" x2="32" y2="50" stroke="#5B9BD5" stroke-width="2.5"/>
    <line x1="40" y1="16" x2="40" y2="50" stroke="#5B9BD5" stroke-width="2.5"/>
    <line x1="14" y1="34" x2="50" y2="34" stroke="#D97742" stroke-width="2.5"/>
    <circle cx="24" cy="34" r="2.2" fill="#F5B041"/>
    <circle cx="40" cy="34" r="2.2" fill="#F5B041"/>
  </svg>`,
  censor: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <polygon points="32,3 58,16 58,48 32,61 6,48 6,16" fill="#181214" stroke="#C89B4B" stroke-width="2.5"/>
    <path d="M12 32 Q32 14 52 32 Q32 50 12 32 Z" fill="none" stroke="#5B9BD5" stroke-width="2.8"/>
    <circle cx="32" cy="32" r="7" fill="#E5484D" opacity="0.9"/>
    <rect x="11" y="29" width="42" height="6" rx="1.5" fill="#181214" stroke="#F5B041" stroke-width="1.8"/>
    <line x1="20" y1="16" x2="44" y2="48" stroke="#E5484D" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,
  wraith: `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
    <polygon points="32,3 58,16 58,48 32,61 6,48 6,16" fill="#1A1128" stroke="#C084FC" stroke-width="2.5"/>
    <path d="M18 24 L24 14 L32 22 L40 14 L46 24 L42 29 H22 Z" fill="none" stroke="#F5B041" stroke-width="2.2"/>
    <polygon points="32,27 47,42 32,54 17,42" fill="#2A1542" stroke="#C084FC" stroke-width="2.4"/>
    <circle cx="32" cy="41" r="4" fill="#FF6B35"/>
  </svg>`,
};

export const RELIC_ICONS = {
  prefix: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <path d="M5 12 H22 L27 16 L22 20 H17 V26 H10 V20 H5 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <polyline points="11,16 7,16 10,13" fill="none" stroke="#F5B041" stroke-width="2" stroke-linecap="round"/>
  </svg>`,
  suffix: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <path d="M27 12 H10 L5 16 L10 20 H15 V26 H22 V20 H27 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <polyline points="21,16 25,16 22,13" fill="none" stroke="#F5B041" stroke-width="2" stroke-linecap="round"/>
  </svg>`,
  ingot: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <polygon points="7,22 11,11 25,11 21,22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <path d="M16 4 L17.5 8 L21.5 9.5 L17.5 11 L16 15 L14.5 11 L10.5 9.5 L14.5 8 Z" fill="#F5B041"/>
  </svg>`,
  bow: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <path d="M10 6 C22 10 22 22 10 26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="10" y1="6" x2="10" y2="26" stroke="#8A8073" stroke-width="1.5"/>
    <line x1="6" y1="16" x2="26" y2="16" stroke="#F5B041" stroke-width="2.2" stroke-linecap="round"/>
    <polyline points="22,12 26,16 22,20" fill="none" stroke="#F5B041" stroke-width="2" stroke-linecap="round"/>
  </svg>`,
  spark: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <circle cx="16" cy="16" r="5" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="16,3 18,8 16,10 14,8" fill="#F5B041"/>
    <polygon points="27,22 22,22 21,19 25,18" fill="#F5B041"/>
    <polygon points="5,22 10,22 11,19 7,18" fill="#F5B041"/>
  </svg>`,
  tongs: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <path d="M9 26 L16 14 L23 26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M11 6 C11 11 14 14 16 14 C18 14 21 11 21 6" fill="none" stroke="#F5B041" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,
  lens: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <circle cx="14" cy="14" r="8" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <line x1="20" y1="20" x2="27" y2="27" stroke="#F5B041" stroke-width="2.8" stroke-linecap="round"/>
    <line x1="11" y1="14" x2="17" y2="14" stroke="#F5B041" stroke-width="1.8"/>
  </svg>`,
  echo: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <circle cx="12" cy="16" r="6" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="20" cy="16" r="6" fill="none" stroke="#F5B041" stroke-width="2"/>
  </svg>`,
  prism: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <polygon points="16,4 27,16 16,28 5,16" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <polygon points="16,10 21,16 16,22 11,16" fill="none" stroke="#F5B041" stroke-width="1.8"/>
  </svg>`,
  star: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <polygon points="16,3 19,12 29,12 21,18 24,28 16,22 8,28 11,18 3,12 13,12" fill="none" stroke="#F5B041" stroke-width="2" stroke-linejoin="round"/>
  </svg>`,
  seal: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <circle cx="16" cy="16" r="10" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="16,9 22,20 10,20" fill="none" stroke="#F5B041" stroke-width="2"/>
  </svg>`,
  clasp: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <polyline points="12,7 7,7 7,25 12,25" fill="none" stroke="#F5B041" stroke-width="2.4" stroke-linecap="round"/>
    <polyline points="20,7 25,7 25,25 20,25" fill="none" stroke="#F5B041" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="16" cy="16" r="3" fill="currentColor"/>
  </svg>`,
  hourglass: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <path d="M9 6 H23 L16 16 L23 26 H9 L16 16 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="12,24 20,24 16,19" fill="#FF6B35"/>
  </svg>`,
  bellows: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
    <polygon points="6,10 20,6 20,26 6,22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <line x1="20" y1="16" x2="28" y2="16" stroke="#2DD4A0" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="22" y1="11" x2="27" y2="9" stroke="#2DD4A0" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="22" y1="21" x2="27" y2="23" stroke="#2DD4A0" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,
};

export const BRAND_CREST_SVG = `<svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true">
  <polygon points="24,2 44,12 44,36 24,46 4,36 4,12" fill="#171513" stroke="#D9A84E" stroke-width="2.5"/>
  <path d="M12 21 H31 L37 25 L31 29 H27 V36 H18 V29 H12 Z" fill="#F5EFE2" stroke="#D9A84E" stroke-width="1.5"/>
  <path d="M24 8 L26.5 14 L32 16.5 L26.5 19 L24 25 L21.5 19 L16 16.5 L21.5 14 Z" fill="#F5B041"/>
</svg>`;
