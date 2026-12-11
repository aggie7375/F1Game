import { entry, LapMotion } from './motion'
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
  <path id="pitlane" d="M625.7 361.92 Q606 374 585 349 L464 263 Q438 246 415.34 283.61"/>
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

  <path stroke-width="14" opacity=".58" stroke="url(#hatch)" d="M429 338L546 416M482 272L589 343M461 267L582 348 M137 44L269 36 M520 91L627 139 M71 128L86 194M45 238L51 299M715 356L770 319 M234 252L321 169"/>
</g>
<g fill="#8192aa" opacity=".14">
  <path d="M437 301l106 70 -10 16 -106 -70zM459 232l93 -12 6 42 -78 10zM166 116l91 -11 -23 33 -40 8zM244 274l66 -66 19 17 -63 62z"/>
  <path d="M185 408l28 -31 68 43 -26 35zM612 6l134 68 -10 17 -132 -69zM640 176l26 -42 32 16 -26 42zM703 387l28 -18 44 61 -29 19z"/>
</g>
<use href="#course" fill="none" stroke="#080a10" stroke-width="18"/>
<use href="#course" fill="none" stroke="#6a7383" stroke-width="13"/>
<use href="#course" fill="none" stroke="#e0e5ef" stroke-width="9"/>
<g fill="none" stroke-linecap="round">
  <use href="#pitlane" stroke="#0b0e15" stroke-width="17"/>
  <use href="#pitlane" stroke="#949eac" stroke-width="12"/>
  <use href="#pitlane" stroke="#35404c" stroke-width="8"/>
  <use href="#pitlane" stroke="#cfd6e2" stroke-width="2" stroke-dasharray="5 7"/>
</g>
<g transform="translate(509 259) rotate(35)">
  <path fill="#49525f" d="M-10 8H90V26H-10Z"/>
  <path d="M-10 17H90" stroke="#1d232e" stroke-width="15" stroke-dasharray="11 3"/>
  <text fill="#c1cad9" font-size="13" font-weight="800" letter-spacing="2">PIT LANE</text>
</g>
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
  return `<svg class="circuit" viewBox="0 0 840 470" role="img" aria-label="Silverstone running order, schematic spacing by engine interval">${grounds}<g id="markers"></g></svg>`
}

function sample(path:SVGPathElement,count:number) {
  const length=path.getTotalLength()
  const points=Array.from({length:count+1},(_,i)=>path.getPointAtLength(length*i/count))
  return (fraction:number,side=0)=>{
    const t=fraction*count
    const i=Math.min(count-1,Math.floor(t))
    const a=points[i],b=points[i+1]
    const dx=b.x-a.x, dy=b.y-a.y
    const normal=side/(Math.hypot(dx,dy)||1)
    return {x:a.x+dx*(t-i)-normal*dy,y:a.y+dy*(t-i)+normal*dx}
  }
}

let trackPoint:ReturnType<typeof sample>, pitPoint:ReturnType<typeof sample>
export function syncCard(code:string){
  const marker=document.querySelector(`#markers [data-code="${code}"]`)
  const card=document.querySelector(`[data-car="${code}"]`)
  if(!marker || !card) return
  card.querySelector('.position')!.textContent='P'+marker.querySelector('.rank')!.textContent
  const status=marker.getAttribute('data-stop')
  const confirmation=card.querySelector<HTMLElement>('.hint .success')
  if(confirmation && status){
    confirmation.lastChild!.textContent=status
    confirmation.classList.toggle('servicing',status!=='Stop complete')
  }
}

export function placeField(state:State, motion:LapMotion, staticView:boolean) {
  trackPoint ??= sample(document.querySelector<SVGPathElement>('#course')!,1600)
  pitPoint ??= sample(document.querySelector<SVGPathElement>('#pitlane')!,160)
  const cars=state.cars.filter(c=>c.status==='RUNNING'||(state.finished && c.status!=='DNF'))
  const markers=document.querySelector('#markers')!
  markers.innerHTML=cars.map(c=>{
    const color=colors[c.team]
    const own=c.team===state.player_team
    return `<g data-code="${c.driver_code}" text-anchor="middle" style="--color:${color}">
      <title></title>
      <path stroke="${color}" stroke-width="3"/>
      <g class="tag"><rect x="-34" y="-16" width="68" height="32" rx="5" fill="${color}" stroke="#12141b" stroke-width="2"/>
      <text y="7" font-size="20" font-weight="900" fill="#101116">${c.driver_code}</text></g>
      <circle class="ring" r="21" fill="none" stroke-width="3"/>
      <circle r="${own?17:13.5}" fill="${color}" stroke="${own?'white':'#101218'}" stroke-width="${own?3:3.5}"/>
      <text class="rank" y="5.7" fill="#06080d" font-weight="850" font-size="15"></text></g>`
  }).join('')
  const nodes=new Map(Array.from(markers.children,(el,i)=>[cars[i].driver_code,{
    el,tag:el.querySelector<SVGGElement>('.tag')!,line:el.querySelector('path')!,offset:[0,49],
    rank:el.querySelector('.rank')!,title:el.querySelector('title')!,car:cars[i]
  }]))
  const names=Array.from(document.querySelectorAll<SVGTextElement>('#landmarks text'),el=>{
    const box=el.getBBox()
    const center=new DOMPoint(box.x+box.width/2,box.y+box.height/2)
    return {el, pos:center.matrixTransform(el.transform.baseVal.consolidate()?.matrix),width:box.width}
  })
  const message=document.querySelector<HTMLElement>('#action')!
  let lastAction='',until=0,previousOrder='',rejoinUntil=0
  const stops=new Map(state.events_last_lap.filter(e=>e.type==='PIT_STOP').map(e=>[
    e.driver_code!, document.querySelector<HTMLElement>(`[data-stop="${e.driver_code}-${state.lap}"]`)
  ]))
  let tower:Element|null=null
  const team=new Set(state.player_drivers.map(d=>d.driver_code))
  function move(progress:number){
    const frames=motion.frame(progress)
    const inLane=frames.filter(f=>f.phase)
    // Separate close markers across the track without changing their gaps.
    const road=frames.filter(f=>f.lane===undefined)
    const slots=frames.map(f=>{
      if(f.lane!==undefined) return pitPoint(f.lane)
      const i=road.indexOf(f)
      const gap=Math.min((road[i-1]?.distance??Infinity)-f.distance,f.distance-(road[i+1]?.distance??-Infinity))
      const spread=Math.min(1,Math.max(0,(.016-gap)/.006))
      // A passing car already moves sideways. Fade the stagger before the ranks swap.
      const side=f.side+spread*(i%2?1:-1)*Math.max(0,13-Math.abs(f.side))
      return trackPoint((entry+f.distance)%1,side)
    })
    // Opposite sides of a hairpin can be close on screen even when the cars
    // are far apart on the lap. Nudge overlapping icons, keeping pit boxes fixed.
    const radii=frames.map(f=>team.has(f.code)?18:15)
    for(let pass=0;pass<3;pass++){
      for(let i=0;i<slots.length;i++) for(let j=0;j<i;j++){
        const a=slots[i], b=slots[j]
        const dx=a.x-b.x, dy=a.y-b.y
        const distance=Math.hypot(dx,dy)
        const overlap=radii[i]+radii[j]-distance
        if(overlap<=0) continue
        const shift=overlap/(2*Math.max(8,distance))
        if(!frames[i].phase){a.x+=dx*shift; a.y+=dy*shift}
        if(!frames[j].phase){b.x-=dx*shift; b.y-=dy*shift}
      }
    }
    const labels:{x:number;y:number}[]=[]
    const pass=frames.find(f=>f.pass && (team.has(f.pass.back)||team.has(f.pass.front)))?.pass
      ?? frames.find(f=>f.pass)?.pass
    const order=frames.map(f=>f.code+(f.phase??(stops.has(f.code)&&f.distance<0?'queued':''))+(f.pass?'A':'')).join(',')
    const currentTower=document.querySelector('.tower')
    const update=order!==previousOrder || tower!==currentTower
    tower=currentTower
    previousOrder=order
    let rejoin=''
    frames.forEach((f,i)=>{
      const {code,rank,phase}=f
      const node=nodes.get(code)!
      const {x,y}=slots[i]
      node.el.setAttribute('transform',`translate(${x} ${y})`)
      const previous=node.el.getAttribute('data-phase')
      if(previous && previous!=='track' && !phase) rejoin=`${code} rejoins P${rank}`
      if(previous!==(phase??'track'))node.el.setAttribute('data-phase',phase??'track')
      if(update){
        node.rank.textContent=String(rank)
        node.title.textContent=`P${rank} · ${code} · ${node.car.team}`
        node.el.classList.toggle('battle',!!f.pass)
        const row=tower!.querySelector<HTMLElement>(`[data-driver="${code}"]`)!
        row.style.order=String(rank)
        row.querySelector('b')!.textContent=String(rank)
        row.classList.toggle('in-lane',!!phase)
        const stop=stops.get(code)
        if(stop){
          const status=phase==='box'?'In pit box':phase==='out'?'Pit exit':'Pit entry'
          const pending=!!phase || f.distance<0
          stop.dataset.confirmation ??= stop.textContent!
          stop.textContent=pending?code+' · '+status:stop.dataset.confirmation
          node.el.setAttribute('data-stop',pending?status:'Stop complete')
        }
        if(team.has(code)) syncCard(code)
        row.classList.toggle('passing',f.pass?.back===code)
        const timing=row.querySelector<HTMLElement>('.timing')!
        timing.dataset.official ??= timing.textContent!
        const sameAhead=!i || frames[i-1].code===state.cars[i-1].driver_code
        timing.textContent=phase?'PIT':rank===node.car.position && sameAhead ? timing.dataset.official : '—'
      }
      const show=team.has(code)||!!phase||f.pass?.back===code
      node.line.style.display=node.tag.style.display=show?'':'none'
      if(!show)return
      const candidates=[node.offset,[0,49],[0,-49],[67,0],[-67,0],[54,-43],[-54,43],[54,43],[-54,-43],
        [0,-78],[0,78],[-84,48],[84,-48],[84,48],[-84,-48],[0,-110],[0,110],[100,-78],[-100,78]]
      const [dx,dy]=node.offset=candidates.find(([a,b])=>{
        const tx=x+a,ty=y+b
        return tx>42 && tx<798 && ty>19 && ty<451 &&
          slots.every(p=>Math.abs(tx-p.x)>53 || Math.abs(ty-p.y)>32) &&
          labels.every(p=>Math.abs(tx-p.x)>78 || Math.abs(ty-p.y)>38)
      }) ?? candidates[0]
      labels.push({x:x+dx,y:y+dy})
      node.tag.setAttribute('transform',`translate(${dx} ${dy})`)
      node.line.setAttribute('d',`M0 0L${dx} ${dy}`)
    })
    const focus=inLane.find(f=>team.has(f.code))??inLane.find(f=>f.phase==='box')??inLane[0]
    if(rejoin){
      lastAction=rejoin
      until=rejoinUntil=progress+.055
    }else if(progress>=rejoinUntil && (focus || pass)){
      lastAction=focus?`${focus.code} · ${focus.phase==='in'?'Pit entry':focus.phase==='box'?'Pit stop':'Pit exit'}`
        : `${pass!.back} ${frames.findIndex(f=>f.code===pass!.back)<frames.findIndex(f=>f.code===pass!.front)?'passes':'challenges'} ${pass!.front}`
      until=progress+.036
    }
    const action=progress<until?lastAction:''
    if(message.textContent!==action)message.textContent=action
    for(const {pos,width,el} of names){
      const covered=labels.some(p=>Math.abs(p.x-pos.x)<width/2+40 && Math.abs(p.y-pos.y)<35)
        || slots.some(p=>Math.abs(p.x-pos.x)<width/2+18 && Math.abs(p.y-pos.y)<25)
      el.style.visibility=covered?'hidden':'visible'
    }
  }
  move(staticView?1:0)
  return move
}
