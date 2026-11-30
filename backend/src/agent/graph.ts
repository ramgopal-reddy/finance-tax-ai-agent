/**
 * Minimal LangGraph-style typed StateGraph, written natively for Workers.
 * Nodes return partial state patches; edges can be static or conditional;
 * a max-step guard prevents loops; a checkpoint hook persists state after every node.
 */
export const END = "__end__";

export type NodeFn<S> = (state: S) => Promise<Partial<S>> | Partial<S>;
export type Router<S> = (state: S) => string;

export interface Checkpoint<S> {
  step: number;
  node: string;
  state: S;
  durationMs: number;
}

/** Adaptive synchronization delay: 2000ms for read-only stages, 3000ms-5000ms after KV/D1/Vectorize writes */
export function getAdaptiveStageSyncDelay(nodeName: string): number {
  const clean = nodeName.replace(/\(error\)/g, "");
  switch (clean) {
    case "synthesize":
      return 2000; // Read-only model synthesis
    case "calculator":
      return 2500; // Deterministic calculation and state cache
    case "gatekeeper":
    case "supervisor":
    case "researcher":
    case "auditor":
    default:
      return 3000; // Stages committing to KV, D1, or Vectorize
  }
}

export interface InvokeHooks<S> {
  onCheckpoint?: (cp: Checkpoint<S>) => void | Promise<void>;
  onNodeStart?: (node: string, step: number) => void | Promise<void>;
  enableSyncDelay?: boolean;
}

export interface GraphState {
  path: string[];
  timings: Record<string, number>;
  errors: string[];
}

export class StateGraph<S extends GraphState> {
  private nodes = new Map<string, NodeFn<S>>();
  private edges = new Map<string, string>();
  private conditional = new Map<string, Router<S>>();
  private entry?: string;

  addNode(name: string, fn: NodeFn<S>): this {
    if (name === END) throw new Error(`"${END}" is reserved`);
    this.nodes.set(name, fn);
    return this;
  }

  setEntryPoint(name: string): this {
    this.entry = name;
    return this;
  }

  addEdge(from: string, to: string): this {
    this.edges.set(from, to);
    return this;
  }

  addConditionalEdges(from: string, router: Router<S>): this {
    this.conditional.set(from, router);
    return this;
  }

  compile(options: { maxSteps?: number } = {}) {
    const maxSteps = options.maxSteps ?? 12;
    if (!this.entry) throw new Error("Graph has no entry point");
    for (const [from, to] of this.edges) {
      if (!this.nodes.has(from) || (to !== END && !this.nodes.has(to))) throw new Error(`Invalid edge ${from} -> ${to}`);
    }
    const nodes = this.nodes;
    const edges = this.edges;
    const conditional = this.conditional;
    const entry = this.entry;

    return {
      async invoke(initial: S, hooks: InvokeHooks<S> = {}): Promise<{ state: S; steps: number; haltedByGuard: boolean }> {
        let state = initial;
        let current = entry;
        let steps = 0;
        while (current !== END) {
          if (steps >= maxSteps) {
            state = { ...state, errors: [...state.errors, `max-iteration guard hit after ${maxSteps} steps`] };
            return { state, steps, haltedByGuard: true };
          }
          const fn = nodes.get(current);
          if (!fn) throw new Error(`Unknown node "${current}"`);
          await hooks.onNodeStart?.(current, steps + 1);
          const t0 = Date.now();
          try {
            const patch = await fn(state);
            const dt = Date.now() - t0;
            state = {
              ...state,
              ...patch,
              path: [...state.path, current],
              timings: { ...state.timings, [current]: (state.timings[current] ?? 0) + dt },
            };
          } catch (err) {
            const dt = Date.now() - t0;
            const msg = err instanceof Error ? err.message : String(err);
            state = {
              ...state,
              path: [...state.path, `${current}(error)`],
              timings: { ...state.timings, [current]: (state.timings[current] ?? 0) + dt },
              errors: [...state.errors, `${current}: ${msg}`],
            };
            steps++;
            await hooks.onCheckpoint?.({ step: steps, node: `${current}(error)`, state, durationMs: dt });
            return { state, steps, haltedByGuard: false };
          }
          steps++;
          const duration = Date.now() - t0;
          await hooks.onCheckpoint?.({ step: steps, node: current, state, durationMs: duration });

          // Enforce synchronization delay at stage conclusion (eventual consistency mandate)
          if (hooks.enableSyncDelay !== false) {
            const syncDelay = getAdaptiveStageSyncDelay(current);
            if (syncDelay > 0) {
              await new Promise((r) => setTimeout(r, syncDelay));
            }
          }

          const router = conditional.get(current);
          current = router ? router(state) : (edges.get(current) ?? END);
        }
        return { state, steps, haltedByGuard: false };
      },
    };
  }
}
