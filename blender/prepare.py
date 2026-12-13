"""Remove workstation paths from the four generated Blender projects.
The source directory must contain the finished studio, light study, circuit and edit.
"""
from pathlib import Path
import bpy

folder=Path('blender').resolve()
names=['APX-07','Light study','San Francisco 2086','APEX Edit']
for name in names:
    source=folder/(name+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.preferences.filepaths.save_version=0
    # The default Shading workspace keeps a file browser with its own directory.
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type=='FILE_BROWSER' and space.params and space.browse_mode=='FILES':
                    space.params.directory=b'//'
    for font in bpy.data.fonts:
        if not font.library and font.packed_file and font.filepath.endswith('heavy.ttf'):
            font.filepath='//unpacked/Inter-900.ttf'
    for image in bpy.data.images:
        if image.library or not image.packed_file:continue
        filename=Path(image.filepath).name
        path=('//../public/assets/' if filename in ['pacific.png','marin.png'] else '//unpacked/')+filename
        image.filepath_raw=path
        for packed in image.packed_files:
            packed.filepath=path
    for sc in bpy.data.scenes:
        if sc.library:continue
        sc.render.use_stamp_filename=False
        sc.render.use_stamp_date=False
        sc.render.use_stamp_render_time=False
    bpy.ops.file.make_paths_relative()
    paths=set(bpy.utils.blend_paths(absolute=False,packed=True))
    assert all(p.startswith('//') for p in paths if p),paths
    bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)
    print('Prepared',name,sorted(paths),flush=True)
