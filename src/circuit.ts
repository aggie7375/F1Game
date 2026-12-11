import { colors, type State } from './types'

// Original schematic. The timing line is the start of the path, followed by Abbey.
const track = `M 508 357 L 429 307 Q 412 296 416 272 L 423 230
  Q 425 210 413 197 L 365 157 Q 351 144 367 138 L 399 127
  Q 423 119 399 107 Q 377 96 359 98 Q 350 99 335 115
  L 167 273 Q 155 290 134 288 L 107 284
  C 59 279 72 225 109 235 L 144 241
  Q 163 244 151 211 L 114 148 Q 78 78 150 74 L 264 65 Q 297 63 311 52
  Q 323 44 340 52 L 369 66 Q 381 72 398 62
  L 416 51 Q 437 38 453 65 L 472 98 Q 481 108 501 118
  L 738 225 Q 798 254 743 289 L 627 361 Q 615 369 624 379
  L 636 391 Q 646 402 623 414 Q 598 429 579 413 L 508 357 Z`
const grounds = `
<defs>
  <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse">
    <path d="M36 0H0V36" stroke="#8da2c0" opacity=".105" fill="none"/>
  </pattern>
  <pattern id="hatch" width="5" height="5" patternTransform="rotate(40)" patternUnits="userSpaceOnUse">
    <path d="M0 0V5" stroke="#a3afc0" opacity=".16" stroke-width="2"/>
  </pattern>
  <pattern id="checker" width="10" height="10" patternUnits="userSpaceOnUse">
    <path fill="#fff" d="M0 0h5v5H0zM5 5h5v5H5z"/>
  </pattern>
  <path id="course" d="${track}"/>
</defs>
<rect x="-500" y="-500" width="1840" height="1460" fill="url(#grid)"/>
<g fill="none" stroke="#617086" stroke-linejoin="round">
  <g stroke-width="2" opacity=".22">
    <path d="M-20 17L236 3 557 -5 802 136 914 372 M-30 385L16 383 45 350 47 187 28 46 122 32 383 29 490 23 569 73 822 183 881 309 M60 520L76 419 198 362 359 451 547 509 M92 406L63 347 19 293 -15 289 M-12 194L72 175 64 94 81 55 452 24 520 73"/>
    <path d="M95 596L245 294 383 150 644 305 787 510 M229 291L337 182 366 258 247 305 238 374 355 422 433 389 540 445 715 442 880 344"/>
    <path d="M-5 464L163 359 246 365 493 506 M109 459L165 380 217 376 263 471 M-10 168L55 163M-45 178L53 171 M820 23L748 104 591 25 595 -63 M642 342L519 274 465 128 544 153 639 201 725 261Z M783 305L887 452M858 169L599 49 554 -28"/>
    <path d="M428 114L499 56 618 91 685 140 792 173 825 253 797 311 643 447 533 462 245 315 323 229 398 285 M269 18V-70 M187 133L165 119 169 100 284 95 306 111 244 162Z"/>
  </g>
  <path opacity=".13" stroke-width="14" d="M176 369L555 4 M200 356L707 266 M314 36L671 367"/>
  <path opacity=".23" stroke-width="1.4" stroke-dasharray="9 9" d="M176 369L555 4 M200 356L707 266 M314 36L671 367"/>
  <use href="#course" stroke-width="49" opacity=".10"/>
  <use href="#course" stroke-width="46" stroke="#13171e"/>
  <use href="#course" stroke-width="29" opacity=".12"/>
  <use href="#course" stroke-width="25" stroke="#242a33"/>
  <path stroke-width="5" stroke="#7d8897" opacity=".62" d="M611 365L586 373 459 290 423 244"/>
  <path stroke-width="14" opacity=".58" stroke="url(#hatch)" d="M429 338L546 416M482 272L589 343M461 267L582 348 M137 44L269 36 M520 91L627 139 M71 128L86 194M45 238L51 299M715 356L770 319 M234 252L321 169"/>
</g>
<g fill="#8192aa" opacity=".14">
  <path d="M437 301l106 70 -10 16 -106 -70zM459 232l93 -12 6 42 -78 10zM166 116l91 -11 -23 33 -40 8zM244 274l66 -66 19 17 -63 62z"/>
  <path d="M185 408l28 -31 68 43 -26 35zM612 6l134 68 -10 17 -132 -69zM640 176l26 -42 32 16 -26 42zM703 387l28 -18 44 61 -29 19z"/>
</g>
<use href="#course" fill="none" stroke="#080a10" stroke-width="18"/>
<use href="#course" fill="none" stroke="#6a7383" stroke-width="13"/>
<use href="#course" fill="none" stroke="#e0e5ef" stroke-width="9"/>
<g transform="translate(501 343) rotate(33)">
  <rect width="15" height="28" fill="#050608"/><rect width="15" height="28" fill="url(#checker)"/>
</g>
<g id="landmarks" fill="#99a4b6" font-size="13" letter-spacing="2" font-weight="650">
  <text x="75" y="39">COPSE</text><text x="322" y="21">MAGGOTTS</text>
  <text x="45" y="370">LUFFIELD</text><text x="728" y="201">STOWE</text>
  <text x="586" y="453">CLUB</text><text x="350" y="337">ABBEY</text>
  <text transform="translate(537 100) rotate(24)">HANGAR STRAIGHT</text>
</g>`

export function mapMarkup() {
  return `<svg class="circuit" viewBox="0 0 840 470" role="img" aria-label="Silverstone running order, schematic spacing">${grounds}<g id="markers"></g></svg>`
}

// One evenly spaced slot per active car. The slots illustrate the lap clock,
// never estimated position changes or gaps. Only the engine changes the order.
let route:DOMPoint[] | undefined
export function placeField(state:State) {
  const path=document.querySelector<SVGPathElement>('#course')!
  const length=path.getTotalLength()
  const samples=route ??= Array.from({length:1200},(_,i)=>path.getPointAtLength(length*i/1200))
  const cars=state.cars.filter(c=>c.status==='RUNNING')
  const markers=document.querySelector('#markers')!
  markers.innerHTML=cars.map(c=>{
    const color=colors[c.team]
    const own=c.team===state.player_team
    const tag=own?`<path stroke="${color}" stroke-width="3"/>
      <g><rect x="-34" y="-16" width="68" height="32" rx="5" fill="${color}" stroke="#12141b" stroke-width="2"/>
      <text y="7" font-size="20" font-weight="900" fill="#101116">${c.driver_code}</text></g>`:''
    return `<g text-anchor="middle"><title>P${c.position} · ${c.driver_code} · ${c.team}</title>
      ${tag}<circle r="${own?17:13.5}" fill="${color}" stroke="${own?'white':'#101218'}" stroke-width="${own?3:3.5}"/>
      <text y="5.7" fill="#06080d" font-weight="850" font-size="15">${c.position}</text></g>`
  }).join('')
  const nodes=Array.from(markers.children,el=>({
    el,tag:el.querySelector('g'),line:el.querySelector('path'),offset:[0,49]
  }))
  const names=Array.from(document.querySelectorAll<SVGTextElement>('#landmarks text'),el=>{
    const box=el.getBBox()
    const center=new DOMPoint(box.x+box.width/2,box.y+box.height/2)
    return {el, pos:center.matrixTransform(el.transform.baseVal.consolidate()?.matrix),width:box.width}
  })
  function move(progress:number){
    const slots=cars.map((_,i)=>{
      const t=((progress+1-i/cars.length)%1)*samples.length
      const a=samples[Math.floor(t)], b=samples[(Math.floor(t)+1)%samples.length]
      const f=t%1
      return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}
    })
    const labels:{x:number;y:number}[]=[]
    nodes.forEach((node,i)=>{
      const {x,y}=slots[i]
      node.el.setAttribute('transform',`translate(${x} ${y})`)
      if(!node.tag) return
      const candidates=[node.offset,[0,49],[0,-49],[67,0],[-67,0],[54,-43],[-54,43],[54,43],[-54,-43]]
      const [dx,dy]=node.offset=candidates.find(([a,b])=>{
        const tx=x+a, ty=y+b
        return tx>42 && tx<798 && ty>19 && ty<451 &&
          slots.every(p=>Math.abs(tx-p.x)>53 || Math.abs(ty-p.y)>32) &&
          labels.every(p=>Math.abs(tx-p.x)>85 || Math.abs(ty-p.y)>38)
      }) ?? candidates[0]
      labels.push({x:x+dx,y:y+dy})
      node.tag.setAttribute('transform',`translate(${dx} ${dy})`)
      node.line!.setAttribute('d',`M0 0L${dx} ${dy}`)
    })
    for(const {pos,width,el} of names){
      const covered=labels.some(p=>Math.abs(p.x-pos.x)<width/2+40 && Math.abs(p.y-pos.y)<35)
        || slots.some(p=>Math.abs(p.x-pos.x)<width/2+18 && Math.abs(p.y-pos.y)<25)
      el.style.visibility=covered?'hidden':'visible'
    }
  }
  move(0)
  return move
}
