# 成大猫谱 · Chengdu University Cat Archive

成都大学校园猫咪开源档案小程序 —— fork 自 [sysucats/zhongdamaopu（中大猫谱）](https://github.com/sysucats/zhongdamaopu)，MPL-2.0。

> **仓库状态（2026-12-01）**：文档层已上传；代码层（`miniprogram/`、`functionsEMAS/` 等，含 240 张图片资源）因为 GitHub API 不能写二进制，待一次性 `git push` 补全，见文末「代码同步」。

**这一版做了什么**

- 🎨 全站设计系统 v2：暖纸白 + 橘猫橘，所有颜色 / 圆角 / 阴影收敛到 `miniprogram/app.wxss` 的 CSS 变量，60+ 页面自动换肤
- 📌 首页重做为**小红书式双列瀑布流**：一只猫 = 一张 note，封面按真实比例定高，两列按累计高度自动平衡；图上只保留「新照片 / 寻找领养中 / 照片数」三枚胶囊
- 🧭 磨砂玻璃 tabBar、胶囊搜索栏、折叠导航栏、晚霞渐变详情页头图
- 🔌 **数据接口零改动**：`utils/*`、`functionsEMAS/*`、EMAS 集合结构与上游完全一致，上游的功能更新可以直接合并
- 🐱 离线 Demo 模式：内置 10 只成大猫咪 + 本地实拍风图片，不接后端也能完整预览
- 🚀 部署套件：`DEPLOY.md` 分步指引、云函数一键打包、GitHub Actions 打 tag 自动上传
- 🤖 微信「小程序 AI 开发模式」接入规划：`docs/AI-AGENT-PLAN.md`

## 快速开始

```bash
git clone https://github.com/userAlex110/chengdu-maopu.git && cd chengdu-maopu
# 微信开发者工具 → 导入项目 → 选这个目录（appid 暂为 touristappid，可直接打开）
# 不装 npm 包会自动进入离线 Demo 模式；接后端见 DEPLOY.md
```

| 想做什么 | 看哪里 |
|---|---|
| 把后端跑起来、上线体验版 | [`DEPLOY.md`](DEPLOY.md) |
| 接入微信「小微」小程序 AI | [`docs/AI-AGENT-PLAN.md`](docs/AI-AGENT-PLAN.md) |
| 改配色 / 圆角 / 阴影 | `miniprogram/app.wxss` 顶部 `page {}` 里的变量 |
| 改首页卡片 | `miniprogram/pages/genealogy/genealogy.{wxml,wxss,js}`（瀑布流常量在 js 顶部） |
| 改 Demo 数据 | `miniprogram/utils/demo.js` + `miniprogram/images/demo/` |
| 在电脑上看设计稿 | `design/preview.html`（浏览器直接打开） |
| 打包云函数 | `npm run pack:functions` |
| CI 上传 | 推送 tag，如 `git tag v2.0.1 && git push origin v2.0.1` |

## 目录

```
miniprogram/      小程序前端
  app.wxss        设计 token
  pages/          页面（genealogy = 首页瀑布流 / detailCat = 详情）
  components/     公共组件
  utils/          数据层（保持上游接口） + demo.js 离线 Mock
  images/demo/    Demo 猫图（上线前可删）
functionsEMAS/    阿里云 EMAS 云函数（unionOp / timeTrigger）
initDatabase/     数据库初始数据（上游格式）
initStorage/      系统图片（上传到你的 COS）
policies/         数据库权限策略
deploy/           打包 / 上传脚本
design/           设计预览与截图
docs/             规划文档（AI 接入等）
DEPLOY.md         部署方案
README.upstream.md 上游 README（数据库结构、后台、识猫等细节）
```

## 与上游的差异

| 文件 | 改动 |
|---|---|
| `app.wxss` | 重写 token；`--color-text-onPrimary` 改为白字 |
| `pages/genealogy/*` | 瀑布流视图层 + 列高账本；去掉「点卡片展开」交互，改为直接进详情 |
| `custom-tab-bar/*` | 磨砂底栏；`关于` → `我的`；active 图标重绘为橘色 |
| `pages/genealogy/detailCat/detailCat.wxss` | 顶部大圆渐变、封面圆角 + 投影、名字加粗 |
| `pages/map/map.js` | 地图 callout / canvas 主题色同步 |
| `config.js` `app.json` `project.config.json` | 成大品牌、十陵校区坐标、packOptions 排除非运行文件 |
| `utils/demo.js` | 成大 Demo 数据；Mock 支持 `$or/$regex/$exists` |
| `pages/debug/deployTip/deployConfig.js` | 初始校区 / 区域 / 每页条数 |

其余页面、组件、云函数、数据接口**未改动**。

## 代码同步

完整工程（含历史提交与图片资源）在本机以 git 管理，补全方式任选其一：

1. **有 GitHub Token**：在装了这份工程的电脑上
   ```bash
   cd chengdu-maopu
   git remote add origin https://github.com/userAlex110/chengdu-maopu.git
   git push -u origin main --force   # 用完整工程覆盖当前仅含文档的 main
   ```
2. **没有 Token**：解压完整工程 zip，同上执行 `git remote add` + `git push --force`。

补全后删除本节。

## 贡献 & 致谢

上游中大猫谱由 Zing22、Jazon、Junius、yw、Lauzeyu、Smileye-v、xuannfx、LightHouse-1024、wloop98 等开发者维护，感谢他们把整套校园猫档案系统开源。成大版本欢迎成都大学的同学一起维护 —— 设计、前端、猫咪资料整理都需要人。

## License

MPL-2.0，与上游一致。使用本项目请保留对「中大猫谱」的署名。
