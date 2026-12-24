import type { CSSProperties } from "react";
import {
	BUS_LANE,
	BUS_RUN_UP,
	ROAD,
	ROUTE_VIEW,
	roadPath,
	SIGN,
	stopPoint,
} from "#/config/bus-route";
import { SCHOOLS, type School, schoolLogo } from "#/content/schools";

const LAST_STOP = SCHOOLS.length - 1;
const ROAD_LINE = roadPath(-ROAD.extra, LAST_STOP + ROAD.extra);
const PARKED = stopPoint(LAST_STOP);
const BUS_STYLE = {
	"--drive": `path("${roadPath(-BUS_RUN_UP, LAST_STOP)}")`,
} as CSSProperties;

function years({ from, to }: School): string {
	return `${from} - ${to}`;
}

/**
 * A school's sign: a board on a pole at the road's far edge. The pole runs on
 * to the middle of the road, which is drawn over its foot.
 */
function Sign({ school, stop }: { school: School; stop: number }) {
	const { x, y } = stopPoint(stop);
	const top = y - SIGN.rise;
	const left = x - SIGN.width / 2;
	const bottom = top + SIGN.height;
	const lines = school.name.length;
	// The name's first line, then what follows its last.
	const name = top + (lines === 1 ? 206 : 192);
	const after = name + (lines - 1) * 24;
	return (
		<g>
			<rect
				className="bus-route-pole"
				x={x - 6}
				y={bottom - 4}
				width={12}
				height={y - bottom + 4}
			/>
			<rect
				className="bus-route-shade"
				x={left + 6}
				y={top + 7}
				width={SIGN.width}
				height={SIGN.height}
				rx={12}
			/>
			<rect
				className="bus-route-board"
				x={left}
				y={top}
				width={SIGN.width}
				height={SIGN.height}
				rx={12}
			/>
			<image
				href={schoolLogo(school.key)}
				x={x - SIGN.logo.width / 2}
				y={top + SIGN.logo.top}
				width={SIGN.logo.width}
				height={SIGN.logo.height}
			/>
			{school.name.map((line, index) => (
				<text key={line} className="bus-route-name" x={x} y={name + index * 24}>
					{line}
				</text>
			))}
			<text className="bus-route-grades" x={x} y={after + 28}>
				{school.grades}
			</text>
			<text className="bus-route-years" x={x} y={after + 51}>
				{years(school)}
			</text>
		</g>
	);
}

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
	return (
		<path
			className="bus-route-cloud"
			transform={`translate(${x} ${y}) scale(${scale})`}
			d="M8 58C-14 56-12 28 12 28 10 4 44-4 54 14 66-12 108-6 108 20 134 16 142 50 118 58Z"
		/>
	);
}

function Wheel({ x }: { x: number }) {
	return (
		<g transform={`translate(${x} -15)`}>
			<circle className="bus-tyre" r={16} />
			<g className="bus-hub">
				<circle r={7} />
				<path d="M0-7V7M-7 0H7" />
			</g>
		</g>
	);
}

/**
 * The bus, facing right, drawn round the point on the road under its middle.
 * The attribute parks it at the last school; where motion is welcome the
 * stylesheet drives it there instead, along --drive.
 */
function Bus() {
	return (
		<g
			className="bus"
			style={BUS_STYLE}
			transform={`translate(${PARKED.x} ${PARKED.y})`}
		>
			<g transform={`translate(0 ${BUS_LANE})`}>
				<ellipse className="bus-shade" cy={2} rx={88} ry={7} />
				<path
					className="bus-body"
					d="M-84-18V-74Q-84-86-72-86H36Q46-86 48-76L52-52H74Q86-50 86-38V-18Z"
				/>
				<path className="bus-stripes" d="M-84-34H86M-84-42H52" />
				{[-76, -52, -28, -4].map((x) => (
					<rect
						key={x}
						className="bus-glass"
						x={x}
						y={-76}
						width={19}
						height={19}
						rx={3}
					/>
				))}
				<path className="bus-glass" d="M22-76H36L41-54H22Z" />
				<rect
					className="bus-headlight"
					x={80}
					y={-32}
					width={9}
					height={9}
					rx={2}
				/>
				<path className="bus-lights" d="M-64-89h16M12-89h16" />
				<Wheel x={-50} />
				<Wheel x={54} />
			</g>
		</g>
	);
}

/**
 * The timeline: a school bus drives past a stop for every school, first to
 * last, and parks at the one Aaron is at. It drives once each time the
 * window opens; with reduced motion it is simply parked there.
 */
export function BusRoute() {
	return (
		<div className="bus-route">
			<div className="bus-route-scene">
				{/* The drawing says the same to the eye. */}
				<ol className="sr-only">
					{SCHOOLS.map((school) => (
						<li key={school.key}>
							{school.name.join(" ")}, {school.grades}, {years(school)}
						</li>
					))}
				</ol>
				<svg
					viewBox={`0 0 ${ROUTE_VIEW.width} ${ROUTE_VIEW.height}`}
					aria-hidden="true"
				>
					<Cloud x={236} y={14} scale={0.62} />
					<Cloud x={1085} y={22} scale={0.55} />
					<path
						className="bus-route-hills"
						d="M-900 372C-600 300-300 330-60 356 160 300 380 316 560 352 760 296 1010 300 1180 350 1360 312 1700 300 2300 360V1200H-900Z"
					/>
					<path
						className="bus-route-field"
						d="M-900 420C-500 380-200 440 120 408 420 372 660 430 900 404 1160 376 1400 430 2300 400V1200H-900Z"
					/>
					{SCHOOLS.map((school, index) => (
						<Sign key={school.key} school={school} stop={index} />
					))}
					<path
						className="bus-route-road-edge"
						d={ROAD_LINE}
						strokeWidth={ROAD.width + 2 * ROAD.edge}
					/>
					<path
						className="bus-route-road"
						d={ROAD_LINE}
						strokeWidth={ROAD.width}
					/>
					<path className="bus-route-dashes" d={ROAD_LINE} />
					<Bus />
				</svg>
			</div>
		</div>
	);
}
