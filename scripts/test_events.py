import json
import unittest
import events

class Calendar(unittest.TestCase):
    def test_winter_summer(self):
        for month,hour in [('01','16'),('07','15')]:
            row=dict(month='2027-'+month,days='5, 6',time='8:30 a.m.',title='Release')
            data=list(events.parse('Fed',json.dumps({'events':[dict(row,month=''),row]})))
            self.assertEqual(len(data),2)
            self.assertEqual(data[1]['date'],f'2027-{month}-06T{hour}:30:00+03:00')

    def test_tomorrow(self):
        row=dict(title='Test',country='USD',impact='High',date='2027-01-03T06:00:00-05:00')
        event=next(events.parse('Forex Factory',json.dumps([row])))
        self.assertEqual(event['date'],'2027-01-03T14:00:00+03:00')

    def test_rollover(self):
        row={'GDP':{'release_dates':['2027-01-02T22:00:00+00:00']}}
        self.assertEqual(next(events.parse('BEA',json.dumps(row)))['date'],'2027-01-03T01:00:00+03:00')
