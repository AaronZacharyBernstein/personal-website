/**
 * Every game Aaron has been to. Add one by adding a line to GAMES: records,
 * columns, the map and the checklists are all worked out from this list.
 */

export type Sport = "football" | "basketball" | "hockey" | "baseball";

/** The map's tabs: the four pro leagues, then college. */
export type MapTab = Sport | "college";

export const MAP_TABS: ReadonlyArray<{
	id: MapTab;
	label: string;
	/** The team selected when the tab opens. */
	home: string;
}> = [
	{ id: "football", label: "Football", home: "nfl-sf" },
	{ id: "basketball", label: "Basketball", home: "nba-sac" },
	{ id: "hockey", label: "Hockey", home: "nhl-sj" },
	{ id: "baseball", label: "Baseball", home: "mlb-sf" },
	{ id: "college", label: "College", home: "ncaa-psu" },
];

export const LEAGUE_OF = {
	football: "nfl",
	basketball: "nba",
	hockey: "nhl",
	baseball: "mlb",
} as const satisfies Record<Sport, string>;

/** The four March Madness games belong to this logo, not to any school. */
export const MARCH_MADNESS = "ncaa-mm";

/** The My teams columns, in order. */
export const MY_TEAMS: ReadonlyArray<{
	key: string;
	name: string;
	pin: string;
	color: string;
}> = [
	{
		key: "nfl-sf",
		name: "49ers",
		pin: "/images/pin-49ers.webp",
		color: "#aa0000",
	},
	{
		key: "nba-sac",
		name: "Kings",
		pin: "/images/pin-kings.webp",
		color: "#5a2d81",
	},
	{
		key: "nhl-sj",
		name: "Sharks",
		pin: "/images/pin-sharks.webp",
		color: "#006d75",
	},
	{
		key: "mlb-sf",
		name: "Giants",
		pin: "/images/pin-giants.webp",
		color: "#d9480f",
	},
	{
		key: "ncaa-psu",
		name: "Penn State",
		pin: "/images/pin-pennstate.webp",
		color: "#041e42",
	},
];

export interface Game {
	/** Local date, YYYY-MM-DD. */
	date: string;
	sport: Sport;
	away: string;
	awayScore: number;
	home: string;
	homeScore: number;
	/** The stadium's name on the day, and its city. */
	venue: string;
	city: string;
	/** A detail worth keeping on record; not shown anywhere. */
	note?: string;
	/** Neutral-site tournament game: credited to MARCH_MADNESS only. */
	marchMadness?: true;
}

const LEVIS = ["Levi's Stadium", "Santa Clara"] as const;
const SAP = ["SAP Center", "San Jose"] as const;
const ORACLE = ["Oracle Park", "San Francisco"] as const;
const COLISEUM = ["Oakland Coliseum", "Oakland"] as const;
const GOLDEN_1 = ["Golden 1 Center", "Sacramento"] as const;
const CHASE = ["Chase Center", "San Francisco"] as const;
const WELLS_FARGO = ["Wells Fargo Center", "Philadelphia"] as const;
const CITIZENS_BANK = ["Citizens Bank Park", "Philadelphia"] as const;
const BEAVER = ["Beaver Stadium", "University Park"] as const;
const JORDAN = ["Bryce Jordan Center", "University Park"] as const;

function game(
	date: string,
	sport: Sport,
	[away, awayScore]: readonly [string, number],
	[home, homeScore]: readonly [string, number],
	[venue, city]: readonly [string, string],
	note?: string,
): Game {
	return {
		date,
		sport,
		away,
		awayScore,
		home,
		homeScore,
		venue,
		city,
		note,
	};
}

// biome-ignore format: one game per line reads as the list it is
export const GAMES: ReadonlyArray<Game> = ([
	// NFL
	game("2012-10-07", "football", ["nfl-buf", 3], ["nfl-sf", 45], ["Candlestick Park", "San Francisco"]),
	game("2022-08-12", "football", ["nfl-gb", 21], ["nfl-sf", 28], LEVIS, "Preseason"),
	game("2022-10-31", "football", ["nfl-cin", 13], ["nfl-cle", 32], ["FirstEnergy Stadium", "Cleveland"]),
	game("2023-01-22", "football", ["nfl-dal", 12], ["nfl-sf", 19], LEVIS, "NFC Divisional"),
	game("2023-11-13", "football", ["nfl-den", 24], ["nfl-buf", 22], ["Highmark Stadium", "Orchard Park"]),
	game("2025-08-09", "football", ["nfl-den", 30], ["nfl-sf", 9], LEVIS, "Preseason"),
	// NBA
	game("2023-03-25", "basketball", ["nba-utah", 113], ["nba-sac", 121], GOLDEN_1),
	game("2025-12-07", "basketball", ["nba-lal", 112], ["nba-phi", 108], ["Xfinity Mobile Arena", "Philadelphia"]),
	// NHL
	game("2012-03-03", "hockey", ["nhl-stl", 3], ["nhl-sj", 1], SAP),
	game("2014-12-30", "hockey", ["nhl-van", 3], ["nhl-sj", 1], SAP),
	game("2023-03-30", "hockey", ["nhl-vgk", 3], ["nhl-sj", 4], SAP, "Overtime"),
	game("2024-03-07", "hockey", ["nhl-wsh", 6], ["nhl-pit", 0], ["PPG Paints Arena", "Pittsburgh"]),
	game("2025-01-07", "hockey", ["nhl-vgk", 4], ["nhl-sj", 2], SAP),
	game("2025-03-11", "hockey", ["nhl-ott", 5], ["nhl-phi", 2], WELLS_FARGO),
	game("2025-03-13", "hockey", ["nhl-tb", 3], ["nhl-phi", 4], WELLS_FARGO, "Shootout"),
	game("2026-01-06", "hockey", ["nhl-cbj", 2], ["nhl-sj", 5], SAP),
	game("2026-12-26", "hockey", ["nhl-vgk", 3], ["nhl-sj", 4], SAP, "Shootout"),
	// MLB
	game("2022-07-03", "baseball", ["mlb-chw", 13], ["mlb-sf", 4], ORACLE),
	game("2023-06-29", "baseball", ["mlb-nyy", 10], ["mlb-ath", 4], COLISEUM),
	game("2024-05-08", "baseball", ["mlb-tex", 4], ["mlb-ath", 9], COLISEUM, "Doubleheader, game 1"),
	game("2024-06-04", "baseball", ["mlb-mil", 1], ["mlb-phi", 2], CITIZENS_BANK, "10 innings"),
	game("2024-06-11", "baseball", ["mlb-hou", 3], ["mlb-sf", 1], ORACLE),
	game("2024-06-26", "baseball", ["mlb-chc", 3], ["mlb-sf", 4], ORACLE),
	game("2024-08-14", "baseball", ["mlb-atl", 13], ["mlb-sf", 2], ORACLE),
	game("2025-06-06", "baseball", ["mlb-atl", 4], ["mlb-sf", 5], ORACLE, "10 innings"),
	game("2025-07-28", "baseball", ["mlb-pit", 6], ["mlb-sf", 5], ORACLE),
	game("2025-08-20", "baseball", ["mlb-sea", 2], ["mlb-phi", 11], CITIZENS_BANK),
	game("2026-07-20", "baseball", ["mlb-pit", 5], ["mlb-nyy", 8], ["Yankee Stadium", "Bronx"]),
	game("2026-07-25", "baseball", ["mlb-lad", 4], ["mlb-nym", 3], ["Citi Field", "Queens"]),
	// March Madness
	{ ...game("2022-03-24", "basketball", ["ncaa-ark", 74], ["ncaa-gonz", 68], CHASE, "Sweet 16"), marchMadness: true },
	{ ...game("2022-03-24", "basketball", ["ncaa-ttu", 73], ["ncaa-duke", 78], CHASE, "Sweet 16"), marchMadness: true },
	{ ...game("2023-03-16", "basketball", ["ncaa-usu", 65], ["ncaa-miz", 76], GOLDEN_1, "First round"), marchMadness: true },
	{ ...game("2023-03-16", "basketball", ["ncaa-prin", 59], ["ncaa-ariz", 55], GOLDEN_1, "First round"), marchMadness: true },
	// Penn State football
	game("2023-09-02", "football", ["ncaa-wvu", 15], ["ncaa-psu", 38], BEAVER),
	game("2023-09-09", "football", ["ncaa-del", 7], ["ncaa-psu", 63], BEAVER),
	game("2023-09-23", "football", ["ncaa-iowa", 0], ["ncaa-psu", 31], BEAVER),
	game("2023-10-14", "football", ["ncaa-mass", 0], ["ncaa-psu", 63], BEAVER),
	game("2023-10-21", "football", ["ncaa-psu", 12], ["ncaa-osu", 20], ["Ohio Stadium", "Columbus"]),
	game("2023-11-11", "football", ["ncaa-mich", 24], ["ncaa-psu", 15], BEAVER),
	game("2024-09-07", "football", ["ncaa-bgsu", 27], ["ncaa-psu", 34], BEAVER),
	game("2024-11-02", "football", ["ncaa-osu", 20], ["ncaa-psu", 13], BEAVER),
	game("2025-08-30", "football", ["ncaa-nev", 11], ["ncaa-psu", 46], BEAVER),
	game("2025-09-13", "football", ["ncaa-vill", 6], ["ncaa-psu", 52], BEAVER),
	game("2025-09-27", "football", ["ncaa-ore", 30], ["ncaa-psu", 24], BEAVER, "2 overtimes"),
	game("2025-10-11", "football", ["ncaa-nw", 22], ["ncaa-psu", 21], BEAVER),
	game("2025-11-08", "football", ["ncaa-iu", 27], ["ncaa-psu", 24], BEAVER),
	game("2026-09-05", "football", ["ncaa-mrsh", 0], ["ncaa-psu", 45], BEAVER),
	game("2026-09-19", "football", ["ncaa-buff", 13], ["ncaa-psu", 55], BEAVER),
	game("2026-10-10", "football", ["ncaa-usc", 31], ["ncaa-psu", 23], BEAVER),
	// Penn State basketball and hockey
	game("2025-11-11", "basketball", ["ncaa-navy", 71], ["ncaa-psu", 80], JORDAN),
	game("2026-01-14", "basketball", ["ncaa-ucla", 71], ["ncaa-psu", 60], JORDAN),
	game("2025-10-09", "hockey", ["ncaa-clark", 6], ["ncaa-psu", 4], ["Pegula Ice Arena", "University Park"]),
	game("2026-01-31", "hockey", ["ncaa-msu", 5], ["ncaa-psu", 4], BEAVER, "Outdoor game, overtime"),
] satisfies Game[]).sort((a, b) => b.date.localeCompare(a.date));

export function isCollege(entry: Game): boolean {
	return entry.home.startsWith("ncaa-");
}

/** Every game a team played in, newest first. */
export function gamesOf(team: string): Game[] {
	return GAMES.filter((entry) => entry.home === team || entry.away === team);
}

/** Every game seen at a team's home (or, for its logo, March Madness). */
export function gamesAt(team: string): Game[] {
	return GAMES.filter((entry) =>
		entry.marchMadness ? team === MARCH_MADNESS : entry.home === team,
	);
}

export function recordOf(team: string): { wins: number; losses: number } {
	const all = gamesOf(team);
	const wins = all.filter((entry) =>
		entry.home === team
			? entry.homeScore > entry.awayScore
			: entry.awayScore > entry.homeScore,
	).length;
	return { wins, losses: all.length - wins };
}
