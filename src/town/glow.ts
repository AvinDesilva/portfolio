import {
	AddEquation,
	Camera,
	CustomBlending,
	HalfFloatType,
	LinearFilter,
	Mesh,
	NearestFilter,
	NoBlending,
	OneFactor,
	OneMinusSrcAlphaFactor,
	PlaneGeometry,
	ShaderMaterial,
	SrcAlphaFactor,
	Vector2,
	WebGLRenderTarget,
	ZeroFactor,
	type IUniform,
	type Material,
	type Scene,
	type WebGLRenderer
} from 'three';
import { CRUNCH } from './bend';

/**
 * The glow around whatever gives light. Everything is drawn into a picture first, whose fourth number says how much a
 * pixel shines by itself. Those pixels are made smaller and smaller, and spread again on the way back up, which is a
 * wide and soft blur for the price of a few tiny pictures. Then the glow is added, and the whole picture gets its few
 * colours at once.
 */

/** How many times the picture is halved. Each one makes the glow twice as wide. */
const TIMES = 5;

/** Lets a material of its own shine as much as this, from 0 to 1. Whatever comes from `looks.ts` knows it already. */
export function shines<T extends Material>(material: T, much = 0) {
	if (material.transparent) return keeps(material);
	material.customProgramCacheKey = () => `shines ${much}`;
	material.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <dithering_fragment>',
			`gl_FragColor.a = ${much.toFixed(2)};`
		);
	};
	return material;
}
/** Lets something see-through leave the shine of what is behind it as it is. */
export function keeps<T extends Material>(material: T) {
	material.blending = CustomBlending;
	material.blendEquation = AddEquation;
	material.blendSrc = SrcAlphaFactor;
	material.blendDst = OneMinusSrcAlphaFactor;
	material.blendSrcAlpha = ZeroFactor;
	material.blendDstAlpha = OneFactor;
	return material;
}

const across = `varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (uniforms: Record<string, IUniform>, fragmentShader: string) =>
	new ShaderMaterial({
		uniforms,
		vertexShader: across,
		fragmentShader,
		depthTest: false,
		depthWrite: false,
		blending: NoBlending
	});

export function createGlow(renderer: WebGLRenderer) {
	const picture = new WebGLRenderTarget(1, 1, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: NearestFilter
	});
	const soft = () =>
		new WebGLRenderTarget(1, 1, {
			type: HalfFloatType,
			minFilter: LinearFilter,
			magFilter: LinearFilter,
			depthBuffer: false
		});
	const down = Array.from({ length: TIMES }, soft);
	const up = Array.from({ length: TIMES - 1 }, soft);

	const shared = { from: { value: picture.texture }, dot: { value: new Vector2() } };
	const smaller = (first: boolean) =>
		pass(
			shared,
			`uniform sampler2D from; uniform vec2 dot; varying vec2 at;
			vec4 light(vec2 p) {
				vec4 c = texture2D(from, p);
				${first ? 'c.rgb = min(c.rgb, vec3(4.0)) * c.a;' : ''}
				return c;
			}
			void main() {
				gl_FragColor = (light(at) * 4.0 + light(at + dot) + light(at - dot) +
					light(at + vec2(dot.x, -dot.y)) + light(at + vec2(-dot.x, dot.y))) / 8.0;
			}`
		);
	const [first, next] = [smaller(true), smaller(false)];
	const added = { value: picture.texture };
	const larger = pass(
		{ ...shared, added },
		`uniform sampler2D from; uniform sampler2D added; uniform vec2 dot; varying vec2 at;
		void main() {
			vec4 c = vec4(0.0);
			for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
				c += texture2D(from, at + vec2(x, y) * dot) * float((2 - abs(x)) * (2 - abs(y)));
			gl_FragColor = c / 16.0 * 0.9 + texture2D(added, at);
		}`
	);
	const strong = { value: 1 };
	const whole = pass(
		{ picture: { value: picture.texture }, glow: { value: up[0].texture }, strong },
		`uniform sampler2D picture; uniform sampler2D glow; uniform float strong; varying vec2 at;
		void main() {
			vec4 all = texture2D(picture, at);
			// Less of it on the lights themselves, or they would lose their colour
			vec3 c = all.rgb + texture2D(glow, at).rgb * strong * (1.0 - 0.8 * min(all.a, 1.0));
			// Dark corners
			vec2 off = at - 0.5;
			c *= 1.0 - smoothstep(0.18, 0.62, dot(off, off)) * 0.6;
			gl_FragColor = vec4(c, 1.0);
			#include <colorspace_fragment>
			${CRUNCH}
		}`
	);
	const sheet = new Mesh(new PlaneGeometry(2, 2), first);
	sheet.frustumCulled = false;
	const camera = new Camera();
	const size = new Vector2();
	const run = (material: ShaderMaterial, from: WebGLRenderTarget, to: WebGLRenderTarget | null) => {
		sheet.material = material;
		shared.from.value = from.texture;
		shared.dot.value.set(1 / from.width, 1 / from.height);
		renderer.setRenderTarget(to);
		renderer.render(sheet as unknown as Scene, camera);
	};
	return {
		strong,
		/** Everything is drawn in here. */
		picture,
		/** Fits it to the size of the renderer. */
		resize() {
			renderer.getDrawingBufferSize(size);
			picture.setSize(size.x, size.y);
			let [w, h] = [size.x, size.y];
			down.forEach((one, i) => {
				w = Math.max(1, Math.ceil(w / 2));
				h = Math.max(1, Math.ceil(h / 2));
				one.setSize(w, h);
				up[i]?.setSize(w, h);
			});
		},
		/** Where in the picture to draw, in pixels of the page. The whole of it without a place. */
		frame(at?: { x: number; y: number; size: number }) {
			picture.scissorTest = !!at;
			if (at) {
				const k = renderer.getPixelRatio();
				const box = [at.x, at.y, at.size, at.size].map((n) => Math.round(n * k));
				picture.viewport.fromArray(box);
				picture.scissor.fromArray(box);
			} else picture.viewport.set(0, 0, picture.width, picture.height);
			renderer.setRenderTarget(picture);
		},
		/** Adds the glow and shows it all. */
		show() {
			run(first, picture, down[0]);
			for (let i = 1; i < TIMES; i++) run(next, down[i - 1], down[i]);
			for (let i = TIMES - 2; i >= 0; i--) {
				added.value = down[i].texture;
				run(larger, i === TIMES - 2 ? down[TIMES - 1] : up[i + 1], up[i]);
			}
			run(whole, picture, null);
		}
	};
}
