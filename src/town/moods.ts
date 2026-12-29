export interface Mood {
	name: string;
	/** The air overhead, and the page behind everything. */
	sky: string;
	/** The brighter air towards the horizon. */
	low: string;
	/** How bright the stars are, from 0 to 1. */
	stars: number;
	/** How far the blues of islands and clouds are turned around the colour wheel, in degrees. */
	hue: number;
	sun: string;
	sunPower: number;
	fill: string;
	fillPower: number;
	/** How bright the lamps are, the colour of the light they cast, and the colour of lanterns and fireflies themselves. */
	lamps: number;
	lamp: string;
	bulb: string;
}

/** Each roll of the dice moves on to the next of these. */
export const moods: Mood[] = [
	{
		name: 'Moonlight',
		sky: '#071c33',
		low: '#2a7299',
		stars: 1,
		hue: 0,
		sun: '#d3e9ff',
		sunPower: 3.4,
		fill: '#a9cdf0',
		fillPower: 0.42,
		lamps: 34,
		lamp: '#ffb870',
		bulb: '#ffd27a'
	},
	{
		name: 'Orchid',
		sky: '#1f0f38',
		low: '#8b5299',
		stars: 1,
		hue: 78,
		sun: '#ffdcf6',
		sunPower: 3.4,
		fill: '#c9b3f2',
		fillPower: 0.42,
		lamps: 34,
		lamp: '#ff86d2',
		bulb: '#ffb0e4'
	},
	{
		name: 'Rainforest',
		sky: '#06281f',
		low: '#33896c',
		stars: 1,
		hue: -52,
		sun: '#f4ffd9',
		sunPower: 3.4,
		fill: '#b5e3c4',
		fillPower: 0.42,
		lamps: 30,
		lamp: '#c4ee62',
		bulb: '#dcf98c'
	},
	{
		name: 'Ember',
		sky: '#33101c',
		low: '#b85c48',
		stars: 1,
		hue: 152,
		sun: '#ffd9ba',
		sunPower: 3.5,
		fill: '#f0b3b0',
		fillPower: 0.4,
		lamps: 36,
		lamp: '#ff7448',
		bulb: '#ff9a6b'
	},
	{
		name: 'Daybreak',
		sky: '#17627a',
		low: '#32839a',
		stars: 0.4,
		hue: -14,
		sun: '#fff1d2',
		sunPower: 4.2,
		fill: '#cdeaf2',
		fillPower: 0.85,
		lamps: 14,
		lamp: '#8cecf2',
		bulb: '#c4fbff'
	}
];
