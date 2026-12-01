# 成大猫谱 × 微信「小程序 AI」接入调研与规划

> 调研日期：2026-12-01。依据微信开放文档（最后更新 2026-11-13 / 11-27），全部为官方公开信息；beta 阶段接口会变，动手前以文档为准。

## 一、微信官方给 AI 开的两扇门

| 能力 | 面向谁 | 做什么 | 状态 / 版本 | 文档 |
|---|---|---|---|---|
| **A. 小程序 AI 开发模式（SKILL / 小程序 MCP）** | 小程序的用户（C 端） | 微信内置 AI 助手「小微」在聊天里直接调用你小程序的能力，并把结果接力到你的页面 | beta；iOS 8.0.75+，基础库 3.16.2+，开发者工具 Nightly ≥ 2.02.2607032；官方注明「内测阶段相关代码不建议合入正式版」 | [能力介绍](https://developers.weixin.qq.com/miniprogram/dev/ai/guide.html) · [接入方式](https://developers.weixin.qq.com/miniprogram/dev/ai/integration) |
| **B. 开发者工具 Skills（`wechatide` MCP）** | 开发者 / 编程 Agent（豆包、Claude Code 等） | 让 Agent 在开发者工具里打开项目、编译、操作模拟器、读日志、预览上传 | 已可用；Nightly Electron Build ≥ 2.02.2607032 | [工具 Skills](https://developers.weixin.qq.com/miniprogram/dev/devtools/Skills.html) |
| C. 云开发 Agent `wx.cloud.extend.AI` | 小程序内自建对话 | 在小程序页面里嵌一个 Agent 对话 | 需开通**微信云开发**；本项目用阿里云 EMAS，不直接适用 | [Agent 接入](https://developers.weixin.qq.com/miniprogram/dev/wxcloudservice/wxcloud/guide/extensions/extend/ai/agent.html) |

你说的「微信官方提供的测试接口」就是 **A**。它的本质不是让外部 Agent 操作小程序，而是反过来——**小程序把自己的功能封装成 SKILL，微信的 Agent 来调用**。与标准 MCP 的区别：不需要起服务，能力在微信客户端的独立 JS 环境里执行。

## 二、A 的运行机制（决定我们能做什么）

```
用户在「小微」里说话 / 发图
   → 小微按 SKILL.md + mcp.json 推理，选中某个原子接口
   → 在微信客户端的独立 JS 环境执行（可用 wx.request / wx.cloud / storage 共享登录态；单次调用链 300s）
   → 返回 { isError, content, structuredContent, handoff?, apiCalls? }
   → 小微总结成文字回复 +「#小程序：成大猫谱/火锅」蓝链 + 账号卡片
   → 用户点卡片进小程序页面，页面用 wx.onAgentHandoff 拿到 payload 接着流程
```

工程约束：
- SKILL 必须放在 **独立分包**（`subPackages[].independent: true`），全局开 `lazyCodeLoading: "requiredComponents"`
- `app.json` 新增 `agent.skills[]`（最多 30 个）、`agent.instruction`（AGENTS.md ≤ 10KB 全局提示词）、`agent.pageMetadata`（服务直达账号卡片）
- 每个 SKILL = `SKILL.md`（≤16KB）+ `mcp.json`（≤24KB，不含 outputSchema）+ `index.js`（`wx.modelContext.createSkill(path).registerAPI(name, handler)`）+ `apis/`
- `inputSchema` 里字段标 `"format": "image" | "file"` 就能接收用户在小微里发的图片/文件 —— 这是识别猫的入口
- `outputSchema` 里字段标 `"format": "page-link"` + `x-link-text-field` 就能在回复正文里生成可点的页面蓝链
- 知识库：公众平台 → 基础功能 → AI 能力 → 知识库，传 PDF/DOC/MD/XLSX，≤10 个文件、单个 ≤10MB，审核通过后生效（目前只在开发版/体验版开放）
- 隐私授权卡片 `wx.requestAgentPrivacyAuthorization`，用户原文透传 `_meta.context.query`（基础库 3.17.5+）

## 三、对成大猫谱最有价值的功能（按性价比排序）

### 1. 拍照问猫（杀手级，优先做）
用户在小微里发一张校园猫照片 → 原子接口 `recognizeCat({ image: "format:image" })` → 把图片传到识猫服务（工程里已有 `recognize` 流程与 `secretKey` 配置）→ 返回 `{ name, colour, area, confidence, pagePath }`，`pagePath` 指向 `detailCat?cat_id=`，正文出现「#小程序：成大猫谱/火锅」蓝链；同时 `handoff` 把识别结果带进详情页。
- 数据通道：识猫是 HTTP 调用，`wx.request` 直连，**不依赖 EMAS SDK**，是所有功能里最容易落地的。
- 风险：识猫服务的准确率与费用；用户得先知道小微能干这个。

### 2. 找猫 / 筛选（高频查询）
「图书馆附近有哪些橘猫在找领养」→ `searchCats({ area?, colour?, adopt?, keyword? })` → 返回带 `page-link` 的猫列表。
- 数据通道是核心问题：原子接口跑在独立 JS 环境，**工程里的 EMAS SDK（`@alicloud/mpserverless-sdk`）大概率不能在那里初始化**。两条路：
  - **BFF 路线**：起一个极薄的 HTTP 接口（云函数 HTTP 触发 / Cloudflare Worker / Vercel），原子接口用 `wx.request` 打它，它去读 EMAS。改动最小，但多一跳、多一份凭据。
  - **迁云开发**：把后端迁到微信云开发，原子接口直接 `wx.cloud.callFunction` + 云数据库，和小微、知识库、Agent 同栈。官方路线最顺，但要重写 `utils/cloudApi.js`、`dbHelper.js` 和 32 个云函数 handler，工作量约一周。
- 建议：先 BFF 验证需求，有真实用户再决定迁不迁。

### 3. 猫猫知识库（零代码）
把 `science` 集合的科普（TNR、喂什么、怎么撸猫、领养要求）+ 成大救助队 FAQ 导出成 MD 上传。小微在所有 SKILL 都不匹配时会兜底查知识库。成本几乎为零，先做。

### 4. 提交线索 / 便利贴（需要审核）
「三教门口有只受伤的橘猫」→ `reportCat({ location, description, photo? })` → 写入 `feedback` 集合走管理员审核；`postComment` 写便利贴要走现有 `commentCheck`。
- 现实问题：Agent 生成内容绕过了表单的结构约束，垃圾信息风险比表单高，必须保留人工审核；写操作同样卡在第二节的数据通道问题上。

### 5. 服务直达（零代码）
`agent.pageMetadata` 给喵地图、榜单、领养页配元数据，小微在合适时机推账号卡片（场景值 1435/1436）。顺手做。

## 四、B 对我们自己开发的价值（被低估）

现在最大的瓶颈是：**没有人能在本地编译 WXML 做视觉验收**（本次改版只做了语法/标签配对检查 + 浏览器 HTML 预览）。`wechatide mcp --token` 让编程 Agent 直接：打开项目 → 编译 → 操作模拟器 → 读日志 → 截图 → 预览/上传。

这意味着考完研后可以把开发流程变成：我改 WXML/WXSS → Agent 调开发者工具编译 → 模拟器截图 → 我看图改 → 循环。相当于给了一个能跑真机的 CI，比任何 HTML 预览都准。**这件事零风险，应该排在所有 C 端 AI 功能之前。**

## 五、理性评估

| 维度 | 判断 |
|---|---|
| 时机 | 小微处于内测，iOS 先行，Android 与正式版开放时间未知；校园用户里能用小微的比例目前不可测 |
| 投入 | SKILL 本身不重（一个 SKILL 100~200 行），重的是数据通道（BFF 或迁云开发） |
| 收益 | 「拍照问猫」是唯一能让不装小程序的人也触达成大猫谱的入口，有传播价值；查询/知识库是锦上添花 |
| 风险 | beta 接口会变；写操作要过审核；识猫服务费用；不要把正式版押在 A 上 |
| 建议 | 考完研后按 **B（DevTools MCP）→ 知识库 + 服务直达 → 拍照问猫 → BFF + 找猫** 的顺序，每步都能独立上线；迁云开发等有真实用户再议 |

## 六、动手时的最小骨架（备用）

```
miniprogram/
  agentSkills/                 ← 独立分包
    catSkill/
      SKILL.md                 什么时候调哪个接口、回复风格、禁区
      mcp.json                 searchCats / recognizeCat 的 inputSchema / outputSchema(page-link)
      index.js                 wx.modelContext.createSkill('/agentSkills/catSkill').registerAPI(...)
      apis/searchCats.js       wx.request → BFF
      apis/recognizeCat.js     wx.uploadFile → 识猫服务
  AGENTS.md                    全局提示词：成大猫谱是什么、10 只猫的简介、引导语
app.json
  "lazyCodeLoading": "requiredComponents"
  "agent": { "skills": [...], "instruction": "AGENTS.md", "pageMetadata": "agentSkills/page-meta.json" }
pages/genealogy/detailCat/detailCat.js
  onLoad 中读 getApp().globalData.agentHandoffs[pageId] 做接力
```

## 参考

- 小程序 AI 开发模式 · 能力介绍：https://developers.weixin.qq.com/miniprogram/dev/ai/guide.html
- 小程序 AI 开发模式 · 接入方式：https://developers.weixin.qq.com/miniprogram/dev/ai/integration
- 开发者工具 Skills：https://developers.weixin.qq.com/miniprogram/dev/devtools/Skills.html
- 云开发 Agent 接入：https://developers.weixin.qq.com/miniprogram/dev/wxcloudservice/wxcloud/guide/extensions/extend/ai/agent.html
- 基于云开发构建小程序 Skill（mcp.json 写法示例）：https://developers.weixin.qq.com/minigame/dev/wxcloud/Skills.html
