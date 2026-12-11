import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import type { Session } from '../src/types'

test('two-car Silverstone race through classification and restart', async ({page,request}, info)=>{
  const errors:string[]=[]
  page.on('pageerror', error=>errors.push(error.message))
  const start=page.waitForResponse(r=>r.url().endsWith('/api/races'))
  await page.goto('/')
  const gridResponse=await start
  expect(gridResponse.status()).toBe(201)
  const initial:Session=await gridResponse.json()
  const hostedStates=[initial.state]
  const advance=page.locator('#advance')
  const nor=page.locator('[data-car=NOR]')
  const pia=page.locator('[data-car=PIA]')
  await expect(page.locator('.entry')).toHaveCount(22)
  await expect(pia.locator('[data-box]')).toBeDisabled()
  await expect(pia).toContainText('Pits open on lap 2')
  await page.evaluate(()=>document.fonts.ready)
  await expect(advance).toBeInViewport({ratio:1})
  await expect(page.locator('.entry').last()).toBeInViewport({ratio:1})
  await page.screenshot({path:info.outputPath('grid.png')})

  const history: unknown[] = []
  async function next(lap:number){
    // Respect the game's double-click guard, including after session creation.
    await page.waitForTimeout(370)
    const reply=page.waitForResponse(r=>r.url().endsWith('/api/races'))
    if(lap===2) await advance.dblclick()
    else await advance.click()
    const response=await reply
    expect(response.status()).toBe(200)
    const body=response.request().postDataJSON()
    expect(body.id).toBe(initial.id)
    expect(body.history).toEqual(history)
    history.push(body.driver_orders)
    const snapshot:Session=await response.json()
    expect(snapshot.state.lap).toBe(lap)
    expect(snapshot.id).toBe(initial.id)
    hostedStates.push(snapshot.state)
    await expect(page.locator('.lap strong')).toHaveText(String(lap))
    return snapshot.state
  }

  await next(1)
  await nor.locator('[data-pace=PUSH]').click()
  await pia.locator('[data-box]').click()
  await page.locator('[data-tire=MEDIUM]').click()
  await pia.locator('[data-cancel]').click()
  await expect(pia.locator('[data-cancel]')).toHaveCount(0)
  await pia.locator('[data-box]').click()
  await page.locator('[data-tire=HARD]').click()
  await expect(pia).toContainText('Box · Hard')
  const second=await next(2)
  const car=(code:string)=>second.cars.find(c=>c.driver_code===code)
  expect(car('NOR')).toMatchObject({pace_mode:'PUSH',compound:'MEDIUM',pit_stops:0})
  expect(car('PIA')).toMatchObject({pace_mode:'BALANCED',compound:'HARD',pit_laps:[2],tire_age_laps:0})
  await expect(pia).toContainText('Stop complete')
  await expect(page.locator('.feed')).toContainText('PIA · Pit stop complete → Hard')
  await page.screenshot({path:info.outputPath('pit.png')})

  const stale=await request.post('/api/races',{data:{id:initial.id,history,lap:1}})
  expect(stale.status()).toBe(409)
  expect((await stale.json()).error).toContain('Lap')
  for(let lap=3;lap<=52;lap++){
    if(lap===20){
      await nor.locator('[data-box]').click()
      await page.locator('[data-tire=HARD]').click()
    }
    const state=await next(lap)
    const a=state.cars.find(c=>c.driver_code==='NOR')!
    const b=state.cars.find(c=>c.driver_code==='PIA')!
    expect(a.pace_mode).toBe('PUSH')
    expect(b.pace_mode).toBe('BALANCED')
    expect(a.pit_laps).toEqual(lap<20?[]:[20])
    expect(b.pit_laps).toEqual([2])
    if(lap===3) expect(b.tire_age_laps).toBe(1)
  }
  const final:Session=await (await request.post('/api/races',{data:{id:initial.id,history,lap:52}})).json()
  expect(final.state.finished).toBe(true)
  expect(final.state).toEqual(hostedStates[52])
  // Compare every field of every Vercel response to a single continuous RaceEngine.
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
  await page.waitForTimeout(370)
  const restart=page.waitForResponse(r=>r.url().endsWith('/api/races'))
  await advance.click()
  const reset:Session=await (await restart).json()
  expect(reset.id).not.toBe(initial.id)
  expect(reset.state).toEqual(initial.state)
  await expect(nor.locator('[data-pace=BALANCED]')).toHaveAttribute('aria-pressed','true')
  expect(errors).toEqual([])
})

test('missing function and dropped stop response are recoverable', async ({page})=>{
  await page.route('**/api/races', route=>route.fulfill({status:404, contentType:'text/plain', body:'NOT_FOUND'}), {times:1})
  await page.goto('/')
  await expect(page.locator('#alert')).toContainText('HTTP 404')
  await page.waitForTimeout(400)
  await page.locator('#advance').click()
  await expect(page.locator('.lap strong')).toHaveText('0')
  await page.waitForTimeout(400)
  await page.locator('#advance').click()
  await expect(page.locator('.lap strong')).toHaveText('1')
  const pia = page.locator('[data-car=PIA]')
  await pia.locator('[data-box]').click()
  await page.locator('[data-tire=HARD]').click()
  await page.route('**/api/races', async route=>{
    const completed = await route.fetch()
    expect((await completed.json()).state.lap).toBe(2)
    await route.abort()
  }, {times:1})
  await page.waitForTimeout(400)
  await page.locator('#advance').click()
  await expect(page.locator('#alert')).toContainText('still queued')
  await expect(pia).toContainText('Box · Hard')
  await page.waitForTimeout(400)
  await page.locator('#advance').click()
  await expect(page.locator('.lap strong')).toHaveText('2')
  await expect(pia).toContainText('Stop complete')
  await expect(pia.locator('.stats > div').last().locator('b')).toHaveText('1')
})
