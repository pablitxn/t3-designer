import { displayPreference } from './display-preference'

export const timelineDesigns = ['original', 'compact', 'arc', 'moments'] as const
export type TimelineDesign = typeof timelineDesigns[number]
export const { useValue: useTimelineDesign, set: setTimelineDesign, reset: resetTimelineDesign } = displayPreference(
  't3-designer.solar-timeline', timelineDesigns, 'original',
)
