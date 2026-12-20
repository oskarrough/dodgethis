export const NOISE = /* glsl */ `
float isleHash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float isleNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(isleHash2(i), isleHash2(i + vec2(1, 0)), f.x), mix(isleHash2(i + vec2(0, 1)), isleHash2(i + vec2(1, 1)), f.x), f.y);
}
float isleFbm(vec2 p) {
	float sum = 0.0, amp = 0.5;
	for (int i = 0; i < 4; i++) { sum += amp * isleNoise(p); p = p * 2.03 + 17.1; amp *= 0.5; }
	return sum;
}`
