/**
 * Fails when the planets drift from their look: new colours, new materials or other numbers than the owner approved.
 * It only reads the code, so it takes no time. Run with `npm run look`. It can't tell whether a picture is any good.
 */
import { readdir, readFile } from 'node:fs/promises';

/** Different colours written outside the palette and the moods. Lower this when there are fewer, and don't raise it. */
const COLOURS = 200;
/** Files that make materials or textures of their own, and how many. Everything else takes them from `looks.ts`. */
const OWN = {
	'bend.ts': 1,
	'crowd.ts': 4,
	'glow.ts': 1,
	'index.ts': 1,
	'relief.ts': 1,
	'rider.ts': 5,
	'signs.ts': 2,
	'sky.ts': 1,
	'space.ts': 2
};
/** What the owner approved. Change these only when the owner asks for another look. */
const APPROVED = [
	['index.ts', 'const PIXEL = { wide: 1.35, narrow: 1.1 };', 'the size of the pixels'],
	['bend.ts', 'floor(gl_FragColor.rgb * 20.0 + b) / 20.0', 'the steps of colour'],
	['looks.ts', 'vertexColors: true, flatShading: true', 'the flat facets'],
	['relief.ts', 'export const CUTS = 13;', 'the size of the facets of the ground'],
	['space.ts', "['#4a2a78', '#7a48b0', '#a565cf']", 'the colours of the workshop'],
	['space.ts', "['#0c5a58', '#15897a', '#37b68c']", 'the colours of the library']
];

const folder = new URL('../src/town/', import.meta.url);
const names = (await readdir(folder, { recursive: true }))
	.map((name) => name.replaceAll('\\', '/'))
	.filter((name) => name.endsWith('.ts'));
const files = new Map(
	await Promise.all(
		names.map(async (name) => [name, await readFile(new URL(name, folder), 'utf8')])
	)
);
const problems = [];

const colours = new Set();
for (const [name, code] of files) {
	if (name === 'moods.ts') continue;
	const rest = name === 'kit.ts' ? code.replace(/export const ink = \{[^}]*\}/, '') : code;
	for (const [, colour] of rest.matchAll(/['"`](#[0-9a-f]{3,8})['"`]/gi))
		colours.add(colour.toLowerCase());
}
if (colours.size > COLOURS)
	problems.push(
		`${colours.size} different colours are outside the palette, and ${COLOURS} is the most. Use one from \`ink\` in kit.ts`
	);

for (const [name, code] of files) {
	if (name === 'looks.ts') continue;
	const made = code.match(/new \w*(Material|Texture)\(/g)?.length ?? 0;
	if (made > (OWN[name] ?? 0))
		problems.push(
			`${name} makes ${made} materials or textures of its own, and ${OWN[name] ?? 0} is the most. Take one from looks.ts`
		);
}

for (const [name, text, what] of APPROVED)
	if (!files.get(name)?.includes(text))
		problems.push(`${name} changes ${what}. The owner approved: ${text}`);

if (problems.length) {
	console.error(`Not the look of the planets:\n- ${problems.join('\n- ')}`);
	process.exit(1);
}
console.log(`The look holds, with ${colours.size} colours outside the palette.`);
