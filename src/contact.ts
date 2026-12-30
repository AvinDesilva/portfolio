/**
 * Pointing at the picture in the hero makes it glitch, and it asks "Contact?". A click shows the ways to write. A finger
 * can't point, so a tap does both at once. `upset` is told when the picture starts and stops being pointed at.
 */
export function contact(upset: (on: boolean) => void) {
	const picture = document.querySelector<HTMLElement>('.picture')!;
	const button = picture.querySelector<HTMLButtonElement>('#contact')!;
	let over = false;
	let focused = false;
	let asked = false;
	let before = false;
	const show = () => {
		const on = over || focused || asked;
		picture.classList.toggle('pointed', on);
		picture.classList.toggle('asked', asked);
		button.setAttribute('aria-expanded', String(asked));
		if (on !== before) upset((before = on));
	};
	const ask = (on: boolean) => {
		asked = on;
		show();
	};
	picture.addEventListener('pointerenter', (e) => {
		over = e.pointerType !== 'touch';
		show();
	});
	picture.addEventListener('pointerleave', () => {
		over = false;
		show();
	});
	picture.addEventListener('focusin', (e) => {
		focused = (e.target as HTMLElement).matches(':focus-visible');
		show();
	});
	picture.addEventListener('focusout', (e) => {
		if (picture.contains(e.relatedTarget as Node | null)) return;
		focused = false;
		ask(false);
	});
	// A press beside the links, on the question or between them, must not take the focus away and close them
	picture.querySelector('#ways')!.addEventListener('mousedown', (e) => e.preventDefault());
	button.addEventListener('click', () => ask(!asked));
	addEventListener('pointerdown', (e) => {
		if (asked && !picture.contains(e.target as Node)) ask(false);
	});
	picture.addEventListener('keydown', (e) => {
		if (e.key !== 'Escape' || !asked) return;
		// Or the page would take it as leaving the room in the address
		e.stopPropagation();
		button.focus();
		ask(false);
	});
}
