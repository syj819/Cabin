# Cabin 订阅版 · v0.21.0

**Windows x64**　[下载安装包](https://github.com/syj819/Cabin/releases/download/v0.21.0/Cabin-Setup-0.21.0-x64.exe) · [版本说明与校验值](https://github.com/syj819/Cabin/releases/tag/v0.21.0) · [English](README_EN.md)

为每个浏览器环境单独选择浏览器内核和代理节点。粘贴一次 Clash YAML 订阅地址，就可以在新建环境时选择节点，以后直接在环境页更新。

![环境页显示当前环境、绑定的代理和更新订阅节点按钮](docs/images/profiles-zh.png)

## 第一次安装

1. 下载并运行 **Cabin-Setup-0.21.0-x64.exe**。这是未签名的 Windows 安装包。请核对仓库来源和 [SHA-256](https://github.com/syj819/Cabin/releases/download/v0.21.0/SHA256SUMS.txt)。下载页中的 Source code 是开发用源码。
2. 首次启动时确认数据目录，点击 **安装推荐组件**。也可以选择 **稍后安装**，再到 **设置 → 组件** 按需下载。点击窗口顶部的 **EN** 可切换到中文。
3. 进入左侧 **订阅**。如果要用 SSR 或家宽 VLESS，且页面提示缺少 Mihomo，点击 **安装 Mihomo**。已检测到本机 Clash Verge 内核时会直接复用，无需打开 Clash Verge。

| 想使用的功能 | 需要的组件 |
| --- | --- |
| 标准 Chrome | 本机已安装的 Google Chrome |
| 防关联浏览器 | 在「设置 → 组件」安装 fingerprint-chromium |
| 常规代理节点，例如 Trojan、普通 VLESS | sing-box |
| YAML 中的 SSR 和带家宽前置组的 VLESS | Mihomo |

## 添加订阅

输入 **订阅名称** 和 **订阅地址**，点击 **添加并下载**。地址在输入时明文可见，保存时通过系统密钥库加密。分享截图前请清空输入框。

展开 **本地节点** 查看名称与协议。如果有节点未导入，展开 **跳过原因** 查看明细。下图使用示例数据。

![旧版订阅页示意，当前版本的前置选择已替换为创建链式代理](docs/images/subscriptions-zh.png)

- 支持返回 Clash YAML 的 HTTP 或 HTTPS 链接，文件上限 1 MiB。支持 YAML 里的 SSR 节点，暂不支持独立的 SSR Base64 订阅。
- 在订阅卡片点击 **创建链式代理**，输入名称，选择前置节点和出口节点，再点击 **保存**。也可从「代理」页创建。可以跨订阅选择，也可以组合手动添加的节点。
- 在新建或编辑浏览器环境时，从 **代理** 中选中已保存的链。访问顺序为浏览器 → 前置 → 出口 → 网站。修改链不会改变已绑定的环境。
- 只支持两个不同的独立节点。不能选择直连、另一条链或复杂多出口配置。部分协议组合不兼容，保存时由对应内核校验。旧版已有前置会保留，需先恢复为独立出口才能参与新链。

## 给浏览器环境绑定节点

点击 **配置浏览器环境 → 新建环境**，填写环境名称，选择浏览器。在 **代理** 下拉框里选择带订阅名称的节点，例如 `[Demo] Tokyo 01`，点击 **创建环境**，再在环境列表点击 **启动**。

![新建浏览器环境时选择标准 Chrome 和订阅节点](docs/images/new-profile-zh.png)

## 更新和维护

| 操作 | 在哪里做 |
| --- | --- |
| 更新节点 | **环境 → 更新订阅节点**，选择订阅名。也可在 **订阅** 页点击 **更新** |
| 替换失效的地址 | **订阅 → 更换链接 → 保存并更新**。更新成功后才替换原地址 |
| 停止订阅 | **取消订阅** 会保留已导入的代理和环境绑定 |
| 查看软件版本 | 窗口右下角，或 **设置 → 关于 → 检查更新** |

刷新按订阅内的节点名称匹配。同名节点保留原有环境绑定。正在使用的节点需要先停止对应的环境和代理，再更新。上游改名或移除的节点会保留本地副本，可在 **代理** 页确认绑定关系后清理。配置校验通过并不保证节点可联网。

## 项目说明

本仓库基于 [OliverWalker1122/Cabin v0.19.3](https://github.com/OliverWalker1122/Cabin/tree/v0.19.3) 开发，独立发布 Windows 订阅版。上游安装包不包含本仓库新增的订阅功能。

[源码构建与校验](docs/subscriptions-zh.md) · [自动化与 MCP](docs/automation-zh.md) · [更新日志](CHANGELOG.md) · [反馈问题](https://github.com/syj819/Cabin/issues) · [许可证](LICENSE) · [上游商业许可说明](COMMERCIAL-LICENSE.md)

项目采用 AGPL-3.0-only。Cabin 名称和图标归原权利人所有。sing-box、Mihomo 和 fingerprint-chromium 分别遵循各自上游许可证。Cabin 与 Google LLC 无关联。
