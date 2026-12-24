/**
 * The bus route in the education window (components/education/): a road
 * that rises and dips past one stop per school. All in the drawing's own
 * units, which the window scales to fit. The bus's timing is in
 * education.css, with its keyframes.
 */
export const ROUTE_VIEW = { width: 1400, height: 600 } as const;

/**
 * The road's centre line. Stops alternate between the top of a rise and the
 * bottom of a dip, where the road is level, so the bus stands level too.
 */
export const ROAD = {
	firstStop: 140,
	stopGap: 280,
	rise: 452,
	dip: 512,
	/**
	 * How far the curve runs level either side of a stop (its handles).
	 * Longer makes the slopes between stops steeper, and the bus tilt more:
	 * 18 degrees at 90, 23 at 140.
	 */
	level: 90,
	width: 70,
	/** The outline on each side. */
	edge: 4,
	/** Stops' worth of road past the drawing's edges, for very wide windows. */
	extra: 3,
} as const;

/** The sign at each stop: a board on a pole at the road's far edge. */
export const SIGN = {
	width: 258,
	height: 292,
	/** From the road's centre line up to the board's top edge. */
	rise: 392,
	logo: { width: 164, height: 148, top: 16 },
} as const;

/**
 * How many stops' worth of road the bus drives before the first school. It
 * starts out of view there. The keyframes in education.css count on it.
 */
export const BUS_RUN_UP = 2;

/** How far below the road's centre line the wheels are: its near lane. */
export const BUS_LANE = 16;

/** Where the road is level at a stop. Stops before the first count down. */
export function stopPoint(index: number): { x: number; y: number } {
	return {
		x: ROAD.firstStop + index * ROAD.stopGap,
		y: index % 2 === 0 ? ROAD.rise : ROAD.dip,
	};
}

/**
 * The road's centre line between two stops, as an SVG path. Every stretch
 * from one stop to the next is the same curve or its mirror image, so all
 * are equally long: the stops are evenly spaced along it.
 */
export function roadPath(first: number, last: number): string {
	const start = stopPoint(first);
	let path = `M${start.x} ${start.y}`;
	for (let index = first + 1; index <= last; index++) {
		const from = stopPoint(index - 1);
		const to = stopPoint(index);
		path += ` C${from.x + ROAD.level} ${from.y} ${to.x - ROAD.level} ${to.y} ${to.x} ${to.y}`;
	}
	return path;
}
