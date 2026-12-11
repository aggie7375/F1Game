import './style.css'
import type { Compound, Pace } from './types'
import { center, driver, feed, feedItems, header, pitMenu, playbackControls, tower } from './views'
import { LapMotion, type Formation } from './motion'
import { placeField, syncCard } from './circuit'
import { fetchRace, Playback } from './playback'

const game = document.querySelector('main')!
const pit = document.querySelector('dialog')!
const alert = document.querySelector<HTMLElement>('#alert')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let race: Playback
let history: {lap:number; items:ReturnType<typeof feedItems>}[] = []
let gap = false
let loading = false
let frame = 0
let motion:LapMotion
let moveField: ((progress:number)=>void) | undefined
let lastPaint = 0

function card(code:string) {
  return driver(race.session,race.session.state.cars.find(c=>c.driver_code===code)!,race.orders[code])
}

function render(incoming?:Formation,finalStops=false) {
  const s = race.session.state
  game.innerHTML = header(s,race.phase==='grid')+`<div class="layout">
    ${tower(s,gap)}
    <div class="middle">${center(s,finalStops)}${feed(history)}</div>
    <div class="team">${Object.keys(race.orders).map(card).join('')}<div id="controls">${playbackControls(race.phase,race.speed)}</div></div>
  </div>`
  motion = new LapMotion(s,incoming)
  moveField = s.finished && !finalStops ? undefined : placeField(s,motion,reduced.matches)
  paint()
}

function paint() {
  if(race.phase==='finished') return
  const running=race.phase==='running'
  const remaining=Math.max(0, race.duration-race.elapsed)
  const tenths=Math.floor((race.locked ? race.duration : race.elapsed)*10)
  const time=Math.floor(tenths/600)+':'+(tenths%600/10).toFixed(1).padStart(4,'0')
  const timer=game.querySelector('#lap-time')!
  if(timer.textContent!==time) timer.textContent=time
  const label = race.phase==='grid' ? 'Space to start' : race.locked ? 'Calls closed'
    : race.duration ? 'Calls close in '+(Math.ceil(remaining*10/race.speed)/10).toFixed(1)+'s' : 'Timing…'
  for(const el of document.querySelectorAll('.deadline')){
    if(el.textContent!==label) el.textContent=label
    el.classList.toggle('warn',!!race.duration && remaining/race.speed<3)
  }
  const phase=game.querySelector('#phase')!
  const name = {grid:'On grid',running:'Lap '+(race.session.state.lap+1),paused:'Paused',retry:'Offline'}[race.phase]
  if(phase.textContent!==name) phase.textContent=name
  if(pit.open) {
    const toggle=pit.querySelector('.pit-toggle')!
    const action=running?'Pause':'Resume'
    if(toggle.textContent!==action) toggle.textContent=action
  }
  game.querySelector<HTMLElement>('.rail div')!.style.transform='scaleX('+race.progress+')'
  const s=race.session.state
  game.querySelector<HTMLElement>('.progress')!.style.width=100*(s.lap+race.progress)/s.total_laps+'%'
  if(!reduced.matches) {
    if(race.preview) motion.preview(race.preview,race.mapProgress)
    moveField?.(race.mapProgress)
  }
}

function refreshControls() {
  game.querySelector('#controls')!.innerHTML=playbackControls(race.phase,race.speed)
  paint()
}

// A last-lap call has no following race clock. Show the crossing before
// switching the map to results, without requesting a fictitious extra lap.
function showFinalStops() {
  const start=performance.now()
  const end=Math.min(1,motion.lastExit+.04)
  const session=race.session
  game.querySelector('#phase')!.textContent='Finish'
  game.querySelector('.deadline')!.textContent='Final stops'
  function finish(now:number){
    if(race.session!==session || loading) return
    const fraction=Math.max(0,Math.min(1,(now-start)/6000))
    moveField?.(fraction*end)
    if(fraction<1) requestAnimationFrame(finish)
    else render()
  }
  requestAnimationFrame(finish)
}

function advanceClock() {
  const now=performance.now()
  if(race.preview && !reduced.matches) motion.preview(race.preview,race.mapProgress)
  const previous=race.tick(now)
  if(previous){
    if(pit.open) pit.close()
    const s=race.session.state
    history.unshift({lap:s.lap,items:feedItems(s)})
    if(s.finished) gap=true
    const finalStops=s.finished && !reduced.matches && s.events_last_lap.some(e=>e.type==='PIT_STOP')
    render(reduced.matches ? undefined : motion.outgoing,finalStops)
    if(finalStops) showFinalStops()
    return true
  }
  if(race.locked && pit.open) pit.close()
  if(now-lastPaint>=30) {
    paint()
    lastPaint=now
  }
  return false
}

function animate() {
  if(race.phase!=='running') return
  advanceClock()
  if(race.phase==='running') frame=requestAnimationFrame(animate)
}

function toggle() {
  if(loading) return
  if(!race || race.phase==='finished') return void reset()
  cancelAnimationFrame(frame)
  if(race.phase==='running') advanceClock()
  if(race.session.state.finished) return
  const start=race.phase==='grid'
  alert.textContent=''
  race.toggle()
  if(start){
    history[0].items[0][1]='Lights out! Change pace while the clock runs.'
    render()
  } else refreshControls()
  if(race.phase==='running') frame=requestAnimationFrame(animate)
}

async function reset() {
  if(loading) return
  loading=true
  alert.textContent=''
  try {
    const grid=await fetchRace({})
    if(!grid.id || grid.state?.lap!==0) throw new Error('Expected the starting grid. Please retry.')
    race=new Playback(grid,message=>{
      pit.close()
      alert.textContent=message
      refreshControls()
    },paint)
    history=[{lap:0,items:feedItems(grid.state)}]
    gap=false
    render()
  } catch(error) {
    alert.textContent=error instanceof Error?error.message:'Race API unavailable. Please retry.'
    if(!race) game.innerHTML='<button id="playback">Retry</button>'
  } finally {
    loading=false
  }
}

function showCard(code:string) {
  game.querySelector(`[data-car="${code}"]`)!.outerHTML=card(code)
  syncCard(code)
}

game.addEventListener('click',e=>{
  if(loading) return
  const btn=(e.target as Element).closest('button')
  if(!btn) return
  if(btn.id==='playback') {
    if(e.detail<2) toggle()
    return
  }
  if(btn.dataset.speed){
    advanceClock()
    race.speed=Number(btn.dataset.speed)
    refreshControls()
    return
  }
  if(btn.id==='gap'){
    gap=!gap
    game.querySelector('.tower')!.outerHTML=tower(race.session.state,gap)
    paint()
    return
  }
  const code=btn.closest<HTMLElement>('[data-car]')?.dataset.car
  if(!code || advanceClock() || race.locked) return
  const order=race.orders[code]
  if(btn.hasAttribute('data-box')){
    pit.dataset.code=code
    pit.innerHTML=pitMenu(race.session.state,code)
    pit.showModal()
    paint()
    return
  }
  if(btn.dataset.pace) race.setOrder(code,{...order,pace_mode:btn.dataset.pace as Pace})
  if(btn.hasAttribute('data-cancel')) race.setOrder(code,{pace_mode:order.pace_mode,pit_this_lap:false})
  showCard(code)
})

pit.addEventListener('click',e=>{
  const btn=(e.target as Element).closest('button')
  if(!btn || !pit.open) return
  if(btn.classList.contains('pit-toggle')) return toggle()
  const code=pit.dataset.code!
  if(btn.dataset.tire && !advanceClock() && !race.locked) {
    race.setOrder(code,{...race.orders[code],pit_this_lap:true,next_compound:btn.dataset.tire as Compound})
    showCard(code)
  }
  pit.close()
})

document.addEventListener('keydown',e=>{
  if(e.code==='Space' && race && race.phase!=='finished' && !e.altKey && !e.ctrlKey && !e.metaKey){
    e.preventDefault()
    if(!e.repeat) toggle()
  }
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && race?.phase==='running') toggle()
})
void reset()
