import { Link } from "@tanstack/react-router";
import { type CSSProperties, Fragment, type ReactNode, useRef } from "react";
import {
	type ArtRect,
	DOOR_GRID,
	DOOR_INTRO,
	DOOR_LEAF,
	deskBox,
	flightBox,
	movedWindowRect,
	OCTOCAT_HIT_SHAPE,
	octocatBox,
	PENNANTS_HIT_SHAPE,
	PILE_HIT_SHAPE,
	pileBox,
	ROOM_ART,
	ROOM_FLIGHTS,
	ROOM_GRID,
	ROOM_ITEM_HOVER,
	ROOM_PENNANTS,
	ROOM_PENNANTS_SHADOW,
	ROOM_SOURCE_PIXELS,
} from "#/config/room";
import { useMediaQuery } from "#/hooks/use-media-query";
import { useDoorIntro } from "./door-intro";
import {
	type GridBleed,
	type GridCell,
	gridCells,
	gridStyle,
	hangOnWall,
	placeInCell,
} from "./stretch-grid";
import { useFlights } from "./use-flights";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Every number the stylesheet's room rules need, from src/config/room.ts.
 * The art URLs sit in unsubstituted custom properties, so only the rules
 * that use them — the door's only while its intro plays — ever fetch them.
 */
const ROOM_STYLE = {
	"--room-image": `url('${ROOM_ART.wall}')`,
	"--desk-image": `url('${ROOM_ART.desk}')`,
	"--pennants-shadow": `url('${ROOM_ART.pennantsShadow}')`,
	"--pennants-shadow-x": String(ROOM_PENNANTS_SHADOW.x),
	"--pennants-shadow-y": String(ROOM_PENNANTS_SHADOW.y),
	"--item-lift": String(ROOM_ITEM_HOVER.lift),
	"--item-outline": `${ROOM_ITEM_HOVER.outline}px`,
	"--item-outline-color": ROOM_ITEM_HOVER.color,
	"--item-duration": `${ROOM_ITEM_HOVER.duration}ms`,
	"--door-image": `url('${ROOM_ART.door}')`,
	"--door-leaf-image": `url('${ROOM_ART.doorLeaf}')`,
	"--flight-fade-in": `${ROOM_FLIGHTS.fadeIn * 1000}ms`,
	"--flight-fade-out": `${ROOM_FLIGHTS.fadeOut * 1000}ms`,
	"--room-intro-failsafe": `${DOOR_INTRO.failsafeMs}ms`,
	"--room-bleed": String(DOOR_INTRO.bleed),
} as CSSProperties;

/** The wall's art carries on past its edges while the intro needs it to. */
const WALL_BLEED: GridBleed = { strip: DOOR_INTRO.bleedStrip };

const WALL_SCENE = {
	style: gridStyle(ROOM_GRID, ROOM_SOURCE_PIXELS.wall, WALL_BLEED),
	cells: gridCells(ROOM_GRID, ROOM_SOURCE_PIXELS.wall, WALL_BLEED),
};
const DOOR_SCENE = {
	style: gridStyle(DOOR_GRID, ROOM_SOURCE_PIXELS.door),
	cells: gridCells(DOOR_GRID, ROOM_SOURCE_PIXELS.door),
};

/**
 * The clip's box: the very rectangle it was cropped from, moved and shrunk
 * with the window.
 */
const FLIGHT_PLACE = placeInCell(ROOM_GRID, movedWindowRect(flightBox()));

/** The desk's box, under the window. */
const DESK_PLACE = placeInCell(ROOM_GRID, deskBox());

/** A traced outline (0..1 of its box) as the shape that takes the pointer. */
function hitClip(shape: ReadonlyArray<readonly [number, number]>): string {
	const outline = shape
		.map(([x, y]) => `${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%`)
		.join(", ");
	return `polygon(${outline})`;
}

/**
 * A clickable thing in the room: where its art goes, and the invisible
 * shape over it that takes the pointer.
 */
function roomItem(
	box: ArtRect,
	image: string,
	hitShape: ReadonlyArray<readonly [number, number]>,
) {
	const place = placeInCell(ROOM_GRID, box);
	if (!place) {
		return undefined;
	}
	return {
		cell: place.key,
		hitStyle: { ...place.style, clipPath: hitClip(hitShape) },
		artStyle: {
			...place.style,
			"--item-image": `url('${image}')`,
		} as CSSProperties,
	};
}

/** The sports pile, in the bottom right corner. */
const PILE = roomItem(pileBox(), ROOM_ART.pile, PILE_HIT_SHAPE);

/** The octocat, on the front left corner of the desk. */
const OCTOCAT = roomItem(octocatBox(), ROOM_ART.octocat, OCTOCAT_HIT_SHAPE);

/** The school pennants, in the middle of the wall left of the window. */
const PENNANTS_STYLE = hangOnWall(
	ROOM_GRID,
	ROOM_SOURCE_PIXELS.wall,
	ROOM_PENNANTS,
	WALL_BLEED,
);
/** The link and the art each fill the group's box. */
const PENNANTS_HIT_STYLE: CSSProperties = {
	inset: 0,
	clipPath: hitClip(PENNANTS_HIT_SHAPE),
};
const PENNANTS_ART_STYLE = {
	inset: 0,
	"--item-image": `url('${ROOM_ART.pennants}')`,
} as CSSProperties;

/** The door leaf's box in its frame, and the depth of the space it turns in. */
const LEAF_PLACE = placeInCell(DOOR_GRID, DOOR_LEAF);
const DOORWAY_STYLE: CSSProperties | undefined = LEAF_PLACE
	? {
			...LEAF_PLACE.style,
			perspective: `calc(${(
				DOOR_INTRO.perspective *
					DOOR_LEAF.height *
					ROOM_SOURCE_PIXELS.door.height
			).toFixed(1)} * var(--u))`,
		}
	: undefined;

/** Something drawn over a scene's art, inside the cell whose key it names. */
interface Overlay {
	id: string;
	cell: string;
	node: ReactNode;
}

/**
 * A scene laid out by its StretchGrid: one cell per rectangle of the art,
 * with each overlay drawn inside its own cell, in list order. Children are
 * drawn over all of it and place themselves on the grid (see hangOnWall).
 */
function Scene({
	scene,
	attribute,
	overlays,
	children,
}: {
	scene: { style: CSSProperties; cells: GridCell[] };
	attribute: "data-room-grid" | "data-door-grid";
	overlays: ReadonlyArray<Overlay>;
	children?: ReactNode;
}) {
	return (
		<div data-grid="" {...{ [attribute]: "" }} style={scene.style}>
			{scene.cells.map((cell) => (
				<div key={cell.key} data-grid-cell="" style={cell.style}>
					{overlays
						.filter((overlay) => overlay.cell === cell.key)
						.map((overlay) => (
							<Fragment key={overlay.id}>{overlay.node}</Fragment>
						))}
				</div>
			))}
			{children}
		</div>
	);
}

const DOOR_OVERLAYS: ReadonlyArray<Overlay> = LEAF_PLACE
	? [
			{
				id: "leaf",
				cell: LEAF_PLACE.key,
				node: (
					<div data-door-way="" style={DOORWAY_STYLE}>
						<div data-door-leaf="">
							<div data-door-shade="" />
						</div>
					</div>
				),
			},
		]
	: [];

export interface RoomProps {
	/**
	 * False while a section panel is open: flights stop (on phones the room
	 * is not even displayed then) and start over once it closes.
	 */
	active: boolean;
}

/**
 * The homepage: the wall, the desk under its window with the octocat on it,
 * the sports pile in the corner, the school pennants beside the window, the
 * flights past it, and — on the first visit of a session — the door the
 * visitor walks in through.
 *
 * Both scenes fill the screen with nothing cropped (see StretchGrid in
 * src/config/room.ts): ceiling, floor and both side walls always show.
 *
 * All CSS art, so there is nothing here for a screen reader but the links
 * on the clickable things; the page's heading and navigation live in the
 * layout. Rendered identically on the server and the client: nothing
 * here reads the viewport. The door is always in the markup and drawn only
 * while the head script's class is on <html>; the flights start after
 * hydration and never touch what React renders (they set one data
 * attribute and the video's source directly).
 */
export function Room({ active }: RoomProps) {
	const roomRef = useRef<HTMLDivElement | null>(null);
	const videoRef = useRef<HTMLVideoElement | null>(null);
	// null until hydrated, so flights never start on a guess.
	const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
	useDoorIntro(roomRef);
	useFlights(videoRef, active && reducedMotion === false);

	const wallOverlays: Overlay[] = [];
	if (FLIGHT_PLACE) {
		wallOverlays.push({
			id: "flight",
			cell: FLIGHT_PLACE.key,
			node: (
				// biome-ignore lint/a11y/noAriaHiddenOnFocusable: no controls, so not focusable
				<video
					ref={videoRef}
					data-room-flight=""
					aria-hidden="true"
					style={FLIGHT_PLACE.style}
					muted
					playsInline
					preload="none"
					disablePictureInPicture
					disableRemotePlayback
				/>
			),
		});
	}
	if (DESK_PLACE) {
		wallOverlays.push({
			id: "desk",
			cell: DESK_PLACE.key,
			node: <div data-room-desk="" style={DESK_PLACE.style} />,
		});
	}
	// In each of these the link is an invisible shape that stays put, so the
	// art lifting away from the pointer can never make the hover flicker.
	if (OCTOCAT) {
		wallOverlays.push({
			id: "octocat",
			cell: OCTOCAT.cell,
			node: (
				<>
					<Link
						to="/github"
						data-room-item=""
						aria-label="GitHub"
						style={OCTOCAT.hitStyle}
					/>
					<div data-room-item-art="" style={OCTOCAT.artStyle} />
				</>
			),
		});
	}
	if (PILE) {
		wallOverlays.push({
			id: "pile",
			cell: PILE.cell,
			node: (
				<>
					<Link
						to="/games"
						data-room-item=""
						aria-label="Sports"
						style={PILE.hitStyle}
					/>
					<div data-room-item-art="" style={PILE.artStyle} />
				</>
			),
		});
	}

	return (
		<div ref={roomRef} data-room="" style={ROOM_STYLE}>
			{/* What the door intro scales on the walk in. */}
			<div data-room-scene="">
				<Scene
					scene={WALL_SCENE}
					attribute="data-room-grid"
					overlays={wallOverlays}
				>
					{PENNANTS_STYLE && (
						<div data-room-pennants="" style={PENNANTS_STYLE}>
							<Link
								to="/education"
								data-room-item=""
								aria-label="Education"
								style={PENNANTS_HIT_STYLE}
							/>
							<div data-room-item-art="" style={PENNANTS_ART_STYLE} />
						</div>
					)}
				</Scene>
			</div>
			<div data-door="">
				<Scene
					scene={DOOR_SCENE}
					attribute="data-door-grid"
					overlays={DOOR_OVERLAYS}
				/>
			</div>
		</div>
	);
}
