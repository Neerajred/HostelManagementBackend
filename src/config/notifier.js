import axios from "axios";

export const notify = async (event, payload = {}) => {
  const url = process.env.WEBHOOK_URL;
  if (!url) return;
  try {
    await axios.post(url, { event, payload, at: new Date().toISOString() }, { timeout: 5000 });
  } catch (e) {
    // silent fail; don't block core flows
    console.warn("Webhook failed:", e?.message || e);
  }
};
