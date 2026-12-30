import '@fontsource-variable/gabarito/wght.css';
import '@fontsource-variable/pixelify-sans';
import './style.css';
import { contact } from './contact';
import { gallery } from './gallery';
import { steer } from './steer';
import { createTour } from './tour';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const root = document.documentElement;
const narrow = matchMedia('(max-width: 720px)');
const doors = [...document.querySelectorAll<HTMLAnchorElement>('header nav a')];
const sections = [...document.querySelectorAll<HTMLElement>('main section')];

/** Reads the address: a room, or one of the projects inside it. */
function whereTo(): { place: string; item: HTMLElement | null } {
	const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
	const section = target?.closest<HTMLElement>('main section');
	return {
		place: section?.id ?? 'town',
		item: section && target !== section ? target : null
	};
}

/** Set once the planets can be drawn. They rest while a picture covers them. */
let rest = (_: boolean) => {};

async function open() {
	// The head of the page has looked for 3D graphics. Without them the page stays plain.
	if (!root.classList.contains('live')) return;

	const { createTown } = await import('./town').catch((e) => {
		root.classList.remove('live');
		throw e;
	});
	// Wired up first, so it also works if the planets fail to be built
	let point = (_: boolean) => {};
	contact((on) => point(on));

	let tour: ReturnType<typeof createTour> | null = null;
	const town = await createTown({
		canvas: $<HTMLCanvasElement>('#town'),
		stage: $('#stage'),
		corner: $('#dice'),
		hero: $('#hero'),
		picture: $('.porthole'),
		words: [...document.querySelectorAll<HTMLElement>('#hero .who > *, #launch span, header h2 a')],
		calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
		insets() {
			const panel = sections.find((s) => s.classList.contains('open'));
			if (narrow.matches)
				return panel
					? { top: 40, right: 8, bottom: panel.offsetHeight + 8, left: 8 }
					: { top: 116, right: 0, bottom: 28, left: 0 };
			return panel
				? { top: 70, right: panel.offsetWidth + 16, bottom: 40, left: 16 }
				: { top: 16, right: 16, bottom: 8, left: 16 };
		},
		onGesture(what) {
			tour?.made(what);
		},
		onRisen() {
			root.classList.add('risen');
		},
		onShown() {
			root.classList.add('shown');
		},
		onFlat(flat) {
			$('#flat').textContent = flat ? 'Tilted' : 'Flat';
			$('#flat').title = flat ? 'Tilted view' : 'Flat view';
		},
		onPick(what) {
			location.hash = what;
		},
		onHover(what) {
			for (const a of doors) a.classList.toggle('near', a.hash === `#${what}`);
		}
	});

	for (const a of doors) {
		a.addEventListener('pointerenter', () => town.hover(a.hash.slice(1)));
		a.addEventListener('pointerleave', () => town.hover(null));
	}
	for (const tag of document.querySelectorAll<HTMLElement>('.tag'))
		town.label(tag, tag.dataset.bench!);
	const panels = new ResizeObserver(() => town.refit());
	for (const s of sections) panels.observe(s);

	function rollDice() {
		const mood = town.roll();
		root.style.setProperty('--sky', mood.sky);
		$<HTMLMetaElement>('meta[name=theme-color]').content = mood.sky;
		$('#mood').textContent = mood.name;
	}
	$('#dice').addEventListener('click', rollDice);

	steer(town);
	point = town.point;
	// The words can take more or less room once their own letters are there
	document.fonts.ready.then(() => town.refit());
	tour = createTour($('#stage'), () => town.recenter(true));

	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const hero = $('#hero');
	/** How far down the planets are. Unlike the window, it stays the same while a phone's own bars come and go. */
	let below = hero.offsetHeight;
	const landed = () => root.classList.contains('landed');
	/** How far it has been scrolled, from 0 to 1. The page can end a fraction of a pixel early, and that is all the way too. */
	const gone = () => (scrollY > below - 1 ? 1 : Math.max(0, scrollY / below));
	/** Scrolling from the hero down to the planets flies the rocket. */
	const follow = () => {
		const k = gone();
		root.style.setProperty('--fly', String(k));
		root.classList.toggle('landed', k > 0.97);
		town.fly(k);
	};
	/** Counts the flights, so that a new one ends the one before. */
	let going = 0;
	let flying = false;
	const halt = () => {
		going++;
		flying = false;
	};
	const jump = (down: boolean) => {
		halt();
		scrollTo({ top: down ? below : 0, behavior: 'instant' });
		follow();
	};
	const glide = (down: boolean, long = 2600) => {
		halt();
		if (calm) return jump(down);
		const from = scrollY;
		const start = performance.now();
		const id = going;
		flying = true;
		const step = (now: number) => {
			if (id !== going) return;
			const t = Math.min(1, Math.max(0, now - start) / long);
			const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
			scrollTo({ top: from + ((down ? below : 0) - from) * e, behavior: 'instant' });
			if (t < 1) requestAnimationFrame(step);
			else flying = false;
		};
		requestAnimationFrame(step);
	};

	// Nobody is left halfway: once the scrolling stops, the rest of the way goes by itself
	let last = scrollY;
	let down = true;
	let touched = false;
	let pause = 0;
	const finish = () => {
		clearTimeout(pause);
		pause = window.setTimeout(() => {
			const k = gone();
			if (flying || touched || k <= 0 || k >= 1) return;
			glide(down ? k > 0.12 : k > 0.88, 900);
		}, 180);
	};
	addEventListener(
		'scroll',
		() => {
			if (scrollY !== last) down = scrollY > last;
			last = scrollY;
			follow();
			finish();
		},
		{ passive: true }
	);
	// Whoever scrolls takes over from a flight
	addEventListener('wheel', halt, { passive: true });
	const touch = (e: TouchEvent) => {
		touched = e.touches.length > 0;
		if (touched) halt();
		else finish();
	};
	for (const what of ['touchstart', 'touchend', 'touchcancel'] as const)
		addEventListener(what, touch, { passive: true });
	addEventListener('resize', () => {
		const was = below;
		below = hero.offsetHeight;
		// At the planets it stays there, however the window has changed
		if (below !== was && landed()) jump(true);
		else follow();
	});

	let first = true;
	let before: HTMLElement | null = null;
	function route() {
		const { place, item } = whereTo();
		root.dataset.place = place;
		root.classList.toggle('inside', place !== 'town');
		// Only the labels of this planet show.
		for (const tag of document.querySelectorAll<HTMLElement>('.tag'))
			tag.classList.toggle(
				'here',
				!!document.getElementById(tag.dataset.bench!)?.closest(`#${place}`)
			);
		root.classList.toggle('close-up', !!item);
		for (const s of sections) {
			s.classList.toggle('open', s.id === place);
			for (const a of s.querySelectorAll('article')) a.classList.toggle('shown', a === item);
		}
		// Whatever opens is at the planets
		if ((place !== 'town' || location.hash === '#gestures') && !landed()) jump(true);
		town.go(place, item?.id);
		// An address that shows the hands again
		if (location.hash === '#gestures') tour?.start();
		const section = sections.find((s) => s.id === place);
		section?.scrollTo({ top: 0 });
		// Back in the list, the keyboard goes on from the item that was open.
		const from = before && section?.querySelector<HTMLElement>(`.list a[href="#${before.id}"]`);
		if (!first) (item ?? from ?? section)?.focus({ preventScroll: true });
		before = item;
		first = false;
	}
	addEventListener('hashchange', route);
	rest = town.rest;
	addEventListener('keydown', (e) => {
		if (document.querySelector('dialog[open]')) return;
		if (e.key === 'Escape') {
			const { place, item } = whereTo();
			if (place !== 'town') location.hash = item ? place : 'town-square';
		}
		if (e.key === 'ArrowLeft') town.spin(-0.35);
		if (e.key === 'ArrowRight') town.spin(0.35);
	});
	$('#launch').addEventListener('click', (e) => {
		e.preventDefault();
		glide(true);
	});
	$('#home').addEventListener('click', () => {
		location.hash = 'town-square';
		glide(false);
	});
	route();
	follow();
	// From here on panels may slide. Before this they would slide out of view as the page opens.
	requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('settled')));
	Object.assign(window, { mindPalace: town });
}

gallery((covered) => rest(covered));
open().catch((e) => {
	root.classList.add('shown');
	throw e;
});
