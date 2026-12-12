# Obsidian Skills CLI

A small CLI for browsing and installing skills from the public
[`akashsonowal/obsidian`](https://github.com/akashsonowal/obsidian) GitHub repository.
The CLI is distributed through the public npm registry so users can run it with
`npx`. Skill files remain in this GitHub repo; they are not bundled into the npm
package.

## Requirements

- Node.js 18 or newer
- Internet access to npm and GitHub

## Use with npx

List the available skills:

```sh
npx --yes --registry=https://registry.npmjs.org/ akashsonowal-obsidian-skills list
```

Install a skill:

```sh
npx --yes --registry=https://registry.npmjs.org/ akashsonowal-obsidian-skills install career/year-end-self-evaluation
```

By default, the skill is copied to both `~/.claude/skills/<skill-name>` and
`~/.agents/skills/<skill-name>`. Use `--to DIRECTORY` to install it to a different
single skills directory:

```sh
npx --yes --registry=https://registry.npmjs.org/ akashsonowal-obsidian-skills install career/year-end-self-evaluation --to ./skills
```

If that skill is already installed, the CLI asks before replacing it. Add `--yes`
to replace it without the prompt. The CLI only copies the skill files; it does not
execute them.

## CLI reference

```text
npx --yes --registry=https://registry.npmjs.org/ akashsonowal-obsidian-skills list [--repo OWNER/REPO] [--ref BRANCH_OR_TAG]
npx --yes --registry=https://registry.npmjs.org/ akashsonowal-obsidian-skills install <category/name> [--to DIRECTORY] [--repo OWNER/REPO] [--ref BRANCH_OR_TAG] [--yes]
npx --yes --registry=https://registry.npmjs.org/ akashsonowal-obsidian-skills help
```

- `--repo` chooses another public GitHub repository. Default: `akashsonowal/obsidian`.
- `--ref` chooses a branch, tag, or commit. Default: `main`.
- `--to` chooses a single installation root. By default, skills are installed to both `~/.claude/skills` and `~/.agents/skills`.
- `SKILL_SHELF_REPO` and `SKILL_SHELF_REF` can set the repository and ref defaults.

## Run from a checkout

For development, clone the repo and run the CLI directly:

```sh
node ./bin/skill-shelf.js list
node ./bin/skill-shelf.js install career/year-end-self-evaluation
npm run check
```

## Publish or update the CLI

The npm package is named `akashsonowal-obsidian-skills`; the executable name inside it
is `skill-shelf`. To publish it, create an npm account, confirm that the package
name is available to you, then from this repo run:

```sh
npm login --registry=https://registry.npmjs.org/
npm pack --dry-run
npm publish --registry=https://registry.npmjs.org/
```

The first publish makes the `npx` commands above available. For each later release,
increment `version` in `package.json` before running `npm publish` again. Public npm
packages and public GitHub repositories are free to use, subject to each service's
current terms and limits.

## Contribute a skill

1. Fork this repository and add a folder at `skills/<category>/<skill-name>/`.
2. Copy `skills/_template/SKILL.md` into that folder and edit it.
3. Give the skill YAML frontmatter with a `name` that matches the folder and a short
   `description`. Add supporting files only when needed.
4. Run `npm run check`, then open a pull request.

Example:

```text
skills/
  career/
    year-end-self-evaluation/
      SKILL.md
```

Keep skills focused and reviewable. Do not include secrets, private data, or
executable install hooks. An agent may act on instructions in a skill, so review it
before using it.

## License

MIT. Contributions are submitted under the repository license.
