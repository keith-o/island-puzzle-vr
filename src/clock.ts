/** The run's clock: counts up from the first touch to the last piece, on the wall clock (taking the headset off doesn't stop it). */
export class RunClock {
  private startedAt: number | null = null;
  private stoppedAt: number | null = null;

  constructor(private now: () => number = () => performance.now()) {}

  get running() {
    return this.startedAt !== null && this.stoppedAt === null;
  }
  get ms() {
    return this.startedAt === null ? 0 : (this.stoppedAt ?? this.now()) - this.startedAt;
  }
  start() {
    this.startedAt ??= this.now();
  }
  stop() {
    if (this.running) this.stoppedAt = this.now();
    return Math.round(this.ms);
  }
  reset() {
    this.startedAt = this.stoppedAt = null;
  }
}

const two = (n: number) => String(n).padStart(2, '0');

/** 03:07.45, or 1:03:07.45 past the hour. Cut off rather than rounded, as a stopwatch does. */
export function formatTime(ms: number): string {
  const cs = Math.floor(Math.max(0, ms) / 10);
  const s = Math.floor(cs / 100), m = Math.floor(s / 60), h = Math.floor(m / 60);
  return `${h ? `${h}:` : ''}${two(m % 60)}:${two(s % 60)}.${two(cs % 100)}`;
}
