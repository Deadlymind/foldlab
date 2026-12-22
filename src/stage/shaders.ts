// Everything is lit in the space of the viewer. Board that faces the viewer
// squarely keeps its exact colour, so a flat blank looks the same drawn here as
// it does as a part of the page.
const shared = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
`;

export const boardVertex = `${shared}
layout(location=0) in vec3 place;
layout(location=1) in vec3 facing;
layout(location=2) in vec4 board; // across, down, side, panel
uniform mat4 camera;
uniform mat4 lamp;
uniform vec3 light;
uniform float blur;   // how far the soft shadow reaches, in millimetres
out vec3 normal;
out vec4 on;
out vec3 lit;
void main() {
  normal = facing;
  on = board;
  // Board that lies slanted to the lamp would shade itself within the reach of
  // the blur. Looking from a point above it, as far away as that takes, does not.
  float slant = sqrt(max(0.0, 1.0 - pow(dot(facing, light), 2.0)));
  vec4 shade = lamp * vec4(place + facing * blur * (0.25 + 1.15 * slant), 1.0);
  lit = shade.xyz * 0.5 + 0.5;
  gl_Position = camera * vec4(place, 1.0);
}`;

const softShadow = `
uniform sampler2DShadow shade;
uniform float soft;
// Twelve samples on a spiral, turned a little for every pixel. It runs from the
// rim inwards: where the first four agree, the others would say the same.
float open(vec3 where, float width, float bias) {
  if (where.z > 1.0 || any(lessThan(where.xy, vec2(0.0))) || any(greaterThan(where.xy, vec2(1.0)))) return 1.0;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float sum = 0.0;
  for (int i = 0; i < 12; i++) {
    if (i == 4 && (sum < 0.001 || sum > 3.999)) return sum * 0.25;
    float r = sqrt((11.5 - float(i)) / 12.0) * width;
    float a = float(i) * 2.3999632 + turn;
    sum += texture(shade, vec3(where.xy + r * vec2(cos(a), sin(a)), where.z - bias));
  }
  return sum / 12.0;
}`;

export const boardFragment = `${shared}
in vec3 normal;
in vec4 on;
in vec3 lit;
uniform sampler2D print;
uniform sampler2D flecks;
uniform vec4 area;      // the part of the pattern that the print covers
uniform vec4 fibre;     // offset and size of the fleck tile, strength
uniform vec3 stock;
uniform vec3 inside;
uniform vec3 light;
uniform float printed;
uniform float hover;
uniform float chosen;
uniform float glow;
uniform vec3 mark;
uniform float shadow;
${softShadow}
out vec4 colour;
void main() {
  vec3 n = normalize(normal);
  bool front = on.z < 0.5;
  bool rim = on.z > 1.5;
  vec4 fleck = texture(flecks, (on.xy - fibre.xy) / fibre.z);
  vec3 base = front ? stock : inside;
  base = mix(base, fleck.a > 0.0 ? fleck.rgb / fleck.a : base, fleck.a * (rim ? 0.0 : fibre.w));
  if (front) {
    // A little sharper than the card would choose, because letters are what people look at.
    vec4 ink = texture(print, (on.xy - area.xy) / area.zw, -0.6) * printed;
    base = base * (1.0 - ink.a) + ink.rgb;
  }
  if (rim) base = mix(inside, stock, 0.25) * 0.86;
  float lift = max(abs(on.w - chosen) < 0.25 ? glow * 0.55 : 0.0, abs(on.w - hover) < 0.25 ? 0.24 : 0.0);
  base = mix(base, mark, lift * (front ? 1.0 : 0.6));
  float fall = max(dot(n, light), 0.0);
  float seen = mix(1.0, open(lit, soft, 0.0006), shadow);
  // One at the front, brighter where the lamp is, darker where it is not.
  float bright = 1.0 + 0.5 * (fall * seen - light.z) + (1.0 - seen) * 0.06;
  if (!front && !rim) bright *= 0.93;
  // Shade on board is warm: blue goes first, red last.
  vec3 tone = bright < 1.0 ? 1.0 - (1.0 - bright) * vec3(0.8, 1.0, 1.18) : vec3(bright);
  colour = vec4(base * tone, 1.0);
}`;

export const depthVertex = `${shared}
layout(location=0) in vec3 place;
uniform mat4 lamp;
void main() { gl_Position = lamp * vec4(place, 1.0); }`;
export const depthFragment = `${shared}
void main() {}`;

// The table or the page behind: only the shadow that falls on it.
export const groundVertex = `${shared}
layout(location=0) in vec3 place;
uniform mat4 camera;
uniform mat4 lamp;
out vec3 lit;
out vec2 far;
void main() {
  lit = (lamp * vec4(place, 1.0)).xyz * 0.5 + 0.5;
  far = place.xy;
  gl_Position = camera * vec4(place, 1.0);
}`;
export const groundFragment = `${shared}
in vec3 lit;
uniform float strength;
uniform vec3 tint;
${softShadow}
out vec4 colour;
void main() {
  float dark = (1.0 - open(lit, soft, 0.0004)) * strength;
  // Fades out before the edge of the shadow map, where nothing is known.
  vec2 edge = smoothstep(vec2(0.0), vec2(0.06), lit.xy) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - lit.xy);
  dark *= edge.x * edge.y;
  colour = vec4(tint * dark, dark);
}`;
