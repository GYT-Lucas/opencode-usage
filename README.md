# OpenCode 用量统计（@gyt-lucas/opencode-usage）

> [!NOTE]
> 本插件是 [@slkiser/opencode-quota](https://github.com/slkiser/opencode-quota) 与
> [opencode-usage-insights](https://github.com/hugobatista/opencode-usage-insights) 的合并中文版：
> 保留前者的配额查询与展示能力，并入后者的用量记录与统计，全部界面文案为简体中文。

<p align="center">
  <a href="https://github.com/slkiser/opencode-quota">
    <picture>
      <source srcset="https://shawnkiser.com/opencode-quota/opencode-quota-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset="https://shawnkiser.com/opencode-quota/opencode-quota-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src="https://shawnkiser.com/opencode-quota/opencode-quota-logo-light.svg" alt="OpenCode Quota logo">
    </picture>
  </a>
</p>
<p align="center">在 OpenCode TUI、CLI、Web 与桌面端统一查看配额、用量与成本。</p>
<p align="center">
  <a href="https://www.npmjs.com/package/@slkiser/opencode-quota"><img alt="npm" src="https://img.shields.io/npm/v/%40slkiser%2Fopencode-quota?style=flat-square" /></a>
  <a href="https://www.npmjs.com/package/@slkiser/opencode-quota"><img alt="npm downloads" src="https://img.shields.io/npm/dm/%40slkiser%2Fopencode-quota?style=flat-square" /></a>
  <a href="https://github.com/slkiser/opencode-quota/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/slkiser/opencode-quota/ci.yml?style=flat-square&branch=main&label=CI" /></a>
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square" /></a>
</p>

<p align="center">
  <a href="https://github.com/slkiser/opencode-quota"><img src="https://shawnkiser.com/opencode-quota/opencode-quota-hero.webp" alt="OpenCode 中的 OpenCode Quota：侧栏、配额窗口的用量与限额页，以及其设置" /></a>
</p>

---

## 安装

```bash
opencode plugin add @gyt-lucas/opencode-usage
```

重启 OpenCode，输入 `/quota` 查看你的限额。在 TUI 中，点击标签页或按 `Tab` 切换视图，按 `Esc` 关闭。

> [!IMPORTANT]
> **OpenCode 2.x（`2.0.28+`）** 使用 v6（`@latest`）。终端命令还需要 Node.js `22.13+` 或 `23.4+`。
>
> **OpenCode 1.x** 需要 v4。请改用 `npx @slkiser/opencode-quota@4 init`。参见 [OpenCode 1 README](https://github.com/slkiser/opencode-quota/blob/release/4.x/README.md)。

<details>
<summary>使用 <code>opencode.json</code> 手动安装</summary>

把插件加入 `opencode.json` 或 `opencode.jsonc`，保留已有的插件。想对所有项目生效用 `~/.config/opencode`，只想对单个项目生效就放在该项目文件夹里。

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["@gyt-lucas/opencode-usage"],
}
```

一个条目会同时加载服务端和 TUI。

</details>

## 功能一览

- **TUI** — 侧栏面板、消息框下方或上方的状态行、通知，以及 `/quota` 窗口。
- **桌面端**（实验性，OpenCode `2.6.0+`）— 在侧栏、标题栏、输入框、底部横条和通知中跟踪限额；在桌面端查看每日用量并编辑设置。
- **Web** — `/quota`、`/quota_usage` 和 `/quota_status` 以聊天消息形式输出报告，AI 不会看到它们。
- **终端** — 即使 OpenCode 已关闭也能查询配额。

面向脚本和状态栏，插件还提供 [JSON 输出、导出文件与指标](docs/readme/external-integration.md)。

## 命令

| 命令 | TUI 窗口标签页 | 桌面端与 Web 聊天报告 |
| --- | --- | --- |
| `/quota` | 限额 | 限额与最近 7 天用量 |
| `/quota_usage [range]` | 用量 | Token 用量与 API 成本 |
| `/quota_status` | 插件 | 登录、服务商、定价与安装提示 |
| `/quota_settings` | 设置 | 仅 TUI |

**桌面端** — 在命令面板打开 **Quota** 查看**限额**，或打开 **Quota Usage** 查看**成本**。可切换到 **Tokens**，按服务商、时间范围或会话筛选，并选择模型查看明细。<br>
**Web** — 仅输出聊天报告。桌面端与 Web 中，斜杠命令输出报告都不会触发 AI 回复。

**用量时间范围** — `today`（默认）、`24h`、`7d`、`30d`、`90d`、`all`、`session`（含子代理）或 `between YYYY-MM-DD YYYY-MM-DD`。

用量历史优先使用你项目里配置的 OpenCode 价格。参见[定价覆盖与已接入服务商的价格](docs/readme/configuration.md)。

### 终端

无论 OpenCode 是否打开：

```bash
npx @gyt-lucas/opencode-usage@latest show
npx @gyt-lucas/opencode-usage@latest status
```

`show` 显示配额；`status` 检查安装状态。两者都支持 `--provider <id>` 和 `--json`；`show --json` 还支持 `--threshold <pct>` 用于低配额告警。

参见[终端命令的差异](docs/readme/troubleshooting.md#terminal-commands)。

## 设置

在 TUI 中打开 `/quota_settings`，或在 Rune 桌面端打开 **Settings → Quota**（**Quota Settings**），即可在 1:1 预览中自定义侧栏（Sidebar）、折叠面板（Collapsed）、状态行（Status line）与通知（Toast）。可拖拽侧栏的服务商、行与分隔符，实时调整颜色，并模拟警告、低配额或错误状态。

在 TUI 中选择 **Plugin → Settings menu** 下的 **Classic**，可恢复 **Layout** 和 **Colors** 标签页。

设置保存到 OpenCode 配置文件夹下的 `opencode-quota/settings.jsonc`，并保留你的注释。自定义服务商、Claude CLI 路径或导出路径请直接编辑该文件。

在 `sidebar.providerOrder` 中加入 `"---"` 即可插入分隔符。想要圆角条形，可把 `layout.bar` 从方角 `blocks`（默认）改为 `rounded-blocks` 或 `rounded-shades`。终端需要带圆角字形的 Nerd Font 或 Powerline 补丁字体。[设置、默认值及其在 TUI 与桌面端中的位置](docs/readme/configuration.md)

## 服务商

用 `/connect` 登录后即可看到你的服务商。可在 `/quota_settings` → **服务商** 中逐个开启或关闭。

<details>
<summary>支持 25 个服务商、套餐及安装说明</summary>

<table>
<tr>
<td valign="top">

| 国外服务商 | 套餐 |
| --- | --- |
| [Anthropic (Claude)](docs/readme/providers.md#anthropic-claude)\* | 个人 · 商务 |
| [Claude API](docs/readme/providers.md#claude-api)\* | 个人 · 商务 |
| Command Code | 个人 · 商务 |
| [Cursor](docs/readme/providers.md#cursor)\* | 个人 · 商务 |
| [Gemini CLI](docs/readme/providers.md#gemini-cli)\* | 商务 |
| GitHub Copilot | 个人 · [商务](docs/readme/providers.md#github-copilot)\* |
| [Google AGY](docs/readme/providers.md#google-agy-quick-setup)\* | 个人 · 商务 |
| [Google AGY (ACP)](docs/readme/providers.md#google-agy-acp)\* | 个人 · 商务 |
| Google AI Plan | 个人 |
| Ollama Cloud | 个人 |
| OpenAI | 个人 · 商务 |
| OpenCode Go | 个人 |
| OpenCode Zen | 个人 · 商务 |
| OpenRouter | 个人 · 商务 |
| xAI | 个人 · 商务 |

</td>
<td valign="top">

| 国内服务商 | 套餐 |
| --- | --- |
| [Alibaba Coding Plan](docs/readme/providers.md#alibaba-coding-plan)\* | 个人 |
| [Alibaba Token Plan](docs/readme/providers.md#alibaba-token-plan)\* | 个人 · 商务 |
| DeepSeek | 个人 |
| Kimi Code | 个人 · 商务 |
| Kimi Code (CN) | 个人 · 商务 |
| MiniMax Token Plan | 个人 · 商务 |
| MiniMax Token Plan (CN) | 个人 · 商务 |
| [Xiaomi MiMo](docs/readme/providers.md#xiaomi-mimo)\* | 个人 |
| Z.ai Coding Plan | 个人 · 商务 |
| Zhipu Coding Plan | 个人 · 商务 |

</td>
</tr>
</table>

\* 这些服务商或套餐请按链接中的安装说明操作，其余登录后即可使用。

- **ChatGPT** — 在 OpenCode 中用 Codex 登录。如果你使用 **Sign in with ChatGPT**，请[启用 Codex CLI 配额](docs/readme/providers.md#openai-and-xai)。
- **Gemini** — Gemini CLI 仅支持 Gemini Code Assist Standard 或 Enterprise（组织）账号；个人 Google 账号请使用 Google AGY 或 Google AI Plan。
- **国内商务套餐** — 你只能看到自己 API 密钥的用量。Alibaba Token Plan 会为每个席位显示一行积分。
- **API 密钥** — 插件会使用 OpenCode 或[环境变量](docs/readme/providers.md#api-keys)中的密钥。

[各服务商上报的内容](docs/readme/providers.md#pre-configured-providers)

</details>

### 自定义服务商

可以通过服务商的配额 API 或本地估算来跟踪其他服务商。[让代理帮你添加自定义服务商](docs/readme/providers.md#custom-providers)，然后在 `/quota_settings` → **服务商** 中启用。自定义服务商默认处于停用状态。

### 外部数据源

配套插件、账号轮换器与脚本可以把 JSON 文件放到 `snapshot-v6.json` 旁边的 `sources/` 目录，OpenCode 用量统计会自动展示其中的配额。参见[数据源格式](docs/readme/external-integration.md#publish-quota-from-a-plugin-or-tool)。

## 更新

```bash
opencode plugin update
```

重启 OpenCode。如果你来自 4.x 或 5.x，设置会在首次启动时自动转换。旧的 `/tokens_*` 命令仍然可用。

[更新指南](docs/readme/updating.md)

## 故障排查

运行 `/quota_status` 检查登录、服务商与定价。OpenCode 关闭时，可运行 `npx @gyt-lucas/opencode-usage@latest status`。

| 问题 | 检查方法 |
| --- | --- |
| 服务商缺失 | 在 OpenCode 2 中用 `/connect` 重新登录。 |
| Cursor 或 Google 配套插件 | 在 `opencode.json` 中把它列在 `@gyt-lucas/opencode-usage` **之前**。 |
| 找不到 `claude` 或 `bl` | 检查[服务环境](docs/readme/troubleshooting.md#service-environment)。 |
| `/quota_usage` 为空 | 先启动 OpenCode 并使用一次模型。 |
| 桌面端界面缺失 | 使用 OpenCode `2.6.0+`，并在 **Settings → Extensions → Plugins** 中启用 Quota。Web 没有插件界面。 |

[更多故障排查](docs/readme/troubleshooting.md)

## 参考

[配置](docs/readme/configuration.md) · [服务商](docs/readme/providers.md) · [故障排查](docs/readme/troubleshooting.md) · [外部集成](docs/readme/external-integration.md) · [更新](docs/readme/updating.md)

[OpenCode 文档](https://opencode.ai/docs/) · [OpenCode 配置](https://opencode.ai/docs/config/) · [OpenCode 插件](https://opencode.ai/docs/plugins/) · [OpenCode TUI](https://opencode.ai/docs/tui/) · [models.dev 定价](https://models.dev/) · [Node.js 下载](https://nodejs.org/en/download)

## 贡献者

感谢所有为 OpenCode Quota 做出贡献的人。

<a href="https://github.com/slkiser/opencode-quota/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=slkiser/opencode-quota" />
</a>

## 许可证

MIT。OpenCode Quota 并非 OpenCode 团队开发，与 OpenCode 或上文列出的任何服务商均无隶属关系。
