"use client";

/**
 * 开发猫 · 原创 SVG 吉祥物（会眨眼 / 摇尾巴 / 抱手柄）。
 * head 模式只画头部，用于小尺寸入口卡片。
 */
export default function DevMascot({
  head = false,
  className = "",
  idle = true,
}: {
  head?: boolean;
  className?: string;
  idle?: boolean;
}) {
  const anim = idle ? undefined : { animation: "none" };

  return (
    <svg
      viewBox={head ? "18 18 184 184" : "0 0 220 210"}
      className={className}
      role="img"
      aria-label="开发猫"
    >
      <defs>
        <linearGradient id="devcat-fur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF7EA" />
          <stop offset="100%" stopColor="#FFE8CC" />
        </linearGradient>
        <linearGradient id="devcat-patch" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F7B27C" />
          <stop offset="100%" stopColor="#F2A063" />
        </linearGradient>
        <linearGradient id="devcat-scarf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7FD8C4" />
          <stop offset="100%" stopColor="#4FBFA8" />
        </linearGradient>
        <linearGradient id="devcat-pad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3D3A52" />
          <stop offset="100%" stopColor="#2C2A3E" />
        </linearGradient>
      </defs>

      {/* 尾巴 */}
      {!head && (
        <g
          style={{
            transformBox: "fill-box",
            transformOrigin: "0% 100%",
            animation: idle ? "vn-tail 3.4s ease-in-out infinite" : undefined,
            ...anim,
          }}
        >
          <path
            d="M172,152 C206,150 214,122 196,108 C190,103 183,106 182,112 C181,118 187,120 190,123 C199,132 192,144 168,142 Z"
            fill="url(#devcat-fur)"
            stroke="#4B372F"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* 身体（head 模式省略） */}
      {!head && (
        <g>
          <ellipse cx="110" cy="156" rx="60" ry="42" fill="url(#devcat-fur)" stroke="#4B372F" strokeWidth="3" />
          {/* 肚皮 */}
          <ellipse cx="110" cy="163" rx="30" ry="24" fill="#FFFDF8" opacity="0.9" />
          {/* 前爪 */}
          <ellipse cx="84" cy="182" rx="15" ry="11" fill="#FFFDF8" stroke="#4B372F" strokeWidth="2.6" />
          <ellipse cx="136" cy="182" rx="15" ry="11" fill="#FFFDF8" stroke="#4B372F" strokeWidth="2.6" />
          {/* 手柄 */}
          <rect x="76" y="158" width="68" height="34" rx="17" fill="url(#devcat-pad)" stroke="#1F1D2C" strokeWidth="2.4" />
          <g fill="#8BE3C3">
            <rect x="86" y="168" width="12" height="4" rx="2" />
            <rect x="90" y="164" width="4" height="12" rx="2" />
          </g>
          <circle cx="124" cy="171" r="4.5" fill="#FF8F7A" />
          <circle cx="134" cy="178" r="4.5" fill="#FFD36B" />
          {/* 手柄小灯 */}
          <circle cx="110" cy="176" r="2.6" fill="#8BE3C3" style={{ animation: idle ? "vn-glow 2s ease-in-out infinite" : undefined }} />
        </g>
      )}

      {/* 头 */}
      <g
        style={{
          transformBox: "fill-box",
          transformOrigin: "center",
          animation: idle ? "vn-bob 4.2s ease-in-out infinite" : undefined,
          ...anim,
        }}
      >
        {/* 耳朵 */}
        <path d="M72,62 L58,20 L102,48 Z" fill="url(#devcat-fur)" stroke="#4B372F" strokeWidth="3" strokeLinejoin="round" />
        <path d="M148,62 L162,20 L118,48 Z" fill="url(#devcat-fur)" stroke="#4B372F" strokeWidth="3" strokeLinejoin="round" />
        <path d="M74,56 L66,32 L92,48 Z" fill="#FFC3C3" />
        <path d="M146,56 L154,32 L128,48 Z" fill="#FFC3C3" />

        {/* 脸 */}
        <circle cx="110" cy="94" r="56" fill="url(#devcat-fur)" stroke="#4B372F" strokeWidth="3" />
        {/* 橘色斑块 */}
        <path
          d="M110,40 C126,40 142,50 150,64 C136,70 120,72 110,72 C100,72 84,70 70,64 C78,50 94,40 110,40 Z"
          fill="url(#devcat-patch)"
          opacity="0.92"
        />
        {/* 眼睛 */}
        <g
          style={{
            transformBox: "fill-box",
            transformOrigin: "center",
            animation: idle ? "vn-blink 5.2s infinite" : undefined,
            ...anim,
          }}
        >
          <ellipse cx="89" cy="98" rx="9" ry="11" fill="#3D2B2B" />
          <ellipse cx="131" cy="98" rx="9" ry="11" fill="#3D2B2B" />
          <circle cx="92" cy="94" r="3.2" fill="#FFFFFF" />
          <circle cx="134" cy="94" r="3.2" fill="#FFFFFF" />
          <circle cx="86" cy="102" r="1.7" fill="#FFFFFF" opacity="0.75" />
          <circle cx="128" cy="102" r="1.7" fill="#FFFFFF" opacity="0.75" />
        </g>
        {/* 腮红 */}
        <ellipse cx="72" cy="112" rx="10" ry="6" fill="#FFAFAF" opacity="0.65" />
        <ellipse cx="148" cy="112" rx="10" ry="6" fill="#FFAFAF" opacity="0.65" />
        {/* 鼻子 + 嘴 */}
        <path d="M104,108 L110,113 L116,108 Z" fill="#E88B7A" />
        <path
          d="M110,113 C110,120 104,123 100,120 M110,113 C110,120 116,123 120,120"
          fill="none"
          stroke="#4B372F"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* 胡须 */}
        <g stroke="#8A6A5A" strokeWidth="2" strokeLinecap="round" opacity="0.7">
          <path d="M60,102 L36,97" />
          <path d="M60,110 L34,110" />
          <path d="M160,102 L184,97" />
          <path d="M160,110 L186,110" />
        </g>
      </g>

      {/* 围巾 */}
      {!head && (
        <g>
          <path
            d="M72,138 C86,148 134,148 148,138 L146,150 C132,158 88,158 74,150 Z"
            fill="url(#devcat-scarf)"
            stroke="#2F8F7C"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M138,148 L152,176 L142,178 L128,152 Z" fill="url(#devcat-scarf)" stroke="#2F8F7C" strokeWidth="2.2" />
        </g>
      )}

      {/* 头饰小星 */}
      <g style={{ animation: idle ? "vn-spark 3.6s ease-in-out infinite" : undefined }}>
        <path
          d="M162,44 L165,52 L173,55 L165,58 L162,66 L159,58 L151,55 L159,52 Z"
          fill="#FFE08A"
          opacity="0.95"
        />
      </g>
    </svg>
  );
}
