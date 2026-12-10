import fs from 'fs/promises';
import path from 'path';
import { isCorpusExcludedPath, isInfrastructureDirName } from './infrastructurePaths';
import { isTranslationFile } from './translationFileNaming';

export interface NamedPath {
  name: string;
  path: string;
}

export const isPathInside = (parent: string, child: string): boolean => {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

export const listProjectXmlFiles = async (rootPath: string): Promise<NamedPath[]> => {
  const results: NamedPath[] = [];
  const schemaDir = path.join(rootPath, 'schema');

  const walk = async (dirPath: string) => {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (path.normalize(fullPath) === path.normalize(schemaDir)) continue;
        if (isInfrastructureDirName(entry.name)) continue;
        await walk(fullPath);
        continue;
      }
      if (
        entry.name.toLowerCase().endsWith('.xml') &&
        !isTranslationFile(fullPath) &&
        !isCorpusExcludedPath(fullPath, rootPath)
      ) {
        results.push({ name: entry.name, path: fullPath });
      }
    }
  };

  await walk(rootPath);
  return results.sort((a, b) => a.path.localeCompare(b.path));
};

export interface NamedPathWithStat extends NamedPath {
  mtimeMs: number;
  size: number;
}

/**
 * Project XML files with their modification time and size, in one call, so the
 * renderer can tell which files changed since it last read them without one
 * `statFile` round trip per file. A file that cannot be stat'ed is left out.
 */
export const listProjectXmlFilesWithStats = async (
  rootPath: string,
): Promise<NamedPathWithStat[]> => {
  const files = await listProjectXmlFiles(rootPath);
  const stats = await Promise.all(
    files.map(async (file) => {
      try {
        const stat = await fs.stat(file.path);
        return { ...file, mtimeMs: stat.mtimeMs, size: stat.size };
      } catch {
        return null;
      }
    }),
  );
  return stats.filter((file): file is NamedPathWithStat => file !== null);
};

export const findXmlFilesByName = async (rootPath: string, query: string): Promise<NamedPath[]> => {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];

  const results: NamedPath[] = [];

  const walk = async (dirPath: string) => {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (isInfrastructureDirName(entry.name)) continue;
        await walk(fullPath);
        continue;
      }
      if (
        entry.name.toLowerCase().endsWith('.xml') &&
        entry.name.toLowerCase().includes(normalizedQuery) &&
        !isCorpusExcludedPath(fullPath, rootPath)
      ) {
        results.push({ name: entry.name, path: fullPath });
      }
    }
  };

  await walk(rootPath);
  return results.sort((a, b) => a.name.localeCompare(b.name));
};

export const renamePath = async (oldPath: string, newPath: string): Promise<string> => {
  if (path.normalize(oldPath) === path.normalize(newPath)) {
    throw new Error('Same path');
  }

  try {
    await fs.access(newPath);
    throw new Error('Target already exists');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      if (error instanceof Error && error.message === 'Target already exists') throw error;
      throw error;
    }
  }

  await fs.rename(oldPath, newPath);
  // Renderer callers build `newPath` with forward slashes; return the OS-native form
  // so it matches the separators readDirectory/watchers use, keeping later filePath
  // equality checks (open tabs, tree nodes) consistent on Windows.
  return path.normalize(newPath);
};

export const movePath = async (sourcePath: string, destDir: string): Promise<string> => {
  const destPath = path.join(destDir, path.basename(sourcePath));

  if (path.normalize(sourcePath) === path.normalize(destPath)) {
    throw new Error('Same path');
  }

  const stat = await fs.stat(sourcePath);
  if (stat.isDirectory() && isPathInside(sourcePath, destDir)) {
    throw new Error('Cannot move folder into itself');
  }

  try {
    await fs.access(destPath);
    throw new Error('Target already exists');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      if (error instanceof Error && error.message === 'Target already exists') throw error;
      throw error;
    }
  }

  await fs.rename(sourcePath, destPath);
  return destPath;
};

export const createDirectory = async (parentDir: string, folderName: string): Promise<string> => {
  const trimmed = folderName.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\')) {
    throw new Error('Invalid folder name');
  }

  try {
    const parentStat = await fs.stat(parentDir);
    if (!parentStat.isDirectory()) {
      throw new Error('Parent is not a directory');
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('Parent directory does not exist', { cause: error });
    }
    throw error;
  }

  const newPath = path.join(parentDir, trimmed);

  try {
    await fs.access(newPath);
    throw new Error('Target already exists');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      if (error instanceof Error && error.message === 'Target already exists') throw error;
      throw error;
    }
  }

  await fs.mkdir(newPath);
  return newPath;
};

export const deletePath = async (targetPath: string): Promise<void> => {
  const stat = await fs.stat(targetPath);
  if (stat.isDirectory()) {
    await fs.rm(targetPath, { recursive: true });
    return;
  }
  await fs.unlink(targetPath);
};
