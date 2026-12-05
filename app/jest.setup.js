jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// There is no native SQLite under Jest; tests use the in-memory database via setDatabase().
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: () => Promise.reject(new Error('SQLite is not available in tests; use setDatabase(createMemoryDatabase())')),
}));
