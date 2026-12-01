import "dotenv/config";
import app from "./app.js";
import { startSubscriptionJob } from "./jobs/subscriptions.job.js";

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`CelebrateHub API running on port ${PORT}`);
  startSubscriptionJob();
});