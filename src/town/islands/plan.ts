import { door } from '../ferry';
import { NORTH, places, SOUTH } from '../globe';
import { floors, STEP, type Site } from '../sites';

/**
 * Where everything stands on each planet. A site is measured in places of its own, so it can move around its planet
 * without a change to what is on it.
 */
type Plan = Record<string, Site>;

/** The middle of a place on the north or south side of the middle path, `i` steps to the right of the front. */
const north = (i: number, z = -3.1): Site['at'] => [i * STEP, z];
const south = (i: number, z = 3): Site['at'] => [i * STEP, z];

const gate = (seat: number): Site['at'] => {
	const [x, z] = door(seat);
	return [x, z - NORTH];
};
/** The launch site on top. Those who live here get in at the third point of the way around it. */
const pad: Site = {
	from: [0, 0],
	at: [0, NORTH],
	disc: 2.3,
	points: { pad3: gate(1), pad10: gate(0) },
	ways: [
		['pad3', 'top3'],
		['pad10', 'top10']
	]
};
const quarter = Math.PI / 2;

const workshop: Plan = {
	pad,
	battle: {
		from: [-1.8, -1],
		at: north(0),
		deck: [-1.8, -1, 4.8, 3.2],
		points: {
			battleGate: [-1.8, 0.75],
			battle: [-2.4, -0.07],
			judge: [-0.45, -1.05],
			judgeFront: [-0.2, 0.2],
			byBattle: [-3.45, -0.6],
			battleWest: [-3.4, 0.15],
			byJudge: [-0.25, -2.15]
		},
		ways: [
			[
				'n0',
				'battleGate',
				'battle',
				'battleWest',
				'byBattle',
				'battleWest',
				'battleGate',
				'judgeFront',
				'judge',
				'byJudge'
			],
			['battle', 'judgeFront', 'n0'],
			['battleGate', 'n13'],
			['judgeFront', 'n1']
		]
	},
	canary: {
		from: [1.9, 2.2],
		at: north(2),
		deck: [1.9, 2.2, 4.9, 3.2],
		points: {
			framing: [1.35, 3.26],
			hammering: [2.75, 1.7],
			toolbox: [3.4, 2.68],
			byHammering: [2.55, 3.24],
			besideBoards: [3.68, 1.54],
			canaryGate: [1.9, 4]
		},
		ways: [
			['n2', 'canaryGate', 'framing', 'byHammering', 'canaryGate'],
			['byHammering', 'toolbox', 'besideBoards', 'hammering', 'toolbox'],
			['canaryGate', 'n1'],
			['canaryGate', 'n3']
		]
	},
	payback: {
		from: [2.8, -1.9],
		at: north(-2),
		deck: [2.8, -1.9, 4.6, 3.2],
		points: {
			coins: [2.5, -0.88],
			calculator: [3.73, -1.77],
			byCoins: [1.3, -0.95],
			byCalculator: [3.75, -1],
			paybackGate: [2.8, -0.1]
		},
		ways: [
			['n12', 'paybackGate', 'coins', 'byCoins', 'paybackGate', 'byCalculator', 'calculator'],
			['coins', 'byCalculator', 'n13'],
			['byCoins', 'n11']
		]
	},
	planing: {
		from: [-2.4, 2.2],
		at: north(4),
		deck: [-2.4, 2.2, 4.8, 3.2],
		points: {
			planing: [-2.45, 1.18],
			carving: [-3.3, 3],
			byPlaning: [-3.42, 1.3],
			byCarving: [-2.2, 3.1],
			planingSide: [-0.65, 3],
			planingBack: [-0.7, 1.25],
			planingGate: [-2.4, 3.95]
		},
		ways: [
			['n4', 'planingGate', 'carving', 'byCarving', 'planingGate', 'planingSide', 'planingBack'],
			['planingBack', 'planing', 'byPlaning'],
			['byCarving', 'planingSide', 'n5'],
			['planingGate', 'n3']
		]
	},
	pegs: {
		from: [1.5, -2.6],
		at: north(-4),
		deck: [1.5, -2.6, 4.9, 2.9],
		points: { pegs: [2, -2.72], byPegs: [0.95, -2.25], pegsGate: [1.5, -1] },
		ways: [
			['n10', 'pegsGate', 'pegs', 'byPegs', 'pegsGate', 'n11'],
			['byPegs', 'n9']
		]
	},
	drawing: {
		from: [-3.6, 0.55],
		at: north(6),
		// Its wall was on the left, and is at the back now
		turn: -quarter,
		deck: [-3.6, 0.35, 2.9, 4.6],
		points: { drawing: [-3.5, 0.35], byDrawing: [-3.5, -0.85], drawingGate: [-2, 0.35] },
		ways: [
			['n6', 'drawingGate', 'drawing', 'byDrawing', 'drawingGate', 'n5'],
			['drawingGate', 'n7']
		]
	},
	paint: {
		from: [-2.2, -2.7],
		at: north(-6),
		deck: [-2.2, -2.7, 5, 2.7],
		points: {
			drill: [-3.2, -2.38],
			paint: [-1.35, -2.4],
			byDrill: [-4.34, -2.3],
			byPaint: [-0.2, -2.5],
			paintGate: [-2.2, -1.1]
		},
		ways: [
			['n8', 'paintGate', 'drill', 'byDrill', 'paintGate', 'paint', 'byPaint', 'paintGate'],
			['drill', 'paint'],
			['paintGate', 'n9'],
			['byDrill', 'n7']
		]
	},
	crates: {
		from: [4.2, 1.7],
		at: south(1),
		deck: [4.2, 1.7, 3.2, 2.8],
		points: { crates: [3.6, 1.05], cratesGate: [3.4, 0.1] },
		ways: [
			['s1', 'cratesGate', 'crates'],
			['cratesGate', 's0']
		]
	},
	cart: {
		from: [1, 6.7],
		at: south(-1.5),
		takes: [1.7, 6.7, 6, 3],
		points: {
			grass: [-0.8, 6.5],
			cart: [1.22, 6.45],
			byGrass: [0, 7.3],
			byCart: [1.55, 7.65]
		},
		ways: [
			['s12', 'grass', 'byGrass', 'cart', 'byCart', 'byGrass'],
			['s13', 'grass']
		]
	},
	logs: {
		from: [-3.2, 5.9],
		at: south(3),
		takes: [-3, 6, 3.8, 1.8],
		points: { logs: [-3.6, 5.2] },
		ways: [['s3', 'logs', 's2']]
	},
	dish: { from: [0, 0], at: south(5), takes: [0, 0, 3, 2.6] },
	buggy: { from: [0, 0], at: south(-3), takes: [0, 0, 3.6, 2.4] },
	panels: { from: [0, 0], at: south(-5), takes: [0, 0, 3.8, 2.4] },
	flag: { from: [0, 0], at: south(7), takes: [0, 0, 2, 2] },
	forge: {
		from: [-2.6, -6.1],
		at: [0, SOUTH],
		takes: [-2.4, -6.1, 3.4, 2.4],
		points: { forge: [-1.55, -6.15] },
		ways: [['low3', 'forge', 'low4']]
	},
	tree: {
		from: [5.2, -6.4],
		at: [0, NORTH - 5.7],
		takes: [5.2, -6.2, 3, 3],
		points: { treeLadder: [5.2, -4.68] },
		ways: [
			['top6', 'treeLadder', 'top7'],
			['treeLadder', 'top8']
		]
	}
};

const library: Plan = {
	pad,
	shelves: {
		from: [-1.1, -2.6],
		at: north(0),
		deck: [-1.1, -2.6, 7.5, 3],
		points: {
			shelf: [1.35, -2.7],
			search: [-3.35, -2.7],
			ladder: [-0.9, -2.34],
			byShelf: [0.15, -2.7],
			bySearch: [-1.85, -2.45],
			shelvesGate: [-1.1, -1],
			shelvesLeft: [-3, -1.2],
			shelvesRight: [0.9, -1.2]
		},
		ways: [
			['n13', 'shelvesLeft', 'search', 'bySearch', 'shelvesGate', 'ladder', 'bySearch'],
			['n1', 'shelvesRight', 'shelf', 'byShelf', 'shelvesGate', 'n0'],
			['ladder', 'byShelf', 'shelvesRight'],
			['shelvesLeft', 'bySearch']
		]
	},
	pier: {
		from: [-1.2, -8.4],
		at: [6.82, -3.2],
		turn: -quarter,
		deck: [-1.2, -8.7, 2, 4.8],
		points: { pier: [-1.3, -7.8], pierGate: [-1.38, -5.7] },
		ways: [['n1', 'pierGate', 'pier']]
	},
	study: {
		from: [0.3, -0.5],
		at: north(4, -3),
		deck: [0.3, -0.5, 4.9, 3.4],
		points: {
			writing: [0, -1.9],
			studying: [1.25, 1.32],
			nap: [-0.5, 1.32],
			byWriting: [-1.75, -0.67],
			byStudying: [2.4, -0.33],
			studyEast: [2.35, 0.95],
			studyWest: [-1.8, 1.05],
			studyNorth: [-1.5, -1.8]
		},
		ways: [
			['n4', 'nap', 'studyWest', 'byWriting', 'studyNorth', 'writing'],
			['n4', 'studying', 'studyEast', 'byStudying'],
			['nap', 'studying'],
			['studyWest', 'n3'],
			['studyEast', 'n5']
		]
	},
	armchair: {
		from: [3.5, -2],
		at: north(6),
		deck: [3.5, -2.1, 4.4, 3.2],
		points: { armchair: [3.5, -1.1], byArmchair: [2.5, -0.91] },
		ways: [
			['n6', 'armchair', 'byArmchair', 'n6'],
			['n7', 'armchair'],
			['byArmchair', 'n5']
		]
	},
	globe: {
		from: [3.5, 1.2],
		at: north(-4),
		turn: quarter,
		deck: [3.5, 1.1, 3.1, 4.9],
		points: {
			globe: [3.75, 0.35],
			byGlobe: [4.5, -0.4],
			globeGate: [1.9, 0.4],
			globeSide: [3.2, -0.6]
		},
		ways: [
			['n10', 'globeGate', 'globe', 'byGlobe', 'globeSide', 'globe'],
			['n9', 'globeGate', 'globeSide']
		]
	},
	typewriter: {
		from: [0, 2.7],
		at: north(-2),
		deck: [0, 2.75, 4.7, 3.2],
		points: {
			typewriter: [-1.6, 1.6],
			byTypewriter: [0.3, 2.35],
			sorting: [0.95, 3.05],
			bySorting: [0.9, 1.95],
			typeSide: [1.85, 3.2],
			typeNorth: [-0.4, 1.55]
		},
		ways: [
			['n12', 'typeSide', 'sorting', 'bySorting', 'byTypewriter', 'typeNorth', 'typewriter'],
			['typeSide', 'bySorting', 'typeNorth'],
			['typeSide', 'n13'],
			['sorting', 'byTypewriter']
		]
	},
	archive: { from: [0, 0], at: north(-6), deck: [0, 0, 5, 2.9] },
	story: {
		from: [2.7, 2.1],
		at: south(1),
		deck: [2.7, 2, 3.7, 2.8],
		points: {
			listening: [1.2, 2],
			story: [3.2, 1.02],
			byListening: [2, 1.02],
			southEast: [2.65, 1.0],
			storyWest: [1.1, 0.9]
		},
		ways: [
			['s1', 'southEast', 'story', 's2'],
			['s0', 'storyWest', 'listening', 'byListening', 'southEast'],
			['storyWest', 'byListening', 's1']
		]
	},
	garden: {
		from: [-0.3, 6.3],
		at: south(-1),
		takes: [-0.4, 6.4, 6, 2.6],
		points: { watering: [-2.5, 6.4], garden: [-2.95, 5.4] },
		ways: [
			['s12', 'garden', 'watering'],
			['s11', 'garden']
		]
	},
	crystals: { from: [0, 0], at: south(3), takes: [0, 0, 3.4, 2.6] },
	telescope: { from: [0, 0], at: south(5), takes: [0, 0, 2.8, 2.6] },
	flowers: { from: [0, 0], at: south(-3), takes: [0, 0, 3.6, 2.4] },
	saucer: { from: [0, 0], at: south(-5), takes: [0, 0, 3.6, 2.8] },
	flag: { from: [0, 0], at: south(7), takes: [0, 0, 2, 2] },
	pond: {
		from: [6.3, 6],
		at: [0, SOUTH],
		takes: [6.3, 6, 4.4, 3.4],
		points: { river: [4.4, 6.25] },
		ways: [['low10', 'river', 'low11']]
	},
	spring: { from: [3.85, -6.15], at: [0.8, SOUTH], turn: Math.PI, takes: [3, -6.3, 2.2, 1.8] },
	tree: { from: [-4.6, -6.5], at: [0, NORTH - 5.7], takes: [-4.6, -6.5, 3, 3] }
};

export const plans = { workshop, library };

const high = {
	workshop: floors(Object.values(workshop)),
	library: floors(Object.values(library))
};
/** How high the ground is at a place, seen from the middle of a planet's flat map. */
export const floorOf = (id: keyof typeof plans) => high[id];
/** The same for a place seen from the middle of the world. */
export const ground = (x: number, z: number) =>
	x < 0 ? high.workshop(x - places.workshop.x, z) : high.library(x - places.library.x, z);
