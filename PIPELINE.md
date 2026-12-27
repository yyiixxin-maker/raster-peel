# Why this pixel?

## Coordinates and clipping

The camera looks toward its target. A positive camera distance becomes clip-space $w$. Clip each convex polygon against $-w \le x,y,z \le w$ before dividing. A crossing uses the ratio of signed plane distances. Always compute an intersection from the inside endpoint to reduce inconsistencies between neighboring triangles.

Each input corner starts with a one-hot three-vector. Clipping interpolates this vector alongside position. Fan triangulation can introduce more raster primitives, but every corner still describes a linear combination of the same three source vertices.

## Coverage and visibility

Snap projected vertices to a 1/256 pixel grid. Samples at the center or at eighth-pixel offsets lie on that grid. With the bounded framebuffer sizes, the cross products fit exactly in a JavaScript number. Make signed areas positive in screen space, with y pointing down. An edge that goes up, or goes right horizontally, includes its exact boundary. The opposite orientation excludes it. A pair of triangles sharing an edge therefore owns each sample exactly once.

The edge function $E_{ab}(x,y)=(b_x-a_x)(y-a_y)-(b_y-a_y)(x-a_x)$ increments by $a_y-b_y$ for each step in x. The renderer evaluates this in an integer-aligned bounding box. It stores a float32 depth, primitive index and 16-bit test count at each sample. Memory for those three arrays is $10WHS$ bytes at width $W$, height $H$ and $S$ samples per pixel. This excludes projected geometry, shadow map, resolved RGBA and the canvas.

Screen barycentric weights are affine for normalized device depth. The remapped value is rounded to float32 before a strict less-than test. Exact ties keep the first fragment. Only the last winner is shaded. A diagnostic replay reevaluates all projected primitives at the selected sample in draw order. This trades $O(T)$ work per inspection for avoiding variable-length history at every sample.

## Attribute interpolation

For screen weights $\lambda_i$, clip coordinates $w_i$ and the propagated input bases $b_i$, the input-triangle weights are

$$\beta=\frac{\sum_i b_i\lambda_i/w_i}{\sum_i\lambda_i/w_i}.$$

Apply these weights to the original UVs or world coordinates. In the test fixture the screen weights are $(1/4,1/4,1/2)$ and $w=(2,4,8)$. Corrected weights are $(1/2,1/4,1/4)$. A debug switch omits reciprocal depth for the checkerboard texture. It leaves the depth buffer unchanged.

## Light and output

An orthographic pass stores the nearest surface to a fixed directional light. Compare each shaded point against four nearby shadow depths and blend the results. A slope-dependent bias limits self-shadowing. At grazing angles and with thin surfaces this approximation can still produce acne or detachment.

The diagnostic normal is a double-sided world-space face normal oriented toward the camera. Depth visualization stretches the currently visible range. The overdraw palette saturates at seven tests. The final display averages the sample colors in display space and clamps them to bytes. This is an intentionally simple illustrative lighting model. The per-sample inspector shows rounded colors, so averaging the displayed integers may differ by one unit.

## Checks

The tests compare an independent ray-plane intersection to depth, reproject input weights after clipping, and cross-check every sample of a 32 × 32 four-sample fixture against the incremental pass. Tests also cover the six clipping planes, equal-depth ties, winding reversal, samples on shared edges, texture distortion, import failures and camera framing. The diagnostic sweep can be reproduced with `npm run passes`.
