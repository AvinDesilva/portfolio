import { Color, MeshBasicMaterial, MeshLambertMaterial, type Material } from 'three';
import { BALL, BEND, CRUNCH, PROJECT, PROJECT_LIT, SHADED, withHearts } from './bend';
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
	/** A thin bubble of glass, of which only the rim and a glint show. */
	helmet?: boolean;
	/** Lit by the nearest lamp. */
	lamp?: boolean;
	/** Round already, such as the ground of a planet. */
	ball?: boolean;
	/** Doesn't take light, so it has no directions. */
	bright?: boolean;
}

/** How far the light of a lamp reaches. */
const GLOW = 5.6;
/**
 * Where the lamp hangs that lights a place on the flat maps: one over every other point of the middle path, on the
 * north side over the even ones and on the south side over the odd ones, and one over each pole.
 */
const LAMP = `
	{
		// An animal is lit by one lamp as a whole
		vec3 middle = flatOne;
		#ifdef USE_INSTANCING
			middle = (modelMatrix * instanceMatrix[3]).xyz;
		#endif
		toLamp = mat3(viewMatrix) * (bend(lampOver(middle)) - roundOne);
	}`;
const LAMPS = `
	vec3 lampOver(vec3 p) {
		float c = floor(p.z / 100.0 + 0.5);
		if (c > 5.0) return p + vec3(0.0, 1000.0, 0.0);
		float middle = p.x < 0.0 ? -400.0 : 400.0;
		if (c != 0.0) return vec3(middle, 3.0, c * 100.0);
		float i = (p.x - middle) / ${STEP.toFixed(5)};
		i = p.z < 0.0 ? floor(i / 2.0 + 0.5) * 2.0 : floor(i / 2.0) * 2.0 + 1.0;
		return vec3(middle + i * ${STEP.toFixed(5)}, 2.6, p.z < 0.0 ? -2.9 : 2.9);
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
		bulb: { value: new Color() }
	};

	/** Small additions to three's own materials. */
	const dress = <T extends Material>(material: T, look: Look) => {
		material.customProgramCacheKey = () => JSON.stringify(look);
		material.onBeforeCompile = (shader) => {
			withHearts(Object.assign(shader.uniforms, uniforms));
			const shared = `
				${look.fall ? 'varying vec3 flow;' : ''}
				${look.hue ? 'varying float flatX;' : ''}
				${look.lamp ? 'varying vec3 toLamp;' : ''}`;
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
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					`#include <common>
					uniform float grown;
					uniform float time;
					uniform float wind;
					${look.bright ? '' : 'uniform vec3 homes[2];'}
					${look.ball ? BALL : BEND}
					${look.lamp ? LAMPS : ''}
					${look.helmet ? 'varying vec3 out3;' : ''}
					${shared}`
				)
				.replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`)
				.replace('#include <worldpos_vertex>', look.bright ? '' : SHADED)
				.replace(
					'#include <project_vertex>',
					`${look.bright ? PROJECT : PROJECT_LIT}
					${look.hue ? 'flatX = flatOne.x;' : ''}
					${look.helmet ? 'out3 = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * position);' : ''}
					${look.lamp ? LAMP : ''}`
				);
			let fragment = shader.fragmentShader.replace(
				'#include <common>',
				`#include <common>
				uniform float hue;
				uniform float time;
				uniform vec3 lampLight;
				uniform vec3 bulb;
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
			// The same sum as a point light in three.js that reaches this far.
			if (look.lamp)
				fragment = fragment.replace(
					'#include <lights_fragment_begin>',
					`#include <lights_fragment_begin>
					{
						float far = length(toLamp);
						float fade = clamp(1.0 - pow4(far / ${GLOW.toFixed(1)}), 0.0, 1.0);
						reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * lampLight *
							saturate(dot(geometryNormal, toLamp / far)) * fade * fade / max(pow(far, 1.5), 0.01);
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
					.replace('#include <common>', '#include <common>\nvarying vec3 out3;')
					.replace(
						'#include <opaque_fragment>',
						`#include <opaque_fragment>
					{
						vec3 n = normalize(out3);
						float edge = step(0.9, length(n.xy)) * 1.7 + smoothstep(0.72, 0.9, length(n.xy)) * 0.3;
						float glint = step(0.985, dot(n, normalize(vec3(-0.55, 0.5, 0.55))));
						if (n.z < 0.0) discard;
						float see = max(edge * 0.62, glint);
						vec2 q = floor(mod(gl_FragCoord.xy, 2.0));
						float b = (mod(q.x * 2.0 + q.y * 3.0, 4.0) + 0.5) / 4.0;
						if (see < b) discard;
						gl_FragColor.rgb = mix(vec3(0.5, 0.78, 0.98), vec3(1.0), glint);
					}`
					);
			fragment = fragment.replace('#include <dithering_fragment>', CRUNCH);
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

	const water = bright({ hue: true, fall: true });
	water.transparent = true;
	return {
		uniforms,
		land: lit({ lamp: true, hue: true, grow: true, sway: true }),
		room: lit({ lamp: true, grow: true, sway: true }),
		glow: bright({ grow: true, bulb: true }),
		water,
		/** The ground of the planets. */
		ball: lit({ ball: true, lamp: true }),
		/** Whatever is up in space. */
		space: lit({}),
		/** For animals, whose colours come with each shape. */
		fur: dress(new MeshLambertMaterial(), { lamp: true }),
		/** For parts of animals that bend, and have a colour for each point. */
		skin: lit({ lamp: true }),
		helmet: plain({ helmet: true }),
		shade: plain({}, '#000'),
		/** For fireflies and other small things that shine. */
		spark: plain({ bulb: true })
	};
}
