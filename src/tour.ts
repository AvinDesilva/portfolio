import type { Gesture } from './town/controls';

/** Where the browser remembers that a visitor has seen this. */
const SEEN = 'seen-gesture-dots';
const seen = () => {
	try {
		return !!localStorage.getItem(SEEN);
	} catch {
		return false;
	}
};

/** One finger up, or two. The drawing is 24 wide, and `tip` is where it touches. */
const HANDS = {
	one: {
		tip: [8, 3.6],
		skin: 'M6 14V4a2 2 0 0 1 4 0v5.2a2 2 0 0 1 4 .3a2 2 0 0 1 4 .5v1a2 2 0 0 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8z',
		creases: 'M10 9.2V12M14 9.5V12M18 11v1.5'
	},
	two: {
		tip: [10, 3.6],
		skin: 'M6 14V4a2 2 0 0 1 4 0a2 2 0 0 1 4 0v5.5a2 2 0 0 1 4 .5v1a2 2 0 0 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8z',
		creases: 'M10 4v8M14 9.5V12M18 11v1.5'
	}
};
const HAND_SIZE = 4.2;

interface Beat {
	/** The two dots, in a picture of 240 by 190. */
	from: [number, number];
	to: [number, number];
	hand: keyof typeof HANDS;
	/** How big the dots are. */
	r: number;
	/** Shown only for touch, or only for a mouse. */
	only?: 'by-touch' | 'by-mouse';
}
/** Each gesture as two joined dots, like a note in a rhythm game that you hold and slide. */
const BEATS: Record<Gesture, Beat[]> = {
	turn: [{ from: [180, 70], to: [46, 70], hand: 'one', r: 19 }],
	tilt: [{ from: [104, 108], to: [104, 6], hand: 'one', r: 19 }],
	// Both taps land on nearly the same spot, so these two overlap.
	zoom: [{ from: [96, 66], to: [120, 78], hand: 'one', r: 19 }],
	move: [
		{ from: [170, 92], to: [54, 34], hand: 'two', r: 25, only: 'by-touch' },
		{ from: [170, 92], to: [54, 34], hand: 'one', r: 19, only: 'by-mouse' }
	]
};

const draw = ({ from, to, hand, r, only }: Beat) => {
	const { tip, skin, creases } = HANDS[hand];
	const track = `M${from}L${to}`;
	const dot = (which: string, [x, y]: [number, number], n: number) => `
		<g class="${which}">
			<circle class="ring" cx="${x}" cy="${y}" r="${r}" />
			<circle class="burst" cx="${x}" cy="${y}" r="${r}" />
			<circle class="dot" cx="${x}" cy="${y}" r="${r}" />
			<text x="${x}" y="${y}" dy="0.36em">${n}</text>
		</g>`;
	return `
		<svg class="beat ${only ?? ''}" viewBox="0 0 240 190" aria-hidden="true"
			style="--from: ${from.map((n) => `${n}px`)}; --to: ${to.map((n) => `${n}px`)}">
			<path class="track" d="${track}" stroke-width="${r * 2}" />
			<path class="line" d="${track}" />
			<path class="done" d="${track}" pathLength="1" />
			${dot('second', to, 2)}
			${dot('first', from, 1)}
			<g class="hand">
				<g transform="scale(${HAND_SIZE}) translate(${-tip[0]} ${-tip[1]})">
					<path d="${skin}" />
					<path class="crease" d="${creases}" />
				</g>
			</g>
		</svg>`;
};

/**
 * On the first visit, a see-through hand shows one gesture at a time over darkened islands, sliding between two dots. Each step waits until the
 * visitor has made its gesture. The steps are in index.html. `done` is called at the end, but not when it is skipped.
 */
export function createTour(stage: HTMLElement, done: () => void) {
	const root = document.documentElement;
	const box = document.querySelector<HTMLElement>('#tour')!;
	const steps = [...box.querySelectorAll<HTMLElement>('li')];
	for (const step of steps) {
		const beats = BEATS[step.dataset.gesture as Gesture];
		if (beats) step.insertAdjacentHTML('afterbegin', beats.map(draw).join(''));
	}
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
			if (step?.dataset.gesture !== what || box.classList.contains('did')) return;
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
