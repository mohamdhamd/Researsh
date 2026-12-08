import mongoose, { Schema, type Model } from 'mongoose';

export interface IUser {
  username?: string;
  email?: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9._-]{3,24}$/,
    },
    email: {
      type: String,
      required: false,
      lowercase: true,
      trim: true,
      default: undefined,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
  },
  {
    timestamps: true,
  }
);

// Use sparse unique indexes so optional absent email NEVER collides as duplicate null/empty string
UserSchema.index({ username: 1 }, { unique: true, sparse: true });
UserSchema.index({ email: 1 }, { unique: true, sparse: true });

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

declare global {
  var userSparseIndexesVerified: boolean | undefined;
}

/**
 * Self-heals legacy non-sparse `email_1` unique indexes left over from Phase 1
 * so multiple `username`-only users without an email never hit E11000 duplicate key errors.
 */
export async function ensureUserSparseIndexes(): Promise<void> {
  if (global.userSparseIndexesVerified) return;
  try {
    let indexes: Array<{
      name?: string;
      sparse?: boolean;
      partialFilterExpression?: unknown;
    }> = [];
    try {
      indexes = await UserModel.collection.indexes();
    } catch {
      // Collection does not exist yet — createIndexes will create fresh sparse indexes
    }

    const legacyEmailIdx = indexes.find(
      (idx) =>
        idx.name === 'email_1' &&
        !idx.sparse &&
        !idx.partialFilterExpression
    );
    if (legacyEmailIdx) {
      await UserModel.collection.dropIndex('email_1');
    }

    const legacyUsernameIdx = indexes.find(
      (idx) =>
        idx.name === 'username_1' &&
        !idx.sparse &&
        !idx.partialFilterExpression
    );
    if (legacyUsernameIdx) {
      await UserModel.collection.dropIndex('username_1');
    }

    await UserModel.createIndexes();
    global.userSparseIndexesVerified = true;
  } catch (err) {
    console.warn('[UserModel] ensureUserSparseIndexes warning:', err);
  }
}
