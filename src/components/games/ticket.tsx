import { type Game, isCollege } from "#/content/games";
import { teamLogo, teamName } from "#/content/teams";

const DATE = new Intl.DateTimeFormat("en-US", {
	dateStyle: "medium",
	timeZone: "UTC",
});

const SPORT_LABEL = {
	football: "Football",
	basketball: "Basketball",
	hockey: "Hockey",
	baseball: "Baseball",
} as const;

/** One game as a ticket stub: `first`'s side on the left, winner underlined. */
export function Ticket({
	game,
	first = game.home,
	color,
}: {
	game: Game;
	first?: string;
	color?: string;
}) {
	const home = { team: game.home, score: game.homeScore };
	const away = { team: game.away, score: game.awayScore };
	const [left, right] = first === game.away ? [away, home] : [home, away];
	const score = (side: typeof home, other: typeof home) =>
		side.score > other.score ? (
			<strong className="games-score">{side.score}</strong>
		) : (
			<span className="games-score">{side.score}</span>
		);
	return (
		<li className="games-ticket">
			<div className="games-ticket-main">
				<div className="games-ticket-score">
					<img src={teamLogo(left.team)} alt={teamName(left.team)} />
					{score(left, right)}
					<span aria-hidden="true">-</span>
					{score(right, left)}
					<img src={teamLogo(right.team)} alt={teamName(right.team)} />
				</div>
				<div className="games-ticket-meta">
					<strong>
						{isCollege(game) && !game.marchMadness
							? `${SPORT_LABEL[game.sport]}, `
							: null}
						{DATE.format(new Date(game.date))}
					</strong>
					<span>{game.venue}</span>
					<span>{game.city}</span>
				</div>
			</div>
			<div
				className="games-ticket-stub"
				style={color ? { backgroundColor: color } : undefined}
			/>
		</li>
	);
}
