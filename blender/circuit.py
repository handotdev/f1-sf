"""Build an editable native Blender race and the camera cut from the live course.
Run tools/export.mjs before this script. All scene textures are packed at save.
"""
import gzip,json,sys,time,math
from pathlib import Path
from math import sin,cos,pi,tan,radians
from collections import defaultdict
import bpy as B
from mathutils import Vector, Matrix
root=Path.cwd()
archive=json.load(gzip.open(root/'.work/circuit.json.gz'))
B.context.preferences.filepaths.save_version=0
B.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
B.ops.wm.open_mainfile(filepath=str(root/'blender/APX-07.blend'))
sc=B.context.scene
sc.name='03    /    San Francisco 2086'
sc.frame_start=1
sc.frame_end=archive['motion'][-1]['n']
sc.render.fps=30
sc.render.resolution_x=3840;sc.render.resolution_y=1608;sc.render.resolution_percentage=100
sc.render.engine='CYCLES';sc.cycles.samples=36;sc.cycles.use_denoising=True
sc.cycles.max_bounces=4;sc.cycles.glossy_bounces=3;sc.cycles.diffuse_bounces=2
sc.cycles.sample_clamp_indirect=6;sc.render.use_persistent_data=True
sc.view_settings.exposure=-.21
sc.render.filepath='//renders/shot_'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB'
w,h=sc.render.resolution_x,sc.render.resolution_y
C=Matrix.Rotation(pi/2,4,'X')
Ci=C.inverted()
def matrix(a):return Matrix([a[i:i+4] for i in range(0,16,4)]).transposed()
def xyz(p):return (p[0],-p[2],p[1])
def chunk(values,n):return (values[i:i+n] for i in range(0,len(values),n))
def folder(name,parent=None):
    c=B.data.collections.new(name)
    (parent or sc.collection).children.link(c);return c
def add_obj(coll,name,data=None):
    o=B.data.objects.new(name,data);coll.objects.link(o);return o
def shade(name,color,m=.03,r=.5,e=0):
    mat=B.data.materials.new(name)
    mat.diffuse_color=tuple(color[:3])+(1,)
    mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    for k,a in [('Base Color',mat.diffuse_color),('Metallic',m),('Roughness',r),('Emission Color',mat.diffuse_color),('Emission Strength',e)]:
        p.inputs[k].default_value=a
    return mat
def insert(mat,name,x,y):
    n=mat.node_tree.nodes.new(name);n.location=(x,y);return n
def wire(mat,a,aa,b,bb):mat.node_tree.links.new(a.outputs[aa],b.inputs[bb])
def noise(mat,scale,strength,depth):
    p=mat.node_tree.nodes.get('Principled BSDF')
    coord=insert(mat,'ShaderNodeTexCoord',-1060,-141)
    n=insert(mat,'ShaderNodeTexNoise',-810,-132)
    n.inputs['Scale'].default_value=scale;n.inputs['Detail'].default_value=3.5
    b=insert(mat,'ShaderNodeBump',-512,-73);b.inputs['Strength'].default_value=strength;b.inputs['Distance'].default_value=depth
    wire(mat,coord,'Object',n,'Vector');wire(mat,n,'Fac',b,'Height');wire(mat,b,'Normal',p,'Normal')
    return n
def texture(mat,path,emission=1.):
    p=mat.node_tree.nodes['Principled BSDF']
    n=insert(mat,'ShaderNodeTexImage',-602,86);n.image=B.data.images.load(str(path),check_existing=True)
    n.extension='EXTEND'
    wire(mat,n,'Color',p,'Base Color');wire(mat,n,'Color',p,'Emission Color')
    p.inputs['Emission Strength'].default_value=emission
    return n
def make_mesh(coll,name,verts,faces,materials,ids=None,uv=None):
    me=B.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    for m in materials:me.materials.append(m)
    if ids:me.polygons.foreach_set('material_index',ids)
    if uv:
        layer=me.uv_layers.new(name='Projection')
        layer.data.foreach_set('uv',[t for f in faces for i in f for t in uv[i]])
    return add_obj(coll,name,me)

# Collapse source pieces into body and four wheel assemblies per livery.
cars=folder('A    /    Starting grid')
orig=[c for c in list(sc.collection.children) if c!=cars]
assemblies=defaultdict(list)
for x in orig:
    if 'Photography' in x.name:continue
    name=x.name if x.name.startswith('Wheel') else 'Monocoque'
    for ob in x.objects:
        if ob.type not in {'MESH','FONT','CURVE'}:continue
        if 'Livery' in ob.name and '07' in ob.name:name0='No. 07'
        else:name0=name
        assemblies[name0].append(ob)
B.context.view_layer.update()
template={}
DG=B.context.evaluated_depsgraph_get()
for name,group in assemblies.items():
    verts=[];faces=[];ids=[];mats=[]
    pivot=Vector((0,0,0))
    if name.startswith('Wheel'):pivot=B.data.objects[name].matrix_world.translation.copy()
    for ob in group:
        eo=ob.evaluated_get(DG)
        mesh=eo.to_mesh()
        if not mesh:continue
        offset=len(verts)
        mat=ob.material_slots[0].material if len(ob.material_slots) and ob.material_slots[0].material else B.data.materials['Carbon']
        if mat not in mats:mats.append(mat)
        ix=mats.index(mat)
        mt=ob.matrix_world
        verts.extend([tuple(mt@x.co-pivot) for x in mesh.vertices])
        faces.extend([tuple(offset+i for i in poly.vertices) for poly in mesh.polygons])
        ids.extend([ix]*len(mesh.polygons))
        eo.to_mesh_clear()
    me=B.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    for mat in mats:me.materials.append(mat)
    me.polygons.foreach_set('material_index',ids)
    if not name.startswith('No.'):
        for p in me.polygons:p.use_smooth=True
        edge_faces=defaultdict(list)
        for p in me.polygons:
            for key in p.edge_keys:edge_faces[key].append(p.index)
        for edge in me.edges:
            link=edge_faces[edge.key]
            if len(link)==2 and me.polygons[link[0]].normal.dot(me.polygons[link[1]].normal)<.692:edge.use_edge_sharp=True
    if me.validate():print('Mesh cleanup',name,flush=True)
    template[name]=(me,pivot)
    print(name,len(verts),len(faces),flush=True)
# Keep the evaluated prototype intact while detaching it. This also ensures
# the original high-detail assemblies stay accessible in the source editor.
del DG,eo,mesh
source_scene=B.data.scenes.new('04    /    Vehicle components')
source_scene.world=sc.world.copy()
source_scene.render.engine='CYCLES'
source_scene.cycles.samples=48
source_scene.render.resolution_x=2400
source_scene.render.resolution_y=1350
source_scene.camera=sc.camera
for coll in orig:
    source_scene.collection.children.link(coll)
    sc.collection.children.unlink(coll)
sc.camera=None
B.context.view_layer.update()
print('Prototype isolated',flush=True)
wheels=[];fleet=[];numbers=json.loads((root/'public/assets/field.json').read_text())
for i,(number,color) in enumerate(zip(['07','12','23','36','44','81'],archive['colors'])):
    c=folder(number+'    /    APX',cars)
    parent=add_obj(c,'Car '+number+'  •  transform');parent.empty_display_size=.31;parent.rotation_mode='QUATERNION'
    fleet.append(parent);axles=[]
    paint=shade('Livery '+number,color,.29,.24)
    paint.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value=.54
    for name,(me,pivot) in template.items():
        if name=='No. 07' and i:continue
        ob=add_obj(c,number+'  /  '+name,me)
        ob.parent=parent;ob.location=pivot
        if name.startswith('Wheel'):axles.append(ob)
        for slot in ob.material_slots:
            if slot.material and slot.material.name in ['Rosso','Flare','Oxblood'] and i:
                slot.link='OBJECT';slot.material=paint
    if i:
        vtx,tri=numbers[number]
        num=make_mesh(c,'No. '+number,[(x/10000,-z/10000,y/10000) for x,y,z in chunk(vtx,3)],list(chunk(tri,3)),[B.data.materials['Ice']])
        num.parent=parent
    wheels.append(axles)
B.context.view_layer.update()
print('Grid ready',flush=True)
# Physical asphalt, striping, and a closed centre spline.
ground=folder('B    /    Pacific circuit')
roadmat=shade('Basalt • aggregate',(.049,.057,.074),.18,.367)
grain=noise(roadmat,114,.44,.016)
# Metre-scale polished areas and fine aggregate have separate frequencies.
wear=insert(roadmat,'ShaderNodeTexNoise',-886,342)
wear.inputs['Scale'].default_value=1.85
wear.inputs['Detail'].default_value=5.
wire(roadmat,grain.inputs['Vector'].links[0].from_node,'Object',wear,'Vector')
bsdf=roadmat.node_tree.nodes['Principled BSDF']
for texnode,slot,ends,x,y in [
    (grain,'Base Color',[(.012,.015,.023,1),(.083,.098,.127,1)],-453,302),
    (wear,'Roughness',[(.285,)*3+(1,),(.552,)*3+(1,)],-481,644)]:
    ramp=insert(roadmat,'ShaderNodeValToRGB',x,y)
    for reg,val,q in zip(ramp.color_ramp.elements,ends,[.31,.69]):
        reg.position=q;reg.color=val
    wire(roadmat,texnode,'Fac',ramp,'Fac');wire(roadmat,ramp,'Color',bsdf,slot)
road=archive['road'];V=[Vector(xyz(p)) for p in chunk(road['vertices'],3)]
surface=make_mesh(ground,'Course  /  %.3f km'%(archive['length']/1000),V,list(chunk(road['indices'],3)),[roadmat],uv=list(chunk(road['uv'],2)))
for p in surface.data.polygons:p.use_smooth=True
paint=shade('Ceramic stripe',(.619,.611,.572),.04,.52)
stripe_red=shade('Circuit vermilion',(.61,.043,.012),.09,.39)
asphalt=shade('Grid • dark',(.012,.014,.02),.1,.65)
st=[];ft=[];it=[]
def lane(i,x,dz):
    r=V[i*2].lerp(V[i*2+1],(x+9.54)/19.08)
    r.z+=dz;return tuple(r)
def ribbon(i,a,b,k=0):
    j=len(st);st.extend([lane(i,a,.004),lane(i,b,.004),lane(i+1,b,.004),lane(i+1,a,.004)])
    ft.append((j,j+1,j+2,j+3));it.append(k)
for i in range(len(V)//2-1):
    for sign in [-1,1]:
        for x,dx in [(8.32,.168),(8.69,.048)]:
            ribbon(i,x*sign-dx/2,x*sign+dx/2)
        ribbon(i,sign*9.12-.31,sign*9.12+.31,(i%2))
        if i%3==0:ribbon(i,3.23*sign-.056,3.23*sign+.056)
for i in range(36):
    for j in range(3):
        x=-9+.5*i;y=.5*j
        a=len(st);st.extend([(x,y,29.04),(x+.5,y,29.04),(x+.5,y+.5,29.04),(x,y+.5,29.04)])
        ft.append((a,a+1,a+2,a+3));it.append(2*((i+j)%2))
markings=make_mesh(ground,'Kerbs and track markings',st,ft,[paint,stripe_red,asphalt],it)
markings.visible_shadow=False
path=B.data.curves.new('Closed  /  racing line','CURVE');path.dimensions='3D'
sp=path.splines.new('POLY');sp.points.add(len(archive['centers'])-1);sp.use_cyclic_u=True
for point,q in zip(sp.points,archive['centers']):point.co=(*xyz(q),1)
line=add_obj(ground,'Racing centreline',path);line.hide_render=True;line.hide_viewport=True
print('Asphalt ready',flush=True)

# Panels, pylons, glass, bridge trusses and practicals. Batch by block, preserving
# material slots and distinct mesh islands so any part can still be edited.
city=folder('C    /    San Francisco')
categories={}
cubes=[(x/2,y/2,z/2) for y in [-1,1] for x,z in [(-1,-1),(1,-1),(1,1),(-1,1)]]
cf=[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]
def primitive(name):
    if name=='box':return cubes,cf
    k={'round':16,'thin':6,'spire':4}[name]
    points=[]
    for y in [-.5,.5]:
        r=.5 if name!='spire' or y<0 else .024
        for i in range(k):
            t=i*2*pi/k+(pi/4 if name=='spire' else 0)
            points.append((r*cos(t),y,r*sin(t)))
    faces=[tuple(range(k)),tuple(reversed(range(k,2*k)))]
    for i in range(k):faces.append((i,k+i,k+(i+1)%k,(i+1)%k))
    return points,faces
primitives={name:primitive(name) for name in ['box','round','thin','spire']}
for kind,data in archive.get('shapes',{}).items():
    primitives[kind]=(list(chunk(data['vertices'],3)),list(chunk(data['indices'],3)))
mats={}
def getmat(c):
    key=tuple(c)
    if key in mats:return mats[key]
    n=len(mats);kind=c[3]
    if kind==1:
        m=shade('Signal • %03d'%n,c,.16,.3,2.1)
    elif kind==2:
        m=shade('Facade • %03d'%n,c,.52,.246)
        # Intersecting brick pattern with luminous office cells.
        p=m.node_tree.nodes['Principled BSDF']
        uv=insert(m,'ShaderNodeTexCoord',-1232,220)
        wall=insert(m,'ShaderNodeTexBrick',-915,210)
        wall.offset=0.;wall.offset_frequency=1
        for field,num in [('Scale',1),('Mortar Size',.204),('Mortar Smooth',.065),('Brick Width',2.92),('Row Height',4.22),('Bias',-.315)]:
            wall.inputs[field].default_value=num
        wall.inputs['Color1'].default_value=tuple(x*.415 for x in c[:3])+(1,)
        wall.inputs['Color2'].default_value=(.139,.223,.324,1)
        wall.inputs['Mortar'].default_value=(.015,.024,.044,1)
        wire(m,uv,'UV',wall,'Vector');wire(m,wall,'Color',p,'Base Color')
        wire(m,wall,'Color',p,'Emission Color')
        p.inputs['Emission Strength'].default_value=.166
    elif 7<=kind<=11:m=shade('Start light • %03d'%n,[x*.053 for x in c[:3]],.23,.31)
    elif kind==4:m=shade('Presidio • %03d'%n,[k*.094 for k in c[:3]],.32,.29)
    elif kind==3:m=shade('Concrete • %03d'%n,c,.02,.64)
    else:m=shade('Architecture • %03d'%n,c,.34,.364)
    mats[key]=m
    return m
stats=[0,0,0]
for bi,batch in enumerate(archive['elements']):
    label=batch['label']
    if label not in categories:categories[label]=folder(label,city)
    shell,polys=primitives[batch['shape']]
    buf=[];faces=[];ids=[];pal=[];glazing=False
    for a,color in zip(chunk(batch['matrices'],16),chunk(batch['colors'],4)):
        index=len(buf)
        mat=getmat(color)
        if color[3]==2:glazing=True
        if mat not in pal:pal.append(mat)
        ix=pal.index(mat)
        for x,y,z in shell:
            buf.append((a[0]*x+a[4]*y+a[8]*z+a[12],-a[2]*x-a[6]*y-a[10]*z-a[14],a[1]*x+a[5]*y+a[9]*z+a[13]))
        faces.extend([tuple(index+k for k in poly) for poly in polys])
        if batch['shape']=='fan':
            skin=getmat((.35+.068*(color[3]-12),.19+.032*(color[3]-12),.11,0))
            if skin not in pal:pal.append(skin)
            skin_index=pal.index(skin)
            ids.extend([skin_index if .194<shell[face[0]][1]<.388 else ix for face in polys])
        else:ids.extend([ix]*len(polys))
        stats[0]+=1
    obj=make_mesh(categories[label],'%s  /  %03d'%(label,bi),buf,faces,pal,ids)
    stats[1]+=len(buf);stats[2]+=len(faces)
    if glazing:
        uv=obj.data.uv_layers.new(name='Curtain wall')
        arr=[]
        for poly in obj.data.polygons:
            n=poly.normal
            for i in poly.vertices:
                x,y,z=buf[i];arr.extend([x*-n.y+y*n.x,z])
        uv.data.foreach_set('uv',arr)
B.context.view_layer.update()
print('City ready',stats,flush=True)
material=shade('Lightboxes',(.88,.88,.88),.06,.37)
texture(material,root/'.work/displays.png',1.62)
st=[];uv=[];faces=[]
for s in archive['screens']:
    m=C@matrix(s['m']);i=s['id'];o=len(st)
    for a,b in [(0,0),(1,0),(1,1),(0,1)]:
        st.append(tuple(m@Vector((a-.5,b-.5,0))))
        uv.append(((.006+.988*a+(i%2))/2,(.006+.988*b+7-i//2)/8))
    faces.append((o,o+1,o+2,o+3))
make_mesh(city,'Lighting  /  Trackside displays',st,faces,[material],uv=uv)

# Distant bay. The original sunset plate is wrapped around a large dome. The
# reverse view uses the western hills, leaving just one visible sun.
environment=folder('D    /    Light and water')
hill=shade('Serpentine',(.03,.054,.073),.01,.89)
noise(hill,.097,.44,.052)
hills=archive['hills']
landform=make_mesh(environment,'Headlands',[xyz(p) for p in chunk(hills['vertices'],3)],list(chunk(hills['indices'],3)),[hill])
for p in landform.data.polygons:p.use_smooth=True
water=shade('Pacific • water',(.022,.074,.1),.46,.222)
noise(water,.64,.53,.263)
make_mesh(environment,'The bay',[(-4000,-4000,-3),(4000,-4000,-3),(4000,4000,-3),(-4000,4000,-3)],[(0,1,2,3)],[water])
dome=shade('Pacific • horizon',(.3,.44,.51))
tex=texture(dome,root/'public/assets/pacific.png',1.65)
vert=[];polys=[];uv=[];reverse=[];mixvals=[];R=8600;A=384;H=58
for j in range(H+1):
    lat=-.33+1.87*j/H
    for i in range(A+1):
        theta=-pi+2*pi*i/A
        vert.append((R*cos(lat)*sin(theta),-R*cos(lat)*cos(theta),R*sin(lat)+12))
        angle=math.atan2(sin(theta+.199),cos(theta+.199))
        u=max(.004,min(.996,1-abs((.5-angle/1.347)%2-1)))
        back=math.atan2(-sin(angle),-cos(angle))
        ua=.5-.182*back-.083*sin(back*1.213)
        mix=max(0,min(1,(abs(angle)-.553)/(.792-.553)))
        mixvals.append(mix*mix*(3-2*mix))
        uv.append((u,max(.013,min(.99,.202+lat/.64))))
        reverse.append((ua,max(.013,min(.989,.16+lat/1.04))))
        if i<A and j<H:
            o=(A+1)*j+i;polys.append((o,o+A+1,o+A+2,o+1))
skydome=make_mesh(environment,'Sky • Bay plate',vert,polys,[dome],uv=uv)
rear=skydome.data.uv_layers.new(name='Marin')
rear.data.foreach_set('uv',[t for f in polys for i in f for t in reverse[i]])
skydome.data.uv_layers['Projection'].active_render=True
attr=skydome.data.attributes.new('Coast mix','FLOAT','POINT')
attr.data.foreach_set('value',mixvals)
mat=dome;tex.location=(-861,452)
texM=insert(dome,'ShaderNodeTexImage',-861,67)
texM.image=B.data.images.load(str(root/'public/assets/marin.png'))
texM.extension='EXTEND'
st=insert(dome,'ShaderNodeUVMap',-1120,84);st.uv_map='Marin'
wire(dome,st,0,texM,'Vector')
amount=insert(dome,'ShaderNodeAttribute',-791,-322);amount.attribute_name='Coast mix'
blend=insert(dome,'ShaderNodeMixRGB',-407,163)
wire(dome,amount,'Fac',blend,0);wire(dome,tex,'Color',blend,1);wire(dome,texM,'Color',blend,2)
p=dome.node_tree.nodes['Principled BSDF']
wire(dome,blend,0,p,'Base Color');wire(dome,blend,0,p,'Emission Color')
for name in ['visible_shadow','visible_diffuse','visible_transmission','visible_volume_scatter']:
    if hasattr(skydome,name):setattr(skydome,name,False)
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.34,.396,.58,1)
def sun(name,d,color,energy,angle):
    l=B.data.lights.new(name,'SUN');l.energy=energy;l.color=color;l.angle=angle
    ob=add_obj(environment,name,l);ob.location=Vector(d).normalized()*300
    ob.rotation_euler=(-Vector(d)).to_track_quat('-Z','Y').to_euler()
sun('01 • Golden hour',(-.198,-.97,.159),(1,.459,.217),4.46,.062)
sun('02 • Cool bounce',(.236,.374,.81),(.52,.66,1),.84,.54)

# Moving strips simulate bounce from the safety rails, keeping the livery
# readable on the darker side of the bridge. Each follows the lead rig.
for label,loc,target,color,power,width,height in [
    ('03 • Moving silk',(3.3,2.9,4.1),(0,.7,.37),(.675,.813,1),312,5.5,1.23),
    ('04 • Low strip',(-3.8,-.28,2.39),(0,-.14,.29),(1,.554,.317),142,4.2,.48)]:
    light=B.data.lights.new(label,'AREA')
    light.energy=power;light.color=color;light.shape='RECTANGLE'
    light.size=width;light.size_y=height
    ob=add_obj(environment,label,light);ob.parent=fleet[0];ob.location=loc
    ob.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    ob.visible_camera=False
editorial=folder('E    /    Camera and cues')
cam=add_obj(editorial,'APEX  /  Film and chase',B.data.cameras.new('Dynamic optics'))
sc.camera=cam;cam.data.sensor_fit='HORIZONTAL';cam.data.sensor_width=36
cam.data.clip_start=.064;cam.data.clip_end=18500
cam.rotation_mode='QUATERNION';cam.data.display_size=.62
cam.data.dof.use_dof=True;cam.data.dof.aperture_blades=9;cam.data.dof.aperture_ratio=1.17
stops=[6.3,3.4,3.8,3.2,6.3,7.1,3.8,4.8,3.9,3.6,5.6,2.85,5.6,3.6]
assert len(stops)==len(archive['cuts']), 'Each camera cut needs a lens stop'
def key(o,mat,n):
    q=mat.to_quaternion()
    if o.rotation_quaternion.dot(q)<0:q.negate()
    o.location=mat.translation;o.rotation_quaternion=q
    o.keyframe_insert(data_path='location',frame=n);o.keyframe_insert(data_path='rotation_quaternion',frame=n)
B.context.view_layer.update()
print('Static evaluated',flush=True)
last=-1
for pose in archive['motion']:
    n=pose['n'];take=pose['take']
    if take!=last:
        sc.timeline_markers.new('%02d  /  %s'%(take+1,archive['cuts'][take]),frame=n)
        last=take
    cm=C@matrix(pose['cam'])
    key(cam,cm,n)
    subject=C@matrix(pose['cars'][0]['m'])@Ci@Vector((0,.38,.557))
    distance=-(cm.inverted()@subject).z
    cam.data.dof.focus_distance={4:11.,7:1.53,10:13.}.get(take,max(1,distance))
    cam.data.dof.aperture_fstop=stops[take]
    for prop in ['focus_distance','aperture_fstop']:cam.data.dof.keyframe_insert(data_path=prop,frame=n)
    cam.data.lens=36*h/w/(2*tan(radians(pose['fov'])*.5))
    cam.data.shift_x=pose['shift'][0]*.5
    cam.data.shift_y=pose['shift'][1]*.5*h/w
    for name in ['lens','shift_x','shift_y']:cam.data.keyframe_insert(data_path=name,frame=n)
    for i,car in enumerate(pose['cars']):
        key(fleet[i],C@matrix(car['m'])@Ci,n)
        for wheel in wheels[i]:
            wheel.rotation_euler=(car['spin'],0,-car['steer'] if 'Wheel.F' in wheel.name else 0)
            wheel.keyframe_insert(data_path='rotation_euler',index=0,frame=n)
            if 'Wheel.F' in wheel.name:wheel.keyframe_insert(data_path='rotation_euler',index=2,frame=n)
    if n%300 in [0,1]:print('Animated',n,flush=True)
sc.timeline_markers.new('Hold   /   End of film',frame=691)
# Geometric streaks use the same particle seeds, time, and underfloor
# contact signal as effects.js. They are local to the moving chassis.
effects=folder('F    /    Titanium sparks')
temperatures=[shade('Sparks '+str(i+1),c,0,.26,e) for i,(c,e) in enumerate([
    ((1,.146,.018),3.1),((1,.317,.058),5.9),((1,.515,.117),8.2)])]
streaks=[]
for i,material in enumerate(temperatures):
    verts=[(cos(j*pi*.5)*radius,sin(j*pi*.5)*radius,z)
        for z,radius in [(0,.61),(.15,1),(1,.121)] for j in range(4)]
    faces=[(j+k*4,(j+1)%4+k*4,(j+1)%4+k*4+4,j+k*4+4) for k in range(2) for j in range(4)]
    me=B.data.meshes.new('Particle '+str(i+1));me.from_pydata(verts,[],faces);me.update()
    me.materials.append(material);streaks.append(me)
seed=816252
def rand():
    global seed
    seed=(seed*1664525+1013904223)%4294967296
    return seed/4294967296
def invisible(ob,k):
    ob.scale=(0,0,0)
    ob.keyframe_insert(data_path='scale',frame=k)
def particle(j):
    x,y,z,w=[rand() for _ in range(4)]
    threshold=x*.32+w*.68
    last=None;ob=None
    for pose in archive['motion']:
        if pose['spark']<max(threshold,.014):continue
        n=pose['n'];t=(x+pose['clock']*(1.45+z*1.21))%1
        if t>.935:continue
        if ob is None:
            ob=add_obj(effects,'Spark %03d'%j,streaks[j%3])
            ob.parent=fleet[0];ob.rotation_mode='QUATERNION';ob.visible_shadow=False
            ob.visible_diffuse=False
        if last is None or n-last>1:
            if last is not None:invisible(ob,last+1)
            invisible(ob,n-1)
        span=t*(.25+.32*w);vy=1.28+y*5.24;side=1 if w>.52 else -1
        elev=.042+vy*span-9.81*span*span
        if elev<0:elev*=-.24
        speed=pose['velocity']
        ob.location=(side*(.095+z*.29+span*(.31+x*3.49)),-1.71-span*(speed*(.18+.35*z)+2),elev)
        axis=Vector((side*(.16+x*.8),-speed*.43,vy-19.62*span))
        q=axis.to_track_quat('Z','Y')
        if q.dot(ob.rotation_quaternion)<0:q.negate()
        ob.rotation_quaternion=q
        radius=(.0029+.0041*z)*(1.-t)**.59
        ob.scale=(radius,radius,axis.length*(.0036+.0108*y))
        for data in ['location','rotation_quaternion','scale']:ob.keyframe_insert(data_path=data,frame=n)
        last=n
    if ob is not None and last is not None:invisible(ob,last+1)
for j in range(132):particle(j)
print('Keys ready',len(effects.objects),'sparks',flush=True)
sc.frame_set(657)
print('Evaluation ready',flush=True)
for screen in B.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active;sp.clip_end=20500;sp.clip_start=.052
            sp.region_3d.view_perspective='CAMERA';sp.region_3d.view_camera_zoom=12
            sp.overlay.show_overlays=False;sp.shading.color_type='MATERIAL';sp.shading.light='STUDIO'
            sp.shading.show_cavity=True
print('Workspace ready',flush=True)
info=B.data.texts.get('START HERE') or B.data.texts.new('START HERE')
info.clear()
finish_start=next(pose['n'] for pose in archive['motion'] if pose['take']==13)
info.write("""APEX   /   San Francisco 2086

The native scene uses metres, 30 frames per second and a 2.39 to 1 camera gate.
Frames 1 to 690 match frames 121 to 810 in APEX Edit.blend. The camera cuts at the timeline markers.
The corresponding PNG sequence starts at 0120.png and ends at 0809.png.
Frames 691 to 720 hold the last racing shot for one second.\nFrames 721 to %d form an uninterrupted chase lap. The course is fictional.\nFrames %d to %d replay the final pass across the line in slow motion.
The default output is 4K. For quick drafts lower the render scale to 25 percent.

The camera has animated focus and aperture. Two area lights follow car 07.\nCollection A contains six car rigs. The wheels turn separately from the body.
Collection B contains the road and its closed centreline. Collection C groups buildings by district.
Collection F contains individually animated streaks that follow the lead car.
Textures are packed. The WebGL renderer uses its own lights, animated effects, window shaders and colour grade.
APX-07.blend contains the detailed, unjoined vehicle. Light study.blend contains the two opening shots.
"""%(finish_start-1,finish_start,sc.frame_end))
print('Packing',flush=True)
B.ops.file.pack_all()
print('Packed',flush=True)
file=root/'blender/San Francisco 2086.blend'
B.ops.wm.save_as_mainfile(filepath=str(file),compress=True)
print('Saved project',file,flush=True)
if '--proof' in sys.argv:
    sc.render.resolution_percentage=28;sc.cycles.samples=6
    (root/'review').mkdir(exist_ok=True)
    for n in [657,88,513,760,495,352,112,260]:
        sc.frame_set(n)
        sc.render.filepath=str(root/('review/circuit%d.png'%n))
        B.ops.render.render(write_still=True)
