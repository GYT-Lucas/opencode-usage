/** Host-bound binding of the pure shared-settings contract. */
export declare const UsageInsightsSettings: {
  readonly id: "usage-insights.settings";
  readonly methods: {
    get: {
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
    set: {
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
    reset: {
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
    version: {
      input: {
        readonly type: "object";
        readonly properties: {};
        readonly additionalProperties: false;
      };
      output: {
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
