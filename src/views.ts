import { speeds, type Phase } from './playback'
import {
  Activity, ArrowRightLeft, ChevronDown, ChevronRight, Play, Pause, ChevronUp,
  CircleAlert, CircleCheck, Flag, Gauge, Info, Layers, LockKeyhole, MapPin, Minus,
  ParkingCircle, Radio, RotateCcw, Sun, Thermometer, Trophy, type IconNode
} from 'lucide'
import { colors, compounds, paces, title, type Car, type Compound, type Order, type State, type Session } from './types'
import { mapMarkup } from './circuit'
import { helmet } from './helmet'

export function icon(node:IconNode) {
  return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${node.map(([tag,attrs]) =>
    `<${tag} ${Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('')}</svg>`
}

const flag = `<svg class="uk" viewBox="0 0 60 36" aria-label="United Kingdom">
<path fill="#204581" d="M0 0H60V36H0Z"/><path d="M0 0L60 36M60 0L0 36" stroke="white" stroke-width="8"/>
<path d="M0 0L60 36M60 0L0 36" stroke="#e33349" stroke-width="3"/>
<path d="M30 0V36M0 18H60" stroke="white" stroke-width="13"/><path d="M30 0V36M0 18H60" stroke="#e33349" stroke-width="8"/></svg>`

const clock = (s:number|null) => s == null ? '—' : Math.floor(s/60)+':'+(s%60).toFixed(3).padStart(6,'0')
const tire = (compound:Compound) => `<span class="tire ${compound}" title="${title(compound)}">${compound[0]}</span>`
const flags:Record<string,string> = {GREEN:'Green flag', SC:'Safety car', VSC:'Virtual safety car', RED_FLAG:'Red flag'}
const paceIcons = {CONSERVE:ChevronDown,BALANCED:Minus,PUSH:ChevronUp}
export function header(s:State, grid:boolean) {
  return `<header>
    <div class="brand"><i></i>F1GAME</div>
    <div class="venue">${flag}<div><b>British Grand Prix</b><small>Quick Race &nbsp; / &nbsp; ${s.circuit}</small></div></div>
    <div class="lap"><span>Lap</span> <strong>${Math.min(s.lap+1,s.total_laps)}</strong><em>/ ${s.total_laps}</em></div>
    <div class="status ${s.finished?'done':s.track_status}">${icon(Flag)}${grid?'On grid':s.finished?'Chequered flag':flags[s.track_status]}</div>
    <div class="weather">${icon(Sun)}${title(s.weather.wetness)} <span>Air</span>${s.weather.air_temp_c}°C ${icon(Thermometer)}<span>Track</span>${s.weather.track_temp_c}°C</div>
    <div class="progress" style="width:${100*s.lap/s.total_laps}%"></div>
  </header>`
}

function result(c:Car) {
  if (c.status==='DNF') return 'DNF'
  if (c.status.startsWith('DSQ')) return 'DSQ'
  if (c.status.startsWith('+')) return c.status
  return ''
}
export function tower(s:State, gap:boolean) {
  return `<section class="tower panel">
    <div class="heading"><h2>${icon(Layers)}${s.finished?'Classification':'Timing tower'}</h2>
    <button id="gap" title="Switch between interval to car ahead and gap to leader">${gap?'Gap':'Interval'}${icon(ChevronDown)}</button></div>
    <div class="row columns"><span>Pos</span><span>Driver</span><span>${gap?'Gap':'Int'}</span><span>Tire</span><span>Age</span><span>${s.finished?'Pts':'Pace'}</span></div>
    <div class="field">${s.cars.map(c=>{
      const secs = gap ? c.gap_to_leader_s : c.interval_to_ahead_s
      const time = result(c) || (c.position===1 ? (s.lap?'Leader':'Pole') : s.lap && secs!==null?'+'+secs.toFixed(3):'—')
      return `<div class="row entry ${c.team===s.player_team?'own':''}" data-driver="${c.driver_code}" style="--team:${colors[c.team]}" title="${c.team} · ${title(c.pace_mode)} · ${c.pit_stops} stops${c.pending_penalty_s?' · +'+c.pending_penalty_s+'s penalty':''}">
        <b>${c.position}</b><strong>${c.driver_code}</strong><span class="timing">${time}</span>${tire(c.compound)}
        <span>${c.tire_age_laps}</span><span class="mode ${s.finished?'points':c.pace_mode}" title="Engine pace · ${title(c.pace_mode)}">${s.finished?c.points:c.status==='RUNNING'?icon(paceIcons[c.pace_mode]):''}</span></div>`
    }).join('')}</div></section>`
}

export function center(s:State,finalStops=false) {
  return s.finished && !finalStops ? `<section class="results panel">
    <h2>${icon(Trophy)}British Grand Prix • Results</h2>
    <div class="podium">${s.cars.slice(0,3).map(c=>`<div style="--team:${colors[c.team]}"><small>P${c.position}</small><b>${c.driver_code}</b>${c.team}</div>`).join('')}</div>
    <div class="summary">${s.cars.filter(c=>c.team===s.player_team).map(c=>`<p><b>${c.driver_code}</b>${c.status==='DSQ_TIRE_RULE'?'Disqualified · tire rule':c.status==='DNF'?'Retired':'P'+c.position+' · '+c.points+' pts'}</p>`).join('')}</div>
  </section>` : `<section class="map panel">
    <div class="heading"><h2>${icon(MapPin)}Silverstone Circuit</h2><span>5.891 km <i>/</i> 18 turns</span></div>
    <div class="map-body">${mapMarkup()}</div>
    <div class="legend"><b>McLaren</b><strong id="action"></strong><span title="Spacing follows engine intervals. Close cars spread for readability and long gaps compress. Pass and pit timing is schematic.">${icon(Info)} Schematic • No live telemetry</span></div>
    <div class="lap-meter"><small id="phase"></small><b id="lap-time" title="Elapsed lap time at the selected speed"></b><div class="rail"><div></div></div><span class="deadline"></span></div>
  </section>`
}

export function driver(session:Session,c:Car,order:Order) {
  const {state:s,pit_closed} = session
  const code = c.driver_code
  const [first,last] = code==='NOR'?['Lando','Norris']:['Oscar','Piastri']
  const player = s.player_drivers.find(p=>p.driver_code===code)!
  const parked = c.status!=='RUNNING'
  const pitted = s.events_last_lap.some(e=>e.type==='PIT_STOP' && e.driver_code===code)
  const reminder = player.needs_second_dry_compound ? 'Use a second compound' : 'Tire rule met'
  const status = parked ? (c.status==='DSQ_TIRE_RULE'?'Disqualified · tire rule':c.status==='DNF'?'Retired':c.points+' points')
    : order.pit_this_lap ? 'Box this lap' : pitted ? 'Stop complete' : 'Stay out'
  return `<section class="driver panel" data-car="${code}">
    <div class="identity"><div class="position">P${c.position}</div>
      <div><div class="first">${first}</div><h1>${last}</h1></div><div class="number">${c.driver_number}</div>${helmet(code)}</div>
    <div class="controls">
      <div class="stats">
        <div>${tire(c.compound)}<div><b>${title(c.compound)}</b><small>${c.tire_age_laps} lap${c.tire_age_laps===1?'':'s'}</small></div></div>
        <div><small>Last lap</small><b>${clock(c.last_lap_time_s)}</b></div>
        <div><small>Stops</small><b>${c.pit_stops}</b></div>
      </div>
      ${parked?`<div class="parked">${icon(Flag)}<b>${status}</b>${s.finished && c.status!=='DNF' && c.status!=='DSQ_TIRE_RULE' ? `<span>${result(c)|| (c.position===1?'Winner':'+'+c.gap_to_leader_s!.toFixed(3)+'s')}</span>` : ''}</div>`:`
      <div class="pace"><small>Pace</small>
        <div class="segments">${paces.map(p=>`<button data-pace="${p}" title="${p==='PUSH'?'Faster pace, higher wear and mistake risk':p==='CONSERVE'?'Slower pace, lower wear and mistake risk':'Standard race pace'}" aria-pressed="${order.pace_mode===p}">${icon(paceIcons[p])}${title(p)}</button>`).join('')}</div>
      </div>
      <div class="pit-controls">
        <div class="hint ${s.total_laps-s.lap<=6&&player.needs_second_dry_compound?'warn':''}">
          <span class="${pitted&&!order.pit_this_lap?'success':''}">${pitted&&!order.pit_this_lap?icon(CircleCheck):''}${status}</span>
          <span>${c.pending_penalty_s?'+'+c.pending_penalty_s+'s penalty · ':''}${pit_closed || (order.pit_this_lap?'Pit at end of lap '+(s.lap+1):reminder)}</span>
        </div>
        ${order.pit_this_lap?`<div class="queued"><button data-box>${tire(order.next_compound!)}Box · ${title(order.next_compound!)}</button><button data-cancel>Stay out</button></div>`:
          `<button data-box class="box" ${pit_closed?'disabled':''}>${icon(ParkingCircle)} Box this lap ${icon(pit_closed?LockKeyhole:ChevronRight)}</button>`}
      </div>`}
    </div></section>`
}

export function playbackControls(phase:Phase, speed:number) {
  if(phase==='finished') return `<button id="playback">${icon(RotateCcw)}Restart race</button>`
  const label = {grid:'Start race', running:'Pause', paused:'Resume', retry:'Retry'}[phase]
  return `<div class="transport">
    <button id="playback" title="${label} (Space)">${icon(phase==='running'?Pause:Play)}${label}</button>
    <div class="speeds" role="group" aria-label="Race speed">${speeds.map(n=>`<button data-speed="${n}" aria-pressed="${n===speed}">${n}×</button>`).join('')}</div>
  </div>`
}

export function pitMenu(s:State,code:string) {
  const driver = s.player_drivers.find(c=>c.driver_code===code)!
  const car = s.cars.find(c=>c.driver_code===code)!
  return `<div class="heading"><h2>${icon(ParkingCircle)}${code} · Box this lap</h2><span>Lap ${s.lap+1}</span></div>
    <div class="pit-clock"><span class="deadline"></span><button class="pit-toggle"></button></div>
    <p>Choose the next compound for ${code}. The crew will fit the freshest available set at the end of lap ${s.lap+1}.</p>
    ${compounds.map(comp=>{
      const sets = driver.available_tire_sets.filter(t=>t.compound===comp)
      const fresh = sets.filter(t=>t.fresh).length
      const label = fresh ? fresh+' fresh' : sets.length?'Used · '+Math.min(...sets.map(t=>t.age_laps))+' laps':'Unavailable'
      return `<button class="choice" data-tire="${comp}" ${sets.length?'':'disabled'}>${tire(comp)}${title(comp)} ${car.compound===comp?'(current)':''}<span>${label}</span>${icon(ChevronRight)}</button>`
    }).join('')}
    <p>${driver.needs_second_dry_compound?'Dry race rule • Use two different slick compounds to avoid disqualification.':'Tire requirement satisfied.'}</p>
    <button class="close">Cancel</button>`
}

type Item = [IconNode,string,string,string?]
export function feedItems(s:State): Item[] {
  if(!s.lap) return [
    [Flag,'Grid set. Start the race when ready. Space pauses the clock.','green'],
    [Radio,`${s.player_team} on the grid · ${s.player_drivers.map(p=>p.driver_code+' P'+p.position).join(', ')}`,'orange'],
    [Info,'Dry race · Use two different slick compounds per car.','']
  ]
  const items:Item[]=[]
  for(const e of s.events_last_lap) {
    const d=e.driver_code
    const own=s.player_drivers.some(p=>p.driver_code===d)
    const event:Record<string,Item> = {
      PIT_STOP:[ParkingCircle,`${d} · Pit stop complete → ${e.new_compound && title(e.new_compound)}`,own?'orange':'',d],
      PIT_DENIED_NO_TIRE:[CircleAlert,`${d} · Stop denied, no tire available`,'red'],
      RETIREMENT:[CircleAlert,`${d} retired · ${e.reason}`,'red'],
      DSQ_TIRE_LEGALITY:[CircleAlert,`${d} disqualified · Tire rule`,'red'],
      OVERTAKE:[ArrowRightLeft,`${e.attacker} passed ${e.defender}`,''],
      STEWARD_PENALTY:[CircleAlert,`${d} · ${e.seconds}s penalty`,'red'],
      PENALTY_SERVED:[Info,`${d} served a ${e.seconds}s penalty`,''],
      PENALTY_APPLIED_POST_RACE:[Info,`${d} · ${e.seconds}s added after the race`,'red'],
      MISTAKE:[Gauge,`${d} lost ${e.time_loss_s}s after a mistake`,'']
    }
    if(event[e.type]){
      if(own) items.unshift(event[e.type])
      else items.push(event[e.type])
    }
  }
  if(s.lap===1) items.unshift([Flag,s.cars[0].driver_code+' leads after the opening lap.','green'])
  if(s.track_status!=='GREEN') items.unshift([Flag,flags[s.track_status],'red'])
  if(s.finished) items.unshift([Trophy,s.cars[0].driver_code+' wins the British Grand Prix.','green'])
  if(!items.length) items.push([Activity,`${s.cars[0].driver_code} leads · ${s.player_drivers.map(p=>p.driver_code+' P'+p.position).join(', ')}`,''])
  return items
}

export function feed(laps: {lap:number;items:Item[]}[]) {
  return `<section class="feed panel"><div class="heading"><h2>${icon(Activity)}Race feed</h2></div>
    <div class="messages" tabindex="0">${laps.flatMap(({lap,items})=>items.map(([node,text,color,stop])=>
    `<div class="message ${color}"><small>${lap?'L'+lap:'Grid'}</small>${icon(node)}<span ${stop?'data-stop="'+stop+'-'+lap+'"':''}>${text}</span></div>`)).join('')}</div></section>`
}
