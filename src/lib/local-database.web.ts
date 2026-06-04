type WebLocalDatabase = {
  execAsync: (query: string) => Promise<void>;
  getAllAsync: <T>(query: string, ...params: unknown[]) => Promise<T[]>;
  getFirstAsync: <T>(query: string, ...params: unknown[]) => Promise<T | null>;
  runAsync: (query: string, ...params: unknown[]) => Promise<{ changes: number; lastInsertRowId: number }>;
  withTransactionAsync: (task: () => Promise<void>) => Promise<void>;
};

const webDatabase: WebLocalDatabase = {
  async execAsync() {},
  async getAllAsync() {
    return [];
  },
  async getFirstAsync() {
    return null;
  },
  async runAsync() {
    return { changes: 0, lastInsertRowId: 0 };
  },
  async withTransactionAsync(task) {
    await task();
  },
};

export async function getLocalDatabase() {
  return webDatabase;
}
