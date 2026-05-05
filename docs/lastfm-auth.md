# Obtaining a Last.fm Session Key via CLI

Since Last.fm requires manual user authorization, you cannot automate this 100% via `curl`, but you can avoid using extra tools by following these steps.

### Step 1: Get an Auth Token
Visit the following URL in your browser:
`https://www.last.fm/api/auth/?api_key=YOUR_API_KEY`

1. Replace `YOUR_API_KEY` with your actual Last.fm API Key.
2. Click **Yes, allow access**.
3. After redirecting, copy the `token` from the URL (e.g., `https://www.last.fm/?token=XYZ...`).

### Step 2: Retrieve the Session Key
Run the following script in your terminal (macOS/Linux). 

```bash
# Variables
TOKEN="PASTE_YOUR_TOKEN_HERE"
API_KEY="PASTE_YOUR_API_KEY_HERE"
API_SECRET="PASTE_YOUR_API_SECRET_HERE"

# Calculate Signature
# Formula: md5("api_key" + API_KEY + "methodauth.getSession" + "token" + TOKEN + API_SECRET)
SIG=$(echo -n "api_key${API_KEY}methodauth.getSessiontoken${TOKEN}${API_SECRET}" | md5sum | cut -d' ' -f1)

# Fetch Session Key
curl -s "http://ws.audioscrobbler.com/2.0/?method=auth.getSession&api_key=${API_KEY}&token=${TOKEN}&api_sig=${SIG}&format=json"
```

**Windows (PowerShell):**
```powershell
$token = "PASTE_YOUR_TOKEN_HERE"
$apiKey = "PASTE_YOUR_API_KEY_HERE"
$apiSecret = "PASTE_YOUR_API_SECRET_HERE"

$sigSource = "api_key${apiKey}methodauth.getSessiontoken${token}${apiSecret}"
$md5 = [System.Security.Cryptography.MD5]::Create()
$hash = $md5.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($sigSource))
$sig = ($hash | ForEach-Object { $_.ToString("x2") }) -join ""

Invoke-RestMethod "http://ws.audioscrobbler.com/2.0/?method=auth.getSession&api_key=$apiKey&token=$token&api_sig=$sig&format=json"
```

The output will contain a `session` object with a `key`. That string is your `LASTFM_SESSION_KEY`.
