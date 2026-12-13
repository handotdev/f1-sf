"""Bake soft contact lighting at shared vertices. Invoked by tools/pack.mjs."""
import bpy, sys, json, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
from math import sin, cos, pi, sqrt
data=json.loads(Path('.work/vertices.json').read_text())
tris=[]
coords=[]
normals=[]
for section,mesh in data.items():
    origin=Vector(mesh['origin'])
    p=mesh['p'];n=mesh['n'];ix=mesh['ix']
    start=len(coords)
    for j in range(0,len(ix),3):
        tris.append((start+ix[j],start+ix[j+1],start+ix[j+2]))
    for j in range(0,len(p),3):
        coords.append(Vector(p[j:j+3])+origin)
        normals.append(Vector(n[j:j+3]).normalized())
tree=BVHTree.FromPolygons(coords,tris,all_triangles=True)
N=72
rays=[]
for j in range(N):
    r=sqrt((j+.5)/N)
    a=2.39996322973*j
    rays.append((cos(a)*r,sin(a)*r,sqrt(1-r*r)))
ao=bytearray()
cache={}
for p,n in zip(coords,normals):
    key=(round(p.x,4),round(p.y,4),round(p.z,4),round(n.x,2),round(n.y,2),round(n.z,2))
    if key not in cache:
        hit=0.
        u=n.orthogonal().normalized()
        w=n.cross(u)
        q=p+n*.0028
        for x,y,z in rays:
            d=u*x+w*y+n*z
            dist=tree.ray_cast(q,d,.67)[3]
            if dist!=None:hit+=1/(1+dist*5.6)
        cache[key]=round(255*max(.124,1-hit/N)**1.68)
    ao.append(cache[key])
Path('.work/occlusion.bin').write_bytes(ao)
print(len(cache),'unique point normals baked',len(ao),'vertices')
