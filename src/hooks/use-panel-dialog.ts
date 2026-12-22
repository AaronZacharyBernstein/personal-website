import { useNavigate, useRouter } from "@tanstack/react-router";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { NAV_TOGGLE_ID, SECTION_NAV_ID } from "#/components/scene/section-nav";
import { DESKTOP_MEDIA_QUERY } from "#/config/scene";

/**
 * Whether the collapsible desktop nav is open, provided by the scene
 * layout. The panel's Escape handler yields while it is true, so one
 * keypress never closes both surfaces — and because each listener acts
 * only in its own lane (the nav's runs only while the nav is open, the
 * panel's only while it is not), the outcome does not depend on which
 * document listener happened to register first.
 */
export const NavOpenContext = createContext(false);

/**
 * What every section's dialog does, whatever it looks like: closing is a
 * navigation to "/", Escape closes (after the nav), focus moves in on open
 * and back out on close, and the page behind does not scroll.
 */
export function usePanelDialog() {
	const navigate = useNavigate();
	const navOpen = useContext(NavOpenContext);
	const router = useRouter();
	// This panel's own route, captured once: during the close navigation
	// the router re-renders the panel with the DESTINATION location before
	// unmounting it, so a live subscription would make focus return chase
	// "/" (the Home link) instead of the section being left. One instance
	// never legitimately changes section — each route mounts its own.
	// Lowercased: the router matches routes case-insensitively, so a
	// /Resume load must still find the /resume link.
	const [sectionPath] = useState(() =>
		router.state.location.pathname.toLowerCase(),
	);
	const panelRef = useRef<HTMLDivElement | null>(null);
	const titleId = useId();

	const close = useCallback(() => {
		void navigate({ to: "/" });
	}, [navigate]);

	// Focus return lives in the unmount cleanup, not in close(): by the
	// time the cleanup runs the router has committed, so the nav list —
	// max-md:hidden while the panel was open — is visible and focusable
	// again, and one code path covers every close route (Escape, scrim,
	// close button, browser back). Desktop gets the toggle button: the
	// collapsed popover's links are inert and would silently drop focus
	// to <body>. Mobile gets the section's own link in the restored list.
	useEffect(() => {
		const target = sectionPath;
		return () => {
			// A section-to-section switch also unmounts this panel; the next
			// panel takes focus itself, so only the exit to the scene counts.
			if (window.location.pathname !== "/") {
				return;
			}
			if (window.matchMedia(DESKTOP_MEDIA_QUERY).matches) {
				// A section that is a thing on the wall gives focus back to it.
				const wallItem = Array.from(
					document.querySelectorAll<HTMLAnchorElement>("a[data-room-item]"),
				).find((link) => new URL(link.href).pathname === target);
				(wallItem ?? document.getElementById(NAV_TOGGLE_ID))?.focus();
				return;
			}
			const links =
				document
					.getElementById(SECTION_NAV_ID)
					?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? [];
			// Match on pathname, not the href attribute: retained search
			// params (?debug=1) ride along on link hrefs.
			Array.from(links)
				.find((link) => new URL(link.href).pathname === target)
				?.focus();
		};
	}, [sectionPath]);

	// Escape closes the panel — unless the nav is open (its own listener
	// takes that press) or something inside the panel already claimed it.
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented || navOpen) {
				return;
			}
			close();
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [navOpen, close]);

	// On open (client navigation and cold load alike), move focus into the
	// dialog so keyboard users start at the title, not behind the scrim.
	useEffect(() => {
		panelRef.current?.focus();
	}, []);

	// The page behind must not scroll while a panel is open. A removed
	// classic scrollbar widens BOTH boxes things are laid out against, so
	// two compensations: root padding keeps the in-flow scene from
	// shifting, and --scroll-lock-gap is consumed by everything positioned
	// against the viewport (the nav chrome's right offset, this panel's
	// desktop right padding) so the fixed layer doesn't jump either.
	useEffect(() => {
		const root = document.documentElement;
		const scrollbarWidth = window.innerWidth - root.clientWidth;
		const previousOverflow = root.style.overflow;
		const previousPaddingRight = root.style.paddingRight;
		root.style.overflow = "hidden";
		if (scrollbarWidth > 0) {
			root.style.paddingRight = `${scrollbarWidth}px`;
			root.style.setProperty("--scroll-lock-gap", `${scrollbarWidth}px`);
		}
		return () => {
			root.style.overflow = previousOverflow;
			root.style.paddingRight = previousPaddingRight;
			root.style.removeProperty("--scroll-lock-gap");
		};
	}, []);

	return { panelRef, titleId, close };
}
