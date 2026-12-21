import { Link } from "@tanstack/react-router";
import { type KeyboardEvent, useEffect, useRef } from "react";
import type { SectionRoute } from "#/config/scene";
import { SCENE_HOME } from "#/config/scene";
import { cn } from "#/lib/utils.ts";

/** Target of the toggle button's aria-controls. */
export const SECTION_NAV_ID = "section-nav";

/**
 * Id of the desktop nav toggle button in the scene layout. A closing
 * section panel focuses it: the collapsed popover's links are inert and
 * cannot take focus, so the button is the nearest focusable nav affordance.
 */
export const NAV_TOGGLE_ID = "section-nav-toggle";

/**
 * One entry: a section (opens its panel) or an external link (new tab).
 * The room's wall items and the pinboard's hotspots both have this shape.
 */
export type NavItem =
	| { id: string; label: string; route: SectionRoute; href?: undefined }
	| { id: string; label: string; href: string; route?: undefined };

export interface SectionNavProps {
	/** In nav order, after Home. */
	items: ReadonlyArray<NavItem>;
	hoveredId: string | null;
	onHoverChange: (id: string | null) => void;
	/**
	 * Desktop collapse state. Only affects md and up: below md the list is
	 * the sole navigation and is always visible, whatever this says.
	 */
	open: boolean;
	/**
	 * Called with the chosen link's route — null for an external link, which
	 * has none — so the layout can close the panel and decide whether
	 * closing should park focus on the toggle (Home, external) or leave it
	 * for the destination's section panel to take.
	 */
	onLinkClick: (route: string | null) => void;
	/**
	 * True only when the desktop panel is closed: takes the links out of
	 * the tab order immediately, without waiting for the visibility
	 * transition. Must never be true below md.
	 */
	inert: boolean;
	/**
	 * True while a section panel is open. Below md the panel is the full
	 * page, so the list behind it must leave the layout — and the tab
	 * order — entirely; an aria-modal dialog with reachable links behind
	 * it is a keyboard trapdoor. Applied as a CSS breakpoint class, so it
	 * is right in the server-rendered HTML at every width.
	 */
	hideBelowMd: boolean;
}

const linkClass = cn(
	"block rounded-md px-3 py-3 text-sm text-muted-foreground md:py-1.5",
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-muted-foreground",
	"data-[status=active]:bg-accent data-[status=active]:font-semibold data-[status=active]:text-foreground",
);

/**
 * The real, crawlable navigation: exactly one accessible link per section,
 * always in the server-rendered HTML. Mobile: full-width rows below the
 * scene, always visible. Desktop (md+): a fixed panel under the menu button
 * that collapses with `visibility: hidden` — never unmounted, so crawlers
 * always see the links, but hidden links are unreachable by Tab.
 * Hover and focus both drive the scene's hover highlight.
 */
export function SectionNav({
	items,
	hoveredId,
	onHoverChange,
	open,
	onLinkClick,
	inert,
	hideBelowMd,
}: SectionNavProps) {
	const listRef = useRef<HTMLUListElement | null>(null);

	// Opening (always button-driven, so always md+) moves focus to the
	// first link. Visibility has already flipped by the time effects run.
	useEffect(() => {
		if (open) {
			listRef.current?.querySelector("a")?.focus();
		}
	}, [open]);

	const handleKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
			return;
		}
		const links = Array.from(
			listRef.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? [],
		);
		const active = document.activeElement;
		if (!(active instanceof HTMLAnchorElement)) {
			return;
		}
		const currentIndex = links.indexOf(active);
		if (currentIndex === -1) {
			return;
		}
		let nextIndex: number;
		switch (event.key) {
			case "ArrowDown":
			case "ArrowRight":
				nextIndex = (currentIndex + 1) % links.length;
				break;
			case "ArrowUp":
			case "ArrowLeft":
				nextIndex = (currentIndex - 1 + links.length) % links.length;
				break;
			case "Home":
				nextIndex = 0;
				break;
			case "End":
				nextIndex = links.length - 1;
				break;
			default:
				return;
		}
		event.preventDefault();
		links[nextIndex].focus();
	};

	return (
		<nav
			id={SECTION_NAV_ID}
			aria-label="Sections"
			inert={inert}
			className={cn(
				"w-full",
				hideBelowMd && "max-md:hidden",
				// Opens just below the toggle, at offsets the layout sets
				// (--nav-popover-*). The right offset includes --scroll-lock-gap
				// so the popover doesn't jump when an open panel removes a page
				// scrollbar.
				"md:fixed md:top-(--nav-popover-top) md:right-[calc(var(--nav-popover-right)+var(--scroll-lock-gap,0px))] md:z-50 md:w-44 md:rounded-lg md:border md:bg-popover md:p-2 md:shadow-lg",
				"motion-safe:duration-200",
				// visibility (not just opacity) so closed links are out of the
				// tab order — and already are in the pre-hydration HTML.
				// Only the closing transition includes visibility: hiding must
				// wait for the fade, but opening must flip to visible at once
				// or the open-effect can't focus the first link.
				open
					? "motion-safe:transition-[opacity,transform]"
					: "md:invisible md:translate-x-2 md:opacity-0 motion-safe:transition-[visibility,opacity,transform]",
			)}
		>
			<ul
				ref={listRef}
				onKeyDown={handleKeyDown}
				className="flex flex-col gap-1"
			>
				<li>
					<Link
						to={SCENE_HOME.route}
						activeOptions={{ exact: true, includeSearch: false }}
						onClick={() => onLinkClick(SCENE_HOME.route)}
						className={linkClass}
					>
						{SCENE_HOME.label}
					</Link>
				</li>
				{items.map((item) => {
					const hover = {
						onMouseEnter: () => onHoverChange(item.id),
						onMouseLeave: () => onHoverChange(null),
						onFocus: () => onHoverChange(item.id),
						onBlur: () => onHoverChange(null),
						className: cn(
							linkClass,
							// text-foreground too: muted-foreground only clears
							// WCAG AA on the plain background, not on accent/50.
							hoveredId === item.id && "bg-accent/50 text-foreground",
						),
					};
					return (
						<li key={item.id}>
							{item.route !== undefined ? (
								<Link
									to={item.route}
									activeOptions={{ includeSearch: false }}
									onClick={() => onLinkClick(item.route)}
									{...hover}
								>
									{item.label}
								</Link>
							) : (
								// An external item is a plain anchor: same row, same
								// hover sync with the wall, but it leaves the site in
								// a new tab instead of opening a panel. Still an
								// a[href], so the arrow-key roving above includes it.
								<a
									href={item.href}
									target="_blank"
									rel="noopener noreferrer"
									onClick={() => onLinkClick(null)}
									{...hover}
								>
									{item.label}
									<span className="sr-only"> (opens in a new tab)</span>
								</a>
							)}
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
