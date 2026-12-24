import { type RefObject, useEffect } from "react";
import { ROOM_ART, ROOM_INTRO_PENDING_CLASS } from "#/config/room";

/**
 * The timeline lives in its own chunk, and it is the only module of the
 * room that imports gsap — so gsap is downloaded only by a visitor whose
 * head script armed the door (first load of the session, on the homepage,
 * motion allowed). Everyone else never requests it.
 *
 * Kicked off here, at module evaluation, rather than in the effect: the
 * chunk starts downloading while React is still hydrating instead of after.
 * The SSR guard keeps the import, and gsap with it, out of the Worker's
 * module graph at runtime.
 */
const timelineModule =
	!import.meta.env.SSR &&
	document.documentElement.classList.contains(ROOM_INTRO_PENDING_CLASS)
		? import("./door-timeline").catch(() => null)
		: null;

/**
 * The art is all CSS backgrounds, so there is no load event to wait on —
 * and a door that swings before its pixels arrive swings nothing. Decoding
 * each URL through an Image shares the browser's cache with the background
 * fetch and resolves when the pixels are ready to paint. A failed image
 * must not hold the intro hostage.
 */
function artReady(): Promise<unknown> {
	return Promise.all(
		[
			ROOM_ART.wall,
			ROOM_ART.desk,
			ROOM_ART.pile,
			ROOM_ART.pennants,
			ROOM_ART.pennantsShadow,
			ROOM_ART.door,
			ROOM_ART.doorLeaf,
		].map((url) => {
			const image = new Image();
			image.src = url;
			return image.decode().catch(() => undefined);
		}),
	);
}

/** A hidden tab pauses rAF; taking over there would park the door hidden. */
function tabVisible(): Promise<void> {
	if (!document.hidden) {
		return Promise.resolve();
	}
	return new Promise((resolve) => {
		document.addEventListener("visibilitychange", () => resolve(), {
			once: true,
		});
	});
}

/**
 * Hands the room to the door timeline once it, the art and the tab are all
 * ready. Until then CSS is holding everything hidden, with its own
 * failsafe; if that fires first, the timeline finds the pending class gone
 * and does nothing.
 *
 * Runs strictly after hydration and never changes what the room renders:
 * GSAP writes inline styles only to elements React gave none.
 */
export function useDoorIntro(roomRef: RefObject<HTMLElement | null>): void {
	useEffect(() => {
		const room = roomRef.current;
		if (!timelineModule || !room) {
			return;
		}
		// Per run, so StrictMode's mount-unmount-mount in dev leaves the
		// first run cancelled and the second in charge.
		let cancelled = false;
		let finish: (() => void) | undefined;
		void Promise.all([timelineModule, artReady(), tabVisible()]).then(
			([timeline]) => {
				if (!cancelled && timeline) {
					finish = timeline.runDoorIntro(room);
				}
			},
		);
		return () => {
			cancelled = true;
			finish?.();
		};
	}, [roomRef]);
}
