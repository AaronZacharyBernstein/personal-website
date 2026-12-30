import { RoomWindow } from "#/components/room-window";
import { Chalkboard } from "./chalkboard";

export const EDUCATION_TITLE = "My classes at Penn State";

/** The window the Penn State pennant opens. */
export function EducationWindow() {
	return (
		<RoomWindow title={EDUCATION_TITLE}>
			<Chalkboard />
		</RoomWindow>
	);
}
