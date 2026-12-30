# Modélise dans Blender les habitacles absents des modèles d'origine (930, AE86, R34, R8).
# Repère du jeu : X gauche, Y haut, Z avant. Usage : blender --background --python tools/habitacles.py -- <dossier de sortie>
import bpy, math, sys, os, traceback
OUT = sys.argv[sys.argv.index('--') + 1]
G = lambda x, y, z: (x, -z, y)
COL = {'plastique': ((.022, .022, .024), .72, 0), 'cuir': ((.03, .028, .027), .55, 0), 'tissu': ((.045, .046, .05), .95, 0), 'moquette': ((.018, .018, .019), 1, 0), 'alu': ((.62, .63, .65), .28, 1), 'laque': ((.012, .012, .013), .12, 0), 'rouge': ((.42, .02, .015), .6, 0), 'beige': ((.30, .22, .145), .6, 0), 'blanc': ((.8, .8, .78), .5, 0), 'caoutchouc': ((.012, .012, .012), .9, 0), 'bois': ((.12, .05, .02), .35, 0)}
CAR = {
 'p930': dict(sx=1, w=.70, base=(.56, .85), face=.37, top=.875, hub=(.34, .775, .17), til=24, r=.188, sol=.20, eye=-.30, rad=-.62, av=.95, jauges=5, volant='930', siege='beige', garn='beige', porte=.70, console=.42, toit=1.2),
 'ae86': dict(sx=-1, w=.66, base=(.76, .875), face=.50, top=.89, hub=(-.34, .775, .27), til=24, r=.185, sol=.215, eye=-.24, rad=-.72, av=1.12, jauges=0, volant='3', siege='tissu', garn='plastique', porte=.665, console=.56, toit=1.22),
 'r34': dict(sx=-1, w=.70, base=(.90, .93), face=.58, top=.945, hub=(-.36, .82, .34), til=22, r=.185, sol=.18, eye=-.18, rad=-.82, av=1.2, jauges=0, volant='gtr', siege='tissu', garn='plastique', porte=.715, console=.60, toit=1.3),
 'r8': dict(sx=1, w=.71, base=(1.22, .82), face=.72, top=.855, hub=(.36, .755, .48), til=22, r=.183, sol=.225, eye=-.04, rad=-.52, av=1.35, jauges=0, volant='r8', siege='cuir', garn='cuir', porte=.72, console=.58, toit=1.19)}
def mat(n):
    m = bpy.data.materials.get(n)
    if m: return m
    c, r, me = COL[n]; m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me; return m
def fin(o, m, bevel=0, seg=3, sub=0, solid=0, par=None):
    o.data.materials.clear(); o.data.materials.append(mat(m))
    if solid: k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = solid; k.offset = 0
    if bevel: k = o.modifiers.new('b', 'BEVEL'); k.width = bevel; k.segments = seg; k.limit_method = 'ANGLE'; k.angle_limit = .6; k.harden_normals = False
    if sub: k = o.modifiers.new('u', 'SUBSURF'); k.levels = k.render_levels = sub
    for p in o.data.polygons: p.use_smooth = True
    if par: o.parent = par
    return o
def mesh(n, V, F):
    me = bpy.data.meshes.new(n); me.from_pydata(V, [], F); me.update(); o = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(o); return o
def grid(n, nu, nv, f, m, **k): # surface paramétrée
    V = [G(*f(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]; F = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]; return fin(mesh(n, V, F), m, **k)
def box(x, y, z, sx, sy, sz, m, b=.006, rx=0, ry=0, rz=0, par=None, seg=3): # rx : tangage, positif = haut vers l'arrière
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (sx, sz, sy); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.location = G(x, y, z); o.rotation_euler = (math.radians(-rx), math.radians(rz), math.radians(ry)); return fin(o, m, bevel=b, seg=seg, par=par)
def cyl(x, y, z, r, h, m, b=.002, rx=90, rz=0, n=40, par=None, r2=None): # axe le long de Z par défaut
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h); o = bpy.context.object; o.location = G(x, y, z); o.rotation_euler = (math.radians(rx), math.radians(rz), 0); return fin(o, m, bevel=b, seg=2, par=par)
def tore(x, y, z, R, r, m, rx=90, par=None, sq=None, nM=72, nm=14):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=nM, minor_segments=nm); o = bpy.context.object
    if sq:
        for v in o.data.vertices:
            if v.co.y < -R * sq: v.co.y = -R * sq + (v.co.y + R * sq) * .18
    o.location = G(x, y, z); o.rotation_euler = (math.radians(rx), 0, 0); return fin(o, m, par=par)
def spl(P, t): # Catmull-Rom
    n = len(P) - 1; t = max(0, min(.99999, t)) * n; i = int(t); f = t - i; g = lambda k: P[max(0, min(n, k))]; a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); return tuple(.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3) for k in range(len(b)))
def dash(C, id):
    zb, yb = C['base']; zf, yt, w, h = C['face'], C['top'], C['w'], C['hub'][0]
    soft = {'p930': 0, 'ae86': 0, 'r34': .035, 'r8': .09}[id]
    P = [(zb, yb), (zb * .5 + zf * .5, yt + .004), (zf + .045, yt + .002), (zf + .004, yt - .018), (zf + .004, yt - .075), (zf + .018, yt - .17), (zf + .06, yt - .235), (zf + .17, yt - .27), (zb + .02, yt - .33)]
    def f(u, v):
        X = (u * 2 - 1) * w; z, y = spl(P, v); e = abs(u * 2 - 1); back = soft * (1 - math.cos(min(1, e) * math.pi / 2)) * -1.0; z += (back * -.55 if id != 'r8' else -.07 * e ** 3) * (1 if v > .1 else 0); y -= .012 * e ** 4
        if id == 'r8': z += -.05 * math.exp(-((X - h) / .27) ** 2) * math.exp(-((v - .42) / .3) ** 2)
        return (X, y, z)
    grid('planche', 60, 48, f, 'cuir' if id == 'r8' else 'plastique')
    # bas de planche et tablier
    grid('tablier', 8, 6, lambda u, v: ((u * 2 - 1) * (w + .03), C['sol'] - .02 + v * (yt - .3 - C['sol']), C['av'] - .05 * v), 'moquette')
    # casquette des compteurs
    dz = -.062 if id == 'r8' else 0
    a, b = (.21, .115) if id == 'p930' else (.18, .105); hy = yt - .055
    grid('casquette', 36, 8, lambda u, v: (h + (a + .012 * v) * math.cos(math.pi * (1.04 - 1.08 * u)) * (1 if id != 'ae86' else 1.02), hy + (b + .006 * v) * abs(math.sin(math.pi * (1.04 - 1.08 * u))) ** (.72 if id in ('p930', 'r34', 'r8') else .38) * (1 if u > .02 and u < .98 else .2), zf - .042 + dz + v * .127), 'cuir' if id == 'r8' else 'plastique', solid=.012, bevel=.003)
    box(h, hy + .005, zf + .02 + dz, a * 1.86, b * 1.55, .02, 'laque', .004, rx=12)
    # cadrans : le jeu y dessine les aiguilles en direct
    W, H = a * 1.7, b * 1.42; cd = mesh('cadrans', [G(h + W / 2, hy - H / 2, zf - .014 + dz), G(h - W / 2, hy - H / 2, zf - .014 + dz), G(h - W / 2, hy + H / 2, zf - .006 + dz), G(h + W / 2, hy + H / 2, zf - .006 + dz)], [(0, 1, 2, 3)]); uv = cd.data.uv_layers.new(name='UVMap'); 
    for i, q in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = q
    cd.data.materials.append(mat('laque')); cd.name = 'cadrans'
def aer(x, y, z, w, h, rx=8, rond=False):
    if rond:
        tore(x, y, z - .004, w / 2, .006, 'alu', rx=90 + rx, nM=40, nm=10); cyl(x, y, z + .012, w / 2, .02, 'caoutchouc', rx=90 + rx)
        for k in (-1, 0, 1): box(x, y + k * w * .24, z, w * .86 * (1 - .25 * abs(k)), .0045, .02, 'plastique', .001, rx=rx + 20)
    else:
        for (a, b, c, d) in ((0, h / 2, w + .012, .008), (0, -h / 2, w + .012, .008), (w / 2, 0, .008, h), (-w / 2, 0, .008, h)): box(x + a, y + b, z - .004, c, d, .016, 'plastique', .003, rx=rx)
        box(x, y, z + .02, w, h, .012, 'caoutchouc', 0, rx=rx)
        for k in range(4): box(x, y + (k - 1.5) * h / 4.4, z + .002, w - .008, .003, .02, 'plastique', .001, rx=rx + 22)
def centre(C, id):
    zf, yt, w = C['face'], C['top'], C['w']; s = C['sx']
    if id == 'p930':
        aer(0, yt - .05, zf - .004, .17, .032); box(0, yt - .115, zf - .001, .19, .055, .02, 'laque', .003, rx=4); box(-.02, yt - .115, zf - .013, .1, .024, .004, 'plastique', .001, rx=4)
        for k in (-.082, .08): cyl(k, yt - .115, zf - .018, .011, .02, 'plastique', rx=94)
        for k in range(3): cyl(-.06 + k * .06, yt - .185, zf + .006, .013, .016, 'plastique', rx=100)
        box(-s * .36, yt - .115, zf + .002, .40, .11, .012, 'cuir', .006, rx=4); cyl(-s * .36, yt - .085, zf - .008, .01, .012, 'alu', rx=94); aer(-s * .62, yt - .055, zf - .002, .09, .032); aer(s * .62, yt - .055, zf - .002, .07, .032)
    elif id == 'ae86':
        box(0, yt - .13, zf - .004, .24, .235, .05, 'plastique', .008, rx=8); aer(-.055, yt - .055, zf - .034, .1, .04); aer(.055, yt - .055, zf - .034, .1, .04); box(0, yt - .125, zf - .024, .19, .05, .012, 'laque', .002, rx=8); box(0, yt - .19, zf - .014, .19, .045, .012, 'laque', .002, rx=8)
        for k in range(3): box(-.05 + k * .05, yt - .19, zf - .022, .007, .024, .012, 'blanc', .001, rx=8)
        for k in range(5): box(-.066 + k * .033, yt - .137, zf - .032, .02, .01, .008, 'plastique', .001, rx=8)
        box(-s * .39, yt - .15, zf + .004, .42, .13, .02, 'plastique', .008, rx=8); aer(-s * .58, yt - .05, zf - .002, .11, .04); aer(s * .60, yt - .05, zf - .002, .08, .04)
    elif id == 'r34':
        box(0, yt + .02, zf + .05, .20, .12, .12, 'plastique', .016, rx=10); e = mesh('ecran', [G(.075, yt - .02, zf - .013), G(-.075, yt - .02, zf - .013), G(-.075, yt + .064, zf + .002), G(.075, yt + .064, zf + .002)], [(0, 1, 2, 3)]); uv = e.data.uv_layers.new(name='UVMap'); e.data.materials.append(mat('laque'))
        for i, q in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = q
        box(0, yt - .16, zf + .0, .235, .2, .05, 'plastique', .012, rx=10); aer(-.056, yt - .085, zf - .03, .098, .044, rx=10); aer(.056, yt - .085, zf - .03, .098, .044, rx=10); box(0, yt - .155, zf - .018, .185, .05, .012, 'laque', .003, rx=10); box(0, yt - .213, zf - .008, .185, .04, .012, 'plastique', .003, rx=10)
        for k in range(3): cyl(-.06 + k * .06, yt - .213, zf - .018, .015, .02, 'plastique', rx=100)
        box(-s * .40, yt - .16, zf + .01, .42, .13, .02, 'plastique', .012, rx=10); aer(-s * .60, yt - .055, zf + .0, .09, .05, rx=10); aer(s * .625, yt - .055, zf + .0, .07, .05, rx=10)
    else:
        box(-.01, yt - .095, zf - .012, .23, .13, .04, 'laque', .01, rx=16); e = mesh('ecran', [G(.075, yt - .135, zf - .046), G(-.095, yt - .135, zf - .046), G(-.095, yt - .05, zf - .022), G(.075, yt - .05, zf - .022)], [(0, 1, 2, 3)]); uv = e.data.uv_layers.new(name='UVMap'); e.data.materials.append(mat('laque'))
        for i, q in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]): uv.data[i].uv = q
        for k in (-.16, .15): aer(k * 1.0, yt - .06, zf - .006, .066, .066, rx=16, rond=True)
        for k in (-.63, .63): aer(k, yt - .06, zf - .05, .07, .07, rx=16, rond=True)
        for k in range(3): cyl(-.075 + k * .066, yt - .19, zf - .022, .024, .028, 'plastique', rx=106); tore(-.075 + k * .066, yt - .19, zf - .036, .024, .003, 'alu', rx=106, nM=32, nm=8)
        box(-s * .40, yt - .13, zf - .008, .40, .012, .014, 'alu', .003, rx=16); box(-s * .40, yt - .19, zf + .01, .38, .09, .02, 'cuir', .012, rx=16)
def console(C, id):
    s, sol, zf, top = C['sx'], C['sol'], C['face'], C['console']; hw = .115 if id != 'p930' else .085; z1, z0 = zf + .1, C['rad'] + .12
    def f(u, v):
        a = math.pi * u; z = z0 + (z1 - z0) * v; H = (top - sol) * (.55 + .45 * min(1, max(0, (z - z0 - .15) / (z1 - z0 - .3))) ** 1.5) if id != 'p930' else .14 + .05 * v
        return (-math.cos(a) * hw * (1.12 - .12 * math.sin(a)), sol + H * abs(math.sin(a)) ** .32, z)
    grid('tunnel', 24, 24, f, 'moquette' if id == 'p930' else 'plastique')
    zl = C['hub'][2] + (.02 if id != 'r8' else -.02); yl = sol + (.17 if id == 'p930' else (top - sol) * .86)
    if id == 'r8':
        box(0, yl + .012, zl, .13, .012, .22, 'alu', .004); 
        for k in (-.024, 0, .024): box(k, yl + .019, zl, .007, .004, .085, 'caoutchouc', 0)
        box(0, yl + .019, zl, .056, .004, .007, 'caoutchouc', 0); cyl(0, yl + .07, zl, .006, .11, 'alu', rx=0); bpy.ops.mesh.primitive_uv_sphere_add(radius=.024, segments=32, ring_count=20); o = bpy.context.object; o.location = G(0, yl + .135, zl); fin(o, 'alu')
    else:
        grid('soufflet', 28, 10, lambda u, v: ((.052 - .036 * v ** .7 + .004 * math.sin(v * 22)) * math.cos(6.2832 * u), yl + v * .09, zl + (.062 - .046 * v ** .7 + .004 * math.sin(v * 22)) * math.sin(6.2832 * u)), 'cuir'); L = .24 if id == 'p930' else .13; cyl(0, yl + .06 + L / 2, zl - L * .06, .006, L, 'alu', rx=6); bpy.ops.mesh.primitive_uv_sphere_add(radius=.025, segments=32, ring_count=20); o = bpy.context.object; o.scale = (1, 1, 1.18); o.location = G(0, yl + .07 + L, zl - L * .12); fin(o, 'plastique' if id != 'r34' else 'alu')
    hb = z0 + .17; hy = sol + (.17 if id == 'p930' else (top - sol) * .62); cyl(s * .03, hy + .05, hb + .09, .013, .2, 'plastique', rx=76); cyl(s * .03, hy + .077, hb + .2, .009, .02, 'alu', rx=76); 
    if id != 'p930': box(0, hy + .0, z0 + .1, .17, .05, .26, 'cuir' if id == 'r8' else 'tissu', .018, rx=-3)
def volant(C, id):
    x, y, z = C['hub']; e = bpy.data.objects.new('volant', None); bpy.context.collection.objects.link(e); R = C['r']; k = C['volant']; red = 'rouge' if k == 'gtr' else 'cuir'
    tore(0, 0, 0, R, .0155 if k != '930' else .014, 'cuir', par=e, sq=.8 if k == 'r8' else None)
    if k == '930':
        for a in (0, 180): box(math.cos(math.radians(a)) * .105, -.018, .012, .16, .05, .014, 'cuir', .006, par=e)
        for a in (-52, -128): q = math.radians(a); box(math.cos(q) * .115, math.sin(q) * .115, .012, .14, .034, .013, 'cuir', .006, rz=a, par=e)
        box(0, -.018, -.004, .135, .115, .04, 'cuir', .02, par=e); cyl(0, -.012, -.026, .02, .006, 'alu', par=e)
    elif k == '3':
        for a in (8, 172, 270): q = math.radians(a); box(math.cos(q) * .115, math.sin(q) * .115, .008, .14, .04 if a != 270 else .05, .012, 'plastique', .005, rz=a, par=e)
        box(0, -.004, -.004, .15, .105, .044, 'plastique', .022, par=e); box(0, -.004, -.028, .05, .018, .004, 'alu', .002, par=e)
    elif k == 'gtr':
        for a in (4, 176): q = math.radians(a); box(math.cos(q) * .115, math.sin(q) * .115 - .004, .008, .14, .052, .014, 'cuir', .007, rz=a, par=e)
        box(0, -.115, .008, .055, .12, .014, 'cuir', .007, par=e); cyl(0, 0, -.004, .064, .045, 'cuir', b=.014, par=e); cyl(0, 0, -.029, .019, .004, 'rouge', par=e)
        for a in (38, 142): q = math.radians(a); tore(math.cos(q) * R, math.sin(q) * R, 0, .0163, .0022, 'rouge', rx=0, par=e, nM=20, nm=6)
    else:
        for a in (3, 177): q = math.radians(a); box(math.cos(q) * .115, math.sin(q) * .115, .008, .14, .046, .014, 'cuir', .007, rz=a, par=e); box(math.cos(q) * .098, math.sin(q) * .1 + .002, -.003, .036, .022, .008, 'laque', .003, par=e)
        for a in (-68, -112): q = math.radians(a); box(math.cos(q) * .108, math.sin(q) * .108, .008, .1, .02, .012, 'alu', .004, rz=a, par=e)
        cyl(0, -.004, -.002, .058, .046, 'cuir', b=.016, par=e)
        for t in range(4): tore((t - 1.5) * .0115, -.004, -.027, .0072, .0011, 'alu', par=e, nM=24, nm=6)
        for a in (1, -1): box(a * .125, .03, .035, .05, .085, .005, 'alu', .002, par=e)
    e.location = G(x, y, z); e.rotation_euler = (math.radians(C['til']), 0, 0)
    q = math.radians(C['til']); L = .22; cyl(x, y - math.sin(q) * L * .5 - .0, z + math.cos(q) * L * .55 + .02, .034, L, 'plastique', b=.01, rx=90 + C['til']); 
    for a in (1, -1): cyl(x + a * .11, y - .012, z + .085, .0055, .17, 'plastique', rx=90, rz=90); box(x + a * .185, y - .012, z + .085, .05, .016, .01, 'plastique', .004)
def siege(x, C, id):
    z = C['eye'] + .03; sol = C['sol']; m = C['siege']; bolt = {'p930': .035, 'ae86': .045, 'r34': .07, 'r8': .075}[id]; W = .25; yc = sol + .13
    def coussin(u, v):
        t = u * 2 - 1; s = v; X = W * t * (1 - .06 * (s - .5) ** 2); Z = z - .19 + s * .52; edge = max(0, (abs(t) - .62) / .38); Y = yc + .115 + .05 * s + bolt * math.sin(min(1, edge * 1.25) * math.pi * .62) - .02 * math.exp(-((s - .25) / .3) ** 2) - (.10 * max(0, (s - .86) / .14) ** 2) - (.13 * max(0, (abs(t) - .93) / .07)) + .0035 * math.cos(t * 26) * (1 if edge == 0 else 0); return (x + X, Y, Z)
    def dos(u, v):
        t = u * 2 - 1; s = v; W2 = W * (1 - .22 * max(0, (s - .55) / .45) ** 1.6); edge = max(0, (abs(t) - .6) / .4); H = .60; a = math.radians(18); dep = .04 * math.exp(-((s - .3) / .2) ** 2) + bolt * 1.15 * math.sin(min(1, edge * 1.25) * math.pi * .62) * (1 - .55 * s) - .11 * max(0, (abs(t) - .92) / .08) - .09 * max(0, (s - .92) / .08) ** 2 + .0035 * math.cos(t * 26) * (1 if edge == 0 else 0); return (x + W2 * t, yc + .10 + s * H * math.cos(a) + dep * math.sin(a), z - .16 - s * H * math.sin(a) + dep * math.cos(a))
    grid('coussin', 44, 30, coussin, m); grid('dossier', 44, 36, dos, m); grid('coque', 20, 18, lambda u, v: (x + (W + .012) * math.sin((u - .5) * math.pi) * (1 - .2 * max(0, (v - .55) / .45) ** 1.6), yc + .05 + v * .60, z - .19 - v * .185 - .075 * math.cos((u - .5) * math.pi) ** .5), 'plastique')
    box(x, yc + .02, z + .06, .44, .16, .46, 'plastique', .03); 
    ht = yc + .10 + .6 * math.cos(math.radians(18)); hz = z - .16 - .6 * math.sin(math.radians(18))
    if id in ('p930', 'r8'): box(x, ht + .035, hz - .0, .25, .16, .085, m, .035, rx=14, seg=5)
    else:
        box(x, ht + .10, hz - .02, .25, .14, .085, m, .035, rx=12, seg=5)
        for k in (-.06, .06): cyl(x + k, ht + .02, hz - .01, .0055, .12, 'alu', rx=12)
    box(x + .27 * (-1 if x > 0 else 1), yc + .16, z - .14, .022, .06, .03, 'rouge', .004)
def coque(C, id):
    s, w, sol, za, zr, yt = C['sx'], C['porte'], C['sol'], C['av'], C['rad'], C['top']; g = C['garn']; belt = yt - .035
    grid('sol', 12, 20, lambda u, v: ((u * 2 - 1) * (w + .02), sol, zr + v * (za - zr)), 'moquette')
    for k in (1, -1):
        def f(u, v, k=k): z = C['face'] + .14 - u * (C['face'] + .14 - zr); y = sol + v * (belt - sol); return (k * (w - .035 * math.sin(math.pi * min(1, v * 1.02)) ** 2 * (1 if v > .1 else .4) - .02 * v), y, z)
        grid('porte', 30, 24, f, g); zc = C['hub'][2] - .28; box(k * (w - .06), sol + .43, zc, .075, .045, .42, 'cuir' if g != 'beige' else 'beige', .018, rx=-4); box(k * (w - .05), sol + .27, zc + .02, .05, .13, .5, 'moquette', .02); cyl(k * (w - .045), belt - .075, zc + .3, .014, .012, 'alu', rx=0, rz=90); box(k * (w - .052), belt - .08, zc + .26, .012, .02, .085, 'alu', .004); box(k * (w - .012), belt + .004, (C['face'] + zr) / 2 + .06, .05, .014, C['face'] - zr + .1, 'caoutchouc', .004)
        tore(k * (w - .042), sol + .21, zc + .36, .07, .004, 'plastique', rx=0).rotation_euler = (0, math.radians(90), 0)
    # arrière : cloison ou banquette
    grid('cloison', 12, 10, lambda u, v: ((u * 2 - 1) * (w + .01), sol + v * (yt + .02 - sol), zr - .10 * v), 'moquette')
    if id != 'r8':
        for k in (1, -1): box(k * .30, sol + .22, zr + .13, .46, .16, .34, C['siege'], .05, rx=-6, seg=4); box(k * .30, sol + .43, zr + .02, .46, .40, .11, C['siege'], .04, rx=14, seg=4)
        box(0, yt + .0, zr - .26, w * 1.9, .02, .34, 'moquette', .004)
    for k in (-1, 1): box(C['hub'][0] + (k * .055 if k < 0 else .05), sol + .17, za - .16, .05, .09, .012, 'caoutchouc', .004, rx=-38)
    box(C['hub'][0] + s * -.13 if s > 0 else C['hub'][0] - .13, sol + .15, za - .15, .05, .15, .012, 'caoutchouc', .004, rx=-38)
def tube(P, r, m, n=20, k=48): # tube le long d'une courbe, évasement possible (r : fonction de t)
    import mathutils
    pts = [mathutils.Vector(spl(P, i / k)) for i in range(k + 1)]; V = []; u = mathutils.Vector((1, 0, 0))
    for i, p in enumerate(pts):
        t = (pts[min(k, i + 1)] - pts[max(0, i - 1)]).normalized(); u = (u - t * u.dot(t)).normalized(); b = t.cross(u); R = r(i / k)
        for j in range(n): a = 2 * math.pi * j / n; q = p + u * (R * math.cos(a)) + b * (R * math.sin(a)); V.append(G(*q))
    return fin(mesh('tube', V, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k) for j in range(n)]), m, solid=.004)
def kit_ami(): # aileron à profil d'aile sur cols de cygne ancrés au toit, échappements, prise d'air, échangeur
    ch, sp, wy, wz, inc = .29, .66, 1.66, -.93, math.radians(9)
    def profil_aile(ch, th): # contour fermé, cambrure vers le bas
        up, dn = [], []
        for i in range(25):
            c = (1 - math.cos(math.pi * i / 24)) / 2; t = 5 * th * (.2969 * math.sqrt(c) - .126 * c - .3516 * c * c + .2843 * c ** 3 - .1015 * c ** 4); cam = -.075 * 4 * c * (1 - c); up.append((c * ch, (cam + t) * ch)); dn.append((c * ch, (cam - t) * ch))
        return up + dn[::-1][1:-1]
    def aile(y, z, ch, th, inc, m, span):
        S = profil_aile(ch, th); N = 24; V = []
        for i in range(N + 1):
            x = (i / N * 2 - 1) * span; tw = inc * (1 - .35 * (x / span) ** 2)
            for a, b in S: a2 = a - ch * .3; V.append(G(x, y + b * math.cos(tw) + a2 * math.sin(tw), z - (a2 * math.cos(tw) - b * math.sin(tw))))
        n = len(S); F = [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(N) for j in range(n)] + [tuple(range(n)), tuple(N * n + j for j in range(n))[::-1]]; o = fin(mesh('aile', V, F), m)
        k = o.modifiers.new('w', 'EDGE_SPLIT'); k.split_angle = 1.0
    aile(wy, wz, ch, .13, inc, 'laque', sp); aile(wy + .062, wz - .235, .085, .12, math.radians(30), 'rouge', sp)
    for k in (1, -1):
        # dérives arrondies
        C = [(-.13, -.10), (.17, -.13), (.245, -.06), (.26, .10), (.20, .13), (-.10, .055), (-.15, -.02)]; V = []; n = 56
        for d in (0, .012):
            for i in range(n): a, b = spl(C + [C[0]], i / n); V.append(G(k * (sp + d), wy + b, wz - a))
        o = fin(mesh('derive', V, [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]), 'laque', bevel=.003); k2 = o.modifiers.new('e', 'EDGE_SPLIT'); k2.split_angle = .8
        # col de cygne : platine boulonnée sur le toit, bras courbe qui saisit l'aile par le dessus
        x = k * .30; A = [(x, 1.375, -.64), (x, 1.47, -.70), (x, 1.62, -.75), (x, 1.725, -.83), (x, 1.715, -.92), (x, 1.675, -.95)]; V = []; N = 40
        for d in (-.007, .007):
            for i in range(N + 1):
                p = spl(A, i / N); q = spl(A, min(1, i / N + .02)); r0 = spl(A, max(0, i / N - .02)); dy, dz = q[1] - r0[1], q[2] - r0[2]; L = math.hypot(dy, dz) or 1; wd = .045 - .022 * (i / N)
                for e in (-1, 1): V.append(G(x + d, p[1] + e * wd * -dz / L, p[2] + e * wd * dy / L))
        M = (N + 1) * 2; F = []
        for i in range(N): a = i * 2; F += [(a, a + 1, a + 3, a + 2), (M + a, M + a + 2, M + a + 3, M + a + 1), (a, a + 2, M + a + 2, M + a), (a + 1, M + a + 1, M + a + 3, a + 3)]
        F += [(0, M, M + 1, 1), (2 * N, 2 * N + 1, M + 2 * N + 1, M + 2 * N)]; o = fin(mesh('col', V, F), 'alu'); k3 = o.modifiers.new('e', 'EDGE_SPLIT'); k3.split_angle = .7
        box(x, 1.387, -.66, .075, .012, .17, 'alu', .004, rx=-13)
        for a in (-.055, .055): cyl(x + k * .024, 1.397 + a * .22, -.66 + a, .008, .01, 'plastique', rx=0)
        # échappements : sortent sous le pare-chocs, remontent le long des angles, pavillon ouvert
        tube([(k * .30, .24, -.95), (k * .40, .22, -1.14), (k * .50, .32, -1.235), (k * .515, .60, -1.235), (k * .515, .95, -1.20), (k * .52, 1.22, -1.19), (k * .53, 1.36, -1.25)], lambda t: .036 if t < .86 else .036 + .032 * ((t - .86) / .14) ** 1.6, 'alu', n=28, k=90)
        for y, z in ((.52, -1.21), (.80, -1.17)): box(k * .5, y, z + .012, .12, .022, .07, 'plastique', .005); tore(k * .515, y, -1.232 + (y - .52) * .09, .039, .005, 'plastique', rx=0, nM=36, nm=8)
        # bandes de course plaquées sur le toit
        R = [(.42, 1.405), (.2, 1.425), (-.1, 1.437), (-.3, 1.433), (-.5, 1.423), (-.66, 1.392), (-.79, 1.345)]; grid('bande', 3, 40, lambda u, v: (k * (.235 + u * .055), spl(R, v)[1] + .003, spl(R, v)[0]), 'rouge')
    # prise d'air de toit
    def scoop(u, v): a = math.pi * u; w = .15 * (1 - .28 * v ** 2); h = .115 * (1 - v ** 2.2) + .004; return (-math.cos(a) * abs(math.cos(a)) ** -.35 * w if abs(math.cos(a)) > .001 else 0, 1.432 + h * abs(math.sin(a)) ** .5, .16 - v * .56)
    grid('prise', 36, 24, scoop, 'laque', solid=.007); box(0, 1.475, .10, .26, .075, .012, 'caoutchouc', .002)
    for i in range(3): box(0, 1.455 + i * .022, .115, .27, .004, .012, 'alu', .001)
    # échangeur sous le pare-chocs
    box(0, .285, 1.185, .74, .145, .05, 'caoutchouc', .01)
    for i in range(11): box(0, .225 + i * .012, 1.212, .72, .0035, .008, 'alu', .001)
    for e in (1, -1): box(0, .285 + e * .074, 1.205, .76, .012, .03, 'alu', .004); box(e * .375, .285, 1.205, .03, .15, .04, 'alu', .008); tube([(e * .375, .28, 1.19), (e * .44, .27, 1.16), (e * .47, .26, 1.08), (e * .45, .25, .98)], lambda t: .026, 'rouge', n=18, k=24)
def uvs():
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or o.name in ('cadrans', 'ecran'): continue
        me = o.data; uv = me.uv_layers.new(name='UVMap') if not me.uv_layers else me.uv_layers[0]; mw = o.matrix_basis
        for p in me.polygons:
            n = p.normal; a = max(range(3), key=lambda i: abs(n[i])); i, j = [(1, 2), (0, 2), (0, 1)][a]
            for l in p.loop_indices: c = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (c[i] * 5, c[j] * 5)
log = []
for id, C in [*CAR.items(), ('ami', None)]:
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.data.materials.clear() if hasattr(bpy.data.materials, 'clear') else None
        if id == 'ami': kit_ami()
        else: dash(C, id); centre(C, id); console(C, id); volant(C, id); siege(C['hub'][0], C, id); siege(-C['hub'][0], C, id); coque(C, id)
        uvs(); bpy.context.view_layer.update()
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{id}.glb'), export_format='GLB', export_apply=True, export_yup=True, export_tangents=False); n = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'); log.append(f'{id} ok {n} faces')
    except Exception: log.append(id + ' ' + traceback.format_exc())
open(os.path.join(OUT, 'fini.txt'), 'w').write('\n'.join(log))
