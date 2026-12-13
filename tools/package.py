"""Write self-contained source and static web archives, then verify every member."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
from hashlib import sha256

single=['README.md','GUIDE.md','LICENSE','ASSETS.md','.vercelignore','vercel.json',
        'APEX-2086.mp4','APEX.html','index.html','package.json',
        'package-lock.json','requirements.txt','vite.config.js','.gitignore']
folders=['src','tests','tools','public','blender']
optional=['APEX.png','master-sheet.png','blender.json','master-film.json','web-film.json',
          'offline-test.json','production-test.json','clearance.json','layout.json',
          'benchmark.json','benchmark-touch.json','lap-profile.json','interactive-audio.json','webkit.txt',
          'race.png','photo.png','photo-mobile.png','replay.png','resilience.json','controller.json','mobile.png','verification.md','prores.json',
          'wide-chase.jpg','wide-director.jpg','upright-chase.jpg','wide-sweep.json','upright-sweep.json',
          'finish.json','results.png','finish-390-P1.jpg','finish-1440-P2.jpg','bridge-pass.png','tunnel-pass.png','slow-motion.png',
          'reopen-studio.png','reopen-bridge.png','reopen-pilot.png','reopen-duel.png','reopen-finish.png','reopen-tunnel.png','reopen-sparks.png',
          'export-original.png','export-variant.png']
def files(folder):
    return [p for p in sorted(Path(folder).rglob('*')) if p.is_file()
            and not p.name.startswith('.') and '__pycache__' not in p.parts
            and p.suffix not in ['.blend1','.blend2','.pyc']]

def bundle(stem,entries):
    archive=Path(stem+'.zip')
    stage=Path('.work')/(stem+'.partial')
    with ZipFile(stage,'w',allowZip64=True) as z:
        for origin,target in entries:
            store=origin.suffix in ('.blend','.mp4','.mp3','.png','.jpg','.woff2','.gz')
            z.write(origin,str(target),compress_type=ZIP_STORED if store else ZIP_DEFLATED,compresslevel=6)
    with ZipFile(stage) as z:
        assert len(z.infolist())==len(set(z.namelist()))==len(entries)
        assert z.testzip() is None
        for filename,member in entries:
            assert filename.stat().st_size==z.getinfo(str(member)).file_size
    stage.replace(archive)
    print(f'{archive}   {len(entries)} files   {archive.stat().st_size/1000000:.2f} MB',flush=True)
    return archive

if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--release', action='store_true',
                        help='Bundle the editable scenes and master film for GitHub Releases.')
    release=parser.parse_args().release
    Path('.work').mkdir(exist_ok=True)
    package=Path('APEX')
    assert Path('dist/index.html').is_file()
    web=bundle('APEX-Website',[(p,p.relative_to('dist')) for p in files('dist')])
    if release:
        studio=[Path('blender')/(name+'.blend') for name in
                ('APX-07','Light study','San Francisco 2086','APEX Edit')]
        studio.extend(map(Path,('APEX-2086.mp4','LICENSE','ASSETS.md',
                                'public/THIRD-PARTY.txt','blender/sky-art-direction.txt')))
        project=bundle('APEX-Studio',[(p,p) for p in studio])
    else:
        retain=[Path(p) for p in single]+[p for folder in folders for p in files(folder)]
        retain.extend(Path('review')/p for p in optional if (Path('review')/p).is_file())
        retain.extend(files('review/stills'))
        project=bundle('APEX-Project',[(p,package/p) for p in retain])
    def digest(file):
        with file.open('rb') as f:
            h=sha256()
            for chunk in iter(lambda:f.read(2**20),b''):h.update(chunk)
            return h.hexdigest()
    proofs=[web,project,Path('APEX.html')]
    if not release:
        proofs.extend([Path('APEX-2086.mp4'),*sorted(Path('blender').glob('*.blend'))])
        extra=Path('APEX-2086-ProRes.mov')
        if extra.is_file():proofs.append(extra)
    Path('SHA256SUMS.txt').write_text(''.join(f'{digest(f)}  {f}\n' for f in proofs))
