import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import type { Session, Order } from '../src/types'

// Speed up the browser clock only. Vercel still runs the real engine for every call.
async function setup(page:Page) {
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')})
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'))
  const response=page.waitForResponse(r=>r.url().endsWith('/api/races'))
  await page.goto('/')
  return response
}

async function elapse(page:Page,ms:number){
  await page.clock.fastForward(ms-32)
  await page.clock.runFor(32)
}

function nextResponse(page:Page){
  return page.waitForResponse(r=>r.url().endsWith('/api/races') && r.status()===200)
}

test('continuous Silverstone through classification and restart', async ({page,request}, info)=>{
  const errors:string[]=[]
  page.on('pageerror', error=>errors.push(error.message))
  const gridResponse=await setup(page)
  expect(gridResponse.status()).toBe(201)
  const initial:Session=await gridResponse.json()
  const hostedStates=[initial.state]
  const control=page.locator('#playback')
  const nor=page.locator('[data-car=NOR]')
  const pia=page.locator('[data-car=PIA]')
  const meter=page.locator('.map .deadline')
  await expect(page.locator('.entry')).toHaveCount(22)
  await expect(pia.locator('[data-box]')).toBeDisabled()
  await expect(pia).toContainText('Pits open on lap 2')
  await page.evaluate(()=>document.fonts.ready)
  await expect(control).toBeInViewport({ratio:1})
  await expect(page.locator('.entry').last()).toBeInViewport({ratio:1})
  await page.screenshot({path:info.outputPath('grid.png')})

  const history:Record<string,Order>[]=[]
  let pending=nextResponse(page)
  await control.click()
  await expect(control).toHaveText('Pause')
  const first:Session=await (await pending).json()
  await page.clock.runFor(80)
  const marker=page.locator('#markers > g').first()
  const origin=await marker.getAttribute('transform')
  let elapsed=80
  for(const speed of [1,2,4,8]){
    await page.locator(`[data-speed="${speed}"]`).click()
    await elapse(page,1000)
    elapsed+=speed*1000
    const left=(first.state.cars[0].cumulative_time_s-elapsed/1000)
    const displayed=Number((await meter.innerText()).match(/([\d.]+)s$/)![1])
    expect(Math.abs(displayed-left/speed)).toBeLessThan(.4)
  }
  expect(await marker.getAttribute('transform')).not.toBe(origin)
  await page.keyboard.press('Space')
  await expect(control).toHaveText('Resume')
  const frozen=await meter.innerText()
  await elapse(page,180000)
  await expect(meter).toHaveText(frozen)
  await control.click()

  for(let lap=1;lap<=52;lap++){
    if(lap===2){
      const changed=nextResponse(page)
      await nor.locator('[data-pace=PUSH]').click()
      await changed
      await pia.locator('[data-box]').click()
      await page.locator('.pit-toggle').click()
      await expect(page.locator('.pit-toggle')).toHaveText('Resume')
      await page.locator('[data-tire=MEDIUM]').click()
      await pia.locator('[data-cancel]').click()
      await expect(pia.locator('[data-cancel]')).toHaveCount(0)
      await control.click()
      await pia.locator('[data-box]').click()
      pending=page.waitForResponse(r=>r.url().endsWith('/api/races') && r.status()===200 &&
        r.request().postDataJSON().driver_orders?.PIA.next_compound==='HARD')
      await page.locator('[data-tire=HARD]').click()
      await expect(pia).toContainText('Box · Hard')
    }
    if(lap===20){
      await nor.locator('[data-box]').click()
      pending=nextResponse(page)
      await page.locator('[data-tire=HARD]').click()
    }
    const response=await pending
    const body=response.request().postDataJSON()
    expect(body.id).toBe(initial.id)
    expect(body.history).toEqual(history)
    history.push(body.driver_orders)
    const snapshot:Session=await response.json()
    expect(snapshot.id).toBe(initial.id)
    const state=snapshot.state
    expect(state.lap).toBe(lap)
    const duration=(state.cars[0].cumulative_time_s-hostedStates.at(-1)!.cars[0].cumulative_time_s)*1000
    hostedStates.push(state)
    if(lap<52) pending=nextResponse(page)
    if(lap===2){
      // Inspect an actual side-by-side pass, not just the next lap's result.
      for(let i=0;i<35;i++){
        await elapse(page,260)
        elapsed+=260*8
        if(await page.locator('#markers .battle').count())break
      }
      const pair=await page.locator('#markers .battle').evaluateAll(els=>els.map(el=>el.getAttribute('data-code')))
      expect(state.events_last_lap.some(e=>e.type==='OVERTAKE' && pair.includes(e.attacker!) && pair.includes(e.defender!))).toBe(true)
      await page.screenshot({path:info.outputPath('pass.png')})
    }
    if(lap===3){
      const marker=page.locator('#markers [data-code=PIA]')
      const at=async (fraction:number)=>{
        const ms=Math.round((duration*fraction-elapsed)/8)
        await elapse(page,ms)
        elapsed+=ms*8
      }
      await at(.115)
      await expect(marker).toHaveAttribute('data-phase','in')
      await at(.30)
      await expect(marker).toHaveAttribute('data-phase','box')
      const box=await marker.getAttribute('transform')
      await expect(page.locator('[data-driver=PIA] .timing')).toHaveText('PIT')
      await expect(pia.locator('.position')).toHaveText('P'+await marker.locator('.rank').textContent())
      await page.screenshot({path:info.outputPath('pit.png')})
      await at(.40)
      expect(await marker.getAttribute('transform')).toBe(box)
      await at(.485)
      await expect(marker).toHaveAttribute('data-phase','out')
      await at(.52)
      await expect(marker).toHaveAttribute('data-phase','track')
      await expect(marker.locator('.rank')).toHaveText(String(hostedStates[2].cars.find(c=>c.driver_code==='PIA')!.position))
      await expect(pia).toContainText('Stop complete')
      await expect(page.locator('.feed')).toContainText('PIA · Pit stop complete → Hard')
      // The last three cars are separated by roughly 0.6 s and 10 s.
      // Check their actual SVG centers, including the collision handling.
      const tail=hostedStates[2].cars.slice(-3)
      expect(tail[1].interval_to_ahead_s).toBeLessThan(1)
      expect(tail[2].interval_to_ahead_s).toBeGreaterThan(9)
      const separation=await page.evaluate(codes=>{
        const [a,b,c]=codes.map(code=>document.querySelector<SVGGElement>(
          `#markers [data-code="${code}"]`)!.transform.baseVal.getItem(0).matrix)
        return Math.hypot(b.e-c.e,b.f-c.f)/Math.hypot(a.e-b.e,a.f-b.f)
      },tail.map(c=>c.driver_code))
      expect(separation).toBeGreaterThan(2)
      await page.screenshot({path:info.outputPath('exit.png')})
    }
    // No lap button, just let the game cross the timing line at 8x.
    await elapse(page,Math.ceil((duration-elapsed)/8)+48)
    elapsed=0
    if(lap<52) await expect(page.locator('.lap strong')).toHaveText(String(lap+1))
    if(lap>=2){
      const a=state.cars.find(c=>c.driver_code==='NOR')!
      const b=state.cars.find(c=>c.driver_code==='PIA')!
      expect(a.pace_mode).toBe('PUSH')
      expect(b.pace_mode).toBe('BALANCED')
      expect(a.pit_laps).toEqual(lap<20?[]:[20])
      expect(b.pit_laps).toEqual([2])
      if(lap===2){
        expect(b).toMatchObject({compound:'HARD',tire_age_laps:0})
        await expect(pia).toContainText('Pit entry')
      }
      if(lap===3) expect(b.tire_age_laps).toBe(1)
    }
  }
  await expect(control).toHaveText('Restart race')
  const stale=await request.post('/api/races',{data:{id:initial.id,history,lap:1}})
  expect(stale.status()).toBe(409)
  const final:Session=await (await request.post('/api/races',{data:{id:initial.id,history,lap:52}})).json()
  expect(final.state.finished).toBe(true)
  expect(final.state).toEqual(hostedStates[52])
  const reference=JSON.parse(execFileSync('.venv/bin/python', ['-m','tests.reference'], {
    input:JSON.stringify(history), encoding:'utf8', maxBuffer:8*1024*1024
  }))
  expect(reference).toHaveLength(53)
  hostedStates.forEach((state,lap)=>expect(state, 'engine parity at lap '+lap).toEqual(reference[lap]))
  const rows=await page.locator('.entry').evaluateAll(rows=>rows.map(r=>
    [r.children[0].textContent,r.children[1].textContent,r.children[2].textContent,r.children[5].textContent]))
  expect(rows).toEqual(final.state.cars.map(c=>[
    String(c.position),c.driver_code,c.status==='DNF'?'DNF':c.status.startsWith('DSQ')?'DSQ':
    c.status.startsWith('+')?c.status:c.position===1?'Leader':'+'+c.gap_to_leader_s!.toFixed(3),String(c.points)
  ]))
  await page.screenshot({path:info.outputPath('finish.png')})
  const restart=page.waitForResponse(r=>r.url().endsWith('/api/races'))
  await control.click()
  const reset:Session=await (await restart).json()
  expect(reset.id).not.toBe(initial.id)
  expect(reset.state).toEqual(initial.state)
  await expect(control).toHaveText('Start race')
  await expect(nor.locator('[data-pace=BALANCED]')).toHaveAttribute('aria-pressed','true')
  expect(errors).toEqual([])
})

test('missing function and dropped stop response are recoverable', async ({page})=>{
  await page.route('**/api/races', route=>route.fulfill({status:404, contentType:'text/plain', body:'NOT_FOUND'}), {times:1})
  await setup(page)
  await expect(page.locator('#alert')).toContainText('HTTP 404')
  const control=page.locator('#playback')
  await control.click()
  await expect(control).toHaveText('Start race')
  const first=nextResponse(page)
  await control.click()
  await (await first).finished()
  const second=nextResponse(page)
  await elapse(page,110000)
  await (await second).finished()
  const pia=page.locator('[data-car=PIA]')
  await pia.locator('[data-box]').click()
  await page.route('**/api/races',async route=>{
    const completed=await route.fetch()
    expect((await completed.json()).state.lap).toBe(2)
    await route.abort()
  },{times:1})
  await page.locator('[data-tire=HARD]').click()
  await expect(page.locator('#alert')).toContainText('still queued')
  await expect(pia).toContainText('Box · Hard')
  const retry=nextResponse(page)
  await control.click()
  await (await retry).finished()
  await elapse(page,110000)
  await expect(page.locator('.lap strong')).toHaveText('3')
  await expect(pia).toContainText('Pit entry')
  await expect(pia.locator('.stats > div').last().locator('b')).toHaveText('1')
})

test('late pit order wins over the buffered result and cannot spill into the next lap',async ({page})=>{
  await setup(page)
  const first=nextResponse(page)
  await page.locator('#playback').click()
  await (await first).finished()
  const second=nextResponse(page)
  await elapse(page,110000)
  const s:Session=await (await second).json()
  // Queue one second before the line, with a two-second API delay.
  await elapse(page,Math.ceil(s.state.cars[0].last_lap_time_s!*1000)-1000)
  const pia=page.locator('[data-car=PIA]')
  await pia.locator('[data-box]').click()
  let release!:()=>void
  const held=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/api/races',async route=>{
    await held
    await route.continue()
  },{times:1})
  await page.locator('[data-tire=HARD]').click()
  await elapse(page,2000)
  await expect(page.locator('.map .deadline')).toHaveText('Calls closed')
  await pia.locator('[data-cancel]').click()
  await expect(pia).toContainText('Box · Hard')
  const updated=nextResponse(page)
  release()
  const accepted:Session=await (await updated).json()
  expect(accepted.state.cars.find(c=>c.driver_code==='PIA')?.pit_laps).toEqual([2])
  const next=nextResponse(page)
  await page.clock.runFor(100)
  const third=await next
  expect(third.request().postDataJSON().driver_orders.PIA.pit_this_lap).toBe(false)
  await expect(page.locator('.lap strong')).toHaveText('3')
  await expect(pia).toContainText('Pit entry')
  await pia.locator('[data-box]').click()
  await third.finished()
  await elapse(page,150000)
  await expect(page.locator('dialog')).not.toBeVisible()
  await expect(page.locator('.lap strong')).toHaveText('4')
  await expect(pia.locator('.stats > div').last().locator('b')).toHaveText('1')
})
