import type { ServerEvent, StreamMessage } from "./schema.ts";

export type Envelope = { id: string; message: StreamMessage };
type Listener = (envelope: Envelope) => void;

/**
 * Broadcasts events and remembers recent ones, so a client that reconnects with
 * Last-Event-ID gets exactly what it missed. IDs carry a per-process epoch: after a
 * server restart an old ID can't be mistaken for a current one.
 */
export class EventLog {
  readonly #epoch: string;
  readonly #capacity: number;
  readonly #listeners = new Set<Listener>();
  #recent: { seq: number; envelope: Envelope }[] = [];
  #seq = 0;

  constructor({ capacity = 500, epoch = Date.now().toString(36) }: { capacity?: number; epoch?: string } = {}) {
    this.#capacity = capacity;
    this.#epoch = epoch;
  }

  publish(event: ServerEvent): void {
    const seq = ++this.#seq;
    const envelope = { id: this.#id(seq), message: { at: Date.now(), event } };
    this.#recent.push({ seq, envelope });
    if (this.#recent.length > this.#capacity) this.#recent.shift();
    for (const listener of this.#listeners) listener(envelope);
  }

  /** Tells one client to load everything again. */
  resync(): Envelope {
    return { id: this.#id(this.#seq), message: { at: Date.now(), event: { type: "resync" } } };
  }

  /** Events after `lastId`, or a single resync when they can't all be replayed. */
  since(lastId: string | undefined): Envelope[] {
    const resync = [this.resync()];
    if (!lastId) return resync;
    const [epoch, rawSeq] = lastId.split(".");
    const seq = Number(rawSeq);
    if (epoch !== this.#epoch || !Number.isInteger(seq) || seq > this.#seq) return resync;
    const oldest = this.#seq - this.#recent.length;
    if (seq < oldest) return resync;
    return this.#recent.filter((entry) => entry.seq > seq).map((entry) => entry.envelope);
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #id(seq: number): string {
    return `${this.#epoch}.${seq}`;
  }
}
