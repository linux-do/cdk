import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import axios from 'axios';
import type {MiniAppSDK} from '@discourse-mini-app/sdk';
import {sdkAdapter} from '../src/lib/runtime/transport.ts';

const {endpoints} = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));

test('网页业务操作映射到清单中已审核的端点、方法及查询字段', async () => {
  const client = axios.create({
    adapter: sdkAdapter({
      http: {
        request: async (name: string, options: {query: Record<string, string>; json: unknown}) => {
          const endpoint = endpoints[name];
          assert.equal(endpoint.auth, 'platform');
          assert.ok(Object.keys(options.query).every((key) => endpoint.query?.includes(key)));
          return {
            status: 200,
            headers: {},
            body: {name, query: options.query, json: options.json, method: endpoint.method},
          };
        },
      },
    } as unknown as MiniAppSDK),
  });
  const cases = [
    ['GET', '/dashboard/stats/all', 'dashboard'],
    ['GET', '/tags', 'tags'],
    ['POST', '/projects', 'createProject'],
    ['GET', '/projects/received', 'received'],
    ['GET', '/projects/received/chart', 'receivedChart'],
    ['GET', '/projects/abc', 'project'],
    ['PUT', '/projects/abc', 'updateProject'],
    ['DELETE', '/projects/abc', 'deleteProject'],
    ['GET', '/projects/abc/receivers', 'receivers'],
    ['POST', '/projects/abc/report', 'report'],
    ['GET', '/projects/abc/pending-payment', 'pendingPayment'],
    ['GET', '/users/payment-config', 'paymentConfig'],
    ['PUT', '/users/payment-config', 'savePaymentConfig'],
    ['DELETE', '/users/payment-config', 'deletePaymentConfig'],
  ];
  for (const [method, path, name] of cases) {
    const {data} = await client.request({method, url: '/api/v1' + path});
    assert.deepEqual([data.name, data.method], [name, method]);
    assert.deepEqual(data.query, path.startsWith('/projects/abc') ? {project_id: 'abc'} : {});
  }
  const filter = {current: 2, tags: ['前端', '开发']};
  const result = await client.get('/api/v1/projects/mine', {params: filter});
  assert.deepEqual(result.data, {name: 'myProjects', method: 'POST', json: filter, query: {}});
  assert.ok(!Object.hasOwn(endpoints, 'receive'));
  await assert.rejects(client.post('/api/v1/projects/abc/receive'), /未声明/);
  await assert.rejects(client.get('/api/v1/unknown'), /未声明/);
});

test('保留后端错误状态、风控响应头与错误正文', async () => {
  const body = {error_msg: '禁止操作', error_code: 'RISK_BLOCKED'};
  const headers = {'x-credit-risk-level': 'high'};
  const request = async () => ({status: 403, headers, body});
  const client = axios.create({adapter: sdkAdapter({http: {request}} as unknown as MiniAppSDK)});
  await assert.rejects(client.delete('/api/v1/projects/abc'), (error) => {
    assert.ok(axios.isAxiosError(error));
    assert.equal(error.response?.status, 403);
    assert.equal(error.response?.headers['x-credit-risk-level'], 'high');
    assert.deepEqual(error.response?.data, body);
    return true;
  });
});
