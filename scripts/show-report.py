# Prints a tester report (report.json) one step per line
import json, sys
r = json.load(open(sys.argv[1]))
print(r['platform'], '| logs', r['logs'], '| steps', len(r['steps']), '| failed', sum(not s['ok'] for s in r['steps']), '| events', len(r['events']))
for s in r['steps']:
    print('OK ' if s['ok'] else 'NG ', s['name'], json.dumps(s.get('result'), ensure_ascii=False)[:int(sys.argv[2]) if len(sys.argv) > 2 else 200])
for e in r['events']:
    print('EV ', e['name'], json.dumps(e['data'], ensure_ascii=False)[:160])
