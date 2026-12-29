import type { JSX } from "@opentui/solid";
import type { OptionLine } from "./option-line.js";
import type { WindowTheme } from "./shell.js";
import type { Interaction } from "./studio-model.js";
export type Action = {
  id: string;
  label: string;
  active?: boolean;
  muted?: boolean;
  option?: OptionLine;
  value?: string;
  toggle?: boolean;
  choices?: Action[];
  run?: () => void;
  cycle?: (delta: number) => void;
};
export declare function studioButtons(props: {
  theme: () => WindowTheme;
  selected: () => string;
  select: (id: string) => void;
  mode: () => Interaction;
  ready: () => boolean;
  clickAllowed: () => boolean;
  action: (id: string, delta?: number) => void;
  type: (id: string) => void;
  double: (id: string) => boolean;
  input: (width: number, placeholder: string) => JSX.Element;
  width: () => number;
}): {
  Links: (input: { actions: Action[]; separator?: string }) => any;
  Fields: (input: { actions: Action[]; compact?: boolean }) => any;
};
