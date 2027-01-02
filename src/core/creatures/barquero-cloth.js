import { styleId } from '../stylepass.js'

// The courses follow the brim over the edge and up to the crown. Each turn of
// the braid starts half a reed further round. Leave out marks too small to see.
export const straw = {
	name: 'straw',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float a = uv.x * 6.2831853;
	float row = uv.y + 0.09*sin(7.0*a + uv.y) + 0.035*sin(19.0*a);
	float reed = 48.0*uv.x + 0.5*floor(row) + 0.26*fract(row);
	float width = max(fwidth(uv.y), fwidth(uv.x)*36.0);
	float gap = fract(row) + 0.075*sin(6.2831853*reed);
	if (width < 0.44 && gap < 0.125 - width*0.25) return ${styleId('driftwood')}.0;
	if (width < 0.31 && gap > 0.55 && gap < 0.73 && fract(reed) < 0.56
		&& sin(a*13.0 + floor(row)*4.0) > -0.28) return ${styleId('yours')}.0;
	return uStyleId;
}`,
}

export const cord = {
	name: 'cord',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float twist = 42.0*uv.x + uv.y;
	if (fwidth(twist) < 0.32 && fract(twist) < 0.23) return ${styleId('sand')}.0;
	return uStyleId;
}`,
}

// Long checks follow the grain, even where the square shaft has worn round.
export const grain = {
	name: 'grain',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float ring = 14.0*uv.x + 0.16*sin(uv.y*13.0 + uv.x*25.13) + 0.23*sin(uv.y*6.0);
	float lengthwise = sin(uv.y*19.0 + floor(ring)*4.0);
	if (fwidth(ring) < 0.32 && fract(ring) < 0.046 + 0.10*lengthwise)
		return uStyleId == ${styleId('sand')}.0 ? ${styleId('driftwood')}.0 : ${styleId('sand')}.0;
	return uStyleId;
}`,
}

export const wool = {
	name: 'wool',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float a = uv.x * 6.2831853;
	float nap = uv.x*122.0 + 0.8*sin(uv.y*6.0 + a*4.0);
	float wear = sin(uv.y*84.0 + floor(nap)*8.0) + sin(a*8.0 + uv.y*7.0);
	if (fwidth(nap) < 0.45 && wear > 1.15 && fract(nap) < 0.23)
		return uStyleId == ${styleId('enamelDusk')}.0 ? ${styleId('enamelViolet')}.0 : ${styleId('enamelDusk')}.0;
	return uStyleId;
}`,
}

export const salt = {
	name: 'salt',
	glsl: /* glsl */ `
float printId(vec2 uv) {
	float a = uv.x * 6.2831853;
	float tide = uv.y - 0.40 + 0.031*sin(a*8.0) + 0.018*sin(a*19.0) + 0.014*sin(a*54.0);
	if (fwidth(uv.y) < 0.15 && abs(tide) < 0.012 && sin(a*13.0) > 0.15) return ${styleId('sand')}.0;
	if (tide < 0.0 && uv.y > 0.32) return ${styleId('enamelViolet')}.0;
	return uStyleId;
}`,
}

// His hide goes by where a point is on his head, across and up. Above the hat's edge the sun has never
// touched it. `uShade` is 0 with the hat on, when the brim's shadow reaches his nose, and 1 without it.
export const weathered = () => ({
	name: 'weathered',
	uniforms: { uShade: { value: 0 } },
	glsl: /* glsl */ `
uniform float uShade;
float printId(vec2 uv) {
	float side = abs(uv.x);
	float shadow = mix(-0.024 + 1.1*side*side, 0.2, uShade);
	if (uv.y > shadow) return ${styleId('skimmerBack')}.0;
	if (uv.y > 0.092 + 0.003*sin(uv.x*70.0)) return ${styleId('skimmerSail')}.0;
	// Crow's feet, and two furrows over the brow.
	vec2 corner = vec2(side - 0.088, uv.y - 0.006);
	float ray = abs(fract(atan(corner.y, corner.x)*2.2 + 0.5) - 0.5)*length(corner);
	if (corner.x > 0.004 && corner.x < 0.03 && ray < 0.003) return ${styleId('skimmerBack')}.0;
	if (side < 0.07 && abs(uv.y - 0.083 + 0.9*side*side) < 0.0018) return ${styleId('skimmerBack')}.0;
	return uStyleId;
}`,
})

// An eye looks along the pole of its sphere. Its heavy lid lifts as `uAwake` goes to 1, and is as brown as the hide.
export const gaze = (hide) => ({
	name: 'gaze',
	uniforms: { uAwake: { value: 0 }, uShade: hide.uniforms.uShade },
	glsl: /* glsl */ `
uniform float uAwake;
uniform float uShade;
float printId(vec2 uv) {
	float a = uv.x*6.2831853;
	vec2 p = sin((1.0 - uv.y)*3.14159265)*vec2(-cos(a), sin(a));
	// From across the water all you see is that they are there.
	if (fwidth(p.x) + fwidth(p.y) > 0.5) return uStyleId;
	float lid = 0.34 + 0.7*uAwake - 0.12*p.x*p.x;
	if (p.y > lid) return uShade > 0.5 ? ${styleId('skimmerVein')}.0 : ${styleId('skimmerBack')}.0;
	if (length(p + vec2(0.0, 0.06)) < 0.46 || p.y > lid - 0.14) return ${styleId('ink')}.0;
	return uStyleId;
}`,
})
