import {
	Color,
	CustomBlending,
	MeshBasicMaterial,
	MeshLambertMaterial,
	OneFactor,
	ShaderChunk,
	ZeroFactor,
	type Material
} from 'three';
import { BALL, BEND, PROJECT, PROJECT_LIT, SHADED, withHearts } from './bend';
import { FACE, R, SEAM } from './globe';
import { keeps } from './glow';
import { heightMap, TILE } from './relief';
import { STEP } from './sites';
import { LONGEST } from './water';

interface Look {
	/** The dice turn its blues and greens to other colours. */
	hue?: boolean;
	/** Comes up out of the ground as the page opens. */
	grow?: boolean;
	/** Bends and flutters in the wind, as far as each corner allows. */
	sway?: boolean;
	/** Runs down and thins out into the air. Only for what `pour` in water.ts makes. */
	fall?: boolean;
	/** Whatever is `LIT` shines in the colour of the lamps. */
	bulb?: boolean;
	/** A thin bubble of glass in flat facets: nearly clear in front, pale at the rim, and one or two that glint. */
	helmet?: boolean;
	/** Its tall parts let what is behind them through where they stand between you and the ground. */
	thin?: boolean;
	/** The light of a projector. The third number of each point says how strong it is there. */
	beam?: boolean;
	/** Drawn on every other pixel only. */
	dots?: boolean;
	/** Lit by the nearest lamp. */
	lamp?: boolean;
	/** Round already, such as the ground of a planet. */
	ball?: boolean;
	/** Doesn't take light, so it has no directions. */
	bright?: boolean;
	/** Lit from the front by lamps of its own, instead of the star. */
	board?: boolean;
	/** Gives light, so there is a glow around it, and how strong that is. */
	shines?: number;
}

/** How far the light of a lamp reaches. */
const GLOW = 4.6;
/**
 * The light of the lamps that hang near a place on the flat maps, as seen by the camera. There is one over every other
 * point of the middle path, on the north side over the even ones and on the south side over the odd ones, and one over
 * each pole.
 */
const LAMPS = `
	${BEND}
	vec3 lampOver(vec3 p, float side) {
		float middle = p.x < 0.0 ? -400.0 : 400.0;
		float i = (p.x - middle) / ${STEP.toFixed(5)};
		i = side < 0.0 ? floor(i / 2.0 + 0.5) * 2.0 : floor(i / 2.0) * 2.0 + 1.0;
		return vec3(middle + i * ${STEP.toFixed(5)}, 2.6, 2.9 * side);
	}
	float shine(vec3 lamp, vec3 at, vec3 normal) {
		// The same sum as a point light in three.js that reaches this far
		vec3 to = (viewMatrix * vec4(bend(lamp), 1.0)).xyz - at;
		float far = length(to);
		float fade = clamp(1.0 - pow4(far / ${GLOW.toFixed(1)}), 0.0, 1.0);
		return saturate(dot(normal, to / far)) * fade * fade / max(pow(far, 1.5), 0.01);
	}
	float shines(vec3 lampAt, vec3 at, vec3 normal) {
		float c = floor(lampAt.z / 100.0 + 0.5);
		if (c > 5.0) return 0.0;
		if (c != 0.0) return shine(vec3(lampAt.x < 0.0 ? -400.0 : 400.0, 3.0, c * 100.0), at, normal);
		return shine(lampOver(lampAt, -1.0), at, normal) + shine(lampOver(lampAt, 1.0), at, normal);
	}`;
/** The place on the flat maps that is lit. An animal is lit as a whole. */
const LAMP = `
	lampAt = flatOne;
	#ifdef USE_INSTANCING
		lampAt = (modelMatrix * instanceMatrix[3]).xyz;
	#endif`;
/** The same for the ground, which is round: its place on the flat maps is found by the way there from its middle. */
const GROUND = `
	{
		float middle = lampAt.x < 0.0 ? -400.0 : 400.0;
		vec3 way = normalize(lampAt - vec3(middle, 0.0, 0.0));
		float north = asin(way.y) * ${R.toFixed(1)};
		spot = abs(north) > ${SEAM.toFixed(1)}
			? vec3(middle, 0.0, north > 0.0 ? -100.0 : 100.0)
			: vec3(middle + (mod(atan(way.x, way.z) - ${FACE.toFixed(5)} + PI, PI2) - PI) * ${R.toFixed(1)}, 0.0, -north);
	}`;
/** The place on the height map, for a part of the ground. It has a map of its own for the band and for each cap. */
const RELIEF = `
	{
		vec3 way = normalize(flatBall - vec3(flatBall.x < 0.0 ? -400.0 : 400.0, 0.0, 0.0));
		float lat = asin(way.y);
		float lon = atan(way.x, way.z) - ${FACE.toFixed(5)};
		float r = (${(Math.PI / 2).toFixed(5)} - abs(lat)) * ${R.toFixed(1)};
		vec2 at = abs(lat) * ${R.toFixed(1)} < ${SEAM.toFixed(1)}
			? vec2(lon * ${R.toFixed(1)}, -lat * ${R.toFixed(1)})
			: vec2(sin(lon) * r, sign(lat) * cos(lon) * r);
		// Taken from the ground itself, because the map jumps where it goes on to another one
		vec2 dx = dFdx(at);
		vec2 dy = dFdy(at);
		float big = max(length(dx), length(dy));
		vec2 fine = big > 1.0 ? vec2(0.0) : vec2(1.0);
		// From afar the facets show the hills by themselves, and cracks would only blur them
		close = 1.0 - smoothstep(0.012, 0.03, big);
		raised = textureGrad(relief, at / ${TILE.toFixed(5)}, dx * fine / ${TILE.toFixed(5)}, dy * fine / ${TILE.toFixed(5)}).r;
	}`;
/** The light of the star, which comes to everything from the same side. */
const STARLIT = ShaderChunk.lights_fragment_begin.replace(
	'getDirectionalLightInfo( directionalLight, directLight );',
	'getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.direction = normalize( starWay );'
);
/** The way that a facet of a bubble of glass faces, bent like everything else. */
const GLASS = `
	{
		mat3 m = mat3(modelMatrix) * mat3(instanceMatrix);
		vec3 way = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))));
		out3 = normalize(mat3(viewMatrix) * (bend(flatOne + way * 0.02) - roundOne));
	}`;
/**
 * All materials of the planets. Every planet uses these same ones, so another planet needs no new shader.
 *
 * A real light in three.js would be worked out for every pixel. Here each place is lit by the nearest lamp, whose
 * place is worked out from the plan of the paths, so a pixel only pays for one.
 */
export function createLooks() {
	const uniforms = {
		hue: { value: 0 },
		/** Seconds, for the wind and the water that falls. */
		time: { value: 0 },
		/** How strong the wind is. */
		wind: { value: 1 },
		/** Seconds since things began to come up out of the ground. */
		grown: { value: 0 },
		lampLight: { value: new Color() },
		bulb: { value: new Color() },
		relief: { value: heightMap() },
		/** How strong the light of the hero's projector is. */
		beam: { value: 0 }
	};

	/** Small additions to three's own materials. */
	const dress = <T extends Material>(material: T, look: Look) => {
		material.customProgramCacheKey = () => JSON.stringify(look);
		material.onBeforeCompile = (shader) => {
			withHearts(Object.assign(shader.uniforms, uniforms));
			const shared = `
				${look.fall ? 'varying vec3 flow;' : ''}
				${look.hue ? 'varying float flatX;' : ''}
				${look.thin ? 'varying float high;\nvarying float facing;' : ''}
				${look.lamp ? 'varying vec3 lampAt;' : ''}
				${look.beam ? 'varying vec2 ray;' : ''}
				${look.ball ? 'varying vec3 flatBall;' : ''}`;
			let move = '';
			// Gusts travel over the islands the same way as the clouds in `sky.ts`. A plant leans with a gust and
			// swings back, and its leaves flutter. All of it depends only on the place, so that nothing tears.
			if (look.sway)
				move += `
				if (color.a < 1.0) {
					float both = floor((1.0 - color.a) * 65535.0 + 0.5);
					float bend = floor(both / 256.0) / 255.0;
					float loose = mod(both, 256.0) / 255.0;
					vec2 here = (modelMatrix * vec4(position, 1.0)).xz;
					const vec2 way = vec2(0.7071, -0.7071);
					float along = dot(here, way) * 0.3 + dot(here, way.yx) * 0.07;
					float gust = 0.5 + 0.3 * sin(time * 0.55 - along) + 0.2 * sin(time * 0.93 - along * 1.7 + 2.0);
					float swing = sin(time * 1.6 - along * 2.0) * (0.25 + 0.4 * gust);
					float aside = sin(time * 1.15 - along * 1.6 + 1.0) * 0.22;
					transformed.xz += (way * (gust * 0.7 - 0.2 + swing) + way.yx * aside) * bend * 0.3 * wind;
					vec3 beat = time * vec3(3.4, 2.9, 3.9) + position.zxy * 4.0 + position.yzx * 2.5;
					transformed += sin(beat) * loose * (0.015 + 0.035 * gust) * wind;
				}`;
			// Whatever stands on the ground comes up out of it, from the front of each planet to its back.
			if (look.grow)
				move += `
				if (transformed.y > 0.06) {
					float wait = abs(position.z) < 50.0 ? length(position.xz) * 0.05 : 0.6;
					float k = clamp((grown - wait) / 0.9, 0.0, 1.0) - 1.0;
					transformed.y = max(-0.3, transformed.y + (2.0 * k * k * k + k * k) * 7.0);
				}`;
			// Swells run down with the water.
			if (look.fall)
				move += `
				flow = normal;
				float fallen = ${LONGEST.toFixed(1)} * normal.y / length(normal.xz);
				transformed.xz += normalize(normal.xz) * sin(fallen * 5.0 - time * 8.5) * 0.05 * clamp(fallen, 0.0, 2.0);`;
			if (look.beam)
				move += `
				ray = position.yz;`;
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					`#include <common>
					uniform float grown;
					uniform float time;
					uniform float wind;
					${look.bright ? '' : 'uniform vec3 homes[2];\nuniform vec3 sunway;\nuniform mat3 turned;\nvarying vec3 starWay;'}
					${look.ball ? BALL : BEND}
					${look.helmet ? 'flat varying vec3 out3;' : ''}
					${shared}`
				)
				.replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`)
				.replace('#include <worldpos_vertex>', look.bright ? '' : SHADED)
				.replace(
					'#include <project_vertex>',
					`${look.bright ? PROJECT : PROJECT_LIT}
					${look.board ? 'starWay = normalize(vec3(-0.3, 0.6, 0.8));' : ''}
					${look.hue ? 'flatX = flatOne.x;' : ''}
					${look.helmet ? GLASS : ''}
					${look.thin ? 'high = flatOne.y;\nfacing = normalize(mat3(viewMatrix) * (bend(flatOne + vec3(0.0, 0.5, 0.0)) - roundOne)).z;' : ''}
					${look.lamp ? LAMP : ''}
					${look.ball ? 'flatBall = flatOne;' : ''}`
				);
			let fragment = shader.fragmentShader.replace(
				'#include <common>',
				`#include <common>
				uniform float hue;
				uniform float time;
				uniform vec3 lampLight;
				uniform vec3 bulb;
				${look.bright ? '' : 'varying vec3 starWay;'}
				${shared}`
			);
			// Turns only the blues and greens around the colour wheel, so wood, fruit and lamps keep their warmth.
			if (look.hue)
				fragment = fragment.replace(
					'#include <color_fragment>',
					`#include <color_fragment>
					{
						vec3 c = diffuseColor.rgb;
						vec3 k = vec3(0.57735);
						// Leaves go only a little way towards yellow, or the jungle would look dried up.
						float hue = hue + (flatX < 0.0 ? 1.35 : -0.5);
						float turn = hue * mix(hue < 0.0 ? 0.25 : 1.0, 1.0, smoothstep(0.4, 1.0, c.b / max(c.g, 0.001)));
						vec3 t = c * cos(turn) + cross(k, c) * sin(turn) + k * dot(k, c) * (1.0 - cos(turn));
						diffuseColor.rgb = mix(c, max(t, 0.0), smoothstep(0.0, 0.04, max(c.g, c.b) - c.r));
					}`
				);
			if (look.bulb)
				fragment = fragment.replace(
					'#include <color_fragment>',
					`#include <color_fragment>
					diffuseColor.rgb = mix(diffuseColor.rgb, bulb, step(0.999, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))));`
				);
			// Streaks of foam, each on its own strand. They get longer and faster on the way down, because
			// they are spaced by how long the water has fallen and not by how far.
			if (look.fall)
				fragment = fragment.replace(
					'#include <color_fragment>',
					`#include <color_fragment>
					float fallen = ${LONGEST.toFixed(1)} * flow.y / length(flow.xz);
					vec2 side = normalize(flow.xz);
					float strand = (side.x - side.y) * 4.5;
					float own = fract(sin(floor(strand) * 12.9898) * 43758.5453);
					{
						float run = fract(fallen * 0.9 - time * 1.53 + own);
						float foam = smoothstep(0.0, 0.1, (run - 0.4) * 0.85 - abs(fract(strand) - 0.5)) *
							(1.0 - smoothstep(0.93, 0.98, run));
						float swell = smoothstep(0.2, 1.0, sin(fallen * 5.0 - time * 8.5)) * 0.35;
						diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.92, 0.97), max(foam, swell));
					}`
				);
			// The height map in a few flat shades, dark in the cracks and light on top, as an old console would have it
			if (look.ball)
				fragment = fragment
					.replace('#include <common>', '#include <common>\nuniform sampler2D relief;')
					.replace(
						'#include <color_fragment>',
						`#include <color_fragment>
						float raised;
						float close;
						${RELIEF}
						diffuseColor.rgb *= mix(1.0, 0.52 + 0.24 * floor(raised * 4.0), close);`
					);
			if (look.lamp)
				fragment = fragment.replace('#include <common>', `#include <common>\n${LAMPS}`).replace(
					'#include <lights_fragment_begin>',
					`#include <lights_fragment_begin>
						{
							vec3 spot = lampAt;
							${look.ball ? GROUND : ''}
							reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * lampLight *
								shines(spot, -vViewPosition, geometryNormal);
						}`
				);
			if (look.fall)
				fragment = fragment.replace(
					'#include <opaque_fragment>',
					`#include <opaque_fragment>
					gl_FragColor.a = 1.0 - smoothstep(0.58, 0.95, fallen / ${LONGEST.toFixed(1)} + (own - 0.5) * 0.1);`
				);
			if (look.helmet)
				fragment = fragment
					.replace('#include <common>', '#include <common>\nflat varying vec3 out3;')
					.replace(
						'#include <opaque_fragment>',
						`#include <opaque_fragment>
					{
						// At the rim it can come out just below 0. Leaving such a facet out would make a notch in the outline.
						vec3 n = normalize(out3);
						// Each facet takes the light a little differently, so you can tell it from the next
						float light = dot(n, normalize(vec3(-0.55, 0.6, 0.55)));
						float see = 0.03 + 0.85 * pow(1.0 - max(n.z, 0.0), 1.8) + 0.12 * smoothstep(0.5, 0.95, light);
						gl_FragColor.a = min(see, 0.9);
						gl_FragColor.rgb = mix(vec3(0.5, 0.78, 0.98), vec3(0.9, 0.98, 1.0), smoothstep(-0.2, 0.9, light));
					}`
					);
			// In a pattern of dots, as old consoles drew it
			if (look.thin)
				fragment = fragment.replace(
					'#include <opaque_fragment>',
					`#include <opaque_fragment>
					{
						float gone = smoothstep(1.3, 2.0, high) * smoothstep(0.5, 0.75, facing) * 0.8;
						vec2 q = floor(mod(gl_FragCoord.xy, 2.0));
						if ((mod(q.x * 2.0 + q.y * 3.0, 4.0) + 0.5) / 4.0 < gone) discard;
					}`
				);
			if (look.dots)
				fragment = fragment.replace(
					'#include <opaque_fragment>',
					`#include <opaque_fragment>
					if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard;`
				);
			// Bands of light run down it, and all of it is a pattern of dots
			if (look.beam)
				fragment = fragment
					.replace('#include <common>', '#include <common>\nuniform float beam;')
					.replace(
						'#include <opaque_fragment>',
						`#include <opaque_fragment>
					{
						float band = step(0.5, fract(-ray.x * 1.6 - time * 0.9)) * 0.12;
						float see = (ray.y + band) * beam;
						vec2 q = floor(mod(gl_FragCoord.xy, 4.0));
						vec2 a = mod(q, 2.0);
						vec2 c = floor(q / 2.0);
						if ((4.0 * mod(a.x * 2.0 + a.y * 3.0, 4.0) + mod(c.x * 2.0 + c.y * 3.0, 4.0) + 0.5) / 16.0 > see) discard;
					}`
					);
			fragment = fragment.replace('#include <lights_fragment_begin>', STARLIT);
			// The picture remembers what shines, for `glow.ts`
			if (!look.fall && !look.helmet)
				fragment = fragment.replace(
					'#include <dithering_fragment>',
					`gl_FragColor.a = ${(look.shines ?? 0).toFixed(2)};`
				);
			shader.fragmentShader = fragment;
		};
		return material;
	};
	const lit = (look: Look) =>
		dress(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), look);
	const bright = (look: Look) =>
		dress(new MeshBasicMaterial({ vertexColors: true }), { ...look, bright: true });
	/** The same for animals, whose colours come with each shape. */
	const plain = (look: Look, color = '#fff') =>
		dress(new MeshBasicMaterial({ color }), { ...look, bright: true });

	// Blended, because dots would hide the facets and the face behind them. What shines behind it still glows.
	const helmet = plain({ helmet: true });
	helmet.transparent = true;
	helmet.depthWrite = false;
	helmet.blending = CustomBlending;
	helmet.blendSrcAlpha = ZeroFactor;
	helmet.blendDstAlpha = OneFactor;

	const water = keeps(bright({ hue: true, fall: true }));
	water.transparent = true;
	return {
		uniforms,
		land: lit({ thin: true, lamp: true, hue: true, grow: true, sway: true }),
		room: lit({ lamp: true, grow: true, sway: true }),
		glow: bright({ grow: true, bulb: true, shines: 2.2 }),
		water,
		/** The ground of the planets. */
		ball: lit({ ball: true, lamp: true }),
		/** Whatever is up in space. */
		space: lit({}),
		board: lit({ board: true }),
		/** The hero's saucer, who sits in it, and the light of its projector. They have a light of their own. */
		plates: lit({ board: true }),
		guest: dress(new MeshLambertMaterial(), { board: true }),
		beam: bright({ beam: true, shines: 0.25 }),
		/** For animals, whose colours come with each shape. */
		fur: dress(new MeshLambertMaterial(), { lamp: true }),
		/** For parts of animals that bend, and have a colour for each point. */
		skin: lit({ lamp: true }),
		helmet,
		/** Every other pixel, so the ground shows through. */
		shade: plain({ dots: true }, '#000'),
		/** For fireflies and other small things that shine. */
		spark: plain({ bulb: true, shines: 2.2 })
	};
}
