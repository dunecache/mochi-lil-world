"""
Mochi the hamster - procedural Blender asset generator.

    blender --background --python scripts/blender_hamster_generator.py
    blender --background --python scripts/blender_hamster_generator.py -- --out some/dir --no-draco --save-blend

Writes  public/models/hamster_character.glb   (character, 7 morph targets, 6 clips)
        public/models/hamster_accessories.glb (flower crown, glasses, wizard hat)

How it works
------------
All dimensions were measured off the "Proportions" figure of the reference
sheet at 100 px = 1 unit. Every part is built the same way:

    quad cage -> Subdivision Surface (level 2, applied) -> snap(params, pose)

`snap` is an analytic function of the vertex parameters and a *pose*, so the
Basis and every shape key come from one code path and share topology exactly.

Authoring space is glTF space (X right, Y up, +Z out of the face). `to_blender`
converts at the last moment; the exporter's "+Y up" option converts back.
"""

import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# --------------------------------------------------------------------------
# Palette (sRGB hex, straight from the brief)
# --------------------------------------------------------------------------
PALETTE = {
    "Body_MainFur": "#F2B878",
    "Belly_LightFur": "#FFF0D9",
    "Ears_Inner": "#F598A5",
    "Nose": "#F58C9C",
    "Paws_Feet": "#F3A5A8",
    "Eyes": "#392522",
    "Mouth": "#392522",
    "Tail": "#FFF0D9",
    "Cheek_Blush": "#F598A5",
    # Not in the palette table: sampled from the Happy / Excited heads.
    "Eyes_Highlight": "#FFFFFF",
    "Mouth_Cavity": "#8E2F33",
    "Tongue": "#F58C9C",
    "Teeth": "#FFFDF8",
}

SHAPE_KEYS = ["Blink", "Happy", "Excited", "Sleepy", "Surprised", "Squash", "Stretch"]

FPS = 30


# --------------------------------------------------------------------------
# Small maths helpers
# --------------------------------------------------------------------------
def srgb_to_linear(hex_str):
    c = np.array([int(hex_str[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def gauss(d2, sigma):
    return np.exp(-d2 / (2 * sigma * sigma))


def periodic_spline(pts, samples):
    """C2 cubic spline through a closed loop, resampled uniformly by arc length."""
    p = np.asarray(pts, float)
    n = len(p)
    seg = np.linalg.norm(np.roll(p, -1, 0) - p, axis=1) ** 0.5  # centripetal knots
    h, hp = seg, np.roll(seg, 1)
    a = np.zeros((n, n))
    rhs = np.zeros_like(p)
    for i in range(n):
        a[i, i] = 2 * (hp[i] + h[i])
        a[i, (i - 1) % n] += hp[i]
        a[i, (i + 1) % n] += h[i]
        rhs[i] = 6 * ((p[(i + 1) % n] - p[i]) / h[i] - (p[i] - p[i - 1]) / hp[i])
    m = np.linalg.solve(a, rhs)
    out = []
    for i in range(n):
        j = (i + 1) % n
        t = np.linspace(0, h[i], 200, endpoint=False)[:, None]
        s = h[i] - t
        out.append(
            m[i] * s ** 3 / (6 * h[i]) + m[j] * t ** 3 / (6 * h[i])
            + (p[i] / h[i] - m[i] * h[i] / 6) * s + (p[j] / h[i] - m[j] * h[i] / 6) * t
        )
    d = np.vstack(out)
    d = np.vstack([d, d[:1]])
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(d, axis=0), axis=1))])
    u = np.linspace(0, arc[-1], samples, endpoint=False)
    return np.stack([np.interp(u, arc, d[:, k]) for k in range(2)], 1)


class Outline:
    """Maps the unit disc onto the inside of a closed 2D outline.

    Uses the harmonic extension of the boundary curve (a truncated Fourier
    series), so the interior stays smooth and the rim lands on the outline.
    """

    def __init__(self, half_points, terms=28):
        right = list(half_points)
        left = [(-x, y) for x, y in right[::-1] if abs(x) > 1e-6]
        loop = periodic_spline(right + left, 1024)[::-1]  # counter-clockwise, so patches face outwards
        loop = np.roll(loop, len(loop) // 4, axis=0)      # psi = pi/2 is the top of the outline
        z = loop[:, 0] + 1j * loop[:, 1]
        self.c = np.fft.fft(z) / len(z)
        self.terms = terms

    def __call__(self, rho, psi):
        z = np.full(rho.shape, self.c[0], complex)
        for k in range(1, self.terms):
            z += rho ** k * (self.c[k] * np.exp(1j * k * psi) + self.c[-k] * np.exp(-1j * k * psi))
        return z.real, z.imag


# --------------------------------------------------------------------------
# Body surface (measured silhouette)
# --------------------------------------------------------------------------
# (half width, height) of the front silhouette, ground -> crown.
BODY_PROFILE = [
    (0.0, 0.045), (0.24, 0.055), (0.45, 0.10), (0.62, 0.185), (0.745, 0.30), (0.812, 0.395),
    (0.860, 0.495), (0.889, 0.595), (0.904, 0.69), (0.909, 0.79), (0.903, 0.89), (0.888, 0.99),
    (0.868, 1.09), (0.851, 1.19), (0.843, 1.285), (0.838, 1.38), (0.826, 1.48), (0.803, 1.58),
    (0.770, 1.68), (0.728, 1.78), (0.671, 1.88), (0.595, 1.975), (0.49, 2.065), (0.345, 2.14),
    (0.18, 2.187), (0.0, 2.20),
]
# Depth of the front half relative to its half width: flat tummy, full forehead.
FRONT_DEPTH = np.array([
    (0.0, 0.78), (0.3, 0.80), (0.5, 0.82), (0.7, 0.845), (0.9, 0.88), (1.1, 0.925),
    (1.3, 0.975), (1.5, 1.01), (1.7, 1.03), (2.3, 1.02),
])
BACK_DEPTH = 1.015


class BodySurface:
    def __init__(self):
        left = [(-x, y) for x, y in BODY_PROFILE[::-1] if x > 0]
        loop = periodic_spline(BODY_PROFILE + left, 6000)
        start = int(np.argmin(np.abs(loop[:, 0]) + (loop[:, 1] > 1) * 10))
        loop = np.roll(loop, -start, axis=0)
        end = int(np.argmax(loop[:, 1]))
        half = loop[: end + 1]
        arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(half, axis=0), axis=1))])
        self.u = arc / arc[-1]
        self.w_tab = np.maximum(half[:, 0], 0)
        self.y_tab = np.maximum.accumulate(half[:, 1])
        # Gentle blur keeps the depth curve C1 without another spline.
        ys = np.linspace(0, 2.3, 400)
        f = np.interp(ys, FRONT_DEPTH[:, 0], FRONT_DEPTH[:, 1])
        k = np.hanning(61)
        self.fy = ys
        self.ff = np.convolve(np.pad(f, 30, mode="edge"), k / k.sum(), "valid")

    def width(self, y):
        return np.interp(y, self.y_tab, self.w_tab)

    def u_of_y(self, y):
        return np.interp(y, self.y_tab, self.u)

    def point(self, az, u):
        """az = 0 faces +Z, u in [0, 1] runs from the base to the crown."""
        w = np.interp(u, self.u, self.w_tab)
        y = np.interp(u, self.u, self.y_tab)
        front = np.interp(y, self.fy, self.ff)
        ca = np.cos(az)
        depth = BACK_DEPTH + (front - BACK_DEPTH) * smoothstep(-0.6, 0.75, ca)
        return np.stack([w * np.sin(az), y, w * ca * depth], 1)

    def normal(self, az, u):
        e = 2e-3
        da = self.point(az + e, u) - self.point(az - e, u)
        du = self.point(az, np.clip(u + e, 0, 1)) - self.point(az, np.clip(u - e, 0, 1))
        n = np.cross(da, du)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def front_params(self, x, y):
        """(x, y) seen from the front -> (az, u)."""
        x, y = np.asarray(x, float), np.asarray(y, float)
        return np.arcsin(np.clip(x / np.maximum(self.width(y), 1e-6), -0.999, 0.999)), self.u_of_y(y)


BODY = BodySurface()

# The sheet is a picture, so features on the near side of the body were measured slightly
# enlarged. Undo that for the demo's 28 degree camera: after this, the front view lines up
# with the drawing instead of having the face spread ~8% too wide.
CAMERA_DISTANCE, CAMERA_HEIGHT, CAMERA_TILT = 7.6, 1.17, math.radians(2)


def unproject(x, y, lift=0.0):
    """Sheet position (x, y) -> true position for a point on the front of the body."""
    w = float(BODY.width(np.array([y]))[0])
    az, u = BODY.front_params(np.array([x if abs(x) < w else math.copysign(w * 0.999, x)]), np.array([y]))
    z = float(BODY.point(az, u)[0, 2]) + lift
    k = 1 - z / CAMERA_DISTANCE
    return x * k, CAMERA_HEIGHT + (y - CAMERA_HEIGHT) * k + z * math.sin(CAMERA_TILT)


def near(size, lift=0.0, z=0.78):
    """Same correction for a plain length on the face."""
    return size * (1 - (z + lift) / CAMERA_DISTANCE)


# --------------------------------------------------------------------------
# Poses: one per shape key
# --------------------------------------------------------------------------
class Pose:
    def __init__(self, **kw):
        # eyes
        self.closed = 0.0          # 1 = eyelid arc
        self.arc_drop = 0.0        # sleepy lids sit a touch lower
        self.eye_sx = self.eye_sy = 1.0
        self.stars = 0.0           # catchlights become 4-point stars
        # mouth
        self.hw = 0.086            # half width of the "w"
        self.peak = 1.346          # height of its centre point
        self.dip = 0.036
        self.lift = 0.0            # raises the corners
        self.open = 0.0            # drop of the lower lip
        self.round = 0.0           # 1 = "o" mouth
        self.tongue = 0.0
        self.teeth = 0.72          # Basis shows a hint of teeth, as on the sheet
        # deformation fields
        self.cheek = 0.0
        self.ear = 0.0             # + perks up, - droops
        self.squash = 0.0          # + squash, - stretch
        self.__dict__.update(kw)


POSES = {
    "Basis": Pose(),
    "Blink": Pose(closed=1, hw=0.082, lift=0.018, open=0.050, tongue=0.8, teeth=0.0, peak=1.349, cheek=0.35),
    "Happy": Pose(hw=0.114, lift=0.026, open=0.140, tongue=1, teeth=1.0, peak=1.352, cheek=1.0, ear=0.35),
    "Excited": Pose(eye_sx=1.06, eye_sy=1.06, stars=1, hw=0.146, lift=0.034, open=0.200, tongue=1, teeth=1.2,
                    peak=1.355, cheek=1.15, ear=1.0),
    "Sleepy": Pose(closed=1, arc_drop=0.022, hw=0.076, dip=0.028, lift=-0.006, teeth=0.0, peak=1.334,
                   cheek=-0.55, ear=-1.0),
    "Surprised": Pose(eye_sx=1.06, eye_sy=1.13, hw=0.046, round=1, open=0.076, peak=1.330, teeth=0.0, tongue=0.0,
                      cheek=-0.2, ear=0.8),
    "Squash": Pose(squash=1.0),
    "Stretch": Pose(squash=-0.75),
}


def deform(p, pose):
    """Pose fields shared by every part, so layered pieces stay glued together."""
    p = p.copy()
    if pose.cheek:
        for s in (-1, 1):
            d2 = ((p[:, 0] - s * 0.47) ** 2 + (p[:, 1] - 1.27) ** 2 + (p[:, 2] - 0.62) ** 2)
            g = gauss(d2, 0.17) * pose.cheek
            p[:, 0] += s * 0.012 * g
            p[:, 1] += 0.034 * g
            p[:, 2] += 0.022 * g
    if pose.squash:
        k = pose.squash
        h = p[:, 1] / 2.37
        sy = 1 - 0.17 * k
        bulge = 1 + k * (0.075 + 0.085 * np.sin(np.pi * np.clip(h, 0, 1)) ** 1.5)
        p[:, 0] *= bulge
        p[:, 2] *= bulge
        p[:, 1] *= sy
    return p


# --------------------------------------------------------------------------
# Blender mesh plumbing
# --------------------------------------------------------------------------
def to_blender(p):
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def cube_sphere_cage(n):
    """n x n quads per cube face, welded, on the unit sphere."""
    verts, index, faces = [], {}, []

    def vid(c):
        key = tuple(int(round(v)) for v in c)
        if key not in index:
            index[key] = len(verts)
            v = np.tan((np.array(key) / n) * (math.pi / 4))  # equal-angle spacing
            verts.append(v / np.linalg.norm(v))
        return index[key]

    for axis in range(3):
        for sign in (-1, 1):
            b, c = (axis + 1) % 3, (axis + 2) % 3
            for i in range(n):
                for j in range(n):
                    q = []
                    for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        k = [0, 0, 0]
                        k[axis] = sign * n
                        k[b] = 2 * (i + di) - n
                        k[c] = 2 * (j + dj) - n
                        q.append(vid(k))
                    faces.append(q if sign > 0 else q[::-1])
    return np.array(verts), faces


def grid_cage(nu, nv):
    """nu x nv quads on [-1, 1]^2 facing +Z."""
    verts = [((2 * i / nu) - 1, (2 * j / nv) - 1, 0) for j in range(nv + 1) for i in range(nu + 1)]
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
             for j in range(nv) for i in range(nu)]
    return np.array(verts, float), faces


def subdivided(cage, level=2):
    """Run a cage through an applied Subdivision Surface modifier."""
    verts, faces = cage
    me = bpy.data.meshes.new("cage")
    me.from_pydata([tuple(v) for v in verts], [], faces)
    ob = bpy.data.objects.new("cage", me)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new("Subdivision", "SUBSURF")
    mod.levels = mod.render_levels = level
    mod.boundary_smooth = "PRESERVE_CORNERS"
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    out = np.array([v.co[:] for v in ob.data.vertices])
    quads = [tuple(p.vertices) for p in ob.data.polygons]
    assert all(len(q) == 4 for q in quads), "subdivision must stay all-quad"
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return out, quads


_CACHE = {}


def sphere(n):
    if ("s", n) not in _CACHE:
        v, f = subdivided(cube_sphere_cage(n))
        _CACHE["s", n] = (v / np.linalg.norm(v, axis=1, keepdims=True), f)
    return _CACHE["s", n]


def grid(nu, nv=None):
    nv = nv or nu
    if ("g", nu, nv) not in _CACHE:
        _CACHE["g", nu, nv] = subdivided(grid_cage(nu, nv))
    return _CACHE["g", nu, nv]


class Part:
    """One or more chunks (params + snap function) merged into a single mesh."""

    def __init__(self, name, material, pivot=(0, 0, 0), ao=1.0, parent=None):
        self.name, self.material, self.ao, self.parent = name, material, ao, parent
        self.pivot = np.array(pivot, float)
        self.chunks, self.faces, self.uv, self.count = [], [], [], 0

    def add(self, geo, snap, uv=None, flip=False):
        params, faces = geo
        self.chunks.append((params, snap))
        self.faces += [tuple(i + self.count for i in (f[::-1] if flip else f)) for f in faces]
        self.uv.append(uv if uv is not None else np.zeros((len(params), 2)))
        self.count += len(params)
        return self

    def points(self, pose):
        return deform(np.vstack([snap(params, pose) for params, snap in self.chunks]), pose)


# --------------------------------------------------------------------------
# Part surfaces
# --------------------------------------------------------------------------
def disc(params):
    """Square grid -> disc (rho, psi, U, V)."""
    u, v = params[:, 0], params[:, 1]
    x = u * np.sqrt(np.clip(1 - v * v / 2, 0, 1))
    y = v * np.sqrt(np.clip(1 - u * u / 2, 0, 1))
    return np.hypot(x, y), np.arctan2(y, x), x, y


SHOULDER, WRIST = np.array([0.625, 1.045]), np.array([0.330, 0.812])


def body_snap(d, pose):
    az = np.arctan2(d[:, 0], d[:, 2])
    u = np.arccos(np.clip(-d[:, 1], -1, 1)) / math.pi
    p = BODY.point(az, u)
    # Sleeves are sculpted into the body: they swell out of the shoulder towards the paw,
    # soft along the top and tucked underneath, so there is no seam.
    xy = np.stack([np.abs(p[:, 0]), p[:, 1]], 1)
    ab = WRIST - SHOULDER
    t = np.clip((xy - SHOULDER) @ ab / (ab @ ab), 0, 1)
    off = xy - (SHOULDER + t[:, None] * ab)
    under = off[:, 0] * ab[1] - off[:, 1] * ab[0] < 0
    width = np.where(under, 0.128, 0.165) * (1.25 - 0.25 * t)
    bump = np.clip(1 - (np.linalg.norm(off, axis=1) / width) ** 2, 0, 1) ** np.where(under, 1.0, 1.35)
    h = 0.112 * smoothstep(0.0, 0.85, t) * bump * (p[:, 2] > 0)
    return p + BODY.normal(az, u) * h[:, None]


# Outlines as seen from the front (right half, top -> bottom).
MUZZLE_FRONT = [
    (0, 1.575), (0.09, 1.563), (0.165, 1.525), (0.235, 1.462), (0.326, 1.438), (0.415, 1.458),
    (0.495, 1.494), (0.575, 1.507), (0.648, 1.477), (0.703, 1.405), (0.728, 1.30), (0.712, 1.19),
    (0.648, 1.07), (0.50, 0.965), (0.28, 0.908), (0, 0.893),
]
BELLY_FRONT = [
    (0, 1.10), (0.20, 1.07), (0.33, 0.97), (0.40, 0.83), (0.485, 0.70), (0.538, 0.54), (0.532, 0.41),
    (0.475, 0.28), (0.36, 0.165), (0.20, 0.095), (0, 0.072),
]
ARC_U = 2.75  # body arc length per unit u, keeps the outline roughly isometric


def outline_on_body(front_pts, wrap=1.0):
    """`wrap` carries the outer edge a little further round the body than the front view alone implies."""
    pts = []
    for x, y in front_pts:
        x, y = unproject(x, y, 0.05)
        az, u = BODY.front_params(np.array([x]), np.array([y]))
        pts.append((float(az[0]) * 0.8 * wrap, float(u[0]) * ARC_U))
    return Outline(pts)


def pillow(outline, height, sink, power=2.0, edge=0.5):
    """Puffy patch riding on the body: rounded rim, soft crown."""
    def snap(params, pose):
        rho, psi, _, _ = disc(params)
        r = np.sin(rho * math.pi / 2)  # packs loops towards the rim where curvature is high
        a, b = outline(r, psi)
        az, u = a / 0.8, np.clip(b / ARC_U, 0, 1)
        h = height(a, b) * np.clip(1 - r ** power, 0, 1) ** edge - sink * r ** 8
        return BODY.point(az, u) + BODY.normal(az, u) * h[:, None]
    return snap


def muzzle_height(a, b):
    """Fullest just under the nose, tapering round the cheeks."""
    y = np.interp(b / ARC_U, BODY.u, BODY.y_tab)
    return 0.130 + 0.045 * gauss((y - 1.12) ** 2 + (0.7 * a) ** 2, 0.20) - 0.030 * np.abs(a)


muzzle_snap = pillow(outline_on_body(MUZZLE_FRONT, 1.06), muzzle_height, 0.02, 2.3, 0.52)
belly_snap = pillow(outline_on_body(BELLY_FRONT), lambda a, b: 0.055 + 0 * a, 0.015, 2.6, 0.5)


class FaceSurface:
    """Front-projected height lookup over body + muzzle + belly."""

    def __init__(self, parts):
        verts, tris = [], []
        base = 0
        for part in parts:
            p = part.points(POSES["Basis"])
            verts += [Vector(v) for v in p]
            tris += [tuple(i + base for i in f) for f in part.faces]
            base += len(p)
        self.bvh = BVHTree.FromPolygons(verts, tris)

    def z(self, x, y):
        out = np.empty(len(x))
        for i, (a, b) in enumerate(zip(x, y)):
            hit = self.bvh.ray_cast(Vector((float(a), float(b), 5.0)), Vector((0, 0, -1)))
            out[i] = hit[0].z if hit[0] else 0.0
        return out

    def fit(self, cx, cy, rx, ry):
        """Quadratic patch under an ellipse, so eyes/nose sit on a clean base."""
        g = np.linspace(-1, 1, 15)
        u, v = [m.ravel() for m in np.meshgrid(g, g)]
        keep = u * u + v * v <= 1
        u, v = u[keep], v[keep]
        basis = lambda s, t: np.stack([np.ones_like(s), s, t, s * s, s * t, t * t], 1)
        coef, *_ = np.linalg.lstsq(basis(u, v), self.z(cx + rx * u, cy + ry * v), rcond=None)
        return lambda x, y: basis(np.clip((x - cx) / rx, -1.3, 1.3), np.clip((y - cy) / ry, -1.3, 1.3)) @ coef


# ---- eyes -----------------------------------------------------------------
_EX, _EY = unproject(0.326, 1.6025, 0.06)
EYE = dict(x=_EX, y=_EY, rx=near(0.142), ry=near(0.169), h=0.074)


def eye_snaps(face, side):
    cx, cy, rx, ry, h = side * EYE["x"], EYE["y"], EYE["rx"], EYE["ry"], EYE["h"]
    base = face.fit(cx, cy, rx, ry)

    def dome(x, y, pose):
        r2 = ((x - cx) / (rx * pose.eye_sx)) ** 2 + ((y - cy) / (ry * pose.eye_sy)) ** 2
        return base(x, y) + h * np.sqrt(np.clip(1 - r2, 0, 1))

    def eyeball(params, pose):
        rho, psi, _, _ = disc(params)
        if pose.closed:
            u, v = params[:, 0], params[:, 1]
            x = cx + 0.140 * u
            y = cy - 0.098 - pose.arc_drop + 0.092 * np.abs(u) ** 2.1 + 0.0165 * (1 - 0.55 * u ** 4) * v
            return np.stack([x, y, face.z(x, y) + 0.020 * np.sqrt(np.clip(1 - v * v, 0, 1)) - 0.003], 1)
        r = np.sin(rho * math.pi / 2)
        x = cx + rx * pose.eye_sx * r * np.cos(psi)
        y = cy + ry * pose.eye_sy * r * np.sin(psi)
        return np.stack([x, y, dome(x, y, pose) - 0.03 * r ** 10], 1)

    def catchlight(dx, dy, r_open, dx_s, dy_s, r_star):
        """Round highlight that turns into a 4-point star when `stars` is set."""
        def snap(params, pose):
            rho, psi, _, _ = disc(params)
            if pose.closed:  # tuck a tiny disc under the lid arc
                x = cx + 0.002 * rho * np.cos(psi)
                y = cy - 0.098 - pose.arc_drop + 0.002 * rho * np.sin(psi)
                return np.stack([x, y, face.z(x, y) - 0.02], 1)
            if pose.stars:
                star = r_star * (np.abs(np.cos(psi)) ** 0.74 + np.abs(np.sin(psi)) ** 0.74) ** (-1 / 0.74)
                x, y = cx + dx_s + rho * star * 0.80 * np.cos(psi), cy + dy_s + rho * star * np.sin(psi)
            else:
                x, y = cx + dx + rho * r_open * np.cos(psi), cy + dy + rho * r_open * np.sin(psi)
            lift = 0.005 if (pose.stars or r_open > 0.004) else -0.02
            return np.stack([x, y, dome(x, y, pose) + lift + 0.004 * np.sqrt(np.clip(1 - rho ** 2, 0, 1))], 1)
        return snap

    lights = [
        catchlight(-0.046, 0.074, 0.044, -0.044, 0.068, 0.070),   # large, top-left
        catchlight(0.050, -0.076, 0.020, 0.040, -0.056, 0.042),   # small, bottom-right
        catchlight(-0.030, -0.060, 0.002, -0.042, -0.070, 0.032),  # only appears in Excited
    ]
    return eyeball, lights


# ---- mouth ----------------------------------------------------------------
def lip_top(u, m):
    s = np.abs(u)
    w = m.peak - m.dip * np.sin(math.pi * s / 1.1) + m.lift * s ** 1.6
    o = m.peak - m.open / 2 + (m.open / 2) * np.sqrt(np.clip(1 - u * u, 0, 1))
    return w * (1 - m.round) + o * m.round


def lip_bottom(u, m):
    corner = lip_top(np.ones(1), m)[0]
    d = corner - m.open * np.clip(1 - np.abs(u) ** 2.3, 0, 1) ** 0.62
    o = m.peak - m.open / 2 - (m.open / 2) * np.sqrt(np.clip(1 - u * u, 0, 1))
    d = np.minimum(d, lip_top(u, m) - 0.002) if m.open < 0.01 else d
    return d * (1 - m.round) + o * m.round


def ribbon(face, curve, radius, lift=0.0):
    """Rounded stroke following a 2D curve across the face."""
    def snap(params, pose):
        u, v = params[:, 0], params[:, 1]
        e = 1e-3
        x, y = curve(u, pose)
        x0, y0 = curve(np.clip(u - e, -1, 1), pose)
        x1, y1 = curve(np.clip(u + e, -1, 1), pose)
        t = np.stack([x1 - x0, y1 - y0], 1)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        r = radius * (1 - 0.35 * np.abs(u) ** 6)
        x, y = x - t[:, 1] * v * r, y + t[:, 0] * v * r
        return np.stack([x, y, face.z(x, y) + r * np.sqrt(np.clip(1 - v * v, 0, 1)) + 0.001 + lift], 1)
    return snap


def w_curve(u, m):
    return m.hw * u, lip_top(u, m)


def lower_curve(u, m):
    return m.hw * u, lip_bottom(u, m)


def stem_curve(u, m):
    t = (u + 1) / 2
    return 0 * u, 1.455 + (m.peak + 0.002 - 1.455) * t


def cavity_snap(face):
    def snap(params, m):
        u, t = params[:, 0], (1 - params[:, 1]) / 2
        x = m.hw * u
        y = lip_top(u, m) + (lip_bottom(u, m) - lip_top(u, m)) * t
        return np.stack([x, y, face.z(x, y) + (0.006 if m.open > 0.01 else -0.03)], 1)
    return snap


def tongue_snap(face):
    def snap(params, m):
        u, t = params[:, 0] * 0.74, (1 - params[:, 1]) / 2
        x = m.hw * u
        lo = lip_bottom(u, m) + 0.004
        hi = lip_bottom(np.zeros(1), m)[0] + m.open * 0.50 * np.sqrt(np.clip(1 - (u / 0.80) ** 2, 0, 1))
        hi = np.maximum(hi, lo + 0.002)
        y = hi + (lo - hi) * t
        dome = 0.012 * np.sqrt(np.clip(1 - params[:, 0] ** 2, 0, 1) * np.clip(1 - params[:, 1] ** 2, 0, 1))
        return np.stack([x, y, face.z(x, y) + (0.008 + dome if m.tongue else -0.03)], 1)
    return snap


def tooth_snap(face, side):
    def snap(params, m):
        k = max(m.teeth, 0.02)
        rho, psi, U, V = disc(params)
        # superellipse: rounded rectangle
        x = side * 0.0165 * min(k, 1.1) + 0.0155 * min(k, 1.1) * (0.45 * U + 0.55 * params[:, 0])
        top = m.peak - 0.012
        y = top - 0.052 * k * (1 - (0.45 * V + 0.55 * params[:, 1])) / 2
        dome = 0.008 * np.sqrt(np.clip(1 - rho * rho, 0, 1))
        return np.stack([x, y, face.z(x, y) + (0.007 + dome if m.teeth else -0.035)], 1)
    return snap


# ---- solids ---------------------------------------------------------------
def rot(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return np.array({
        "x": [[1, 0, 0], [0, c, -s], [0, s, c]],
        "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]],
        "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]],
    }[axis])


EAR = dict(x=0.4625, y=2.140, z=0.235, rx=0.212, ry=0.226, rz=0.118, yaw=22, roll=11)
EAR_PIVOT = np.array([0.36, 1.955, 0.22])


def ear_local(d):
    """Ear in its own frame: puffy disc with a dish pressed into the front."""
    p = d * [EAR["rx"], EAR["ry"], EAR["rz"]]
    r = np.hypot(p[:, 0] / 0.150, (p[:, 1] + 0.008) / 0.166)
    p[:, 2] -= 0.070 * (1 - smoothstep(0.25, 1.10, r)) * (d[:, 2] > 0)
    return p


def ear_place(p, side, pose):
    m = rot("y", side * EAR["yaw"]) @ rot("z", side * EAR["roll"]) @ rot("x", -4)
    p = p @ m.T + [side * EAR["x"], EAR["y"], EAR["z"]]
    if pose.ear:
        piv = EAR_PIVOT * [side, 1, 1]
        k = pose.ear
        spin = rot("z", side * (9 if k > 0 else 20) * k) @ rot("x", (-4 if k > 0 else -10) * k)
        p = (p - piv) @ spin.T + piv
        p[:, 1] += 0.012 * max(k, 0)
    return p


def ear_snap(side):
    return lambda d, pose: ear_place(ear_local(d), side, pose)


INNER_EAR = Outline([(0, 0.142), (0.078, 0.120), (0.119, 0.050), (0.114, -0.050), (0.074, -0.140), (0, -0.172)])


def ear_inner_snap(side):
    def snap(params, pose):
        rho, psi, _, _ = disc(params)
        r = np.sin(rho * math.pi / 2)
        x, y = INNER_EAR(r, psi)
        n = np.clip(1 - (x / EAR["rx"]) ** 2 - (y / EAR["ry"]) ** 2, 0, 1)
        q = np.hypot(x / 0.150, (y + 0.008) / 0.166)
        z = EAR["rz"] * np.sqrt(n) - 0.070 * (1 - smoothstep(0.25, 1.10, q))
        z += 0.010 * np.sqrt(np.clip(1 - r ** 4, 0, 1)) - 0.010 * r ** 10 + 0.003
        return ear_place(np.stack([x, y, z], 1), side, pose)
    return snap


def oriented(centre, axes, radii, shape=None):
    """Ellipsoid whose local +Z runs along axes[:, 2]."""
    centre, axes, radii = np.array(centre, float), np.array(axes, float), np.array(radii, float)

    def snap(d, pose):
        p = d * radii
        if shape:
            p = shape(d, p)
        return p @ axes.T + centre
    return snap


def frame(z_axis, up=(0, 0, 1)):
    z = np.array(z_axis, float)
    z /= np.linalg.norm(z)
    x = np.cross(up, z)
    x /= np.linalg.norm(x)
    return np.stack([x, np.cross(z, x), z], 1)


def toes(count, depth, spread, sigma):
    """Soft grooves on the +Z tip."""
    def shape(d, p):
        offs = [0.0] if count == 1 else np.linspace(-spread, spread, count)
        for o in offs:
            g = gauss((d[:, 0] - o) ** 2, sigma) * smoothstep(0.35, 0.95, d[:, 2]) * smoothstep(-0.75, 0.0, d[:, 1] + 0.4)
            p[:, 2] -= depth * g
            p[:, 1] -= depth * 0.45 * g * (d[:, 1] > 0)
        return p
    return shape


def build_parts():
    parts = {}

    def new(name, material, **kw):
        parts[name] = Part(name, material, **kw)
        return parts[name]

    new("Body_MainFur", "Body_MainFur").add(sphere(8), body_snap)
    new("Muzzle_LightFur", "Belly_LightFur").add(grid(9), muzzle_snap)
    new("Belly_LightFur", "Belly_LightFur").add(grid(8), belly_snap)
    face = FaceSurface([parts["Body_MainFur"], parts["Muzzle_LightFur"], parts["Belly_LightFur"]])

    for side, tag in ((-1, "R"), (1, "L")):  # Mochi's own left / right
        pivot = EAR_PIVOT * [side, 1, 1]
        new(f"Ear_{tag}", "Body_MainFur", pivot=pivot).add(sphere(4), ear_snap(side))
        new(f"Ears_Inner_{tag}", "Ears_Inner", pivot=pivot, parent=f"Ear_{tag}").add(grid(5), ear_inner_snap(side))

    # Mitten paws rest on the chest at the end of the sculpted sleeves; feet share the mesh.
    paws = new("Paws_Feet", "Paws_Feet")
    for s in (-1, 1):
        paw = np.array([s * 0.318, 0.792, 0.0])
        paw[2] = BODY.point(*BODY.front_params(paw[:1], paw[1:2]))[0, 2] + 0.082
        ax = frame((-s * 0.76, -0.60, 0.20))
        paws.add(sphere(3), oriented(paw, ax, (0.108, 0.102, 0.126), toes(1, 0.022, 0, 0.10)))
        # Feet: flat soles, toes turned out ~14 degrees.
        yaw = rot("y", s * 14)

        def sole(d, p, _t=toes(2, 0.030, 0.36, 0.12)):
            p = _t(d, p)
            p[:, 1] = np.where(p[:, 1] < 0, p[:, 1] * 0.92, p[:, 1])
            return p
        paws.add(sphere(3), oriented((s * 0.400, 0.086, 0.250), yaw, (0.154, 0.094, 0.205), sole))

    new("Tail", "Tail").add(sphere(3), oriented((0, 0.365, -0.765), np.eye(3), (0.140, 0.137, 0.136)))

    # Nose: rounded triangle.
    nz = face.z(np.zeros(1), np.array([1.481]))[0]

    def nose_shape(d, p):
        p[:, 0] *= 1 + 0.24 * d[:, 1]
        p[:, 1] += 0.006 * (1 - np.abs(d[:, 0]))
        return p
    new("Nose", "Nose").add(sphere(3), oriented((0, 1.481, nz - 0.004), rot("x", -8), (0.069, 0.049, 0.054), nose_shape))

    eyes, lights = new("Eyes", "Eyes", ao=0), new("Eyes_Highlight", "Eyes_Highlight", ao=0)
    for s in (-1, 1):
        ball, spots = eye_snaps(face, s)
        eyes.add(grid(6), ball)
        for spot in spots:
            lights.add(grid(4), spot)

    # Three strokes: philtrum, the "w", and a lower lip that hides behind the w until it opens.
    mouth = new("Mouth", "Mouth", ao=0)
    mouth.add(grid(3, 1), ribbon(face, stem_curve, 0.0085))
    mouth.add(grid(8, 1), ribbon(face, w_curve, 0.0095))
    mouth.add(grid(8, 1), ribbon(face, lower_curve, 0.0080, lift=-0.002), flip=True)
    new("Mouth_Cavity", "Mouth_Cavity", ao=0).add(grid(5, 3), cavity_snap(face))
    new("Tongue", "Tongue", ao=0).add(grid(4, 2), tongue_snap(face))
    teeth = new("Teeth", "Teeth", ao=0)
    for s in (-1, 1):
        teeth.add(grid(2), tooth_snap(face, s))

    blush = new("Cheek_Blush", "Cheek_Blush", ao=0)
    for s in (-1, 1):
        geo = grid(3)

        def snap(params, pose, s=s):
            x = s * 0.448 + 0.140 * params[:, 0]
            y = 1.311 + 0.115 * params[:, 1]
            return np.stack([x, y, face.z(x, y) + 0.004], 1)
        blush.add(geo, snap, uv=geo[0][:, :2] * 0.5 + 0.5)
    return parts


# --------------------------------------------------------------------------
# Ambient occlusion -> COLOR_0
# --------------------------------------------------------------------------
def bake_ao(parts, normals, samples=72, reach=0.85):
    """Per-vertex AO with a floor plane, tinted by the albedo (multi-bounce fit)."""
    verts, polys = [], []
    base = 0
    solid = [p for p in parts.values() if p.ao]
    for part in solid:
        p = part.points(POSES["Basis"])
        verts += [Vector(v) for v in p]
        polys += [tuple(i + base for i in f) for f in part.faces]
        base += len(p)
    verts += [Vector(v) for v in ((-4, 0, -4), (-4, 0, 4), (4, 0, 4), (4, 0, -4))]
    polys.append((base, base + 1, base + 2, base + 3))
    bvh = BVHTree.FromPolygons(verts, polys)

    i = np.arange(samples) + 0.5
    phi = i * math.pi * (3 - math.sqrt(5))
    r = np.sqrt(i / samples)
    hemi = np.stack([r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - r * r)], 1)

    out = {}
    for part in solid:
        pts, nrm = part.points(POSES["Basis"]), normals[part.name]
        ao = np.empty(len(pts))
        for k, (p, n) in enumerate(zip(pts, nrm)):
            t = np.cross(n, (0.0, 1.0, 0.0) if abs(n[1]) < 0.9 else (1.0, 0.0, 0.0))
            t /= np.linalg.norm(t)
            dirs = hemi @ np.stack([t, np.cross(n, t), n])
            o = Vector(p + n * 0.012)
            occ = 0.0
            for d in dirs:
                hit = bvh.ray_cast(o, Vector(d), reach)
                if hit[0]:
                    occ += (1 - hit[3] / reach) ** 1.4
            ao[k] = 1 - occ / samples
        # Two smoothing passes hide the vertex grid along creases.
        nb_sum, nb_n = np.zeros(len(pts)), np.zeros(len(pts))
        edges = np.array([(f[a], f[(a + 1) % 4]) for f in part.faces for a in range(4)])
        for _ in range(2):
            nb_sum[:] = nb_n[:] = 0
            np.add.at(nb_sum, edges[:, 0], ao[edges[:, 1]])
            np.add.at(nb_n, edges[:, 0], 1)
            ao = 0.5 * ao + 0.5 * nb_sum / nb_n
        ao = np.clip(1 - (1 - ao) * 0.80, 0.34, 1.0)
        alb = srgb_to_linear(PALETTE[part.material])
        a, b, c = 2.0404 * alb - 0.3324, -4.7951 * alb + 0.6417, 2.7552 * alb + 0.6903
        x = ao[:, None]
        out[part.name] = np.clip(np.maximum(x, ((x * a + b) * x + c) * x), 0, 1)
    return out


# --------------------------------------------------------------------------
# Materials
# --------------------------------------------------------------------------
def make_material(name, hex_colour, roughness=0.75, sss=0.12):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:  # Blender < 5
        mat.use_nodes = True
    mat.use_backface_culling = False
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgb = srgb_to_linear(hex_colour)
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.5
    bsdf.inputs["Subsurface Weight"].default_value = sss
    bsdf.inputs["Subsurface Radius"].default_value = (0.20, 0.10, 0.06)
    bsdf.inputs["Subsurface Scale"].default_value = 0.25
    mat.diffuse_color = (*rgb, 1)
    return mat


def make_blush_material():
    """#F598A5 with a radial alpha falloff packed as a PNG."""
    mat = make_material("Cheek_Blush", PALETTE["Cheek_Blush"], sss=0)
    n = 128
    g = (np.arange(n) + 0.5) / n * 2 - 1
    r = np.clip(np.hypot(*np.meshgrid(g, g)), 0, 1)
    alpha = 0.50 * (0.5 + 0.5 * np.cos(math.pi * r)) ** 1.25
    srgb = np.array([int(PALETTE["Cheek_Blush"][i:i + 2], 16) for i in (1, 3, 5)]) / 255
    px = np.empty((n, n, 4), np.float32)
    px[..., :3], px[..., 3] = srgb, alpha
    img = bpy.data.images.new("Cheek_Blush", n, n, alpha=True)
    img.alpha_mode = "STRAIGHT"
    img.pixels.foreach_set(px.ravel())
    img.pack()
    nt = mat.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    bsdf = next(k for k in nt.nodes if k.type == "BSDF_PRINCIPLED")
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    return mat


# --------------------------------------------------------------------------
# Objects, shape keys, clips
# --------------------------------------------------------------------------
def make_object(part, material, root, objects):
    basis = part.points(POSES["Basis"]) - part.pivot
    me = bpy.data.meshes.new(part.name)
    me.from_pydata([tuple(v) for v in to_blender(basis)], [], part.faces)
    me.materials.append(material)
    uv = np.vstack(part.uv)
    if uv.any():
        layer = me.uv_layers.new(name="UVMap")
        for loop in me.loops:
            layer.data[loop.index].uv = uv[loop.vertex_index]
    me.shade_smooth()
    me.validate()
    me.update()
    assert all(len(p.vertices) == 4 for p in me.polygons)

    ob = bpy.data.objects.new(part.name, me)
    bpy.context.collection.objects.link(ob)
    parent = objects.get(part.parent) if part.parent else root
    ob.parent = parent
    # Translation only: rotation 0, scale 1 on every node.
    if parent is root:
        ob.location = to_blender(part.pivot[None])[0]

    ob.shape_key_add(name="Basis", from_mix=False)
    for key in SHAPE_KEYS:
        kb = ob.shape_key_add(name=key, from_mix=False)
        kb.slider_min, kb.slider_max = 0.0, 1.0
        kb.value = 0.0
        kb.data.foreach_set("co", to_blender(part.points(POSES[key]) - part.pivot).ravel())
    return ob


def add_ao(ob, colours):
    attr = ob.data.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
    rgba = np.ones((len(ob.data.vertices), 4), np.float32)
    if colours is not None:
        rgba[:, :3] = colours
    attr.data.foreach_set("color", rgba.ravel())
    ob.data.color_attributes.active_color = attr


def push_clip(datablock, clip, keys):
    """keys: list of (data_path, index, [(frame, value), ...]) -> one NLA strip."""
    for path, index, frames in keys:
        for f, v in frames:
            if path.startswith("key_blocks"):
                kb = datablock.path_resolve(path.rsplit(".", 1)[0])
                kb.value = v
                kb.keyframe_insert("value", frame=f)
            else:
                getattr(datablock, path)[index] = v
                datablock.keyframe_insert(path, index=index, frame=f)
    ad = datablock.animation_data
    action = ad.action
    action.name = f"{clip}_{datablock.name}"
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 1, action)
    if hasattr(strip, "action_slot") and strip.action_slot is None and action.slots:
        strip.action_slot = action.slots[0]
    ad.action = None
    # Leave the datablock in its rest state.
    for path, index, _ in keys:
        if path.startswith("key_blocks"):
            datablock.path_resolve(path.rsplit(".", 1)[0]).value = 0.0
        else:
            getattr(datablock, path)[index] = 1.0 if path == "scale" else 0.0


def make_clips(root, objects):
    meshes = [o for o in objects.values() if o.type == "MESH"]

    # Idle: 4 s breathing loop with one ear twitch per side.
    n = 4 * FPS
    ts = range(1, n + 2, 6)
    breathe = [(f, math.sin(2 * math.pi * (f - 1) / (n / 2))) for f in ts]
    push_clip(root, "Idle", [
        ("scale", 2, [(f, 1 + 0.014 * b) for f, b in breathe]),
        ("scale", 0, [(f, 1 - 0.006 * b) for f, b in breathe]),
        ("scale", 1, [(f, 1 - 0.006 * b) for f, b in breathe]),
    ])
    for name, at, s in (("Ear_L", 40, 1), ("Ear_R", 86, -1)):
        push_clip(objects[name], "Idle", [("rotation_euler", 1, [
            (1, 0), (at, 0), (at + 3, s * 0.20), (at + 6, -s * 0.06), (at + 9, s * 0.13), (at + 14, 0), (n + 1, 0)])])

    # Expressions as weight tracks: ease in, hold, ease out.
    curves = {
        "Blink": {"Blink": [(1, 0), (4, 1), (6, 1), (11, 0)]},
        "Happy": {"Happy": [(1, 0), (8, 1), (52, 1), (60, 0)],
                  "Squash": [(1, 0), (6, .5), (12, 0), (24, 0), (28, .35), (34, 0), (60, 0)],
                  "Stretch": [(1, 0), (6, 0), (12, .45), (18, 0), (60, 0)]},
        "Excited": {"Excited": [(1, 0), (6, 1), (52, 1), (60, 0)],
                    "Squash": [(1, 0), (5, .7), (11, 0), (17, .5), (23, 0), (29, .5), (35, 0), (60, 0)],
                    "Stretch": [(1, 0), (5, 0), (11, .7), (17, 0), (23, .7), (29, 0), (35, 0), (60, 0)]},
        "Sleepy": {"Sleepy": [(1, 0), (24, 1), (96, 1), (120, 0)],
                   "Squash": [(1, 0), (30, .15), (60, .02), (90, .15), (120, 0)]},
        "Surprised": {"Surprised": [(1, 0), (5, 1), (50, 1), (60, 0)],
                      "Squash": [(1, 0), (3, .8), (8, 0), (14, .2), (20, 0), (60, 0)],
                      "Stretch": [(1, 0), (3, 0), (8, 1), (14, 0), (20, 0), (60, 0)]},
    }
    for clip, tracks in curves.items():
        for ob in meshes:
            push_clip(ob.data.shape_keys, clip,
                      [(f'key_blocks["{k}"].value', 0, frames) for k, frames in tracks.items()])


# --------------------------------------------------------------------------
# Accessories (from the Accessories sheet)
# --------------------------------------------------------------------------
def solid_object(name, material, chunks, parent):
    verts, faces, base = [], [], 0
    for pts, fs in chunks:
        verts.append(pts)
        faces += [tuple(i + base for i in f) for f in fs]
        base += len(pts)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in to_blender(np.vstack(verts))], [], faces)
    me.materials.append(material)
    me.shade_smooth()
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.parent = parent
    return ob


def tube(curve, radius, segs=48, ring=10, closed=True):
    """Quad tube around a parametric curve t in [0, 1]."""
    t = np.linspace(0, 1, segs, endpoint=not closed)
    e = 1e-3
    c = curve(t)
    tan = curve(t + e) - curve(t - e)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    up = np.tile([0.0, 0.0, 1.0], (segs, 1))
    flip = np.abs(tan[:, 2]) > 0.95
    up[flip] = [0, 1, 0]
    a = np.cross(tan, up)
    a /= np.linalg.norm(a, axis=1, keepdims=True)
    b = np.cross(tan, a)
    ang = np.linspace(0, 2 * math.pi, ring, endpoint=False)
    pts = np.concatenate([c[i] + radius * (np.cos(ang)[:, None] * a[i] + np.sin(ang)[:, None] * b[i])
                          for i in range(segs)])
    faces = [(i * ring + j, i * ring + (j + 1) % ring, ((i + 1) % segs) * ring + (j + 1) % ring,
              ((i + 1) % segs) * ring + j) for i in range(segs if closed else segs - 1) for j in range(ring)]
    return pts, faces


def lathe(profile, segs=56, place=lambda p: p):
    prof = np.array(profile, float)
    ang = np.linspace(0, 2 * math.pi, segs, endpoint=False)
    pts = np.concatenate([np.stack([r * np.sin(ang), np.full(segs, y), r * np.cos(ang)], 1) for r, y in prof])
    faces = [(i * segs + j, i * segs + (j + 1) % segs, (i + 1) * segs + (j + 1) % segs, (i + 1) * segs + j)
             for i in range(len(prof) - 1) for j in range(segs)]
    return place(pts), faces


def build_accessories():
    root = bpy.data.objects.new("Accessories", None)
    bpy.context.collection.objects.link(root)
    mats = {n: make_material(n, h, r, 0.05) for n, h, r in (
        ("Petal_Blue", "#A9D3E8", .75), ("Petal_Pink", "#F6B7C6", .75), ("Petal_White", "#FFF6EC", .75),
        ("Petal_Lilac", "#C9B6E4", .75), ("Flower_Centre", "#F6CC72", .75), ("Leaf", "#9CC98A", .75),
        ("Glasses_Frame", "#8A5FB0", .45), ("Hat_Felt", "#8E6BBF", .8), ("Hat_Band", "#F2BE5C", .7))}
    groups = {}
    for g in ("FlowerCrown", "Glasses", "WizardHat"):
        groups[g] = bpy.data.objects.new(g, None)
        bpy.context.collection.objects.link(groups[g])
        groups[g].parent = root

    # Flower crown: blossoms ringed just in front of the ears, dipping over the brow.
    ball, bf = sphere(1)
    buckets = {k: [] for k in ("Petal_Blue", "Petal_Pink", "Petal_White", "Petal_Lilac", "Flower_Centre", "Leaf")}
    order = ["Petal_Blue", "Petal_White", "Petal_Pink", "Petal_Lilac"]
    n = 16
    for i in range(n):
        az = 2 * math.pi * i / n
        y = 1.925 - 0.060 * math.cos(az) + (0.022 if i % 2 else -0.018)
        u = BODY.u_of_y(np.array([y]))
        p, nr = BODY.point(np.array([az]), u)[0], BODY.normal(np.array([az]), u)[0]
        nr = nr + np.array([0, 0.15, 0])
        ax = frame(nr, up=(0, 1, 0))
        size = 0.150 if i % 2 == 0 else 0.124
        c = p + ax[:, 2] * (0.034 if i % 2 else 0.058)
        for k in range(5):
            a = 2 * math.pi * (k / 5) + i * 0.7
            o = np.array([math.cos(a), math.sin(a), 0]) * size * 0.62
            loc = ball * [size * 0.50, size * 0.50, size * 0.24] + o
            buckets[order[i % 4]].append((loc @ ax.T + c, bf))
        buckets["Flower_Centre"].append(((ball * size * 0.29 + [0, 0, size * 0.20]) @ ax.T + c, bf))
        # Leaf tucked between neighbours.
        az2 = az + math.pi / n
        y2 = 1.920 + 0.055 * -math.cos(az2)
        u2 = BODY.u_of_y(np.array([y2]))
        p2, n2 = BODY.point(np.array([az2]), u2)[0], BODY.normal(np.array([az2]), u2)[0]
        ax2 = frame(n2, up=(0, 1, 0)) @ rot("z", 35 if i % 2 else -35)
        buckets["Leaf"].append(((ball * [0.042, 0.105, 0.020]) @ ax2.T + p2 + n2 * 0.012, bf))
    for m, chunks in buckets.items():
        solid_object(f"FlowerCrown_{m}", mats[m], chunks, groups["FlowerCrown"])

    # Glasses: round frames floating just off the eyes, temples hugging the head.
    rim_r, gx, gy, gz = 0.232, 0.326, 1.595, 0.875
    def rim(s):
        yaw = rot("y", s * 17)
        def c(t):
            a = 2 * math.pi * t
            return np.stack([rim_r * np.cos(a), rim_r * np.sin(a), 0 * a], 1) @ yaw.T + [s * gx, gy, gz]
        return c
    def bridge(t):
        x = -0.115 + 0.23 * t
        return np.stack([x, gy + 0.030 + 0.035 * np.sin(np.pi * np.clip(t, 0, 1)), gz + 0.055 + 0.018 * np.sin(np.pi * np.clip(t, 0, 1))], 1)
    def temple(s):
        x0 = s * (gx + rim_r * math.cos(math.radians(17)))
        z0 = gz - rim_r * math.sin(math.radians(17))
        def c(t):
            az = np.arctan2(x0, z0) + s * t * 0.95
            y = gy + 0.045 + 0.10 * t
            w = BODY.width(y)
            k = 1.0 + 0.018 + (np.hypot(x0, z0) / BODY.width(np.array([gy + .045]))[0] - 1.018) * np.clip(1 - 2.2 * t, 0, 1) ** 2
            return np.stack([w * np.sin(az) * k, y, w * np.cos(az) * k], 1)
        return c
    solid_object("Glasses_Frame", mats["Glasses_Frame"], [
        tube(rim(-1), 0.024), tube(rim(1), 0.024), tube(bridge, 0.021, 14, 10, False),
        tube(temple(-1), 0.017, 18, 8, False), tube(temple(1), 0.017, 18, 8, False)], groups["Glasses"])

    # Wizard hat: floppy brim plus a cone with a slight kink, seated on the crown.
    tilt = rot("x", 5) @ rot("z", 4)
    def seat(p):
        p = p.copy()
        h = np.clip((p[:, 1] - 0.10) / 1.05, 0, 1)
        p[:, 0] += 0.07 * h ** 2.2
        p[:, 2] -= 0.13 * h ** 2.0
        r = np.hypot(p[:, 0], p[:, 2])
        brim = smoothstep(0.55, 0.95, r) * (p[:, 1] < 0.09)
        a = np.arctan2(p[:, 0], p[:, 2])
        p[:, 1] += brim * (0.040 * np.cos(2 * a) + 0.022 * np.sin(3 * a))
        return p @ tilt.T + [0, 1.985, 0.060]
    cone = lambda y: 0.470 * (1 - (y - 0.03) / 1.14) ** 0.96
    body = [(0.44, -0.035), (0.74, -0.040), (0.915, -0.030), (0.945, -0.005), (0.915, 0.022), (0.74, 0.030),
            (0.540, 0.038), (0.485, 0.060)]
    body += [(cone(y), y) for y in np.linspace(0.10, 1.08, 14)]
    body += [(0.030, 1.135), (0.012, 1.152), (0.001, 1.156)]
    band = [(cone(0.055) - 0.02, 0.055), (cone(0.055) + 0.022, 0.066), (cone(0.13) + 0.028, 0.125), (cone(0.19) + 0.020, 0.186),
            (cone(0.20) - 0.02, 0.198)]
    solid_object("WizardHat_Felt", mats["Hat_Felt"], [lathe(body, place=seat)], groups["WizardHat"])
    solid_object("WizardHat_Band", mats["Hat_Band"], [lathe(band, place=seat)], groups["WizardHat"])
    return root


# --------------------------------------------------------------------------
# Export
# --------------------------------------------------------------------------
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


def export_glb(path, draco, animated):
    """Only pass options this Blender version knows about."""
    options = dict(
        filepath=path, export_format="GLB", export_yup=True, export_apply=False,
        export_normals=True, export_texcoords=True, export_tangents=False,
        export_materials="EXPORT", export_image_format="AUTO",
        export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
        export_morph=True, export_morph_normal=True, export_morph_tangent=False, export_morph_animation=True,
        export_try_sparse_sk=True, export_try_omit_sparse_sk=False,
        export_animations=animated, export_animation_mode="NLA_TRACKS", export_force_sampling=False,
        export_skins=False, export_cameras=False, export_lights=False, export_extras=False,
        export_draco_mesh_compression_enable=draco, export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12, export_draco_color_quantization=10,
        export_draco_generic_quantization=12,
    )
    known = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    skipped = [k for k in options if k not in known]
    if skipped:
        print("  exporter options not in this Blender version, skipped:", skipped)
    bpy.ops.export_scene.gltf(**{k: v for k, v in options.items() if k in known})
    print(f"  wrote {path}  {os.path.getsize(path) / 1024:.0f} KB")


def generate_character():
    reset_scene()
    parts = build_parts()
    root = bpy.data.objects.new("Mochi", None)
    bpy.context.collection.objects.link(root)

    names = {p.material for p in parts.values()}
    mats = {n: make_blush_material() if n == "Cheek_Blush" else
            make_material(n, PALETTE[n], 0.18 if n == "Eyes" else 0.35 if n == "Tongue" else 0.75,
                          0.0 if n.startswith(("Eyes", "Mouth")) else 0.12) for n in names}
    objects = {}
    for part in parts.values():
        objects[part.name] = make_object(part, mats[part.material], root, objects)

    normals = {}
    for name, ob in objects.items():
        n = np.empty(len(ob.data.vertices) * 3)
        ob.data.vertex_normals.foreach_get("vector", n)
        n = n.reshape(-1, 3)
        normals[name] = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
    print("  baking vertex AO ...")
    ao = bake_ao(parts, normals)
    for name, ob in objects.items():
        if name != "Cheek_Blush":
            add_ao(ob, ao.get(name))

    make_clips(root, objects)
    quads = {n: len(o.data.polygons) for n, o in objects.items()}
    print("  quads:", quads, "total", sum(quads.values()))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(here, "..", "public", "models"))
    ap.add_argument("--no-draco", action="store_true")
    ap.add_argument("--save-blend", action="store_true", help="also save .blend files next to the GLBs")
    args = ap.parse_args(argv)
    out = os.path.abspath(args.out)
    os.makedirs(out, exist_ok=True)

    print(f"Mochi generator - Blender {bpy.app.version_string}")
    generate_character()
    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, "hamster_character.blend"))
    export_glb(os.path.join(out, "hamster_character.glb"), not args.no_draco, True)

    reset_scene()
    build_accessories()
    export_glb(os.path.join(out, "hamster_accessories.glb"), not args.no_draco, False)


main()
