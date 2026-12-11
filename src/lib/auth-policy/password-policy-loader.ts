// Loads the zxcvbn dictionaries on demand (card #686: advice only). They are several MB,
// so they are fetched with `import()` the first time a password form needs
// them and never enter the initial bundle of a page. Same file in platform and
// admin.

import { isStrengthEstimatorReady, registerStrengthEstimator } from './password-strength';

let pendingLoad: Promise<void> | null = null;

async function buildEstimator(): Promise<void> {
  const [core, common, english, dutch] = await Promise.all([
    import('@zxcvbn-ts/core'),
    import('@zxcvbn-ts/language-common'),
    import('@zxcvbn-ts/language-en'),
    import('@zxcvbn-ts/language-nl-be'),
  ]);
  registerStrengthEstimator(
    new core.ZxcvbnFactory({
      graphs: common.adjacencyGraphs,
      dictionary: { ...common.dictionary, ...english.dictionary, ...dutch.dictionary },
    }),
  );
}

/** Resolves when `evaluatePassword` can be called. Safe to call repeatedly. */
export function loadPasswordPolicy(): Promise<void> {
  if (isStrengthEstimatorReady()) {
    return Promise.resolve();
  }
  pendingLoad ??= buildEstimator().catch((error: unknown) => {
    pendingLoad = null;
    throw error;
  });
  return pendingLoad;
}
