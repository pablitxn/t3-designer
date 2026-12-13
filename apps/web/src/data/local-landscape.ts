import { z } from 'zod'

// Local metres only. The preview server strips unknown properties before
// serving the scene. The browser only imports the inferred type.
const coordinate = z.number().min(-1000).max(1000)
const point = z.tuple([coordinate, coordinate])
const polygon = z.array(point).min(3).max(256)
const plant = z.tuple([coordinate, coordinate, z.number().positive().max(20), z.number().positive().max(50)])

export const landscapeSchema = z.object({
  trees: z.array(plant).max(3000),
  shrubs: z.array(plant).max(5000),
  beds: z.array(polygon).max(500),
  gravel: z.array(polygon).max(500),
  crossings: z.array(z.tuple([point, point])).max(200),
})

export type LocalLandscape = z.infer<typeof landscapeSchema>
