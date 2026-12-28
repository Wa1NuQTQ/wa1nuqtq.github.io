"""Build the Noto SC web fonts and, optionally, Walnut's italic wordmark."""
import re
import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[1]
src = root / 'src'


def chars(text):
    return {ord(c) for c in re.findall(r'[\u2e80-\u303f\u31c0-\u9fff\uff01-\uff60‘’“”·—…]', text)}


def save(ttf, name, glyphs, weight=None):
    font = TTFont(ttf, recalcTimestamp=False)
    subset = Subsetter(Options(hinting=False))
    subset.populate(unicodes=glyphs)
    subset.subset(font)
    if weight is not None:
        instantiateVariableFont(font, {'wght': weight}, inplace=True)
    font.flavor = 'woff2'
    font.save(root / 'public' / 'fonts' / f'{name}.woff2')


if __name__ == '__main__':
    sans, serif, *italic = sys.argv[1:]
    if italic:
        save(italic[0], 'newsreader-italic', set(map(ord, 'Walnut. ')))
    film = src / 'components/Sky/story/film.ts'
    ui = chars('文章演示关于目录标签【】「」『』《》，。、：；！？（）“”‘’…—·～')
    for file in (src / 'content').glob('*.md'):
        ui.update(chars(file.read_text(encoding='utf-8')))
    ui.update(chars((src / 'config.ts').read_text(encoding='utf-8')))
    for folder in ['components', 'pages', 'layouts', 'demos']:
        for file in (src / folder).rglob('*'):
            if file != film and file.suffix in {'.astro', '.ts', '.md'}:
                ui.update(chars(file.read_text(encoding='utf-8')))

    body, titles = set(), set()
    notes, chapters = set(), set()
    for file in (src / 'content/posts').rglob('*.md*'):
        post = file.read_text(encoding='utf-8')
        text, headings = (notes, chapters) if 'study' in file.parts else (body, titles)
        text.update(chars(post))
        for line in post.splitlines():
            if line.startswith(('title:', 'tags:')):
                ui.update(chars(line))
            elif line.startswith('#'):
                headings.update(chars(line))

    # The first subtitle arrives before the rest of the site fonts on slow links.
    save(serif, 'noto-serif-sc-film', chars(film.read_text(encoding='utf-8') + '跳过'), 490)
    for source, face, weight, regular, lessons in [
        (sans, 'noto-sans-sc', (400, 700), body, notes),
        (serif, 'noto-serif-sc', (450, 700), titles, chapters),
    ]:
        save(source, face, ui, weight)
        save(source, f'{face}-text', regular - ui, weight)
        save(source, f'{face}-notes', lessons - ui - regular, weight)
