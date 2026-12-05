// One-off: run once, after the Featured-for-Potential-New-Members release is live, to send
// them a single notification (nobody else gets it).
//   npx tsx --env-file-if-exists=.env src/announce-featured-to-pnm.ts
import { pushFeaturedOpenedToPnm } from "./common/push.ts";

const sent = await pushFeaturedOpenedToPnm();
console.log(`Sent to ${sent} device(s).`);
process.exit(0);
