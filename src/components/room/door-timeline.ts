/**
 * The door intro's choreography. Loaded on demand (see door-intro.ts): the
 * only module of the room that imports gsap.
 *
 *   the closed door fades in over the page background, and the room is
 *   switched on behind it the moment it is opaque;
 *   it stays closed for a beat;
 *   the leaf swings inward on its left hinge, darkening as it turns, and
 *   the room shows through the doorway;
 *   the visitor walks through: the door grows past the screen's edges
 *   while the room beyond grows, more slowly, to its full size.
 */
import gsap from "gsap";
import {
	DOOR_INTRO,
	ROOM_INTRO_CLASS,
	ROOM_INTRO_PARAM,
	ROOM_INTRO_PENDING_CLASS,
} from "#/config/room";

interface Parts {
	scene: HTMLElement;
	door: HTMLElement;
	leaf: HTMLElement;
	shade: HTMLElement;
}

function findParts(room: HTMLElement): Parts | null {
	const find = (attribute: string) =>
		room.querySelector<HTMLElement>(`[${attribute}]`);
	const scene = find("data-room-scene");
	const door = find("data-door");
	const leaf = find("data-door-leaf");
	const shade = find("data-door-shade");
	return scene && door && leaf && shade ? { scene, door, leaf, shade } : null;
}

interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/**
 * The walk, as numbers: where it heads, how far the door must grow for the
 * doorway to clear the screen, and how big the room starts.
 *
 * Measured, not derived from config, because the door's size depends on
 * the screen's shape (see StretchGrid in src/config/room.ts). The open leaf is measured by turning it to its final angle
 * for a moment: its projected outline is the part of the doorway it will
 * block, so the walk aims at the middle of the gap it leaves — the way you
 * would step through a half-open door — and keeps going until the leaf too
 * has passed out of view.
 */
function measure(room: HTMLElement, parts: Parts) {
	const frame = room.getBoundingClientRect();
	const local = (element: HTMLElement): Box => {
		const rect = element.getBoundingClientRect();
		return {
			left: rect.left - frame.left,
			top: rect.top - frame.top,
			right: rect.right - frame.left,
			bottom: rect.bottom - frame.top,
		};
	};
	const hole = local(parts.leaf);
	gsap.set(parts.leaf, { rotationY: DOOR_INTRO.openAngle });
	const open = local(parts.leaf);
	gsap.set(parts.leaf, { rotationY: 0 });

	const width = frame.width;
	const height = frame.height;
	const gapLeft = Math.min(open.right, hole.right - 1);
	const x = (gapLeft + hole.right) / 2;
	const y = (hole.top + hole.bottom) / 2;
	const zoom =
		Math.max(
			1,
			x / (x - gapLeft),
			(width - x) / (hole.right - x),
			y / (y - hole.top),
			(height - y) / (hole.bottom - y),
		) * DOOR_INTRO.walkOvershoot;

	// Scaled about the walk's origin, the room itself should fill the whole
	// doorway before the walk, so its bleed (DOOR_INTRO.bleed: stretched edge
	// art, only ever seen in motion) is not on show while the door swings.
	// It must not start smaller than the bleed can cover, and never smaller
	// than the door's own end scale implies (see build).
	const roomStart = Math.min(
		1,
		Math.max(
			DOOR_INTRO.roomStartScale,
			1 / (1 + DOOR_INTRO.bleed),
			1 - hole.top / y,
			(hole.bottom - y) / (height - y),
			1 - hole.left / x,
			(hole.right - x) / (width - x),
			1 / zoom + 0.01,
		),
	);
	return { origin: `${x}px ${y}px`, zoom, roomStart };
}

/** The whole sequence, as tweens on one paused timeline. */
function build(
	timeline: gsap.core.Timeline,
	room: HTMLElement,
	parts: Parts,
): void {
	const intro = DOOR_INTRO;
	const { origin, zoom, roomStart } = measure(room, parts);
	const swingAt = intro.fadeIn + intro.hold;
	const walkAt = swingAt + intro.swing - intro.walkOverlap;

	// The walk is paced like a real approach. `distance` to the door's plane
	// eases from 1 to 1/zoom; the door's scale is 1 / distance, so it grows
	// slowly at first and rushes past at the end. The room is `depth`
	// further away, chosen so that it starts at roomStart and ends at 1:
	// the parallax between the two is what sells the depth.
	const base = gsap.parseEase(intro.walkEase);
	const travel = 1 - 1 / zoom;
	const distance = (progress: number) => 1 - base(progress) * travel;
	const depth = roomStart < 1 ? (roomStart - 1 / zoom) / (1 - roomStart) : 0;
	const doorEase = (progress: number) =>
		(1 / distance(progress) - 1) / (zoom - 1);
	const roomEase = (progress: number) =>
		roomStart < 1
			? ((1 / zoom + depth) / (distance(progress) + depth) - roomStart) /
				(1 - roomStart)
			: progress;

	// fromTo throughout, never from(): the stylesheet is holding the door
	// and the room at opacity 0, and from() would read that as the value to
	// animate to. Each fromTo writes its start state inline as it is
	// created, which is what lets the CSS hold be released afterwards
	// without a frame of the finished room. Tweens on one element own
	// different properties, so none overwrites another's start.
	timeline.fromTo(
		parts.door,
		{ opacity: 0 },
		{ opacity: 1, duration: intro.fadeIn, ease: "none" },
		0,
	);
	timeline.fromTo(
		parts.scene,
		{ opacity: 0 },
		{ opacity: 1, duration: 0.001, ease: "none" },
		intro.fadeIn,
	);
	timeline.fromTo(
		parts.leaf,
		{ rotationY: 0 },
		{
			rotationY: intro.openAngle,
			duration: intro.swing,
			ease: intro.swingEase,
		},
		swingAt,
	);
	timeline.fromTo(
		parts.shade,
		{ opacity: 0 },
		{ opacity: intro.shade, duration: intro.swing, ease: intro.swingEase },
		swingAt,
	);
	timeline.fromTo(
		parts.door,
		{ scale: 1, transformOrigin: origin },
		{ scale: zoom, duration: intro.walk, ease: doorEase },
		walkAt,
	);
	timeline.fromTo(
		parts.scene,
		{ scale: roomStart, transformOrigin: origin },
		{ scale: 1, duration: intro.walk, ease: roomEase },
		walkAt,
	);
	timeline.fromTo(
		parts.scene,
		{ filter: `brightness(${intro.roomStartBrightness})` },
		{ filter: "brightness(1)", duration: intro.walk, ease: intro.walkEase },
		walkAt,
	);
}

/**
 * Takes the room over from the stylesheet and plays the door intro.
 * Returns a function that ends it at once, the room showing — or undefined
 * if there is nothing to take over (the CSS failsafe already showed the
 * room).
 *
 * Everything that can end the intro goes through `finish`, and after
 * takeover something always will: completion, the tab being hidden, an
 * error while building, or the watchdog. There is deliberately no skip on
 * click or key.
 */
export function runDoorIntro(room: HTMLElement): (() => void) | undefined {
	const html = document.documentElement.classList;
	if (!html.contains(ROOM_INTRO_PENDING_CLASS)) {
		return undefined;
	}

	const listeners = new AbortController();
	let done = false;
	let watchdog = 0;
	let context: gsap.Context | undefined;

	function finish() {
		if (done) {
			return;
		}
		done = true;
		listeners.abort();
		window.clearTimeout(watchdog);
		// Kills the timeline and takes back every inline style it wrote, and
		// nothing else. With no inline opacity, transform or filter left,
		// the stylesheet's resting state — the room, no door — is what shows,
		// and it is exactly where the walk ends.
		context?.revert();
		html.remove(ROOM_INTRO_CLASS, ROOM_INTRO_PENDING_CLASS);
		performance.mark("room-intro:done");
	}

	try {
		const parts = findParts(room);
		if (!parts) {
			finish();
			return undefined;
		}
		const timeline = gsap.timeline({ paused: true, onComplete: finish });
		// A context scoped to the room, so one revert() undoes all of it.
		context = gsap.context(() => build(timeline, room, parts), room);

		// Same task as the fromTo calls in build(): the inline start states
		// are in place, so dropping the CSS hold changes nothing on screen —
		// and it must go, because a CSS animation outranks inline styles and
		// would otherwise pin the room at opacity 0.
		html.remove(ROOM_INTRO_PENDING_CLASS);
		performance.mark("room-intro:start");

		const holdAt = Number(
			new URLSearchParams(window.location.search).get(ROOM_INTRO_PARAM),
		);
		if (holdAt > 0) {
			timeline.pause(holdAt);
			return finish;
		}

		// Follow the wall clock. By default GSAP stretches time after a
		// stalled frame so nothing visibly jumps; for a one-shot intro with a
		// fixed length, catching up is the better trade — it ends on time.
		gsap.ticker.lagSmoothing(0);

		document.addEventListener(
			"visibilitychange",
			() => {
				if (document.hidden) {
					finish();
				}
			},
			{ signal: listeners.signal },
		);
		watchdog = window.setTimeout(finish, timeline.duration() * 1000 + 1000);
		timeline.play();
	} catch {
		finish();
	}
	return finish;
}
