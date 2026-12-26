import type { Gesture } from './town/controls';

/** Where the browser remembers that a visitor has seen this. */
const SEEN = 'seen-guide';
const seen = () => {
	try {
		return !!localStorage.getItem(SEEN);
	} catch {
		return false;
	}
};

/** What makes the gesture. `tip` is the point that rides along the track, and `size` is how much larger it is drawn. */
const HANDS = {
	one: {
		tip: [8, 3.6],
		size: 4.2,
		skin: 'M6 14V4a2 2 0 0 1 4 0v5.2a2 2 0 0 1 4 .3a2 2 0 0 1 4 .5v1a2 2 0 0 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8z',
		creases: 'M10 9.2V12M14 9.5V12M18 11v1.5',
		lit: ''
	},
	two: {
		tip: [10, 3.6],
		size: 4.2,
		skin: 'M6 14V4a2 2 0 0 1 4 0a2 2 0 0 1 4 0v5.5a2 2 0 0 1 4 .5v1a2 2 0 0 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8z',
		creases: 'M10 4v8M14 9.5V12M18 11v1.5',
		lit: ''
	},
	// A mouse with its left button held down
	mouse: {
		tip: [12, 4],
		size: 3.3,
		skin: 'M3 11a9 9 0 0 1 18 0v8a9 9 0 0 1-18 0z',
		creases: 'M3 12h18M12 2v10',
		lit: 'M12 2a9 9 0 0 0-9 9v1h9z'
	},
	// A mouse with its wheel turning
	wheel: {
		tip: [12, 4],
		size: 3.3,
		skin: 'M3 11a9 9 0 0 1 18 0v8a9 9 0 0 1-18 0z',
		creases: '',
		lit: 'M10.4 7.6a1.6 1.6 0 0 1 3.2 0v3a1.6 1.6 0 0 1-3.2 0z'
	}
};

interface Beat {
	/** The two dots, in a picture of 240 by 190. */
	from: [number, number];
	to: [number, number];
	hand: keyof typeof HANDS;
	/** How big the dots are. */
	r: number;
	/** Two quick taps instead of a slide. */
	quick?: boolean;
	/** Where the hand stays, if it doesn't ride along. */
	stay?: [number, number];
	/** A key to hold down. */
	key?: string;
}
/** Each gesture as two joined dots, like a note in a rhythm game that you hold and slide. */
const TOUCH: Partial<Record<Gesture, Beat>> = {
	turn: { from: [180, 70], to: [46, 70], hand: 'one', r: 19 },
	tilt: { from: [104, 108], to: [104, 6], hand: 'one', r: 19 },
	// Both taps land on nearly the same spot, so these two overlap.
	zoom: { from: [96, 66], to: [120, 78], hand: 'one', r: 19, quick: true },
	move: { from: [170, 92], to: [54, 34], hand: 'two', r: 25 }
};
/** The same with a mouse. Dragging also tilts, so that has no step of its own. */
const MOUSE: typeof TOUCH = {
	turn: { from: [187, 70], to: [53, 70], hand: 'mouse', r: 19 },
	zoom: { from: [80, 140], to: [80, 40], hand: 'wheel', r: 19, stay: [160, 58] },
	move: { from: [182, 88], to: [66, 34], hand: 'mouse', r: 19, key: 'Shift' }
};

const px = (at: [number, number]) => at.map((n) => `${n}px`).join();
const draw = ({ from, to, hand, r, quick, stay, key }: Beat) => {
	const { tip, size, skin, creases, lit } = HANDS[hand];
	const track = `M${from}L${to}`;
	const dot = (which: string, [x, y]: [number, number], n: number) => `
		<g class="${which}">
			<circle class="ring" cx="${x}" cy="${y}" r="${r}" />
			<circle class="burst" cx="${x}" cy="${y}" r="${r}" />
			<circle class="dot" cx="${x}" cy="${y}" r="${r}" />
			<text x="${x}" y="${y}" dy="0.36em">${n}</text>
		</g>`;
	return `
		<svg class="beat ${quick ? 'quick' : ''} ${stay ? 'stay' : ''}" viewBox="0 0 240 190" aria-hidden="true"
			style="--from: ${px(from)}; --to: ${px(to)}; --stay: ${px(stay ?? from)}">
			<path class="track" d="${track}" stroke-width="${r * 2}" />
			<path class="line" d="${track}" />
			<path class="done" d="${track}" pathLength="1" />
			${dot('second', to, 2)}
			${dot('first', from, 1)}
			${key ? `<g class="key"><rect x="4" y="142" width="78" height="38" rx="8" /><text x="43" y="161" dy="0.36em">${key}</text></g>` : ''}
			<g class="hand">
				<g transform="scale(${size}) translate(${-tip[0]} ${-tip[1]})">
					<path d="${skin}" />
					<path class="crease" d="${creases}" />
					<path class="lit" d="${lit}" />
				</g>
			</g>
		</svg>`;
};

/**
 * On the first visit, a see-through hand, or a mouse on a computer, shows one gesture at a time over darkened islands, sliding between two dots. Each step waits until the
 * visitor has made its gesture. The steps are in index.html. `done` is called at the end, but not when it is skipped.
 */
export function createTour(stage: HTMLElement, done: () => void) {
	const root = document.documentElement;
	const box = document.querySelector<HTMLElement>('#tour')!;
	const beats = matchMedia('(pointer: coarse)').matches ? TOUCH : MOUSE;
	const steps = [...box.querySelectorAll<HTMLElement>('li')].filter((step) => {
		const what = step.dataset.gesture as Gesture | undefined;
		const beat = what && beats[what];
		if (beat) step.insertAdjacentHTML('afterbegin', draw(beat));
		// The last step has no gesture.
		return beat || !what;
	});
	let at = -1;
	let timer = 0;

	const show = (i: number) => {
		at = i;
		steps.forEach((s, k) => s.classList.toggle('now', k === i));
		box.classList.remove('did');
	};
	const stop = () => {
		clearTimeout(timer);
		at = -1;
		root.classList.remove('touring');
		try {
			localStorage.setItem(SEEN, '1');
		} catch {
			// It shows again next time.
		}
	};
	const start = () => {
		clearTimeout(timer);
		show(0);
		root.classList.add('touring');
	};

	box.querySelector('button')!.addEventListener('click', stop);
	addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && at >= 0) stop();
	});
	// It gets lighter while the islands are being moved, so you see what your gesture does.
	stage.addEventListener('pointerdown', () => box.classList.add('trying'));
	for (const end of ['pointerup', 'pointercancel'])
		addEventListener(end, () => box.classList.remove('trying'));

	if (!seen()) start();
	return {
		start,
		/** The visitor has just made this gesture. */
		made(what: Gesture) {
			const step = steps[at];
			// With a mouse, one step stands for turning and tilting.
			const asked = beats[what] ? what : 'turn';
			if (step?.dataset.gesture !== asked || box.classList.contains('did')) return;
			// Hidden while an island is open or everything is still rising
			if (!box.offsetParent && getComputedStyle(box).display === 'none') return;
			box.classList.add('did');
			timer = window.setTimeout(() => {
				show(at + 1);
				if (steps[at].dataset.gesture) return;
				// The last one only says that this was all.
				done();
				timer = window.setTimeout(stop, 1600);
			}, 700);
		}
	};
}
