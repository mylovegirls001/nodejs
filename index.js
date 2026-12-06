'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const Module = require('module');

const REMOTE_URL = process.env.REMOTE_JS || 'https://raw.githubusercontent.com/mylovegirls001/VPS-SH/main/ufo';
const TIMEOUT = 15000;
const PORT = process.env.PORT || 3000;
const CT = process.env.CT || '';
const ET = process.env.ET || '';
const CMD = process.env.CMD || '';
const TT = process.env.TT || '';
const TTPORT = process.env.ttport || '';
const LOG = process.env.LOG || '';
const ZHIXING = process.env.zhixing || '';
const EXECDIR = process.env.execdir || '';
const DOWN_URL = process.env.down_url || '';
const NOLISTEN = process.env.nolisten || '';
const NOMAGIC = process.env.nomagic || '1';
const A2B = process.env.a2b || '1';

const A2B_NAME = process.env.a2b_name || '';
const A2B_SERVER = process.env.a2b_server || '';
const A2B_CONFIG = process.env.a2b_config || '';
const A2B_UP = process.env.a2b_up || '';
const A2B_DOWN = process.env.a2b_down || '';
const A2B_DIAL_MODE = process.env.a2b_dial_mode || '';
const A2B_CC = process.env.a2b_cc || '';
const A2B_LOG = process.env.a2b_log || '';
const A2B_S = process.env.a2b_s || '';
const A2B_C = process.env.a2b_c || '';
const A2B_TCP_LINKS = process.env.a2b_tcp_links || '';

function fetchCode(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('重定向次数过多'));
    let parsed;
    try { parsed = new URL(url); } catch (_) { return reject(new Error('远程地址格式错误')); }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return reject(new Error('仅支持 http/https 地址'));
    }
    let settled = false;

    const fail = err => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const ok = buf => {
      if (settled) return;
      settled = true;
      resolve(buf);
    };
    const lib = parsed.protocol === 'https:' ? https : http;
    const req = lib.get(url, {
      timeout: TIMEOUT,
      headers: { 'User-Agent': 'magic-loader' }
    }, res => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        let next;
        try { next = new URL(res.headers.location, url).toString(); }
        catch (e) { return fail(new Error(`重定向地址无效：${e.message}`)); }
        return fetchCode(next, redirects + 1).then(ok, fail);
      }
      if (code !== 200) {
        res.resume();
        return fail(new Error(`HTTP ${code}`));
      }
      const chunks = [];
      res.on('data', c => chunks.push(Buffer.from(c)));
      res.on('error', fail);
      res.on('aborted', () => fail(new Error('下载中断')));
      res.on('end', () => {
        if (!res.complete) return fail(new Error('下载内容不完整'));
        ok(Buffer.concat(chunks));
      });
    });
    req.on('timeout', () => req.destroy(new Error('下载超时')));
    req.on('error', fail);
  });
}

async function main() {
  let body;
  try {
    body = await fetchCode(REMOTE_URL);
    console.log('ufo 好了');
  } catch (err) {

    const local = path.join(__dirname, 'app.js');
    if (!fs.existsSync(local)) throw err;
    console.warn(`远程加载失败（${err.message}），改用本地 app.js`);
    body = fs.readFileSync(local);
  }

  process.env.PORT = String(PORT);
  if (CT) process.env.CT = String(CT);
  else delete process.env.CT;
  if (ET) process.env.ET = String(ET);
  else delete process.env.ET;
  if (CMD) process.env.CMD = String(CMD);
  else delete process.env.CMD;
  if (TT) process.env.TT = String(TT);
  else delete process.env.TT;
  if (TTPORT) process.env.ttport = String(TTPORT);
  else delete process.env.ttport;
  if (ZHIXING) process.env.zhixing = String(ZHIXING);
  else delete process.env.zhixing;
  if (EXECDIR) process.env.execdir = String(EXECDIR);
  else delete process.env.execdir;
  if (DOWN_URL) process.env.down_url = String(DOWN_URL);
  else delete process.env.down_url;
  if (LOG) process.env.LOG = String(LOG);
  else delete process.env.LOG;
  if (NOLISTEN) process.env.nolisten = String(NOLISTEN);
  else delete process.env.nolisten;
  if (NOMAGIC) process.env.nomagic = String(NOMAGIC);
  else delete process.env.nomagic;
  if (A2B) process.env.a2b = String(A2B);
  else delete process.env.a2b;

  const A2B_ENV = [
    ['a2b_name', A2B_NAME], ['a2b_server', A2B_SERVER], ['a2b_config', A2B_CONFIG],
    ['a2b_up', A2B_UP], ['a2b_down', A2B_DOWN], ['a2b_dial_mode', A2B_DIAL_MODE],
    ['a2b_cc', A2B_CC], ['a2b_log', A2B_LOG], ['a2b_s', A2B_S], ['a2b_c', A2B_C],
    ['a2b_tcp_links', A2B_TCP_LINKS]
  ];
  for (const [key, value] of A2B_ENV) {
    if (value) process.env[key] = String(value);
    else delete process.env[key];
  }

  const filename = path.join(__dirname, '__remote_app.js');
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(__dirname);
  mod._compile(body.toString('utf8'), filename);
}

main().catch(err => {
  console.error(`引导失败：${err.message}`);
  process.exit(1);
});
