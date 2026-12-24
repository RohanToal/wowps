import type { CSSProperties, ReactNode } from "react";
import type { Species } from "../engine/birds";

export type BirdName = Species | "pigeon" | "dove" | "goose";

const INK = "#1e1b24";
const FOOT = "#e2574a";

/** One eye for the whole flock. The lid is what makes them look unimpressed. */
function Eye({ x, y, r = 5, iris = "#f6a21e", lid, shut = 0.4, look = 0.2 }: {
  x: number;
  y: number;
  r?: number;
  iris?: string;
  lid: string;
  /** How far the lid is down, 0 to 1. */
  shut?: number;
  look?: number;
}) {
  const edge = y - r + shut * r * 2;
  const half = Math.sqrt(Math.max(0, r * r - (edge - y) ** 2)) + 0.8;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={iris} />
      <circle cx={x + r * look} cy={y + r * 0.12} r={r * 0.52} fill={INK} />
      <circle cx={x + r * look + r * 0.18} cy={y - r * 0.08} r={r * 0.15} fill="#fff" />
      {shut > 0 && (
        <>
          <path d={`M${x - r - 1} ${edge} A${r + 1} ${r + 1} 0 0 1 ${x + r + 1} ${edge} Z`} fill={lid} />
          <path d={`M${x - half} ${edge} H${x + half}`} stroke={INK} strokeWidth={r * 0.3} strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

/** Two legs with three toes each. They swing from the hip when the bird walks (see .walks in app.css). */
function Legs({ at, y, to, color = FOOT, width = 3, ring }: {
  at: number[];
  y: number;
  to: number;
  color?: string;
  width?: number;
  /** A message capsule on the second leg. */
  ring?: string;
}) {
  return (
    <g stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none">
      {at.map((x, i) => (
        <g key={x} className="bird-leg" style={{ transformOrigin: `${x}px ${y - 4}px` }}>
          <path d={`M${x} ${y} V${to} M${x - 6} ${to + 1} L${x} ${to} L${x + 7} ${to + 1} M${x} ${to} L${x + 4} ${to - 2.5}`} />
          {ring && i === 1 && <rect x={x - 3.8} y={y + 5} width="7.6" height="6" rx="1.6" fill={ring} stroke="none" />}
        </g>
      ))}
    </g>
  );
}

const FLOCK: Record<BirdName, ReactNode> = {
  pigeon: (
    <>
      <Legs at={[58, 70]} y={90} to={106} ring="#d9281e" />
      <path d="M6 82 L10 94 L40 92 L46 72 Z" fill="#3b475a" />
      <path d="M8 84 C26 76 38 56 56 48 C68 43 86 40 96 46 C101 50 102 54 101 60 C99 78 89 92 70 94 C48 97 28 93 12 90 Z" fill="#66788f" />
      <g className="bird-head">
        <path d="M56 49 C65 44 68 38 69 31 C71 17 88 13 96 22 C103 30 100 39 101 49 C101.8 57 98 62 90 64 C76 66 64 60 56 49 Z" fill="#66788f" />
        <path d="M68.5 33 C78 40 91 40 100.6 36 C100.3 41 101 45 101.3 51 C93 62 76 62 60 46 C65 42 67.5 38 68.5 33 Z" fill="#2f9c86" />
        <path d="M62 45 C76 56 92 55 101.2 48 C102 53 102 57 101.5 61 C90 70 72 66 56 48.5 C58.5 47.3 60.5 46 62 45 Z" fill="#8a5fb0" />
        <path d="M99 27.5 L113 33.5 C112 36.5 107 37 99.5 35.5 Z" fill="#33363f" />
        <path d="M97.5 25.5 C101 22.5 105 25 104.5 28.5 C102 30.5 99 30 97.5 28.5 Z" fill="#fff" />
        <Eye x={87} y={27} r={5.6} iris="#f47b20" lid="#55657c" shut={0.46} look={0.25} />
      </g>
      <path d="M28 74 C38 55 62 53 76 64 C74 81 56 91 32 88 C24 87 22 82 28 74 Z" fill="#a9b7c9" />
      <path d="M41 87.5 C43 77 48 68 55 60" stroke="#3b475a" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M54 86 C57 77 61 70 67 63" stroke="#3b475a" strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
  dove: (
    <>
      <Legs at={[58, 70]} y={90} to={106} />
      <path d="M4 88 L12 99 L42 92 L46 74 Z" fill="#8c6f66" />
      <path d="M4 88 L12 99 L18 97 L11 86 Z" fill="#fff" />
      <path d="M10 86 C28 78 40 56 57 48 C70 42 90 42 98 49 C102 54 102 60 101 64 C98 80 88 90 70 93 C50 96 30 94 14 92 Z" fill="#f1ddd6" />
      <path d="M100 52 C102 71 93 88 72 92.5 C64 94 60 92 62 88 C82 84 96 72 100 52 Z" fill="#e9bcb0" />
      <g className="bird-head">
        <path d="M57 49 C66 44 70 38 71 31 C74 18 90 15 97 24 C103 32 100 40 101 50 C101.5 60 94 66 84 65 C72 64 62 58 57 49 Z" fill="#f1ddd6" />
        <path d="M71 42 l7 5 M69.5 46 l7 5.5 M74.5 39 l6 4.5" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M100 30 L112 34 C110.5 37 106 37.5 100 36.5 Z" fill="#5a4c50" />
        <Eye x={88} y={29} r={5} iris="#e2574a" lid="#e4c8bf" shut={0.22} look={0.2} />
      </g>
      <path d="M28 76 C40 55 62 53 76 65 C73 82 54 92 32 89 C24 87.5 23 82 28 76 Z" fill="#c98a5e" />
      <path d="M36 80 q5 -8 10 0 q5 -8 10 0 q5 -8 10 0 M42 71 q5 -8 10 0 q5 -8 10 0 M33 88 q5 -7 10 0 q5 -7 10 0" stroke="#6f4530" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </>
  ),
  goose: (
    <>
      <Legs at={[52, 66]} y={92} to={107} color="#f0812b" width={3.6} />
      <path d="M6 70 C12 62 20 64 28 68 C42 58 66 56 80 58 C89 60 93 66 91 74 C87 88 72 95 50 95 C28 95 10 88 6 70 Z" fill="#fff" />
      <g className="bird-head">
        <path d="M60 72 C74 62 74 44 73 30 C72 16 82 9 91 13 C99 17 100 27 95 32 C91 36 90 42 91 52 C92 66 88 76 78 78 C68 80 60 78 60 72 Z" fill="#fff" />
        <path d="M95 17 L115 20 C116 24 113 27 109 27 L95 28 Z" fill="#f0812b" />
        <path d="M97 23 L114 23.5" stroke="#a84e10" strokeWidth="1.6" />
        <path d="M74 45 C80 50 88 49 91.5 44" stroke="#2b6fb3" strokeWidth="3" fill="none" />
        <path d="M84 49 V57" stroke="#2b6fb3" strokeWidth="2" />
        <path d="M79 57 h9 a5 5 0 1 1 -5 6 l-4 -1 Z" fill="#f3b81f" />
        <circle cx="88" cy="62" r="1.7" fill={INK} />
        <Eye x={86} y={21} r={4.4} iris="#8fc3ea" lid="#e7eaf0" shut={0.42} look={0.3} />
        <path d="M80.5 14.5 L90.5 18" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d="M20 74 C32 64 56 66 66 74 C62 88 40 92 26 86 C18 82 16 78 20 74 Z" fill="#c9ced8" />
      <path d="M30 82 C40 84 52 82 60 77 M27 76 C38 77 50 75 58 71" stroke="#9aa3b2" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </>
  ),
  magpie: (
    <>
      <Legs at={[62, 73]} y={88} to={106} color="#2b2933" />
      <path d="M2 104 L10 110 L54 80 L44 66 Z" fill="#1d4d6b" />
      <path d="M2 104 L6 107 L48 74 L44 66 Z" fill="#256a86" />
      <path d="M34 78 C42 60 54 50 64 45 C70 41 72 36 73 31 C76 19 91 16 98 25 C103 32 101 40 101 49 C102 70 92 88 70 91 C54 93 40 90 34 78 Z" fill="#24222c" />
      <path d="M58 64 C74 58 94 60 100.5 56 C100 74 90 88 70 91 C60 92 52 88 52 80 C52 72 54 67 58 64 Z" fill="#fff" />
      <path d="M36 78 C44 60 62 54 76 62 C74 76 58 86 42 84 Z" fill="#1f5f86" />
      <path d="M52 62 C60 58 70 58 76 62 C75 67 72 72 68 75 C62 72 56 68 52 62 Z" fill="#fff" />
      <path d="M99 29 L115 34 C113 37.5 107 38 100 36.5 Z" fill="#24222c" />
      <path d="M112 33.5 m-4 4 a5.5 5.5 0 1 0 8 0" stroke="#f3b81f" strokeWidth="2.6" fill="none" />
      <circle cx="112" cy="46.5" r="2" fill="#8fd6e8" />
      <Eye x={88} y={29} r={4.8} iris="#fff" lid="#24222c" shut={0.18} look={0.35} />
    </>
  ),
  hen: (
    <>
      <Legs at={[56, 68]} y={92} to={106} color="#f0a01e" />
      <path d="M10 40 C16 42 22 48 26 58 L46 66 C54 58 62 50 66 38 C69 26 84 23 91 32 C96 39 95 46 97 54 C101 74 88 94 62 95 C32 96 12 78 10 40 Z" fill="#b5522b" />
      <path d="M10 40 C8 50 9 62 15 72 C18 64 22 60 27 58 C23 48 17 42 10 40 Z" fill="#7d3419" />
      <path d="M30 70 C42 60 62 62 70 72 C66 86 46 90 34 84 C28 80 26 75 30 70 Z" fill="#8f3f1f" />
      <path d="M40 76 q6 -6 12 0 q6 -6 12 0 M38 83 q6 -6 12 0" stroke="#d9793f" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M68 30 C66 22 72 20 74 25 C74 17 82 16 82 24 C85 18 92 21 88 30 Z" fill="#d9281e" />
      <path d="M95 40 L107 45 L95 49 Z" fill="#f0a01e" />
      <path d="M93 48 C98 50 98 60 92.5 60 C88 59 88 51 93 48 Z" fill="#d9281e" />
      <Eye x={83} y={38} r={4.8} lid="#a3471f" shut={0.12} look={0.25} />
    </>
  ),
  peacock: (
    <>
      <path d="M60 92 C10 92 2 60 8 34 C24 10 46 6 60 6 C74 6 96 10 112 34 C118 60 110 92 60 92 Z" fill="#1f7f63" />
      {[-54, -36, -18, 0, 18, 36, 54].map((a) => (
        <g key={a} transform={`rotate(${a} 60 88) translate(60 88) scale(0.91) translate(-60 -88)`}>
          <path d="M60 80 V26" stroke="#125743" strokeWidth="2.2" />
          <ellipse cx="60" cy="20" rx="8.5" ry="10.5" fill="#e8b32a" />
          <ellipse cx="60" cy="21" rx="6" ry="7.5" fill="#1f9fb5" />
          <ellipse cx="60" cy="22.5" rx="3.2" ry="4" fill="#25306f" />
        </g>
      ))}
      <Legs at={[54, 66]} y={94} to={107} color="#a98a5a" />
      <path d="M42 84 C42 70 50 66 53 58 C55 52 53 46 54 42 C56 33 68 33 70 42 C71 48 67 54 68 60 C70 68 79 72 78 84 C76 97 44 97 42 84 Z" fill="#2348b0" />
      <path d="M58 35 L54 25 M62 34.5 V24 M66 35 L70 25" stroke="#2348b0" strokeWidth="2" strokeLinecap="round" />
      <circle cx="54" cy="24" r="2.4" fill="#1f9fb5" />
      <circle cx="62" cy="22.5" r="2.4" fill="#1f9fb5" />
      <circle cx="70" cy="24" r="2.4" fill="#1f9fb5" />
      <path d="M59 47 L62 55 L65.5 47 Z" fill="#e9e2d0" />
      <Eye x={57.5} y={43} r={3.6} iris="#fff" lid="#1b3a90" shut={0.4} look={0} />
      <Eye x={67} y={43} r={3.6} iris="#fff" lid="#1b3a90" shut={0.4} look={0} />
    </>
  ),
  owl: (
    <>
      <path d="M28 104 H92" stroke="#7a5236" strokeWidth="6" strokeLinecap="round" />
      <path d="M30 30 C30 22 34 14 32 8 C40 10 46 14 50 17 C56 15 64 15 70 17 C74 14 80 10 88 8 C86 14 90 22 90 30 C98 60 92 100 60 101 C28 100 22 60 30 30 Z" fill="#8a5a38" />
      <path d="M40 60 C46 52 74 52 80 60 C84 80 76 97 60 98 C44 97 36 80 40 60 Z" fill="#e6c79a" />
      <path d="M50 66 l4 5 l4 -5 M62 66 l4 5 l4 -5 M46 77 l4 5 l4 -5 M57 77 l4 5 l4 -5 M68 77 l4 5 l4 -5 M52 88 l4 5 l4 -5 M63 88 l4 5 l4 -5" stroke="#8a5a38" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M30 44 C22 60 24 80 34 92 C38 78 38 58 34 44 Z M90 44 C98 60 96 80 86 92 C82 78 82 58 86 44 Z" fill="#6b4227" />
      <circle cx="46" cy="36" r="14" fill="#f3e2c4" />
      <circle cx="74" cy="36" r="14" fill="#f3e2c4" />
      <Eye x={46.5} y={36} r={9} iris="#f6b21e" lid="#f3e2c4" shut={0.08} look={0.05} />
      <Eye x={73.5} y={36} r={9} iris="#f6b21e" lid="#f3e2c4" shut={0.08} look={-0.05} />
      <path d="M56 43 L60 53 L64 43 Z" fill="#3a2a22" />
      <path d="M46 101 v4 M51 101 v4 M69 101 v4 M74 101 v4" stroke="#f0a01e" strokeWidth="3.6" strokeLinecap="round" />
    </>
  ),
  swan: (
    <>
      <path d="M8 66 C14 58 24 62 32 66 C46 56 62 60 70 68 C80 60 72 48 66 38 C58 24 66 8 82 10 C94 12 98 22 94 28 C90 26 84 23 79 26 C73 31 80 40 86 50 C96 68 88 90 58 91 C30 92 10 84 8 66 Z" fill="#fff" />
      <path d="M22 72 C36 60 58 66 66 76 C58 87 36 88 26 82 C20 79 19 75 22 72 Z" fill="#e3e6ee" />
      <path d="M31 80 C41 82 53 80 60 76 M28 74 C38 74 48 72 56 70" stroke="#c2c8d6" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M92 17 L109 25 C108 29 102 30 93 27 Z" fill="#f0812b" />
      <path d="M91.5 15.5 C95 15 97 18 95 21 L92 27 L88.5 24 Z" fill={INK} />
      <Eye x={84} y={18.5} r={3.8} iris="#fff" lid="#e3e6ee" shut={0.34} look={0.3} />
      <path d="M2 92 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 V114 H2 Z" fill="#5fa9cf" />
      <path d="M46 96 C44 103 38 106 31 107 L46 111 C52 107 53 101 52 96 Z M70 96 C72 103 77 107 85 109 L70 112 C64 107 64 101 65 96 Z" fill="#33363f" opacity="0.85" />
      <path d="M10 101 q6 -4 12 0 M88 103 q6 -4 12 0" stroke="#fff" strokeWidth="2" fill="none" opacity="0.7" strokeLinecap="round" />
    </>
  ),
  seagull: (
    <>
      <Legs at={[58, 70]} y={90} to={106} color="#f0a01e" />
      <path d="M4 78 L10 86 L42 88 L44 72 Z" fill="#33363f" />
      <path d="M12 82 C28 76 40 58 56 50 C66 45 68 38 69 32 C72 18 90 15 98 25 C104 33 101 41 102 51 C104 71 92 90 68 93 C46 96 26 92 12 82 Z" fill="#fff" />
      <path d="M8 80 C24 62 56 50 78 64 C74 82 50 90 26 86 C18 85 12 83 8 80 Z" fill="#94a5b8" />
      <path d="M8 80 C14 73 20 69 27 65 C30 72 29 80 26 86 C18 85 12 83 8 80 Z" fill="#33363f" />
      <path d="M100 26 L118 22 C119 27 113 32 101 33 Z" fill="#f3b81f" />
      <path d="M100 34 L115 42 C112 46 105 44 99 40 Z" fill="#e39c10" />
      <circle cx="109" cy="40.5" r="2" fill="#d9281e" />
      <path d="M104 33.5 l9 2.5 -5 3 -5 -1.5 Z" fill="#b0322a" />
      <Eye x={88} y={29} r={5} iris="#f7dd6a" lid="#fff" shut={0.1} look={0.35} />
      <path d="M81 20.5 L93 25.5" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M96 12 l4 -8 M104 14 l8 -5 M107 20 l9 -1" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  cuckoo: (
    <>
      <path d="M2 52 L4 62 L40 72 L44 58 Z" fill="#46505f" />
      <path d="M7 57 l5 1 M17 59.5 l5 1 M27 62 l5 1" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M26 62 C40 56 52 50 60 44 C68 39 69 34 71 29 C75 18 90 17 97 26 C102 33 100 40 101 48 C103 66 96 84 76 90 C52 94 32 84 26 62 Z" fill="#7d8b9d" />
      <path d="M100.8 46 C103 66 96 84 76 90 C66 92 60 88 60 80 C74 76 92 64 100.8 46 Z" fill="#f4f1ea" />
      <path d="M99 58 l-10 4 M96.5 67 l-13 4 M92 76 l-14 3" stroke="#46505f" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M34 66 C46 54 66 54 78 62 C72 74 52 80 40 76 Z" fill="#5d6a7b" />
      <path d="M99 28 L112 33 C110 36.5 105 37 99.5 35.5 Z" fill="#33363f" />
      <Eye x={87} y={28} r={5} iris="#f3b81f" lid="#6d7b8d" shut={0.5} look={-0.35} />
      <path d="M20 84 C36 92 88 92 106 84 C106 102 90 112 62 112 C36 112 20 102 20 84 Z" fill="#a9763f" />
      <path d="M22 90 C44 100 80 98 105 88 M26 98 C48 107 80 105 100 97 M36 106 C52 111 74 110 90 105" stroke="#7a5230" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      <ellipse cx="38" cy="84" rx="7" ry="6" fill="#bfe0e8" />
      <path d="M16 86 l-7 -4 M108 88 l8 -3 M104 82 l6 -6" stroke="#7a5230" strokeWidth="2.8" strokeLinecap="round" />
    </>
  ),
  parrot: (
    <>
      <path d="M20 98 H104" stroke="#7a5236" strokeWidth="6" strokeLinecap="round" />
      <path d="M40 78 L22 116 L32 118 L42 96 L42 118 L51 118 L58 86 Z" fill="#1f63b8" />
      <path d="M36 74 C36 54 46 46 50 36 C53 16 74 8 88 18 C99 27 97 40 95 50 C93 74 82 94 60 96 C44 96 36 88 36 74 Z" fill="#d9281e" />
      <path d="M36 72 C38 58 50 52 62 58 C66 74 56 90 44 94 C38 90 35 82 36 72 Z" fill="#f3b81f" />
      <path d="M35.5 78 C44 72 54 72 61 76 C58 86 51 92 44 94 C39 91 36 86 35.5 78 Z" fill="#1f8a4c" />
      <path d="M78 20 C90 20 95 30 92 42 C84 44 76 38 75 30 C75 25 76 22 78 20 Z" fill="#fff" />
      <path d="M90 22 C104 20 110 34 101 48 C100 42 97 40 91 41 Z" fill="#33363f" />
      <path d="M91 41 C95 41 98 44 97 49 C92 50 88 46 91 41 Z" fill="#1e1b24" />
      <Eye x={82} y={29} r={4.6} iris="#f7dd6a" lid="#fff" shut={0.08} look={0.2} />
      <path d="M62 94 v6 M67 94 v6 M76 92 v7 M81 90 v8" stroke="#8d8791" strokeWidth="3.6" strokeLinecap="round" />
    </>
  ),
  duck: (
    <>
      <path d="M8 58 C12 54 18 58 22 62 C36 56 54 58 64 62 C72 58 70 48 69 40 C67 24 80 16 91 21 C101 26 101 38 96 45 C92 51 94 58 93 68 C90 86 72 94 50 93 C26 92 6 82 8 58 Z" fill="#b9a68f" />
      <path d="M69 42 C67 24 80 16 91 21 C101 26 101 38 96 45 C94 48 93 50 93 53 C86 56 76 55 69.5 51 Z" fill="#1c7a55" />
      <path d="M69.5 50 C76 55 86 56 93 52.5 L93 57 C86 60 76 59 69 55 Z" fill="#fff" />
      <path d="M69 55 C76 60 86 61 93 57 C95 72 88 84 76 89 C66 86 62 72 69 55 Z" fill="#7a4327" />
      <path d="M8 58 C12 54 18 58 22 62 C20 68 18 74 18 80 C11 74 7 67 8 58 Z" fill="#33363f" />
      <path d="M24 70 C36 60 56 64 62 72 C56 84 38 86 28 80 C22 77 21 73 24 70 Z" fill="#8f7c66" />
      <path d="M36 78 l16 -4 l3 4 l-16 4 Z" fill="#2b62b5" />
      <path d="M97 32 C104 32 112 34 116 38 C114 42 104 43 95 42 Z" fill="#f3b81f" />
      <Eye x={87} y={31} r={4.6} iris="#fff" lid="#166345" shut={0.55} look={0.1} />
      <path d="M2 90 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 V112 H2 Z" fill="#5fa9cf" />
      <path d="M12 100 q6 -4 12 0 M50 103 q6 -4 12 0 M88 100 q6 -4 12 0" stroke="#fff" strokeWidth="2" fill="none" opacity="0.7" strokeLinecap="round" />
      <path d="M30 52 q2 -5 0 -9 q-4 5 0 9 M44 48 q2 -5 0 -9 q-4 5 0 9 M58 52 q2 -5 0 -9 q-4 5 0 9" fill="#5fa9cf" />
    </>
  ),
  crow: (
    <>
      <Legs at={[58, 71]} y={90} to={106} color="#2b2933" width={3.4} />
      <path d="M2 94 L10 104 L44 94 L46 74 Z" fill="#1b1a22" />
      <path d="M8 88 C28 80 38 58 55 49 C64 44 67 38 68 31 C71 16 90 13 98 24 C104 32 101 41 102 51 C104 72 93 91 68 94 C46 97 26 95 12 94 Z" fill="#2d2b37" />
      <path d="M26 78 C38 57 62 54 77 66 C74 84 54 93 32 90 C24 89 22 84 26 78 Z" fill="#413e52" />
      <path d="M36 88 C46 86 58 80 66 72 M32 82 C42 79 52 73 60 66" stroke="#5d5976" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M97 24 C106 23 116 28 118 34 C114 39 105 39 98 37 Z" fill="#1b1a22" />
      <path d="M99 31.5 L116 33.5" stroke="#5d5976" strokeWidth="1.6" strokeLinecap="round" />
      <Eye x={88} y={28} r={4.6} iris="#e9e4f2" lid="#2d2b37" shut={0.4} look={0.35} />
    </>
  ),
  woodpecker: (
    <>
      <path d="M84 4 H112 V116 H84 Z" fill="#a9763f" />
      <path d="M92 10 V40 M100 22 V70 M93 60 V104 M105 80 V112 M106 6 V34" stroke="#7a5230" strokeWidth="2.8" strokeLinecap="round" />
      <ellipse cx="88.5" cy="35" rx="5.5" ry="6.5" fill="#4a3120" />
      <path d="M36 88 L26 114 L36 116 L50 94 Z" fill="#24222c" />
      <path d="M34 76 C32 58 42 48 46 38 C48 24 62 18 72 26 C79 32 78 42 76 50 C78 72 72 94 54 98 C40 99 35 90 34 76 Z" fill="#fff" />
      <path d="M34 76 C32 58 42 48 46 38 C52 44 58 54 58 68 C58 82 52 92 42 96 C36 92 34 85 34 76 Z" fill="#24222c" />
      <path d="M38 70 l9 3 M37.5 79 l11 3 M42 60 l8 3" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M46 38 C44 26 52 12 66 12 C62 17 66 19 72 26 C64 28 56 34 46 38 Z" fill="#d9281e" />
      <path d="M58 88 C62 96 58 101 52 100 C48 98 50 90 58 88 Z" fill="#d9281e" />
      <path d="M75 30 L89 34 L75.5 38.5 Z" fill="#5a5560" />
      <path d="M62 38 C67 40 72 40 77 39" stroke="#24222c" strokeWidth="3" fill="none" strokeLinecap="round" />
      <Eye x={66} y={31} r={4.2} iris="#fff" lid="#f3eee6" shut={0} look={0.35} />
      <path d="M72 72 L86 68 M71 82 L86 80" stroke="#8d8791" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M80 18 l4 -6 M76 48 l6 5 M79 23 l6 -2" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  robin: (
    <>
      <path d="M54 88 V106 M68 88 V106" stroke="#7a5236" strokeWidth="2.6" />
      <Legs at={[54, 68]} y={90} to={106} color="#7a5236" width={2.6} />
      <path d="M6 58 L4 68 L34 76 L38 62 Z" fill="#6b4a30" />
      <path d="M18 66 C26 44 44 24 68 24 C88 24 101 40 101 60 C101 80 84 94 62 94 C40 94 24 84 18 66 Z" fill="#8a6342" />
      <path d="M62 94 C84 94 101 80 101 60 C98 74 80 82 60 84 C52 86 50 92 62 94 Z" fill="#f4ece0" />
      <path d="M72 30 C86 28 98 40 100.5 56 C100 74 82 84 66 82 C56 78 54 64 60 52 C64 44 66 36 72 30 Z" fill="#e4572e" />
      <path d="M26 66 C34 54 50 54 58 62 C56 76 42 82 32 78 C26 75 24 70 26 66 Z" fill="#6b4a30" />
      <path d="M97 42 L109 46 L98 50 Z" fill="#33363f" />
      <Eye x={86} y={41} r={5} iris={INK} lid="#8a6342" shut={0} look={0.1} />
      <path d="M79 31.5 L90 34.5" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  heron: (
    <>
      <path d="M52 76 V110 M60 76 V90 L70 82" stroke="#c9a24a" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M46 111 L52 110 L60 111 M70 82 l5 1" stroke="#c9a24a" strokeWidth="3" strokeLinecap="round" />
      <path d="M8 74 C22 60 38 52 52 54 C62 54 68 50 66 42 C64 34 62 26 66 18 C70 9 84 8 90 14 C93 18 90 22 84 23 C78 24 75 28 76 36 C78 52 76 72 56 79 C40 83 22 80 8 74 Z" fill="#aab7c7" />
      <path d="M8 74 C22 62 40 56 58 60 C60 70 50 78 36 79 C24 79 14 77 8 74 Z" fill="#6c7c92" />
      <path d="M8 74 C14 68 20 65 27 62 C28 69 28 75 26 79 C18 78 12 76 8 74 Z" fill="#33363f" />
      <path d="M70 30 C72 40 73 50 71 60" stroke="#fff" strokeWidth="3" fill="none" strokeDasharray="3 4" strokeLinecap="round" />
      <path d="M66 16 C60 14 52 16 46 22 M67 13.5 C61 10 54 10 48 13" stroke="#24222c" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M68 13 C74 8 84 8 89 13 C82 15 74 15 68 13 Z" fill="#24222c" />
      <path d="M89 13.5 L117 19 L89 21.5 Z" fill="#f0a01e" />
      <Eye x={82} y={16.5} r={3.6} iris="#f7dd6a" lid="#aab7c7" shut={0.3} look={0.3} />
      <path d="M24 112 h64 M34 116 h40" stroke="#5fa9cf" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  ostrich: (
    <>
      <path d="M44 78 L40 94 L46 109 M58 78 L62 94 L58 109" stroke="#e59a8c" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M40 110 h11 M53 110 h11" stroke="#e59a8c" strokeWidth="4" strokeLinecap="round" />
      <path d="M68 60 C76 48 74 34 74 22" stroke="#e59a8c" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M6 52 C4 42 14 38 20 42 C26 32 42 32 48 38 C58 34 70 40 70 52 C76 60 70 74 60 76 C54 84 40 84 34 78 C22 82 10 74 12 64 C6 62 4 57 6 52 Z" fill="#24222c" />
      <path d="M6 52 C4 42 14 38 20 42 C22 46 22 50 20 54 C22 60 18 65 12 64 C6 62 4 57 6 52 Z" fill="#fff" />
      <path d="M30 62 q7 -7 14 0 q7 -7 14 0 M38 71 q7 -7 14 0 M34 52 q7 -7 14 0" stroke="#5d5976" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M64 58 C66 66 74 66 77 60 C78 54 70 50 64 58 Z" fill="#fff" />
      <path d="M66 16 C66 7 78 4 85 10 C90 14 88 22 82 24 C74 27 66 24 66 16 Z" fill="#eeb1a5" />
      <path d="M68 8 l-3 -5 M73 6 l0 -5 M78 5.5 l3 -4.5" stroke="#24222c" strokeWidth="2" strokeLinecap="round" />
      <path d="M85 14 L101 17 C101 21 94 23 85 22 Z" fill="#d8873b" />
      <Eye x={77} y={13.5} r={5} iris="#fff" lid="#eeb1a5" shut={0.12} look={0.3} />
      <path d="M72 7.5 l-2 -2.5 M76 7 l-0.5 -3 M80 7.5 l1.5 -2.5" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M78 112 C82 102 100 100 108 112 Z" fill="#e3bf80" />
      <path d="M88 107 h2 M96 109 h2 M92 104 h2" stroke="#b58c4a" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  penguin: (
    <>
      <path d="M44 104 C38 104 34 108 34 111 H54 C54 107 50 104 44 104 Z M76 104 C70 104 66 107 66 111 H86 C86 108 82 104 76 104 Z" fill="#f0812b" />
      <path d="M60 8 C76 8 84 20 84 34 C84 44 94 56 94 76 C94 96 80 107 60 107 C40 107 26 96 26 76 C26 56 36 44 36 34 C36 20 44 8 60 8 Z" fill="#24303f" />
      <path d="M60 44 C76 44 84 58 84 76 C84 93 74 102 60 102 C46 102 36 93 36 76 C36 58 44 44 60 44 Z" fill="#fff" />
      <path d="M30 56 C20 66 16 80 20 90 C28 86 32 76 33 66 Z M90 56 C100 66 104 80 100 90 C92 86 88 76 87 66 Z" fill="#17202b" />
      <path d="M44 22 C52 20 58 24 60 30 C62 24 68 20 76 22 C82 30 78 42 60 44 C42 42 38 30 44 22 Z" fill="#fff" />
      <path d="M40 42 C44 50 52 50 56 46 C50 45 45 44 40 42 Z M80 42 C76 50 68 50 64 46 C70 45 75 44 80 42 Z" fill="#f3b81f" />
      <Eye x={51} y={31} r={4.4} iris="#5b7ea6" lid="#fff" shut={0.2} look={0.1} />
      <Eye x={69} y={31} r={4.4} iris="#5b7ea6" lid="#fff" shut={0.2} look={-0.1} />
      <path d="M55 36 H65 L60 44 Z" fill="#f0812b" />
    </>
  ),
  rooster: (
    <>
      <Legs at={[54, 67]} y={90} to={106} color="#f0a01e" />
      <path d="M44 66 C30 64 12 58 8 24 C2 44 4 62 14 74 C24 86 40 84 48 78 Z" fill="#14524a" />
      <path d="M46 64 C34 58 22 46 24 18 C14 34 14 54 24 66 C32 74 42 74 48 70 Z" fill="#1f7f63" />
      <path d="M50 62 C40 54 34 42 40 24 C28 36 28 52 36 62 C42 68 48 68 52 66 Z" fill="#2b62b5" />
      <path d="M28 72 C36 66 44 66 50 60 C60 52 62 42 64 34 C68 22 84 20 91 30 C95 37 94 44 96 54 C99 76 84 93 60 93 C42 93 30 86 28 72 Z" fill="#c9601f" />
      <path d="M64 34 C68 22 84 20 91 30 C94 36 94 42 95 48 C90 60 72 66 54 62 C61 53 62.5 42 64 34 Z" fill="#f0a01e" />
      <path d="M36 74 C46 64 62 66 70 74 C64 87 48 89 40 84 C35 81 33 78 36 74 Z" fill="#7d3419" />
      <path d="M64 27 C60 17 67 13 71 19 C70 8 80 7 81 17 C85 9 94 13 90 23 C90 27 88 29 86 29 Z" fill="#d9281e" />
      <path d="M93 31 L109 26 L97 37 Z M95 39 L107 44 L94 44 Z" fill="#f3b81f" />
      <path d="M91 44 C97 47 97 59 91 59 C86 58 86 48 91 44 Z" fill="#d9281e" />
      <Eye x={81} y={34} r={4.8} iris="#fff" lid="#f0a01e" shut={0.05} look={0.2} />
      <path d="M108 16 l5 -7 M112 24 l8 -3 M113 34 l7 1" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  flamingo: (
    <>
      <path d="M52 80 V111 M46 112 L52 111 L60 112 M60 80 L74 90 L56 95" stroke="#e8697f" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M66 68 C84 66 92 54 82 42 C73 32 64 26 70 15" stroke="#f58ea0" strokeWidth="9.5" fill="none" strokeLinecap="round" />
      <path d="M8 60 C16 46 36 42 52 46 C68 50 76 60 72 72 C66 84 48 86 34 82 C20 78 10 70 8 60 Z" fill="#f58ea0" />
      <path d="M8 60 C14 50 24 46 34 46 C32 60 26 70 18 74 C12 70 9 66 8 60 Z" fill="#33363f" />
      <path d="M16 62 C26 50 48 50 62 58 C60 74 42 80 28 76 C20 73 15 68 16 62 Z" fill="#e8697f" />
      <path d="M28 68 q6 -6 12 0 q6 -6 12 0 M36 60 q6 -6 12 0" stroke="#c94760" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M64 16 C64 7 74 3 82 7 C89 10 90 18 85 22 C78 27 64 25 64 16 Z" fill="#f58ea0" />
      <path d="M85 9 C96 9 103 16 101 24 L92 24 C91 21 88 20 84 21 Z" fill="#fff" />
      <path d="M101.4 20 C103 28 98 35 90 36 C91 31 92 27 92 23 Z" fill="#33363f" />
      <Eye x={77} y={13.5} r={4.4} iris="#f7dd6a" lid="#f07a8f" shut={0.3} look={0.25} />
      <path d="M22 112 h16 M70 112 h22 M30 116 h50" stroke="#5fa9cf" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  pelican: (
    <>
      <Legs at={[46, 60]} y={92} to={107} color="#f0812b" width={3.6} />
      <path d="M6 74 C12 64 22 64 30 66 C42 54 60 54 68 60 C74 54 70 44 66 36 C62 22 70 10 84 10 C94 11 98 20 95 28 C92 36 88 42 88 52 C90 76 76 94 50 95 C26 95 8 88 6 74 Z" fill="#fff" />
      <path d="M12 76 C26 62 50 62 64 72 C60 88 38 92 22 86 C15 83 11 80 12 76 Z" fill="#d5dae3" />
      <path d="M12 76 C18 70 24 67 32 66 C34 75 32 83 28 88 C18 86 11 81 12 76 Z" fill="#33363f" />
      <path d="M70 12 C64 8 57 8 51 11 M68 17 C62 14 55 15 50 19" stroke="#fff" strokeWidth="3.6" fill="none" strokeLinecap="round" />
      <path d="M91 15 C103 16 113 22 119 31 L91 32 Z" fill="#f0812b" />
      <path d="M99 5 L117 12 L109 38 L92 30 Z" fill="#fffaf0" stroke="#c79a55" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M99 5 L104.5 19 L117 12" stroke="#c79a55" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
      <circle cx="104.5" cy="18.5" r="2.8" fill="#d9281e" />
      <path d="M88 29 C98 33 110 34 119 31 C119 53 100 64 90 52 C86 45 86 36 88 29 Z" fill="#f3b81f" />
      <path d="M96 48 C102 53 109 50 112 44" stroke="#d18f10" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <Eye x={83} y={20} r={4.6} iris="#8fc3ea" lid="#e7eaf0" shut={0.3} look={0.3} />
    </>
  ),
  swallow: (
    <>
      <path d="M44 74 C32 82 16 92 2 108 C18 102 32 94 48 82 Z M40 68 C26 70 12 74 0 84 C16 82 30 80 46 78 Z" fill="#1f3f7a" />
      <path d="M52 62 C44 44 26 24 4 12 C8 34 24 58 48 74 Z" fill="#234a90" />
      <path d="M50 64 C42 50 28 36 12 26 M50 70 C40 60 28 50 18 40" stroke="#4a74bd" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M38 78 C48 62 66 50 80 42 C92 36 104 40 106 50 C108 62 96 74 80 80 C64 86 48 86 38 78 Z" fill="#f7ead9" />
      <path d="M38 78 C46 62 64 50 78 42 C90 35 104 38 106 49 C98 47 88 52 78 60 C66 69 52 76 38 78 Z" fill="#234a90" />
      <path d="M106 50 C107.5 58 103 65 96 71 C89 69 87 61 91 54 C96 49 101 48 106 50 Z" fill="#b5422b" />
      <path d="M104 44 L116 47 L105.5 52 Z" fill="#33363f" />
      <path d="M66 68 C70 84 82 100 104 112 C106 94 98 76 82 62 Z" fill="#1f3f7a" />
      <path d="M74 74 C80 86 88 96 98 104 M81 72 C88 80 94 88 99 96" stroke="#4a74bd" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <Eye x={95} y={46.5} r={4} iris="#fff" lid="#234a90" shut={0.12} look={0.3} />
      <path d="M22 100 q-6 8 -14 10 M34 104 q-4 6 -10 8" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </>
  ),
  stork: (
    <>
      <path d="M44 76 V111 M54 76 V111 M38 112 L44 111 L50 112 M50 112 L54 111 L62 112" stroke="#e2574a" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 66 C14 52 34 46 50 50 C60 52 64 46 62 36 C60 22 66 8 80 8 C90 9 94 16 91 23 C87 30 78 32 77 42 C77 58 72 74 54 79 C34 83 12 78 4 66 Z" fill="#fff" />
      <path d="M4 66 C14 54 34 52 54 58 C56 70 44 78 30 78 C18 77 8 73 4 66 Z" fill="#33363f" />
      <path d="M14 66 C24 60 38 60 48 64 M20 72 C28 70 36 70 44 71" stroke="#6b7180" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M89 14 L118 24 L88 24 Z" fill="#e2574a" />
      <path d="M101 23 C101 30 99 34 96 38 M101 23 C103 30 106 34 110 37" stroke="#8c6f66" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M86 38 h30 v22 h-30 Z" fill="#fde9c8" />
      <path d="M86 38 l15 12 l15 -12" stroke="#c79a55" strokeWidth="2.2" fill="none" strokeLinejoin="round" />
      <path d="M83 42 v22 h30" stroke="#e3bf80" strokeWidth="4" fill="none" strokeLinejoin="round" />
      <circle cx="101" cy="51" r="4" fill="#d9281e" />
      <Eye x={80} y={16.5} r={4.2} iris="#fff" lid="#e7eaf0" shut={0.38} look={0.3} />
    </>
  ),
};

/** A drawing of one bird, facing right. Decorative unless it is given a label. */
export function Bird({ name, size = 96, flip = false, label, className, style }: {
  name: BirdName;
  size?: number | string;
  flip?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      style={flip ? { transform: "scaleX(-1)", ...style } : style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {FLOCK[name]}
    </svg>
  );
}
