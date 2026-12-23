// Whatever lies beyond this depth is drawn on paper, not seen through a lens, and stays sharp. At 2
// nothing is.
export const paperDepth = { value: 2 }

// Optional functions for the final blit: defocus in linear light, print on the display curve.
export const lensShader = /* glsl */ `
uniform highp sampler2D tOpaqueDepth;
uniform highp sampler2D tSceneDepth;
uniform float uNear;
uniform float uFar;
uniform float uFocus;
uniform float uPaper;
uniform vec4 uFilm; // blur, grain, scratches, warmth

float grainAt(vec2 p) {
	vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}

float disc(ivec2 p) {
	float z = texelFetch(tSceneDepth, p, 0).r;
	if (z > uPaper) return 0.0;
	float opaque = texelFetch(tOpaqueDepth, p, 0).r;
	// Keep the inked cast sharp at any range. Only the sky and forward-painted scenery
	// in front of the copied opaque depth are candidates for defocus.
	if (opaque < 1.0 && opaque <= z + 0.0000002) return 0.0;
	float inverseDepth = mix(uFar, uNear, z) / (uNear * uFar);
	return 1.0 - smoothstep(0.0, 1.0, uFocus * inverseDepth);
}

vec3 defocus(vec3 center) {
	ivec2 size = textureSize(tImage, 0);
	ivec2 p = ivec2(gl_FragCoord.xy);
	float aperture = uFilm.x * float(size.y) * 0.0125;
	float radius = aperture * disc(p);
	if (radius < 0.5) return center;

	// A sunflower disc with a fixed, per-pixel rotation. Fetch colour and depth at
	// exactly the same texel, and reject neighbours whose blur can't reach us.
	float angle = grainAt(gl_FragCoord.xy) * 6.2831853;
	vec2 axis = vec2(cos(angle), sin(angle));
	vec3 sum = center;
	float weight = 1.0;
	for (int i = 1; i <= 16; ++i) {
		float r = radius * sqrt(float(i) / 17.0);
		ivec2 tap = clamp(p + ivec2(round(axis * r)), ivec2(0), size - 1);
		float w = smoothstep(0.0, 0.8, aperture * disc(tap) - r + 0.35);
		sum += texelFetch(tImage, tap, 0).rgb * w;
		weight += w;
		axis = mat2(-0.73737, 0.67549, -0.67549, -0.73737) * axis;
	}
	return mix(center, sum / weight, smoothstep(0.5, 1.5, radius));
}

float hair(vec2 p, float reach, float slope) {
	float t = p.x / reach;
	float y = p.y - slope * p.x + 1.7 * t * t;
	return (1.0 - smoothstep(0.0, 0.9, abs(y))) * (1.0 - smoothstep(0.45, 1.0, abs(t)));
}

vec3 printFilm(vec3 color) {
	float luma = clamp(dot(color, vec3(0.213, 0.715, 0.072)), 0.0, 1.0);
	vec3 tint = mix(vec3(-0.045, 0.012, 0.085), vec3(0.11, 0.018, -0.055), smoothstep(0.2, 0.78, luma));
	color += uFilm.w * tint * smoothstep(0.0, 0.22, luma);

	// One still negative: fine, mostly midtone grain and a few flecks caught in the emulsion.
	vec2 p = gl_FragCoord.xy;
	float noise = grainAt(p) + grainAt(p + 71.4) - 1.0;
	float grain = noise * uFilm.y * (0.055 + 0.23 * luma * (1.0 - luma));
	vec2 cell = floor(p / 181.0);
	vec2 mote = vec2(grainAt(cell + 3.2), grainAt(cell + 7.7));
	float dust = 1.0 - smoothstep(0.0, 1.4, length(mod(p, 181.0) - 6.0 - mote * 169.0));
	vec2 size = vec2(textureSize(tImage, 0));
	float scratch = hair(p - size * vec2(0.58, 0.74), 0.047 * size.y, -0.57)
	              + hair(p - size * vec2(0.32, 0.31), 0.014 * size.y, -0.33);
	return color + grain + uFilm.z * (0.82 * dust + 0.48 * scratch) * (1.0 - 0.7 * luma);
}
`
