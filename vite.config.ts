import { defineConfig, type Plugin } from 'vite';

/** Lets the browser fetch the islands together with the page, instead of only after its first script has run. */
const preloadIslands = (): Plugin => ({
	name: 'preload-islands',
	apply: 'build',
	transformIndexHtml: {
		order: 'post',
		handler: (_, { chunk, bundle }) =>
			(chunk?.dynamicImports ?? [])
				.flatMap((name) => {
					const lazy = bundle?.[name];
					return lazy?.type === 'chunk' ? [name, ...lazy.imports] : [];
				})
				.filter((name) => name !== chunk?.fileName && !chunk?.imports.includes(name))
				.map((name) => ({
					tag: 'link',
					attrs: { rel: 'modulepreload', crossorigin: true, href: `./${name}` },
					injectTo: 'head'
				}))
	}
});

/**
 * Keeps words from showing in a stand-in font for a moment as the page opens: they wait for their own letters, for up to
 * three seconds, and the browser fetches those together with the page.
 */
const ownLetters = (): Plugin => ({
	name: 'own-letters',
	enforce: 'pre',
	transform: (code, id) =>
		/@fontsource.*\.css$/.test(id)
			? code.replaceAll('font-display: swap', 'font-display: block')
			: null,
	transformIndexHtml: {
		order: 'post',
		handler: (_, { bundle }) =>
			Object.keys(bundle ?? {})
				.filter((name) => /-latin-wght-normal-.*\.woff2$/.test(name))
				.map((name) => ({
					tag: 'link',
					attrs: {
						rel: 'preload',
						as: 'font',
						type: 'font/woff2',
						crossorigin: true,
						href: `./${name}`
					},
					injectTo: 'head'
				}))
	}
});

export default defineConfig({
	// Relative addresses, so the same build works on github.io/portfolio and on a custom domain.
	base: './',
	plugins: [preloadIslands(), ownLetters()],
	build: {
		outDir: 'build',
		chunkSizeWarningLimit: 700,
		rolldownOptions: {
			output: {
				// three.js changes far less often than the islands, so returning visitors keep their copy.
				codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] }
			}
		}
	}
});
