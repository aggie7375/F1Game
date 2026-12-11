import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { LapMotion } from '../src/motion'
import type { State } from '../src/types'

function engineRun(lastStop=false):State[]{
  const calls=Array.from({length:52},(_,i)=>({
    NOR:{pace_mode:i?'PUSH':'BALANCED',pit_this_lap:i===19,next_compound:i===19?'HARD':undefined},
    PIA:{pace_mode:'BALANCED',pit_this_lap:i===1 || (lastStop&&i===51),
      next_compound:i===1?'HARD':lastStop&&i===51?'MEDIUM':undefined}
  }))
  return JSON.parse(execFileSync('.venv/bin/python',['-m','tests.reference'],{
    input:JSON.stringify(calls),encoding:'utf8',maxBuffer:8*1024*1024
  }))
}

test('intervals open and close smoothly even when positions stay the same',()=>{
  const state=engineRun()[1]
  const formation=(intervals:number[])=>({...state,events_last_lap:[],
    cars:state.cars.slice(0,intervals.length).map((c,i)=>({...c,interval_to_ahead_s:intervals[i]}))})
  const first=new LapMotion(formation([0,.6,4]))
  const [a,b,c]=first.frame(1)
  const close=a.distance-b.distance, wide=b.distance-c.distance
  expect(close).toBeGreaterThan(0)
  expect(wide).toBeGreaterThan(3*close)
  const next=new LapMotion(formation([0,4,.6]),first.outgoing)
  const gaps=(t:number)=>{
    const [x,y,z]=next.frame(t)
    return [x.distance-y.distance,y.distance-z.distance]
  }
  expect(gaps(0)[0]).toBeCloseTo(close,8)
  expect(gaps(.1)[0]).toBeGreaterThan(close)
  expect(gaps(.1)[0]).toBeLessThan(wide)
  expect(gaps(.5)[0]).toBeCloseTo(wide,8)
  expect(gaps(.5)[1]).toBeCloseTo(close,8)
  // More than one lap of intervals must still give distinct, ordered gaps.
  const spread=new LapMotion(formation([0,.6,4,10,40,90])).frame(.5)
  const projected=spread.slice(1).map((f,i)=>spread[i].distance-f.distance)
  expect(spread[0].distance-spread.at(-1)!.distance).toBeLessThan(1)
  for(let i=1;i<projected.length;i++) expect(projected[i]).toBeGreaterThan(projected[i-1])
})

test('every reported pass crosses side by side and each stop rejoins in engine order',()=>{
  const states=engineRun()
  let previous:LapMotion|undefined
  for(const [lap,state] of states.entries()){
    const next=states[lap+1]
    const plan=new LapMotion(state,previous?.outgoing)
    if(next)plan.preview(next,0)
    const prevEnd=previous?.frame(1)
    const stops=state.events_last_lap.filter(e=>e.type==='PIT_STOP')
    const passes=next?.events_last_lap.filter(e=>e.type==='OVERTAKE')??[]
    const seen=new Set<string>()
    let last=plan.frame(0)
    if(prevEnd) for(const f of last){
      expect(f.distance+1).toBeCloseTo(prevEnd.find(x=>x.code===f.code)!.distance,8)
    }
    for(let i=1;i<=500;i++){
      const frame=plan.frame(i/500)
      for(const f of frame){
        const old=last.find(x=>x.code===f.code)!
        if(f.distance<old.distance-1e-8 || f.distance-old.distance>.012)
          throw new Error('Discontinuous motion on lap '+lap+' for '+f.code)
        if(f.phase==='in') seen.add('in'+f.code)
        if(f.phase==='box' && old.phase==='box' && f.lane===old.lane) seen.add('box'+f.code)
        if(old.phase==='out' && !f.phase){
          expect(state.cars[f.rank-1].driver_code).toBe(f.code)
          seen.add('out'+f.code)
        }
        if(f.pass?.back===f.code){
          const defender=frame.find(x=>x.code===f.pass!.front)!
          if(f.rank<defender.rank && old.rank>last.find(x=>x.code===defender.code)!.rank){
            expect(f.side-defender.side).toBeGreaterThan(32)
            seen.add(f.code+'-'+defender.code)
          }
        }
      }
      last=frame
    }
    for(const e of stops) for(const phase of ['in','box','out']) expect(seen.has(phase+e.driver_code)).toBe(true)
    for(const e of passes)expect(seen.has(e.attacker+'-'+e.defender)).toBe(true)
    previous=plan
  }
})

test('last lap stop has a complete lane path before classification',()=>{
  const states=engineRun(true)
  const plan=new LapMotion(states[52],new LapMotion(states[51]).outgoing)
  const stop=states[52].cars.find(c=>c.driver_code==='PIA')!
  expect(stop.pit_laps).toContain(52)
  const marker=plan.frame(plan.lastExit+.001).find(f=>f.code==='PIA')!
  expect(marker.phase).toBeUndefined()
  expect(marker.rank).toBe(stop.position)
})
