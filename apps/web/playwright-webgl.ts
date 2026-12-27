// The prebuilt Linux job uses the Mesa driver from its Playwright image.
// Other environments keep their existing SwiftShader configuration.
const mesa = process.platform === 'linux' && process.env.CI === 'true' && process.env.GITLAB_CI === 'true'
  && process.env.T3_CI_PREBUILT === 'true' && process.env.GALLIUM_DRIVER === 'llvmpipe'

export const softwareWebGLArgs = [
  '--use-gl=angle',
  ...(mesa ? ['--use-angle=gl-egl', '--disable-gpu-compositing'] : ['--use-angle=swiftshader']),
  '--enable-unsafe-swiftshader',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
]
