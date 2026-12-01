# 成大猫谱 · 部署方案

> 目标读者：成都大学「成大猫谱」的维护者。按顺序做一遍，约 1～2 小时可上线体验版。
> 架构与数据接口与上游「中大猫谱（笃行猫谱）」完全一致，本次只重做了前端视觉与首页信息架构。

---

## 0. 架构总览与成本

```
微信小程序 (miniprogram/)  ──HTTP──▶  阿里云 EMAS Serverless 空间
   │  db.collection() 直接读写                       ├─ 云函数 unionOp      (写操作 / 鉴权 / 识猫 / 小程序码 …)
   │  function.invoke('unionOp')                      ├─ 云函数 timeTrigger  (定时：照片压缩水印、排行榜、统计)
   │                                                  └─ MongoDB  (cat / photo / comment / user / setting …)
   └──图片直传 / 读取──▶  腾讯云 COS 私有桶（临时密钥由 unionOp.getTempCOS 下发，URL 由云函数签名）
```

| 项目 | 费用（参考） | 说明 |
|---|---|---|
| 阿里云 EMAS Serverless | ≈ 5 元/月 | 按量计费，校园量级远低于免费额度上限 |
| 腾讯云 COS | ≈ 5 元/月 | 标准存储 + 流量，开启「图片处理」可做压缩 |
| 微信小程序 | 0 | 个人主体即可发布；需要备案的是 Web，不是小程序 |

---

## 1. 准备三类凭据

| 凭据 | 在哪里拿 | 填到哪里 |
|---|---|---|
| 小程序 AppID | mp.weixin.qq.com → 开发管理 → 开发设置 | `project.config.json` 的 `appid`、`miniprogram/config.js` 的 `app_id` |
| EMAS 空间 `spaceId` / `Secret` / `Endpoint` | 阿里云 EMAS Serverless → 服务空间 → 概览 / 空间接入信息 | `config.js` 的 `space_id`、`space_endpoint`；Secret 填到 `miniprogram/appSecret.js`（已被 .gitignore 忽略） |
| 腾讯云 COS 桶 + 子账号密钥 | 云 API 密钥（建议子账号，只授 COS 读写 + STS） | 数据库 `app_secret` 集合（见 §2.4） |

```bash
cd chengdu-maopu
cp miniprogram/appSecret.demo.js miniprogram/appSecret.js   # 填入 space_secret
```

---

## 2. 后端（EMAS Serverless）

### 2.1 创建服务空间
EMAS Serverless → 创建服务空间 → 选「微信小程序」类型 → 记下 `spaceId`、`secret`、`endpoint`（一般是 `https://api.next.bspapp.com`）。

### 2.2 创建数据库集合
在空间 → 云数据库 中新建以下集合（名字必须一致，区分大小写）：

```
app_secret  badge  badge_code  badge_def  badge_rank  cat  comment  feedback  inter
news  photo  photo_rank  rating  reward  science  setting  user  vaccine
achievement  achievement_def  achievement_material  marker_icon
```

然后在「权限设置」里按 `policies/miniprogram.yaml` 逐条配置（`read/count/update/remove/add` 五个开关，`openid` 表示仅本人可读写）。核心几条：

| 集合 | 读 | 写 |
|---|---|---|
| cat / photo / comment / news | 所有登录用户 | 禁止（走云函数） |
| feedback | 仅本人 | 登录用户可新增 |
| app_secret / badge_code | 禁止 | 禁止（只给云函数用） |

### 2.3 导入初始数据
两种方式任选：

- **方式 A（推荐，零脚本）**：先把小程序用「体验版/开发者工具」跑起来（§3），进入 `我的 → 部署指引` 页面（`pages/debug/deployTip/deployTip`），它会检查集合是否齐全并给出缺失项；初始的 `setting`、`science` 数据在 `miniprogram/pages/debug/deployTip/deployConfig.js` 中，可在 EMAS 控制台 → 云数据库 → 导入。
- **方式 B**：控制台手动导入 `initDatabase/setting.json`、`initDatabase/science.json`（上游格式，与 deployConfig.js 等价）。

导入后务必改这几项（控制台直接编辑 `setting` 文档）：

- `setting.pages.genealogy`：`catsStep: 6`（瀑布流每页 6 只）、`main_lower_threshold: 300`
- `setting.filter`：`campuses: ["十陵校区"]`，`area` 按学校实际地点增删（图书馆 / 一教 / 二教 / 食堂 / 大运村 / 体育馆 / 宿舍区）
- `setting.pages.tabBarCtrl.fullTab`：需要喵地图就追加 `,map`
- `setting.pages.subscribe`：订阅消息模板 ID 是上游的，必须换成你们自己在 mp 平台申请的
- `setting.pages.recognize.secretKey`：拍照识猫用的是第三方接口，不用的话把 `showRecognizeBtn` 设为 `false`

### 2.4 配置 COS（`app_secret` 集合，仅一条文档）

```json
{
  "_id": "app_secret",
  "OSS_ENDPOINT": "cos.ap-chengdu.myqcloud.com",
  "OSS_BUCKET": "你的桶名-APPID",
  "OSS_SECRET_ID": "AKIDxxxxxxxx",
  "OSS_SECRET_KEY": "xxxxxxxx",
  "OSS_REGION": "ap-chengdu"
}
```

桶设置：私有读写；CORS 允许来源 `https://servicewechat.com`（微信小程序 image/downloadFile 不需要 CORS，但开发者工具需要）。

### 2.5 上传系统图片
把 `initStorage/系统/` 下 10 张图上传到桶的 `系统/` 目录，并把 `config.js` 中 `science_imgs / reward_img / feedback_wj_img / mpcode_img / badge_rank_*` 的域名换成你的桶域名（当前已写成 `https://cos.ap-chengdu.myqcloud.com/系统/...` 占位）。

### 2.6 部署云函数

```bash
npm run pack:functions      # 生成 dist/functions/unionOp.zip 与 dist/functions/timeTrigger.zip
```

在 EMAS 控制台 → 云函数 → 新建，**函数名必须分别是 `unionOp` 和 `timeTrigger`**，上传对应 zip（zip 内不含 node_modules，EMAS 会按 package.json 在线安装；如果安装慢，可用 `bash deploy/pack-functions.sh --with-deps` 连同 node_modules 一起打包，注意体积 < 50MB）。

`timeTrigger` 的运行配置（见 `functionsEMAS/timeTrigger/Readme.md`）：

| 配置 | 值 |
|---|---|
| 内存 | 1024 MB |
| 超时 | 60 s |
| 触发器 | 定时 `0 */5 * * * * *`（每 5 分钟） |

`unionOp` 建议 512 MB / 20 s。

部署完成后回到小程序「部署指引」页，三项全绿即后端完成。

---

## 3. 前端（小程序）

### 3.1 本地运行

1. 微信开发者工具导入 `chengdu-maopu/` 根目录（`project.config.json` 在根目录）。
2. 没装 npm 包时工程会自动进入 **离线 Demo 模式**（`utils/demo.js` 内置 10 只成大猫咪 + 本地图片），不需要任何后端就能看完整首页瀑布流、筛选、排序、详情页。
3. 接后端：
   ```bash
   cd miniprogram && npm install            # @alicloud/mpserverless-sdk 等
   cd .. && npm install && npm run build:npm  # 等价于开发者工具「工具 → 构建 npm」
   ```
4. 在 `config.js` 填好 `app_id / space_id`，`appSecret.js` 填好 secret，重新编译即连上 EMAS。

### 3.2 合法域名（mp.weixin.qq.com → 开发管理 → 服务器域名）

| 类型 | 域名 |
|---|---|
| request | `https://api.next.bspapp.com` |
| uploadFile / downloadFile | `https://<bucket>.cos.ap-chengdu.myqcloud.com` |

### 3.3 管理员
在云数据库 `user` 集合里找到自己的记录，把 `manager` 改为 `99`（超级管理员），重新进入小程序即拥有审核照片、管理猫猫、页面设置等全部能力。其他管理员由超管在「管理 → 管理员」里添加。

### 3.4 主包体积
当前主包约 1.8 MB（上限 2 MB）。`project.config.json` 已排除 `package-lock.json` 等非运行文件；`images/demo/` 的 10 张 Demo 图共 252 KB，正式上线前可删掉并把 `app.js` 的 `demoMode` 分支保留（无 SDK 时自动降级）。

---

## 4. 持续集成（可选）

`deploy/upload.mjs` 基于 `miniprogram-ci` 上传代码，GitHub Actions 已配置为 **打 tag 自动发布**：

```bash
git tag v2.0.1 && git push origin v2.0.1
```

需要在新仓库设置两个 Secret：`MP_PRIVATE_KEY`（mp 平台 → 开发设置 → 小程序代码上传 → 生成密钥，整段内容）和 `MP_VERSION` 可省略（默认取 tag 名）。手动上传：

```bash
MP_PRIVATE_KEY_PATH=./private.<appid>.key npm run upload -- --v 2.0.1 --desc "首页瀑布流"
```

---

## 5. 上线前验收清单

- [ ] 首页：两列瀑布流正常分列，上滑搜索栏收进胶囊行，下滑展开
- [ ] 筛选（校区/花色/状态）、排序 6 档、搜索、领养浮标、公告弹窗
- [ ] 详情页：相册翻页、便利贴、点赞、关注、分享海报
- [ ] 上传照片 → 审核通过 → 首页封面更新（≤ 5 分钟，由 timeTrigger 压缩）
- [ ] 我的 → 部署指引：三项全绿
- [ ] 体验版在 iOS / Android 各测一台，重点看 tabBar 安全区与图片懒加载

## 6. 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 首页卡片封面全是占位图 | `wx.getImageInfo` 读不到 COS 图 → 检查 downloadFile 合法域名、`app_secret` 是否正确 |
| 卡片高度先高后矮 | 正常：先按 4:5 占位，量到真实比例后就地修正，不会跨列跳动 |
| 照片上传后 403 | 临时密钥过期（2h），重新进入小程序会自动刷新 |
| 体验版白屏 | 主包超 2 MB → 删 `images/demo/`，确认 `miniprogram_npm` 已构建 |

---

## 7. 目录索引（本次改动）

| 路径 | 说明 |
|---|---|
| `miniprogram/app.wxss` | 全站设计 token（颜色 / 圆角 / 阴影），60+ 页面自动换肤 |
| `miniprogram/pages/genealogy/genealogy.*` | 首页：小红书式双列瀑布流 |
| `miniprogram/custom-tab-bar/` | 磨砂 tabBar，图标重绘为橘猫橘 |
| `miniprogram/pages/genealogy/detailCat/detailCat.wxss` | 详情页顶部晚霞渐变 + 大圆角封面 |
| `miniprogram/utils/demo.js` + `images/demo/` | 成大离线 Demo 数据 |
| `design/preview.html` | 浏览器预览（设计稿） |
| `deploy/`、`.github/workflows/release.yml` | 打包云函数 / CI 上传 |
| `docs/AI-AGENT-PLAN.md` | 微信「小程序 AI（小微）」接入调研与规划 |
