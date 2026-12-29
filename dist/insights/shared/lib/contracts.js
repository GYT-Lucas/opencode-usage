/**
 * Pure RPC contracts shared by the server, the TUI and the Desktop GUI.
 *
 * These are JSON Schemas, ids, events and TypeScript types only: no host
 * imports. The host-bound `Rpc.define(...)` bindings live in `server/rpc.ts`,
 * `server/settings-rpc.ts` and `server/debug-rpc.ts`; the GUI calls the same ids over
 * `Server.RpcAsync` and `Server.OnEvent`.
 */
import { MAX_HISTORY_WIDTH, MAX_PANEL_WIDTH, MAX_TURNS } from "./limits.js";
import { MAX_LABEL_LENGTH, MAX_QUOTA_NAME_LENGTH } from "./settings.js";
const Tone = {
  type: "string",
  enum: ["base", "muted", "warning", "danger", "accent", "success"],
};
const PanelRowSchema = {
  type: "object",
  properties: {
    kind: {
      type: "string",
      enum: [
        "model",
        "session",
        "conversation",
        "period",
        "provider",
        "turn",
        "prune",
        "wipe",
        "fixedContextRow",
        "recommendation",
        "backfill",
        "vacuum",
        "backfillHost",
      ],
    },
    value: { type: "string", maxLength: 500 },
    variant: { type: "string", maxLength: 2048 },
  },
  required: ["kind", "value"],
  additionalProperties: false,
};
const PanelPartSchema = {
  type: "object",
  properties: {
    text: { type: "string" },
    tone: Tone,
  },
  required: ["text"],
  additionalProperties: false,
};
const PanelLineSchema = {
  type: "object",
  properties: {
    text: { type: "string" },
    tone: Tone,
    parts: { type: "array", items: PanelPartSchema },
    hint: { type: "boolean" },
    row: PanelRowSchema,
    slot: { type: "string", enum: ["fixedContext", "contextGrowth"] },
  },
  required: ["text"],
  additionalProperties: false,
};
const PanelSettingsSchema = {
  type: "object",
  properties: {
    view: {
      type: "string",
      enum: [
        "overview",
        "models",
        "tokens",
        "cache",
        "periods",
        "latency",
        "sessions",
        "turns",
        "db",
        "go",
      ],
    },
    range: { type: "string", enum: ["session", "today", "7d", "30d", "all"] },
    sort: { type: "string", maxLength: 40 },
    sortDesc: { type: "boolean" },
    granularity: { type: "string", enum: ["day", "week", "month"] },
    turnsScope: { type: "string", enum: ["session", "all"] },
    dimension: { type: "string", enum: ["model", "provider", "agent"] },
    modelID: { type: "string", maxLength: 300 },
    providerID: { type: "string", maxLength: 300 },
  },
  required: [
    "view",
    "range",
    "sort",
    "sortDesc",
    "granularity",
    "turnsScope",
    "dimension",
    "modelID",
    "providerID",
  ],
  additionalProperties: false,
};
const FixedContextSampleSchema = {
  type: "object",
  properties: {
    agent: { type: "string" },
    directory: { type: "string" },
    sessionID: { type: "string" },
    steps: { type: "number" },
  },
  required: ["agent", "directory", "sessionID", "steps"],
  additionalProperties: false,
};
const TableSizeSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    rows: { type: "number" },
  },
  required: ["name", "rows"],
  additionalProperties: false,
};
const DbInfoSchema = {
  type: "object",
  properties: {
    path: { type: "string" },
    bytes: { type: "number" },
    walBytes: { type: "number" },
    schemaVersion: { type: "number" },
    tables: { type: "array", items: TableSizeSchema },
    firstAt: { type: "number" },
    lastAt: { type: "number" },
    removable: {
      type: "array",
      items: {
        type: "object",
        properties: { days: { type: "number" }, steps: { type: "number" } },
        required: ["days", "steps"],
        additionalProperties: false,
      },
    },
    unpriced: { type: "number" },
  },
  required: ["path", "bytes", "schemaVersion", "tables", "removable", "unpriced"],
  additionalProperties: false,
};
const FilterOptionSchema = {
  type: "object",
  properties: { value: { type: "string" }, steps: { type: "number" } },
  required: ["value", "steps"],
  additionalProperties: false,
};
const PruneResultSchema = {
  type: "object",
  properties: {
    steps: { type: "number" },
    prompts: { type: "number" },
    compactions: { type: "number" },
    usage: { type: "number" },
    contextItems: { type: "number" },
  },
  required: ["steps", "prompts", "compactions", "usage", "contextItems"],
  additionalProperties: false,
};
const WipeResultSchema = {
  type: "object",
  properties: {
    steps: { type: "number" },
    prompts: { type: "number" },
    compactions: { type: "number" },
    usage: { type: "number" },
    contextItems: { type: "number" },
    sessions: { type: "number" },
  },
  required: ["steps", "prompts", "compactions", "usage", "contextItems", "sessions"],
  additionalProperties: false,
};
const HostBackfillResultSchema = {
  type: "object",
  properties: {
    agentSteps: { type: "number" },
    prompts: { type: "number" },
    contextItems: { type: "number" },
  },
  required: ["agentSteps", "prompts", "contextItems"],
  additionalProperties: false,
};
const BackfillResultSchema = {
  type: "object",
  properties: {
    candidates: { type: "number" },
    updated: { type: "number" },
  },
  required: ["candidates", "updated"],
  additionalProperties: false,
};
const VacuumResultSchema = {
  type: "object",
  properties: {
    before: { type: "number" },
    after: { type: "number" },
    freed: { type: "number" },
  },
  required: ["before", "after", "freed"],
  additionalProperties: false,
};
const NoInput = { type: "object", properties: {}, additionalProperties: false };
const ErrorSchema = {
  type: "object",
  properties: { message: { type: "string", maxLength: 500 } },
  additionalProperties: false,
};
const errors = {
  busy: ErrorSchema,
  unavailable: ErrorSchema,
  disabled: ErrorSchema,
  invalid: ErrorSchema,
};
// Structured native view model returned to OpenCode Desktop when
// `input.native` is true. The TUI and older clients keep reading `lines`.
const ViewToneSchema = {
  type: "string",
  enum: ["base", "muted", "accent", "success", "warning", "danger"],
};
const ViewMetricSchema = {
  type: "object",
  properties: {
    label: { type: "string" },
    text: { type: "string" },
    value: { type: "number" },
    tone: ViewToneSchema,
    help: { type: "string" },
  },
  required: ["label", "text"],
  additionalProperties: false,
};
const ViewSegmentSchema = {
  type: "object",
  properties: {
    value: { type: "number" },
    tone: ViewToneSchema,
    help: { type: "string" },
  },
  required: ["value"],
  additionalProperties: false,
};
const ViewLegendSchema = {
  type: "object",
  properties: {
    label: { type: "string" },
    tone: ViewToneSchema,
    loss: { type: "boolean" },
    help: { type: "string" },
  },
  required: ["label"],
  additionalProperties: false,
};
const ViewChartColumnSchema = {
  type: "object",
  properties: {
    label: { type: "string" },
    value: { type: "number" },
    tone: ViewToneSchema,
    segments: { type: "array", items: ViewSegmentSchema },
    loss: { type: "boolean" },
  },
  additionalProperties: false,
};
const ViewAxisLabelSchema = {
  type: "object",
  properties: {
    index: { type: "number" },
    text: { type: "string" },
  },
  required: ["index", "text"],
  additionalProperties: false,
};
const ViewBandSchema = {
  type: "object",
  properties: {
    p50: { type: "number" },
    p90: { type: "number" },
    p99: { type: "number" },
    max: { type: "number" },
    tone: ViewToneSchema,
  },
  required: ["max"],
  additionalProperties: false,
};
const ViewStatSchema = {
  type: "object",
  properties: {
    label: { type: "string" },
    text: { type: "string" },
    tone: ViewToneSchema,
    meter: { type: "number" },
    meterTone: ViewToneSchema,
    meterWidth: { type: "number" },
    width: { type: "number" },
    band: ViewBandSchema,
    help: { type: "string" },
  },
  required: ["label", "text"],
  additionalProperties: false,
};
const ViewRowSchema = {
  type: "object",
  properties: {
    key: { type: "string" },
    title: { type: "string" },
    subtitle: { type: "string" },
    swatch: ViewToneSchema,
    tone: ViewToneSchema,
    stats: { type: "array", items: ViewStatSchema },
    statRows: { type: "array", items: { type: "array", items: ViewStatSchema } },
    trailing: { type: "array", items: ViewStatSchema },
    note: { type: "string" },
    noteTone: ViewToneSchema,
    badge: { type: "string" },
    badgeTone: ViewToneSchema,
    loss: { type: "boolean" },
    help: { type: "string" },
    row: PanelRowSchema,
  },
  required: ["key", "title"],
  additionalProperties: false,
};
const ViewPairSchema = {
  type: "object",
  properties: {
    label: { type: "string" },
    value: { type: "string" },
    tone: ViewToneSchema,
    help: { type: "string" },
  },
  required: ["label", "value"],
  additionalProperties: false,
};
const ViewTableColumnSchema = {
  type: "object",
  properties: {
    key: { type: "string" },
    label: { type: "string" },
    align: { type: "string", enum: ["left", "right"] },
    grow: { type: "number" },
    hideBelow: { type: "number" },
    help: { type: "string" },
  },
  required: ["key", "label"],
  additionalProperties: false,
};
const ViewTableCellSchema = {
  type: "object",
  properties: {
    text: { type: "string" },
    tone: ViewToneSchema,
    swatch: ViewToneSchema,
    meter: { type: "number" },
    meterTone: ViewToneSchema,
    band: ViewBandSchema,
    badge: { type: "string" },
    badgeTone: ViewToneSchema,
    help: { type: "string" },
  },
  required: ["text"],
  additionalProperties: false,
};
const ViewTableRowSchema = {
  type: "object",
  properties: {
    key: { type: "string" },
    cells: { type: "array", items: ViewTableCellSchema },
    row: PanelRowSchema,
    tone: ViewToneSchema,
    note: { type: "string" },
    noteTone: ViewToneSchema,
    emphasis: { type: "boolean" },
    help: { type: "string" },
  },
  required: ["key", "cells"],
  additionalProperties: false,
};
const NativeBlockSchema = {
  type: "object",
  properties: {
    kind: {
      type: "string",
      enum: [
        "heading",
        "metrics",
        "composition",
        "chart",
        "rows",
        "kv",
        "table",
        "text",
        "callout",
        "slot",
      ],
    },
    title: { type: "string" },
    caption: { type: "string" },
    tone: ViewToneSchema,
    ratio: { type: "number" },
    ratioText: { type: "string" },
    ratioTone: ViewToneSchema,
    segments: { type: "array", items: ViewSegmentSchema },
    legend: { type: "array", items: ViewLegendSchema },
    columns: { type: "array", items: ViewChartColumnSchema },
    max: { type: "number" },
    axis: { type: "array", items: ViewAxisLabelSchema },
    lossCount: { type: "number" },
    lossLabel: { type: "string" },
    badge: { type: "string" },
    badgeTone: ViewToneSchema,
    items: { type: "array", items: ViewRowSchema },
    cards: { type: "boolean" },
    empty: { type: "string" },
    more: { type: "string" },
    metrics: { type: "array", items: ViewMetricSchema },
    text: { type: "string" },
    pairs: { type: "array", items: ViewPairSchema },
    fields: { type: "array", items: ViewTableColumnSchema },
    rows: { type: "array", items: ViewTableRowSchema },
    help: { type: "string" },
    slot: { type: "string", enum: ["fixedContext"] },
  },
  required: ["kind"],
  additionalProperties: false,
};
const NativeViewSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    blocks: { type: "array", items: NativeBlockSchema },
  },
  required: ["blocks"],
  additionalProperties: false,
};
export const usageContract = {
  id: "usage-insights",
  methods: {
    panel: {
      input: {
        type: "object",
        properties: {
          sessionID: { type: "string", maxLength: 200 },
          settings: PanelSettingsSchema,
          detail: PanelRowSchema,
          width: { type: "number", minimum: 20, maximum: MAX_PANEL_WIDTH },
          busy: { type: "boolean" },
          native: { type: "boolean" },
        },
        required: ["sessionID", "settings", "width"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          lines: { type: "array", items: PanelLineSchema },
          view: NativeViewSchema,
          database: DbInfoSchema,
          fixedContext: { type: "array", items: FixedContextSampleSchema },
          fixedContextSteps: { type: "number" },
          fixedContextSession: FixedContextSampleSchema,
          contextGrowth: {
            type: "array",
            items: {
              type: "object",
              properties: {
                category: { type: "string", maxLength: 40 },
                count: { type: "number" },
                entered: { type: "number" },
                reread: { type: "number" },
              },
              required: ["category", "count", "entered", "reread"],
              additionalProperties: false,
            },
          },
          contextGrowthTruncated: { type: "boolean" },
        },
        required: ["lines"],
        additionalProperties: false,
      },
      errors,
    },
    backfillHost: {
      input: {
        type: "object",
        properties: { confirm: { type: "boolean", enum: [true] } },
        required: ["confirm"],
        additionalProperties: false,
      },
      output: HostBackfillResultSchema,
      errors,
    },
    turns: {
      input: {
        type: "object",
        properties: {
          sessionID: { type: "string", maxLength: 200 },
          limit: { type: "number", minimum: 1, maximum: MAX_TURNS },
          width: { type: "number", minimum: 20, maximum: MAX_HISTORY_WIDTH },
          native: { type: "boolean" },
        },
        required: ["sessionID", "limit", "width"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          summary: { type: "array", items: PanelLineSchema },
          history: { type: "array", items: PanelLineSchema },
          view: NativeViewSchema,
        },
        required: ["summary", "history"],
        additionalProperties: false,
      },
      errors,
    },
    sessionTotals: {
      input: {
        type: "object",
        properties: { sessionID: { type: "string", minLength: 1, maxLength: 200 } },
        required: ["sessionID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          steps: { type: "number" },
          input: { type: "number" },
          cached: { type: "number" },
          cacheWrite: { type: "number" },
          output: { type: "number" },
          reasoning: { type: "number" },
          cost: { type: "number" },
          listCost: { type: "number" },
        },
        required: [
          "steps",
          "input",
          "cached",
          "cacheWrite",
          "output",
          "reasoning",
          "cost",
          "listCost",
        ],
        additionalProperties: false,
      },
      errors,
    },
    filters: {
      input: NoInput,
      output: {
        type: "object",
        properties: {
          models: { type: "array", items: FilterOptionSchema },
          providers: { type: "array", items: FilterOptionSchema },
        },
        required: ["models", "providers"],
        additionalProperties: false,
      },
      errors,
    },
    dbInfo: {
      input: NoInput,
      output: DbInfoSchema,
      errors,
    },
    prune: {
      input: {
        type: "object",
        properties: {
          days: { type: "number", minimum: 1, maximum: 3650 },
          confirm: { type: "boolean", enum: [true] },
        },
        required: ["days", "confirm"],
        additionalProperties: false,
      },
      output: PruneResultSchema,
      errors,
    },
    wipe: {
      input: {
        type: "object",
        properties: { confirm: { type: "boolean", enum: [true] } },
        required: ["confirm"],
        additionalProperties: false,
      },
      output: WipeResultSchema,
      errors,
    },
    vacuum: {
      input: {
        type: "object",
        properties: { confirm: { type: "boolean", enum: [true] } },
        required: ["confirm"],
        additionalProperties: false,
      },
      output: VacuumResultSchema,
      errors,
    },
    backfill: {
      input: {
        type: "object",
        properties: { confirm: { type: "boolean", enum: [true] } },
        required: ["confirm"],
        additionalProperties: false,
      },
      output: BackfillResultSchema,
      errors,
    },
  },
  events: {
    recorded: {
      schema: {
        type: "object",
        properties: {
          sessionID: { type: "string", maxLength: 200 },
          at: { type: "number" },
        },
        required: ["at"],
        additionalProperties: false,
      },
    },
  },
};
const LineFields = {
  type: "object",
  properties: {
    clock: { type: "boolean" },
    delta: { type: "boolean" },
    model: { type: "boolean" },
    variant: { type: "boolean" },
    turn: { type: "boolean" },
    session: { type: "boolean" },
    reasoning: { type: "boolean" },
    cost: { type: "boolean" },
    cacheExpiry: { type: "boolean" },
  },
  additionalProperties: false,
};
const LineLabels = {
  type: "object",
  properties: {
    delta: { type: "string", maxLength: MAX_LABEL_LENGTH },
    turn: { type: "string", maxLength: MAX_LABEL_LENGTH },
    session: { type: "string", maxLength: MAX_LABEL_LENGTH },
    step: { type: "string", maxLength: MAX_LABEL_LENGTH },
    steps: { type: "string", maxLength: MAX_LABEL_LENGTH },
    input: { type: "string", maxLength: MAX_LABEL_LENGTH },
    cached: { type: "string", maxLength: MAX_LABEL_LENGTH },
    output: { type: "string", maxLength: MAX_LABEL_LENGTH },
    reasoning: { type: "string", maxLength: MAX_LABEL_LENGTH },
    cost: { type: "string", maxLength: MAX_LABEL_LENGTH },
    estimate: { type: "string", maxLength: MAX_LABEL_LENGTH },
    cacheExpired: { type: "string", maxLength: MAX_LABEL_LENGTH },
    providerChanged: { type: "string", maxLength: MAX_LABEL_LENGTH },
    modelChanged: { type: "string", maxLength: MAX_LABEL_LENGTH },
  },
  additionalProperties: false,
};
const Settings = {
  type: "object",
  properties: {
    enabled: { type: "boolean" },
    capture: { type: "boolean" },
    pricing: { type: "boolean" },
    turnTotals: { type: "string", enum: ["latest", "sum"] },
    fields: LineFields,
    labels: LineLabels,
    panel: { type: "boolean" },
    sidebar: { type: "boolean" },
    sidebarTurns: { type: "number", minimum: 1, maximum: 50 },
    quota: { type: "boolean" },
    quotaName: { type: "string", maxLength: MAX_QUOTA_NAME_LENGTH },
    debug: { type: "boolean" },
  },
  required: [
    "enabled",
    "capture",
    "pricing",
    "turnTotals",
    "fields",
    "labels",
    "panel",
    "sidebar",
    "sidebarTurns",
    "quota",
    "quotaName",
    "debug",
  ],
  additionalProperties: false,
};
const Patch = {
  type: "object",
  properties: {
    enabled: { type: "boolean" },
    capture: { type: "boolean" },
    pricing: { type: "boolean" },
    turnTotals: { type: "string", enum: ["latest", "sum"] },
    // The nested objects remain partial: an editor can toggle one field or
    // rename one label without having to send every sibling.
    fields: LineFields,
    labels: LineLabels,
    panel: { type: "boolean" },
    sidebar: { type: "boolean" },
    sidebarTurns: { type: "number", minimum: 1, maximum: 50 },
    quota: { type: "boolean" },
    quotaName: { type: "string", maxLength: MAX_QUOTA_NAME_LENGTH },
    debug: { type: "boolean" },
  },
  additionalProperties: false,
};
const Policy = {
  type: "object",
  properties: {
    maintenance: { type: "boolean" },
    exposePaths: { type: "boolean" },
  },
  required: ["maintenance", "exposePaths"],
  additionalProperties: false,
};
const Envelope = {
  type: "object",
  properties: {
    settings: Settings,
    policy: Policy,
  },
  required: ["settings", "policy"],
  additionalProperties: false,
};
const Empty = { type: "object", properties: {}, additionalProperties: false };
const VersionOutput = {
  type: "object",
  properties: { version: { type: "string", maxLength: 40 } },
  required: ["version"],
  additionalProperties: false,
};
const SetInput = {
  type: "object",
  properties: { patch: Patch },
  required: ["patch"],
  additionalProperties: false,
};
export const settingsContract = {
  id: "usage-insights.settings",
  methods: {
    get: { input: Empty, output: Envelope },
    set: { input: SetInput, output: Envelope },
    reset: { input: Empty, output: Envelope },
    version: { input: Empty, output: VersionOutput },
  },
  events: {
    updated: { schema: Envelope },
  },
};
const DebugWrite = {
  type: "object",
  properties: {
    level: { type: "string", enum: ["debug", "warn", "error"] },
    message: { type: "string" },
    details: { type: "string" },
  },
  required: ["level", "message"],
  additionalProperties: false,
};
const InfoOutput = {
  type: "object",
  properties: {
    path: { type: "string" },
    bytes: { type: "number" },
  },
  required: ["path", "bytes"],
  additionalProperties: false,
};
const DebugEmpty = { type: "object", additionalProperties: false };
/**
 * The shared debug contract: every surface reports lines to the server, which
 * owns the log file, and the settings page reads its path and clears it.
 */
export const debugContract = {
  id: "usage-insights.debug",
  methods: {
    info: { input: DebugEmpty, output: InfoOutput },
    write: { input: DebugWrite, output: DebugEmpty },
    clear: { input: DebugEmpty, output: DebugEmpty },
  },
  events: {},
};
//# sourceMappingURL=contracts.js.map
