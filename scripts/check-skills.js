#!/usr/bin/env node
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('skills');
const errors = [];
const namePattern = /^[a-z0-9][a-z0-9_-]*$/;
const ignored = new Set(['_template']);

async function walk(dir, relative = '') {
  const entries = await readdir(dir, { withFileTypes: true });
  if (entries.some(entry => entry.isFile() && entry.name === 'SKILL.md')) {
    if (relative.split(path.sep).some(part => ignored.has(part) || part.startsWith('.'))) return;
    const parts = relative.split(path.sep);
    if (parts.length !== 2) errors.push(`${relative}: skills must use skills/<category>/<name>/SKILL.md`);
    for (const part of parts) if (!namePattern.test(part)) errors.push(`${relative}: invalid path segment "${part}"`);
    const file = path.join(dir, 'SKILL.md');
    const content = await readFile(file, 'utf8');
    if (!content.startsWith('---\n')) errors.push(`${relative}/SKILL.md: YAML frontmatter must start on line 1`);
    const end = content.indexOf('\n---', 4);
    if (end < 0) errors.push(`${relative}/SKILL.md: YAML frontmatter is not closed`);
    else {
      const frontmatter = content.slice(4, end);
      const name = frontmatter.match(/^name:\s*([a-z0-9_-]+)\s*$/m)?.[1];
      const description = frontmatter.match(/^description:\s*(.+?)\s*$/m)?.[1];
      if (!name) errors.push(`${relative}/SKILL.md: add a non-empty name field`);
      else if (parts.length === 2 && name !== parts[1]) errors.push(`${relative}/SKILL.md: name must match directory "${parts[1]}"`);
      if (!description) errors.push(`${relative}/SKILL.md: add a non-empty description field`);
    }
    if (content.trim().length < 80) errors.push(`${relative}/SKILL.md: add useful instructions (at least 80 characters)`);
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    await walk(path.join(dir, entry.name), path.join(relative, entry.name));
  }
}

try {
  if (!(await stat(root)).isDirectory()) throw new Error('skills/ directory not found');
  await walk(root);
} catch (error) {
  errors.push(error.message);
}

if (errors.length) {
  console.error(errors.map(error => `✗ ${error}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('All skill folders are valid.');
}
