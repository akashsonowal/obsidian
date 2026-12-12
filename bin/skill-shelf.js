#!/usr/bin/env node
import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInterface } from 'node:readline/promises';

const DEFAULT_REPO = 'akashsonowal/obsidian';
const DEFAULT_REF = 'main';
const DEFAULT_TO = [path.join(os.homedir(), '.claude', 'skills'), path.join(os.homedir(), '.agents', 'skills')];

function usage() {
  console.log(`Skill Shelf — install community agent skills\n\nUsage:\n  skill-shelf list [--repo OWNER/REPO] [--ref BRANCH_OR_TAG]\n  skill-shelf install <category/name> [--to DIRECTORY] [--repo OWNER/REPO] [--ref BRANCH_OR_TAG] [--yes]\n  skill-shelf help\n\nOptions:\n  --repo OWNER/REPO  Public GitHub repository (or SKILL_SHELF_REPO)\n  --ref REF          Branch, tag, or commit (or SKILL_SHELF_REF)\n  --to DIRECTORY     Skills installation root (default: ~/.claude/skills and ~/.agents/skills)\n  --yes              Replace an existing installed skill without prompting`);
}

function parseArgs(args) {
  const positional = [];
  const options = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (['--repo', '--ref', '--to'].includes(arg)) {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value for ${arg}`);
      options[arg.slice(2)] = args[++i];
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  return { positional, options };
}

function validRepo(repo) {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo);
}

function validSkillId(id) {
  return /^[a-z0-9][a-z0-9_-]*\/[a-z0-9][a-z0-9_-]*$/.test(id);
}

async function downloadArchive(repo, ref, directory) {
  const url = `https://codeload.github.com/${repo}/tar.gz/${encodeURIComponent(ref)}`;
  const response = await fetch(url, { headers: { 'user-agent': 'skill-shelf-cli' } });
  if (!response.ok || !response.body) throw new Error(`Could not download ${repo}@${ref} (HTTP ${response.status})`);
  const archive = path.join(directory, 'repo.tar.gz');
  await pipeline(Readable.fromWeb(response.body), createWriteStream(archive, { mode: 0o600 }));
  const extractDir = path.join(directory, 'extract');
  await mkdir(extractDir);
  // The archive is obtained from GitHub over HTTPS. Extract only regular files/directories,
  // and strip GitHub's single top-level directory.
  const { spawn } = await import('node:child_process');
  await new Promise((resolve, reject) => {
    const child = spawn('tar', ['-xzf', archive, '--strip-components=1', '-C', extractDir, '--no-same-owner', '--no-same-permissions'], { stdio: 'ignore' });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('Could not unpack the GitHub archive')));
  });
  return extractDir;
}

async function findSkillsRoot(root) {
  try { if ((await stat(path.join(root, 'skills'))).isDirectory()) return path.join(root, 'skills'); } catch {}
  // Allow an upstream repo that is itself a skills collection.
  if (await hasSkill(root)) return root;
  throw new Error('Repository has no skills/ directory or root SKILL.md entries');
}

async function hasSkill(dir) {
  try { return (await stat(path.join(dir, 'SKILL.md'))).isFile(); } catch { return false; }
}

async function listSkills(skillsRoot) {
  const found = [];
  async function walk(dir, rel = '') {
    const entries = await readdir(dir, { withFileTypes: true });
    if (entries.some(entry => entry.isFile() && entry.name === 'SKILL.md')) {
      if (rel && !rel.split(path.sep).some(part => part.startsWith('_') || part.startsWith('.'))) found.push(rel.split(path.sep).join('/'));
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_')) {
        await walk(path.join(dir, entry.name), path.join(rel, entry.name));
      }
    }
  }
  await walk(skillsRoot);
  return found.sort();
}

async function copyTree(source, destination) {
  await mkdir(destination, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw new Error(`Skill contains a symbolic link (${entry.name}); refusing to install it`);
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) await copyTree(from, to);
    else if (entry.isFile()) await copyFile(from, to);
  }
}

async function confirmReplace(target) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(`${target} already exists. Replace it? [y/N] `)).trim().toLowerCase() === 'y'; }
  finally { rl.close(); }
}

async function main() {
  const { positional, options } = parseArgs(process.argv.slice(2));
  const command = positional[0] ?? 'help';
  if (command === 'help' || command === '--help' || command === '-h') return usage();
  if (!['list', 'install'].includes(command)) throw new Error(`Unknown command: ${command}`);
  const repo = options.repo ?? process.env.SKILL_SHELF_REPO ?? DEFAULT_REPO;
  const ref = options.ref ?? process.env.SKILL_SHELF_REF ?? DEFAULT_REF;
  if (!validRepo(repo)) throw new Error('Repository must be in OWNER/REPO format');
  if (!ref || ref.includes('..') || ref.startsWith('-')) throw new Error('Invalid Git ref');
  const id = command === 'install' ? positional[1] : undefined;
  if (command === 'install' && !validSkillId(id ?? '')) throw new Error('Skill must be specified as category/name (lowercase letters, numbers, _ or -)');
  if (command === 'list' && positional.length !== 1) throw new Error('The list command does not accept a skill name');
  if (command === 'install' && positional.length !== 2) throw new Error('The install command needs exactly one skill name');

  const temp = await mkdtemp(path.join(os.tmpdir(), 'skill-shelf-'));
  try {
    const repository = await downloadArchive(repo, ref, temp);
    const skillsRoot = await findSkillsRoot(repository);
    if (command === 'list') {
      const skills = await listSkills(skillsRoot);
      if (!skills.length) console.log('No skills found.');
      else skills.forEach(skill => console.log(skill));
      return;
    }

    const source = path.resolve(skillsRoot, ...id.split('/'));
    if (!source.startsWith(`${path.resolve(skillsRoot)}${path.sep}`) || !(await hasSkill(source))) throw new Error(`Skill not found: ${id}`);
    const roots = options.to ? [path.resolve(options.to)] : DEFAULT_TO;
    for (const root of roots) {
      const target = path.resolve(root, id.split('/').at(-1));
      if (target === root || !target.startsWith(`${root}${path.sep}`)) throw new Error('Invalid installation path');
      await mkdir(root, { recursive: true });
      let exists = false;
      try { await stat(target); exists = true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (exists && !options.yes && !(await confirmReplace(target))) { console.log('Cancelled.'); continue; }

      const staging = path.join(root, `.skill-shelf-${process.pid}-${Date.now()}`);
      const backup = `${target}.skill-shelf-backup-${process.pid}`;
      try {
        await copyTree(source, staging);
        if (exists) await rename(target, backup);
        await rename(staging, target);
        if (exists) await rm(backup, { recursive: true, force: true });
      } catch (error) {
        await rm(staging, { recursive: true, force: true });
        try { await stat(backup); await rename(backup, target); } catch {}
        throw error;
      }
      console.log(`Installed ${id} to ${target}`);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(`skill-shelf: ${error.message}`);
  process.exitCode = 1;
});
