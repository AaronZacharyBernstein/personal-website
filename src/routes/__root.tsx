import { TanStackDevtools } from "@tanstack/react-devtools";
import {
	createRootRoute,
	HeadContent,
	ScriptOnce,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { ROOM_INTRO_BOOT } from "#/components/room/intro-boot";
import { ROOM_ART } from "#/config/room";
import { SITE_TITLE } from "#/content/site";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: SITE_TITLE,
			},
		],
		links: [
			{
				rel: "stylesheet",
				href: appCss,
			},
			// The wall is a CSS image, so the browser only learns of it once
			// the stylesheet is parsed. Preloading starts the fetch straight
			// off the HTML: it is the page's largest paint at every width.
			// The desk, the sports pile and the pennants, also CSS images, are part
			// of that same first view.
			// (The door is not preloaded: only a first visit draws it, and the
			// head script decides that after this HTML is already written.)
			{
				rel: "preload",
				as: "image",
				href: ROOM_ART.wall,
				fetchPriority: "high",
			},
			{
				rel: "preload",
				as: "image",
				href: ROOM_ART.desk,
				fetchPriority: "high",
			},
			{
				rel: "preload",
				as: "image",
				href: ROOM_ART.pile,
			},
			{
				rel: "preload",
				as: "image",
				href: ROOM_ART.pennants,
			},
			{
				rel: "preload",
				as: "image",
				href: ROOM_ART.pennantsShadow,
			},
		],
	}),
	shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		// suppressHydrationWarning: the door intro's head script may add classes to
		// this element before React hydrates it. React never renders a class
		// here and never reads those, so the difference is deliberate; the
		// flag covers this element's own attributes only.
		<html lang="en" suppressHydrationWarning>
			<head>
				{/* Runs before first paint and removes itself. See
				    components/room/intro-boot.ts. */}
				<ScriptOnce>{ROOM_INTRO_BOOT}</ScriptOnce>
				<HeadContent />
			</head>
			{/* suppressHydrationWarning: browser extensions (Grammarly and the
			    like) stamp attributes onto <body> before React hydrates, which
			    React 19 reports in dev as a mismatch. Nothing here renders a
			    body attribute, so there is no real mismatch for it to hide. */}
			<body suppressHydrationWarning>
				{children}
				<TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
					]}
				/>
				<Scripts />
			</body>
		</html>
	);
}
