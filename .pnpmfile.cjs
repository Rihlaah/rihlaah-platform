// TypeScript 7 ships a native compiler without the JS API that typescript-eslint
// needs (support for TS >= 7.1 is tracked in typescript-eslint#10940). Until then
// the lint toolchain uses the side-by-side TS 6 API; `tsc` and Next.js keep using
// TypeScript 7. Remove this hook once typescript-eslint supports TS 7.
const TS6_API = 'npm:@typescript/typescript6@6.0.2';
const LINT_TOOLCHAIN = [
  'typescript-eslint',
  'ts-api-utils',
  'eslint-config-next',
];

function usesTypeScriptApi(name) {
  return name.startsWith('@typescript-eslint/') || LINT_TOOLCHAIN.includes(name);
}

function readPackage(pkg) {
  if (usesTypeScriptApi(pkg.name)) {
    if (pkg.peerDependencies) delete pkg.peerDependencies.typescript;
    if (pkg.peerDependenciesMeta) delete pkg.peerDependenciesMeta.typescript;
    pkg.dependencies = { ...pkg.dependencies, typescript: TS6_API };
  }
  return pkg;
}

module.exports = { hooks: { readPackage } };
