import { styleId } from '../../../core/stylepass.js'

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
