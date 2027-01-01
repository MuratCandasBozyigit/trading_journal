import unittest
from unittest.mock import patch
import news

class Headlines(unittest.TestCase):
    def test_filter(self):
        xml=b'<rss><channel><item><title>USD &amp; EUR</title><link>https://tr.investing.com/news/forex/1?tag=1</link><pubDate>2027-01-01 16:00:00</pubDate></item></channel></rss>'
        self.assertEqual(list(news.parse(xml))[0]['title'],'USD & EUR')
        self.assertFalse(list(news.parse(xml.replace(b'.com/',b'.com.other/'))))
        self.assertFalse(list(news.parse(xml.replace(b'2027-',b'unknown-'))))

    def test_duplicate(self):
        with patch('news.fetch',return_value=[dict(title='Fed',url='https://tr.investing.com/news/fed',date='2027-01-01T00:00:00')]):
            rows=news.build()['items']
            self.assertEqual(len(rows),1)
            self.assertIn('fx',rows[0]['tags'])
            self.assertIn('macro',rows[0]['tags'])

    def test_failed_fetch(self):
        with patch('news.fetch',return_value=[]), self.assertRaises(SystemExit):
            news.build()


class Publishers(unittest.TestCase):
    def test_utc_conversion_and_origin(self):
        xml=b'<rss><channel><item><title>Test</title><link>https://www.cnbce.com/test</link><pubDate>Fri, 01 Jan 2027 22:30:00 GMT</pubDate></item></channel></rss>'
        item,=news.parse(xml,'cnbce')
        self.assertEqual(item['source'],'CNBC-e')
        self.assertEqual(item['date'],'2027-01-02T01:30:00+03:00')
        self.assertFalse(list(news.parse(xml,'fed')))

if __name__=='__main__':
    unittest.main()
