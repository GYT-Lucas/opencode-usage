declare module "bun:sqlite" {
  export type DatabaseOptions = {
    readonly?: boolean;
    readwrite?: boolean;
    create?: boolean;
  };

  export class Statement {
    all(...params: any[]): any[];
    get(...params: any[]): any;
    run(...params: any[]): any;
    values(...params: any[]): any[];
  }

  export class Database {
    constructor(filename: string, options?: DatabaseOptions);
    query(sql: string): Statement;
    prepare(sql: string): Statement;
    run(
      sql: string,
      ...params: any[]
    ): { changes: number | bigint; lastInsertRowid: number | bigint };
    exec(sql: string): void;
    transaction<Args extends unknown[]>(fn: (...args: Args) => unknown): (...args: Args) => unknown;
    close(): void;
  }
}
