/**
 * Subtle pixel-art ultra-modern apocalyptic megacity skyline backdrop for the landing page hero.
 * Uses dark ruined tower silhouettes backlit by a calm slate-violet twilight haze, crisp pixel
 * rim-lights along fractured rooflines, a severed skybridge across the center gap, and sparse
 * micro-neon window accents so the city reads clearly yet stays understated behind hero copy.
 */
export function LandingCityBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Calm dark twilight horizon backlight (lets dark ruined silhouettes stand out subtly) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 62% at 50% 82%, rgba(124, 92, 196, 0.22) 0%, rgba(76, 62, 128, 0.12) 42%, rgba(18, 20, 30, 0.04) 72%, transparent 100%), linear-gradient(180deg, rgba(12, 13, 16, 0.25) 0%, rgba(28, 25, 46, 0.34) 68%, rgba(16, 15, 24, 0.65) 100%)',
        }}
      />

      {/* Crisp pixel-art ruined megacity panorama */}
      <svg
        viewBox="0 0 480 220"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        focusable="false"
        className="pixel-canvas absolute inset-0 h-full w-full"
      >
        {/* Subtle Bayer-style horizon haze bands behind distant skyline */}
        <g opacity="0.28">
          <rect x="0" y="108" width="480" height="24" fill="#231f38" />
          <rect x="0" y="132" width="480" height="32" fill="#2c2445" />
          <rect x="0" y="164" width="480" height="56" fill="#211c36" />
        </g>

        {/* Fractured pixel eclipse orb in the open center gap between headline and stage card */}
        <g opacity="0.34">
          <rect x="218" y="24" width="16" height="2" fill="#ddd6fe" />
          <rect x="212" y="26" width="28" height="2" fill="#ddd6fe" />
          <rect x="208" y="28" width="36" height="4" fill="#c4b5fd" />
          <rect x="205" y="32" width="42" height="6" fill="#a78bfa" />
          <rect x="204" y="38" width="44" height="6" fill="#a78bfa" />
          <rect x="204" y="46" width="44" height="4" fill="#8b5cf6" />
          <rect x="206" y="52" width="40" height="4" fill="#8b5cf6" />
          <rect x="210" y="58" width="32" height="3" fill="#7c3aed" />
          <rect x="216" y="63" width="20" height="2" fill="#6d28d9" />
          {/* Eclipse dark shadow crescent */}
          <rect x="220" y="30" width="20" height="16" fill="#131220" />
          <rect x="216" y="34" width="26" height="10" fill="#131220" />
        </g>

        {/* Subtle pixel sky dust / signal motes */}
        <g opacity="0.52">
          <rect x="26" y="22" width="2" height="2" fill="#c4b5fd" />
          <rect x="88" y="34" width="2" height="1" fill="#a78bfa" />
          <rect x="148" y="18" width="2" height="2" fill="#22d3ee" />
          <rect x="184" y="48" width="2" height="2" fill="#a78bfa" />
          <rect x="264" y="32" width="2" height="2" fill="#f472b6" />
          <rect x="312" y="20" width="2" height="1" fill="#c4b5fd" />
          <rect x="396" y="28" width="2" height="2" fill="#22d3ee" />
          <rect x="452" y="36" width="2" height="2" fill="#a78bfa" />
        </g>

        {/* Layer 1: Distant Misty Megastructure Silhouettes */}
        <g fill="#191828">
          <rect x="0" y="52" width="28" height="168" />
          <rect x="32" y="76" width="26" height="144" />
          <rect x="40" y="58" width="10" height="18" />
          <rect x="44" y="40" width="2" height="18" />
          <rect x="66" y="62" width="34" height="158" />
          <rect x="74" y="46" width="18" height="16" />
          <rect x="108" y="84" width="30" height="136" />
          <rect x="144" y="98" width="26" height="122" />
          <rect x="152" y="84" width="10" height="14" />

          {/* Center-gap stepped distant ruined skyline (clearly visible between left & right columns) */}
          <rect x="176" y="114" width="20" height="106" />
          <rect x="180" y="104" width="10" height="10" />
          <rect x="200" y="128" width="22" height="92" />
          <rect x="226" y="120" width="18" height="100" />
          <rect x="232" y="106" width="6" height="14" />
          <rect x="234" y="94" width="2" height="12" />
          <rect x="248" y="132" width="20" height="88" />
          <rect x="272" y="112" width="24" height="108" />
          <rect x="278" y="98" width="12" height="14" />

          {/* Far right distant arcologies */}
          <rect x="304" y="82" width="32" height="138" />
          <rect x="344" y="54" width="36" height="166" />
          <rect x="354" y="38" width="16" height="16" />
          <rect x="361" y="20" width="2" height="18" />
          <rect x="388" y="70" width="32" height="150" />
          <rect x="428" y="48" width="52" height="172" />
          <rect x="440" y="34" width="20" height="14" />
        </g>

        {/* Subtle horizon rim outline on distant skyline so silhouette separates cleanly */}
        <g fill="#3a3357" opacity="0.6">
          <rect x="0" y="52" width="28" height="1" />
          <rect x="40" y="58" width="10" height="1" />
          <rect x="74" y="46" width="18" height="1" />
          <rect x="108" y="84" width="30" height="1" />
          <rect x="152" y="84" width="10" height="1" />
          <rect x="180" y="104" width="10" height="1" />
          <rect x="200" y="128" width="22" height="1" />
          <rect x="226" y="120" width="18" height="1" />
          <rect x="248" y="132" width="20" height="1" />
          <rect x="278" y="98" width="12" height="1" />
          <rect x="354" y="38" width="16" height="1" />
          <rect x="440" y="34" width="20" height="1" />
        </g>

        {/* Layer 2: Foreground Dark Ruined Ultra-Modern Glass Towers */}
        <g fill="#101119">
          {/* Left Ruined Monolith A (fractured upper corner) */}
          <rect x="2" y="74" width="36" height="146" />
          <rect x="6" y="62" width="22" height="12" />
          <rect x="10" y="54" width="10" height="8" />
          {/* Broken notch exposing distant sky */}
          <rect x="28" y="74" width="10" height="12" fill="#231f38" opacity="0.55" />
          <rect x="32" y="86" width="6" height="8" fill="#231f38" opacity="0.45" />

          {/* Left Slender Spire B */}
          <rect x="48" y="58" width="28" height="162" />
          <rect x="52" y="44" width="18" height="14" />
          <rect x="60" y="26" width="2" height="18" />
          <rect x="55" y="34" width="2" height="10" />

          {/* Left Mid Shattered Tower C */}
          <rect x="86" y="96" width="38" height="124" />
          <rect x="92" y="86" width="24" height="10" />
          <rect x="110" y="86" width="6" height="6" fill="#191828" />

          {/* Left-Center Ruined Block D */}
          <rect x="134" y="124" width="32" height="96" />
          <rect x="138" y="114" width="18" height="10" />
          <rect x="150" y="114" width="6" height="6" fill="#231f38" opacity="0.5" />

          {/* Center-Gap Low Ruined Pylon */}
          <rect x="208" y="156" width="18" height="64" />
          <rect x="234" y="164" width="22" height="56" />

          {/* Right-Center Holo-Tower E */}
          <rect x="278" y="122" width="32" height="98" />
          <rect x="284" y="110" width="18" height="12" />
          <rect x="296" y="110" width="6" height="6" fill="#231f38" opacity="0.5" />

          {/* Right Tall Twin-Tier Spire F */}
          <rect x="322" y="74" width="36" height="146" />
          <rect x="328" y="58" width="24" height="16" />
          <rect x="334" y="48" width="12" height="10" />
          <rect x="339" y="28" width="2" height="20" />
          <rect x="322" y="74" width="8" height="10" fill="#191828" />

          {/* Far Right Monoliths G & H (peeking outside the preview card on wide screens) */}
          <rect x="372" y="90" width="34" height="130" />
          <rect x="378" y="78" width="20" height="12" />
          <rect x="416" y="64" width="44" height="156" />
          <rect x="424" y="52" width="24" height="12" />
          <rect x="444" y="64" width="16" height="14" fill="#191828" />
          <rect x="464" y="88" width="16" height="132" />
        </g>

        {/* Crisp Architectural Rim-Light Edges & Glass Curtain Bays */}
        <g fill="#463d69" opacity="0.65">
          {/* Roopline highlights */}
          <rect x="6" y="62" width="22" height="1" />
          <rect x="10" y="54" width="10" height="1" />
          <rect x="52" y="44" width="18" height="1" />
          <rect x="92" y="86" width="18" height="1" />
          <rect x="138" y="114" width="12" height="1" />
          <rect x="208" y="156" width="18" height="1" />
          <rect x="234" y="164" width="22" height="1" />
          <rect x="284" y="110" width="12" height="1" />
          <rect x="328" y="58" width="24" height="1" />
          <rect x="334" y="48" width="12" height="1" />
          <rect x="424" y="52" width="24" height="1" />
          <rect x="464" y="88" width="16" height="1" />

          {/* Vertical glass edge lines */}
          <rect x="48" y="58" width="1" height="162" />
          <rect x="75" y="58" width="1" height="162" />
          <rect x="134" y="124" width="1" height="96" />
          <rect x="165" y="124" width="1" height="96" />
          <rect x="278" y="122" width="1" height="98" />
          <rect x="309" y="122" width="1" height="98" />
          <rect x="322" y="84" width="1" height="136" />
          <rect x="357" y="74" width="1" height="146" />
          <rect x="416" y="64" width="1" height="156" />
          <rect x="464" y="88" width="1" height="132" />
        </g>

        {/* Faint Curtain-Wall Spandrel Grids */}
        <g fill="#262238" opacity="0.7">
          <rect x="6" y="98" width="26" height="1" />
          <rect x="6" y="122" width="26" height="1" />
          <rect x="6" y="146" width="26" height="1" />
          <rect x="52" y="82" width="20" height="1" />
          <rect x="52" y="108" width="20" height="1" />
          <rect x="52" y="134" width="20" height="1" />
          <rect x="138" y="140" width="24" height="1" />
          <rect x="138" y="160" width="24" height="1" />
          <rect x="282" y="138" width="24" height="1" />
          <rect x="282" y="158" width="24" height="1" />
          <rect x="422" y="92" width="32" height="1" />
          <rect x="422" y="118" width="32" height="1" />
          <rect x="422" y="144" width="32" height="1" />
        </g>

        {/* Severed Futuristic Skybridge across the Open Center Canyon */}
        <g>
          {/* Left broken span */}
          <rect x="150" y="140" width="60" height="5" fill="#1c1b2c" />
          <rect x="150" y="140" width="60" height="1" fill="#52467a" opacity="0.75" />
          <rect x="210" y="140" width="7" height="3" fill="#1c1b2c" />
          <rect x="206" y="145" width="1" height="10" fill="#463d69" />
          <rect x="212" y="143" width="1" height="16" fill="#463d69" />
          <rect x="174" y="145" width="5" height="75" fill="#141321" />

          {/* Right broken span */}
          <rect x="242" y="138" width="56" height="5" fill="#1c1b2c" />
          <rect x="242" y="138" width="56" height="1" fill="#52467a" opacity="0.75" />
          <rect x="235" y="138" width="7" height="3" fill="#1c1b2c" />
          <rect x="238" y="141" width="1" height="14" fill="#463d69" />
          <rect x="244" y="143" width="1" height="9" fill="#463d69" />
          <rect x="268" y="143" width="5" height="77" fill="#141321" />

          {/* Violet under-deck telemetry strip */}
          <rect x="156" y="144" width="20" height="1" fill="#a78bfa" opacity="0.7" />
          <rect x="182" y="144" width="14" height="1" fill="#a78bfa" opacity="0.45" />
          <rect x="248" y="142" width="18" height="1" fill="#a78bfa" opacity="0.7" />
          <rect x="272" y="142" width="14" height="1" fill="#22d3ee" opacity="0.5" />
        </g>

        {/* Restrained Violet-First Pixel Window Slits, Neon Edge Strips & Rooftop Beacons */}
        <g>
          {/* Left monoliths */}
          <rect x="8" y="80" width="2" height="16" fill="#a78bfa" opacity="0.58" />
          <rect x="8" y="100" width="2" height="10" fill="#a78bfa" opacity="0.35" />
          <rect x="18" y="92" width="5" height="2" fill="#c4b5fd" opacity="0.5" />
          <rect x="22" y="114" width="4" height="2" fill="#22d3ee" opacity="0.45" />
          <rect x="14" y="138" width="6" height="2" fill="#a78bfa" opacity="0.45" />

          <rect x="60" y="24" width="2" height="2" fill="#a78bfa" opacity="0.85" />
          <rect x="51" y="66" width="2" height="22" fill="#a78bfa" opacity="0.65" />
          <rect x="51" y="92" width="2" height="12" fill="#a78bfa" opacity="0.35" />
          <rect x="60" y="76" width="5" height="2" fill="#c4b5fd" opacity="0.55" />
          <rect x="64" y="102" width="4" height="2" fill="#f472b6" opacity="0.48" />
          <rect x="58" y="128" width="5" height="2" fill="#a78bfa" opacity="0.45" />
          <rect x="62" y="156" width="4" height="2" fill="#22d3ee" opacity="0.4" />

          <rect x="94" y="106" width="5" height="2" fill="#22d3ee" opacity="0.5" />
          <rect x="104" y="120" width="5" height="2" fill="#a78bfa" opacity="0.52" />
          <rect x="96" y="136" width="6" height="2" fill="#a78bfa" opacity="0.4" />

          {/* Center-gap architectural glows (clearly visible between left text and right card) */}
          <rect x="140" y="130" width="5" height="2" fill="#a78bfa" opacity="0.55" />
          <rect x="148" y="148" width="4" height="2" fill="#c4b5fd" opacity="0.45" />
          <rect x="156" y="168" width="4" height="2" fill="#22d3ee" opacity="0.45" />
          <rect x="184" y="122" width="3" height="2" fill="#a78bfa" opacity="0.55" />
          <rect x="206" y="136" width="3" height="2" fill="#22d3ee" opacity="0.48" />
          <rect x="234" y="92" width="2" height="2" fill="#a78bfa" opacity="0.8" />
          <rect x="230" y="128" width="3" height="2" fill="#c4b5fd" opacity="0.5" />
          <rect x="214" y="166" width="5" height="2" fill="#a78bfa" opacity="0.55" />
          <rect x="240" y="174" width="6" height="2" fill="#a78bfa" opacity="0.5" />
          <rect x="246" y="186" width="4" height="2" fill="#f472b6" opacity="0.45" />

          {/* Floating broken hologram sign on center-right edge */}
          <rect x="256" y="106" width="16" height="9" fill="#161428" opacity="0.85" />
          <rect x="256" y="106" width="16" height="1" fill="#a78bfa" opacity="0.72" />
          <rect x="256" y="114" width="11" height="1" fill="#a78bfa" opacity="0.55" />
          <rect x="256" y="106" width="1" height="9" fill="#a78bfa" opacity="0.6" />
          <rect x="259" y="109" width="8" height="1" fill="#c4b5fd" opacity="0.68" />
          <rect x="259" y="111" width="5" height="1" fill="#22d3ee" opacity="0.6" />

          {/* Right towers */}
          <rect x="286" y="128" width="5" height="2" fill="#a78bfa" opacity="0.55" />
          <rect x="292" y="146" width="5" height="2" fill="#34d399" opacity="0.45" />

          <rect x="339" y="26" width="2" height="2" fill="#f472b6" opacity="0.8" />
          <rect x="353" y="82" width="2" height="22" fill="#a78bfa" opacity="0.62" />
          <rect x="334" y="90" width="5" height="2" fill="#22d3ee" opacity="0.5" />
          <rect x="338" y="116" width="6" height="2" fill="#a78bfa" opacity="0.5" />

          <rect x="422" y="76" width="2" height="22" fill="#a78bfa" opacity="0.62" />
          <rect x="422" y="104" width="2" height="12" fill="#a78bfa" opacity="0.38" />
          <rect x="434" y="84" width="6" height="2" fill="#22d3ee" opacity="0.52" />
          <rect x="432" y="110" width="6" height="2" fill="#a78bfa" opacity="0.55" />
          <rect x="440" y="136" width="5" height="2" fill="#f472b6" opacity="0.45" />
          <rect x="468" y="102" width="4" height="2" fill="#c4b5fd" opacity="0.55" />
          <rect x="470" y="126" width="4" height="2" fill="#a78bfa" opacity="0.5" />
        </g>

        {/* Subtle elevated expressway silhouette along the bottom horizon */}
        <g opacity="0.55">
          <rect x="0" y="205" width="480" height="15" fill="#0d0e15" />
          <rect x="0" y="205" width="480" height="1" fill="#3a3357" />
          <rect x="225" y="207" width="2" height="4" fill="#a78bfa" />
          <rect x="225" y="214" width="2" height="5" fill="#a78bfa" />
        </g>
      </svg>

      {/* Light directional readability scrim: keeps hero typography crisp while skyline reads subtly */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(12, 13, 16, 0.56) 0%, rgba(12, 13, 16, 0.34) 38%, rgba(12, 13, 16, 0.08) 54%, rgba(12, 13, 16, 0.28) 100%), linear-gradient(180deg, rgba(12, 13, 16, 0.45) 0%, rgba(12, 13, 16, 0.04) 44%, rgba(12, 13, 16, 0.78) 100%)',
        }}
      />
    </div>
  );
}
