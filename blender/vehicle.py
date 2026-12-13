"""APX-07. Run from the project root with the bpy build of Python.
Coordinates are metres. Vehicle points down +Y, cockpit at the origin.
"""
import os, math, sys, random
from pathlib import Path
from math import cos,sin,pi,atan2
import bpy as B, bmesh
import numpy as np
from scipy.interpolate import PchipInterpolator
from mathutils import Vector, Matrix
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
root=Path.cwd()
work=root/'.work'
work.mkdir(exist_ok=True)
(root/'review').mkdir(exist_ok=True)
(root/'public/assets').mkdir(exist_ok=True,parents=True)
B.ops.wm.read_factory_settings(use_empty=True)
sc=B.context.scene
sc.name='01    /    APX-07  •  Studio'
sc.render.fps=30
B.context.preferences.filepaths.save_version=0
def collection(name):
    global coll
    coll=B.data.collections.new(name)
    sc.collection.children.link(coll)
    return coll
def assign(o,material=None):
    coll.objects.link(o)
    if material: o.data.materials.append(material)
    return o
def linear(v):return v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4
def rgb(hex):return tuple(linear(int(hex[i:i+2],16)/255) for i in (0,2,4))+(1,)
def mat(name,c,m=.0,r=.36,coat=0,em=0):
    v=B.data.materials.new(name)
    v.diffuse_color=rgb(c)
    v.use_nodes=True
    p=v.node_tree.nodes.get('Principled BSDF')
    for key,value in [('Base Color',rgb(c)),('Roughness',r),('Metallic',m),('Coat Weight',coat),('Coat Roughness',.14),('Emission Color',rgb(c)),('Emission Strength',em)]:
        p.inputs[key].default_value=value
    return v
red=mat('Rosso','FF310B',.29,.24,.58)
red2=mat('Flare','FF5915',.25,.22,.55)
wine=mat('Oxblood','9E1307',.36,.26,.4)
black=mat('Graphite','191B21',.59,.32,.26)
carbon=mat('Carbon','262830',.49,.38,.13)
dark=mat('Occlusion','08090D',.02,.51)
steel=mat('Titanium','85848A',.87,.24)
alloy=mat('Machined','DBE0E2',.93,.19)
gold=mat('Magnesium','A47A4D',.84,.26)
rubber=mat('Slick','26272B',.11,.54)
sidewall=mat('Sidewall','1B1B20',.09,.5)
tread=mat('Graining','232529',.04,.58)
ivory=mat('Ice','F6F5ED',.13,.28,.17,.16)
decal=mat('Ink','DBDEDD',.02,.5,0,.09)
ring=mat('Soft','FF3A14',.12,.38,0,.2)
light=mat('Rain LEDs','FF1703',.2,.25,0,6)
yellow=mat('Beacon','FFEA00',.16,.21,.5,.1)
visor=mat('Iridium','EB7D1C',.83,.14,.92)
blue=mat('Midnight','112140',.57,.19,.75)
def mesh(name,verts,faces,material,smooth=False,bevel=0,fix=True):
    me=B.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    if fix:
        bm=bmesh.new();bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        bm.to_mesh(me);bm.free()
    me.update()
    ob=assign(B.data.objects.new(name,me),material)
    if smooth or bevel:
        for p in me.polygons:p.use_smooth=True
    if bevel:
        b=ob.modifiers.new('Radiused edges','BEVEL');b.width=bevel;b.segments=3;b.harden_normals=True
        w=ob.modifiers.new('Area weighted','WEIGHTED_NORMAL');w.keep_sharp=True
    return ob
def rows(name,R,m,caps=True,smooth=True,bevel=0,closed=True):
    n=len(R[0]);L=len(R)
    faces=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(L-1) for j in range(n if closed else n-1)]
    if caps: faces+=[tuple(range(n)),tuple(range((L-1)*n,L*n))]
    return mesh(name,[v for row in R for v in row],faces,m,smooth,bevel)
def box(name,p,size,m,b=0,rot=None):
    x,y,z=size
    v=[(x*a/2,y*c/2,z*d/2) for d in (-1,1) for a,c in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    o=rows(name,[v[:4],v[4:]],m,True,False,b);o.location=p
    if rot:o.rotation_euler=rot
    return o
def axis(name,a,z,r,m,n=12,taper=1):
    a,z=Vector(a),Vector(z)
    d=(z-a).normalized()
    u=d.orthogonal().normalized()*r;v=d.cross(u)
    return rows(name,[[p+f*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)) for i in range(n)] for p,f in [(a,1),(a.lerp(z,.05),1),(a.lerp(z,.95),taper),(z,taper)]],m)
def pipe(name,path,r,m,n=10):
    P=list(map(Vector,path)); R=[]
    for i,p in enumerate(P):
        d=(P[min(i+1,len(P)-1)]-P[max(0,i-1)]).normalized()
        if i==0:u=d.orthogonal().normalized()
        v=d.cross(u).normalized();u=v.cross(d)
        R.append([p+r*(v*sin(j*2*pi/n)+u*cos(j*2*pi/n)) for j in range(n)])
    return rows(name,R,m)
def oval(name,p,size,m,n=32,k=18):
    x,y,z=p;w,h,l=size
    return rows(name,[[(x+w*cos(a)*cos(t),y+h*sin(a)*cos(t),z+l*sin(t)) for a in np.arange(n)*2*pi/n] for t in np.linspace(-pi/2+.002,pi/2-.002,k)],m)
def interp(S,count):
    A=np.array(S)
    if count==1:return A
    return PchipInterpolator(A[:,0],A,axis=0)(np.linspace(A[0,0],A[-1,0],count))
def sp(t,k):return math.copysign(abs(t)**k,t)
def loft(name,S,m,power=.67,k=28,count=36,side=1):
    # Each station is Y, half width, bottom Z, top Z, offset, optional undercut
    R=[]
    for y,w,lo,hi,dx,*extra in interp(S,count):
        R.append([(side*(dx+w*sp(cos(t),power)+(extra[0]*sp(sin(t),power) if extra else 0)),y,lo+(hi-lo)*(.5+.5*sp(sin(t),power))) for t in np.arange(k)*2*pi/k])
    return rows(name,R,m)
def foil(name,stations,m,side=1):
    # Span station x, y-leading, y-trailing, z-leading, z-trailing, thickness
    R=[]
    for x,a,b,h,k,t in interp(stations,21):
        R.append([(x*side,a+(b-a)*f,h+(k-h)*f+t*dy-.016*sin(f*pi)) for f,dy in [(0,0),(.02,.38),(.12,.52),(.42,.46),(.8,.3),(1,.12),(1,-.12),(.78,-.2),(.32,-.42),(.09,-.46),(.02,-.3)]])
    return rows(name,R,m)
def plate(name,S,depth,m,b=.003):
    return rows(name,[S,[Vector(x)+Vector(depth) for x in S]],m,True,False,b)
def xplate(name,x,S,depth,m,b=.003):
    return plate(name,[(x,y,z) for y,z in S],(depth,0,0),m,b)
fontfile=work/'heavy.ttf'
if not fontfile.exists():
    f=TTFont('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
    instantiateVariableFont(f,{'wght':900},inplace=True);f.flavor=None;f.save(fontfile)
font=B.data.fonts.load(str(fontfile))
def label(text,pos,right,up,width,height,m=ivory,shear=.18):
    data=B.data.curves.new(text,'FONT'); data.body=text;data.font=font;data.align_x='CENTER'; data.align_y='CENTER';data.shear=shear;data.resolution_u=3
    o=assign(B.data.objects.new('Livery  /  '+text,data),m)
    B.context.view_layer.update()
    X=Vector(right).normalized();Y=Vector(up).normalized();N=X.cross(Y).normalized()
    R=Matrix([X,Y,N]).transposed().to_4x4()
    o.matrix_world=Matrix.Translation(Vector(pos)) @ R @ Matrix.Diagonal((width/max(o.dimensions.x,.0001),height/max(o.dimensions.y,.0001),1,1))
    return o
def spine(stations,ang,power,side):return [(side*(x+w*sp(cos(ang),power)),y,lo+(hi-lo)*(.5+.5*sp(sin(ang),power))) for y,w,lo,hi,x in stations]
collection('01    Monocoque')
plate('Venturi • plank',[(-.38,1.22,.065),(-.82,.44,.065),(-.886,.3,.065),(-.89,-1.38,.065),(-.53,-1.53,.065),(-.49,-2.32,.065),(.49,-2.32,.065),(.53,-1.53,.065),(.89,-1.38,.065),(.886,.3,.065),(.82,.44,.065),(.38,1.22,.065)],(0,0,.045),carbon,.012)
loft('Survival cell',[(-2.18,.131,.14,.32,0),(-1.74,.212,.125,.424,0),(-.9,.35,.106,.582,0),(-.36,.407,.12,.677,0),(.29,.38,.127,.645,0),(.87,.312,.174,.578,0),(1.42,.242,.217,.5,0),(1.72,.182,.224,.43,0)],black,.49)
nose=[(.23,.374,.386,.654,0),(.55,.343,.355,.641,0),(.91,.303,.31,.603,0),(1.45,.226,.275,.53,0),(1.92,.163,.212,.423,0),(2.48,.12,.148,.278,0),(2.68,.112,.125,.224,0),(2.77,.089,.131,.191,0),(2.806,.02,.14,.166,0)]
loft('Crash cone',nose,red,.62,48,83)
cone=PchipInterpolator(np.array(nose)[:,0],np.array(nose),axis=0)
podProfile=None
def on_shell(y,t):
    _,w,lo,hi,_=cone(y)
    return Vector((w*sp(cos(t),.62),y,lo+(hi-lo)*(.5+.5*sp(sin(t),.62))))
# Body panel joins follow the compound curvature of the nose cone.
for y in [1.073,2.154]:
    pipe('Service seam',[on_shell(y,t) for t in np.linspace(-.55,pi+.55,77)],.00127,black,6)
    for side in [-1,1]:
        for a in [.23,1.03]:
            t=a if side==1 else pi-a
            pos=on_shell(y-.018,t)
            n=(on_shell(y-.018,t+.01)-on_shell(y-.018,t-.01)).cross(on_shell(y-.02,t)-pos).normalized()
            axis('Countersunk seat',pos-n*.0018,pos+n*.0009,.0072,black,16)
            axis('Panel lock',pos+n*.0009,pos+n*.0012,.0057,steel,12)
            axis('Recess',pos+n*.0012,pos+n*.0014,.0025,dark,6)
for s in [-1,1]:
    pipe('Nose stripe',spine(interp(nose,40)[3:-2],.67,.62,s),.005,red2)
    pipe('Monocoque pin',spine(interp(nose,40)[3:-2],-.12,.62,s),.004,ivory)
    xplate('Barge turning fin',s*.867,[(.22,.08),(.19,.23),(.024,.19),(-.39,.105)],s*.024,red,.007)
    for y in [-.68,-.82,-.96,-1.1,-1.24]:
        xplate('Floor louvre',s*.84,[(y,.095),(y-.04,.155),(y-.112,.12),(y-.14,.095)],s*.041,carbon)
    pipe('Edge light',[(s*.887,.29,.115),(s*.889,-.41,.12),(s*.881,-1.32,.108)],.006,red2)
    loft('Inlet shadow',[(-1.69,.17,.118,.31,.27,0),(-.9,.345,.11,.39,.429,.04),(-.32,.278,.14,.512,.49,.035),(.21,.23,.164,.569,.542,.048),(.409,.218,.316,.565,.552,.048)],dark,.62,28,30,s)
    loft('Inlet • carbon throat',[(.283,.23,.277,.561,.55,.062),(.398,.231,.291,.57,.559,.054),(.437,.206,.344,.541,.574,.05)],black,.67,24,10,s)
    loft('Inlet • recessed',[(.427,.209,.338,.546,.574,.046),(.442,.187,.352,.523,.579,.043)],dark,.55,24,6,s)
    pod=[(-1.78,.075,.166,.244,.266,.018),(-1.5,.15,.142,.327,.362,.027),(-1.24,.235,.151,.41,.437,.042),(-.873,.289,.193,.51,.496,.055),(-.47,.281,.236,.562,.542,.062),(-.11,.27,.268,.61,.553,.072),(.16,.263,.337,.626,.553,.078),(.314,.247,.414,.618,.566,.067),(.422,.231,.534,.592,.583,.016),(.49,.191,.555,.576,.587,.0)]
    loft('Sculpted sidepod',pod,red,.55,44,58,s)
    podProfile=PchipInterpolator(np.array(pod)[:,0],np.array(pod),axis=0)
    for a in [-.59,-.68]:
        P=[(s*(x+w*sp(cos(a),.55)+d*sp(sin(a),.55)+.002),y,lo+(hi-lo)*(.5+.5*sp(sin(a),.55))) for y,w,lo,hi,x,d in interp(pod,51)[1:-2]]
        pipe('Sidepod ribbon',P,.011 if a==-.59 else .006,black if a==-.59 else red2)
    for i in range(9):
        y=-.13-i*.068
        z=.609-.0115*i-.00061*i*i
        box('Cooling gill',(s*.477,y,z),(.185,.024,.012),dark,.005,(.166,0,s*.35))
    xplate('Aero mirror arm',s*.454,[(.49,.497),(.37,.679),(.34,.687),(.436,.514)],s*.013,black)
    axis('Mirror stay',(s*.36,.36,.54),(s*.666,.328,.668),.012,red)
    box('Mirror',(s*.656,.334,.685),(.192,.09,.078),red,.032)
    box('Mirror • glass',(s*.656,.286,.686),(.162,.006,.055),steel,.002)
    for i in range(3):
        box('Rear diffuser blade',(s*(.19+i*.14),-2.06,.127),(.022,.865,.17),black,.009,(-.106,0,0))
    axis('Mirror blade',(s*.767,.301,.645),(s*.753,.35,.726),.009,black)
loft('Spine • fairing',[(-2.305,.047,.22,.352,0),(-1.845,.167,.24,.501,0),(-1.362,.253,.286,.693,0),(-.857,.31,.327,.848,0),(-.545,.348,.364,.91,0),(-.345,.393,.408,.826,0),(-.264,.336,.444,.703,0)],red,.9)
xplate('Shark fin',-.015,[(-1.99,.385),(-1.912,.72),(-.698,.997),(-.472,.984),(-.41,.727),(-1.47,.393)],.03,red,.009)
loft('Airbox',[(-1.82,.04,.477,.70,0),(-1.15,.098,.63,.901,0),(-.637,.157,.694,1.023,0),(-.409,.175,.716,1.044,0),(-.354,.157,.745,1.03,0)],red,.89,32,32)
oval('Airbox • black', (0,-.355,.905),(.146,.04,.114),dark)
axis('Intake divider',(0,-.317,.792),(0,-.317,1.022),.009,black)
for side in [-1,1]:
    for j in range(7):
        u=(j+1)*.017
        z=.09*math.sqrt(max(0,1-(u/.139)**2))
        axis('Intake vane',(side*u,-.328,.901-z),(side*u,-.328,.901+z),.0019,carbon,6)
    for j in [-1,1]:
        x=side*.127
        axis('Airbox rivet',(x,-.372,.898+j*.076),(x,-.353,.898+j*.076),.005,steel,10)
        axis('Recess',(x,-.353,.898+j*.076),(x,-.352,.898+j*.076),.002,black,6)
box('T-cam tower',(0,-.469,1.052),(.047,.093,.08),carbon,.009)
box('T-cam',(0,-.462,1.099),(.205,.083,.04),yellow,.017)
for s in [-1,1]:
    axis('Lens',(s*.084,-.462,1.10),(s*.084,-.417,1.10),.014,dark)
collection('02    Driver and halo')
oval('Cockpit • padding',(0,.014,.636),(.314,.457,.074),dark)
oval('Shoulder guards',(0,-.16,.691),(.292,.252,.089),carbon)
oval('Helmet',(0,-.106,.796),(.151,.169,.166),ivory,40,26)
oval('Helmet • cap',(0,-.106,.819),(.153,.166,.151),blue,40,24)
for z,r,c in [(.805,.157,black),(.823,.154,visor),(.867,.145,black),(.883,.136,red2),(.923,.106,ivory)]:
    oval('Helmet • visor',(0,-.097,z),(r,.184*(r/.157),.056 if c==visor else .037),c,40,12)
for s in [-1,1]:
    # Helmet rim and the two seams between the visor and its tear-offs.
    for j in [0,1]:
        pipe('Helmet • crown',[(s*.1535*cos(a)*cos(.654+j*.091),-.106+.1665*sin(a)*cos(.654+j*.091),.819+.1514*sin(.654+j*.091)) for a in np.linspace(-1.57,1.57,42)],.0023,red2 if j else red,7)
        a=.467+j*.16
        axis('Visor post',(s*.146*cos(a),-.097+.174*sin(a),.83),(s*.161*cos(a),-.097+.189*sin(a),.83),.0055,black,12)
        axis('Visor post cap',(s*.16*cos(a),-.097+.188*sin(a),.83),(s*.162*cos(a),-.097+.19*sin(a),.83),.0035,alloy,8)
    axis('Communications',(s*.14,-.1,.82),(s*.159,-.1,.82),.038,red)
    axis('Sleeve',(s*.193,-.063,.663),(s*.16,.145,.686),.062,blue,16,.81)
    oval('Grip',(s*.133,.153,.699),(.042,.051,.053),black,18,10)
    for i in range(4):
        axis('Glove • rib',(s*.132,.151+i*.012,.731),(s*.158,.153+i*.012,.72),.006,red2)
    axis('Visor clip',(s*.16,-.091,.826),(s*.166,-.091,.826),.025,black,20)
    axis('Clip',(s*.166,-.091,.826),(s*.168,-.091,.826),.012,steel,8)
    axis('Fastener',(s*.168,-.091,.826),(s*.169,-.091,.826),.007,dark,6)
    for j in range(3):
        pipe('Helmet • stripes',[(s*.151*cos(a),-.106+.173*sin(a),.782-.012*j) for a in np.linspace(-.2,1.56,22)],.004,red2 if j<2 else blue)
    pipe('Helmet • brow',[(s*.148*cos(a),-.106+.173*sin(a),.872+.007*sin(a)) for a in np.linspace(-.1,1.56,22)],.005,ivory)
    for j in range(4):
        axis('Halo • socket',(s*.311,-.25+.016*j,.763),(s*.335,-.25+.016*j,.763),.006,steel,8)
    for j in range(3):
        pipe('Shroud vent',[(s*(.087+.005*j),-.114,.914+j*.011),(s*.136,-.157,.909+j*.011)],.0055,black)
    rows('Smoked screen', [[(s*.285*cos(a),.079+.33*sin(a),.62), (s*.285*cos(a),.079+.33*sin(a),.68+.034*sin(a))] for a in np.linspace(.23,1.571,24)],blue,False,True,0,False)
    pipe('Screen lip',[(s*.285*cos(a),.079+.33*sin(a),.68+.034*sin(a)) for a in np.linspace(.23,1.571,24)],.004,black,9)
    box('Halo foot',(s*.292,-.278,.72),(.076,.145,.13),red,.029,(.29,0,0))
    P=[(s*.291,-.31,.732),(s*.29,-.25,.81),(s*.283,-.171,.85),(s*.259,.137,.886)]
    P.extend([(s*.259*cos(t),.137+.276*sin(t),.886-.018*sin(t)) for t in np.linspace(.038,pi/2,19)])
    pipe('Halo • titanium arch',P,.024,black,14)
    pipe('Halo • pin light',[(x,y,z+.021) for x,y,z in P],.006,red2)
axis('Halo • stem',(0,.47,.617),(0,.401,.869),.027,black,16,.68)
box('Steering',(0,.217,.70),(.31,.047,.142),black,.017)
box('Dash surround',(0,.19,.709),(.145,.009,.076),steel,.003)
box('Digital dash',(0,.184,.709),(.135,.005,.067),blue,.002)
for i in range(13):
    box('RPM shift light',((i-6)*.011,.187,.758),(.006,.012,.006),[yellow,red,blue][min(2,i//5)],.0012)
for s in [-1,1]:
    for i,paint in enumerate([yellow,light,red2]):
        axis('Wheel selector',(s*(.093+.004*i),.189,.74-.03*i),(s*(.093+.004*i),.18,.74-.03*i),.008,paint,10)
    box('Shift paddle',(s*.153,.235,.711),(.052,.014,.106),carbon,.004)
axis('Pitot',(0,.874,.59),(0,.875,.746),.005,steel)
axis('Pitot',(0,.839,.746),(0,.927,.746),.008,carbon)

collection('03    Aero surfaces')
for s in [-1,1]:
    foil('Front • main plane',[(0,2.874,2.598,.116,.133,.048),(.232,2.848,2.564,.091,.123,.054),(.398,2.817,2.522,.071,.114,.045),(.711,2.724,2.413,.089,.132,.046),(.898,2.618,2.378,.095,.154,.048),(.99,2.602,2.346,.131,.195,.049)],black,s)
    for i in range(3):
        A=2.663-.113*i;Z=.163+.068*i
        foil('Front • flap '+str(i+1),[(.107,A,A-.159,Z,Z+.061,.03),(.244,A-.042,A-.189,Z-.011,Z+.058,.031),(.392,A-.106,A-.247,Z-.021,Z+.042,.031),(.702,A-.168+.017*i,A-.315+.027*i,Z-.023-.026*i,Z+.036-.024*i,.031),(.905,A-.221+.036*i,A-.365+.029*i,Z-.014-.036*i,Z+.037-.032*i,.033),(.994,A-.253+.037*i,A-.391+.034*i,Z+.014-.041*i,Z+.064-.037*i,.033)],red if i==2 else (carbon if i==1 else black),s)
    xplate('Wing tip',s*.975,[(2.672,.095),(2.635,.221),(2.508,.285),(2.213,.349),(2.106,.35),(2.144,.142),(2.22,.076),(2.609,.06)],s*.025,red,.009)
    xplate('Endplate • inlay',s*1.001,[(2.665,.085),(2.388,.145),(2.126,.32),(2.144,.142),(2.22,.076),(2.609,.06)],s*.004,black,.001)
    xplate('Wing fences',s*.411,[(2.691,.103),(2.401,.324),(2.343,.314),(2.545,.123)],s*.011,black)
    box('Footplate',(s*.953,2.386,.068),(.148,.60,.031),carbon,.012,(0,0,s*.086))
    xplate('Rear main plane end',s*.584,[(-2.445,.53),(-2.519,.87),(-2.5,.974),(-2.375,.966),(-2.186,.869),(-2.12,.707),(-2.157,.514),(-2.339,.41)],s*.023,black,.009)
    xplate('Rear blade accent',s*.61,[(-2.48,.966),(-2.38,.966),(-2.186,.873),(-2.142,.749),(-2.311,.854),(-2.468,.894)],s*.006,red,.002)
    xplate('Wing pillar',s*.126,[(-2.32,.254),(-2.425,.626),(-2.394,.788),(-2.304,.777),(-2.316,.652),(-2.205,.337)],s*.032,black,.009)
    axis('LED array',(s*.594,-2.49,.808),(s*.594,-2.464,.575),.012,light)
    foil('Beam wing',[(0,-2.187,-2.464,.275,.406,.038),(.32,-2.205,-2.481,.351,.459,.046),(.599,-2.21,-2.473,.485,.588,.047)],black,s)
foil('Rear • main plane',[(-.59,-2.135,-2.433,.754,.86,.073),(-.52,-2.143,-2.411,.725,.804,.068),(0,-2.145,-2.386,.68,.76,.058),(.52,-2.143,-2.411,.725,.804,.068),(.59,-2.135,-2.433,.754,.86,.073)],black)
foil('Rear • active flap',[(-.591,-2.353,-2.523,.816,.97,.042),(0,-2.334,-2.527,.79,.964,.046),(.591,-2.353,-2.523,.816,.97,.042)],red)
box('DRS',(0,-2.379,.873),(.058,.162,.126),black,.018)
axis('Exhaust',(0,-2.086,.371),(0,-2.405,.402),.08,steel,24)
axis('Exhaust bore',(0,-2.403,.402),(0,-2.411,.403),.068,dark,24)
box('Impact structure',(0,-2.207,.228),(.175,.554,.208),carbon,.028)
for i in range(6):box('Rain light',(0,-2.488,.168+.021*i),(.075,.01,.012),light,.003)
collection('04    Inboard suspension')
for s in [-1,1]:
    for y,front in [(1.66,True),(-1.928,False)]:
        for z in [.223,.437]:
            for k in [-1,1]:
                a=(s*.137,y+k*(.291 if k>0 or not front else .628),z+(.068 if k<0 else -.063))
                if front and k>0:a=(s*.112,1.94,.261 if z<.3 else .365)
                if not front and k<0:a=(s*.055,-2.193,.201 if z<.3 else .302)
                b=(s*.777,y+k*.064,z-.018)
                axis('Wishbone',a,b,.023,carbon,16,.79)
                axis('Bush',Vector(a).lerp(Vector(b),.089),Vector(a).lerp(Vector(b),.132),.0259,black,12)
                axis('Ferrule',Vector(a).lerp(Vector(b),.118),Vector(a).lerp(Vector(b),.127),.026,steel,12)
                axis('Rod end',Vector(a).lerp(Vector(b),.73),Vector(a).lerp(Vector(b),.814),.022,steel)
        axis('Pushrod',(s*.113,y+.16,.279),(s*.755,y+.008,.513),.018,steel)
        axis('Track rod',(s*.151,y-.241,.4),(s*.805,y-.14,.372),.015,black)
        axis('Half shaft',(0,y,.34),(s*.719,y,.36),.034,black)
        axis('Upright',(s*.686,y,.231),(s*.671,y,.493),.067,black)
        axis('Disc',(s*.598,y,.36),(s*.719,y,.36),.202,black,28)
        axis('Rotor',(s*.622,y,.36),(s*.679,y,.36),.181,steel,28)
        box('Brake duct',(s*.634,y+.162,.361),(.135,.182,.157),carbon,.04)
collection('05    Paintwork')
# Surface-conforming projected typography. Build text faces first, then project vertices.
def wrap(o,fn):
    deps=B.context.evaluated_depsgraph_get()
    me=B.data.meshes.new_from_object(o.evaluated_get(deps))
    matrix=o.matrix_world.copy()
    me.transform(matrix)
    # Long glyph edges need interior samples to follow the shell.
    bm=bmesh.new();bm.from_mesh(me)
    for _ in range(3):
        ed=[edge for edge in bm.edges if edge.calc_length()>.065]
        if not ed:break
        bmesh.ops.subdivide_edges(bm,edges=ed,cuts=1,use_grid_fill=True)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
    bm.to_mesh(me);bm.free()
    normals=[]
    for v in me.vertices:
        x,y,z=v.co;eps=.0001
        point=Vector(fn(x,y,z))
        ty=Vector(fn(x,y+eps,z))-point
        if fn==upper:
            tx=Vector(fn(x+eps,y,z))-point
            normal=tx.cross(ty)
        else:
            tz=Vector(fn(x,y,z+eps))-point
            normal=ty.cross(tz)*(1 if x>0 else -1)
        normals.append(tuple(normal.normalized()));v.co=point
    for face in me.polygons:face.use_smooth=True
    me.update()
    me.normals_split_custom_set_from_vertices(normals)
    decal_obj=assign(B.data.objects.new(o.name+' • projected',me))
    decal_obj.visible_shadow=False
    B.data.objects.remove(o,do_unlink=True)
def upper(x,y,z):
    _,w,h,k,d=cone(y)
    return (x,y,h+(k-h)*(.5+.5*max(.0001,1-abs(x/w)**(2/.62))**(.62/2))+.00175)
for t,y,w,h,c in [('07',1.39,.264,.396,ivory),('APEX',1.819,.224,.095,ivory),('V E C T O R',2.01,.185,.047,ivory),('SF',2.341,.115,.104,black),('A  /  7',.674,.212,.057,ivory)]:
    wrap(label(t,(0,y,0),(-1,0,0),(0,-1,0),w,h,c),upper)
for s in [-1,1]:
    def on_pod(x,y,z):
        _,w,h,k,d,a=podProfile(y)
        t=2*(z-h)/(k-h)-1
        return (s*(d+w*max(.0001,1-abs(t)**(2/.55))**(.55/2)+a*t+.0029),y,z)
    for t,y,z,w,h,m in [('APEX',-.384,.426,.638,.116,ivory),('M O T O R S P O R T',-.413,.344,.406,.026,ivory),('///',.074,.481,.122,.085,black)]:
        wrap(label(t,(s*.9,y,z),(0,s,0),(0,0,1),w,h,m),on_pod)
    label('APEX',(s*.301,-.031,.865),(-.076,s,.113*s),(0,-.113,1),.084,.015,ivory,.1)
    label('07',(s*.616,-2.319,.709),(0,s,0),(0,0,1),.231,.108,ivory)
    label('V',(s*1.007,2.329,.171),(0,s,0),(0,0,1),.12,.089,ivory)
    label('SF',(s*.017,-1.533,.719),(0,s,0),(0,0,1),.236,.091,ivory)
    label('APEX',(s*.653,.382,.683),(-1,0,0),(0,0,1),.135,.031,ivory)
# DRS blade wears a satin black film on the trailing side and a high-contrast logotype.
plate('Blade • trailing graphic',[(-.567,-2.372,.797),(.567,-2.372,.797),(.567,-2.548,.956),(-.567,-2.548,.956)],(0,-.017,-.012),black,.005)
label('A P E X',(0,-2.487,.869),(1,0,0),(0,-.741,.671),.809,.128,ivory,0.13)
for s in [-1,1]:
    for j in range(3):
        label('/',(s*(.452+j*.032),-2.489,.866),(1,0,0),(0,-.741,.671),.032,.104,red2)
    for j in range(3):
        axis('Stay',(s*(.31+j*.129),-2.294,.716),(s*(.31+j*.129),-2.377,.782),.007,steel)
    for j in range(4):
        axis('Vortex vane',(s*(.29+j*.056),-2.116,.327),(s*(.306+j*.059),-2.462,.445),.009,black)
    for j in [-1,1]:
        axis('Front linkage',(s*.163,2.56,.148),(s*.176,2.316,.296),.012,carbon)
    # Machined hinge and wheel shroud.
    axis('Kingpin',(s*.772,1.664,.372),(s*.676,1.685,.535),.047,black)
    axis('DRS pivot',(s*.61,-2.389,.846),(s*.623,-2.389,.846),.026,steel)
    axis('DRS bolt',(s*.622,-2.389,.846),(s*.625,-2.389,.846),.015,dark,6)
    pipe('Engine cover seam',[(s*.345,-.39,.683),(s*.309,-.64,.654),(s*.284,-.918,.57),(s*.242,-1.189,.462),(s*.208,-1.473,.385)],.004,wine)
    pipe('Front wing pin',[(s*.11,2.409,.317),(s*.257,2.354,.309),(s*.505,2.286,.269),(s*.776,2.241,.244),(s*.977,2.213,.257)],.004,ivory)
    for j in range(4):
        box('Rear diffuser strake',(s*(.146+.114*j),-2.40,.137),(.025,.245,.178),black,.006,(-.13,0,0))
    for j in range(3):
        box('LED diffuser',(s*.57,-2.426,.171+.023*j),(.028,.091,.012),light,.003)
def lathe(name,y,x,s,profile,m,n=64):
    return rows(name,[[(x+s*d,y+r*cos(a),.362+r*sin(a)) for a in np.arange(n)*2*pi/n] for d,r in profile],m,False)
def torus(name,y,x,s,d,r,w,m,n=64,N=6):
    return lathe(name,y,x,s,[(d+cos(a)*w,r+sin(a)*w) for a in np.linspace(0,2*pi,N+1)],m,n)
for y,front in [(1.66,True),(-1.928,False)]:
    for s in [-1,1]:
        w=.155 if front else .193
        x=s*(1-w)
        key='Wheel.'+('F' if front else 'R')+('L' if s<0 else 'R')
        c=collection(key)
        pivot=assign(B.data.objects.new(key,None))
        pivot.location=(x,y,.362);pivot.empty_display_size=.102
        lathe('Slick • surface',y,x,s,[(d*w,r) for d,r in [(-1,.292),(-.992,.318),(-.971,.337),(-.922,.351),(-.83,.359),(-.695,.362),(-.465,.363),(.0,.363),(.465,.363),(.695,.362),(.83,.359),(.922,.351),(.971,.337),(.992,.318),(1,.292)]],rubber,84)
        for side in [-1,1]:
            lathe('Slick • shoulder',y,x,s*side,[(w-.008,.211),(w-.002,.228),(w+.002,.251),(w+.003,.277),(w+.001,.303),(w-.002,.322)],sidewall)
            torus('Soft compound',y,x,s*side,w+.002,.314,.0062,ring)
            torus('Soft compound',y,x,s*side,w+.002,.252,.0029,ring)
            torus('Bead',y,x,s*side,w,.235,.007,black)
            torus('Wheel rim',y,x,s*side,w+.001,.213,.0068,steel)
        for i in [-.82,-.74,-.39,.18,.57,.75,.85]:
            r=.363 if abs(i)<.7 else (.361 if abs(i)<.8 else .358)
            lathe('Mould seam',y,x,s,[(w*i-.0014,r+.0005),(w*i+.0014,r+.0005)],tread if i<.4 else sidewall)
        axis('Alloy • hub',(x-s*(w-.022),y,.362),(x+s*(w-.018),y,.362),.217,black,52)
        for i in range(20):
            t=i*2*pi/20
            a,b=[(x+s*(w-.017),y+r*cos(t+f),.362+r*sin(t+f)) for r,f in [(.078,.065),(.209,0)]]
            axis('Spoke',a,b,.011,steel,6,.64)
        lathe('Disc • fairing',y,x,s,[(w-.022,.05),(w+.002,.087),(w+.003,.112),(w,.17),(w-.009,.19),(w-.018,.197)],black,48)
        for r in [.093,.102,.12,.18]:
            torus('Spun finish',y,x,s,w+.003,r,.0014,carbon if r<.16 else steel,48,4)
        axis('Lock ring',(x+s*(w-.019),y,.362),(x+s*(w+.006),y,.362),.072,carbon,24)
        axis('Centre lock',(x+s*w,y,.362),(x+s*(w+.014),y,.362),.049,red if s<0 else blue,12)
        axis('Lock',(x+s*(w+.013),y,.362),(x+s*(w+.016),y,.362),.033,dark,20)
        torus('Titanium centre',y,x,s,w+.015,.029,.0035,gold,24)
        for mid,word in [(pi*.5,'V E L O C E'),(pi*1.5,'S T R A D A')]:
            for j,l in enumerate(word):
                if l==' ':continue
                t=mid-s*(j-(len(word)-1)/2)*.110
                label(l,(x+s*(w+.005),y+.281*cos(t),.362+.281*sin(t)),(0,s*sin(t),-s*cos(t)),(0,cos(t),sin(t)),.043,.035,decal,.23)
        for a in [.0,pi]:
            for i in range(4):
                t=a+.064*i
                label('/',(x+s*(w+.005),y+.281*cos(t),.362+.281*sin(t)),(0,s*sin(t),-s*cos(t)),(0,cos(t),sin(t)),.021,.028,ring,0)
        B.context.view_layer.update()
        for o in c.objects:
            if o!=pivot:
                o.parent=pivot;o.matrix_parent_inverse=pivot.matrix_world.inverted()
# keep authored components and hierarchy in the .blend, bake instancing into the runtime version
B.context.view_layer.update()
for o in sc.objects:o.select_set(True)
B.ops.export_scene.gltf(filepath=str(root/'blender/apx07.glb'),export_format='GLB',use_selection=True,export_apply=True,export_animations=False,export_cameras=False,export_lights=False,export_yup=True)
if '--fleet' in sys.argv:
    import json
    art={}
    for number in ['12','23','36','44','81']:
        digits=collection('Rivals / '+number)
        wrap(label(number,(0,1.39,0),(-1,0,0),(0,-1,0),.264,.396,ivory),upper)
        for s in [-1,1]:
            label(number,(s*.616,-2.319,.709),(0,s,0),(0,0,1),.231,.108,ivory)
        B.context.view_layer.update()
        vert=[];tri=[]
        for o in list(digits.objects):
            deps=B.context.evaluated_depsgraph_get()
            mo=B.data.meshes.new_from_object(o.evaluated_get(deps))
            mo.calc_loop_triangles()
            off=len(vert)//3
            for face in mo.loop_triangles:tri.extend([off+i for i in face.vertices])
            for p in mo.vertices:
                x,y,z=o.matrix_world@p.co
                vert.extend([round(x*10000),round(z*10000),round(-y*10000)])
            B.data.meshes.remove(mo)
            B.data.objects.remove(o,do_unlink=True)
        B.data.collections.remove(digits)
        art[number]=[vert,tri]
    (root/'public/assets/field.json').write_text(json.dumps(art,separators=(',',':')))
# Twill at macro scale. The runtime uses its own shader, so create these
# physical surface nodes after the GLB interchange file has been written.
def twill(material,density,contrast):
    tree=material.node_tree
    def insert(name,x,y):
        n=tree.nodes.new(name);n.location=(x,y);return n
    link=tree.links.new
    bs=tree.nodes['Principled BSDF']
    tex=insert('ShaderNodeTexCoord',-1390,241)
    rotate=insert('ShaderNodeVectorRotate',-1130,226)
    rotate.rotation_type='AXIS_ANGLE';rotate.inputs['Axis'].default_value=(.351,.18,1)
    rotate.inputs['Angle'].default_value=.775
    link(tex.outputs['Object'],rotate.inputs['Vector'])
    fabric=insert('ShaderNodeTexChecker',-858,240)
    link(rotate.outputs[0],fabric.inputs['Vector'])
    fabric.inputs['Scale'].default_value=density
    fabric.inputs['Color1'].default_value=tuple(c*(1.-contrast) for c in material.diffuse_color[:3])+(1,)
    fabric.inputs['Color2'].default_value=tuple(c*(1.+contrast) for c in material.diffuse_color[:3])+(1,)
    link(fabric.outputs[0],bs.inputs['Base Color'])
    rough=insert('ShaderNodeMapRange',-524,129)
    rough.inputs['To Min'].default_value=bs.inputs['Roughness'].default_value-.086*contrast
    rough.inputs['To Max'].default_value=bs.inputs['Roughness'].default_value+.094*contrast
    link(fabric.outputs['Fac'],rough.inputs[0]);link(rough.outputs[0],bs.inputs['Roughness'])
    bump=insert('ShaderNodeBump',-477,-191)
    bump.inputs['Strength'].default_value=.32
    bump.inputs['Distance'].default_value=.000215*contrast
    link(fabric.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
twill(carbon,366,.384)
twill(black,483,.149)
collection('10    Photography')
def point(o,goal):
    o.rotation_euler=(Vector(goal)-o.location).to_track_quat('-Z','Y').to_euler()
def softbox(name,p,color,energy,width,height):
    l=B.data.lights.new(name,'AREA');l.energy=energy;l.color=color;l.shape='RECTANGLE';l.size=width;l.size_y=height
    ob=assign(B.data.objects.new(name,l));ob.location=p;point(ob,(0,0,.3))
softbox('Key',(-3.3,2,4.8),(.87,.93,1),307,4,1.8)
softbox('Edge',(2.68,-3.21,2.282),(1,.46,.24),276,4.56,.529)
softbox('Strip',(-3.5,-3.7,2.53),(.78,.88,1),204,4.6,.41)
softbox('Strip • roof',(0,4,2),(1,.87,.75),90,3,.81)
cam=assign(B.data.objects.new('Camera • launch',B.data.cameras.new('Portrait lens')))
cam.location=(-4.79,6.27,1.865);cam.data.lens=47;point(cam,(.075,.71,.367));sc.camera=cam
# A continuous studio cyclorama removes the horizon line from the camera.
stage=mat('Stage','262935',.084,.382)
tangent=Vector((.794,.608,0));north=Vector((.608,-.794,0))
profile=[(-60,-.002),(-9,-.002),(0,-.002),(4,-.002),(6,-.002)]
for a in np.linspace(.002,pi/2,32):profile.append((6+4*sin(a),3.998-4*cos(a)))
profile.extend([(10,10),(10,25)])
rows('Cyclorama',[[north*d+tangent*x+Vector((0,0,z)) for x in [46,-46]] for d,z in profile],stage,False,True,0,False)
sc.world=B.data.worlds.new('Cool studio');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.074,.105,.19,1)
sc.render.engine='CYCLES'
sc.cycles.samples=48;sc.cycles.use_denoising=True;sc.cycles.max_bounces=5
sc.render.resolution_x=2400;sc.render.resolution_y=1350;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.filepath='//studio.png'
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
for screen in B.data.screens:
    for a in screen.areas:
        if a.type=='VIEW_3D':
            reg=a.spaces.active.region_3d;reg.view_perspective='CAMERA';reg.view_camera_zoom=8
            a.spaces.active.overlay.show_overlays=False;a.spaces.active.shading.color_type='MATERIAL'
info=B.data.texts.new('START HERE')
info.write("""APEX  /  APX-07 studio

The car is built at one Blender unit per metre. The nose points along positive Y.
Collections 01 through 05 separate the chassis, driver, wings, suspension and graphics.
The four Wheel groups have individual pivots. Local X spins the wheel.
The camera and four studio lights are in collection 10.

Use F12 to render the studio view. In the 3D Viewport, press Numpad 0 to leave the camera
and Home to frame the scene. Select an individual component and use Numpad . to frame it.
The animation projects are Light study.blend and San Francisco 2086.blend.
Typeface outlines are derived from Inter, licensed under the SIL Open Font License.
""")
for ob in sc.objects:ob.select_set(False)
B.ops.file.pack_all()
B.ops.wm.save_as_mainfile(filepath=str(root/'blender/APX-07.blend'),compress=True)
if '--proof' in sys.argv:
    sc.cycles.samples=7;sc.render.resolution_percentage=60
    sc.render.filepath=str(root/'review/studio.png')
    B.ops.render.render(write_still=True)
