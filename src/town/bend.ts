import { MeshDepthMaterial, RGBADepthPacking, Vector3 } from 'three';
import { turned, FACE, hearts, homes, out, R, star, sunways } from './globe';
import { plans } from './islands/plan';
import { put } from './sites';

const { pier } = plans.library.sites;
const [x, z] = put(pier, -1.2, -10.88);
/** Where the pelican lands: at the end of the dock, on the band of the library, and which way it comes in, as an angle. */
export const landing = { x, z, turn: pier.turn ?? 0 };
/** How far around there it goes along with the ground. */
const NEAR = 2.6;

const n = (x: number) => x.toFixed(5);
const vec = ({ x, y, z }: Vector3) => `vec3(${n(x)}, ${n(y)}, ${n(z)})`;
const up = out(landing);
const south = new Vector3(0, 1, 0).addScaledVector(up, -up.y).normalize().negate();
const east = up.clone().cross(south);
/** The two directions of its own map, in which it always comes in from the north. */
const [cos, sin] = [Math.cos(landing.turn), Math.sin(landing.turn)];
const aside = east.clone().multiplyScalar(cos).addScaledVector(south, -sin);
const ahead = east.clone().multiplyScalar(sin).addScaledVector(south, cos);

/** Wraps the flat maps around the planets, as `round` in globe.ts does. */
export const BEND = `
	uniform vec3 hearts[2];
	vec3 bend(vec3 p) {
		vec3 heart = p.x < 0.0 ? hearts[0] : hearts[1];
		float c = floor(p.z / 100.0 + 0.5);
		if (c > 5.0) return p - vec3(floor(p.x / 400.0 + 0.5) * 400.0, 0.0, 1000.0);
		float x = p.x - (p.x < 0.0 ? -400.0 : 400.0);
		float z = p.z - c * 100.0;
		float h = ${n(R)} + p.y;
		if (c == 0.0) {
			float lon = x / ${n(R)} + ${n(FACE)};
			float lat = -z / ${n(R)};
			return heart + h * vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
		}
		float r = max(0.00001, length(vec2(x, z)));
		if (c > 1.0) {
			// Whoever flies off from here leaves in a straight line instead of going round
			float over = max(0.0, r - ${n(NEAR)});
			float a = (r - over) / ${n(R)};
			vec3 to = (x * ${vec(aside)} + z * ${vec(ahead)}) / r;
			return heart + h * (cos(a) * ${vec(up)} + sin(a) * to) + over * (cos(a) * to - sin(a) * ${vec(up)});
		}
		float a = r / ${n(R)};
		vec2 to = vec2(x, -c * z) / r;
		const vec2 face = vec2(${n(Math.cos(FACE))}, ${n(Math.sin(FACE))});
		return heart + h * vec3((to.x * face.x + to.y * face.y) * sin(a), -c * cos(a), (to.y * face.x - to.x * face.y) * sin(a));
	}
	vec3 flatOne;
	vec3 roundOne;`;
/** The planets' balls are not bent: they are round already, with their middles where the flat maps have theirs. */
export const BALL = `
	vec3 flatOne;
	vec3 roundOne;
	uniform vec3 hearts[2];
	vec3 bend(vec3 p) {
		return p + (p.x < 0.0 ? hearts[0] + vec3(400.0, 0.0, 0.0) : hearts[1] - vec3(400.0, 0.0, 0.0));
	}`;
/** Takes the place of three's own projection. */
export const PROJECT = `
	vec4 flatAt = vec4(transformed, 1.0);
	#ifdef USE_INSTANCING
		flatAt = instanceMatrix * flatAt;
	#endif
	flatAt = modelMatrix * flatAt;
	flatOne = flatAt.xyz;
	roundOne = bend(flatOne);
	vec4 mvPosition = viewMatrix * vec4(roundOne, 1.0);
	gl_Position = projectionMatrix * mvPosition;`;
/** The same for what is lit and round: its directions turn with the ground too. */
export const PROJECT_LIT = `${PROJECT}
	{
		vec3 upright = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
		transformedNormal = normalize(mat3(viewMatrix) * (bend(flatOne + upright * 0.02) - roundOne));
		#ifndef FLAT_SHADED
			vNormal = transformedNormal;
		#endif
		vec3 to = flatOne.x < 0.0 ? sunways[0] : sunways[1];
		if (flatOne.z > 500.0) {
			vec4 own = vec4(0.0, 0.0, 0.0, 1.0);
			#ifdef USE_INSTANCING
				own = instanceMatrix * own;
			#endif
			to = normalize(star - bend((modelMatrix * own).xyz)) + vec3(0.0, 0.3, 0.0);
		}
		starWay = normalize(mat3(viewMatrix) * to + vec3(0.0, 0.0, flatOne.z > 500.0 ? 0.45 : 0.0));
	}`;
/** Where the shadows of something are: with its planet turned towards one lamp that stands still. */
export const SHADED = `
	vec4 worldPosition = vec4(roundOne, 1.0);
	if (flatOne.z > 500.0) worldPosition.y += 1000.0;
	else {
		// A little out of the ground, or it would cast shadows on itself
		vec3 off = 0.04 * normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
		worldPosition.xyz = flatOne.x < 0.0
			? homes[0] + turned[0] * (roundOne + off - hearts[0])
			: homes[1] + turned[1] * (roundOne + off - hearts[1]);
	}`;
export const withHearts = (u: Record<string, unknown>) =>
	Object.assign(u, {
		hearts: { value: [hearts.workshop, hearts.library] },
		homes: { value: [homes.workshop, homes.library] },
		turned: { value: [turned.workshop, turned.library] },
		sunways: { value: [sunways.workshop, sunways.library] },
		star: { value: star }
	});

/** Draws the shadows of what is bent, or of the balls. */
const shadow = (bent: string) => {
	const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
	material.customProgramCacheKey = () => bent;
	material.onBeforeCompile = (s) => {
		s.uniforms.hearts = { value: [homes.workshop, homes.library] };
		s.uniforms.turned = { value: [turned.workshop, turned.library] };
		s.vertexShader = s.vertexShader
			.replace('#include <common>', `#include <common>\n${bent}\nuniform mat3 turned[2];`)
			.replace(
				'#include <project_vertex>',
				PROJECT.replace(
					'vec4 mvPosition',
					`roundOne = flatOne.x < 0.0
						? hearts[0] + turned[0] * (roundOne - hearts[0])
						: hearts[1] + turned[1] * (roundOne - hearts[1]);
					vec4 mvPosition`
				)
			);
	};
	return material;
};
export const depth = shadow(BEND);
export const ballDepth = shadow(BALL);

/** Few colours, with a fine pattern where two of them meet. */
export const CRUNCH = `
	{
		vec2 px = floor(mod(gl_FragCoord.xy, 4.0));
		vec2 a = mod(px, 2.0);
		vec2 c = floor(px / 2.0);
		float b = (4.0 * mod(a.x * 2.0 + a.y * 3.0, 4.0) + mod(c.x * 2.0 + c.y * 3.0, 4.0) + 0.5) / 16.0;
		gl_FragColor.rgb = floor(gl_FragColor.rgb * 20.0 + b) / 20.0;
	}`;
