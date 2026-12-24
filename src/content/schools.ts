/**
 * Every school Aaron went to, first to last: what /education shows. Apart
 * from timeline.ts on purpose, as /resume prints every school in that file.
 */
export interface School {
	/** Also its logo's file name in public/education/. */
	key: string;
	/** One entry per line of its sign. */
	name: ReadonlyArray<string>;
	grades: string;
	from: number;
	to: number;
}

export const SCHOOLS: ReadonlyArray<School> = [
	{
		key: "indian-valley",
		name: ["Indian Valley"],
		grades: "Kindergarten to 4th grade",
		from: 2010,
		to: 2015,
	},
	{
		key: "murwood",
		name: ["Murwood"],
		grades: "5th grade",
		from: 2015,
		to: 2016,
	},
	{
		key: "wci",
		name: ["Walnut Creek", "Intermediate"],
		grades: "6th to 8th grade",
		from: 2016,
		to: 2019,
	},
	{
		key: "las-lomas",
		name: ["Las Lomas"],
		grades: "9th to 12th grade",
		from: 2019,
		to: 2023,
	},
	{
		key: "penn-state",
		name: ["Penn State"],
		grades: "College",
		from: 2023,
		to: 2027,
	},
];

/**
 * Trimmed WebP copies, at most 480px a side. The originals are in
 * assets/education-src/, not public/images/, where `npm run optimize-images`
 * deletes every .webp it did not make.
 */
export function schoolLogo(key: string): string {
	return `/education/${key}.webp`;
}
