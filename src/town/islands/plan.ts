import { places } from '../globe';
import { landAt } from '../relief';
import { floors, type Laid, type Layout, type Site } from '../sites';
import { features } from './features';
import layouts from './layouts.json';

/** Puts everything a planet has to have where its layout says. */
function lay<T extends string>(
	all: Record<T, Omit<Site, 'at' | 'turn'>>,
	made: unknown,
	land: Laid['land']
) {
	const layout = made as Layout;
	const sites = {} as Record<T, Site>;
	for (const id in all) {
		if (!layout.sites[id]) throw new Error(`Nobody knows where ${id} is. Run npm run planets`);
		sites[id] = { ...all[id], ...layout.sites[id] };
	}
	return { layout, sites, land };
}

/** Where everything stands on each planet. */
export const plans = {
	workshop: lay(features.workshop, layouts.workshop, { seed: 3, craters: 26 }),
	library: lay(features.library, layouts.library, { seed: 8, craters: 22 })
} satisfies Record<string, Laid>;

/** How high the hills are at a place, seen from the middle of a planet's flat map. */
export const hillsOf = (id: keyof typeof plans) => (x: number, z: number) =>
	landAt(plans[id], { x, z });

/** Up and down the hills, and level on the decks. */
const over = (planet: Laid) => {
	const deck = floors(Object.values(planet.sites));
	return (x: number, z: number) => deck(x, z) + landAt(planet, { x, z });
};
const high = { workshop: over(plans.workshop), library: over(plans.library) };
/** How high the ground is at a place, seen from the middle of a planet's flat map. */
export const floorOf = (id: keyof typeof plans) => high[id];
/** The same for a place seen from the middle of the world. */
export const ground = (x: number, z: number) =>
	x < 0 ? high.workshop(x - places.workshop.x, z) : high.library(x - places.library.x, z);
