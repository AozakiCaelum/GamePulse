import test from 'node:test';
import assert from 'node:assert/strict';
import {projectHTML} from '../extension/src/safe-markup.js';
import {inertHTML} from '../extension/src/parsers.js';
import {extract} from '../tools/import-codes.mjs';
import {games} from '../extension/src/games.js';
test('Untrusted event handlers, styles and loadable URLs never reach the template',()=>{
  const input='<body onload=run()><img src=x onerror=run()><svg/onload=run()>'+
    '<a/onCliCk="evil() > " title="say > hi" href="/events/ok" style="color:red">text</a>'+
    '<link rel="canonical" href="https://example.test"><button formaction="/post" onclick="evil()" data-copy="A1B2"></button>'+
    '<iframe srcdoc="bad">bad</iframe><script type="text/javascript">alert(1)</script>'+
    '<STYLE>body{}</STYLE><div id=x ONPOINTERENTER = "bad" data-when="2026-12-14" data-g="gs"></div>'+
    '<input readonly value=ABCD onfocus=bad><span title=\'"><img src=x onerror=alert(1)\'></span>';
  let projected;
  globalThis.document={createElement(tag){
    assert.equal(tag,'template');
    return {set innerHTML(s){projected=s;},content:'ok'};
  }};
  assert.equal(inertHTML(input),'ok');
  delete globalThis.document;
  assert.match(projected,/data-gp-href="\/events\/ok"/);
  assert.match(projected,/data-copy="A1B2"/);
  assert.match(projected,/readonly="" value="ABCD"/);
  assert.match(projected,/data-g="gs"/);
  assert.doesNotMatch(projected,/<(?:svg|img|iframe|script|style|body)\b|onclick=|onload=|onfocus=| style=| href=|formaction=/i);
  assert.match(projected,/&quot;>&lt;img/);
});
test('Only inert JSON survives. Nested markup cannot break out. Global codes stay separate from JP rows',()=>{
  const body=[{game:'silverpalace',code:'SAFE123',status:'active',sources:['</div><img src=x onerror=alert(1)>']},
    {game:'silverpalace',code:'JP123',region:'JP',status:'active'},
    {game:'silverpalace',code:'OLD123',status:'active',expiresAt:'2026-12-10T12:00:00Z'}];
  const html='<script onload="foo()" type="application/json">'+JSON.stringify(body)+'</script>';
  const out=projectHTML(html);
  assert.doesNotMatch(out,/<script|<img|onload/i);
  assert.deepEqual(extract(html,games.at(-1),Date.parse('2026-12-14T00:00:00Z')).map(c=>c.code),['SAFE123']);
});
test('Malformed pages and excessive inputs fail closed',()=>{
  assert.throws(()=>projectHTML('a'.repeat(6000001)));
  assert.equal(projectHTML('<script>broken'), '');
  assert.equal(projectHTML('<div id="open'), '');
  assert.doesNotMatch(projectHTML('<svg/onload=x><a/onload=x href=/ok /><div onfocus=x style=x>ok</div>'),/onload|onfocus|style/);
});
