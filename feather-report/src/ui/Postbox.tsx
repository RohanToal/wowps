/** A postbox. With `fed`, a letter goes in. */
export function Postbox({ open = false, fed = false }: { open?: boolean; fed?: boolean }) {
  return (
    <svg viewBox="0 0 220 250" className={`postbox${open ? " open" : ""}${fed ? " fed" : ""}`} aria-hidden focusable="false">
      <path d="M96 196 h28 v54 h-28 Z" fill="#33313b" />
      <path d="M22 84 C22 40 60 12 110 12 C160 12 198 40 198 84 V196 a10 10 0 0 1 -10 10 H32 a10 10 0 0 1 -10 -10 Z" fill="#d9281e" />
      <path d="M22 84 C22 40 60 12 110 12 C124 12 137 14 149 18 C112 24 82 48 82 88 V206 H32 a10 10 0 0 1 -10 -10 Z" fill="#fff" opacity="0.09" />
      <path d="M14 78 h192 a6 6 0 0 1 6 6 v4 a6 6 0 0 1 -6 6 H14 a6 6 0 0 1 -6 -6 v-4 a6 6 0 0 1 6 -6 Z" fill="#b01c13" />
      <rect x="46" y="106" width="128" height="20" rx="6" fill="#1e1b24" />
      <g className="postbox-letter">
        <rect x="62" y="40" width="96" height="66" rx="4" fill="#fff" />
        <path d="M62 44 L110 80 L158 44" fill="none" stroke="#c9b9b6" strokeWidth="3" />
        <rect x="140" y="88" width="12" height="12" fill="#8fc1e6" />
      </g>
      <path className="postbox-flap" d="M44 100 h132 a5 5 0 0 1 5 5 v5 h-142 v-5 a5 5 0 0 1 5 -5 Z" fill="#b01c13" />
      <rect x="66" y="144" width="88" height="42" rx="4" fill="#fff" />
      <path d="M76 155 h40 M76 165 h68 M76 175 h54" stroke="#1e1b24" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
