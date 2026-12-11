export const paces = ['CONSERVE', 'BALANCED', 'PUSH'] as const
export const compounds = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] as const
export type Pace = typeof paces[number]
export type Compound = typeof compounds[number]
export type Order = { pace_mode: Pace; pit_this_lap: boolean; next_compound?: Compound }
export type Car = {
  position: number; driver_code: string; driver_number: number; team: string
  status: string; last_lap_time_s: number | null; gap_to_leader_s: number | null
  interval_to_ahead_s: number | null; cumulative_time_s: number
  compound: Compound; tire_age_laps: number; pace_mode: Pace
  pit_stops: number; pit_laps: number[]; points: number; pending_penalty_s: number
}
export type Player = {
  driver_code: string; position: number; needs_second_dry_compound: boolean
  available_tire_sets: {compound: Compound; age_laps: number; fresh: boolean}[]
}
export type RaceEvent = {
  type: string; driver_code?: string; attacker?: string; defender?: string
  new_compound?: Compound; seconds?: number; reason?: string; time_loss_s?: number
}
export type State = {
  circuit: string; lap: number; total_laps: number; track_status: string; finished: boolean
  weather: {wetness: string; track_temp_c: number; air_temp_c: number}
  cars: Car[]; player_team: string; player_drivers: Player[]; events_last_lap: RaceEvent[]
}
export type Session = { id: string; state: State; pit_closed: string | null }
export const colors: Record<string,string> = {
  McLaren:'#ff8a22', Ferrari:'#ff3b50', Mercedes:'#36dfc4', 'Red Bull Racing':'#4785ff',
  Williams:'#52c4ff', 'Racing Bulls':'#98a8ff', 'Haas F1 Team':'#c2cad4', Audi:'#f15831',
  Alpine:'#ff90ce', 'Aston Martin':'#20ae87', Cadillac:'#dfd3ae'
}
export const title = (s:string) => s[0] + s.slice(1).toLowerCase()
