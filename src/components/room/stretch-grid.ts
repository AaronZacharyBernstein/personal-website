import type { CSSProperties } from "react";
import {
	fixedCellFor,
	type GridSpan,
	gridSpans,
	ROOM_MIN_SQUASH,
	type StretchGrid,
} from "#/config/room";

/**
 * Turns a StretchGrid (src/config/room.ts) into CSS: one grid element that
 * fills the room, and one cell per column and row, each drawn from its own
 * rectangle of the art.
 *
 * The grid's unit, --u, is CSS pixels per pixel of art, and it is the only
 * place the two fitting rules meet:
 *
 *   min(room height / art height,
 *       room width / (fixed columns + ROOM_MIN_SQUASH x stretch columns))
 *
 * Fixed tracks are their art size times --u. Stretch tracks are `fr`, in
 * proportion to their art size, so they share whatever is left. Sized to
 * the height, the rows add up exactly (nothing is left for the stretch rows
 * to grow by) and the columns absorb the width, squeezed or stretched. When
 * the width is the tighter rule, the columns sit at the minimum squash and
 * the stretch rows take up the height. No JavaScript, so the server renders
 * it right at every size.
 *
 * --u holds container units (cqw/cqh). An unregistered custom property is
 * only text until used, so wherever it is used — on the grid, or deeper,
 * like the door's perspective — those units mean the room ([data-room]),
 * the nearest size container.
 */

const fixed3 = (value: number) => Number(value.toFixed(3));
const percent = (fraction: number) => `${Number((fraction * 100).toFixed(4))}%`;

function track(span: GridSpan, artSize: number): string {
	const size = fixed3((span.end - span.start) * artSize);
	return span.stretch ? `minmax(0, ${size}fr)` : `calc(${size} * var(--u))`;
}

function total(list: GridSpan[], artSize: number, stretch: boolean): number {
	return list
		.filter((span) => span.stretch === stretch)
		.reduce((sum, span) => sum + (span.end - span.start) * artSize, 0);
}

/**
 * A grid may carry a bleed: one more track before and after the art on
 * each axis, sized by the custom properties --bleed-x and --bleed-y (0 when
 * unset), each drawing the outermost `strip` art pixels on that side
 * stretched to fill it — the art carried on past its own edges. Set those
 * properties and pull the grid out past the room by the same amounts, and
 * the art's own tracks land exactly where they were. Only the room uses
 * one, while the door intro shows it smaller than the screen.
 */
export interface GridBleed {
	/** Art pixels at each edge stretched to fill the bleed. */
	strip: number;
}

interface Track {
	key: string;
	/** The track's band of the art, as fractions. */
	start: number;
	end: number;
	size: string;
}

function tracks(
	spans: GridSpan[],
	artSize: number,
	bleed: GridBleed | undefined,
	property: string,
): Track[] {
	const art = spans.map((span, index) => ({
		key: String(index),
		start: span.start,
		end: span.end,
		size: track(span, artSize),
	}));
	if (!bleed) {
		return art;
	}
	const strip = bleed.strip / artSize;
	const size = `var(${property}, 0px)`;
	return [
		{ key: "before", start: 0, end: strip, size },
		...art,
		{ key: "after", start: 1 - strip, end: 1, size },
	];
}

/** The grid element's style. */
export function gridStyle(
	grid: StretchGrid,
	art: { width: number; height: number },
	bleed?: GridBleed,
): CSSProperties {
	const columns = gridSpans(grid.columns);
	const rows = gridSpans(grid.rows);
	const tightest =
		total(columns, art.width, false) +
		ROOM_MIN_SQUASH * total(columns, art.width, true);
	const sizes = (list: Track[]) => list.map((entry) => entry.size).join(" ");
	return {
		"--u": `min(calc(100cqh / ${art.height}), calc(100cqw / ${fixed3(tightest)}))`,
		gridTemplateColumns: sizes(tracks(columns, art.width, bleed, "--bleed-x")),
		gridTemplateRows: sizes(tracks(rows, art.height, bleed, "--bleed-y")),
	} as CSSProperties;
}

export interface GridCell {
	key: string;
	style: CSSProperties;
}

/** A cell's key: its row's and column's, as placeInCell names them. */
const cellKey = (row: string, column: string) => `${row}-${column}`;

/**
 * Each cell, in row-major order (the grid's own placement order). A cell
 * draws the whole image as its background, scaled so that its own
 * rectangle of the art exactly fills it: the pixels just past its edges
 * are then its true neighbours in the art, which keeps the joins invisible.
 */
export function gridCells(
	grid: StretchGrid,
	art: { width: number; height: number },
	bleed?: GridBleed,
): GridCell[] {
	const position = (start: number, size: number) =>
		size >= 1 ? "0%" : percent(start / (1 - size));
	const columns = tracks(gridSpans(grid.columns), art.width, bleed, "");
	const rows = tracks(gridSpans(grid.rows), art.height, bleed, "");
	return rows.flatMap((row) =>
		columns.map((column) => {
			const width = column.end - column.start;
			const height = row.end - row.start;
			return {
				key: cellKey(row.key, column.key),
				style: {
					backgroundSize: `${percent(1 / width)} ${percent(1 / height)}`,
					backgroundPosition: `${position(column.start, width)} ${position(row.start, height)}`,
				},
			};
		}),
	);
}

/**
 * Where to lay something over the art at `rect` (fractions of the art):
 * the key of the fixed cell that holds it, and its box inside that cell in
 * percentages. Null if no fixed cell holds it — a config error that
 * `npm run build-room` reports — in which case the overlay is not drawn.
 */
export function placeInCell(
	grid: StretchGrid,
	rect: { x: number; y: number; width: number; height: number },
): { key: string; style: CSSProperties } | null {
	const cell = fixedCellFor(grid, rect);
	if (!cell) {
		return null;
	}
	return {
		key: cellKey(String(cell.row), String(cell.column)),
		style: {
			left: percent((rect.x - cell.x) / cell.width),
			top: percent((rect.y - cell.y) / cell.height),
			width: percent(rect.width / cell.width),
			height: percent(rect.height / cell.height),
		},
	};
}
