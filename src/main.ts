import './style.css'
import { type Order, type Session, type Compound, type Pace } from './types'
import { advance, center, driver, feed, feedItems, header, pitMenu, tower } from './views'
import { placeField } from './circuit'

const game = document.querySelector('main')!
const pit = document.querySelector('dialog')!
const alert = document.querySelector<HTMLElement>('#alert')!
let session: Session
let orders: Record<string,Order> = {}
let history: {lap:number; items:ReturnType<typeof feedItems>}[] = []
let gap = false
let busy = false
let lastAdvance = -Infinity

function card(code:string) {
  return driver(session,session.state.cars.find(c=>c.driver_code===code)!,orders[code])
}
function render() {
  const s = session.state
  game.innerHTML = header(s)+`<div class="layout">
    ${tower(s,gap)}
    <div class="middle">${center(s)}${feed(history)}</div>
    <div class="team">${Object.keys(orders).map(card).join('')}${advance(s.finished)}</div>
  </div>`
  if (!s.finished) placeField(s)
}

function accept(next:Session, reset:boolean) {
  const previous = reset ? [] : session.state.cars
  session = next
  if(reset) {
    orders={}
    gap=false
    history=[]
  }
  const s = next.state
  // Keep pace through standing starts even when the engine doesn't echo it.
  for (const c of s.cars.filter(c=>c.team===s.player_team)) {
    orders[c.driver_code] = {pace_mode: orders[c.driver_code]?.pace_mode ?? c.pace_mode, pit_this_lap:false}
  }
  history.unshift({lap:s.lap,items:feedItems(s)})
  if(s.finished) gap=true
  render()
  if (previous.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const row of document.querySelectorAll<HTMLElement>('.entry')) {
      const from = previous.find(c=>c.driver_code===row.dataset.driver)!.position
      const to = s.cars.find(c=>c.driver_code===row.dataset.driver)!.position
      if (from===to) continue
      const shift = Math.max(-3, Math.min(3, from-to))
      row.animate([{transform:'translateY('+shift*100+'%)', opacity:.25},
        {transform:'translateY(0)',opacity:1}], {duration:240, easing:'ease-out'})
    }
  }
}

async function step() {
  if(busy || pit.open || performance.now()-lastAdvance<350) return
  busy=true
  lastAdvance=performance.now()
  game.setAttribute('aria-busy','true')
  alert.textContent=''
  const reset = !session || session.state.finished
  try {
    const response = await fetch(reset?'/api/races':'/api/races/'+session.id+'/advance',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify(reset?{}:{lap:session.state.lap,driver_orders:orders})
    })
    const data = await response.json()
    if (response.ok || response.status===409) accept(data, reset)
    if(!response.ok) alert.textContent = data.error
  } catch {
    alert.textContent='Connection lost. Retry to sync the lap, or reload to restart.'
    if(!session) game.innerHTML='<button id="advance">Retry</button>'
  } finally {
    game.removeAttribute('aria-busy')
    busy=false
  }
}

game.addEventListener('click',e=>{
  if(busy) return
  const btn = (e.target as Element).closest('button')
  if(!btn) return
  if(btn.id==='advance') {
    if(e.detail<2) void step()
    return
  }
  if(btn.id==='gap'){
    gap=!gap
    document.querySelector('.tower')!.outerHTML=tower(session.state,gap)
    return
  }
  const panel=btn.closest<HTMLElement>('[data-car]')
  if(!panel) return
  const code=panel.dataset.car!
  const order=orders[code]
  if(btn.hasAttribute('data-box')){
    pit.dataset.code=code
    pit.innerHTML=pitMenu(session.state,code)
    pit.showModal()
    return
  }
  if(btn.dataset.pace) order.pace_mode=btn.dataset.pace as Pace
  if(btn.hasAttribute('data-cancel')) orders[code]={pace_mode:order.pace_mode,pit_this_lap:false}
  panel.outerHTML=card(code)
})

pit.addEventListener('click',e=>{
  const btn=(e.target as Element).closest('button')
  if(!btn) return
  const code=pit.dataset.code!
  if(btn.dataset.tire) {
    orders[code].pit_this_lap=true
    orders[code].next_compound=btn.dataset.tire as Compound
    document.querySelector(`[data-car="${code}"]`)!.outerHTML=card(code)
  }
  pit.close()
})

document.addEventListener('keydown',e=>{
  if(e.code==='Space' && !session?.state.finished && !pit.open && !e.altKey && !e.ctrlKey && !e.metaKey){
    e.preventDefault()
    if(!e.repeat && session) void step()
  }
})
void step()
