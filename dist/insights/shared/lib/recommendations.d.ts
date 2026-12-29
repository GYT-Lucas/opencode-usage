/** Explanation and threshold copy shared by the line and native recommendation details. */
export type RuleDetail = {
  why: string;
  action: string;
  setting?: string | undefined;
};
export declare const RULE_DETAIL: Record<string, RuleDetail>;
