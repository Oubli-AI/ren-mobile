/**
 * Oubli brand constants (DESIGN.md / docs/brand.md). The product and its agent share one name.
 *
 * Internal identifiers keep their historical `ron` spelling on purpose: the `ron://` scheme,
 * `ron-*` storage keys, `RON_*` environment variables and API routes are persisted or wired
 * into other processes, so renaming them would lose user state. Only what people read says Oubli.
 */
export const BRAND = {
  /** Product and agent name, as people read it. */
  name: 'Oubli',
  /** Architectural wordmark text; rendered in thin tracked Panchang outlines by OubliWordmark / OubliWordmark. */
  wordmark: 'OUBLI',
  tagline: 'Forget the busywork.',
  /** The Build agent's hero line. */
  buildHook: 'Let Oubli cook.',
} as const
