// Simple pictures for the CVC words, drawn for this app (no outside image library).
// Words that are hard to picture (sat, ran, bit, fit, hit, big, not, fed, led, fun) have none.
(function(){
  const K = '#2a2a2a', SKIN = '#f6c9a0';
  const P = {
    cat:`<path d="M27 42 L31 16 L47 31Z" fill="#f2a65a"/><path d="M73 42 L69 16 L53 31Z" fill="#f2a65a"/><circle cx="50" cy="56" r="28" fill="#f2a65a"/>
      <circle cx="40" cy="52" r="3.5" fill="${K}"/><circle cx="60" cy="52" r="3.5" fill="${K}"/><path d="M46 62 L54 62 L50 67Z" fill="#e8735a"/>
      <path d="M50 67 Q46 73 42 70 M50 67 Q54 73 58 70 M28 62 L41 62 M28 69 L41 66 M72 62 L59 62 M72 69 L59 66" fill="none"/>`,
    bat:`<path d="M42 46 Q26 28 6 36 Q14 46 11 57 Q22 50 26 61 Q33 52 42 57Z" fill="#6a5a9e"/><path d="M58 46 Q74 28 94 36 Q86 46 89 57 Q78 50 74 61 Q67 52 58 57Z" fill="#6a5a9e"/>
      <path d="M43 40 L44 29 L49 37 M57 40 L56 29 L51 37" fill="#4b3f78"/><ellipse cx="50" cy="52" rx="10" ry="15" fill="#4b3f78"/><circle cx="46" cy="47" r="2.5" fill="#fff" stroke="none"/><circle cx="54" cy="47" r="2.5" fill="#fff" stroke="none"/>`,
    hat:`<path d="M28 72 L32 30 Q50 22 68 30 L72 72Z" fill="#2b5fa8"/><path d="M30 58 L70 58 L71 66 L29 66Z" fill="#e8735a"/><ellipse cx="50" cy="73" rx="40" ry="8" fill="#2b5fa8"/>`,
    mat:`<path d="M14 60 L86 60 L95 84 L5 84Z" fill="#c98a12"/><path d="M22 66 L78 66 L83 78 L17 78Z" fill="#e8b84a"/><path d="M8 84 L8 88 M20 84 L20 88 M32 84 L32 88 M44 84 L44 88 M56 84 L56 88 M68 84 L68 88 M80 84 L80 88 M92 84 L92 88"/>`,
    rat:`<path d="M20 64 Q4 62 8 77 Q12 87 26 82" fill="none"/><ellipse cx="44" cy="62" rx="26" ry="16" fill="#a8afb9"/><path d="M62 50 Q86 56 91 63 Q82 72 62 72Z" fill="#a8afb9"/>
      <circle cx="66" cy="47" r="8" fill="#f4b6b6"/><circle cx="78" cy="58" r="2.5" fill="${K}"/><circle cx="91" cy="63" r="2.5" fill="#e8735a"/>`,
    can:`<path d="M30 22 L30 80 Q50 88 70 80 L70 22" fill="#d0d5dd"/><path d="M30 38 L70 38 L70 64 L30 64Z" fill="#e8735a"/><ellipse cx="50" cy="22" rx="20" ry="6" fill="#eef1f5"/>`,
    fan:`<path d="M47 66 L53 66 L53 84 L47 84Z" fill="#9aa4b2"/><ellipse cx="50" cy="86" rx="20" ry="5" fill="#9aa4b2"/><circle cx="50" cy="40" r="28" fill="#e6eefa"/>
      <ellipse cx="50" cy="26" rx="7" ry="13" fill="#2b5fa8"/><ellipse cx="38" cy="47" rx="7" ry="13" fill="#2b5fa8" transform="rotate(120 38 47)"/><ellipse cx="62" cy="47" rx="7" ry="13" fill="#2b5fa8" transform="rotate(240 62 47)"/><circle cx="50" cy="40" r="5" fill="${K}"/>`,
    man:`<path d="M38 70 L38 92 L48 92 L49 72 M51 72 L52 92 L62 92 L62 70" fill="#2b5fa8"/><path d="M32 42 Q50 34 68 42 L66 72 L34 72Z" fill="#2f8f5b"/><path d="M32 44 L24 66 M68 44 L76 66" fill="none" stroke-width="6"/>
      <circle cx="50" cy="24" r="13" fill="${SKIN}"/><path d="M38 20 Q50 6 62 20Z" fill="#5a3a1a"/><circle cx="45" cy="25" r="2" fill="${K}"/><circle cx="55" cy="25" r="2" fill="${K}"/>`,
    pan:`<path d="M68 52 L95 44 L97 51 L71 61Z" fill="#8a5a2b"/><ellipse cx="40" cy="58" rx="31" ry="17" fill="#444"/><ellipse cx="40" cy="56" rx="24" ry="11" fill="#6b6b6b"/>`,
    van:`<path d="M8 70 L8 40 Q8 30 18 30 L64 30 L82 48 L92 52 L92 70Z" fill="#2b5fa8"/><path d="M16 37 L36 37 L36 50 L16 50Z M41 37 L60 37 L60 50 L41 50Z M65 36 L77 49 L65 49Z" fill="#cfe3ff"/>
      <circle cx="27" cy="72" r="9" fill="#333"/><circle cx="73" cy="72" r="9" fill="#333"/><circle cx="27" cy="72" r="3" fill="#ccc"/><circle cx="73" cy="72" r="3" fill="#ccc"/>`,
    cap:`<path d="M46 62 L90 62 Q97 70 88 73 L46 70Z" fill="#c2412d"/><path d="M18 64 Q18 30 48 30 Q78 30 78 64Z" fill="#e8735a"/><path d="M48 30 L48 64" fill="none"/><circle cx="48" cy="29" r="3.5" fill="#c2412d"/>`,
    map:`<path d="M12 24 L36 16 L64 24 L88 16 L88 76 L64 84 L36 76 L12 84Z" fill="#fdf3d8"/><path d="M36 16 L36 76 M64 24 L64 84" fill="none"/>
      <path d="M22 66 Q40 48 52 58 Q64 66 72 38" fill="none" stroke="#c2412d" stroke-dasharray="5 4"/><path d="M68 30 L78 40 M78 30 L68 40" stroke="#c2412d" stroke-width="4"/>`,
    tap:`<path d="M14 30 L66 30 Q82 30 82 44 L82 54 L70 54 L70 44 Q70 42 66 42 L14 42Z" fill="#9aa4b2"/><path d="M38 18 L46 18 L46 30 L38 30Z" fill="#9aa4b2"/><path d="M28 13 L56 13 L56 19 L28 19Z" fill="#c2412d"/>
      <path d="M76 62 Q81 69 76 73 Q71 69 76 62Z M76 78 Q81 85 76 89 Q71 85 76 78Z" fill="#4aa3df"/>`,
    nap:`<ellipse cx="46" cy="70" rx="36" ry="14" fill="#e6eefa"/><circle cx="44" cy="56" r="17" fill="${SKIN}"/><path d="M28 52 Q44 30 60 52" fill="#5a3a1a"/>
      <path d="M35 59 Q39 62 43 59 M48 59 Q52 62 56 59" fill="none"/><path d="M66 16 L80 16 L66 30 L80 30 M82 36 L91 36 L82 45 L91 45" fill="none" stroke="#2b5fa8"/>`,
    pig:`<path d="M28 34 L29 14 L44 28Z" fill="#f39bb0"/><path d="M72 34 L71 14 L56 28Z" fill="#f39bb0"/><circle cx="50" cy="54" r="29" fill="#f7b5c4"/>
      <ellipse cx="50" cy="63" rx="13" ry="9" fill="#f39bb0"/><circle cx="46" cy="63" r="2.5" fill="${K}"/><circle cx="54" cy="63" r="2.5" fill="${K}"/><circle cx="39" cy="47" r="3.5" fill="${K}"/><circle cx="61" cy="47" r="3.5" fill="${K}"/>`,
    wig:`<g fill="#f2b632"><circle cx="30" cy="48" r="13"/><circle cx="36" cy="32" r="13"/><circle cx="50" cy="25" r="14"/><circle cx="64" cy="32" r="13"/><circle cx="70" cy="48" r="13"/><circle cx="28" cy="64" r="11"/><circle cx="72" cy="64" r="11"/></g>
      <circle cx="50" cy="60" r="18" fill="${SKIN}"/><path d="M34 50 Q50 36 66 50 Q60 44 50 46 Q40 44 34 50Z" fill="#f2b632"/><circle cx="44" cy="60" r="2.5" fill="${K}"/><circle cx="56" cy="60" r="2.5" fill="${K}"/><path d="M45 68 Q50 72 55 68" fill="none"/>`,
    dig:`<path d="M6 86 Q50 58 94 86Z" fill="#8a5a2b"/><path d="M68 10 L52 58" stroke="#8a5a2b" stroke-width="7"/><path d="M60 10 L76 14" stroke-width="6"/><path d="M42 54 L62 61 L55 80 Q44 82 40 70Z" fill="#9aa4b2"/>`,
    sit:`<path d="M58 22 L64 22 L64 62 L58 62Z" fill="#c98a12"/><path d="M28 58 L64 58 L64 64 L28 64Z" fill="#c98a12"/><path d="M30 64 L30 90 M62 64 L62 90" stroke-width="4"/>
      <path d="M46 36 L48 56 L30 56 L30 82 L22 82" fill="none" stroke="#2f8f5b" stroke-width="8"/><path d="M47 40 L36 50" stroke="#2f8f5b" stroke-width="6"/><circle cx="46" cy="26" r="10" fill="${SKIN}"/>`,
    bin:`<path d="M28 30 L72 30 L66 88 L34 88Z" fill="#2f8f5b"/><path d="M22 22 L78 22 L78 30 L22 30Z" fill="#26754a"/><path d="M42 14 L58 14 L58 22 M42 14 L42 22" fill="none"/>
      <path d="M41 40 L43 78 M50 40 L50 78 M59 40 L57 78" fill="none" stroke="#bfe5cc"/>`,
    pin:`<path d="M50 58 L50 92" stroke="#888" stroke-width="3"/><ellipse cx="50" cy="53" rx="20" ry="6" fill="#c2412d"/><path d="M40 24 L43 52 L57 52 L60 24Z" fill="#e8735a"/><ellipse cx="50" cy="23" rx="18" ry="7" fill="#c2412d"/>`,
    tin:`<path d="M18 44 L18 74 Q50 88 82 74 L82 44" fill="#9aa4b2"/><path d="M18 56 Q50 68 82 56 L82 62 Q50 74 18 62Z" fill="#c2412d"/><ellipse cx="50" cy="44" rx="32" ry="10" fill="#d0d5dd"/>`,
    win:`<path d="M31 24 Q16 24 18 36 Q20 44 32 44 M69 24 Q84 24 82 36 Q80 44 68 44" fill="none" stroke="#c98a12" stroke-width="5"/><path d="M30 16 L70 16 L68 44 Q66 58 50 60 Q34 58 32 44Z" fill="#f2b632"/>
      <path d="M46 60 L54 60 L54 72 L46 72Z" fill="#f2b632"/><path d="M33 72 L67 72 L67 84 L33 84Z" fill="#c98a12"/><path d="M50 26 L53 34 L61 34 L55 39 L57 47 L50 42 L43 47 L45 39 L39 34 L47 34Z" fill="#fff" stroke="none"/>`,
    hop:`<path d="M8 86 Q22 22 44 40" fill="none" stroke="#9aa4b2" stroke-dasharray="4 5"/><ellipse cx="60" cy="62" rx="26" ry="18" fill="#5fb36a"/><circle cx="49" cy="43" r="9" fill="#5fb36a"/><circle cx="71" cy="43" r="9" fill="#5fb36a"/>
      <circle cx="49" cy="43" r="5" fill="#fff"/><circle cx="71" cy="43" r="5" fill="#fff"/><circle cx="50" cy="44" r="2.5" fill="${K}"/><circle cx="72" cy="44" r="2.5" fill="${K}"/><path d="M50 64 Q60 71 70 64" fill="none"/>
      <path d="M38 74 Q28 86 40 88 M82 74 Q92 86 80 88" fill="none" stroke="#3f8f4a" stroke-width="5"/>`,
    mop:`<path d="M72 8 L48 62" stroke="#8a5a2b" stroke-width="6"/><path d="M34 60 L62 60 L68 90 L28 90Z" fill="#e6eefa"/><path d="M36 64 L32 88 M43 64 L41 89 M50 64 L50 90 M57 64 L59 89 M64 64 L65 88" fill="none" stroke="#9aa4b2"/>`,
    pop:`<ellipse cx="42" cy="44" rx="22" ry="26" fill="#e8735a"/><path d="M38 70 L46 70 L42 76Z" fill="#e8735a"/><path d="M42 76 Q38 86 44 94" fill="none" stroke-width="2"/>
      <path d="M72 18 L84 8 M78 32 L94 30 M70 8 L70 0 M76 46 L88 52" fill="none" stroke="#f2b632" stroke-width="4"/>`,
    top:`<path d="M50 90 L22 52 Q22 36 50 32 Q78 36 78 52Z" fill="#2b5fa8"/><path d="M24 50 Q50 62 76 50 L72 58 Q50 70 28 58Z" fill="#f2b632"/><path d="M46 16 L54 16 L54 33 L46 33Z" fill="#c98a12"/>
      <path d="M10 70 L18 72 M82 72 L90 70 M12 82 L22 82 M78 82 L88 82" fill="none" stroke="#9aa4b2"/>`,
    dot:`<circle cx="50" cy="50" r="20" fill="#c2412d"/>`,
    pot:`<path d="M10 46 L20 46 M80 46 L90 46" stroke-width="7"/><path d="M20 42 L80 42 L76 80 Q74 86 68 86 L32 86 Q26 86 24 80Z" fill="#555"/><path d="M16 35 L84 35 L84 43 L16 43Z" fill="#777"/>
      <path d="M38 28 Q34 22 38 16 Q42 10 38 4 M52 28 Q48 22 52 16 Q56 10 52 4 M66 28 Q62 22 66 16 Q70 10 66 4" fill="none" stroke="#9aa4b2"/>`,
    hot:`<path d="M50 10 Q70 34 66 56 Q74 50 72 40 Q88 58 80 76 Q72 92 50 92 Q28 92 20 76 Q14 58 30 44 Q30 56 37 60 Q30 36 50 10Z" fill="#f2b632"/>
      <path d="M50 44 Q62 60 60 74 Q58 86 50 86 Q40 86 38 76 Q36 64 44 58 Q44 66 48 68 Q44 56 50 44Z" fill="#e8735a"/>`,
    bug:`<path d="M44 28 L36 14 M56 28 L64 14" fill="none"/><circle cx="50" cy="58" r="28" fill="#c2412d"/><path d="M34 36 Q50 20 66 36Z" fill="${K}"/><path d="M50 32 L50 86" fill="none"/>
      <g fill="${K}"><circle cx="38" cy="52" r="5"/><circle cx="62" cy="52" r="5"/><circle cx="40" cy="70" r="5"/><circle cx="60" cy="70" r="5"/></g>`,
    hug:`<ellipse cx="38" cy="66" rx="15" ry="24" fill="#2b5fa8"/><ellipse cx="62" cy="66" rx="15" ry="24" fill="#e8735a"/><circle cx="38" cy="34" r="11" fill="${SKIN}"/><circle cx="62" cy="34" r="11" fill="${SKIN}"/>
      <path d="M26 56 Q50 72 74 56" fill="none" stroke="${SKIN}" stroke-width="7"/><path d="M50 16 Q45 9 41 13 Q38 18 50 26 Q62 18 59 13 Q55 9 50 16Z" fill="#e8735a"/>`,
    mug:`<path d="M68 40 Q86 40 86 54 Q86 68 68 68" fill="none" stroke="#2b5fa8" stroke-width="8"/><path d="M22 30 L70 30 L70 78 Q70 84 64 84 L28 84 Q22 84 22 78Z" fill="#2b5fa8"/>
      <path d="M36 22 Q32 16 36 10 M50 22 Q46 16 50 10" fill="none" stroke="#9aa4b2"/>`,
    rug:`<path d="M6 46 L2 46 M6 56 L1 56 M6 66 L2 66 M94 46 L98 46 M94 56 L99 56 M94 66 L98 66"/><ellipse cx="50" cy="56" rx="44" ry="24" fill="#b0436e"/><ellipse cx="50" cy="56" rx="31" ry="15" fill="#f2b632"/><ellipse cx="50" cy="56" rx="16" ry="7" fill="#b0436e"/>`,
    bun:`<path d="M14 66 L86 66 L86 74 Q86 80 80 80 L20 80 Q14 80 14 74Z" fill="#c98a12"/><path d="M14 66 Q14 28 50 28 Q86 28 86 66Z" fill="#e0a458"/>
      <g fill="#fdf3d8" stroke="none"><ellipse cx="38" cy="42" rx="3" ry="1.6"/><ellipse cx="52" cy="38" rx="3" ry="1.6"/><ellipse cx="64" cy="46" rx="3" ry="1.6"/><ellipse cx="46" cy="52" rx="3" ry="1.6"/></g>`,
    sun:`<path d="M50 6 L50 20 M50 80 L50 94 M6 50 L20 50 M80 50 L94 50 M19 19 L29 29 M71 71 L81 81 M81 19 L71 29 M29 71 L19 81" stroke="#f2b632" stroke-width="6"/><circle cx="50" cy="50" r="22" fill="#f2b632"/>`,
    run:`<path d="M8 40 L22 40 M4 52 L18 52 M8 64 L20 64" fill="none" stroke="#9aa4b2"/><g fill="none" stroke="#2f8f5b" stroke-width="8"><path d="M56 30 L46 56"/><path d="M53 36 L66 46 L76 40"/><path d="M51 38 L38 42 L30 52"/>
      <path d="M46 56 L60 68 L58 88"/><path d="M46 56 L34 70 L20 68"/></g><circle cx="59" cy="18" r="10" fill="${SKIN}"/>`,
    bed:`<path d="M10 28 L18 28 L18 86 L10 86Z" fill="#8a5a2b"/><path d="M18 56 L90 56 L90 72 L18 72Z" fill="#e6eefa"/><path d="M40 48 Q40 44 44 44 L90 44 L90 70 L40 70Z" fill="#2b5fa8"/>
      <ellipse cx="30" cy="50" rx="12" ry="7" fill="#fff"/><path d="M86 72 L90 72 L90 86 L86 86Z" fill="#8a5a2b"/>`,
    red:`<g transform="rotate(-40 50 50)"><path d="M22 42 L72 42 L72 58 L22 58Z" fill="#c2412d"/><path d="M72 42 L88 50 L72 58Z" fill="#f6e0b0"/><path d="M84 48 L88 50 L84 52Z" fill="#c2412d"/>
      <path d="M30 42 L30 58 M64 42 L64 58" fill="none" stroke="#8f2a1c"/></g><path d="M14 84 Q30 72 40 84 Q50 94 62 82 Q72 72 86 84" fill="none" stroke="#c2412d" stroke-width="6"/>`,
    hen:`<path d="M44 78 L44 90 M56 78 L56 90" stroke="#f2b632" stroke-width="4"/><ellipse cx="48" cy="60" rx="28" ry="21" fill="#fff"/><path d="M30 56 Q44 70 58 58" fill="none"/>
      <circle cx="70" cy="36" r="12" fill="#fff"/><path d="M64 25 Q66 16 70 22 Q72 14 76 22 Q80 18 78 28Z" fill="#c2412d"/><path d="M81 35 L91 38 L81 41Z" fill="#f2b632"/><circle cx="72" cy="34" r="2" fill="${K}"/><path d="M78 44 Q80 50 76 50" fill="#c2412d"/>`,
    pen:`<g transform="rotate(-40 50 50)"><path d="M20 43 L74 43 L74 57 L20 57Z" fill="#2b5fa8"/><path d="M20 43 L8 50 L20 57Z" fill="#f6e0b0"/><path d="M8 50 L12 48 L12 52Z" fill="${K}"/><path d="M62 43 L80 43 L80 57 L62 57Z" fill="#1e4580"/><path d="M66 43 L66 37 L78 37" fill="none"/></g>`,
    ten:`<text x="50" y="68" text-anchor="middle" font-family="Andika, sans-serif" font-weight="700" font-size="54" fill="#2b5fa8" stroke="none">10</text>`,
    men:`<g><circle cx="20" cy="30" r="9" fill="${SKIN}"/><path d="M8 44 Q20 38 32 44 L30 70 L10 70Z" fill="#2f8f5b"/><path d="M12 70 L12 88 M28 70 L28 88" stroke-width="6"/></g>
      <g><circle cx="50" cy="26" r="10" fill="${SKIN}"/><path d="M37 41 Q50 34 63 41 L61 70 L39 70Z" fill="#2b5fa8"/><path d="M42 70 L42 90 M58 70 L58 90" stroke-width="6"/></g>
      <g><circle cx="80" cy="30" r="9" fill="${SKIN}"/><path d="M68 44 Q80 38 92 44 L90 70 L70 70Z" fill="#e8735a"/><path d="M72 70 L72 88 M88 70 L88 88" stroke-width="6"/></g>`,
    jet:`<path d="M44 52 L32 22 L42 22 L62 52Z M44 52 L30 82 L40 82 L62 52Z" fill="#9aa4b2"/><path d="M10 52 Q10 44 20 44 L80 44 Q95 47 95 52 Q95 57 80 60 L20 60 Q10 60 10 52Z" fill="#e6eaf0"/>
      <path d="M16 44 L10 28 L20 28 L30 44Z" fill="#2b5fa8"/><g fill="#4aa3df" stroke="none"><circle cx="36" cy="50" r="2.5"/><circle cx="46" cy="50" r="2.5"/><circle cx="56" cy="50" r="2.5"/><circle cx="66" cy="50" r="2.5"/></g><path d="M84 48 Q90 49 92 52 L82 52Z" fill="#4aa3df"/>`,
    net:`<path d="M14 90 L46 52" stroke="#8a5a2b" stroke-width="6"/><path d="M44 36 Q48 76 70 72 Q88 60 86 36" fill="#e6eefa"/><path d="M50 40 L60 70 M58 38 L70 72 M68 38 L78 66 M46 48 L84 44 M48 58 L84 54" fill="none" stroke="#9aa4b2" stroke-width="1.5"/>
      <ellipse cx="65" cy="34" rx="21" ry="9" fill="none" stroke-width="4"/>`,
    pet:`<ellipse cx="28" cy="50" rx="9" ry="18" fill="#8a5a2b"/><ellipse cx="72" cy="50" rx="9" ry="18" fill="#8a5a2b"/><circle cx="50" cy="52" r="24" fill="#e0a458"/>
      <circle cx="42" cy="46" r="3" fill="${K}"/><circle cx="58" cy="46" r="3" fill="${K}"/><ellipse cx="50" cy="58" rx="5" ry="4" fill="${K}"/><path d="M50 62 Q50 68 44 68 M50 62 Q50 68 56 68" fill="none"/><path d="M47 68 Q50 76 53 68Z" fill="#e8735a"/>`,
    wet:`<g fill="#cfd8e3"><circle cx="34" cy="30" r="14"/><circle cx="52" cy="24" r="17"/><circle cx="70" cy="32" r="13"/><path d="M20 32 L84 32 Q84 44 72 44 L30 44 Q20 44 20 32Z"/></g>
      <path d="M32 52 Q36 60 32 64 Q28 60 32 52Z M52 54 Q56 62 52 66 Q48 62 52 54Z M70 52 Q74 60 70 64 Q66 60 70 52Z M42 68 Q46 76 42 80 Q38 76 42 68Z M62 70 Q66 78 62 82 Q58 78 62 70Z" fill="#4aa3df"/>
      <ellipse cx="50" cy="90" rx="34" ry="5" fill="#9fd0f0" stroke="none"/>`
  };
  window.PICS = {};
  for(const w in P) window.PICS[w] = `<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${P[w]}</g></svg>`;
})();
