"""
The strength of the link between two measures, worked out apart from the site's own code.

Reads the figures in tests/fixtures/compare-pairs.json, which are WHO's, and writes the answers beside them:
Spearman's rank correlation by its definition, and a range from redrawn lists of countries with Python's own
random numbers. tests/compare.test.mjs then holds the site's code to these answers.

Run it from the root of the repository: python3 tests/reference/compare.py
"""
import json
import math
import random
from pathlib import Path

FILE = Path(__file__).parent.parent / 'fixtures' / 'compare-pairs.json'


def places(values):
    """One more than the number of lower values. Equal values share the average of the places they take."""
    return [1 + sum(o < v for o in values) + (sum(o == v for o in values) - 1) / 2 for v in values]


def pearson(a, b):
    ma, mb = sum(a) / len(a), sum(b) / len(b)
    top = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    return top / math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))


def spearman(rows):
    return pearson(places([x for _, x, _ in rows]), places([y for _, _, y in rows]))


data = json.loads(FILE.read_text())
for pair in data['pairs']:
    rows = pair['figures']
    r = random.Random(20261223)
    redrawn = sorted(spearman([rows[r.randrange(len(rows))] for _ in rows]) for _ in range(5000))
    pair['answer'] = {'rho': round(spearman(rows), 6), 'low': round(redrawn[124], 3), 'high': round(redrawn[4874], 3)}
    print(pair['x'], pair['y'], len(rows), pair['answer'])
FILE.write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False).replace('{"x"', '\n{"x"') + '\n')
