import type { MiddlewareHandler } from "hono";
import type { Trouble } from "./schema.ts";

/** Trouble caused on purpose, by a person on the QA page or by a browser test. Both use the same switches. */
export class Qa {
  trouble: Trouble = { slowMs: 0, refuseNext: false };
  #offlineUntil = 0;
  readonly #streams = new Set<() => void>();

  get offline(): boolean {
    return Date.now() < this.#offlineUntil;
  }

  /** Cuts every live connection, and turns new ones down for a while. */
  drop(seconds: number): void {
    this.#offlineUntil = Date.now() + seconds * 1000;
    for (const close of this.#streams) close();
  }

  onDrop(close: () => void): () => void {
    this.#streams.add(close);
    return () => this.#streams.delete(close);
  }

  readonly middleware: MiddlewareHandler = async (c, next) => {
    if (c.req.path.startsWith("/api/qa") || c.req.path === "/api/events") return next();
    const { slowMs } = this.trouble;
    if (slowMs > 0) await new Promise((resolve) => setTimeout(resolve, slowMs));
    if (this.trouble.refuseNext && c.req.method !== "GET") {
      this.trouble = { ...this.trouble, refuseNext: false };
      return c.json({ message: "Turned down on purpose, from the QA page." }, 503);
    }
    await next();
  };
}
