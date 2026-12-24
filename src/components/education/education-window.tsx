import { RoomWindow } from "#/components/room-window";
import { BusRoute } from "./bus-route";

export const EDUCATION_TITLE = "Where I went to school";

/** The window the school pennants open. */
export function EducationWindow() {
	return (
		<RoomWindow title={EDUCATION_TITLE}>
			<BusRoute />
		</RoomWindow>
	);
}
