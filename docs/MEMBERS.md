# Member accounts and access

The site has two editors.

| Address | Who | What they can change |
| --- | --- | --- |
| `/admin/` | Admins | Everything: briefings, library, models, software, programmes, members, seats |
| `/members/` | Members | Only their own profile, portfolio projects, publications and personal notes |

Members sign in with their GitHub account. Nothing a member saves goes straight to the live site.

## How it is enforced

1. The member workspace saves to a branch called `members`, never to `main`.
2. The workflow `.github/workflows/members.yml` runs `scripts/check-member-changes.mjs` on every save. It looks up the person who pushed (by the `github:` field on their profile, read from `main`) and allows the change only if it touches:
   - `src/content/people/<their id>.md`, with the admin-only fields unchanged (`github`, `access`, `role`, `group`, `founder`, `order`, `joined`)
   - `src/content/projects/` and `src/content/notes/` entries whose `owner` is their id
   - `src/content/publications/` entries that list them under `members`
   - files under `public/uploads/members/` (common document, image and video types, up to 8 MB)
3. If the check passes and the site still builds, the change is merged into `main` and published. If not, the `members` branch is reset and the run summary says why. The live site is untouched.

Admins (profiles with `access: admin`) are not restricted.

## One-time setup (repository owner)

1. Merge this work into `main` and create the `members` branch from it.
2. **Protect `main`**: Settings → Rules → Rulesets → new branch ruleset for `main` → "Restrict updates", with yourself (and other admins) on the bypass list. Without this rule, anyone with write access could push to `main` directly; with it, the check above is the only way in for members.
3. Create a fine-grained personal access token, with **Public-Health-Repos** as the resource owner, for this repository with "Contents: read and write", and save it as the repository secret `MEMBERS_PUBLISH_TOKEN`. The workflow uses it to merge approved changes into the protected branch.
4. Sign-in for the editors: either register a GitHub OAuth app and add its settings to both `config.yml` files (see the Sveltia CMS documentation), or have each person sign in with a personal access token, which the editor offers on its sign-in screen.

## Adding a member

1. In `/admin/` → Members → New: fill in name, role, working group, and their **GitHub username**. Leave access as `member`.
2. In GitHub: Settings → Collaborators → add them with the **Write** role.
3. Send them `/members/`. They open "My profile", then add projects, publications and notes. Their member ID is the last part of their profile address (for example `jane-banda`).

## Removing a member

Remove them as a collaborator in GitHub and clear the `github:` field on their profile (or delete the profile).

## Status

The access check has been tested locally against allowed and forbidden changes. The GitHub workflow and the sign-in flow have not yet been run on GitHub; test them with a second account before inviting members.
