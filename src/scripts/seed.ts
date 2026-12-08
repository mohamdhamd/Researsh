import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { INITIAL_REPORTS } from '../data/initial-reports';
import { connectToDatabase } from '../lib/mongodb';
import { FolderModel } from '../models/Folder';
import { ReportModel } from '../models/Report';
import { ensureUserSparseIndexes, UserModel } from '../models/User';

async function runSeed() {
  if (!process.env.MONGODB_URI) {
    throw new Error('Missing MONGODB_URI environment variable.');
  }

  await connectToDatabase();
  await ensureUserSparseIndexes();

  const seedEmail = (
    process.env.SEED_USER_EMAIL ?? 'researcher@example.com'
  )
    .trim()
    .toLowerCase();
  const seedUsername = (
    process.env.SEED_USER_USERNAME ?? 'researcher'
  )
    .trim()
    .toLowerCase();
  const seedPassword = process.env.SEED_USER_PASSWORD ?? 'Research123!';
  const seedName = process.env.SEED_USER_NAME ?? 'باحث افتراضي';

  let user = await UserModel.findOne({
    $or: [{ username: seedUsername }, { email: seedEmail }],
  });
  if (!user) {
    const passwordHash = await bcrypt.hash(seedPassword, 10);
    user = await UserModel.create({
      username: seedUsername,
      name: seedName,
      email: seedEmail,
      passwordHash,
    });
    console.log(`Created seed user: ${seedUsername} (${seedEmail})`);
  } else {
    console.log(`Using existing user: ${user.username || seedEmail}`);
  }

  const defaultFolderClientId = 'seed-folder-livestock';
  let folder = await FolderModel.findOne({
    userId: user._id,
    clientId: defaultFolderClientId,
  });

  if (!folder) {
    folder = await FolderModel.create({
      clientId: defaultFolderClientId,
      userId: user._id,
      name: 'الأبحاث الميدانية والحيوانية',
      color: '#0F766E',
      isDeleted: false,
    });
    console.log('Created default seed folder.');
  }

  let upserted = 0;
  for (const legacy of INITIAL_REPORTS) {
    const clientId = `seed-${legacy.slug}`;
    await ReportModel.findOneAndUpdate(
      { userId: user._id, clientId },
      {
        $setOnInsert: {
          clientId,
          userId: user._id,
          folderId: folder.clientId,
          title: legacy.title,
          summary: legacy.summary,
          tags: [legacy.category, legacy.location].filter(Boolean),
          status: 'new',
          contentJson: {
            type: 'legacyMarkdown',
            markdown: legacy.markdown,
            meta: {
              updatedLabel: legacy.updatedLabel,
              chaptersCount: legacy.chaptersCount,
              chartsCount: legacy.chartsCount,
            },
          },
          plainText: legacy.markdown,
          references: [],
          notes: [],
          version: 1,
          isDeleted: false,
        },
      },
      { upsert: true, new: true }
    );
    upserted += 1;
  }

  console.log(`Processed ${upserted} legacy reports into MongoDB.`);
  await mongoose.disconnect();
}

runSeed()
  .then(() => {
    console.log('Seed completed successfully.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
