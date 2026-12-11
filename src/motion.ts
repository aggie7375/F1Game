import type { Car, State } from './types'

// Distances in schematic laps, measured from pit entry. All time within a lap
// is illustrative. The only inputs to the choreography are engine snapshots.
export const entry = .905
export const bypass = .151
const smooth = (x:number) => x*x*(3-2*x)

export type Formation = {order:string[], offsets:number[]}

// Offsets trail the leader in fractions of a lap. Keep a marker-sized floor
// for close battles. Only compress long intervals when the field would wrap
// into the pit merge and pass windows. One scale applies to the entire field.
function timingOffsets(cars:Car[]) {
  const seconds=cars[0]?.last_lap_time_s
  if(!seconds) return cars.map((_,i)=>i*.019) // starting grid
  const gaps=cars.map((car,i)=>{
    if(!i) return 0
    const delta=car.interval_to_ahead_s ??
      (car.cumulative_time_s-cars[i-1].cumulative_time_s)
    return Math.max(0,delta)/seconds
  })
  function project(scale:number){
    let total=0
    return gaps.map((gap,i)=>{
      if(!i) return 0
      const space=scale ? Math.log1p(scale*gap)/scale : gap
      return total+=Math.hypot(.0085,space)
    })
  }
  // Leave enough track after pit exit to animate passes before the line.
  const maxSpan=.62
  const natural=project(0)
  if((natural.at(-1)??0)<=maxSpan) return natural
  let low=0, high=1
  while(project(high).at(-1)!>maxSpan) high*=2
  for(let i=0;i<16;i++){
    const scale=(low+high)/2
    if(project(scale).at(-1)!>maxSpan) low=scale
    else high=scale
  }
  return project(high)
}

type Pass = {front:string, back:string, reported:boolean}
type Round = {order:string[], pairs:Pass[]}
type Frame = {code:string, distance:number, side:number, lane?:number,
  phase?:'in'|'box'|'out', pass?:Pass, rank:number}

function pitCodes(s:State) {
  return s.events_last_lap.filter(e=>e.type==='PIT_STOP').map(e=>e.driver_code!)
}

// Decompose an order change into disjoint adjacent passes. A driver can only
// participate in one pair at a time, even when the engine awards several places.
function rounds(start:string[], result:State):Round[] {
  const order=[...start]
  const moves:Round[]=[]
  const events=result.events_last_lap.filter(e=>e.type==='OVERTAKE')
  const stationary=new Set(pitCodes(result))
  for(const car of result.cars){
    if(car.status==='DNF'||car.status.startsWith('DSQ')) stationary.add(car.driver_code)
  }
  // Stops belong to the pit sequence, not on-track passes. Leave a place
  // for each of those cars while the rest of the field sorts itself.
  const track=result.cars.map(c=>c.driver_code).filter(c=>order.includes(c)&&!stationary.has(c))
  const target=order.map(c=>stationary.has(c)?c:track.shift()!)
  function sort(goal:string[]){
    const destination=new Map(goal.map((code,i)=>[code,i]))
    while(true){
      const pairs:Pass[]=[]
      for(let i=1;i<order.length;i++){
        const [front,back]=[order[i-1],order[i]]
        if(destination.get(front)!<=destination.get(back)!) continue
        pairs.push({front,back,reported:events.some(e=>e.attacker===back&&e.defender===front)})
        order[i-1]=back
        order[i]=front
        i++
      }
      if(!pairs.length) break
      moves.push({order:[...order],pairs})
    }
  }
  // Include passes that were undone later in the very same lap.
  const exchanges=[...order]
  for(const e of events){
    const a=exchanges.indexOf(e.attacker!), d=exchanges.indexOf(e.defender!)
    if(d>=0 && a>d) exchanges.splice(d,0,...exchanges.splice(a,1))
  }
  sort(exchanges)
  sort(target)
  return moves
}

// Spread independent battles through the lap when there's room. Keep the
// original parallel rounds on crowded starts or late replacement responses.
function spaceBattles(start:string[], moves:Round[], room:number) {
  const separated:Round[]=[]
  const order=[...start]
  for(const move of moves){
    for(const pair of move.pairs){
      const i=order.indexOf(pair.front)
      order[i]=pair.back
      order[i+1]=pair.front
      separated.push({pairs:[pair],order:[...order]})
    }
  }
  return separated.length*.08<=room ? separated : moves
}

export class LapMotion {
  private cars:string[]
  private stops:string[]
  private delay:number
  private start:number
  private merge:boolean
  private origin:string[]
  private moves:Round[]=[]
  private buffered?:State
  private originTime=0
  private incoming:Formation
  private offsets:number[]
  private settle:number
  private interval=.12
  private signature=''

  constructor(state:State,incoming?:Formation){
    const running=state.cars.filter(c=>c.status==='RUNNING' || (state.finished && c.status!=='DNF'))
    this.cars=running.map(c=>c.driver_code)
    this.offsets=timingOffsets(running)
    this.incoming=incoming ?? {order:this.cars,offsets:this.offsets}
    this.origin=this.cars
    this.stops=pitCodes(state)
    // Everybody traverses the same two gates. Stagger arrivals in the incoming
    // order and departures in engine order. Even a safety-car gain needs room
    // for a stationary stop, so stretch the approach for the whole field.
    this.merge=this.stops.length>0 || this.cars.some((c,i)=>this.incoming.order[i]!==c)
    const gains=this.cars.map((c,i)=>this.arrival(c)-this.offsets[i])
    this.delay=this.merge ? Math.max(bypass,Math.max(0,...gains)+.108) : bypass
    const clear=this.delay+(this.offsets.at(-1)??0)
    // Smoothly open or close gaps without reversing a car at the timing line.
    this.settle=Math.max(.22,-1.6*Math.min(0,...gains))
    this.start=this.merge ? clear/(1+this.delay-bypass)+.012 : state.lap===0 ? .025 : .095
  }

  private arrival(code:string) {
    return this.incoming.offsets[this.incoming.order.indexOf(code)]
  }

  get lastExit() {
    return Math.max(0,...this.stops.map(c=>this.delay+this.offsets[this.cars.indexOf(c)]))/(1+this.delay-bypass)
  }

  get outgoing():Formation {
    return {order:this.moves.at(-1)?.order ?? this.origin,offsets:this.offsets}
  }

  // Smoothstep peaks at 1.5 times the average speed. A wide pass needs
  // enough time for the defender to drop back without travelling backwards.
  // Leave any unscheduled changes for the next confirmed merge.
  private fitMoves(room:number, fixedInterval?:number) {
    let minimum=.036
    for(const [i,move] of this.moves.entries()){
      let required=minimum
      for(const pair of move.pairs){
        const slot=move.order.indexOf(pair.back)
        const gap=this.offsets[slot+1]-this.offsets[slot]
        required=Math.max(required,1.5*gap/(1+this.delay-bypass))
      }
      if(required>(fixedInterval ?? Infinity) || (fixedInterval ?? required)*(i+1)>room+1e-8){
        this.moves.length=i
        break
      }
      minimum=required
    }
    if(!fixedInterval && this.moves.length){
      this.interval=Math.min(Math.max(.145,minimum),room/this.moves.length)
    }
  }

  // An edited call can change the forecast. Keep a pass already in progress
  // intact and rebuild only the remaining choreography from its endpoint.
  preview(result:State, progress:number){
    if(this.buffered===result) return
    const previous=this.buffered
    this.buffered=result
    // Release the untimed grid into the first engine-provided intervals.
    if(!previous && result.lap===1 && result.cars.length===this.cars.length){
      this.offsets=timingOffsets(result.cars)
      this.settle=.75
    }
    const signature=JSON.stringify([result.cars.map(c=>c.driver_code),pitCodes(result),
      result.events_last_lap.filter(e=>e.type==='OVERTAKE').map(e=>[e.attacker,e.defender])])
    if(this.signature===signature) return
    this.signature=signature
    const index=Math.floor((progress-this.originTime)/this.interval)
    const active=previous && index>=0 ? this.moves[index] : undefined
    if(active){
      this.origin=index===0?this.origin:this.moves[index-1].order
      this.originTime+=index*this.interval
      this.moves=[active,...rounds(active.order,result)]
      // A late replan may need to finish sorting at the merge gate.
      this.fitMoves(1-this.originTime,this.interval)
      return
    }
    if(previous && index>=this.moves.length) this.origin=this.outgoing.order
    this.originTime=Math.max(this.start, previous?progress:0)
    this.moves=rounds(this.origin,result)
    const room=.965-this.originTime
    if(result.lap!==1) this.moves=spaceBattles(this.origin,this.moves,room)
    this.fitMoves(room)
    if(result.lap!==1 && this.moves.length){
      this.originTime+=Math.max(0,room-this.moves.length*this.interval)*.46
    }
  }

  frame(progress:number):Frame[]{
    const travel=progress*(1+this.delay-bypass)
    const index=(progress-this.originTime)/this.interval
    const step=Math.floor(index)
    const active=this.moves[step]
    const before=step<=0?this.origin:this.moves[Math.min(this.moves.length,step)-1]?.order ?? this.origin
    const fraction=index-step
    const blend=smooth(Math.min(1,progress/this.settle))
    const offsets=this.merge || blend===1 ? this.offsets : this.offsets.map((end,i)=>
      this.incoming.offsets[i]*(1-blend)+end*blend)
    const frames:Frame[]=this.cars.map((code,i)=>{
      const enter=this.arrival(code)
      const exit=this.delay+this.offsets[i]
      const frame:Frame={code,distance:travel-enter,side:0,rank:i+1}
      // Continue the previous lap's stop through the timing line. Only a
      // committed PIT_STOP can enter the lane, never a tentative box order.
      if(this.merge && travel<enter) return frame
      if(this.merge && travel<exit){
        const span=exit-enter
        let q=(travel-enter)/span
        const stop=this.stops.indexOf(code)
        if(stop>=0){
          const box=.5-(stop-(this.stops.length-1)/2)*Math.min(.16,.57/this.stops.length)
          const drive=Math.min(.092,span*.66)
          const arriving=travel-enter<drive*box
          const leaving=exit-travel<drive*(1-box)
          q=arriving?(travel-enter)/drive:leaving?1-(exit-travel)/drive:box
          frame.lane=q
          frame.phase=arriving?'in':leaving?'out':'box'
        }
        frame.distance=q*bypass
        return frame
      }
      let offset=offsets[i]
      if(progress>=this.start){
        const slot=before.indexOf(code)
        offset=offsets[slot]
        const pair=active?.pairs.find(p=>p.front===code || p.back===code)
        if(pair){
          const attack=pair.back===code
          offset+=(offsets[slot+(attack?-1:1)]-offset)*smooth(fraction)
          frame.side=(attack?1:-1)*18*Math.sin(Math.PI*fraction)
          if(pair.reported) frame.pass=pair
        }
      }
      frame.distance=travel-this.delay+bypass-offset
      return frame
    })
    frames.sort((a,b)=>b.distance-a.distance)
    frames.forEach((f,i)=>f.rank=i+1)
    return frames
  }
}
