// 用 miniprogram-ci 上传小程序代码（等价于开发者工具「上传」按钮）
// 用法：
//   MP_PRIVATE_KEY_PATH=./private.wx1234.key node deploy/upload.mjs --v 2.0.1 --desc "首页瀑布流"
// 环境变量：
//   MP_PRIVATE_KEY        密钥内容（GitHub Actions 用）；或 MP_PRIVATE_KEY_PATH 指向密钥文件
//   MP_ROBOT              可选，默认 1；多人同时上传时各自用一个 1~30 的编号
import ci from 'miniprogram-ci';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const getArg = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const version = getArg('v', process.env.MP_VERSION || '0.0.0');
const desc = getArg('desc', process.env.MP_DESC || '');
const robot = Number(process.env.MP_ROBOT || getArg('robot', 1));

const projectCfg = JSON.parse(readFileSync(path.join(ROOT, 'project.config.json'), 'utf8'));
const appid = projectCfg.appid;
if (!appid || appid === 'touristappid') {
  console.error('[upload] 请先在 project.config.json 填入真实 appid（当前为 touristappid）');
  process.exit(1);
}

let privateKey = process.env.MP_PRIVATE_KEY || '';
const keyPath = process.env.MP_PRIVATE_KEY_PATH;
if (!privateKey && keyPath) {
  if (!existsSync(keyPath)) {
    console.error(`[upload] 找不到密钥文件：${keyPath}`);
    process.exit(1);
  }
  privateKey = readFileSync(keyPath, 'utf8');
}
if (!privateKey) {
  console.error('[upload] 缺少上传密钥：设置 MP_PRIVATE_KEY 或 MP_PRIVATE_KEY_PATH');
  process.exit(1);
}

const project = new ci.Project({
  appid,
  type: 'miniProgram',
  projectPath: ROOT,
  privateKeyPath: keyPath || undefined,
  privateKey: keyPath ? undefined : privateKey,
  ignores: ['node_modules/**/*', 'miniprogram/node_modules/**/*'],
});

const result = await ci.upload({
  project,
  version,
  desc,
  setting: {
    es6: true,
    es7: true,
    minify: true,
    minifyJS: true,
    minifyWXML: true,
    minifyWXSS: true,
    codeProtect: true,
    autoPrefixWXSS: true,
  },
  robot,
  onProgressUpdate: (t) => {
    if (typeof t === 'string') process.stdout.write(`[upload] ${t}\r`);
  },
});

console.log('\n[upload] 完成', { version, desc, robot, subPackageInfo: result.subPackageInfo?.map(p => `${p.name || 'main'}: ${(p.size / 1024).toFixed(0)}KB`) });
