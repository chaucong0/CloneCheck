# CloneCheck

Find filenames that can make a Git checkout fail on Windows. Check a public repository in a browser, inspect your Git index before committing, or catch problems on pull requests.

**[Open the checker](https://chaucong0.github.io/CloneCheck/)** · [Download standalone HTML](https://github.com/chaucong0/CloneCheck/releases/latest/download/CloneCheck.html) · [Windows naming rules](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file) · [Contributing](CONTRIBUTING.md)

![CloneCheck showing two filenames containing asterisks in a saved public example](media/preview.png)

## Check a public repository

Visit [CloneCheck](https://chaucong0.github.io/CloneCheck/) or open `docs/index.html` in a browser. Enter a public GitHub URL or `owner/repository` and choose **Check repository**. The saved example shows what the report looks like before you run a scan.

The browser requests the default branch's tree metadata directly from GitHub. No application server, analytics, sign-in or file contents are needed. GitHub receives the request, including the repository name and your IP address. Public API requests are rate limited.

Each finding includes a **Suggested name**. Use **Copy name** to copy just the replacement file or folder name. CloneCheck checks for conflicts with scanned siblings and other suggestions, ignoring case. For example, if `report-2026.csv` already exists, `report:2026.csv` becomes `report-2026-2.csv`. A flagged parent folder gets its own suggestion.

Review suggestions before renaming anything. Local untracked files and paths missing from a partial scan can still conflict. CloneCheck never changes files or updates references.

For example, if you rename `zeebe-*.ndjson` to `zeebe-all.ndjson`, update scripts that reference the literal filename. Keep the `zeebe-*` pattern inside Kibana JSON if it still needs to match multiple indices. A global replacement could change which data the dashboard shows.

**Save JSON** includes all returned findings. **Copy issue draft** prepares up to 100 findings and their suggestions for review. Check for duplicate issues and verify the findings before posting. CloneCheck never posts anything.

If GitHub [truncates a large tree](https://docs.github.com/en/rest/git/trees#get-a-tree), the report is labeled **Partial scan**. Use the local CLI to check the whole tree.

**[Try the one-minute test](https://chaucong0.github.io/CloneCheck/#test)** · [Share a test result](https://github.com/chaucong0/CloneCheck/discussions/1)

The test checks a fixed public Git revision so everyone sees the same filenames. Can you tell which ones to change and why? Choose an answer to draft a short reply, edit it, and paste it in the discussion if you like. The draft stays in your browser until you share it. You can test from any operating system.

Choose **Copy link to rerun scan** after a live check to share a repository with a teammate. Opening the link checks its latest default branch. Use the JSON export if you need a snapshot of the specific revision you checked.

## What it flags

| Rule | Example | Suggested change |
| --- | --- | --- |
| Invalid character | `report:2026.csv` | Rename to `report-2026.csv` |
| Reserved device name | `aux.txt` | Rename to `auxiliary.txt` |
| Trailing space or dot | `draft.` | Remove the final dot |
| Possible case conflict | `Docs/` and `docs/` | Consolidate or give the directories distinct names |
| Long name | A single name over 255 UTF-16 code units | Shorten that file or directory name |

When the obvious replacement is already taken, pick a name that is still distinct. For example, if a repository already contains both `report:2026.csv` and `report-2026.csv`, renaming the first file to `report-2026.csv` would overwrite or clash with the second one on Windows. Rename it to something like `report-2026-final.csv` instead, check that no other file already uses that name, and then update every reference to the old name.

Update imports, links and scripts after renaming. Case checks use JavaScript lowercase comparison as an approximation. Actual behavior depends on the filesystem and configuration. The scanner cannot guarantee a successful checkout. It does not inspect full checkout path length, permissions, file contents, submodule contents or symlink targets.

## Command line

Use Git and Node.js 22 or newer. There are no packages to install. From the Git repository you want to check, point Node at this project's `cli.js`.

```sh
node /path/to/CloneCheck/cli.js
node /path/to/CloneCheck/cli.js --staged
node /path/to/CloneCheck/cli.js --json
```

By default the CLI inspects the committed tree at `HEAD`. This also works in a clone created with `git clone --no-checkout`. The `--staged` option checks the entire index including unchanged tracked files. Untracked files and unstaged edits are excluded. Run it even before the first commit.

Exit code **0** means no findings, **1** means at least one affected path, and **2** means the scan failed. Paths must be UTF-8 and Git's path listing must fit in 128 MiB. JSON output includes `count` and `issues`. Each issue contains `path`, `rules`, `reason` and `suggestion` (the replacement name only). The CLI works offline and never changes files in the repository.

### Reproduce the browser test without a checkout

Open the [one-minute test](https://chaucong0.github.io/CloneCheck/#test) first. With Git and Node.js 22+ installed, open a new, empty scratch directory and run these commands one at a time (stop if a Git command fails):

```sh
git init --bare sample-check.git
cd sample-check.git
git fetch --no-tags --depth=1 --filter=blob:none https://github.com/openMF/mifos-gazelle.git 700ce2b6e0e0585b2b739e812e1d8279e6daf381
git update-ref HEAD FETCH_HEAD
node "/absolute/path/to/CloneCheck/cli.js" --json
```

Replace the quoted path with the absolute path to `cli.js` in your local CloneCheck copy. Keep the Git commands inside the fresh scratch repository. The commit is pinned to the same revision as the browser test, so changes to the example repository's default branch cannot change the results. The bare repository has no working tree: no incompatible filenames are created on disk.

Expect a JSON report with `count: 470` and two invalid-character findings, ending in `zeebe-*.ndjson` and `zeebe-payments_*.ndjson`. Exit code **1** is expected here: the scan completed and found affected paths, not a scan failure. Do not add `--staged`; this example inspects the committed tree at `HEAD`.

## GitHub Action

Run this check on Linux so the runner can check out names that Windows rejects. Save the following as `.github/workflows/clonecheck.yml`.

```yaml
name: Windows filename check
on: [push, pull_request]
permissions:
  contents: read
jobs:
  filenames:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: chaucong0/CloneCheck@v1.0.0
```

The action checks the full checked-out commit. It fails on findings, adds up to ten error annotations, and writes a job summary. The outputs `findings` and `paths` count affected paths and total paths respectively. It needs no extra tokens.

## Development

Run `npm test` for the Node.js tests and `npm run standalone` to create a portable `dist/CloneCheck.html`. The scanner is shared by the browser, CLI and action. See [CONTRIBUTING.md](CONTRIBUTING.md) for project structure and testing notes.

[MIT license](LICENSE)
