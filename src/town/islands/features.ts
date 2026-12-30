import { door } from '../ferry';
import { NORTH } from '../globe';
import type { Feature } from '../sites';

/**
 * Everything that has to be on each planet, however it is laid out: its decks and other things, with the points where
 * monkeys stand. `npm run planets` finds a place for each and writes it to `layouts.json`.
 */
type Features = Record<string, Feature>;

const gate = (seat: number): [x: number, z: number] => {
	const [x, z] = door(seat);
	return [x, z - NORTH];
};
/** The launch site on top. Those who live here get in at the third point of the way around it. */
const pad: Feature = {
	from: [0, 0],
	near: ['middle of the top'],
	disc: 2.3,
	points: { pad3: gate(1), pad10: gate(0) },
	ways: [
		['pad3', 'top3'],
		['pad10', 'top10']
	]
};
/** The post with the planet's name. Near the top, where it is in sight from nearly every side. */
const sign: Feature = { from: [0, 0], near: ['top'], takes: [0, 0, 1.2, 1.2] };
const quarter = Math.PI / 2;

const plots: Features = {
	plot1: { from: [0, 0], near: ['between'], takes: [0, 0, 3.2, 2.5] },
	plot2: { from: [0, 0], near: ['between', 'south', 'north'], takes: [0, 0, 3.2, 2.5] },
	plot3: { from: [0, 0], near: ['top', 'low'], takes: [0, 0, 3.2, 2.5] }
};

const { plot1: _, ...open } = plots;
const workshop: Features = {
	pad,
	// Stands where the first plot was
	terino: {
		from: [0, 0],
		near: ['between'],
		deck: [0, 0, 4, 3.8],
		points: {
			terino: [-0.37, 1.12],
			byTerino: [0.8, 1.35],
			terinoGate: [0.2, 2.25],
			rival: [1.07, -1.12],
			byRival: [-0.1, -1.35],
			rivalGate: [0.3, -2.25]
		},
		doors: ['terinoGate', 'rivalGate'],
		ways: [
			['terinoGate', 'terino', 'byTerino', 'terinoGate'],
			['rivalGate', 'rival', 'byRival', 'rivalGate']
		]
	},
	...open,
	battle: {
		from: [-1.8, -1],
		near: ['north'],
		within: [-2.4, 2.4],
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
		doors: ['battleGate', 'judgeFront'],
		ways: [
			[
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
			['battle', 'judgeFront']
		]
	},
	canary: {
		from: [1.9, 2.2],
		near: ['north'],
		within: [-1.4, 1.4],
		deck: [1.9, 2.2, 4.9, 3.2],
		points: {
			framing: [1.35, 3.26],
			hammering: [2.75, 1.7],
			toolbox: [3.4, 2.68],
			byHammering: [2.55, 3.24],
			besideBoards: [3.68, 1.54],
			canaryGate: [1.9, 4]
		},
		doors: ['canaryGate'],
		ways: [
			['canaryGate', 'framing', 'byHammering', 'canaryGate'],
			['byHammering', 'toolbox', 'besideBoards', 'hammering', 'toolbox']
		]
	},
	payback: {
		from: [2.8, -1.9],
		near: ['north'],
		deck: [2.8, -1.9, 4.6, 3.2],
		points: {
			coins: [2.5, -0.88],
			calculator: [3.73, -1.77],
			byCoins: [1.3, -0.95],
			byCalculator: [3.75, -1],
			paybackGate: [2.8, -0.1]
		},
		doors: ['paybackGate', 'byCalculator'],
		ways: [
			['paybackGate', 'coins', 'byCoins', 'paybackGate', 'byCalculator', 'calculator'],
			['coins', 'byCalculator']
		]
	},
	planing: {
		from: [-2.4, 2.2],
		near: ['north', 'south'],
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
		doors: ['planingGate', 'planingSide'],
		ways: [
			['planingGate', 'carving', 'byCarving', 'planingGate', 'planingSide', 'planingBack'],
			['planingBack', 'planing', 'byPlaning'],
			['byCarving', 'planingSide']
		]
	},
	pegs: {
		from: [1.5, -2.6],
		near: ['north', 'south'],
		deck: [1.5, -2.6, 4.9, 2.9],
		points: { pegs: [2, -2.72], byPegs: [0.95, -2.25], pegsGate: [1.5, -1] },
		doors: ['pegsGate'],
		ways: [['pegsGate', 'pegs', 'byPegs', 'pegsGate']]
	},
	drawing: {
		from: [-3.6, 0.55],
		near: ['north', 'south'],
		base: -quarter,
		deck: [-3.6, 0.35, 2.9, 4.6],
		points: { drawing: [-3.5, 0.35], byDrawing: [-3.5, -0.85], drawingGate: [-2, 0.35] },
		doors: ['drawingGate'],
		ways: [['drawingGate', 'drawing', 'byDrawing', 'drawingGate']]
	},
	paint: {
		from: [-2.2, -2.7],
		near: ['north', 'south'],
		deck: [-2.2, -2.7, 5, 2.7],
		points: {
			drill: [-3.2, -2.38],
			paint: [-1.35, -2.4],
			byDrill: [-4.34, -2.3],
			byPaint: [-0.2, -2.5],
			paintGate: [-2.2, -1.1]
		},
		doors: ['paintGate', 'byDrill'],
		ways: [
			['paintGate', 'drill', 'byDrill', 'paintGate', 'paint', 'byPaint', 'paintGate'],
			['drill', 'paint']
		]
	},
	crates: {
		from: [4.2, 1.7],
		near: ['north', 'south'],
		base: Math.PI,
		deck: [4.2, 1.7, 3.2, 2.8],
		points: { crates: [3.6, 1.05], cratesGate: [3.4, 0.1] },
		doors: ['cratesGate'],
		ways: [['cratesGate', 'crates']]
	},
	cart: {
		from: [1, 6.7],
		near: ['north', 'south'],
		base: Math.PI,
		takes: [1.7, 6.7, 6, 3],
		points: {
			grass: [-0.8, 6.5],
			cart: [1.22, 6.45],
			byGrass: [0, 7.3],
			byCart: [1.55, 7.65]
		},
		doors: ['grass'],
		ways: [['grass', 'byGrass', 'cart', 'byCart', 'byGrass']]
	},
	logs: {
		from: [-3.2, 5.9],
		near: ['south', 'north'],
		base: Math.PI,
		takes: [-3, 6, 3.8, 1.8],
		points: { logs: [-3.6, 5.2] },
		doors: ['logs']
	},
	dish: { from: [0, 0], near: ['middle of the bottom'], takes: [0, 0, 3, 2.6] },
	buggy: { from: [0, 0], near: ['between', 'north', 'south'], takes: [0, 0, 3.6, 2.4] },
	panels: { from: [0, 0], near: ['low', 'south', 'north'], takes: [0, 0, 3.8, 2.4] },
	flag: { from: [0, 0], near: ['top', 'low', 'south', 'north'], takes: [0, 0, 2, 2] },
	sign,
	forge: {
		from: [-2.6, -6.1],
		near: ['low', 'top'],
		takes: [-2.4, -6.1, 3.4, 2.4],
		points: { forge: [-1.55, -6.15] },
		doors: ['forge']
	},
	tree: {
		from: [5.2, -6.4],
		near: ['top'],
		takes: [5.2, -6.2, 3, 3],
		points: { treeLadder: [5.2, -4.68] },
		doors: ['treeLadder']
	}
};

const library: Features = {
	pad,
	...plots,
	shelves: {
		from: [-1.1, -2.6],
		near: ['north'],
		within: [-2.2, 2.2],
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
		doors: ['shelvesGate', 'shelvesLeft', 'shelvesRight'],
		ways: [
			['shelvesLeft', 'search', 'bySearch', 'shelvesGate', 'ladder', 'bySearch'],
			['shelvesRight', 'shelf', 'byShelf', 'shelvesGate'],
			['ladder', 'byShelf', 'shelvesRight'],
			['shelvesLeft', 'bySearch']
		]
	},
	pier: {
		from: [-1.2, -8.4],
		near: ['north'],
		base: -quarter,
		needs: [-1.2, -9.2, 2.6, 6.8],
		deck: [-1.2, -8.7, 2, 4.8],
		points: { pier: [-1.3, -7.8], pierGate: [-1.38, -5.7] },
		doors: ['pierGate'],
		ways: [['pierGate', 'pier']]
	},
	study: {
		from: [0.3, -0.5],
		near: ['north', 'south'],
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
		doors: ['nap', 'studying', 'studyWest', 'studyEast'],
		ways: [
			['nap', 'studyWest', 'byWriting', 'studyNorth', 'writing'],
			['studying', 'studyEast', 'byStudying'],
			['nap', 'studying']
		]
	},
	armchair: {
		from: [3.5, -2],
		near: ['north', 'low', 'south', 'top'],
		deck: [3.5, -2.1, 4.4, 3.2],
		points: { armchair: [3.5, -1.1], byArmchair: [2.5, -0.91] },
		doors: ['armchair', 'byArmchair'],
		ways: [['armchair', 'byArmchair']]
	},
	globe: {
		from: [3.5, 1.2],
		near: ['north', 'south'],
		base: quarter,
		deck: [3.5, 1.1, 3.1, 4.9],
		points: {
			globe: [3.75, 0.35],
			byGlobe: [4.5, -0.4],
			globeGate: [1.9, 0.4],
			globeSide: [3.2, -0.6]
		},
		doors: ['globeGate', 'globeSide'],
		ways: [
			['globeGate', 'globe', 'byGlobe', 'globeSide', 'globe'],
			['globeGate', 'globeSide']
		]
	},
	typewriter: {
		from: [0, 2.7],
		near: ['north', 'south', 'low'],
		deck: [0, 2.75, 4.7, 3.2],
		points: {
			typewriter: [-1.6, 1.6],
			byTypewriter: [0.3, 2.35],
			sorting: [0.95, 3.05],
			bySorting: [0.9, 1.95],
			typeSide: [1.85, 3.2],
			typeNorth: [-0.4, 1.55]
		},
		doors: ['typeSide'],
		ways: [
			['typeSide', 'sorting', 'bySorting', 'byTypewriter', 'typeNorth', 'typewriter'],
			['typeSide', 'bySorting', 'typeNorth'],
			['sorting', 'byTypewriter']
		]
	},
	archive: { from: [0, 0], near: ['low', 'north', 'south', 'top'], deck: [0, 0, 5, 2.9] },
	story: {
		from: [2.7, 2.1],
		near: ['north', 'south', 'low'],
		base: Math.PI,
		deck: [2.7, 2, 3.7, 2.8],
		points: {
			listening: [1.2, 2],
			story: [3.2, 1.02],
			byListening: [2, 1.02],
			southEast: [2.65, 1.0],
			storyWest: [1.1, 0.9]
		},
		doors: ['storyWest', 'southEast', 'story'],
		ways: [
			['southEast', 'story'],
			['storyWest', 'listening', 'byListening', 'southEast'],
			['storyWest', 'byListening']
		]
	},
	garden: {
		from: [-0.3, 6.3],
		near: ['north', 'south'],
		base: Math.PI,
		takes: [-0.4, 6.4, 6, 2.6],
		points: { watering: [-2.5, 6.4], garden: [-2.95, 5.4] },
		doors: ['garden'],
		ways: [['garden', 'watering']]
	},
	crystals: { from: [0, 0], near: ['low', 'south'], takes: [0, 0, 3.4, 2.6] },
	telescope: { from: [0, 0], near: ['top', 'north'], takes: [0, 0, 2.8, 2.6] },
	flowers: { from: [0, 0], near: ['between', 'north', 'south'], takes: [0, 0, 3.6, 2.4] },
	saucer: { from: [0, 0], near: ['low', 'south'], takes: [0, 0, 3.6, 2.8] },
	flag: { from: [0, 0], near: ['top', 'low', 'south', 'north'], takes: [0, 0, 2, 2] },
	sign,
	/** Where the rocket of the hero lands. On the side in front, because the planet waits for it that way. */
	landing: { from: [0, 0], near: ['top'], within: [-4.2, 4.2], disc: 1.25 },
	pond: {
		from: [6.3, 6],
		near: ['middle of the bottom'],
		takes: [6.3, 6, 4.4, 3.4],
		points: { river: [4.4, 6.25] },
		doors: ['river']
	},
	spring: { from: [3.85, -6.15], near: ['middle of the bottom'], takes: [3, -6.3, 2.2, 1.8] },
	tree: { from: [-4.6, -6.5], near: ['top'], takes: [-4.6, -6.5, 3, 3] }
};

export const features = { workshop, library };
