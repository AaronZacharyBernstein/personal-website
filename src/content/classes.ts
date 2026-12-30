/** Aaron's core classes at Penn State, year by year: what /education shows. */
export interface SchoolYear {
	name: string;
	dates: string;
	classes: ReadonlyArray<{ code: string; name: string }>;
}

// biome-ignore format: one class per line reads as the list it is
export const SCHOOL_YEARS: ReadonlyArray<SchoolYear> = [
	{
		name: "Freshman",
		dates: "2023 - 2024",
		classes: [
			{ code: "CMPSC 121", name: "Introduction to Programming Techniques" },
			{ code: "MATH 140", name: "Calculus with Analytic Geometry I" },
			{ code: "CMPSC 122", name: "Intermediate Programming" },
			{ code: "MATH 141", name: "Calculus with Analytic Geometry II" },
			{ code: "PHYS 211", name: "General Physics: Mechanics" },
			{ code: "PHYS 212", name: "General Physics: Electricity and Magnetism" },
		],
	},
	{
		name: "Sophomore",
		dates: "2024 - 2025",
		classes: [
			{ code: "CMPSC 221", name: "Object Oriented Programming with Web-Based Applications" },
			{ code: "MATH 220", name: "Matrices" },
			{ code: "MATH 230", name: "Calculus and Vector Analysis" },
			{ code: "CMPEN 271", name: "Introduction to Digital Systems" },
			{ code: "CMPEN 275", name: "Digital Design Laboratory" },
			{ code: "CMPSC 360", name: "Discrete Mathematics for Computer Science" },
			{ code: "ENGL 202C", name: "Effective Writing: Technical Writing" },
			{ code: "STAT 318", name: "Elementary Probability" },
		],
	},
	{
		name: "Junior",
		dates: "2025 - 2026",
		classes: [
			{ code: "CMPEN 331", name: "Computer Organization and Design" },
			{ code: "CMPSC 311", name: "Introduction to Systems Programming" },
			{ code: "CMPSC 461", name: "Programming Language Concepts" },
			{ code: "CMPSC 465", name: "Data Structures and Algorithms" },
			{ code: "A-I 100", name: "Artificial Intelligence: Automated Thinking to Augment Human Intellect" },
			{ code: "CMPSC 448", name: "Machine Learning and Algorithmic AI" },
			{ code: "STAT 319", name: "Elementary Mathematical Statistics" },
		],
	},
	{
		name: "Senior",
		dates: "2026 - 2027",
		classes: [
			{ code: "CMPSC 432", name: "Exploratory Data Mining" },
			{ code: "CMPSC 464", name: "Introduction to the Theory of Computation" },
			{ code: "DS 120", name: "Scripting for Data Sciences" },
			{ code: "MATH 486", name: "Mathematical Theory of Games" },
			{ code: "CMPSC 431W", name: "Database Management Systems" },
			{ code: "CMPSC 451", name: "Numerical Computations" },
			{ code: "CMPSC 473", name: "Operating Systems Design & Construction" },
			{ code: "MATH 457", name: "Introduction to Mathematical Logic" },
		],
	},
];
