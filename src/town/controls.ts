import { clamp } from './kit';

/** How long to wait for a second tap, in milliseconds, and how far from the first it may be. */
const DOUBLE = { wait: 280, near: 32 };
/** How much closer a double tap brings you. */
const CLOSER = 2;
/** How quickly the islands come to rest after a swipe. */
const DRAG = 3.2;
/** A scroll that pauses this long, in milliseconds, is over. */
const SCROLLED = 160;
/** How far you can zoom out and in. */
const ZOOM = [0.7, 5] as const;
/** Two fingers that move together are never exactly as far apart, so they have to come this much closer to zoom out. */
const SLACK = 1.08;
/** Zooming out this much further shows that two fingers are still zooming, and not only moving. */
const STILL = 1.02;
/** Moving the view this many pixels after zooming out is meant, so it stays there. */
const STRAY = 24;
/** How far a view that is zoomed this much may be from its middle. Zooming in on one point moves it just as far. */
const away = (zoom: number) => Math.max(0, 1 - 1 / zoom);

/**
 * Whether a scroll comes from two fingers on a trackpad. A mouse wheel goes round in clicks of 120. A trackpad slides by
 * any amount, and sideways too. Browsers don't say which it is, so this is a good guess.
 */
const fromTrackpad = (e: WheelEvent) => {
	// Firefox counts a wheel in lines, but only if this is asked first.
	if (e.deltaMode) return false;
	if (e.deltaX && e.deltaY) return true;
	const { wheelDelta } = e as WheelEvent & { wheelDelta?: number };
	if (wheelDelta) return Math.abs(wheelDelta) % 120 !== 0;
	return !!e.deltaX || Math.abs(e.deltaY) < 50;
};

export type Gesture = 'turn' | 'tilt' | 'zoom' | 'move';
/** How much of each makes it a gesture and not a slip: circle parts, circle parts, times closer and pixels. */
const ENOUGH: Record<Gesture, number> = { turn: 0.4, tilt: 0.15, zoom: 0.25, move: 60 };

interface Options {
	/** Takes the touches: the canvas and the labels over it. */
	stage: HTMLElement;
	canvas: HTMLCanvasElement;
	calm: boolean;
	/** Where the middle of the view is on the screen. */
	middle: () => { cx: number; cy: number };
	/** Moves the islands over the screen by this many pixels, by changing what is in the middle. */
	slide: (x: number, y: number) => void;
	/** Brings the view back towards its middle, and leaves this much of the way there. */
	homeward: (left: number) => void;
	/** Two quick taps here. Says whether that did something. If not, it zooms in. */
	onDouble: (e: PointerEvent) => boolean;
	/** Says what a tap here does, if anything. It is done once it is sure that no second tap follows. */
	onTap: (e: PointerEvent) => (() => void) | null;
	/** How far the view can be tilted by hand, down and up. */
	tilts: [number, number];
	/** The last finger was lifted after a drag. */
	onLetGo: () => void;
	/** The visitor has just finished one of these. */
	onGesture: (what: Gesture) => void;
	/** The mouse moved over the canvas, or left it. */
	onHover: (e: PointerEvent | null) => void;
	/** Something is about to move. */
	wake: (ms?: number) => void;
}

/** Turning, tilting and zooming by touch, mouse, wheel and trackpad. */
export function createControls(o: Options) {
	const { stage, canvas } = o;
	/** What the visitor has changed by hand, on top of the view for this place. x and y move it over the screen, in measures of the world. */
	const hand = { turn: 0, tilt: 0, zoom: 1, x: 0, y: 0 };
	/** How fast the islands still turn after letting go. */
	let glide = 0;
	const gliding = () => Math.abs(glide) > 0.02;
	/** How fast they still move over the screen after a pull, in pixels a second. */
	const drift = { x: 0, y: 0 };
	const drifting = () => Math.hypot(drift.x, drift.y) > 4;
	const halt = () => {
		glide = drift.x = drift.y = 0;
	};
	/** The last tap, and what it will do if it stays the only one. */
	const tap = { time: -Infinity, x: 0, y: 0, timer: 0 };

	// One finger spins and tilts, or pulls the islands along. Two fingers zoom and move.
	const fingers = new Map<number, { x: number; y: number }>();
	let start0 = { x: 0, y: 0 };
	let moved = false;
	/** Whether dragging pulls the islands along instead of turning them: always, or only this time. */
	const pull = { always: false, now: false };
	let lastMove = 0;
	/** How much of each gesture has been made since the last report. */
	const made: Record<Gesture, number> = { turn: 0, tilt: 0, zoom: 0, move: 0 };
	const report = () => {
		for (const what of Object.keys(made) as Gesture[]) {
			if (Math.abs(made[what]) > ENOUGH[what]) o.onGesture(what);
			made[what] = 0;
		}
	};
	/** Turns and tilts by a drag of this many pixels, and says how far it turned. */
	const turn = (dx: number, dy: number) => {
		// Dragging across the whole screen turns the islands a little over halfway round.
		const by = (-dx / clamp(canvas.clientWidth, 320, 900)) * 3.6;
		hand.turn += by;
		made.turn += by;
		// A phone held sideways leaves less room to drag, so there it takes less.
		const steep = 0.003 * clamp(800 / canvas.clientHeight, 1, 1.7);
		const tilt = clamp(hand.tilt + dy * steep, ...o.tilts);
		made.tilt += tilt - hand.tilt;
		hand.tilt = tilt;
		return by;
	};
	/**
	 * Which way two fingers are zooming, how far they have got that way, how far they had when that last counted as zooming
	 * out, and how far they went on at the end of the zoom.
	 */
	const pinch = { out: false, end: 1, counted: Infinity, past: 1 };
	/** Whether the last thing done was zooming out, and how far the view was moved since. */
	let leaving = false;
	const stray = { x: 0, y: 0 };
	const leave = () => {
		leaving = true;
		stray.x = stray.y = 0;
		// Or a pull from before would carry the view away again
		drift.x = drift.y = 0;
	};
	/** Moves the view by hand. */
	const move = (dx: number, dy: number) => {
		o.slide(dx, dy);
		made.move += Math.hypot(dx, dy);
		stray.x += dx;
		stray.y += dy;
		if (Math.hypot(stray.x, stray.y) > STRAY) leaving = false;
	};
	/** Whether going to this zoom is zooming out, and not only two fingers that tremble. */
	const goesOut = (zoom: number) => {
		if (!fingers.size) return zoom < hand.zoom;
		const { out, end } = pinch;
		if (out ? zoom < end : zoom > end) pinch.end = zoom;
		else if (out ? zoom > end * SLACK : zoom < end / SLACK)
			Object.assign(pinch, { out: !out, end: zoom, counted: Infinity });
		return pinch.out && pinch.end === zoom && zoom < hand.zoom;
	};
	/**
	 * Zooming in keeps whatever is under the pointer there. Zooming out goes back the way that led in, whatever has been
	 * done since, so it always ends with everything in the middle.
	 */
	const zoomAt = (x: number, y: number, by: number) => {
		const zoom = clamp(hand.zoom * by, ...ZOOM);
		const ratio = zoom / hand.zoom;
		made.zoom += Math.log(ratio);
		if (goesOut(zoom)) {
			// Never all at once, for someone who has moved the view while it was hardly zoomed in
			const left = Math.max(away(zoom) / (away(hand.zoom) || 1), ratio ** 6);
			hand.zoom = zoom;
			if (!fingers.size || zoom < pinch.counted / STILL) {
				pinch.counted = zoom;
				leave();
			}
			o.homeward(left);
			return;
		}
		// There is no further out, but whoever tries wants everything in the middle
		pinch.past = zoom === ZOOM[0] ? Math.min(1, pinch.past * by) : 1;
		if (pinch.past < (fingers.size ? 1 / SLACK : 1)) {
			pinch.past = 1;
			leave();
		}
		if (ratio > 1 && !pinch.out) leaving = false;
		hand.zoom = zoom;
		const middle = o.middle();
		const box = canvas.getBoundingClientRect();
		o.slide((middle.cx - (x - box.left)) * (ratio - 1), (middle.cy - (y - box.top)) * (ratio - 1));
	};
	/** After zooming out to where everything is in view, the last bit of the way back goes by itself. */
	const arrive = () => {
		if (leaving && hand.zoom < SLACK) o.homeward(0);
		leaving = false;
	};
	stage.addEventListener('pointerdown', (e) => {
		if (e.pointerType === 'mouse' && e.button && e.button !== 2) return;
		if (!fingers.size) {
			pull.now = pull.always || e.shiftKey || e.button === 2;
			stage.classList.toggle('pulling', pull.now);
			moved = false;
			start0 = { x: e.clientX, y: e.clientY };
		} else moved = true;
		Object.assign(pinch, { out: false, end: hand.zoom, counted: Infinity, past: 1 });
		fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		halt();
		clearTimeout(tap.timer);
	});
	stage.addEventListener('pointermove', (e) => {
		const f = fingers.get(e.pointerId);
		if (!f) {
			if (e.pointerType === 'mouse') {
				if (e.target === canvas) o.onHover(e);
			}
			return;
		}
		if (
			!moved &&
			Math.hypot(e.clientX - start0.x, e.clientY - start0.y) < (e.pointerType === 'touch' ? 9 : 5)
		)
			return;
		if (!moved) {
			moved = true;
			f.x = e.clientX;
			f.y = e.clientY;
		}
		if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
		const dx = e.clientX - f.x;
		const dy = e.clientY - f.y;
		const gap = Math.max(8, e.timeStamp - lastMove);
		if (fingers.size === 1 && pull.now) {
			move(dx, dy);
			drift.x = drift.x * 0.6 + clamp((dx / gap) * 1000, -2400, 2400) * 0.4;
			drift.y = drift.y * 0.6 + clamp((dy / gap) * 1000, -2400, 2400) * 0.4;
		} else if (fingers.size === 1) {
			const by = turn(dx, dy);
			glide = glide * 0.6 + clamp((by / gap) * 1000, -7, 7) * 0.4;
		} else {
			const other = [...fingers].find(([id]) => id !== e.pointerId)![1];
			const was = Math.hypot(f.x - other.x, f.y - other.y);
			const is = Math.hypot(e.clientX - other.x, e.clientY - other.y);
			move(dx / 2, dy / 2);
			if (was > 10) zoomAt((e.clientX + other.x) / 2, (e.clientY + other.y) / 2, is / was);
		}
		lastMove = e.timeStamp;
		f.x = e.clientX;
		f.y = e.clientY;
		o.wake();
	});
	const release = (e: PointerEvent) => {
		if (!fingers.delete(e.pointerId)) return;
		if (!fingers.size) stage.classList.remove('pulling');
		if (e.timeStamp - lastMove > 80 || o.calm) halt();
		if (e.type === 'pointerup' && !moved && !e.button && e.target === canvas) {
			const { clientX: x, clientY: y, timeStamp: time } = e;
			if (time - tap.time < DOUBLE.wait && Math.hypot(x - tap.x, y - tap.y) < DOUBLE.near) {
				tap.time = -Infinity;
				const was = hand.zoom;
				if (o.onDouble(e)) made.zoom += Math.log(hand.zoom / was);
				else zoomAt(x, y, CLOSER);
			} else {
				Object.assign(tap, { time, x, y });
				const act = o.onTap(e);
				if (act) tap.timer = window.setTimeout(act, DOUBLE.wait);
			}
		}
		if (moved && !fingers.size) o.onLetGo();
		if (!fingers.size) {
			arrive();
			report();
		}
		o.wake(2500);
	};
	stage.addEventListener('pointerup', release);
	stage.addEventListener('pointercancel', release);
	stage.addEventListener('pointerleave', () => o.onHover(null));
	// Letting go over a label after a drag must not open it.
	stage.addEventListener(
		'click',
		(e) => {
			if (moved) {
				e.preventDefault();
				e.stopPropagation();
			}
		},
		true
	);
	for (const other of ['dragstart', 'contextmenu'])
		stage.addEventListener(other, (e) => e.preventDefault());
	/** The scroll that is going on: from a trackpad or not, and when it last moved. */
	const scroll = { pad: false, time: -Infinity, timer: 0 };
	/** A zoom without fingers on the screen has no end either, so it is over when nothing follows. */
	let zooming = 0;
	const zoomed = () => {
		clearTimeout(zooming);
		zooming = window.setTimeout(() => {
			if (fingers.size) return;
			arrive();
			o.wake(2500);
		}, SCROLLED);
	};
	stage.addEventListener(
		'wheel',
		(e) => {
			e.preventDefault();
			// A pinch on a trackpad arrives as a scroll with Ctrl held.
			const pinching = e.ctrlKey;
			if (e.timeStamp - scroll.time > SCROLLED) scroll.pad = !pinching && fromTrackpad(e);
			scroll.time = e.timeStamp;
			if (scroll.pad && !pinching) {
				// Two fingers on a trackpad do what a drag does, with nothing to hold down.
				halt();
				if (pull.always || e.shiftKey) {
					move(-e.deltaX, -e.deltaY);
				} else turn(-e.deltaX, -e.deltaY);
				clearTimeout(scroll.timer);
				scroll.timer = window.setTimeout(() => {
					if (fingers.size) return;
					o.onLetGo();
					report();
					o.wake(2500);
				}, SCROLLED);
			} else {
				const by = pinching ? -clamp(e.deltaY, -30, 30) * 0.01 : -clamp(e.deltaY, -60, 60) * 0.005;
				zoomAt(e.clientX, e.clientY, Math.exp(by));
				// A wheel has no end to wait for.
				if (Math.abs(made.zoom) > ENOUGH.zoom && !fingers.size) report();
				zoomed();
			}
			o.wake();
		},
		{ passive: false }
	);
	// Safari on a Mac tells of a pinch in its own way. On a phone the two fingers are already followed above.
	let pinched = 1;
	for (const type of ['gesturestart', 'gesturechange'])
		stage.addEventListener(type, (e) => {
			e.preventDefault();
			const { scale, clientX, clientY } = e as Event & {
				scale: number;
				clientX: number;
				clientY: number;
			};
			if (type === 'gesturechange' && !fingers.size) {
				zoomAt(clientX, clientY, scale / pinched);
				if (Math.abs(made.zoom) > ENOUGH.zoom) report();
				zoomed();
				o.wake();
			}
			pinched = scale;
		});

	return {
		hand,
		/** Makes every drag pull the islands along, or turn them again. */
		pull(on: boolean) {
			pull.always = on;
			stage.classList.toggle('pull', on);
		},
		/** Whether a finger is down. */
		get touched() {
			return fingers.size > 0;
		},
		get gliding() {
			return gliding();
		},
		get drifting() {
			return drifting();
		},
		/** Turns or moves on for `dt` seconds after a swipe. */
		coast(dt: number) {
			if (fingers.size) return;
			const slower = Math.exp(-dt * DRAG);
			if (gliding()) {
				hand.turn += glide * dt;
				glide *= slower;
			}
			if (drifting()) {
				o.slide(drift.x * dt, drift.y * dt);
				drift.x *= slower;
				drift.y *= slower;
			}
		},
		/** Zooms on what is in the middle of the view. */
		zoom(by: number) {
			const { cx, cy } = o.middle();
			const box = canvas.getBoundingClientRect();
			zoomAt(box.left + cx, box.top + cy, by);
			arrive();
		},
		/** Stops what goes on after a swipe. */
		halt,
		reset() {
			halt();
			clearTimeout(tap.timer);
			leaving = false;
			Object.assign(hand, { turn: 0, tilt: 0, zoom: 1, x: 0, y: 0 });
		}
	};
}
