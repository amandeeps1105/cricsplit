// The shared/ tests are written for Vitest (the website's runner); Jest has the same
// describe/it/expect, so the mobile checks run the very same files.
module.exports = { describe, it, test, expect, beforeEach, afterEach, beforeAll, afterAll, vi: jest };
