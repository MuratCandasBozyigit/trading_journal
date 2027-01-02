import json
from pathlib import Path
import re
import unittest
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://tradeolog.com.tr/"

class PublicPages(unittest.TestCase):
    def test_discovery(self):
        sitemap = ElementTree.parse(ROOT / "sitemap.xml")
        locations = [item.text for item in sitemap.findall(".//{*}loc")]
        self.assertEqual(len(locations), len(set(locations)))
        self.assertIn("Sitemap: " + SITE + "sitemap.xml", (ROOT / "robots.txt").read_text())
        names = set()
        for url in locations:
            with self.subTest(url=url):
                self.assertTrue(url.startswith(SITE))
                path = url[len(SITE):] or "index.html"
                html = (ROOT / path).read_text()
                self.assertIn(f'rel="canonical" href="{url}"', html)
                self.assertNotIn("noindex", html.lower())
                self.assertIn(url, (ROOT / "llms.txt").read_text())
                title = re.search(r'<title>(.+?)</title>', html)[1]
                self.assertNotIn(title, names)
                names.add(title)
                self.assertRegex(html, r'name="description" content="[^"]+"')
                for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S):
                    self.assertEqual(json.loads(block)["@context"], "https://schema.org")
                if 'class="guide"' in html:
                    self.assertIn(f'href="{path}"', (ROOT / "index.html").read_text())
                    self.assertIn(path, (ROOT / ".github/workflows/tradeolog.yml").read_text())
