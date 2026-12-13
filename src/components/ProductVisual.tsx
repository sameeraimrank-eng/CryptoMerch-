import { useState } from 'react';

interface ProductVisualProps {
  imageUrl: string;
  name: string;
  coinSymbol: string;
  categoryName: string;
  className?: string;
}

function CoinEmblemSvg({ symbol, x, y, scale = 1 }: { symbol: string; x: number; y: number; scale?: number }) {
  const upper = symbol.toUpperCase();
  const color =
    upper === 'BTC'
      ? '#F7931A'
      : upper === 'SOL'
        ? '#14B8A6'
        : upper === 'DOGE'
          ? '#F59E0B'
          : '#3B82F6';

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <circle cx="0" cy="0" r="14" fill="none" stroke={color} strokeWidth="1.8" />
      <text
        x="0"
        y="4"
        textAnchor="middle"
        fill={color}
        fontSize="8.5"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        {upper}
      </text>
    </g>
  );
}

function StudioIllustration({
  type,
  coinSymbol,
  garmentHex,
}: {
  type: string;
  coinSymbol: string;
  garmentHex: string;
}) {
  const lower = type.toLowerCase();
  const isLightGarment = garmentHex.toUpperCase() === '#F8FAFC' || garmentHex.toUpperCase() === '#D6D3D1';
  const strokeColor = isLightGarment ? '#94A3B8' : '#334155';

  return (
    <svg
      viewBox="0 0 400 300"
      className="h-full w-full bg-slate-100"
      role="img"
      aria-label={`${coinSymbol} ${type} studio illustration`}
    >
      <defs>
        <linearGradient id={`bg-${coinSymbol}-${lower}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill={`url(#bg-${coinSymbol}-${lower})`} />
      <ellipse cx="200" cy="252" rx="108" ry="12" fill="#CBD5E1" opacity="0.55" />

      {lower === 'hoodie' && (
        <g>
          <path
            d="M150 62 C165 36, 235 36, 250 62 L292 88 L314 198 L274 204 L264 134 L264 242 L136 242 L136 134 L126 204 L86 198 L108 88 Z"
            fill={garmentHex}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M168 62 C180 86, 220 86, 232 62 C222 44, 178 44, 168 62 Z"
            fill={garmentHex}
            stroke={strokeColor}
            strokeWidth="1.8"
          />
          <path
            d="M160 176 L240 176 L248 226 L152 226 Z"
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.5"
            opacity="0.7"
          />
          <line x1="190" y1="82" x2="188" y2="120" stroke={strokeColor} strokeWidth="2" />
          <line x1="210" y1="82" x2="212" y2="120" stroke={strokeColor} strokeWidth="2" />
          <CoinEmblemSvg symbol={coinSymbol} x={228} y={128} scale={0.95} />
        </g>
      )}

      {lower === 'tshirt' && (
        <g>
          <path
            d="M158 58 C175 74, 225 74, 242 58 L276 72 L316 124 L278 152 L258 126 L258 242 L142 242 L142 126 L122 152 L84 124 L124 72 Z"
            fill={garmentHex}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M162 58 C178 78, 222 78, 238 58"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
          />
          <CoinEmblemSvg symbol={coinSymbol} x={200} y={136} scale={1.15} />
        </g>
      )}

      {lower === 'mug' && (
        <g>
          <rect x="128" y="218" width="144" height="24" rx="3" fill="#CBD5E1" />
          <path
            d="M250 108 C286 108, 288 184, 250 184"
            fill="none"
            stroke={garmentHex === '#F8FAFC' ? '#94A3B8' : garmentHex}
            strokeWidth="14"
            strokeLinecap="round"
          />
          <rect
            x="140"
            y="84"
            width="112"
            height="134"
            rx="12"
            fill={garmentHex}
            stroke={strokeColor}
            strokeWidth="2"
          />
          <ellipse cx="196" cy="88" rx="54" ry="10" fill="#1E293B" opacity="0.25" />
          <CoinEmblemSvg symbol={coinSymbol} x={196} y={152} scale={1.35} />
        </g>
      )}
    </svg>
  );
}

export function ProductVisual({
  imageUrl,
  name,
  coinSymbol,
  categoryName,
  className = '',
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl.startsWith('svg:')) {
    const [, type = 'hoodie', svgCoin = coinSymbol, hex = '#1E293B'] = imageUrl.split(':');
    return (
      <div className={`overflow-hidden bg-slate-100 ${className}`}>
        <StudioIllustration type={type} coinSymbol={svgCoin} garmentHex={hex} />
      </div>
    );
  }

  if (failed || !imageUrl) {
    const fallbackType = categoryName.toLowerCase().includes('mug')
      ? 'mug'
      : categoryName.toLowerCase().includes('t-shirt')
        ? 'tshirt'
        : 'hoodie';
    return (
      <div className={`overflow-hidden bg-slate-100 ${className}`}>
        <StudioIllustration type={fallbackType} coinSymbol={coinSymbol} garmentHex="#1E293B" />
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-slate-100 ${className}`}>
      <img
        src={imageUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
    </div>
  );
}
