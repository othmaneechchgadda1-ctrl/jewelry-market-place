import "dotenv/config";
// Integration tests never touch the development database: they only run when
// TEST_DATABASE_URL is set, and use a throwaway storage directory.
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.STORAGE_LOCAL_DIR = "/tmp/dahab-test-storage";
}
export const hasTestDb = Boolean(process.env.TEST_DATABASE_URL);
