"""Compile supplied measured art and separately drawn actions into tiny field PNGs.

This is deterministic sprite extraction / export, not artwork generation.
Originals and generation records stay outside public. Run with Python + Pillow.
"""
from pathlib import Path
from hashlib import sha256
import json
import math
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'field-cast'
OUT = ROOT / 'public/assets/field-cast'
CELL = (48, 56)
GROUND = (24, 52)


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def logical_crop(path, rect, size):
    image = Image.open(path).convert('RGBA')
    x, y, w, h = rect
    if x < 0 or y < 0 or x + w > image.width or y + h > image.height:
        raise ValueError(f'Crop outside {path}: {rect}')
    crop = image.crop((x, y, x + w, y + h)).resize(size, Image.Resampling.NEAREST)
    # Export one opaque logical pixel per visible sample. This avoids dark
    # premultiplied fringes on the warm floor; smoothing is never applied live.
    alpha = crop.getchannel('A').point(lambda a: 255 if a >= 96 else 0)
    rgb = crop.convert('RGB').quantize(colors=32, method=Image.Quantize.MEDIANCUT,
                                     dither=Image.Dither.NONE).convert('RGB')
    rgb.putalpha(alpha)
    return rgb


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    source = json.loads((SOURCE / 'field-sprites.json').read_text(encoding='utf-8-sig'))
    for filename, expected in source['sheets'].items():
        if digest(SOURCE / filename) != expected:
            raise ValueError(f'Supplied art changed without new measured rectangles: {filename}')
    actions_path = ROOT / 'production/field-cast/actions.json'
    actions = json.loads(actions_path.read_text(encoding='utf-8-sig')) if actions_path.exists() else {'actors': {}}
    result = {'version': 1, 'unit': 'logical pixel', 'worldUnitsPerPixel': 5,
              'cell': list(CELL), 'ground': list(GROUND), 'sources': source['sheets'], 'actors': {}}
    for entry in source['frames']:
        identity = entry['id']
        actor = result['actors'].setdefault(identity, {
            'id': identity, 'name': entry['name'], 'file': f'/assets/field-cast/{identity}.png',
            'logicalSize': entry['logicalSize'], 'base': {}, '_images': [], '_frames': []})
        size = tuple(entry['logicalSize'])
        cropped = logical_crop(SOURCE / entry['source'], entry['sourceRect'], size)
        pivot = [round(entry['groundAnchor'][i] * size[i]) for i in (0, 1)]
        frame = {'key': f'{identity}.{entry["pose"]}', 'source': f'field-cast/{entry["source"]}',
                 'sourceRect': entry['sourceRect'], 'sourceGroundAnchor': entry['groundAnchor'],
                 'logicalSize': entry['logicalSize']}
        add_frame(actor, cropped, pivot, frame)
        actor['base'][entry['pose']] = frame
    for identity, extra in actions.get('actors', {}).items():
        if identity not in result['actors']:
            raise ValueError(f'Action for unknown person: {identity}')
        actor = result['actors'][identity]
        if extra.get('walk'):
            actor['stepSeconds'] = {'nell': .28, 'colin': .22, 'may': .30}.get(identity, .14)
        for group in ('walk', 'actions'):
            if not extra.get(group):
                continue
            actor[group] = {}
            for pose, entries in extra[group].items():
                actor[group][pose] = []
                for index, entry in enumerate(entries):
                    path = ROOT / entry['source']
                    reference = entry.get('referenceHeightPx', extra.get('referenceHeightPx', entry.get('bodyHeightPx')))
                    logical_height = entry.get('logicalHeight', extra.get('logicalHeight', actor['logicalSize'][1]))
                    if identity == 'chiyo' and group == 'actions':
                        logical_height = 32
                    scale = logical_height / reference
                    size = tuple(max(1, round(v * scale)) for v in entry['rect'][2:])
                    cropped = logical_crop(path, entry['rect'], size)
                    pivot = [round(v * scale) for v in entry['pivot']]
                    frame = {'key': f'{identity}.{group}.{pose}.{index}', 'source': entry['source'],
                             'sourceRect': entry['rect'], 'logicalSize': list(size),
                             'pose': entry.get('pose', pose), 'direction': entry.get('direction'),
                             'requires': entry.get('requires', [])}
                    add_frame(actor, cropped, pivot, frame)
                    actor[group][pose].append(frame)
    for identity, actor in result['actors'].items():
        count = len(actor['_images'])
        columns = min(4, count)
        sheet = Image.new('RGBA', (CELL[0] * columns, CELL[1] * math.ceil(count / columns)))
        for index, (picture, frame) in enumerate(zip(actor.pop('_images'), actor.pop('_frames'))):
            x, y = (index % columns) * CELL[0], (index // columns) * CELL[1]
            sheet.alpha_composite(picture, (x, y))
            frame.update(x=x, y=y, w=CELL[0], h=CELL[1], px=GROUND[0], py=GROUND[1])
        target = OUT / f'{identity}.png'
        temporary = target.with_suffix('.tmp')
        sheet.save(temporary, format='PNG', optimize=True)
        temporary.replace(target)
        actor.update(sha256=digest(target), imageSize=list(sheet.size), frameCount=count)
    temporary = OUT / 'atlas.tmp'
    temporary.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(OUT / 'atlas.json')
    print(f'{len(result["actors"])} people, {sum(a["frameCount"] for a in result["actors"].values())} frames; '
          f'{sum(p.stat().st_size for p in OUT.glob("*.png"))} PNG bytes')


def add_frame(actor, cropped, pivot, frame):
    dest = (GROUND[0] - pivot[0], GROUND[1] - pivot[1])
    if dest[0] < 0 or dest[1] < 0 or dest[0] + cropped.width > CELL[0] or dest[1] + cropped.height > CELL[1]:
        raise ValueError(f'Would clip a hand, lever or foot: {frame["key"]}, {dest}, {cropped.size}')
    picture = Image.new('RGBA', CELL)
    picture.alpha_composite(cropped, dest)
    actor['_images'].append(picture)
    actor['_frames'].append(frame)


if __name__ == '__main__':
    main()
