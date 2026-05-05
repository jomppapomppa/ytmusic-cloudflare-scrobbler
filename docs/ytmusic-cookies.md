# How to get your YouTube Music Cookies

The scrobbler needs your authenticated cookies to fetch your listening history. Since YouTube Music doesn't have a public API for history, we use the cookies from your browser session.

### Guaranteed Method: Network Inspector

1. Open [music.youtube.com](https://music.youtube.com) in your browser (Chrome/Edge/Firefox).
2. Ensure you are logged in.
3. Press `F12` to open Developer Tools.
4. Go to the **Network** tab.
5. Filter by the word `browse`.
6. Refresh the page (`F5`).
7. Click on the first entry that appears (it should be a POST or GET request to a URL starting with `browse?...`).
8. In the **Headers** tab on the right, scroll down to **Request Headers**.
9. Find the `Cookie` header.
10. **Right-click** the content of the cookie and select **Copy Value**.

### What it should look like
The cookie is a very long string of key-value pairs separated by semicolons. It usually contains:
- `__Secure-3PSID`
- `__Secure-3PAPISID`
- `SAPISID`
- `HSID`, `SSID`, `APISID`
- `LOGIN_INFO`

**Important**: If you log out of YouTube Music in that browser, these cookies will expire. If the scrobbler stops working, you may need to repeat this process to get a fresh session.
