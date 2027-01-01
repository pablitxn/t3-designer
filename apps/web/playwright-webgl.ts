// The software rendering scenarios explicitly use Mesa or SwiftShader.
const mesa = process.platform === 'linux' && process.env.CI === 'true' && process.env.GITLAB_CI === 'true'
  && process.env.T3_CI_PREBUILT === 'true' && process.env.GALLIUM_DRIVER === 'llvmpipe'

export const softwareWebGLArgs = [
  '--use-gl=angle',
  ...(mesa ? ['--use-angle=gl-egl', '--disable-gpu-compositing'] : ['--use-angle=swiftshader']),
  '--enable-unsafe-swiftshader',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
]

export const metalWebGLArgs = ['--use-gl=angle', '--use-angle=metal', '--enable-webgl']
export const collaborationWebGLArgs = process.platform === 'darwin'
  && process.env.T3_PARALLEL_PREVIEWS === 'true' && process.env.T3_COLLABORATION_METAL === 'true'
  ? metalWebGLArgs : softwareWebGLArgs
