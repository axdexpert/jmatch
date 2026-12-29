/** Each worker gets its own server, so tests that change jobs can run at the same time. */
export const WORKERS = 4;
export const portFor = (worker: number) => 8800 + worker;
