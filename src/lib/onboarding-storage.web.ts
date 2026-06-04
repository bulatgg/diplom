const memoryStorage = new Map<string, string>();

function getBrowserStorage() {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.localStorage;
}

export const onboardingStorage = {
  async getItem(key: string) {
    return getBrowserStorage()?.getItem(key) ?? memoryStorage.get(key) ?? null;
  },
  async setItem(key: string, value: string) {
    memoryStorage.set(key, value);
    getBrowserStorage()?.setItem(key, value);
  },
};
