/** @jsxImportSource @opentui/solid */
/** The Customize tab. The same actions drive mouse and keyboard edits of the window's draft. */
import type { ScrollBoxRenderable } from "@opentui/core";
import type { JSX } from "@opentui/solid";
import type { QuotaSnapshot } from "../../core/types.js";
import type { DisplayStore, SettingsTab } from "../display.js";
import { type Typed } from "./option-line.js";
import { type SettingsPage } from "./settings-page.js";
import type { WindowHost } from "./shell.js";
import { type Interaction, type Studio } from "./studio-model.js";
export declare function createStudio(props: {
  api: WindowHost;
  display: DisplayStore;
  studio: () => Studio;
  update: (studio: Studio) => void;
  mode: () => Interaction;
  enter: (mode: Interaction) => void;
  selected: () => string;
  select: (id: string) => void;
  page: (tab: SettingsTab) => SettingsPage;
  snapshot: () => QuotaSnapshot | undefined;
  scroll: () => ScrollBoxRenderable | undefined;
  width: () => number;
  measured: () => {
    sidebar: number;
    statusLine: number;
    above: number;
  };
  now: () => number;
  testToast: () => void;
  commands: () => JSX.Element;
  double: (id: string) => boolean;
  type: (id: string, typed: Typed) => void;
  input: (width: number, placeholder: string) => JSX.Element;
}): {
  View: () => JSX.Element;
  step: (delta: number) => void;
  move: (delta: number) => void;
  remove: () => void;
  type: (id?: string) => void;
  activate: () => void;
  sideways: (delta: number) => void;
};
