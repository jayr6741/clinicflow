if(!process.env.MONGODB_TEST_URI)throw Error('Set MONGODB_TEST_URI to a disposable replica set or test Atlas cluster (a fresh random DB is created and removed).');
