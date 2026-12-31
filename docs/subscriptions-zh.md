# Cabin Windows 订阅版

[下载 v0.20.0 安装包](https://github.com/syj819/Cabin/releases/tag/v0.20.0) · [图文指南](../README.md)

基于上游 Cabin v0.19.3，增加 Clash YAML 订阅、SSR 节点和家宽 VLESS 前置代理选择。

## 从源码启动

安装 Node.js 24 和 Git。从准备存放项目的目录执行。已有本仓库源码时可从第三行开始。

```powershell
git clone https://github.com/syj819/Cabin.git
cd Cabin
npm.cmd ci
npm.cmd run prepare:singbox
npm.cmd run build
.\Start-Cabin.cmd
```

以后可双击 `Start-Cabin.cmd` 启动。更新源码后重新构建，依赖变化时先运行 `git clone https://github.com/syj819/Cabin.git
cd Cabin
npm.cmd ci`。

SSR 和带家宽前置组的 VLESS 需要 Mihomo。在「订阅」页面点击「安装 Mihomo」即可按需下载并校验 v1.19.35。也可以复用 Clash Verge 安装目录下的 `verge-mihomo.exe`，无需启动 Clash Verge。若安装在其他目录，请将环境变量 `CABIN_MIHOMO_PATH` 指向受信任的 Mihomo 可执行文件绝对路径，随后重启 Cabin。

## 订阅与环境绑定

1. 在「订阅」输入名称和地址，点击「添加并下载」。输入时地址可见，保存时由系统密钥库加密。
2. 在新建或编辑浏览器环境时，从代理列表选择带订阅名称前缀的节点。
3. 在「订阅」点击「更新」，或在浏览器环境页选择「更新订阅节点」。原地址失效时可用「更换链接」。
4. 展开跳过原因查看明细。停止占用节点的环境和代理服务后可重试。

只读取 YAML 节点和家宽前置选择所需的组成员，忽略分流规则。支持 YAML 内的 SSR 节点，未实现独立 SSR Base64 订阅。引用「家宽前置代理」选择组的 VLESS 默认无前置，也可指定同组内独立的 Trojan 或 SSR 节点。无前置时仍经 VLESS 出口。

刷新按订阅内的节点名称匹配，保留同名节点 ID。节点改名、从上游消失或取消订阅后，本地旧节点仍保留，可在「代理」中确认绑定关系后自行删除。校验通过仅表示内核接受配置，实际可用性需通过出口检测确认。

## 安装包校验

下载同一版本的安装包和 SHA256SUMS.txt，在下载目录运行以下命令。核对两行哈希值一致后再安装。

```powershell
(Get-FileHash .\Cabin-Setup-0.20.0-x64.exe -Algorithm SHA256).Hash
Get-Content .\SHA256SUMS.txt
```

## 验证

```powershell
npm.cmd run check
npm.cmd run lint
npm.cmd test
```

订阅地址、节点凭据、浏览器用户目录和构建产物均不应提交到仓库。
