import { memo as _$memo } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { createSignal } from "solid-js";
import { sanitizeDisplayText } from "../../lib/display-sanitize.js";
import { QuotaRpc } from "../../rpc.js";
import { errorToast, quotaCallOptions, rpcErrorMessage } from "../client.js";
import { activateLine, stepLine, stepSelection } from "./option-line.js";
import { OptionRow } from "./settings.js";
import { NoticesView, StatusView } from "./views.js";
/** Plugin's switches (`system`), under their group's title; each saves straight away. */
const SYSTEM_SWITCHES = [
  {
    key: "system.oldCommands",
    group: "命令",
    title: "旧命令名",
    note: "4.x/5.x 的 /tokens_* 命令；/ 列表重启后更新",
  },
  {
    key: "system.settingsMenu",
    group: "命令",
    title: "设置菜单",
    note: "仅 TUI；「旧」使用旧的布局与颜色页签",
  },
  {
    key: "system.exportFile",
    group: "供其他工具使用",
    title: "配额文件（JSON）",
    note: "供状态栏与脚本使用；opencode-quota CLI 两者皆可",
  },
  {
    key: "system.telemetry",
    group: "供其他工具使用",
    title: "OpenTelemetry 指标",
  },
];
export function createPluginTab(api, settings, copy) {
  const [selected, setSelected] = createSignal("");
  const [notices, setNotices] = createSignal({
    state: "loading",
  });
  const [status, setStatus] = createSignal({
    state: "loading",
  });
  /** Numbers the notice and status requests; only the newest one's answer shows. */
  let noticeRequest = 0;
  let statusRequest = 0;
  /** Plugin switches whose save is not back yet; another flip of the same one is ignored. */
  const savingSwitches = new Set();
  // The RPC client is made per call, so nothing reaches OpenCode during plugin setup.
  const rpc = () => api.client.rpc(QuotaRpc);
  const options = () => quotaCallOptions(api);
  async function loadNotices() {
    const request = ++noticeRequest;
    setNotices({
      state: "loading",
    });
    try {
      const board = await rpc().noticeList({}, options());
      if (request === noticeRequest)
        setNotices({
          state: "ready",
          board,
        });
    } catch (error) {
      if (request !== noticeRequest) return;
      setNotices({
        state: "failed",
        message: sanitizeDisplayText(rpcErrorMessage(error)),
      });
    }
  }
  async function loadStatus(sessionID) {
    const request = ++statusRequest;
    setStatus({
      state: "loading",
    });
    try {
      const output = await rpc().status(
        sessionID
          ? {
              sessionID,
            }
          : {},
        options(),
      );
      if (request === statusRequest)
        setStatus({
          state: "ready",
          text: output.text,
        });
    } catch (error) {
      if (request !== statusRequest) return;
      setStatus({
        state: "failed",
        message: sanitizeDisplayText(rpcErrorMessage(error)),
      });
    }
  }
  async function flipSwitch(key) {
    if (savingSwitches.has(key)) return;
    savingSwitches.add(key);
    try {
      await settings.saveSwitch(key);
    } catch (error) {
      api.ui.toast.show(errorToast(error));
    } finally {
      savingSwitches.delete(key);
    }
  }
  function copyReport() {
    const report = status();
    if (report.state !== "ready") return;
    copy(report.text, "状态报告", {
      copied: "已复制。",
      failed: "无法复制；请手动选择文本。",
    });
  }
  /**
   * The lines that ↑↓ can select, under the notices: the switches (‹ on ›) once the saved
   * settings arrived, then Copy (▸) above the status report.
   */
  function lines() {
    const copyLine = {
      id: "copy",
      group: "状态报告",
      title: "复制报告",
      value: () => "复制",
      run: copyReport,
      note: () => "用于 GitHub issue",
    };
    const switches = SYSTEM_SWITCHES.flatMap(({ key, group, title, note }, index) => {
      const value = settings.savedSwitch(key);
      if (value === undefined) return [];
      return [
        {
          id: key,
          ...(group !== SYSTEM_SWITCHES[index - 1]?.group
            ? {
                group,
              }
            : {}),
          title,
          value: () => value,
          cycle: () => void flipSwitch(key),
          ...(note
            ? {
                note: () => note,
              }
            : {}),
        },
      ];
    });
    return [...switches, copyLine];
  }
  const selectedLine = () => lines().find((line) => line.id === selected());
  return {
    /**
     * The tab shows: the notices and the status report are asked again, and the saved settings
     * read, so the switches show even if a snapshot is late. Copy is selected, so enter copies.
     */
    show(sessionID) {
      void loadNotices();
      void loadStatus(sessionID);
      settings.loadSaved().catch(() => {});
      setSelected("copy");
    },
    switches: () => lines().filter((line) => line.id !== "copy"),
    selected,
    selectSwitch(id) {
      setSelected(id);
    },
    /** ↑↓: the next line; false past the first or last one, where the window scrolls. */
    select(delta) {
      const ids = lines().map((line) => line.id);
      const next = stepSelection(ids.length, ids.indexOf(selected()), delta);
      if (next === undefined) return false;
      setSelected(ids[next]);
      return true;
    },
    /** Space or enter. */
    activate() {
      const line = selectedLine();
      if (line) activateLine(line);
    },
    /** ←/→. */
    step(delta) {
      const line = selectedLine();
      if (line) stepLine(line, delta);
    },
    View(props) {
      return [
        _$createComponent(NoticesView, {
          get theme() {
            return api.theme;
          },
          get report() {
            return notices();
          },
        }),
        _$memo(() =>
          lines().map((line) =>
            _$createComponent(OptionRow, {
              line: line,
              get theme() {
                return api.theme;
              },
              get active() {
                return selected() === line.id;
              },
              get click() {
                return settings.click;
              },
              press: () => setSelected(line.id),
              use: () => activateLine(line),
              get valueWidth() {
                return _$memo(() => !!line.cycle)() ? Math.max(3, line.value().length) : 9;
              },
              get width() {
                return props.width;
              },
            }),
          ),
        ),
        _$createComponent(StatusView, {
          get theme() {
            return api.theme;
          },
          get report() {
            return status();
          },
          get width() {
            return props.width;
          },
        }),
      ];
    },
  };
}
