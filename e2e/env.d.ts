// Playwright runs in Node; only the bit of `process` the tests and config use.
declare const process: { env: Record<string, string | undefined> };
