import { Await, CatchBoundary, createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import {
	GithubLoading,
	GithubProfileView,
	GithubUnavailable,
} from "#/components/github-panel";
import { SectionPanel } from "#/components/section-panel";
import { GITHUB_FRESHNESS } from "#/config/github";
import { sectionLabel } from "#/config/scene";
import { getGithubProfile } from "#/lib/github.functions";

const TAB_MS = GITHUB_FRESHNESS.tabSeconds * 1000;

/**
 * Whether this tab's last load came back without a profile. Written in the
 * browser only: on the server it would be shared between visitors.
 */
let lastLoadFailed = false;

/** The profile, with its avatar already downloading by the time it is drawn. */
function loadProfile() {
	const profile = getGithubProfile();
	if (!import.meta.env.SSR) {
		// One retry at a time: a hover starts it, and the click joins it.
		lastLoadFailed = false;
		profile.then(
			(result) => {
				lastLoadFailed = !result.ok;
				// The fields React itself writes on a promise once it has seen it
				// settle. Without them it only finds out by suspending, and flashes
				// the loading state for data that was loaded long before the click.
				Object.assign(profile, { status: "fulfilled", value: result });
				if (result.ok) {
					new Image().src = result.profile.avatarUrl;
				}
			},
			() => {
				lastLoadFailed = true;
			},
		);
	}
	return profile;
}

export const Route = createFileRoute("/_scene/github")({
	head: () => ({ meta: [{ title: sectionLabel("/github") }] }),
	// Deliberately not awaited. An awaited loader holds the navigation —
	// and with it the panel — until GitHub answers; handing the panel the
	// promise lets it open at once and fill in. On a cold load of /github
	// the server streams the result into the same boundary.
	loader: () => ({ profile: loadProfile() }),
	// The homepage loads this early (useGithubWarmup), and the visitor may
	// not click for a while. All four are needed to still have it then: the
	// router also throws unused data away, after five minutes by default.
	staleTime: TAB_MS,
	preloadStaleTime: TAB_MS,
	gcTime: TAB_MS,
	preloadGcTime: TAB_MS,
	// A failure is not worth keeping that long: try again on the next open.
	// Undefined leaves the decision to the times above.
	shouldReload: () => (lastLoadFailed ? true : undefined),
	component: GitHubSection,
});

function GitHubSection() {
	const { profile } = Route.useLoaderData();
	return (
		<SectionPanel title={sectionLabel(Route.fullPath)}>
			{/* Inside the panel, so a failed request swaps the body for the
			    profile link without unmounting the dialog (and replaying its
			    entrance and focus). The server function itself never throws —
			    a missing token or a GitHub outage arrives as `ok: false` —
			    so this boundary is for the request to our own server failing. */}
			<CatchBoundary
				getResetKey={() => "github-profile"}
				errorComponent={GithubUnavailable}
			>
				<Suspense fallback={<GithubLoading />}>
					<Await promise={profile}>
						{(result) =>
							result.ok ? (
								<GithubProfileView profile={result.profile} />
							) : (
								<GithubUnavailable />
							)
						}
					</Await>
				</Suspense>
			</CatchBoundary>
		</SectionPanel>
	);
}
