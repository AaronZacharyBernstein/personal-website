/**
 * Every team the games window can show, by key: `<league>-<abbreviation>`,
 * which is also its logo's file name in public/games/logos/.
 */
const NAMES = {
	nfl: "ari:Cardinals atl:Falcons bal:Ravens buf:Bills car:Panthers chi:Bears cin:Bengals cle:Browns dal:Cowboys den:Broncos det:Lions gb:Packers hou:Texans ind:Colts jax:Jaguars kc:Chiefs lv:Raiders lac:Chargers lar:Rams mia:Dolphins min:Vikings ne:Patriots no:Saints nyg:Giants nyj:Jets phi:Eagles pit:Steelers sf:49ers sea:Seahawks tb:Buccaneers ten:Titans wsh:Commanders",
	nba: "atl:Hawks bos:Celtics bkn:Nets cha:Hornets chi:Bulls cle:Cavaliers dal:Mavericks den:Nuggets det:Pistons gs:Warriors hou:Rockets ind:Pacers lac:Clippers lal:Lakers mem:Grizzlies mia:Heat mil:Bucks min:Timberwolves no:Pelicans ny:Knicks okc:Thunder orl:Magic phi:76ers phx:Suns por:Trail_Blazers sac:Kings sa:Spurs tor:Raptors utah:Jazz wsh:Wizards",
	nhl: "ana:Ducks bos:Bruins buf:Sabres cgy:Flames car:Hurricanes chi:Blackhawks col:Avalanche cbj:Blue_Jackets dal:Stars det:Red_Wings edm:Oilers fla:Panthers la:Kings min:Wild mtl:Canadiens nsh:Predators nj:Devils nyi:Islanders nyr:Rangers ott:Senators phi:Flyers pit:Penguins sj:Sharks sea:Kraken stl:Blues tb:Lightning tor:Maple_Leafs utah:Mammoth van:Canucks vgk:Golden_Knights wsh:Capitals wpg:Jets",
	mlb: "ari:Diamondbacks ath:A's atl:Braves bal:Orioles bos:Red_Sox chc:Cubs chw:White_Sox cin:Reds cle:Guardians col:Rockies det:Tigers hou:Astros kc:Royals laa:Angels lad:Dodgers mia:Marlins mil:Brewers min:Twins nym:Mets nyy:Yankees phi:Phillies pit:Pirates sd:Padres sf:Giants sea:Mariners stl:Cardinals tb:Rays tex:Rangers tor:Blue_Jays wsh:Nationals",
	ncaa: "psu:Penn_State osu:Ohio_State mich:Michigan msu:Michigan_State iu:Indiana wvu:West_Virginia iowa:Iowa del:Delaware mass:UMass bgsu:Bowling_Green nev:Nevada vill:Villanova ore:Oregon nw:Northwestern mrsh:Marshall buff:Buffalo usc:USC navy:Navy ucla:UCLA clark:Clarkson ark:Arkansas gonz:Gonzaga duke:Duke ttu:Texas_Tech miz:Missouri usu:Utah_State prin:Princeton ariz:Arizona mm:March_Madness",
} as const;

const TEAM_NAMES = new Map(
	Object.entries(NAMES).flatMap(([league, teams]) =>
		teams.split(" ").map((entry): [string, string] => {
			const [abbreviation, name] = entry.split(":");
			return [`${league}-${abbreviation}`, name.replaceAll("_", " ")];
		}),
	),
);

export function teamName(key: string): string {
	return TEAM_NAMES.get(key) ?? key;
}

export function teamLogo(key: string): string {
	return `/games/logos/${key}.webp`;
}
