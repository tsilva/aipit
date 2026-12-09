import fs from "node:fs";
import { load } from "js-yaml";

const manifest = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const lock = load(fs.readFileSync(new URL("../pnpm-lock.yaml", import.meta.url), "utf8"));
const forbiddenSpec = /^(?:git(?:\+[^:]+)?|https?|file|link|workspace|github|gitlab|bitbucket|npm):|\.(?:tgz|tar\.gz)(?:$|#)/i;
const registryPackage = /^(@[^/@]+\/)?[^/@]+@\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/;

for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
  for (const [name, spec] of Object.entries(manifest[section] ?? {})) {
    if (forbiddenSpec.test(spec)) {
      throw new Error(`${section}.${name} uses forbidden dependency source: ${spec}`);
    }
  }
}

for (const [name, { resolution }] of Object.entries(lock.packages)) {
  const { integrity, tarball, ...otherFields } = resolution;
  if (!registryPackage.test(name) || !integrity || Object.keys(otherFields).length > 0) {
    throw new Error(`${name} must have an integrity-verified registry resolution`);
  }
  if (tarball !== undefined && !tarball.startsWith("https://registry.npmjs.org/")) {
    throw new Error(`${name} resolves outside the npm registry: ${tarball}`);
  }
}

console.log("Dependency sources are registry-only.");
