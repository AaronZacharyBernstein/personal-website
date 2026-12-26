import {
	createFileRoute,
	Outlet,
	retainSearchParams,
	useRouterState,
} from "@tanstack/react-router";
import {
	type CSSProperties,
	lazy,
	Suspense,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { Room } from "#/components/room/room";
import { BOARD_STYLE } from "#/components/scene/frame";
import {
	NAV_TOGGLE_ID,
	SECTION_NAV_ID,
	SectionNav,
} from "#/components/scene/section-nav";
import { ROOM_NAV_INSET, ROOM_NAV_ITEMS } from "#/config/room";
import { DESKTOP_MEDIA_QUERY, SCENE_SECTION_HOTSPOTS } from "#/config/scene";
import { SITE_NAME } from "#/content/site";
import { useGithubWarmup } from "#/hooks/use-github-warmup";
import { useMediaQuery } from "#/hooks/use-media-query";
import { NavOpenContext } from "#/hooks/use-panel-dialog";
import { cn } from "#/lib/utils.ts";

/**
 * Lazy so the calibration bundle never loads on a normal page view. It is
 * the pinboard's layer editor, kept working while the pinboard waits to be
 * reused on the wall.
 */
const CalibrationTool = lazy(
	() => import("#/components/scene/calibration/calibration-tool"),
);

/** Every page that opens over the room: the pinboard's and the wall's own. */
const SECTION_ROUTES: ReadonlyArray<string> = [
	...SCENE_SECTION_HOTSPOTS.map((hotspot) => hotspot.route),
	...ROOM_NAV_ITEMS.flatMap((item) => item.route ?? []),
];

/** Where the nav chrome sits over the room (the toggle is 2.5rem square). */
const ROOM_CHROME_STYLE = {
	"--nav-toggle-top": ROOM_NAV_INSET,
	"--nav-toggle-right": ROOM_NAV_INSET,
	"--nav-popover-top": `calc(${ROOM_NAV_INSET} + 2.5rem + 0.5rem)`,
	"--nav-popover-right": ROOM_NAV_INSET,
} as CSSProperties;

interface SceneSearch {
	/** Optional (rather than boolean) so retainSearchParams never writes ?debug=false into URLs. */
	debug?: true;
	calibrate?: true;
}

/** `true` is accepted because the router re-serializes ?param=1 to ?param=true. */
function isFlagOn(value: unknown): boolean {
	return value === 1 || value === "1" || value === true;
}

export const Route = createFileRoute("/_scene")({
	validateSearch: (search: Record<string, unknown>): SceneSearch => {
		const result: SceneSearch = {};
		if (isFlagOn(search.debug)) {
			result.debug = true;
		}
		if (isFlagOn(search.calibrate)) {
			result.calibrate = true;
		}
		return result;
	},
	search: {
		middlewares: [retainSearchParams(["debug", "calibrate"])],
	},
	component: SceneLayout,
});

/**
 * Pathless layout: owns the room, the nav, the hover state, and the desktop
 * nav collapse state so the room stays mounted across section navigations.
 */
function SceneLayout() {
	const [hoveredId, setHoveredId] = useState<string | null>(null);
	// Ephemeral desktop-only UI state; deliberately never in the URL.
	const [navOpen, setNavOpen] = useState(false);
	const navButtonRef = useRef<HTMLButtonElement | null>(null);
	const { debug, calibrate } = Route.useSearch();
	// A section panel is open iff a section's route is matched. Route-derived,
	// so it is known on the server and a cold /resume load renders the room
	// inert (and hidden below md) with no hydration disagreement. Derived
	// from the MATCHES, not the pathname string: the router matches routes
	// case-insensitively, so a cold /Resume load renders the panel — and a
	// pathname comparison would miss it, leaving the room live behind the
	// dialog. The pinboard's pages stay live at their URLs whether or not
	// the wall links to them yet.
	const sectionOpen = useRouterState({
		select: (s) =>
			s.matches.some((match) =>
				SECTION_ROUTES.some((route) => match.routeId === `/_scene${route}`),
			),
	});
	const githubOpen = useRouterState({
		select: (s) =>
			s.matches.some((match) => match.routeId === "/_scene/github"),
	});
	useGithubWarmup(!githubOpen);
	// Client-only chrome only. The room itself never consults this: it
	// renders the same on the server at every width. What is left needs the
	// real viewport — the calibration tool is a pointer-driven desktop
	// editor, and `inert` is meaningless below md where the nav never
	// collapses.
	const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
	// The nav grows with the wall: one entry per clickable item, and no nav
	// at all (no toggle, no list) while there are none.
	const hasNav = ROOM_NAV_ITEMS.length > 0;

	// Every close path must also clear the hover-sync state: a link hidden
	// under a stationary pointer never fires mouseleave, so a hovered item
	// would otherwise stay highlighted indefinitely.
	const closeNav = useCallback((options?: { refocus?: boolean }) => {
		setNavOpen(false);
		setHoveredId(null);
		// And every close path must park focus somewhere real, or the
		// focused link goes visibility:hidden and focus falls to <body>.
		// Below md the button is display:none and this is a no-op.
		// refocus false is for the one close path where something else is
		// about to take focus — choosing a section link, whose panel focuses
		// its own dialog on mount. Refocusing the toggle there loses the
		// race against the panel's mount effect and steals focus back out
		// of the dialog.
		if (options?.refocus !== false) {
			navButtonRef.current?.focus();
		}
	}, []);

	// Escape closes the nav and hands focus back to the toggle button. The
	// nav always outranks a section panel: this listener only exists while
	// the nav is open, and SectionPanel's own listener yields whenever
	// NavOpenContext says it is — so one keypress never closes both.
	// preventDefault is belt and braces on top of that: the panel also
	// ignores any Escape something else has already claimed.
	useEffect(() => {
		if (!navOpen) {
			return;
		}
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				closeNav();
			}
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [navOpen, closeNav]);

	// The calibration tool is a desktop editor laid out like an ordinary
	// page; everything else is the full-screen room.
	const calibrating = isDesktop === true && calibrate === true;

	return (
		<div
			className={cn("w-full", calibrating && "mx-auto px-4 py-6")}
			style={calibrating ? BOARD_STYLE : ROOM_CHROME_STYLE}
		>
			{/* The room has no lettering of its own, so the page's real
			    heading is this one: in the server-rendered HTML for search
			    engines and screen readers, visually hidden. Only on the room
			    itself — an open section's panel carries its own h1. */}
			{sectionOpen ? null : <h1 className="sr-only">{SITE_NAME}</h1>}
			{/* Desktop-only nav toggle. Mobile keeps the always-visible list,
			    so below md there is no button and no collapsed state. */}
			{hasNav ? (
				<button
					ref={navButtonRef}
					id={NAV_TOGGLE_ID}
					type="button"
					aria-expanded={navOpen}
					aria-controls={SECTION_NAV_ID}
					aria-label={navOpen ? "Close navigation" : "Open navigation"}
					onClick={() => {
						if (navOpen) {
							closeNav();
						} else {
							// Safari/Firefox on macOS do not focus buttons on click;
							// anchor focus explicitly so close paths behave the same
							// everywhere. On open, SectionNav's effect then moves
							// focus to the first link.
							navButtonRef.current?.focus();
							setNavOpen(true);
						}
					}}
					// The right offset also includes --scroll-lock-gap: an open
					// panel removes any page scrollbar, which widens the viewport
					// that fixed elements position against; the panel publishes
					// the vanished width so this chrome doesn't jump right by it.
					className="fixed top-(--nav-toggle-top) right-[calc(var(--nav-toggle-right)+var(--scroll-lock-gap,0px))] z-50 hidden size-10 items-center justify-center rounded-md border bg-background shadow-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-muted-foreground focus-visible:outline-none md:inline-flex"
				>
					<svg
						viewBox="0 0 24 24"
						className="size-5"
						fill="none"
						stroke="currentColor"
						strokeWidth={2}
						strokeLinecap="round"
						aria-hidden="true"
					>
						<path d="M4 6h16M4 12h16M4 18h16" />
					</svg>
				</button>
			) : null}
			{calibrating ? (
				<Suspense
					fallback={
						// Same-size box so the layout never collapses while the
						// lazy calibration chunk loads.
						<div data-scene-canvas="" />
					}
				>
					<CalibrationTool debug={debug === true} />
				</Suspense>
			) : (
				<div
					className={cn(
						// isolate: the room's internal stacking must never paint
						// above the fixed z-50 nav chrome.
						"relative isolate",
						// Below md the room is purely decorative, so an open
						// section hides it outright: a phone gets the content and
						// nothing else, and a display:none subtree never fetches
						// its art.
						sectionOpen && "max-md:hidden",
					)}
					// While a panel is open the room must not be hoverable,
					// clickable, or tabbable. inert covers pointer AND
					// keyboard/AT, and can be server-rendered because
					// sectionOpen is route state.
					inert={sectionOpen}
				>
					<Room active={!sectionOpen} />
				</div>
			)}
			{hasNav ? (
				// Below md: full-width rows under the room. At md and up the nav
				// is a fixed popover under the toggle, so this box is empty.
				<div className="px-4 py-6 md:p-0">
					<SectionNav
						items={ROOM_NAV_ITEMS}
						hoveredId={hoveredId}
						onHoverChange={setHoveredId}
						open={navOpen}
						// A section link's panel takes focus itself; refocusing the
						// toggle would steal it back out of the dialog. Home and any
						// external link (route null) mount no panel, so there the
						// toggle must still catch focus.
						onLinkClick={(route) =>
							closeNav({
								refocus: !SECTION_ROUTES.some((section) => section === route),
							})
						}
						// Belt and braces with the CSS visibility collapse: inert
						// drops the links out of the tab order the instant the nav
						// closes, covering the 200ms closing fade during which
						// visibility is still transitioning. Desktop only — below
						// md the list is the sole navigation, and pre-hydration
						// (isDesktop null) the SSR'd visibility rule covers it.
						inert={isDesktop === true && !navOpen}
						hideBelowMd={sectionOpen}
					/>
				</div>
			) : null}
			{/* Section content mounts here. Every section renders a
			    SectionPanel, which positions itself (fixed overlay on
			    desktop, full page on mobile), so no wrapper box is needed —
			    only the nav state the panel's Escape handler must yield to. */}
			<NavOpenContext.Provider value={navOpen}>
				<Outlet />
			</NavOpenContext.Provider>
		</div>
	);
}
