export default {
  use: {
    baseURL: "http://127.0.0.1:4187",
    channel: process.env.BROWSER_CHANNEL || "msedge",
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4187 --strictPort",
    url: "http://127.0.0.1:4187",
  },
};
