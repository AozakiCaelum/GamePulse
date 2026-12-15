"""Optional integration check for locally saved public pages. Requires Python lxml."""
from pathlib import Path
from subprocess import run
from sys import argv
import json
from lxml import html
root = Path(argv[1])
rules = {
 'cal': '//*[@id="seo-prerender-data"]//li//a[starts-with(@href,"/events/")]',
 'calendar': '//*[@data-layer]',
 'marisa': '//div[text()="REGIONAL SERVERS"]',
 'planet': '//*[@data-copy-code]',
 'game8': '//input[@readonly]',
 'releases': '//*[@data-kind]',
}
for game in ['genshin','endfield','hsr','nte','wuwa','zzz']:
 rules['fan'+game]='//article[@data-status]'
for game in root.glob('gf*'):
 rules[game.name]='//script[@type="application/json"]'
total=0
blocked=0
for name,xpath in rules.items():
 source=(root/name).read_bytes()
 cmd="import {projectHTML} from './extension/src/safe-markup.js';import fs from 'node:fs';process.stdout.write(projectHTML(fs.readFileSync(0,'utf8')))"
 projected=run(['node','--input-type=module','-e',cmd],input=source,capture_output=True,check=True).stdout
 before,after=[html.fromstring(raw.decode('utf-8')) for raw in [source,projected]]
 blocked+=sum(1 for e in before.iter() for k in e.attrib if k.lower().startswith('on'))
 for elem in after.iter():
  assert not any(k.lower().startswith('on') or k.lower() in {'style','href','src','srcdoc','action','formaction'} for k in elem.attrib), name
  assert elem.tag not in ['script','iframe','style','object','svg','img'], name
 original=before.xpath(xpath)
 clean=after.xpath(xpath.replace('@href','@data-gp-href').replace('script[@type="application/json"]','div[@data-gp-json]'))
 assert len(original)==len(clean) and len(clean)>0,(name,len(original),len(clean))
 for first,last in zip(original,clean):
  if name.startswith('gf'):assert json.loads(first.text_content())==json.loads(last.text_content())
  for k in ['value','id','data-status','data-layer','data-g','data-kind','data-copy-code','href']:
   if k in first.attrib:
    assert first.get(k)==last.get('data-gp-href' if k=='href' else k), (name,k)
 print(name,len(clean))
 total+=len(clean)
print(f'PASS / {len(rules)} pages / {total} extraction nodes / {blocked} event attributes excluded')
