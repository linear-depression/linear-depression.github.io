# Personal Site (Astro + Obsidian + GitHub Pages)

Minimal, creamy-light / obsidian-dark personal site with plum-violet accents, built with Astro and KaTeX, synced cleanly from `~/vaultge/Blog`.

## Daily Writing Workflow

1. Write or edit notes inside Obsidian at `/home/lineardepression/vaultge/Blog/` (use `_templates/New Post.md` for frontmatter).
   - Set `draft: true` while writing; flip to `draft: false` when ready to publish.
   - Set `pinned: true` (plus optional `metric: "7 models"`) to feature a project in the top 2-column **Pinned Projects** grid.
   - Standard Obsidian `$...$` / `$$...$$` math, `> [!definition]` callouts, collapsible `> [!proof]-` blocks, `![[Pasted image ...png]]` image embeds, `![[clip.mp4]]` / `![[clip.mp4|Optional caption]]` silent looping video embeds, and `[[wikilinks]]` to other published blog posts all convert automatically.
2. Sync from Obsidian and preview locally:
   ```bash
   npm run sync:dev
   ```
3. Commit and push to GitHub (`main` branch)—GitHub Actions builds and deploys automatically.

## Customization

- **Profile details, avatar, bullet points, and links:** Edit `/home/lineardepression/vaultge/Blog/_profile.md` right inside Obsidian!
  - Set `name`, `footerName` (for the `© 2026 ...` footer), `role`, `links`, and `avatar` in frontmatter—or simply paste `![[your-photo.jpg]]` into the body of `_profile.md`.
  - Write your short bio paragraph and `- bullet points` in normal Markdown (`**bold**`, `*italic*`, links).
  - Run `npm run sync` to update both your profile card and blog posts together.
- **Colors & typography:** Edit CSS custom properties at the top of `src/styles/global.css`.
- **Vault path override:** Defaults to `/home/lineardepression/vaultge/Blog`. Override with `OBSIDIAN_BLOG_DIR` / `OBSIDIAN_VAULT_DIR` if needed.

## Deploying to GitHub Pages

1. Create a GitHub repository (either `<username>.github.io` for root URL, or any repo name like `blog`).
2. Push this folder to the `main` branch:
   ```bash
   git remote add origin git@github.com:<username>/<repo>.git
   git push -u origin main
   ```
3. In the repository on GitHub, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. The included `.github/workflows/deploy.yml` handles both root (`<username>.github.io`) and subpath (`<username>.github.io/<repo>`) deployments automatically.
