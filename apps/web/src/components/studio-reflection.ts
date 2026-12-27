import { PMREMGenerator, type WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export function studioReflection(gl: WebGLRenderer) {
  const studio = new RoomEnvironment()
  const generator = new PMREMGenerator(gl)
  const reflection = generator.fromScene(studio, .04)
  studio.dispose()
  generator.dispose()
  return reflection
}
