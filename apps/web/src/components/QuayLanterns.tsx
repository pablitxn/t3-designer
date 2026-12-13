import { AdditiveBlending } from 'three'
import { useInstances, type Part } from './useSiteInstances'

// Two instanced quads per street lamp avoid a light pass per fixture.
// The wall and deck still occlude the glow in the water reflection.
function Glow({ parts, dusk, pavement }: { parts: Part[]; dusk: number; pavement: boolean }) {
  const ref = useInstances(parts)
  return <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} raycast={() => null}>
    <planeGeometry />
    <shaderMaterial transparent depthWrite={false} blending={AdditiveBlending}
      uniforms={{ intensity: { value: dusk }, pavement: { value: pavement } }}
      vertexShader={`
        varying vec2 offset;
        uniform bool pavement;
        void main() {
          offset = position.xy * 2.;
          vec4 center = instanceMatrix[3];
          if (pavement) {
            center.xz += offset * vec2(2.45, -2.45);
            center.y = -.025;
          }
          vec4 view = modelViewMatrix * center;
          if (!pavement) view.xy += offset * 1.65;
          gl_Position = projectionMatrix * view;
        }
      `}
      fragmentShader={`
        varying vec2 offset;
        uniform bool pavement;
        uniform float intensity;
        void main() {
          float r = length(offset);
          float falloff = pavement ? .26 * (1. - smoothstep(.0, 1., r)) : .72 * exp(-5.4 * r);
          gl_FragColor = vec4(1., .64, .29, intensity * falloff);
        }
      `} />
  </instancedMesh>
}

export function QuayLanterns({ parts, altitude, pavement = false }: { parts: Part[]; altitude: number; pavement?: boolean }) {
  const lamps = useInstances(parts)
  const dusk = Math.max(0, Math.min(1, (2 - altitude) / 8))
  return <>
    <instancedMesh ref={lamps} args={[undefined, undefined, parts.length]} raycast={() => null}>
      <boxGeometry />
      <meshStandardMaterial emissive="#ffb965" emissiveIntensity={2.6 * dusk} />
    </instancedMesh>
    {dusk > 0 && <Glow parts={parts} dusk={dusk} pavement={false} />}
    {dusk > 0 && pavement && <Glow parts={parts} dusk={dusk} pavement />}
  </>
}
