# Into the Retroverse static demo

This folder is a standalone, front-end-only demo for GitHub Pages. It does not use the production Express server, MySQL database, staff authentication, or external API credentials. The catalog uses sample data and the staff intake form stores nothing beyond the current browser session.

## Run locally

From the repository root:

```bash
python3 -m http.server 4173 --directory demo
```

Open <http://localhost:4173>.

## Publish with GitHub Pages

The repository workflow at `.github/workflows/static-demo-pages.yml` publishes this folder automatically whenever changes reach `main`. In the GitHub repository, open **Settings → Pages** and set the source to **GitHub Actions**. The resulting URL is usually:

```text
https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/
```

The production application remains outside this demo and continues to require its server and database deployment.
