import type { ContextGrowthRow, FixedContextSample } from "./fixed-context.js";
import type { LineFormatOptions, PanelLine, PanelRow, PanelSettings } from "./panel-data.js";
import type { DbInfo, FilterOption } from "./types.js";
import type { NativeView } from "./view-model.js";
export type PanelInput = {
  sessionID: string;
  settings: PanelSettings;
  detail?: PanelRow | undefined;
  width: number;
  busy?: boolean | undefined;
  /** Also return the structured native view model for the Desktop GUI. */
  native?: boolean | undefined;
};
export type PanelOutput = {
  lines: PanelLine[];
  /** Structured view model, only when the request asked for `native`. */
  view?: NativeView | undefined;
  database?: DbInfo | undefined;
  /** Agent+directory samples for the client-side fixed-context measurement. */
  fixedContext?: FixedContextSample[] | undefined;
  /** Total steps in the period the samples cover. */
  fixedContextSteps?: number | undefined;
  /** The open session, measured live separately from the range samples. */
  fixedContextSession?: FixedContextSample | undefined;
  /** Growth/re-read attribution rolled up to the native context categories. */
  contextGrowth?: ContextGrowthRow[] | undefined;
  contextGrowthTruncated?: boolean | undefined;
};
export type HostBackfillOutput = {
  agentSteps: number;
  prompts: number;
  contextItems: number;
};
export type TurnsInput = {
  sessionID: string;
  limit: number;
  width: number;
  /** Also return the structured native view model for the Desktop GUI. */
  native?: boolean | undefined;
};
export type TurnsOutput = {
  summary: PanelLine[];
  history: PanelLine[];
  /** Structured view model, only when the request asked for `native`. */
  view?: NativeView | undefined;
};
export type SessionTotalsInput = {
  sessionID: string;
};
export type SessionTotalsOutput = {
  steps: number;
  input: number;
  cached: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  cost: number;
  listCost: number;
};
export type FiltersOutput = {
  models: FilterOption[];
  providers: FilterOption[];
};
export type PruneInput = {
  days: number;
  confirm: true;
};
export type WipeInput = {
  confirm: true;
};
export type VacuumInput = {
  confirm: true;
};
export type BackfillInput = {
  confirm: true;
};
export type VacuumOutput = {
  before: number;
  after: number;
  freed: number;
};
export type RecordedEvent = {
  sessionID?: string | undefined;
  at: number;
};
export type UsageFormat = LineFormatOptions;
export declare const usageContract: {
  readonly id: "usage-insights";
  readonly methods: {
    readonly panel: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly sessionID: {
            readonly type: "string";
            readonly maxLength: 200;
          };
          readonly settings: {
            readonly type: "object";
            readonly properties: {
              readonly view: {
                readonly type: "string";
                readonly enum: readonly [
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
                ];
              };
              readonly range: {
                readonly type: "string";
                readonly enum: readonly ["session", "today", "7d", "30d", "all"];
              };
              readonly sort: {
                readonly type: "string";
                readonly maxLength: 40;
              };
              readonly sortDesc: {
                readonly type: "boolean";
              };
              readonly granularity: {
                readonly type: "string";
                readonly enum: readonly ["day", "week", "month"];
              };
              readonly turnsScope: {
                readonly type: "string";
                readonly enum: readonly ["session", "all"];
              };
              readonly dimension: {
                readonly type: "string";
                readonly enum: readonly ["model", "provider", "agent"];
              };
              readonly modelID: {
                readonly type: "string";
                readonly maxLength: 300;
              };
              readonly providerID: {
                readonly type: "string";
                readonly maxLength: 300;
              };
            };
            readonly required: readonly [
              "view",
              "range",
              "sort",
              "sortDesc",
              "granularity",
              "turnsScope",
              "dimension",
              "modelID",
              "providerID",
            ];
            readonly additionalProperties: false;
          };
          readonly detail: {
            readonly type: "object";
            readonly properties: {
              readonly kind: {
                readonly type: "string";
                readonly enum: readonly [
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
                ];
              };
              readonly value: {
                readonly type: "string";
                readonly maxLength: 500;
              };
              readonly variant: {
                readonly type: "string";
                readonly maxLength: 2048;
              };
            };
            readonly required: readonly ["kind", "value"];
            readonly additionalProperties: false;
          };
          readonly width: {
            readonly type: "number";
            readonly minimum: 20;
            readonly maximum: 200;
          };
          readonly busy: {
            readonly type: "boolean";
          };
          readonly native: {
            readonly type: "boolean";
          };
        };
        readonly required: readonly ["sessionID", "settings", "width"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly lines: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly text: {
                  readonly type: "string";
                };
                readonly tone: {
                  readonly type: "string";
                  readonly enum: readonly [
                    "base",
                    "muted",
                    "warning",
                    "danger",
                    "accent",
                    "success",
                  ];
                };
                readonly parts: {
                  readonly type: "array";
                  readonly items: {
                    readonly type: "object";
                    readonly properties: {
                      readonly text: {
                        readonly type: "string";
                      };
                      readonly tone: {
                        readonly type: "string";
                        readonly enum: readonly [
                          "base",
                          "muted",
                          "warning",
                          "danger",
                          "accent",
                          "success",
                        ];
                      };
                    };
                    readonly required: readonly ["text"];
                    readonly additionalProperties: false;
                  };
                };
                readonly hint: {
                  readonly type: "boolean";
                };
                readonly row: {
                  readonly type: "object";
                  readonly properties: {
                    readonly kind: {
                      readonly type: "string";
                      readonly enum: readonly [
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
                      ];
                    };
                    readonly value: {
                      readonly type: "string";
                      readonly maxLength: 500;
                    };
                    readonly variant: {
                      readonly type: "string";
                      readonly maxLength: 2048;
                    };
                  };
                  readonly required: readonly ["kind", "value"];
                  readonly additionalProperties: false;
                };
                readonly slot: {
                  readonly type: "string";
                  readonly enum: readonly ["fixedContext", "contextGrowth"];
                };
              };
              readonly required: readonly ["text"];
              readonly additionalProperties: false;
            };
          };
          readonly view: {
            readonly type: "object";
            readonly properties: {
              readonly title: {
                readonly type: "string";
              };
              readonly blocks: {
                readonly type: "array";
                readonly items: {
                  readonly type: "object";
                  readonly properties: {
                    readonly kind: {
                      readonly type: "string";
                      readonly enum: readonly [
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
                      ];
                    };
                    readonly title: {
                      readonly type: "string";
                    };
                    readonly caption: {
                      readonly type: "string";
                    };
                    readonly tone: {
                      readonly type: "string";
                      readonly enum: readonly [
                        "base",
                        "muted",
                        "accent",
                        "success",
                        "warning",
                        "danger",
                      ];
                    };
                    readonly ratio: {
                      readonly type: "number";
                    };
                    readonly ratioText: {
                      readonly type: "string";
                    };
                    readonly ratioTone: {
                      readonly type: "string";
                      readonly enum: readonly [
                        "base",
                        "muted",
                        "accent",
                        "success",
                        "warning",
                        "danger",
                      ];
                    };
                    readonly segments: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly value: {
                            readonly type: "number";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["value"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly legend: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly loss: {
                            readonly type: "boolean";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["label"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly columns: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly value: {
                            readonly type: "number";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly segments: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly value: {
                                  readonly type: "number";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["value"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly loss: {
                            readonly type: "boolean";
                          };
                        };
                        readonly additionalProperties: false;
                      };
                    };
                    readonly max: {
                      readonly type: "number";
                    };
                    readonly axis: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly index: {
                            readonly type: "number";
                          };
                          readonly text: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["index", "text"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly lossCount: {
                      readonly type: "number";
                    };
                    readonly lossLabel: {
                      readonly type: "string";
                    };
                    readonly badge: {
                      readonly type: "string";
                    };
                    readonly badgeTone: {
                      readonly type: "string";
                      readonly enum: readonly [
                        "base",
                        "muted",
                        "accent",
                        "success",
                        "warning",
                        "danger",
                      ];
                    };
                    readonly items: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly key: {
                            readonly type: "string";
                          };
                          readonly title: {
                            readonly type: "string";
                          };
                          readonly subtitle: {
                            readonly type: "string";
                          };
                          readonly swatch: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly stats: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly label: {
                                  readonly type: "string";
                                };
                                readonly text: {
                                  readonly type: "string";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meter: {
                                  readonly type: "number";
                                };
                                readonly meterTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meterWidth: {
                                  readonly type: "number";
                                };
                                readonly width: {
                                  readonly type: "number";
                                };
                                readonly band: {
                                  readonly type: "object";
                                  readonly properties: {
                                    readonly p50: {
                                      readonly type: "number";
                                    };
                                    readonly p90: {
                                      readonly type: "number";
                                    };
                                    readonly p99: {
                                      readonly type: "number";
                                    };
                                    readonly max: {
                                      readonly type: "number";
                                    };
                                    readonly tone: {
                                      readonly type: "string";
                                      readonly enum: readonly [
                                        "base",
                                        "muted",
                                        "accent",
                                        "success",
                                        "warning",
                                        "danger",
                                      ];
                                    };
                                  };
                                  readonly required: readonly ["max"];
                                  readonly additionalProperties: false;
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["label", "text"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly statRows: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "array";
                              readonly items: {
                                readonly type: "object";
                                readonly properties: {
                                  readonly label: {
                                    readonly type: "string";
                                  };
                                  readonly text: {
                                    readonly type: "string";
                                  };
                                  readonly tone: {
                                    readonly type: "string";
                                    readonly enum: readonly [
                                      "base",
                                      "muted",
                                      "accent",
                                      "success",
                                      "warning",
                                      "danger",
                                    ];
                                  };
                                  readonly meter: {
                                    readonly type: "number";
                                  };
                                  readonly meterTone: {
                                    readonly type: "string";
                                    readonly enum: readonly [
                                      "base",
                                      "muted",
                                      "accent",
                                      "success",
                                      "warning",
                                      "danger",
                                    ];
                                  };
                                  readonly meterWidth: {
                                    readonly type: "number";
                                  };
                                  readonly width: {
                                    readonly type: "number";
                                  };
                                  readonly band: {
                                    readonly type: "object";
                                    readonly properties: {
                                      readonly p50: {
                                        readonly type: "number";
                                      };
                                      readonly p90: {
                                        readonly type: "number";
                                      };
                                      readonly p99: {
                                        readonly type: "number";
                                      };
                                      readonly max: {
                                        readonly type: "number";
                                      };
                                      readonly tone: {
                                        readonly type: "string";
                                        readonly enum: readonly [
                                          "base",
                                          "muted",
                                          "accent",
                                          "success",
                                          "warning",
                                          "danger",
                                        ];
                                      };
                                    };
                                    readonly required: readonly ["max"];
                                    readonly additionalProperties: false;
                                  };
                                  readonly help: {
                                    readonly type: "string";
                                  };
                                };
                                readonly required: readonly ["label", "text"];
                                readonly additionalProperties: false;
                              };
                            };
                          };
                          readonly trailing: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly label: {
                                  readonly type: "string";
                                };
                                readonly text: {
                                  readonly type: "string";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meter: {
                                  readonly type: "number";
                                };
                                readonly meterTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meterWidth: {
                                  readonly type: "number";
                                };
                                readonly width: {
                                  readonly type: "number";
                                };
                                readonly band: {
                                  readonly type: "object";
                                  readonly properties: {
                                    readonly p50: {
                                      readonly type: "number";
                                    };
                                    readonly p90: {
                                      readonly type: "number";
                                    };
                                    readonly p99: {
                                      readonly type: "number";
                                    };
                                    readonly max: {
                                      readonly type: "number";
                                    };
                                    readonly tone: {
                                      readonly type: "string";
                                      readonly enum: readonly [
                                        "base",
                                        "muted",
                                        "accent",
                                        "success",
                                        "warning",
                                        "danger",
                                      ];
                                    };
                                  };
                                  readonly required: readonly ["max"];
                                  readonly additionalProperties: false;
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["label", "text"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly note: {
                            readonly type: "string";
                          };
                          readonly noteTone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly badge: {
                            readonly type: "string";
                          };
                          readonly badgeTone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly loss: {
                            readonly type: "boolean";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                          readonly row: {
                            readonly type: "object";
                            readonly properties: {
                              readonly kind: {
                                readonly type: "string";
                                readonly enum: readonly [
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
                                ];
                              };
                              readonly value: {
                                readonly type: "string";
                                readonly maxLength: 500;
                              };
                              readonly variant: {
                                readonly type: "string";
                                readonly maxLength: 2048;
                              };
                            };
                            readonly required: readonly ["kind", "value"];
                            readonly additionalProperties: false;
                          };
                        };
                        readonly required: readonly ["key", "title"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly cards: {
                      readonly type: "boolean";
                    };
                    readonly empty: {
                      readonly type: "string";
                    };
                    readonly more: {
                      readonly type: "string";
                    };
                    readonly metrics: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly text: {
                            readonly type: "string";
                          };
                          readonly value: {
                            readonly type: "number";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["label", "text"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly text: {
                      readonly type: "string";
                    };
                    readonly pairs: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly value: {
                            readonly type: "string";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["label", "value"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly fields: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly key: {
                            readonly type: "string";
                          };
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly align: {
                            readonly type: "string";
                            readonly enum: readonly ["left", "right"];
                          };
                          readonly grow: {
                            readonly type: "number";
                          };
                          readonly hideBelow: {
                            readonly type: "number";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["key", "label"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly rows: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly key: {
                            readonly type: "string";
                          };
                          readonly cells: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly text: {
                                  readonly type: "string";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly swatch: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meter: {
                                  readonly type: "number";
                                };
                                readonly meterTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly band: {
                                  readonly type: "object";
                                  readonly properties: {
                                    readonly p50: {
                                      readonly type: "number";
                                    };
                                    readonly p90: {
                                      readonly type: "number";
                                    };
                                    readonly p99: {
                                      readonly type: "number";
                                    };
                                    readonly max: {
                                      readonly type: "number";
                                    };
                                    readonly tone: {
                                      readonly type: "string";
                                      readonly enum: readonly [
                                        "base",
                                        "muted",
                                        "accent",
                                        "success",
                                        "warning",
                                        "danger",
                                      ];
                                    };
                                  };
                                  readonly required: readonly ["max"];
                                  readonly additionalProperties: false;
                                };
                                readonly badge: {
                                  readonly type: "string";
                                };
                                readonly badgeTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["text"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly row: {
                            readonly type: "object";
                            readonly properties: {
                              readonly kind: {
                                readonly type: "string";
                                readonly enum: readonly [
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
                                ];
                              };
                              readonly value: {
                                readonly type: "string";
                                readonly maxLength: 500;
                              };
                              readonly variant: {
                                readonly type: "string";
                                readonly maxLength: 2048;
                              };
                            };
                            readonly required: readonly ["kind", "value"];
                            readonly additionalProperties: false;
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly note: {
                            readonly type: "string";
                          };
                          readonly noteTone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly emphasis: {
                            readonly type: "boolean";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["key", "cells"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly help: {
                      readonly type: "string";
                    };
                    readonly slot: {
                      readonly type: "string";
                      readonly enum: readonly ["fixedContext"];
                    };
                  };
                  readonly required: readonly ["kind"];
                  readonly additionalProperties: false;
                };
              };
            };
            readonly required: readonly ["blocks"];
            readonly additionalProperties: false;
          };
          readonly database: {
            readonly type: "object";
            readonly properties: {
              readonly path: {
                readonly type: "string";
              };
              readonly bytes: {
                readonly type: "number";
              };
              readonly walBytes: {
                readonly type: "number";
              };
              readonly schemaVersion: {
                readonly type: "number";
              };
              readonly tables: {
                readonly type: "array";
                readonly items: {
                  readonly type: "object";
                  readonly properties: {
                    readonly name: {
                      readonly type: "string";
                    };
                    readonly rows: {
                      readonly type: "number";
                    };
                  };
                  readonly required: readonly ["name", "rows"];
                  readonly additionalProperties: false;
                };
              };
              readonly firstAt: {
                readonly type: "number";
              };
              readonly lastAt: {
                readonly type: "number";
              };
              readonly removable: {
                readonly type: "array";
                readonly items: {
                  readonly type: "object";
                  readonly properties: {
                    readonly days: {
                      readonly type: "number";
                    };
                    readonly steps: {
                      readonly type: "number";
                    };
                  };
                  readonly required: readonly ["days", "steps"];
                  readonly additionalProperties: false;
                };
              };
              readonly unpriced: {
                readonly type: "number";
              };
            };
            readonly required: readonly [
              "path",
              "bytes",
              "schemaVersion",
              "tables",
              "removable",
              "unpriced",
            ];
            readonly additionalProperties: false;
          };
          readonly fixedContext: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly agent: {
                  readonly type: "string";
                };
                readonly directory: {
                  readonly type: "string";
                };
                readonly sessionID: {
                  readonly type: "string";
                };
                readonly steps: {
                  readonly type: "number";
                };
              };
              readonly required: readonly ["agent", "directory", "sessionID", "steps"];
              readonly additionalProperties: false;
            };
          };
          readonly fixedContextSteps: {
            readonly type: "number";
          };
          readonly fixedContextSession: {
            readonly type: "object";
            readonly properties: {
              readonly agent: {
                readonly type: "string";
              };
              readonly directory: {
                readonly type: "string";
              };
              readonly sessionID: {
                readonly type: "string";
              };
              readonly steps: {
                readonly type: "number";
              };
            };
            readonly required: readonly ["agent", "directory", "sessionID", "steps"];
            readonly additionalProperties: false;
          };
          readonly contextGrowth: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly category: {
                  readonly type: "string";
                  readonly maxLength: 40;
                };
                readonly count: {
                  readonly type: "number";
                };
                readonly entered: {
                  readonly type: "number";
                };
                readonly reread: {
                  readonly type: "number";
                };
              };
              readonly required: readonly ["category", "count", "entered", "reread"];
              readonly additionalProperties: false;
            };
          };
          readonly contextGrowthTruncated: {
            readonly type: "boolean";
          };
        };
        readonly required: readonly ["lines"];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly backfillHost: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly confirm: {
            readonly type: "boolean";
            readonly enum: readonly [true];
          };
        };
        readonly required: readonly ["confirm"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly agentSteps: {
            readonly type: "number";
          };
          readonly prompts: {
            readonly type: "number";
          };
          readonly contextItems: {
            readonly type: "number";
          };
        };
        readonly required: readonly ["agentSteps", "prompts", "contextItems"];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly turns: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly sessionID: {
            readonly type: "string";
            readonly maxLength: 200;
          };
          readonly limit: {
            readonly type: "number";
            readonly minimum: 1;
            readonly maximum: 50;
          };
          readonly width: {
            readonly type: "number";
            readonly minimum: 20;
            readonly maximum: 120;
          };
          readonly native: {
            readonly type: "boolean";
          };
        };
        readonly required: readonly ["sessionID", "limit", "width"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly summary: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly text: {
                  readonly type: "string";
                };
                readonly tone: {
                  readonly type: "string";
                  readonly enum: readonly [
                    "base",
                    "muted",
                    "warning",
                    "danger",
                    "accent",
                    "success",
                  ];
                };
                readonly parts: {
                  readonly type: "array";
                  readonly items: {
                    readonly type: "object";
                    readonly properties: {
                      readonly text: {
                        readonly type: "string";
                      };
                      readonly tone: {
                        readonly type: "string";
                        readonly enum: readonly [
                          "base",
                          "muted",
                          "warning",
                          "danger",
                          "accent",
                          "success",
                        ];
                      };
                    };
                    readonly required: readonly ["text"];
                    readonly additionalProperties: false;
                  };
                };
                readonly hint: {
                  readonly type: "boolean";
                };
                readonly row: {
                  readonly type: "object";
                  readonly properties: {
                    readonly kind: {
                      readonly type: "string";
                      readonly enum: readonly [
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
                      ];
                    };
                    readonly value: {
                      readonly type: "string";
                      readonly maxLength: 500;
                    };
                    readonly variant: {
                      readonly type: "string";
                      readonly maxLength: 2048;
                    };
                  };
                  readonly required: readonly ["kind", "value"];
                  readonly additionalProperties: false;
                };
                readonly slot: {
                  readonly type: "string";
                  readonly enum: readonly ["fixedContext", "contextGrowth"];
                };
              };
              readonly required: readonly ["text"];
              readonly additionalProperties: false;
            };
          };
          readonly history: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly text: {
                  readonly type: "string";
                };
                readonly tone: {
                  readonly type: "string";
                  readonly enum: readonly [
                    "base",
                    "muted",
                    "warning",
                    "danger",
                    "accent",
                    "success",
                  ];
                };
                readonly parts: {
                  readonly type: "array";
                  readonly items: {
                    readonly type: "object";
                    readonly properties: {
                      readonly text: {
                        readonly type: "string";
                      };
                      readonly tone: {
                        readonly type: "string";
                        readonly enum: readonly [
                          "base",
                          "muted",
                          "warning",
                          "danger",
                          "accent",
                          "success",
                        ];
                      };
                    };
                    readonly required: readonly ["text"];
                    readonly additionalProperties: false;
                  };
                };
                readonly hint: {
                  readonly type: "boolean";
                };
                readonly row: {
                  readonly type: "object";
                  readonly properties: {
                    readonly kind: {
                      readonly type: "string";
                      readonly enum: readonly [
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
                      ];
                    };
                    readonly value: {
                      readonly type: "string";
                      readonly maxLength: 500;
                    };
                    readonly variant: {
                      readonly type: "string";
                      readonly maxLength: 2048;
                    };
                  };
                  readonly required: readonly ["kind", "value"];
                  readonly additionalProperties: false;
                };
                readonly slot: {
                  readonly type: "string";
                  readonly enum: readonly ["fixedContext", "contextGrowth"];
                };
              };
              readonly required: readonly ["text"];
              readonly additionalProperties: false;
            };
          };
          readonly view: {
            readonly type: "object";
            readonly properties: {
              readonly title: {
                readonly type: "string";
              };
              readonly blocks: {
                readonly type: "array";
                readonly items: {
                  readonly type: "object";
                  readonly properties: {
                    readonly kind: {
                      readonly type: "string";
                      readonly enum: readonly [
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
                      ];
                    };
                    readonly title: {
                      readonly type: "string";
                    };
                    readonly caption: {
                      readonly type: "string";
                    };
                    readonly tone: {
                      readonly type: "string";
                      readonly enum: readonly [
                        "base",
                        "muted",
                        "accent",
                        "success",
                        "warning",
                        "danger",
                      ];
                    };
                    readonly ratio: {
                      readonly type: "number";
                    };
                    readonly ratioText: {
                      readonly type: "string";
                    };
                    readonly ratioTone: {
                      readonly type: "string";
                      readonly enum: readonly [
                        "base",
                        "muted",
                        "accent",
                        "success",
                        "warning",
                        "danger",
                      ];
                    };
                    readonly segments: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly value: {
                            readonly type: "number";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["value"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly legend: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly loss: {
                            readonly type: "boolean";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["label"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly columns: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly value: {
                            readonly type: "number";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly segments: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly value: {
                                  readonly type: "number";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["value"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly loss: {
                            readonly type: "boolean";
                          };
                        };
                        readonly additionalProperties: false;
                      };
                    };
                    readonly max: {
                      readonly type: "number";
                    };
                    readonly axis: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly index: {
                            readonly type: "number";
                          };
                          readonly text: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["index", "text"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly lossCount: {
                      readonly type: "number";
                    };
                    readonly lossLabel: {
                      readonly type: "string";
                    };
                    readonly badge: {
                      readonly type: "string";
                    };
                    readonly badgeTone: {
                      readonly type: "string";
                      readonly enum: readonly [
                        "base",
                        "muted",
                        "accent",
                        "success",
                        "warning",
                        "danger",
                      ];
                    };
                    readonly items: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly key: {
                            readonly type: "string";
                          };
                          readonly title: {
                            readonly type: "string";
                          };
                          readonly subtitle: {
                            readonly type: "string";
                          };
                          readonly swatch: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly stats: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly label: {
                                  readonly type: "string";
                                };
                                readonly text: {
                                  readonly type: "string";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meter: {
                                  readonly type: "number";
                                };
                                readonly meterTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meterWidth: {
                                  readonly type: "number";
                                };
                                readonly width: {
                                  readonly type: "number";
                                };
                                readonly band: {
                                  readonly type: "object";
                                  readonly properties: {
                                    readonly p50: {
                                      readonly type: "number";
                                    };
                                    readonly p90: {
                                      readonly type: "number";
                                    };
                                    readonly p99: {
                                      readonly type: "number";
                                    };
                                    readonly max: {
                                      readonly type: "number";
                                    };
                                    readonly tone: {
                                      readonly type: "string";
                                      readonly enum: readonly [
                                        "base",
                                        "muted",
                                        "accent",
                                        "success",
                                        "warning",
                                        "danger",
                                      ];
                                    };
                                  };
                                  readonly required: readonly ["max"];
                                  readonly additionalProperties: false;
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["label", "text"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly statRows: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "array";
                              readonly items: {
                                readonly type: "object";
                                readonly properties: {
                                  readonly label: {
                                    readonly type: "string";
                                  };
                                  readonly text: {
                                    readonly type: "string";
                                  };
                                  readonly tone: {
                                    readonly type: "string";
                                    readonly enum: readonly [
                                      "base",
                                      "muted",
                                      "accent",
                                      "success",
                                      "warning",
                                      "danger",
                                    ];
                                  };
                                  readonly meter: {
                                    readonly type: "number";
                                  };
                                  readonly meterTone: {
                                    readonly type: "string";
                                    readonly enum: readonly [
                                      "base",
                                      "muted",
                                      "accent",
                                      "success",
                                      "warning",
                                      "danger",
                                    ];
                                  };
                                  readonly meterWidth: {
                                    readonly type: "number";
                                  };
                                  readonly width: {
                                    readonly type: "number";
                                  };
                                  readonly band: {
                                    readonly type: "object";
                                    readonly properties: {
                                      readonly p50: {
                                        readonly type: "number";
                                      };
                                      readonly p90: {
                                        readonly type: "number";
                                      };
                                      readonly p99: {
                                        readonly type: "number";
                                      };
                                      readonly max: {
                                        readonly type: "number";
                                      };
                                      readonly tone: {
                                        readonly type: "string";
                                        readonly enum: readonly [
                                          "base",
                                          "muted",
                                          "accent",
                                          "success",
                                          "warning",
                                          "danger",
                                        ];
                                      };
                                    };
                                    readonly required: readonly ["max"];
                                    readonly additionalProperties: false;
                                  };
                                  readonly help: {
                                    readonly type: "string";
                                  };
                                };
                                readonly required: readonly ["label", "text"];
                                readonly additionalProperties: false;
                              };
                            };
                          };
                          readonly trailing: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly label: {
                                  readonly type: "string";
                                };
                                readonly text: {
                                  readonly type: "string";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meter: {
                                  readonly type: "number";
                                };
                                readonly meterTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meterWidth: {
                                  readonly type: "number";
                                };
                                readonly width: {
                                  readonly type: "number";
                                };
                                readonly band: {
                                  readonly type: "object";
                                  readonly properties: {
                                    readonly p50: {
                                      readonly type: "number";
                                    };
                                    readonly p90: {
                                      readonly type: "number";
                                    };
                                    readonly p99: {
                                      readonly type: "number";
                                    };
                                    readonly max: {
                                      readonly type: "number";
                                    };
                                    readonly tone: {
                                      readonly type: "string";
                                      readonly enum: readonly [
                                        "base",
                                        "muted",
                                        "accent",
                                        "success",
                                        "warning",
                                        "danger",
                                      ];
                                    };
                                  };
                                  readonly required: readonly ["max"];
                                  readonly additionalProperties: false;
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["label", "text"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly note: {
                            readonly type: "string";
                          };
                          readonly noteTone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly badge: {
                            readonly type: "string";
                          };
                          readonly badgeTone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly loss: {
                            readonly type: "boolean";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                          readonly row: {
                            readonly type: "object";
                            readonly properties: {
                              readonly kind: {
                                readonly type: "string";
                                readonly enum: readonly [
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
                                ];
                              };
                              readonly value: {
                                readonly type: "string";
                                readonly maxLength: 500;
                              };
                              readonly variant: {
                                readonly type: "string";
                                readonly maxLength: 2048;
                              };
                            };
                            readonly required: readonly ["kind", "value"];
                            readonly additionalProperties: false;
                          };
                        };
                        readonly required: readonly ["key", "title"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly cards: {
                      readonly type: "boolean";
                    };
                    readonly empty: {
                      readonly type: "string";
                    };
                    readonly more: {
                      readonly type: "string";
                    };
                    readonly metrics: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly text: {
                            readonly type: "string";
                          };
                          readonly value: {
                            readonly type: "number";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["label", "text"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly text: {
                      readonly type: "string";
                    };
                    readonly pairs: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly value: {
                            readonly type: "string";
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["label", "value"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly fields: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly key: {
                            readonly type: "string";
                          };
                          readonly label: {
                            readonly type: "string";
                          };
                          readonly align: {
                            readonly type: "string";
                            readonly enum: readonly ["left", "right"];
                          };
                          readonly grow: {
                            readonly type: "number";
                          };
                          readonly hideBelow: {
                            readonly type: "number";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["key", "label"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly rows: {
                      readonly type: "array";
                      readonly items: {
                        readonly type: "object";
                        readonly properties: {
                          readonly key: {
                            readonly type: "string";
                          };
                          readonly cells: {
                            readonly type: "array";
                            readonly items: {
                              readonly type: "object";
                              readonly properties: {
                                readonly text: {
                                  readonly type: "string";
                                };
                                readonly tone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly swatch: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly meter: {
                                  readonly type: "number";
                                };
                                readonly meterTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly band: {
                                  readonly type: "object";
                                  readonly properties: {
                                    readonly p50: {
                                      readonly type: "number";
                                    };
                                    readonly p90: {
                                      readonly type: "number";
                                    };
                                    readonly p99: {
                                      readonly type: "number";
                                    };
                                    readonly max: {
                                      readonly type: "number";
                                    };
                                    readonly tone: {
                                      readonly type: "string";
                                      readonly enum: readonly [
                                        "base",
                                        "muted",
                                        "accent",
                                        "success",
                                        "warning",
                                        "danger",
                                      ];
                                    };
                                  };
                                  readonly required: readonly ["max"];
                                  readonly additionalProperties: false;
                                };
                                readonly badge: {
                                  readonly type: "string";
                                };
                                readonly badgeTone: {
                                  readonly type: "string";
                                  readonly enum: readonly [
                                    "base",
                                    "muted",
                                    "accent",
                                    "success",
                                    "warning",
                                    "danger",
                                  ];
                                };
                                readonly help: {
                                  readonly type: "string";
                                };
                              };
                              readonly required: readonly ["text"];
                              readonly additionalProperties: false;
                            };
                          };
                          readonly row: {
                            readonly type: "object";
                            readonly properties: {
                              readonly kind: {
                                readonly type: "string";
                                readonly enum: readonly [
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
                                ];
                              };
                              readonly value: {
                                readonly type: "string";
                                readonly maxLength: 500;
                              };
                              readonly variant: {
                                readonly type: "string";
                                readonly maxLength: 2048;
                              };
                            };
                            readonly required: readonly ["kind", "value"];
                            readonly additionalProperties: false;
                          };
                          readonly tone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly note: {
                            readonly type: "string";
                          };
                          readonly noteTone: {
                            readonly type: "string";
                            readonly enum: readonly [
                              "base",
                              "muted",
                              "accent",
                              "success",
                              "warning",
                              "danger",
                            ];
                          };
                          readonly emphasis: {
                            readonly type: "boolean";
                          };
                          readonly help: {
                            readonly type: "string";
                          };
                        };
                        readonly required: readonly ["key", "cells"];
                        readonly additionalProperties: false;
                      };
                    };
                    readonly help: {
                      readonly type: "string";
                    };
                    readonly slot: {
                      readonly type: "string";
                      readonly enum: readonly ["fixedContext"];
                    };
                  };
                  readonly required: readonly ["kind"];
                  readonly additionalProperties: false;
                };
              };
            };
            readonly required: readonly ["blocks"];
            readonly additionalProperties: false;
          };
        };
        readonly required: readonly ["summary", "history"];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly sessionTotals: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly sessionID: {
            readonly type: "string";
            readonly minLength: 1;
            readonly maxLength: 200;
          };
        };
        readonly required: readonly ["sessionID"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly steps: {
            readonly type: "number";
          };
          readonly input: {
            readonly type: "number";
          };
          readonly cached: {
            readonly type: "number";
          };
          readonly cacheWrite: {
            readonly type: "number";
          };
          readonly output: {
            readonly type: "number";
          };
          readonly reasoning: {
            readonly type: "number";
          };
          readonly cost: {
            readonly type: "number";
          };
          readonly listCost: {
            readonly type: "number";
          };
        };
        readonly required: readonly [
          "steps",
          "input",
          "cached",
          "cacheWrite",
          "output",
          "reasoning",
          "cost",
          "listCost",
        ];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly filters: {
      readonly input: {
        readonly type: "object";
        readonly properties: {};
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly models: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly value: {
                  readonly type: "string";
                };
                readonly steps: {
                  readonly type: "number";
                };
              };
              readonly required: readonly ["value", "steps"];
              readonly additionalProperties: false;
            };
          };
          readonly providers: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly value: {
                  readonly type: "string";
                };
                readonly steps: {
                  readonly type: "number";
                };
              };
              readonly required: readonly ["value", "steps"];
              readonly additionalProperties: false;
            };
          };
        };
        readonly required: readonly ["models", "providers"];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly dbInfo: {
      readonly input: {
        readonly type: "object";
        readonly properties: {};
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly path: {
            readonly type: "string";
          };
          readonly bytes: {
            readonly type: "number";
          };
          readonly walBytes: {
            readonly type: "number";
          };
          readonly schemaVersion: {
            readonly type: "number";
          };
          readonly tables: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly name: {
                  readonly type: "string";
                };
                readonly rows: {
                  readonly type: "number";
                };
              };
              readonly required: readonly ["name", "rows"];
              readonly additionalProperties: false;
            };
          };
          readonly firstAt: {
            readonly type: "number";
          };
          readonly lastAt: {
            readonly type: "number";
          };
          readonly removable: {
            readonly type: "array";
            readonly items: {
              readonly type: "object";
              readonly properties: {
                readonly days: {
                  readonly type: "number";
                };
                readonly steps: {
                  readonly type: "number";
                };
              };
              readonly required: readonly ["days", "steps"];
              readonly additionalProperties: false;
            };
          };
          readonly unpriced: {
            readonly type: "number";
          };
        };
        readonly required: readonly [
          "path",
          "bytes",
          "schemaVersion",
          "tables",
          "removable",
          "unpriced",
        ];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly prune: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly days: {
            readonly type: "number";
            readonly minimum: 1;
            readonly maximum: 3650;
          };
          readonly confirm: {
            readonly type: "boolean";
            readonly enum: readonly [true];
          };
        };
        readonly required: readonly ["days", "confirm"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly steps: {
            readonly type: "number";
          };
          readonly prompts: {
            readonly type: "number";
          };
          readonly compactions: {
            readonly type: "number";
          };
          readonly usage: {
            readonly type: "number";
          };
          readonly contextItems: {
            readonly type: "number";
          };
        };
        readonly required: readonly ["steps", "prompts", "compactions", "usage", "contextItems"];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly wipe: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly confirm: {
            readonly type: "boolean";
            readonly enum: readonly [true];
          };
        };
        readonly required: readonly ["confirm"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly steps: {
            readonly type: "number";
          };
          readonly prompts: {
            readonly type: "number";
          };
          readonly compactions: {
            readonly type: "number";
          };
          readonly usage: {
            readonly type: "number";
          };
          readonly contextItems: {
            readonly type: "number";
          };
          readonly sessions: {
            readonly type: "number";
          };
        };
        readonly required: readonly [
          "steps",
          "prompts",
          "compactions",
          "usage",
          "contextItems",
          "sessions",
        ];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly vacuum: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly confirm: {
            readonly type: "boolean";
            readonly enum: readonly [true];
          };
        };
        readonly required: readonly ["confirm"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly before: {
            readonly type: "number";
          };
          readonly after: {
            readonly type: "number";
          };
          readonly freed: {
            readonly type: "number";
          };
        };
        readonly required: readonly ["before", "after", "freed"];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
    readonly backfill: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly confirm: {
            readonly type: "boolean";
            readonly enum: readonly [true];
          };
        };
        readonly required: readonly ["confirm"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly candidates: {
            readonly type: "number";
          };
          readonly updated: {
            readonly type: "number";
          };
        };
        readonly required: readonly ["candidates", "updated"];
        readonly additionalProperties: false;
      };
      readonly errors: {
        readonly busy: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly unavailable: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly disabled: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
        readonly invalid: {
          readonly type: "object";
          readonly properties: {
            readonly message: {
              readonly type: "string";
              readonly maxLength: 500;
            };
          };
          readonly additionalProperties: false;
        };
      };
    };
  };
  readonly events: {
    readonly recorded: {
      readonly schema: {
        readonly type: "object";
        readonly properties: {
          readonly sessionID: {
            readonly type: "string";
            readonly maxLength: 200;
          };
          readonly at: {
            readonly type: "number";
          };
        };
        readonly required: readonly ["at"];
        readonly additionalProperties: false;
      };
    };
  };
};
export declare const settingsContract: {
  readonly id: "usage-insights.settings";
  readonly methods: {
    readonly get: {
      readonly input: {
        readonly type: "object";
        readonly properties: {};
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly settings: {
            readonly type: "object";
            readonly properties: {
              readonly enabled: {
                readonly type: "boolean";
              };
              readonly capture: {
                readonly type: "boolean";
              };
              readonly pricing: {
                readonly type: "boolean";
              };
              readonly turnTotals: {
                readonly type: "string";
                readonly enum: readonly ["latest", "sum"];
              };
              readonly fields: {
                readonly type: "object";
                readonly properties: {
                  readonly clock: {
                    readonly type: "boolean";
                  };
                  readonly delta: {
                    readonly type: "boolean";
                  };
                  readonly model: {
                    readonly type: "boolean";
                  };
                  readonly variant: {
                    readonly type: "boolean";
                  };
                  readonly turn: {
                    readonly type: "boolean";
                  };
                  readonly session: {
                    readonly type: "boolean";
                  };
                  readonly reasoning: {
                    readonly type: "boolean";
                  };
                  readonly cost: {
                    readonly type: "boolean";
                  };
                  readonly cacheExpiry: {
                    readonly type: "boolean";
                  };
                };
                readonly additionalProperties: false;
              };
              readonly labels: {
                readonly type: "object";
                readonly properties: {
                  readonly delta: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly turn: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly session: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly step: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly steps: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly input: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cached: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly output: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly reasoning: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cost: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly estimate: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cacheExpired: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly providerChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly modelChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                };
                readonly additionalProperties: false;
              };
              readonly panel: {
                readonly type: "boolean";
              };
              readonly sidebar: {
                readonly type: "boolean";
              };
              readonly sidebarTurns: {
                readonly type: "number";
                readonly minimum: 1;
                readonly maximum: 50;
              };
              readonly quota: {
                readonly type: "boolean";
              };
              readonly quotaName: {
                readonly type: "string";
                readonly maxLength: 120;
              };
              readonly debug: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly [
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
            ];
            readonly additionalProperties: false;
          };
          readonly policy: {
            readonly type: "object";
            readonly properties: {
              readonly maintenance: {
                readonly type: "boolean";
              };
              readonly exposePaths: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly ["maintenance", "exposePaths"];
            readonly additionalProperties: false;
          };
        };
        readonly required: readonly ["settings", "policy"];
        readonly additionalProperties: false;
      };
    };
    readonly set: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly patch: {
            readonly type: "object";
            readonly properties: {
              readonly enabled: {
                readonly type: "boolean";
              };
              readonly capture: {
                readonly type: "boolean";
              };
              readonly pricing: {
                readonly type: "boolean";
              };
              readonly turnTotals: {
                readonly type: "string";
                readonly enum: readonly ["latest", "sum"];
              };
              readonly fields: {
                readonly type: "object";
                readonly properties: {
                  readonly clock: {
                    readonly type: "boolean";
                  };
                  readonly delta: {
                    readonly type: "boolean";
                  };
                  readonly model: {
                    readonly type: "boolean";
                  };
                  readonly variant: {
                    readonly type: "boolean";
                  };
                  readonly turn: {
                    readonly type: "boolean";
                  };
                  readonly session: {
                    readonly type: "boolean";
                  };
                  readonly reasoning: {
                    readonly type: "boolean";
                  };
                  readonly cost: {
                    readonly type: "boolean";
                  };
                  readonly cacheExpiry: {
                    readonly type: "boolean";
                  };
                };
                readonly additionalProperties: false;
              };
              readonly labels: {
                readonly type: "object";
                readonly properties: {
                  readonly delta: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly turn: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly session: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly step: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly steps: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly input: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cached: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly output: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly reasoning: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cost: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly estimate: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cacheExpired: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly providerChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly modelChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                };
                readonly additionalProperties: false;
              };
              readonly panel: {
                readonly type: "boolean";
              };
              readonly sidebar: {
                readonly type: "boolean";
              };
              readonly sidebarTurns: {
                readonly type: "number";
                readonly minimum: 1;
                readonly maximum: 50;
              };
              readonly quota: {
                readonly type: "boolean";
              };
              readonly quotaName: {
                readonly type: "string";
                readonly maxLength: 120;
              };
              readonly debug: {
                readonly type: "boolean";
              };
            };
            readonly additionalProperties: false;
          };
        };
        readonly required: readonly ["patch"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly settings: {
            readonly type: "object";
            readonly properties: {
              readonly enabled: {
                readonly type: "boolean";
              };
              readonly capture: {
                readonly type: "boolean";
              };
              readonly pricing: {
                readonly type: "boolean";
              };
              readonly turnTotals: {
                readonly type: "string";
                readonly enum: readonly ["latest", "sum"];
              };
              readonly fields: {
                readonly type: "object";
                readonly properties: {
                  readonly clock: {
                    readonly type: "boolean";
                  };
                  readonly delta: {
                    readonly type: "boolean";
                  };
                  readonly model: {
                    readonly type: "boolean";
                  };
                  readonly variant: {
                    readonly type: "boolean";
                  };
                  readonly turn: {
                    readonly type: "boolean";
                  };
                  readonly session: {
                    readonly type: "boolean";
                  };
                  readonly reasoning: {
                    readonly type: "boolean";
                  };
                  readonly cost: {
                    readonly type: "boolean";
                  };
                  readonly cacheExpiry: {
                    readonly type: "boolean";
                  };
                };
                readonly additionalProperties: false;
              };
              readonly labels: {
                readonly type: "object";
                readonly properties: {
                  readonly delta: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly turn: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly session: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly step: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly steps: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly input: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cached: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly output: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly reasoning: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cost: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly estimate: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cacheExpired: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly providerChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly modelChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                };
                readonly additionalProperties: false;
              };
              readonly panel: {
                readonly type: "boolean";
              };
              readonly sidebar: {
                readonly type: "boolean";
              };
              readonly sidebarTurns: {
                readonly type: "number";
                readonly minimum: 1;
                readonly maximum: 50;
              };
              readonly quota: {
                readonly type: "boolean";
              };
              readonly quotaName: {
                readonly type: "string";
                readonly maxLength: 120;
              };
              readonly debug: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly [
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
            ];
            readonly additionalProperties: false;
          };
          readonly policy: {
            readonly type: "object";
            readonly properties: {
              readonly maintenance: {
                readonly type: "boolean";
              };
              readonly exposePaths: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly ["maintenance", "exposePaths"];
            readonly additionalProperties: false;
          };
        };
        readonly required: readonly ["settings", "policy"];
        readonly additionalProperties: false;
      };
    };
    readonly reset: {
      readonly input: {
        readonly type: "object";
        readonly properties: {};
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly settings: {
            readonly type: "object";
            readonly properties: {
              readonly enabled: {
                readonly type: "boolean";
              };
              readonly capture: {
                readonly type: "boolean";
              };
              readonly pricing: {
                readonly type: "boolean";
              };
              readonly turnTotals: {
                readonly type: "string";
                readonly enum: readonly ["latest", "sum"];
              };
              readonly fields: {
                readonly type: "object";
                readonly properties: {
                  readonly clock: {
                    readonly type: "boolean";
                  };
                  readonly delta: {
                    readonly type: "boolean";
                  };
                  readonly model: {
                    readonly type: "boolean";
                  };
                  readonly variant: {
                    readonly type: "boolean";
                  };
                  readonly turn: {
                    readonly type: "boolean";
                  };
                  readonly session: {
                    readonly type: "boolean";
                  };
                  readonly reasoning: {
                    readonly type: "boolean";
                  };
                  readonly cost: {
                    readonly type: "boolean";
                  };
                  readonly cacheExpiry: {
                    readonly type: "boolean";
                  };
                };
                readonly additionalProperties: false;
              };
              readonly labels: {
                readonly type: "object";
                readonly properties: {
                  readonly delta: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly turn: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly session: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly step: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly steps: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly input: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cached: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly output: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly reasoning: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cost: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly estimate: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cacheExpired: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly providerChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly modelChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                };
                readonly additionalProperties: false;
              };
              readonly panel: {
                readonly type: "boolean";
              };
              readonly sidebar: {
                readonly type: "boolean";
              };
              readonly sidebarTurns: {
                readonly type: "number";
                readonly minimum: 1;
                readonly maximum: 50;
              };
              readonly quota: {
                readonly type: "boolean";
              };
              readonly quotaName: {
                readonly type: "string";
                readonly maxLength: 120;
              };
              readonly debug: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly [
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
            ];
            readonly additionalProperties: false;
          };
          readonly policy: {
            readonly type: "object";
            readonly properties: {
              readonly maintenance: {
                readonly type: "boolean";
              };
              readonly exposePaths: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly ["maintenance", "exposePaths"];
            readonly additionalProperties: false;
          };
        };
        readonly required: readonly ["settings", "policy"];
        readonly additionalProperties: false;
      };
    };
    readonly version: {
      readonly input: {
        readonly type: "object";
        readonly properties: {};
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly version: {
            readonly type: "string";
            readonly maxLength: 40;
          };
        };
        readonly required: readonly ["version"];
        readonly additionalProperties: false;
      };
    };
  };
  readonly events: {
    readonly updated: {
      readonly schema: {
        readonly type: "object";
        readonly properties: {
          readonly settings: {
            readonly type: "object";
            readonly properties: {
              readonly enabled: {
                readonly type: "boolean";
              };
              readonly capture: {
                readonly type: "boolean";
              };
              readonly pricing: {
                readonly type: "boolean";
              };
              readonly turnTotals: {
                readonly type: "string";
                readonly enum: readonly ["latest", "sum"];
              };
              readonly fields: {
                readonly type: "object";
                readonly properties: {
                  readonly clock: {
                    readonly type: "boolean";
                  };
                  readonly delta: {
                    readonly type: "boolean";
                  };
                  readonly model: {
                    readonly type: "boolean";
                  };
                  readonly variant: {
                    readonly type: "boolean";
                  };
                  readonly turn: {
                    readonly type: "boolean";
                  };
                  readonly session: {
                    readonly type: "boolean";
                  };
                  readonly reasoning: {
                    readonly type: "boolean";
                  };
                  readonly cost: {
                    readonly type: "boolean";
                  };
                  readonly cacheExpiry: {
                    readonly type: "boolean";
                  };
                };
                readonly additionalProperties: false;
              };
              readonly labels: {
                readonly type: "object";
                readonly properties: {
                  readonly delta: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly turn: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly session: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly step: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly steps: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly input: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cached: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly output: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly reasoning: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cost: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly estimate: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly cacheExpired: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly providerChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                  readonly modelChanged: {
                    readonly type: "string";
                    readonly maxLength: 80;
                  };
                };
                readonly additionalProperties: false;
              };
              readonly panel: {
                readonly type: "boolean";
              };
              readonly sidebar: {
                readonly type: "boolean";
              };
              readonly sidebarTurns: {
                readonly type: "number";
                readonly minimum: 1;
                readonly maximum: 50;
              };
              readonly quota: {
                readonly type: "boolean";
              };
              readonly quotaName: {
                readonly type: "string";
                readonly maxLength: 120;
              };
              readonly debug: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly [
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
            ];
            readonly additionalProperties: false;
          };
          readonly policy: {
            readonly type: "object";
            readonly properties: {
              readonly maintenance: {
                readonly type: "boolean";
              };
              readonly exposePaths: {
                readonly type: "boolean";
              };
            };
            readonly required: readonly ["maintenance", "exposePaths"];
            readonly additionalProperties: false;
          };
        };
        readonly required: readonly ["settings", "policy"];
        readonly additionalProperties: false;
      };
    };
  };
};
export type DebugInfo = {
  readonly path: string;
  readonly bytes: number;
};
/**
 * The shared debug contract: every surface reports lines to the server, which
 * owns the log file, and the settings page reads its path and clears it.
 */
export declare const debugContract: {
  readonly id: "usage-insights.debug";
  readonly methods: {
    readonly info: {
      readonly input: {
        readonly type: "object";
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly properties: {
          readonly path: {
            readonly type: "string";
          };
          readonly bytes: {
            readonly type: "number";
          };
        };
        readonly required: readonly ["path", "bytes"];
        readonly additionalProperties: false;
      };
    };
    readonly write: {
      readonly input: {
        readonly type: "object";
        readonly properties: {
          readonly level: {
            readonly type: "string";
            readonly enum: readonly ["debug", "warn", "error"];
          };
          readonly message: {
            readonly type: "string";
          };
          readonly details: {
            readonly type: "string";
          };
        };
        readonly required: readonly ["level", "message"];
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly additionalProperties: false;
      };
    };
    readonly clear: {
      readonly input: {
        readonly type: "object";
        readonly additionalProperties: false;
      };
      readonly output: {
        readonly type: "object";
        readonly additionalProperties: false;
      };
    };
  };
  readonly events: {};
};
