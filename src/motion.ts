import type { State } from './types'

// Distances in schematic laps, measured from pit entry. All time within a lap
// is illustrative. The only inputs to the choreography are engine snapshots.
const pitch = .019
export const entry = .905
export const bypass = .151
const smooth = (x:number) => x*x*(3-2*x)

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
  private incoming:string[]
  private interval=.12
  private signature=''

  constructor(state:State,incoming?:string[]){
    this.cars=state.cars.filter(c=>c.status==='RUNNING' || (state.finished && c.status!=='DNF')).map(c=>c.driver_code)
    this.incoming=incoming ?? this.cars
    this.origin=this.cars
    this.stops=pitCodes(state)
    // Everybody traverses the same two gates. Stagger arrivals in the incoming
    // order and departures in engine order. Even a safety-car gain needs room
    // for a stationary stop, so stretch the approach for the whole field.
    const gains=this.cars.map((c,i)=>this.incoming.indexOf(c)-i)
    this.delay=Math.max(bypass,Math.max(0,...gains)*pitch+.108)
    const clear=this.delay+Math.max(0,this.cars.length-1)*pitch
    this.merge=this.stops.length>0 || gains.some(n=>n!==0)
    this.start=this.merge ? clear/(1+this.delay-bypass)+.012 : state.lap===0 ? .025 : .095
  }

  get lastExit() {
    return Math.max(0,...this.stops.map(c=>this.delay+this.cars.indexOf(c)*pitch))/(1+this.delay-bypass)
  }

  get outgoing() {return this.moves.at(-1)?.order ?? this.origin}

  // An edited call can change the forecast. Keep a pass already in progress
  // intact and rebuild only the remaining choreography from its endpoint.
  preview(result:State, progress:number){
    if(this.buffered===result) return
    const previous=this.buffered
    this.buffered=result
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
      this.moves=this.moves.slice(0,Math.max(1,Math.floor((1-this.originTime)/this.interval)))
      return
    }
    if(previous && index>=this.moves.length) this.origin=this.outgoing
    this.originTime=Math.max(this.start, previous?progress:0)
    this.moves=rounds(this.origin,result)
    const room=.965-this.originTime
    if(result.lap!==1) this.moves=spaceBattles(this.origin,this.moves,room)
    this.moves=this.moves.slice(0,Math.max(0,Math.floor(room/.036)))
    this.interval=Math.min(.145,room/Math.max(1,this.moves.length))
    if(this.interval<=0) this.interval=.1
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
    const frames:Frame[]=this.cars.map((code,i)=>{
      const enter=this.incoming.indexOf(code)*pitch
      const exit=this.delay+i*pitch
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
      let slot=i
      if(progress>=this.start){
        slot=before.indexOf(code)
        const pair=active?.pairs.find(p=>p.front===code || p.back===code)
        if(pair){
          const attack=pair.back===code
          slot+=(attack?-1:1)*smooth(fraction)
          frame.side=(attack?1:-1)*18*Math.sin(Math.PI*fraction)
          if(pair.reported) frame.pass=pair
        }
      }
      frame.distance=travel-this.delay+bypass-slot*pitch
      return frame
    })
    frames.sort((a,b)=>b.distance-a.distance)
    frames.forEach((f,i)=>f.rank=i+1)
    return frames
  }
}
