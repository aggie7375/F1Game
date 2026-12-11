import type { Order, Session } from './types'

export type Phase = 'grid' | 'running' | 'paused' | 'retry' | 'finished'
export const speeds = [1, 2, 4, 8] as const
type Orders = Record<string, Order>

export async function fetchRace(body: object, signal?:AbortSignal):Promise<Session> {
  const timeout = AbortSignal.timeout(30000)
  const response = await fetch('/api/races', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: JSON.stringify(body)
  })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`Race API unavailable (HTTP ${response.status}). Check the Python function at /api/races.`)
  }
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || `Race API error (HTTP ${response.status}).`)
  return data
}

// Vercel computes the lap. Playback only controls when that result becomes visible.
// An order edit replaces the pending result, never the confirmed history.
export class Playback {
  phase:Phase = 'grid'
  speed:number = 1
  elapsed = 0
  duration = 0
  orders: Orders = {}
  private confirmed: Orders[] = []
  private next?: { result: Session, orders: Orders }
  private request?: AbortController
  private lastTick = 0

  constructor(public session:Session, private onError:(message:string)=>void, private paint:()=>void) {
    for(const car of session.state.cars.filter(c=>c.team===session.state.player_team)){
      this.orders[car.driver_code]={pace_mode:car.pace_mode,pit_this_lap:false}
    }
  }

  get preview() { return this.next?.result.state }
  // Preserve the position already shown if revised orders change the duration.
  private anchor = { time:0, fraction:0 }
  get mapProgress() {
    if(!this.duration || this.locked) return this.progress
    const {time,fraction}=this.anchor
    return fraction+(1-fraction)*(this.elapsed-time)/(this.duration-time)
  }

  get progress() { return this.duration ? Math.min(1,this.elapsed/this.duration) : 0 }
  get locked() { return this.progress===1 || this.phase==='finished' }

  toggle() {
    if (this.phase==='finished') return
    if (this.phase==='running') {
      this.phase='paused'
      return
    }
    this.phase='running'
    this.lastTick=performance.now()
    if (!this.request && !this.next) void this.prepare()
  }

  setOrder(code:string, order:Order) {
    if(this.locked) return
    this.orders[code]=order
    if(this.phase==='running' || this.phase==='paused') void this.prepare()
  }

  private async prepare() {
    this.request?.abort()
    const request = new AbortController()
    this.request=request
    this.next=undefined
    const orders=structuredClone(this.orders)
    const {id,state}=this.session
    try {
      const result = await fetchRace({id, lap:state.lap, history:this.confirmed, driver_orders:orders}, request.signal)
      if(request.signal.aborted) return
      const seconds=result.state.cars[0].cumulative_time_s-state.cars[0].cumulative_time_s
      if(result.id!==id || result.state.lap!==state.lap+1 || !Number.isFinite(seconds) || seconds<=0){
        throw new Error('Unexpected race response. Retry the lap.')
      }
      this.next={result,orders}
      // Once the deadline passes, wait for the last edit without reopening calls.
      if(!this.locked) {
        if(this.duration) this.anchor={time:this.elapsed,fraction:this.mapProgress}
        this.duration=seconds
      }
      if(this.phase==='paused') this.paint()
    } catch(error) {
      if(request.signal.aborted) return
      this.phase='retry'
      this.onError(error instanceof TypeError || error instanceof DOMException
        ? 'Race API unreachable. Your orders are still queued. Retry to resume.'
        : error instanceof Error ? error.message : 'Race request failed. Please retry.')
    } finally {
      if(this.request===request) this.request=undefined
    }
  }

  // Returns the prior snapshot only when one lap crosses the line.
  tick(now:number) {
    if(this.phase!=='running') return
    this.elapsed+=Math.max(0,now-this.lastTick)/1000*this.speed
    this.lastTick=now
    if(!this.locked || !this.next) return
    const previous=this.session
    this.session=this.next.result
    this.confirmed.push(this.next.orders)
    this.next=undefined
    for(const order of Object.values(this.orders)){
      order.pit_this_lap=false
      delete order.next_compound
    }
    this.elapsed=0
    this.duration=0
    this.anchor={time:0,fraction:0}
    if(this.session.state.finished) this.phase='finished'
    else void this.prepare()
    return previous
  }
}
