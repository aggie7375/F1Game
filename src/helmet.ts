// Two original shell patterns, with shared visor, vents and fasteners.
export function helmet(code: string) {
  const lime = code === 'NOR'
  const base = lime ? '#d6ff00' : '#ff8120'
  const gloss = lime ? '#f7ff99' : '#ffdf8c'
  const shade = lime ? '#798d02' : '#ce3015'
  const design = lime ? `
    <path fill="#13191c" d="M41 12Q106 37 49 72T10 96L0 49Q20 29 29 62Q33 73 46 59Q68 33 19 32ZM65 6Q118 32 66 75L65 91L84 76Q126 26 91 4ZM103 7L123 45H133L130 14ZM143 16L141 44L168 44Z"/>
    <path fill="none" stroke="#232833" stroke-width="9" d="M4 89Q28 106 55 83T79 97T56 139M15 105L64 125Q97 96 116 118T142 130L199 102"/>
    <path fill="#36413a" d="M115 131L140 110L162 105L144 125Z"/>` : `
    <path fill="#142551" d="M0 9L119 0L87 48L35 75L17 72L44 88L86 61L109 90L52 129L0 121Z"/>
    <path fill="#f9df25" d="M8 44L86 4L41 47L125 7L120 17L17 73ZM9 84L40 97L76 74L67 94L35 115L9 106Z"/>
    <path fill="#fa3944" d="M0 80L47 54L16 63L92 29L53 57L38 76L56 72L43 85L28 81L0 95ZM115 11L160 23L103 33Z"/>
    <path fill="#061937" d="M76 123L100 87L174 94L195 118L99 143Z"/>
    <path fill="#31c4fb" d="M152 34L109 31L158 21ZM12 100L43 113L64 107L44 127ZM102 130L130 107L188 100L182 107L144 114L129 128Z"/>`
  return `<svg aria-hidden="true" class="helmet" viewBox="0 0 198 153">
    <defs>
      <linearGradient id="shell" x2=".23" y2="1">
        <stop stop-color="${gloss}"/><stop offset=".31" stop-color="${base}"/>
        <stop offset=".69" stop-color="${base}"/><stop offset="1" stop-color="${shade}"/>
      </linearGradient>
      <linearGradient id="lens" x2="1" y2=".18">
        <stop stop-color="#101019"/><stop offset=".3" stop-color="#2d3249"/>
        <stop offset=".52" stop-color="#090a12"/><stop offset=".85" stop-color="#33314c"/>
        <stop offset=".91" stop-color="#515871"/><stop offset="1" stop-color="#151729"/>
      </linearGradient>
      <radialGradient id="shine" cx=".39" cy=".16" r=".78">
        <stop stop-color="#fff" stop-opacity=".5"/><stop offset=".39" stop-color="#fff" stop-opacity="0"/>
        <stop offset=".75" stop-opacity="0"/><stop offset="1" stop-opacity=".53"/>
      </radialGradient>
      <path id="shellpath" d="M21 108Q10 91 16 62Q25 15 79 10Q135 3 161 43L163 73Q172 93 179 117L181 127Q181 136 163 138L121 140L44 121Q25 121 21 108Z"/>
      <clipPath id="mask"><use href="#shellpath"/></clipPath>
    </defs>
    <path d="M24 58L5 76L10 98L26 104L32 51Z" fill="#353a40" stroke="#08090d" stroke-width="3"/>
    <path d="M11 78L22 72L16 93Z" fill="${base}"/>
    <use href="#shellpath" fill="url(#shell)" stroke="#090a12" stroke-width="5"/>
    <g clip-path="url(#mask)">${design}
      <use href="#shellpath" fill="url(#shine)"/>
      <path d="M23 105L115 129L181 122L182 150L30 145Z" fill="#101116"/>
      <path d="M37 115L119 134L180 129" stroke="#565963" stroke-width="2" fill="none"/>
      <path d="M118 99L150 95L121 106L99 106ZM164 102L171 100L176 110L153 115Z" fill="#0b0e15"/>
      <path d="M40 34Q79 0 134 26Q94 13 40 34" fill="#fff" opacity=".8"/>
      <path d="M99 19L128 23L142 30L112 27Z" fill="#1b2027"/>
      <path d="M54 43L87 34L108 36L81 38Z" fill="#11151b"/>
    </g>
    <path d="M68 60Q82 33 159 39Q173 40 174 61L171 83Q168 92 123 94Q102 94 86 82L69 73Z" stroke="#080a10" stroke-width="5" fill="url(#lens)"/>
    <path d="M78 49Q111 32 161 39L170 49Q126 45 79 62Z" fill="#10131b"/>
    <path d="M84 60Q130 44 169 50Q146 50 117 57L105 70L93 73Z" fill="#e0efff" opacity=".5"/>
    <path d="M150 55L167 54L166 79L156 82Z" fill="#bbbaff" opacity=".22"/>
    <path d="M107 87Q151 96 171 80" stroke="#6e7694" fill="none" stroke-width="2"/>
    <path d="M91 45Q127 35 158 40" fill="none" stroke="${base}" stroke-width="3"/>
    <circle cx="74" cy="65" r="12" stroke="#0b0d11" stroke-width="3" fill="#444651"/>
    <circle cx="74" cy="65" r="8" fill="#10111a" stroke="#86868b"/>
    <circle cx="74" cy="65" r="3" fill="#adb2bd"/>
    <path d="M60 101l5 2 5-7 -6 -2ZM69 104l5 2 5-7 -6 -2Z" fill="#06070b"/>
  </svg>`.replaceAll(/(id="|#)(shellpath|shell|lens|shine|mask)/g, '$1'+code+'$2')
}
