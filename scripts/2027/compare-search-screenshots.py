"""Compare the captured route matrices and record visual change bounds."""
import json
from pathlib import Path
from PIL import Image, ImageChops

root = Path('artifacts/2027-upgrade/search')
before = json.loads((root / 'baseline/routes.json').read_text())['results']
after = json.loads((root / 'after/routes.json').read_text())['results']
key = lambda row: (row['role'], row['template'], row.get('width'))
assert len(before) == len(after) == 234
previous = {key(row): row for row in before}
route_changes = [key(row) for row in after if row['actualPath'] != previous[key(row)]['actualPath']]
new_overflows = [key(row) for row in after if row['overflow'] and not previous[key(row)]['overflow']]
assert not route_changes, route_changes
assert not new_overflows, new_overflows
assert not any(row.get('error') or row.get('errors') for row in after)
images = []
for row in after:
    name = row['template'].replace('/', '_').replace('[', '').replace(']', '') or 'root'
    filename = f"{row['role']}-{name}-{row['width']}.png"
    original = Image.open(root / 'baseline' / filename).convert('RGB')
    changed = Image.open(root / 'after' / filename).convert('RGB')
    size = (min(original.width, changed.width), min(original.height, changed.height))
    difference = ImageChops.difference(original.crop((0, 0, *size)), changed.crop((0, 0, *size)))
    channels = difference.split()
    strongest = ImageChops.lighter(ImageChops.lighter(channels[0], channels[1]), channels[2])
    changed_pixels = size[0] * size[1] - strongest.histogram()[0]
    images.append({'file': filename, 'beforeSize': original.size, 'afterSize': changed.size,
                   'differenceBounds': difference.getbbox(),
                   'changedPixelsInSharedArea': changed_pixels,
                   'expectedChange': 'Search launcher and shared header spacing' if row['actualPath'].startswith('/dashboard') else 'None'})
report = {'before': len(before), 'after': len(after), 'routeChanges': route_changes,
          'newHorizontalOverflows': new_overflows,
          'preExistingOverflows': [key(row) for row in before if row['overflow']],
          'unchangedImages': sum(not row['differenceBounds'] and row['beforeSize'] == row['afterSize'] for row in images),
          'nonShellDifferences': [row for row in images if row['expectedChange'] == 'None' and row['differenceBounds']],
          'images': images}
(root / 'visual-comparison.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({name: value for name, value in report.items() if name != 'images'}, indent=2))
