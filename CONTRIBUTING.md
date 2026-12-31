# Contributing to CloneCheck

Reproducible examples of false positives or missed checkout problems are especially useful.

## Report a problem

Search the existing issues first. Include a minimal example path, what you expected, what happened, and the relevant Windows, Git, Node.js or browser versions. Mention whether the volume is case-sensitive if you know. Omit private repository names, local usernames and credentials.

## Work locally

Install Git and Node.js 22 or newer. There are no dependency installation steps.

1. Run `npm test` from the project root.
2. Edit `docs/scan.js` for shared rules, `docs/app.js` and `docs/index.html` for the browser, or `cli.js` for command-line and GitHub Actions behavior.
3. Add a regression test. Represent incompatible names as strings in tests so contributors on Windows can still clone the project.
4. Run `npm test` again and open `docs/index.html` in a browser for interface changes. Check a narrow viewport too.
5. Run `npm run standalone` and open `dist/CloneCheck.html` to check the single-file version.

Keep changes focused and describe how you tested them. For new rules, link to the relevant filesystem documentation or a reproducible example. Avoid adding network access to the CLI or the shared scanner.
