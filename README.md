# YouTube Music Scrobbler for Cloudflare Workers

This worker periodically fetches your YouTube Music listening history and scrobbles new tracks to Last.fm. It is lightweight and designed to run entirely within the Cloudflare Free Plan.

## Setup Instructions

### 1. Cloudflare KV Setup
1. Create a KV namespace in your Cloudflare dashboard (or via wrangler):
   ```bash
   npx wrangler kv namespace create YTMUSIC_KV
   ```
2. Copy `wrangler.toml.example` to `wrangler.toml`.
3. Update the `id` (currently `<YOUR_KV_NAMESPACE_ID>`) in `wrangler.toml` with the ID provided in the previous step.

### 2. Required Secrets
You need to set the following secrets in your Cloudflare Worker environment:

#### YouTube Music
- `YTMUSIC_COOKIES`: Your YouTube Music session cookies.
  - Follow the **[YT Music Cookies Guide](docs/ytmusic-cookies.md)** for a step-by-step walkthrough on how to extract this.

#### Last.fm
- `LASTFM_API_KEY`: Your Last.fm API Key.
- `LASTFM_API_SECRET`: Your Last.fm API Secret.
- `LASTFM_SESSION_KEY`: Your Last.fm Session Key.
  - You can get an API key/secret at [last.fm/api/account/create](https://www.last.fm/api/account/create).
  - To get a session key, follow the **[Last.fm Auth Guide](docs/lastfm-auth.md)** for a simple CLI-based approach.

Set these secrets using:
```bash
npx wrangler secret put YTMUSIC_COOKIES
npx wrangler secret put LASTFM_API_KEY
npx wrangler secret put LASTFM_API_SECRET
npx wrangler secret put LASTFM_SESSION_KEY
```

### 3. Authentication (Cloudflare Access)

This worker uses **Cloudflare Access** to protect the manual `/scrobble` endpoint. 

1. In your Cloudflare dashboard, go to **Zero Trust > Access > Applications**.
2. Create a new application for your worker's URL.
3. Add a policy to allow yourself (email) or a **Service Token**.
4. If using a Service Token, include `CF-Access-Client-Id` and `CF-Access-Client-Secret` in your request headers.


### 4. Deployment

#### Manual Deployment
```bash
npm run deploy
```

#### Automated Deployment (GitHub Actions)
This repository includes a workflow to deploy automatically on every push to `main`. To set this up:
1. Go to your GitHub repository **Settings > Secrets and variables > Actions**.
2. Add the following **Secrets**:
   - `CLOUDFLARE_API_TOKEN`: Your Cloudflare API Token (with Workers/KV permissions).
   - `KV_ID`: The ID of your `YTMUSIC_KV` namespace.
3. The workflow will automatically:
   - Run unit and integration tests.
   - Inject the `KV_ID` into your configuration.
   - Deploy the Worker to Cloudflare.

### 5. Manual Trigger
You can manually trigger a scrobble run by hitting the `/scrobble` endpoint. If you are using a Cloudflare Access Service Token, use the following `curl` command:

```bash
curl -X GET "https://your-worker.your-subdomain.workers.dev/scrobble" \
     -H "CF-Access-Client-Id: your-client-id" \
     -H "CF-Access-Client-Secret: your-client-secret"
```

## How it works
The worker runs every 5 minutes (configured via Cron in `wrangler.toml`). 

1. **Sequence Matching**: It uses a rolling sequence of the last 5 scrobbled track IDs to find the exact cutoff point in your history. This ensures that consecutive plays of the same song are correctly identified and scrobbled.
2. **Accurate Timestamps**: It extracts the actual duration of each track from the YouTube Music history list.
3. **Timeline Reconstruction**: It reconstructs your listening timeline by chaining these durations backward from the current time, ensuring your Last.fm history reflects the actual time spent listening.
4. **Persistence**: The state is managed via Cloudflare KV to ensure no track is ever scrobbled twice.

## Testing
The project includes a comprehensive test suite using **Vitest**.

### Run all tests
```bash
npm test
```

The tests cover:
- **Unit Tests**: Verifies sequence matching (handling duplicates) and duration-based timestamp calculations.
- **Integration Tests**: Mocks the Cloudflare environment to test the Worker's `fetch` handler and KV integration.
