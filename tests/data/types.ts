/**
 * Base interface that every page-specific data interface must extend.
 *
 * Purpose: enforces a consistent shape across all test data files so the
 * AI generation protocol and healing scripts can handle them uniformly.
 *
 * Usage:
 *   export interface LoginData extends TestData { ... }
 *   export interface CheckoutData extends TestData { ... }
 */
export interface TestData {
  /**
   * Optional tag used by the AI generation protocol to identify which
   * user role or persona this data set represents (e.g. 'admin', 'farmer').
   * Useful when the same page has different flows per role.
   */
  role?: string;

  /**
   * Optional human-readable description of what scenario this data covers.
   * Appears in healing logs and generated spec describe blocks.
   */
  scenario?: string;
}

/**
 * Shape of a single negative / edge-case data entry.
 *
 * Each page data file exports a `<page>NegativeCases` record keyed by
 * scenario name (e.g. 'emptyRequired', 'invalidEmail') where each value
 * is a partial override of the page's full data interface.
 *
 * The AI generation protocol always produces this alongside the happy-path
 * data object — one entry per inferred validation rule from the snapshot.
 */
export type NegativeCaseMap<T extends TestData> = Record<string, Partial<T>>;
