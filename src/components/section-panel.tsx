import { X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "#/components/ui/button";
import { PANEL_MAX_HEIGHT, PANEL_MAX_WIDTH } from "#/config/panel";
import { usePanelDialog } from "#/hooks/use-panel-dialog";

export interface SectionPanelProps {
	title: string;
	children: ReactNode;
	/**
	 * Desktop max width of the panel box, as a CSS length. Defaults to
	 * PANEL_MAX_WIDTH; a section with very little content passes a narrower
	 * one so it is not a wide, mostly empty dialog. Nothing else about the
	 * panel changes with it.
	 */
	maxWidth?: string;
}

/**
 * The shared presentation surface for every section route. Desktop: a
 * centered dialog over the dimmed scene, internally scrolling past
 * PANEL_MAX_HEIGHT. Mobile: the full page — no scrim, and the layout hides
 * the (purely decorative) scene entirely while a section is open.
 *
 * This is a route's component, not modal state: closing is a navigation to
 * "/", and a cold load of a section URL renders the open panel directly.
 * Escape handling leans on NavOpenContext, so a consumer mounted outside
 * the scene layout would lose the nav-first Escape ordering (and nothing
 * else).
 */
export function SectionPanel({
	title,
	children,
	maxWidth = PANEL_MAX_WIDTH,
}: SectionPanelProps) {
	const { panelRef, titleId, close } = usePanelDialog();

	return (
		<div className="fixed inset-0 z-40 md:flex md:items-center md:justify-center md:py-6 md:pl-6 md:pr-[calc(1.5rem+var(--scroll-lock-gap,0px))]">
			{/* Pointer-only redundant affordance: the close button and Escape
			    are the accessible close paths, so this stays aria-hidden and
			    unfocusable. */}
			<div
				aria-hidden="true"
				onClick={close}
				className="absolute inset-0 hidden bg-foreground/40 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150 md:block"
			/>
			<div
				ref={panelRef}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				tabIndex={-1}
				style={
					{
						"--panel-max-width": maxWidth,
						"--panel-max-height": PANEL_MAX_HEIGHT,
					} as CSSProperties
				}
				className="relative flex h-full w-full flex-col overflow-hidden bg-background outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-150 md:h-auto md:max-h-(--panel-max-height) md:max-w-(--panel-max-width) md:rounded-xl md:border md:shadow-xl"
			>
				<header className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 md:px-8 md:pt-8">
					<h1 id={titleId} className="text-2xl font-semibold">
						{title}
					</h1>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label="Close"
						onClick={close}
						// Pull the icon into the panel's corner radius so the
						// visual close target sits in the top-right corner.
						className="-mt-1 -mr-2 text-muted-foreground hover:text-foreground"
					>
						<X />
					</Button>
				</header>
				<div className="flex-1 overflow-y-auto px-6 pb-6 md:px-8 md:pb-8">
					{children}
				</div>
			</div>
		</div>
	);
}
