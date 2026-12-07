import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withSite } from '../support/site.mjs';
import { client, request } from '../support/http.mjs';

test('[transport] 代理保留会话、静态资源策略与公共拒绝顺序', async () => {
  await withSite({ web: true }, async site => {
    const send = input => request(site.webUrl(), input);
    for (const path of ['/app.mjs', '/modules/draft-session.mjs', '/modules/pages/student-work.mjs']) {
      for (const method of ['GET', 'HEAD']) {
        const result = await send({ method, path });
        assert.equal(result.status, 200);
        assert.match(result.headers.get('content-type'), /javascript/);
        assert.match(result.headers.get('content-security-policy'), /script-src 'self'/);
        assert.equal(result.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(result.bytes.length > 0, method === 'GET');
      }
      assert.equal((await send({ method:'POST', path })).status, 404);
    }
    for (const path of ['/modules/pages/private.mjs', '/modules/server.mjs']) {
      assert.equal((await send({path})).status, 404);
    }
    assert.deepEqual((await send({path:'/api/health'})).json(), {ok:true});
    assert.equal((await send({path:'/backend/app.mjs'})).status, 404);
    const session = await send({path:'/api/login',method:'POST',json:{username:'teacher',password:'Teacher123!'}});
    assert.equal(session.status, 200);
    assert.match(session.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Path=\//);
    const cookie = session.headers.get('set-cookie').split(';')[0];
    const me = await send({path:'/api/me',cookie});
    assert.equal(me.json().role, 'teacher');
    assert.equal(me.headers.get('cache-control'), 'no-store');
    for (const [input, status] of [
      [{path:'/api/me',method:'DELETE'},405], [{path:'/api/unknown'},401], [{path:'/api/unknown',cookie},404],
      [{path:'/api/me',cookie,headers:{'X-Classwork-User':'999'}},401],
      [{path:'/api/classes',method:'POST',headers:{Origin:'https://other.invalid'}},403],
      [{path:'/api/classes/999',method:'PUT',cookie,raw:'x'},400]
    ]) assert.equal((await send(input)).status,status,input.path);
    const api = client(site);
    const roster = await api.request('/classes',cookie);
    const renamed = await api.request('/classes/' + roster.body[0].id,cookie,'PUT',{name:'新班名'});
    assert.deepEqual(renamed.body,{id:roster.body[0].id,name:'新班名'});
    assert.ok((await api.request('/practice-options',cookie)).body.grades.length);
    await site.stopApi();
    assert.equal((await send({path:'/api/health'})).status,502);
  });
});

test('[operation-denials] 逐项核对公开入口和受保护操作的拒绝响应', async () => {
  const { operations } = JSON.parse(readFileSync(new URL('../scenarios.json', import.meta.url)));
  assert.equal(new Set(operations.map(op => op.method + ' ' + op.pathTemplate)).size, 40);
  await withSite({}, async site => {
    for (const op of operations) {
      const path = op.pathTemplate.replace(/:\w+/g,'1');
      const health = path === '/health';
      const response = await request(site.apiUrl(), { path: '/api' + path, method: health ? 'DELETE' : op.method,
        ...(op.method === 'POST' || op.method === 'PUT' ? {json:{}} : {}) });
      assert.equal(response.status, health ? 405 : path === '/login' ? 400 : 401, op.method + ' ' + path);
      assert.equal(typeof response.json().error, 'string');
    }
  });
});
