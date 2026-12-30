import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

type Finding = { Severity: string; FixedVersion?: string }
type Scan = {
  ArtifactType: string; Metadata: { ImageID: string; OS?: { EOSL?: boolean } }
  Results: { Class: string; Type?: string; Packages?: unknown[]; Vulnerabilities?: Finding[] }[]
}
type Inventory = {
  bomFormat: string; components: unknown[]
  metadata?: { component?: { properties?: { name: string; value: string }[] } }
}

export function configDigest(manifest: { Config: string }[]) {
  const digest = manifest.length === 1 && /^(?:blobs\/sha256\/([0-9a-f]{64})|([0-9a-f]{64})\.json)$/.exec(manifest[0].Config)
  if (!digest) throw new Error('Expected a single image in the Docker archive')
  return 'sha256:' + (digest[1] ?? digest[2])
}

export function checkImage(scan: Scan, inventory: Inventory, image: string, target?: string) {
  if (!/^sha256:[a-f0-9]{64}$/.test(image) || scan.ArtifactType !== 'container_image'
    || scan.Metadata.ImageID !== image) throw new Error('Scan does not match the final image')
  const ids = inventory.metadata?.component?.properties?.filter(item => item.name === 'aquasecurity:trivy:ImageID')
  if (ids?.length !== 1 || ids[0].value !== image) throw new Error('SBOM does not match the final image')
  if (scan.Metadata.OS?.EOSL) throw new Error('Runtime OS is out of support')
  if (inventory.bomFormat !== 'CycloneDX' || !inventory.components?.length ||
      !scan.Results.some(result => result.Class === 'os-pkgs' && result.Packages?.length)) {
    throw new Error('Missing SBOM or operating system inventory')
  }
  if (target === 'api') {
    for (const type of ['node-pkg', 'python-pkg']) {
      if (!scan.Results.some(result => result.Type === type && result.Packages?.length)) throw new Error('Missing API inventory for ' + type)
    }
  }
  const findings = scan.Results.flatMap(result => result.Vulnerabilities ?? [])
  const critical = findings.filter(item => item.Severity === 'CRITICAL').length
  const high = findings.filter(item => item.Severity === 'HIGH').length
  if (critical || high) {
    throw new Error(`Runtime scan blocked by ${critical} critical and ${high} high findings. See scan.json.`)
  }
  return { components: inventory.components.length, findings: findings.length, fixable: findings.filter(item => item.FixedVersion?.trim()).length }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , directory, target] = process.argv
  const load = (name: string) => JSON.parse(readFileSync(join(directory, name), 'utf8'))
  const image = configDigest(load('manifest.json'))
  console.log('Runtime inventory', checkImage(load('scan.json'), load('sbom.cdx.json'), image, target))
}
