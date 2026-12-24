import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { usePanelDialog } from "#/hooks/use-panel-dialog";
import { cn } from "#/lib/utils.ts";

export interface RoomWindowProps {
	title: string;
	/** On the outermost box, for the content's own colours. */
	className?: string;
	/** Drawn in the title bar, between the title and the close button. */
	controls?: ReactNode;
	children: ReactNode;
}

/**
 * The window a thing in the room opens: nearly the whole screen, over the
 * room. Like SectionPanel it is a route's component, so closing it is a
 * navigation to "/".
 */
export function RoomWindow({
	title,
	className,
	controls,
	children,
}: RoomWindowProps) {
	const { panelRef, titleId, close } = usePanelDialog();

	// A new title is a new view, which removes the link that was clicked; keep
	// focus inside.
	const shownTitle = useRef(title);
	useEffect(() => {
		if (shownTitle.current !== title) {
			shownTitle.current = title;
			panelRef.current?.focus();
		}
	}, [title, panelRef]);

	return (
		<div className={cn("room-window", className)}>
			{/* Pointer-only: the close button and Escape are the real ways out. */}
			<div aria-hidden="true" className="room-window-scrim" onClick={close} />
			<div
				ref={panelRef}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				tabIndex={-1}
				className="room-window-box motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-150"
			>
				<header className="room-window-top">
					<h1 id={titleId}>{title}</h1>
					{controls}
					<button
						type="button"
						aria-label="Close"
						className="room-window-close"
						onClick={close}
					>
						<X aria-hidden="true" strokeWidth={3} />
					</button>
				</header>
				<div className="room-window-body">{children}</div>
			</div>
		</div>
	);
}
