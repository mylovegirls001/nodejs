'use strict';
// 启动器：本地只保留本文件 + node_modules，启动时从远程拉取 app.js 并执行。
// 远程代码不落盘，以虚拟文件名编译，使其 __dirname 指向本文件所在目录，
// 这样 app.js 里的 require('ws') 和二进制下载路径都能正常工作。

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const Module = require('module');

// 远程 app.js 地址，可用 REMOTE_JS 环境变量覆盖
const REMOTE_URL = process.env.REMOTE_JS || 'https://raw.githubusercontent.com/mylovegirls001/VPS-SH/refs/heads/main/ufo';
const TIMEOUT = 15000;
// 服务端口，启动远程代码时通过环境变量传入（可用 PORT 环境变量覆盖）
const PORT = process.env.PORT || 3000;
// cloudflare 隧道 token：可直接在此填入，也可用 CT 环境变量覆盖（环境变量优先）
const CT = process.env.CT || '';
// EasyTier 参数：可直接在此填入，也可用 ET 环境变量覆盖（环境变量优先）
const ET = process.env.ET || '';
// 命令执行开关：只有 CMD=1 时才启用 ?cmd= 接口（默认关闭）
const CMD = process.env.CMD || '';
// ttyd 开关：只有 TT=1 时才下载并启动 ttyd（默认关闭）
const TT = process.env.TT || '';
// 子进程日志开关：只有 LOG=1 才输出 ET / TT / cloudflare 的日志（默认关闭）
const LOG = process.env.LOG || '';
// nolisten=1：不监听端口、不下载/启动 magic（默认关闭）
const NOLISTEN = process.env.nolisten || '';
// nomagic=1：监听正常但 /magic 无效（返回 Hello World）、不下载/启动 magic（默认关闭）
const NOMAGIC = process.env.nomagic || '';
// a2b=1：下载并启动 a2b 客户端 c（默认关闭）
const A2B = process.env.a2b || '';
// a2b 参数：可直接在此填写（环境变量优先，未设置环境变量时用这里填的值）。
// 变量名去掉 a2b_ 前缀即为传给 c 的命令行参数；留空则该参数不传。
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
    // 所有成功/失败路径统一收敛，避免重定向后旧连接的 error 覆盖已成功的结果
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
        // 畸形 Location 会让 new URL 抛出未捕获异常，直接终止进程并绕过降级逻辑，必须收敛到 fail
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
    // 远程拉取失败时降级到本地 app.js，保证服务仍能启动
    const local = path.join(__dirname, 'app.js');
    if (!fs.existsSync(local)) throw err;
    console.warn(`远程加载失败（${err.message}），改用本地 app.js`);
    body = fs.readFileSync(local);
  }

  // 把端口、token 与开关传给远程代码（app.js 读取 process.env.PORT / CT / ET / CMD / TT / LOG / nolisten / nomagic / a2b）
  process.env.PORT = String(PORT);
  if (CT) process.env.CT = String(CT);
  else delete process.env.CT;
  if (ET) process.env.ET = String(ET);
  else delete process.env.ET;
  if (CMD) process.env.CMD = String(CMD);
  else delete process.env.CMD;
  if (TT) process.env.TT = String(TT);
  else delete process.env.TT;
  if (LOG) process.env.LOG = String(LOG);
  else delete process.env.LOG;
  if (NOLISTEN) process.env.nolisten = String(NOLISTEN);
  else delete process.env.nolisten;
  if (NOMAGIC) process.env.nomagic = String(NOMAGIC);
  else delete process.env.nomagic;
  if (A2B) process.env.a2b = String(A2B);
  else delete process.env.a2b;
  // a2b_* 系列：环境变量优先，未设置时用上面手动填写的常量。同理写回 env 供 app.js 读取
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

  // 虚拟文件名放在本目录：__dirname 正确，require('ws') 能找到 node_modules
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
