import type { Gesture } from './town/controls';

/** Where the browser remembers that a visitor has seen this. */
const SEEN = 'seen-gestures';
const seen = () => {
	try {
		return !!localStorage.getItem(SEEN);
	} catch {
		return false;
	}
};

/**
 * On the first visit, a see-through hand shows one gesture at a time over darkened islands. Each step waits until the
 * visitor has made its gesture. The steps are in index.html. `done` is called at the end, but not when it is skipped.
 */
export function createTour(stage: HTMLElement, done: () => void) {
	const root = document.documentElement;
	const box = document.querySelector<HTMLElement>('#tour')!;
	const steps = [...box.querySelectorAll<HTMLElement>('li')];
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
