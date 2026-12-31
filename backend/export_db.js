import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';

// Connect to the database
async function exportDatabase() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/gamerin');
    console.log('Connected to MongoDB');

    // Get all collections
    const collections = await mongoose.connection.db.collections();
    const backupData = {};

    for (let collection of collections) {
      const collectionName = collection.collectionName;
      // Fetch all documents in the collection
      const documents = await collection.find({}).toArray();
      backupData[collectionName] = documents;
      console.log(`Exported ${documents.length} documents from ${collectionName}`);
    }

    const outputPath = path.join(process.cwd(), '..', 'gamerin_full_backup.json');
    fs.writeFileSync(outputPath, JSON.stringify(backupData, null, 2));
    
    console.log(`\nSuccessfully exported entire database to: ${outputPath}`);
    process.exit(0);
  } catch (error) {
    console.error('Failed to export database:', error);
    process.exit(1);
  }
}

exportDatabase();
