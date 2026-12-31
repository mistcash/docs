// Files of the public SDK repository that several pages link to.
const SDK_FILES = "https://github.com/mistcash/sdk/blob/main";

/** Public inputs of four spends, with their 568 encoded bytes. */
export const publicInputVectors = `${SDK_FILES}/test/stark-vectors.json`;

/** Messages and digests of each tagged BLAKE2b hash. */
export const hashVectors = `${SDK_FILES}/test/hash-vectors.json`;

/** Notes, user leaves and encrypted messages of the same four spends. */
export const noteVectors = `${SDK_FILES}/test/note-vectors.json`;
