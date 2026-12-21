import { type RefObject, useEffect } from "react";
import { ROOM_ART, ROOM_FLIGHTS, ROOM_INTRO_CLASS } from "#/config/room";

/**
 * The clip, fetched whole and played from a blob URL rather than from its
 * own URL. Cloudflare's static assets answer a Range request with the full
 * file and a 200, and Safari will not play a video from a server that does
 * not do byte ranges; a blob is local, so every browser plays it. The clip
 * is small, and it would be downloaded in full anyway.
 *
 * Module scope: fetched at most once per page load, however often the room
 * remounts or flights are paused and resumed. The URL is never revoked —
 * it is the one clip, for the life of the page.
 */
let clip: Promise<string | null> | null = null;

function loadClip(): Promise<string | null> {
	clip ??= fetch(ROOM_ART.flight)
		.then((response) => (response.ok ? response.blob() : null))
		.then((blob) => (blob ? URL.createObjectURL(blob) : null))
		.catch(() => {
			// A failed fetch is retried on the next cycle, not cached.
			clip = null;
			return null;
		});
	return clip;
}

/** Resolves once the door intro is over, or at once if none is playing. */
function introOver(signal: AbortSignal): Promise<void> {
	const html = document.documentElement;
	if (!html.classList.contains(ROOM_INTRO_CLASS)) {
		return Promise.resolve();
	}
	return new Promise((resolve) => {
		const observer = new MutationObserver(() => {
			if (!html.classList.contains(ROOM_INTRO_CLASS)) {
				observer.disconnect();
				resolve();
			}
		});
		observer.observe(html, { attributes: true, attributeFilter: ["class"] });
		signal.addEventListener("abort", () => observer.disconnect());
	});
}

/**
 * The flights past the window. While enabled, and after the door intro if
 * one is playing: `quiet` seconds of plain wall, the clip, `quiet` seconds,
 * the clip, and so on. The quiet is counted from the end of each flight.
 *
 * The clip is invisible except while it plays (the `data-flying` attribute,
 * set here, fades it in and out); behind it the still wall is always there.
 * Its first and last frames match the still, so starting and stopping it
 * shows nothing but the plane.
 *
 * A hidden tab pauses whichever part of the cycle it is in — the flight,
 * or what is left of the quiet — and resumes it when the tab comes back.
 * Disabling (reduced motion, or a section panel opening) stops everything;
 * enabling again starts over with a full quiet.
 */
export function useFlights(
	videoRef: RefObject<HTMLVideoElement | null>,
	enabled: boolean,
): void {
	useEffect(() => {
		const element = videoRef.current;
		if (!element || !enabled) {
			return;
		}
		// Re-bound so the narrowing reaches the function declarations below.
		const video: HTMLVideoElement = element;
		const abort = new AbortController();
		const { signal } = abort;
		const quietMs = ROOM_FLIGHTS.quiet * 1000;
		let phase: "waiting" | "quiet" | "flying" = "waiting";
		let timer = 0;
		let quietLeft = quietMs;
		let quietSince = 0;

		// The property, not the attribute, is what autoplay policies check.
		video.muted = true;

		const show = () => video.setAttribute("data-flying", "");
		const hide = () => video.removeAttribute("data-flying");

		const arm = () => {
			quietSince = performance.now();
			timer = window.setTimeout(fly, quietLeft);
		};

		const rest = (ms: number) => {
			phase = "quiet";
			quietLeft = ms;
			if (!document.hidden) {
				arm();
			}
		};

		async function fly() {
			timer = 0;
			const url = await loadClip();
			if (signal.aborted) {
				return;
			}
			if (!url) {
				rest(quietMs);
				return;
			}
			if (document.hidden) {
				// Fly as soon as the tab is back.
				rest(0);
				return;
			}
			if (video.src !== url) {
				video.src = url;
			}
			phase = "flying";
			video.currentTime = 0;
			try {
				await video.play();
			} catch {
				// Refused (a power-saving mode, say): try again next cycle.
				if (!signal.aborted) {
					rest(quietMs);
				}
				return;
			}
			if (signal.aborted) {
				return;
			}
			// Fade in once a frame is actually on screen, never over an
			// empty box.
			if ("requestVideoFrameCallback" in video) {
				video.requestVideoFrameCallback(() => {
					if (!signal.aborted && phase === "flying") {
						show();
					}
				});
			} else {
				show();
			}
		}

		video.addEventListener(
			"ended",
			() => {
				hide();
				rest(quietMs);
			},
			{ signal },
		);

		document.addEventListener(
			"visibilitychange",
			() => {
				if (document.hidden) {
					if (phase === "flying") {
						video.pause();
					} else if (phase === "quiet" && timer) {
						window.clearTimeout(timer);
						timer = 0;
						quietLeft = Math.max(
							0,
							quietLeft - (performance.now() - quietSince),
						);
					}
				} else if (phase === "flying") {
					void video.play().catch(() => undefined);
				} else if (phase === "quiet" && !timer) {
					arm();
				}
			},
			{ signal },
		);

		void introOver(signal).then(() => {
			if (signal.aborted) {
				return;
			}
			// Fetch now: the quiet is ample time, and the clip is then
			// decoded and ready the moment the first flight is due.
			void loadClip().then((url) => {
				if (url && !signal.aborted && video.src !== url) {
					video.preload = "auto";
					video.src = url;
				}
			});
			rest(quietMs);
		});

		return () => {
			abort.abort();
			window.clearTimeout(timer);
			video.pause();
			hide();
		};
	}, [videoRef, enabled]);
}
