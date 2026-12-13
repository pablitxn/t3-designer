import { SolarSnapshotSchema, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { getLocalDate, getLocalMinutes, getSolarDay, getSolarPosition, localDateTimeToDate } from './solar.ts'

export type SolarSelection = { date: string; minutes: number; disambiguation?: 'reject' | 'earlier' | 'later' }
type Site = Pick<ProjectSnapshot['site'], 'latitude' | 'longitude' | 'timeZone'>

function buildTimeline({ latitude, longitude, timeZone }: Site, date: string) {
  const day = getSolarDay(date, latitude, longitude, timeZone)
  const first = day.path[0].date.getTime()
  const samples = []
  // Walk real instants, preserving a missing/repeated civil hour. Do not assume
  // 96 frames or obtain instants by converting each local clock quarter-hour.
  for (let timestamp = first; getLocalDate(new Date(timestamp), timeZone) === date; timestamp += 15 * 60_000) {
    const instant = new Date(timestamp)
    const clockMinutes = getLocalMinutes(instant, timeZone)
    samples.push({
      frame: samples.length + 1,
      minutes: clockMinutes,
      localTime: `${String(Math.floor(clockMinutes / 60)).padStart(2, '0')}:${String(clockMinutes % 60).padStart(2, '0')}`,
      utc: instant.toISOString(),
      elapsedMinutes: (timestamp - first) / 60_000,
      ...getSolarPosition(instant, latitude, longitude),
    })
  }
  return {
    date, latitude, longitude, timeZone, first, samples,
    sunrise: day.sunrise?.toISOString() ?? null,
    sunset: day.sunset?.toISOString() ?? null,
    solarNoon: day.solarNoon.toISOString(),
    daylightMinutes: day.daylightMinutes,
  }
}

// Keep only the latest day while a site's editor is alive. Parsing below
// validates and copies the samples, so returned scenes never share mutable data.
const timelines = new WeakMap<Site, ReturnType<typeof buildTimeline>>()

/** No wall-clock time, filesystem, browser state or Blender connection is read.
 * The same inputs always produce the same serialized payload. */
export function buildSiteSolarSnapshot(site: Site, { date, minutes, disambiguation = 'reject' }: SolarSelection) {
  const { latitude, longitude, timeZone } = site
  const selected = localDateTimeToDate(date, minutes, timeZone, disambiguation)
  let timeline = timelines.get(site)
  if (!timeline || timeline.date !== date || timeline.latitude !== latitude
    || timeline.longitude !== longitude || timeline.timeZone !== timeZone) {
    timeline = buildTimeline(site, date)
    timelines.set(site, timeline)
  }
  const { first, samples, sunrise, sunset, solarNoon, daylightMinutes } = timeline
  const elapsed = (selected.getTime() - first) / 60_000
  const nearest = samples.reduce((best, sample) =>
    Math.abs(sample.elapsedMinutes - elapsed) < Math.abs(best.elapsedMinutes - elapsed) ? sample : best)
  return SolarSnapshotSchema.parse({
    // Keep the original algorithm identifier for saved scenes and snapshot comparison.
    date, timeZone, source: 'apps/web/src/lib/solar.ts NOAA/Meeus',
    selected: { minutes, disambiguation, utc: selected.toISOString(), ...getSolarPosition(selected, latitude, longitude) },
    sampleIntervalMinutes: 15,
    // Compatibility for timeline adapters. Exact non-quarter-hour selection is
    // retained above; the default timeline frame is the closest existing sample.
    defaultFrame: nearest.frame,
    samples, sunrise, sunset, solarNoon, daylightMinutes,
  })
}
