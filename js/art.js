/* Pictures drawn for this app (original artwork): the school on the login page and the floating background.
   Moving parts are animated in css/style.css ("Login illustration"); they stand still when the phone asks for less motion. */

const ART = {
  kid({ x, y, cls, shirt, bottom, bag, skin, girl }) {
    return `<g transform="translate(${x} ${y})"><g class="art-kid ${cls}"><g class="kid-bob">
      <line class="leg l1" x1="-2.6" y1="25" x2="-2.6" y2="32" stroke="${skin}" stroke-width="2.6" stroke-linecap="round"/>
      <line class="leg l2" x1="2.6" y1="25" x2="2.6" y2="32" stroke="${skin}" stroke-width="2.6" stroke-linecap="round"/>
      <rect x="4" y="11" width="7" height="10" rx="2.4" fill="${bag}"/>
      <rect x="-5.5" y="10" width="11" height="12" rx="3.5" fill="${shirt}"/>
      ${girl ? `<path d="M-6.5 19 h13 l2 8 h-17z" fill="${bottom}"/>` : `<rect x="-5.5" y="19.5" width="11" height="6.5" rx="2" fill="${bottom}"/>`}
      <circle cy="5" r="5.6" fill="${skin}"/>
      <path d="M-5.7 4.2 a5.7 5.7 0 0 1 11.4 0 q-5.7-3.2-11.4 0z" fill="#1f2937"/>
      ${girl ? `<path d="M-5.2 4 q-2.6 5 -1 8" stroke="#1f2937" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M5.2 4 q2.6 5 1 8" stroke="#1f2937" stroke-width="2" fill="none" stroke-linecap="round"/>` : ""}
    </g></g></g>`;
  },

  win(x, y, w = 22, h = 18) {
    return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#bae6fd" stroke="#fff" stroke-width="2"/>
      <path d="M${x + w / 2} ${y} v${h} M${x} ${y + h / 2} h${w}" stroke="#fff" stroke-width="1.5"/>
      <rect class="art-glint" x="${x + 2}" y="${y + 2}" width="${w / 2 - 3}" height="${h / 2 - 3}" fill="#fff" opacity=".45"/></g>`;
  },

  /** the school building with children, trees, sun and clouds */
  school(sign) {
    const rays = Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="-31" x2="0" y2="-40" transform="rotate(${i * 30})"/>`).join("");
    const w = ART.win;
    return `
<svg class="school-art" viewBox="0 0 480 300" role="img" aria-label="${esc(sign)}" preserveAspectRatio="xMidYMax meet">
  <defs>
    <linearGradient id="artWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbeb"/><stop offset="1" stop-color="#fbe3b8"/></linearGradient>
    <linearGradient id="artRoof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4583c"/><stop offset="1" stop-color="#b0331f"/></linearGradient>
    <linearGradient id="artHill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7f3d0"/><stop offset="1" stop-color="#6ee7b7"/></linearGradient>
    <linearGradient id="artHill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4ade80"/><stop offset="1" stop-color="#22c55e"/></linearGradient>
    <radialGradient id="artSun"><stop offset="0" stop-color="#fef9c3"/><stop offset="1" stop-color="#fcd34d"/></radialGradient>
  </defs>
  <g class="art-sun" transform="translate(408 58)">
    <g class="art-rays" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round">${rays}</g>
    <circle r="25" fill="url(#artSun)"/>
  </g>
  <g class="art-cloud c1" fill="#fff"><ellipse cx="84" cy="62" rx="36" ry="13"/><ellipse cx="104" cy="52" rx="22" ry="16"/><ellipse cx="70" cy="54" rx="16" ry="12"/></g>
  <g class="art-cloud c2" fill="#fff" opacity=".9"><ellipse cx="292" cy="38" rx="28" ry="10"/><ellipse cx="306" cy="30" rx="16" ry="12"/><ellipse cx="282" cy="32" rx="12" ry="9"/></g>
  <g class="art-birds" stroke="#334155" stroke-width="2" fill="none" stroke-linecap="round">
    <path d="M150 78 q6 -6 12 0 q6 -6 12 0"/><path d="M182 64 q4 -4 8 0 q4 -4 8 0"/>
  </g>
  <path d="M0 226 C 90 192, 170 204, 250 214 S 410 188, 480 210 L480 300 L0 300Z" fill="url(#artHill1)"/>
  <path d="M0 256 C 130 236, 310 240, 480 250 L480 300 L0 300Z" fill="url(#artHill2)"/>
  <path d="M226 257 L254 257 L306 300 L174 300Z" fill="#fde68a"/>

  <g class="art-tree t1"><rect x="44" y="204" width="8" height="44" rx="2" fill="#92400e"/><circle cx="48" cy="192" r="23" fill="#16a34a"/><circle cx="33" cy="204" r="14" fill="#22c55e"/><circle cx="63" cy="202" r="15" fill="#15803d"/></g>
  <g class="art-tree t2"><rect x="430" y="210" width="7" height="40" rx="2" fill="#92400e"/><circle cx="433" cy="200" r="20" fill="#15803d"/><circle cx="420" cy="210" r="12" fill="#22c55e"/><circle cx="446" cy="208" r="13" fill="#16a34a"/></g>

  <line x1="398" y1="112" x2="398" y2="252" stroke="#64748b" stroke-width="3" stroke-linecap="round"/>
  <circle cx="398" cy="110" r="3.4" fill="#f59e0b"/>
  <path class="art-flag" d="M400 115 q12 -6 24 0 t24 0 v20 q-12 6 -24 0 t-24 0z" fill="var(--accent, #f59e0b)"/>

  <rect x="102" y="172" width="54" height="84" fill="url(#artWall)" stroke="#e9cf9e"/>
  <path d="M96 175 L129 150 L162 175Z" fill="url(#artRoof)"/>
  <rect x="324" y="172" width="54" height="84" fill="url(#artWall)" stroke="#e9cf9e"/>
  <path d="M318 175 L351 150 L384 175Z" fill="url(#artRoof)"/>
  ${w(112, 188, 15, 15)}${w(133, 188, 15, 15)}${w(112, 218, 15, 15)}${w(133, 218, 15, 15)}
  ${w(334, 188, 15, 15)}${w(355, 188, 15, 15)}${w(334, 218, 15, 15)}${w(355, 218, 15, 15)}

  <rect x="150" y="150" width="180" height="106" fill="url(#artWall)" stroke="#e9cf9e"/>
  <path d="M138 155 L240 102 L342 155Z" fill="url(#artRoof)"/>
  <circle cx="240" cy="134" r="12.5" fill="#fff" stroke="#9a2b19" stroke-width="2"/>
  <line x1="240" y1="134" x2="240" y2="127" stroke="#1f2937" stroke-width="2" stroke-linecap="round"/>
  <line class="art-hand" x1="240" y1="134" x2="246" y2="134" stroke="#1f2937" stroke-width="1.6" stroke-linecap="round"/>
  <rect x="190" y="159" width="100" height="21" rx="5" fill="var(--primary, #1e3a8a)"/>
  <text x="240" y="174" text-anchor="middle" font-size="12.5" font-weight="700" fill="#fff" font-family="Noto Sans Devanagari, Inter, sans-serif">${esc(sign)}</text>
  ${w(162, 190)}${w(192, 190)}${w(266, 190)}${w(296, 190)}
  ${w(162, 222)}${w(192, 222)}${w(266, 222)}${w(296, 222)}
  <path d="M225 256 V222 a15 15 0 0 1 30 0 V256Z" fill="#9a4a14"/>
  <path d="M240 207 V256" stroke="#7c3a0e" stroke-width="1.5"/>
  <circle cx="236" cy="240" r="1.6" fill="#fcd34d"/><circle cx="244" cy="240" r="1.6" fill="#fcd34d"/>
  <rect x="217" y="256" width="46" height="5" rx="1" fill="#e5e7eb"/><rect x="211" y="260" width="58" height="5" rx="1" fill="#d1d5db"/>

  ${ART.kid({ x: 196, y: 262, cls: "k1", shirt: "#ffffff", bottom: "#1e40af", bag: "#ef4444", skin: "#b9774a" })}
  ${ART.kid({ x: 286, y: 266, cls: "k2", shirt: "#ffffff", bottom: "#0f766e", bag: "#8b5cf6", skin: "#a8673d", girl: true })}
  ${ART.kid({ x: 150, y: 270, cls: "k3", shirt: "#e0f2fe", bottom: "#1e40af", bag: "#f59e0b", skin: "#c68642" })}
</svg>`;
  },

  /** slowly floating school things behind the login card */
  floaters() {
    const items = [
      ["book", 6, 18, 34, 0], ["award", 88, 12, 30, 1.5], ["sparkles", 16, 70, 26, 3], ["notebook", 92, 62, 32, 2.2],
      ["calendar", 48, 88, 24, 4], ["users", 70, 30, 24, 5], ["T:A+", 30, 8, 30, 2.6], ["T:१००", 80, 84, 28, 1], ["T:✓", 4, 46, 30, 3.6], ["T:अ", 58, 6, 26, 4.4],
    ];
    return items.map(([n, x, y, size, d], i) =>
      `<span class="fl" style="left:${x}%;top:${y}%;font-size:${size}px;animation-delay:-${d}s;animation-duration:${8 + (i % 4) * 2}s">${n.startsWith("T:") ? esc(n.slice(2)) : icon(n)}</span>`).join("");
  },
};
