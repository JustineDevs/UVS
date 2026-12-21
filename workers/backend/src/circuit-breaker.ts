export type CircuitState = "closed" | "open" | "half-open";

export class CircuitOpenError extends Error {
  readonly code = "upstream_circuit_open";
  constructor() { super("upstream_circuit_open"); this.name = "CircuitOpenError"; }
}

export type CircuitBreakerOptions = { failureThreshold?: number; resetTimeoutMs?: number; now?: () => number };

/** Instance-local upstream guard; durable order state remains in Postgres. */
export class CircuitBreaker {
  private state: CircuitState = "closed";
  private failures = 0;
  private openedAt = 0;
  private halfOpenInFlight = false;
  private readonly threshold: number;
  private readonly resetTimeout: number;
  private readonly clock: () => number;

  constructor(options: CircuitBreakerOptions = {}) {
    this.threshold = Math.max(1, options.failureThreshold ?? 3);
    this.resetTimeout = Math.max(1_000, options.resetTimeoutMs ?? 30_000);
    this.clock = options.now ?? Date.now;
  }
  get currentState(): CircuitState {
    if (this.state === "open" && this.clock() - this.openedAt >= this.resetTimeout) return "half-open";
    return this.state;
  }
  async execute<T>(operation: () => Promise<T>, retryable: (error: unknown) => boolean): Promise<T> {
    const state = this.currentState;
    if (state === "open" || (state === "half-open" && this.halfOpenInFlight)) throw new CircuitOpenError();
    if (state === "half-open") this.halfOpenInFlight = true;
    try {
      const result = await operation();
      this.state = "closed"; this.failures = 0; this.halfOpenInFlight = false;
      return result;
    } catch (error) {
      this.halfOpenInFlight = false;
      if (!retryable(error)) throw error;
      this.failures += 1;
      if (state === "half-open" || this.failures >= this.threshold) { this.state = "open"; this.openedAt = this.clock(); }
      throw error;
    }
  }
}
