import {
	AmbientLight,
	Color,
	DirectionalLight,
	Group,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	Object3D,
	OrthographicCamera,
	PCFShadowMap,
	Quaternion,
	Raycaster,
	Scene,
	SphereGeometry,
	Vector2,
	Vector3,
	WebGLRenderer
} from 'three';
import { createCells } from './cells';
import { createControls, type Gesture } from './controls';
import { Crowd, Troop } from './crowd';
import type { Moment, Port } from './ferry';
import {
	facing,
	hearts,
	homes,
	LEVEL,
	LEVELLED,
	places,
	pose,
	R,
	round,
	seat,
	shade,
	SOUTH,
	SUN,
	type Orbit
} from './globe';
import { createGlow } from './glow';
import {
	islands,
	level,
	neighbours,
	overview,
	slanted,
	tall,
	upright,
	viewOf,
	type Island,
	type Parts,
	type View
} from './islands';
import { Batch, clamp, LIT, seeded } from './kit';
import { createHost, HOSTED, SHOWN } from './host';
import type { Life } from './life';
import { createLooks } from './looks';
import { moods } from './moods';
import { pelican } from './pelican';
import { pilot } from './pilot';
import { createRider } from './rider';
import { Room } from './room';
import { smooth } from './ease';
import { shuttle } from './shuttle';
import { sign } from './signs';
import { anywhere, FLOOR, put } from './sites';
import { hillsOf } from './islands/plan';
import { backdrop, WORDS } from './sky';
import { createRocket, planets } from './space';
import { travellers } from './walkers';

/** How far from the front you see a bench up close. */
const LEAN = 0.75;

/** A point on a bench, seen from the middle of the world's flat map, with its height as y. */
const spotOn = ({ at, plan }: Island, site: string, [x, y, z]: [number, number, number]) => {
	const [px, pz] = put(plan[site], x, z);
	return new Vector3(at.x + px, y, at.z + pz);
};
/** A close look at each bench: the point to look at, and the turn that brings it to the front. */
const closeUps: Record<string, { at: Vector3; on: Port; turn: number; tilt: number }> = {};
const labelSpots: Record<string, Vector3> = {};
for (const island of islands)
	for (const [id, { site, label, look }] of Object.entries(island.benches)) {
		const at = spotOn(island, site, look);
		closeUps[id] = { at, on: island.id, turn: (at.x - island.at.x) / R, tilt: -at.z / R - LEAN };
		labelSpots[id] = spotOn(island, site, label);
	}

export interface Options {
	canvas: HTMLCanvasElement;
	/** Takes the touches: the canvas and the labels over it. */
	stage: HTMLElement;
	/** The dice button. The bird is drawn where it sits. */
	corner: HTMLElement;
	/** The hero, and the room in it for the saucer and, at the bottom of that, the square picture it projects. */
	hero: HTMLElement;
	picture: HTMLElement;
	/** Space taken by the page's own panels, in pixels. Call `refit` when it changes. */
	insets: () => { top: number; right: number; bottom: number; left: number };
	calm: boolean;
	/** An island was picked, by its id. */
	onPick: (island: string) => void;
	onHover: (island: string | null) => void;
	/** The view became level, or tilted again: by its button or by a drag. */
	onFlat: (flat: boolean) => void;
	/** The visitor has just turned, tilted, zoomed or moved the islands by hand. */
	onGesture: (what: Gesture) => void;
	/** Called once, when everything has risen into place. */
	onRisen: () => void;
	/** The blocks of words that the stars dim behind: those of the hero, and the title over the planets. */
	words: HTMLElement[];
	/** Called once, when the projector in the hero comes on. */
	onShown: () => void;
}

/** How far a screen of this shape is on the way to a tall one: not at all when it is less than 1.5 times as high as wide. */
const tallness = (width: number, height: number) => clamp((height / width - 1.5) / 0.4, 0, 1);

/**
 * From this width on the planets are side by side: that of an iPhone Duo that is open and held upright. On narrower pages
 * one is above the other, unless there is no height for that.
 */
const DUO = 626;
const besideOn = (width: number, height: number) => width >= DUO || width > height;

/** The page is drawn in large pixels, as old consoles did: this many of the page's own for each. Fewer on phones. */
const PIXEL = { wide: 1.35, narrow: 1.1 };

/** How far from above you see the planets at first. */
const TILT = 0.4;
/** The last bit of tilt is skipped, so a drag comes to rest exactly level and a sideways swipe stays there. */
const SKIP = 0.12;
const tiltBy = (hand: number) => {
	const tilt = TILT + hand;
	if (tilt > TILT) return tilt;
	return tilt < 0 ? Math.min(0, tilt + SKIP) : (Math.max(0, tilt - SKIP) * TILT) / (TILT - SKIP);
};
/** How far the view goes below the planets, to see their undersides. */
const UNDER = 0.95;
/** How far the middle of the view can be moved. */
const REACH = 24;
/** How fast the planets spin by themselves, as an angle for each second: once around in two minutes, eastwards. */
const SPIN = -(Math.PI * 2) / 120;
/** Seconds for one year. The view goes along with the planets, so the stars pass by behind them. */
const YEAR = 180;
/**
 * How far the light may turn before the shadows are drawn again, as an angle for each unit of `eye.span`. The tip of a
 * shadow 4 long moves by half a pixel of the page then, however close you are, so nobody sees it jump.
 */
const SHADE = 1 / 8;
/** Seconds until everything stands in its place after the page opens. */
const RISEN = 4;
/** From 0 to 1, going a little too far before it settles. */
const settle = (t: number, over = 1.1) => {
	const k = clamp(t, 0, 1) - 1;
	return 1 + (over + 1) * k ** 3 + over * k ** 2;
};

/** Lets the page draw and answer before the next piece of work. */
const breathe = () => new Promise<void>((done) => setTimeout(done));

/** The light of the star. The planets are turned towards it while their shadows are drawn, so it stands still itself. */
function sunlight() {
	const sun = new DirectionalLight();
	sun.position.copy(SUN).multiplyScalar(30);
	sun.castShadow = true;
	// Drawn only when the planets have turned far enough to show it.
	sun.shadow.autoUpdate = false;
	const eye = new Object3D();
	eye.position.copy(sun.position);
	eye.lookAt(0, 0, 0);
	eye.updateMatrixWorld();
	const back = eye.matrixWorld.clone().invert();
	const [low, high] = [new Vector3().setScalar(Infinity), new Vector3().setScalar(-Infinity)];
	const all = R + 4;
	for (const heart of Object.values(homes)) {
		const p = heart.clone().applyMatrix4(back);
		low.min(p.clone().subScalar(all));
		high.max(p.addScalar(all));
	}
	// This looks along +z and has its x the other way round than the light's own camera.
	Object.assign(sun.shadow.camera, {
		left: -high.x,
		right: -low.x,
		top: high.y,
		bottom: low.y,
		near: Math.max(0.1, low.z),
		far: high.z
	});
	sun.shadow.camera.updateProjectionMatrix();
	sun.shadow.needsUpdate = true;
	sun.shadow.mapSize.set(2048, 2048);
	return sun;
}

/** Fireflies all around one planet. */
function fireflies(crew: Troop, first: number) {
	const rand = seeded(first + 60);
	const flies = Array.from({ length: 34 }, (_, k) => {
		const { x, z } = anywhere(rand);
		return {
			i: k * 2 + first,
			nest: new Vector3(x, 0.9 + (k % 7) * 0.4, z),
			node: crew.loose('spark', LIT, [0.08, 0.08, 0.08])
		};
	});
	return (t: number, lit: number) => {
		for (const { i, nest, node } of flies) {
			node.position.set(
				nest.x + Math.sin(t * 0.5 + i) * 0.7,
				nest.y + Math.sin(t * 0.8 + i * 2) * 0.35,
				nest.z + Math.cos(t * 0.4 + i * 1.7) * 0.7
			);
			node.scale.setScalar(Math.max(0, Math.sin(t * 1.3 + i * 2.1)) ** 0.6 * lit + 0.001);
		}
	};
}

export async function createTown(o: Options) {
	const renderer = new WebGLRenderer({
		canvas: o.canvas,
		antialias: false,
		powerPreference: 'high-performance'
	});
	renderer.autoClear = false;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	const glow = createGlow(renderer);

	const scene = new Scene();
	const tint = new Color(moods[0].sky);
	const air = backdrop(tint);
	scene.add(air.mesh);

	/** Full speed while something is being moved. Otherwise half, which saves the battery and looks the same. */
	let busyUntil = 0;
	/** Whether everything is there to be drawn. */
	let ready = false;
	const wake = (ms = 1200) => {
		busyUntil = Math.max(busyUntil, performance.now() + ms);
		if (o.calm && ready) draw(0, true);
	};

	const looks = createLooks();
	const { hue, grown, time, lampLight, bulb } = looks.uniforms;
	const crowd = new Crowd();

	/** What goes on on each planet, and the projects there. */
	const lives: { crew: Troop; life?: Life; benches: Island['benches'] }[] = [];
	/** Invisible balls that take the clicks. */
	const targets: Mesh[] = [];
	const untouched = new MeshBasicMaterial({ visible: false });
	const signs: ReturnType<typeof sign>[] = [];
	const sun = sunlight();
	const cells = createCells(sun);
	for (const [i, island] of islands.entries()) {
		const parts: Parts = {
			land: new Batch(),
			room: new Batch(),
			glow: new Batch(),
			water: new Batch()
		};
		island.land(parts);
		await breathe();
		const crew = crowd.add(new Troop(island.at, hearts[island.id]));
		const live = island.furnish(parts, crew);
		crew.life!.room = new Room(hillsOf(island.id), parts.room, parts.land);
		const flicker = fireflies(crew, i);
		lives.push({ crew, life: crew.life, benches: island.benches });
		crew.act = (t, lit) => {
			live(t, lit);
			flicker(t, lit);
		};
		await breathe();

		const group = new Group();
		group.position.copy(island.at);
		const land = parts.land.fine().build(looks.land);
		// After the room and the animals, which hide much of it, so those pixels aren't worked out twice
		land.renderOrder = 1;
		const room = parts.room.fine().build(looks.room);
		cells.add(island.id, island.at, [land, room]);
		group.add(land, room);
		group.add(parts.glow.build(looks.glow, false));
		if (!parts.water.empty) group.add(parts.water.build(looks.water, false));
		scene.add(group);
		const target = new Mesh(new SphereGeometry(R + 1.2, 24, 16), untouched);
		target.name = island.id;
		targets.push(target);
		scene.add(target);
		const [x, z] = island.plan.sign.at;
		const board = sign({ x: island.at.x + x, z }, island.name, island.paint, looks, () => wake());
		signs.push(board);
		scene.add(...board.parts);
		await breathe();
	}

	// Whoever goes from planet to planet is always drawn.
	const roamers = crowd.add(new Troop());
	const walk = travellers(roamers);
	// Whoever lives on a planet looks out for those who walk through.
	crowd.meet(walk.foresee);
	neighbours(lives.map(({ crew }) => crew));
	// Lands at the end of the library's dock, on a map of its own
	const post = crowd.add(new Troop());
	post.act = pelican(post, new Vector3(places.library.x, FLOOR, 2 * SOUTH)).act;
	const flight: Moment = { at: new Vector3(), turn: new Quaternion(), burn: 0, open: 0 };
	const { ship, move } = shuttle(roamers, looks.space, flight);
	/** The one in the saucer goes round with the planets when the view turns. */
	const sky = crowd.add(new Troop());
	const steerSaucer = pilot(sky);
	sky.act = (t) => {
		sky.node.rotation.y = eye.turn - LEVELLED;
		steerSaucer(t, saucer * settle((rise - 1.6) / 2, 0));
	};
	roamers.act = (t) => {
		walk(t);
		move(t);
	};
	const rocket = createRocket(looks.space);
	const fill = new AmbientLight();
	scene.add(
		ship,
		crowd.build(looks.fur, looks.spark, looks.skin, looks.helmet, looks.shade),
		planets(looks.ball),
		rocket.parked,
		fill,
		sun
	);
	await breathe();

	const rider = createRider();
	const cornerBox = { x: 0, y: 0, size: 0 };
	/** Extra wing beats for the climb. */
	let beats = 0;
	/** Where the bird is while everything rises: it climbs from below, swings out and settles in its corner. */
	const climb = () => {
		const k = clamp((rise - 0.5) / 3, 0, 1);
		const left = (1 - k) ** 2;
		const { x, y, size } = cornerBox;
		rider.scene.rotation.z = -0.32 * Math.sin(Math.PI * Math.min(1, k * 1.1)) * (1 - k * 0.3);
		return {
			x: x - (x - width * 0.12) * left * (1 + k * 0.8),
			y: y + (height + size * 0.3 - y) * (1 - k) ** 1.5 + Math.sin(k * Math.PI * 3) * 14 * (1 - k),
			size
		};
	};

	const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 200);
	/**
	 * What the camera does. x, y and z are the point in the middle, measured as `seat` does, and dx, dy and dz
	 * the way from there to a bench, which turns with the view. px and py move the picture over the screen, and `span` is how
	 * much of the world one pixel shows.
	 */
	const eye = {
		x: 0,
		y: 0,
		z: 0,
		dx: 0,
		dy: 0,
		dz: 0,
		px: 0,
		py: 0,
		span: 1,
		cx: 0,
		cy: 0,
		turn: 0,
		apart: 0,
		wide: 0,
		tilt: TILT
	};
	/** The planet being visited, if any. */
	let place: Island | null = null;
	/** The planet that the view turns around after it was moved there by hand, while all are shown. */
	let anchor: Port | null = null;
	/** Whether everything is seen from straight aside, without any tilt. */
	let flat = false;
	/** Whether the planets are side by side, instead of one above the other. */
	let beside = true;
	/** Until when the view glides on after that has changed, such as when a phone is unfolded. */
	let unfolding = 0;
	/** The project being looked at up close, if any. */
	let item: string | null = null;
	/** The saucer shrinks away while a planet is open, so it never floats in front of a close look. */
	let saucer = 1;
	/** How far the planets have spun by themselves since they were last shown from the front, and in all. */
	let drift = 0;
	let spun = 0;
	/** Where the planets are. */
	const orbit: Orbit = { wide: 0, apart: 0, year: 0.1 };
	const seated = (id: Port, to: Vector3) => seat(id, orbit, clamp(eye.tilt, -1, 1), to);
	/** How fast they do, from 0 to 1. They stop while someone turns them or looks at a project. */
	let pace = 1;
	/** How far the rocket has flown from the hero down to the planets. */
	let fly = 1;
	const host = createHost(looks);
	/** Seconds since the saucer of the hero set off. It waits until the hero is in view. */
	let hosted = o.calm ? HOSTED : 0;
	let shown = false;
	/** Whether the picture in the hero is being pointed at. */
	let pointed = false;
	/** Where that picture is while the page is at its top, the room above it, and how high the hero is. */
	const frameBox = { x: 0, y: 0, size: 0, free: 0, hero: 1 };
	/** And where its words are, and the title over the planets, which stays in its place. */
	const wordBoxes: {
		x: number;
		y: number;
		right: number;
		bottom: number;
		of: 'hero' | 'rocket' | 'title';
	}[] = [];
	/** How much of that title shows, from 0 to 1. */
	let titled = 0;
	let hovered: string | null = null;
	let mood = 0;
	/** Seconds since things began to rise. */
	let rise = RISEN;
	const labels: { el: HTMLElement; at: Vector3 }[] = [];
	let width = 1;
	let height = 1;
	let running = false;
	let frame = 0;
	let clock = 2;
	const scratch = { v: new Vector3(), w: new Vector3(), c: new Color(), m: new Matrix4() };
	/** Read from the page only when it changes, because asking on every frame makes the browser lay it out again. */
	let margins = o.insets();

	/** The view of all planets on an upright screen: between `upright` and `tall`, depending on its shape. */
	const stacked: View = { ...upright };

	const goal = () => {
		const i = margins;
		const w = width - i.left - i.right;
		const h = height - i.top - i.bottom;
		const all = !beside ? stacked : w < h ? slanted : flat ? level : overview;
		const close = item ? closeUps[item] : null;
		const view = place ? viewOf(place.id) : all;
		const { w: v } = scratch;
		// Everything is measured from the planet that the view turns around.
		const on = view.on ?? anchor;
		if (on) seated(on, v);
		else v.set(0, 0, 0);
		if (on === view.on) v.add(view.at);
		const { x, y, z } = v;
		if (close) round(close.at, close.at.y, v).sub(hearts[close.on]).y -= 0.5;
		else v.set(0, 0, 0);
		const size = close ? { w: 6.4, h: 5.4 } : view;
		return {
			x,
			y,
			z,
			dx: v.x,
			dy: v.y,
			dz: v.z,
			px: hand.x,
			py: hand.y,
			span: Math.max(size.w / w, size.h / h) / hand.zoom,
			cx: i.left + w / 2,
			cy: i.top + h / 2,
			turn: (close?.turn ?? view.turn + drift) + hand.turn,
			apart: view.apart,
			wide: view.wide,
			// A bench is seen from the front, and the flat view makes no difference to that
			tilt: close ? close.tilt + hand.tilt + (flat ? TILT : 0) : tiltBy(hand.tilt)
		};
	};

	/** The way from the planets to the camera. */
	const outwards = (turn: number, tilt: number) => {
		const a = Math.PI / 4 + turn;
		return new Vector3(Math.sin(a) * Math.cos(tilt), Math.sin(tilt), Math.cos(a) * Math.cos(tilt));
	};
	/** The directions of the screen: to the right and up. */
	const sides = (turn: number, tilt: number) => {
		const out = outwards(turn, tilt);
		const right = new Vector3(Math.cos(Math.PI / 4 + turn), 0, -Math.sin(Math.PI / 4 + turn));
		return { out, right, up: out.clone().cross(right) };
	};

	/** Turns the view around this planet from now on, or around the middle. The picture stays as it is. */
	const pivot = (id: Port | null) => {
		if (id === anchor) return;
		const middle = ({ turn, x, y, z }: ReturnType<typeof goal>) =>
			facing(turn, new Vector3(x, y, z));
		const to = goal();
		const { right, up } = sides(to.turn, to.tilt);
		const before = middle(to);
		anchor = id;
		const next = goal();
		const way = middle(next).sub(before);
		const [mx, my] = [way.dot(right), way.dot(up)];
		hand.x -= mx;
		hand.y -= my;
		Object.assign(eye, { x: next.x, y: next.y, z: next.z, px: eye.px - mx, py: eye.py - my });
	};
	/** When a planet is in the middle, the view turns around that one from now on, so it spins where it is. */
	const settleOn = () => {
		if (place) return;
		const { turn, tilt, x, y, z } = goal();
		const { right, up } = sides(turn, tilt);
		const middle = facing(turn, new Vector3(x, y, z));
		middle.y += LEVEL;
		const near = (Object.keys(hearts) as Port[])
			.map((id) => {
				const way = hearts[id].clone().sub(middle);
				return { id, far: Math.hypot(way.dot(right) - hand.x, way.dot(up) - hand.y) };
			})
			.sort((a, b) => a.far - b.far)[0];
		if (near.far <= R) pivot(near.id);
	};
	/** Moves the planets over the screen by this many pixels. */
	const slide = (dx: number, dy: number) => {
		const { span } = goal();
		// Measured from another planet it can already be further, and then it goes no further but doesn't jump back
		const within = (was: number, by: number) => {
			const most = Math.max(REACH, Math.abs(was));
			return clamp(was + by, -most, most);
		};
		hand.x = within(hand.x, -dx * span);
		hand.y = within(hand.y, dy * span);
		settleOn();
	};
	/** Brings the view back towards where it was first centered, and leaves this much of the way there. */
	const homeward = (left: number) => {
		if (!place) pivot(null);
		hand.x *= left;
		hand.y *= left;
		settleOn();
	};
	/**
	 * Brings a whole planet to the middle and close, and says whether it did. It doesn't when no planet is there, or when it
	 * is already as large as that.
	 */
	const focus = (id: string | null) => {
		if (place || !id) return false;
		const i = margins;
		const room = Math.min(width - i.left - i.right, height - i.top - i.bottom);
		const zoom = (hand.zoom * goal().span * room) / (2 * (R + 1));
		if (hand.zoom > zoom * 0.9) return false;
		pivot(id as Port);
		Object.assign(hand, { x: 0, y: 0, zoom });
		return true;
	};

	const aim = () => {
		const { out, right, up } = sides(eye.turn, eye.tilt);
		const { v: middle, m } = scratch;
		for (const key of ['apart', 'wide'] as const) orbit[key] = eye[key];
		pose(eye.turn, clamp(eye.tilt, -1, 1), orbit, (settle((rise - 0.1) / 1.9) - 1) * 30);
		facing(eye.turn, middle.set(eye.x, eye.y, eye.z));
		middle.x += eye.dx;
		middle.y += eye.dy + LEVEL;
		middle.z += eye.dz;
		middle.addScaledVector(right, eye.px).addScaledVector(up, eye.py);
		camera.position.copy(middle).addScaledVector(out, 70);
		camera.quaternion.setFromRotationMatrix(m.makeBasis(right, up, out));
		camera.left = -eye.cx * eye.span;
		camera.right = (width - eye.cx) * eye.span;
		camera.top = eye.cy * eye.span;
		camera.bottom = -(height - eye.cy) * eye.span;
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
	};

	/** Grows everything out of the ground, piece by piece. Nothing to do once it has. */
	let lifted = -1;
	const lift = () => {
		if (rise === lifted) return;
		lifted = rise;
		grown.value = rise - 1.2;
		sun.shadow.intensity = clamp((rise - 3.2) / 0.6, 0, 1);
		crowd.rise((i) => Math.max(0.0001, settle((rise - 2.4 - (i % 13) * 0.07) / 0.6, 2)));
	};

	/** Fits the view of the stacked planets to the shape of the screen. */
	const stack = () => {
		const k = tallness(width, height);
		for (const key of ['w', 'h', 'apart'] as const)
			stacked[key] = upright[key] + (tall[key] - upright[key]) * k;
	};

	/** How bright the lamps are, and the colour of their light. */
	let lamps = 0;
	const lamp = new Color(moods[0].lamp);
	const paint = (blend: number) => {
		const g = moods[mood];
		tint.lerp(scratch.c.set(g.sky), blend);
		air.uniforms.stars.value += (g.stars - air.uniforms.stars.value) * blend;
		sun.color.lerp(scratch.c.set(g.sun), blend);
		fill.color.lerp(scratch.c.set(g.fill), blend);
		sun.intensity += (g.sunPower - sun.intensity) * blend;
		fill.intensity += (g.fillPower - fill.intensity) * blend;
		hue.value += ((g.hue * Math.PI) / 180 - hue.value) * blend;
		lamps += (g.lamps - lamps) * blend;
		lamp.lerp(scratch.c.set(g.lamp), blend);
		bulb.value.lerp(scratch.c.set(g.bulb), blend);
		lampLight.value.copy(lamp).multiplyScalar(lamps);
	};

	/** Moves everything `dt` seconds on and draws it. */
	const draw = (dt: number, snap = false) => {
		const step = o.calm ? 0 : dt;
		clock += step;
		controls.coast(dt);
		const blend = snap ? 1 : 1 - Math.exp(-dt * 6);
		// Slow enough to be seen after the phone has been opened
		const glide = performance.now() < unfolding ? 1 - Math.exp(-dt * 2.5) : blend;
		// While a finger is down the planets follow it exactly.
		const held = snap || controls.touched || controls.gliding ? 1 : glide;
		const follow = snap || controls.touched || controls.drifting ? 1 : glide;
		const rests = item || controls.touched || controls.gliding || controls.drifting;
		pace = rests ? 0 : Math.min(1, pace + step / 2.5);
		// They wait for the rocket while they are out of sight, turned as at first, so it lands on the side in front
		if (fly < 0.02) {
			const was = eye.turn;
			drift = pace = hand.turn = 0;
			eye.turn = goal().turn;
			// The stars are in sight, so they stay where they are
			spun += eye.turn - was;
		}
		const by = SPIN * step * smooth(pace);
		drift += by;
		spun += by;
		eye.turn += by;
		orbit.year += (step * smooth(pace)) / YEAR;
		const to = goal();
		for (const key of Object.keys(eye) as (keyof typeof eye)[])
			eye[key] += (to[key] - eye[key]) * (key === 'turn' ? held : follow);
		if (rise < RISEN) {
			rise = Math.min(RISEN, rise + dt);
			if (rise === RISEN) o.onRisen();
		}
		const drop = (1 - fly) * height * 1.15;
		eye.cy += drop;
		aim();
		eye.cy -= drop;
		saucer += ((place ? 0 : 1) - saucer) * blend;
		paint(snap ? 1 : 1 - Math.exp(-dt * 3));
		lift();
		const now = performance.now();
		const moved = shade(snap ? 0 : eye.span * SHADE);
		// Everything is drawn while it comes up
		if (cells.look(camera, moved, rise < RISEN)) sun.shadow.needsUpdate = true;
		for (const target of targets) target.position.copy(hearts[target.name as Port]);
		for (const one of signs) one.turn(camera);
		air.uniforms.time.value = clock;
		crowd.update(clock, clamp(rise - 3, 0, 1), camera);
		time.value = clock;
		// The stars stay where they are while the planets spin by themselves, but pass by as they travel
		air.uniforms.turn.value = (spun - eye.turn) / (Math.PI * 2) + orbit.year;
		renderer.getDrawingBufferSize(air.uniforms.size.value);
		const dots = renderer.getPixelRatio();
		// As the page shows them: the rocket's label is gone soon after the start, and the title is only there at the planets
		titled += ((fly > 0.97 && !place ? 1 : 0) - titled) * blend;
		const shows = { hero: 1, rocket: Math.max(0, 1 - fly * 8), title: titled };
		wordBoxes.forEach(({ x, y, right, bottom, of }, i) => {
			const up = of === 'title' ? 0 : fly * frameBox.hero;
			air.uniforms.shows.value[i] = shows[of];
			air.uniforms.words.value[i].set(x, y - up, right, bottom - up).multiplyScalar(dots);
		});
		glow.frame();
		renderer.clear();
		rocket.place(fly, width, height, clock, camera, eye.span);
		renderer.render(scene, camera);
		if (fly < 1) {
			renderer.clearDepth();
			renderer.render(rocket.scene, rocket.camera);
		}
		if (fly < 0.5 && hosted < HOSTED) {
			hosted += dt;
			busyUntil = Math.max(busyUntil, now + 100);
		}
		if (hosted >= SHOWN && !shown) {
			shown = true;
			o.onShown();
		}
		if (frameBox.size && fly < 0.98) {
			const { x, y, size, free, hero } = frameBox;
			host.place(hosted, clock, step, width, height, { x, y: y - fly * hero, size, free }, pointed);
			renderer.clearDepth();
			renderer.render(host.scene, host.camera);
		}
		if (cornerBox.size && fly > 0.96) {
			if (rise < RISEN) beats += step * 0.8;
			rider.animate(clock + beats, step);
			const { x, y, size } = climb();
			glow.frame({ x, y: height - y - size, size });
			renderer.clearDepth();
			renderer.render(rider.scene, rider.camera);
		}
		glow.show();
		for (const { el, at } of labels) {
			const p = round(at, at.y, scratch.v);
			// Out of sight on the far side of its planet
			const away = p.distanceToSquared(camera.position) > 70 ** 2 + 2 && !item;
			el.classList.toggle('behind', away);
			p.project(camera);
			el.style.transform = `translate(${(((p.x + 1) / 2) * width).toFixed(1)}px, ${(((1 - p.y) / 2) * height).toFixed(1)}px)`;
		}
	};

	let last = 0;
	const tick = (now: number) => {
		if (!running) return;
		frame = requestAnimationFrame(tick);
		if (now > busyUntil && !controls.touched && !rider.rolling && now - last < 30) return;
		// On a busy device the first frame can carry a time from before the start, and time must not run backwards.
		const dt = clamp((now - last) / 1000, 0, 0.06);
		last = now;
		draw(dt);
	};
	const start = () => {
		if (o.calm) return draw(0, true);
		if (running) return;
		running = true;
		last = performance.now();
		frame = requestAnimationFrame(tick);
	};
	const stop = () => {
		running = false;
		cancelAnimationFrame(frame);
	};

	/** Reads where the page's own panels and the dice button are. */
	const measure = () => {
		margins = o.insets();
		const r = o.corner.getBoundingClientRect();
		const c = o.canvas.getBoundingClientRect();
		Object.assign(cornerBox, {
			x: r.left - c.left,
			y: r.top - c.top,
			size: Math.min(r.width, r.height)
		});
		const page = o.hero.getBoundingClientRect();
		// From the frame around it, because the picture itself is squeezed while it comes on
		const box = o.picture.getBoundingClientRect();
		Object.assign(frameBox, {
			x: box.left - page.left,
			y: box.bottom - box.width - page.top,
			size: box.width,
			free: box.height - box.width,
			hero: page.height
		});
		// The letters themselves, because a block is as wide as the page
		const letters = document.createRange();
		o.words.slice(0, WORDS).forEach((el, i) => {
			letters.selectNodeContents(el);
			const b = letters.getBoundingClientRect();
			const of = !o.hero.contains(el) ? 'title' : el.closest('#launch') ? 'rocket' : 'hero';
			const from = of === 'title' ? c : page;
			wordBoxes[i] = {
				x: b.left - from.left,
				y: b.top - from.top,
				right: b.right - from.left,
				bottom: b.bottom - from.top,
				of
			};
		});
	};
	const resize = () => {
		const before = width;
		width = o.canvas.clientWidth || 1;
		height = o.canvas.clientHeight || 1;
		const was = beside;
		beside = besideOn(width, height);
		if (beside !== was && before > 1 && !o.calm) unfolding = performance.now() + 2500;
		// What was moved by hand was seen from another place.
		if (beside !== was && !place) settleView();
		renderer.setPixelRatio(1 / (width < 720 ? PIXEL.narrow : PIXEL.wide));
		renderer.setSize(width, height, false);
		glow.resize();
		measure();
		stack();
		if (performance.now() < unfolding) {
			// Stays where it was, counted from the right edge, and glides from there. The size can change in several steps.
			eye.cx += width - before;
			draw(0);
			wake(2500);
		} else draw(0, true);
	};

	const ray = new Raycaster();
	const pointer = new Vector2();
	/** The island under the pointer, if any. */
	const hit = (e: { clientX: number; clientY: number }): string | null => {
		const box = o.canvas.getBoundingClientRect();
		pointer.set(((e.clientX - box.left) / width) * 2 - 1, 1 - ((e.clientY - box.top) / height) * 2);
		ray.setFromCamera(pointer, camera);
		return ray.intersectObjects(targets)[0]?.object.name ?? null;
	};
	const hover = (name: string | null) => {
		if (name === hovered) return;
		hovered = name;
		o.canvas.style.cursor = name ? 'pointer' : '';
		o.onHover(name);
		wake();
	};

	const controls = createControls({
		stage: o.stage,
		canvas: o.canvas,
		calm: o.calm,
		middle: goal,
		onGesture: o.onGesture,
		slide,
		homeward,
		onDouble(e) {
			const id = hit(e);
			if (focus(id)) return true;
			// Beside the planets it goes back to all of them, unless they are all there already
			const home = !anchor && hand.zoom < 1.15 && Math.hypot(hand.x, hand.y) < 1;
			if (id || home) return false;
			homeward(0);
			hand.zoom = 1;
			return true;
		},
		onTap(e) {
			const id = hit(e);
			return id && id !== place?.id ? () => o.onPick(id) : null;
		},
		tilts: [-TILT - UNDER, 0.55],
		onLetGo() {
			if (item) return;
			const on = Math.abs(tiltBy(hand.tilt)) < 0.1;
			// Exactly level, however little was missing
			if (on) hand.tilt = -TILT;
			if (on !== flat) setFlat(on);
		},
		onHover(e) {
			hover(e && hit(e));
		},
		wake
	});
	const { hand } = controls;
	/** Undoes what was changed by hand, and comes back the short way round. */
	const settleView = () => {
		controls.reset();
		drift = pace = 0;
		if (flat) hand.tilt = -TILT;
		eye.turn = ((((eye.turn + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
	};

	// Lets the graphics card get everything ready while the page still answers.
	glow.frame();
	await Promise.all([
		renderer.compileAsync(scene, camera),
		renderer.compileAsync(rider.scene, rider.camera),
		renderer.compileAsync(host.scene, host.camera)
	]);
	ready = true;
	document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
	new ResizeObserver(resize).observe(o.canvas);
	// The first picture is of the finished place, which also draws the shadows. Nobody sees it.
	resize();
	if (o.calm) o.onRisen();
	else {
		rise = 0;
		draw(0, true);
		wake(RISEN * 1000 + 600);
	}
	start();

	const setFlat = (on: boolean) => {
		flat = on;
		o.onFlat(on);
	};

	return {
		/** Moves the camera to an island, or to one project on it. Any other id shows them all. */
		go(to: string, id: string | null = null) {
			place = islands.find((one) => one.id === to) ?? null;
			anchor = null;
			item = id;
			for (const { life, benches } of lives) life?.watch(benches[id ?? '']?.spots ?? []);
			settleView();
			measure();
			wake(1800);
		},
		/** Back to how this place is first shown: centered, not turned and at its own size. `tilted` also ends the flat view. */
		recenter(tilted = false) {
			if (tilted && flat) setFlat(false);
			anchor = null;
			settleView();
			wake(1800);
		},
		/** Whether dragging pulls the islands along instead of turning them. */
		pull: controls.pull,
		/** Moves the view by this many pixels. */
		move(x: number, y: number) {
			slide(x, y);
			wake();
		},
		zoom(by: number) {
			controls.zoom(by);
			wake();
		},
		/** Shows everything from straight aside, or tilted again. */
		flatten() {
			setFlat(!flat);
			settleView();
			wake(1800);
		},
		hover,
		/** Upsets the picture in the hero while it is being pointed at. */
		point(on: boolean) {
			pointed = on;
			wake();
		},
		fly(k: number) {
			fly = k;
			air.uniforms.fly.value = k;
			wake(600);
		},
		roll() {
			mood = (mood + 1) % moods.length;
			rider.roll(o.calm);
			if (!o.calm) crowd.startle(clock);
			wake(2500);
			return moods[mood];
		},
		/** Turns the islands by hand, for the arrow keys and buttons. */
		spin(by: number) {
			hand.turn += by;
			wake();
		},
		/** Keeps `el` floating over the bench with this id. */
		label(el: HTMLElement, bench: string) {
			labels.push({ el, at: labelSpots[bench] });
			wake();
		},
		/** Call this when a panel of the page has changed its size. */
		refit() {
			measure();
			wake();
		},
		/** Stops drawing while something covers the islands. */
		rest(covered: boolean) {
			if (covered) stop();
			else start();
		},
		/** For tests: where the middle of each planet is on the page, in pixels from the middle of the view, and the zoom. */
		seen() {
			const at = (id: Port) => {
				const p = hearts[id].clone().project(camera);
				return [((p.x + 1) / 2) * width - eye.cx, ((1 - p.y) / 2) * height - eye.cy].map(
					Math.round
				);
			};
			return { workshop: at('workshop'), library: at('library'), zoom: hand.zoom, anchor };
		},
		/** For tests and pictures: stops the loop and draws one exact moment, turned or still rising. */
		still(at: number, turn = 0, risen = RISEN, since = HOSTED) {
			stop();
			hosted = since;
			rise = risen;
			clock = at;
			hand.turn = turn;
			renderer.info.autoReset = false;
			renderer.info.reset();
			draw(0, true);
			return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
		}
	};
}
