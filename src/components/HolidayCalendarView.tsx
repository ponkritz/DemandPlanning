import { useState } from 'react'
import { regions } from '../capacity'
import { utcToday } from '../businessTime'
import { formatDate, monthName } from '../format'
import { isWeekend, type CalendarDay } from '../holidayCalendar'
import { monthCells, regionDays, scopeLabel, weekday } from '../holidayCalendarFile'

// CAP-139: the holiday calendar as calendars — one per region of the app, with the days of the region and of everyone
// marked on their dates; a month of each side by side, or the whole year. A marked day opens it to change it.
const heads = monthCells('2027-02').slice(0, 7).map((date) => weekday(date!, 'short').slice(0, 2))
// Only a colour: a day whose type says something else than a public holiday.
const otherType = (day: CalendarDay) => Boolean(day.type) && !/public/i.test(day.type)
const describe = (day: CalendarDay) => `${formatDate(day.date)}: ${day.name}${day.type && ` (${day.type})`}${day.scope === 'everyone' ? ', for everyone' : ''}${isWeekend(day.date) ? ', takes nothing off' : ''}`

export function HolidayCalendarView({ days, year, month, onOpen }: { days: readonly CalendarDay[]; year: boolean; month: string; onOpen: (day: CalendarDay) => void }) {
  const [shown, setShown] = useState(month)
  const step = (by: number) => { const date = new Date(`${shown}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + (year ? 12 * by : by)); setShown(date.toISOString().slice(0, 7)) }
  const period = year ? shown.slice(0, 4) : shown, unit = year ? 'year' : 'month'
  return <div className="holiday-view">
    <div className="button-row"><button type="button" className="ghost" aria-label={`Previous ${unit}`} onClick={() => step(-1)}>‹</button>
      <h3 aria-live="polite">{year ? period : monthName(shown)}</h3>
      <button type="button" className="ghost" aria-label={`Next ${unit}`} onClick={() => step(1)}>›</button>
      <div className="holiday-legend"><span><i className="holiday-mark is-holiday" />Public holiday or no type</span><span><i className="holiday-mark is-other" />Another type</span><span><i className="holiday-mark is-off" />On a weekend: takes nothing off</span></div></div>
    <div className={year ? 'holiday-regions is-year' : 'holiday-regions'}>{regions.map((region) => {
      const own = regionDays(days, region, period)
      return <section key={region} className="holiday-region" aria-label={`Holidays of ${scopeLabel(region)}, ${year ? period : monthName(shown)}`}>
        <h3>{scopeLabel(region)} <small className="muted">{own.length} {own.length === 1 ? 'day' : 'days'}</small></h3>
        <div className="holiday-months">{(year ? Array.from({ length: 12 }, (_, at) => `${period}-${String(at + 1).padStart(2, '0')}`) : [shown]).map((entry) => <MonthGrid key={entry} month={entry} title={year} days={own} onOpen={onOpen} />)}</div>
        {own.length > 0 ? <ul className="holiday-names">{own.map((day) => <li key={`${day.date}|${day.scope}`}><strong>{formatDate(day.date)}</strong> {weekday(day.date)} · {day.name}{day.scope === 'everyone' && <span className="muted"> (everyone)</span>}</li>)}</ul> : <p className="muted">No holidays this {unit}.</p>}
      </section>
    })}</div>
  </div>
}

function MonthGrid({ month, title, days, onOpen }: { month: string; title: boolean; days: readonly CalendarDay[]; onOpen: (day: CalendarDay) => void }) {
  const today = utcToday()
  return <div className="holiday-month">{title && <p>{monthName(month).split(' ')[0]}</p>}
    <div className="holiday-grid">{heads.map((head) => <span key={head} className="holiday-head" aria-hidden="true">{head}</span>)}
      {monthCells(month).map((date, at) => {
        if (!date) return <span key={`empty-${at}`} />
        const found = days.filter((day) => day.date === date), number = Number(date.slice(8)), now = date === today ? ' is-today' : ''
        if (!found.length) return <span key={date} className={`holiday-date${isWeekend(date) ? ' is-weekend' : ''}${now}`}>{number}</span>
        const label = found.map((day) => describe(day)).join('; ')
        return <button key={date} type="button" className={`holiday-date holiday-mark ${otherType(found[0]) ? 'is-other' : 'is-holiday'}${isWeekend(date) ? ' is-off' : ''}${now}`} aria-label={`${label}. Change…`} title={label} onClick={() => onOpen(found[0])}>{number}</button>
      })}</div>
  </div>
}
