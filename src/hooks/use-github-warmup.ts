import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { GITHUB_WARMUP_TIMEOUT_MS } from "#/config/github";

/** Runs `task` when the browser is idle. Safari has no requestIdleCallback. */
function whenIdle(task: () => void): () => void {
	if (typeof window.requestIdleCallback === "function") {
		const id = window.requestIdleCallback(task, {
			timeout: GITHUB_WARMUP_TIMEOUT_MS,
		});
		return () => window.cancelIdleCallback(id);
	}
	const id = window.setTimeout(task, GITHUB_WARMUP_TIMEOUT_MS);
	return () => window.clearTimeout(id);
}

/**
 * Loads the GitHub panel's code and data before anyone asks for it. It is
 * the one panel whose content does not ship with the site, and starting on
 * hover leaves the visitor watching most of the wait.
 *
 * Held back until the page's own `load` event, so it never competes with
 * the room's art. Pass false while the panel is already open.
 */
export function useGithubWarmup(enabled: boolean): void {
	const router = useRouter();
	useEffect(() => {
		if (!enabled) {
			return;
		}
		let cancelIdle: (() => void) | undefined;
		const start = () => {
			cancelIdle = whenIdle(() => {
				// Never rejects for a failed load: the router logs it, and the
				// panel then loads on click as it would have anyway.
				void router.preloadRoute({ to: "/github" });
			});
		};
		if (document.readyState === "complete") {
			start();
		} else {
			window.addEventListener("load", start, { once: true });
		}
		return () => {
			window.removeEventListener("load", start);
			cancelIdle?.();
		};
	}, [enabled, router]);
}
