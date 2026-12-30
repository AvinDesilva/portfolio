import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three';

/** How many blocks of words the stars can dim behind. */
export const WORDS = 5;

/**
 * Space behind everything: dark, with faint clouds of gas and stars of three sizes. The nearer ones pass by faster as the
 * page scrolls down and as the view turns. `tint` is the colour of the mood.
 */
export function backdrop(tint: Color) {
	const uniforms = {
		tint: { value: tint },
		time: { value: 0 },
		/** How far the page has scrolled down from the hero, from 0 to 1. */
		fly: { value: 1 },
		/** How far the view is turned, in full circles. */
		turn: { value: 0 },
		/** How bright the stars are. */
		stars: { value: 1 },
		size: { value: new Vector2(1, 1) },
		/** Where the words are, in pixels of the picture: left, top, right and bottom. */
		words: { value: Array.from({ length: WORDS }, () => new Vector4()) },
		/** How much of each of them shows, from 0 to 1. */
		shows: { value: new Array<number>(WORDS).fill(0) }
	};
	const mesh = new Mesh(
		new PlaneGeometry(2, 2),
		new ShaderMaterial({
			uniforms,
			vertexShader: `void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }`,
			fragmentShader: `
				uniform vec3 tint; uniform float time; uniform float turn; uniform float fly;
				uniform float stars; uniform vec2 size;
				uniform vec4 words[${WORDS}]; uniform float shows[${WORDS}];
				/* How bright a star is: it fades as it comes near words, so that they stay easy to read */
				float clear(vec2 p) {
					float most = 0.0;
					for (int i = 0; i < ${WORDS}; i++) {
						float d = length(max(max(words[i].xy - p, p - words[i].zw), 0.0));
						most = max(most, shows[i] * (1.0 - smoothstep(8.0, 36.0, d)));
					}
					return 1.0 - 0.95 * most;
				}
				vec3 dice(vec2 p) {
					vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
					q += dot(q, q.yxz + 33.33);
					return fract((q.xxy + q.yzz) * q.zyx);
				}
				float dots(vec2 p, float cell, float round, float many) {
					vec2 id = floor(p / cell);
					vec2 k = vec2(mod(id.x, round), id.y);
					vec3 r = dice(k + cell);
					vec2 d = floor(p - (id + 0.15 + 0.7 * r.xy) * cell);
					float glint = 0.55 + 0.45 * sin(time * (0.7 + r.x * 2.2) + r.y * 6.28);
					return step(many, r.z) * glint * (d.x == 0.0 && d.y == 0.0 ? 1.0 : 0.0);
				}
				/* A fat five-pointed star here and there. d is how far its middle is */
				float fat(vec2 p, float cell, float round, out vec2 d) {
					vec2 id = floor(p / cell);
					vec3 r = dice(vec2(mod(id.x, round), id.y) + 7.0);
					d = floor(p) - floor((id + 0.25 + 0.5 * r.xy) * cell);
					float a = atan(d.x, -d.y) + sin(time * 0.6 + r.x * 6.0) * 0.25;
					float s = 6.2832 / 5.0;
					a = abs(mod(a + s * 0.5, s) - s * 0.5) / (s * 0.5);
					float big = (5.0 + r.y * 6.0) * mix(1.0, 0.45, a);
					return step(0.7, r.z) * step(length(d), big);
				}
				float wave(vec2 p) {
					return sin(p.x * 2.1 + sin(p.y * 1.7) * 1.4) + sin(p.y * 2.6 - p.x * 1.2 + sin(p.x * 1.3) * 1.8) ;
				}
				void main() {
					vec2 p = vec2(floor(gl_FragCoord.x), floor(size.y - gl_FragCoord.y));
					float fall = floor(fly * size.y);
					vec2 q = p / size.y;
					q.y += fly * 0.5;
					q.x += turn * 2.0;
					float n = wave(q * 1.9) * 0.25 + 0.5;
					vec3 air = mix(vec3(0.012, 0.012, 0.075), vec3(0.045, 0.02, 0.15), smoothstep(0.55, 1.0, n));
					air = mix(air, vec3(0.01, 0.06, 0.15), smoothstep(0.5, 0.0, n) * 0.5);
					air = mix(air, tint, 0.3) * 0.42;
					float open = clear(p);
					float far = dots(p + vec2(floor(turn * 40.0 * 29.0), floor(fall * 0.25)), 29.0, 40.0, 0.45);
					float near = dots(p + vec2(floor(turn * 60.0 * 53.0), floor(fall * 0.5)), 53.0, 60.0, 0.4);
					air += (vec3(0.5, 0.6, 0.9) * far * 0.6 + vec3(0.9, 0.95, 1.0) * near) * stars * open;
					vec2 d;
					float f = fat(p + vec2(floor(turn * 20.0 * 120.0), floor(fall * 0.8)), 120.0, 20.0, d);
					// All of a star is as bright as its middle
					f *= clear(p - d);
					air = mix(air, vec3(1.0, 0.92, 0.5), f);
					gl_FragColor = vec4(air, f * 0.3 + near * stars * open * 0.25);
				}`,
			depthTest: false,
			depthWrite: false
		})
	);
	mesh.frustumCulled = false;
	mesh.renderOrder = -2;
	return { mesh, uniforms };
}
