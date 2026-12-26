/**
 * How long the GitHub panel's data is kept, and where. GitHub takes about a
 * second to answer, so the aim everywhere is that a visitor never waits on
 * it: the server keeps a saved copy, and the browser asks for it early.
 */
export const GITHUB_FRESHNESS = {
	/**
	 * A saved copy older than this is still shown at once, and refreshed in
	 * the background for the next visitor.
	 */
	refreshAfterSeconds: 60 * 60,
	/** A saved copy older than this is not shown: the visitor waits for GitHub. */
	maxAgeSeconds: 24 * 60 * 60,
	/**
	 * How long the copy is kept at all. Past `maxAgeSeconds` it is only a
	 * fallback, for when GitHub cannot be reached.
	 */
	keepSeconds: 30 * 24 * 60 * 60,
	/** The pause before asking GitHub again after a failure. */
	retryAfterSeconds: 60,
	/** How long an open browser tab reuses what it has already loaded. */
	tabSeconds: 60 * 60,
} as const;

/**
 * The early load on the homepage: once the page has loaded, wait for the
 * browser to go idle, but no longer than this.
 */
export const GITHUB_WARMUP_TIMEOUT_MS = 1000;
