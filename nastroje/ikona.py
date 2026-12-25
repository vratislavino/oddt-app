"""Nakreslí ikony. Spuštění: uv run --with pillow nastroje/ikona.py"""
from pathlib import Path

from PIL import Image, ImageDraw

V = 2048
obraz = Image.new('RGB', (V, V), '#0b6b55')
d = ImageDraw.Draw(obraz)
bod = lambda x, y: (x * V, y * V)
# Přehrávání, které padá do přihrádky. Všechno leží v kruhu, který zůstane po oříznutí ikony na telefonu.
d.line([bod(.375, .27), bod(.625, .27), bod(.5, .52), bod(.375, .27), bod(.625, .27)], fill='white', width=int(.05 * V), joint='curve')
d.polygon([bod(.375, .27), bod(.625, .27), bod(.5, .52)], fill='white')
d.line([bod(.27, .55), bod(.27, .7), bod(.73, .7), bod(.73, .55)], fill='white', width=int(.075 * V), joint='curve')
for x in (.27, .73):
    d.circle(bod(x, .55), .0375 * V, fill='white')
for velikost in (192, 512):
    obraz.resize((velikost, velikost), Image.LANCZOS).save(Path(__file__).parents[1] / f'ikony/{velikost}.png', optimize=True)
