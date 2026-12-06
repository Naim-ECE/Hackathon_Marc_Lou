// Must be imported BEFORE any module that reads config/env. Provides harmless test values.
process.env.NODE_ENV = "test";
process.env.CLIENT_URLS = "http://localhost:3000";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
process.env.DIRECT_URL = "postgresql://test:test@localhost:5432/test";
process.env.FIREBASE_PROJECT_ID = "test-project";
process.env.FIREBASE_CLIENT_EMAIL = "test@test-project.iam.gserviceaccount.com";
process.env.FIREBASE_PRIVATE_KEY = "not-a-real-key";
process.env.COMMISSION_PERCENT = "3";
process.env.CLOUDINARY_CLOUD_NAME = "democloud";
