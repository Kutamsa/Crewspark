# Mux Webhook Local Development Setup

To test Mux webhooks (like Live Stream VOD asset creation `video.asset.ready`) locally, you must expose your local server to the Internet using [ngrok](https://ngrok.com/).

## 1. Install ngrok

Install ngrok globally via npm (or follow the official instructions for your OS):

```bash
npm install -g ngrok
```

## 2. Start the Backend Server

Run your backend as usual (assuming it runs on port 4000):

```bash
npm run start:dev
```

## 3. Expose the Local Server

In a **new terminal tab**, run ngrok pointing to your backend's port:

```bash
ngrok http 4000
```

*Note: If you're running the backend on a different port like `3000`, adjust the command accordingly (`ngrok http 3000`).*

## 4. Configure Mux Settings

1. Copy the generated `https` forwarding URL from the ngrok terminal output. It will look something like this:
   `https://abcd1234.ngrok-free.app`
2. Log into your [Mux Dashboard](https://dashboard.mux.com/).
3. Navigate to **Webhooks**.
4. Create a new webhook or edit your existing one.
5. Set the "URL to notify" to your ngrok URL combined with the webhook route:
   **`https://abcd1234.ngrok-free.app/live/webhooks/mux`**
6. Copy the **Signing Secret** provided by Mux.

## 5. Update Local Environment

In your `backend/.env` file, ensure your settings match:

```env
MUX_TOKEN_ID="..."
MUX_TOKEN_SECRET="..."
MUX_WEBHOOK_SECRET="<YOUR_MUX_SIGNING_SECRET>"
```

*(Restart your backend if you updated the `.env` file.)*

---

### Expected Test Flow

1. You start a live stream in your frontend dashboard.
2. You end the stream.
3. Mux processes the video asynchronously.
4. Mux fires `video.asset.ready` to your ngrok URL.
5. Ngrok forwards it to your local backend.
6. The webhook updates MongoDB, setting `vodReady: true` and applying the `muxAssetId`.
7. The Stream moves from "Live" to "Recorded Classes" in your frontend.
