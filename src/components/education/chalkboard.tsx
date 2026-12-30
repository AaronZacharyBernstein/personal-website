import {
	type CSSProperties,
	type KeyboardEvent,
	useRef,
	useState,
} from "react";
import { SCHOOL_YEARS } from "#/content/classes";

/** One stick of chalk per year. */
const CHALK_COLOURS = ["#fbfaf2", "#ffe07a", "#9fd6f5", "#ffb3c1"];

function chalk(year: number): CSSProperties {
	return { "--chalk": CHALK_COLOURS[year] } as CSSProperties;
}

/** The turn each thing on the board waits for before it is written. */
function turn(index: number): CSSProperties {
	return { "--turn": index } as CSSProperties;
}

/**
 * One school year at a time on a chalkboard. The sticks of chalk in the tray
 * are the tabs: picking one wipes the board, then writes that year in its
 * colour. All the motion is CSS (education.css); under reduced motion the
 * board just changes.
 */
export function Chalkboard() {
	// The chalk picked up, and what the board says: they differ during a wipe.
	const [picked, setPicked] = useState(0);
	const [written, setWritten] = useState(0);
	const [wiping, setWiping] = useState(false);
	const trayRef = useRef<HTMLDivElement | null>(null);

	const pick = (year: number) => {
		if (year === picked) {
			return;
		}
		setPicked(year);
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setWritten(year);
			setWiping(false);
		} else {
			setWiping(true);
		}
	};

	const handleKeyDown = (event: KeyboardEvent) => {
		const last = SCHOOL_YEARS.length - 1;
		const next = {
			ArrowLeft: picked === 0 ? last : picked - 1,
			ArrowRight: picked === last ? 0 : picked + 1,
			Home: 0,
			End: last,
		}[event.key];
		if (next === undefined) {
			return;
		}
		event.preventDefault();
		pick(next);
		trayRef.current?.querySelectorAll("button")[next]?.focus();
	};

	const { name, dates, classes } = SCHOOL_YEARS[written];
	return (
		<div className="chalkboard">
			<div className="chalkboard-frame">
				<div
					className="chalkboard-slate"
					role="tabpanel"
					id="chalkboard-slate"
					aria-labelledby={`chalk-${picked}`}
					data-wiping={wiping || undefined}
				>
					{/* Keyed, so each year is written afresh. */}
					<div
						key={written}
						className="chalkboard-writing"
						style={chalk(written)}
					>
						<header>
							<h2 style={turn(0)}>{name}</h2>
							<p style={turn(1)}>{dates}</p>
							<svg
								aria-hidden="true"
								viewBox="0 0 200 12"
								fill="none"
								stroke="currentColor"
								strokeWidth="4"
								strokeLinecap="round"
								style={turn(2)}
							>
								<path d="M4 7C50 2 120 10 196 4" />
							</svg>
						</header>
						<ul>
							{classes.map((course, index) => (
								<li key={course.code} style={turn(index + 3)}>
									<b>{course.code}</b>
									<span>{course.name}</span>
								</li>
							))}
						</ul>
					</div>
					{wiping && (
						<div
							className="chalkboard-eraser"
							onAnimationEnd={() => {
								setWritten(picked);
								setWiping(false);
							}}
						/>
					)}
				</div>
			</div>
			<div
				ref={trayRef}
				className="chalkboard-tray"
				role="tablist"
				aria-label="School year"
				onKeyDown={handleKeyDown}
			>
				{SCHOOL_YEARS.map((year, index) => (
					<button
						key={year.name}
						type="button"
						role="tab"
						id={`chalk-${index}`}
						aria-controls="chalkboard-slate"
						aria-selected={index === picked}
						tabIndex={index === picked ? 0 : -1}
						style={chalk(index)}
						onClick={() => pick(index)}
					>
						{year.name}
					</button>
				))}
			</div>
		</div>
	);
}
