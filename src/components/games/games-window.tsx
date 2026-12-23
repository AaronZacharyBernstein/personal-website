import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import {
	type Game,
	gamesAt,
	gamesOf,
	LEAGUE_OF,
	MAP_TABS,
	MARCH_MADNESS,
	type MapTab,
	MY_TEAMS,
	recordOf,
} from "#/content/games";
import { teamLogo, teamName } from "#/content/teams";
import { usePanelDialog } from "#/hooks/use-panel-dialog";
import { StadiumMap, teamsOf } from "./stadium-map";
import { Ticket } from "./ticket";

const TITLES = {
	choice: "Games I've been to",
	teams: "My teams",
	map: "Stadiums I've been to",
} as const;

function gameKey(game: Game): string {
	return `${game.date}-${game.away}`;
}

/** The two cards the window opens on. */
function Choice() {
	return (
		<div className="games-choice">
			<Link to="/games" search={{ view: "teams" }} className="games-card">
				<span className="games-card-art">
					{MY_TEAMS.map((team) => (
						<img key={team.key} src={team.pin} alt="" />
					))}
				</span>
				<h2>My teams</h2>
			</Link>
			<Link to="/games" search={{ view: "map" }} className="games-card">
				<span className="games-card-art">
					<StadiumMap tab="baseball" cover />
				</span>
				<h2>Stadium map</h2>
			</Link>
		</div>
	);
}

/** A column of tickets per favorite team, each scrolling on its own. */
function MyTeams() {
	return (
		<div className="games-columns">
			{MY_TEAMS.map((team) => {
				const { wins, losses } = recordOf(team.key);
				return (
					<section
						key={team.key}
						aria-label={team.name}
						className="games-column"
						style={{ "--team": team.color } as CSSProperties}
					>
						<header>
							<img src={team.pin} alt="" />
							<div>
								<h2>{team.name}</h2>
								<p>
									{wins}-{losses}
								</p>
							</div>
						</header>
						{/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll area must be reachable by keyboard */}
						<ul tabIndex={0}>
							{gamesOf(team.key).map((game) => (
								<Ticket
									key={gameKey(game)}
									game={game}
									first={team.key}
									color={team.color}
								/>
							))}
						</ul>
					</section>
				);
			})}
		</div>
	);
}

/** The games seen at the selected team's home; a visitor's logo doesn't list them. */
function GamesHere({ team }: { team: string }) {
	const games = gamesAt(team);
	if (games.length === 0) {
		return (
			<>
				<h2>{teamName(team)}</h2>
				<p>Not yet. I haven't seen a game here.</p>
			</>
		);
	}
	const count = `${games.length} ${games.length === 1 ? "game" : "games"}`;
	if (team === MARCH_MADNESS) {
		const cities = [...new Set(games.map((game) => game.city))].reverse();
		return (
			<>
				<h2>March Madness</h2>
				<p>{count}</p>
				{cities.map((city) => (
					<section key={city} aria-label={city}>
						<h3>{city}</h3>
						<ul>
							{games
								.filter((game) => game.city === city)
								.map((game) => (
									<Ticket
										key={gameKey(game)}
										game={game}
										// Neutral site: the winner goes first.
										first={
											game.awayScore > game.homeScore ? game.away : game.home
										}
									/>
								))}
						</ul>
					</section>
				))}
			</>
		);
	}
	const color = MY_TEAMS.find(({ key }) => key === team)?.color;
	return (
		<>
			<h2>{teamName(team)} games</h2>
			<p>{count}</p>
			<ul>
				{games.map((game) => (
					<Ticket key={gameKey(game)} game={game} color={color} />
				))}
			</ul>
		</>
	);
}

function MapView({ tab }: { tab: MapTab }) {
	const [picked, setPicked] = useState<{ tab: MapTab; team: string }>();
	const current = MAP_TABS.find(({ id }) => id === tab) ?? MAP_TABS[0];
	// A pick belongs to its tab; every other tab starts on its home team.
	const selected = picked?.tab === tab ? picked.team : current.home;
	const select = (team: string) => setPicked({ tab, team });
	const teams = teamsOf(tab);
	const visited = teams.filter((team) => gamesAt(team).length > 0);
	const college = tab === "college";
	const schools = visited.filter((team) => team !== MARCH_MADNESS).length;

	return (
		<div className="games-map-view">
			<div className="games-stage">
				<div className="games-bar">
					<nav aria-label="Sport" className="games-tabs">
						{MAP_TABS.map(({ id, label }) => (
							<Link
								key={id}
								to="/games"
								search={{ view: "map", sport: id }}
								// One Back leaves the map, however many tabs were tried.
								replace
								data-on={id === tab || undefined}
								aria-current={id === tab ? "page" : undefined}
							>
								{label}
							</Link>
						))}
					</nav>
					<p className="games-count">
						{college
							? `${schools} schools + March Madness`
							: `${visited.length} of ${teams.length} ${LEAGUE_OF[tab].toUpperCase()} teams`}
					</p>
				</div>
				<StadiumMap tab={tab} selected={selected} onSelect={select} />
			</div>
			<aside className="games-side">
				<h2>
					{college ? "Schools I've been to" : `${current.label} checklist`}
				</h2>
				<div className="games-checklist" data-league={!college || undefined}>
					{teams.map((team) => (
						<button
							key={team}
							type="button"
							aria-pressed={team === selected}
							aria-label={
								visited.includes(team)
									? teamName(team)
									: `${teamName(team)}, not visited`
							}
							title={teamName(team)}
							data-visited={visited.includes(team) || undefined}
							onClick={() => select(team)}
						>
							<img src={teamLogo(team)} alt="" />
						</button>
					))}
				</div>
				<div aria-live="polite">
					<GamesHere team={selected} />
				</div>
			</aside>
		</div>
	);
}

/**
 * The window the sports pile opens: nearly the whole screen, over the room.
 * It starts on a choice of two; which one is showing is in the URL, so Back
 * steps out the way the visitor came in.
 */
export function GamesWindow({
	view,
	tab,
}: {
	view: "teams" | "map" | undefined;
	tab: MapTab;
}) {
	const { panelRef, titleId, close } = usePanelDialog();

	// Changing view removes the link that was clicked; keep focus inside.
	const shownView = useRef(view);
	useEffect(() => {
		if (shownView.current !== view) {
			shownView.current = view;
			panelRef.current?.focus();
		}
	}, [view, panelRef]);

	return (
		<div className="games">
			{/* Pointer-only: the close button and Escape are the real ways out. */}
			<div aria-hidden="true" className="games-scrim" onClick={close} />
			<div
				ref={panelRef}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				tabIndex={-1}
				className="games-window motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-150"
			>
				<header className="games-top">
					<h1 id={titleId}>{TITLES[view ?? "choice"]}</h1>
					{view ? (
						<nav aria-label="View" className="games-tabs">
							<Link
								to="/games"
								search={{ view: "teams" }}
								replace
								data-on={view === "teams" || undefined}
								aria-current={view === "teams" ? "page" : undefined}
							>
								My teams
							</Link>
							<Link
								to="/games"
								search={{ view: "map" }}
								replace
								data-on={view === "map" || undefined}
								aria-current={view === "map" ? "page" : undefined}
							>
								Stadium map
							</Link>
						</nav>
					) : null}
					<button
						type="button"
						aria-label="Close"
						className="games-close"
						onClick={close}
					>
						<X aria-hidden="true" strokeWidth={3} />
					</button>
				</header>
				<div className="games-body">
					{view === "teams" ? (
						<MyTeams />
					) : view === "map" ? (
						<MapView tab={tab} />
					) : (
						<Choice />
					)}
				</div>
			</div>
		</div>
	);
}
