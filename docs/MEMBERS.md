# Member accounts and access

The site has two editors.

| Address | Who | What they can change |
| --- | --- | --- |
| `/admin/` | Admins | Everything: briefings, library, models, software, programmes, members, seats |
| `/members/` | Members | Only their own profile, portfolio projects, publications and personal notes |

Members sign in with their GitHub account. Nothing a member saves goes straight to the live site.

## How it is enforced

1. The member workspace saves to a branch called `members`, never to `main`.
2. Every save rings a doorbell (`.github/workflows/member-save.yml`), and `.github/workflows/members.yml` answers. GitHub takes the second file, and every program it runs, from `main`. A member can change the doorbell on the shared branch, and that changes nothing: what is saved there is only read, never run. If the doorbell no longer rings, the second workflow still looks by itself twice a day.
3. `scripts/publish-members.mjs` looks at everything that waits on the branch, one save after another:
   - **Who made it?** GitHub signs every save made in the editor and names the signed-in person as its author. Nobody can write another name there. A change without that signature, for example one made with git on a laptop, is not published. The account is looked up in the `github:` field of the profiles on `main`.
   - **Is it theirs to change?** The rules are in `scripts/lib/members.mjs`:
     - `src/content/people/<their id>.md`, with the admin-only fields unchanged (`github`, `access`, `role`, `group`, `founder`, `order`, `joined`)
     - `src/content/projects/` and `src/content/notes/` entries whose `owner` is their id
     - `src/content/publications/` entries that list them under `members`
     - files under `public/uploads/members/` (common document, image and video types, up to 8 MB), unless somebody else's page shows the file
     - fields written in the plain way in which the editor writes them (`field: value`, each once), because a field written another way could pass the rules unseen
     - text without HTML code, and links that begin with `https:`, `http:`, `mailto:` or `tel:`. The editors keep a person's sign-in in the browser at the same address as the member pages, so code in a note could read it.
   - **Does the site still pass every check?** The same checks as before each publication. When they fail, the saves are tried one by one to find the one that breaks it.
4. What passes is merged into `main` and published. What does not pass is left out. One person's mistake does not hold back another person's work.
5. A person whose change was not published gets an issue on GitHub that says why, with a link to their own text. The issue closes by itself with their next change that is published. When the workflow itself fails, the owner gets an issue called "The member workspace is not publishing", and the saves stay on the branch for the next run.

Admins (profiles with `access: admin`) are not restricted. Their saves in the workspace do not carry other people's waiting changes with them.

## One-time setup (repository owner)

Do all of it before the first member is invited. Until then, give the Write role only to people you would trust as admins.

1. Create the branch `members` from `main`.
2. **Make a key for the two robots** that push to `main`: the one that saves refreshed figures and the one that publishes members' changes. On your computer: `ssh-keygen -t ed25519 -N "" -f main-deploy-key`. Then Settings → Deploy keys → Add deploy key: paste `main-deploy-key.pub` and tick "Allow write access".
3. **Keep the key where only `main` can use it.** Settings → Environments → `publish` (it appears by itself after the first run; otherwise New environment). Under "Deployment branches and tags" choose "Selected branches and tags" and add `main`. Set nothing else there: a required reviewer would stop the daily refresh. Then Add environment secret: name `MAIN_DEPLOY_KEY`, value the whole content of the file `main-deploy-key`. Delete both files from your computer.
   Do not save it under Settings → Secrets → Actions. Anyone with the Write role can read a secret kept there from a workflow on a branch of their own. For the same reason move `PRIVATE_DATA_TOKEN` into this environment too, and delete the old copy (and `MEMBERS_PUBLISH_TOKEN`, if you ever made one).
4. **Protect `main`**: Settings → Rules → Rulesets → New branch ruleset, for `main`, with "Restrict updates". On the bypass list put yourself, other admins, and "Deploy keys". Without this rule anyone with the Write role could push to `main` directly; with it, the checks above are the only way in for members.
   Two things change with the rule. The daily refresh can save its figures only with the key from step 2; without it an issue called "The site is not being refreshed" opens the same day. And the button "Run workflow" can no longer publish another branch: open a pull request and merge it as an admin.
5. Sign-in for the editors: either register a GitHub OAuth app and add its settings to both `config.yml` files (see the Sveltia CMS documentation), or have each person sign in with a personal access token, which the editor offers on its sign-in screen.
6. **Try it** with a second account that has the Write role and a profile: save a note (it should be on the site within a quarter of an hour), then change somebody else's note (an issue should tell the second account why it was not published). Then run "Refresh data and deploy" once and see that "Save refreshed snapshots to the repository" is green.

## Adding a member

1. In `/admin/` → Members → New: fill in name, role, working group, and their **GitHub username**. Leave access as `member`.
2. In GitHub: Settings → Collaborators → add them with the **Write** role.
3. Send them `/members/`. They open "My profile", then add projects, publications and notes. Their member ID is the last part of their profile address (for example `jane-banda`).

## Removing a member

Remove them as a collaborator in GitHub and clear the `github:` field on their profile (or delete the profile).

## The editor's own program

Both editor pages load Sveltia CMS from unpkg.com, at one exact version, and the browser refuses the file if a single letter in it differs from the one we tested (the `integrity` line in `public/admin/index.html` and `public/members/index.html`). That covers the main file. A few parts, such as its lettering and the map picker, are loaded by that file later, at fixed versions but without such a check.

To move to a newer version: write the new number in both files, then `npm test` tells you how to compute the new `integrity` value. Open both editors once before publishing.

## Status

The access rules and the whole publishing program are tested before every publication, with made-up repositories and a stand-in for GitHub (`tests/members.test.mjs`): several people saving at once, a refused change under a good one, a change to the checking programs themselves, a forged author, a save that arrives during the checks, and a site that is broken for other reasons. The workflows and the sign-in have not yet been run on GitHub itself; step 6 above does that.
