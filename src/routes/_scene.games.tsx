import { createFileRoute } from "@tanstack/react-router";
import { GamesWindow } from "#/components/games/games-window";
import { MAP_TABS, type MapTab } from "#/content/games";

interface GamesSearch {
	/** Absent: the opening choice between the two. */
	view?: "teams" | "map";
	/** The map's tab. */
	sport?: MapTab;
}

export const Route = createFileRoute("/_scene/games")({
	validateSearch: (search: Record<string, unknown>): GamesSearch => {
		const result: GamesSearch = {};
		if (search.view === "teams" || search.view === "map") {
			result.view = search.view;
		}
		const tab = MAP_TABS.find(({ id }) => id === search.sport);
		if (tab) {
			result.sport = tab.id;
		}
		return result;
	},
	head: () => ({ meta: [{ title: "Games I've been to" }] }),
	component: GamesSection,
});

function GamesSection() {
	const { view, sport } = Route.useSearch();
	return <GamesWindow view={view} tab={sport ?? "football"} />;
}
