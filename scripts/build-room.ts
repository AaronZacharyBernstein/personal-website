/**
 * Build-time tool: turns the room's sources in assets/room-src/ into what
 * the site serves from public/room/. Never imported by the app.
 *
 *   npm run build-room
 *
 *   wall.png           -> wall.webp, the view through the window cleaned
 *                         up (ROOM_WINDOW_CLEANUP)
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
import sharp from "sharp";
import {
	DOOR_GRID,
	DOOR_HOLE_INSET,
	DOOR_LEAF,
	fixedCellFor,
	flightBox,
	flightCrop,
	ROOM_ART,
	ROOM_GRID,
	ROOM_SOURCE_PIXELS,
	ROOM_WINDOW_CLEANUP,
	ROOM_WINDOW_GLASS,
} from "../src/config/room";

const sourceDir = fileURLToPath(
	new URL("../assets/room-src/", import.meta.url),
);
const outDir = fileURLToPath(new URL("../public/", import.meta.url));

const SOURCES = {
	wall: `${sourceDir}wall.png`,
	door: `${sourceDir}door.png`,
	flight: `${sourceDir}Window-Flight.mp4`,
};

/**
 * Nearly all of the wall's bytes are paper grain, which hides compression
 * well; the door is mostly wood grain. 0..100.
 */
const WALL_WEBP_QUALITY = 85;
const DOOR_WEBP_QUALITY = 88;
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

mkdirSync(outPath("/room/"), { recursive: true });

// Overlays ride on one fixed cell of their scene's grid. One that straddled
// a stretch band would slide off its art as the scene stretches, so the
// page does not draw it at all; this is where that is caught.
if (!fixedCellFor(ROOM_GRID, flightBox())) {
	failures.push(
		"the flight clip's box is not inside a single fixed cell of ROOM_GRID.",
	);
}
if (!fixedCellFor(DOOR_GRID, DOOR_LEAF)) {
	failures.push("DOOR_LEAF is not inside a single fixed cell of DOOR_GRID.");
}
const report: Array<[string, string]> = [];

// ---------------------------------------------------------------------------
// 1. The wall.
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
	await sharp(SOURCES.wall)
		.removeAlpha()
		.composite([{ input: cleanGlass, left: glass.left, top: glass.top }])
		.webp({ quality: WALL_WEBP_QUALITY, effort: WEBP_EFFORT })
		.toFile(outPath(ROOM_ART.wall));
	report.push([
		ROOM_ART.wall,
		`${formatKilobytes(statSync(outPath(ROOM_ART.wall)).size)} (window cleaned: ${ROOM_WINDOW_CLEANUP || "none"})`,
	]);
}

// ---------------------------------------------------------------------------
// 2. The door: the leaf on its own, and the rest with a hole where it was.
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
// 3. The flight.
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
	// like the still's cleaned glass. Compared at the still's size, a few
	// pixels in from the glass's edge (the clip and the glass are cut on
	// different pixel grids, which only shows along the outline).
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
	report.push([
		"clip on the wall",
		`x ${box.x.toFixed(4)} y ${box.y.toFixed(4)} w ${box.width.toFixed(4)} h ${box.height.toFixed(4)}; video/still window drift ${(drift * 100).toFixed(3)}%; first frame vs still ${match.toFixed(2)} levels`,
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
