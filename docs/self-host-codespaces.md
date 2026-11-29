# Run ALLORA in GitHub Codespaces

A codespace is a temporary cloud machine from GitHub. This repository's dev container
(`.devcontainer/`) turns one into a test ALLORA server: PostgreSQL plus the API, worker and web
app, served on port 5173. It is for trying ALLORA out, not for production.

## Start it

Works from any browser, including a phone or tablet.

1. Open the repository on github.com.
2. Tap **Code**, then the **Codespaces** tab.
3. Pick the branch you want to run, then tap **Create codespace on <branch>**.
   To pick the machine size, use **...** > **New with options**. 4-core is fastest to set up;
   2-core also works but builds more slowly.
4. Wait. The first start installs and builds everything, which takes about 10 to 20 minutes.
   Progress is written to `/tmp/allora-server.log`; run `tail -f /tmp/allora-server.log` in the
   Terminal to watch it.
5. Open the **Ports** tab. On the **ALLORA server** row (port 5173), set **Port Visibility** to
   **Public** if it is not already, then open the **Forwarded Address**.
6. Sign in. The email is your GitHub no-reply address
   (`<your-username>@users.noreply.github.com`) unless you set an `OWNER_EMAIL` Codespaces
   secret. Read the password with `cat ~/.allora/codespace.env` (the `OWNER_PASSWORD` line).
   Change it in account settings after signing in.

Then connect a model account in ALLORA's settings, for example a Groq API key.

## What the dev container does

- Starts PostgreSQL 18 next to the workspace. It is reachable only inside the codespace.
- On first start, creates `~/.allora/codespace.env` with random `BETTER_AUTH_SECRET`,
  `ENCRYPTION_KEY`, screen proxy and supervisor secrets, and the owner login.
- Installs dependencies and builds the API, worker and web app, and rebuilds when the
  checked-out commit changes.
- Runs database migrations, creates the owner account, and keeps public sign-up off.
- Serves ALLORA on port 5173 and tries to make that port public.

Agent computers (the bot's own desktop and browser) are not started, to keep the codespace
small. Chatting with bots works without one; features that need a computer do not.

## Good to know

- A codespace stops after 30 minutes without activity in the editor; visitors to the app do
  not count. Open the codespace again to restart it, and the server starts with it.
- Each codespace has its own address. A new codespace means a new address and an empty
  database, so update any app that points at the old address.
- Stopping keeps the data. Deleting the codespace deletes the database and the secrets.
- GitHub's free plan includes a monthly allowance of codespace hours and storage. A 4-core
  machine uses it twice as fast as a 2-core one. Stop or delete codespaces you are not using.
- To restart the server by hand, run `bash scripts/codespace-start.sh` in the Terminal after
  stopping the old one (or stop and reopen the codespace).
