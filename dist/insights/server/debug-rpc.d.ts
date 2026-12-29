/** Host-bound binding of the pure debug-log contract. */
export declare const UsageInsightsDebugRpc: {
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
