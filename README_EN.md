# Cabin Subscription Edition · v0.21.0

**Windows x64** · [Download the installer](https://github.com/syj819/Cabin/releases/download/v0.21.0/Cabin-Setup-0.21.0-x64.exe) · [Release notes and checksums](https://github.com/syj819/Cabin/releases/tag/v0.21.0) · [简体中文](README.md)

Use a separate browser and proxy for each profile. Add a Clash YAML feed once, then select its nodes in **New Profile** and refresh them from the profile list.

![Profiles with a subscription proxy and the refresh button](docs/images/profiles-en.png)

## Install

1. Download **Cabin-Setup-0.21.0-x64.exe** from this repository. The installer is unsigned. Compare its SHA-256 with the published checksum before running it.
2. Choose a data folder. Select **Install Recommended Components** or **Install Later**. Under **Settings → Components**, install sing-box for standard proxies and fingerprint-chromium for the privacy browser. Standard Chrome uses the Chrome installation on this PC.
3. For SSR or residential VLESS, open **Subscriptions** and click **Install Mihomo** if prompted. Cabin can also reuse the core installed with Clash Verge.

## Add a feed and bind a node

Enter a name and a trusted HTTP or HTTPS subscription URL, then choose **Add and download**. URLs are visible while typing and encrypted when saved. Expand **Local nodes** to check the imported protocols. Expand any skipped groups to see the reasons.

![Subscriptions with two SSR nodes and a residential VLESS node](docs/images/subscriptions-en.png)

Select **Open profiles → New Profile**. Enter the profile name, choose the browser, then select a proxy such as `[Demo] Tokyo 01`. Click **Create**, then **Launch**.

- Use **Refresh subscriptions** in Profiles or **Refresh** in Subscriptions. **Change URL** replaces the URL after a successful refresh.
- Refresh matches names within a feed. Stop active proxies and their profiles before refreshing changed nodes. Unsubscribing keeps local proxies and their bindings.
- Feeds must return Clash YAML up to 1 MiB. Routing rules are ignored. SSR nodes in YAML are supported. Standalone Base64 SSR feeds are not supported.
- Select **Create Proxy Chain** in a subscription or **New Proxy Chain** in Proxies. Name it and choose two different standalone nodes in entry → exit order. Select the chain in the profile’s proxy settings. Existing routes are retained. Restore a legacy exit to standalone mode before using it in a new chain.

Find the version at the bottom right or under **Settings → About**. This Windows edition is based on [Cabin v0.19.3](https://github.com/OliverWalker1122/Cabin/tree/v0.19.3).

## Build from source

Use Git and Node.js 24 on Windows x64.

```powershell
git clone https://github.com/syj819/Cabin.git
cd Cabin
npm.cmd ci
npm.cmd run prepare:singbox
npm.cmd run build
.\Start-Cabin.cmd
```

[Automation and MCP](docs/automation-en.md) · [Changelog](CHANGELOG.md) · [License](LICENSE) · [Upstream licensing](COMMERCIAL-LICENSE.md) · [Issues](https://github.com/syj819/Cabin/issues)

AGPL-3.0-only. The Cabin name and logo belong to their respective owners. Optional components retain their upstream licenses. Cabin is independent of Google LLC.
