import {AxiosError, type AxiosAdapter} from 'axios';
import type {MiniAppSDK, JsonValue} from '@discourse-mini-app/sdk';

const routes: Record<string, string> = {
  'GET /dashboard/stats/all': 'dashboard',
  'GET /tags': 'tags',
  'GET /projects/mine': 'myProjects',
  'POST /projects': 'createProject',
  'GET /projects/received': 'received',
  'GET /projects/received/chart': 'receivedChart',
  'GET /project': 'project',
  'PUT /project': 'updateProject',
  'DELETE /project': 'deleteProject',
  'GET /project/receivers': 'receivers',
  'POST /project/report': 'report',
  'GET /project/pending-payment': 'pendingPayment',
  'GET /users/payment-config': 'paymentConfig',
  'PUT /users/payment-config': 'savePaymentConfig',
  'DELETE /users/payment-config': 'deletePaymentConfig',
};

// 将业务请求映射到固定的 SDK 端点。开发预览使用同一套服务访问 Go 的 Session 接口。
export function sdkAdapter(sdk: MiniAppSDK): AxiosAdapter {
  return async (config) => {
    const method = config.method?.toUpperCase();
    const path = config.url?.replace(/^\/api\/v1(?=\/)/, '') || '';
    const key = method + ' ' + path;
    const params = config.params || {};
    const query: Record<string, string> = {};
    let endpoint = routes[key];
    let json: JsonValue | undefined =
      config.data === undefined ? undefined : JSON.parse(config.data);
    if (!endpoint) {
      const match = /^\/projects\/([^/]+)(\/[^/]+)?$/.exec(path);
      if (match) {
        endpoint = routes[method + ' /project' + (match[2] || '')];
        query.project_id = match[1];
      }
    }
    if (!endpoint) throw new Error('未声明的微应用接口：' + key);
    if (endpoint === 'myProjects') {
      // SDK 的查询参数仅支持字符串；用 JSON 保留多标签筛选数组。
      json = params;
    } else {
      for (const [name, value] of Object.entries(params)) {
        if (value != null) query[name] = String(value);
      }
    }
    const result = await sdk.http.request(endpoint, {
      query,
      ...(json === undefined ? {} : {json}),
      timeoutMs: config.timeout,
    });
    const response = {
      data: result.body,
      status: result.status,
      statusText: '',
      headers: result.headers,
      config,
    };
    if (result.status < 200 || result.status >= 300) {
      throw new AxiosError('HTTP ' + result.status, undefined, config, undefined, response);
    }
    return response;
  };
}
