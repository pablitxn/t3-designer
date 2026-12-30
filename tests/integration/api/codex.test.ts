import assert from 'node:assert/strict'
import sharp from 'sharp'
import { execFile } from 'node:child_process'
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { codexConfig, codexEnvironment, multimodalInput, parsePlanResponse, parseReviewResponse, planAsset, planningError, productPrompt, reviewAsset, reviewPrompt, runVisualTurn, webActivity } from '../../../apps/api/src/codex.ts'
import { OpenAIProviderError } from '../../../apps/api/src/openai.ts'

const input = { url: 'https://example.com/product/table', notes: '' }
const recipe = {
  schemaVersion: 1, id: 'table', label: 'Mesa', kind: 'table', units: 'meters',
  dimensions: [1.2, .75, .7], material: { baseColor: '#887755', roughness: .8 },
  source: { description: 'Manufacturer dimensions', dimensionalStatus: 'manufacturer-specified' },
  parameters: { topThickness: .04, legWidth: .05, legInset: .04 },
}
const response = (value: unknown = recipe) => JSON.stringify({
  status: 'ready', label: 'Mesa', summary: 'Mesa de cuatro patas.', questions: [], warnings: [], recipeJson: JSON.stringify(value),
})
const reviewResponse = (verdict: 'accept' | 'revise' | 'needs_input', value: unknown = null) => JSON.stringify({
  verdict, summary: 'Comparación de las tres vistas con las fotos del producto.', issues: verdict === 'revise' ? ['Ajustar el grosor de las patas.'] : [],
  questions: verdict === 'needs_input' ? ['¿Tenés una foto de perfil?'] : [], recipeJson: value ? JSON.stringify(value) : '',
})

test('only the green Monstera product uses the thin rug recipe and overhead review', async () => {
  const job = AssetRequestSchema.parse(JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/monstera-job.json', import.meta.url), 'utf8')))
  const reference = { url: job.source.url + '&cmpid=test', notes: '' }
  assert.match(productPrompt(reference), /kind rug with parameters \{"sku":"C-MONSTERA"\}/)
  assert.match(reviewPrompt(job, 1), /front render is overhead/)
  assert.equal(parsePlanResponse(response(job), reference).status, 'ready')
  assert.doesNotMatch(productPrompt(input), /C-MONSTERA/)
  assert.throws(() => parsePlanResponse(response(job), input))
})

test('Orane uses the chosen ceiling drop and keeps the model specific to the product URL', async () => {
  const job = AssetRequestSchema.parse(JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/orane-job.json', import.meta.url), 'utf8')))
  const reference = { url: job.source.url + '?utm_source=shopping', notes: '' }
  assert.match(productPrompt(reference), /pendant-light with parameters \{"sku":"202688"\}/)
  assert.equal(parsePlanResponse(response(job), reference).status, 'needs_input')
  const request = { ...reference, dimensions: job.dimensions }
  assert.deepEqual(parsePlanResponse(response(job), request).recipe?.dimensions, job.dimensions)
  const other = { ...request, url: request.url.replace('92365', '92366') }
  assert.doesNotMatch(productPrompt(other), /pendant-light/)
  assert.throws(() => parsePlanResponse(response(job), other), /no cumple/)
  assert.throws(() => parsePlanResponse(response(job), { ...request, dimensions: [.78, .12, .78] }), /no cumple/)
})

test('SELJE uses the localized Etsy listing and preserves the splayed footprint', async () => {
  const job = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/selje-job.json', import.meta.url), 'utf8'))
  const url = job.source.url.replace('www.', '') + '?ref=elp_anchor_listing'
  assert.equal(parsePlanResponse(response(job), { url, notes: '' }).status, 'needs_input')
  const product = { url, notes: '', dimensions: job.dimensions }
  for (const link of [url, 'https://www.etsy.com/uk/listing/4512025014/discontinued-ikea-selje-retro-metal', 'https://etsy.com/listing/4512025014/']) {
    const request = { ...product, url: link }
    assert.match(productPrompt(request), /"model":"selje-white"/)
    assert.equal(parsePlanResponse(response(job), request).recipe?.source.url, link)
  }
  for (const link of [input.url, url.replace('etsy.com', 'etsy.com.example.org'), url.replace('5014', '50140'), job.source.url + '/x']) {
    const request = { ...product, url: link }
    assert.doesNotMatch(productPrompt(request), /selje-white/)
    assert.throws(() => parsePlanResponse(response(job), request), /no cumple/)
  }
  assert.throws(() => parsePlanResponse(response(job), { ...product, dimensions: [.34, .555, .37] }), /no cumple/)
  assert.equal(AssetRequestSchema.safeParse({ ...job, parameters: { model: 'selje-blue' } }).success, false)
})

test('only the referenced H&M HOME article offers the rice paper lamp recipe', () => {
  const url = 'https://www2.hm.com/fr_fr/productpage.1277534002.html'
  const prompt = productPrompt({ url, notes: '' })
  assert.match(prompt, /"floor-lamp"/)
  assert.match(prompt, /"sku":"1277534002"/)
  assert.ok(prompt.includes('[0.369,1.214,0.369]'))
  assert.doesNotMatch(productPrompt({ url: url.replace('4002', '4001'), notes: '' }), /floor-lamp/)
})

test('live activity exposes web actions while excluding reasoning and raw model output', () => {
  assert.deepEqual(webActivity({ type: 'item.completed', item: { type: 'web_search', id: 's1', query: 'IKEA product dimensions' } }),
    { kind: 'search', message: 'Consulta web completada', detail: 'IKEA product dimensions' })
  assert.equal(webActivity({ type: 'item.completed', item: { type: 'reasoning', id: 'r1', text: 'private internal analysis' } }), null)
  assert.equal(webActivity({ type: 'item.completed', item: { type: 'agent_message', id: 'm1', text: 'raw recipe JSON' } }), null)
  const source = webActivity({ type: 'item.completed', item: { type: 'web_search', id: 's2', query: 'https://www.ikea.com/product?token=secret#details' } })
  assert.equal(source?.url, 'https://www.ikea.com/product')
  assert.equal(source?.detail, 'www.ikea.com')
})

test('Codex environment keeps the local auth location and excludes credentials from other applications', () => {
  const env = codexEnvironment({ PATH: '/bin', HOME: '/home/example', CODEX_HOME: '/home/example/.codex',
    OPENAI_API_KEY: 'secret', CODEX_API_KEY: 'secret', GITHUB_TOKEN: 'secret', NODE_OPTIONS: '--require=untrusted.js' })
  assert.equal(env.CODEX_HOME, '/home/example/.codex')
  assert.equal(env.HOME, '/home/example')
  assert.equal(env.OPENAI_API_KEY, undefined)
  assert.equal(env.CODEX_API_KEY, undefined)
  assert.equal(env.GITHUB_TOKEN, undefined)
  assert.equal(env.NODE_OPTIONS, undefined)
  assert.equal(codexConfig.forced_login_method, 'chatgpt')
})

test('photo-only planning does not invent a product page, a manufacturer or a product-specific recipe', () => {
  const photo = { notes: '', referenceImageIds: [crypto.randomUUID()] }
  const prompt = productPrompt(photo)
  assert.match(prompt, /Use only the uploaded photos/)
  assert.doesNotMatch(prompt, /OPEN the exact product URL|STRANDMON|the supplied URL/)
  const invented = response({ ...recipe, source: { ...recipe.source, url: input.url, references: [input.url] } })
  assert.equal(parsePlanResponse(invented, photo).status, 'needs_input')
  const measured = parsePlanResponse(invented, { ...photo, dimensions: [1, .7, .8] })
  assert.deepEqual(measured.recipe?.source, { description: recipe.source.description, dimensionalStatus: 'user-supplied' })
  assert.throws(() => parsePlanResponse(response({ ...recipe, kind: 'wingback-chair', parameters: { seatDimensions: [.4, .4, .4] } }),
    { ...photo, dimensions: [1, .7, .8] }), /no cumple/)
})

test('plans preserve trusted source URLs and enforce dimensions supplied by the user', () => {
  const plan = parsePlanResponse(response({ ...recipe, source: { ...recipe.source, url: 'https://other.example/product' } }),
    { ...input, dimensions: [1.4, .8, .9] })
  assert.deepEqual(plan.recipe?.dimensions, [1.4, .8, .9])
  assert.equal(plan.recipe?.source.dimensionalStatus, 'user-supplied')
  assert.equal(plan.recipe?.source.url, input.url)
})

test('invalid and executable recipes never reach Blender', () => {
  assert.throws(() => parsePlanResponse(response({ ...recipe, python: 'import os' }), input), /no cumple/)
  assert.throws(() => parsePlanResponse(response({ ...recipe, dimensions: [0, .5, .5] }), input), /no cumple/)
  assert.throws(() => parsePlanResponse(response({ ...recipe, parameters: { topThickness: 2, legWidth: .1, legInset: .1 } }), input), /no cumple/)
  assert.throws(() => parsePlanResponse('not json with secret', input), /no cumple/)
})

test('incomplete plans require actionable questions without a recipe', () => {
  const envelope = { status: 'needs_input', label: 'Mesa', summary: '', questions: ['¿Cuánto mide de alto?'], warnings: [], recipeJson: '' }
  assert.equal(parsePlanResponse(JSON.stringify(envelope), input).recipe, null)
  assert.throws(() => parsePlanResponse(JSON.stringify({ ...envelope, questions: [] }), input), /no cumple/)
})

test('estimated measurements require user clarification before rendering', () => {
  const plan = parsePlanResponse(response({ ...recipe, source: { ...recipe.source, dimensionalStatus: 'estimated' } }), input)
  assert.equal(plan.status, 'needs_input')
  assert.equal(plan.recipe, null)
  assert.equal(plan.questions.length, 1)
})

test('the authored STRANDMON recipe cannot be silently used for another chair', () => {
  const chair = { ...recipe, kind: 'wingback-chair', dimensions: [.82, 1.01, .96], parameters: { seatDimensions: [.49, .45, .54] } }
  assert.throws(() => parsePlanResponse(response(chair), input), /no cumple/)
  assert.equal(parsePlanResponse(response(chair), { ...input, url: 'https://www.ikea.com/es/es/p/strandmon-20343224/' }).recipe?.kind, 'wingback-chair')
})

test('Kana selects one chair from the four-pack and retains the supplied variant through review', async () => {
  const kana = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/kana-job.json', import.meta.url), 'utf8'))
  const product = { url: kana.source.url + '&gad_source=1', notes: '' }
  const prompt = productPrompt(product)
  assert.match(prompt, /"dining-chair"/)
  assert.match(prompt, /"sku":"219117-616528"/)
  assert.doesNotMatch(prompt, /516394-005/)
  const plan = parsePlanResponse(response(kana), product)
  assert.equal(plan.recipe?.source.url, product.url)
  for (const url of [input.url, product.url.replace('616528', '616529'), product.url + '&id_c=']) {
    assert.doesNotMatch(productPrompt({ ...product, url }), /219117-616528/)
    assert.throws(() => parsePlanResponse(response(kana), { ...product, url }), /no cumple/)
  }
  assert.throws(() => parsePlanResponse(response(kana), { ...product, dimensions: [1.96, .79, .51] }), /no cumple/)
  const other = AssetRequestSchema.parse({ ...recipe, dimensions: kana.dimensions, source: { ...recipe.source, url: input.url } })
  assert.throws(() => parseReviewResponse(reviewResponse('revise', kana), other), /corrección válida/)
})

test('ANNA binds the Pine Green variant to one chair with the full shell depth', async () => {
  const anna = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/anna-job.json', import.meta.url), 'utf8'))
  const product = { url: anna.source.url + '&gad_source=1', notes: '' }
  const prompt = productPrompt(product)
  assert.match(prompt, /"dining-chair"/)
  assert.match(prompt, /"sku":"516394-005"/)
  assert.doesNotMatch(prompt, /219117-616528/)
  const plan = parsePlanResponse(response(anna), product)
  assert.equal(plan.recipe?.source.url, product.url)
  assert.deepEqual(plan.recipe?.dimensions, [.54, .81, .565])
  for (const url of [product.url.split('?')[0], product.url.replace('516394-005', '516394-006'),
    product.url.replace('.com/', '.com.example.org/'), product.url.replace('621382e', '621382ee'),
    product.url + '&variant=', product.url + '&variant=516394-005']) {
    assert.doesNotMatch(productPrompt({ ...product, url }), /"sku":"516394-005"/)
    assert.throws(() => parsePlanResponse(response(anna), { ...product, url }), /no cumple/)
  }
  assert.throws(() => parsePlanResponse(response(anna), { ...product, dimensions: [.54, .81, .47] }), /no cumple/)
  assert.throws(() => parsePlanResponse(response({ ...anna, parameters: { sku: '516394-006' } }), product), /no cumple/)
  const other = AssetRequestSchema.parse({ ...recipe, dimensions: anna.dimensions, source: { ...recipe.source, url: input.url } })
  assert.throws(() => parseReviewResponse(reviewResponse('revise', anna), other), /corrección válida/)
})

test('GAIA uses the triangular recipe only for the matching Amazon France product and size', async () => {
  const gaia = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/gaia-job.json', import.meta.url), 'utf8'))
  const product = { url: 'https://www.amazon.fr/IDMarket-Table-Manger-Personnes-Plateau/dp/B0DSR63V1T/ref=asc_df_B0DSR63V1T?psc=1', notes: '' }
  assert.match(productPrompt(product), /dining-table/)
  assert.doesNotMatch(productPrompt(input), /dining-table/)
  assert.equal(AssetRequestSchema.parse(gaia).kind, 'dining-table')
  assert.equal(parsePlanResponse(response(gaia), product).recipe?.source.url, product.url)
  for (const url of [input.url, product.url.replace('V1T/', 'V1TX/'), product.url.replace('amazon.fr', 'example.com')]) {
    assert.throws(() => parsePlanResponse(response(gaia), { ...product, url }), /no cumple/)
  }
  assert.throws(() => parsePlanResponse(response(gaia), { ...product, dimensions: [1, .75, 1.1] }), /no cumple/)
  assert.throws(() => parsePlanResponse(response({ ...gaia, parameters: { sku: '16482' } }), product), /no cumple/)
  const other = AssetRequestSchema.parse({ ...recipe, dimensions: gaia.dimensions, source: { ...recipe.source, url: input.url } })
  assert.throws(() => parseReviewResponse(reviewResponse('revise', gaia), other), /corrección válida/)
})

test('the Laia storefront link selects only the matching mirror and mounting dimensions', async () => {
  const job = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/laia-job.json', import.meta.url), 'utf8'))
  const product = { url: job.source.url + '&queryID=' + 'a'.repeat(32), notes: '' }
  assert.match(productPrompt(product), /wall-mirror/)
  assert.doesNotMatch(productPrompt(input), /wall-mirror/)
  assert.equal(parsePlanResponse(response(job), product).recipe?.source.url, product.url)
  assert.throws(() => parsePlanResponse(response(job), { ...product, url: product.url + '/other' }), /no cumple/)
  assert.throws(() => parsePlanResponse(response(job), { ...product, dimensions: [1.14, .58, .05] }), /no cumple/)
})

test('BRIMNES accepts the IKEA share link and keeps the closed frame distinct from the mattress and drawer span', async () => {
  const bed = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/brimnes-job.json', import.meta.url), 'utf8'))
  const product = { url: bed.source.url + '?utm_source=share&utm_medium=share_PIP', notes: '' }
  assert.match(productPrompt(product), /199\.282\.88/)
  assert.doesNotMatch(productPrompt(product), /IBEDCAM140BCND/)
  assert.doesNotMatch(productPrompt(input), /199\.282\.88/)
  assert.deepEqual(parsePlanResponse(response(bed), product).recipe, { ...bed, source: { ...bed.source, url: product.url } })
  for (const url of [input.url, product.url.replace('19928288', '19928289'), product.url.replace('www.ikea.com', 'example.org')]) {
    assert.throws(() => parsePlanResponse(response(bed), { ...product, url }), /no cumple/)
  }
  for (const dimensions of [[1.8, .47, 2], [2.68, .47, 2.06], [1.535, 1.02, 2.06]]) {
    assert.equal(AssetRequestSchema.safeParse({ ...bed, dimensions }).success, false)
  }
  const lift = { ...bed, parameters: { sku: 'IBEDCAM140BCND' }, dimensions: [1.535, 1.02, 2.06] }
  assert.equal(AssetRequestSchema.safeParse(lift).success, false)
  const other = AssetRequestSchema.parse({ ...recipe, dimensions: bed.dimensions, source: { ...recipe.source, url: input.url } })
  assert.throws(() => parseReviewResponse(reviewResponse('revise', bed), other), /corrección válida/)
})

test('the Cameron lift belongs to the exact nude frame in both planning and review', async () => {
  const bed = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/cameron-job.json', import.meta.url), 'utf8'))
  const product = { url: bed.source.url, notes: '' }
  assert.match(productPrompt(product), /IBEDCAM140BCND/)
  assert.doesNotMatch(productPrompt(input), /IBEDCAM140BCND/)
  assert.deepEqual(parsePlanResponse(response(bed), product).recipe, bed)
  assert.throws(() => parsePlanResponse(response(bed), input), /no cumple/)
  assert.throws(() => parsePlanResponse(response(bed), { ...product, dimensions: [1.40, 1.02, 1.90] }), /no cumple/)
  const other = AssetRequestSchema.parse({ ...recipe, dimensions: bed.dimensions, source: { ...recipe.source, url: input.url } })
  assert.throws(() => parseReviewResponse(reviewResponse('revise', bed), other), /corrección válida/)
})

test('the Wine recipe recognizes a storefront link and keeps a separate envelope for each mode', async () => {
  const sofa = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/couchie-sofa-job.json', import.meta.url), 'utf8'))
  const lounge = JSON.parse(await readFile(new URL('../../../scripts/blender/fixtures/couchie-lounge-job.json', import.meta.url), 'utf8'))
  const product = { url: sofa.source.url + '&country=AT&currency=EUR', notes: '' }
  assert.match(productPrompt(product), /modular-sofa/)
  assert.doesNotMatch(productPrompt(input), /modular-sofa/)
  const plan = parsePlanResponse(response(sofa), product)
  assert.equal(plan.recipe?.source.url, product.url)
  assert.equal(plan.recipe?.kind, 'modular-sofa')
  assert.equal(parsePlanResponse(response(lounge), product).status, 'needs_input')
  assert.equal(parsePlanResponse(response(lounge), { ...product, dimensions: [2, .54, 2] }).status, 'ready')
  assert.throws(() => parsePlanResponse(response(sofa), { ...product, url: product.url + '&variant=other' }), /no cumple/)
  assert.throws(() => parsePlanResponse(response(sofa), input), /no cumple/)
  const other = AssetRequestSchema.parse({ ...recipe, dimensions: sofa.dimensions, source: { ...recipe.source, url: input.url } })
  assert.throws(() => parseReviewResponse(reviewResponse('revise', sofa), other), /corrección válida/)
})

test('Twins uses one size per job and keeps the original product and diameter during review', async () => {
  const [large, small] = await Promise.all(['large', 'small'].map(async size =>
    JSON.parse(await readFile(new URL(`../../../scripts/blender/fixtures/twins-${size}-job.json`, import.meta.url), 'utf8'))))
  const product = { url: large.source.url + '?ref=test#details', notes: '' }
  assert.match(productPrompt(product), /nesting-table/)
  assert.doesNotMatch(productPrompt(input), /nesting-table/)
  for (const job of [large, small]) {
    const plan = parsePlanResponse(response(job), product)
    assert.equal(plan.recipe?.source.url, product.url)
    assert.equal(plan.recipe?.kind, 'nesting-table')
    assert.throws(() => parsePlanResponse(response(job), input), /no cumple/)
  }
  assert.throws(() => parsePlanResponse(response(large), { ...product, dimensions: small.dimensions }), /no cumple/)
  assert.throws(() => parseReviewResponse(reviewResponse('revise', small), large), /corrección válida/)
  const other = AssetRequestSchema.parse({ ...recipe, dimensions: large.dimensions, source: { ...recipe.source, url: input.url } })
  assert.throws(() => parseReviewResponse(reviewResponse('revise', large), other), /corrección válida/)
})

test('errors expose actionable categories without forwarding raw CLI output', () => {
  const failure = planningError(new Error('Authentication failed: token super-secret-value'))
  assert.equal(failure.code, 'authentication')
  assert.doesNotMatch(failure.message, /super-secret-value/)
  assert.equal(planningError(new Error('429 quota')).code, 'usage_limit')
  assert.equal(planningError(new Error('a private local path')).code, 'codex_failed')
})

test('local diagnostics distinguish transport, rejected authentication and permissions without assuming a fresh login fixes them', t => {
  const original = process.env
  process.env = { ...original, T3_INFERENCE_PROVIDER: 'codex-local' }
  t.after(() => { process.env = original })
  const failures = [
    ['Tunnel connection failed: 403 Forbidden', 'connection'],
    ['proxy CONNECT denied with HTTP 403', 'connection'],
    ['TLS error: certificate verify failed', 'connection'],
    ['invalid peer certificate: UnknownIssuer', 'connection'],
    ['connect ECONNREFUSED', 'connection'],
    ['HTTP 401: authentication token could not be parsed', 'authentication'],
    ['HTTP 401 Unauthorized; request_id=abc429def', 'authentication'],
    ['Authentication failed: token expired', 'authentication'],
    ['HTTP 403 Forbidden at authorization endpoint', 'permission'],
    ['429 usage limit', 'usage_limit'],
    ['unexpected status 429 Too Many Requests', 'usage_limit'],
    ['unexpected failure', 'codex_failed'],
  ] as const
  for (const [detail, expected] of failures) {
    const failure = planningError(new Error(`${detail}; https://private.example/session?token=private-token /private/operator/path`))
    assert.equal(failure.code, expected, detail)
    assert.doesNotMatch(failure.message, /private\.example|private-token|\/private\/operator|codex login|API key/)
  }
})

test('local streamed connection and credential failures stay isolated and never fall back to hosted inference', async t => {
  const directory = await mkdtemp(join(tmpdir(), 't3-codex-diagnostics-')), original = process.env
  t.after(async () => { process.env = original; await rm(directory, { recursive: true, force: true }) })
  const command = join(directory, 'fake-codex'), capture = join(directory, 'capture.json')
  process.env = { ...original, NODE_ENV: 'development', T3_INFERENCE_PROVIDER: 'codex-local', T3_CODEX_BIN: command,
    OPENAI_API_KEY: 'unused-private-key', CODEX_API_KEY: 'unused-private-key', DATABASE_URL: 'unused-private-database' }
  let hostedCalls = 0
  const fetcher = (async () => { hostedCalls++; throw new Error('Hosted inference must not be called') }) as typeof fetch
  for (const [message, expected] of [['proxy CONNECT failed: 403 Forbidden', 'connection'], ['HTTP 401 token rejected', 'authentication'], ['HTTP 403 Forbidden', 'permission']] as const) {
    const failure = { type: 'turn.failed', error: { message: `${message}; private-cli-detail` } }
    await writeFile(command, `#!${process.execPath}\nimport {writeFileSync} from 'node:fs';\nprocess.stdin.resume();process.stdin.on('end',()=>{writeFileSync(${JSON.stringify(capture)},JSON.stringify({args:process.argv.slice(2),apiKey:!!process.env.OPENAI_API_KEY,codexKey:!!process.env.CODEX_API_KEY,database:!!process.env.DATABASE_URL}));process.stdout.write(JSON.stringify(${JSON.stringify(failure)})+'\\n');});\n`)
    await chmod(command, 0o700)
    await assert.rejects(runVisualTurn([], {}, { signal: new AbortController().signal, workingDirectory: directory, onProgress() {} }, false, fetcher),
      error => error instanceof Error && 'code' in error && error.code === expected && !/private-cli-detail|codex login/.test(error.message))
    const captured = JSON.parse(await readFile(capture, 'utf8')) as { args: string[]; apiKey: boolean; codexKey: boolean; database: boolean }
    assert.equal(captured.apiKey, false); assert.equal(captured.codexKey, false); assert.equal(captured.database, false)
    assert.ok(captured.args.includes('forced_login_method="chatgpt"')); assert.ok(captured.args.includes('--ignore-user-config'))
    assert.ok(captured.args.includes('read-only')); assert.ok(captured.args.includes('features.shell_tool=false'))
  }
  assert.equal(hostedCalls, 0)
})

test('provider billing failures require replenishment while rate limits remain temporary', () => {
  const billing = planningError(new OpenAIProviderError('billing'))
  assert.equal(billing.code, 'usage_limit')
  assert.match(billing.message, /API de OpenAI.*saldo.*facturación/)
  assert.match(billing.message, /cargar saldo/)
  assert.doesNotMatch(billing.message, /temporal|más tarde|devolver/)
  const limited = planningError(new OpenAIProviderError('rate_limit'))
  assert.equal(limited.code, 'usage_limit'); assert.match(limited.message, /temporal/)
  const authentication = planningError(new OpenAIProviderError('authentication'))
  assert.equal(authentication.code, 'authentication'); assert.match(authentication.message, /clave y los permisos/)
})

test('the prompt contains product data and the correct schema coordinate constraints', () => {
  const prompt = productPrompt({ ...input, notes: 'Roble claro' })
  assert.ok(prompt.includes(JSON.stringify({ ...input, notes: 'Roble claro' })))
  assert.match(prompt, /X=width, Y=up, Z=front/)
  assert.match(prompt, /between -180 and 180/)
  assert.match(prompt, /No code execution/)
  assert.match(prompt, /"cushion"/)
  assert.match(prompt, /"corduroy"/)
  assert.match(prompt, /Do not replace upholstery with separate balls/)
})

test('multimodal labels preserve reference and render identities through SDK image grouping', () => {
  const images = multimodalInput('Compare', [{ path: '/references/one.jpg', label: 'Frente' }, { path: '/references/two.jpg', label: 'Perfil' }],
    ['/renders/preview.png', '/renders/front.png', '/renders/side.png'])
  assert.deepEqual(images.filter((item) => item.type === 'local_image').map((item) => item.path),
    ['/references/one.jpg', '/references/two.jpg', '/renders/preview.png', '/renders/front.png', '/renders/side.png'])
  const text = images.filter((item) => item.type === 'text').map((item) => item.text).join('\n')
  assert.match(text, /IMAGE 2: PRODUCT REFERENCE — Perfil/)
  assert.match(text, /IMAGE 3: GENERATED MODEL RENDER — preview.png/)
  assert.match(text, /IMAGE 5: GENERATED MODEL RENDER — side.png/)
})

test('planning and review request missing imagery without starting an inference', async () => {
  const options = { signal: new AbortController().signal, workingDirectory: '/does-not-exist', onProgress() {} }
  const plan = await planAsset(input, options)
  assert.equal(plan.status, 'needs_input')
  assert.match(plan.questions[0], /Adjuntá fotos/)
  const request = AssetRequestSchema.parse(recipe)
  assert.equal((await reviewAsset(request, { ...options, renderPaths: [], iteration: 1 })).verdict, 'needs_input')
  const missingViews = await reviewAsset(request, { ...options, referenceImages: [{ path: '/photo.jpg', label: 'Producto' }], renderPaths: ['/preview.png'], iteration: 1 })
  assert.equal(missingViews.verdict, 'needs_input')
  assert.match(missingViews.issues.join(' '), /perspectiva, de frente y de perfil/)
})

test('visual revisions preserve dimensions and provenance and require a real change', () => {
  const original = AssetRequestSchema.parse({ ...recipe, source: { ...recipe.source, url: input.url } })
  const revised = { ...recipe, id: 'invented-id', label: 'Wrong product', source: { ...recipe.source, url: 'https://other.example/product' }, parameters: { ...recipe.parameters, legWidth: .06 } }
  const review = parseReviewResponse(reviewResponse('revise', revised), original)
  assert.equal(review.recipe?.id, original.id)
  assert.equal(review.recipe?.label, original.label)
  assert.deepEqual(review.recipe?.source, original.source)
  assert.deepEqual(review.recipe?.dimensions, original.dimensions)
  assert.throws(() => parseReviewResponse(reviewResponse('revise', { ...revised, dimensions: [1.3, .75, .7] }), original), /corrección válida/)
  assert.throws(() => parseReviewResponse(reviewResponse('revise', original), original), /corrección válida/)
  assert.throws(() => parseReviewResponse(reviewResponse('revise', { ...revised, python: 'untrusted' }), original), /corrección válida/)
})

test('visual verdicts enforce the correct recipe and question combinations', () => {
  const request = AssetRequestSchema.parse(recipe)
  assert.equal(parseReviewResponse(reviewResponse('accept'), request).recipe, null)
  assert.equal(parseReviewResponse(reviewResponse('needs_input'), request).questions.length, 1)
  assert.throws(() => parseReviewResponse(reviewResponse('revise'), request), /corrección válida/)
  assert.throws(() => parseReviewResponse(reviewResponse('accept', recipe), request), /corrección válida/)
  assert.throws(() => parseReviewResponse(JSON.stringify({ verdict: 'needs_input', summary: 'Sin fotos', issues: [], questions: [], recipeJson: '' }), request), /corrección válida/)
  assert.match(reviewPrompt(request, 2), /Passing the dimension\/GLB audit is not visual acceptance/)
})

test('the SDK receives photo and prior-render attachments on planning, and all views on review', async () => {
  const directory = await mkdtemp(join(tmpdir(), 't3-codex-images-'))
  const previousBinary = process.env.T3_CODEX_BIN
  const previousProvider = process.env.T3_INFERENCE_PROVIDER
  try {
    const command = join(directory, 'fake-codex')
    const capture = join(directory, 'captured.json')
    const setup = async (final: string) => {
      await writeFile(command, `#!${process.execPath}\nimport {writeFileSync,readFileSync} from 'node:fs';\nlet prompt='';process.stdin.on('data',x=>prompt+=x);process.stdin.on('end',()=>{writeFileSync(${JSON.stringify(capture)},JSON.stringify({args:process.argv.slice(2),prompt,images:process.argv.flatMap((v,i)=>v==='--image'?[readFileSync(process.argv[i+1]).toString('base64')]:[])}));process.stdout.write(JSON.stringify({type:'item.completed',item:{id:'reply',type:'agent_message',text:${JSON.stringify(final)}}})+'\\n');});\n`)
      await chmod(command, 0o700)
    }
    process.env.T3_CODEX_BIN = command
    process.env.T3_INFERENCE_PROVIDER = 'codex-local'
    const referenceImages = [{ path: join(directory, 'photo.jpg'), label: 'Producto real' }]
    const renderPaths = ['preview.png', 'front.png', 'side.png'].map((name) => join(directory, name))
    for (const [index, path] of [referenceImages[0].path, ...renderPaths].entries()) {
      await sharp({ create: { width: 5 + index, height: 3, channels: 3, background: 'white' } }).withMetadata({ orientation: 6 }).toFile(path)
    }
    const options = { signal: new AbortController().signal, onProgress() {}, workingDirectory: directory, referenceImages }
    const request = AssetRequestSchema.parse(recipe)
    await setup(response())
    const plan = await planAsset(input, { ...options, previous: { recipe: request, feedback: 'El respaldo flota', renderPaths } })
    assert.equal(plan.status, 'ready')
    assert.equal(plan.recipe?.source.dimensionalStatus, 'manufacturer-specified')
    let captured = JSON.parse(await readFile(capture, 'utf8')) as { args: string[]; prompt: string; images: string[] }
    const attached = () => captured.args.flatMap((value, index) => value === '--image' ? [captured.args[index + 1]] : [])
    const assertStaged = async () => {
      assert.equal(attached().length, 4)
      for (const [index, path] of attached().entries()) {
        assert.match(path, /t3-inference-.*\.(jpg|png)$/)
        const meta = await sharp(Buffer.from(captured.images[index], 'base64')).metadata()
        assert.deepEqual([meta.width, meta.height, meta.format, meta.exif], [3, 5 + index, index ? 'png' : 'jpeg', undefined])
        await assert.rejects(readFile(path), { code: 'ENOENT' })
      }
    }
    await assertStaged()
    assert.match(captured.prompt, /El respaldo flota/)
    assert.match(captured.prompt, /IMAGE 4: GENERATED MODEL RENDER — side.png/)
    const preserved = await planAsset({ ...input, dimensions: request.dimensions },
      { ...options, previous: { recipe: request, feedback: 'Mantener medidas', renderPaths } })
    assert.equal(preserved.recipe?.source.dimensionalStatus, 'manufacturer-specified')
    const changed = await planAsset({ ...input, dimensions: [1.4, .75, .7] },
      { ...options, previous: { recipe: request, feedback: 'Ahora el ancho es 1,4 m', renderPaths } })
    assert.equal(changed.recipe?.source.dimensionalStatus, 'user-supplied')
    assert.deepEqual(changed.recipe?.dimensions, [1.4, .75, .7])
    await setup(reviewResponse('accept'))
    assert.equal((await reviewAsset(request, { ...options, renderPaths, iteration: 2 })).verdict, 'accept')
    captured = JSON.parse(await readFile(capture, 'utf8')) as { args: string[]; prompt: string; images: string[] }
    await assertStaged()
    assert.ok(captured.args.includes('web_search="disabled"'))
  } finally {
    if (previousBinary === undefined) delete process.env.T3_CODEX_BIN
    else process.env.T3_CODEX_BIN = previousBinary
    if (previousProvider === undefined) delete process.env.T3_INFERENCE_PROVIDER
    else process.env.T3_INFERENCE_PROVIDER = previousProvider
    await rm(directory, { recursive: true, force: true })
  }
})

test('SDK wrapper keeps CLI arguments separate and injects isolation switches', async () => {
  const directory = await mkdtemp(join(tmpdir(), 't3-codex-wrapper-'))
  try {
    const command = join(directory, 'fake-codex')
    await writeFile(command, `#!${process.execPath}\nprocess.stdout.write(JSON.stringify(process.argv.slice(2)))\n`)
    await chmod(command, 0o700)
    const wrapper = fileURLToPath(new URL('../../../apps/api/src/codex-local.mjs', import.meta.url))
    const result = await promisify(execFile)(process.execPath, [wrapper, 'exec', '--json', '--config', 'model="a b"'], {
      env: { ...codexEnvironment(), T3_CODEX_BIN: command },
    })
    assert.deepEqual(JSON.parse(result.stdout), ['exec', '--ignore-user-config', '--ignore-rules', '--ephemeral', '--json', '--config', 'model="a b"'])
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('plans, corrections and visual reviews use the asset policy and publish safe stage updates', async t => {
  const temp = await mkdtemp(join(tmpdir(), 't3-hosted-workshop-'))
  const env = { OPENAI_API_KEY: 'test-only', T3_INFERENCE_PROVIDER: 'openai', T3_OPENAI_MODEL: 'gpt-6-astra' }
  const original = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  t.after(async () => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(temp, { recursive: true, force: true })
  })
  Object.assign(process.env, env)
  const renderPaths = ['preview.png', 'front.png', 'side.png'].map(file => join(temp, file))
  const source = await sharp({ create: { width: 5, height: 3, channels: 3, background: 'white' } })
    .withMetadata({ orientation: 6, exif: { IFD0: { Make: 'PrivateCamera' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '12/1 34/1 56/1' } } })
    .png().toBuffer()
  assert.ok((await sharp(source).metadata()).exif)
  await Promise.all(renderPaths.map(path => writeFile(path, source)))
  const progress: string[] = []
  const options = {
    signal: new AbortController().signal, workingDirectory: temp, referenceImages: [{ path: renderPaths[0], label: 'Photo' }],
    onEvent(event: { message: string; detail?: string }) { progress.push(event.message, event.detail ?? '') },
    onProgress(message: string) { progress.push(message) },
  }
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    const body = JSON.parse(String(init.body))
    calls++
    assert.equal(body.model, 'gpt-6.3-astra')
    assert.deepEqual(body.reasoning, { experimental: { persistent: { deadline: '24h' } } })
    assert.deepEqual(body.tools, calls === 3 ? [{ type: 'clock' }] : [{ type: 'clock' }, { type: 'web_search' }])
    const images = body.input[0].content.filter((item: { type: string }) => item.type === 'input_image')
    assert.ok(images.length > 0)
    for (const image of images) {
      assert.match(image.image_url, /^data:image\/png;base64,/)
      const metadata = await sharp(Buffer.from(image.image_url.split(',')[1], 'base64')).metadata()
      assert.deepEqual([metadata.width, metadata.height], [3, 5])
      assert.equal(metadata.exif, undefined)
      assert.equal(metadata.xmp, undefined)
    }
    const text = calls === 3 ? reviewResponse('accept') : response()
    return Response.json({ status: 'completed', output: [
      { type: 'web_search_call', action: { query: 'private query' } },
      { type: 'message', phase: 'final_answer', content: [{ type: 'output_text', text }] },
    ] })
  })
  const plan = await planAsset(input, options)
  assert.ok(plan.recipe)
  await planAsset(input, { ...options, previous: { recipe: plan.recipe, feedback: 'Lighten the wood', renderPaths } })
  assert.equal((await reviewAsset(plan.recipe, { ...options, renderPaths, iteration: 1 })).verdict, 'accept')
  assert.equal(calls, 3)
  assert.match(progress.join(' '), /Analizando las referencias.*Persistent.*Ajustando el diseño.*Comparando el modelo/)
  assert.doesNotMatch(progress.join(' '), /private query|test-only/)
})
