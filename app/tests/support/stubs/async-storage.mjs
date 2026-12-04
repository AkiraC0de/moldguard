const values = new Map();

const storage = {
  async getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  async setItem(key, value) {
    values.set(key, String(value));
  },
  async removeItem(key) {
    values.delete(key);
  },
  __reset() {
    values.clear();
  },
  __raw(key) {
    return values.has(key) ? values.get(key) : null;
  },
  __seed(key, value) {
    values.set(key, value);
  },
};

export default storage;
