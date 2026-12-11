import './style.css'
import type { Compound, Pace } from './types'
import { center, driver, feed, feedItems, header, pitMenu, playbackControls, tower } from './views'
import { placeField } from './circuit'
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
let moveField: ((progress:number)=>void) | undefined
let lastPaint = 0

function card(code:string) {
  return driver(race.session,race.session.state.cars.find(c=>c.driver_code===code)!,race.orders[code])
}

function render() {
  const s = race.session.state
  game.innerHTML = header(s,race.phase==='grid')+`<div class="layout">
    ${tower(s,gap)}
    <div class="middle">${center(s)}${feed(history)}</div>
    <div class="team">${Object.keys(race.orders).map(card).join('')}<div id="controls">${playbackControls(race.phase,race.speed)}</div></div>
  </div>`
  moveField = s.finished ? undefined : placeField(s)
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
  if(!reduced.matches) moveField?.(race.progress)
}

function refreshControls() {
  game.querySelector('#controls')!.innerHTML=playbackControls(race.phase,race.speed)
  paint()
}

function advanceClock() {
  const now=performance.now()
  const previous=race.tick(now)
  if(previous){
    if(pit.open) pit.close()
    const s=race.session.state
    history.unshift({lap:s.lap,items:feedItems(s)})
    if(s.finished) gap=true
    render()
    if(!reduced.matches){
      for(const row of document.querySelectorAll<HTMLElement>('.entry')){
        const from=previous.state.cars.find(c=>c.driver_code===row.dataset.driver)!.position
        const to=s.cars.find(c=>c.driver_code===row.dataset.driver)!.position
        if(from===to) continue
        const shift=Math.max(-3,Math.min(3,from-to))
        row.animate([{transform:'translateY('+shift*100+'%)',opacity:.25},
          {transform:'translateY(0)',opacity:1}],{duration:240,easing:'ease-out'})
      }
    }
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
