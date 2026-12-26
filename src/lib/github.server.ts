/**
 * Server-only: fetches the GitHub panel's data with a token from the Worker
 * environment. The `.server` suffix is load-bearing — the Start build
 * refuses to let client code import a `*.server.*` file — and this module
 * is reached only from inside the server function's handler, which the
 * compiler strips from the client bundle along with this import.
 *
 * `env` is read inside functions, never at module scope: a module-scope
 * read would keep the `cloudflare:workers` import alive in the client build.
 */

import { env, waitUntil } from "cloudflare:workers";
import { GITHUB_FRESHNESS } from "#/config/github";
import { GITHUB_USERNAME } from "#/content/socials";
import type {
	GithubPinnedRepo,
	GithubProfile,
	GithubProfileResult,
} from "./github.types";

const TIMEOUT_MS = 5000;
/** Bump when GithubProfile changes shape, to orphan older saved copies. */
const CACHE_KEY = "github-profile/v1";

const GRAPHQL_URL = "https://api.github.com/graphql";
/** GitHub rejects requests without one. Generic: it identifies the client, not a person. */
const USER_AGENT = "site-github-panel";

/**
 * Everything in one request: contributionsCollection defaults to the past
 * year, and `ownerAffiliations: [OWNER]` keeps the count to repositories
 * owned by the account (the default also counts collaborations).
 */
const QUERY = `
query GithubProfile($login: String!) {
  user(login: $login) {
    login
    url
    avatarUrl(size: 160)
    createdAt
    repositories(ownerAffiliations: [OWNER], privacy: PUBLIC) { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionLevel } }
      }
    }
    pinnedItems(first: 6, types: [REPOSITORY]) {
      nodes {
        ... on Repository { name description url stargazerCount primaryLanguage { name color } }
      }
    }
  }
}`;

const LEVELS: Record<string, string> = {
	NONE: "0",
	FIRST_QUARTILE: "1",
	SECOND_QUARTILE: "2",
	THIRD_QUARTILE: "3",
	FOURTH_QUARTILE: "4",
};

interface GraphqlUser {
	login: string;
	url: string;
	avatarUrl: string;
	createdAt: string;
	repositories: { totalCount: number };
	contributionsCollection: {
		contributionCalendar: {
			totalContributions: number;
			weeks: Array<{
				contributionDays: Array<{ date: string; contributionLevel: string }>;
			}>;
		};
	};
	pinnedItems: {
		nodes: Array<{
			name?: string;
			description?: string | null;
			url?: string;
			stargazerCount?: number;
			primaryLanguage?: { name: string; color: string | null } | null;
		} | null>;
	};
}

interface GraphqlResponse {
	data?: { user: GraphqlUser | null } | null;
	errors?: Array<{ type?: string; message?: string }>;
}

function toProfile(user: GraphqlUser): GithubProfile {
	const calendar = user.contributionsCollection.contributionCalendar;
	// The first and last weeks can be partial, so flatten to days and let
	// the panel place them by date.
	const days = calendar.weeks.flatMap((week) => week.contributionDays);
	const pinned: GithubPinnedRepo[] = [];
	for (const node of user.pinnedItems.nodes) {
		if (node?.name && node.url) {
			pinned.push({
				name: node.name,
				description: node.description ?? null,
				url: node.url,
				stars: node.stargazerCount ?? 0,
				language: node.primaryLanguage ?? null,
			});
		}
	}
	return {
		login: user.login,
		profileUrl: user.url,
		avatarUrl: user.avatarUrl,
		joinedYear: new Date(user.createdAt).getUTCFullYear(),
		publicRepos: user.repositories.totalCount,
		calendar: {
			total: calendar.totalContributions,
			start: days[0]?.date ?? "",
			levels: days.map((day) => LEVELS[day.contributionLevel] ?? "0").join(""),
		},
		pinned,
		fetchedAt: Date.now(),
	};
}

const UPSTREAM_ERROR: GithubProfileResult = {
	ok: false,
	reason: "upstream-error",
};

/** Never throws, and never logs the token: only statuses and error kinds. */
async function fetchFromGithub(token: string): Promise<GithubProfileResult> {
	try {
		const response = await fetch(GRAPHQL_URL, {
			method: "POST",
			headers: {
				Authorization: `bearer ${token}`,
				"Content-Type": "application/json",
				"User-Agent": USER_AGENT,
			},
			body: JSON.stringify({
				query: QUERY,
				variables: { login: GITHUB_USERNAME },
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!response.ok) {
			console.error(`GitHub GraphQL responded ${response.status}`);
			return UPSTREAM_ERROR;
		}
		// A rate limit or a bad query arrives as HTTP 200 with `errors`.
		const body = (await response.json()) as GraphqlResponse;
		const user = body.data?.user;
		if ((body.errors && body.errors.length > 0) || !user) {
			console.error(
				"GitHub GraphQL returned no usable user",
				body.errors?.map((error) => error.type ?? error.message),
			);
			return UPSTREAM_ERROR;
		}
		return { ok: true, profile: toProfile(user) };
	} catch (error) {
		console.error(
			"GitHub GraphQL request failed",
			error instanceof Error ? error.name : "unknown error",
		);
		return UPSTREAM_ERROR;
	}
}

/**
 * The copy in front of KV, per Worker isolate: it spares a warm isolate the
 * KV read. Plain data and a timestamp only — never a promise, which must not
 * be shared across requests.
 */
let memo: { result: GithubProfileResult; expiresAt: number } | null = null;

function remember(
	result: GithubProfileResult,
	expiresAt: number,
): GithubProfileResult {
	memo = { result, expiresAt };
	return result;
}

/** A profile straight from GitHub: remembered here, and saved for everyone. */
function keep(profile: GithubProfile): GithubProfileResult {
	// Off the response path: the visitor does not wait for the write.
	waitUntil(
		env.GITHUB_CACHE.put(CACHE_KEY, JSON.stringify(profile), {
			expirationTtl: GITHUB_FRESHNESS.keepSeconds,
		}).catch((error: unknown) =>
			console.error("GitHub profile cache write failed", error),
		),
	);
	return remember(
		{ ok: true, profile },
		profile.fetchedAt + GITHUB_FRESHNESS.refreshAfterSeconds * 1000,
	);
}

/** The saved copy whatever its age, or null. Never throws. */
async function readSaved(): Promise<GithubProfile | null> {
	try {
		return await env.GITHUB_CACHE.get<GithubProfile>(CACHE_KEY, "json");
	} catch (error) {
		console.error("GitHub profile cache read failed", error);
		return null;
	}
}

/** For the next visitor. A failure leaves the copy already saved alone. */
async function refresh(token: string): Promise<void> {
	const result = await fetchFromGithub(token);
	if (result.ok) {
		keep(result.profile);
	}
}

/**
 * The GitHub panel's data, from the nearest place that has it: this
 * isolate's memo, then the copy saved in KV, then GitHub itself. How old a
 * copy may be is set in src/config/github.ts.
 *
 * Always resolves. A missing token or a failed fetch falls back to the saved
 * copy at any age; with none, it comes back as `{ ok: false }` and the panel
 * shows a plain profile link instead.
 */
export async function loadGithubProfile(): Promise<GithubProfileResult> {
	const now = Date.now();
	if (memo && now < memo.expiresAt) {
		return memo.result;
	}

	const token = env.GITHUB_TOKEN;
	const retryAt = now + GITHUB_FRESHNESS.retryAfterSeconds * 1000;
	const saved = await readSaved();
	if (saved) {
		const age = now - saved.fetchedAt;
		if (age < GITHUB_FRESHNESS.refreshAfterSeconds * 1000) {
			return remember(
				{ ok: true, profile: saved },
				saved.fetchedAt + GITHUB_FRESHNESS.refreshAfterSeconds * 1000,
			);
		}
		if (age < GITHUB_FRESHNESS.maxAgeSeconds * 1000) {
			if (token) {
				waitUntil(refresh(token));
			}
			// Remembered briefly, so a burst of visits starts one refresh and
			// not one each. A refresh that succeeds replaces this.
			return remember({ ok: true, profile: saved }, retryAt);
		}
	}

	const result: GithubProfileResult = token
		? await fetchFromGithub(token)
		: { ok: false, reason: "missing-token" };
	if (result.ok) {
		return keep(result.profile);
	}
	// Remembered briefly and never saved, so an outage is not hammered.
	return remember(saved ? { ok: true, profile: saved } : result, retryAt);
}
