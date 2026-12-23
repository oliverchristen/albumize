/**
 * The version as `version.txt` and the check in src/newVersion.ts write it: the first 40 digits of the commit.
 * This repository's commits have 64 digits (SHA-256). Pages opened before this was fixed accept only 40, so
 * the shorter form also reaches them.
 */
export const versionId = (build: string) => build.slice(0, 40)
