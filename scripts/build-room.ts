/**
 * Build-time tool: turns the room's sources in assets/room-src/ into what
 * the site serves from public/room/. Never imported by the app.
 *
 *   npm run build-room
 *
 *   desk.png           -> desk.webp, trimmed to the desk and sized for the
 *                         wall (ROOM_DESK), with the shadow the octocat
 *                         casts on it painted in (ROOM_OCTOCAT_SHADOW)
 *   octocat.png        -> octocat.webp, trimmed and sized the same way for
 *                         its place on the desk (ROOM_OCTOCAT)
 *   sports-pile.png    -> sports-pile.webp, the same for the pile in the
 *                         corner (ROOM_PILE)
 *   pennant-*.png      -> pennants.webp: the school pennants, trimmed,
 *                         tilted and laid over one another as one picture
 *                         (ROOM_PENNANTS), with the shadows they cast on
 *                         each other painted in (ROOM_PENNANTS_SHADOW);
 *                         pennants-shadow.webp is the one they cast on
 *                         the wall
 *   wall.png           -> wall.webp: the view through the window cleaned
 *                         up (ROOM_WINDOW_CLEANUP), the window moved up and
 *                         shrunk (ROOM_WINDOW_MOVE), the floor deepened
 *                         (ROOM_FLOOR) and the desk's, the pile's and the
 *                         octocat's shadows painted in (ROOM_DESK_SHADOW,
 *                         ROOM_PILE_SHADOW, ROOM_OCTOCAT_SHADOW)
 *   door.png           -> door.webp (the leaf cut out, a hole left behind)
 *                         door-leaf.webp (the leaf alone)
 *   Window-Flight.mp4  -> window-flight.mp4, cropped to the window's glass
 *                         (nothing else in the frame ever moves, so the
 *                         rest is wasted bytes) and cleaned up the same way
 *
 * Every rectangle comes from src/config/room.ts, which the page reads too,
 * so a crop and the box it is placed in cannot disagree.
 *
 * Needs ffmpeg and ffprobe on the PATH (with libx264), for the clip and
 * for the window cleanup.
 * The outputs are committed, so deploying never depends on running this.
 *
 * Its own folder rather than public/images/ on purpose: optimize-images
 * deletes every .webp in public/images/ that the pinboard does not use.
 * The sources sit outside public/ for the same reason as the pinboard's:
 * Vite copies public/ into the build verbatim.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";
import sharp, { type Channels } from "sharp";
import {
	type ArtRect,
	DESK_SOURCE,
	DOOR_GRID,
	DOOR_HOLE_INSET,
	DOOR_LEAF,
	deskBox,
	deskPoint,
	fixedCellFor,
	flightBox,
	flightCrop,
	floorLineY,
	movedWindowRect,
	OCTOCAT_SOURCE,
	octocatBox,
	PILE_SOURCE,
	pileBox,
	ROOM_ART,
	ROOM_DESK,
	ROOM_DESK_SHADOW,
	ROOM_FLOOR,
	ROOM_GRID,
	ROOM_OCTOCAT,
	ROOM_OCTOCAT_SHADOW,
	ROOM_PENNANTS,
	ROOM_PENNANTS_SHADOW,
	ROOM_PILE,
	ROOM_PILE_SHADOW,
	ROOM_SOURCE_PIXELS,
	ROOM_WALL_PATCH,
	ROOM_WINDOW_ART,
	ROOM_WINDOW_CLEANUP,
	ROOM_WINDOW_GLASS,
	ROOM_WINDOW_MOVE,
} from "../src/config/room";

const sourceDir = fileURLToPath(
	new URL("../assets/room-src/", import.meta.url),
);
const outDir = fileURLToPath(new URL("../public/", import.meta.url));

const SOURCES = {
	wall: `${sourceDir}wall.png`,
	door: `${sourceDir}door.png`,
	desk: `${sourceDir}desk.png`,
	pile: `${sourceDir}sports-pile.png`,
	octocat: `${sourceDir}octocat.png`,
	flight: `${sourceDir}Window-Flight.mp4`,
};

/**
 * Nearly all of the wall's bytes are paper grain, which hides compression
 * well; the door is mostly wood grain. 0..100.
 */
const WALL_WEBP_QUALITY = 85;
const DOOR_WEBP_QUALITY = 88;
const DESK_WEBP_QUALITY = 88;
const PILE_WEBP_QUALITY = 88;
const OCTOCAT_WEBP_QUALITY = 90;
const PENNANTS_WEBP_QUALITY = 88;
/** The hole's edge must stay hard: it is where the leaf meets the frame. */
const DOOR_ALPHA_QUALITY = 100;
/** 0..6, encode time only. This runs by hand, so take the slowest. */
const WEBP_EFFORT = 6;

/**
 * Lower is better and bigger. 26 is the knee for this clip once it has
 * been through ROOM_WINDOW_CLEANUP: indistinguishable from 24 (580 KB), at
 * 28 (360 KB) the sky starts to blotch. H.264 only: VP9 came out larger
 * than H.264 at every setting tried on this art, and H.264 plays
 * everywhere.
 */
const H264_CRF = 26;

/**
 * How far (as a fraction of the frame) the video's glass may sit from the
 * wall's before the build refuses: about two pixels at 1920.
 */
const ALIGN_TOLERANCE = 0.001;

/**
 * Pixels of surrounding picture the window cleanup sees on each side of
 * the region it cleans, then cut away: the filters look at neighbourhoods
 * (nlmeans up to r=15), and at a bare edge they would see nothing.
 */
const CLEANUP_CONTEXT = 16;

/**
 * Mean difference, in 0..255 levels, between the cleaned still's glass and
 * the clip's first frame beyond which the build fails: past it a flight's
 * fade-in would visibly change the view. Measured 2.7 when written (3.0
 * before the cleanup: most of it is the video's own compression).
 */
const MATCH_TOLERANCE = 4;

/**
 * Wall pixels of plain wall cut out with the window on every side. The
 * moved window fades into the patched wall over the outer WINDOW_FEATHER
 * of them (at the window's new size), so the join falls in plain paper,
 * where it cannot be seen, and the window's own pixels stay untouched.
 */
const WINDOW_MARGIN = 12;
const WINDOW_FEATHER = 10;

/**
 * How far, in wall pixels, the moved glass may sit from where the page lays
 * the clip (movedWindowRect) after the build rounds it to whole pixels.
 * The clip reaches ROOM_FLIGHT_BLEED video pixels (about 1.6 wall pixels at
 * this scale) into the window's dark outline, which hides less than that.
 */
const GLASS_PLACEMENT_TOLERANCE = 1;

/** Alpha above this counts as desk: the pinboard trim's threshold. */
const DESK_ALPHA_THRESHOLD = 8;

/**
 * Wall pixels the desk's front feet must end above the wall's bottom edge,
 * so their shadows still fit on the floor.
 */
const FEET_CLEARANCE = 3;

/** Desk alpha at or above which its wall shadow is at full strength. */
const SHADOW_SOLID_ALPHA = 240;

const failures: string[] = [];

function formatKilobytes(bytes: number): string {
	return `${(bytes / 1024).toFixed(1)} KB`;
}

/** "/room/wall.webp" -> absolute path under public/. */
function outPath(servedPath: string): string {
	return `${outDir}${servedPath.replace(/^\//, "")}`;
}

function checkSize(
	name: string,
	actual: { width: number; height: number },
	expected: { width: number; height: number },
) {
	if (actual.width !== expected.width || actual.height !== expected.height) {
		failures.push(
			`${name} is ${actual.width}x${actual.height}, but ROOM_SOURCE_PIXELS says ${expected.width}x${expected.height}. Update src/config/room.ts if the new art has the same framing.`,
		);
	}
}

/**
 * Bounding box of the window's sky, as fractions: the one feature the wall
 * and the video's first frame share that is easy to find by colour.
 */
function skyBox(data: Buffer, width: number, height: number, channels: number) {
	let left = width;
	let top = height;
	let right = -1;
	let bottom = -1;
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * channels;
			const red = data[i];
			const blue = data[i + 2];
			if (blue > 200 && blue - red > 60) {
				left = Math.min(left, x);
				right = Math.max(right, x);
				top = Math.min(top, y);
				bottom = Math.max(bottom, y);
			}
		}
	}
	return {
		left: left / width,
		top: top / height,
		right: (right + 1) / width,
		bottom: (bottom + 1) / height,
	};
}

function ffmpeg(args: string[], input?: Buffer): Buffer {
	return execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", ...args], {
		input,
		maxBuffer: 64 * 1024 * 1024,
	});
}

let hasFfmpeg = true;
try {
	ffmpeg(["-version"]);
} catch {
	hasFfmpeg = false;
	failures.push(
		"ffmpeg is not on the PATH: neither the flight clip nor the wall was rebuilt.",
	);
}

/**
 * ROOM_WINDOW_CLEANUP's filters wrapped for a region of a picture: given
 * the region with CLEANUP_CONTEXT pixels round it, clean it and cut the
 * context away again.
 */
function cleanupFilter(width: number, height: number): string {
	if (!ROOM_WINDOW_CLEANUP) {
		return "null";
	}
	return `${ROOM_WINDOW_CLEANUP},crop=${width}:${height}:${CLEANUP_CONTEXT}:${CLEANUP_CONTEXT}`;
}

/** Mean absolute difference of two same-sized RGB buffers, 0..255. */
function meanDifference(a: Buffer, b: Buffer): number {
	let sum = 0;
	for (let i = 0; i < a.length; i++) {
		sum += Math.abs(a[i] - b[i]);
	}
	return sum / a.length;
}

/** A fractional rectangle in whole pixels of a picture. */
function pixelRect(rect: ArtRect, width: number, height: number) {
	return {
		left: Math.round(rect.x * width),
		top: Math.round(rect.y * height),
		width: Math.round(rect.width * width),
		height: Math.round(rect.height * height),
	};
}

/** Bounding box of the pixels whose alpha is above `threshold`. */
function alphaBox(
	data: Buffer,
	width: number,
	height: number,
	channels: number,
	threshold: number,
) {
	let left = width;
	let top = height;
	let right = -1;
	let bottom = -1;
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (data[(y * width + x) * channels + channels - 1] > threshold) {
				left = Math.min(left, x);
				right = Math.max(right, x);
				top = Math.min(top, y);
				bottom = Math.max(bottom, y);
			}
		}
	}
	return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

const WALL_WIDTH = ROOM_SOURCE_PIXELS.wall.width;
const WALL_HEIGHT = ROOM_SOURCE_PIXELS.wall.height;

/**
 * The window, with WINDOW_MARGIN of plain wall round it, in wall.png's
 * pixels, and the same rectangle where the built wall has it.
 */
const windowCut = (() => {
	const art = pixelRect(ROOM_WINDOW_ART, WALL_WIDTH, WALL_HEIGHT);
	return {
		left: art.left - WINDOW_MARGIN,
		top: art.top - WINDOW_MARGIN,
		width: art.width + 2 * WINDOW_MARGIN,
		height: art.height + 2 * WINDOW_MARGIN,
	};
})();
/** As fractions of the wall, exactly. */
const windowCutMovedRect = movedWindowRect({
	x: windowCut.left / WALL_WIDTH,
	y: windowCut.top / WALL_HEIGHT,
	width: windowCut.width / WALL_WIDTH,
	height: windowCut.height / WALL_HEIGHT,
});
/** In whole wall pixels, as the build draws it. */
const windowCutMoved = pixelRect(windowCutMovedRect, WALL_WIDTH, WALL_HEIGHT);

/**
 * Moves the window: covers its place in wall.png with plain wall
 * (ROOM_WALL_PATCH), then draws it again where ROOM_WINDOW_MOVE says,
 * fading it in over its margin. `pixels` is the whole wall, raw.
 */
async function moveWindow(
	pixels: Buffer,
	channels: Channels,
): Promise<Buffer> {
	const cut = windowCut;
	const moved = windowCutMoved;
	const piece = await sharp(pixels, {
		raw: { width: WALL_WIDTH, height: WALL_HEIGHT, channels },
	})
		.extract(cut)
		.resize(moved.width, moved.height, { fit: "fill", kernel: "lanczos3" })
		.raw()
		.toBuffer({ resolveWithObject: true });
	const out = Buffer.from(pixels);
	const patchLeft = Math.round(ROOM_WALL_PATCH.x * WALL_WIDTH);
	const patchWidth = Math.round(ROOM_WALL_PATCH.width * WALL_WIDTH);
	for (let y = cut.top; y < cut.top + cut.height; y++) {
		for (let x = cut.left; x < cut.left + cut.width; x++) {
			const from = (y * WALL_WIDTH + patchLeft + ((x - cut.left) % patchWidth)) * channels;
			pixels.copy(out, (y * WALL_WIDTH + x) * channels, from, from + channels);
		}
	}
	const feather = WINDOW_FEATHER * ROOM_WINDOW_MOVE.scale;
	const pieceChannels = piece.info.channels;
	for (let y = 0; y < moved.height; y++) {
		for (let x = 0; x < moved.width; x++) {
			const edge = Math.min(x, y, moved.width - 1 - x, moved.height - 1 - y);
			const alpha = Math.min(1, edge / feather);
			const to = ((moved.top + y) * WALL_WIDTH + moved.left + x) * channels;
			const from = (y * moved.width + x) * pieceChannels;
			for (let c = 0; c < 3; c++) {
				out[to + c] = Math.round(
					piece.data[from + c] * alpha + out[to + c] * (1 - alpha),
				);
			}
		}
	}
	return out;
}

/**
 * Deepens the floor: takes ROOM_FLOOR.deepen rows of plain wall out at
 * ROOM_FLOOR.cutAt and stretches the boards down by as many.
 */
async function deepenFloor(
	pixels: Buffer,
	channels: Channels,
): Promise<Buffer> {
	const cutAt = Math.round(ROOM_FLOOR.cutAt * WALL_HEIGHT);
	const rows = Math.round(ROOM_FLOOR.deepen * WALL_HEIGHT);
	const boards = Math.round(ROOM_FLOOR.boards * WALL_HEIGHT);
	const rowBytes = WALL_WIDTH * channels;
	const deeper = await sharp(pixels, {
		raw: { width: WALL_WIDTH, height: WALL_HEIGHT, channels },
	})
		.extract({ left: 0, top: boards, width: WALL_WIDTH, height: WALL_HEIGHT - boards })
		.resize(WALL_WIDTH, WALL_HEIGHT - boards + rows, {
			fit: "fill",
			kernel: "lanczos3",
		})
		.raw()
		.toBuffer();
	return Buffer.concat([
		pixels.subarray(0, cutAt * rowBytes),
		pixels.subarray((cutAt + rows) * rowBytes, boards * rowBytes),
		deeper,
	]);
}

/** How far the pile's shadow on the wall is moved, in whole wall pixels. */
function pileShadowOffset(): number {
	return Math.round(
		pileBox().width * WALL_WIDTH * ROOM_PILE_SHADOW.wallOffset,
	);
}

/** "rgb(r g b)" from a 0..1 multiply tint. */
function tintColour(tint: ReadonlyArray<number>): string {
	return `rgb(${tint.map((value) => Math.round(value * 255)).join(",")})`;
}

/**
 * Paints a thing's outline into `factors` as its shadow on the wall: moved
 * down and right by `offset` wall pixels, ending at the wall's row `end`
 * (the floor's line, or the back of whatever it stands on).
 */
async function castOnWall(
	factors: Buffer,
	source: string,
	trim: ReturnType<typeof pixelRect>,
	rect: ArtRect,
	offset: number,
	end: number,
): Promise<void> {
	const box = pixelRect(rect, WALL_WIDTH, WALL_HEIGHT);
	const outline = await sharp(source)
		.extract(trim)
		.resize(box.width, box.height, { fit: "fill", kernel: "lanczos3" })
		.ensureAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const { tint } = ROOM_DESK_SHADOW.wall;
	for (let y = 0; y < box.height; y++) {
		const wallY = box.top + offset + y;
		if (wallY >= end) {
			break;
		}
		for (let x = 0; x < box.width; x++) {
			const wallX = box.left + offset + x;
			const alpha = outline.data[(y * box.width + x) * outline.info.channels + outline.info.channels - 1];
			const cover = Math.min(1, alpha / SHADOW_SOLID_ALPHA);
			for (let c = 0; c < 3; c++) {
				const i = (wallY * WALL_WIDTH + wallX) * 3 + c;
				factors[i] = Math.round(factors[i] * (1 - cover * (1 - tint[c])));
			}
		}
	}
}

/**
 * The desk's, the pile's and the octocat's shadows as a multiply layer over
 * the built wall: RGB, 255 where the wall is left as it is.
 */
async function roomShadows(): Promise<Buffer> {
	const factors = Buffer.alloc(WALL_WIDTH * WALL_HEIGHT * 3, 255);
	const sizes = ROOM_SOURCE_PIXELS;
	const floorLine = Math.round((ROOM_FLOOR.line - ROOM_FLOOR.deepen) * WALL_HEIGHT);
	await castOnWall(
		factors,
		SOURCES.desk,
		pixelRect(DESK_SOURCE.box, sizes.desk.width, sizes.desk.height),
		deskBox(),
		ROOM_DESK_SHADOW.wall.offset,
		floorLine,
	);
	await castOnWall(
		factors,
		SOURCES.pile,
		pixelRect(PILE_SOURCE.box, sizes.pile.width, sizes.pile.height),
		pileBox(),
		pileShadowOffset(),
		floorLine,
	);
	// The desk hides the wall from its back edge down.
	await castOnWall(
		factors,
		SOURCES.octocat,
		pixelRect(OCTOCAT_SOURCE.box, sizes.octocat.width, sizes.octocat.height),
		octocatBox(),
		ROOM_OCTOCAT_SHADOW.wallOffset,
		Math.round(deskBox().y * WALL_HEIGHT),
	);

	// On the floor: the shade under the desk and a shadow under every foot.
	const { floor, feet } = ROOM_DESK_SHADOW;
	const point = (x: number, y: number) => {
		const at = deskPoint(x, y);
		return { x: at.x * WALL_WIDTH, y: at.y * WALL_HEIGHT };
	};
	const backY = floorLineY() * WALL_HEIGHT;
	const back = DESK_SOURCE.backFeet.x.map((x) => point(x, DESK_SOURCE.backFeet.y));
	const front = DESK_SOURCE.frontFeet.x.map((x) => point(x, DESK_SOURCE.frontFeet.y));
	const frontY = front[0].y;
	const ellipse = (at: { x: number; y: number }, width: number) =>
		`<ellipse cx="${at.x}" cy="${at.y}" rx="${width}" ry="${feet.height}" fill="${tintColour(feet.tint)}" filter="url(#feet)"/>`;

	// The same for the pile: one shade, and a shadow under each thing in it.
	const pile = pileBox();
	const pileWidth = pile.width * WALL_WIDTH;
	const { floor: pileFloor, contact } = ROOM_PILE_SHADOW;
	const pileContacts = PILE_SOURCE.contacts.map((at) => ({
		x: (pile.x + ((at.x - PILE_SOURCE.box.x) / PILE_SOURCE.box.width) * pile.width) * WALL_WIDTH,
		y: (pile.y + ((at.y - PILE_SOURCE.box.y) / PILE_SOURCE.box.height) * pile.height) * WALL_HEIGHT,
		halfWidth: (at.halfWidth / PILE_SOURCE.box.width) * pileWidth,
	}));
	const pileFloorY =
		pileContacts.reduce((sum, at) => sum + at.y, 0) / pileContacts.length;
	const pileSvg = `<ellipse cx="${pile.x * WALL_WIDTH + pileWidth * (0.5 + pileFloor.shift)}" cy="${pileFloorY}" rx="${pileWidth / 2}" ry="${pileWidth * pileFloor.height}" fill="${tintColour(floor.tint)}" filter="url(#pile-floor)"/>
${pileContacts.map((at) => `<ellipse cx="${at.x}" cy="${at.y}" rx="${at.halfWidth}" ry="${pileWidth * contact.height}" fill="${tintColour(feet.tint)}" filter="url(#pile-contact)"/>`).join("")}`;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WALL_WIDTH}" height="${WALL_HEIGHT}">
<defs>
<filter id="floor"><feGaussianBlur stdDeviation="${floor.blur}"/></filter>
<filter id="feet"><feGaussianBlur stdDeviation="${feet.blur}"/></filter>
<filter id="pile-floor" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="${pileWidth * pileFloor.blur}"/></filter>
<filter id="pile-contact" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="${pileWidth * contact.blur}"/></filter>
</defs>
<polygon points="${back[0].x + floor.shiftBack},${backY} ${back[1].x + floor.shiftBack},${backY} ${front[1].x + floor.shiftFront},${frontY} ${front[0].x + floor.shiftFront},${frontY}" fill="${tintColour(floor.tint)}" filter="url(#floor)"/>
${back.map((at) => ellipse(at, feet.back)).join("")}
${front.map((at) => ellipse(at, feet.front)).join("")}
${pileSvg}
</svg>`;
	const onFloor = await sharp(Buffer.from(svg))
		.flatten({ background: "#ffffff" })
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	for (let i = 0, j = 0; i < factors.length; i += 3, j += onFloor.info.channels) {
		for (let c = 0; c < 3; c++) {
			factors[i + c] = Math.round((factors[i + c] * onFloor.data[j + c]) / 255);
		}
	}
	return factors;
}

/**
 * The octocat's shadow on the desktop, as a picture the size of desk.webp
 * (`width` x `height`) to lay over the desk's own pixels.
 */
function octocatDeskShadow(width: number, height: number): Buffer {
	const { desk: shadow } = ROOM_OCTOCAT_SHADOW;
	const desk = deskBox();
	const stand = deskPoint(ROOM_OCTOCAT.stand.x, ROOM_OCTOCAT.stand.y);
	const perWallPixel = width / (desk.width * WALL_WIDTH);
	const base =
		(OCTOCAT_SOURCE.base.width / OCTOCAT_SOURCE.box.width) *
		octocatBox().width *
		WALL_WIDTH *
		perWallPixel;
	const x = (stand.x - desk.x) * WALL_WIDTH * perWallPixel + base * shadow.shift;
	const y = (stand.y - desk.y) * WALL_HEIGHT * perWallPixel - base * shadow.rise;
	return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<defs><filter id="soft" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="${base * shadow.blur}"/></filter></defs>
<ellipse cx="${x}" cy="${y}" rx="${(base * shadow.width) / 2}" ry="${(base * shadow.height) / 2}" fill="${shadow.colour}" fill-opacity="${shadow.opacity}" filter="url(#soft)"/>
</svg>`);
}

mkdirSync(outPath("/room/"), { recursive: true });

// Overlays ride on one fixed cell of their scene's grid. One that straddled
// a stretch band would slide off its art as the scene stretches, so the
// page does not draw it at all; this is where that is caught. The same
// goes for anything in the wall's own art that is not plain wall: the
// window, and the desk with its shadows.
if (!fixedCellFor(ROOM_GRID, movedWindowRect(flightBox()))) {
	failures.push(
		"the flight clip's box is not inside a single fixed cell of ROOM_GRID.",
	);
}
if (!fixedCellFor(ROOM_GRID, windowCutMovedRect)) {
	failures.push(
		"the moved window (with its margin) is not inside a single fixed cell of ROOM_GRID: it would stretch with the wall.",
	);
}
const desk = deskBox();
const deskWithShadow = {
	...desk,
	width: desk.width + ROOM_DESK_SHADOW.wall.offset / WALL_WIDTH,
	height: desk.height,
};
if (!fixedCellFor(ROOM_GRID, deskWithShadow)) {
	failures.push(
		"the desk (with its shadow) is not inside a single fixed cell of ROOM_GRID.",
	);
}
const pile = pileBox();
const pileReach = ROOM_PILE_SHADOW.floor;
// Its floor shade reaches past it on the right: half its width plus the
// nudge, fading out over about three blurs.
const pileWithShadow = {
	...pile,
	width: pile.width * (1 + pileReach.shift + 3 * pileReach.blur),
};
if (!fixedCellFor(ROOM_GRID, pileWithShadow)) {
	failures.push(
		"the sports pile (with its shadow) is not inside a single fixed cell of ROOM_GRID: widen its last column.",
	);
}
if (
	ROOM_PILE.bottom * WALL_HEIGHT > WALL_HEIGHT - FEET_CLEARANCE ||
	ROOM_PILE.bottom < floorLineY()
) {
	failures.push("ROOM_PILE.bottom is not on the floor's boards.");
}
const octocat = octocatBox();
const octocatOffset = ROOM_OCTOCAT_SHADOW.wallOffset;
const octocatWithShadow = {
	...octocat,
	width: octocat.width + octocatOffset / WALL_WIDTH,
	height: octocat.height + octocatOffset / WALL_HEIGHT,
};
if (!fixedCellFor(ROOM_GRID, octocatWithShadow)) {
	failures.push(
		"the octocat (with its shadow) is not inside a single fixed cell of ROOM_GRID.",
	);
}
if (
	ROOM_OCTOCAT.stand.y <= DESK_SOURCE.desktop.back ||
	ROOM_OCTOCAT.stand.y >= DESK_SOURCE.desktop.front
) {
	failures.push(
		"ROOM_OCTOCAT.stand is not on the desktop (DESK_SOURCE.desktop).",
	);
}
// The flight clip is drawn over the glass, so a shadow painted there would
// vanish while a plane is passing.
const clipOnWall = movedWindowRect(flightBox());
const glassClearance = Math.max(
	(clipOnWall.x - octocatWithShadow.x - octocatWithShadow.width) * WALL_WIDTH,
	(octocatWithShadow.x - clipOnWall.x - clipOnWall.width) * WALL_WIDTH,
	(octocatWithShadow.y - clipOnWall.y - clipOnWall.height) * WALL_HEIGHT,
);
if (glassClearance < 0) {
	failures.push(
		"the octocat or its shadow reaches over the window's glass, where the flight clip plays.",
	);
}
const windowBottom = windowCutMovedRect.y + windowCutMovedRect.height;
if (desk.y < windowBottom - (WINDOW_MARGIN * ROOM_WINDOW_MOVE.scale) / WALL_HEIGHT) {
	failures.push(
		"the desk reaches up into the window: move the window up (ROOM_WINDOW_MOVE.top) or narrow the desk (ROOM_DESK.width).",
	);
}
if (windowBottom > ROOM_FLOOR.cutAt) {
	failures.push(
		"the moved window reaches down past ROOM_FLOOR.cutAt, where the floor takes out rows of wall.",
	);
}
const frontFeet = deskPoint(0, DESK_SOURCE.frontFeet.y).y * WALL_HEIGHT;
if (frontFeet > WALL_HEIGHT - FEET_CLEARANCE) {
	failures.push(
		`the desk's front feet end at y ${frontFeet.toFixed(1)}, past the floor (it ends at ${WALL_HEIGHT}): deepen the floor (ROOM_FLOOR.deepen) or narrow the desk (ROOM_DESK.width).`,
	);
}
if (!fixedCellFor(DOOR_GRID, DOOR_LEAF)) {
	failures.push("DOOR_LEAF is not inside a single fixed cell of DOOR_GRID.");
}
const pennantsBottom = ROOM_PENNANTS.top + ROOM_PENNANTS.height;
if (pennantsBottom + ROOM_PENNANTS_SHADOW.y > octocat.y * WALL_HEIGHT) {
	failures.push("the pennants hang down to the octocat (ROOM_PENNANTS).");
}
const report: Array<[string, string]> = [];

// ---------------------------------------------------------------------------
// 1. The desk: trimmed to the desk itself and sized for the wall.
// ---------------------------------------------------------------------------

const deskSource = await sharp(SOURCES.desk)
	.ensureAlpha()
	.raw()
	.toBuffer({ resolveWithObject: true });
checkSize("desk.png", deskSource.info, ROOM_SOURCE_PIXELS.desk);
const deskTrim = pixelRect(
	DESK_SOURCE.box,
	ROOM_SOURCE_PIXELS.desk.width,
	ROOM_SOURCE_PIXELS.desk.height,
);
const deskFound = alphaBox(
	deskSource.data,
	deskSource.info.width,
	deskSource.info.height,
	deskSource.info.channels,
	DESK_ALPHA_THRESHOLD,
);
if (
	deskFound.left !== deskTrim.left ||
	deskFound.top !== deskTrim.top ||
	deskFound.width !== deskTrim.width ||
	deskFound.height !== deskTrim.height
) {
	failures.push(
		`desk.png's desk fills ${deskFound.width}x${deskFound.height} at ${deskFound.left},${deskFound.top}, but DESK_SOURCE.box says ${deskTrim.width}x${deskTrim.height} at ${deskTrim.left},${deskTrim.top}: re-measure DESK_SOURCE in src/config/room.ts.`,
	);
}
const deskOut = {
	width: Math.round(ROOM_DESK.width * WALL_WIDTH * ROOM_DESK.density),
	height: Math.round(
		(ROOM_DESK.width * WALL_WIDTH * ROOM_DESK.density * deskTrim.height) /
			deskTrim.width,
	),
};
await sharp(SOURCES.desk)
	.extract(deskTrim)
	.resize(deskOut.width, deskOut.height, { fit: "fill", kernel: "lanczos3" })
	// "atop": only where there is desk, leaving its outline as it is.
	.composite([
		{ input: octocatDeskShadow(deskOut.width, deskOut.height), blend: "atop" },
	])
	.webp({ quality: DESK_WEBP_QUALITY, alphaQuality: 100, effort: WEBP_EFFORT })
	.toFile(outPath(ROOM_ART.desk));
{
	const box = pixelRect(desk, WALL_WIDTH, WALL_HEIGHT);
	report.push([
		ROOM_ART.desk,
		`${formatKilobytes(statSync(outPath(ROOM_ART.desk)).size)} (${deskOut.width}x${deskOut.height}, drawn ${box.width}x${box.height} at ${box.left},${box.top} of the wall; front feet at y ${frontFeet.toFixed(1)})`,
	]);
}

// ---------------------------------------------------------------------------
// 2. The sports pile, the same way.
// ---------------------------------------------------------------------------

const pileSource = await sharp(SOURCES.pile)
	.ensureAlpha()
	.raw()
	.toBuffer({ resolveWithObject: true });
checkSize("sports-pile.png", pileSource.info, ROOM_SOURCE_PIXELS.pile);
const pileTrim = pixelRect(
	PILE_SOURCE.box,
	ROOM_SOURCE_PIXELS.pile.width,
	ROOM_SOURCE_PIXELS.pile.height,
);
const pileFound = alphaBox(
	pileSource.data,
	pileSource.info.width,
	pileSource.info.height,
	pileSource.info.channels,
	DESK_ALPHA_THRESHOLD,
);
if (
	pileFound.left !== pileTrim.left ||
	pileFound.top !== pileTrim.top ||
	pileFound.width !== pileTrim.width ||
	pileFound.height !== pileTrim.height
) {
	failures.push(
		`sports-pile.png's pile fills ${pileFound.width}x${pileFound.height} at ${pileFound.left},${pileFound.top}, but PILE_SOURCE.box says ${pileTrim.width}x${pileTrim.height} at ${pileTrim.left},${pileTrim.top}: re-measure PILE_SOURCE in src/config/room.ts.`,
	);
}
const pileOut = {
	width: Math.round(pile.width * WALL_WIDTH * ROOM_PILE.density),
	height: Math.round(pile.height * WALL_HEIGHT * ROOM_PILE.density),
};
await sharp(SOURCES.pile)
	.extract(pileTrim)
	.resize(pileOut.width, pileOut.height, { fit: "fill", kernel: "lanczos3" })
	.webp({ quality: PILE_WEBP_QUALITY, alphaQuality: 100, effort: WEBP_EFFORT })
	.toFile(outPath(ROOM_ART.pile));
{
	const box = pixelRect(pile, WALL_WIDTH, WALL_HEIGHT);
	report.push([
		ROOM_ART.pile,
		`${formatKilobytes(statSync(outPath(ROOM_ART.pile)).size)} (${pileOut.width}x${pileOut.height}, drawn ${box.width}x${box.height} at ${box.left},${box.top} of the wall)`,
	]);
}

// ---------------------------------------------------------------------------
// 3. The octocat, the same way.
// ---------------------------------------------------------------------------

const octocatSource = await sharp(SOURCES.octocat)
	.ensureAlpha()
	.raw()
	.toBuffer({ resolveWithObject: true });
checkSize("octocat.png", octocatSource.info, ROOM_SOURCE_PIXELS.octocat);
const octocatTrim = pixelRect(
	OCTOCAT_SOURCE.box,
	ROOM_SOURCE_PIXELS.octocat.width,
	ROOM_SOURCE_PIXELS.octocat.height,
);
const octocatFound = alphaBox(
	octocatSource.data,
	octocatSource.info.width,
	octocatSource.info.height,
	octocatSource.info.channels,
	DESK_ALPHA_THRESHOLD,
);
if (
	octocatFound.left !== octocatTrim.left ||
	octocatFound.top !== octocatTrim.top ||
	octocatFound.width !== octocatTrim.width ||
	octocatFound.height !== octocatTrim.height
) {
	failures.push(
		`octocat.png's figurine fills ${octocatFound.width}x${octocatFound.height} at ${octocatFound.left},${octocatFound.top}, but OCTOCAT_SOURCE.box says ${octocatTrim.width}x${octocatTrim.height} at ${octocatTrim.left},${octocatTrim.top}: re-measure OCTOCAT_SOURCE in src/config/room.ts.`,
	);
}
const octocatOut = {
	width: Math.round(octocat.width * WALL_WIDTH * ROOM_OCTOCAT.density),
	height: Math.round(octocat.height * WALL_HEIGHT * ROOM_OCTOCAT.density),
};
await sharp(SOURCES.octocat)
	.extract(octocatTrim)
	.resize(octocatOut.width, octocatOut.height, { fit: "fill", kernel: "lanczos3" })
	.webp({ quality: OCTOCAT_WEBP_QUALITY, alphaQuality: 100, effort: WEBP_EFFORT })
	.toFile(outPath(ROOM_ART.octocat));
report.push([
	ROOM_ART.octocat,
	`${formatKilobytes(statSync(outPath(ROOM_ART.octocat)).size)} (${octocatOut.width}x${octocatOut.height}, drawn ${(octocat.width * WALL_WIDTH).toFixed(1)}x${(octocat.height * WALL_HEIGHT).toFixed(1)} at ${(octocat.x * WALL_WIDTH).toFixed(1)},${(octocat.y * WALL_HEIGHT).toFixed(1)} of the wall; its shadow ends ${glassClearance.toFixed(1)}px from the flight clip)`,
]);

// ---------------------------------------------------------------------------
// 4. The pennants: all five in one picture.
// ---------------------------------------------------------------------------

{
	const { density, length } = ROOM_PENNANTS;
	const canvas = {
		width: Math.round(ROOM_PENNANTS.width * density),
		height: Math.round(ROOM_PENNANTS.height * density),
	};
	// Straight (not premultiplied) RGBA, each pennant laid on in turn.
	const group = Buffer.alloc(canvas.width * canvas.height * 4);
	const shadowX = Math.round(ROOM_PENNANTS_SHADOW.x * density);
	const shadowY = Math.round(ROOM_PENNANTS_SHADOW.y * density);
	const { tint } = ROOM_DESK_SHADOW.wall;
	let spill = 0;
	for (const flag of [...ROOM_PENNANTS.flags].sort((a, b) => a.layer - b.layer)) {
		const source = `${sourceDir}${flag.file}`;
		const art = await sharp(source)
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });
		if (
			art.info.width !== flag.source.width ||
			art.info.height !== flag.source.height
		) {
			failures.push(
				`${flag.file} is ${art.info.width}x${art.info.height}, but ROOM_PENNANTS says ${flag.source.width}x${flag.source.height}.`,
			);
		}
		const found = alphaBox(
			art.data,
			art.info.width,
			art.info.height,
			art.info.channels,
			DESK_ALPHA_THRESHOLD,
		);
		const { box } = flag;
		if (
			found.left !== box.left ||
			found.top !== box.top ||
			found.width !== box.width ||
			found.height !== box.height
		) {
			failures.push(
				`${flag.file}'s pennant fills ${found.width}x${found.height} at ${found.left},${found.top}, but ROOM_PENNANTS says ${box.width}x${box.height} at ${box.left},${box.top}: re-measure it in src/config/room.ts.`,
			);
		}
		// Sized first, then turned: two passes, as sharp turns before it sizes.
		const sized = await sharp(source)
			.extract(box)
			.resize(Math.round(length * density), Math.round((length * density * box.height) / box.width), {
				fit: "fill",
				kernel: "lanczos3",
			})
			.png()
			.toBuffer();
		const turned = await sharp(sized)
			.rotate(flag.tilt, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
			.raw()
			.toBuffer({ resolveWithObject: true });
		const left = Math.round(flag.x * density - turned.info.width / 2);
		const top = Math.round(flag.y * density - turned.info.height / 2);
		const alphaAt = (x: number, y: number) =>
			x < 0 || y < 0 || x >= turned.info.width || y >= turned.info.height
				? 0
				: turned.data[(y * turned.info.width + x) * 4 + 3];
		for (let y = 0; y < turned.info.height; y++) {
			for (let x = 0; x < turned.info.width; x++) {
				const outside =
					left + x < 0 || top + y < 0 || left + x >= canvas.width || top + y >= canvas.height;
				if (outside && alphaAt(x, y) > DESK_ALPHA_THRESHOLD) {
					spill = Math.max(spill, -left - x, -top - y, left + x - canvas.width + 1, top + y - canvas.height + 1);
				}
			}
		}
		for (let y = 0; y < canvas.height; y++) {
			for (let x = 0; x < canvas.width; x++) {
				const to = (y * canvas.width + x) * 4;
				// Its shadow, on the pennants already there.
				const shade = Math.min(
					1,
					alphaAt(x - left - shadowX, y - top - shadowY) / SHADOW_SOLID_ALPHA,
				);
				if (shade > 0) {
					for (let c = 0; c < 3; c++) {
						group[to + c] = Math.round(group[to + c] * (1 - shade * (1 - tint[c])));
					}
				}
				// Then the pennant itself.
				const over = alphaAt(x - left, y - top) / 255;
				if (over > 0) {
					const from = ((y - top) * turned.info.width + (x - left)) * 4;
					const under = (group[to + 3] / 255) * (1 - over);
					for (let c = 0; c < 3; c++) {
						group[to + c] = Math.round(
							(turned.data[from + c] * over + group[to + c] * under) / (over + under),
						);
					}
					group[to + 3] = Math.round((over + under) * 255);
				}
			}
		}
	}
	if (spill > 0) {
		failures.push(
			`the pennants reach ${(spill / density).toFixed(1)} wall pixels outside their picture: ROOM_PENNANTS.width and height are too small.`,
		);
	}
	await sharp(group, { raw: { ...canvas, channels: 4 } })
		.webp({ quality: PENNANTS_WEBP_QUALITY, alphaQuality: 100, effort: WEBP_EFFORT })
		.toFile(outPath(ROOM_ART.pennants));
	const { colour, opacity } = ROOM_PENNANTS_SHADOW;
	const shadow = Buffer.alloc(group.length);
	for (let i = 0; i < group.length; i += 4) {
		const cover = Math.min(1, group[i + 3] / SHADOW_SOLID_ALPHA);
		shadow.set([colour.r, colour.g, colour.b, Math.round(cover * opacity * 255)], i);
	}
	await sharp(shadow, { raw: { ...canvas, channels: 4 } })
		.webp({ lossless: true, effort: WEBP_EFFORT })
		.toFile(outPath(ROOM_ART.pennantsShadow));
	report.push([
		ROOM_ART.pennantsShadow,
		formatKilobytes(statSync(outPath(ROOM_ART.pennantsShadow)).size),
	]);
	report.push([
		ROOM_ART.pennants,
		`${formatKilobytes(statSync(outPath(ROOM_ART.pennants)).size)} (${canvas.width}x${canvas.height}, drawn ${ROOM_PENNANTS.width}x${ROOM_PENNANTS.height} from y ${ROOM_PENNANTS.top} of the wall)`,
	]);
}

// ---------------------------------------------------------------------------
// 5. The wall.
// ---------------------------------------------------------------------------

const wall = sharp(SOURCES.wall);
const wallMeta = await wall.metadata();
checkSize("wall.png", wallMeta, ROOM_SOURCE_PIXELS.wall);

// The glass, in the still's pixels (the config's fractions are exact
// pixels of it), and the same with the cleanup's context round it.
const glass = {
	left: Math.round(ROOM_WINDOW_GLASS.x * ROOM_SOURCE_PIXELS.wall.width),
	top: Math.round(ROOM_WINDOW_GLASS.y * ROOM_SOURCE_PIXELS.wall.height),
	width: Math.round(ROOM_WINDOW_GLASS.width * ROOM_SOURCE_PIXELS.wall.width),
	height: Math.round(ROOM_WINDOW_GLASS.height * ROOM_SOURCE_PIXELS.wall.height),
};
let cleanGlass: Buffer | undefined;
if (hasFfmpeg) {
	const context = await sharp(SOURCES.wall)
		.removeAlpha()
		.extract({
			left: glass.left - CLEANUP_CONTEXT,
			top: glass.top - CLEANUP_CONTEXT,
			width: glass.width + 2 * CLEANUP_CONTEXT,
			height: glass.height + 2 * CLEANUP_CONTEXT,
		})
		.png()
		.toBuffer();
	// Through YUV like the video, so the filters see the same planes they see
	// in the clip, but 4:4:4: the still keeps its full colour resolution.
	cleanGlass = ffmpeg(
		[
			"-f",
			"png_pipe",
			"-i",
			"pipe:0",
			"-vf",
			`format=yuv444p,${cleanupFilter(glass.width, glass.height)},format=rgb24`,
			"-f",
			"image2pipe",
			"-c:v",
			"png",
			"pipe:1",
		],
		context,
	);
	const cleaned = await sharp(SOURCES.wall)
		.removeAlpha()
		.composite([{ input: cleanGlass, left: glass.left, top: glass.top }])
		.raw()
		.toBuffer({ resolveWithObject: true });
	const channels = cleaned.info.channels;
	let pixels = await moveWindow(cleaned.data, channels);
	pixels = await deepenFloor(pixels, channels);
	const shadows = await roomShadows();
	for (let i = 0, j = 0; j < shadows.length; i += channels, j += 3) {
		for (let c = 0; c < 3; c++) {
			pixels[i + c] = Math.round((pixels[i + c] * shadows[j + c]) / 255);
		}
	}
	await sharp(pixels, {
		raw: { width: WALL_WIDTH, height: WALL_HEIGHT, channels },
	})
		.removeAlpha()
		.webp({ quality: WALL_WEBP_QUALITY, effort: WEBP_EFFORT })
		.toFile(outPath(ROOM_ART.wall));
	report.push([
		ROOM_ART.wall,
		`${formatKilobytes(statSync(outPath(ROOM_ART.wall)).size)} (window cleaned: ${ROOM_WINDOW_CLEANUP || "none"}; moved to ${Math.round(ROOM_WINDOW_MOVE.scale * 100)}% at y ${Math.round(ROOM_WINDOW_MOVE.top * WALL_HEIGHT)}; floor ${Math.round(ROOM_FLOOR.deepen * WALL_HEIGHT)}px deeper; desk, pile and octocat shadows)`,
	]);

	// The page lays the clip where movedWindowRect puts the glass; the wall
	// has it where the rounded resize above put it.
	const scaleX = windowCutMoved.width / windowCut.width;
	const scaleY = windowCutMoved.height / windowCut.height;
	const drawn = {
		left: windowCutMoved.left + (glass.left - windowCut.left) * scaleX,
		top: windowCutMoved.top + (glass.top - windowCut.top) * scaleY,
		right:
			windowCutMoved.left + (glass.left + glass.width - windowCut.left) * scaleX,
		bottom:
			windowCutMoved.top + (glass.top + glass.height - windowCut.top) * scaleY,
	};
	const exact = movedWindowRect(ROOM_WINDOW_GLASS);
	const placement = Math.max(
		Math.abs(drawn.left - exact.x * WALL_WIDTH),
		Math.abs(drawn.top - exact.y * WALL_HEIGHT),
		Math.abs(drawn.right - (exact.x + exact.width) * WALL_WIDTH),
		Math.abs(drawn.bottom - (exact.y + exact.height) * WALL_HEIGHT),
	);
	report.push([
		"glass on the wall",
		`${(exact.width * WALL_WIDTH).toFixed(1)}x${(exact.height * WALL_HEIGHT).toFixed(1)} at ${(exact.x * WALL_WIDTH).toFixed(1)},${(exact.y * WALL_HEIGHT).toFixed(1)}; drawn within ${placement.toFixed(2)}px of that`,
	]);
	if (placement > GLASS_PLACEMENT_TOLERANCE) {
		failures.push(
			`the moved glass is drawn ${placement.toFixed(2)}px from where the page lays the clip (limit ${GLASS_PLACEMENT_TOLERANCE}).`,
		);
	}
}

// ---------------------------------------------------------------------------
// 6. The door: the leaf on its own, and the rest with a hole where it was.
// ---------------------------------------------------------------------------

const door = await sharp(SOURCES.door)
	.ensureAlpha()
	.raw()
	.toBuffer({ resolveWithObject: true });
checkSize("door.png", door.info, ROOM_SOURCE_PIXELS.door);
const doorWidth = door.info.width;
const doorHeight = door.info.height;
const leaf = {
	left: Math.round(DOOR_LEAF.x * doorWidth),
	top: Math.round(DOOR_LEAF.y * doorHeight),
	width: Math.round(DOOR_LEAF.width * doorWidth),
	height: Math.round(DOOR_LEAF.height * doorHeight),
};

await sharp(SOURCES.door)
	.extract(leaf)
	.removeAlpha()
	.webp({ quality: DOOR_WEBP_QUALITY, effort: WEBP_EFFORT })
	.toFile(outPath(ROOM_ART.doorLeaf));

const holed = Buffer.from(door.data);
const channels = door.info.channels;
for (
	let y = leaf.top + DOOR_HOLE_INSET;
	y < leaf.top + leaf.height - DOOR_HOLE_INSET;
	y++
) {
	for (
		let x = leaf.left + DOOR_HOLE_INSET;
		x < leaf.left + leaf.width - DOOR_HOLE_INSET;
		x++
	) {
		holed[(y * doorWidth + x) * channels + 3] = 0;
	}
}
await sharp(holed, { raw: { width: doorWidth, height: doorHeight, channels } })
	.webp({
		quality: DOOR_WEBP_QUALITY,
		alphaQuality: DOOR_ALPHA_QUALITY,
		effort: WEBP_EFFORT,
	})
	.toFile(outPath(ROOM_ART.door));
report.push([ROOM_ART.door, formatKilobytes(statSync(outPath(ROOM_ART.door)).size)]);
report.push([
	ROOM_ART.doorLeaf,
	`${formatKilobytes(statSync(outPath(ROOM_ART.doorLeaf)).size)} (${leaf.width}x${leaf.height} at ${leaf.left},${leaf.top})`,
]);

// ---------------------------------------------------------------------------
// 7. The flight.
// ---------------------------------------------------------------------------

if (failures.length === 0) {
	const probe = execFileSync("ffprobe", [
		"-v",
		"error",
		"-select_streams",
		"v:0",
		"-show_entries",
		"stream=width,height",
		"-of",
		"csv=p=0",
		SOURCES.flight,
	])
		.toString()
		.trim()
		.split(",")
		.map(Number);
	const video = { width: probe[0], height: probe[1] };
	checkSize("Window-Flight.mp4", video, ROOM_SOURCE_PIXELS.flight);

	// The clip is placed on the wall by the same fractions it was cut with,
	// which is only right if the video and the still share their framing.
	const frame = ffmpeg([
		"-i",
		SOURCES.flight,
		"-frames:v",
		"1",
		"-f",
		"rawvideo",
		"-pix_fmt",
		"rgb24",
		"pipe:1",
	]);
	const wallPixels = await sharp(SOURCES.wall)
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const wallSky = skyBox(
		wallPixels.data,
		wallPixels.info.width,
		wallPixels.info.height,
		wallPixels.info.channels,
	);
	const videoSky = skyBox(frame, video.width, video.height, 3);
	const drift = Math.max(
		Math.abs(wallSky.left - videoSky.left),
		Math.abs(wallSky.top - videoSky.top),
		Math.abs(wallSky.right - videoSky.right),
		Math.abs(wallSky.bottom - videoSky.bottom),
	);
	if (drift > ALIGN_TOLERANCE) {
		failures.push(
			`the video's window is ${(drift * 100).toFixed(2)}% of the frame away from the wall's; they must share their framing.`,
		);
	}
	const glassLeft = ROOM_WINDOW_GLASS.x;
	const glassRight = ROOM_WINDOW_GLASS.x + ROOM_WINDOW_GLASS.width;
	if (wallSky.left < glassLeft - 0.002 || wallSky.right > glassRight + 0.002) {
		failures.push(
			"the sky reaches outside ROOM_WINDOW_GLASS: re-measure the glass in src/config/room.ts.",
		);
	}

	// Cut with the cleanup's context round it (even numbers, for 4:2:0),
	// cleaned, then cut to the clip.
	const crop = flightCrop();
	const filter = `crop=${crop.width + 2 * CLEANUP_CONTEXT}:${crop.height + 2 * CLEANUP_CONTEXT}:${crop.x - CLEANUP_CONTEXT}:${crop.y - CLEANUP_CONTEXT},${cleanupFilter(crop.width, crop.height)}`;
	const mp4 = outPath(ROOM_ART.flight);
	ffmpeg([
		"-y",
		"-i",
		SOURCES.flight,
		"-vf",
		filter,
		"-an",
		"-c:v",
		"libx264",
		"-preset",
		"veryslow",
		"-tune",
		"animation",
		"-crf",
		String(H264_CRF),
		"-pix_fmt",
		"yuv420p",
		"-profile:v",
		"high",
		"-movflags",
		"+faststart",
		mp4,
	]);
	const box = flightBox();
	report.push([
		ROOM_ART.flight,
		`${formatKilobytes(statSync(mp4).size)} (${crop.width}x${crop.height} at ${crop.x},${crop.y})`,
	]);

	// A flight fades in over the still, so the clip's first frame must look
	// like the still's cleaned glass. Compared at wall.png's size, before the
	// window is moved (the page shrinks the clip by as much as the build
	// shrinks the window), a few pixels in from the glass's edge (the clip
	// and the glass are cut on different pixel grids, which only shows along
	// the outline).
	let match = Number.NaN;
	if (cleanGlass) {
		const inset = 6;
		const firstFrame = ffmpeg([
			"-i",
			mp4,
			"-frames:v",
			"1",
			"-f",
			"image2pipe",
			"-c:v",
			"png",
			"pipe:1",
		]);
		const wallWidth = ROOM_SOURCE_PIXELS.wall.width;
		const wallHeight = ROOM_SOURCE_PIXELS.wall.height;
		const onWall = {
			width: Math.round(box.width * wallWidth),
			height: Math.round(box.height * wallHeight),
		};
		const region = {
			left: glass.left - Math.round(box.x * wallWidth) + inset,
			top: glass.top - Math.round(box.y * wallHeight) + inset,
			width: glass.width - 2 * inset,
			height: glass.height - 2 * inset,
		};
		const fromClip = await sharp(firstFrame)
			.resize(onWall.width, onWall.height, { fit: "fill" })
			.extract(region)
			.removeAlpha()
			.raw()
			.toBuffer();
		const fromStill = await sharp(cleanGlass)
			.extract({ ...region, left: inset, top: inset })
			.removeAlpha()
			.raw()
			.toBuffer();
		match = meanDifference(fromClip, fromStill);
		if (!(match <= MATCH_TOLERANCE)) {
			failures.push(
				`the clip's first frame differs from the still's window by ${match.toFixed(2)} levels on average (limit ${MATCH_TOLERANCE}): a flight would visibly change the view as it fades in.`,
			);
		}
	}
	const placed = movedWindowRect(box);
	report.push([
		"clip on the wall",
		`x ${placed.x.toFixed(4)} y ${placed.y.toFixed(4)} w ${placed.width.toFixed(4)} h ${placed.height.toFixed(4)}; video/still window drift ${(drift * 100).toFixed(3)}%; first frame vs still ${match.toFixed(2)} levels`,
	]);
}

// ---------------------------------------------------------------------------
// Report.
// ---------------------------------------------------------------------------

const width = Math.max(...report.map(([name]) => name.length));
for (const [name, value] of report) {
	console.log(`${name.padEnd(width)}  ${value}`);
}
if (failures.length > 0) {
	console.error(`\n${failures.map((failure) => `FAIL: ${failure}`).join("\n")}`);
	process.exitCode = 1;
}
