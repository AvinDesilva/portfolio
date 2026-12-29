import { Vector3 } from 'three';
import type { Troop } from '../crowd';
import type { Port } from '../ferry';
import { R } from '../globe';
import type { Batch } from '../kit';
import { Life } from '../life';
import type { Site } from '../sites';
import type { Trail } from '../spots';
import { library } from './library';
import { workshop } from './workshop';

type Spot = [x: number, y: number, z: number];

/** What the camera fits on screen: a point to centre on, and how much width and height to show. */
export interface View {
	/** The planet it is centred on. Without one that is the star. */
	on?: Port;
	/** The point in the middle, seen from there. */
	at: Vector3;
	w: number;
	h: number;
	/** The height to show while one planet is in front of the star and the other behind it. */
	over: number;
	/** Which side of every planet faces you: 0 for its front. */
	turn: number;
	/** How the planets go around the star, see `Orbit` in globe.ts. */
	apart: number;
	wide: number;
	high: number;
}

/** The meshes an island is made of. Everything put in them is merged, so it costs no extra draws. */
export interface Parts {
	/** Stone, grass and plants. The dice change their colours. */
	land: Batch;
	/** Wood, furniture and everything else that keeps its colour. */
	room: Batch;
	/** Whatever shines by itself. */
	glow: Batch;
	/** Water that falls off the edge and thins out. */
	water: Batch;
}

/** One island, which is a planet. All its places are measured from the middle of its flat map. */
export interface Island {
	/** The same as the id of its section in index.html, which is also its address. */
	id: Port;
	/** What its sign says, and the colour of its frame. */
	name: string;
	paint: string;
	/** The middle of its flat map, from `places` in globe.ts. */
	at: Vector3;
	/** What stands where on it. */
	plan: Record<string, Site>;
	/**
	 * For each project or note, by its id in index.html: the site it is on, where its label floats and the point to
	 * look at up close, both in the measures of that site, and the names of the spots where a monkey stays as long as
	 * someone looks.
	 */
	benches: Record<string, { site: string; label: Spot; look: Spot; spots: string[] }>;
	/** Where monkeys can walk on it, to each spot and to the launch site. */
	trail: Trail;
	land(parts: Parts): void;
	/** Furnishes it and brings its animals. Returns what moves them, which isn't called while they are off screen. */
	furnish(parts: Parts, crew: Troop): (t: number, lit: number) => void;
}

/** Every planet there is. Camera, clicks, signs, light, shadows and fireflies all follow from this list. */
export const islands: Island[] = [workshop, library];

/** Lets those who live on the planets visit each other. The troops come in the same order as `islands`. */
export function neighbours(troops: Troop[]) {
	const lives = islands.map(({ id }, i) => [id, troops[i].life!] as const);
	Life.join(Object.fromEntries(lives) as Record<Port, Life>);
}

const middle = (y = 0) => new Vector3(0, y, 0);
/** How far to the sides and up and down the planets go around the star on a wide screen. */
const WIDE = { wide: 12.2, high: 10.4 };

/**
 * The view of all planets together, and the one for a phone held upright. Widen both for a new planet. When one is in
 * front of the star, the other shows above it, so the picture has to be as high as `over` says.
 */
export const overview: View = {
	at: middle(0.6),
	w: 49,
	h: 33,
	over: 45,
	turn: 0,
	apart: 1.4,
	...WIDE
};
// On a phone one planet stays above the other, and they go around the star in a narrow curve.
export const upright: View = {
	at: middle(-0.3),
	w: 26.8,
	h: 44,
	over: 44,
	turn: 0,
	apart: 9.6,
	wide: 4.2,
	high: 0
};
/** The same for a tall phone, where one planet floats higher. */
export const tall: View = { ...upright, h: 49, over: 49, apart: 11.4 };
/** The inside screen of a folding phone: the workshop on the left and the library on the right. */
export const opened: View = { at: middle(), w: 45.6, h: 30, over: 44, turn: 0, apart: 0, ...WIDE };
/** Its front screen: only the library, as large as on the inside, so opening the phone reveals the workshop beside it. */
export const front: View = {
	on: 'library',
	at: middle(0.4),
	w: 21,
	h: 23,
	over: 23,
	turn: 0,
	apart: 0,
	...WIDE
};
/** The front screen held sideways. */
export const frontWide: View = { ...front, w: 28, h: 21, over: 21 };
/** The view of all planets from straight aside. */
export const level: View = { ...opened, w: 45.6, h: 29 };
/** The view of one planet, by its id. */
export const viewOf = (id: Port): View => ({
	on: id,
	at: middle(0.5),
	w: 2 * (R + 3),
	h: 2 * (R + 2.6),
	over: 2 * (R + 2.6),
	turn: 0,
	apart: 0,
	...WIDE
});
