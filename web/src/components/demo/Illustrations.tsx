export function GrandmaArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 160" className={className} aria-label="Grandma at home">
      <rect x="0" y="0" width="200" height="160" rx="24" fill="#FFF4E0" />
      <rect x="128" y="22" width="52" height="44" rx="6" fill="#BFE3FF" stroke="#E0B97A" strokeWidth="5" />
      <line x1="154" y1="22" x2="154" y2="66" stroke="#E0B97A" strokeWidth="4" />
      <circle cx="170" cy="34" r="6" fill="#FFE08A" />
      <rect x="18" y="96" width="44" height="40" rx="6" fill="#C98B5B" />
      <path d="M22 96 q18 -26 36 0" fill="#7BC47F" />
      <circle cx="40" cy="78" r="9" fill="#F28CA0" />
      <circle cx="30" cy="84" r="7" fill="#FFB86B" />
      <circle cx="50" cy="86" r="7" fill="#F28CA0" />
      <path d="M62 160 q38 -62 76 0" fill="#B784D6" />
      <circle cx="100" cy="74" r="30" fill="#FFD9B8" />
      <path d="M70 72 q2 -36 30 -36 q28 0 30 36 q-6 -18 -30 -18 q-24 0 -30 18" fill="#E6E6E6" />
      <circle cx="100" cy="36" r="13" fill="#E6E6E6" />
      <circle cx="88" cy="76" r="8" fill="none" stroke="#6B4E3D" strokeWidth="3" />
      <circle cx="112" cy="76" r="8" fill="none" stroke="#6B4E3D" strokeWidth="3" />
      <line x1="96" y1="76" x2="104" y2="76" stroke="#6B4E3D" strokeWidth="3" />
      <circle cx="88" cy="76" r="2.5" fill="#3B2B22" />
      <circle cx="112" cy="76" r="2.5" fill="#3B2B22" />
      <path d="M90 90 q10 9 20 0" stroke="#C0546A" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="80" cy="88" r="5" fill="#FFB3B3" opacity="0.7" />
      <circle cx="120" cy="88" r="5" fill="#FFB3B3" opacity="0.7" />
    </svg>
  );
}

export function DaughterArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 160" className={className} aria-label="Daughter at work in the city">
      <rect x="0" y="0" width="200" height="160" rx="24" fill="#E6F0FF" />
      <rect x="10" y="40" width="28" height="90" fill="#A9C3E8" />
      <rect x="40" y="20" width="30" height="110" fill="#8FB0DE" />
      <rect x="150" y="30" width="38" height="100" fill="#A9C3E8" />
      {[50, 66, 82, 98].map((y) => (
        <g key={y} fill="#FFF7C2">
          <rect x="46" y={y} width="6" height="8" />
          <rect x="58" y={y} width="6" height="8" />
          <rect x="158" y={y} width="7" height="8" />
          <rect x="172" y={y} width="7" height="8" />
        </g>
      ))}
      <rect x="0" y="128" width="200" height="32" fill="#C9D8EE" />
      <path d="M64 160 q36 -60 72 0" fill="#2F6FDB" />
      <path d="M92 118 l8 14 l8 -14" fill="#FFFFFF" />
      <circle cx="100" cy="76" r="28" fill="#FFD9B8" />
      <path d="M70 84 q-4 -48 30 -48 q34 0 30 48 q-2 -26 -30 -30 q-26 4 -30 30" fill="#3B2B22" />
      <circle cx="90" cy="78" r="3" fill="#3B2B22" />
      <circle cx="110" cy="78" r="3" fill="#3B2B22" />
      <path d="M92 90 q8 7 16 0" stroke="#C0546A" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="128" y="96" width="18" height="30" rx="4" fill="#222" />
      <rect x="131" y="100" width="12" height="20" rx="2" fill="#7FE0A0" />
      <path d="M152 70 c0 -6 8 -6 8 0 c0 -6 8 -6 8 0 c0 7 -8 11 -8 14 c0 -3 -8 -7 -8 -14z" fill="#FF6B8A" />
    </svg>
  );
}
