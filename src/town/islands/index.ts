import { Vector3 } from 'three';
import type { Troop } from '../crowd';
import type { Port } from '../ferry';
import { homes, LEVEL, R } from '../globe';
import type { Batch } from '../kit';
import { Life } from '../life';
import type { Site } from '../sites';
import type { Trail } from '../spots';
import { library } from './library';
import { workshop } from './workshop';

type Spot = [x: number, y: number, z: number];

/** What the camera fits on screen: a point to centre on, and how much width and height to show. */
export interface View {
	/** The point in the middle, before the view is turned. The planets go round with the view. */
	at: Vector3;
	w: number;
	h: number;
	/** Which side of every planet faces you: 0 for its front. */
	turn: number;
	/** From which side you look at the planets together. It moves them over the screen, but doesn't turn them. */
	from: number;
	/** How much higher the workshop floats than the library. */
	apart: number;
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

/** From here the planets are side by side, at the same height. */
const LEVELLED = -Math.PI / 4 - Math.atan2(-homes.library.z, homes.library.x);
const middle = (x = 0, y = 0, z = 0) => new Vector3(x, LEVEL + y, z);

/** The view of all planets together, and the one for a phone held upright. Widen both for a new planet. */
export const overview: View = {
	at: middle(0, 0.6),
	w: 49,
	h: 33,
	turn: 0,
	from: LEVELLED + 0.25,
	apart: 3
};
// On a phone they are stacked instead of floating side by side.
export const upright: View = {
	at: middle(0, -0.3),
	w: 26.8,
	h: 44,
	turn: 0,
	from: 0.35,
	apart: 11
};
/** The same for a tall phone, where one planet floats higher. */
export const tall: View = { ...upright, h: 49, apart: 15 };
/** The inside screen of a folding phone: the workshop on the left and the library on the right. */
export const opened: View = { at: middle(0, 0), w: 45.6, h: 30, turn: 0, from: LEVELLED, apart: 0 };
/** Its front screen: only the library, as large as on the inside, so opening the phone reveals the workshop beside it. */
export const front: View = {
	at: homes.library.clone().setY(LEVEL + 0.4),
	w: 21,
	h: 23,
	turn: 0,
	from: LEVELLED,
	apart: 0
};
/** The front screen held sideways. */
export const frontWide: View = { ...front, w: 28, h: 21 };
/** The view of all planets from straight aside. */
export const level: View = { ...opened, w: 45.6, h: 29 };
/** The view of one planet, by its id. */
export const viewOf = (id: Port): View => ({
	at: homes[id].clone().setY(LEVEL + 0.5),
	w: 2 * (R + 3),
	h: 2 * (R + 2.6),
	turn: 0,
	from: LEVELLED,
	apart: 0
});
