import {
	LEAGUE_POINTS,
	MAP_LAND,
	MAP_STATE_LINES,
	type MapPoint,
} from "#/config/stadium-map.gen";
import {
	gamesAt,
	LEAGUE_OF,
	MARCH_MADNESS,
	type MapTab,
} from "#/content/games";
import { teamLogo, teamName } from "#/content/teams";

/** Marker radii, in the map's own units. */
const VISITED_RADIUS = 20;
const UNVISITED_RADIUS = 15;
/** A logo's side against its marker's radius. */
const LOGO_SCALE = 1.36;
/** Where the row of Canadian teams starts, and the gap between them. */
const CANADA = { x: 700, y: 14, gap: 38 };

/** Schools whose stadium was visited; March Madness has a pin per city. */
const COLLEGE_POINTS: ReadonlyArray<MapPoint> = [
	{ team: "ncaa-psu", x: 805, y: 227.3 },
	{ team: "ncaa-osu", x: 720.9, y: 260 },
	{ team: MARCH_MADNESS, x: 27, y: 268 },
	{ team: MARCH_MADNESS, x: 63, y: 241 },
];

export function pointsOf(tab: MapTab): ReadonlyArray<MapPoint> {
	return tab === "college" ? COLLEGE_POINTS : LEAGUE_POINTS[LEAGUE_OF[tab]];
}

/** The tab's teams, once each, in checklist order. */
export function teamsOf(tab: MapTab): string[] {
	return [...new Set(pointsOf(tab).map((point) => point.team))];
}

/**
 * The lower 48 with a marker per team: gray until a game has been seen at
 * its home. Pointer-only, so aria-hidden: the checklist beside it is the
 * same set of teams as real buttons.
 */
export function StadiumMap({
	tab,
	selected,
	onSelect,
}: {
	tab: MapTab;
	selected?: string;
	onSelect?: (team: string) => void;
}) {
	let canadians = 0;
	const markers = pointsOf(tab)
		.map((point) => ({
			team: point.team,
			visited: gamesAt(point.team).length > 0,
			...(point.canada
				? { x: CANADA.x + CANADA.gap * canadians++, y: CANADA.y }
				: { x: point.x, y: point.y }),
		}))
		// Visited last, so they draw over any gray neighbour.
		.sort((a, b) => Number(a.visited) - Number(b.visited));

	return (
		<svg viewBox="8 -6 960 622" className="games-map" aria-hidden="true">
			<path className="games-map-land" d={MAP_LAND} />
			<path className="games-map-lines" d={MAP_STATE_LINES} />
			{canadians > 0 ? (
				<text x={CANADA.x - 28} y={CANADA.y + 4} textAnchor="end">
					CANADA
				</text>
			) : null}
			{markers.map(({ team, visited, x, y }) => {
				const radius = visited ? VISITED_RADIUS : UNVISITED_RADIUS;
				const side = radius * LOGO_SCALE;
				return (
					// biome-ignore lint/a11y/noStaticElementInteractions: see above, the checklist is the accessible control
					<g
						key={`${team}-${x}`}
						className="games-marker"
						data-visited={visited || undefined}
						data-selected={(onSelect && selected === team) || undefined}
						onClick={onSelect ? () => onSelect(team) : undefined}
					>
						{onSelect ? <title>{teamName(team)}</title> : null}
						<circle cx={x} cy={y} r={radius} />
						<image
							href={teamLogo(team)}
							x={x - side / 2}
							y={y - side / 2}
							width={side}
							height={side}
						/>
					</g>
				);
			})}
		</svg>
	);
}
